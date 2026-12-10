import assert from "node:assert/strict";
import test from "node:test";
import { getProductSeoEffectiveCopy, isCompleteProductSeoMeta } from "./product-seo-effective-copy.ts";
import { getPricingProductOverviewCopy } from "./pricing-product-overview-copy.ts";

const input = {
  category: "software",
  slug: "canva",
  productName: "Canva",
  planCount: 2,
  regionCount: 36,
  lowest: null,
  year: 2026,
};

test("unconfigured SEO counts the published overview's localized default fields", () => {
  for (const locale of ["zh", "en"] as const) {
    const page = getPricingProductOverviewCopy({ ...input, locale });
    const generated = getProductSeoEffectiveCopy({ ...input, locale });
    assert.deepEqual(generated, {
      title: page.metadataTitle,
      description: page.description,
      h1: page.pageTitle,
      canonicalUrl: `/${locale}/software-pricing/canva`,
    });
    assert.equal(isCompleteProductSeoMeta(undefined, generated, locale), true);
    assert.equal(
      isCompleteProductSeoMeta(undefined, { ...generated, description: "short" }, locale),
      false,
    );
  }
});

test("a configured record must pass on its own, with the correct language and canonical", () => {
  const zh = getProductSeoEffectiveCopy({ ...input, locale: "zh" });
  const en = getProductSeoEffectiveCopy({ ...input, locale: "en" });
  assert.equal(isCompleteProductSeoMeta(zh, zh, "zh"), true);
  assert.equal(isCompleteProductSeoMeta({ ...en, canonicalUrl: zh.canonicalUrl }, zh, "zh"), false);
  assert.equal(isCompleteProductSeoMeta({ ...zh, canonicalUrl: en.canonicalUrl }, en, "en"), false);
  assert.equal(isCompleteProductSeoMeta({ ...zh, description: null }, zh, "zh"), false);
  assert.equal(isCompleteProductSeoMeta({ ...zh, title: "短标题" }, zh, "zh"), false);
  assert.equal(isCompleteProductSeoMeta({ ...zh, canonicalUrl: null }, zh, "zh"), false);
  assert.equal(isCompleteProductSeoMeta({ ...zh, canonicalUrl: "https://example.com" + zh.canonicalUrl }, zh, "zh"), false);
  assert.equal(isCompleteProductSeoMeta({ ...zh, canonicalUrl: "https://geosub.org" + zh.canonicalUrl }, zh, "zh"), true);
});

test("Web overview defaults use the Web prices shown on each localized page", () => {
  for (const locale of ["zh", "en"] as const) {
    const generated = getProductSeoEffectiveCopy({
      ...input,
      locale,
      category: "streaming",
      slug: "spotify",
      productName: "Spotify",
      billingChannel: "Web",
      lowest: { country: locale === "zh" ? "土耳其" : "Türkiye", planName: "Spotify Premium", price: "$4.52" },
    });
    assert.match(generated.description, /Web/);
    assert.doesNotMatch(generated.description, /App Store/);
    assert.equal(isCompleteProductSeoMeta(undefined, generated, locale), true);
  }
});
