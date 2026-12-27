import assert from "node:assert/strict";
import test from "node:test";
import { buildPricingReportDataset } from "./pricing-report.ts";
import type { RegionPrice } from "./public-pricing-model.ts";

const product = {
  slug: "chatgpt",
  category: "ai" as const,
  name: "ChatGPT",
  brand: "OpenAI",
  description: "Test",
  defaultPlan: "plus",
  updatedAt: "2026-08-23",
  plans: [{
    slug: "plus",
    name: "Plus",
    billing: "monthly" as const,
    regions: [
      { rank: 1, billingPlatform: "ios", priceType: "list_price", country: "United States", code: "US", priceUsd: 20, localPrice: "$20", localPriceValue: 20, currencyCode: "USD", tax: "Tax varies", lastCheckedAt: "2026-08-23", sourceName: "OpenAI", sourceUrl: "https://openai.com/chatgpt/pricing/", dataQuality: "verified" as const },
      { rank: 2, billingPlatform: "ios", priceType: "list_price", country: "Japan", code: "JP", priceUsd: 18, localPrice: "JPY 3000", localPriceValue: 3000, currencyCode: "JPY", tax: "Tax included", lastCheckedAt: "2026-08-22", fxRateDate: "2026-08-22", sourceName: "App Store", sourceUrl: "https://apps.apple.com/jp/app/id1", dataQuality: "verified" as const },
    ],
  }],
};

const jpy = {
  baseCurrency: "USD", quoteCurrency: "JPY", rate: 151, source: "Test FX",
  rateDate: "2026-08-23", fetchedAt: "2026-08-23T09:00:00Z", isFallback: false,
};

test("pricing report recalculates order, US differences and provenance from one unrounded snapshot", () => {
  const generatedAt = new Date("2026-08-23T10:00:00Z");
  const exchangeRates = { JPY: jpy };
  const first = buildPricingReportDataset({ product, exchangeRates, generatedAt });
  const second = buildPricingReportDataset({ product, exchangeRates, generatedAt });
  assert.equal(first.snapshotId, second.snapshotId);
  const [jp, us] = first.rows;
  assert.equal(jp.regionCode, "JP");
  assert.equal(jp.usdEquivalent, 3000 / 151);
  assert.equal(jp.differenceVsUsPercent, ((3000 / 151 - 20) / 20) * 100);
  assert.equal(jp.exchangeRateDate, jpy.rateDate);
  assert.equal(us.exchangeRateDate, null);
  assert.equal(first.exchangeRateUpdatedAt, jpy.rateDate);
  assert.deepEqual(first.exchangeRateSources, [{ name: jpy.source, date: jpy.rateDate }]);
  assert.equal(us.sourceStatus, "official");
  assert.equal(first.canonicalReportUrl, "https://geosub.org/reports/en/chatgpt-global-pricing.pdf");
  assert.match(first.citation, /GeoSub\. ChatGPT Global Pricing Report/);
  const refreshed = buildPricingReportDataset({ product, exchangeRates: { JPY: { ...jpy, rate: 149 } }, generatedAt });
  assert.equal(refreshed.rows[0].regionCode, "US");
  assert.equal(refreshed.rows[1].usdEquivalent, 3000 / 149);
  assert.notEqual(refreshed.snapshotId, first.snapshotId);
});

test("reports keep local prices and withhold conversions, differences and unused FX dates after 18 hours", () => {
  const generatedAt = new Date("2026-08-24T03:00:00Z");
  const valid = buildPricingReportDataset({ product, exchangeRates: { JPY: jpy }, generatedAt });
  assert.equal(valid.rows[0].usdEquivalent, 3000 / 151);
  const snapshots: Array<Record<string, typeof jpy>> = [
    {}, { JPY: { ...jpy, isFallback: true } }, { JPY: { ...jpy, fetchedAt: "2026-08-23T08:00:00Z" } },
  ];
  for (const exchangeRates of snapshots) {
    const unavailable = buildPricingReportDataset({ product, exchangeRates, generatedAt });
    const [us, jp] = unavailable.rows;
    assert.equal(us.usdEquivalent, 20);
    assert.equal(jp.localCurrency, "JPY");
    assert.equal(jp.localPrice, 3000);
    assert.equal(jp.usdEquivalent, null);
    assert.equal(jp.differenceVsUsPercent, null);
    assert.equal(jp.exchangeRateDate, null);
    assert.equal(unavailable.exchangeRateUpdatedAt, null);
    assert.deepEqual(unavailable.exchangeRateSources, []);
    assert.notEqual(unavailable.snapshotId, valid.snapshotId);
  }
});

