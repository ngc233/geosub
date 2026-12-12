import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as records from "./price-records.ts";
import * as facts from "./pricing-page-facts.ts";
import * as policy from "./public-pricing-cache.ts";
import type { ProductPlan } from "./public-pricing-model.ts";
import * as fixtures from "./test-fixtures/homepage.ts";

const require = createRequire(import.meta.url);
const asSource = (path: string) => ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
  fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const readerSource = asSource("./plan-price-change-log.ts");
const panelSource = asSource("../components/PlanPriceChangeLog.tsx");
const now = new Date("2026-08-31T12:00:00Z");
const fixtureRows = fixtures.fictionalPriceHistoryRecords(now);

function plan(slug = "plus", billing: ProductPlan["billing"] = "monthly", platforms = ["ios"]): ProductPlan {
  return { name: slug, slug, billing, regions: platforms.map(billingPlatform => ({
    billingPlatform, code: "TR", rank: 1, country: "Turkey", priceUsd: 20, localPrice: "TRY 700", tax: "",
  })) };
}

function harness({ rows = fixtureRows, fixture = false, truncated = false, fail = "", listed = true } = {}) {
  const queries: string[] = [];
  const logs: unknown[][] = [];
  const cache = new Map<string, unknown>();
  const settings: { tags: string[]; revalidate: number }[] = [];
  const revalidationErrors: string[] = [];
  const privateError = new Error("SELECT raw_payload FROM price_observations: secret-price=123.45");
  const directoryProducts = listed ? fixtures.fictionalPriceRecordProducts() : [];
  const runtime: Record<string, unknown> = {
    "server-only": {}, "./price-records": records, "./pricing-page-facts": facts, "./public-pricing-cache": policy,
    "./test-fixtures/homepage": {
      isHomepageFixtureEnabled: () => fixture, fictionalPriceHistoryRecords: () => fixtureRows,
      fictionalPriceRecordProducts: fixtures.fictionalPriceRecordProducts,
    },
    "./price-records-data": {
      getProductPriceRecords: async (slug: string) => {
        queries.push(slug);
        if (fail === "records") throw privateError;
        return { records: rows, truncated };
      },
      getPriceRecordProducts: async () => {
        queries.push("directory");
        if (fail === "directory") throw privateError;
        return directoryProducts;
      },
    },
    "next/cache": {
      unstable_cache: (load: () => Promise<unknown>, keys: string[], options: typeof settings[number]) => async () => {
        const key = JSON.stringify(keys);
        settings.push(options);
        if (!cache.has(key)) {
          try { cache.set(key, JSON.parse(JSON.stringify(await load()))); }
          catch (error) { revalidationErrors.push(String(error)); throw error; }
        }
        return cache.get(key);
      },
    },
  };
  function evaluate(source: string, modules: Record<string, unknown>) {
    const exports = {};
    vm.runInNewContext(source, {
      exports, process, console: { error: (...args: unknown[]) => logs.push(args) },
      require: (id: string) => Object.hasOwn(modules, id) ? modules[id] : require(id),
    });
    return exports;
  }
  const reader = evaluate(readerSource, runtime) as typeof import("./plan-price-change-log.ts");
  // In these null-render tests a JSX return would itself fail the assertion.
  const { default: panel } = evaluate(panelSource, {
    "../lib/plan-price-change-log": reader, "../lib/canvas-ui-copy": {}, "../lib/locale-format": {},
    "./StaticCountryFlag": {}, "./PublicIcon": {}, "next/link": {}, "node:fs": { readdirSync: () => [] },
  }) as typeof import("../components/PlanPriceChangeLog.tsx");
  return { reader, queries, cache, settings, logs, revalidationErrors,
    render: () => panel({ locale: "en", category: "ai", productSlug: "chatgpt", plan: plan() }) };
}

function observation(day: number, options: Partial<records.PriceObservationRecord> = {}, cycle = "monthly"): records.PriceObservationRecord {
  const row = { ...fixtureRows[0], id: `00000000-0000-4000-8000-${String(day).padStart(12, "0")}`,
    category: "ai" as const, productSlug: "chatgpt", planSlug: "plus", amount: 20 + day, ...options };
  const priceText = `${row.currency} ${row.amount}`;
  return { ...row, originalPriceText: priceText, observedAt: new Date(+now - (20 - day) * 86400000).toISOString(),
    snapshot: { country: row.countryCode, planSpecSlug: row.planSlug, billingCycle: cycle,
      inAppPurchases: Array.from({ length: 200 }, () => ({ Name: row.itemName, PriceText: priceText })) } };
}

