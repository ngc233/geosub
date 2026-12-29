import assert from "node:assert/strict";
import test from "node:test";
import { activeSeoExperimentLocks, getActiveSeoExperimentLock, registeredSeoExperimentLocks } from "./seo-experiment-locks.ts";
import { planDistribution, planKeycapPrice, planTable } from "./plan-canvas.ts";
import { buildPricingStructuredData } from "./pricing-seo.ts";
import { getPlanBillingContent } from "./plan-billing-content.ts";
import { getLowestPriceCollectedAt, getPricingPagePlan, getCountryPricingPlans, getPricePositionPlan } from "./pricing-page-facts.ts";
import { getDefaultPlanRegions, getPlanStats, type ProductPlan, type RegionPrice } from "./public-pricing-model.ts";
import { getCountryPagePilot, getCountryPageCopy } from "./country-page-pilot.ts";
import { getPlanSearchIntentCopy } from "./plan-search-intent.ts";
import { getProductEditorialContent } from "./product-editorial-content.ts";
import { getPurchaseEligibility } from "./purchase-eligibility.ts";

function row(code: string, billingPlatform = "ios", priceUsd = 20): RegionPrice {
  return { code, country: code, billingPlatform, dataQuality: "verified", priceUsd, localPrice: `$${priceUsd}`, tax: "Unknown", rank: 1 };
}
function plan(regions: RegionPrice[], name = "Plus"): ProductPlan {
  return { slug: "plus", name, billing: "monthly", regions };
}

