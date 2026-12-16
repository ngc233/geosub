import assert from "node:assert/strict";
import test from "node:test";
import { getProductInternalLinks } from "./product-internal-links.ts";
import {
  getProductOverviewComparisonModule,
  getProductOverviewSpecificFaqs,
} from "./product-overview-modules.ts";
import { getIpGuideDefinition } from "./ip-guides-content.ts";
import type { SubscriptionProduct } from "./public-pricing-model.ts";

const chatgptFixture: SubscriptionProduct = {
  slug: "chatgpt",
  category: "ai",
  name: "ChatGPT",
  brand: "OpenAI",
  description: "",
  defaultPlan: "plus",
  updatedAt: "2026-12-06",
  plans: [
    {
      slug: "go",
      name: "ChatGPT Go",
      billing: "monthly",
      regions: [
        { rank: 1, country: "Indonesia", code: "ID", priceUsd: 4.07, localPrice: "IDR 69,000", tax: "VAT included", billingPlatform: "ios", dataQuality: "verified" },
      ],
    },
    {
      slug: "plus",
      name: "ChatGPT Plus",
      billing: "monthly",
      regions: [
        { rank: 1, country: "Philippines", code: "PH", priceUsd: 15.59, localPrice: "PHP 999", tax: "VAT included", billingPlatform: "ios", dataQuality: "verified" },
        { rank: 2, country: "United States", code: "US", priceUsd: 19.99, localPrice: "$19.99", tax: "Varies by state", billingPlatform: "ios", dataQuality: "verified" },
      ],
    },
    {
      slug: "pro-5x",
      name: "ChatGPT Pro 100",
      billing: "monthly",
      regions: [
        { rank: 1, country: "United States", code: "US", priceUsd: 99.99, localPrice: "$99.99", tax: "Varies by state", billingPlatform: "ios", dataQuality: "verified" },
      ],
    },
  ],
};

test("ChatGPT overview comparison matrix maps canonical plan prices and verified naming in zh and en", () => {
  for (const locale of ["zh", "en"] as const) {
    const mod = getProductOverviewComparisonModule(locale, chatgptFixture);
    assert.ok(mod);
    assert.equal(mod.rows.length, 3);
    assert.equal(mod.rows[0].href, `/${locale}/ai-pricing/chatgpt/go`);
    assert.match(mod.rows[1].lowestLabel, /\$15\.59/);
    assert.match(mod.rows[1].usReferenceLabel, /\$19\.99/);
    assert.match(mod.rows[2].namingNote, /Pro 100/);
    assert.equal(mod.sources.length, 3);
  }
  assert.equal(getProductOverviewComparisonModule("ja", chatgptFixture), null);
  assert.equal(
    getProductOverviewComparisonModule("zh", { ...chatgptFixture, slug: "claude" }),
    null,
  );
});

test("ChatGPT overview compares only the selected platform and never fills a missing US quote", () => {
  const [go, plus, pro] = chatgptFixture.plans;
  const [ph, us] = plus.regions;
  const mixed: SubscriptionProduct = {
    ...chatgptFixture,
    plans: [
      go,
      { ...plus, regions: [
        { ...us, billingPlatform: "web", priceUsd: 1 },
        { ...us, dataQuality: "stale", priceUsd: 2 },
        ph,
      ] },
      { ...pro, regions: [{ ...us, dataQuality: "pending_review" }] },
    ],
  };
  for (const locale of ["zh", "en"] as const) {
    const mod = getProductOverviewComparisonModule(locale, mixed);
    assert.ok(mod);
    const [, plusRow, proRow] = mod.rows;
    assert.equal(plusRow.coverageCount, 1);
    assert.match(plusRow.lowestLabel, /\$15\.59/);
    assert.equal(plusRow.usReferenceLabel, locale === "zh" ? "暂无美区基准" : "No US baseline");
    assert.equal(proRow.coverageCount, 0);
    assert.equal(proRow.href, null);
    assert.doesNotMatch(proRow.lowestLabel, /\$/);
  }
});

test("ChatGPT overview specific FAQs cover tier differences, channel scope, and API billing separation", () => {
  for (const locale of ["zh", "en"] as const) {
    const faqs = getProductOverviewSpecificFaqs({ locale, product: chatgptFixture });
    assert.equal(faqs.length, 3);
    assert.match(faqs[0].q, /Go/);
    assert.match(faqs[1].q, /App Store/);
    assert.match(faqs[2].q, /API/);
  }
  assert.deepEqual(getProductOverviewSpecificFaqs({ locale: "ja", product: chatgptFixture }), []);
});

test("ChatGPT precision internal links provide localized guides, country hubs, and AI peer comparisons", () => {
  const zh = getProductInternalLinks("zh", "chatgpt");
  assert.ok(zh);
  assert.ok(zh.guides.some((g) => g.href === "/zh/guides/chatgpt-downgrade"));
  assert.ok(zh.guides.some((g) => g.href === "/zh/guides/cross-region-ip"));
  assert.equal(zh.countryHubs.length, 4);
  assert.deepEqual(
    zh.peers.map((p) => p.href),
    ["/zh/ai-pricing/claude/pro", "/zh/ai-pricing/gemini/pro", "/zh/ai-pricing/perplexity/pro"],
  );

  const en = getProductInternalLinks("en", "chatgpt");
  assert.ok(en);
  assert.ok(en.guides.every((g) => g.href.startsWith("/en/guides/")));
  assert.deepEqual(
    en.peers.map((p) => p.href),
    ["/en/ai-pricing/claude/pro", "/en/ai-pricing/gemini/pro", "/en/ai-pricing/perplexity/pro"],
  );
  assert.equal(getProductInternalLinks("zh", "unknown-product"), null);
});

test("Anti-ban IP guides link back to ChatGPT pricing pages", () => {
  const downgrade = getIpGuideDefinition("chatgpt-downgrade");
  const crossRegion = getIpGuideDefinition("cross-region-ip");
  assert.ok(downgrade.relatedLinks.some((l) => l.href === "/zh/ai-pricing/chatgpt"));
  assert.ok(downgrade.relatedLinks.some((l) => l.href === "/zh/ai-pricing/chatgpt/plus"));
  assert.ok(crossRegion.relatedLinks.some((l) => l.href === "/zh/ai-pricing/chatgpt"));
});
