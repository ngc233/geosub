import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  hasSubstantivePlanStandaloneContent,
  resolvePlanAvailabilityState,
} from "./plan-availability-state.ts";
import { buildPricingStructuredData } from "./pricing-seo.ts";
import { usesPlanCanvas } from "./plan-canvas.ts";
import { getPricingDetailPath, getPricingPlanPath } from "./pricing-routes.ts";

test("temporarily unpriced plan with substantive standalone content returns HTTP 200, preserves index eligibility, and omits pricing Offer data", () => {
  const hasContent = hasSubstantivePlanStandaloneContent({
    summary: "Claude 是 Anthropic 推出的人工智能助手，提供 Pro 与高阶 Max/Ultra 订阅。",
    plan: {
      bestFor: "重度代码协作与长上下文高配额需求用户。",
      difference: "相比 Pro 提供显著更高的使用配额与高负载优先体验。",
    },
  });
  assert.equal(hasContent, true);

  const state = resolvePlanAvailabilityState({
    productSlug: "claude",
    planSlug: "max-5x",
    regionCount: 0,
    planIndexingStatus: "current",
    hasStandaloneContent: hasContent,
  });

  assert.equal(state.state, "temporarily_unpriced");
  assert.equal(state.httpStatus, 200);
  assert.equal(state.preserveIndexEligibility, true);
  assert.equal(state.emitPricingStructuredData, false);
});

test("temporarily unpriced thin plan without standalone content returns HTTP 200 with temporary noindex", () => {
  const state = resolvePlanAvailabilityState({
    productSlug: "example",
    planSlug: "starter",
    regionCount: 0,
    planIndexingStatus: "current",
    hasStandaloneContent: hasSubstantivePlanStandaloneContent(null),
  });

  assert.equal(state.state, "temporarily_unpriced");
  assert.equal(state.httpStatus, 200);
  assert.equal(state.preserveIndexEligibility, false);
  assert.equal(state.emitPricingStructuredData, false);
});

test("superseded and permanently retired states follow explicit lifecycle contracts", () => {
  const superseded = resolvePlanAvailabilityState({
    productSlug: "example",
    planSlug: "old-tier",
    regionCount: 0,
    hasStandaloneContent: true,
    overrides: {
      "example/old-tier": {
        state: "superseded",
        replacedByPlanSlug: "new-tier",
      },
    },
  });
  assert.equal(superseded.state, "superseded");
  assert.equal(superseded.httpStatus, 200);
  assert.equal(superseded.preserveIndexEligibility, false);
  assert.equal(superseded.replacedByPlanSlug, "new-tier");

  const retired = resolvePlanAvailabilityState({
    productSlug: "example",
    planSlug: "gone-tier",
    regionCount: 0,
    hasStandaloneContent: true,
    overrides: {
      "example/gone-tier": {
        state: "permanently_retired",
      },
    },
  });
  assert.equal(retired.state, "permanently_retired");
  assert.equal(retired.httpStatus, 404);
  assert.equal(retired.preserveIndexEligibility, false);
});

test("buildPricingStructuredData omits empty Dataset/Offer when a plan is temporarily unpriced", () => {
  const schema = buildPricingStructuredData({
    locale: "zh",
    path: "/zh/ai-pricing/claude/max-5x",
    title: "Claude Max 5x 套餐价格",
    description: "Claude Max 套餐地区价格更新中",
    product: {
      slug: "claude",
      category: "ai",
      name: "Claude",
      brand: "Anthropic",
      description: "Claude AI",
      defaultPlan: "pro",
      updatedAt: "2026-12-06",
      plans: [],
    },
    plan: {
      slug: "max-5x",
      name: "Claude Max 5x",
      billing: "monthly",
      priceStatus: "empty",
      regions: [],
    },
    faqs: [{ q: "为什么暂未显示地区价格？", a: "官方套餐更名后正在重新采集核验最新价格。" }],
  });

  const types = schema["@graph"].map((node: Record<string, unknown>) => node["@type"]);
  assert.deepEqual(types, ["WebPage", "FAQPage"]);
  assert.equal(JSON.stringify(schema).includes("AggregateOffer"), false);
  assert.equal(JSON.stringify(schema).includes("spatialCoverage"), false);
});

test("Canvas plan routes preserve requested non-zh locales such as /ja/ instead of jumping to /zh/", () => {
  assert.equal(usesPlanCanvas("ja", "/ja/ai-pricing/claude/max-5x"), true);
  assert.equal(getPricingDetailPath("ja", "ai", "claude"), "/ja/ai-pricing/claude");
  assert.equal(getPricingPlanPath("ja", "ai", "claude", "pro"), "/ja/ai-pricing/claude/pro");

  const dir = path.dirname(fileURLToPath(import.meta.url));
  const detailSource = readFileSync(
    path.resolve(dir, "../components/PricingDetailPage.tsx"),
    "utf8",
  );
  assert.doesNotMatch(
    detailSource,
    /<PlanCanvasPage\s+locale=\{locale === "en" \? "en" : "zh"\}/,
  );
  assert.match(detailSource, /<PlanCanvasPage\s+locale=\{canvasLocale\}/);

  const canvasSource = readFileSync(
    path.resolve(dir, "../components/PlanCanvasPage.tsx"),
    "utf8",
  );
  assert.match(canvasSource, /isDatePrefixLocale\(locale\)/);
  assert.doesNotMatch(canvasSource, /locale === "en" \?\s*\(\s*<>\s*\{copy\.plan\.collectedSuffix\}/);
});
