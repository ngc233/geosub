// Transactional core for the controlled CLI. No connection, transaction or environment defaults.
// The caller verifies the operator, signed-off batch summary and catalogue under the global
// App Store review lock before entering this module. Any exception MUST roll back the transaction.
import { isDeepStrictEqual } from "node:util";
import type { Client } from "pg";
import { shadowrocketCurrencies, shadowrocketPayload } from "../../geosub-backend/scripts/collect-shadowrocket-prices.mjs";
import { assertPaidAppPrices } from "../scripts/shadowrocket-quality.mts";
import { isPaidAppUsd, paidAppScope as app, purchaseSource, purchaseStorefronts } from "./software-purchase-scope.ts";

type Command = {
  action: "approve-us" | "approve-rest" | "publish" | "hide";
  batch: string;
  actorId: string;
  approvalId: string;
  reason: string;
  observationIds: string[];
  digest?: string;
};
type Catalogue = {
  product_id: string;
  plan_id: string;
  product_status: string;
  plan_status: string;
};
const countries = purchaseStorefronts(app.slug, app.plan);
const parser = "shadowrocket-app-offer-v1";

function ensure(condition: unknown, code: string): asserts condition {
  if (!condition) throw new Error(code);
}

function sameSet(expected: readonly string[], actual: readonly string[]) {
  return actual.length === expected.length && new Set(actual).size === actual.length
    && expected.every(item => actual.includes(item));
}

// The caller rejects superseded batches and competing pending rows. Historical observations
// remain available even after a new batch reuses the same 40 formal price IDs.
async function readObservations(db: Client, target: Catalogue, cmd: Command) {
  const { rows } = await db.query(`
    SELECT o.id, o.status, o.currency, o.source_url, o.raw_price, o.converted_usd,
      o.observed_at, o.raw_payload, c.code, c.currency AS country_currency,
      (o.product_id=$1 AND o.plan_id=$2 AND o.billing_platform='ios' AND o.price_type='list_price'
       AND c.is_supported AND s.source_key='apple-app-store' AND s.type='app_store'
       AND s.status='active' AND s.source_level='A' AND o.source_level='A'
       AND o.anomaly_flag AND o.anomaly_reason=o.raw_payload->>'anomaly_reason' AND o.confidence_score=88
       AND o.parser_version=$3 AND o.observed_at BETWEEN now()-interval '18 hours' AND now()
       AND (o.raw_payload->>'fx_fetched_at')::timestamptz BETWEEN now()-interval '18 hours' AND now()
       AND CASE WHEN o.currency='USD' THEN
         o.raw_payload->>'fx_source'='USD' AND o.raw_payload->'fx_id'='null'::jsonb
         AND (o.raw_payload->>'fx_fetched_at')::timestamptz=o.observed_at
         AND (o.raw_payload->>'fx_rate_date')::date=(o.observed_at AT TIME ZONE 'UTC')::date
       ELSE EXISTS (
         -- SQL 009 may supersede the captured row or refetch the same quote.
         -- A refetch never extends the lifetime of the originally signed-off snapshot.
         SELECT 1 FROM exchange_rates fx
         WHERE fx.base_currency='USD' AND fx.quote_currency=o.currency AND fx.id=(o.raw_payload->>'fx_id')::uuid
           AND fx.rate=(o.raw_payload->>'fx_rate')::numeric AND fx.source=o.raw_payload->>'fx_source'
           AND fx.rate_date=(o.raw_payload->>'fx_rate_date')::date AND fx.rate_date<=current_date
           AND fx.status IN ('active','stale') AND fx.fetched_at<=now()
           AND fx.fetched_at >= (o.raw_payload->>'fx_fetched_at')::timestamptz
         FOR SHARE OF fx
       ) END) AS eligible
    FROM price_observations o LEFT JOIN countries c ON c.id=o.country_id
    LEFT JOIN price_sources s ON s.id=o.source_id
    WHERE (o.product_id=$1 OR o.plan_id=$2) AND o.raw_payload->>'batch_id'=$4
    ORDER BY c.code FOR UPDATE OF o`, [target.product_id, target.plan_id, parser, cmd.batch]);
  ensure(countries.length === 40 && sameSet(countries, rows.map(row => row.code)), "invalid_storefront_coverage");
  return rows.map(row => {
    const payload = row.raw_payload;
    const snapshot = payload?.raw_snapshot;
    const usd = Number(row.converted_usd);
    const rate = Number(payload?.fx_rate);
    const code: string = row.code;
    const url = purchaseSource(code);
    const currency = shadowrocketCurrencies[code as keyof typeof shadowrocketCurrencies];
    ensure(row.eligible && ["pending", "approved"].includes(row.status) && row.currency === currency
      && payload?.operator_id === cmd.actorId && payload.batch_id === cmd.batch && row.source_url === url
      && typeof snapshot?.contentHash === "string" && /^[a-f0-9]{64}$/.test(snapshot.contentHash)
      && Date.parse(snapshot.capturedAt) === row.observed_at.getTime()
      && typeof payload.fx_rate_date === "string",
    "invalid_offer_evidence");
    ensure(isPaidAppUsd(usd) && Number.isFinite(rate) && rate > 0 && (row.currency !== "USD" || rate === 1)
      && Number((Number(row.raw_price) / rate).toFixed(2)) === usd, "invalid_offer_price");
    const expected = shadowrocketPayload({
      countryCode: code, currency, rawPrice: Number(row.raw_price), sourceUrl: url, contentHash: snapshot.contentHash,
      developerUrl: `https://apps.apple.com/${code.toLowerCase()}/developer/shadow-launch-technology-limited/id${app.developerId}`,
    }, snapshot.capturedAt, row.country_currency, { rate, rate_date: payload.fx_rate_date }, usd);
    // SQL 065 annotates pending items in review_note. The collector's anomaly_reason,
    // identity, quote, original snapshot and hash remain immutable throughout review.
    ensure(Object.entries(expected).every(([key, value]) =>
      key === "review_note" || isDeepStrictEqual(payload[key], value)),
      "invalid_offer_evidence");
    return { id: String(row.id), code, usd, hash: String(snapshot.contentHash), approved: row.status === "approved" };
  });
}
type Observation = Awaited<ReturnType<typeof readObservations>>[number];

