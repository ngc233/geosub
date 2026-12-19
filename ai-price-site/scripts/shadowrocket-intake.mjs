#!/usr/bin/env node
// Explicit controlled intake only. No dotenv, generic DATABASE_URL, supplied price files or scheduler.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { Client } from "pg";
import {
  collectShadowrocketPrices, shadowrocketCurrencies, shadowrocketPayload,
} from "../../geosub-backend/scripts/collect-shadowrocket-prices.mjs";
import { paidAppScope as app, purchaseSource, purchaseStorefronts } from "../lib/software-purchase-scope.ts";
import { shadowrocketMetadata } from "../lib/shadowrocket-metadata.ts";
import { receipt } from "./shadowrocket-quality.mts";
import { runShadowrocketReview } from "../lib/shadowrocket-review.mts";

const codes = purchaseStorefronts(app.slug, app.plan);
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const reviewed = new Set(["approve-us", "approve-rest", "publish"]);
const localDb = "geosub_collector_test_shadowrocket_b";

function requireThat(ok, code) {
  if (!ok) throw new Error(code);
}

export function parseCommand(args) {
  const [action, ...argv] = args;
  const options = ["target", "database", "port", "user", "batch", "actor", "reason", "confirm", "archive", "digest", "ids", "approval-id"];
  const { values, tokens } = parseArgs({ args: argv, tokens: true,
    options: Object.fromEntries(options.map(key => [key, { type: "string" }])) });
  requireThat(tokens.length === Object.keys(values).length, "duplicate_option");
  const { target, database, user, batch, actor, reason, confirm, archive, digest, ids } = values;
  const port = Number(values.port);
  requireThat(["init", "stage", "inspect", "hide", "cancel"].includes(action) || reviewed.has(action), "invalid_action");
  requireThat((target === "local" && database === localDb) ||
    (target === "production" && /^[a-z][a-z0-9_]{2,62}$/.test(database ?? "") && !/test|preview|local/.test(database)),
  "invalid_target");
  requireThat(/^[a-z][a-z0-9_]{1,62}$/.test(user ?? "") && Number.isInteger(port) && port > 0
    && port <= 65535 && String(port) === values.port, "invalid_connection");
  requireThat(/^SR-[0-9]{8}-[A-Z0-9-]{4,48}$/.test(batch ?? "") && uuid.test(actor ?? ""), "invalid_identity");
  requireThat(confirm === [target, database, port, action, batch].join("/") &&
    /^[^\u0000-\u001f\u007f]{8,240}$/u.test(reason?.trim() ?? ""), "explicit_confirmation_required");
  requireThat(action === "stage" ? archive && isAbsolute(archive) : archive === undefined, "invalid_archive");
  const approvalId = values["approval-id"];
  const signed = reviewed.has(action) || action === "cancel";
  requireThat(signed || action === "hide" ? /^APR-[A-Z0-9][A-Z0-9-]{3,63}$/.test(approvalId ?? "")
    : approvalId === undefined, "invalid_approval_id");
  requireThat(signed ? /^[a-f0-9]{64}$/.test(digest ?? "") : digest === undefined, "invalid_digest");
  const observationIds = ids?.split(",") ?? [];
  const count = action === "approve-us" ? 1 : action === "approve-rest" ? 39 : signed ? 40 : 0;
  requireThat(observationIds.length === count && new Set(observationIds).size === count &&
    observationIds.every(id => uuid.test(id)), "invalid_observation_ids");
  requireThat(codes.length === 40 && new Set(codes).size === 40 && codes.includes("US") && codes.includes("HK")
    && Object.keys(shadowrocketCurrencies).length === 40 && codes.every(code => shadowrocketCurrencies[code]),
  "unexpected_storefront_scope");
  return { action, target, database, port, user, batch, actorId: actor, reason, archive, digest, approvalId, observationIds };
}

