import { invalidatePriceFlights } from "./verified-price-flight";
import { revalidateTag, updateTag } from "next/cache";
import { invalidateAdminPricingReadModels } from "./admin-read-model-cache";
import {
  getPublicPricingProductCacheTag,
  PUBLIC_PRICING_CACHE_TAG,
  PUBLIC_PRICING_LIST_CACHE_TAG,
  PUBLIC_PRICING_NAVIGATION_CACHE_TAG,
} from "./public-pricing-cache";

export function invalidatePublicPricing(productSlug?: string | null) {
  invalidatePriceFlights();
  invalidateAdminPricingReadModels();
  updateTag(PUBLIC_PRICING_LIST_CACHE_TAG);
  updateTag(PUBLIC_PRICING_NAVIGATION_CACHE_TAG);

  if (productSlug) {
    updateTag(getPublicPricingProductCacheTag(productSlug));
  } else {
    updateTag(PUBLIC_PRICING_CACHE_TAG);
  }
}

export function invalidatePublicPricingFromRoute(
  productSlug?: string | null,
) {
  invalidatePriceFlights();
  invalidateAdminPricingReadModels();
  revalidateTag(PUBLIC_PRICING_LIST_CACHE_TAG, { expire: 0 });
  revalidateTag(PUBLIC_PRICING_NAVIGATION_CACHE_TAG, { expire: 0 });

  if (productSlug) {
    revalidateTag(getPublicPricingProductCacheTag(productSlug), { expire: 0 });
  } else {
    revalidateTag(PUBLIC_PRICING_CACHE_TAG, { expire: 0 });
  }
}
