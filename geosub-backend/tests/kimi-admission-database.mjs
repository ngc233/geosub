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
// Fake only storefront HTTP and its capture clock. No live IAPs or sleeps
// between rounds, and no changes to the database's observation timestamps.
function storefrontFixture() {
  // No real storefront is contacted, so omit the inter-request throttle.
  const sleep = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...args) => sleep(fn, ms === 250 ? 0 : ms, ...args);
  const NativeDate = Date;
  const hours = Number(process.env.KIMI_HOURS_AGO);
  if (hours) globalThis.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [NativeDate.now() - hours * 3600000])); }
  };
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
    if (code === "us" && process.env.KIMI_INVALID === "identity") page.lockup.adamId = "6474233312";
    if (code === "us" && process.env.KIMI_INVALID === "offers") {
      items.find(item => item.leadingText === "Plus").trailingText = "$22.81";
      items.find(item => item.leadingText === "Plus Annual Plan").billingCycle = "monthly";
    }
    return { url, status: 200, text: async () => "<script>" + JSON.stringify(page) + "</script>" };
  };
}

test("US Plus publishes on the third distinct scheduled sample, preserving holds, candidates and legacy prices",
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
        env: { ...process.env, DATABASE_URL: url.href, ADMIN_DATABASE_URL: url.href,
          GEOSUB_CONTENT_DISTRIBUTION: "", GEOSUB_PLAN_CHECK_PRODUCTS: "kimi", ...extra } });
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
      WHERE p.slug='kimi'`);
    const history = async () => (await db.query(`SELECT pl.slug, rp.* FROM region_prices rp
      JOIN plans pl ON pl.id=rp.plan_id JOIN products p ON p.id=pl.product_id WHERE p.slug='kimi'
      AND pl.slug = ANY($1::text[]) ORDER BY pl.slug, rp.country_id`, [catalog.plans.map(p => p.slug)])).rows;
    const legacy = await history();
    assert.equal(legacy.length, 156);
    async function collect({ country, outage = "", hoursAgo = 0, invalid = "" } = {}) {
      const failed = Boolean(outage) || invalid === "identity";
      // Put the regular job ahead of automatically queued legacy repairs.
      if (!country) await db.query("UPDATE collector_jobs SET next_run_at=now()-interval '1 day' WHERE id=$1", [job.id]);
      run("pwsh", ["-NoProfile", "-NonInteractive", "-File", path.join(scripts, "run-collector-jobs.ps1"),
        ...(country ? ["-JobId", job.id, "-Force", "-CountryCodes", country] : ["-Limit", "1"])], {
        KIMI_HOURS_AGO: String(hoursAgo), KIMI_INVALID: invalid,
        GEOSUB_APP_STORE_REQUEST_DELAY_MS: "250", GEOSUB_APP_STORE_CACHE_DIR: temp,
        NODE_OPTIONS: "--import=" + pathToFileURL(mock).href, KIMI_OUTAGE: outage,
        KIMI_PRICES: JSON.stringify(Object.fromEntries(samples.map(([code, price]) => [code, price]))),
      }, failed ? 1 : 0);
      const { rows: [receipt] } = await db.query(`SELECT status,raw_payload FROM collector_job_runs
        WHERE job_id=$1 ORDER BY started_at DESC LIMIT 1`, [job.id]);
      assert.equal(receipt.status, failed ? "failed" : "succeeded");
      return receipt.raw_payload;
    }
    assert.equal((await collect({ country: "US" })).collection_outcome, "kimi_review_only");
    assert.equal((await db.query("SELECT * FROM price_observations")).rowCount, 0);
    for (const rule of scope.observation_admission.plans) {
      await addPlan(scope.plans.find(p => p.slug === rule.slug), rule.billing_cycle, "review");
    }

    // Reproduce the pre-upgrade hold in this disposable database. The old SQL
    // regression starts from one row per plan and rolls back all its controls.
    const addHolds = age => db.query(`
      INSERT INTO price_observations (product_id,plan_id,country_id,source_id,source_level,raw_price,
        currency,converted_usd,billing_platform,price_type,confidence_score,observed_at,status,anomaly_flag,raw_payload)
      SELECT p.product_id,p.id,c.id,s.id,'A',a.amount,'USD',a.amount,'ios','list_price',88,
        now()-make_interval(hours=>$1),'ignored',true,jsonb_build_object(
          'app_store_id','6826112518','developer_id','6825736926','bundle_id','com.moonshot.kimichat-oversea',
          'item_name',a.title,'raw_snapshot',jsonb_build_object('billingCycle',p.billing_cycle),
          'publication_eligible',false,'purchase_eligibility','unknown','auto_review_decision','ignored',
          'auto_review_reason_code','kimi_publication_hold')
      FROM plans p JOIN (VALUES ('ios-plus','Plus',19.00),('ios-plus-yearly','Plus Annual Plan',180.99))
        AS a(slug,title,amount) ON p.slug=a.slug CROSS JOIN countries c CROSS JOIN price_sources s
      WHERE c.code='US' AND s.source_key='apple-app-store'`, [age]);
    await addHolds(12);
    db.on("notice", n => { if (n.message.startsWith("PASS:")) t.diagnostic(n.message); });
    await db.query(readFileSync(new URL("./kimi-publication-hold.sql", import.meta.url), "utf8"));
    await addHolds(9);
    const readHolds = async () => (await db.query(`SELECT * FROM price_observations
      WHERE raw_payload->>'auto_review_reason_code'='kimi_publication_hold' ORDER BY id`)).rows;
    const holds = await readHolds();
    assert.equal(holds.length, 4);
    const gateSql = readFileSync(path.join(scripts, "../deploy/linux-arm64/post-deploy-check.sh"), "utf8")
      .match(/app_store_product_gaps="\$\(psql_scalar "(WITH tracked AS [^"]+;)"/)[1];
    const gaps = async () => Number((await db.query(gateSql)).rows[0].count);
    // Kimi is the only product. Run the actual sitemap builder's budget check
    // before and after publication, with observe mode as a positive control.
    assert.deepEqual((await db.query("SELECT slug FROM products")).rows, [{ slug: "kimi" }]);
    function sitemapCount(mode) {
      const output = run(process.execPath, ["--conditions=react-server", "--experimental-strip-types",
        "scripts/check-sitemap-budget.mts"], { SEO_PRODUCT_QUALITY_GATE: mode });
      assert.match(output, /Sitemap budget check passed/);
      return Number(output.match(/"productPlanPages":\s*"(\d+)\//)[1]);
    }
    assert.equal(await gaps(), 1);
    assert.equal(sitemapCount("enforce"), 0);
    const manual = await collect({ country: "US" });
    assert.deepEqual([manual.collection_outcome, manual.inserted], ["kimi_review_only", 0]);
    const fail = await collect({ country: "US", outage: "us" });
    assert.deepEqual(fail.transient_country_codes, ["US"]);
    assert.equal((await collect({ country: "US" })).inserted, 0);
    const wrongApp = await collect({ invalid: "identity" });
    assert.deepEqual(wrongApp.transient_country_codes, ["US"]);
    assert.equal((await collect({ country: "US" })).inserted, 0);
    const offers = await collect({ invalid: "offers" });
    assert.deepEqual([offers.collection_outcome, offers.inserted, offers.admitted_items], ["kimi_review_only", 0, 0]);
    const partial = await collect({ outage: "ca" });
    assert.deepEqual([partial.collection_outcome, partial.transient_country_codes, partial.admitted_items,
      partial.candidate_items, partial.inserted], ["partial_success", ["CA"], 0, 304, 0]);
    const retry = await collect({ country: "CA" });
    assert.deepEqual([retry.collection_outcome, retry.admitted_items, retry.candidate_items], ["kimi_review_only", 0, 8]);
    assert.equal((await db.query("SELECT * FROM price_observations")).rowCount, 4);

    t.diagnostic("manual, wrong app, out-of-range monthly, wrong annual period and partial batch: no new rows");

    for (const round of [1, 2, 3]) {
      const hoursAgo = 4 * (3 - round);
      const full = await collect({ hoursAgo });
      const published = round === 3 ? 2 : 0;
      assert.equal(full.cold_start_waiting_groups ?? 0, published ? 0 : 2);
      assert.deepEqual([full.collection_outcome, full.matched_items, full.matched_storefronts,
        full.admitted_items, full.admitted_storefronts, full.candidate_items, full.candidate_storefronts,
        full.inserted_observation_count, full.published_price_count], ["kimi_us_plus_stability",312,39,2,1,310,39,2,published]);
      const us = full.review_storefronts.find(s => s.country_code === "US");
      assert.equal(us.items.filter(i => !i.admitted).length, 6);
      assert.deepEqual(full.review_outcome.verified_country_codes, published ? ["US"] : []);
      const coverage = report(await readSnapshot(db)).coverage.find(row => row.product === "kimi");
      assert.deepEqual([coverage.event, coverage.effective, coverage.admitted_items, coverage.candidate_items,
        coverage.inserted_observation_count], [published ? "ok" : "pending_review", published ? 1 : 0, 2, 310, 2]);
      const state = await db.query(`SELECT pl.slug,pl.status,o.status AS observation,
          o.raw_payload->>'auto_review_reason_code' AS reason, count(*)::int AS samples,
          count(DISTINCT o.raw_payload->>'scheduled_run_id')::int AS runs
        FROM price_observations o JOIN plans pl ON pl.id=o.plan_id
        WHERE o.id <> ALL($1::uuid[]) GROUP BY 1,2,3,4 ORDER BY 1`, [holds.map(o => o.id)]);
      assert.deepEqual(state.rows, ["ios-plus","ios-plus-yearly"].map(slug => ({
        slug, status: published ? "published" : "review", observation: published ? "approved" : "pending",
        reason: published ? "app_store_three_sample_consensus" : "waiting_for_more_app_store_samples",
        samples: round, runs: round,
      })));
      const prices = await db.query(`SELECT pl.slug,c.code,rp.billing_platform,rp.currency,rp.local_price::float8,rp.data_quality
        FROM region_prices rp JOIN plans pl ON pl.id=rp.plan_id JOIN countries c ON c.id=rp.country_id
        WHERE rp.status='published' ORDER BY pl.slug`);
      assert.deepEqual(prices.rows, published ? scope.observation_admission.plans.map(p => ({
        slug: p.slug, code: "US", billing_platform: "ios", currency: "USD", local_price: p.baseline_usd,
        data_quality: "verified",
      })) : []);
      assert.equal(await gaps(), published ? 0 : 1);
      run(process.execPath, ["scripts/check-product-plan-specs.cjs"]);
      t.diagnostic(`round ${round}: 312 matches, 310 candidates, 2 inserted, ${published} verified prices, ${await gaps()} gaps`);
      if (round !== 2) {
        const replay = await collect({ hoursAgo });
        assert.deepEqual([replay.inserted_observation_count, replay.skipped_observation_count], [0, 2]);
      }
    }
    assert.equal(sitemapCount("enforce"), 0);
    assert.ok(sitemapCount("observe") > 0);
    assert.deepEqual(await readHolds(), holds);
    assert.deepEqual(await history(), legacy);
    assert.equal((await db.query("SELECT * FROM price_observations")).rowCount, 10);
    t.diagnostic("4 held rows and 156 historical prices unchanged, 6 new observations, sitemap delta 0");
    // Deliberate contamination in this disposable database must stop both
    // the directory gate and a fresh collector before it makes any request.
    await db.query("UPDATE price_observations SET status='pending' WHERE raw_price=19");
    const blocked = /unisolated observations or prices/;
    assert.match(run(process.execPath, ["scripts/check-product-plan-specs.cjs"], {}, 1), blocked);
    assert.match(run(process.execPath, [path.join(scripts, "collect-app-store-prices.mjs"), "--product-slug", "kimi",
      "--app-id", scope.app_store_id, "--country-codes", "US"], { NODE_OPTIONS: "--import=" + pathToFileURL(mock).href }, 1), blocked);
  });
