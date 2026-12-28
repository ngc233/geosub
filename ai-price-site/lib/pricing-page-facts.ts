import { getDefaultPlanRegions, getPlanFreshness, type ProductPlan, type RegionPrice } from "./public-pricing-model.ts";
import { isPlanSummaryProtected } from "./plan-summary-protection.ts";
import { getActiveSeoExperimentLock } from "./seo-experiment-locks.ts";

export function getPricingPagePlan(plan: ProductPlan, canonicalPath: string): ProductPlan {
  if (getActiveSeoExperimentLock(canonicalPath)) {
    return plan;
  }
  const regions = getDefaultPlanRegions(plan)
    .slice().sort((a, b) => a.priceUsd - b.priceUsd)
    .map((region, index) => ({ ...region, rank: index + 1 }));
  return { ...plan, regions, freshness: getPlanFreshness(regions) };
}

// SEO_POLICY: 2026-12-28, lowest-card date only. Active locks take precedence.
const quoteDateExceptions = new Set([
  "/zh/ai-pricing/gemini/ultra",
  "/en/ai-pricing/gemini/ultra",
  "/zh/ai-pricing/claude/pro",
]);

// Only the lowest-price card describes one quote. The plan header and
// Dataset continue to describe the freshness of the full selected platform.
export function getLowestPriceCollectedAt(
  canonicalPath: string,
  plan: ProductPlan,
  lowest: RegionPrice | undefined,
) {
  const path = canonicalPath.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  if (!isPlanSummaryProtected(path)) return lowest?.lastCheckedAt;
  if (getActiveSeoExperimentLock(path) || !quoteDateExceptions.has(path)) {
    return plan.freshness?.priceCollectedAt;
  }

  // Compare the winning row with its UTC instant, never the local review day.
  const ms = lowest?.priceCheckedMs;
  if (!plan.regions.length || !lowest?.lastCheckedAt || ms === undefined || !Number.isSafeInteger(ms) || ms <= 0) {
    return undefined;
  }
  const checked = new Date(ms);
  return Number.isFinite(checked.getTime()) && checked.toISOString().slice(0, 10) === lowest.lastCheckedAt
    ? lowest.lastCheckedAt
    : undefined;
}

// The price-position chart must use the table's platform, including on pages
// whose experiment copy intentionally retains its original input.
export function getPricePositionPlan(plan: ProductPlan): ProductPlan {
  const regions = getDefaultPlanRegions(plan).slice().sort((a, b) => a.priceUsd - b.priceUsd)
    .map((region, index) => ({ ...region, rank: index + 1 }));
  return { ...plan, regions, freshness: getPlanFreshness(regions) };
}

export function getCountryPricingPlans(plans: ProductPlan[], countryCode: string) {
  return plans
    .filter((plan) => plan.billing === "monthly")
    .map((plan) => ({
      ...plan,
      regions: getDefaultPlanRegions(plan).filter((region) => region.billingPlatform?.toLowerCase() === "ios")
        .sort((a, b) => a.priceUsd - b.priceUsd)
        .map((region, index) => ({ ...region, rank: index + 1 })),
    }))
    .map((plan) => ({
      ...plan,
      region: plan.regions.find((region) => region.code.toUpperCase() === countryCode.toUpperCase()),
    }))
    .filter((plan) => Boolean(plan.region));
}

export function getPricingChannelLabel(plan: ProductPlan) {
  const platforms = new Set(plan.regions.map((region) => region.billingPlatform?.toLowerCase()));
  if (platforms.size !== 1) return "available sources";
  if (platforms.has("ios")) return "App Store";
  if (platforms.has("web")) return "Web";
  if (platforms.has("android") || platforms.has("google_play")) return "Google Play";
  return "available sources";
}
