import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { getPlanSpread, type DbPricingProduct } from "./db-pricing-types.ts";
import { getPricingPagePlan } from "./pricing-page-facts.ts";
import { buildPricingReportDataset } from "./pricing-report.ts";
import { comparablePlan, planDistribution, planSaving } from "./plan-canvas.ts";
import * as eligibility from "./current-price-eligibility.ts";
import * as currentNames from "./current-plan-names.ts";
import * as pricing from "./public-pricing-model.ts";
import type { RegionPrice, SubscriptionProduct } from "./public-pricing-model.ts";

// Exercise the compact card projection with the same observations as detail
// and export. Prisma returns uppercase enum names and a nested country.
async function listing(regions: RegionPrice[]) {
  const regionPrices = regions.map(r => ({
    country: { code: r.code }, priceUsd: r.priceUsd, localPrice: r.priceUsd, currency: "USD",
    billingPlatform: r.billingPlatform?.toUpperCase(), priceType: "LIST_PRICE",
    dataQuality: r.dataQuality?.toUpperCase(), confidenceScore: 95, lastCheckedAt: new Date(), updatedAt: new Date("2026-12-16"),
  }));
  const plan = { slug: "plus", name: "Plus", billingCycle: "MONTHLY", regionPrices };
  const product = { slug: "chatgpt", name: "ChatGPT", category: "AI", plans: [plan] };
  const dependencies: Record<string, unknown> = {
    "@prisma/client": { ProductCategory: { AI: "AI" } },
    "./prisma": { prisma: { product: { findMany: async () => [product] }, $queryRaw: async () => [] } },
    "./country-name": { getLocalizedCountryName: ({ code }: { code: string }) => code },
    "./tax-note-localization": { localizeTaxNote: () => "" },
    "./traditional-chinese": {},
    "./product-editorial-content": { getPlanEditorialIndexingStatus: () => "current" },
    "./public-pricing-model.ts": pricing,
    "./current-price-eligibility.ts": eligibility,
    "./current-plan-names.ts": currentNames,
  };
  const source = readFileSync(new URL("./db-ai-pricing.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const exports = {} as { getDbAiPricingProducts: (input: { compactForListing: boolean }) => Promise<DbPricingProduct[]> };
  vm.runInNewContext(code, { exports, Date, require: (name: string) => dependencies[name] });
  const [card] = await exports.getDbAiPricingProducts({ compactForListing: true });
  return card?.plans[0];
}

function quote(code: string, priceUsd: number, platform = "ios", quality: RegionPrice["dataQuality"] = "verified"): RegionPrice {
  return { code, priceUsd, country: code, billingPlatform: platform, priceType: "list_price",
    rank: 1, localPrice: String(priceUsd), localPriceValue: priceUsd, currencyCode: "USD", dataQuality: quality, tax: "Unknown" };
}

test("card, detail and report share one platform, eligible rows, and a US baseline", async () => {
  const web = Array.from({length: 10}, (_, n) => quote(n ? "W" + n : "US", 1, "web"));
  const ios = Array.from({length: 39}, (_, n) => quote(n ? "I" + n : "US", 20));
  const invalid = (["pending_review", "stale", "unknown", "estimated"] as const)
    .map((q, n) => quote("X" + n, 1, "ios", q));
  for (const amount of [20, 10]) {
    ios[1] = quote("JP", amount);
    const regions = [...invalid, ...web, ...ios].sort((a, b) => a.priceUsd - b.priceUsd);
    const product: SubscriptionProduct = { name: "ChatGPT", slug: "chatgpt", brand: "OpenAI", category: "ai",
      description: "", defaultPlan: "plus", updatedAt: "2026-12-16",
      plans: [{ slug: "plus", name: "Plus", billing: "monthly", regions }] };
    const card = await listing(regions);
    const view = getPricingPagePlan(product.plans[0], "/zh/ai-pricing/chatgpt/plus");
    const detail = planDistribution(comparablePlan(view, {}, new Date()));
    const { rows } = buildPricingReportDataset({ product, exchangeRates: {} });
    assert.equal(card.totalRegions, 39);
    assert.equal(detail.rows.length, 39);
    assert.equal(rows.length, 39);
    assert.deepEqual(view.regions.map(r => r.rank), Array.from({length: 39}, (_, n) => n + 1));
    assert.equal(card.regions[0].priceUsd, amount);
    assert.equal(detail.lowest.priceUsd, amount);
    assert(rows.every(r => r.usdEquivalent !== null));
    assert.equal(Math.min(...rows.map(r => r.usdEquivalent!)), amount);
    assert.equal(getPlanSpread(card), amount === 20 ? 0 : 100);
    const us = card.regions.find(r => r.code === "US")?.priceUsd;
    assert.equal(us, 20);
    assert.equal(detail.us?.priceUsd, 20);
    assert.equal(rows.find(r => r.regionCode === "US")?.usdEquivalent, 20);
    const saving = amount === 20 ? 0 : 0.5;
    assert.equal(planSaving(card.regions[0].priceUsd, us), saving);
    assert.equal(planSaving(detail.lowest.priceUsd, detail.us?.priceUsd), saving);
    assert.equal(rows.find(r => r.regionCode === "JP")?.differenceVsUsPercent, amount === 20 ? 0 : -50);
  }
});

test("reject ineligible records before choosing the platform and compacting", async () => {
  const invalid = [quote("JP", 1, "ios", "pending_review"), quote("US", 1, "ios", "stale")];
  assert.equal(await listing(invalid), undefined);
  const prices = [...invalid, quote("JP", 12, "web"), quote("US", 2, "android")];
  const card = await listing(prices);
  assert.equal(card.totalRegions, 1);
  assert.equal(card.regions[0].priceUsd, 12);
  assert.equal(card.regions.some(r => r.isReference), false);
  const selected = pricing.getDefaultPlanRegions({slug: "plus", name: "Plus", billing: "monthly", regions: prices});
  assert.deepEqual(selected, [prices[2]]);
});
