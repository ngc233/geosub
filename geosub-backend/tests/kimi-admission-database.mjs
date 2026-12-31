import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { samples } from "./fixtures/kimi-storefront-prices.mjs";
import { readSnapshot, report } from "../scripts/report-collector-health.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const app = path.join(root, "ai-price-site");
const scripts = path.join(root, "geosub-backend/scripts");
const catalog = JSON.parse(readFileSync(new URL("../data/product-plan-specs.json", import.meta.url))).kimi;
const scope = catalog.review_storefront;
const dsn = process.env.GEOSUB_IDENTITY_TEST_DATABASE_URL;

// Keep the actual Apple parser, PS dispatcher, writes and review functions.
// Substitute only the HTTP transport, even for failed requests. No live IAPs.
function storefrontFixture() {
  globalThis.fetch = async url => {
    const { hostname, pathname } = new URL(url);
    const code = pathname.split("/")[1];
    if (hostname !== "apps.apple.com" || !pathname.endsWith("/id6826112518")) throw Error("Wrong URL");
    if (process.env.KIMI_OUTAGE === code) throw Error("Simulated timeout");
    const local = JSON.parse(process.env.KIMI_PRICES)[code.toUpperCase()];
    const items = ["Plus", "Pro", "Max", "Ultra"].flatMap(name => [name, name + " Annual Plan"])
      .map(leadingText => ({
        $kind: "textPair", leadingText, trailingText: code === "us" && leadingText.startsWith("Plus")
          ? (leadingText === "Plus" ? "$19.00" : "$180.99") : local,
      }));
    const page = { $kind: "ShelfBasedProductPage", canonicalURL: url, isIncomplete: false,
      lockup: { adamId: "6826112518", bundleId: "com.moonshot.kimichat-oversea" },
      developerAction: { title: "NOVASCENT PRIVATE LIMITED",
        destination: { id: "6825736926", storefront: code, $kind: "DeveloperPageIntent" } },
      shelfMapping: { information: { id: "information", itemCount: { type: "all" },
        items: [{ title: "In-App Purchases", items }] } } };
    return { url, status: 200, text: async () => "<script>" + JSON.stringify(page) + "</script>" };
  };
}

