import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setImmediate as tick } from "node:timers/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as search from "../../../lib/public-search.ts";
import * as chrome from "../../../lib/public-chrome-search.ts";
import * as labels from "../../../lib/pricing-labels.ts";
import * as routes from "../../../lib/pricing-routes.ts";

const source = ts.transpileModule(readFileSync(new URL("./route.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const fiveMinutes = 300_000;
const oneDay = 86_400_000;
const shared = "public, max-age=0, s-maxage=60, stale-while-revalidate=300";
type Snapshot = { freshUntil: number; payload: chrome.ChromeSearchIndexPayload };
type ResponseBody = { entries?: chrome.ChromeSearchCatalogEntry[]; results: chrome.ChromeSearchResult[] };

function product(slug: string, name: string, plans: string[] = [], description = "") {
  return { id: slug, slug, name, plans: plans.map(plan => ({
    id: slug + plan, slug: plan.toLowerCase(), name: name + " " + plan, description,
  })), category: "software", description };
}

function handler(production = false) {
  const state = {
    now: 0, fixture: false, fail: false, cacheReads: 0, builds: 0, active: 0, peak: 0,
    price: 12, gate: Promise.resolve(), locales: new Set<string>(),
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
  function unstable_cache(build: (locale: string) => Promise<Snapshot>, [key]: string[]) {
    if (key !== "public-chrome-search-index-v3") return build;
    return async (locale: string) => {
      state.cacheReads++;
      const previous = disk.get(locale);
      if (previous && state.now < previous.freshUntil) return previous;
      const refreshing = build(locale).then(snapshot => { disk.set(locale, snapshot); return snapshot; });
      if (!previous) return refreshing;
      void refreshing.catch(() => {});
      return previous;
    };
  }
  const imports: Record<string, unknown> = {
    server: { NextResponse: Response, after: (work: () => Promise<void>) => state.after.push(work) },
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
      try {
        await state.gate;
        return state.products.find(row => row.slug === slug);
      } finally { state.active--; }
    } },
    "public-chrome-search": { ...chrome, minimumSearchPrice: (p: ReturnType<typeof product>, slug?: string) =>
      ({ usd: state.price, country: "CA", cycle: "monthly", plan: p.plans.find(plan => plan.slug === slug)?.name || p.name }) },
  };
  const route = {} as { GET: (request: { nextUrl: URL }) => Promise<Response> };
  runInNewContext(source, {
    exports: route, Date: { now: () => state.now }, process: { env: { NODE_ENV: production ? "production" : "test" } },
    console: { warn() {} }, require: (id: string) => imports[id.split("/").at(-1)!] ?? {},
  });
  const get = (params = "index=1", locale = "zh") =>
    route.GET({ nextUrl: new URL(`http://localhost/api/search?view=chrome&locale=${locale}&${params}`) });
  return { state, get };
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
