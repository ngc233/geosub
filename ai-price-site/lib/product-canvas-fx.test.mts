import assert from "node:assert/strict";
import test from "node:test";
import { comparableOverview, productCanvasModel } from "./product-canvas.ts";
import { getProductOverviewPriceFact } from "./pricing-product-overview-copy.ts";
import { getProductOverviewSearchFaqs } from "./product-overview-search-intent.ts";
import { getProductOverviewComparisonModule } from "./product-overview-modules.ts";
import { minimumSearchPrice } from "./public-chrome-search.ts";
import { homepageDisplayRates } from "./homepage-summary.ts";
import { getPlanExchangeCurrencies } from "./pricing-detail-fx.ts";
import type { RegionPrice, SubscriptionProduct } from "./public-pricing-model.ts";

const now = new Date("2026-12-17T18:00:00Z");
const jpy = { rate: 150, source: "fixture", rateDate: "2026-12-17",
  fetchedAt: "2026-12-17T00:00:00Z", isFallback: false };
const rates = { JPY: jpy, CNY: { ...jpy, rate: 7.1525 } };
function row(code: string, currencyCode: string, localPriceValue: number, billingPlatform = "ios"): RegionPrice {
  return { code, country: code, currencyCode, localPriceValue, billingPlatform, priceUsd: 99.99,
    localPrice: String(localPriceValue), dataQuality: "verified", rank: 7, tax: "" };
}
const product: SubscriptionProduct = {
  name: "ChatGPT", slug: "chatgpt", category: "ai", brand: "OpenAI", updatedAt: "", description: "",
  defaultPlan: "plus", plans: [
    { slug: "plus", name: "Plus", billing: "monthly", regions: [
      row("US", "USD", 25), row("JP", "JPY", 3000), row("GB", "USD", 1, "web"),
    ] },
    { slug: "pro", name: "Pro", billing: "monthly", regions: [row("TR", "TRY", 1000)] },
  ],
};

test("overview at exactly 18h shares one live minimum across cards, matrix, FAQ and tier comparison", () => {
  const before = structuredClone(product);
  const priced = comparableOverview(product, rates, now);
  const model = productCanvasModel(priced);
  assert.equal(model.plans.length, 1);
  assert.equal(model.plans[0].coverage, 2);
  assert.equal(model.plans[0].usPrice, 25);
  assert.equal(model.plans[0].saving, 1 - 20 / 25);
  assert.equal(model.plans[0].lowest.code, "JP");
  assert.equal(model.rows.find(r => r.code === "JP")!.cells[0]?.usd, 20);
  assert.equal((model.plans[0].lowest.usd * homepageDisplayRates(rates, now).CNY).toFixed(2), "143.05");
  assert.equal(getProductOverviewPriceFact(priced)?.price, "$20.00");
  for (const locale of ["zh", "en"] as const) {
    assert.match(getProductOverviewSearchFaqs({ product: priced, locale })[0].a, /\$20\.00/);
    assert.match(getProductOverviewComparisonModule(locale, priced)!.rows[0].lowestLabel, /\$20\.00/);
  }
  assert.deepEqual(product, before);
});

test("missing display FX preserves USD facts and source-only rates retain unrounded sparse cells", () => {
  const batch = { JPY: { ...jpy, rate: 151 }, TRY: { ...jpy, rate: 34 } };
  const priced = comparableOverview(product, batch, now);
  const model = productCanvasModel(priced, "en");
  assert.ok(getPlanExchangeCurrencies(product.plans).includes("TRY"));
  assert.equal(model.plans[0].lowest.usd, 3000 / 151);
  assert.equal(model.plans[1].usPrice, undefined);
  assert.equal(model.plans[1].saving, null);
  assert.deepEqual(model.rows.find(r => r.code === "TR")!.cells, [null, { usd: 1000 / 34 }]);
  assert.equal(getProductOverviewPriceFact(priced)?.price, "$19.87");
});

test("stale or missing source is never ranked, even when stored USD or cheaper Web prices exist", () => {
  for (const at of [new Date(now.getTime() + 1), new Date(now.getTime() + 3600000)]) {
    const priced = comparableOverview(product, rates, at);
    assert.deepEqual(productCanvasModel(priced).rows.map(r => r.code), ["US"]);
    assert.equal(getProductOverviewPriceFact(priced)?.price, "$25.00");
    assert.deepEqual(homepageDisplayRates(rates, at), { USD: 1 });
    const noUsd = { ...product, plans: product.plans.map(p => ({
      ...p, regions: p.regions.filter(r => r.code !== "US"),
    })) };
    const empty = comparableOverview(noUsd, rates, at);
    assert.equal(getProductOverviewPriceFact(empty), null);
    assert.deepEqual(productCanvasModel(empty).plans, []);
    assert.deepEqual(productCanvasModel(empty).rows, []);
  }
});

test("an unavailable default plan gives way only to a comparable sibling", () => {
  const plan = product.plans[1];
  const priced = comparableOverview({ ...product, defaultPlan: plan.slug, plans: [plan, product.plans[0]] }, {}, now);
  const model = productCanvasModel(priced);
  assert.equal(model.plans[model.defaultPlan].slug, "plus");
  assert.equal(model.plans[0].lowest.usd, 25);
});

test("product and plan search use the same fresh unrounded minimum as the destination", () => {
  const display = homepageDisplayRates(rates, now);
  for (const slug of [undefined, "plus"]) {
    const price = minimumSearchPrice(product, slug, "zh", rates, now);
    assert.equal(price?.country, "JP");
    assert.equal((price!.usd * display.CNY).toFixed(2), "143.05");
    assert.equal(minimumSearchPrice(product, slug, "en", { JPY: { ...jpy, rate: 151 } }, now)?.usd, 3000 / 151);
    const expired = new Date(now.getTime() + 3_600_000);
    assert.equal(minimumSearchPrice(product, slug, "zh", rates, expired)?.usd, 25);
    const onlyJpy = { ...product, plans: [{ ...product.plans[0], regions: [row("JP", "JPY", 3000), row("GB", "USD", 1, "web")] }] };
    assert.equal(minimumSearchPrice(onlyJpy, slug, "en", {}, now), null);
    assert.equal(minimumSearchPrice(onlyJpy, slug, "zh", rates, expired), null);
  }
});

test("search prefers comparable monthly plans and falls back to yearly only when monthly FX is unavailable", () => {
  const monthly = { ...product.plans[0], regions: [row("JP", "JPY", 3000)] };
  const yearly = { ...product.plans[1], billing: "yearly" as const, regions: [row("US", "USD", 10)] };
  const tiers = { ...product, plans: [monthly, yearly] };
  assert.equal(minimumSearchPrice(tiers, undefined, "zh", rates, now)?.usd, 20);
  assert.equal(minimumSearchPrice(tiers, undefined, "zh", {}, now)?.usd, 10);
  assert.equal(minimumSearchPrice(tiers, "plus", "zh", {}, now), null);
});