function reviewSelection(rows: Observation[], cmd: Command) {
  const us = rows.find(row => row.code === "US");
  ensure(us && (us.approved || !rows.some(row => row.approved)), "us_baseline_required");
  const others = rows.filter(row => row !== us);
  ensure(others.every(row => row.approved) || others.every(row => !row.approved), "partial_approval_set");
  const requested = cmd.action === "approve-us" ? [us] : cmd.action === "approve-rest" ? others : rows;
  ensure(sameSet(requested.map(row => row.id), cmd.observationIds), "observation_ids_mismatch");
  return { us, others, approved: rows.filter(row => row.approved).map(row => row.id) };
}

async function verifyPromotions(db: Client, target: Catalogue, cmd: Command, approved: string[],
  baseline: number, previousLiveBatch?: string) {
  // SQL 064 updates in place. Bind the new candidate by country and batch, never by a
  // recycled region_price_id alone. Older slots need their own controlled receipt and
  // may only be replaced with strictly newer evidence. Cancellation can leave just US.
  const { rows } = await db.query(`
    SELECT o.id, c.code,
      (r.product_id=$1 AND r.plan_id=$2 AND r.billing_platform='ios' AND r.price_type='list_price'
        AND r.data_quality='verified' AND r.confidence_score=o.confidence_score
        AND r.primary_source_id=o.source_id AND r.currency=o.currency) AS scoped,
      (o.status='approved' AND r.status='published' AND r.last_checked_at=o.observed_at
        AND o.raw_payload->>'promoted_region_price_id'=r.id::text
        AND r.local_price=o.raw_price AND r.price_usd=o.converted_usd
        AND r.us_base_price=$3::numeric AND r.diff_vs_us_percent=round((r.price_usd-$3::numeric)*100/$3::numeric,2)
        AND a.actor_id=$5 AND stage.actor_id=$5 AND length(trim(a.note))>0
        AND a.new_value->>'batch'=$4 AND a.new_value->>'status'='approved'
        AND length(trim(a.new_value->>'dbUser'))>0 AND a.new_value->>'approvalId'=$6
        AND a.new_value->>'digest'=$7 AND stage.new_value->>'digest'=$7
        AND a.new_value->>'promotedRegionPriceId'=r.id::text
        AND a.new_value->>'contentHash'=o.raw_payload#>>'{raw_snapshot,contentHash}') AS reconciled,
      (o.status='pending' AND r.last_checked_at<o.observed_at
        AND r.status=CASE WHEN $8::text IS NULL THEN 'review'::publish_status ELSE 'published'::publish_status END
        AND EXISTS (
          SELECT 1 FROM price_observations old JOIN audit_logs log ON log.target_id=old.id
          WHERE old.product_id=r.product_id AND old.plan_id=r.plan_id AND old.country_id=r.country_id
            AND old.raw_payload->>'promoted_region_price_id'=r.id::text AND old.status='approved'
            AND old.observed_at=r.last_checked_at AND old.raw_payload->>'batch_id'<>$4
            AND ($8::text IS NULL OR old.raw_payload->>'batch_id'=$8)
            AND log.action='approve_price_observation' AND log.target_type='price_observation'
            AND log.new_value->>'batch'=old.raw_payload->>'batch_id'
            AND log.new_value->>'promotedRegionPriceId'=r.id::text
        )) AS retained
    FROM region_prices r
    LEFT JOIN countries c ON c.id=r.country_id
    LEFT JOIN price_observations o ON o.country_id=r.country_id AND o.plan_id=$2 AND o.raw_payload->>'batch_id'=$4
    LEFT JOIN audit_logs a ON a.target_type='price_observation' AND a.target_id=o.id AND a.action='approve_price_observation'
    LEFT JOIN audit_logs stage ON stage.target_type='product' AND stage.target_id=r.product_id
      AND stage.action='stage_shadowrocket' AND stage.new_value->>'batch'=$4
    WHERE r.product_id=$1 OR r.plan_id=$2 FOR UPDATE OF r`,
    [target.product_id, target.plan_id, baseline, cmd.batch, cmd.actorId, cmd.approvalId, cmd.digest, previousLiveBatch ?? null]);
  const complete = sameSet(countries, rows.map(row => row.code));
  ensure((complete || (!previousLiveBatch && (!rows.length || (rows.length === 1 && rows[0].code === "US"))))
    && sameSet(approved, rows.filter(row => row.reconciled).map(row => row.id))
    && rows.every(row => row.scoped && (row.reconciled || row.retained)), "promotion_mismatch");
}

