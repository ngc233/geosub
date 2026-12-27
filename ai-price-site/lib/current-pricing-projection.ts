import { getCurrentPlanName } from "./current-plan-names.ts";
import { priceDisposition, priceValidThrough, publicPriceMaxAge, paidAppScopeValid } from "./current-price-eligibility.ts";
import { getPlanFreshness, selectDefaultPlanPrices, type ProductPlan, type RegionPrice, type SubscriptionProduct } from "./public-pricing-model.ts";

// Called at the DB boundary AND after persistent cache reads. No current
// consumer is allowed to recover a reference row from plan.regions.
export function projectCurrentPricing(product: SubscriptionProduct, now = Date.now()): SubscriptionProduct {
  const maxAge = publicPriceMaxAge(product.slug);
  const plans = product.plans.map((plan): ProductPlan => {
    const regions: RegionPrice[] = [];
    const referencePrices = [...(plan.referencePrices ?? [])];
    // Select the established verified list channel first. A gap in that
    // channel must not silently substitute another storefront.
    const selected = selectDefaultPlanPrices(plan.regions, row => row.code);
    const batchDeadline = product.slug === "shadowrocket"
      ? Math.min(...selected.map(row => priceValidThrough(product.slug, row.priceCheckedMs ?? NaN, maxAge)))
      : Infinity;
    for (const row of selected) {
      const platform = row.billingPlatform?.toLowerCase() ?? "";
      const checked = row.priceCheckedMs ?? NaN;
      const disposition = priceDisposition({
        product: product.slug, plan: plan.slug, billing: plan.billing,
        country: row.code.toUpperCase(), platform, checked, quality: row.dataQuality ?? "",
        priceType: row.priceType ?? "", confidence: row.confidenceScore ?? 0,
        amount: row.localPriceValue ?? NaN, currency: row.currencyCode ?? "", usd: row.priceUsd,
      }, now, maxAge);
      const status = disposition === "current" && now > batchDeadline ? "expired" : disposition;
      if (status === "current") {
        regions.push({ ...row, rank: regions.length + 1, validThroughMs: Math.min(batchDeadline, priceValidThrough(product.slug, checked, maxAge)) });
      } else if (status !== "invalid" && row.lastCheckedAt && row.localPriceValue && row.currencyCode) {
        // No rank, USD quote, purchase claim or potentially incorrect cycle suffix.
        referencePrices.push({
          code: row.code, country: row.country, amount: row.localPriceValue, currency: row.currencyCode,
          platform, date: row.lastCheckedAt, reason: status,
        });
      }
    }
    if (product.slug === "shadowrocket" && !paidAppScopeValid(plan.slug, plan.billing, regions.map(row => row.code))) {
      regions.length = 0;
    }
    return {
      ...plan, name: getCurrentPlanName(product.slug, plan.slug, plan.name),
      regions, freshness: getPlanFreshness(regions),
      priceStatus: regions.length ? "published" : plan.pendingObservationCount ? "pending" : "empty",
      ...(referencePrices.length ? { referencePrices: referencePrices.sort((a, b) => a.code.localeCompare(b.code)) } : {}),
    };
  });
  const primary = plans.find(plan => plan.regions.length) ?? plans[0];
  return { ...product, plans, defaultPlan: primary?.slug ?? "", updatedAt: primary?.freshness?.pageUpdatedAt ?? "" };
}
