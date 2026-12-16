import { getPlanFreshness, type ProductPlan, type RegionPrice } from "./public-pricing-model.ts";
import type { PlanAffordabilityRow } from "./affordability.ts";
import { convertLocalToUsd, type HubRate } from "./price-fx.ts";

export type PendingPrice = Omit<RegionPrice, "priceUsd"> & { priceUsd: null };

// Preserve all local prices. Only the comparable partition can enter numeric
// statistics, rankings, the share dialog or work-hour calculations.
export function planFxRows(plan: ProductPlan, rates: Record<string, HubRate>, now: Date) {
  const regions: RegionPrice[] = [];
  const pending: PendingPrice[] = [];
  for (const row of plan.regions) {
    const quote = convertLocalToUsd(row.localPriceValue, row.currencyCode, rates, now);
    if (quote) regions.push({ ...row, priceUsd: quote.usd, fxRateDate: quote.fxDate ?? undefined });
    else pending.push({ ...row, priceUsd: null, fxRateDate: undefined });
  }
  regions.sort((a, b) => a.priceUsd - b.priceUsd || a.code.localeCompare(b.code));
  regions.forEach((row, i) => { row.rank = i + 1; });
  pending.sort((a, b) => a.code.localeCompare(b.code));
  return { comparable: { ...plan, regions, freshness: getPlanFreshness(regions) }, pending };
}

export function comparablePlan(plan: ProductPlan, rates: Record<string, HubRate>, now: Date): ProductPlan {
  return planFxRows(plan, rates, now).comparable;
}

