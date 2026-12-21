import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Prisma, PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import ts from "typescript";
import { groupCollectorJobs } from "./collector-jobs/model.ts";

// Run npm test with an explicitly configured, migrated local test database.
// Never fall back to either application DSN, including on CI.
const testUrl = process.env.GEOSUB_ADMIN_PERF_TEST_DATABASE_URL;
const skip = testUrl ? false : "requires GEOSUB_ADMIN_PERF_TEST_DATABASE_URL (local PostgreSQL 16+)";

async function withFixtures(check: (db: Prisma.TransactionClient) => Promise<void>) {
  assert.ok(testUrl && URL.canParse(testUrl), "Invalid test database URL");
  const url = new URL(testUrl);
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol) &&
    ["localhost", "127.0.0.1"].includes(url.hostname) && !url.search && !url.hash &&
    /^\/[a-zA-Z0-9_]+_(test|ci)$/.test(url.pathname), "Expected a loopback _test or _ci database without URL options");
  const database = url.pathname.slice(1);
  const adapter = new PrismaPg({
    host: "127.0.0.1", port: Number(url.port || 5432), database,
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    connectionTimeoutMillis: 5000, max: 1,
  }, { schema: "pg_temp" });
  const prisma = new PrismaClient({ adapter });
  const rollback = new Error("Rollback test fixtures");
  try {
    await prisma.$transaction(async db => {
      const [target] = await db.$queryRaw<{ local: boolean }[]>`
        SELECT current_database() = ${database} AND inet_server_addr() = '127.0.0.1'::inet AS local`;
      assert.equal(target.local, true);
      await db.$executeRaw`SET LOCAL search_path = pg_temp, pg_catalog, public`;
      for (const table of ["products", "plans", "countries", "collector_jobs", "collector_job_runs",
        "price_observations", "price_sources", "region_prices"]) {
        await db.$executeRaw(Prisma.raw(`CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`));
      }
      await check(db);
      throw rollback;
    }, { timeout: 60_000 });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await prisma.$disconnect();
  }
}

// Resolve Next aliases and extensionless imports like workflow-query-contract.test.mts.
function serverModules(adminPrisma: object) {
  return function load<T>(path: string, parent = new URL(import.meta.url)): T {
    const file = new URL(path.endsWith(".ts") ? path : path + ".ts", parent);
    const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const exports = {} as T;
    new Function("exports", "require", outputText)(exports, (name: string): unknown => {
      if (name === "server-only") return {};
      if (name === "node:crypto") return crypto;
      if (name === "@prisma/client") return { Prisma };
      if (name.endsWith("/prisma")) return { adminPrisma };
      if (name.startsWith("@/")) return load("../../" + name.slice(2));
      return load(name, file);
    });
    return exports;
  };
}

function readers(db: Prisma.TransactionClient) {
  let statement: Prisma.Sql;
  const load = serverModules({
    collectorJobRun: db.collectorJobRun,
    $queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
      statement = Prisma.sql(strings, ...values);
      return db.$queryRaw(statement);
    },
  });
  return {
    ...load<typeof import("./collector-jobs/queries.ts")>("./collector-jobs/queries"),
    ...load<typeof import("./review/queries.ts")>("./review/queries"),
    ...load<typeof import("./review/collector-run-history-query.ts")>("./review/collector-run-history-query"),
    ...load<typeof import("./data-quality/queries.ts")>("./data-quality/queries"),
    ...load<typeof import("./data-quality/[slug]/queries.ts")>("./data-quality/[slug]/queries"),
    ...load<typeof import("../../lib/admin-product-status-read-model.ts")>("../../lib/admin-product-status-read-model"),
    explainLastQuery: () => db.$queryRaw<{ "QUERY PLAN": string }[]>`
      EXPLAIN (ANALYZE, TIMING OFF) ${statement}`,
  };
}

