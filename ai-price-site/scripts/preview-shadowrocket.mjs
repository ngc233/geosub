// Local integration fixture. Pass a directory of reviewed Apple captures and a disposable DB.
// The real collector never approves observations or opens a DB connection.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { shadowrocketMetadata } from "../lib/shadowrocket-metadata.ts";
import { purchaseStorefronts, paidApp } from "../lib/software-purchase-scope.ts";
import { stageShadowrocketOffer } from "../../geosub-backend/scripts/collect-shadowrocket-prices.mjs";

const dbName = "geosub_collector_test_shadowrocket";
const root = fileURLToPath(new URL("../../geosub-backend/sql/backfill/", import.meta.url));
const dbUrl = new URL(process.env.DATABASE_URL);
assert.equal(dbUrl.hostname, "127.0.0.1");
assert.equal(dbUrl.pathname, "/" + dbName);
assert.equal(dbUrl.search, "");
const conn = { connectionString: dbUrl.href };
const client = new Client(conn);
const [, , dir, captureDir, action] = process.argv;
assert.ok(dir && captureDir && ["stage","check-preview"].includes(action),
  "Expected evidence directory, captures directory and stage or check-preview");
const load = file => JSON.parse(readFileSync(resolve(dir, file), "utf8"));
const rows = load("offers.json");
const live = load("dryrun.json").results;
const codes = [...purchaseStorefronts(paidApp.slug, paidApp.plan)];
const expected = new Map(rows.map(row => [row.code,row]));
const samples = new Map();
for (const code of codes) {
  const row = expected.get(code);
  const match = live.filter(item => item.countryCode === code);
  assert.equal(match.length, 1);
  const offer = match[0];
  assert.equal(offer.status, "dry_run");
  assert.equal(offer.sourceUrl, row.url);
  assert.equal(offer.currency, row.currency);
  assert.equal(offer.rawPrice, Number(row.local));
  const html = gunzipSync(readFileSync(resolve(captureDir, code + ".gz"))).toString("utf8");
  samples.set(code, { countryCode: code, capturedAt: offer.capturedAt, finalUrl: offer.sourceUrl, html });
}

const query = (sql, params) => client.query(sql, params).then(res => res.rows);
async function initialize() {
  await query("BEGIN");
  const [existing] = await query("SELECT COUNT(*)::int AS n FROM products");
  if (!existing.n) {
    for (const table of ["countries","price_sources","exchange_rates","collector_jobs"]) {
      const [count] = await query("SELECT COUNT(*)::int AS n FROM " + table);
      assert.equal(count.n, 0, "Expected a newly migrated database");
    }
    await query(readFileSync(resolve(root, "014_app_store_country_coverage.sql"),"utf8"));
    for (const {code, name} of rows) {
      await query("UPDATE countries SET name_zh=$1 WHERE code=$2", [name, code]);
    }
    await query(`INSERT INTO price_sources(source_key,name,source_level,type,provider,base_url)
      VALUES ('apple-app-store','App Store','A','app_store','Apple','https://apps.apple.com')`);
    const [product] = await query(`INSERT INTO products(slug,name,category,provider,description,official_url,status)
      VALUES ('shadowrocket','Shadowrocket','software','Shadow Launch Technology Limited',$1,$2,'draft') RETURNING id`,
      [shadowrocketMetadata.zh.description, expected.get("US").url]);
    await query(`INSERT INTO plans(product_id,slug,name,billing_cycle,status)
      VALUES ($1,'shadowrocket-one-time','Shadowrocket','one_time','review')`, [product.id]);
    for (const [locale, meta] of Object.entries(shadowrocketMetadata)) {
      await query(`INSERT INTO seo_meta(product_id,locale,title,h1,description,canonical_url,status)
        VALUES($1,$2,$3,$4,$5,$6,'review')`, [product.id, locale, meta.title, meta.h1, meta.description, meta.canonicalUrl]);
    }
    const quotes = new Map(rows.map(row => [row.currency, row]));
    const usd = expected.get("US");
    quotes.set("CNY",{fx:usd.rateCNY,fxDate:usd.cnyDate,provider:"frankfurter"});
    for (const [code, quote] of quotes) {
      if (code === "USD") continue;
      assert.ok(Number(quote.fx) > 0);
      const checked = load("fx-times.json")[quote.provider];
      const reference = load(quote.provider === "frankfurter" ? "primary.json" : "secondary.json");
      assert.equal(+quote.fx, reference.rates[code]);
      await query(`INSERT INTO exchange_rates(base_currency,quote_currency,rate,source,rate_date,fetched_at,is_latest)
        VALUES ('USD',$1,$2,$3,$4,$5,TRUE)`, [code, quote.fx, quote.provider, quote.fxDate, checked]);
    }
  }
  await query("COMMIT");
}

