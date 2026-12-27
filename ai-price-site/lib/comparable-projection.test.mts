import assert from "node:assert/strict";
import test from "node:test";
import { createComparableProjection } from "./comparable-projection.ts";
import { getComparablePriceRows } from "./country-hubs.ts";
import { scaleNow, makeVerifiedPriceScale } from "./test-fixtures/verified-price-scale.ts";

test("reuse only unchanged verified content, including same-time price, FX and evidence corrections", () => {
  const { prices, rates } = makeVerifiedPriceScale(78);
  const read = createComparableProjection();
  const first = read(prices, rates, scaleNow);
  assert.equal(read(structuredClone(prices), structuredClone(rates), scaleNow), first);
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first[0]));
  for (const change of [
    () => { prices[0].amount += 1; },
    () => { rates.PHP.rate *= 2; },
    () => { prices[0].sourceUrl = "https://example.org"; },
    () => { prices[1].confidence = 79; },
    () => { prices.splice(38, 1); },
  ]) {
    change();
    assert.deepEqual(read(prices, rates, scaleNow), getComparablePriceRows(prices, rates, scaleNow));
  }
});

test("freshness changes on exact millisecond, including future dates and clock rollback", () => {
  const { prices, rates } = makeVerifiedPriceScale(39);
  const read = createComparableProjection();
  const start = scaleNow.getTime();
  for (const p of prices) p.checkedAt = scaleNow.toISOString();
  for (const r of Object.values(rates)) r.fetchedAt = scaleNow.toISOString();
  const hour = 3_600_000;
  for (const offset of [-1, 0, 18*hour, 18*hour+1, 336*hour, 336*hour+1, 0]) {
    const now = new Date(start + offset);
    assert.deepEqual(read(prices, rates, now), getComparablePriceRows(prices, rates, now));
  }
});
