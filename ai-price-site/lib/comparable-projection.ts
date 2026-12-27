import { getComparablePriceRows, type CountryHubPrice, type HubRate } from "./country-hubs.ts";
import { publicPriceMaxAge } from "./current-price-eligibility.ts";
import { RATE_MAX_AGE_MS } from "./price-fx.ts";

// A single immutable calculation, never a substitute for reading the tagged
// source. Exact content comparison also covers same-timestamp corrections.
export function createComparableProjection() {
  let last: { key: string; from: number; until: number; rows: ReturnType<typeof getComparablePriceRows> } | undefined;
  return (prices: CountryHubPrice[], rates: Record<string, HubRate>, now = new Date()) => {
    const time = now.getTime();
    const maxAge = publicPriceMaxAge("");
    const key = JSON.stringify([prices, rates, maxAge]);
    if (last && time >= last.from && time < last.until && key === last.key) return last.rows;

    // Valid through the final millisecond. Future timestamps can become
    // eligible even when the underlying snapshot has not changed.
    let until = Infinity;
    function boundary(value: string | null, duration: number) {
      if (!value) return;
      const start = Date.parse(value);
      const next = start > time ? start : start + duration + 1;
      if (next > time) until = Math.min(until, next);
    }
    for (const price of prices) boundary(price.checkedAt, maxAge);
    for (const rate of Object.values(rates)) boundary(rate.fetchedAt, RATE_MAX_AGE_MS);
    const rows = getComparablePriceRows(prices, rates, now);
    for (const row of rows) Object.freeze(row);
    Object.freeze(rows);
    last = { key, from: time, until, rows };
    return rows;
  };
}