test("PostgreSQL selects the same last attempt across jobs, product groups, history, catalog, pipeline, review and quality", { skip }, () =>
  withFixtures(async db => {
    const read = readers(db);
    await db.$executeRaw`
      WITH events(slug, n, status, start_us, created_us, priority, kind) AS (VALUES
        ('a', 1, 'failed',    0, 0, 50, 'app_store'), ('a', 2, 'succeeded', 0, 1, 50, 'app_store'),
        ('b', 3, 'succeeded', 0, 0, 50, 'app_store'), ('b', 4, 'failed',    0, 1, 50, 'app_store'),
        ('c', 6, 'failed',    0, 0, 50, 'app_store'), ('c', 5, 'succeeded', 0, 1, 50, 'app_store'),
        ('d', 7, 'failed',    0, 1, 50, 'app_store'), ('d', 8, 'succeeded', 0, 0, 50, 'app_store'),
        ('tie', 9, 'running', 0, 0, 50, 'app_store'), ('tie', 10, 'failed', 0, 0, 50, 'app_store'),
        ('jobs', 12, 'failed', 0, 0, 90, 'app_store'), ('jobs', 11, 'running', 0, 1, 20, 'app_store'),
        ('micro', 14, 'failed', 0, 2, 90, 'app_store'), ('micro', 13, 'succeeded', 1, 1, 20, 'app_store'),
        ('micro', 15, 'failed', 2, 3, 10, 'pricing_page')
        UNION ALL SELECT 'pages', n, 'succeeded', 0, (n = 101)::int, 50, 'app_store' FROM generate_series(101,126) n
      ), p AS (
        INSERT INTO products(slug, name) SELECT DISTINCT slug, slug FROM events RETURNING id, slug
      ), jobs AS (
        INSERT INTO collector_jobs(product_id, job_type, job_config, priority, updated_at)
        SELECT DISTINCT p.id, 'ai_pricing', jsonb_build_object('collector_kind', kind), priority,
          CASE WHEN slug = 'd' THEN NOW() ELSE NOW() - INTERVAL '1 day' END
        FROM events JOIN p USING (slug) RETURNING id, product_id, priority
      )
      INSERT INTO collector_job_runs(id, job_id, product_id, status, collector_kind, started_at, created_at, finished_at)
      SELECT lpad(n::text, 32, '0')::uuid, jobs.id, p.id, status, kind,
        date_trunc('second', now()) - interval '1 minute' + start_us * interval '1 microsecond',
        now() - interval '1 minute' + created_us * interval '1 microsecond',
        CASE WHEN status <> 'running' THEN now() END
      FROM events e JOIN p USING (slug) JOIN jobs ON jobs.product_id = p.id AND jobs.priority = e.priority
      ORDER BY CASE WHEN e.slug IN ('c', 'd') THEN -n ELSE n END`;

    const quality = await read.getProductQualityRows();
    for (const [product, id, status] of [
      ["a", 2, "succeeded"], ["b", 4, "failed"], ["c", 5, "succeeded"], ["d", 7, "failed"],
      ["tie", 10, "failed"], ["jobs", 11, "running"], ["micro", 13, "succeeded"],
    ] as const) {
      const [jobs, runs] = await read.getCollectorJobsPageData({ product, platform: "ios" });
      const [group] = groupCollectorJobs(jobs);
      assert.equal(Number(runs[0].id.slice(-12)), id, product);
      assert.equal(group.latestJob?.id, runs[0].job_id, product);
      const catalog = await read.queryCanonicalProductsPage({ product });
      const pipeline = await read.queryCanonicalPipelinePage({ product });
      const review = await read.getReviewPageData({
        productQuery: product, exactProduct: product, discoveryProduct: "", discoveryJobs: 0, pendingPage: 1, historyPage: 1,
      });
      const detail = await read.getProductSummary(product);
      const overview = quality.find(row => row.slug === product);
      for (const row of [group.latestJob, catalog.rows[0], pipeline.rows[0], review.selectedProductCollector, overview, detail]) {
        assert.equal(row?.latest_run_status, status, product);
      }
      assert.equal(runs[0].status, status);
      assert.equal(review.collectorStatus?.latest_run_status, "failed"); // Most recently updated job is d.
      assert.equal(overview?.running_run_count, product === "jobs" || product === "tie" ? 1 : 0);
      if (product === "jobs") assert.ok(group.hasRunningJob && group.hasFailedJob);
      if (product === "micro") {
        const [, web] = await read.getCollectorJobsPageData({ product, platform: "web" });
        assert.deepEqual(web.map(row => row.status), ["failed"]);
      } else {
        const history = await read.getCollectorRunHistoryRows("", 1, { product });
        assert.equal(history[0].id, runs[0].id);
      }
    }
    const [, first] = await read.getCollectorJobsPageData({ product: "pages", runPage: "1" });
    const [, second] = await read.getCollectorJobsPageData({ product: "pages", runPage: "2" });
    assert.deepEqual([first.length, second.length, first[0].total_run_count, second[0].total_run_count], [25, 1, 26, 26]);
    assert.deepEqual([...first, ...second].map(r => Number(r.id.slice(-12))), [101, ...Array.from({ length: 25 }, (_, i) => 126 - i)]);
  }));