test("Chinese Plus shares 39 iOS regions across copy, chart, keycap, Dataset and FAQ", () => {
  const path = "/zh/ai-pricing/chatgpt/plus";
  const ios = Array.from({ length: 39 }, (_, i) => ({
    ...row(i ? `I${i}` : "US"), lastCheckedAt: "2026-12-11",
  }));
  const web = Array.from({ length: 10 }, (_, i) => ({
    ...row(`W${i}`, "web", 1), lastCheckedAt: "2026-12-12",
  }));
  const source = plan([...web, ...ios]);
  const view = getPricingPagePlan(source, path);
  assert.deepEqual(view.regions.map(r => r.code), ios.map(r => r.code));
  assert.equal(getPlanStats(view).minRegion.priceUsd, 20);
  const chart = planDistribution(view);
  assert.deepEqual(chart.rows, planDistribution(getPricePositionPlan(view)).rows);
  assert.equal(chart.rows.length, 39);
  assert.equal(chart.lowest.priceUsd, 20);
  assert.equal(chart.us?.priceUsd, 20);
  assert.equal(chart.cheaper, 0);
  const regions = getDefaultPlanRegions(source);
  assert.deepEqual(regions, ios);
  assert.deepEqual(planKeycapPrice(regions), { minUsd: 20, hasDiscount: false });

  const product = { slug: "chatgpt", name: "ChatGPT", category: "ai" as const, brand: "OpenAI",
    description: "", updatedAt: "2026-12-12", defaultPlan: "plus", plans: [source] };
  const copy = getPlanSearchIntentCopy({ locale: "zh", displayName: "ChatGPT Plus", productName: product.name,
    regionCount: view.regions.length, lowestCountry: chart.lowest.country, lowestPrice: `$${chart.lowest.priceUsd.toFixed(2)}`,
    content: getProductEditorialContent("zh", "chatgpt", "plus") });
  assert.ok(copy);
  const billing = getPlanBillingContent({ locale: "zh", productSlug: product.slug, plan: view });
  assert.ok(billing);
  const [dataset, faq] = buildPricingStructuredData({ locale: "zh", path, product, plan: view,
    title: "ChatGPT Plus 全球价格对比", description: copy.description, faqs: billing.faqs })["@graph"];
  assert.deepEqual(dataset.spatialCoverage, ios.map(r => ({ "@type": "Place", name: r.country, identifier: r.code })));
  assert.match(String(dataset.description), /39/);
  assert.match(String(dataset.description), /\$20/);
  assert.doesNotMatch(JSON.stringify(dataset), /\$1[."]/);
  assert.match(JSON.stringify(dataset.variableMeasured), /App Store/);
  assert.equal(dataset.dateModified, "2026-12-11");
  assert.deepEqual(faq.mainEntity, billing.faqs.map(({q, a}) => ({
    "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a },
  })));
  assert.equal(source.regions.length, 49);
});

test("keycaps handle missing prices, Web fallback and missing US independently", () => {
  const price = (rows: RegionPrice[]) => planKeycapPrice(getDefaultPlanRegions(plan(rows)));
  assert.deepEqual(price([]), { minUsd: null, hasDiscount: false });
  assert.deepEqual(price([row("US", "web", 8), row("CA", "web", 6)]), { minUsd: 6, hasDiscount: true });
  assert.deepEqual(price([row("CA"), row("US", "web", 30)]), { minUsd: 20, hasDiscount: false });
});

test("49 source rows yield the same 39 iOS rows in copy, stats and table", () => {
  const source = plan([...Array.from({ length: 39 }, (_, i) => row(`I${i}`)), ...Array.from({ length: 10 }, (_, i) => row(`W${i}`, "web", 1))]);
  const view = getPricingPagePlan(source, "/en/ai-pricing/chatgpt/plus");
  assert.equal(view.regions.length, 39);
  assert.deepEqual(view.regions.map((r) => r.code), getDefaultPlanRegions(source).map((r) => r.code));
  assert.equal(getPlanStats(view).minRegion.priceUsd, 20);
  const copy = getPlanSearchIntentCopy({ locale: "en", displayName: "ChatGPT Plus", productName: "ChatGPT", regionCount: view.regions.length, lowestCountry: "I0", lowestPrice: "$20.00", content: getProductEditorialContent("en", "chatgpt", "plus") });
  assert.match(copy!.description, /39 reviewed App Store regions/);
  assert.doesNotMatch(copy!.description, /49|\$1\.00/);
  assert.equal(source.regions.length, 49);
});

test("Chinese Plus filters mixed prices on the canonical path and trailing slash", () => {
  const source = plan([row("US"), row("US", "web", 1)]);
  assert.deepEqual(getPricingPagePlan(source, "/zh/ai-pricing/chatgpt/plus").regions, [source.regions[0]]);
  assert.deepEqual(getPricingPagePlan(source, "/zh/ai-pricing/chatgpt/plus/").regions, [source.regions[0]]);
  assert.equal(getPricingPagePlan(source, "/zh/ai-pricing/chatgpt/pro").regions.length, 1);
});

test("default platform fallback and empty prices remain honest", () => {
  for (const source of [plan([]), plan([row("US", "web")]), plan([row("US", "google_play")])]) {
    assert.deepEqual(getPricingPagePlan(source, "/en/ai-pricing/chatgpt/plus").regions, getDefaultPlanRegions(source));
  }
});

test("regional names and counts follow displayed monthly iOS rows as plans change", () => {
  const pilot = getCountryPagePilot("chatgpt", "philippines", "ai")!;
  const source = [plan([row("PH", "web", 1), row("PH")], "Pro 100"), { ...plan([row("PH")], "Pro 200"), slug: "pro" }, { ...plan([row("PH")], "Annual"), billing: "yearly" as const }, plan([row("US")], "Unavailable here")];
  const rows = getCountryPricingPlans(source, "PH");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].region!.priceUsd, 20);
  assert.equal(rows[0].region!.rank, 1);
  for (const locale of ["zh", "en"] as const) {
    const copy = getCountryPageCopy(pilot, locale, rows);
    assert.match(copy.description, /2/);
    assert.match(copy.description, /Pro 100/);
    assert.match(copy.decisionSummary, /Pro 200/);
    assert.doesNotMatch(JSON.stringify(copy), /5x|20x|搜索需求|search interest|Annual/);
    const changed = getCountryPageCopy(pilot, locale, [{ ...rows[0], name: "Renamed tier" }]);
    assert.match(changed.description, /1/);
    assert.match(changed.description, /Renamed tier/);
    assert.doesNotMatch(changed.description, /Pro 100|Pro 200/);
  }
  assert.equal(getCountryPricingPlans([plan([row("PH", "web")])], "PH").length, 0);
});

test("Netflix eligibility is shared by all iOS tiers, with separate evidence date", () => {
  for (const slug of ["basic", "standard", "premium"]) {
    const note = getPurchaseEligibility("en", "netflix", [{ ...plan([row("US")]), slug }]);
    assert.match(note!.description, /unavailable to new or rejoining/);
    assert.match(note!.title, /renewal/);
    assert.equal(note!.url, "https://help.netflix.com/en/node/25097");
    assert.equal(note!.checkedAt, "2026-10-21");
  }
  assert.equal(getPurchaseEligibility("en", "netflix", [plan([row("US", "web")])]), null);
  assert.equal(getPurchaseEligibility("en", "netflix", [plan([])]), null);
  assert.equal(getPurchaseEligibility("zh", "chatgpt", [plan([row("US")])]), null);
});

