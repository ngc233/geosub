import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { canvasLocales, canvasUiCopy } from "./canvas-ui-copy.ts";

const libDir = dirname(fileURLToPath(import.meta.url));
const readComponent = (name: string) =>
  readFileSync(resolve(libDir, "..", "components", name), "utf8");

test("PlanCanvasPricing renders remaining regions beyond top 9 inside SSR <details> without duplicating .gs-plan-row", () => {
  const source = readComponent("PlanCanvasPricing.tsx");
  assert.match(
    source,
    /const overflowRows = !expanded && sorted\.length > 9 \? sorted\.slice\(9\) : \[\];/,
  );
  assert.match(source, /<details className="gs-plan-ssr-overflow">/);
  assert.match(source, /overflowRows\.map\(/);
  assert.match(source, /data-overflow-country=\{row\.code\}/);
  // Overflow rows must not reuse .gs-plan-row or data-country selectors expected by interactive controls.
  const detailsBlock = source.slice(source.indexOf('<details className="gs-plan-ssr-overflow">'));
  assert.doesNotMatch(detailsBlock, /gs-plan-row/);
  assert.doesNotMatch(detailsBlock, /data-country=/);
  assert.doesNotMatch(detailsBlock, /HomepageCountryFlag/);
});

test("ProductCanvasPricing renders regions beyond 6-row preview inside SSR <details> without offscreen flags", () => {
  const source = readComponent("ProductCanvasPricing.tsx");
  assert.match(source, /const remainingRows = rows\.filter\(/);
  assert.match(source, /<details className="gs-product-ssr-overflow">/);
  assert.match(source, /remainingRows\.map\(/);
  const detailsBlock = source.slice(source.indexOf('<details className="gs-product-ssr-overflow">'));
  assert.doesNotMatch(detailsBlock, /gs-product-matrix-row/);
  assert.doesNotMatch(detailsBlock, /HomepageCountryFlag/);
});

test("PlanCanvasPage and ProductCanvasOverview preserve passed search-intent hero description", () => {
  const planPage = readComponent("PlanCanvasPage.tsx");
  const productPage = readComponent("ProductCanvasOverview.tsx");
  assert.match(planPage, /const heroDescription = description\.trim\(\)\s*\?\s*description/);
  assert.match(planPage, /<p className="gs-plan-description">\{heroDescription\}<\/p>/);
  assert.match(productPage, /const heroDescription = description\.trim\(\)\s*\?\s*description/);
  assert.match(productPage, /<p className="gs-product-description">\{heroDescription\}<\/p>/);
});

test("PricingDetailPage prevents multi-plan or editorial-covered plan routes from inheriting product-level seoMeta", () => {
  const detailPage = readComponent("PricingDetailPage.tsx");
  const matches = detailPage.match(/const allowProductSeoFallback =\s*product\.plans\.length === 1 &&\s*product\.plans\.filter\(\(plan\) => plan\.regions\.length > 0\)\.length === 1 &&\s*!editorialContent;/g);
  assert.equal(matches?.length, 2, "Both generateMetadata and page render must share the same product SEO fallback guard");
  assert.doesNotMatch(detailPage, /hasSinglePublishedPlan/);
});

test("All unified Canvas locales provide localized overflow summary copy", () => {
  for (const locale of canvasLocales) {
    assert.ok(canvasUiCopy[locale].product.moreRegionsSummary(24).includes("24"), locale);
    assert.ok(canvasUiCopy[locale].plan.overflowTableSummary(30).includes("30"), locale);
  }
});
