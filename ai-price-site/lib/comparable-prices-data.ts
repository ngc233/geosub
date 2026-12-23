import { isHomepageFixtureEnabled, fictionalHomepageSource } from "./test-fixtures/homepage";
import "server-only";
import { cache } from "react";
import { loadVerifiedPriceSource } from "./cached-verified-price-source";
import { createComparableProjection } from "./comparable-projection.ts";
import { getComparablePriceRows } from "./country-hubs.ts";

const project = createComparableProjection();

export const loadComparablePrices = cache(async () => {
  if (isHomepageFixtureEnabled()) {
    const { prices, rates } = fictionalHomepageSource();
    return getComparablePriceRows(prices, rates);
  }
  const { prices, rates } = await loadVerifiedPriceSource();
  return project(prices, rates);
});
