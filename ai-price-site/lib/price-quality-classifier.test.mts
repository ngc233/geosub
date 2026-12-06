import assert from "node:assert/strict";
import test from "node:test";
import {
  classifyProductPlanPrices,
  selectCanonicalBillingPlatform,
  TRUSTED_OFFICIAL_EXTREME_PRICE_RULES,
} from "./price-quality-classifier.ts";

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

test("3-tier classifier separates deterministic errors, unverified outliers, and verified official extremes", () => {
  const result = classifyProductPlanPrices({
    productSlug: "apple-music",
    now: new Date("2026-12-06T12:00:00Z"),
    plans: [
      {
        slug: "student",
        regionPrices: [
          { countryCode: "US", priceUsd: 5.99, localPrice: 5.99, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "GB", priceUsd: 7.5, localPrice: 5.99, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "DE", priceUsd: 6.4, localPrice: 5.99, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "FR", priceUsd: 6.4, localPrice: 5.99, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "JP", priceUsd: 3.8, localPrice: 580, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "KR", priceUsd: 3.5, localPrice: 4800, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "BR", priceUsd: 2.1, localPrice: 11.9, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "NG", priceUsd: 0.66, localPrice: 900, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "IN", priceUsd: 0.74, localPrice: 69, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          // Unverified low price in unlisted country -> statistical outlier
          { countryCode: "XX", priceUsd: 0.5, localPrice: 10, dataQuality: "PENDING_REVIEW", billingPlatform: "WEB" },
          // Objective zero price -> deterministic error
          { countryCode: "ZZ", priceUsd: 0, localPrice: 0, dataQuality: "VERIFIED", billingPlatform: "WEB" },
        ],
      },
    ],
  });

  assert.equal(result.canonicalPlatform, "WEB");
  assert.equal(result.deterministicErrorCount, 1);
  assert.equal(result.verifiedOfficialExtremeCount, 2);
  assert.equal(result.statisticalOutlierCount, 1);
  assert.equal(result.expiredExceptionCount, 0);
});

test("expired trusted official exception automatically reverts to statistical_outlier for re-verification", () => {
  const result = classifyProductPlanPrices({
    productSlug: "spotify",
    now: new Date("2027-03-08T00:00:00Z"), // After 2027-03-06 TTL
    plans: [
      {
        slug: "family",
        regionPrices: [
          ...["US", "GB", "DE", "FR", "JP", "KR", "BR", "MX"].map((cc) => ({
            countryCode: cc,
            priceUsd: 9.49,
            dataQuality: "VERIFIED",
            billingPlatform: "WEB" as const,
          })),
          { countryCode: "NG", priceUsd: 1.84, dataQuality: "VERIFIED", billingPlatform: "WEB" },
          { countryCode: "DK", priceUsd: 33.38, dataQuality: "VERIFIED", billingPlatform: "WEB" },
        ],
      },
    ],
    rules: TRUSTED_OFFICIAL_EXTREME_PRICE_RULES,
  });

  assert.equal(result.verifiedOfficialExtremeCount, 0);
  assert.equal(result.statisticalOutlierCount, 2);
  assert.equal(result.expiredExceptionCount, 2);
});

test("trusted rules never pass PENDING_REVIEW rows even if country and bounds match", () => {
  const result = classifyProductPlanPrices({
    productSlug: "apple-music",
    now: new Date("2026-12-06T12:00:00Z"),
    plans: [
      {
        slug: "student",
        regionPrices: [
          { countryCode: "NG", priceUsd: 0.66, dataQuality: "PENDING_REVIEW", billingPlatform: "WEB" },
        ],
      },
    ],
  });

  assert.equal(result.verifiedOfficialExtremeCount, 0);
  assert.equal(result.statisticalOutlierCount, 1);
});
