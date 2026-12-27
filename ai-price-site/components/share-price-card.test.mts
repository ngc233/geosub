import test from "node:test";
import assert from "node:assert/strict";
import { priceCard } from "./share-price-card.ts";
import { launchedSiteLocales } from "../lib/site-locale.ts";
import type { ProductPlan, RegionPrice } from "../lib/public-pricing-model.ts";

function row(code: string, priceUsd: number): RegionPrice {
  return { code, priceUsd, country: code, billingPlatform: "ios", dataQuality: "verified", rank: 1, localPrice: "", tax: "" };
}
function plan(...regions: RegionPrice[]): ProductPlan {
  return { slug: "go", name: "Go", billing: "monthly", regions,
    freshness: { sourceLabel: "Apple App Store", fxRateDate: "2026-12-21", trustStatus: "verified" } };
}
const card = (...regions: RegionPrice[]) => priceCard(plan(...regions), "Go", "zh", "2026-12-20");

test("verified scope, ordering, one label per endpoint and US discount", () => {
  const high = row("NO", 9.9), us = row("US", 8), low = row("ID", 4.07166);
  const result = card(high, { ...row("IN", 1), dataQuality: "estimated" }, us, low)!;
  assert.deepEqual(result.rows, [low, us, high]);
  assert.deepEqual(result.title, ["ID比美国", "便宜 49%"]);
  assert.match(result.view, /3 个地区/);
  assert.match(result.subtitle, /3 个地区 · Apple App Store/);
  assert.match(result.footer, /汇率 2026-12-21 · 校验 2026-12-20/);
  assert.deepEqual(card(high, us)!.points, [us, high]);
  assert.doesNotMatch(card(high, us)!.title.join(""), /便宜/);
  assert.deepEqual(card(us, low)!.points, [low, us]);
  assert.deepEqual(card(us)!.points, [us]);
  assert.equal(card(us, {...low, billingPlatform: "web"}), null);
  assert.equal(card({...low, dataQuality: "pending_review"}), null);
});

test("tied low prices, zero, rounding and missing US never fabricate a discount", () => {
  const low = row("ID", 4);
  assert.match(card(low, row("IN", 4), row("US", 8))!.title[0], /2 个地区并列最低/);
  for (const sample of [card(low), card(low, row("US", 0)), card(low, row("US", 4.001)),
    card(low, { ...row("US", 8), dataQuality: "stale" })]) {
    assert.doesNotMatch(sample!.title.join(""), /美国|%/);
  }
});

test("all locales preserve actual counts, source and the two dates", () => {
  for (const locale of launchedSiteLocales) {
    const result = priceCard(plan(row("ID", 4), row("US", 8)), "Go", locale, "2026-12-20")!;
    assert.match(result.title.join(""), /50/);
    assert.match(result.view, /2/);
    assert.match(result.view, /geosub\.org/);
    assert.match(result.footer, /Apple App Store.*2026-12-21.*2026-12-20/);
  }
});
