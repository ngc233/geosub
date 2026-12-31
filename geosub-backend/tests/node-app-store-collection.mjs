import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const url = new URL(process.env.GEOSUB_VERSION_UPGRADE_DATABASE_URL);
assert(["localhost", "127.0.0.1"].includes(url.hostname));
assert(/^\/geosub_(price_version_test_[a-z0-9_]+_e2e|collector_test_[a-z0-9_]+)$/.test(url.pathname));
const app = new URL("../../ai-price-site/", import.meta.url);
const { Client } = createRequire(new URL("package.json", app))("pg");
const db = new Client({ connectionString: url.href });
const schema = "node_collection_" + randomBytes(8).toString("hex");
const preload = new URL("./fixtures/node-app-store-response.mjs", import.meta.url);
const collector = fileURLToPath(new URL("../scripts/collect-app-store-prices.mjs", import.meta.url));
const monthly = (price = "$10") => ["Dropbox Plus - Monthly", price];
const annual = ["Dropbox Plus - Annual", "$60"];
const now = Date.now();
const time = (n) => new Date(now - 60_000 + n * 1000).toISOString();

const execute = promisify(execFile);
async function run(pages, step, { dryRun = false, fx = {}, exitCode = 0, databaseFailure = false, runId = "" } = {}) {
  const connection = new URL(url);
  const options = [`-c search_path=${schema},public`];
  if (dryRun) options.push("-c default_transaction_read_only=on");
  connection.searchParams.set("options", options.join(" "));
  connection.searchParams.set("application_name", schema);
  const result = await execute(process.execPath, [
    collector, "--product-slug", "dropbox", "--country-codes", Object.keys(pages).join(","),
    ...(dryRun ? ["--dry-run"] : []),
  ], {
    encoding: "utf8", timeout: 15000, env: {
      ...process.env, DATABASE_URL: connection.href, NODE_OPTIONS: "--import=" + preload.href,
      GEOSUB_FRONTEND_DIR: fileURLToPath(app), GEOSUB_APP_STORE_REQUEST_DELAY_MS: "250",
      GEOSUB_FOCUSED_RUN_ID: runId,
      GEOSUB_NODE_APP_STORE_FIXTURE: JSON.stringify({ pages, fx, capturedAt: time(step) }),
    },
  }).then(output => ({ ...output, code: 0 }), error => error);
  const output = result.stdout + result.stderr;
  assert.equal(result.code, exitCode, output);
  if (databaseFailure) return { output };
  const field = (name) => JSON.parse(result.stdout.split("\n").find(line => line.startsWith(name + "="))?.slice(name.length + 1));
  return { summary: field("GEOSUB_COLLECTION_RESULT"), verbs: dryRun && field("FIXTURE_SQL"), output };
}