test("localized reports share the same canonical price snapshot", () => {
  const generatedAt = new Date("2026-08-23T10:00:00Z");
  const english = buildPricingReportDataset({ product, exchangeRates: {}, generatedAt, locale: "en" });
  const chineseProduct = structuredClone(product);
  chineseProduct.plans[0].regions[0].country = "美国";
  chineseProduct.plans[0].regions[1].country = "日本";
  const chinese = buildPricingReportDataset({ product: chineseProduct, exchangeRates: {}, generatedAt, locale: "zh" });
  assert.equal(chinese.snapshotId, english.snapshotId);
  assert.equal(chinese.datasetVersion, english.datasetVersion);
  assert.match(chinese.reportTitle, /全球价格报告/);
  assert.equal(chinese.canonicalReportUrl, "https://geosub.org/reports/zh/chatgpt-global-pricing.pdf");
});

test("only changes to the local price affect the report, not the legacy stored USD amount", () => {
  const generatedAt = new Date("2026-08-23T10:00:00Z");
  const first = buildPricingReportDataset({ product, exchangeRates: {}, generatedAt });
  const changed = structuredClone(product);
  changed.plans[0].regions[1].priceUsd = 19;
  assert.equal(first.snapshotId, buildPricingReportDataset({ product: changed, exchangeRates: {}, generatedAt }).snapshotId);
  changed.plans[0].regions[1].localPriceValue = 3200;
  const second = buildPricingReportDataset({ product: changed, exchangeRates: {}, generatedAt });
  assert.notEqual(first.snapshotId, second.snapshotId);
});

test("reports use one default platform per plan, including its US price and sources", () => {
  const row = (code: string, billingPlatform: string, priceUsd: number): RegionPrice => ({
    rank: 1, code, country: code, billingPlatform, priceUsd, priceType: "list_price", dataQuality: "verified",
    localPrice: `$${priceUsd}`, localPriceValue: priceUsd, currencyCode: "USD", sourceName: billingPlatform, tax: "Unknown",
  });
  const ios = Array.from({ length: 39 }, (_, i) => row(i === 0 ? "US" : i === 1 ? "JP" : `I${i}`, "ios", 20));
  const web = Array.from({ length: 10 }, (_, i) => row(i === 0 ? "US" : `W${i}`, "web", 1));
  web[1].currencyCode = "CAD";
  const report = () => buildPricingReportDataset({
    product: { ...product, plans: [{ ...product.plans[0], regions: [...web, ...ios] }] },
    generatedAt: new Date("2026-08-23T10:00:00Z"),
    exchangeRates: {
      CAD: { baseCurrency: "USD", quoteCurrency: "CAD", rate: 1, source: "Web only",
        rateDate: "2026-08-23", fetchedAt: "2026-08-23T10:00:00Z", isFallback: false },
    },
  });
  const uniform = report();
  assert.equal(uniform.rows.length, 39);
  assert.ok(uniform.rows.every(r => r.billingPlatform === "ios" && r.usdEquivalent === 20 && r.differenceVsUsPercent === 0));
  assert.deepEqual(uniform.pricingSources.map(s => s.name), ["ios"]);
  assert.deepEqual(uniform.exchangeRateSources, []);
  assert.equal(uniform.exchangeRateUpdatedAt, null);

  ios[1] = row("JP", "ios", 10);
  const cheaper = report();
  assert.equal(cheaper.rows.find(r => r.regionCode === "JP")?.differenceVsUsPercent, -50);
  ios[0].dataQuality = "pending_review";
  ios[1].dataQuality = "stale";
  const noUs = report();
  assert.equal(noUs.rows.length, 37);
  assert.ok(noUs.rows.every(r => r.usdEquivalent === 20 && r.differenceVsUsPercent === null));
});

