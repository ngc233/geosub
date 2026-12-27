import assert from "node:assert/strict";
import test from "node:test";
import { getBillingCycleSuffix } from "./billing-cycle-label.ts";
import { getPricingDetailPageCopy } from "./pricing-detail-page-copy.ts";
import { buildPricingStructuredData } from "./pricing-seo.ts";
import { formatUsd, getPlanStats, type ProductPlan, type SubscriptionProduct } from "./public-pricing-model.ts";
import { supportedSiteLocales } from "./site-locale.ts";

for (const locale of supportedSiteLocales) {
  test(`visible lowest price and FAQ schema share the actual billing period in ${locale}`, () => {
    for (const billing of ["yearly", "weekly", "monthly", "quarterly", "unknown", "one_time"] as const) {
      const priceUsd = billing === "weekly" ? 8.83 : 38.76;
      const plan: ProductPlan = {
        slug: "test", name: "Individual", billing,
        regions: [{ rank: 1, country: "Türkiye", code: "TR", priceUsd, localPrice: "TRY", tax: "unknown",
          dataQuality: "verified", billingPlatform: "ios" }],
      };
      const product: SubscriptionProduct = {
        slug: "test", category: "software", name: "Example", brand: "", description: "",
        defaultPlan: plan.slug, updatedAt: "2026-12-27", plans: [plan],
      };
      const input = { locale, productName: product.name, planName: plan.name, billing, oneTimeOnly: billing === "one_time" };
      const { faqs } = getPricingDetailPageCopy({ ...input, stats: getPlanStats(plan) });
      const schema = buildPricingStructuredData({ locale, path: "/test", title: "", description: "", product, plan, faqs });
      const faq = schema["@graph"].find(row => row["@type"] === "FAQPage");
      if (billing === "one_time") {
        assert.equal(faq, undefined);
        assert.deepEqual(faqs, []);
        continue;
      }
      const questions = faq?.mainEntity as Array<{ acceptedAnswer: { text: string } }>;
      const answer = faqs[0].a;
      assert.equal(questions[0].acceptedAnswer.text, answer);
      if (billing === "unknown") {
        assert.ok(!answer.includes(formatUsd(priceUsd)));
      } else {
        assert.ok(answer.includes(formatUsd(priceUsd) + getBillingCycleSuffix(billing, locale)), answer);
      }
      if (billing !== "monthly") {
        assert.ok(!answer.includes(formatUsd(priceUsd) + getBillingCycleSuffix("monthly", locale)), answer);
      }
      const empty = getPricingDetailPageCopy({ ...input, stats: null });
      assert.ok(!empty.faqs[0].a.includes(formatUsd(priceUsd)));
    }
  });
}
