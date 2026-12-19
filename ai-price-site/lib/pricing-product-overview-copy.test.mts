import assert from "node:assert/strict";
import test from "node:test";
import {
  getPricingProductOverviewCopy,
  getPrimaryProductBillingPlatform,
  getProductOverviewChannel,
  getProductOverviewDecisionPlans,
  getProductOverviewRegionCount,
  getProductOverviewPriceFact,
} from "./pricing-product-overview-copy.ts";
import type { SubscriptionProduct } from "./public-pricing-model.ts";
import { isCompleteProductSeoMeta } from "./product-seo-effective-copy.ts";
import { getPricingDetailPath } from "./pricing-routes.ts";
import { shadowrocketMetadata } from "./shadowrocket-metadata.ts";
import { supportedSiteLocales } from "./site-locale.ts";

const product: SubscriptionProduct = {
  slug: "chatgpt",
  category: "ai",
  name: "ChatGPT",
  brand: "OpenAI",
  description: "",
  defaultPlan: "plus",
  updatedAt: "2026-08-14",
  plans: [
    {
      slug: "plus",
      name: "Plus",
      billing: "monthly",
      regions: [
        {
          rank: 1,
          billingPlatform: "ios",
          dataQuality: "verified",
          country: "Philippines",
          code: "PH",
          priceUsd: 16.27,
          localPrice: "PHP 999",
          tax: "VAT included",
        },
      ],
    },
    {
      slug: "pro",
      name: "Pro 20x",
      billing: "monthly",
      regions: [
        {
          rank: 1,
          billingPlatform: "ios",
          dataQuality: "verified",
          country: "United States",
          code: "US",
          priceUsd: 199.99,
          localPrice: "USD 199.99",
          tax: "Varies",
        },
      ],
    },
    {
      slug: "annual",
      name: "Annual",
      billing: "yearly",
      regions: [
        {
          rank: 1,
          billingPlatform: "ios",
          dataQuality: "verified",
          country: "Canada",
          code: "CA",
          priceUsd: 9,
          localPrice: "CAD 12",
          tax: "Varies",
        },
      ],
    },
  ],
};

test("the one-time overview uses app metadata only for the intended product and channel", () => {
  const input = {
    productName: "Shadowrocket", productSlug: "shadowrocket", oneTimeOnly: true,
    planCount: 1, regionCount: 3, billingChannel: "App Store",
  };
  for (const locale of supportedSiteLocales) {
    const page = getPricingProductOverviewCopy({ ...input, locale });
    assert.doesNotMatch(page.description + page.intro + page.pageTitle, /月费|订阅|购买力|subscription|monthly|purchasing power/i);
    if (locale === "zh" || locale === "en") {
      const generated = {
        title: page.metadataTitle,
        description: page.description,
        h1: page.pageTitle,
        canonicalUrl: getPricingDetailPath(locale, "software", "shadowrocket"),
      };
      assert.deepEqual(generated, shadowrocketMetadata[locale]);
      assert.ok(isCompleteProductSeoMeta(undefined, generated, locale));
      assert.match(page.description, /一次性购买价|one-time price/);
    }
    const other = getPricingProductOverviewCopy({
      ...input, locale, productName: "Other", productSlug: "other", billingChannel: "Web",
    });
    assert.doesNotMatch(other.description, /Shadowrocket|App Store|小火箭/);
    assert.match(other.description, /Web/);
  }
});

test("product overview search facts compare like-for-like monthly plans", () => {
  assert.deepEqual(getProductOverviewPriceFact(product), {
    planName: "ChatGPT Plus",
    country: "Philippines",
    price: "$16.27",
  });
});

