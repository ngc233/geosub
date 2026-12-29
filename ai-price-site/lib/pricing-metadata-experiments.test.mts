import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getPricingMetadataExperiment } from "./pricing-metadata-experiments.ts";
import { getPlanFxStats } from "./pricing-detail-fx.ts";
import { getPlanDisplayName } from "./pricing-labels.ts";
import { activeSeoExperimentLocks, registeredSeoExperimentLocks } from "./seo-experiment-locks.ts";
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
      productSlug: "claude",
      planSlug: "pro",
      displayName: "Claude Pro",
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
      planSlug: "go",
      displayName: "ChatGPT Go",
      stats,
      regionCount: 40,
    }),
    null,
  );
});

const ctrPages = [
  ["en", "chatgpt", "plus", "ChatGPT Plus"],
  ["en", "grok", "super", "Grok SuperGrok"],
  ["zh", "chatgpt", "pro", "ChatGPT Pro 200"],
  ["zh", "gemini", "pro", "Google AI Pro"],
] as const;

const catalog = JSON.parse(readFileSync(
  new URL("../../geosub-backend/data/product-plan-specs.json", import.meta.url), "utf8",
));

for (const [locale, productSlug, planSlug, displayName] of ctrPages) {
  const path = `/${locale}/ai-pricing/${productSlug}/${planSlug}`;
  const english = locale === "en";
  const target = { locale, productSlug, planSlug, displayName };

  test(`${path} only overrides the registered monthly plan with complete price facts`, () => {
    const product = catalog[productSlug];
    const plan = product.plans.find((p: { slug: string }) => p.slug === planSlug);
    assert.equal(getPlanDisplayName(product.name, plan.name), displayName);
    assert.equal(plan.billing_cycle ?? "monthly", "monthly");
    const input = { ...target, stats, regionCount: 3 };
    assert.equal(getPricingMetadataExperiment({ ...input, stats: null }), null);
    assert.equal(getPricingMetadataExperiment({
      ...input, stats: { ...stats, usRegion: region("US", "US", 1, "web") },
    }), null);
    assert.equal(getPricingMetadataExperiment({ ...input, planSlug: planSlug + "-other" }), null);
    assert.equal(getPricingMetadataExperiment({ ...input, locale: "zh-tw" }), null);
  });

  for (const scenario of ["ios", "ios-without-us", "web"] as const) {
    test(`${path} shares ${scenario} prices, coverage and currency rounding across search, hero and Dataset`, () => {
      const web = scenario === "web";
      const hasUS = scenario !== "ios-without-us";
      const platform = web ? "web" : "ios";
      const country = english ? "Japan" : "日本";
      const plan = getPricingPagePlan({
        name: displayName, slug: planSlug, billing: "monthly",
        regions: [
          region("US", "US", 1, web ? "android" : "web"),
          { ...region("JP", country, 999, platform), localPriceValue: 3004, currencyCode: "JPY" },
          { ...region(hasUS ? "US" : "CA", hasUS ? "US" : "CA", 20, platform), localPriceValue: 20, currencyCode: "USD" },
        ],
      }, path);
      const now = new Date("2026-12-29T00:00:00Z");
      const rate = { rate: 160, rateDate: "2026-12-29", fetchedAt: now.toISOString(), source: "test", isFallback: false };
      const input = {
        ...target, stats: getPlanFxStats(plan, { JPY: rate }, now),
        regionCount: plan.regions.length,
      };
      assert.equal(getPricingMetadataExperiment({ ...input, stats: getPlanFxStats(plan, {}, now) }), null);
      const copy = getPricingMetadataExperiment(input);
      assert.ok(copy?.heroDescription);
      const lock = [...registeredSeoExperimentLocks, ...activeSeoExperimentLocks].find(l => l.canonicalPath === path);
      assert.equal(lock?.engine, english ? "google" : "bing");
      assert.equal(copy.id, lock?.experimentId);
      const year = new Date().getFullYear();
      assert.equal(copy.title, english
        ? `${displayName} Cheapest Country (${year}): From $18.78/mo`
        : `${displayName} 多少钱？2个地区价格对比（${year}）`);
      assert.ok(`${copy.title} - GeoSub`.length <= (english ? 65 : 60));
      assert.equal(copy.heroDescription, copy.description);
      const { description } = copy;
      assert.ok(description.length >= (english ? 140 : 90) && description.length <= (english ? 160 : 115));
      assert.ok(description.includes(country) && description.includes("$18.78"));
      assert.match(description, english ? /2 regions/ : /2 个地区/);
      assert.match(description, english ? /taxes, exchange rates and purchasing power/ : /本地货币.*税费.*汇率.*购买力/);
      assert.match(description, web ? /Web/ : /App Store/);
      assert.doesNotMatch(description, web ? /App Store|Google Play/ : /Web/);
      if (hasUS) assert.match(description, english ? /US.*\$20\.00/ : /美国基准.*\$20\.00/);
      else assert.doesNotMatch(description, /\bUS\b|美国|\$20\.00/);

      const [dataset] = buildPricingStructuredData({
        locale, path, title: displayName, description: copy.heroDescription, plan, faqs: [],
        product: {
          slug: productSlug, name: productSlug, brand: productSlug, category: "ai", description: "",
          defaultPlan: plan.slug, plans: [plan], updatedAt: "2026-12-29",
        },
      })["@graph"];
      assert.equal(dataset.description, description);
      assert.deepEqual(dataset.spatialCoverage, plan.regions.map(row => ({
        "@type": "Place", identifier: row.code, name: row.country,
      })));
      assert.match(JSON.stringify(dataset.variableMeasured), web ? /Web/ : /App Store/);
      assert.doesNotMatch(JSON.stringify(dataset), /\$1\.00|\$999\.00/);
    });
  }
}

test("one Web quote without a US baseline retains a full English summary", () => {
  const plan = getPricingPagePlan({
    ...plus, regions: [region("PE", "Peru", 8.78, "web"), region("US", "US", 1, "android")],
  }, "/en/ai-pricing/chatgpt/plus");
  const copy = getPricingMetadataExperiment({
    locale: "en", productSlug: "chatgpt", planSlug: "plus", displayName: "ChatGPT Plus",
    stats: getPlanStats(plan), regionCount: plan.regions.length,
  });
  assert.ok(copy && copy.description.length >= 140 && copy.description.length <= 160);
  assert.match(copy.description, /\$8\.78.*Peru.*Web.*1 region\b.*taxes.*exchange rates.*purchasing power/);
  assert.doesNotMatch(copy.description, /\bUS\b|\$1\.00|App Store/);
});

test("a long region name and a three-digit region count fit without cutting off price facts", () => {
  const country = "St. Vincent & the Grenadines";
  const copy = getPricingMetadataExperiment({
    locale: "en", productSlug: "grok", planSlug: "super", displayName: "Grok SuperGrok",
    stats: getPlanStats({ ...plus, regions: [region("VC", country, 25), region("US", "US", 30)] }),
    regionCount: 105,
  });
  assert.ok(copy && copy.description.length >= 140 && copy.description.length <= 160);
  assert.ok(copy.description.includes(country));
  assert.match(copy.description, /\$25\.00.*US.*\$30\.00.*App Store.*purchasing power.*105 regions\./);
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
