import assert from "node:assert/strict";
import test from "node:test";
import { getPricingDetailPageCopy } from "./pricing-detail-page-copy.ts";
import { getPricingDetailSeoCopy } from "./pricing-detail-seo-copy.ts";
import { buildPricingStructuredData, buildProductOverviewStructuredData } from "./pricing-seo.ts";
import { getPlanStats, type SubscriptionProduct } from "./public-pricing-model.ts";
import { supportedSiteLocales } from "./site-locale.ts";
import { getProductOverviewSearchFaqs } from "./product-overview-search-intent.ts";
import { getProductEditorialContent } from "./product-editorial-content.ts";
import { getPlanSearchIntentCopy } from "./plan-search-intent.ts";
import { getPricingProductOverviewCopy } from "./pricing-product-overview-copy.ts";
import { comparableOverview } from "./product-canvas.ts";

const product: SubscriptionProduct = {
  name: "Shadowrocket", slug: "shadowrocket", category: "software",
  brand: "Shadow Launch Technology Limited", description: "",
  defaultPlan: "shadowrocket-one-time", updatedAt: "2026-12-19",
  plans: [{
    slug: "shadowrocket-one-time", name: "Shadowrocket", billing: "one_time",
    regions: [{
      code: "US", country: "United States", billingPlatform: "ios", rank: 1,
      priceUsd: 5.51, localPrice: "USD 5.51", dataQuality: "verified", tax: "Unknown",
    }],
  }],
};
const plan = product.plans[0];
const input = {
  productName: product.name, planName: plan.name, oneTimeOnly: true,
  stats: getPlanStats(plan), regionCount: plan.regions.length,
};
const subscriptionClaims = /订阅|訂閱|购买力|購買力|月付|one_time|per month|subscription|affordability|monthly|abonnement|abbonamento|구독|abonelik|اشتراك|suscripción|assinatura/i;

test("Shadowrocket distinguishes the product overview from the price table and uses the same evidence in FAQs and JSON-LD", () => {
  for (const locale of ["zh", "en"] as const) {
    const args = { ...input, locale, productSlug: product.slug };
    const overview = getPricingProductOverviewCopy({ ...args, planCount: 1 });
    const faqs = getProductOverviewSearchFaqs({ locale, product });
    const seo = getPricingDetailSeoCopy(args);
    const page = getPricingDetailPageCopy(args);
    const detail = getPlanSearchIntentCopy({
      ...args, displayName: product.name, billing: "one_time",
      content: getProductEditorialContent(locale, product.slug, plan.slug),
      lowestCountry: "United States", lowestPrice: "$5.51",
    });
    assert.ok(detail);
    assert.notEqual(overview.metadataTitle, seo.title);
    assert.notEqual(overview.pageTitle, page.pageTitle);
    assert.match(page.pageTitle, /地区价格表|Regional Price Table/);
    assert.equal(detail.description, seo.description);
    assert.match(detail.description, /United States.*\$5\.51|\$5\.51.*United States/);
    assert.match(JSON.stringify(detail.faqs), /参考汇率|reference rates/);
    if (locale === "zh") {
      for (const text of [overview.metadataTitle, overview.pageTitle, overview.description, JSON.stringify(faqs)]) {
        assert.match(text, /Shadowrocket.*小火箭/);
      }
    }
    for (const description of [overview.description, page.description, detail.description]) {
      assert.match(description, /Apple App Store.*id932747118/);
      assert.match(description, /一次性购买.*客户端.*不收取月租|one-time.*client.*no recurring fee/i);
    }
    const path = `/${locale}/software-pricing/shadowrocket`;
    const graphs = [
      buildProductOverviewStructuredData({
        locale, path, product, title: overview.pageTitle, description: overview.description, faqs,
      }),
      buildPricingStructuredData({
        locale, path: `${path}/${plan.slug}`, product, plan, title: page.pageTitle,
        description: detail.description, faqs: detail.faqs,
      }),
    ];
    for (const [index, graph] of graphs.entries()) {
      const serialized = JSON.stringify(graph);
      assert.match(serialized, /"identifier":"id932747118"/);
      assert.match(serialized, /2026-12-19.*404/);
      assert.doesNotMatch(serialized, /"@type":"(?:Product|Offer|AggregateOffer)"|月费|节点|服务商/);
      assert.doesNotMatch(serialized, subscriptionClaims);
      const answers = index === 0 ? faqs : detail.faqs;
      for (const { q, a } of answers) {
        assert.ok(serialized.includes(q) && serialized.includes(a));
      }
    }
  }
});

