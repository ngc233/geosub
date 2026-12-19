import { createHash } from "node:crypto";
import type { Client } from "pg";
import {
  isPaidAppUsd,
  paidAppScope as app,
  purchaseSource,
  purchaseStorefronts,
} from "../lib/software-purchase-scope.ts";
import { shadowrocketCurrencies } from "../../geosub-backend/scripts/collect-shadowrocket-prices.mjs";

// Only the lifecycle fields added by approval and SQL 065 are mutable.
// Use the same ordered facts during staging, review and preflight.
export async function receipt(db: Client, batch: string, lock = false) {
  const { rows } = await db.query(`SELECT o.id,c.code,o.product_id,o.plan_id,o.source_id,o.country_id,
    o.billing_platform,o.price_type,o.source_level,o.raw_price,o.currency,o.converted_usd,o.observed_at,
    o.source_url,o.confidence_score,o.parser_version,o.anomaly_flag,o.anomaly_reason,
    o.raw_payload - ARRAY['approved_at','promoted_region_price_id','review_note','auto_review_run_id',
      'auto_review_rule','auto_review_decision','auto_review_reason_code','auto_review_reason'] AS evidence, o.status
    FROM price_observations o LEFT JOIN countries c ON o.country_id=c.id
    WHERE (o.product_id=(SELECT id FROM products WHERE slug=$1)
        OR o.plan_id IN (SELECT id FROM plans WHERE slug=$2))
      AND o.raw_payload->>'batch_id'=$3
    ORDER BY c.code,o.id ` + (lock ? " FOR UPDATE OF o" : ""), [app.slug, app.plan, batch]);
  if (!rows.length) return { count: 0 };
  const codes = purchaseStorefronts(app.slug, app.plan);
  if (rows.length !== 40 || !codes.every(code => rows.some(r => r.code === code))
      || !rows.every(row => row.evidence?.batch_id === batch)) {
    throw new Error("existing_or_partial_batch");
  }
  const facts = rows.map(row => {
    const fact = { ...row };
    // Keep rejection details visible to inspect. Exclude only the two fields
    // written by reject_price_observation, and only after that transition.
    if (row.status === "rejected") {
      fact.evidence = { ...row.evidence };
      delete fact.evidence.rejected_at;
      delete fact.evidence.reject_reason;
    }
    delete fact.status;
    return fact;
  });
  const digest = createHash("sha256").update(JSON.stringify(facts)).digest("hex");
  return { count: rows.length, digest, rows };
}

// The IAP alias catalog is for scheduled jobs. An app's own price must never
// enter that lookup or use one of its expected_monthly_usd_* ranges.
export async function checkPaidAppCatalog(client: Client, required: boolean) {
  const { rows } = await client.query(`
    SELECT p.id, p.name, p.provider, p.category, p.official_url, p.status,
      pl.id AS plan_id, pl.name AS plan_name, pl.slug AS plan_slug, pl.status AS plan_status,
      pl.billing_cycle, pl.sort_order,
      EXISTS (SELECT 1 FROM collector_jobs j WHERE j.product_id = p.id) AS has_job
    FROM products p LEFT JOIN plans pl ON pl.product_id = p.id
    WHERE p.slug = $1`, [app.slug]);

  // Before the separately approved import there is deliberately no catalog row.
  if (!rows.length && !required) return null;
  const row = rows[0];
  if (rows.length !== 1 || row.name !== app.name || row.category !== "software" ||
      row.provider !== app.provider || row.official_url !== purchaseSource("US") ||
      row.plan_slug !== app.plan || row.plan_name !== app.name || row.sort_order !== app.sortOrder ||
      row.billing_cycle !== "one_time" || row.has_job !== false ||
      !((row.status === "draft" && row.plan_status === "review") ||
        (row.status === "published" && row.plan_status === "published"))) {
    throw new Error("shadowrocket requires the canonical paid app, one matching plan and no collector jobs.");
  }
  return row;
}