test("each category, product, plan and billing cycle gets its own verified stream and cache key", async () => {
  const rows = [observation(1), observation(2), observation(3, { planSlug: "pro" }), observation(4, { planSlug: "pro" }),
    observation(5, {}, "yearly"), observation(6, {}, "yearly"), observation(7, { platform: "web" }),
    observation(8, { platform: "web" }), observation(9, { category: "streaming" }), observation(10, { category: "streaming" }),
    observation(11, { productSlug: "other" }), observation(12, { productSlug: "other" })];
  const { reader, queries } = harness({ rows });
  for (const [category, product, selected, after] of [
    ["ai", "chatgpt", plan(), 2], ["ai", "chatgpt", plan("pro"), 4], ["ai", "chatgpt", plan("plus", "yearly"), 6],
    ["streaming", "chatgpt", plan(), 10], ["ai", "other", plan(), 12],
  ] as const) {
    const events = await reader.getPlanPriceChangeLog(category, product, selected);
    assert.deepEqual(Array.from(events, event => event.id), [observation(after).id]);
  }
  await reader.getPlanPriceChangeLog("ai", "chatgpt", plan());
  assert.equal(queries.length, 5);
});

test("software, empty regions, Web, mixed and unknown channels exit before any cache or database read", async () => {
  for (const fixture of [false, true]) {
    const r = harness({ fixture });
    for (const platforms of [[], ["web"], ["ios", "web"], ["android"], [""]]) {
      assert.equal((await r.reader.getPlanPriceChangeLog("ai", "chatgpt", plan("plus", "monthly", platforms))).length, 0);
    }
    assert.equal((await r.reader.getPlanPriceChangeLog("software", "chatgpt", plan())).length, 0);
    assert.deepEqual(r.queries, []);
    assert.equal(r.settings.length, 0);
  }
});

test("cache stores the five newest scalar projections with both pricing tags and the pricing TTL", async () => {
  const rows = Array.from({ length: 9 }, (_, index) => observation(index + 1));
  const r = harness({ rows });
  const events = await r.reader.getPlanPriceChangeLog("ai", "chatgpt", plan());
  assert.deepEqual(Array.from(events, e => e.id), rows.slice(-5).reverse().map(row => row.id));
  for (const e of events) {
    assert.deepEqual(Object.keys(e).sort(), ["afterAmount", "beforeAmount", "countryCode", "currency", "direction", "id", "observedAt", "percent"]);
    assert.equal(e.direction, "increase");
    assert.equal(e.percent, Math.round((e.afterAmount / e.beforeAmount - 1) * 1000) / 10);
  }
  assert.deepEqual([...r.cache.values()], [events]);
  assert.deepEqual(Array.from(r.settings[0].tags), [policy.PUBLIC_PRICING_CACHE_TAG, policy.getPublicPricingProductCacheTag("chatgpt")]);
  assert.equal(r.settings[0].revalidate, policy.PUBLIC_PRICING_REVALIDATE_SECONDS);
});

test("empty, interrupted and truncated evidence render no section and skip the history directory", async () => {
  for (const options of [{ rows: [] }, { rows: [observation(1), observation(2, { status: "rejected" }), observation(3)] }, { truncated: true }]) {
    const r = harness(options);
    assert.equal(await r.render(), null);
    assert.deepEqual(r.queries, ["chatgpt"]);
    assert.deepEqual(r.logs, []);
  }
});

test("record and history directory failures render nothing and expose only a safe diagnostic", async () => {
  for (const fail of ["records", "directory"]) {
    const r = harness({ fail });
    assert.equal(await r.render(), null);
    assert.deepEqual(JSON.parse(JSON.stringify(r.logs)), [[{ event: "plan_price_change_log_unavailable" }]]);
    assert.deepEqual(r.revalidationErrors, ["Error: Public plan history unavailable"]);
  }
});

test("development fixtures and the database reader agree on events, snapshots and product history membership", async () => {
  const live = harness();
  const local = harness({ fixture: true });
  for (const [category, slug, planSlug] of [["ai", "chatgpt", "plus"], ["streaming", "netflix", "standard"], ["ai", "chatgpt", "pro"]] as const) {
    const result = await live.reader.getPlanPriceChangeLog(category, slug, plan(planSlug));
    const fixture = await local.reader.getPlanPriceChangeLog(category, slug, plan(planSlug));
    assert.deepEqual(JSON.parse(JSON.stringify(fixture)), result);
    assert.equal(result.length > 0, planSlug !== "pro");
  }
  for (const r of [live, local]) {
    assert.equal(await r.reader.hasPublicProductPriceHistory("netflix"), true);
    assert.equal(await r.reader.hasPublicProductPriceHistory("unknown"), false);
  }
  assert.deepEqual(local.queries, []);
  assert.equal(local.settings.length, 0);
});
