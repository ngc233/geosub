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
  countryCodes: readonly string[];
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
  dataQuality?: string | null;
  billingPlatform: CanonicalBillingPlatform;
};

export type ClassifiedPricePoint = {
  countryCode: string;
  priceUsd: number;
  tier: PriceQualityTier;
  reason: string | null;
  matchedExceptionId: string | null;
  expiredExceptionId: string | null;
};

export type ProductPriceQualityBreakdown = {
  canonicalPlatform: CanonicalBillingPlatform;
  deterministicErrorCount: number;
  statisticalOutlierCount: number;
  verifiedOfficialExtremeCount: number;
  expiredExceptionCount: number;
  outlierPlanCount: number;
  items: Array<ClassifiedPricePoint & { planSlug: string }>;
};

// Explicit, auditable official-price exceptions with mandatory source URL and expiration TTL.
// Once `expiresAt` passes, rows automatically revert to `statistical_outlier` for re-verification.
export const TRUSTED_OFFICIAL_EXTREME_PRICE_RULES: readonly TrustedOfficialExtremePriceRule[] = [
  {
    id: "apple-music-student-emerging-markets-2026q4",
    productSlug: "apple-music",
    planSlug: "student",
    billingPlatform: "WEB",
    countryCodes: ["NG", "IN", "EG", "RU", "TR"],
    minUsd: 0.45,
    maxUsd: 1.0,
    evidenceSourceUrl: "https://www.apple.com/apple-music/",
    evidenceSummary:
      "Official Apple Music Web student monthly rates in NG (900 NGN), IN (69 INR), EG (39.99 EGP), RU (75 RUB), and TR (49.99 TRY) legitimately convert below $1.00 USD.",
    verifiedAt: "2026-12-06",
    expiresAt: "2027-03-06",
  },
  {
    id: "spotify-family-global-spread-2026q4",
    productSlug: "spotify",
    planSlug: "family",
    billingPlatform: "WEB",
    countryCodes: ["NG", "DK"],
    minUsd: 1.2,
    maxUsd: 40.0,
    evidenceSourceUrl: "https://www.spotify.com/premium/",
    evidenceSummary:
      "Official Spotify Web Family monthly rates across 174 countries span NG (2,500 NGN, ~0.19x median) to DK (229 DKK, ~3.52x median).",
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
 * Mirrors public pricing detail display behavior: use IOS when a product has
 * published App Store prices; otherwise use WEB for Web-only products (such as
 * Spotify and Apple Music). Never mix IOS and WEB in one product's evaluation.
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
  priceUsd,
  dataQuality,
  rules,
  now,
}: {
  productSlug: string;
  planSlug: string;
  billingPlatform: CanonicalBillingPlatform;
  countryCode: string;
  priceUsd: number;
  dataQuality?: string | null;
  rules: readonly TrustedOfficialExtremePriceRule[];
  now: Date;
}) {
  if ((dataQuality || "").toUpperCase() !== "VERIFIED") {
    return { activeRule: null, expiredRule: null };
  }
  const normalizedCountry = countryCode.trim().toUpperCase();
  let expiredRule: TrustedOfficialExtremePriceRule | null = null;

  for (const rule of rules) {
    if (
      rule.productSlug !== productSlug ||
      rule.planSlug !== planSlug ||
      rule.billingPlatform !== billingPlatform ||
      !rule.countryCodes.includes(normalizedCountry) ||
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

  let deterministicErrorCount = 0;
  let statisticalOutlierCount = 0;
  let verifiedOfficialExtremeCount = 0;
  let expiredExceptionCount = 0;
  let outlierPlanCount = 0;
  const items: Array<ClassifiedPricePoint & { planSlug: string }> = [];

  for (const plan of plans) {
    const platformPrices = plan.regionPrices.filter(
      (price) => price.billingPlatform === canonicalPlatform,
    );
    const finitePositivePrices = platformPrices
      .map((price) => Number(price.priceUsd))
      .filter((price) => Number.isFinite(price) && price > 0);
    const planMedian = median(finitePositivePrices.filter((price) => price >= 1));
    let planHasUnverifiedOutlier = false;

    for (const row of platformPrices) {
      const priceUsd = Number(row.priceUsd);
      const localPrice =
        row.localPrice === undefined ? null : Number(row.localPrice);

      if (
        !Number.isFinite(priceUsd) ||
        priceUsd <= 0 ||
        (localPrice !== null && (!Number.isFinite(localPrice) || localPrice <= 0))
      ) {
        deterministicErrorCount += 1;
        items.push({
          planSlug: plan.slug,
          countryCode: row.countryCode,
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
        billingPlatform: canonicalPlatform,
        countryCode: row.countryCode,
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
    deterministicErrorCount,
    statisticalOutlierCount,
    verifiedOfficialExtremeCount,
    expiredExceptionCount,
    outlierPlanCount,
    items,
  };
}
