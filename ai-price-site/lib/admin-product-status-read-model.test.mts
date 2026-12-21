import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import vm from "node:vm";
import ts from "typescript";
import { Prisma } from "@prisma/client";

const libDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(libDir, "..");

function readProjectFile(fileName: string) {
  return readFileSync(resolve(projectRoot, fileName), "utf8");
}

test("canonical product status read model uses adminPrisma, platform scope, and SQL LIMIT/OFFSET pagination", () => {
  const source = readProjectFile("lib/admin-product-status-read-model.ts");

  assert.match(source, /import \{ adminPrisma as prisma \} from "\.\/prisma"/);
  assert.match(source, /officialWebEligibleJobSql\("product", "job"\)/);
  assert.match(source, /webPricingScopeJoinSql\(/);
  assert.match(source, /LIMIT \$\{pagination\.pageSize\}\s+OFFSET \$\{pagination\.offset\}/);
  assert.match(source, /export function normalizeSqlPagination/);
  assert.match(source, /export function resolveCatalogOrderSql/);
  assert.match(source, /export async function queryCanonicalProductsPage/);
  assert.match(source, /export async function queryCanonicalPipelinePage/);
});

test("admin read-model cache invalidates canonical productStatus prefix on catalog and pricing mutations", () => {
  const cacheSource = readProjectFile("lib/admin-read-model-cache.ts");

  assert.match(cacheSource, /productStatus: "product-status:"/);
  assert.match(
    cacheSource,
    /invalidateAdminPricingReadModels[\s\S]*?ADMIN_READ_MODEL_PREFIXES\.productStatus/,
  );
  assert.match(
    cacheSource,
    /invalidateAdminCatalogReadModels[\s\S]*?ADMIN_READ_MODEL_PREFIXES\.productStatus/,
  );
});

const compiled = ts.transpileModule(readProjectFile("lib/admin-product-status-read-model.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function withResults(rows: unknown[]) {
  const queries: Prisma.Sql[] = [];
  const exports = {} as typeof import("./admin-product-status-read-model.ts");
  vm.runInNewContext(compiled, {
    exports,
    require(name: string) {
      if (name === "server-only") return {};
      if (name === "@prisma/client") return { Prisma };
      if (name === "./admin-product-scope") {
        return {
          officialWebEligibleJobSql: () => Prisma.sql`TRUE`,
          webPricingScopeJoinSql: () => Prisma.empty,
          pricingJobSql: () => Prisma.sql`TRUE`,
        };
      }
      if (name === "./prisma") {
        return { adminPrisma: {
          async $queryRaw(strings: TemplateStringsArray, ...values: unknown[]) {
            queries.push(Prisma.sql(strings, ...values));
            return rows;
          },
        } };
      }
      assert.fail(name);
    },
  });
  return { queries, ...exports };
}

test("catalog preserves unfiltered category counts and clamps pagination in one read", async () => {
  const summary = [
    { category: "ai", operational_status: "pending", product_count: 26, plan_count: 31, price_count: 40 },
    { category: "ai", operational_status: "published", product_count: 2, plan_count: 3, price_count: 5 },
    { category: "software", operational_status: "pending", product_count: 4, plan_count: 4, price_count: 9 },
  ];
  const model = withResults([{ summary, archived_count: 3, product_id: "last" }]);
  const result = await model.queryCanonicalProductsPage({
    category: "ai", state: "pending", page: "99", q: "bound-value",
  });
  assert.equal(model.queries.length, 1);
  const [query] = model.queries;
  assert.equal(query.sql.match(/WITH base_products AS/g)?.length, 1);
  assert.match(query.sql, /OFFSET LEAST\([\s\S]+FROM matches/);
  assert.ok(query.values.includes("%bound-value%"));
  assert.ok(!query.sql.includes("bound-value"));
  assert.equal(result.pagination.page, 2);
  assert.equal(result.pagination.total, 26);
  assert.equal(result.operationalCounts.published, 2);
  assert.equal(result.totalPlans, 34);
  assert.equal(result.totalPrices, 45);
  assert.equal(result.archivedCount, 3);
  assert.deepEqual(result.summaryRows, summary);
  assert.equal(JSON.stringify(result.rows), '[{"product_id":"last"}]');
});

test("empty results return metadata with no phantom products", async () => {
  const model = withResults([{ summary: null, archived_count: 7, product_id: null, readiness: null }]);
  const catalog = await model.queryCanonicalProductsPage({ q: "absent" });
  assert.equal(catalog.archivedCount, 7);
  assert.equal(catalog.pagination.page, 1);
  assert.equal(catalog.rows.length, 0);
  const pipeline = await model.queryCanonicalPipelinePage({ q: "absent" });
  assert.equal(pipeline.rows.length, 0);
  assert.equal(pipeline.closestToPublish, null);
  assert.equal(pipeline.allCount, 0);
});

test("pipeline recommendation remains independent of stage and page", async () => {
  const summary = [{ operational_status: "pending", count: 3 }];
  const model = withResults([
    { summary, product_id: "next", readiness: 4, is_closest: true },
  ]);
  const result = await model.queryCanonicalPipelinePage({ stage: "published" });
  assert.equal(model.queries.length, 1);
  assert.match(model.queries[0].sql, /closest AS \(\s*SELECT \* FROM ranked/);
  assert.equal(result.stageCounts.pending, 3);
  assert.equal(result.allCount, 3);
  assert.equal(result.pagination.total, 0);
  assert.equal(result.rows.length, 0);
  assert.equal(JSON.stringify(result.closestToPublish), '{"product_id":"next"}');
});
