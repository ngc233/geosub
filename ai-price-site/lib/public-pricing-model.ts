import { formatPublicPrice } from "./public-price-format.ts";

export type ProductCategory = "ai" | "streaming" | "software";

export type RegionPrice = {
  rank: number;
  country: string;
  code: string;
  priceUsd: number;
  localPrice: string;
  localPriceValue?: number;
  currencyCode?: string;
  tax: string;
  taxConfidence?: "high" | "medium" | "low" | "unknown";
  taxSourceKind?: "manual" | "official" | "apple" | "provider" | "inferred";
  taxTreatment?: "included_likely" | "varies_by_region" | "checkout_may_add" | "unknown";
  taxCalculationPolicy?: "do_not_calculate" | "informational_only";
  taxReviewStatus?: "verified" | "needs_review" | "unknown";
  taxFrontendNote?: string;
  riskLevel?: "low" | "medium" | "high" | "unknown";
  riskScore?: number;
  riskNote?: string;
  riskRequirements?: string;
  riskFactors?: string;
  /** Read-only provenance from the published price row; never editorial input. */
  priceRecordId?: string;
  priceType?: string;
  formalFxRateDate?: string;
  billingPlatform?: string;
  billingPlatformLabel?: string;
  lastCheckedAt?: string;
  /** Exact formal verification instant and inclusive deadline, retained through the cache. */
  priceCheckedMs?: number;
  validThroughMs?: number;
  fxRateDate?: string;
  reviewedAt?: string;
  sourceName?: string;
  sourceUrl?: string;
  observationId?: string;
  confidenceScore?: number;
  dataQuality?: "verified" | "estimated" | "stale" | "pending_review" | "unknown";
  isCheap?: boolean;
  isExpensive?: boolean;
  isReference?: boolean;
};

export type PlanDataFreshness = {
  sourceLabel: string;
  priceCollectedAt?: string;
  fxRateDate?: string;
  planReviewedAt?: string;
  pageUpdatedAt?: string;
  trustStatus: "verified" | "reviewed" | "needs_review";
};

export type ProductPlan = {
  slug: string;
  name: string;
  billing: "monthly" | "yearly" | "weekly" | "quarterly" | "one_time" | "lifetime" | "unknown";
  description?: string;
  priceStatus?: "published" | "pending" | "empty";
  pendingObservationCount?: number;
  referencePrices?: Array<{
    code: string; country: string; amount: number; currency: string;
    platform: string; date: string; reason: import("./current-price-eligibility").ReferenceReason;
  }>;
  freshness?: PlanDataFreshness;
  regions: RegionPrice[];
};

export type SubscriptionProduct = {
  slug: string;
  category: ProductCategory;
  name: string;
  brand: string;
  description: string;
  icon?: string;
  logoUrl?: string;
  officialUrl?: string;
  accentIcon?: string;
  defaultPlan: string;
  updatedAt: string;
  sourceNote?: string;
  plans: ProductPlan[];
};

export type PlanStats = {
  minRegion: RegionPrice;
  maxRegion: RegionPrice;
  usRegion: RegionPrice | null;
  referenceRegion: RegionPrice;
  spreadPercent: number;
  savingPercent: number;
};

export function formatUsd(price: number) {
  return formatPublicPrice(price, "USD", "en-US");
}

export function getProductPlan(product: SubscriptionProduct, planSlug?: string) {
  const availablePlans = product.plans.filter((plan) => plan.regions.length > 0);

  return (
    availablePlans.find((plan) => plan.slug === planSlug) ||
    availablePlans.find((plan) => plan.slug === product.defaultPlan) ||
    availablePlans[0] ||
    product.plans[0]
  );
}

export function getReferenceRegion(plan: ProductPlan) {
  return plan.regions.find((region) => region.code.toUpperCase() === "US") ?? null;
}

export function getPlanStats(plan: ProductPlan): PlanStats {
  const sorted = [...plan.regions].sort(
    (a, b) => a.priceUsd - b.priceUsd || a.code.localeCompare(b.code),
  );
  const minRegion = sorted[0];
  const maxRegion = sorted[sorted.length - 1];
  const usRegion = getReferenceRegion(plan);
  const spreadPercent = ((maxRegion.priceUsd - minRegion.priceUsd) / minRegion.priceUsd) * 100;
  const savingPercent = ((maxRegion.priceUsd - minRegion.priceUsd) / maxRegion.priceUsd) * 100;

  return {
    minRegion,
    maxRegion,
    usRegion,
    referenceRegion: usRegion ?? minRegion,
    spreadPercent: Math.round(spreadPercent),
    savingPercent: Math.round(savingPercent),
  };
}

type PriceCandidate = { billingPlatform?: string; dataQuality?: string; priceType?: string };

// Listing rows use Prisma enums and nested countries; detail and report rows use
// public names. Pick the platform once per plan, before deduplicating countries.
export function selectDefaultPlanPrices<T extends PriceCandidate>(
  prices: readonly T[],
  countryCode: (price: T) => string,
): T[] {
  const verified = prices.filter(price => price.dataQuality?.toLowerCase() === "verified");
  const listPrices = verified.filter(price => price.priceType?.toLowerCase() === "list_price");
  const candidates = listPrices.length ? listPrices : verified;
  for (const platform of ["ios", "web", "android", "steam", "gift_card"]) {
    const selected = new Map<string, T>();
    for (const price of candidates) {
      const source = price.billingPlatform?.toLowerCase();
      if (source !== platform && !(platform === "android" && source === "google_play")) continue;
      const code = countryCode(price).toUpperCase();
      if (!selected.has(code)) selected.set(code, price);
    }
    if (selected.size) return [...selected.values()];
  }
  return [];
}

export function getDefaultPlanRegions(plan: ProductPlan) {
  return selectDefaultPlanPrices(plan.regions, region => region.code);
}

function getLatestDate(values: Array<Date | string | null | undefined>) {
  const latest = values
    .map((value) => {
      if (!value) return null;
      const date = value instanceof Date ? value : new Date(value);
      return Number.isNaN(date.getTime()) ? null : date;
    })
    .filter((date): date is Date => Boolean(date))
    .sort((a, b) => b.getTime() - a.getTime())[0];

  return latest ? latest.toISOString().slice(0, 10) : undefined;
}

export function getPlanFreshness(regions: RegionPrice[]) {
  const priceCollectedAt = getLatestDate(regions.map((region) => region.lastCheckedAt));
  const fxRateDate = getLatestDate(regions.map((region) => region.fxRateDate));
  const planReviewedAt = getLatestDate(regions.map((region) => region.reviewedAt));
  const sourceNames = [...new Set(regions.map((region) => region.sourceName).filter(Boolean))];
  const minimumConfidence = Math.min(
    ...regions.map((region) => region.confidenceScore ?? 0),
  );
  const qualities = regions.map((region) => region.dataQuality || "unknown");
  const trustStatus = regions.length > 0 && qualities.every((quality) => quality === "verified") && minimumConfidence >= 80
    ? "verified"
    : regions.length > 0 && qualities.every((quality) => quality === "verified" || quality === "estimated") &&
        minimumConfidence >= 60
      ? "reviewed"
      : "needs_review";

  return {
    sourceLabel: sourceNames.length > 0 ? sourceNames.join(" + ") : "App Store",
    priceCollectedAt,
    fxRateDate,
    planReviewedAt,
    pageUpdatedAt: getLatestDate([planReviewedAt, priceCollectedAt]),
    trustStatus,
  } satisfies NonNullable<ProductPlan["freshness"]>;
}