test("the platform is part of the pricing snapshot even when amounts and sources match", () => {
  const webProduct = structuredClone(product);
  for (const region of webProduct.plans[0].regions) region.billingPlatform = "web";
  const web = buildPricingReportDataset({ product: webProduct, exchangeRates: {} });
  assert.equal(web.rows[0].billingPlatform, "web");
  assert.notEqual(web.snapshotId, buildPricingReportDataset({ product, exchangeRates: {} }).snapshotId);
});

test("report dates, stale rows and attribution count actual conversions without changing snapshot fields", () => {
  const generatedAt = new Date("2026-08-23T10:00:00Z");
  const plan = product.plans[0];
  const row = (code: string, currencyCode: string, lastCheckedAt?: string) =>
    ({ ...plan.regions[1], code, currencyCode, lastCheckedAt });
  const regions = [row("US","USD","2026-08-23"), row("JP","JPY","2026-08-08"),
    row("GB","GBP","2026-08-09"), row("DE","EUR","2026-08-22"), row("CA","CAD")];
  const exchangeRates = { JPY: jpy, GBP: {...jpy,quoteCurrency:"GBP"},
    EUR: {...jpy,quoteCurrency:"EUR",source:"Second",rateDate:"2026-08-22"} };
  const report = buildPricingReportDataset({ product:{...product,plans:[{...plan,regions}]}, exchangeRates, generatedAt });
  const f = report.freshness;
  assert.equal(f.earliest, "2026-08-08");
  assert.equal(f.latest, "2026-08-23");
  assert.equal(f.missing, 1);
  assert.equal(f.stale, 1);
  assert.equal(f.usd, 1);
  assert.equal(f.noRate, 1);
  assert.deepEqual(f.rates, [{name:"Second",date:"2026-08-22",count:1},{name:"Test FX",date:"2026-08-23",count:2}]);
  const later = buildPricingReportDataset({ product:{...product,plans:[{...plan,regions}]}, exchangeRates, generatedAt:new Date("2026-08-24T00:00:00Z") });
  assert.equal(later.freshness.stale, 2);
  assert.equal(later.snapshotId, report.snapshotId);
  assert.equal(later.datasetVersion, report.datasetVersion);
});

test("USD-only rows without dates require neither exchange rates nor a fabricated verification date", () => {
  const plan = product.plans[0];
  const data = buildPricingReportDataset({product:{...product,plans:[{...plan,regions:[
    {...plan.regions[0],lastCheckedAt:undefined}]}]},exchangeRates:{JPY:jpy}});
  assert.equal(data.freshness.earliest,null);
  assert.equal(data.freshness.latest,null);
  assert.equal(data.freshness.missing,1);
  assert.equal(data.freshness.stale,0);
  assert.equal(data.freshness.usd,1);
  assert.equal(data.freshness.noRate,0);
  assert.deepEqual(data.freshness.rates,[]);
});

test("a provider with more than one rate date is counted separately for each day", () => {
  const plan = product.plans[0];
  const rows = [plan.regions[1], {...plan.regions[1], code:"KR", currencyCode:"KRW"}];
  const data = buildPricingReportDataset({
    product:{...product,plans:[{...plan,regions:rows}]}, generatedAt:new Date("2026-08-23T10:00:00Z"),
    exchangeRates:{JPY:jpy, KRW:{...jpy,quoteCurrency:"KRW",rateDate:"2026-08-22"}},
  });
  assert.deepEqual(data.freshness.rates.map(({date,count}) => [date,count]), [["2026-08-22",1],["2026-08-23",1]]);
});
