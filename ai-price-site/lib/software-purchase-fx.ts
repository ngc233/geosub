import { isFreshPriceRate, type HubRate } from "./price-fx.ts";
import type { RegionPrice } from "./public-pricing-model.ts";

type Rates = Record<string, HubRate>;

// Next can serve a previous snapshot to the request that triggers revalidation.
// A gap triggers one DB read, never a provider call.
// A display-only currency cannot block the USD comparison or trigger a retry.
export async function resolvePurchaseRates(
  regions: readonly Pick<RegionPrice, "currencyCode">[],
  cached: Rates,
  readFresh: (currencies: string[]) => Promise<Rates>,
  clock = () => new Date(),
) {
  const now = clock();
  const storefronts = new Set<string>();
  for (const { currencyCode: code } of regions) {
    if (code && code !== "USD") storefronts.add(code);
  }
  const codes = [...storefronts];
  if (codes.every(code => isFreshPriceRate(cached[code], now))) return { rates: cached, now };

  // Any other storefront can expire while awaiting the query. Only replace
  // gaps at completion and keep valid cached quotes stable across requests.
  const fresh = await readFresh(codes.sort());
  const completedAt = clock();
  const rates = { ...cached };
  for (const code of codes) {
    if (!isFreshPriceRate(cached[code], completedAt) && isFreshPriceRate(fresh[code], completedAt)) {
      rates[code] = fresh[code];
    }
  }
  return { rates, now: completedAt };
}
