import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyProductPlanPrices,
  selectCanonicalBillingPlatform,
  TRUSTED_OFFICIAL_EXTREME_PRICE_RULES,
} from "./price-quality-classifier.ts";
import { scoreProductSeoQuality } from "./seo-page-quality.ts";

test("selectCanonicalBillingPlatform aligns with public pages and avoids mixing IOS and WEB", () => {
  assert.equal(
    selectCanonicalBillingPlatform([{ billingPlatform: "IOS" }, { billingPlatform: "WEB" }]),
    "IOS",
  );
  assert.equal(
    selectCanonicalBillingPlatform([{ billingPlatform: "WEB" }]),
    "WEB",
  );
  assert.equal(selectCanonicalBillingPlatform([]), "IOS");
});

test("per-country rules reject reversed-direction wrong prices (DK $1.30 and NG $39.00) on Spotify Family", () => {
  const peerRows = ["US", "GB", "DE", "FR", "JP", "KR", "BR", "MX"].map((cc) => ({
    countryCode: cc,
    currency: "USD",
    localPrice: 9.49,
    priceUsd: 9.49,
    dataQuality: "VERIFIED",
    billingPlatform: "WEB" as const,
  }));

  const validSpread = classifyProductPlanPrices({
    productSlug: "spotify",
    now: new Date("2026-12-06T12:00:00Z"),
    plans: [
      {
        slug: "family",
        regionPrices: [
          ...peerRows,
          { countryCode: "NG", currency: "NGN", localPrice: 2500, priceUsd: 1.84, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "DK", currency: "DKK", localPrice: 229, priceUsd: 33.38, dataQuality: "VERIFIED", billingPlatform: "WEB" },
        ],
      },
    ],
  });
  assert.equal(validSpread.verifiedOfficialExtremeCount, 2);
  assert.equal(validSpread.statisticalOutlierCount, 0);

  // Reversed-direction wrong prices must NEVER receive official exemption
  const wrongDirection = classifyProductPlanPrices({
    productSlug: "spotify",
    now: new Date("2026-12-06T12:00:00Z"),
    plans: [
      {
        slug: "family",
        regionPrices: [
          ...peerRows,
          { countryCode: "DK", currency: "DKK", localPrice: 9, priceUsd: 1.3, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "NG", currency: "NGN", localPrice: 55000, priceUsd: 39.0, dataQuality: "VERIFIED", billingPlatform: "WEB" },
        ],
      },
    ],
  });
  assert.equal(wrongDirection.verifiedOfficialExtremeCount, 0);
  assert.equal(wrongDirection.statisticalOutlierCount, 2);
});

test("hybrid product with one IOS-only plan and one WEB-only plan evaluates each plan on its own displayed platform", () => {
  const result = classifyProductPlanPrices({
    productSlug: "hybrid-demo",
    now: new Date("2026-12-06T12:00:00Z"),
    plans: [
      {
        slug: "mobile-tier",
        regionPrices: [
          { countryCode: "US", currency: "USD", localPrice: 9.99, priceUsd: 9.99, dataQuality: "VERIFIED", billingPlatform: "IOS" },
        ],
      },
      {
        slug: "web-tier",
        regionPrices: [
          { countryCode: "US", currency: "USD", localPrice: 19.99, priceUsd: 19.99, dataQuality: "VERIFIED", billingPlatform: "WEB" },
        ],
      },
    ],
  });

  assert.equal(result.planPlatforms["mobile-tier"], "IOS");
  assert.equal(result.planPlatforms["web-tier"], "WEB");
  assert.equal(result.items.length, 2);
  assert.equal(result.statisticalOutlierCount, 0);
});

