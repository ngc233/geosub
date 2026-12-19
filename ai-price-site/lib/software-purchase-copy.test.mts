import assert from "node:assert/strict";
import test from "node:test";
import { getSoftwarePurchaseCopy } from "./software-purchase-copy.ts";
import { paidApp, purchaseStorefronts } from "./software-purchase-scope.ts";
import type { ProductPlan, SubscriptionProduct } from "./public-pricing-model.ts";

const plan: ProductPlan = {
  slug: paidApp.plan,
  name: "Shadowrocket",
  billing: "one_time",
  regions: purchaseStorefronts(paidApp.slug, paidApp.plan).map((code, index) => ({
    code, rank: index + 1, country: code === "NZ" ? "New Zealand" : code,
    billingPlatform: "ios", dataQuality: "verified", tax: "Unknown",
    priceUsd: code === "NZ" ? 1.236 : 4,
    localPrice: "Fixture",
  })),
};
const product: SubscriptionProduct = {
  name: plan.name,
  category: "software",
  slug: paidApp.slug,
  brand: "Shadow Launch Technology Limited",
  description: "",
  defaultPlan: plan.slug,
  updatedAt: "2026-12-19",
  plans: [plan],
};

test("the bilingual overview and table use one 40-region snapshot and canonical app identity", () => {
  assert.equal(plan.regions.length, 40);
  for (const locale of ["zh", "en"] as const) {
    const input = { product, plan, locale, incomplete: false };
    const overview = getSoftwarePurchaseCopy({ ...input, detail: false });
    const table = getSoftwarePurchaseCopy({ ...input, detail: true });
    assert.notEqual(overview.title, table.title);
    assert.notEqual(overview.h1, table.h1);
    if (locale === "zh") {
      for (const text of [overview.title, overview.h1, overview.description, JSON.stringify(overview.faqs)]) {
        assert.match(text, /Shadowrocket.*小火箭/);
      }
    }
    assert.match(table.h1, /地区价格表|Price Table/);
    assert.match(JSON.stringify(table.faqs), /参考汇率|reference rates/);
    for (const copy of [overview, table]) {
      const prefix = `/${locale}/software-pricing/shadowrocket`;
      const url = new URL(String(copy.schema["@graph"][0].url));
      assert.equal(url.pathname, copy === table ? `${prefix}/${plan.slug}` : prefix);
      assert.equal(url.search, "");
      const serialized = JSON.stringify(copy);
      assert.match(serialized, /40/);
      assert.match(serialized, /New Zealand.*\$1\.24/);
      assert.match(copy.description, /Apple App Store.*id932747118/);
      assert.match(copy.description, /一次性购买.*客户端.*不收取月租|one-time.*client.*no recurring fee/i);
      const faqText = JSON.stringify(copy.faqs);
      assert.match(faqText, /2026-12-19.*404/);
      assert.match(faqText, /港区.*美区|Hong Kong.*US/);
      assert.match(faqText, /显示货币|display currency/);
      assert.equal(new Set(copy.faqs.map(({ q }) => q)).size, copy.faqs.length);
      assert.doesNotMatch(serialized, /月费|月付|订阅|节点|服务商|monthly|subscription|one_time|"@type":"(?:Product|Offer|AggregateOffer)"/i);
      const faqGraph = copy.schema["@graph"].find((entry) => entry["@type"] === "FAQPage");
      assert.deepEqual(faqGraph && "mainEntity" in faqGraph && faqGraph.mainEntity, copy.faqs.map(({ q, a }) => ({
        "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a },
      })));
    }
    const dataset = table.schema["@graph"][0];
    const page = overview.schema["@graph"][0];
    assert.deepEqual("spatialCoverage" in page && page.spatialCoverage,
      "spatialCoverage" in dataset && dataset.spatialCoverage);
    assert.deepEqual("spatialCoverage" in dataset && dataset.spatialCoverage, plan.regions.map((row) => ({
      "@type": "Place", name: row.country, identifier: row.code,
    })));
  }
});

test("a missing HK or US rate cannot leak a comparison, coverage or minimum from the original product", () => {
  for (const locale of ["zh", "en"] as const) {
    for (const detail of [true, false]) {
      for (const code of ["HK", "US", "none"]) {
        const regions = code === "none" ? [] : plan.regions.filter((row) => row.code !== code);
        const copy = getSoftwarePurchaseCopy({
          product, plan: { ...plan, regions }, locale, detail, incomplete: true,
        });
        const serialized = JSON.stringify(copy);
        assert.doesNotMatch(serialized, /\$1\.24|40 个地区|40 regions|40 App Store|价格最低|is lowest/);
        assert.match(serialized, /缺少可直接对照|lacks a comparable pair/);
        assert.match(serialized, /2026-12-19.*404/);
        if (detail && !regions.length) assert.equal(copy.schema["@graph"][0]["@type"], "WebPage");
        if (detail && code !== "none") assert.ok(!serialized.includes(`"identifier":"${code}"`));
      }
    }
  }
});
