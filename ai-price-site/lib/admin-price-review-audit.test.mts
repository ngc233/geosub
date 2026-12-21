import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const ts = require("typescript");

type AuditRecord = {
  actorId: string;
  action: string;
  targetType: string;
  targetId?: string;
  newValue?: Record<string, unknown>;
  note?: string;
};

function loadReviewModule({
  failSql = false, productSlug = "chatgpt", commitErrors = [] as unknown[],
  statementConflict = false, refreshConflict = false,
} = {}) {
  const code = ts.transpileModule(
    readFileSync(new URL("./admin-price-review.ts", import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;

  const queries: Array<{ sql: string; inTx: boolean }> = [];
  const audits: Array<{ record: AuditRecord; inTx: boolean }> = [];
  let txCount = 0;

  const runRaw = async (parts: TemplateStringsArray, inTx: boolean, values: unknown[] = []) => {
    const sql = parts.join("?");
    queries.push({ sql, inTx });
    if (failSql) throw new Error("sql review failed");
    if (refreshConflict && sql.includes("refresh_plan_affordability_metrics")) throw { code: "P2034" };
    if (sql.includes("approve_price_observation")) {
      if (statementConflict) {
        throw { code: "P2010", meta: { driverAdapterError: { cause: { originalCode: "40001" } } } };
      }
      if (sql.includes("product.slug <> ?") && values[1] === productSlug) return [];
      return [{ region_price_id: "22222222-2222-4222-8222-222222222222" }];
    }
    if (sql.includes("reject_price_observation") || sql.includes("ignore_price_observation")) {
      if (sql.includes("product.slug IS DISTINCT FROM ?") && values[2] === productSlug) return [];
      return [{ result: "" }];
    }
    if (sql.includes("refresh_matching_app_store_prices")) {
      return [{ revalidated_prices: 4 }];
    }
    if (sql.includes("run_app_store_stability_auto_review")) {
      return [{ approved: 2 }];
    }
    if (sql.includes("quarantine_published_app_store_price_outliers")) {
      return [{ quarantined_rows: 1 }];
    }
    return [];
  };

  const prismaStub = {
    $queryRaw: (parts: TemplateStringsArray) => runRaw(parts, false),
    auditLog: {
      create: async ({ data }: { data: AuditRecord }) => {
        audits.push({ record: data, inTx: false });
      },
    },
    $transaction: async <T,>(
      callback: (tx: {
        $queryRaw: (parts: TemplateStringsArray) => Promise<unknown>;
        auditLog: { create: (args: { data: AuditRecord }) => Promise<void> };
      }) => Promise<T>,
    ) => {
      txCount += 1;
      const before = audits.length;
      const result = await callback({
        $queryRaw: (parts: TemplateStringsArray, ...values: unknown[]) => runRaw(parts, true, values),
        auditLog: {
          create: async ({ data }: { data: AuditRecord }) => {
            audits.push({ record: data, inTx: true });
          },
        },
      });
      if (commitErrors.length) {
        audits.length = before;
        throw commitErrors.shift();
      }
      return result;
    },
  };

  const mod = {
    exports: {} as {
      approvePriceObservation: (
        id: string,
        opts: { actorId: string; taxProfiles?: boolean; note?: string },
      ) => Promise<void>;
      ignorePriceObservation: (
        id: string,
        note: string,
        actorId: string,
      ) => Promise<void>;
      rejectPriceObservation: (
        id: string,
        note: string,
        actorId: string,
      ) => Promise<void>;
      runAppStoreStabilityAutoReview: (actorId: string) => Promise<void>;
    },
  };

  new Function("require", "module", "exports", code)(
    (name: string) => {
      if (name === "server-only") return {};
      if (name === "./prisma") return { adminPrisma: prismaStub };
      return require(name);
    },
    mod,
    mod.exports,
  );

  return { mod: mod.exports, queries, audits, getTxCount: () => txCount };
}

test("approvePriceObservation records actorId and promoted price id atomically before derivative refresh", async () => {
  const ctx = loadReviewModule();
  const obsId = "11111111-1111-4111-8111-111111111111";
  const actorId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

  await ctx.mod.approvePriceObservation(obsId, {
    actorId,
    taxProfiles: true,
    note: "Approved from review center",
  });

  assert.equal(ctx.getTxCount(), 1);
  assert.equal(ctx.audits.length, 1);
  assert.equal(ctx.audits[0].inTx, true);
  assert.equal(ctx.audits[0].record.actorId, actorId);
  assert.equal(ctx.audits[0].record.action, "approve_price_observation");
  assert.equal(ctx.audits[0].record.targetId, obsId);
  assert.equal(
    ctx.audits[0].record.newValue?.promotedRegionPriceId,
    "22222222-2222-4222-8222-222222222222",
  );
  assert.equal(
    ctx.queries.some((q) => q.inTx && q.sql.includes("approve_price_observation")),
    true,
  );
  assert.equal(
    ctx.queries.some(
      (q) => !q.inTx && q.sql.includes("refresh_plan_affordability_metrics"),
    ),
    true,
  );
});

test("manual approval retries one definite commit rollback but not row conflicts or uncertain outcomes", async () => {
  const conflict = { cause: { originalCode: "40001" } };
  const approve = (ctx: ReturnType<typeof loadReviewModule>) => ctx.mod.approvePriceObservation(
    "11111111-1111-4111-8111-111111111111", { actorId: "actor" },
  );
  const retry = loadReviewModule({ commitErrors: [conflict] });
  await approve(retry);
  assert.equal(retry.getTxCount(), 2);
  assert.equal(retry.audits.length, 1);
  assert.equal(retry.queries.filter(q => !q.inTx).length, 1);

  const busy = loadReviewModule({ commitErrors: [conflict, conflict] });
  await assert.rejects(approve(busy), /刷新后核对/);
  assert.equal(busy.getTxCount(), 2);
  const changed = loadReviewModule({ statementConflict: true });
  await assert.rejects(approve(changed), /刷新后核对/);
  assert.equal(changed.getTxCount(), 1);
  const unknown = loadReviewModule({ commitErrors: [new Error("lost connection")] });
  await assert.rejects(approve(unknown), /lost connection/);
  assert.equal(unknown.getTxCount(), 1);
  for (const ctx of [busy, changed, unknown]) {
    assert.equal(ctx.audits.length, 0);
    assert.ok(ctx.queries.every(q => q.inTx));
  }
  const refresh = loadReviewModule({ refreshConflict: true });
  await assert.rejects(approve(refresh), { code: "P2034" });
  assert.equal(refresh.getTxCount(), 1);
  assert.equal(refresh.audits.length, 1);
});

test("individual approval cannot bypass the controlled paid-download batch", async () => {
  const ctx = loadReviewModule({ productSlug: "shadowrocket" });
  await assert.rejects(
    ctx.mod.approvePriceObservation("11111111-1111-4111-8111-111111111111", {
      actorId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    }),
    /Shadowrocket/,
  );
  assert.match(ctx.queries[0].sql, /JOIN products product ON product.id = observation.product_id/);
  assert.equal(ctx.queries.length, 1);
  assert.equal(ctx.audits.length, 0);
});

test("reject and ignore observation write transactional audit logs and skip audit on SQL error", async () => {
  const obsId = "11111111-1111-4111-8111-111111111111";
  const actorId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

  const okCtx = loadReviewModule();
  await okCtx.mod.rejectPriceObservation(obsId, "outlier", actorId);
  await okCtx.mod.ignorePriceObservation(obsId, "duplicate", actorId);

  assert.equal(okCtx.getTxCount(), 2);
  assert.equal(okCtx.audits.length, 2);
  assert.equal(okCtx.audits[0].inTx, true);
  assert.equal(okCtx.audits[0].record.action, "reject_price_observation");
  assert.equal(okCtx.audits[0].record.actorId, actorId);
  assert.equal(okCtx.audits[1].inTx, true);
  assert.equal(okCtx.audits[1].record.action, "ignore_price_observation");
  assert.equal(okCtx.audits[1].record.actorId, actorId);

  const failCtx = loadReviewModule({ failSql: true });
  await assert.rejects(
    failCtx.mod.approvePriceObservation(obsId, { actorId }),
    /sql review failed/,
  );
  assert.equal(failCtx.audits.length, 0);
});

test("runAppStoreStabilityAutoReview records actorId and outcome counts", async () => {
  const ctx = loadReviewModule();
  const actorId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  await ctx.mod.runAppStoreStabilityAutoReview(actorId);

  assert.equal(ctx.audits.length, 1);
  assert.equal(ctx.audits[0].record.actorId, actorId);
  assert.equal(ctx.audits[0].record.action, "run_app_store_auto_review");
  assert.deepEqual(ctx.audits[0].record.newValue, {
    revalidatedPrices: 4,
    autoReviewResultCount: 1,
    quarantinedRows: 1,
  });
});

test("review action entrypoints never discard requireAdmin actor for mutations", () => {
  const reviewActions = readFileSync(
    new URL("../app/admin/review/actions.ts", import.meta.url),
    "utf8",
  );
  const obsActions = readFileSync(
    new URL("../app/admin/price-observations/actions.ts", import.meta.url),
    "utf8",
  );

  assert.doesNotMatch(reviewActions, /^\s*await requireAdmin\("manage"\);$/m);
  assert.doesNotMatch(obsActions, /^\s*await requireAdmin\("manage"\);$/m);
});

test("rejecting or ignoring one paid app observation cannot strand a full intake", async () => {
  const { mod, audits } = loadReviewModule({ productSlug: "shadowrocket" });
  for (const act of [mod.rejectPriceObservation, mod.ignorePriceObservation]) {
    await assert.rejects(act("11111111-1111-4111-8111-111111111111", "test", "actor"), /Shadowrocket/);
  }
  assert.equal(audits.length, 0);
});
