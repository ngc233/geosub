export type DbPricingCategory = "ai" | "streaming" | "software";

export type DbPricingRegion = {
  rank: number;
  code: string;
  countryName: string;
  localPrice: string;
  priceUsd: number;
  taxNote: string;
  taxConfidence?: "high" | "medium" | "low" | "unknown";
  taxSourceKind?: "manual" | "official" | "apple" | "provider" | "inferred";
  taxTreatment?: "included_likely" | "varies_by_region" | "checkout_may_add" | "unknown";
  taxReviewStatus?: "verified" | "needs_review" | "unknown";
  taxFrontendNote?: string;
  dataQuality: string;
  isReference: boolean;
  isCheap: boolean;
  isExpensive: boolean;
};

export type DbPricingPlan = {
  slug: string;
  name: string;
  billingCycle: string;
  indexingStatus: "current" | "legacy";
  totalRegions?: number;
  regions: DbPricingRegion[];
};

export type DbPricingProduct = {
  slug: string;
  name: string;
  brand: string;
  category: DbPricingCategory;
  description: string;
  logoUrl?: string;
  updatedAt: string;
  totalPlans?: number;
  validThroughMs?: number;
  plans: DbPricingPlan[];
};

export function formatUsd(value: number) {
  return `$${value.toFixed(2)}`;
}

export function getDefaultPlan(product: DbPricingProduct) {
  return (
    product.plans.find((plan) => plan.indexingStatus === "current") ||
    product.plans[0]
  );
}

export function groupPricingProductsByCycle(products: DbPricingProduct[]) {
  const cycles = [...new Set(products.map(product => getDefaultPlan(product)?.billingCycle || "UNKNOWN"))];
  return cycles.sort((a, b) => Number(b === "MONTHLY") - Number(a === "MONTHLY"))
    .map(cycle => ({ cycle, products: products.filter(product =>
      (getDefaultPlan(product)?.billingCycle || "UNKNOWN") === cycle) }));
}

export function getPlanSpread(plan: DbPricingPlan) {
  if (plan.regions.length <= 1) {
    return 0;
  }

  const sorted = [...plan.regions].sort((a, b) => a.priceUsd - b.priceUsd);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];

  if (!min || !max || min.priceUsd <= 0) {
    return 0;
  }

  return Math.round(((max.priceUsd - min.priceUsd) / min.priceUsd) * 100);
}
