import assert from "node:assert/strict";
import test from "node:test";
import { getProductEditorialCatalog } from "./product-editorial-content.ts";
import { getProductPlanSitemapPromotion } from "./product-seo-indexing-policy.ts";
import { parsePlanSitemapPromotionState } from "./seo-plan-promotion-state.ts";
import {
  getLocaleRobotsPolicy,
  isPlanSitemapPromotedProduct,
  isSeoIndexableLocale,
  seoIndexableLocaleBudget,
  seoIndexableLocales,
  seoLocalePromotionRequirements,
  seoPlanSitemapProductSlugs,
  seoSitemapBudgets,
  taiwanPlanPaths,
} from "./seo-indexing-policy.ts";
import { supportedSiteLocales } from "./site-locale.ts";

test("plan sitemap promotion is explicit and independent from page access", () => {
  const approved = [
    "chatgpt", "claude", "netflix", "gemini", "grok", "manus", "disney",
    "hbo-max", "perplexity", "suno", "youtube-premium", "crunchyroll",
    "viki", "poe", "kimi", "leonardo-ai", "captions", "github-copilot", "spotify",
  ];
  assert.deepEqual(seoPlanSitemapProductSlugs, approved);
  for (const slug of approved) assert.equal(isPlanSitemapPromotedProduct(slug), true, slug);
  for (const slug of ["kling-ai", "gamma", "quillbot", "viggle", "capcut"]) {
    assert.equal(isPlanSitemapPromotedProduct(slug), false, slug);
  }
});

test("batch 3 adds only six Copilot and eight Spotify plan URLs under the default policy", () => {
  const defaults = parsePlanSitemapPromotionState(null);
  const custom = parsePlanSitemapPromotionState(JSON.stringify({ version: 1, activeSlugs: ["chatgpt"] }));
  assert.deepEqual(custom.activeSlugs, ["chatgpt"]);
  for (const [productSlug, plans, added] of [
    ["github-copilot", ["max", "pro", "pro-plus"], 6],
    ["spotify", ["family", "individual", "platinum", "standard"], 8],
  ] as const) {
    for (const locale of seoIndexableLocales) {
      const current = getProductEditorialCatalog(locale)
        .filter(entry => entry.productSlug === productSlug && entry.content.plan.indexingStatus !== "legacy")
        .map(entry => entry.planSlug).sort();
      assert.deepEqual(current, plans, `${locale}/${productSlug}`);
    }
    const args = {
      productSlug, currentPlanCount: plans.length, taiwanPaths: taiwanPlanPaths,
      qualityStatus: "indexable", gateMode: "enforce", promotedProductSlugs: defaults.activeSlugs,
    } as const;
    const promoted = getProductPlanSitemapPromotion(args);
    assert.equal(promoted.includedPlanPages, added);
    assert.equal(promoted.productOverviewPages, 2);
    assert.equal(getProductPlanSitemapPromotion({ ...args, qualityStatus: "hold" }).includedPlanPages, 0);
    assert.equal(getProductPlanSitemapPromotion({ ...args, promotedProductSlugs: custom.activeSlugs }).includedPlanPages, 0);
  }
});

test("only deliberately promoted locales are indexable", () => {
  assert.deepEqual(seoIndexableLocales, ["zh", "en"]);
  assert.equal(seoIndexableLocaleBudget, seoIndexableLocales.length);

  for (const locale of supportedSiteLocales) {
    assert.equal(
      isSeoIndexableLocale(locale),
      locale === "zh" || locale === "en",
      locale,
    );
  }
});

test("robots keeps staged translations accessible without indexing them", () => {
  assert.deepEqual(getLocaleRobotsPolicy("zh"), {
    index: true,
    follow: true,
  });
  assert.deepEqual(getLocaleRobotsPolicy("en"), {
    index: true,
    follow: true,
  });

  for (const locale of supportedSiteLocales.filter(
    (candidate) => candidate !== "zh" && candidate !== "en",
  )) {
    assert.deepEqual(
      getLocaleRobotsPolicy(locale),
      { index: false, follow: true },
      locale,
    );
  }
});

test("sitemap budgets stay bounded by the total release budget", () => {
  assert.deepEqual(seoSitemapBudgets, {
    total: 500,
    productPlanPages: 300,
    countryPages: 6,
    countryHubPages: 30,
    guideDetailPages: 100,
    currencyPairPages: 30,
  });

  const allocatedPages =
    seoSitemapBudgets.productPlanPages +
    seoSitemapBudgets.countryPages +
    seoSitemapBudgets.countryHubPages +
    seoSitemapBudgets.guideDetailPages +
    seoSitemapBudgets.currencyPairPages;

  assert.ok(allocatedPages <= seoSitemapBudgets.total);
});

test("locale promotion requires editorial and local decision context", () => {
  assert.deepEqual(seoLocalePromotionRequirements, [
    "localized-editorial-summary",
    "local-currency-context",
    "local-tax-payment-account-notes",
    "localized-search-intent-faq",
    "published-plan-coverage",
  ]);
  assert.equal(new Set(seoLocalePromotionRequirements).size, 5);
});
