import assert from "node:assert/strict";
import test from "node:test";
import { chatgptPro100Evidence } from "./chatgpt-pro100-decision.ts";
import { claudeOverviewEvidence } from "./claude-overview-decision.ts";
import facts from "./entitlement-facts.json" with { type: "json" };
import { entitlement, entitlementReviewDate, entitlementText } from "./entitlement-facts.ts";
import { getPlanBillingContent } from "./plan-billing-content.ts";
import { getProductEditorialContent } from "./product-editorial-content.ts";
import { getProductOverviewSpecificFaqs } from "./product-overview-modules.ts";
import type { ProductPlan, SubscriptionProduct } from "./public-pricing-model.ts";

const locales = ["zh", "en"] as const;
function reviewTime(id: string) {
  return Date.parse(entitlement(id).reviewedAt + "T08:00:00Z");
}
const chatgpt: SubscriptionProduct = {
  slug: "chatgpt", name: "ChatGPT", category: "ai", brand: "OpenAI", defaultPlan: "plus",
  description: "", updatedAt: "2027-01-01", plans: [],
};

function monthlyPlan(slug: string): ProductPlan {
  return {
    slug, name: slug, billing: "monthly",
    regions: [{ rank: 1, country: "United States", code: "US", priceUsd: 20,
      localPrice: "$20", tax: "unknown", billingPlatform: "ios" }],
  };
}

test("reviewed facts reach both language editions of their real plan or billing guidance", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: reviewTime("chatgpt-api") });
  assert.equal(new Set(facts.map(fact => fact.id)).size, facts.length);
  assert.ok(new Set(facts.map(fact => fact.productSlug)).size >= 22);
  for (const fact of facts) {
    t.mock.timers.setTime(reviewTime(fact.id));
    assert.ok(fact.planSlugs.length && fact.markets.length && fact.audience && fact.platform);
    assert.ok(fact.sources.length && fact.sources.every(source => new URL(source).protocol === "https:"));
    assert.ok(fact.reviewedAt < fact.reviewDueAt);
    for (const planSlug of fact.planSlugs) {
      for (const locale of locales) {
        const copy = getProductEditorialContent(locale, fact.productSlug, planSlug);
        const path = [locale, fact.productSlug, planSlug, fact.id].join("/");
        assert.ok(copy, path);
        assert.ok(copy.sourceLabel.includes(entitlementReviewDate(fact.productSlug, planSlug)), path);
        const billing = getPlanBillingContent({ locale, productSlug: fact.productSlug, plan: monthlyPlan(planSlug) });
        const fields = [copy.summary, copy.plan.difference, copy.plan.availabilityNote, ...(billing?.faqs.map(faq => faq.a) ?? [])];
        assert.ok(fields.some(value => value?.includes(fact[locale])), path);
      }
    }
  }
  assert.equal(entitlementReviewDate("claude", "pro"), undefined);
  assert.equal(entitlementReviewDate("unrelated", "pro"), undefined);
  assert.throws(() => entitlement("unregistered-id"), /Missing reviewed entitlement/);
});

test("ChatGPT overview, five billing FAQs and the Pro 100 module agree about API grants", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: reviewTime("chatgpt-api") });
  const grant = entitlement("chatgpt-api");
  assert.match(grant.zh, /满 7 天.*一个 API 组织.*100、200、500.*首期.*折算.*Go、Plus 不含/);
  assert.match(grant.en, /seven paid days.*one API organization.*prorated.*Go and Plus do not qualify/);
  for (const locale of locales) {
    const faqs = getProductOverviewSpecificFaqs({ locale, product: chatgpt });
    assert.ok(faqs.some(faq => faq.a === grant[locale]));
    for (const slug of ["go", "plus", "pro-5x", "pro", "pro-500"]) {
      const billing = getPlanBillingContent({ locale, productSlug: "chatgpt", plan: monthlyPlan(slug) });
      assert.ok(billing);
      assert.ok(billing.faqs.some(faq => faq.a === grant[locale]));
      assert.ok(billing.sources.some(source => grant.sources.includes(source.href)));
    }
  }
  assert.ok(chatgptPro100Evidence.paragraphs.includes(grant.en));
  assert.match(entitlement("chatgpt-ultrafast").zh, /Pro 200.*指定模型.*Pro 500/);
});