function binding(cmd: Command) {
  return { batch: cmd.batch, digest: cmd.digest, approvalId: cmd.approvalId };
}

async function approve(db: Client, cmd: Command, row: Observation) {
  const { rows: [receipt] } = await db.query(
    "SELECT approve_price_observation($1::uuid) AS id", [row.id]);
  ensure(receipt?.id, "missing_promotion_receipt");
  const value = { ...binding(cmd), status: "approved", promotedRegionPriceId: receipt.id,
    contentHash: row.hash, country: row.code, taxProfiles: false };
  const audit = await db.query(`INSERT INTO audit_logs (actor_id,action,target_type,target_id,new_value,note)
    VALUES ($1,'approve_price_observation','price_observation',$2,
      $3::jsonb || jsonb_build_object('dbUser',session_user),$4)`,
    [cmd.actorId, row.id, value, cmd.reason]);
  ensure(audit.rowCount === 1, "missing_promotion_audit");
  return { observationId: row.id, regionPriceId: receipt.id, code: row.code };
}

async function productAudit(db: Client, target: Catalogue, cmd: Command,
  action: "authorize_us" | "publish" | "refresh" | "hide", details: Record<string, unknown>) {
  const before = { status: target.product_status, planStatus: target.plan_status };
  const value = { ...binding(cmd), planId: target.plan_id, ...details };
  const audit = await db.query(`INSERT INTO audit_logs (actor_id,action,target_type,target_id,old_value,new_value,note)
    VALUES ($1,$2,'product',$3,$4,$5::jsonb || jsonb_build_object('dbUser',session_user),$6)`,
    [cmd.actorId, action + "_shadowrocket", target.product_id, before, value, cmd.reason]);
  ensure(audit.rowCount === 1, "missing_visibility_audit");
}

