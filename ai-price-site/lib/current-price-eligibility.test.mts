import assert from "node:assert/strict";
import test from "node:test";
import { comparisonHold, listingPriceDisposition, priceDisposition, priceValidThrough, renewalOnlyPlans } from "./current-price-eligibility.ts";
import { projectCurrentPricing } from "./current-pricing-projection.ts";
import { getVerifiedPriceRows, type CountryHubPrice } from "./country-hubs.ts";
import { minimumSearchPrice } from "./public-chrome-search.ts";
import { buildPricingReportDataset } from "./pricing-report.ts";
import { getProductEditorialCatalog } from "./product-editorial-content.ts";
import { getProductOverviewDecisionPlans, getProductOverviewPriceFact } from "./pricing-product-overview-copy.ts";
import { getProductOverviewSearchFaqs } from "./product-overview-search-intent.ts";
import { purchaseStorefronts, paidApp } from "./software-purchase-scope.ts";
import type { ProductPlan, RegionPrice, SubscriptionProduct } from "./public-pricing-model.ts";

const now = Date.parse("2026-12-27T00:00:00.000Z");
const day = 86_400_000;
const quote = { product: "chatgpt", plan: "plus", platform: "ios", country: "US", billing: "monthly",
  quality: "verified", confidence: 80, priceType: "list_price", amount: 20, currency: "USD", usd: 20,
  checked: now - 14 * day };
function region(code: string, price: number, checked = now): RegionPrice {
  return { country: code, code, rank: 0, localPrice: String(price), priceUsd: price, tax: "",
    localPriceValue: price, currencyCode: "USD", lastCheckedAt: new Date(checked).toISOString().slice(0, 10),
    priceCheckedMs: checked, billingPlatform: "ios", priceType: "list_price", dataQuality: "verified",
    confidenceScore: 80 };
}
function plan(slug: string, regions: RegionPrice[], billing: ProductPlan["billing"] = "monthly"): ProductPlan {
  return { slug, name: slug, regions, billing };
}
function fixture(slug: string, ...plans: ProductPlan[]): SubscriptionProduct {
  return { slug, category: "ai", brand: slug, name: slug, description: "", updatedAt: "", defaultPlan: plans[0].slug, plans };
}

test("only verified list prices with a qualifying timestamp enter the rolling window", () => {
  assert.equal(priceDisposition(quote, now), "current");
  assert.equal(priceDisposition(quote, now + 1), "expired");
  assert.equal(priceDisposition(quote, now + 1000), "expired");
  assert.equal(priceDisposition(quote, now, day), "expired");
  assert.equal(priceDisposition(quote, now + 1, 90 * day), "expired");
  assert.equal(priceValidThrough("shadowrocket", now), now + 8 * day);
  for (const entry of [{ checked: NaN }, { checked: now + 1 }, { priceType: "promo" },
    { confidence: 79 }, { quality: "pending_review" }, { quality: "stale" }, { amount: 0 },
    { amount: Infinity }, { currency: "" }, { usd: NaN }, { platform: "unknown" }]) {
    assert.equal(priceDisposition({ ...quote, ...entry }, now), "invalid");
  }
  assert.equal(priceDisposition({ ...quote, billing: "unknown" }, now), "cycle");
  const published = { billingPlatform: "IOS", priceType: "LIST_PRICE", dataQuality: "VERIFIED",
    confidenceScore: 80, country: { code: "US" }, lastCheckedAt: new Date(quote.checked),
    currency: "USD", localPrice: "20.00", priceUsd: 20 };
  const plus = { slug: "plus", billingCycle: "MONTHLY" };
  assert.equal(listingPriceDisposition("chatgpt", plus, published, now), "current");
  assert.equal(listingPriceDisposition("chatgpt", plus, published, now + 1), "expired");
  assert.equal(listingPriceDisposition("chatgpt", plus, { ...published, lastCheckedAt: null }, now), "invalid");
});

