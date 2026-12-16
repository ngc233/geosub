import assert from "node:assert/strict";
import test from "node:test";
import { supportedDisplayCurrencies } from "./display-currency.ts";
import { getPlanExchangeCurrencies, getPlanFxStats } from "./pricing-detail-fx.ts";
import type { ProductPlan, RegionPrice } from "./public-pricing-model.ts";
import { getPricingDetailSeoCopy } from "./pricing-detail-seo-copy.ts";
import { formatUsd } from "./public-pricing-model.ts";
import { formatPublicPrice } from "./public-price-format.ts";
import { getPricingMetadataExperiment } from "./pricing-metadata-experiments.ts";

function row(code: string, currencyCode: string, localPriceValue: number): RegionPrice {
  return { country: code, code, currencyCode, localPriceValue, priceUsd: 999, rank: 1,
    localPrice: `${currencyCode} ${localPriceValue}`, tax: "", billingPlatform: "ios", dataQuality: "verified" };
}

const plan: ProductPlan = { slug: "plus", name: "Plus", billing: "monthly",
  regions: [row("JP", "JPY", 3000), row("US", "USD", 20)] };

test("plan snapshot loads source-only quotes, sibling plans and every display currency once", () => {
  const active = { ...plan, regions: [
    ...plan.regions, row("TR", "TRY", 200), row("NG", "NGN", 5000),
    row("BR", "BRL", 100), row("IN", "INR", 800),
  ] };
  const sibling = { ...plan, slug: "pro", regions: [row("NG", "NGN", 8000), row("EG", "EGP", 700)] };
  const expected = [...new Set([...supportedDisplayCurrencies, "NGN", "TRY", "BRL", "INR", "EGP"])].sort();
  assert.deepEqual(getPlanExchangeCurrencies([active, sibling]), expected);
  assert.deepEqual(getPlanExchangeCurrencies([sibling, active]), expected);
  assert.deepEqual(getPlanExchangeCurrencies([]), [...supportedDisplayCurrencies].sort());
});

test("plan summaries use live USD facts and cannot claim a minimum for a partial FX snapshot", () => {
  const now = new Date("2026-12-16T18:00:00Z");
  const rate = { rate: 151, source: "fixture", rateDate: "2026-12-16",
    fetchedAt: "2026-12-16T00:00:00Z", isFallback: false };
  const rates = { JPY: rate, CNY: { ...rate, rate: 7.2 } };
  const stats = getPlanFxStats(plan, rates, now);
  assert.equal(stats?.minRegion.priceUsd, 3000 / 151);
  assert.equal(stats?.usRegion?.priceUsd, 20);
  const copy = getPricingMetadataExperiment({ locale: "zh", productSlug: "chatgpt",
    planSlug: "plus", displayName: "ChatGPT Plus", stats, regionCount: plan.regions.length });
  assert.match(copy!.description, /\$19\.87（JP）.*\$20\.00/);
  assert.match(copy!.heroDescription!, /\$19\.87（JP）.*\$20\.00/);
  assert.deepEqual(getPlanFxStats(plan, { JPY: rate }, now), stats);
  const stale = { ...rate, fetchedAt: "2026-12-15T23:00:00Z" };
  assert.deepEqual(getPlanFxStats(plan, { JPY: rate, CNY: stale }, now), stats);
  assert.deepEqual(getPlanFxStats(plan, { ...rates, CNY: { ...rate, isFallback: true } }, now), stats);
  assert.equal(getPlanFxStats(plan, { CNY: rates.CNY }, now), null);
  assert.equal(getPlanFxStats(plan, { ...rates, JPY: stale }, now), null);
  assert.equal(getPlanFxStats(plan, rates, new Date(now.getTime() + 1)), null);
  assert.equal(getPlanFxStats({ ...plan, regions: [] }, {}, now), null);
  assert.equal(plan.regions[0].priceUsd, 999);
});

test("half-cent FX results use the same final USD rounding in SEO, share prices and public rows", () => {
  const actual = { ...plan, regions: [row("JP", "JPY", 3004), row("US", "USD", 20)] };
  const now = new Date("2026-12-16T01:00:00Z");
  const stats = getPlanFxStats(actual, { JPY: { rate: 160, source: "fixture", rateDate: "2026-12-16",
    fetchedAt: now.toISOString(), isFallback: false } }, now);
  assert(stats);
  assert.equal(stats.minRegion.priceUsd, 18.775);
  assert.equal(formatUsd(stats.minRegion.priceUsd), formatPublicPrice(18.775, "USD", "en-US"));
  const seo = getPricingDetailSeoCopy({ locale: "en", productName: "ChatGPT", planName: "Plus", stats, regionCount: 2 });
  assert.match(seo.description, /\$18\.78/);
  assert.notEqual(formatUsd(2999 / 150), formatUsd(29996 / 1500));
});

test("USD-only prices support the Chinese title and US comparison without display rates", () => {
  const usdPlan = { ...plan, regions: [row("US", "USD", 20), row("CA", "USD", 19)] };
  const stats = getPlanFxStats(usdPlan, {}, new Date("2026-12-16T18:00:00Z"));
  assert(stats);
  const copy = getPricingMetadataExperiment({ locale: "zh", productSlug: "chatgpt",
    planSlug: "plus", displayName: "ChatGPT Plus", stats, regionCount: usdPlan.regions.length });
  assert.match(copy!.title, /2个地区价格对比/);
  assert.match(copy!.description, /\$19\.00.*\$20\.00/);
  assert.match(copy!.heroDescription!, /\$19\.00.*\$20\.00/);
});
