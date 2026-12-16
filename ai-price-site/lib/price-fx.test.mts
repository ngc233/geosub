import assert from "node:assert/strict";
import test from "node:test";
import { getCountryHubRows, type HubRate } from "./country-hubs.ts";
import { homepageDisplayRates } from "./homepage-summary.ts";
import { comparablePlan, planDistribution, planFxRows, planTable } from "./plan-canvas.ts";
import { formatPublicPrice } from "./public-price-format.ts";
import type { ProductPlan, RegionPrice } from "./public-pricing-model.ts";

const now = new Date("2026-12-16T12:00:00Z");
const ago = (hours: number) => new Date(+now - hours * 3_600_000).toISOString();
const rate = (value: number, hours = 1): HubRate => ({
  rate: value, fetchedAt: ago(hours), source: "fixture", rateDate: "2026-12-15", isFallback: false,
});
function region(code: string, currencyCode: string, localPriceValue: number, priceUsd: number): RegionPrice {
  return { code, country: code, currencyCode, localPriceValue, priceUsd, localPrice: currencyCode + " " + localPriceValue,
    tax: "", rank: 1, fxRateDate: "2026-12-01" };
}
const plan = (regions: RegionPrice[]): ProductPlan => ({ slug: "plus", name: "Plus", billing: "monthly", regions });
const us = region("US", "USD", 21, 1);
const jp = region("JP", "JPY", 3000, 20);

test("detail and country use original local amounts, never stored rounded USD, including the 18h boundary", () => {
  for (const [code, currency, amount, value] of [
    ["JP", "JPY", 3000, 151], ["TR", "TRY", 799, 34.91], ["NG", "NGN", 33000, 1599.91],
    ["BR", "BRL", 109.9, 5.4], ["IN", "INR", 1800, 88.9], ["KE", "KES", 2500, 129.5],
  ] as const) {
    for (const age of [1, 18, 19]) {
      const rates = { [currency]: rate(value, age), CNY: rate(7.2, 18) };
      const local = region(code, currency, amount, 19.87);
      const country = getCountryHubRows([{ countryCode: code, currency, amount, productSlug: "chatgpt",
        productName: "ChatGPT", category: "ai", planSlug: "plus", planName: "Plus", platform: "ios",
        billingCycle: "monthly", priceType: "list_price", quality: "verified", confidence: 90,
        sourceUrl: "https://apps.apple.com/" + code.toLowerCase() + "/app/id1", observationId: null,
        checkedAt: ago(1) }], code, rates, now)[0];
      const { comparable, pending } = planFxRows(plan([local, us]), rates, now);
      const detail = comparable.regions.find(row => row.code === code);
      assert.equal(detail?.priceUsd ?? null, country.usd);
      if (age > 18) {
        assert.equal(country.usd, null);
        assert.equal(pending[0].localPrice, local.localPrice);
        assert.equal(pending[0].priceUsd, null);
        assert.equal(pending[0].fxRateDate, undefined);
      } else {
        assert.equal(detail!.priceUsd, amount / value);
        assert.equal(detail!.fxRateDate, "2026-12-15");
        const displayed = formatPublicPrice(detail!.priceUsd * homepageDisplayRates(rates, now).CNY, "CNY");
        assert.equal(displayed, code === "JP" ? "¥143.05" : formatPublicPrice(amount / value * 7.2, "CNY"));
      }
    }
  }
});

test("invalid source and target, including cached stale snapshots, are ineligible without changing raw data", () => {
  const source = plan([jp, us]);
  const before = structuredClone(source);
  for (const override of [{ isFallback: true }, { isStale: true }, { isExpired: true },
    { fetchedAt: new Date(+now - 18 * 3_600_000 - 1).toISOString() }, { fetchedAt: ago(-1) },
    { fetchedAt: null }, { source: null }, { rateDate: null }, { rate: NaN }, { rate: 0 }, { rate: Infinity }]) {
    const invalid = { ...rate(151), ...override };
    const rates = { JPY: invalid, CNY: invalid };
    assert.deepEqual(homepageDisplayRates(rates, now), { USD: 1 });
    const d = planDistribution(comparablePlan(source, rates, now));
    assert.equal(d.rows.length, 1);
    assert.equal(d.us?.priceUsd, 21);
    assert.equal(d.lowest.code, "US");
  }
  assert.equal(comparablePlan(source, {}, now).regions.length, 1);
  assert.equal(comparablePlan(plan([{ ...jp, localPriceValue: undefined }]), { JPY: rate(151) }, now).regions.length, 0);
  assert.deepEqual(source, before);
});

test("changing target suppresses ranks, price filters and comparisons, never local rows", () => {
  const { comparable, pending } = planFxRows(plan([jp, us, region("TR", "TRY", 100, 0.01)]), { JPY: rate(151) }, now);
  const get = (available: boolean, filter: string, query = "") =>
    planTable(comparable, pending, available, filter, query, "desc");
  const partial = get(true, "all");
  assert.deepEqual(partial.sorted.map(row => row.code), ["US", "JP", "TR"]);
  assert.deepEqual(partial.distribution.rows.map(row => row.code), ["JP", "US"]);
  assert.deepEqual(get(true, "low").sorted.map(row => row.code), ["JP"]);
  assert.equal(get(true, "all", "tr").sorted[0].priceUsd, null);
  const suspended = get(false, "low");
  assert.equal(suspended.activeFilter, "all");
  assert.deepEqual(suspended.sorted.map(row => row.code), ["JP", "TR", "US"]);
  assert(suspended.sorted.every(row => row.priceUsd === null && row.localPrice));
  assert.equal(suspended.distribution.us, undefined);
  assert.equal(suspended.distribution.cheaper, null);
  assert.equal(suspended.distribution.rows.length, 0);
  assert.equal(get(true, "all").distribution.lowest.priceUsd, 3000 / 151);
});