test("Chinese and English product overviews answer cheapest-plan intent", () => {
  const lowest = getProductOverviewPriceFact(product);
  const zh = getPricingProductOverviewCopy({
    locale: "zh",
    productName: product.name,
    planCount: 2,
    regionCount: 39,
    lowest,
    year: 2026,
  });
  const en = getPricingProductOverviewCopy({
    locale: "en",
    productName: product.name,
    planCount: 2,
    regionCount: 39,
    lowest,
    year: 2026,
  });

  assert.equal(zh.metadataTitle, "ChatGPT 套餐价格与最便宜地区（2026）");
  assert.equal(zh.pageTitle, "ChatGPT 套餐与各地区价格");
  assert.match(zh.description, /Philippines.*ChatGPT Plus.*\$16\.27/);
  assert.equal(
    en.metadataTitle,
    "ChatGPT Plans & Prices by Country (2026)",
  );
  assert.equal(en.pageTitle, "ChatGPT Plans and Prices by Country");
  assert.ok(en.description.startsWith("The lowest reviewed ChatGPT price"));
  assert.match(en.description, /\$16\.27.*ChatGPT Plus.*Philippines/);
});

test("legacy renewal tiers cannot become the product overview recommendation", () => {
  const netflix: SubscriptionProduct = {
    ...product,
    slug: "netflix",
    category: "streaming",
    name: "Netflix",
    defaultPlan: "standard",
    plans: [
      {
        slug: "basic",
        name: "Basic",
        billing: "monthly",
        regions: [
          {
            rank: 1,
            billingPlatform: "ios",
            dataQuality: "verified",
            country: "Turkey",
            code: "TR",
            priceUsd: 3,
            localPrice: "TRY 99",
            tax: "VAT included",
          },
        ],
      },
      {
        slug: "standard",
        name: "Standard",
        billing: "monthly",
        regions: [
          {
            rank: 1,
            billingPlatform: "ios",
            dataQuality: "verified",
            country: "Pakistan",
            code: "PK",
            priceUsd: 5,
            localPrice: "PKR 1,400",
            tax: "Varies",
          },
        ],
      },
    ],
  };

  assert.deepEqual(getProductOverviewPriceFact(netflix), {
    planName: "Netflix Standard",
    country: "Pakistan",
    price: "$5.00",
  });
  assert.deepEqual(
    getProductOverviewDecisionPlans(netflix).map((plan) => plan.slug),
    ["standard"],
  );
});

test("overview cards and price facts exclude other platforms when iOS is available", () => {
  const mixed: SubscriptionProduct = { ...product, plans: [{ ...product.plans[0], regions: [
    { ...product.plans[0].regions[0], code: 'US', country: 'United States', priceUsd: 20, billingPlatform: 'ios' },
    { ...product.plans[0].regions[0], code: 'US', country: 'United States', priceUsd: 1, billingPlatform: 'web' },
    { ...product.plans[0].regions[0], code: 'CA', country: 'Canada', priceUsd: 2, billingPlatform: 'web' },
  ] }] };
  const plans = getProductOverviewDecisionPlans(mixed);
  assert.equal(plans[0].regions.length, 1);
  assert.equal(getProductOverviewRegionCount(mixed), 1);
  assert.equal(plans[0].regions[0].billingPlatform, 'ios');
  assert.equal(getProductOverviewPriceFact(mixed)?.price, '$20.00');
  assert.equal(mixed.plans[0].regions.length, 3, 'Detail page retains all platforms');
});

test("overview platform selection scopes all plans to the same dataset", () => {
  const ios = {
    ...product.plans[0],
    regions: product.plans[0].regions.map((region) => ({ ...region, billingPlatform: "ios" })),
  };
  const web = {
    ...product.plans[1],
    regions: product.plans[1].regions.map((region) => ({ ...region, billingPlatform: "web" })),
  };
  assert.equal(getPrimaryProductBillingPlatform(["WEB", "IOS"]), "ios");
  assert.equal(getPrimaryProductBillingPlatform(["ANDROID", "WEB"]), "web");
  assert.equal(getPrimaryProductBillingPlatform(["ANDROID", undefined]), null);
  assert.deepEqual(getProductOverviewDecisionPlans({ ...product, plans: [web, ios] }), [ios]);
  assert.deepEqual(getProductOverviewDecisionPlans({ ...product, plans: [web] }), [web]);
  assert.equal(getProductOverviewChannel({ ...product, plans: [web] }), "Web");
});