type Audit = {
  owner: string;
  dbUser: string;
  noted: boolean;
  batch: string;
  digest: string;
  micros: number;
  approvalId?: string;
  observationId?: string;
};

type ApprovedPrice = {
  code: string;
  observation_id: string;
  action: string;
  stage: Audit;
  inspection: Audit;
  intent: Audit | null;
  approval: Audit;
  publication: Audit;
  fx_time: string;
  fx_rate: string;
  local_price: string;
  usd: string;
  currency: string;
  source_url: string;
  valid: boolean;
};

export function verifyPaidAppCoverage(rows: ApprovedPrice[]) {
  const expected = new Set<string>(purchaseStorefronts(app.slug, app.plan));
  if (expected.size !== 40 || rows.length !== expected.size || !expected.has("US") ||
      !expected.has("HK") || expected.has("CN")) {
    throw new Error("shadowrocket requires one approved price for each of 40 storefronts.");
  }
  const currencies: Readonly<Record<string, string>> = shadowrocketCurrencies;
  const us = rows.find(row => row.code === "US");
  const publication = us?.publication;
  const refresh = us?.action === "refresh_shadowrocket";
  if (!us?.approval || !publication || (!refresh && us.action !== "publish_shadowrocket") ||
      !publication.owner || !publication.batch?.trim() || !/^[0-9a-f]{64}$/.test(publication.digest) ||
      !/^APR-[A-Z0-9][A-Z0-9-]{3,63}$/.test(publication.approvalId ?? "")) {
    throw new Error("shadowrocket has no effective, approved publication.");
  }
  const matches = (entry: Audit | null, approved: boolean) => entry?.owner === publication.owner &&
    !!entry.dbUser?.trim() && entry.noted === true && Number.isSafeInteger(entry.micros) &&
    entry.batch === publication.batch && entry.digest === publication.digest &&
    (!approved || entry.approvalId === publication.approvalId);
  for (const row of rows) {
    // A newer FX sync must neither extend the snapshot's original validity
    // nor invalidate a correctly staged receipt. Live quotes have a separate gate.
    const age = Math.floor(row.stage?.micros / 1000) - Date.parse(row.fx_time);
    const rate = Number(row.fx_rate);
    // PostgreSQL NOW() is a transaction timestamp. Online replacement publishes
    // all 40 prices together after explicit US authorization. A draft promotes
    // the US row before the other 39, then publishes in a later transaction.
    if (row.action !== us.action || !matches(row.stage, false) || !matches(row.inspection, false) ||
        !matches(row.approval, true) || !matches(row.publication, true) ||
        row.stage.micros >= row.inspection.micros || row.inspection.micros >= us.approval.micros ||
        (refresh
          ? !row.intent || !matches(row.intent, true) || row.intent.observationId !== us.observation_id ||
            row.intent.micros <= row.inspection.micros || row.intent.micros >= us.approval.micros ||
            row.approval.micros !== publication.micros
          : row.intent !== null || (row !== us && row.approval.micros <= us.approval.micros) ||
            row.approval.micros >= publication.micros)) {
      throw new Error("shadowrocket review sequence or authorization mismatch.");
    }
    if (!expected.delete(row.code) ||
        !Number.isFinite(age) || age < 0 || age > 18 * 3600_000 ||
        !Number.isFinite(rate) || rate <= 0 || (row.currency === "USD" && rate !== 1) ||
        Number((Number(row.local_price) / rate).toFixed(2)) !== Number(row.usd) ||
        row.currency !== currencies[row.code] || !isPaidAppUsd(Number(row.usd)) ||
        row.source_url !== purchaseSource(row.code) || row.valid !== true) {
      throw new Error(`shadowrocket/${row.code} lacks fresh, in-range, approved App Store evidence.`);
    }
  }
}

