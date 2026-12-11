import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const previousMigration = new URL("../sql/schema/064_price_review_platform_isolation.sql", import.meta.url);
const catalogFile = new URL("../data/product-plan-specs.json", import.meta.url);
const conflict = "app_store_plan_order_conflict";
const consensus = "app_store_three_sample_consensus";

const originalConflicts = [
  "1password/family-monthly", "1password/individual-yearly",
  "dropbox/family-monthly", "dropbox/plus-yearly", "dropbox/professional-monthly",
  "goodnotes/ai-pass", "goodnotes/pro-yearly",
  "ideogram/basic-yearly", "ideogram/plus-yearly", "ideogram/pro",
  "otter-ai/business", "otter-ai/pro-yearly", "vsco/plus-yearly", "vsco/pro-monthly",
];

function sample(product, plan, cycle, rank, price) {
  return { product, plan, cycle, rank, price };
}

const controls = [
  sample("b2-test-inverted", "starter", "monthly", 10, 50),
  sample("b2-test-inverted", "premium", "monthly", 20, 10),
  sample("b2-test-fallback", "basic", "monthly", 0, 50),
  sample("b2-test-fallback", "plus", "monthly", -1, 10),
  sample("b2-test-cycles", "short", "weekly", 30, 5),
  sample("b2-test-cycles", "medium", "monthly", 20, 30),
  sample("b2-test-cycles", "long", "yearly", 10, 150),
];

async function collectDecisions(db, samples, previousReviewer) {
  await db.query("BEGIN");
  try {
    if (previousReviewer) await db.query(previousReviewer);
    await db.query(`
      CREATE TEMP TABLE order_fixture ON COMMIT DROP AS
      SELECT * FROM jsonb_to_recordset($1::jsonb)
        AS f(product text, plan text, cycle billing_cycle, rank integer, price numeric)
    `, [JSON.stringify(samples)]);
    await db.query(`
      INSERT INTO products(slug, name, category)
      SELECT DISTINCT product, product, 'ai'::product_category FROM order_fixture;
      INSERT INTO plans(product_id, slug, name, billing_cycle, sort_order)
      SELECT p.id, f.plan, f.plan, f.cycle, f.rank
      FROM order_fixture f JOIN products p ON p.slug = f.product;
      INSERT INTO countries(code, name_zh, name_en, currency)
      VALUES ('US', '美国', 'United States', 'USD') ON CONFLICT (code) DO NOTHING;
      INSERT INTO price_observations(product_id, plan_id, country_id, source_level, billing_platform,
        price_type, raw_price, currency, converted_usd, confidence_score, observed_at, raw_payload)
      SELECT p.id, pl.id, c.id, 'A', 'ios', 'list_price', f.price, 'USD', f.price, 90,
             NOW() - hours * INTERVAL '1 hour',
             jsonb_build_object('observed_price_text', 'USD ' || f.price::text)
      FROM order_fixture f
      JOIN products p ON p.slug = f.product
      JOIN plans pl ON pl.product_id = p.id AND pl.slug = f.plan
      JOIN countries c ON c.code = 'US'
      CROSS JOIN unnest(ARRAY[1, 13, 25]) hours
    `);
    const { rows } = await db.query(`
      SELECT review.product_slug, review.plan_slug, review.decision, review.reason_code,
             review.observation_count
      FROM run_app_store_stability_auto_review(TRUE, 3, 80, 14) review
      JOIN order_fixture f ON f.product = review.product_slug AND f.plan = review.plan_slug
      WHERE review.country_code = 'US'
    `);
    assert.equal(rows.length, samples.length, "each fixture plan must reach the reviewer");
    const byPlan = new Map();
    for (const row of rows) {
      const key = row.product_slug + "/" + row.plan_slug;
      assert.equal(row.observation_count, 3, key);
      assert.ok(!byPlan.has(key), key);
      byPlan.set(key, row);
    }
    return byPlan;
  } finally {
    // The old implementation, catalog rows, observations and even dry-run audit rows are disposable.
    await db.query("ROLLBACK");
  }
}