test("a cached report, overview and detail lose an expired US baseline together without switching channel", () => {
  const original = fixture("chatgpt", plan("plus", [
    { ...region("US", 1), billingPlatform: "web" }, region("US", 2, quote.checked),
    { ...region("SG", 3), priceCheckedMs: undefined }, region("JP", 4),
  ]));
  const first = projectCurrentPricing(original, now);
  assert.deepEqual(first.plans[0].regions.map(row => row.code), ["US", "JP"]);
  const aged = projectCurrentPricing(first, now + 1);
  assert.deepEqual(aged, projectCurrentPricing(original, now + 1));
  assert.deepEqual(aged.plans[0].regions.map(row => row.rank), [1]);
  assert.equal(aged.plans[0].referencePrices?.[0].date, "2026-12-13");
  assert.equal(aged.plans[0].referencePrices?.[0].reason, "expired");
  assert.equal(getProductOverviewPriceFact(aged)?.country, "JP");
  const report = buildPricingReportDataset({ product: aged, generatedAt: new Date(now + 1), exchangeRates: {} });
  assert.deepEqual(report.rows.map(row => row.regionCode), ["JP"]);
  assert.equal(report.rows[0].differenceVsUsPercent, null);
  const empty = projectCurrentPricing(aged, now + 14 * day + 1);
  assert.equal(empty.plans[0].regions.length, 0);
  assert.equal(empty.plans[0].referencePrices?.length, 2);
  assert.equal(getProductOverviewPriceFact(empty), null);
  assert.deepEqual(getProductOverviewSearchFaqs({ product: empty, locale: "zh" }), []);
  assert.deepEqual(projectCurrentPricing(empty, now + 15 * day), empty);
  assert.equal(original.plans[0].regions.length, 4);
  const renewed = fixture("chatgpt", plan("plus", [region("US", 2, now + day)]));
  assert.equal(projectCurrentPricing(renewed, now + 15 * day).plans[0].regions.length, 1);
});

test("storefront scope holds cannot be cleared by a new observation with the same identity", () => {
  for (const [product, slug, country, reason] of [
    ["kimi", "moderato", "US", "unavailable"], ["kimi", "vivace", "TW", "unavailable"],
    ["you-com", "pro", "GB", "renewal"], ["you-com", "pro-yearly", "US", "renewal"],
    ["dramabox", "membership", "US", "cycle"], ["reelshort", "subscription", "ES", "cycle"],
    ["boomplay", "premium", "KE", "promo"], ["gemini", "plus", "CA", "capacity"],
    ["goodnotes", "ai-pass", "SE", "addon"], ["crunchyroll", "ultimate-fan", "CL", "eligibility"],
  ]) {
    const current = projectCurrentPricing(fixture(product, plan(slug, [region(country, 1)])), now);
    assert.equal(current.plans[0].slug, slug);
    assert.deepEqual(current.plans[0].regions, []);
    assert.equal(current.plans[0].referencePrices?.[0].reason, reason);
    assert.equal(comparisonHold(product, slug, "web", country, "monthly"), undefined);
    assert.deepEqual(getProductOverviewDecisionPlans(current), []);
  }
  for (const code of "AU BD BT CA IN IE MV NP NZ PK LK GB US".split(" ")) {
    assert.equal(comparisonHold("crunchyroll", "ultimate-fan", "ios", code, "monthly"), undefined);
  }
  assert.equal(comparisonHold("crunchyroll", "fan", "ios", "CL", "monthly"), undefined);
  for (const code of ["IL", "MY", "EC", "PE", "RO"]) {
    assert.equal(comparisonHold("spotify", "family", "web", code, "monthly"), "capacity");
    assert.equal(comparisonHold("spotify", "individual", "web", code, "monthly"), undefined);
  }
  for (const code of ["HU", "PT", "SK", "CR", "DO"]) {
    assert.equal(comparisonHold("spotify", "family", "web", code, "monthly"), undefined);
  }
  assert.equal(comparisonHold("kimi", "moderato", "ios", "CN", "monthly"), undefined);
  assert.equal(comparisonHold("kimi", "new", "ios", "US", "monthly"), undefined);
  assert.equal(comparisonHold("reelshort", "subscription", "ios", "ES", "weekly"), undefined);
  assert.equal(comparisonHold("gemini", "plus", "ios", "US", "monthly"), undefined);
  assert.equal(comparisonHold("boomplay", "premium", "ios", "ZA", "monthly"), undefined);
});

test("legacy plans match the editorial registry and never backfill missing current offers", () => {
  for (const locale of ["zh", "en"] as const) {
    const legacy = getProductEditorialCatalog(locale).filter(x => x.content.plan.indexingStatus === "legacy");
    assert.deepEqual(legacy.map(x => x.productSlug + "/" + x.planSlug).sort(), [...renewalOnlyPlans]);
  }
  for (const key of renewalOnlyPlans) {
    const [product, slug] = key.split("/");
    const view = projectCurrentPricing(fixture(product, plan(slug, [region("US", 1)])), now);
    assert.equal(view.plans[0].referencePrices?.[0].reason, "renewal");
    assert.deepEqual(view.plans[0].regions, []);
  }
});