async function changeVisibility(db: Client, target: Catalogue, cmd: Command, action: "publish" | "hide" | "refresh") {
  const { product_id: id, plan_id: plan } = target;
  const status = action === "hide" ? "draft" : "published";
  const childStatus = action === "hide" ? "review" : "published";
  const hidden = action === "hide" ? (await db.query(`UPDATE region_prices SET status='review'
    WHERE product_id=$1 AND plan_id=$2 AND status='published'`, [id, plan])).rowCount : 0;
  if (action !== "refresh") {
    const product = await db.query("UPDATE products SET status=$2 WHERE id=$1", [id, status]);
    const specification = await db.query(`UPDATE plans SET status=$3
      WHERE product_id=$1 AND id=$2 AND ($3::publish_status<>'published' OR (
        EXISTS (SELECT 1 FROM products WHERE id=$1 AND status='published')
        AND 40=(SELECT count(*) FROM region_prices WHERE product_id=$1 AND plan_id=$2
          AND status='published' AND data_quality='verified' AND billing_platform='ios' AND price_type='list_price')
      ))`, [id, plan, childStatus]);
    ensure(product.rowCount === 1 && specification.rowCount === 1, "publication_precondition_failed");
  }
  const meta = action === "refresh"
    ? await db.query(`SELECT id,locale FROM seo_meta WHERE product_id=$1 AND plan_id IS NULL
        AND article_id IS NULL AND category_id IS NULL AND locale IN ('zh','en') AND status='published' FOR SHARE`, [id])
    : await db.query(`UPDATE seo_meta SET status=$2
        WHERE product_id=$1 AND plan_id IS NULL AND article_id IS NULL AND category_id IS NULL
        AND locale IN ('zh','en') RETURNING id,locale`, [id, childStatus]);
  ensure(action === "hide" || sameSet(["zh", "en"], meta.rows.map(item => item.locale)), "publication_precondition_failed");
  const { rows: [metrics] } = await db.query("SELECT refresh_plan_affordability_metrics($1,$2) AS refreshed",
    [app.slug, app.plan]);
  const value = { status, planStatus: childStatus, seoStatus: childStatus, seoIds: meta.rows.map(row => row.id),
    pricesHidden: hidden, refreshed: metrics.refreshed };
  await productAudit(db, target, cmd, action, value);
  if (action !== "hide") await assertPaidAppPrices(db, 8);
  const updated = action === "refresh" ? 0 : 1;
  return { changed: true, productRows: updated, planRows: updated, seoRows: meta.rows.length * updated,
    ...binding(cmd), planId: plan, ...value };
}

type History = {
  action: string;
  actor_id: string;
  new_value: {
    batch: string; approvalId: string; digest: string; dbUser: string;
    planId: string; observationId?: string;
  };
};

function matches(row: History, cmd: Command) {
  return row.actor_id === cmd.actorId && row.new_value.batch === cmd.batch && row.new_value.dbUser?.trim()
    && row.new_value.digest === cmd.digest && row.new_value.approvalId === cmd.approvalId;
}

