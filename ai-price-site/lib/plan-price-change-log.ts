import "server-only";
import { unstable_cache } from "next/cache";
import { getPriceChanges, type PriceObservationRecord } from "./price-records";
import { getPricingChannelLabel } from "./pricing-page-facts";
import type { ProductCategory, ProductPlan } from "./public-pricing-model";
import { getPublicPricingProductCacheTag, PUBLIC_PRICING_CACHE_TAG, PUBLIC_PRICING_REVALIDATE_SECONDS } from "./public-pricing-cache";
import { fictionalPriceHistoryRecords, fictionalPriceRecordProducts, isHomepageFixtureEnabled } from "./test-fixtures/homepage";

function selectEvents(records: PriceObservationRecord[], category: ProductCategory, productSlug: string, planSlug: string, billing: ProductPlan["billing"]) {
  // Preserve review failures and cycle transitions as boundaries in each price stream.
  const scoped = records.filter(row => row.category === category && row.productSlug === productSlug
    && row.planSlug === planSlug && row.platform === "ios");
  return getPriceChanges(scoped)
    .filter(({ after }) => after.planSlug === planSlug && (!after.billingCycle || after.billingCycle === billing))
    .slice(0, 5)
    .map(({ before, after, percent, direction }) => ({
      id: after.id, observedAt: after.observedAt, countryCode: after.countryCode,
      currency: after.currency, beforeAmount: before.amount, afterAmount: after.amount, percent, direction,
    }));
}

async function readCached<T>(productSlug: string, keys: string[], read: () => Promise<T>, unavailable: T): Promise<T> {
  try {
    return await unstable_cache(async () => {
      try {
        return await read();
      } catch {
        // Next may report background revalidation errors. Never pass it the database error.
        throw new Error("Public plan history unavailable");
      }
    }, [productSlug, ...keys], {
      tags: [PUBLIC_PRICING_CACHE_TAG, getPublicPricingProductCacheTag(productSlug)],
      revalidate: PUBLIC_PRICING_REVALIDATE_SECONDS,
    })();
  } catch {
    console.error({ event: "plan_price_change_log_unavailable" });
    return unavailable;
  }
}

export async function getPlanPriceChangeLog(category: ProductCategory, productSlug: string, plan: ProductPlan) {
  if (category === "software" || !plan.regions.length || getPricingChannelLabel(plan) !== "App Store") return [];
  const { slug, billing } = plan;
  if (isHomepageFixtureEnabled()) return selectEvents(fictionalPriceHistoryRecords(), category, productSlug, slug, billing);

  return readCached(productSlug, ["plan-price-change-log-v1", category, slug, billing], async () => {
    const { getProductPriceRecords } = await import("./price-records-data");
    const { records, truncated } = await getProductPriceRecords(productSlug);
    return truncated ? [] : selectEvents(records, category, productSlug, slug, billing);
  }, []);
}

// The history route resolves only products in its bounded public directory.
export async function hasPublicProductPriceHistory(productSlug: string) {
  if (isHomepageFixtureEnabled()) return fictionalPriceRecordProducts().some(product => product.slug === productSlug);
  return readCached(productSlug, ["plan-price-history-link-v1"], async () => {
    const { getPriceRecordProducts } = await import("./price-records-data");
    return (await getPriceRecordProducts()).some(product => product.slug === productSlug);
  }, null);
}
