export type CanonicalBillingPlatform = "IOS" | "WEB";

export type PriceQualityTier =
  | "normal"
  | "deterministic_error"
  | "statistical_outlier"
  | "verified_official_extreme";

export type TrustedOfficialExtremePriceRule = {
  id: string;
  productSlug: string;
  planSlug: string;
  billingPlatform: CanonicalBillingPlatform;
  countryCode: string;
  currency: string;
  expectedLocalMin: number;
  expectedLocalMax: number;
  minUsd: number;
  maxUsd: number;
  evidenceSourceUrl: string;
  evidenceSummary: string;
  verifiedAt: string;
  expiresAt: string;
};

export type ClassifiablePricePoint = {
  countryCode: string;
  priceUsd: unknown;
  localPrice?: unknown;
  currency?: string | null;
  dataQuality?: string | null;
  billingPlatform: CanonicalBillingPlatform;
};

export type ClassifiedPricePoint = {
  countryCode: string;
  billingPlatform: CanonicalBillingPlatform;
  priceUsd: number;
  tier: PriceQualityTier;
  reason: string | null;
  matchedExceptionId: string | null;
  expiredExceptionId: string | null;
};

export type ProductPriceQualityBreakdown = {
  canonicalPlatform: CanonicalBillingPlatform;
  planPlatforms: Record<string, CanonicalBillingPlatform>;
  deterministicErrorCount: number;
  statisticalOutlierCount: number;
  verifiedOfficialExtremeCount: number;
  expiredExceptionCount: number;
  outlierPlanCount: number;
  items: Array<ClassifiedPricePoint & { planSlug: string }>;
};

// Explicit, per-country auditable official-price exceptions with mandatory currency,
// local-price bounds, tight directional USD bounds, official source URL, and 90-day TTL.
// Once `expiresAt` passes, rows automatically revert to `statistical_outlier`.
export const TRUSTED_OFFICIAL_EXTREME_PRICE_RULES: readonly TrustedOfficialExtremePriceRule[] = [
  {
    id: "apple-music-student-ng-2026q4",
    productSlug: "apple-music",
    planSlug: "student",
    billingPlatform: "WEB",
    countryCode: "NG",
    currency: "NGN",
    expectedLocalMin: 700,
    expectedLocalMax: 1200,
    minUsd: 0.45,
    maxUsd: 1.0,
    evidenceSourceUrl: "https://www.apple.com/ng/apple-music/",
    evidenceSummary: "Official Apple Music NG Web student monthly rate (900 NGN).",
    verifiedAt: "2026-12-06",
    expiresAt: "2027-03-06",
  },
  {
    id: "apple-music-student-in-2026q4",
    productSlug: "apple-music",
    planSlug: "student",
    billingPlatform: "WEB",
    countryCode: "IN",
    currency: "INR",
    expectedLocalMin: 59,
    expectedLocalMax: 99,
    minUsd: 0.5,
    maxUsd: 1.0,
    evidenceSourceUrl: "https://www.apple.com/in/apple-music/",
    evidenceSummary: "Official Apple Music IN Web student monthly rate (69 INR).",
    verifiedAt: "2026-12-06",
    expiresAt: "2027-03-06",
  },
  {
    id: "apple-music-student-eg-2026q4",
    productSlug: "apple-music",
    planSlug: "student",
    billingPlatform: "WEB",
    countryCode: "EG",
    currency: "EGP",
    expectedLocalMin: 29.99,
    expectedLocalMax: 59.99,
    minUsd: 0.5,
    maxUsd: 1.0,
    evidenceSourceUrl: "https://www.apple.com/eg/apple-music/",
    evidenceSummary: "Official Apple Music EG Web student monthly rate (39.99 EGP).",
    verifiedAt: "2026-12-06",
    expiresAt: "2027-03-06",
  },
  {
    id: "apple-music-student-ru-2026q4",
    productSlug: "apple-music",
    planSlug: "student",
    billingPlatform: "WEB",
    countryCode: "RU",
    currency: "RUB",
    expectedLocalMin: 59,
    expectedLocalMax: 99,
    minUsd: 0.6,
    maxUsd: 1.0,
    evidenceSourceUrl: "https://www.apple.com/ru/apple-music/",
    evidenceSummary: "Official Apple Music RU Web student monthly rate (75 RUB).",
    verifiedAt: "2026-12-06",
    expiresAt: "2027-03-06",
  },
  {
    id: "apple-music-student-tr-2026q4",
    productSlug: "apple-music",
    planSlug: "student",
    billingPlatform: "WEB",
    countryCode: "TR",
    currency: "TRY",
    expectedLocalMin: 39.99,
    expectedLocalMax: 69.99,
    minUsd: 0.65,
    maxUsd: 1.0,
    evidenceSourceUrl: "https://www.apple.com/tr/apple-music/",
    evidenceSummary: "Official Apple Music TR Web student monthly rate (49.99 TRY).",
    verifiedAt: "2026-12-06",
    expiresAt: "2027-03-06",
  },
  {
    id: "spotify-family-ng-low-2026q4",
    productSlug: "spotify",
    planSlug: "family",
    billingPlatform: "WEB",
    countryCode: "NG",
    currency: "NGN",
    expectedLocalMin: 2000,
    expectedLocalMax: 3500,
    minUsd: 1.2,
    maxUsd: 3.0,
    evidenceSourceUrl: "https://www.spotify.com/ng/premium/",
    evidenceSummary: "Official Spotify NG Web Family monthly rate (2,500 NGN, low-end spread).",
    verifiedAt: "2026-12-06",
    expiresAt: "2027-03-06",
  },
  {
    id: "spotify-family-dk-high-2026q4",
    productSlug: "spotify",
    planSlug: "family",
    billingPlatform: "WEB",
    countryCode: "DK",
    currency: "DKK",
    expectedLocalMin: 199,
    expectedLocalMax: 269,
    minUsd: 26.0,
    maxUsd: 40.0,
    evidenceSourceUrl: "https://www.spotify.com/dk/premium/",
    evidenceSummary: "Official Spotify DK Web Family monthly rate (229 DKK, high-end Nordic spread).",
    verifiedAt: "2026-12-06",
    expiresAt: "2027-03-06",
  },
];

