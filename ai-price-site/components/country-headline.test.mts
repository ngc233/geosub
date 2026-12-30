import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { fictionalHomepageSource } from "../lib/test-fixtures/homepage.ts";

// Render the actual heading and median with fictional US and Mexican prices.
const require = createRequire(import.meta.url);
const js = ts.transpileModule(readFileSync(new URL("./CountryCanvasPage.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
async function renderSummary(locale: "zh" | "en", ratio: number, count = 5) {
  const us = fictionalHomepageSource().prices.filter(row => row.countryCode === "US").slice(0, count);
  const prices = us.flatMap(row => [row, {
    ...row, countryCode: "MX", amount: row.amount * ratio, sourceUrl: "https://apps.apple.com/mx/app/fictional/id123456789",
  }]);
  const mod = { exports: {} as { default: (props: { countrySlug: string; locale: string }) => Promise<ReactNode> } };
  vm.runInNewContext(js, { ...mod, module: mod, require: (name: string) => {
    if (name === "../lib/cached-verified-price-source") return { loadVerifiedPriceSource: async () => ({ prices, rates: {} }) };
    if (name === "../lib/core-guide-content") return { getCoreGuideDefinition: () => ({ title: "Guide" }) };
    if (name === "../lib/test-fixtures/homepage") return { isHomepageFixtureEnabled: () => false };
    if (name === "./PublicPriceNumber") return ({ value, prefix = "", suffix = "" }: {
      value: number; prefix?: string; suffix?: string;
    }) => `${prefix}${value}${suffix}`;
    if (name.startsWith("../lib/")) return require(`${name}.ts`);
    if (name.startsWith("./") || name.startsWith("next/")) return () => null;
    return require(name);
  } });
  const html = renderToStaticMarkup(await mod.exports.default({ countrySlug: "mexico", locale }));
  return {
    headline: html.match(/<h1>([^<]+)<\/h1>/)?.[1],
    median: html.match(/class="gs-country-metrics"[^>]*><div[^>]*><strong>([^<]+)<\/strong><span>([^<]+)<\/span>/)?.slice(1),
  };
}

test("rounding to zero never claims a higher or lower median in either language", async () => {
  for (const ratio of [0.996, 1, 1.004]) {
    const zh = await renderSummary("zh", ratio);
    const en = await renderSummary("en", ratio);
    assert.match(zh.headline ?? "", /墨西哥.*美国.*中位数接近零/);
    assert.match(en.headline ?? "", /Mexico.*median.*US.*near zero/);
    assert.deepEqual(zh.median, ["0%", "与美国的价差中位数"]);
    assert.deepEqual(en.median, ["0%", "Median gap vs. US"]);
  }
});

test("nonzero medians retain their direction and insufficient samples have no median card", async () => {
  const higher = await renderSummary("zh", 1.005);
  const lower = await renderSummary("en", 0.995);
  assert.match(higher.headline ?? "", /比美国贵 1% 以上/);
  assert.deepEqual(higher.median, ["+1%", "一半订阅至少高这么多"]);
  assert.match(lower.headline ?? "", /1% cheaper than the US/);
  assert.deepEqual(lower.median, ["−1%", "Median plan is lower"]);
  assert.deepEqual(await renderSummary("zh", 1, 4), { headline: "墨西哥订阅价格", median: undefined });
  assert.deepEqual(await renderSummary("en", 1, 4), { headline: "Mexico Subscription Prices", median: undefined });
});