test("intent copy uses billing period and renewal scope instead of assuming monthly signup", () => {
  const base = { locale: "en" as const, displayName: "Netflix Standard", productName: "Netflix", regionCount: 2, lowestCountry: "US", lowestPrice: "$20.00", content: getProductEditorialContent("en", "netflix", "standard") };
  const copy = getPlanSearchIntentCopy({ ...base, priceScope: "App Store renewal prices", billing: "yearly" });
  assert.match(copy!.description, /renewal prices/);
  assert.match(copy!.description, /per year/);
  assert.doesNotMatch(copy!.description, /per month/);
  assert.ok(copy!.description.length <= 160);
});

test("freshness and source labels use the selected price rows, not another channel", () => {
  const source = plan([
    { ...row("US"), lastCheckedAt: "2026-10-19", sourceName: "Apple", confidenceScore: 100, dataQuality: "verified" },
    { ...row("US", "web"), lastCheckedAt: "2026-10-21", sourceName: "Website", confidenceScore: 100, dataQuality: "verified" },
  ]);
  const view = getPricingPagePlan(source, "/en/ai-pricing/chatgpt/plus");
  assert.equal(view.freshness?.priceCollectedAt, "2026-10-19");
  assert.equal(view.freshness?.sourceLabel, "Apple");
  assert.equal(getPricingPagePlan(plan([]), "/en/ai-pricing/chatgpt/plus").freshness?.trustStatus, "needs_review");
});

test("the lowest quote keeps its own collection date across ties, sorting and filters", () => {
  const path = "/en/ai-pricing/claude/pro";
  const view = getPricingPagePlan(plan([
    { ...row("US"), lastCheckedAt: "2026-12-18" },
    { ...row("PH", "ios", 10), lastCheckedAt: "2026-12-15" },
    { ...row("ID", "ios", 10), lastCheckedAt: "2026-12-14" },
    { ...row("JP", "web", 1), lastCheckedAt: "2026-12-19" },
  ]), path);
  const { lowest } = planTable(view, [], true, "all", "US", "desc").distribution;
  assert.equal(lowest.code, "ID");
  assert.equal(getLowestPriceCollectedAt(path, view, lowest), "2026-12-14");
  assert.equal(getLowestPriceCollectedAt(path, view, { ...lowest, lastCheckedAt: undefined }), undefined);
  assert.equal(getLowestPriceCollectedAt(path, view, undefined), undefined);
  assert.equal(view.freshness?.priceCollectedAt, "2026-12-18");
  withTestLock("/zh/ai-pricing/claude/pro", () => {
    assert.equal(getLowestPriceCollectedAt("/zh/ai-pricing/claude/pro/", view, lowest), "2026-12-18");
  });
  assert.equal(getLowestPriceCollectedAt("/zh/ai-pricing/claude/pro/", view, lowest), undefined);
  assert.equal(getLowestPriceCollectedAt("/zh/ai-pricing/claude/max-20x", view, lowest), "2026-12-14");
});

test("regional rank is recalculated after platform filtering", () => {
  const source = plan([{ ...row("US", "web", 1), rank: 1 }, { ...row("PH", "ios", 20), rank: 3 }, { ...row("US", "ios", 19), rank: 2 }]);
  const regional = getCountryPricingPlans([source], "PH")[0];
  assert.equal(regional.region!.rank, 2);
  assert.equal(regional.regions.length, 2);
  assert.deepEqual(getPricingPagePlan(source, "/en/ai-pricing/chatgpt/plus").regions.map((r) => r.rank), [1, 2]);
});

const dateExceptions = [
  "/zh/ai-pricing/gemini/ultra",
  "/en/ai-pricing/gemini/ultra",
  "/zh/ai-pricing/claude/pro",
];

// The test process has its own module instance. Restore even on assertion failure.
function withTestLock(canonicalPath: string, check: () => void) {
  const originalLength = activeSeoExperimentLocks.length;
  const registered = registeredSeoExperimentLocks.find(lock => lock.canonicalPath === canonicalPath);
  activeSeoExperimentLocks.push(registered ? { ...registered, status: "active" } : {
    canonicalPath, experimentId: "test-only", engine: "bing", status: "active",
    earliestSettledThrough: "2026-12-28", minimumCompleteObservationDays: 7,
    automaticRelease: false, lockedFields: ["core_content"],
  });
  try {
    check();
  } finally {
    activeSeoExperimentLocks.splice(originalLength);
  }
}