// All network I/O happens before acquiring database locks. The collector validates exact URL,
// status, canonical, developer and the unique SoftwareApplication offer before returning dry_run.
async function capture(archive) {
  await mkdir(archive, { mode: 0o700 }); // Exclusive directory. Never consume stale files on retry.
  const summary = await collectShadowrocketPrices({
    countryCodes: codes, delayMs: 1000,
    fetchImpl: async (url, options) => {
      const response = await fetch(url, options);
      if (response.status !== 200 || response.redirected || response.url !== url) return response;
      const chunks = [];
      let length = 0;
      for await (const chunk of response.body) {
        length += chunk.byteLength;
        requireThat(length <= 5_000_000, "oversized_response");
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      requireThat(body.length > 0 && body.length <= 5_000_000 &&
        Buffer.from(body.toString("utf8")).equals(body), "invalid_response");
      const hash = createHash("sha256").update(body).digest("hex");
      await writeFile(join(archive, hash + ".html.gz"), gzipSync(body), { flag: "wx", mode: 0o600 });
      return { url, status: 200, redirected: false, text: async () => body.toString("utf8") };
    },
  });
  await writeFile(join(archive, "manifest.json"), JSON.stringify(summary), { mode: 0o600, flag: "wx" });
  const rejected = summary.results.filter(row => row.status !== "dry_run");
  if (rejected.length) console.error(JSON.stringify(rejected.map(({ countryCode, reason }) => ({ countryCode, reason }))));
  requireThat(summary.dry_run === 40 && !summary.failed, "incomplete_live_capture");
  return summary.results;
}

async function audit(db, cmd, productId, action, details) {
  const record = { batch: cmd.batch, dbUser: cmd.user, ...details };
  await db.query(`INSERT INTO audit_logs(actor_id,action,target_type,target_id,new_value,note)
    VALUES ($1,$2,'product',$3,$4,$5)`, [cmd.actorId, action, productId, record, cmd.reason]);
}

async function catalog(db, cmd) {
  const init = cmd.action === "init";
  const created = [];
  const find = async (sql, ids, create, params, label) => {
    const { rows } = await db.query(sql + " FOR UPDATE", ids);
    if (!rows.length && init) {
      created.push(label);
      return (await db.query(create + " RETURNING *", params)).rows[0];
    }
    requireThat(rows.length === 1, "catalog_cardinality");
    return rows[0];
  };
  const p = await find("SELECT * FROM products WHERE slug=$1 OR official_url=$2",
    [app.slug, purchaseSource("US")],
    `INSERT INTO products(slug,name,category,provider,description,official_url,status)
     VALUES($1,$2,'software',$3,$4,$5,'draft')`,
    [app.slug, app.name, app.provider, shadowrocketMetadata.zh.description, purchaseSource("US")], "product");
  const live = p.status === "published" && !init;
  requireThat(p.slug === app.slug && p.name === app.name && p.provider === app.provider &&
    p.category === "software" && p.official_url === purchaseSource("US") &&
    p.status === (live ? "published" : "draft"), "product_mismatch");
  const pl = await find("SELECT * FROM plans WHERE product_id=$1 OR slug=$2", [p.id, app.plan],
    `INSERT INTO plans(product_id,slug,name,billing_cycle,status,sort_order) VALUES ($1,$2,$3,'one_time','review',$4)`,
    [p.id, app.plan, app.name, app.sortOrder], "plan");
  const childStatus = live ? "published" : "review";
  requireThat(pl.slug === app.plan && pl.product_id === p.id && pl.name === app.name &&
    pl.billing_cycle === "one_time" && pl.sort_order === app.sortOrder && pl.status === childStatus, "plan_mismatch");
  const seoIds = [];
  for (const [locale, m] of Object.entries(shadowrocketMetadata)) {
    const seo = await find(`SELECT * FROM seo_meta WHERE (product_id=$1 AND locale=$2 AND plan_id IS NULL)
      OR canonical_url=$3`, [p.id, locale, m.canonicalUrl],
    `INSERT INTO seo_meta(product_id,locale,title,h1,description,canonical_url,status)
      VALUES ($1,$2,$3,$4,$5,$6,'review')`, [p.id, locale, m.title, m.h1, m.description, m.canonicalUrl], locale);
    requireThat(seo.product_id === p.id && !seo.plan_id && !seo.article_id && !seo.category_id && seo.locale === locale
      && seo.title === m.title && seo.description === m.description && seo.h1 === m.h1
      && seo.canonical_url === m.canonicalUrl && seo.status === childStatus, "seo_mismatch");
    seoIds.push(seo.id);
  }
  const { rows: sources } = await db.query(`SELECT id FROM price_sources WHERE source_key='apple-app-store'
    AND type='app_store' AND source_level='A' AND status='active' FOR SHARE`);
  requireThat(sources.length === 1, "missing_reviewed_source");
  const jobs = await db.query(`SELECT id FROM collector_jobs WHERE product_id=$1 OR job_config->>'app_store_id'=$2`,
    [p.id, app.id]);
  requireThat(!jobs.rowCount, "unexpected_collector");
  const result = { productId: p.id, planId: pl.id, sourceId: sources[0].id, seoIds };
  const { rows: receipts } = await db.query(`SELECT actor_id,new_value FROM audit_logs WHERE action='init_shadowrocket'
    AND target_type='product' AND target_id=$1 FOR SHARE`, [p.id]);
  if (!receipts.length && init) {
    await audit(db, cmd, p.id, "init_shadowrocket", { ...result, created });
  } else {
    const record = receipts[0]?.new_value;
    requireThat(receipts.length === 1 && !created.length && (!init || record.batch === cmd.batch)
      && record.planId === pl.id && record.sourceId === result.sourceId
      && JSON.stringify(record.seoIds) === JSON.stringify(seoIds), "launch_binding_mismatch");
    if (init) requireThat(receipts[0].actor_id === cmd.actorId, "operator_mismatch");
  }
  return { ...result, live, created, recorded: !receipts.length };
}

// The original init receipt binds catalogue IDs for the lifetime of the product.
// Each intake has a new immutable batch ID, even if the offer amounts did not change.
async function batchState(db, cmd, target) {
  const ids = [target.productId, target.planId, cmd.batch];
  const { rows: foreign } = await db.query(`SELECT id FROM price_observations
    WHERE (product_id=$1 OR plan_id=$2) AND status='pending'
      AND raw_payload->>'batch_id' IS DISTINCT FROM $3 LIMIT 1 FOR UPDATE`, ids);
  requireThat(!foreign.length, "other_pending_batch");
  const { rows: history } = await db.query(`SELECT action,actor_id,new_value FROM audit_logs
    WHERE target_id=$1 AND target_type='product' AND action IN
      ('stage_shadowrocket','inspect_shadowrocket','publish_shadowrocket','refresh_shadowrocket',
       'cancel_shadowrocket','hide_shadowrocket') ORDER BY created_at DESC FOR SHARE`, [target.productId]);
  const current = history.filter(row => row.new_value.batch === cmd.batch);
  const lastStage = history.find(row => row.action === "stage_shadowrocket");
  const state = await receipt(db, cmd.batch, true);
  if (!state.count) {
    requireThat(cmd.action === "stage" && !current.length, "no_staged_batch");
    // An all-approved draft awaiting publish is still an open batch.
    requireThat(!lastStage || history.some(row => row.new_value.batch === lastStage.new_value.batch &&
      ["publish_shadowrocket", "refresh_shadowrocket", "cancel_shadowrocket"].includes(row.action)),
    "unfinished_batch");
    const { rows: prices } = await db.query(`SELECT r.product_id,r.plan_id,r.status,r.price_type,
      r.billing_platform,c.code FROM region_prices r LEFT JOIN countries c ON c.id=r.country_id
      WHERE r.product_id=$1 OR r.plan_id=$2 FOR UPDATE OF r`, ids.slice(0, 2));
    const visibility = history.find(row => ["publish_shadowrocket","refresh_shadowrocket","hide_shadowrocket"]
      .includes(row.action));
    requireThat((target.live ? visibility && visibility.action !== "hide_shadowrocket"
      : !visibility || visibility.action === "hide_shadowrocket") &&
      (visibility ? prices.length === 40 : lastStage ? [0,1,40].includes(prices.length) : !prices.length) &&
      new Set(prices.map(r => r.code)).size === prices.length && prices.every(r =>
        r.product_id === target.productId && r.plan_id === target.planId && codes.includes(r.code)
        && (prices.length !== 1 || r.code === "US") && r.billing_platform === "ios"
        && r.price_type === "list_price" && r.status === (target.live ? "published" : "review")),
    "unexpected_price_history");
    return state;
  }
  const stages = current.filter(row => row.action === "stage_shadowrocket");
  const stage = stages[0];
  requireThat(stages.length === 1 && stage === lastStage && stage.new_value.digest === state.digest &&
    stage.actor_id === cmd.actorId && state.rows.every(row => row.evidence.operator_id === cmd.actorId
      && row.product_id === target.productId && row.plan_id === target.planId), "receipt_mismatch");
  const checked = current.filter(row => row.action === "inspect_shadowrocket");
  requireThat(!checked.length || (checked.length === 1 && checked[0].actor_id === cmd.actorId
    && checked[0].new_value.digest === state.digest), "inspection_mismatch");
  const closed = current.some(row => ["publish_shadowrocket","refresh_shadowrocket","hide_shadowrocket",
    "cancel_shadowrocket"].includes(row.action));
  if (cmd.action === "stage") {
    requireThat(!closed && state.rows.every(row => row.status === "pending"), "not_pending");
  } else if (cmd.action === "inspect") {
    if (!checked.length) {
      requireThat(!closed && state.rows.every(row => row.status === "pending"), "not_pending");
      await audit(db, cmd, target.productId, "inspect_shadowrocket", { digest: state.digest, count: 40 });
    }
  } else {
    requireThat(checked.length === 1, "inspection_required");
    requireThat(cmd.digest === state.digest, "review_digest_mismatch");
    if (cmd.action === "cancel") {
      requireThat(!closed && state.rows.every(row => cmd.observationIds.includes(row.id)), "invalid_cancellation");
    } else {
      requireThat(!current.some(row => row.action === "cancel_shadowrocket" || row.action === "hide_shadowrocket")
        && (closed || stage.new_value.live === target.live), "closed_or_withdrawn_batch");
    }
  }
  return state;
}

// A stale or refused intake must not permanently block the next capture.
// Preserve every observation and audit. Never modify an online baseline.
async function cancel(db, cmd, target, state) {
  const approved = state.rows.filter(row => row.status === "approved");
  const pending = state.rows.filter(row => row.status === "pending");
  requireThat(approved.length + pending.length === 40 && (!approved.length ||
    (!target.live && (approved.length === 40 || (approved.length === 1 && approved[0].code === "US")))),
  "invalid_cancellation");
  const details = { digest: state.digest, approvalId: cmd.approvalId };
  for (const row of pending) {
    await db.query("SELECT reject_price_observation($1::uuid,$2)", [row.id, cmd.reason]);
    await db.query(`INSERT INTO audit_logs(actor_id,action,target_type,target_id,new_value,note)
      VALUES ($1,'reject_price_observation','price_observation',$2,$3,$4)`,
    [cmd.actorId, row.id, { ...details, batch: cmd.batch, dbUser: cmd.user, status: "rejected" }, cmd.reason]);
  }
  if (approved.length) {
    const held = await db.query(`UPDATE region_prices r SET status='review' FROM price_observations o
      WHERE o.id=ANY($1::uuid[]) AND r.product_id=$2 AND r.plan_id=$3 AND r.status='published'
        AND o.raw_payload->>'promoted_region_price_id'=r.id::text AND o.observed_at=r.last_checked_at`,
    [approved.map(row => row.id), target.productId, target.planId]);
    requireThat(held.rowCount === approved.length, "cancellation_mismatch");
  }
  const result = { rejected: pending.length, retained: approved.length };
  await audit(db, cmd, target.productId, "cancel_shadowrocket", { ...details, ...result });
  return result;
}

// One statement selects all active quote rows under the same snapshot. No rate backfill or fallback.
async function storeBatch(db, cmd, target, offers) {
  const { rows } = await db.query(`SELECT c.id,c.code,c.currency AS national_currency,requests.currency,
    e.id AS fx_id,e.rate::float8 AS rate,e.source,e.rate_date::text AS rate_date,e.fetched_at,
    requests.captured BETWEEN now()-interval '18 hours' AND now() AS fresh
    FROM unnest($1::text[], $2::text[], $3::timestamptz[]) AS requests(code,currency,captured)
    JOIN countries c ON c.code=requests.code AND c.is_supported
    LEFT JOIN LATERAL (
      SELECT fx.* FROM latest_exchange_rates fx
      WHERE fx.base_currency='USD' AND fx.quote_currency=requests.currency
      ORDER BY fx.fetched_at DESC,fx.rate_date DESC,fx.source,fx.id LIMIT 1
    ) e ON true
    WHERE requests.currency='USD' OR (e.rate>0 AND length(trim(e.source))>0
      AND e.rate_date<=current_date AND e.fetched_at BETWEEN now()-interval '18 hours' AND now())
    ORDER BY c.code FOR SHARE OF c`,
  [codes, offers.map(o => o.currency), offers.map(o => o.capturedAt)]);
  requireThat(rows.length === 40, "missing_country_or_fresh_fx");
  for (const offer of offers) {
    const { countryCode, currency, capturedAt, sourceUrl, rawPrice } = offer;
    const row = rows.find(r => r.code === countryCode);
    requireThat(row?.fresh && row.currency === currency && sourceUrl === purchaseSource(countryCode), "invalid_storefront");
    const lock = await db.query("SELECT pg_try_advisory_xact_lock(hashtext($1)) AS acquired",
      ["shadowrocket-app-offer:" + countryCode]);
    requireThat(lock.rows[0].acquired, "storefront_busy");
    const fx = currency === "USD"
      ? { rate: 1, rate_date: capturedAt.slice(0, 10), source: "USD", fetched_at: capturedAt, fx_id: null } : row;
    const usd = Number((rawPrice / fx.rate).toFixed(2));
    requireThat(Number.isFinite(fx.rate) && fx.rate > 0 && usd > 0 && usd < 1e10, "invalid_conversion");
    const payload = {
      ...shadowrocketPayload(offer, capturedAt, row.national_currency, fx, usd),
      batch_id: cmd.batch, operator_id: cmd.actorId, fx_id: fx.fx_id, fx_rate: fx.rate,
      fx_source: fx.source, fx_fetched_at: fx.fetched_at,
    };
    await db.query(`INSERT INTO price_observations(product_id,plan_id,country_id,source_id,source_level,
      billing_platform,price_type,raw_price,currency,converted_usd,source_url,raw_payload,
      confidence_score,status,anomaly_flag,anomaly_reason,parser_version,observed_at)
      VALUES ($1,$2,$3,$4,'A','ios','list_price',$5,$6,$7,$8,$9,88,'pending',true,$10,$11,$12)`,
    [target.productId, target.planId, row.id, target.sourceId, rawPrice, currency, usd, sourceUrl, payload,
      payload.anomaly_reason, payload.parser, capturedAt]);
  }
  const state = await receipt(db, cmd.batch, true);
  requireThat(state.count === 40 && state.rows.every(row => row.status === "pending"), "incomplete_batch");
  const stale = await db.query(`SELECT 1 FROM price_observations o JOIN region_prices r
    ON r.plan_id=o.plan_id AND r.country_id=o.country_id
    WHERE o.plan_id=$1 AND o.raw_payload->>'batch_id'=$2 AND o.observed_at<=r.last_checked_at`,
  [target.planId, cmd.batch]);
  requireThat(!stale.rowCount, "non_monotonic_capture");
  await audit(db, cmd, target.productId, "stage_shadowrocket", {
    count: 40, live: target.live, digest: state.digest, observations: state.rows.map(({ id, code }) => ({ id, code })),
  });
  return { inserted: 40, digest: state.digest };
}

async function execute(db, cmd, offers) {
  const { rows: [locks] } = await db.query(`SELECT pg_try_advisory_xact_lock(
    hashtextextended('geosub_app_store_stability_auto_review',0)) AS acquired`);
  requireThat(locks.acquired, "review_busy");
  if (cmd.action === "hide") return runShadowrocketReview(db, cmd);
  const target = await catalog(db, cmd);
  if (cmd.action === "init") return target;
  const state = await batchState(db, cmd, target);
  if (cmd.action === "inspect") return inspect(db, cmd.batch, state);
  if (cmd.action === "cancel") return cancel(db, cmd, target, state);
  if (cmd.action === "stage") {
    if (state.count) return { inserted: 0, digest: state.digest };
    if (!offers) return { needCollection: true };
    return storeBatch(db, cmd, target, offers);
  }
  requireThat(state.count === 40, "no_pending_batch");
  return runShadowrocketReview(db, cmd);
}

async function inspect(db, batch, state) {
  const { rows: [catalogue] } = await db.query(`SELECT p.id,p.status,pl.id AS plan_id,pl.status AS plan_status,
    (SELECT jsonb_object_agg(locale,status) FROM seo_meta WHERE product_id=p.id) AS seo,
    (SELECT count(*)::int FROM collector_jobs WHERE product_id=p.id) AS jobs,
    (SELECT count(*)::int FROM region_prices WHERE product_id=p.id AND status='published') AS formal,
    (SELECT count(*)::int FROM region_prices WHERE product_id=p.id) AS retained,
    (SELECT array_agg(action ORDER BY created_at) FROM audit_logs WHERE target_id=p.id
      AND target_type='product' AND new_value->>'batch'=$2) AS actions
    FROM products p LEFT JOIN plans pl ON pl.product_id=p.id AND pl.slug=$3 WHERE p.slug=$1`,
  [app.slug, batch, app.plan]);
  return { catalogue: catalogue ?? null, ...state };
}

async function transaction(db, cmd, offers) {
  await db.query("BEGIN");
  try {
    await db.query("SET LOCAL search_path = pg_catalog, public, pg_temp");
    await db.query("SET LOCAL lock_timeout = '3s'");
    await db.query("SET LOCAL statement_timeout = '15s'");
    const { rows } = await db.query(`SELECT current_database() AS db,session_user AS login,current_user AS role
      FROM admin_users WHERE id=$1 AND status='active' AND role='owner' FOR SHARE`, [cmd.actorId]);
    requireThat(rows[0]?.db === cmd.database && rows[0].login === cmd.user && rows[0].role === cmd.user, "unauthorized_target");
    const result = await execute(db, cmd, offers);
    await db.query("COMMIT");
    return result;
  } catch (err) {
    await db.query("ROLLBACK").catch(() => {});
    throw err;
  }
}

async function main() {
  const cmd = parseCommand(process.argv.slice(2));
  const password = process.env.SHADOWROCKET_DB_PASSWORD;
  requireThat(password && !process.env.PGOPTIONS, "missing_explicit_credentials");
  const db = new Client({ host: "127.0.0.1", port: cmd.port, database: cmd.database, user: cmd.user,
    password, application_name: "geosub-shadowrocket", connectionTimeoutMillis: 5000 });
  try {
    await db.connect();
    // Session lock covers collection without keeping an open transaction during network requests.
    {
      const { rows } = await db.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired",
        ["geosub:shadowrocket:first-launch"]);
      requireThat(rows[0]?.acquired, "batch_busy");
    }
    let result = await transaction(db, cmd);
    if (result.needCollection) result = await transaction(db, cmd, await capture(cmd.archive));
    console.log(JSON.stringify({ action: cmd.action, batch: cmd.batch, ...result }));
  } finally {
    await db.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    // No driver messages, SQL parameters, connection strings or raw responses in operator logs.
    const code = error instanceof Error && /^[a-z_]{3,64}$/.test(error.message)
      ? error.message : /^[A-Z0-9_]{3,48}$/.test(error?.code) ? error.code : "command_failed";
    console.error(JSON.stringify({ error: code }));
    process.exitCode = 1;
  });
}
