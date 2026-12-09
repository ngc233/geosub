import type { PlanEditorialIndexingStatus } from "./product-seo-indexing-policy.ts";

export type PlanAvailabilityState =
  | "active_priced"
  | "temporarily_unpriced"
  | "superseded"
  | "permanently_retired";

export type PlanLifecycleOverride = {
  state: "superseded" | "permanently_retired";
  replacedByPlanSlug?: string;
  noteZh?: string;
  noteEn?: string;
};

// Explicit registry for plans that are formally superseded or permanently retired.
// Published plans missing regional prices are NOT placed here; they automatically
// resolve to `temporarily_unpriced` so temporary collector/rename gaps never cause 404.
export const PLAN_LIFECYCLE_OVERRIDES: Record<string, PlanLifecycleOverride> = {};

export type PlanAvailabilityResolution = {
  state: PlanAvailabilityState;
  httpStatus: 200 | 404;
  preserveIndexEligibility: boolean;
  emitPricingStructuredData: boolean;
  replacedByPlanSlug: string | null;
  hasSubstantiveStandaloneContent: boolean;
  noteZh: string | null;
  noteEn: string | null;
};

export function hasSubstantivePlanStandaloneContent(
  editorial: {
    summary?: string | null;
    plan?: {
      bestFor?: string | null;
      difference?: string | null;
    } | null;
  } | null | undefined,
) {
  if (!editorial?.plan) return false;
  const bestForLen = editorial.plan.bestFor?.trim().length || 0;
  const diffLen = editorial.plan.difference?.trim().length || 0;
  const summaryLen = editorial.summary?.trim().length || 0;
  return (bestForLen >= 16 && diffLen >= 16) || summaryLen >= 60;
}

export function resolvePlanAvailabilityState({
  productSlug,
  planSlug,
  regionCount,
  planIndexingStatus = "current",
  hasStandaloneContent,
  overrides = PLAN_LIFECYCLE_OVERRIDES,
}: {
  productSlug: string;
  planSlug: string;
  regionCount: number;
  planIndexingStatus?: PlanEditorialIndexingStatus;
  hasStandaloneContent: boolean;
  overrides?: Record<string, PlanLifecycleOverride>;
}): PlanAvailabilityResolution {
  const override = overrides[`${productSlug}/${planSlug}`];

  if (override?.state === "permanently_retired") {
    return {
      state: "permanently_retired",
      httpStatus: 404,
      preserveIndexEligibility: false,
      emitPricingStructuredData: false,
      replacedByPlanSlug: override.replacedByPlanSlug || null,
      hasSubstantiveStandaloneContent: hasStandaloneContent,
      noteZh: override.noteZh || null,
      noteEn: override.noteEn || null,
    };
  }

  if (override?.state === "superseded" || planIndexingStatus === "legacy") {
    return {
      state: "superseded",
      httpStatus: 200,
      preserveIndexEligibility: false,
      emitPricingStructuredData: regionCount > 0,
      replacedByPlanSlug: override?.replacedByPlanSlug || null,
      hasSubstantiveStandaloneContent: hasStandaloneContent,
      noteZh: override?.noteZh || null,
      noteEn: override?.noteEn || null,
    };
  }

  if (regionCount > 0) {
    return {
      state: "active_priced",
      httpStatus: 200,
      preserveIndexEligibility: true,
      emitPricingStructuredData: true,
      replacedByPlanSlug: null,
      hasSubstantiveStandaloneContent: hasStandaloneContent,
      noteZh: null,
      noteEn: null,
    };
  }

  // Temporarily unpriced published plan:
  // Always return HTTP 200 and omit invalid Offer/Dataset structured data.
  // Keep normal indexing eligibility when the page still delivers substantive standalone content;
  // only degrade to temporary noindex when the page lacks sufficient standalone value.
  return {
    state: "temporarily_unpriced",
    httpStatus: 200,
    preserveIndexEligibility: hasStandaloneContent,
    emitPricingStructuredData: false,
    replacedByPlanSlug: null,
    hasSubstantiveStandaloneContent: hasStandaloneContent,
    noteZh: null,
    noteEn: null,
  };
}
