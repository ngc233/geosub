import assert from "node:assert/strict";
import test from "node:test";
import { getProductEditorialContent, getProductEditorialCoverage } from "./product-editorial-content.ts";
import { getPlanBillingContent } from "./plan-billing-content.ts";
import { getProductInternalLinks } from "./product-internal-links.ts";
import { seoPlanSitemapProductSlugs } from "./seo-indexing-policy.ts";
import type { ProductPlan } from "./public-pricing-model.ts";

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
