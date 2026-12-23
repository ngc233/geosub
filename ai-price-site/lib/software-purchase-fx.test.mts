import assert from "node:assert/strict";
import test from "node:test";
import { resolvePurchaseRates } from "./software-purchase-fx.ts";
import { planFxRows } from "./plan-canvas.ts";
import type { ProductPlan } from "./public-pricing-model.ts";
import type { HubRate } from "./price-fx.ts";

const clock = () => new Date("2026-12-23T01:27:49Z");
const rate = (age: number): HubRate => ({
  source: "fixture", rateDate: "2026-12-22", isFallback: false, rate: 10,
  fetchedAt: new Date(+clock() - age * 3_600_000).toISOString(),
});
const regions = ["USD", "HKD", "EUR", "EUR"].map((currencyCode, i) => ({
  currencyCode, code: ["US", "HK", "DE", "IT"][i], country: String(i),
  localPriceValue: i ? 30 : 3, priceUsd: 0, rank: i, localPrice: "fixture", tax: "",
}));
const plan: ProductPlan = { name: "fixture", slug: "shadowrocket-one-time", billing: "one_time", regions };

test("an 18h quote is valid and a display-only CNY gap causes no DB recheck", async () => {
  const cached = { HKD: rate(18), EUR: rate(1) };
  const result = await resolvePurchaseRates(regions, cached, async () => assert.fail(), clock);
  assert.equal(result.rates, cached);
  assert.equal(planFxRows(plan, result.rates, result.now).pending.length, 0);
});

test("first request repairs missing and expired currencies once, without mutating the shared cache", async () => {
  const cached = { EUR: rate(24), CNY: rate(1) };
  const calls: string[][] = [];
  const result = await resolvePurchaseRates(regions, cached, async codes => {
    calls.push(codes);
    return { HKD: rate(1), EUR: rate(1) };
  }, clock);
  assert.deepEqual(calls, [["EUR", "HKD"]]);
  assert.equal(result.rates.CNY, cached.CNY);
  assert.equal(planFxRows(plan, cached, clock()).pending.length, 3);
  assert.deepEqual(planFxRows(plan, result.rates, result.now).comparable.regions.map(r => r.priceUsd), [3, 3, 3, 3]);
});

test("missing, fallback, future and stale quotes fail closed on empty or partial DB results", async () => {
  for (const invalid of [rate(-1), rate(18.001), { ...rate(1), isFallback: true },
    { ...rate(1), isStale: true }, { ...rate(1), source: null }, { ...rate(1), rate: 0 }]) {
    let calls = 0;
    const result = await resolvePurchaseRates(regions, { HKD: rate(2), EUR: invalid }, async codes => {
      assert.deepEqual(codes, ["EUR", "HKD"]);
      calls++;
      return {};
    }, clock);
    assert.equal(calls, 1);
    assert.deepEqual(planFxRows(plan, result.rates, result.now).pending.map(r => r.code), ["DE", "IT"]);
  }
  const result = await resolvePurchaseRates(regions, {}, async () => ({ EUR: rate(1) }), clock);
  assert.deepEqual(planFxRows(plan, result.rates, result.now).pending.map(r => r.code), ["HK"]);
});

test("a rate crossing the boundary during a DB read is never counted", async () => {
  let tick = 0;
  const result = await resolvePurchaseRates(regions, { HKD: rate(18) }, async () => ({ EUR: rate(1) }),
    () => new Date(+clock() + tick++));
  assert.deepEqual(planFxRows(plan, result.rates, result.now).pending.map(r => r.code), ["HK"]);
});

test("one recovery read also covers a cached storefront expiring in flight", async () => {
  const cached = { HKD: { ...rate(18), fetchedAt: new Date(+clock() - 18 * 3_600_000 + 5).toISOString() },
    EUR: rate(20), CNY: rate(4) };
  const available: Record<string, HubRate> = { HKD: rate(1), EUR: rate(1) };
  const calls: string[][] = [];
  let tick = 0;
  const result = await resolvePurchaseRates(regions, cached, async codes => {
    calls.push(codes);
    return Object.fromEntries(codes.map(code => [code, available[code]]));
  }, () => new Date(+clock() + tick++ * 10));
  assert.deepEqual(planFxRows(plan, result.rates, result.now).pending, []);
  assert.deepEqual(calls, [["EUR", "HKD"]]);
  assert.equal(result.rates.HKD, available.HKD);
  assert.equal(result.rates.CNY, cached.CNY);
  assert.notEqual(cached.HKD, available.HKD);
});

test("recovery retains valid cache entries and rejects expired replacements", async () => {
  const cached = { HKD: rate(1), CNY: rate(1) };
  let tick = 0;
  const result = await resolvePurchaseRates(regions, cached, async () => ({
    HKD: { ...rate(3), rate: 100 }, EUR: rate(18),
  }), () => new Date(+clock() + tick++));
  assert.equal(result.rates.HKD, cached.HKD);
  assert.deepEqual(planFxRows(plan, result.rates, result.now).pending.map(row => row.code), ["DE", "IT"]);
});
