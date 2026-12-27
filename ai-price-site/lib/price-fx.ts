export type HubRate = {
  rate: number;
  source: string | null;
  rateDate: string | null;
  fetchedAt: string | null;
  isFallback: boolean;
  isStale?: boolean;
  isExpired?: boolean;
};

// Recheck fetchedAt at read time. A quote can age out while cached.
export const RATE_MAX_AGE_MS = 18 * 3_600_000;
export function isFreshPriceRate(rate: HubRate | undefined, now: Date): rate is HubRate {
  if (!rate?.source || !rate.rateDate || !rate.fetchedAt || rate.isFallback || rate.isStale || rate.isExpired
    || !Number.isFinite(rate.rate) || rate.rate <= 0) return false;
  const age = now.getTime() - Date.parse(rate.fetchedAt);
  return age >= 0 && age <= RATE_MAX_AGE_MS;
}

// USD is the snapshot base. Keep full precision through conversion to the
// selected display currency; only the final display formatter rounds.
export function convertLocalToUsd(
  amount: number | undefined, currency: string | undefined, rates: Record<string, HubRate>, now: Date,
) {
  if (amount === undefined || !Number.isFinite(amount) || amount <= 0 || !currency) return null;
  if (currency === "USD") return { usd: amount, fxDate: null };
  const rate = rates[currency];
  if (!isFreshPriceRate(rate, now)) return null;
  const usd = amount / rate.rate;
  return Number.isFinite(usd) && usd > 0 ? { usd, fxDate: rate.rateDate } : null;
}

// Expired rates already contribute no conversion. Bound snapshots only by
// rates eligible at the same evaluation instant as the comparison.
export function conversionDeadline(rates: Record<string, HubRate>, now: Date): number {
  return Object.values(rates).reduce((until, rate) => isFreshPriceRate(rate, now)
    ? Math.min(until, Date.parse(rate.fetchedAt!) + RATE_MAX_AGE_MS) : until, Number.MAX_SAFE_INTEGER);
}
