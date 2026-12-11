import assert from "node:assert/strict";
import test from "node:test";
import { getProductEditorialContent, getProductEditorialCoverage } from "./product-editorial-content.ts";
import { getPlanBillingContent } from "./plan-billing-content.ts";
import { getProductInternalLinks } from "./product-internal-links.ts";
import {
  getProductOverviewComparisonModule,
  getProductOverviewSpecificFaqs,
} from "./product-overview-modules.ts";
import { seoPlanSitemapProductSlugs } from "./seo-indexing-policy.ts";
import type { ProductPlan, SubscriptionProduct } from "./public-pricing-model.ts";

const batchA1Specs: Record<string, { plans: string[]; hosts: string[] }> = {
  "microsoft-copilot": { plans: ["personal", "premium"], hosts: ["www.microsoft.com"] },
  "f1-tv": { plans: ["access", "pro"], hosts: ["www.formula1.com"] },
  runwayml: { plans: ["standard", "pro", "unlimited"], hosts: ["runwayml.com"] },
  "character-ai": { plans: ["plus"], hosts: ["character.ai"] },
};

function makeIosPlan(slug: string): ProductPlan {
  return {
    slug,
    name: slug,
    billing: "monthly",
    regions: [
      {
        rank: 1,
        country: "United States",
        code: "US",
        priceUsd: 9.99,
        localPrice: "$9.99",
        tax: "",
        billingPlatform: "ios",
      },
    ],
  };
}

test("Batch A-1 products have complete ZH/EN editorial guidance, official sources, billing FAQs, and precision internal links", () => {
  for (const [slug, { plans, hosts }] of Object.entries(batchA1Specs)) {
    assert.equal(
      (seoPlanSitemapProductSlugs as readonly string[]).includes(slug),
      true,
      `${slug} must be in seoPlanSitemapProductSlugs`,
    );

    const cov = getProductEditorialCoverage(slug, plans);
    assert.ok(cov.summary && cov.summary.length >= 80, `${slug} summary depth`);
    assert.equal(cov.describedPlanCount, plans.length, `${slug} described plan count`);

    for (const locale of ["zh", "en"] as const) {
      const links = getProductInternalLinks(locale, slug);
      assert.ok(links, `${locale}/${slug} internal links`);
      assert.ok(links.guides.length >= 3);
      assert.equal(links.countryHubs.length, 4);
      assert.equal(links.peers.length, 3);

      const mockProduct: SubscriptionProduct = {
        slug,
        category: slug === "f1-tv" ? "streaming" : "ai",
        name: slug,
        brand: slug,
        description: "",
        defaultPlan: plans[0],
        updatedAt: "2026-12-06",
        plans: plans.map(makeIosPlan),
      };
      const overviewModule = getProductOverviewComparisonModule(locale, mockProduct);
      assert.ok(overviewModule, `${locale}/${slug} overview module must render editorial summary`);
      const firstEditorial = getProductEditorialContent(locale, slug, plans[0]);
      assert.equal(overviewModule.subheading, firstEditorial?.summary);
      assert.equal(overviewModule.rows.length, plans.length);
      assert.equal(getProductOverviewSpecificFaqs({ locale, product: mockProduct }).length, 3);

      for (const planSlug of plans) {
        const editorial = getProductEditorialContent(locale, slug, planSlug);
        assert.ok(editorial, `${locale}/${slug}/${planSlug} editorial`);
        assert.ok(editorial.summary.length >= 80);
        assert.ok(editorial.plan.bestFor.length >= 30);
        assert.ok(editorial.plan.difference.length >= 30);
        assert.ok(
          hosts.includes(new URL(editorial.plan.sourceUrl).hostname),
          `${locale}/${slug}/${planSlug} must cite official host`,
        );

        const billing = getPlanBillingContent({
          locale,
          productSlug: slug,
          plan: makeIosPlan(planSlug),
        });
        assert.ok(billing, `${locale}/${slug}/${planSlug} billing FAQs`);
        assert.equal(billing.faqs.length, 3);
        assert.ok(billing.sources.length >= 1);
      }
    }
  }
});

test("Batch A-2, Batch B, Software, and held products remain outside Batch A-1 sitemap promotion", () => {
  const promoted = new Set<string>(seoPlanSitemapProductSlugs);
  for (const excluded of [
    "spotify",
    "apple-music",
    "x-premium",
    "heygen",
    "pollo-ai",
    "goodshort",
    "boomplay",
    "le-chat",
    "invideo-ai",
    "soundcloud",
    "mubi",
  ]) {
    assert.equal(promoted.has(excluded), false, `${excluded} must NOT be promoted in Batch A-1`);
  }
});