async function test() {
  await db.connect();
  try {
    assert.equal((await db.query("SELECT current_database() AS name")).rows[0].name, url.pathname.slice(1));
    // Use the migrated column definitions, constraints, indexes and real FX view in a private namespace.
    const view = (await db.query("SELECT pg_get_viewdef('public.latest_exchange_rates'::regclass) AS sql")).rows[0].sql;
    await db.query("CREATE SCHEMA " + schema);
    await db.query(`SET search_path = ${schema}, public`);
    for (const table of ["products", "plans", "countries", "price_sources", "exchange_rates", "region_prices",
      "app_store_plan_availability_checks", "app_store_availability_checks", "price_observations"]) {
      await db.query(`CREATE TABLE ${schema}.${table} (LIKE public.${table} INCLUDING ALL)`);
    }
    await db.query("CREATE VIEW latest_exchange_rates AS " + view.replaceAll("public.exchange_rates", "exchange_rates"));
    await db.query(`INSERT INTO countries(code,name_zh,name_en,currency) VALUES
      ('US','US','US','USD'),('GB','GB','GB','GBP'),('TR','TR','TR','TRY'),('CA','CA','CA','CAD');
      INSERT INTO products(slug,name,category) VALUES('dropbox','Fixture','software');
      INSERT INTO plans(product_id,slug,name,billing_cycle)
        SELECT products.id, p.slug, p.slug, p.cycle::billing_cycle FROM products
        CROSS JOIN (VALUES('plus-monthly','monthly'),('plus-yearly','yearly')) p(slug,cycle);
      INSERT INTO exchange_rates(base_currency,quote_currency,rate,rate_date,fetched_at,source) VALUES
        ('USD','CAD',2,CURRENT_DATE-1,NOW(),'fixture'),
        ('USD','TRY',999,'2020-01-01','2020-01-01','fixture')`);
    const rows = async (table) => (await db.query("SELECT * FROM " + table + " ORDER BY id")).rows;
    const year = async () => (await db.query(`SELECT a.* FROM app_store_plan_availability_checks a
      JOIN plans p ON p.id=a.plan_id JOIN countries c ON c.id=a.country_id WHERE p.slug='plus-yearly' AND c.code='US'`)).rows[0];
    const onlyMonthly = { US: { items: [monthly()] } };
    const dry = await run({ US: { items: [monthly()] }, GB: { items: [monthly("CA$20")] } }, 0, { dryRun: true });
    assert(dry.verbs.length > 0);
    assert(dry.verbs.every(verb => verb === "SELECT"), dry.verbs.join(", "));
    assert.equal(dry.summary.dry_run, 2);
    assert.equal((await rows("price_sources")).length, 0);
    assert.equal((await rows("price_observations")).length, 0);
    assert.equal((await rows("app_store_plan_availability_checks")).length, 0);

    // A stale TRY row cannot be used. Keep the valid GB result, priced in CAD, even if both HTTP providers fail.
    const partial = await run({ GB: { items: [monthly("CA$20")] }, TR: { items: [monthly("₺250")] } }, 0, { exitCode: 1 });
    assert.deepEqual(partial.summary.transient_country_codes, ["TR"]);
    assert.equal(partial.summary.collection_outcome, "partial_success");
    assert.match(partial.output, /Missing fresh FX rates for TR: TRY/);
    const tryAvailability = await db.query(`SELECT a.status FROM app_store_plan_availability_checks a
      JOIN countries c ON c.id=a.country_id JOIN plans p ON p.id=a.plan_id
      WHERE c.code='TR' AND p.slug='plus-monthly'`);
    assert.equal(tryAvailability.rows[0].status, "available"); // Currency conversion is independent of presence.
    let observations = await rows("price_observations");
    assert.equal(observations.length, 1);
    assert.equal(observations[0].currency, "CAD");
    assert.equal(Number(observations[0].converted_usd), 10);
    const cadDate = (await db.query("SELECT (CURRENT_DATE - 1)::text AS day")).rows[0].day;
    assert.equal(observations[0].raw_payload.fx_rate_date, cadDate);
    assert.ok(!Object.hasOwn(observations[0].raw_payload, "app_store_identity_signal"));
    assert.ok(!Object.hasOwn(observations[0].raw_payload, "focused_run_id"));
    const fx = { "open.er-api.com": { base_code: "USD", time_last_update_utc: time(1), rates: { TRY: 25 } } };
    const recovered = await run({ TR: { items: [monthly("₺250")] } }, 1, { fx, runId: "invalid" });
    assert.equal(recovered.summary.inserted, 1);
    const tryPrice = (await rows("price_observations")).find(row => row.currency === "TRY");
    assert.equal(Number(tryPrice.converted_usd), 10);
    assert.equal(tryPrice.raw_payload.fx_rate_date, time(1).slice(0, 10));
    assert.ok(!Object.hasOwn(tryPrice.raw_payload, "focused_run_id"));

    for (const step of [1, 2, 3, 3, 2]) await run(onlyMonthly, step);
    assert.equal((await year()).status, "pending_absence");
    assert.equal((await year()).consecutive_missing_count, 3);
    assert.equal((await year()).checked_at.toISOString(), time(3));
    await run({ US: { items: [monthly(), annual] } }, 3);
    await run(onlyMonthly, 3);
    await run(onlyMonthly, 2);
    assert.equal((await year()).status, "available");
    assert.equal((await year()).consecutive_missing_count, 0);
    assert.equal((await year()).last_seen_at.toISOString(), time(3));
    await run({ US: { items: [] } }, 4);
    await run({ US: { status: 404 } }, 5);
    await run({ US: { items: [["Credits", "$20"]] } }, 6);
    assert.equal((await year()).checked_at.toISOString(), time(3));
    await run(onlyMonthly, 7);
    assert.equal((await year()).consecutive_missing_count, 1);
    assert.equal((await year()).last_seen_at.toISOString(), time(3));

    const runId = "e21ddcd7-690c-4525-a478-5d24d02c7cd4";
    const tie = await run({ US: { items: [monthly(), monthly("$14")] } }, 8, { runId });
    assert.equal(tie.summary.inserted, 1);
    observations = await rows("price_observations");
    const ambiguous = observations.find(row => row.anomaly_flag && row.currency === "USD");
    assert.ok(ambiguous);
    assert.match(ambiguous.anomaly_reason, /multiple|ambigu|tie/i);
    assert.equal(ambiguous.raw_payload.app_store_identity_signal, "same_page_price_ambiguity");
    assert.equal(ambiguous.raw_payload.focused_run_id, runId);
    assert.equal(ambiguous.raw_payload.review_note, ambiguous.anomaly_reason);
    assert.equal((await run({ US: { items: [monthly(), monthly("$14")] } }, 8)).summary.inserted, 0);
    const snapshot = ambiguous.raw_payload.raw_snapshot;
    assert.equal(snapshot.billingCycle, "monthly");
    assert.equal(snapshot.originalObservedPriceText, "$10");
    assert.equal(snapshot.priceSelection.variantCount, 2);
    assert.equal(snapshot.priceSelection.selectedCount, 1);
    assert.equal(snapshot.priceSelection.runnerUpCount, 1);
    assert.equal(snapshot.priceSelection.selectedRawPrice, 10);

    assert.equal((await run(onlyMonthly, 9)).summary.inserted, 1);
    assert.equal((await run(onlyMonthly, 10)).summary.inserted, 0);

    const before = await rows("app_store_availability_checks");
    const redirected = await run({ GB: { finalUrl: "https://apps.apple.com/us/app/id327630330", items: [monthly()] },
      CA: { render: true } }, 9, { exitCode: 1 });
    assert.deepEqual(redirected.summary.transient_country_codes, ["GB","CA"]);
    assert.equal(redirected.summary.collection_outcome, "transient_failure");
    assert.deepEqual(await rows("app_store_availability_checks"), before);
    // Force both CLI processes to queue for the same country, then widen the observation-insert race.
    await db.query(`CREATE FUNCTION pause_price_insert() RETURNS trigger LANGUAGE plpgsql AS
      $$ BEGIN PERFORM pg_sleep(0.25); RETURN NEW; END $$;
      CREATE TRIGGER pause_price_insert BEFORE INSERT ON price_observations FOR EACH ROW EXECUTE FUNCTION pause_price_insert()`);
    await db.query("BEGIN");
    await db.query(`SELECT id FROM app_store_availability_checks WHERE storefront='US' FOR UPDATE`);
    const pricePage = { US: { items: [monthly("$12")] } };
    const parallel = Promise.allSettled([run(pricePage, 11), run(pricePage, 11)]);
    let bothWaiting = false;
    try {
      for (let i = 0; i < 100; i++) {
        await db.query("SELECT pg_stat_clear_snapshot()");
        const { rows: [state] } = await db.query(`SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE application_name=$1 AND wait_event_type='Lock'`, [schema]);
        if (state.waiting === 2) { bothWaiting = true; break; }
        await sleep(25);
      }
    } finally { await db.query("ROLLBACK"); }
    const outcomes = await parallel;
    for (const result of outcomes) if (result.status === "rejected") throw result.reason;
    assert(bothWaiting, "Both collectors should wait for the same storefront row.");
    assert.deepEqual(outcomes.map(result => result.value.summary.inserted).sort(), [0, 1]);

    const state = async () => [
      await rows("app_store_availability_checks"), await rows("app_store_plan_availability_checks"), await rows("price_observations"),
    ];
    const beforeFailure = await state();
    await db.query("ALTER TABLE price_observations ADD CONSTRAINT reject_fixture_price CHECK (raw_price <> 17)");
    const failed = await run({ US: { items: [monthly("$17"), annual] } }, 12, { databaseFailure: true, exitCode: 1 });
    assert.match(failed.output, /reject_fixture_price/);
    assert.deepEqual(await state(), beforeFailure);
    console.log("Node App Store CLI passed dry-run, partial FX, fallback, availability, votes, redirect, renderer, concurrent retry and atomic rollback checks.");
  } finally {
    try { await db.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE"); }
    finally { await db.end(); }
  }
}
await test();
