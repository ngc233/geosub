import assert from "node:assert/strict";
import test from "node:test";
import { chatgptPro100Evidence } from "./chatgpt-pro100-decision.ts";
import { claudeOverviewEvidence } from "./claude-overview-decision.ts";
import facts from "./entitlement-facts.json" with { type: "json" };
import { entitlement, entitlementReviewDate, entitlementText } from "./entitlement-facts.ts";
import { getPlanBillingContent } from "./plan-billing-content.ts";
import { getProductEditorialContent } from "./product-editorial-content.ts";
import { getProductOverviewSpecificFaqs } from "./product-overview-modules.ts";
import { isKimiLegacyReference, overviewOfficialLinks, referenceOnlySummary, referencePlanGuidance } from "./reference-price-copy.ts";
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
  assert.match(entitlement("you-com-renewal").zh, /停止接受.*无法重新订阅/);
});

test("Kimi reference-only iOS plans explain both web lineups and legacy renewals without quoting prices", (t) => {
  const fact = entitlement("kimi-legacy");
  t.mock.timers.enable({ apis: ["Date"], now: reviewTime(fact.id) });
  assert.deepEqual(fact.sources.slice(0, 2), [
    "https://www.kimi.ai/help/membership/membership-pricing",
    "https://www.kimi.com/help/membership/membership-pricing",
  ]);
  assert.deepEqual(fact.planSlugs.slice().sort(), ["allegretto", "allegro", "moderato", "vivace"]);
  const plans: ProductPlan[] = fact.planSlugs.map(slug => ({
    ...monthlyPlan(slug), regions: [],
    referencePrices: [{ code: "US", country: "United States", currency: "USD", amount: 12,
      date: "2026-12-16", platform: "ios", reason: "unavailable" }],
  }));
  assert.match(fact.zh, /国际.*Plus、Pro、Max.*Ultra.*中国大陆官网.*Go.*iOS.*待核/);
  assert.match(fact.zh, /除美区 Plus 月付和年付外，其他地区及其他套餐的 iOS 新购价格仍待核实/);
  assert.doesNotMatch(fact.zh, /各地区 iOS 新购价格仍待核实/);
  assert.match(fact.zh, /国际.*Moderato.*Allegretto.*Allegro.*Vivace.*旧档.*续订.*原账户/);
  assert.match(fact.en, /international.*Plus, Pro, Max.*Ultra.*mainland China.*Go.*iOS.*unverified/i);
  assert.match(fact.en, /New iOS prices for all plans and regions except U\.S\. Plus \(monthly and annual\) are unverified/i);
  assert.doesNotMatch(fact.en, /New iOS prices remain unverified/i);
  assert.match(fact.en, /international.*Moderato.*Allegretto.*Allegro.*Vivace.*legacy.*renew.*original account/i);
  for (const locale of locales) {
    assert.doesNotMatch(fact[locale], /[$¥]|USD|CNY|\d/);
    assert.equal(referencePlanGuidance(locale, "kimi", plans), fact[locale]);
    for (const plan of plans) {
      const copy = getProductEditorialContent(locale, "kimi", plan.slug)!;
      assert.equal(copy.plan.availabilityNote, fact[locale]);
      assert.equal(copy.plan.sourceUrl, fact.sources[0]);
    }
    assert.equal(referencePlanGuidance(locale, "other", plans), null);
    assert.equal(referencePlanGuidance(locale, "kimi", []), null);
    assert.equal(referencePlanGuidance(locale, "kimi", [...plans, monthlyPlan("plus")]), null);
    for (const billing of ["monthly", "yearly"] as const) {
      const slug = billing === "monthly" ? "ios-plus" : "ios-plus-yearly";
      assert.equal(referencePlanGuidance(locale, "kimi", [...plans, { ...plans[0], slug, billing }]), null);
    }
    assert.equal(referencePlanGuidance(locale, "kimi", [{ ...plans[0], slug: "plus" }]), null);
    assert.equal(referencePlanGuidance(locale, "kimi", [{ ...plans[0], billing: "yearly" }]), null);
    assert.equal(referencePlanGuidance(locale, "kimi", [{ ...plans[0], referencePrices: [
      { ...plans[0].referencePrices![0], platform: "web" },
    ] }]), null);
  }
  t.mock.timers.setTime(Date.parse(fact.reviewDueAt + "T23:59:59.999+08:00") + 1);
  for (const locale of locales) {
    const pending = referencePlanGuidance(locale, "kimi", plans);
    assert.match(pending ?? "", /待复核|under review/);
    assert.doesNotMatch(pending ?? "", /Plus|可以续订|can renew/);
    assert.equal(getProductEditorialContent(locale, "kimi", "vivace")!.plan.availabilityNote, pending);
  }
});

test("Kimi keeps legacy guidance when all published prices move to review", (t) => {
  const fact = entitlement("kimi-legacy");
  t.mock.timers.enable({ apis: ["Date"], now: reviewTime(fact.id) });
  const empty: ProductPlan[] = fact.planSlugs.map(slug => ({ ...monthlyPlan(slug), regions: [] }));
  assert.ok(isKimiLegacyReference("kimi", empty));
  assert.ok(empty.every(plan => isKimiLegacyReference("kimi", [plan])));
  assert.equal(isKimiLegacyReference("kimi", []), false);
  assert.equal(isKimiLegacyReference("kimi", [...empty, { ...empty[0], slug: "ios-plus" }]), false);
  for (const locale of locales) {
    for (const plans of [empty, ...empty.map(plan => [plan])]) {
      assert.equal(referencePlanGuidance(locale, "kimi", plans), fact[locale]);
      const summary = referenceOnlySummary(locale, "kimi", plans)!;
      assert.match(summary, /旧订阅暂无|No regional App Store prices/);
      assert.doesNotMatch(summary, /[$¥0-9]|排名|lowest|unavailable|失效/);
    }
    assert.equal(referenceOnlySummary(locale, "other", empty), null);
    assert.equal(referenceOnlySummary(locale, "kimi", []), null);
    assert.equal(referenceOnlySummary(locale, "kimi", [monthlyPlan("moderato")]), null);
    const websites = overviewOfficialLinks(locale, "kimi", "https://www.kimi.com/", "Official");
    assert.deepEqual(websites.map(site => site.href), ["https://www.kimi.ai/", "https://www.kimi.com/"]);
    assert.match(websites[0].label, /国际官网|international site/);
    assert.match(websites[1].label, /中国大陆官网|mainland China site/);
    assert.deepEqual(overviewOfficialLinks(locale, "other", "https://example.com/", "Official"),
      [{ href: "https://example.com/", label: "Official" }]);
    assert.deepEqual(overviewOfficialLinks(locale, "other", undefined, "Official"), []);
  }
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