async function stage() {
  await initialize();
  const other = new Client(conn);
  await other.connect();
  try {
    await other.query("BEGIN");
    await other.query("SELECT pg_advisory_xact_lock(hashtext('shadowrocket-app-offer:US'))");
    assert.equal((await stageShadowrocketOffer(client, samples.get("US"))).status, "lock_busy");
  } finally {
    await other.query("ROLLBACK");
    await other.end();
  }
  let inserted = 0;
  for (const [code, sample] of samples) {
    const result = await stageShadowrocketOffer(client, sample);
    assert.equal(result.contentHash, live.find(item => item.countryCode === code).contentHash);
    if (result.status === "inserted") inserted++;
    assert.equal((await stageShadowrocketOffer(client, sample)).status, "skipped");
  }
  const [state] = await query(`SELECT COUNT(*)::int AS pending,
    (SELECT count(*)::int FROM region_prices) AS formal, (SELECT count(*)::int FROM collector_jobs) AS jobs
    FROM price_observations WHERE anomaly_flag AND status='pending'`);
  assert.deepEqual(state,{pending:codes.length,formal:0,jobs:0});
  console.log(JSON.stringify({...state,inserted,replaySkipped:codes.length,lockBusy:true}));
}

async function checkPreview() {
  await query("BEGIN");
  const pending = await query(`SELECT po.*, c.code FROM price_observations po
    JOIN countries c ON c.id=po.country_id JOIN products p ON p.id=po.product_id
    JOIN plans pl ON pl.id=po.plan_id AND pl.product_id=p.id
    WHERE po.status='pending' AND po.anomaly_flag AND po.parser_version='shadowrocket-app-offer-v1'
    AND p.slug='shadowrocket' AND p.status='draft' AND pl.status='review' AND pl.billing_cycle='one_time'
    AND pl.slug='shadowrocket-one-time' AND po.billing_platform='ios' AND po.price_type='list_price'
    ORDER BY (c.code='US') DESC, c.code FOR UPDATE OF po`);
  assert.equal(pending.length,codes.length);
  assert.deepEqual(new Set(pending.map(item => item.code)), new Set(codes));
  for (const item of pending) {
    const record = expected.get(item.code);
    assert.equal(item.source_url,record.url);
    assert.equal(Number(item.raw_price), Number(record.local));
    assert.equal(item.currency,record.currency);
    assert.ok(Math.abs(Number(item.converted_usd) - Number(record.usd)) <= .00501);
    assert.equal(item.raw_payload.raw_snapshot.contentHash, live.find(o => o.countryCode === item.code).contentHash);
    await query("SELECT approve_price_observation($1)", [item.id]);
  }
  const [state] = await query(`SELECT COUNT(*)::int AS verified,
    (SELECT count(*)::int FROM collector_jobs) AS jobs
    FROM region_prices WHERE status='published' AND data_quality='verified'
    AND billing_platform='ios' AND price_type='list_price' AND us_base_price=$1`, [expected.get("US").local]);
  assert.deepEqual(state, {verified:codes.length, jobs:0});
  const id=pending[0].product_id;
  await query("UPDATE products SET status='published' WHERE id=$1", [id]);
  await query("UPDATE plans SET status='published' WHERE id=$1 AND product_id=$2", [pending[0].plan_id,id]);
  await query("UPDATE seo_meta SET status='published' WHERE product_id=$1", [id]);
  await query("COMMIT");
  console.log(JSON.stringify({...state,disposableOnly:true}));
}
await client.connect();
try {
  const [db] = await query("SELECT current_database() AS name, inet_server_addr()::text AS host");
  assert.deepEqual(db, {name:dbName, host:"127.0.0.1/32"});
  if (action === "stage") await stage();
  else await checkPreview();
} finally {
  await client.end();
}
