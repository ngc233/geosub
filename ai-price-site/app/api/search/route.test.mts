import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate as tick } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as search from "../../../lib/public-search.ts";
import * as chrome from "../../../lib/public-chrome-search.ts";
import * as pricingFx from "../../../lib/pricing-detail-fx.ts";
import { conversionDeadline, type HubRate } from "../../../lib/price-fx.ts";
import { getCurrentPlanName } from "../../../lib/current-plan-names.ts";
import { PUBLIC_EXCHANGE_RATE_CACHE_TAG, PUBLIC_PRICING_NAVIGATION_CACHE_TAG } from "../../../lib/public-pricing-cache.ts";
import * as labels from "../../../lib/pricing-labels.ts";
import * as routes from "../../../lib/pricing-routes.ts";

const source = ts.transpileModule(readFileSync(new URL("./route.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const fiveMinutes = 300_000;
const oneDay = 86_400_000;
const shared = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";
type Snapshot = { generation: string; freshUntil: number; payload: chrome.ChromeSearchIndexPayload };
type ResponseBody = { entries?: chrome.ChromeSearchCatalogEntry[]; results: chrome.ChromeSearchResult[] };

function product(slug: string, name: string, plans: string[] = [], description = "") {
  return { id: slug, slug, name, plans: plans.map(plan => ({
    id: slug + plan, slug: plan.toLowerCase(), name: name + " " + plan, description,
  })), category: "software", description };
}

function handler(production = false) {
  const state = {
    now: 0, fixture: false, fail: false, cacheReads: 0, builds: 0, active: 0, peak: 0,
    rates: {} as Record<string, HubRate>, batches: [] as string[][],
    validThroughMs: Number.MAX_SAFE_INTEGER, price: 12, gate: Promise.resolve(), generationGate: Promise.resolve(), locales: new Set<string>(),
    products: [product("microsoft-365", "Microsoft 365", ["Basic", "Personal", "Family"])],
    after: [] as (() => Promise<void>)[],
  };
  const db = {
    product: { findMany: async () => {
      state.builds++;
      if (state.fail) throw new Error("database offline");
      return state.products;
    } },
    $queryRaw: async () => [],
  };
  // Model Next's disk SWR: the caller can receive an old payload even as the callback rebuilds it.
  const disk = new Map<string, Snapshot>();
  let generation: Promise<string | Snapshot> | undefined;
  function expireTag(tag: string) {
    if (![PUBLIC_PRICING_NAVIGATION_CACHE_TAG, PUBLIC_EXCHANGE_RATE_CACHE_TAG].includes(tag)) return;
    generation = undefined;
    disk.clear();
  }
  function unstable_cache(build: () => Promise<string | Snapshot>, keyParts: string[], options: { tags?: string[] }) {
    const [key] = keyParts;
    if (key === "public-chrome-search-generation-v2") {
      assert.ok(options.tags?.includes(PUBLIC_PRICING_NAVIGATION_CACHE_TAG));
      assert.ok(options.tags?.includes(PUBLIC_EXCHANGE_RATE_CACHE_TAG));
      return async () => {
        const observed = generation ??= build();
        await state.generationGate;
        return observed;
      };
    }
    if (key !== "public-chrome-search-index-v3") return build;
    assert.ok(options.tags?.includes(PUBLIC_PRICING_NAVIGATION_CACHE_TAG));
    assert.ok(options.tags?.includes(PUBLIC_EXCHANGE_RATE_CACHE_TAG));
    const cacheKey = JSON.stringify(keyParts);
    return async () => {
      state.cacheReads++;
      const previous = disk.get(cacheKey);
      if (previous && state.now < previous.freshUntil) return previous;
      const refreshing = build().then(snapshot => {
        assert.ok(typeof snapshot === "object", "expected a catalog snapshot");
        disk.set(cacheKey, snapshot);
        return snapshot;
      });
      if (!previous) return refreshing;
      void refreshing.catch(() => {});
      return previous;
    };
  }
  const imports: Record<string, unknown> = {
    server: { NextResponse: Response, after: (work: () => Promise<void>) => state.after.push(work) },
    "public-pricing-cache": { PUBLIC_PRICING_NAVIGATION_CACHE_TAG, PUBLIC_EXCHANGE_RATE_CACHE_TAG },
    "pricing-detail-fx": pricingFx, "price-fx": { conversionDeadline }, "current-plan-names": { getCurrentPlanName },
    "exchange-rates": { getLatestUsdExchangeRates: async (codes: string[]) => {
      state.batches.push(codes);
      return state.rates;
    } },
    cache: { unstable_cache }, client: { PublishStatus: {}, ProductCategory: {}, Locale: {}, Prisma: { sql: () => "" } },
    prisma: { prisma: db }, "public-search": search, "pricing-labels": labels, "pricing-routes": routes,
    "site-locale": { isPreparedSiteLocale: () => true, normalizeSiteLocale: (value: string) => value },
    "public-style-rollout": { isUnifiedPublicLocale: () => true },
    "country-hubs": { priorityCountries: [] }, "read-game-offers": { readPublishedGameCatalog: async () => ({ games: [] }) },
    "search-aliases": { getActiveSearchAliases: async () => [{ targetKind: "product", productId: "microsoft-365", alias: "WorkSuite" }] },
    "current-plan-scope": { selectCurrentOrLegacyPlans: (plans: unknown[]) => plans },
    homepage: { isHomepageFixtureEnabled: () => state.fixture, fictionalHomepageSource: () => ({ prices: [] }) },
    "pricing-product-store": { getPublicPricingProduct: async (slug: string, locale: string) => {
      state.peak = Math.max(state.peak, ++state.active);
      state.locales.add(locale);
      const usd = state.price;
      try {
        await state.gate;
        const product = state.products.find(row => row.slug === slug);
        return product && { ...product, plans: product.plans.map(plan => ({
          ...plan, billing: "monthly", regions: [
            { code: "US", country: "US", validThroughMs: state.validThroughMs, billingPlatform: "ios", dataQuality: "verified", currencyCode: "USD", localPriceValue: usd, priceUsd: usd },
            { code: "NG", country: "NG", billingPlatform: "ios", dataQuality: "verified", currencyCode: "NGN", localPriceValue: 3000, priceUsd: 1 },
          ],
        })) };
      } finally { state.active--; }
    } },
    "public-chrome-search": chrome,
  };
  const route = {} as { GET: (request: { nextUrl: URL }) => Promise<Response> };
  runInNewContext(source, {
    exports: route, crypto: webcrypto, process: { env: { NODE_ENV: production ? "production" : "test" } },
    Date: class extends Date {
      constructor() { super(state.now); }
      static now() { return state.now; }
    },
    console: { warn() {} }, require: (id: string) => imports[id.split("/").at(-1)!] ?? {},
  });
  const get = (params = "index=1", locale = "zh") =>
    route.GET({ nextUrl: new URL(`http://localhost/api/search?view=chrome&locale=${locale}&${params}`) });
  return { state, get, expireTag };
}

function headers(response: Response, expected: string) {
  assert.equal(response.headers.get("cache-control"), expected);
  assert.equal(response.headers.get("cdn-cache-control"), expected);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
}

test("chrome GET serves the previous snapshot while exactly one disk and process refresh is pending", async () => {
  const { get, state } = handler();
  const price = async () => ((await (await get()).json()) as Snapshot["payload"]).entries[0].minimumUsd;
  assert.equal(await price(), 12);
  state.now = fiveMinutes - 1;
  assert.equal(await price(), 12);
  assert.equal(state.cacheReads, 1);
  const gate = Promise.withResolvers<void>();
  state.gate = gate.promise;
  state.price = 18;
  state.now++;
  assert.deepEqual(await Promise.all([price(), price(), price()]), [12, 12, 12]);
  assert.equal(state.cacheReads, 2);
  assert.equal(state.builds, 2);
  gate.resolve();
  await tick();
  assert.equal(await price(), 18);
  assert.equal(state.builds, 2);
});

test("publishing a lower price invalidates a fresh, prewarmed search index", async () => {
  const { state, get, expireTag } = handler(true);
  const price = async () => (await (await get("q=office")).json()).results[0].minimumUsd;
  state.price = 19.99;
  await get("q=");
  await state.after[0]();
  assert.equal(await price(), 19.99);
  state.price = 18.40;
  expireTag(PUBLIC_PRICING_NAVIGATION_CACHE_TAG);
  assert.equal(await price(), 18.40);
  assert.equal(state.builds, 3); // Initial zh/en warmup, then one fresh zh catalog.
});

test("FX refresh replaces both cached layers and batches product and plan source currencies once", async () => {
  const { state, get, expireTag } = handler();
  state.products.push(product("apple-music", "Apple Music", ["Family"]));
  const prices = async () => ((await (await get()).json()) as Snapshot["payload"]).entries.map(row => row.minimumUsd);
  state.price = 19.99;
  const initial = await prices();
  assert.equal(initial.length, 6);
  assert.ok(initial.every(n => n === 19.99));
  state.rates = { NGN: { rate: 200, fetchedAt: new Date(0).toISOString(), rateDate: "1970-01-01", source: "fixture", isFallback: false } };
  assert.deepEqual(await prices(), initial);
  expireTag(PUBLIC_EXCHANGE_RATE_CACHE_TAG);
  assert.deepEqual(await prices(), initial.map(() => 15));
  assert.equal(state.batches.length, 2);
  for (const batch of state.batches) {
    assert.equal(batch.filter(code => code === "NGN").length, 1);
    assert.ok(batch.includes("CNY"));
  }
  assert.equal(state.builds, 2);
});

test("a query after publication rechecks a tag read that started before publication", async () => {
  const { state, get, expireTag } = handler();
  const price = async () => (await (await get("q=office")).json()).results[0].minimumUsd;
  state.price = 19.99;
  assert.equal(await price(), 19.99);
  const gate = Promise.withResolvers<void>();
  state.generationGate = gate.promise;
  const previous = price();
  await tick();
  state.price = 18.40;
  expireTag(PUBLIC_PRICING_NAVIGATION_CACHE_TAG);
  const current = price();
  gate.resolve();
  assert.equal(await previous, 19.99);
  assert.equal(await current, 18.40);
});

for (const phase of ["cold build", "background refresh"]) {
  test(`price invalidation isolates the next query from an in-flight ${phase}`, async () => {
    const { state, get, expireTag } = handler();
    const price = async () => (await (await get("q=office")).json()).results[0].minimumUsd;
    state.price = 19.99;
    if (phase === "background refresh") {
      assert.equal(await price(), 19.99);
      state.now = fiveMinutes;
    }
    const gate = Promise.withResolvers<void>();
    state.gate = gate.promise;
    const oldQuery = price();
    await tick();
    assert.equal(state.active, 1);
    state.price = 18.40;
    expireTag(PUBLIC_PRICING_NAVIGATION_CACHE_TAG);
    const newQuery = price();
    await tick();
    gate.resolve();
    assert.equal(await oldQuery, 19.99);
    assert.equal(await newQuery, 18.40);
    assert.equal(await price(), 18.40);
    assert.equal(state.builds, phase === "cold build" ? 2 : 3);
  });
}

test("a late disk write for a revoked generation cannot become the next query's fresh price", async () => {
  const { state, get, expireTag } = handler();
  const price = async () => (await (await get("q=office")).json()).results[0].minimumUsd;
  const gate = Promise.withResolvers<void>();
  state.price = 19.99;
  state.gate = gate.promise;
  const oldQuery = price();
  await tick();
  assert.equal(state.active, 1);
  state.price = 18.40;
  expireTag(PUBLIC_PRICING_NAVIGATION_CACHE_TAG);
  gate.resolve();
  assert.equal(await oldQuery, 19.99); // The old build writes to the stable disk key after invalidation.
  assert.equal(await price(), 18.40);
  assert.equal(state.builds, 2);
});

test("failed refresh keeps its original age; expired and cold requests fail closed and can retry", async () => {
  const { get, state } = handler();
  assert.equal((await get()).status, 200);
  state.fail = true;
  state.now = fiveMinutes;
  assert.equal((await get()).status, 200);
  await tick();
  state.now = oneDay;
  const failed = await get();
  assert.equal(failed.status, 503);
  headers(failed, "private, no-store");
  state.fail = false;
  const [a, b] = await Promise.all([get(), get()]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal(state.cacheReads, 4);
});

test("production warmup runs after the first response and shares six concurrent reads with real requests", async () => {
  const { get, state } = handler(true);
  state.products = Array.from({ length: 10 }, (_, i) => product("item-" + i, "Item " + i));
  const response = await get("q=");
  headers(response, shared);
  assert.equal(state.builds, 0);
  assert.equal(state.after.length, 1);
  const gate = Promise.withResolvers<void>();
  state.gate = gate.promise;
  const warm = state.after[0]();
  const requests = [get("index=1", "en"), get("index=1", "zh")];
  await tick();
  assert.equal(state.active, 6);
  gate.resolve();
  await Promise.all([warm, ...requests]);
  assert.deepEqual([...state.locales].sort(), ["en", "zh"]);
  assert.equal(state.peak, 6);
  assert.equal(state.builds, 2);
  assert.equal(state.after.length, 1);
});

test("only opted-in queries receive entries; fixture builds bypass the process cache on every read", async () => {
  const { get, state } = handler();
  state.products.push(product("apple-music", "Apple Music", ["Family"], "official streaming offers"));
  for (const [q, expected] of [["office家庭", "family"], ["office个人", "personal"], ["WorkSuite personal", "personal"]]) {
    const response = await get("q=" + encodeURIComponent(q) + "&includeIndex=1");
    headers(response, shared);
    const body = await response.json() as ResponseBody;
    assert.ok(body.entries?.length);
    assert.deepEqual(body.results.map(row => row.id), ["product:microsoft-365", "plan:microsoft-365" + expected[0].toUpperCase() + expected.slice(1)]);
  }
  const ordinary = await get("q=off");
  const body = await ordinary.json() as ResponseBody;
  assert.equal(body.entries, undefined);
  assert.ok(body.results.every(row => row.logoSlug === "microsoft-365"));
  state.fixture = true;
  for (const price of [20, 40]) {
    state.price = price;
    const response = await get();
    headers(response, "private, no-store");
    assert.equal((await response.json()).entries[0].minimumUsd, price);
  }
  assert.equal(state.cacheReads, 1);
  assert.equal(state.builds, 3);
});


test("a cached minimum cannot outlive the formal quote, including the stale-while-revalidate window", async () => {
  const { state, get } = handler();
  state.validThroughMs = 1_000;
  const previous = await get();
  headers(previous, "private, no-store");
  assert.equal((await previous.json()).entries[0].minimumUsd, 12);
  state.now = 1_001;
  state.price = 25;
  state.validThroughMs = 900_000;
  const current = await get();
  headers(current, shared);
  assert.equal((await current.json()).entries[0].minimumUsd, 25);
  assert.equal(state.builds, 2);
});

test("search re-evaluates an expiring FX quote before serving any stale index", async () => {
  const { state, get } = handler();
  state.price = 20;
  state.rates = { NGN: { rate: 300, fetchedAt: new Date(0).toISOString(), rateDate: "1970-01-01", source: "test", isFallback: false } };
  state.now = 18 * 3600_000;
  const read = async () => ((await (await get()).json()) as Snapshot["payload"]).entries[0].minimumUsd;
  assert.equal(await read(), 10);
  state.now++;
  assert.equal(await read(), 20);
});