export async function runShadowrocketReview(db: Client, cmd: Command) {
  ensure(["approve-us","approve-rest","publish","hide"].includes(cmd.action)
    && cmd.batch.trim() && cmd.reason.trim() && cmd.actorId.trim() && Array.isArray(cmd.observationIds)
    && /^APR-[A-Z0-9][A-Z0-9-]{3,63}$/.test(cmd.approvalId)
    && (cmd.action === "hide" || /^[a-f0-9]{64}$/.test(cmd.digest ?? "")), "invalid_review_command");
  const { rows: targets } = await db.query<Catalogue>(`
    SELECT p.id AS product_id, pl.id AS plan_id, p.status AS product_status, pl.status AS plan_status
    FROM products p JOIN plans pl ON pl.product_id=p.id
    WHERE p.slug=$1 AND p.category='software' AND pl.slug=$2 AND pl.billing_cycle='one_time'
    FOR UPDATE OF p,pl`, [app.slug, app.plan]);
  ensure(targets.length === 1, "catalogue_mismatch");
  const target = targets[0];
  const { rows: history } = await db.query<History>(`
    SELECT action,actor_id,new_value FROM audit_logs WHERE target_id=$1 AND target_type='product'
      AND (action IN ('publish_shadowrocket','refresh_shadowrocket','hide_shadowrocket')
        OR (action='authorize_us_shadowrocket' AND new_value->>'batch'=$2))
    ORDER BY created_at DESC,id DESC FOR SHARE`, [target.product_id, cmd.batch]);
  const authorizations = history.filter(row => row.action === "authorize_us_shadowrocket");
  const events = history.filter(row => row.action !== "authorize_us_shadowrocket");
  const latest = events[0];
  const withdrawn = latest?.action === "hide_shadowrocket";
  const effective = withdrawn ? events[1] : latest;
  const live = Boolean(effective && !withdrawn);
  if (cmd.action === "hide") {
    // Emergency withdrawal may have its own approval. Always take the digest from
    // the latest effective launch, without requiring good prices or current FX.
    ensure(effective && effective.action !== "hide_shadowrocket" && effective.new_value.batch === cmd.batch
      && effective.new_value.planId === target.plan_id && effective.actor_id === cmd.actorId
      && /^[a-f0-9]{64}$/.test(effective.new_value.digest) && cmd.observationIds.length === 0,
      "wrong_withdrawal_batch");
    const hide = { ...cmd, digest: effective.new_value.digest };
    if (!withdrawn) return changeVisibility(db, target, hide, "hide");
    ensure(matches(latest, hide) && target.product_status === "draft" && target.plan_status === "review",
      "withdrawal_mismatch");
    return { changed: false };
  }
  const completed = live && effective.new_value.batch === cmd.batch;
  ensure(completed || !events.some(row => row.new_value.batch === cmd.batch), "withdrawn_or_superseded_batch");
  ensure(target.product_status === (live ? "published" : "draft")
    && target.plan_status === (live ? "published" : "review"), "unexpected_visibility");
  const rows = await readObservations(db, target, cmd);
  const { us, others, approved } = reviewSelection(rows, cmd);
  const authorized = authorizations[0];
  if (authorized) {
    ensure(live && authorizations.length === 1 && matches(authorized, cmd)
      && authorized.new_value.planId === target.plan_id && authorized.new_value.observationId === us.id,
    "authorization_mismatch");
  }
  await verifyPromotions(db, target, cmd, approved, us.usd, live ? effective.new_value.batch : undefined);
  if (completed) {
    ensure(approved.length === 40 && matches(effective, cmd)
      && (effective.action !== "refresh_shadowrocket" || authorized), "publication_mismatch");
    await assertPaidAppPrices(db, 8);
    return { changed: false };
  }
  if (cmd.action === "publish") {
    ensure(!live && approved.length === 40, "incomplete_approvals");
    return changeVisibility(db, target, cmd, "publish");
  }
  if (live) {
    // The SQL US promotion recalculates every published region's difference immediately.
    // Until all 39 remaining IDs have been approved, record only the US authorization.
    ensure(!approved.length, "partial_live_approval");
    if (cmd.action === "approve-us") {
      if (!authorized) await productAudit(db, target, cmd, "authorize_us", { observationId: us.id });
      return { changed: !authorized, approvedCount: 0, authorizedUS: us.id };
    }
    ensure(authorized, "us_authorization_required");
  } else if (cmd.action === "approve-rest") ensure(us.approved, "us_baseline_required");

  const selected = live ? [us, ...others] : cmd.action === "approve-us" ? [us] : others;
  const approvals = [];
  for (const row of selected) if (!row.approved) approvals.push(await approve(db, cmd, row));
  if (!approvals.length) return { changed: false, approvedCount: 0, approvals };
  if (!live) {
    // SQL 043/054 fires both on INSERT and on the 064 upsert's UPDATE of status
    // or price_usd. The draft product and its plan must stay hidden at commit.
    const held = await db.query(`UPDATE plans SET status='review'
      WHERE id=$1 AND product_id=$2 AND slug=$3 AND billing_cycle='one_time' AND status='published'
      AND EXISTS (SELECT 1 FROM products WHERE id=$2 AND slug=$4 AND status='draft')`,
    [target.plan_id, target.product_id, app.plan, app.slug]);
    ensure(held.rowCount === 1, "unexpected_plan_lifecycle");
  }
  await verifyPromotions(db, target, cmd, approved.concat(approvals.map(item => item.observationId)), us.usd);
  const result = { changed: true, approvedCount: approvals.length, approvals };
  return live ? { ...result, ...await changeVisibility(db, target, cmd, "refresh") } : result;
}
