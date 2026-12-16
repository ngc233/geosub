import assert from "node:assert/strict";
import test from "node:test";
import { getPricingMetadataExperiment } from "./pricing-metadata-experiments.ts";
import { getPricingPagePlan, getPricingChannelLabel } from "./pricing-page-facts.ts";
import { buildPricingStructuredData } from "./pricing-seo.ts";
import { getProductEditorialContent } from "./product-editorial-content.ts";
import { getPlanSearchIntentCopy } from "./plan-search-intent.ts";
import { formatUsd, getDefaultPlanRegions, getPlanStats, type RegionPrice } from "./public-pricing-model.ts";

function region(code: string, country: string, priceUsd: number, billingPlatform = "ios"): RegionPrice {
  return {
    code, country, priceUsd, billingPlatform, rank: 1, localPrice: formatUsd(priceUsd),
    priceType: "list_price", dataQuality: "verified", tax: "unknown",
  };
}

const plus = { slug: "plus", name: "Plus", billing: "monthly" as const };
const stats = getPlanStats({
  ...plus,
  regions: [region("ES", "西班牙", 16.8), region("IN", "印度", 23.9), region("US", "美国", 20)],
});

test("does not apply the interrupted English Pro experiment", () => {
  const experiment = getPricingMetadataExperiment({
    locale: "en",
    productSlug: "chatgpt",
    planSlug: "pro-5x",
    displayName: "ChatGPT Pro 5x",
    stats,
    regionCount: 39,
  });

  assert.equal(experiment, null);

  assert.equal(
    getPricingMetadataExperiment({
      locale: "zh",
      productSlug: "chatgpt",
      planSlug: "pro-5x",
      displayName: "ChatGPT Pro 5x",
      stats,
      regionCount: 39,
    }),
    null,
  );

  assert.equal(
    getPricingMetadataExperiment({
      locale: "en",
      productSlug: "chatgpt",
      planSlug: "plus",
      displayName: "ChatGPT Plus",
      stats,
      regionCount: 39,
    }),
    null,
  );
});

test("does not publish price claims when plan statistics are unavailable", () => {
  assert.equal(
    getPricingMetadataExperiment({
      locale: "en",
      productSlug: "chatgpt",
      planSlug: "pro-5x",
      displayName: "ChatGPT Pro 5x",
      stats: null,
      regionCount: 0,
    }),
    null,
  );
});

test("targets the Chinese ChatGPT Plus Bing experiment with live price facts", () => {
  const experiment = getPricingMetadataExperiment({
    locale: "zh",
    productSlug: "chatgpt",
    planSlug: "plus",
    displayName: "ChatGPT Plus",
    stats,
    regionCount: 40,
  });

  assert.equal(experiment?.id, "zh-chatgpt-plus-bing-2026-08-25");
  assert.equal(
    experiment?.title,
    `ChatGPT Plus 多少钱？40个地区价格对比（${new Date().getFullYear()}）`,
  );
  assert.match(experiment?.description || "", /最低约 US\$16\.80|最低约 \$16\.80/);
  assert.match(experiment?.description || "", /美国基准 \$20\.00/);
  assert.match(experiment?.heroDescription || "", /美国基准 \$20\.00/);
  assert.match(experiment?.heroDescription || "", /40 个已核验地区/);
  assert.ok(`${experiment?.title} - GeoSub`.length <= 60);
  assert.ok((experiment?.description.length || 0) <= 160);

  assert.equal(
    getPricingMetadataExperiment({
      locale: "zh",
      productSlug: "chatgpt",
      planSlug: "pro",
      displayName: "ChatGPT Pro",
      stats,
      regionCount: 40,
    }),
    null,
  );
});

test("uses the same default billing-platform scope as the visible price table", () => {
  const regions = getDefaultPlanRegions({
    ...plus,
    regions: [
      region("US", "美国", 1, "web"),
      region("GB", "英国", 1, "web"),
      region("US", "美国", 20),
      region("ES", "西班牙", 16.8),
    ],
  });

  assert.deepEqual(
    regions.map((region) => region.code),
    ["US", "ES"],
  );
});

test("Chinese Plus metadata, hero and JSON-LD never borrow a US baseline from the minimum or another platform", () => {
  const path = "/zh/ai-pricing/chatgpt/plus";
  const plan = getPricingPagePlan({
    ...plus,
    regions: [region("US", "美国", 1, "web"), region("JP", "日本", 10), region("KR", "韩国", 15)],
  }, path);
  const experiment = getPricingMetadataExperiment({
    locale: "zh", productSlug: "chatgpt", planSlug: plan.slug, displayName: "ChatGPT Plus",
    stats: getPlanStats(plan), regionCount: plan.regions.length,
  });
  assert.ok(experiment?.heroDescription);
  const schema = buildPricingStructuredData({
    locale: "zh", path, title: experiment.title, description: experiment.heroDescription, plan, faqs: [],
    product: {
      name: "ChatGPT", brand: "OpenAI", category: "ai", slug: "chatgpt",
      description: "", defaultPlan: plan.slug, plans: [plan], updatedAt: "2026-12-16",
    },
  });
  for (const value of [experiment.description, experiment.heroDescription, JSON.stringify(schema)]) {
    assert.match(value, /最低约 \$10\.00（日本）/);
    assert.doesNotMatch(value, /美国基准|\$1\.00/);
  }
  assert.deepEqual(schema["@graph"][0].spatialCoverage, [
    { "@type": "Place", name: "日本", identifier: "JP" },
    { "@type": "Place", name: "韩国", identifier: "KR" },
  ]);
});

test("regional Spotify tiers use Web price facts without a US comparison in search or JSON-LD", () => {
  for (const name of ["Standard", "Platinum"]) {
    const slug = name.toLowerCase();
    const path = `/zh/streaming-pricing/spotify/${slug}`;
    const plan = getPricingPagePlan({
      name, slug, billing: "monthly", regions: [region("IN", "印度", 10, "web")],
    }, path);
    const displayName = `Spotify ${name}`;
    const lowest = getPlanStats(plan).minRegion;
    const copy = getPlanSearchIntentCopy({
      locale: "zh", displayName, productName: "Spotify", regionCount: plan.regions.length,
      lowestCountry: lowest.country, lowestPrice: formatUsd(lowest.priceUsd),
      content: getProductEditorialContent("zh", "spotify", slug), platformLabel: getPricingChannelLabel(plan),
    });
    assert.ok(copy);
    const schema = buildPricingStructuredData({
      locale: "zh", path, title: displayName, description: copy.description, plan, faqs: copy.faqs,
      product: {
        name: "Spotify", brand: "Spotify", category: "streaming", slug: "spotify",
        description: "", defaultPlan: slug, plans: [plan], updatedAt: "2026-12-16",
      },
    });
    assert.match(copy.description, /最低约 \$10\.00（印度）/);
    assert.doesNotMatch(JSON.stringify(schema), /美国基准|App Store/);
  }
});