test("US Plus admission survives retries and global review without publishing or touching legacy prices",
  { skip: !dsn }, async t => {
    const url = new URL(dsn);
    assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && !url.search && !url.hash);
    assert.match(url.pathname, /^\/geosub_identity_test(?:_\w+)?$/);
    // The runner opens multiple connections and performs global housekeeping.
    // Use a dedicated migrated database, never the caller's tables.
    const { Client } = createRequire(path.join(app, "package.json"))("pg");
    const admin = new Client({ connectionString: dsn });
    const name = "geosub_kimi_test_" + randomUUID().replaceAll("-", "");
    await admin.connect();
    try {
      await admin.query("CREATE DATABASE " + name);
    } catch (error) {
      await admin.end();
      throw error;
    }
    url.pathname = "/" + name;
    const db = new Client({ connectionString: url.href });
    const temp = mkdtempSync(path.join(tmpdir(), "kimi-admission-"));
    t.after(async () => {
      try {
        await db.end();
        await admin.query("DROP DATABASE " + name);
      } finally {
        await admin.end();
        rmSync(temp, { recursive: true, force: true });
      }
    });
    const mock = path.join(temp, "storefront.mjs");
    writeFileSync(mock, "(" + storefrontFixture.toString() + ")();");
    function run(command, args, extra = {}, expected = 0) {
      const result = spawnSync(command, args, { cwd: app, encoding: "utf8", timeout: 90000,
        env: { ...process.env, DATABASE_URL: url.href, GEOSUB_PLAN_CHECK_PRODUCTS: "kimi", ...extra } });
      assert.ifError(result.error);
      assert.equal(result.status, expected, (result.stdout + result.stderr).slice(-1800));
      return result.stdout + result.stderr;
    }
    run(process.execPath, ["scripts/migrate-database.cjs"], { GEOSUB_SCHEMA_MODE: "complete-schema" });
    await db.connect();
    await db.query("INSERT INTO products (slug, name, status) VALUES ('kimi', 'Kimi', 'published')");
    await db.query(`INSERT INTO price_sources (source_key, name, source_level, type, provider)
      VALUES ('apple-app-store', 'Apple App Store', 'A', 'app_store', 'Apple')`);
    for (const [code, , currency] of samples) {
      await db.query("INSERT INTO countries (code, name_en, name_zh, currency) VALUES ($1,$1,$1,$2)", [code, currency]);
    }
    const config = { collector_kind: "app_store", app_store_id: scope.app_store_id,
      collector_runtime: "mjs", country_codes: scope.country_codes };
    const { rows: [job] } = await db.query(`INSERT INTO collector_jobs (product_id, source_id, job_type, schedule, job_config)
      SELECT p.id, s.id, 'ai_pricing', 'daily', $1 FROM products p CROSS JOIN price_sources s
      WHERE p.slug='kimi' AND s.source_key='apple-app-store' RETURNING id`, [config]);
    async function addPlan(plan, cycle, state) {
      await db.query(`INSERT INTO plans (product_id,slug,name,billing_cycle,status,sort_order)
        SELECT id,$1,$2,$3,$4,$5 FROM products WHERE slug='kimi'`,
      [plan.slug, plan.name, cycle, state, plan.sort_order]);
    }
    for (const plan of catalog.plans) await addPlan(plan, plan.billing_cycle ?? "monthly", "published");
    await db.query(`INSERT INTO region_prices (product_id,plan_id,country_id,local_price,currency,price_usd,
        billing_platform,status,last_checked_at)
      SELECT pl.product_id,pl.id,c.id,25,'USD',25,'ios','review',now()-interval '30 days'
      FROM plans pl JOIN products p ON p.id=pl.product_id CROSS JOIN countries c
      WHERE p.slug='kimi' AND c.code='US'`);
    const history = async () => (await db.query(`SELECT pl.slug, rp.* FROM region_prices rp
      JOIN plans pl ON pl.id=rp.plan_id JOIN products p ON p.id=pl.product_id WHERE p.slug='kimi' ORDER BY pl.slug`)).rows;
    const legacy = await history();
    assert.equal(legacy.length, 4);
    async function collect(country, outage = "") {
      run("pwsh", ["-NoProfile", "-NonInteractive", "-File", path.join(scripts, "run-collector-jobs.ps1"),
        "-JobId", job.id, "-Force", ...(country ? ["-CountryCodes", country] : [])], {
        GEOSUB_APP_STORE_REQUEST_DELAY_MS: "250", GEOSUB_APP_STORE_CACHE_DIR: temp,
        NODE_OPTIONS: "--import=" + pathToFileURL(mock).href, KIMI_OUTAGE: outage,
        KIMI_PRICES: JSON.stringify(Object.fromEntries(samples.map(([code, price]) => [code, price]))),
      }, outage ? 1 : 0);
      const { rows: [receipt] } = await db.query(`SELECT status,raw_payload FROM collector_job_runs
        WHERE job_id=$1 ORDER BY started_at DESC LIMIT 1`, [job.id]);
      assert.equal(receipt.status, outage ? "failed" : "succeeded");
      return receipt.raw_payload;
    }
    assert.equal((await collect("US")).collection_outcome, "kimi_review_only");
    assert.equal((await db.query("SELECT * FROM price_observations")).rowCount, 0);
    for (const rule of scope.observation_admission.plans) {
      await addPlan(scope.plans.find(p => p.slug === rule.slug), rule.billing_cycle, "review");
    }
    const full = await collect();
    assert.deepEqual([full.collection_outcome, full.matched_items, full.matched_storefronts,
      full.admitted_items, full.admitted_storefronts, full.candidate_items, full.candidate_storefronts,
      full.inserted_observation_count, full.published_price_count], ["kimi_us_plus_pending",312,39,2,1,310,39,2,0]);
    const us = full.review_storefronts.find(s => s.country_code === "US");
    assert.equal(us.items.filter(i => !i.admitted).length, 6);
    assert.deepEqual(full.collection_evidence.verified_country_codes, []);
    const coverage = report(await readSnapshot(db)).coverage.find(row => row.product === "kimi");
    assert.deepEqual([coverage.event, coverage.effective, coverage.admitted_items, coverage.candidate_items,
      coverage.inserted_observation_count], ["pending_review", 0, 2, 310, 2]);
    t.diagnostic("39 stores, 312 matches, 2 held US observations, 310 candidates, 0 published");
    const fail = await collect("US", "us");
    assert.deepEqual(fail.transient_country_codes, ["US"]);
    const replay = await collect("US");
    assert.deepEqual([replay.inserted_observation_count, replay.skipped_observation_count], [0, 2]);
    const partial = await collect("US,CA", "ca");
    assert.deepEqual([partial.collection_outcome, partial.transient_country_codes, partial.admitted_items,
      partial.candidate_items, partial.inserted, partial.skipped], ["partial_success", ["CA"], 2, 6, 0, 2]);
    const retry = await collect("CA");
    assert.deepEqual([retry.collection_outcome, retry.admitted_items, retry.candidate_items], ["kimi_review_only", 0, 8]);
    const held = await db.query(`SELECT pl.slug, pl.billing_cycle, o.raw_price::float8, o.converted_usd::float8
      FROM price_observations o JOIN plans pl ON pl.id=o.plan_id ORDER BY pl.slug`);
    assert.deepEqual(held.rows, [
      { slug: "ios-plus", billing_cycle: "monthly", raw_price: 19, converted_usd: 19 },
      { slug: "ios-plus-yearly", billing_cycle: "yearly", raw_price: 180.99, converted_usd: 180.99 },
    ]);
    run(process.execPath, ["scripts/check-product-plan-specs.cjs"]);
    db.on("notice", n => { if (n.message.startsWith("PASS:")) t.diagnostic(n.message); });
    await db.query(readFileSync(new URL("./kimi-publication-hold.sql", import.meta.url), "utf8"));
    assert.deepEqual(await history(), legacy);
    t.diagnostic("US timeout + forced retry added no samples, all four historical price rows unchanged");
    // Deliberate contamination in this disposable database must stop both
    // the directory gate and a fresh collector before it makes any request.
    await db.query("UPDATE price_observations SET status='pending' WHERE raw_price=19");
    const blocked = /unisolated observations or prices/;
    assert.match(run(process.execPath, ["scripts/check-product-plan-specs.cjs"], {}, 1), blocked);
    assert.match(run(process.execPath, [path.join(scripts, "collect-app-store-prices.mjs"), "--product-slug", "kimi",
      "--app-id", scope.app_store_id, "--country-codes", "US"], { NODE_OPTIONS: "--import=" + pathToFileURL(mock).href }, 1), blocked);
  });
