import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadRunner(
  spawnFailure = false,
  existing = false,
  dispatchMode: "spawn" | "queue" = "spawn",
  creation: "success" | "empty" | "error" = "success",
) {
  const queries: string[] = [];
  const invalidated: unknown[] = [];
  let spawns = 0;
  const compiledModule = { exports: {} as { queueAndRunAppStoreCollection: (slug: string) => Promise<unknown> } };
  const source = readFileSync(new URL("./collection-runner.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const fakeProcess = {
    ...process,
    env: {
      ...process.env,
      GEOSUB_COLLECTOR_DISPATCH_MODE: dispatchMode,
    },
  };
  vm.runInNewContext(code, {
    module: compiledModule, exports: compiledModule.exports, process: fakeProcess,
    require(name: string) {
      if (name === "server-only") return {};
      if (name === "node:fs") return { existsSync: () => true };
      if (name === "node:child_process") return {
        spawn() {
          spawns++;
          if (spawnFailure) throw new Error("fixture spawn failed");
          return { pid: 123, once() {}, unref() {} };
        },
      };
      if (name === "@prisma/client") return require(name);
      if (name.endsWith("/admin-product-scope")) return { appStoreJobSql: () => "fixture_predicate" };
      if (name === "next/cache") return { revalidatePath() {} };
      if (name.endsWith("/prisma")) {
        const fakePrisma = {
          async $transaction(fn: (tx: unknown) => Promise<unknown>) { return fn(fakePrisma); },
          async $executeRaw(strings: TemplateStringsArray) { queries.push(strings.join("?")); return 1; },
          async $queryRaw(strings: TemplateStringsArray) {
            const sql = strings.join("?");
            queries.push(sql);
            if (sql.includes("app_store_job_count")) return [{ product_id: "product", app_store_job_count: 1 }];
            if (sql.includes("ranked_jobs")) return [{ job_id: "job" }];
            if (sql.includes("AS in_cooldown")) return [{ in_cooldown: false, running_id: existing ? "run" : null }];
            if (sql.includes("FOR UPDATE")) return [{ id: "job" }];
            if (sql.includes("INSERT INTO collector_job_runs")) {
              if (creation === "error") throw new Error("fixture insert failed");
              return creation === "empty" ? [] : [{ run_id: "run" }];
            }
            return [];
          },
        };
        return { prisma: fakePrisma, adminPrisma: fakePrisma };
      }
      if (name.endsWith("/public-pricing-cache-actions")) return {
        invalidatePublicPricing() { throw new Error("updateTag is only allowed in Server Actions"); },
        invalidatePublicPricingFromRoute: (slug: string) => invalidated.push(slug),
      };
      if (name.endsWith("/internal-collector-revalidation")) return { requestSuccessfulCollectorRevalidation() {} };
      if (name === "./collection-revalidation") return { getCollectionRevalidationPaths: () => ["/admin/review"] };
      return require(name);
    },
  });
  return { run: compiledModule.exports.queueAndRunAppStoreCollection, queries, invalidated, spawns: () => spawns };
}

test("POST collection remains acknowledged after starting a run outside a Server Action", async () => {
  const fixture = loadRunner();
  const result = await fixture.run("local-fixture");
  assert.equal(JSON.stringify(result), JSON.stringify({ queuedCount: 1, runStatus: "queued", runIds: ["run"] }));
  assert.deepEqual(fixture.invalidated, ["local-fixture"]);
  assert.equal(fixture.spawns(), 1);
  const metadata = fixture.queries.find(sql => sql.includes("'backend_root'"));
  assert.ok(metadata);
  assert.match(metadata, /'pid', \?::integer/);
  for (const field of ["backend_root", "runner_path", "command"]) {
    assert.match(metadata, new RegExp(`'${field}', \\?::text`));
  }
});

test("spawn failure records a typed terminal state instead of silently leaving a running row", async () => {
  const fixture = loadRunner(true);
  const result = await fixture.run("local-fixture");
  assert.equal(JSON.stringify(result), JSON.stringify({ queuedCount: 0, runStatus: "failed", runIds: [] }));
  assert.ok(
    fixture.queries.some((sql) =>
      /jsonb_build_object\(\s*'state', \?::text,\s*'failure_phase', \?::text,\s*'error_code', \?::text\s*\)/.test(sql),
    ),
  );
  assert.deepEqual(fixture.invalidated, []);
});

test("an existing running record is reused without spawning another process", async () => {
  const fixture = loadRunner(false, true);
  await fixture.run("local-fixture");
  assert.equal(fixture.spawns(), 0);
});

test("queue dispatch mode creates the DB run record without spawning a child process", async () => {
  const fixture = loadRunner(false, false, "queue");
  const result = await fixture.run("local-fixture");
  assert.equal(
    JSON.stringify(result),
    JSON.stringify({ queuedCount: 1, runStatus: "queued", runIds: ["run"] }),
  );
  assert.equal(fixture.spawns(), 0);
  assert.deepEqual(fixture.invalidated, ["local-fixture"]);
  assert.ok(fixture.queries.some((sql) => sql.includes("'dispatch_mode'")));
});

for (const mode of ["queue", "spawn"] as const) {
  for (const creation of ["error", "empty"] as const) {
    test(`${mode} refuses ${creation} run creation before scheduling or spawning`, async () => {
      const fixture = loadRunner(false, false, mode, creation);
      const result = await fixture.run("local-fixture");
      assert.equal(JSON.stringify(result), JSON.stringify({ queuedCount: 0, runStatus: "failed", runIds: [] }));
      assert.equal(fixture.spawns(), 0);
      assert.equal(fixture.queries.some(sql => sql.includes("UPDATE collector_jobs")), false);
      assert.deepEqual(fixture.invalidated, []);
    });
  }
}