test("expired trusted official exception automatically reverts to statistical_outlier for re-verification", () => {
  const result = classifyProductPlanPrices({
    productSlug: "spotify",
    now: new Date("2027-03-08T00:00:00Z"),
    plans: [
      {
        slug: "family",
        regionPrices: [
          ...["US", "GB", "DE", "FR", "JP", "KR", "BR", "MX"].map((cc) => ({
            countryCode: cc,
            currency: "USD",
            localPrice: 9.49,
            priceUsd: 9.49,
            dataQuality: "VERIFIED",
            billingPlatform: "WEB" as const,
          })),
          { countryCode: "NG", currency: "NGN", localPrice: 2500, priceUsd: 1.84, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "DK", currency: "DKK", localPrice: 229, priceUsd: 33.38, dataQuality: "VERIFIED", billingPlatform: "WEB" },
        ],
      },
    ],
    rules: TRUSTED_OFFICIAL_EXTREME_PRICE_RULES,
  });

  assert.equal(result.verifiedOfficialExtremeCount, 0);
  assert.equal(result.statisticalOutlierCount, 2);
  assert.equal(result.expiredExceptionCount, 2);
});

test("two plans with one outlier each on a 3-plan product MUST hold instead of triggering single-plan exemption", () => {
  const result = scoreProductSeoQuality({
    title: "Example AI 全球价格对比",
    description: "比较 Example AI 在不同国家和地区的订阅价格、税务信息、汇率日期和购买力差异。",
    h1: "Example AI 全球订阅价格对比",
    officialUrl: "https://example.com/",
    productDescription: "Example AI 是一款覆盖多地区的人工智能订阅产品，本页汇总其公开价格与套餐差异说明。",
    publishedPlanCount: 3,
    describedPlanCount: 3,
    publishedPriceCount: 100,
    publishedCountryCount: 39,
    stalePriceCount: 0,
    missingTaxProfileCount: 0,
    duplicatePlanGroupCount: 0,
    publishedOutlierCount: 2,
    outlierPlanCount: 2,
    requiredSeoLocaleCount: 2,
    completeSeoLocaleCount: 2,
  });

  assert.equal(result.status, "hold");
  assert.match(result.issues.join("、"), /公开极端价格/);
});

test("tax gap ratio uses IOS-only denominator rather than diluting with Web-only countries", () => {
  const result = scoreProductSeoQuality({
    title: "Hybrid Product 全球价格对比",
    description: "比较 Hybrid Product 在不同国家和地区的订阅价格、税务信息、汇率日期和购买力差异。",
    h1: "Hybrid Product 全球订阅价格对比",
    officialUrl: "https://example.com/",
    productDescription: "Hybrid Product 是一款同时包含 iOS 与 Web 独占套餐的订阅产品，本页汇总公开价格与套餐差异说明。",
    publishedPlanCount: 2,
    pricedPlanCount: 2,
    describedPlanCount: 2,
    publishedPriceCount: 100,
    publishedCountryCount: 100,
    taxEvaluatedCountryCount: 1,
    missingTaxProfileCount: 1,
    stalePriceCount: 0,
    duplicatePlanGroupCount: 0,
    publishedOutlierCount: 0,
    requiredSeoLocaleCount: 2,
    completeSeoLocaleCount: 2,
  });

  // 1/1 = 100% IOS tax gap -> 0 trust tax points, score = 92 - 8 = 84 -> needs_work (NOT indexable)
  assert.equal(result.sections.trust, 12);
  assert.match(result.issues.join("、"), /税务资料覆盖不足/);
});

test("empty published plan cannot act as a clean peer to grant single-plan outlier exemption", () => {
  const result = scoreProductSeoQuality({
    title: "Example AI 全球价格对比",
    description: "比较 Example AI 在不同国家和地区的订阅价格、税务信息、汇率日期和购买力差异。",
    h1: "Example AI 全球订阅价格对比",
    officialUrl: "https://example.com/",
    productDescription: "Example AI 是一款覆盖多地区的人工智能订阅产品，本页汇总其公开价格与套餐差异说明。",
    publishedPlanCount: 2,
    pricedPlanCount: 1,
    describedPlanCount: 2,
    publishedPriceCount: 39,
    publishedCountryCount: 39,
    stalePriceCount: 0,
    missingTaxProfileCount: 0,
    duplicatePlanGroupCount: 0,
    publishedOutlierCount: 1,
    outlierPlanCount: 1,
    requiredSeoLocaleCount: 2,
    completeSeoLocaleCount: 2,
  });

  assert.equal(result.status, "hold");
  assert.match(result.issues.join("、"), /公开极端价格/);
});