export async function verifyAppStorePlanOrder(db) {
  const catalog = JSON.parse(await readFile(catalogFile, "utf8"));
  const catalogSamples = Object.entries(catalog).flatMap(([product, spec]) => spec.plans.map(plan => {
    const low = plan.expected_monthly_usd_min;
    const high = plan.expected_monthly_usd_max;
    assert.ok(Number.isFinite(low) && Number.isFinite(high) && high >= low, product + "/" + plan.slug);
    return sample(product, plan.slug, plan.billing_cycle ?? "monthly", plan.sort_order, (low + high) / 2);
  }));
  const samples = [...catalogSamples, ...controls];
  const oldSQL = await readFile(previousMigration, "utf8");
  const [start, end] = [oldSQL.indexOf("CREATE OR REPLACE FUNCTION run_app_store_stability_auto_review_unlocked("),
    oldSQL.lastIndexOf("COMMIT;")];
  assert.ok(start >= 0 && end > start, "expected the original 064 reviewer before the migration commit");
  const before = await collectDecisions(db, samples, oldSQL.slice(start, end));
  const after = await collectDecisions(db, samples);
  for (const key of originalConflicts) {
    assert.equal(before.get(key)?.reason_code, conflict, "064 must reproduce " + key);
    assert.equal(after.get(key)?.reason_code, consensus, "065 must approve " + key);
  }
  for (const fixture of controls) {
    const key = fixture.product + "/" + fixture.plan;
    const differentCycles = fixture.product === "b2-test-cycles";
    assert.equal(after.get(key)?.reason_code, differentCycles ? consensus : conflict, key);
    assert.equal(after.get(key)?.decision, differentCycles ? "auto_approve" : "manual_review", key);
  }

  const manus = catalogSamples.filter(fixture => fixture.product === "manus");
  assert.deepEqual(Object.fromEntries(manus.map(fixture => [fixture.plan, fixture.rank])),
    { basic: 10, plus: 20, pro: 30 }, "Manus monthly plan order");
  // Replay the previous catalog ranks with the same reviewer, prices and sampling intervals.
  const previousManusRanks = { basic: 10, plus: 30, pro: 20 };
  const oldManus = await collectDecisions(db, manus.map(fixture => ({
    ...fixture, rank: previousManusRanks[fixture.plan],
  })));
  const oldManusConflicts = [...oldManus].filter(([, row]) => row.reason_code === conflict)
    .map(([key]) => key).sort();
  assert.deepEqual(oldManusConflicts, ["manus/plus", "manus/pro"]);
  for (const key of oldManusConflicts) assert.equal(oldManus.get(key).decision, "manual_review", key);
  assert.equal(oldManus.get("manus/basic").reason_code, consensus);

  const remainingCatalogConflicts = [];
  for (const fixture of catalogSamples) {
    const key = fixture.product + "/" + fixture.plan;
    const row = after.get(key);
    if (row.reason_code === conflict) remainingCatalogConflicts.push(key);
    assert.equal(row.reason_code, consensus, key);
    assert.equal(row.decision, "auto_approve", key);
  }
  return {
    catalogProducts: Object.keys(catalog).length,
    catalogPlans: catalogSamples.length,
    catalogObservationsPerRun: catalogSamples.length * 3,
    originalOrderConflicts: originalConflicts.length,
    remainingOriginalOrderConflicts: 0,
    previousManusOrderConflicts: oldManusConflicts,
    remainingCatalogConflicts,
    syntheticControls: controls.length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = new URL(process.argv[2] ?? process.env.GEOSUB_VERSION_UPGRADE_DATABASE_URL);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  const database = decodeURIComponent(url.pathname.slice(1));
  assert.match(database, /^geosub_(price_version_test_[a-z0-9_]+_e2e|collector_test_[a-z0-9_]+)$/);
  const requireFromSite = createRequire(new URL("../../ai-price-site/package.json", import.meta.url));
  const { Client } = requireFromSite("pg");
  const db = new Client({ connectionString: url.href });
  await db.connect();
  try {
    assert.equal((await db.query("SELECT current_database() AS name")).rows[0].name, database);
    console.log(JSON.stringify(await verifyAppStorePlanOrder(db)));
  } finally {
    await db.end();
  }
}