test("PostgreSQL keeps current evidence by full identity and recent ignored history under concentrated null keys", { skip }, () =>
  withFixtures(async db => {
    const read = readers(db);
    await db.$executeRaw`INSERT INTO products(slug, name) VALUES ('mixed', 'Mixed'), ('dense', 'Dense')`;
    await db.$executeRaw`INSERT INTO plans(product_id, slug, name) SELECT id, 'basic', 'Basic' FROM products`;
    await db.$executeRaw`
      INSERT INTO countries(code, name_zh, name_en, currency)
      SELECT code, code, code, 'USD' FROM string_to_table(
        'US CA MX BR AR CL CO GB DE FR ES IT NL SE NO DK CH PL TR JP KR TW SG MY TH ID PH VN IN PK AU NZ AE SA IL ZA EG NG KE CN HK', ' '
      ) code`;
    await db.$executeRaw`
      WITH samples(n, plan, country, platform, price, state, observed, created, reason) AS (VALUES
        ( 1, NULL,    NULL, 'ios', 'list_price', 'pending',  0, 0, 'old-both'),
        ( 2, NULL,    NULL, 'ios', 'list_price', 'ignored',  0, 0, 'automated_anomaly_rechecks_exhausted'),
        ( 3, NULL,    NULL, 'ios', 'list_price', 'pending',  1, 0, 'low_confidence'),
        ( 4, NULL,    'US', 'ios', 'list_price', 'approved', 1, 1, 'approved'),
        ( 5, NULL,    'US', 'ios', 'list_price', 'pending',  1, 0, 'old-plan'),
        ( 6, NULL,    'US', 'ios', 'promo_price','pending',  0, 0, 'promo'),
        ( 7, 'basic', NULL, 'ios', 'list_price', 'pending',  0, 0, 'old-country'),
        ( 8, 'basic', NULL, 'ios', 'list_price', 'rejected', 0, 0, 'rejected'),
        ( 9, 'basic', NULL, 'web', 'list_price', 'pending',  0, 0, 'web-country'),
        (10, NULL,    'US', 'web', 'list_price', 'pending',  0, 0, 'web-plan'),
        (11, NULL,    'US', 'web', 'list_price', 'ignored', -1, 1, 'web-ignored'),
        (12, 'basic', 'US', 'ios', 'list_price', 'pending',  1, 0, 'hard_price_guard'),
        (13, 'basic', 'US', 'ios', 'list_price', 'ignored',  0, 1, 'old-full'),
        (14, 'basic', 'US', 'web', 'list_price', 'pending',  0, 0, 'old-web'),
        (15, 'basic', 'US', 'web', 'list_price', 'approved', 0, 0, 'approved'),
        (16, NULL,    'CA', 'ios', 'list_price', 'ignored', -1, 0, 'expired')
      )
      INSERT INTO price_observations(id, product_id, plan_id, country_id, billing_platform, price_type,
        status, observed_at, created_at, updated_at, raw_payload)
      SELECT lpad(n::text, 32, '0')::uuid, p.id, pl.id, c.id, platform::billing_platform, price::price_type,
        state::observation_status, now() + observed * interval '1 second', now() + created * interval '1 second',
        CASE WHEN reason = 'expired' THEN now() - interval '31 days' ELSE now() END,
        jsonb_build_object('auto_review_reason_code', reason)
      FROM samples JOIN products p ON p.slug = 'mixed'
      LEFT JOIN plans pl ON pl.product_id = p.id AND pl.slug = samples.plan
      LEFT JOIN countries c ON c.code = samples.country`;
    const inserted = await db.$executeRaw`
      INSERT INTO price_observations(product_id, plan_id, country_id, status, billing_platform, observed_at)
      SELECT p.id, NULL, c.id, 'pending', 'ios', now() - i * interval '1 second'
      FROM products p CROSS JOIN countries c CROSS JOIN generate_series(1,120) i WHERE p.slug = 'dense'`;
    assert.equal(inserted, 4920);
    await db.$executeRaw`ANALYZE pg_temp.price_observations`;
    const rows = await read.getProductQualityRows();
    const plan = (await read.explainLastQuery()).map(row => row["QUERY PLAN"]).join("\n");
    assert.match(plan, /price_observations/);
    // PostgreSQL may render IS NOT DISTINCT FROM as NOT (... IS DISTINCT FROM ...).
    // Guard against the pairwise null-key join without relying on machine-specific elapsed time.
    assert.doesNotMatch(plan, /Join Filter:[^\n]*(?:plan_id|country_id) IS (?:NOT )?DISTINCT FROM/i);
    const mixed = rows.find(row => row.slug === "mixed");
    const dense = rows.find(row => row.slug === "dense");
    assert.ok(mixed && dense);
    assert.equal(mixed.pending_observation_count, 5);
    assert.equal(mixed.pending_app_store_count, 3);
    assert.equal(mixed.pending_web_observation_count, 2);
    assert.equal(mixed.pending_web_country_count, 1);
    assert.equal(mixed.pending_stability_count, 1);
    assert.equal(mixed.hard_anomaly_count, 1);
    assert.deepEqual(mixed.review_reason_codes?.split(", ").sort(),
      ["hard_price_guard", "low_confidence", "promo", "web-country", "web-plan"]);
    assert.equal(mixed.ignored_observation_count, 2);
    assert.equal(mixed.auto_closed_observation_count, 1);
    assert.deepEqual(mixed.ignored_reason_codes?.split(",").sort(), ["automated_anomaly_rechecks_exhausted", "old-full"]);
    assert.equal(dense.pending_observation_count, 41);
    assert.equal(dense.pending_app_store_count, 41);
    assert.equal(dense.pending_web_observation_count, 0);
    for (const row of [mixed, dense]) {
      const detail = await read.getProductSummary(row.slug);
      assert.equal(detail?.pending_observation_count, row.pending_app_store_count);
      assert.equal(detail?.hard_anomaly_count, row.hard_anomaly_count);
    }
  }));