test("overview uses the actual remaining period, avoids comparing unlike totals, and keeps historical URLs", () => {
  const annual = projectCurrentPricing(fixture("goodnotes", plan("ai-pass", [region("US", 1)]),
    plan("essential", [region("US", 9)], "yearly")), now);
  assert.equal(annual.plans[0].slug, "ai-pass");
  assert.equal(annual.defaultPlan, "essential");
  assert.match(getProductOverviewSearchFaqs({ locale: "zh", product: annual })[0].a, /年付/);
  const weekly = fixture("fixture", plan("weekly", [region("US", 1)], "weekly"));
  assert.match(getProductOverviewSearchFaqs({ locale: "en", product: weekly })[0].a, /weekly/);
  const mixed = fixture("fixture", annual.plans[1], weekly.plans[0]);
  assert.equal(getProductOverviewPriceFact(mixed), null);
  assert.equal(minimumSearchPrice(mixed, undefined, "en", {}, new Date(now)), null);
  assert.equal(minimumSearchPrice(mixed, "weekly", "en", {}, new Date(now))?.usd, 1);
  const claude = projectCurrentPricing(fixture("claude", plan("max-20x", [region("US", 200)])), now);
  assert.equal(claude.plans[0].slug, "max-20x");
  assert.equal(claude.plans[0].name, "Claude Ultra");
});

test("country, map and representative price input excludes held rows and expired baselines", () => {
  const base: CountryHubPrice = { category: "ai", productSlug: "gemini", productName: "Gemini",
    planSlug: "plus", planName: "Plus", platform: "ios", billingCycle: "monthly", priceType: "list_price",
    quality: "verified", confidence: 80, checkedAt: new Date(now).toISOString(), countryCode: "JP",
    currency: "USD", amount: 10, sourceUrl: "https://apps.apple.com/jp/app/id6477489729", observationId: null };
  const rows = getVerifiedPriceRows([base,
    { ...base, countryCode: "US", sourceUrl: "https://apps.apple.com/us/app/id6477489729",
      checkedAt: new Date(quote.checked).toISOString() },
    { ...base, countryCode: "CA", sourceUrl: "https://apps.apple.com/ca/app/id6477489729" },
    { ...base, productSlug: "kimi", planSlug: "allegro" },
    { ...base, productSlug: "netflix", planSlug: "basic" },
  ], {}, new Date(now + 1));
  assert.deepEqual(rows.map(row => row.countryCode), ["JP"]);
  assert.equal(rows[0].difference, null);
});

test("the paid-app pilot expires together at the oldest of all 40 checked storefronts", () => {
  const rows = purchaseStorefronts(paidApp.slug, paidApp.plan).map((code, i) => region(code, 3, i ? now : now - 8 * day));
  const view = projectCurrentPricing(fixture(paidApp.slug, plan(paidApp.plan, rows, "one_time")), now);
  assert.equal(view.plans[0].regions.length, 40);
  assert.equal(view.plans[0].regions[1].validThroughMs, now);
  assert.equal(projectCurrentPricing(view, now + 1).plans[0].regions.length, 0);
  assert.equal(projectCurrentPricing(fixture(paidApp.slug, plan(paidApp.plan, rows.slice(1), "one_time")), now)
    .plans[0].regions.length, 0);
});

test("release probe independently predicts the same subscription panels across markets", async () => {
  const { expectedReference } = await import("../../geosub-backend/deploy/linux-arm64/rollback-price-probe.mjs");
  const keys = [...renewalOnlyPlans, "netflix/premium", "kimi/moderato", "kimi/allegretto",
    "kimi/allegro", "kimi/vivace", "you-com/pro", "you-com/pro-yearly", "reelshort/subscription",
    "dramabox/membership", "gemini/plus", "boomplay/premium", "crunchyroll/ultimate-fan", "chatgpt/plus"];
  for (const key of keys) {
    const [product, plan] = key.split("/");
    for (const country of [...purchaseStorefronts(paidApp.slug, paidApp.plan), "CN"]) {
      for (const cycle of ["weekly", "monthly", "yearly"]) {
        const item = { product, plan, country, cycle, confidence: 85, checked: now - 14 * day };
        const hold = comparisonHold(product, plan, "ios", country, cycle);
        assert.equal(expectedReference(item, now, 14), hold, key + "/" + country);
        assert.equal(expectedReference(item, now + 1, 14), hold ?? "expired");
        assert.equal(expectedReference(item, now, 7), hold ?? "expired");
      }
    }
  }
});
