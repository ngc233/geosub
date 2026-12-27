import { comparisonHold, PRICE_MAX_AGE_MS, publicPriceMaxAge } from "./current-price-eligibility.ts";
import { getCurrentPlanName } from "./current-plan-names.ts";
import { getAppStoreSourceUrl, isObservationId } from "./price-records.ts";
import type { CanvasLocale } from "./canvas-ui-copy.ts";
import { convertLocalToUsd, type HubRate } from "./price-fx.ts";
export type { HubRate } from "./price-fx.ts";

export const priorityCountries = [
  { slug: "turkey", code: "TR", zh: "土耳其", en: "Turkey" },
  { slug: "india", code: "IN", zh: "印度", en: "India" },
  { slug: "philippines", code: "PH", zh: "菲律宾", en: "Philippines" },
  { slug: "japan", code: "JP", zh: "日本", en: "Japan" },
] as const;
export type HubLocale = CanvasLocale;
export { PRICE_MAX_AGE_MS };
export function getPriorityCountry(slug: string) { return priorityCountries.find(country => country.slug === slug); }
export type CountryHubPrice = {
  productSlug: string; productName: string; category: "ai" | "streaming";
  planSlug: string; planName: string; countryCode: string; amount: number; currency: string;
  platform: string; billingCycle: string; priceType: string; quality: string; confidence: number;
  checkedAt: string | null; sourceUrl: string | null; observationId: string | null;
};
export function getVerifiedPriceRows(prices: CountryHubPrice[], rates: Record<string, HubRate>, now = new Date()) {
  const maxAge = publicPriceMaxAge("");
  const valid = prices.filter(price => price.platform === "ios" && price.billingCycle === "monthly"
    && !comparisonHold(price.productSlug, price.planSlug, price.platform, price.countryCode, price.billingCycle)
    && price.priceType === "list_price" && price.quality === "verified" && price.confidence >= 80
    && Number.isFinite(price.amount) && price.amount > 0 && /^[A-Z]{3}$/.test(price.currency)
    && Boolean(price.checkedAt) && now.getTime() - Date.parse(price.checkedAt!) >= 0
    && now.getTime() - Date.parse(price.checkedAt!) <= maxAge
    && Boolean(getAppStoreSourceUrl(price.sourceUrl, price.countryCode)));
  const convert = (price: CountryHubPrice) => convertLocalToUsd(price.amount, price.currency, rates, now);
  // JSON tuple keys avoid delimiter collisions. Keep the first valid US row,
  // exactly like the previous Array.find, even when duplicate baselines exist.
  const identity = (price: CountryHubPrice) => JSON.stringify([
    price.productSlug, price.planSlug, price.platform, price.billingCycle,
  ]);
  const usByPlan = new Map<string, CountryHubPrice>();
  for (const price of valid) {
    if (price.countryCode !== "US") continue;
    const key = identity(price);
    if (!usByPlan.has(key)) usByPlan.set(key, price);
  }
  return valid.map(price => {
    const converted = convert(price);
    const us = usByPlan.get(identity(price));
    const reference = us ? convert(us) : null;
    return { ...price, planName: getCurrentPlanName(price.productSlug, price.planSlug, price.planName), sourceUrl: getAppStoreSourceUrl(price.sourceUrl, price.countryCode)!,
      observationId: price.observationId && isObservationId(price.observationId) ? price.observationId : null,
      usd: converted?.usd ?? null, fxDate: converted?.fxDate ?? null,
      usPrice: reference?.usd ?? null,
      difference: converted && reference ? (Math.round((converted.usd / reference.usd - 1) * 100) || 0) : null };
  }).sort((a, b) => (a.difference ?? Infinity) - (b.difference ?? Infinity) || a.productName.localeCompare(b.productName) || a.planName.localeCompare(b.planName));
}

export function getCountryHubRows(prices: CountryHubPrice[], countryCode: string, rates: Record<string, HubRate>, now = new Date()) {
  return getVerifiedPriceRows(prices, rates, now).filter(price => price.countryCode === countryCode);
}

// A missing/stale FX quote does not remove the local price from country pages.
// Homepage statistics must use only this derived, convertible-price collection.
export function getComparablePriceRows(prices: CountryHubPrice[], rates: Record<string, HubRate>, now = new Date()) {
  return getVerifiedPriceRows(prices, rates, now).filter(
    (price): price is typeof price & { usd: number } => price.usd !== null && Number.isFinite(price.usd) && price.usd > 0,
  );
}