test("PostgreSQL keeps undated price conflicts in the review summary, history badge and evidence", { skip }, () =>
  withFixtures(async db => {
    // Existing views bind to public table OIDs. Read their installed definitions with public
    // visible first, then bind them to the transaction's temporary fixture tables instead.
    await db.$executeRaw`SET LOCAL search_path = pg_catalog, public, pg_temp`;
    const views = await db.$queryRaw<{ name: string; definition: string }[]>`
      SELECT name, pg_get_viewdef(('public.' || name)::regclass) AS definition
      FROM (VALUES ('pending_price_observations_view'), ('price_observation_evidence_view')) v(name)`;
    await db.$executeRaw`SET LOCAL search_path = pg_temp, pg_catalog, public`;
    for (const view of views) {
      await db.$executeRaw(Prisma.raw(`CREATE TEMP VIEW ${view.name} AS ${view.definition}`));
    }
    await db.$executeRaw`CREATE TEMP TABLE price_auto_review_runs (LIKE public.price_auto_review_runs) ON COMMIT DROP`;
    await db.$executeRaw`INSERT INTO products(slug, name) VALUES ('solo', 'Solo'), ('mixed', 'Mixed')`;
    await db.$executeRaw`INSERT INTO plans(product_id, slug, name) SELECT id, 'basic', 'Basic' FROM products`;
    await db.$executeRaw`
      INSERT INTO countries(code, name_zh, name_en, currency)
      SELECT code, code, code, 'USD' FROM string_to_table('US GB CA AU NZ FR DE JP NL SG CH IT ES', ' ') code`;
    await db.$executeRaw`
      INSERT INTO region_prices(product_id, plan_id, country_id, local_price, currency, price_usd,
        billing_platform, data_quality, status, last_checked_at)
      SELECT pl.product_id, pl.id, c.id, 10, 'USD', CASE c.code WHEN 'IT' THEN -10 WHEN 'ES' THEN 0 ELSE 10 END,
        (CASE WHEN c.code = 'JP' THEN 'web' ELSE 'ios' END)::billing_platform, 'verified', 'published',
        CASE WHEN c.code = 'FR' THEN now() WHEN c.code IN ('DE','JP') THEN now() + interval '1 hour'
             WHEN c.code = 'NL' THEN now() - interval '1 hour' END
      FROM plans pl JOIN products p ON p.id = pl.product_id CROSS JOIN countries c
      WHERE c.code <> 'GB' AND (p.slug = 'mixed' OR c.code = 'US')`;
    await db.$executeRaw`
      WITH samples(code, amount, usd) AS (VALUES
        ('US',11,11), ('GB',11,11), ('CA',10,10), ('AU',10,10.20), ('NZ',10,10.21),
        ('FR',11,11), ('DE',11,11), ('JP',11,11), ('NL',11,11), ('SG',10,10), ('CH',11,11),
        ('IT',10,10), ('ES',10,10)
      )
      INSERT INTO price_observations(product_id, plan_id, country_id, raw_price, currency, converted_usd,
        billing_platform, observed_at, status)
      SELECT pl.product_id, pl.id, c.id, s.amount, CASE WHEN c.code = 'SG' THEN 'SGD' ELSE 'USD' END, s.usd,
        (CASE WHEN c.code = 'CH' THEN 'web' ELSE 'ios' END)::billing_platform, now(), 'pending'
      FROM samples s JOIN countries c USING (code) CROSS JOIN plans pl JOIN products p ON p.id = pl.product_id
      WHERE p.slug = 'mixed' OR c.code = 'US'`;

    const read = readers(db);
    const base = { discoveryProduct: "", discoveryJobs: 0, pendingPage: 1, historyPage: 1 };
    const conflict = "conflicts_with_published_price";
    const missing = "no_published_price";
    // Keep local, currency and >2% USD conflicts. Suppress identical prices, exactly 2%,
    // equal/newer verification timestamps and Web observations. A Web price cannot hide iOS.
    // Match the installed view even for corrupt negative or unavailable zero USD baselines.
    const expected = {
      solo: { US: conflict },
      mixed: { US: conflict, GB: missing, NZ: conflict, JP: missing, NL: conflict, SG: conflict, IT: conflict },
    };
    for (const [slug, comparisons] of Object.entries(expected)) {
      const input = { ...base, productQuery: slug, exactProduct: slug, detailProduct: slug };
      const pending = await read.getReviewPageData(input);
      const history = await read.getReviewPageData({ ...input, activeTab: "history" });
      const count = Object.keys(comparisons).length;
      assert.deepEqual([pending.pendingTotal, history.pendingTotal], [count, count], slug);
      assert.deepEqual([pending.pendingProductTotal, history.pendingProductTotal], [1, 1]);
      const [group] = pending.pendingProductGroups;
      assert.equal(group.pendingCount, count);
      assert.equal(group.rows.length, count);
      assert.deepEqual(Object.fromEntries(group.rows.map(r => [r.country_code, r.published_comparison])), comparisons);
      assert.equal(group.rows.find(r => r.country_code === "US")?.published_last_checked_at, null);
    }
    const all = await read.getReviewPageData({ ...base, productQuery: "" });
    assert.deepEqual([all.pendingProductTotal, all.pendingTotal], [2, 8]);
  }));

