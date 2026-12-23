import { isFreshPriceRate, type HubRate } from "./price-fx.ts";
import type { RegionPrice } from "./public-pricing-model.ts";

type Rates = Record<string, HubRate>;

// Next can serve a previous snapshot to the request that triggers revalidation.
// Recheck only missing storefront quotes in one DB read, never a provider call.
// A display-only currency cannot block the USD comparison or trigger a retry.
export async function resolvePurchaseRates(
  regions: readonly Pick<RegionPrice, "currencyCode">[],
  cached: Rates,
  readFresh: (currencies: string[]) => Promise<Rates>,
  clock = () => new Date(),
) {
  const now = clock();
  const missing = new Set<string>();
  for (const { currencyCode: code } of regions) {
    if (code && code !== "USD" && !isFreshPriceRate(cached[code], now)) missing.add(code);
  }
  if (!missing.size) return { rates: cached, now };

  // The DB reader returns an empty map on failure. planFxRows checks the
  // merged snapshot again at response time, including quotes that just aged out.
  const fresh = await readFresh([...missing].sort());
  return { rates: { ...cached, ...fresh }, now: clock() };
}