test("only a comparable HK and US pair changes the overview FAQ and its structured answer", () => {
  const now = new Date("2026-12-19T00:00:00Z");
  const hk = {
    ...plan.regions[0], country: "Hong Kong", code: "HK",
    localPriceValue: 18, localPrice: "HKD 18", currencyCode: "HKD",
  };
  const us = { ...plan.regions[0], currencyCode: "USD", localPriceValue: 5.51 };
  const rate = {
    rate: 8, source: "fixture", rateDate: "2026-12-18",
    fetchedAt: now.toISOString(), isFallback: false,
  };
  for (const locale of ["zh", "en"] as const) {
    for (const [regions, stale, comparable] of [
      [[hk, us], false, true],
      [[hk, us], true, false],
      [[us], false, false],
      [[hk], false, false],
    ] as const) {
      const overview = comparableOverview(
        { ...product, plans: [{ ...plan, regions: [...regions] }] },
        { HKD: { ...rate, isStale: stale } }, now,
      );
      const faqs = getProductOverviewSearchFaqs({ locale, product: overview });
      const answer = faqs.find(({ q }) => /港区.*美区|Hong Kong.*US/.test(q));
      assert.ok(answer);
      assert.match(answer.a, comparable ? /显示货币|display currency/ : /缺少|lacks/);
      assert.doesNotMatch(answer.a, /\$|更便宜|cheaper/);
      assert.match(faqs[0].a, comparable || regions.length === 1 && regions[0].code === "HK"
        ? /Hong Kong.*\$2\.25/ : /United States.*\$5\.51/);
      const graph = buildProductOverviewStructuredData({
        locale, product: overview, path: `/${locale}/software-pricing/shadowrocket`,
        title: product.name, description: "", faqs,
      });
      assert.ok(JSON.stringify(graph).includes(answer.a));
    }
  }
});

test("one-time detail pages share the right channel, title and non-subscription empty state", () => {
  for (const locale of supportedSiteLocales) {
    const page = getPricingDetailPageCopy({ ...input, locale });
    const seo = getPricingDetailSeoCopy({ ...input, locale });
    const empty = getPricingDetailSeoCopy({
      ...input, locale, stats: null, regionCount: 0, billingChannel: "available sources",
    });
    assert.equal(page.pageTitle, seo.title);
    assert.deepEqual(page.faqs, []);
    assert.match(page.description, /App Store/);
    assert.doesNotMatch(JSON.stringify([page, seo, empty]), subscriptionClaims);
    assert.doesNotMatch(page.empty.title, /Shadowrocket Shadowrocket/);
    assert.doesNotMatch(empty.description, /\$|United States|available sources/);
    if (locale === "zh" || locale === "en") {
      assert.match(seo.title, /一次性|one-time/i);
      assert.match(seo.description, /United States.*\$5\.51|\$5\.51.*United States/);
    }
    const web = getPricingDetailSeoCopy({ ...input, locale, billingChannel: "Web" });
    assert.match(web.description, /Web/);
    assert.doesNotMatch(web.description, /App Store/);
  }
});

test("one-time purchase schema preserves the platform, item identity and missing-data boundary", () => {
  for (const locale of supportedSiteLocales) {
    const path = `/${locale}/software-pricing/${product.slug}`;
    const meta = getPricingDetailSeoCopy({ ...input, locale });
    const shared = { locale, product, path, ...meta, faqs: [] };
    const detail = { ...shared, path: `${path}/${plan.slug}`, plan };
    const priced = buildPricingStructuredData(detail)["@graph"][0];
    assert.equal(priced["@type"], "Dataset");
    assert.match(JSON.stringify(priced.variableMeasured), /App Store/);
    const empty = buildPricingStructuredData({ ...detail, plan: { ...plan, regions: [] } })["@graph"][0];
    assert.equal(empty["@type"], "WebPage");
    assert.equal(empty.variableMeasured, undefined);
    const overview = buildProductOverviewStructuredData(shared);
    const serialized = JSON.stringify(overview);
    assert.match(serialized, /UtilitiesApplication/);
    assert.doesNotMatch(serialized, /Shadowrocket plans|ProductivityApplication|Offer/);
    assert.doesNotMatch(JSON.stringify([priced, overview]), subscriptionClaims);
  }
});
