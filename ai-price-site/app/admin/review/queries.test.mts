import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import vm from "node:vm";
import { Prisma } from "@prisma/client";
import ts from "typescript";
import type { ReviewPageQueryInput } from "./queries.ts";

const code = ts.transpileModule(readFileSync(new URL("./queries.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const base = {
  productQuery: "", discoveryProduct: "", discoveryJobs: 0, pendingPage: 1, historyPage: 1,
};
const product = { productQuery: "example", exactProduct: "example", detailProduct: "example" };

async function readReview(input: ReviewPageQueryInput, empty = false) {
  const queries: Prisma.Sql[] = [];
  let active = 0;
  let peak = 0;
  const adminPrisma = {
    async $queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
      const query = Prisma.sql(strings, ...values);
      queries.push(query);
      peak = Math.max(peak, ++active);
      await setImmediate();
      active--;
      if (empty) return [];
      const sql = query.sql;
      const counts = { total_product_count: 1, total_observation_count: 15 };
      if (sql.includes("WITH scoped_pending")) {
        return [{ ...counts, product_slug: "example", pending_count: 15, rejected_count: 2 }];
      }
      if (sql.includes("COUNT(DISTINCT observation.product_id)")) return [counts];
      if (sql.includes("AS history_count")) {
        return [{ history_count: 32, approved_count: 27, ignored_count: 3, rejected_count: 2 }];
      }
      if (sql.includes("FROM price_auto_review_runs")) return [{ auto_approved_count: 4 }];
      if (sql.includes("WITH selected_history")) return [{ id: "reviewed" }];
      if (sql.includes("WITH detail_rows")) {
        return [{ product_slug: "example", plan_slug: "basic", evidence_note: "sample" }];
      }
      if (sql.includes("AS has_fresh_success")) return [{ product_slug: "example", has_fresh_success: true }];
      if (sql.includes("AS app_store_job_count")) return [{ product_slug: "example", app_store_job_count: 1 }];
      if (sql.includes("FROM collector_jobs job")) return [{ status: "active" }];
      assert.fail("Unexpected review query");
    },
  };
  const exports = {} as typeof import("./queries.ts");
  vm.runInNewContext(code, {
    exports,
    require(name: string) {
      if (name === "@prisma/client") return { Prisma };
      if (name.endsWith("/prisma")) return { adminPrisma };
      if (name.endsWith("/admin-product-scope")) {
        return { appStoreJobSql: () => Prisma.sql`TRUE`, pricingJobSql: () => Prisma.sql`TRUE` };
      }
      if (name.endsWith("/admin-performance")) {
        return { measureAdminWorkload: (_name: string, read: () => unknown) => read() };
      }
      assert.fail(`Unexpected review dependency ${name}`);
    },
  });
  const data = await exports.getReviewPageData(input);
  assert.ok(peak <= 3, "Keep a navigation slot free in the default four-connection admin pool");
  const sql = queries.map((query) => query.sql).join("\n");
  assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE)\b|price_auto_review_decisions|INTERVAL '14 days'/i);
  if (!empty) {
    assert.equal(data.pendingTotal, 15);
    assert.equal(data.historyTotal, 32);
    assert.equal(data.historyTotalPages, 2);
    assert.deepEqual([data.approvedCount, data.ignoredCount, data.rejectedCount], [27, 3, 2]);
    assert.equal(data.latestAutoReview?.auto_approved_count, 4);
  }
  return { data, sql, queries };
}

test("default pending tab reads counts without history details or unopened evidence", async () => {
  const { data, sql, queries } = await readReview(base);
  assert.equal(queries.length, 5);
  assert.doesNotMatch(sql, /selected_history|price_observation_evidence_view/);
  assert.equal(data.collectorStatus?.status, "active");
  assert.match(sql, /WHERE run\.job_id = job\.id\s+ORDER BY run\.started_at DESC, run\.created_at DESC, run\.id DESC\s+LIMIT 1/);
  assert.equal(data.pendingProductGroups[0].hasFreshSuccess, true);
  assert.equal(data.pendingProductGroups[0].rejectedCount, 2);
  assert.equal(data.historyRows.length, 0);
});

test("both pending counters require a known check time to supersede a conflicting price", async () => {
  for (const activeTab of ["pending", "history"] as const) {
    const { queries } = await readReview({ ...base, activeTab });
    const scope = queries.find(query => query.sql.includes("pending_price_observations_view"));
    assert.ok(scope);
    assert.match(scope.sql, /\(published\.last_checked_at >= observation\.observed_at\) IS TRUE\s+OR/);
  }
});

test("pending evidence is scoped to a product on the page and paginated independently", async () => {
  const { data, queries } = await readReview({ ...base, ...product, activeTab: "pending", detailPage: 2 });
  assert.equal(queries.length, 7);
  const selected = queries.find((query) => query.sql.includes("AS app_store_job_count"));
  assert.equal(selected?.sql.match(/ORDER BY run\.started_at DESC, run\.created_at DESC, run\.id DESC\s+LIMIT 1/g)?.length, 2);
  const details = queries.filter((query) => query.sql.includes("price_observation_evidence_view"));
  assert.equal(details.length, 1);
  assert.deepEqual(details[0].values, ["example", 10, 20]);
  assert.equal(data.pendingProductGroups[0].plans[0].rows[0].evidence_note, "sample");
  const other = await readReview({ ...base, detailProduct: "not-on-page" });
  assert.doesNotMatch(other.sql, /price_observation_evidence_view/);
});

test("history keeps filters, counters and pagination without pending details or collector status", async () => {
  const { data, queries, sql } = await readReview({ ...base, ...product, activeTab: "history", historyPage: 2 });
  assert.equal(queries.length, 5);
  assert.doesNotMatch(sql, /product_page|price_observation_evidence_view|has_fresh_success|latest_run_output/);
  assert.equal(data.pendingProductGroups.length, 0);
  assert.equal(data.selectedAppStoreJobCount, 1);
  assert.equal(data.historyRows[0].id, "reviewed");
  for (const marker of ["pending_price_observations_view", "AS history_count", "WITH selected_history"]) {
    const query = queries.find((item) => item.sql.includes(marker));
    assert.ok(query, marker);
    assert.ok(query.values.includes("example"), marker);
    assert.ok(!query.sql.includes("example"));
  }
  const history = queries.find((item) => item.sql.includes("WITH selected_history"));
  assert.deepEqual(history?.values.slice(-2), [25, 25]);
});

test("empty tabs still display valid counters and pagination", async () => {
  for (const activeTab of ["pending", "history"] as const) {
    const { data } = await readReview({ ...base, activeTab }, true);
    assert.deepEqual([data.pendingTotal, data.historyTotal, data.pendingTotalPages, data.historyTotalPages], [0, 0, 1, 1]);
    assert.equal(data.latestAutoReview, null);
    assert.equal(data.historyRows.length + data.pendingProductGroups.length, 0);
  }
});
