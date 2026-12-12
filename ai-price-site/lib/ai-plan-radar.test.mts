import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import data from "../data/verified-ai-plan-events.json" with { type: "json" };
import { getRadarMetadata, getRadarSummary, parseRadarEvents, planRadarEvents } from "./ai-plan-radar.ts";
import { getLanguageSwitchHref } from "./language-switch-route.ts";
import { supportedSiteLocales, withSiteLocale } from "./site-locale.ts";

test("the built-in review log has unique records, bilingual evidence and published product paths", () => {
  assert.equal(planRadarEvents.length, data.length);
  assert.ok(data.length >= 6 && data.length <= 10);
  assert.equal(new Set(data.map(row => row.id)).size, data.length);
  assert.deepEqual(new Set(data.map(row => row.productSlug)), new Set(["chatgpt", "claude", "gemini", "grok", "perplexity"]));
  assert.deepEqual(new Set(data.map(row => row.category)), new Set(["plans", "usage", "billing"]));
  const plans = JSON.parse(readFileSync(new URL("../../geosub-backend/data/product-plan-specs.json", import.meta.url), "utf8"));
  for (const row of planRadarEvents) {
    assert.ok(Object.hasOwn(plans, row.productSlug), row.productSlug);
    assert.match(row.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(row.reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(row.reviewedAt).toISOString().slice(0, 10), row.reviewedAt);
    assert.match(row.summary.zh, /\p{Script=Han}/u);
    assert.match(row.summary.en, /[A-Za-z]/);
    assert.equal(row.comparisonPath, `/ai-pricing/${row.productSlug}`);
    assert.equal(new URL(row.sourceUrl).protocol, "https:");
  }
});

test("each brand accepts only its own official HTTPS evidence", () => {
  const chatgpt = data.find(row => row.productSlug === "chatgpt")!;
  for (const sourceUrl of [
    "https://example.com/rules",
    "http://help.openai.com/rules",
    "https://help.openai.com.example.org/rules",
    "https://help.openai.com@other.example/rules",
    "https://user@help.openai.com/rules",
    "https://help.openai.com:444/rules",
    data.find(row => row.productSlug === "claude")!.sourceUrl,
    "/relative",
  ]) {
    assert.throws(() => parseRadarEvents([{ ...chatgpt, sourceUrl }]), /official source/);
  }
  for (const row of data) {
    assert.doesNotThrow(() => parseRadarEvents([row]));
    const other = row.productSlug === "chatgpt" ? "grok" : "chatgpt";
    assert.throws(() => parseRadarEvents([{ ...row, productSlug: other, comparisonPath: `/ai-pricing/${other}` }]), /official source/);
  }
});

test("schema rejects missing fields, duplicate IDs, impossible dates and unrelated comparison links", () => {
  const row = data[0];
  for (const field of Object.keys(row)) {
    const incomplete: Record<string, unknown> = { ...row };
    delete incomplete[field];
    assert.throws(() => parseRadarEvents([incomplete]), field);
  }
  assert.throws(() => parseRadarEvents([row, row]), /duplicate/);
  for (const reviewedAt of ["2026-02-29", "2024-02-30", "2026-13-01", "2026-1-01", "2026-01-01T00:00:00Z"]) {
    assert.throws(() => parseRadarEvents([{ ...row, reviewedAt }]), /review date/);
  }
  assert.doesNotThrow(() => parseRadarEvents([{ ...row, reviewedAt: "2024-02-29" }]));
  for (const patch of [
    { id: "" }, { productSlug: "toString" }, { productSlug: "not-launched" }, { category: "rumor" },
    { comparisonPath: "/ai-pricing/other" }, { comparisonPath: "https://example.com/ai-pricing/chatgpt" },
    { comparisonPath: `${row.comparisonPath}?goto=elsewhere` }, { summary: { zh: "  ", en: "Example" } },
  ]) {
    assert.throws(() => parseRadarEvents([{ ...row, ...patch }]));
  }
});

test("the summary uses distinct products and elapsed calendar days, with newest review first", () => {
  const records = parseRadarEvents([
    { ...data[0], id: "older", reviewedAt: "2024-02-28" },
    { ...data[0], id: "newer", reviewedAt: "2024-02-29" },
  ]);
  assert.equal(records[0].id, "newer");
  assert.deepEqual(getRadarSummary(records, new Date("2024-02-29T16:01:00Z")), {
    latestReviewedAt: "2024-02-29", daysSinceReview: 1, eventCount: 2, productCount: 1,
  });
  assert.throws(() => getRadarSummary(records, new Date("2024-02-27T12:00:00Z")), /future/);
});

test("radar switches between Chinese and English and returns every other locale to its home", () => {
  for (const from of ["zh", "en"] as const) {
    for (const to of supportedSiteLocales) {
      const expected = to === "zh" || to === "en" ? `/${to}/tools/ai-plan-radar` : withSiteLocale("/", to);
      assert.equal(getLanguageSwitchHref(`/${from}/tools/ai-plan-radar`, to), expected);
    }
  }
});

test("both radar routes have self-canonicals, reciprocal alternates and noindex, follow", () => {
  const languages = { zh: "/zh/tools/ai-plan-radar", en: "/en/tools/ai-plan-radar" };
  for (const locale of ["zh", "en"] as const) {
    const route = readFileSync(new URL(`../app/${locale}/tools/ai-plan-radar/page.tsx`, import.meta.url), "utf8");
    assert.ok(route.includes(`export const metadata = getRadarMetadata("${locale}")`));
    const metadata = getRadarMetadata(locale);
    assert.deepEqual(metadata.robots, { index: false, follow: true });
    assert.equal(metadata.alternates.canonical, languages[locale]);
    assert.deepEqual(metadata.alternates.languages, languages);
  }
});