test("plan migration, household capacity and eligibility remain scoped", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: reviewTime("chatgpt-api") });
  t.mock.timers.setTime(reviewTime("claude-max"));
  assert.match(claudeOverviewEvidence.choices["max-5x"].difference, /five-hour window.*each week/);
  t.mock.timers.setTime(reviewTime("claude-ultra"));
  assert.match(claudeOverviewEvidence.choices["max-20x"].difference, /ten times the weekly.*Only verified/);
  t.mock.timers.setTime(reviewTime("claude-api"));
  assert.ok(claudeOverviewEvidence.paragraphs.includes(entitlement("claude-api").en));
  assert.match(entitlement("claude-api").zh, /满 7 天.*Console.*Pro 不享有/);
  t.mock.timers.setTime(reviewTime("microsoft-365-pool"));
  const family = getProductEditorialContent("zh", "microsoft-365", "family")!.plan;
  assert.match(family.difference, /2026 年 10 月 8 日.*6 人共享 2 TB/);
  t.mock.timers.setTime(reviewTime("microsoft-365-renewal"));
  assert.match(family.availabilityNote!, /2027 年 5 月 2 日.*首次续费/);
  assert.equal(entitlement("microsoft-365-renewal").nextMilestone, "2027-05-02");
  assert.deepEqual(entitlement("spotify-seats").markets.slice().sort(), ["EC", "IL", "MY", "PE", "RO"]);
  assert.match(entitlement("spotify-seats").zh, /4 个账号.*马来西亚.*另付费.*旧六人/);
  assert.match(entitlement("crunchyroll-eligibility").zh, /智利.*新用户.*确认资格/);
  assert.match(entitlement("goodnotes-addon").zh, /月加购.*Special Edition、Essential 或 Pro.*免费版无法单独购买/);
  assert.match(entitlement("kimi-legacy").zh, /旧档.*Vivace.*未获确认/);
  assert.match(entitlement("you-com-renewal").zh, /停止接受.*无法重新订阅/);
});

test("running workers stop promising expired benefits at midnight in Singapore", (t) => {
  const grant = entitlement("chatgpt-api");
  const end = Date.parse(grant.reviewDueAt + "T23:59:59.999+08:00");
  t.mock.timers.enable({ apis: ["Date"], now: end });
  const billing = getPlanBillingContent({ locale: "zh", productSlug: "chatgpt", plan: monthlyPlan("pro") })!;
  assert.ok(billing.faqs.some(faq => faq.a === grant.zh));
  t.mock.timers.tick(1);
  assert.ok(billing.faqs.every(faq => !faq.a.includes(grant.zh)));
  assert.ok(billing.faqs.some(faq => faq.a.includes("尚待复核")));
  assert.ok(!chatgptPro100Evidence.paragraphs.includes(grant.en));
  assert.ok(getProductOverviewSpecificFaqs({ locale: "en", product: chatgpt }).some(faq => faq.a.includes("under review")));
  assert.equal(entitlementReviewDate("chatgpt", "pro"), grant.reviewedAt);
  for (const fact of facts) {
    const expired = new Date(Date.parse(fact.reviewDueAt + "T23:59:59.999+08:00") + 1);
    const tooEarly = new Date(Date.parse(fact.reviewedAt + "T00:00:00+08:00") - 1);
    for (const locale of locales) {
      for (const date of [tooEarly, expired, new Date(NaN)]) {
        assert.notEqual(entitlementText(fact.id, locale, date), fact[locale]);
      }
    }
  }
});