for (const path of [
  "/en/ai-pricing/chatgpt/plus",
  "/en/ai-pricing/grok/super",
  "/zh/ai-pricing/chatgpt/pro",
  "/zh/ai-pricing/gemini/pro",
]) {
  test(`an active CTR lock preserves the default billing platform, rank and freshness on ${path}`, () => {
    const source = plan([
      { ...row("US", "web", 1), lastCheckedAt: "2026-12-29", sourceName: "Website" },
      { ...row("US", "ios", 20), rank: 3, lastCheckedAt: "2026-12-28", sourceName: "Apple" },
      { ...row("JP", "ios", 10), rank: 2, lastCheckedAt: "2026-12-14", sourceName: "Apple" },
    ]);
    withTestLock(path, () => {
      assert.ok(getActiveSeoExperimentLock(path));
      const view = getPricingPagePlan(source, path);
      assert.deepEqual(view.regions.map(r => [r.code, r.billingPlatform, r.priceUsd, r.rank]), [
        ["JP", "ios", 10, 1], ["US", "ios", 20, 2],
      ]);
      assert.deepEqual(view, getPricePositionPlan(source));
      assert.equal(view.freshness?.sourceLabel, "Apple");
      assert.equal(view.freshness?.priceCollectedAt, "2026-12-28");
      assert.equal(getLowestPriceCollectedAt(path, view, view.regions[0]), "2026-12-28");
    });
  });
}

test("SEO-01 limits the collection-day exception to three exact unlocked plan paths", () => {
  const winner = { ...row("ID", "ios", 10), lastCheckedAt: "2026-12-14",
    priceCheckedMs: 1797267037753, reviewedAt: "2026-12-15" };
  const other = { ...row("PH", "ios", 10), lastCheckedAt: "2026-12-28",
    priceCheckedMs: Date.parse("2026-12-28T01:00:00Z") };
  const view = getPricingPagePlan(plan([other, winner]), dateExceptions[0]);
  const { lowest } = planTable(view, [], true, "all", "PH", "desc").distribution;
  assert.equal(lowest.code, "ID");
  assert.equal(view.freshness?.priceCollectedAt, "2026-12-28");
  for (const path of dateExceptions) {
    for (const suffix of ["", "/", "?lang=en", "#rows", "/?x=1#rows"]) {
      assert.equal(getLowestPriceCollectedAt(path + suffix, view, lowest), "2026-12-14");
    }
    assert.equal(getLowestPriceCollectedAt(path, view, undefined), undefined);
    assert.equal(getLowestPriceCollectedAt(path, plan([]), lowest), undefined);
    for (const lastCheckedAt of [undefined, "", "2026-12-15", "2026-12-28", "2026-02-30"]) {
      assert.equal(getLowestPriceCollectedAt(path, view, { ...lowest, lastCheckedAt }), undefined);
    }
    for (const priceCheckedMs of [undefined, 0, -1, NaN, Infinity, 1797267037753.5, 8640000000000001]) {
      assert.equal(getLowestPriceCollectedAt(path, view, { ...lowest, priceCheckedMs }), undefined);
    }
    const next = plan([other]);
    assert.equal(getLowestPriceCollectedAt(path, next, planDistribution(next).lowest), "2026-12-28");
  }
  // These ordinary paths do not need a timestamp, even when the query mentions an exception.
  for (const path of ["/ja/ai-pricing/gemini/ultra", "/zh/ai-pricing/gemini/ultra-20tb",
    "/en/ai-pricing/claude/pro", "/zh/ai-pricing/kling-ai/standard?path=/zh/ai-pricing/claude/pro"]) {
    assert.equal(getLowestPriceCollectedAt(path, view, { ...lowest, priceCheckedMs: undefined }), "2026-12-14");
  }
  assert.equal(view.freshness?.priceCollectedAt, "2026-12-28");
});

test("an active lock always wins and other protected summaries keep the plan date", () => {
  const first = { ...row("ID", "ios", 10), lastCheckedAt: "2026-12-14", priceCheckedMs: 1797267037753 };
  const view = getPricingPagePlan(plan([first, { ...row("US"), lastCheckedAt: "2026-12-28" }]), dateExceptions[0]);
  const otherProtected = ["/en/ai-pricing/gemini/pro", "/zh/ai-pricing/claude/max-5x", "/zh/ai-pricing/chatgpt/plus"];
  for (const path of otherProtected) {
    assert.equal(getLowestPriceCollectedAt(path, view, first), "2026-12-28");
  }
  for (const path of [...dateExceptions, ...otherProtected, "/zh/ai-pricing/kling-ai/standard"]) {
    withTestLock(path, () => {
      for (const suffix of ["", "/", "?x=1", "#rows", "/?x=1#rows"]) {
        assert.equal(getLowestPriceCollectedAt(path + suffix, view, first), "2026-12-28");
        assert.equal(getLowestPriceCollectedAt(path + suffix, view, { ...first, priceCheckedMs: undefined }), "2026-12-28");
      }
    });
  }
});
