import { supportedDisplayCurrencies, type DisplayCurrency } from "./display-currency.ts";
import { isFreshPriceRate, type HubRate } from "./price-fx.ts";
import { comparablePlan } from "./plan-canvas.ts";
import { getPlanStats, type ProductPlan } from "./public-pricing-model.ts";

// The active table and sibling plan switcher share one snapshot. Sorting also
// keeps the persistent cache key independent of the old USD ranking.
export function getPlanExchangeCurrencies(plans: ProductPlan[]) {
  const currencies = new Set<string>(supportedDisplayCurrencies);
  for (const plan of plans) {
    for (const region of plan.regions) {
      const code = region.currencyCode?.trim().toUpperCase();
      if (code) currencies.add(code);
    }
  }
  return [...currencies].sort();
}

// These summaries claim a minimum across the entire published platform.
// A missing quote must not silently shrink that scope or unpublish local prices.
export function getPlanFxStats(
  plan: ProductPlan,
  target: DisplayCurrency,
  rates: Record<string, HubRate>,
  now: Date,
) {
  if (!plan.regions.length || (target !== "USD" && !isFreshPriceRate(rates[target], now))) return null;
  const priced = comparablePlan(plan, rates, now);
  return priced.regions.length === plan.regions.length ? getPlanStats(priced) : null;
}