function median(values: number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function parseUtcEndOfDayMs(isoDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const ms = Date.parse(`${isoDate}T23:59:59.999Z`);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Selects the single displayed billing platform for a plan or product:
 * IOS when published App Store prices exist; WEB when only Web prices exist.
 * Never mixes IOS and WEB within the same plan evaluation.
 */
export function selectCanonicalBillingPlatform(
  prices: ReadonlyArray<{ billingPlatform: string }>,
): CanonicalBillingPlatform {
  const hasIos = prices.some((price) => price.billingPlatform.toUpperCase() === "IOS");
  if (hasIos) return "IOS";
  const hasWeb = prices.some((price) => price.billingPlatform.toUpperCase() === "WEB");
  if (hasWeb) return "WEB";
  return "IOS";
}

function findMatchingTrustedRule({
  productSlug,
  planSlug,
  billingPlatform,
  countryCode,
  currency,
  localPrice,
  priceUsd,
  dataQuality,
  rules,
  now,
}: {
  productSlug: string;
  planSlug: string;
  billingPlatform: CanonicalBillingPlatform;
  countryCode: string;
  currency?: string | null;
  localPrice: number | null;
  priceUsd: number;
  dataQuality?: string | null;
  rules: readonly TrustedOfficialExtremePriceRule[];
  now: Date;
}) {
  if ((dataQuality || "").toUpperCase() !== "VERIFIED") {
    return { activeRule: null, expiredRule: null };
  }
  const normalizedCountry = countryCode.trim().toUpperCase();
  const normalizedCurrency = (currency || "").trim().toUpperCase();
  let expiredRule: TrustedOfficialExtremePriceRule | null = null;

  for (const rule of rules) {
    if (
      rule.productSlug !== productSlug ||
      rule.planSlug !== planSlug ||
      rule.billingPlatform !== billingPlatform ||
      rule.countryCode !== normalizedCountry ||
      rule.currency !== normalizedCurrency ||
      localPrice === null ||
      localPrice < rule.expectedLocalMin ||
      localPrice > rule.expectedLocalMax ||
      priceUsd < rule.minUsd ||
      priceUsd > rule.maxUsd
    ) {
      continue;
    }
    const expiresMs = parseUtcEndOfDayMs(rule.expiresAt);
    if (expiresMs !== null && now.getTime() <= expiresMs) {
      return { activeRule: rule, expiredRule: null };
    }
    expiredRule = rule;
  }

  return { activeRule: null, expiredRule };
}

export function classifyProductPlanPrices({
  productSlug,
  plans,
  rules = TRUSTED_OFFICIAL_EXTREME_PRICE_RULES,
  now = new Date(),
}: {
  productSlug: string;
  plans: ReadonlyArray<{
    slug: string;
    regionPrices: ReadonlyArray<ClassifiablePricePoint>;
  }>;
  rules?: readonly TrustedOfficialExtremePriceRule[];
  now?: Date;
}): ProductPriceQualityBreakdown {
  const allPrices = plans.flatMap((plan) => plan.regionPrices);
  const canonicalPlatform = selectCanonicalBillingPlatform(allPrices);
  const planPlatforms: Record<string, CanonicalBillingPlatform> = {};

  let deterministicErrorCount = 0;
  let statisticalOutlierCount = 0;
  let verifiedOfficialExtremeCount = 0;
  let expiredExceptionCount = 0;
  let outlierPlanCount = 0;
  const items: Array<ClassifiedPricePoint & { planSlug: string }> = [];

  for (const plan of plans) {
    // Select canonical platform per plan so hybrid products with IOS-only and WEB-only plans
    // evaluate each plan on the exact platform displayed on its public page without mixing.
    const planPlatform = selectCanonicalBillingPlatform(plan.regionPrices);
    planPlatforms[plan.slug] = planPlatform;
    const platformPrices = plan.regionPrices.filter(
      (price) => price.billingPlatform === planPlatform,
    );
    const finitePositivePrices = platformPrices
      .map((price) => Number(price.priceUsd))
      .filter((price) => Number.isFinite(price) && price > 0);
    const planMedian = median(finitePositivePrices.filter((price) => price >= 1));
    let planHasUnverifiedOutlier = false;

    for (const row of platformPrices) {
      const priceUsd = Number(row.priceUsd);
      const localPrice =
        row.localPrice === undefined || row.localPrice === null
          ? null
          : Number(row.localPrice);

      if (
        !Number.isFinite(priceUsd) ||
        priceUsd <= 0 ||
        (localPrice !== null && (!Number.isFinite(localPrice) || localPrice <= 0))
      ) {
        deterministicErrorCount += 1;
        items.push({
          planSlug: plan.slug,
          countryCode: row.countryCode,
          billingPlatform: planPlatform,
          priceUsd: Number.isFinite(priceUsd) ? priceUsd : 0,
          tier: "deterministic_error",
          reason: "Invalid or non-positive price value",
          matchedExceptionId: null,
          expiredExceptionId: null,
        });
        continue;
      }

      const isSubDollar = priceUsd < 1;
      const isRatioOutlier =
        finitePositivePrices.length >= 8 &&
        planMedian !== null &&
        (priceUsd < planMedian * 0.2 || priceUsd > planMedian * 3.5);

      if (!isSubDollar && !isRatioOutlier) {
        items.push({
          planSlug: plan.slug,
          countryCode: row.countryCode,
          billingPlatform: planPlatform,
          priceUsd,
          tier: "normal",
          reason: null,
          matchedExceptionId: null,
          expiredExceptionId: null,
        });
        continue;
      }

      const { activeRule, expiredRule } = findMatchingTrustedRule({
        productSlug,
        planSlug: plan.slug,
        billingPlatform: planPlatform,
        countryCode: row.countryCode,
        currency: row.currency,
        localPrice,
        priceUsd,
        dataQuality: row.dataQuality,
        rules,
        now,
      });

      if (activeRule) {
        verifiedOfficialExtremeCount += 1;
        items.push({
          planSlug: plan.slug,
          countryCode: row.countryCode,
          billingPlatform: planPlatform,
          priceUsd,
          tier: "verified_official_extreme",
          reason: activeRule.evidenceSummary,
          matchedExceptionId: activeRule.id,
          expiredExceptionId: null,
        });
      } else {
        statisticalOutlierCount += 1;
        planHasUnverifiedOutlier = true;
        if (expiredRule) expiredExceptionCount += 1;
        items.push({
          planSlug: plan.slug,
          countryCode: row.countryCode,
          billingPlatform: planPlatform,
          priceUsd,
          tier: "statistical_outlier",
          reason: expiredRule
            ? `Trusted exception ${expiredRule.id} expired on ${expiredRule.expiresAt}; re-verification required`
            : isSubDollar
              ? "Price below $1.00 USD threshold requires official verification"
              : "Peer-region ratio outlier (<0.2x or >3.5x median) requires verification",
          matchedExceptionId: null,
          expiredExceptionId: expiredRule?.id || null,
        });
      }
    }

    if (planHasUnverifiedOutlier) {
      outlierPlanCount += 1;
    }
  }

  return {
    canonicalPlatform,
    planPlatforms,
    deterministicErrorCount,
    statisticalOutlierCount,
    verifiedOfficialExtremeCount,
    expiredExceptionCount,
    outlierPlanCount,
    items,
  };
}