// Use the original verified observation time, never the audit or deployment
// time. Every current price must match the stage, approval and publication receipts.
export async function assertPaidAppPrices(client: Client, maxAgeDays: number) {
  const catalog = await checkPaidAppCatalog(client, true);
  if (catalog?.status !== "published" || !Number.isFinite(maxAgeDays) || maxAgeDays <= 0) {
    throw new Error("shadowrocket requires a published catalog and a finite freshness limit.");
  }
  const { rows } = await client.query<ApprovedPrice>(`
    WITH latest AS (
      -- Never select an older success if a hide or a broken refresh is newer.
      SELECT id, action, new_value->>'batch' AS batch FROM audit_logs
      WHERE target_type = 'product' AND target_id = $1
        AND action IN ('publish_shadowrocket','refresh_shadowrocket','hide_shadowrocket')
      ORDER BY created_at DESC FETCH FIRST 1 ROW WITH TIES
    ), events AS (
      SELECT log.*, jsonb_build_object(
        'owner', log.actor_id, 'dbUser', log.new_value->>'dbUser', 'noted', length(trim(log.note)) > 0,
        'batch', latest.batch, 'digest', log.new_value->>'digest',
        'approvalId', log.new_value->>'approvalId', 'observationId', log.new_value->>'observationId',
        'micros', EXTRACT(EPOCH FROM log.created_at) * 1000000
      ) AS evidence
      FROM audit_logs log JOIN latest ON log.new_value->>'batch' = latest.batch
      WHERE (log.target_type='product' AND log.target_id=$1)
        OR (log.target_type='price_observation' AND log.action='approve_price_observation')
    )
    SELECT c.code, rp.price_usd AS usd, rp.currency, rp.local_price, po.source_url,
      po.raw_payload->>'fx_rate' AS fx_rate, po.raw_payload->>'fx_fetched_at' AS fx_time,
      po.id AS observation_id, latest.action, stage.evidence AS stage,
      inspected.evidence AS inspection, intent.evidence AS intent, a.evidence AS approval,
      pub.evidence AS publication,
      (rp.product_id = $1 AND rp.plan_id = $2 AND c.is_supported
        AND rp.billing_platform = 'ios' AND rp.price_type = 'list_price'
        AND rp.data_quality = 'verified' AND rp.confidence_score >= 80
        AND rp.last_checked_at BETWEEN NOW() - ($3 * INTERVAL '1 day') AND NOW()
        AND rp.us_base_price = us.price_usd
        AND rp.diff_vs_us_percent = ROUND((rp.price_usd - us.price_usd)*100/NULLIF(us.price_usd,0), 2)
        AND s.source_key = 'apple-app-store' AND s.type = 'app_store'
        AND s.source_level = 'A' AND s.status = 'active' AND po.source_level = 'A'
        AND po.confidence_score = 88 AND po.confidence_score = rp.confidence_score AND po.anomaly_flag
        AND po.anomaly_reason = po.raw_payload->>'anomaly_reason'
        AND po.observed_at BETWEEN stage.created_at - INTERVAL '18 hours' AND stage.created_at
        AND (po.raw_payload #>> '{raw_snapshot,capturedAt}')::timestamptz = po.observed_at
        AND CASE WHEN po.currency = 'USD' THEN
          po.raw_payload->>'fx_source' = 'USD' AND po.raw_payload->'fx_id' = 'null'::jsonb
          AND (po.raw_payload->>'fx_fetched_at')::timestamptz = po.observed_at
          AND (po.raw_payload->>'fx_rate_date')::date = (po.observed_at AT TIME ZONE 'UTC')::date
        ELSE
          length(trim(po.raw_payload->>'fx_source')) > 0
          AND (po.raw_payload->>'fx_rate_date')::date <= stage.created_at::date
          AND (po.raw_payload->>'fx_id')::uuid IS NOT NULL
        END
        AND po.parser_version = 'shadowrocket-app-offer-v1'
        AND po.raw_payload->'review_only' = 'true'::jsonb
        AND po.raw_payload->>'promoted_region_price_id' = rp.id::text
        AND po.raw_payload->'raw_snapshot' @> jsonb_build_object(
          'appId', $4::text, 'developerId', $5::text, 'developer', $6::text,
          'planSpecSlug', $7::text, 'billingCycle', 'one_time', 'country', c.code,
          'observedCurrency', rp.currency, 'price', rp.local_price,
          'sourceUrl', po.source_url, 'finalUrl', po.source_url,
          'identityEvidence', 'SoftwareApplication.offers', 'parserVersion', po.parser_version)
        AND po.raw_payload #>> '{raw_snapshot,contentHash}' ~ '^[0-9a-f]{64}$'
        AND stage.actor_id::text = po.raw_payload->>'operator_id'
        AND stage.new_value->>'count' = '40'
        AND stage.new_value->'live' = to_jsonb(latest.action = 'refresh_shadowrocket')
        AND NOT EXISTS (SELECT 1 FROM events WHERE action='cancel_shadowrocket')
        AND stage.new_value->'observations' @> jsonb_build_array(jsonb_build_object('id',po.id,'code',c.code))
        AND inspected.new_value->>'count' = '40'
        AND EXISTS (SELECT 1 FROM admin_users u WHERE u.id = stage.actor_id
          AND u.role = 'owner' AND u.status = 'active')
        AND a.new_value->>'country' = c.code
        AND a.new_value->>'status' = 'approved'
        AND a.new_value->>'promotedRegionPriceId' = rp.id::text
        AND a.new_value->>'contentHash' = po.raw_payload #>> '{raw_snapshot,contentHash}'
        AND a.new_value->>'batch' = po.raw_payload->>'batch_id'
        AND pub.new_value->>'status' = 'published'
        AND pub.new_value->>'planId' = rp.plan_id::text
        AND pub.new_value->>'digest' = stage.new_value->>'digest'
      ) AS valid
    FROM region_prices rp CROSS JOIN latest
    JOIN countries c ON c.id = rp.country_id
    LEFT JOIN region_prices us ON us.product_id = rp.product_id AND us.plan_id = rp.plan_id
      AND us.billing_platform = rp.billing_platform AND us.price_type = rp.price_type
      AND us.country_id = (SELECT id FROM countries WHERE code = 'US') AND us.status = 'published'
    LEFT JOIN price_sources s ON s.id = rp.primary_source_id
    LEFT JOIN price_observations po ON po.product_id = rp.product_id AND po.plan_id = rp.plan_id
      AND po.country_id = rp.country_id AND po.source_id = rp.primary_source_id
      AND po.billing_platform = rp.billing_platform AND po.price_type = rp.price_type
      AND po.raw_price = rp.local_price AND po.currency = rp.currency AND po.converted_usd = rp.price_usd
      AND po.observed_at = rp.last_checked_at AND po.status = 'approved'
      AND po.raw_payload->>'batch_id' = latest.batch
    LEFT JOIN events a ON a.target_id = po.id AND a.target_type = 'price_observation'
      AND a.action = 'approve_price_observation'
    LEFT JOIN events stage ON stage.action = 'stage_shadowrocket'
    LEFT JOIN events inspected ON inspected.action = 'inspect_shadowrocket'
    LEFT JOIN events intent ON intent.action = 'authorize_us_shadowrocket'
    LEFT JOIN events pub ON pub.id = latest.id
    WHERE (rp.product_id = $1 OR rp.plan_id = $2) AND rp.status = 'published'`,
    [catalog.id, catalog.plan_id, maxAgeDays, app.id, app.developerId, app.provider, app.plan]);
  verifyPaidAppCoverage(rows);
  const { batch, digest } = rows[0].publication;
  const checked = await receipt(client, batch);
  if (checked.digest !== digest) throw new Error("shadowrocket staged evidence digest mismatch.");
}
