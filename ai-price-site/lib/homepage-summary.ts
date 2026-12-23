import { isFreshPriceRate } from "./price-fx.ts";
import { getPlanTabLabel } from "./pricing-labels.ts";
import { getCanvasPlanDisplayName } from "./homepage-display.ts";
import { priorityCountries, type getComparablePriceRows, type HubRate } from "./country-hubs.ts";
import type { getHomepageRepresentatives } from "./homepage-representatives.ts";
import type { CanvasLocale } from "./canvas-ui-copy.ts";

type Rows = ReturnType<typeof getComparablePriceRows>;
type Representatives = ReturnType<typeof getHomepageRepresentatives>["representatives"];
export function homepageStatistics(rows: Rows) {
  if (!rows.length) return null;
  const products = new Set<string>();
  const regions = new Set<string>();
  let latest = -Infinity;
  let updatedAt: string | null = null;
  for (const row of rows) {
    products.add(row.productSlug);
    regions.add(row.countryCode);
    if (!row.checkedAt) continue;
    const time = Date.parse(row.checkedAt);
    if (time > latest) {
      latest = time;
      updatedAt = row.checkedAt;
    }
  }
  return { products: products.size, regions: regions.size, prices: rows.length, updatedAt };
}
export function homepageProducts(representatives: Representatives, locale: CanvasLocale = "zh") {
  return representatives.map(rep => {
    const first = rep.prices[0];
    const prices = rep.prices.map(row => ({ code: row.countryCode, usd: row.usd }));
    const lowest = prices.reduce((a,b) => a.usd <= b.usd ? a : b);
    const displayName = getCanvasPlanDisplayName(first.productName, first.planName, locale);
    return { slug: rep.productSlug, name: first.productName, plan: getPlanTabLabel(first.productName, displayName),
      planDisplayName: displayName, category: first.category,
      href: `/${locale}/${first.category === "ai" ? "ai-pricing" : "streaming-pricing"}/${rep.productSlug}/${rep.planSlug}/`,
      productHref: `/${locale}/${first.category === "ai" ? "ai-pricing" : "streaming-pricing"}/${rep.productSlug}/`,
      usPrice: rep.usPrice, prices, lowest, saving: (rep.usPrice-lowest.usd)/rep.usPrice };
  });
}
export type HomepageRepresentative = ReturnType<typeof homepageProducts>[number];
/** D8: each product/plan/platform/cycle has one vote, including negative savings.
 * Minimum five comparable plans. No rounded `difference`, no US-as-country row. */
export function homepageCountries(rows: Rows, locale: CanvasLocale = "zh") {
  const countries = new Map<string,Map<string,number>>();
  for (const row of rows) {
    if (row.countryCode === "US" || !row.usPrice || !Number.isFinite(row.usPrice) || row.usPrice <= 0) continue;
    const plans = countries.get(row.countryCode) ?? new Map<string,number>();
    const key = JSON.stringify([row.productSlug,row.planSlug,row.platform,row.billingCycle]);
    if (!plans.has(key)) plans.set(key,1-row.usd/row.usPrice);
    countries.set(row.countryCode,plans);
  }
  return [...countries].flatMap(([code,plans]) => {
    if (plans.size < 5) return [];
    const values = [...plans.values()].sort((a,b)=>a-b), middle = Math.floor(values.length/2);
    const median = values.length%2 ? values[middle] : (values[middle-1]+values[middle])/2;
    const country = priorityCountries.find(item=>item.code===code);
    return [{ code, median, count: values.length, cheaper: values.filter(value=>value>0).length,
      href: country ? `/${locale}/countries/${country.slug}` : null }];
  }).sort((a,b)=>b.median-a.median || a.code.localeCompare(b.code));
}
export function homepageDisplayRates(rates: Record<string,HubRate>, now = new Date()) {
  const display: Record<string, number> = { USD: 1 };
  for (const [code, rate] of Object.entries(rates)) {
    if (code !== "USD" && isFreshPriceRate(rate, now)) display[code] = rate.rate;
  }
  return display;
}

/** Keep failures observable without logging messages, SQL, prices or arbitrary error names. */
export function homepageDataFailure(error: unknown): null {
  console.error({ event: "homepage_data_read_failed", errorType: error instanceof Error ? "Error" : error === null ? "null" : typeof error });
  return null;
}
