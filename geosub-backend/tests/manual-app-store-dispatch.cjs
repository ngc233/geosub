const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const path = require("node:path");

const app = path.resolve(__dirname, "../../ai-price-site");
const appRequire = createRequire(path.join(app, "package.json"));
const { Client } = appRequire("pg");
const { PrismaClient } = appRequire("@prisma/client");
const { PrismaPg } = appRequire("@prisma/adapter-pg");
const ts = appRequire("typescript");

function loadAppFile(file, stubs) {
  const source = readFileSync(path.join(app, file), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const entry = { exports: {} };
  const resolve = (name) => Object.hasOwn(stubs, name) ? stubs[name] : appRequire(name);
  new Function("require", "module", "exports", code)(resolve, entry, entry.exports);
  return entry.exports;
}

async function main() {
  const url = new URL(process.env.GEOSUB_MANUAL_DISPATCH_TEST_DATABASE_URL || process.env.GEOSUB_VERSION_UPGRADE_DATABASE_URL);
  assert(["localhost", "127.0.0.1"].includes(url.hostname));
  assert(/^\/geosub_(price_version_test_[a-z0-9_]+_e2e|collector_test_[a-z0-9_]+)$/.test(url.pathname));
  const schema = "manual_dispatch_" + randomBytes(8).toString("hex");
  const db = new Client({ connectionString: url.href });
  await db.connect();
  const scoped = new URL(url);
  scoped.searchParams.set("options", "-c search_path=" + schema + ",public");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: scoped.href }) });
  let spawnCalls = 0;
  let allowFixtureSpawn = false;
  try {
    await db.query("CREATE SCHEMA " + schema);
    await db.query(`SET search_path=${schema},public`);
    for (const table of ["products", "plans", "price_sources", "product_source_profiles", "collector_jobs",
      "collector_job_runs", "price_observations"]) {
      await db.query(`CREATE TABLE ${table} (LIKE public.${table} INCLUDING ALL)`);
    }
    assert.equal((await prisma.$queryRaw`SELECT current_schema() AS name`)[0].name, schema);
    const scopePolicy = loadAppFile("lib/admin-product-scope-policy.ts", {});
    const scope = loadAppFile("lib/admin-product-scope.ts", {
      "server-only": {},
      "./admin-product-scope-policy": scopePolicy,
      "./admin-product-scope-policy.ts": scopePolicy,
    });
    const runner = loadAppFile("app/admin/review/collection-runner.ts", {
      "server-only": {}, "next/cache": { revalidatePath() {} },
      "../../../lib/admin-product-scope": scope,
      "../../../lib/prisma": { adminPrisma: prisma },
      "../../../lib/public-pricing-cache-actions": { invalidatePublicPricingFromRoute() {} },
      "../../../lib/internal-collector-revalidation": {},
      "./collection-revalidation": { getCollectionRevalidationPaths: () => [] },
      "node:child_process": { spawn() {
        spawnCalls++;
        assert(allowFixtureSpawn, "Unexpected collector process launch");
        return { pid: 123, once() {}, unref() {} };
      } },
    });
    process.env.GEOSUB_COLLECTOR_DISPATCH_MODE = "queue";
    const { buildSoftwareCatalogSql } = await import("../scripts/generate-software-catalog-sql.mjs");
    for (const name of ["software-catalog", "ai-catalog-batch1"]) {
      await db.query(buildSoftwareCatalogSql(JSON.parse(readFileSync(path.join(__dirname, "../data", name + ".json"), "utf8"))));
    }
    const jobs = (await db.query(`SELECT job.id, job.product_id, product.slug FROM collector_jobs job
      JOIN products product ON product.id=job.product_id ORDER BY product.slug,job.id`)).rows;
    assert.equal(jobs.length, 48);
    const slugs = [...new Set(jobs.map(job => job.slug))];
    assert.equal(slugs.length, 24);
    const single = (slug) => runner.queueAndRunAppStoreCollection(slug);
    for (const slug of slugs) {
      const result = await single(slug);
      assert.equal(result.runStatus, "queued", slug);
      assert.equal(result.queuedCount, 1);
      assert.equal(result.runIds.length, 1);
    }
    assert.equal((await db.query("SELECT count(DISTINCT product_id)::int AS n FROM collector_job_runs")).rows[0].n, 24);
    await db.query("DELETE FROM collector_job_runs");
    // Products have two scheduled variants. Make each the highest-ranked candidate in turn.
    for (const job of jobs) {
      await db.query("UPDATE collector_jobs SET priority=CASE WHEN id=$1 THEN 100 ELSE 85 END WHERE product_id=$2", [job.id, job.product_id]);
      const result = await single(job.slug);
      assert.equal(result.runStatus, "queued", job.slug);
      const [run] = (await db.query("SELECT job_id, status,raw_payload FROM collector_job_runs WHERE id=$1", [result.runIds[0]])).rows;
      assert.equal(run.job_id, job.id);
      assert.equal(run.status, "running");
      assert.equal(run.raw_payload.state, "queued_from_admin");
      assert.equal(run.raw_payload.dispatch_mode, "queue");
    }
    assert.equal((await db.query("SELECT count(DISTINCT job_id)::int AS n FROM collector_job_runs")).rows[0].n, 48);
    await db.query("DELETE FROM collector_job_runs");

    const target = jobs[0];
    await db.query("UPDATE collector_jobs SET source_id=NULL, priority=CASE WHEN id=$1 THEN 85 ELSE 60 END WHERE product_id=$2",
      [target.id, target.product_id]);
    const historical = await single(target.slug);
    assert.equal(historical.queuedCount, 1);
    const stored = (await db.query("SELECT job_id,source_id,collector_kind FROM collector_job_runs WHERE id=$1", [historical.runIds[0]])).rows[0];
    assert.deepEqual(stored, { job_id: target.id, source_id: null, collector_kind: "app_store" });

    await db.query(`UPDATE collector_job_runs SET status='succeeded',started_at=NOW()-INTERVAL '20 minutes',
      finished_at=NOW()-INTERVAL '42 seconds' WHERE job_id=$1`, [target.id]);
    await db.query(`UPDATE collector_jobs SET priority=85,next_run_at=NOW()+INTERVAL '8 hours',status='paused',last_error='fixture' WHERE id=$1`, [target.id]);
    const snapshot = async () => (await db.query("SELECT * FROM collector_jobs WHERE id=$1", [target.id])).rows[0];
    const initial = await snapshot();
    assert.equal((await single(target.slug)).runStatus, "cooldown");
    const batchCooldown = await runner.queueBatchAppStoreCollections([target.slug]);
    assert.equal(batchCooldown.protectedCount, 1);
    assert.equal(batchCooldown.queuedCount, 0);
    assert.deepEqual(await snapshot(), initial);
    await db.query("DELETE FROM collector_job_runs");

    // Both invocation modes must refuse a missing RETURNING row and a database exception.
    for (const body of ["RETURN NULL;", "RAISE EXCEPTION 'fixture insert failed';"]) {
      await db.query(`CREATE OR REPLACE FUNCTION block_fixture_run() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN ${body} END $$;
        CREATE TRIGGER block_fixture_run BEFORE INSERT ON collector_job_runs FOR EACH ROW EXECUTE FUNCTION block_fixture_run()`);
      for (const mode of ["queue", "spawn"]) {
        process.env.GEOSUB_COLLECTOR_DISPATCH_MODE = mode;
        const result = await single(target.slug);
        assert.equal(result.runStatus, "failed");
        assert.equal(result.queuedCount, 0);
        assert.equal(result.runIds.length, 0);
        const batch = await runner.queueBatchAppStoreCollections([target.slug]);
        assert.equal(batch.queuedCount, 0);
        assert.equal(batch.startedCount, 0);
        assert.equal(batch.failedToStartCount, 1);
        assert.deepEqual(await snapshot(), initial);
      }
      await db.query("DROP TRIGGER block_fixture_run ON collector_job_runs");
    }
    assert.equal(spawnCalls, 0);
    process.env.GEOSUB_COLLECTOR_DISPATCH_MODE = "queue";
    const concurrent = await Promise.all(Array.from({ length: 4 }, () => single(target.slug)));
    assert.deepEqual(concurrent.map(res => res.runStatus).sort(), ["cooldown", "cooldown", "cooldown", "queued"]);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM collector_job_runs WHERE job_id=$1", [target.id])).rows[0].n, 1);
    // A legitimate queue wait is still the same run when the manual cooldown has elapsed.
    await db.query("UPDATE collector_job_runs SET started_at=NOW()-INTERVAL '4 minutes' WHERE job_id=$1", [target.id]);
    const existing = await single(target.slug);
    assert.deepEqual(existing.runIds, concurrent.find(r => r.runStatus === "queued").runIds);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM collector_job_runs WHERE job_id=$1", [target.id])).rows[0].n, 1);
    await db.query("DELETE FROM collector_job_runs");
    const batchTargets = slugs.slice(0, 3);
    const queuedBatch = await runner.queueBatchAppStoreCollections(batchTargets);
    assert.equal(queuedBatch.queuedCount, 3);
    assert.equal(queuedBatch.startedCount, 0);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM collector_job_runs")).rows[0].n, 3);
    await db.query("DELETE FROM collector_job_runs");
    process.env.GEOSUB_COLLECTOR_DISPATCH_MODE = "spawn";
    process.env.GEOSUB_BACKEND_ROOT = path.resolve(__dirname, "..");
    allowFixtureSpawn = true;
    const spawnedBatch = await runner.queueBatchAppStoreCollections(batchTargets);
    assert.equal(spawnedBatch.queuedCount, 3);
    assert.equal(spawnedBatch.startedCount, 1);
    assert.equal(spawnCalls, 1);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM collector_job_runs")).rows[0].n, 1);
    console.log("Manual App Store dispatch passed 24 products, all 48 seeded jobs, NULL source, cooldown, both failure modes, queue reuse and concurrent requests.");
  } finally {
    try { await prisma.$disconnect(); await db.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE"); }
    finally { await db.end(); }
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