test("Microsoft Copilot editorial accurately reflects Personal in-app Copilot and Family 6-person sharing", () => {
  const zhPersonal = getProductEditorialContent("zh", "microsoft-copilot", "personal");
  const enPersonal = getProductEditorialContent("en", "microsoft-copilot", "personal");
  assert.ok(zhPersonal && enPersonal);
  assert.match(zhPersonal.summary, /Personal.*应用内 Copilot/);
  assert.match(zhPersonal.summary, /Family.*6 人/);
  assert.match(enPersonal.summary, /Personal already includes in-app Copilot/i);
  assert.match(enPersonal.summary, /Family supports sharing with up to 6 people/i);
});

test("overview comparison matrix scopes mixed IOS/Web regions to canonical default platform and reflects actual channel/cycle", () => {
  const mixedProduct: SubscriptionProduct = {
    slug: "character-ai",
    category: "ai",
    name: "Character.AI",
    brand: "Character.AI",
    description: "",
    defaultPlan: "plus",
    updatedAt: "2026-12-06",
    plans: [
      {
        slug: "plus",
        name: "Character.AI+",
        billing: "monthly",
        regions: [
          { rank: 1, country: "United States", code: "US", priceUsd: 5.0, localPrice: "$5.00", tax: "", billingPlatform: "web" },
          { rank: 2, country: "United States", code: "US", priceUsd: 10.0, localPrice: "$10.00", tax: "", billingPlatform: "ios" },
        ],
      },
    ],
  };
  const mixedMod = getProductOverviewComparisonModule("en", mixedProduct);
  assert.ok(mixedMod);
  assert.equal(mixedMod.rows[0].coverageCount, 1);
  assert.match(mixedMod.rows[0].lowestLabel, /\$10\.00/);
  assert.doesNotMatch(mixedMod.rows[0].lowestLabel, /\$5\.00/);

  const webAnnualProduct: SubscriptionProduct = {
    ...mixedProduct,
    plans: [
      {
        slug: "plus",
        name: "Character.AI+",
        billing: "yearly",
        regions: [
          { rank: 1, country: "United States", code: "US", priceUsd: 94.99, localPrice: "$94.99", tax: "", billingPlatform: "web" },
        ],
      },
    ],
  };
  const webAnnualZh = getProductOverviewComparisonModule("zh", webAnnualProduct);
  assert.ok(webAnnualZh);
  assert.doesNotMatch(webAnnualZh.channelBoundaryBody, /App Store 月付/);
  assert.match(webAnnualZh.channelBoundaryBody, /Web 年付/);
  assert.match(webAnnualZh.rows[0].usReferenceLabel, /\/ 年$/);

  const iosMonthlyPlan = {
    slug: "personal",
    name: "Microsoft 365 Personal",
    billing: "monthly" as const,
    regions: [
      { rank: 1, country: "United States", code: "US", priceUsd: 9.99, localPrice: "$9.99", tax: "", billingPlatform: "ios" },
    ],
  };
  const webQuarterlyPlan = {
    slug: "premium",
    name: "Microsoft 365 Premium",
    billing: "quarterly" as const,
    regions: [
      { rank: 1, country: "United States", code: "US", priceUsd: 49.99, localPrice: "$49.99", tax: "", billingPlatform: "web" },
    ],
  };
  const orderA: SubscriptionProduct = {
    slug: "microsoft-copilot",
    category: "ai",
    name: "Microsoft Copilot",
    brand: "Microsoft",
    description: "",
    defaultPlan: "personal",
    updatedAt: "2026-12-06",
    plans: [iosMonthlyPlan, webQuarterlyPlan],
  };
  const orderB: SubscriptionProduct = {
    ...orderA,
    plans: [webQuarterlyPlan, iosMonthlyPlan],
  };
  const modA = getProductOverviewComparisonModule("zh", orderA);
  const modB = getProductOverviewComparisonModule("zh", orderB);
  assert.ok(modA && modB);
  assert.equal(modA.channelBoundaryHeading, modB.channelBoundaryHeading);
  assert.equal(modA.channelBoundaryBody, modB.channelBoundaryBody);
  assert.deepEqual(modA.sources, modB.sources);
  assert.match(modA.channelBoundaryBody, /App Store \/ Web/);
  assert.match(modA.channelBoundaryBody, /季付/);
  assert.match(modA.channelBoundaryBody, /月付/);
  assert.deepEqual(
    getProductOverviewSpecificFaqs({ locale: "zh", product: orderA }),
    getProductOverviewSpecificFaqs({ locale: "zh", product: orderB }),
  );
  assert.equal(getProductOverviewSpecificFaqs({ locale: "zh", product: orderA }).length, 0);

  const specialCycles: SubscriptionProduct = {
    ...orderA,
    plans: [
      { ...webQuarterlyPlan, slug: "q", billing: "quarterly" },
      { ...webQuarterlyPlan, slug: "o", billing: "one_time" },
      { ...webQuarterlyPlan, slug: "l", billing: "lifetime" },
      { ...webQuarterlyPlan, slug: "u", billing: "unknown" },
    ],
  };
  const cyclesEn = getProductOverviewComparisonModule("en", specialCycles);
  assert.ok(cyclesEn);
  assert.match(cyclesEn.rows[0].usReferenceLabel, /\/ qtr$/);
  assert.match(cyclesEn.rows[1].usReferenceLabel, /\(one-time\)$/);
  assert.match(cyclesEn.rows[2].usReferenceLabel, /\(lifetime\)$/);
  assert.equal(cyclesEn.rows[3].usReferenceLabel, "$49.99");

  // 1) Web annual product must NOT leak hardcoded "App Store 月付" into subheading or namingNote
  assert.doesNotMatch(webAnnualZh.subheading, /App Store/);
  assert.doesNotMatch(webAnnualZh.rows[0].namingNote, /App Store|月付/);
  assert.match(webAnnualZh.rows[0].namingNote, /Web · 年付/);

  // 2) Monthly + unknown cycle must NOT label the whole page as uniformly monthly
  const monthlyPlusUnknown: SubscriptionProduct = {
    ...orderA,
    plans: [
      iosMonthlyPlan,
      {
        slug: "premium",
        name: "Microsoft 365 Premium",
        billing: "unknown",
        regions: [
          { rank: 1, country: "United States", code: "US", priceUsd: 19.99, localPrice: "$19.99", tax: "", billingPlatform: "ios" },
        ],
      },
    ],
  };
  const unknownZh = getProductOverviewComparisonModule("zh", monthlyPlusUnknown);
  assert.ok(unknownZh);
  assert.doesNotMatch(unknownZh.channelBoundaryBody, /本页统一按.*月付/);
  assert.match(unknownZh.channelBoundaryBody, /未标注周期/);

  // 3) Estimated price must NOT be labeled "最低价（已核验）" / "Lowest Verified"
  const estimatedProduct: SubscriptionProduct = {
    ...mixedProduct,
    plans: [
      {
        slug: "plus",
        name: "Character.AI+",
        billing: "monthly",
        regions: [
          {
            rank: 1,
            country: "Turkey",
            code: "TR",
            priceUsd: 3.99,
            localPrice: "₺149.99",
            tax: "",
            billingPlatform: "ios",
            dataQuality: "estimated",
          },
        ],
      },
    ],
  };
  const estZh = getProductOverviewComparisonModule("zh", estimatedProduct);
  const estEn = getProductOverviewComparisonModule("en", estimatedProduct);
  assert.ok(estZh && estEn);
  assert.equal(estZh.columns[3], "最低价");
  assert.equal(estEn.columns[3], "Lowest Price");
  assert.match(estZh.rows[0].lowestLabel, /估算/);
  assert.match(estEn.rows[0].lowestLabel, /estimated/);
  assert.doesNotMatch(estZh.channelBoundaryBody, /已核验/);
  assert.doesNotMatch(estEn.channelBoundaryBody, /reviewed|verified/i);

  // 4) Mixed-channel overview (e.g. Web Personal + iOS Monthly Premium on Copilot)
  //    must never claim in any row's namingNote that "this page / 本页" only shows App Store prices
  const mixedCopilot: SubscriptionProduct = {
    ...orderA,
    plans: [
      {
        slug: "personal",
        name: "Microsoft 365 Personal",
        billing: "yearly",
        regions: [
          { rank: 1, country: "United States", code: "US", priceUsd: 99.99, localPrice: "$99.99", tax: "", billingPlatform: "web" },
        ],
      },
      {
        slug: "premium",
        name: "Microsoft 365 Premium",
        billing: "monthly",
        regions: [
          { rank: 1, country: "United States", code: "US", priceUsd: 19.99, localPrice: "$19.99", tax: "", billingPlatform: "ios" },
        ],
      },
    ],
  };
  const copilotZh = getProductOverviewComparisonModule("zh", mixedCopilot);
  const copilotEn = getProductOverviewComparisonModule("en", mixedCopilot);
  assert.ok(copilotZh && copilotEn);
  for (const row of copilotZh.rows) {
    assert.doesNotMatch(row.namingNote, /本页/);
  }
  for (const row of copilotEn.rows) {
    assert.doesNotMatch(row.namingNote, /\bthis page\b/i);
  }
});