export function usesPlanCanvas(locale: string, canonicalPath: string) {
  const path = canonicalPath.split(/[?#]/)[0].replace(/\/+$/, "");
  if (
    locale === "zh" ||
    locale === "en" ||
    locale === "zh-tw" ||
    locale === "ja" ||
    locale === "ko" ||
    locale === "es"
  ) {
    return (
      path.startsWith(`/${locale}/`) &&
      /^\/(?:zh|en|zh-tw|ja|ko|es)\/(ai-pricing|streaming-pricing|software-pricing)\/[^/]+\/[^/]+$/.test(path)
    );
  }
  return false;
}

export function planKeycapPrice(defaultRegions: RegionPrice[]) {
  if (!defaultRegions.length) return { minUsd: null, hasDiscount: false };
  const minUsd = Math.min(...defaultRegions.map((region) => region.priceUsd));
  const usRegion = defaultRegions.find((region) => region.code.toUpperCase() === "US");
  return { minUsd, hasDiscount: Boolean(usRegion && minUsd < usRegion.priceUsd) };
}

export function planPriceTone(usd: number, usPrice?: number) {
  if (usPrice === undefined || usd === usPrice) return "baseline";
  return usd < usPrice ? "low" : "high";
}

export function planSaving(usd: number, usPrice?: number) {
  return usPrice !== undefined && usPrice > 0 ? 1 - usd / usPrice : null;
}

/** Input is the existing getPricingPagePlan result: never query, invent a US
 * reference, mix platforms, or round before counting/comparing. */
export function planDistribution(plan: ProductPlan) {
  const rows = [...plan.regions].sort((a, b) => a.priceUsd - b.priceUsd || a.code.localeCompare(b.code));
  const us = rows.find(row => row.code === "US");
  const middle = Math.floor(rows.length / 2);
  return { rows, lowest: rows[0], highest: rows.at(-1), us,
    visible: new Set(rows.map(row => row.code)).size >= 5,
    median: rows.length ? rows.length % 2 ? rows[middle].priceUsd : (rows[middle - 1].priceUsd + rows[middle].priceUsd) / 2 : null,
    cheaper: us ? rows.filter(row => row.priceUsd < us.priceUsd).length : null,
    multiple: rows[0]?.priceUsd > 0 ? rows.at(-1)!.priceUsd / rows[0].priceUsd : null };
}

/** Hit areas share a price interval. The chart still plots each exact price. */
export function groupPlanPricePoints(rows: RegionPrice[], max: number, slots: number) {
  const groups = new Map<number, RegionPrice[]>();
  for (const row of rows) {
    const slot = Math.min(slots - 1, Math.floor(row.priceUsd / max * slots));
    const group = groups.get(slot);
    if (group) group.push(row);
    else groups.set(slot, [row]);
  }
  return groups;
}

export function filterPlanRegions(rows: RegionPrice[], filter: string, query: string, usPrice?: number) {
  const term = query.trim().toLocaleLowerCase();
  return rows.filter(row => (!term || `${row.country} ${row.code}`.toLocaleLowerCase().includes(term))
    && (filter === "all" || usPrice !== undefined && (filter === "low" ? row.priceUsd < usPrice : row.priceUsd > usPrice)));
}

/** A missing target stops all comparisons. An unavailable source never
 * sorts by its stored price or gets ranked, even in descending order. */
export function planTable(plan: ProductPlan, pending: PendingPrice[], hasTarget: boolean,
  filter: string, query: string, order: "asc" | "desc") {
  const distribution = planDistribution(hasTarget ? plan : { ...plan, regions: [] });
  const activeFilter = distribution.us ? filter : "all";
  const valid = filterPlanRegions(distribution.rows, activeFilter, query, distribution.us?.priceUsd);
  const unavailable = hasTarget ? pending : [
    ...pending, ...plan.regions.map(row => ({ ...row, priceUsd: null, fxRateDate: undefined })),
  ].sort((a, b) => a.code.localeCompare(b.code));
  const term = query.trim().toLocaleLowerCase();
  const localOnly = activeFilter === "all"
    ? unavailable.filter(row => !term || `${row.country} ${row.code}`.toLocaleLowerCase().includes(term))
    : [];
  const sorted = [...(order === "asc" ? valid : valid.reverse()), ...localOnly];
  return { distribution, activeFilter, sorted };
}

/** D7: use the table's current nominal USD price, never the affordability
 * view's cached quote. PPP is not comparable to market-FX nominal prices. */
export function planWorkHours(plan: ProductPlan, incomes: PlanAffordabilityRow[]) {
  const counts: Record<string, number> = {};
  for (const row of incomes) counts[row.incomeMetricType ?? "UNKNOWN"] = (counts[row.incomeMetricType ?? "UNKNOWN"] ?? 0) + 1;
  const eligible = plan.billing === "monthly" ? plan.regions.flatMap(price => {
    const income = incomes.find(row => row.countryCode === price.code && ["GNI_ATLAS", "GDP_NOMINAL"].includes(row.incomeMetricType ?? "")
      && Number.isFinite(row.monthlyIncomeUsd) && row.monthlyIncomeUsd > 0 && row.incomeDataYear && row.incomeSource);
    return income ? [{ code: price.code, country: price.country, usd: price.priceUsd, hours: price.priceUsd / (income.monthlyIncomeUsd / 160),
      year: income.incomeDataYear!, source: income.incomeSource!, metric: income.incomeMetricType! }] : [];
  }) : [];
  const unique = [...new Map(eligible.map(row => [row.code, row])).values()];
  const sorted = unique.sort((a, b) => a.hours - b.hours || a.code.localeCompare(b.code));
  const preferred = new Set(["US", planDistribution(plan).lowest?.code]);
  const selected = [...sorted.filter(row => preferred.has(row.code)), ...sorted.filter(row => !preferred.has(row.code))].slice(0, 5)
    .sort((a, b) => a.hours - b.hours || a.code.localeCompare(b.code));
  return { counts, eligibleCount: sorted.length, rows: sorted.length >= 3 ? selected : [] };
}

/** Group attribution only; never alter the selected rows, years or amounts. */
export function planIncomeSources(rows: { source: string; country: string }[]) {
  const groups = new Map<string, string[]>();
  for (const row of rows) groups.set(row.source, [...(groups.get(row.source) ?? []), row.country]);
  return [...groups].map(([source, countries]) => ({ source, countries }));
}