// Keep the real approval function, price writes and Prisma audit insert on the same session.
// A savepoint isolates each action inside the outer fixture rollback. Record post-commit
// refresh requests without ever running database-wide maintenance against the test host.
test("PostgreSQL rolls back manual downgrades, including the US baseline, and permits a verified retry", { skip }, () =>
  withFixtures(async db => {
    await db.$executeRaw`CREATE TEMP TABLE audit_logs (LIKE public.audit_logs INCLUDING ALL) ON COMMIT DROP`;
    const refreshes: string[] = [];
    const load = serverModules({
      async $transaction(fn: (tx: Prisma.TransactionClient) => Promise<void>) {
        await db.$executeRaw`SAVEPOINT manual_review`;
        try {
          await fn(db);
        } catch (error) {
          await db.$executeRaw`ROLLBACK TO SAVEPOINT manual_review`;
          throw error;
        } finally {
          await db.$executeRaw`RELEASE SAVEPOINT manual_review`;
        }
      },
      $queryRaw(parts: TemplateStringsArray) { refreshes.push(parts.join("?")); },
    });
    const review = load<typeof import("../../lib/admin-price-review.ts")>("../../lib/admin-price-review");
    const actorId = crypto.randomUUID();
    await db.$executeRaw`INSERT INTO products(slug, name) VALUES ('fixture', 'Fixture')`;
    await db.$executeRaw`INSERT INTO plans(product_id, slug, name) SELECT id, 'monthly', 'Monthly' FROM products`;
    await db.$executeRaw`INSERT INTO countries(code, name_zh, name_en, currency)
      VALUES ('US', 'US', 'US', 'USD'), ('CA', 'CA', 'CA', 'CAD')`;
    await db.$executeRaw`
      INSERT INTO region_prices(product_id, plan_id, country_id, local_price, currency, price_usd,
        us_base_price, diff_vs_us_percent, billing_platform, price_type, data_quality, status, last_checked_at)
      SELECT pl.product_id, pl.id, c.id, 10, c.currency, CASE WHEN c.code = 'US' THEN 10 ELSE 8 END,
        10, CASE WHEN c.code = 'US' THEN 0 ELSE -20 END, 'ios', 'list_price', 'verified', 'published',
        CASE WHEN c.code = 'US' THEN now() - interval '1 day' END
      FROM plans pl CROSS JOIN countries c`;
    const [obs] = await db.$queryRaw<{ id: string }[]>`
      INSERT INTO price_observations(product_id, plan_id, country_id, raw_price, currency, converted_usd,
        billing_platform, source_level, confidence_score, raw_payload)
      SELECT pl.product_id, pl.id, c.id, 11, 'USD', 11, 'ios', 'A', 0, '{"evidence":"original"}'::jsonb
      FROM plans pl CROSS JOIN countries c WHERE c.code = 'US' RETURNING id`;
    const state = () => db.$queryRaw`SELECT
      (SELECT jsonb_agg(p ORDER BY p.id) FROM region_prices p) AS prices,
      (SELECT jsonb_agg(o ORDER BY o.id) FROM price_observations o) AS observations,
      (SELECT jsonb_agg(a ORDER BY a.id) FROM audit_logs a) AS audits`;
    const approve = () => review.approvePriceObservation(obs.id, { actorId, taxProfiles: true });
    for (const [level, score, country] of [
      ["A", 0, "US"], ["A", 60, "US"], ["A", 79, "US"], ["B", 95, "US"], ["A", 59, "CA"],
    ] as const) {
      await db.$executeRaw`UPDATE price_observations SET source_level = ${level}::source_level,
        confidence_score = ${score}, country_id = (SELECT id FROM countries WHERE code = ${country})`;
      const before = await state();
      await assert.rejects(approve, /已保留.*已验证.*待审/);
      assert.deepEqual(await state(), before);
      assert.equal(refreshes.length, 0);
    }
    await db.$executeRaw`UPDATE price_observations SET confidence_score = 80,
      country_id = (SELECT id FROM countries WHERE code = 'US')`;
    await approve();
    const prices = await db.$queryRaw<{code: string; amount: number; base: number; quality: string}[]>`
      SELECT c.code, p.price_usd::float8 AS amount, p.us_base_price::float8 AS base, p.data_quality::text AS quality
      FROM region_prices p JOIN countries c ON p.country_id = c.id ORDER BY c.code`;
    assert.deepEqual(prices, [
      { code: "CA", amount: 8, base: 11, quality: "verified" },
      { code: "US", amount: 11, base: 11, quality: "verified" },
    ]);
    assert.equal(await db.auditLog.count({ where: { actorId, targetId: obs.id, action: "approve_price_observation" } }), 1);
    assert.equal(refreshes.length, 2);
    const committed = await state();
    await assert.rejects(approve, /not pending/);
    assert.deepEqual(await state(), committed);
    assert.equal(refreshes.length, 2);

    // A verified list price on iOS must not block unrelated first-time prices.
    for (const [platform, kind] of [["web", "list_price"], ["ios", "promo_price"]] as const) {
      const [fresh] = await db.$queryRaw<{ id: string }[]>`
        INSERT INTO price_observations(product_id, plan_id, country_id, raw_price, currency, converted_usd,
          billing_platform, price_type, source_level, confidence_score)
        SELECT pl.product_id, pl.id, c.id, 7, 'USD', 7, ${platform}::billing_platform, ${kind}::price_type, 'A', 0
        FROM plans pl CROSS JOIN countries c WHERE c.code = 'US' RETURNING id`;
      await review.approvePriceObservation(fresh.id, { actorId });
      const inserted = await db.$queryRaw<{id: string}[]>`
        SELECT id FROM region_prices WHERE billing_platform = ${platform}::billing_platform
          AND price_type = ${kind}::price_type AND data_quality = 'pending_review'`;
      assert.equal(inserted.length, 1);
    }
    assert.equal(await db.auditLog.count(), 3);
  }));
