import { planSavingAmount } from "./purchase-comparison.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { usesPlanCanvas, planPriceTone, planDistribution, groupPlanPricePoints, planSaving, filterPlanRegions, planWorkHours, planIncomeSources } from "./plan-canvas.ts";
import type { ProductPlan } from "./public-pricing-model.ts";
import type { PlanAffordabilityRow } from "./affordability.ts";
// Synthetic unit-test prices/incomes, never production or canvas sample data.
const plan = (values: number[], codes = ["AA", "BB", "CC", "DD", "US", "FF"]): ProductPlan => ({ slug: "monthly", name: "Monthly", billing: "monthly",
  regions: values.map((usd, i) => ({ code: codes[i], country: codes[i], priceUsd: usd, localPrice: `${usd}`, tax: "unknown", rank: i + 1, billingPlatform: "ios" })) });
test("price tones require an actual difference from the US price", () => {
  assert.equal(planPriceTone(20), "baseline");
  assert.equal(planPriceTone(20, 20), "baseline");
  assert.equal(planPriceTone(19.99, 20), "low");
  assert.equal(planPriceTone(20.01, 20), "high");
});

test("usesPlanCanvas enables unified primary locales (/zh, /en, /zh-tw, /ja, /ko, /es) plan detail routes only", () => {
  for (const [locale, path] of [["tr", "/tr/ai-pricing/claude/pro"], ["fr", "/fr/streaming-pricing/netflix/standard"], ["ja", "/en/ai-pricing/claude/pro"], ["zh", "/zh/ai-pricing/claude"], ["en", "/en/ai-pricing/claude"], ["zh-tw", "/zh-tw/ai-pricing/claude"]]) assert.equal(usesPlanCanvas(locale, path), false);
  assert(usesPlanCanvas("zh", "/zh/ai-pricing/claude/pro"));assert(usesPlanCanvas("zh", "/zh/streaming-pricing/netflix/standard"));
  assert(usesPlanCanvas("zh", "/zh/ai-pricing/chatgpt/plus/?x=1"));
  for (const locale of ["zh", "en", "zh-tw", "ja", "ko", "es"]) {
    assert(usesPlanCanvas(locale, `/${locale}/ai-pricing/claude/pro`));
    assert(usesPlanCanvas(locale, `/${locale}/ai-pricing/chatgpt/plus`));
    assert(usesPlanCanvas(locale, `/${locale}/streaming-pricing/netflix/standard`));
  }
});
test("only monthly savings are annualized and missing baselines cannot produce savings", () => {
  assert.deepEqual(planSavingAmount("one_time", 2, 3), { label: "oneTimeSaved", usd: 1 });
  assert.deepEqual(planSavingAmount("monthly", 2, 3), { label: "annualSaved", usd: 12 });
  assert.deepEqual(planSavingAmount("yearly", 2, 3), { label: "periodSaved", usd: 1 });
  assert.equal(planSavingAmount("one_time", 2), null);
  assert.equal(planSavingAmount("one_time", undefined, 3), null);
  assert.equal(planSavingAmount("one_time", 3, 3), null);
});
test("distribution uses exact table values, even median and strict raw US comparison", () => {
  const input = plan([1, 2, 3, 9.999, 10, 12]), before = structuredClone(input), d = planDistribution(input);
  assert.equal(d.median, 6.4995);assert.equal(d.cheaper, 4);assert.equal(d.multiple, 12);assert.equal(d.visible, true);
  assert.equal(filterPlanRegions(d.rows, "low", "", d.us?.priceUsd).length, 4);
  assert.equal(filterPlanRegions(d.rows, "high", "ff", d.us?.priceUsd)[0].code, "FF");assert.deepEqual(input, before);
});
test("missing US never uses the minimum; fewer than five countries hides distribution", () => {
  const d = planDistribution(plan([2, 4, 6, 8]));assert.equal(d.visible, false);assert.equal(d.us, undefined);assert.equal(d.cheaper, null);
  assert.equal(planSaving(2), null);assert.deepEqual(filterPlanRegions(d.rows, "low", ""), []);
  assert.equal(planDistribution(plan([1, 2, 3, 4, 5], ["AA", "AA", "AA", "BB", "CC"])).visible, false);
  assert.equal(planDistribution(plan([])).median, null);
});
test("distribution hit areas group near and equal prices without dropping a region", () => {
  const { rows } = planDistribution(plan([1, 1, 2, 5, 5, 10]));
  const compact = groupPlanPricePoints(rows, 10, 5);
  assert.deepEqual([...compact].map(([slot, prices]) => [slot, prices.map(row => row.code)]),
    [[0, ["AA", "BB"]], [1, ["CC"]], [2, ["DD", "US"]], [4, ["FF"]]]);
  const narrow = groupPlanPricePoints(rows, 10, 1);
  assert.deepEqual(narrow.get(0), rows);
  assert.deepEqual([...compact.values()].flat(), rows);
});
test("D7 accepts only Atlas, uses current table USD and hides sparse/yearly data", () => {
  const p = plan([10, 20, 30, 40, 50]);
  const rows = p.regions.map((r, i) => ({ countryCode: r.code, monthlyIncomeUsd: 1600, priceUsd: 999,
    incomeMetricType: i === 0 ? "GNI_PPP" : i === 1 ? "GDP_NOMINAL" : "GNI_ATLAS", incomeSource: "Synthetic source", incomeDataYear: 2025 } as PlanAffordabilityRow));
  const result = planWorkHours(p, rows);
  assert.equal(result.counts.GNI_PPP, 1);
  assert.deepEqual(result.rows.map(r => [r.code, r.hours]), [["CC", 3], ["DD", 4], ["US", 5]]);
  for (const incomeMetricType of ["GDP_NOMINAL", "GNI_PPP", null]) {
    assert.equal(planWorkHours(p, rows.map(r => ({ ...r, incomeMetricType }))).eligibleCount, 0);
  }
  assert.equal(planWorkHours(p, rows.slice(0, 4)).rows.length, 0);
  assert.equal(planWorkHours({ ...p, billing: "yearly" }, rows).rows.length, 0);
  assert.equal(planWorkHours({ ...p, billing: "one_time" }, rows).rows.length, 0);
});

test("work hours keep the cheapest and US rows within the five-country limit", () => {
  const p = plan([10, 20, 30, 40, 100, 50]);
  const incomes = p.regions.map(({ code }) => ({
    countryCode: code, monthlyIncomeUsd: code === "AA" ? 10 : 1600,
    incomeMetricType: "GNI_ATLAS", incomeDataYear: 2025, incomeSource: "Synthetic",
  }));
  assert.deepEqual(planWorkHours(p, incomes).rows.map(r => r.code), ["BB", "CC", "DD", "US", "AA"]);
});

test("income source footnotes deduplicate shared attribution without losing regional provenance", () => {
  const rows = [{ source: "Synthetic A", country: "Japan", year: 2024 }, { source: "Synthetic B", country: "US", year: 2025 }, { source: "Synthetic A", country: "Canada", year: 2023 }], before = structuredClone(rows);
  assert.deepEqual(planIncomeSources(rows), [{ source: "Synthetic A", countries: ["Japan", "Canada"] }, { source: "Synthetic B", countries: ["US"] }]);
  assert.deepEqual(rows, before);assert.deepEqual(planIncomeSources([]), []);
});
