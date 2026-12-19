import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { DbPricingProduct } from "../lib/db-pricing-types.ts";
import { getSharePriceCopy } from "./SharePriceCopy.ts";
import { canvasBillingMeta, canvasLocales, canvasUiCopy } from "../lib/canvas-ui-copy.ts";
import { getBillingCycleLabel } from "../lib/billing-cycle-label.ts";
import { getProductInternalLinks } from "../lib/product-internal-links.ts";
import { getIpPartnerRecommendation, appendPartnerUtmParams, DEFAULT_IP_PARTNER_URL } from "../lib/partner-links.ts";
import { normalizeAggregatePagePath } from "../lib/aggregate-page-views.ts";
import { ANALYTICS_EVENTS } from "../lib/analytics-events.ts";

// Execute the real listing/card components. Only routing and the unrelated logo
// renderer are adapted for static rendering; price, cycle and copy logic is real.
const require = createRequire(import.meta.url);
function load(file: string, mocks: Record<string, unknown> = {}, modules = new Map<string, unknown>()): Record<string, ComponentType<Record<string, unknown>>> {
  if (modules.has(file)) return modules.get(file) as ReturnType<typeof load>;
  const testModule = { exports: {} };
  modules.set(file, testModule.exports);
  const code = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { exports: testModule.exports, module: testModule, Intl, URL, require: (name: string) => {
    if (name in mocks) return mocks[name];
    if (name === "next/link") return function StaticLink({ children, ...props }: Record<string, unknown>) { return createElement("a", props, children as string); };
    if (name === "./BrandIcon" || name === "./HomepageCountryFlag") return () => null;
    if (name.startsWith(".")) {
      const base = resolve(dirname(file), name);
      if (base.endsWith(".json")) return require(base);
      const target = [base, `${base}.ts`, `${base}.tsx`].find(p => existsSync(p));
      if (target) return load(target, mocks, modules);
    }
    return require(name);
  } });
  return testModule.exports as ReturnType<typeof load>;
}
const Client = load(resolve(import.meta.dirname, "DbAiPricingClient.tsx")).default;
const Card = load(resolve(import.meta.dirname, "DbPricingCard.tsx")).default;
const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
// Fictional boundary examples, never inserted into a database or served publicly.
function product(billingCycle = "MONTHLY", prices = [2, 2, 4, 9]): DbPricingProduct {
  return { slug: "fictional-test", name: "测试产品：用于排版边界验证的长名称", brand: "Fixture", category: "ai", description: "虚构测试描述；原文与链接必须保持。".repeat(5), updatedAt: "2026-11-14", plans: [{ slug: "personal", name: "测试套餐", billingCycle, indexingStatus: "current", regions: prices.map((priceUsd, i) => ({ rank: i + 1, code: ["TR", "PH", "US", "JP"][i], countryName: ["土耳其", "菲律宾", "美国", "日本"][i], localPrice: "1,234,567.89 本币", priceUsd, taxNote: "unknown", dataQuality: "verified", isReference: i === 2, isCheap: i < 2, isExpensive: i > 2 })) }] };
}
for (const cycle of ["MONTHLY", "YEARLY", "WEEKLY"]) {
  test(`canvas retains exact rows, tied-lowest badges, compact header and destinations: ${cycle}`, () => {
    const p = product(cycle);
    const before = renderToStaticMarkup(createElement(Card, { product: p, locale: "zh" }));
    const after = renderToStaticMarkup(createElement(Card, { product: p, locale: "zh", canvas: true }));
    assert.deepEqual(hrefs(after), hrefs(before));
    assert.equal((after.match(/<tr/g) || []).length, (before.match(/<tr/g) || []).length);
    assert.match(after, /gs-listing-period/);
    assert.doesNotMatch(after, /虚构测试描述/);
    assert.doesNotMatch(after, /各地区定价/);
    assert.equal((after.match(/>最低价</g) || []).length, 2);
  });
}
test("software listing sends the paid app card to the overview in both launch languages", () => {
  const app = product("ONE_TIME");
  app.category = "software";
  app.slug = "shadowrocket";
  app.plans[0].slug = "shadowrocket-one-time";
  for (const locale of ["zh", "en"]) {
    const html = renderToStaticMarkup(createElement(Card, { product: app, locale, canvas: true }));
    assert.deepEqual(hrefs(html), [`/${locale}/software-pricing/shadowrocket`]);
  }
});

test("empty and missing-plan cases keep the original fallback; no fake price", () => {
  const empty = renderToStaticMarkup(createElement(Client, { products: [], locale: "zh", canvas: true }));
  assert.match(empty, /当前分类暂无已发布价格数据。/); assert.doesNotMatch(empty, /gs-listing-card/);
  const p = product(); p.plans = [];
  assert.equal(renderToStaticMarkup(createElement(Card, { product: p, locale: "zh", canvas: true })), "");
});
test("no-US, zero-price, one-region and repeated-region behavior guards contradictory badges", () => {
  for (const prices of [[2], [0, 0], [2, 4]]) {
    const p = product("MONTHLY", prices);
    p.plans[0].regions.push({ ...p.plans[0].regions[0] });
    const old = renderToStaticMarkup(createElement(Card, { product: p, locale: "zh" }));
    const next = renderToStaticMarkup(createElement(Card, { product: p, locale: "zh", canvas: true }));
    assert.deepEqual(hrefs(next), hrefs(old));
    if (prices.length < 2 || prices[0] === prices[prices.length - 1]) {
      assert.doesNotMatch(next, />最低价</);
      assert.doesNotMatch(next, />最高价</);
    } else {
      assert.match(next, />最高价</);
    }
  }
  const usdCard = product("MONTHLY", [4.4, 20]);
  usdCard.plans[0].regions[0].localPrice = "4.4 USD/月";
  const usdHtml = renderToStaticMarkup(createElement(Card, { product: usdCard, locale: "zh", canvas: true }));
  assert.doesNotMatch(usdHtml, /4\.4 USD/);
});
test("listing keeps cycle order, suppresses lone cycle heading, and renders 4-column directory links", () => {
  const products = [product("YEARLY"), product("MONTHLY"), product("WEEKLY")].map((p, i) => ({ ...p, slug: `${p.slug}-${i}` }));
  const before = renderToStaticMarkup(createElement(Client, { products, locale: "zh" }));
  const after = renderToStaticMarkup(createElement(Client, { products, locale: "zh", canvas: true }));
  assert.deepEqual(hrefs(after), hrefs(before));
  assert.equal(hrefs(after).length, 6);
  assert.match(after, /gs-listing-directory-grid/);
  assert.match(after, /年付/);
  assert.match(after, /月付/);
  assert.match(after, /周付/);
  const singleCycle = renderToStaticMarkup(createElement(Client, { products: [product("MONTHLY")], locale: "zh", canvas: true }));
  assert.doesNotMatch(singleCycle, /<h3/);
  const mixed = [
    { ...product("MONTHLY"), slug: "ai-prod", category: "ai" as const },
    { ...product("MONTHLY"), slug: "stream-prod", name: "流媒体测试产品", category: "streaming" as const },
  ];
  const streamingHeader = renderToStaticMarkup(createElement(Client, {
    products: mixed,
    locale: "zh",
    canvas: true,
    initialCategory: "streaming",
    showCategoryHeader: true,
  }));
  assert.match(streamingHeader, /gs-segment-slider/);
  assert.match(streamingHeader, /流媒体订阅价格对比/);
  assert.match(streamingHeader, /流媒体测试产品/);
  assert.doesNotMatch(streamingHeader, /ai-prod/);
  const en = renderToStaticMarkup(createElement(Client, { products, locale: "en" }));
  assert.doesNotMatch(en, /gs-listing/);
  const multiPlanProduct: DbPricingProduct = {
    ...product("MONTHLY"),
    slug: "multi-plan-test",
    totalPlans: 2,
  };
  const multiPlanCard = renderToStaticMarkup(createElement(Card, { product: multiPlanProduct, locale: "zh", canvas: true }));
  assert.deepEqual(hrefs(multiPlanCard), ["/zh/ai-pricing/multi-plan-test"]);
  assert.match(multiPlanCard, /对比 2 个套餐与地区价格/);
  assert.match(multiPlanCard, /共 2 个套餐/);
});

test("recurring prices keep their periods in metadata, numbers and shared images", () => {
  const priceNumber = load(resolve(import.meta.dirname, "PublicPriceNumber.tsx")).default;
  for (const [cycle, zh, en] of [["monthly", "月", "mo"], ["yearly", "年", "yr"], ["weekly", "周", "wk"]] as const) {
    assert.equal(canvasBillingMeta("App Store", cycle, 2, "zh"), `App Store · 每${zh} · 2 个地区`);
    assert.equal(canvasBillingMeta("App Store", cycle, 1, "en"), `App Store · /${en} · 1 region`);
    assert.equal(getSharePriceCopy("zh", cycle).priceLabel, `/${zh}`);
    assert.equal(getSharePriceCopy("en", cycle).priceLabel, `/${en}`);
    const html = renderToStaticMarkup(createElement(priceNumber, { value: 2, cycle, currency: "USD", locale: "en-US" }));
    assert.match(html, /data-gs-price-cycle="true"/);
    assert.ok(html.includes(`$2.00 / ${en}`));
  }
});

test("one-time purchases have a standalone label on cards, product and plan pages and share text", () => {
  const mocks = {
    "next/navigation": { useRouter: () => ({ prefetch() {} }) },
    "./SharePriceModal": () => null,
  };
  const overview = load(resolve(import.meta.dirname, "SoftwarePurchaseSummary.tsx"), mocks).default;
  const detail = load(resolve(import.meta.dirname, "SoftwarePurchaseTable.tsx"), mocks).default;
  const rates = { USD: 1 };
  const regions = ["CA", "US"].map((code, index) => ({ code, country: code, rank: index + 1, priceUsd: index + 2,
    localPrice: `USD ${index + 2}`, currencyCode: "USD", tax: "unknown", billingPlatform: "ios", dataQuality: "verified" }));
  const plan = { slug: "purchase", name: "App", billing: "one_time", regions };
  for (const locale of canvasLocales) {
    const label = getBillingCycleLabel("one_time", locale);
    const copy = canvasUiCopy[locale];
    assert.equal(canvasBillingMeta("App Store", "one_time", 2, locale),
      `App Store · ${label} · ${copy.product.regionsCount(2)}`);
    const share = getSharePriceCopy(locale, "one_time");
    assert.doesNotMatch(share.maxSpread, /全球|Global/);
    assert.equal(share.priceLabel, label);
    assert.doesNotMatch(share.shareText("Fixture", "$2", "$3", 50), /订阅|訂閱|subscription|one_time/i);
    if (locale === "zh" || locale === "en") {
      const productHtml = renderToStaticMarkup(createElement(overview, {
        locale, plan, rates, incomplete: false, hero: "Fixture", href: "/fixture/purchase",
      }));
      const detailHtml = renderToStaticMarkup(createElement(detail, {
        locale, plan, rates, pending: [], detail: true,
        product: { name: "Fixture", slug: "fixture", brand: "Sample", updatedAt: "2026-12-17" },
      }));
      assert.ok(productHtml.includes(label));
      assert.ok(detailHtml.includes(copy.plan.oneTimeSaved));
      assert.match(detailHtml, /\$1\.00|\$1,00/);
      assert.match(productHtml, /\$1\.00/);
      assert.doesNotMatch(productHtml + detailHtml, /one_time|data-gs-price-cycle|data-gs-cycle|\$12[.,]00/);
      assert.doesNotMatch(detailHtml, /全球最低|Global lowest/);
      const html = renderToStaticMarkup(createElement(Card, { product: product("ONE_TIME"), locale, canvas: true }));
      assert.ok(html.includes(label));
      assert.doesNotMatch(html, /one_time|\/月|\/mo/i);
    }
  }
});

test("software summary converts before rounding, compares each storefront to the US and tolerates missing rows", () => {
  const Summary = load(resolve(import.meta.dirname, "SoftwarePurchaseSummary.tsx")).default;
  const ca = { code: "CA", country: "Canada", priceUsd: 1.4446, currencyCode: "CAD", localPrice: "CA$2.00" };
  const us = { code: "US", country: "United States", priceUsd: 3, currencyCode: "USD", localPrice: "$3.00" };
  const hk = { code: "HK", country: "Hong Kong", priceUsd: 3.1452, currencyCode: "HKD", localPrice: "HK$25.00" };
  const render = (regions: typeof us[], locale = "zh", href = "/fixture/purchase") => renderToStaticMarkup(createElement(Summary, {
    locale, plan: { slug: "purchase", billing: "one_time", regions }, rates: { USD: 1, CNY: 7.1 },
    incomplete: regions.length < 3, hero: "Fixture", href,
  }));
  const zh = render([ca, us, hk]);
  for (const value of ["CA$2.00", "¥10.26", "$3.00", "¥21.30", "HK$25.00", "¥22.33", "比美区低 ¥11.04", "比美区高 ¥1.03"]) {
    assert.ok(zh.includes(value), value);
  }
  assert.deepEqual(hrefs(zh), ["/fixture/purchase"]);
  assert.match(zh, /data-track-event="select_plan"/);
  assert.match(zh, /data-track-placement="product_overview"/);
  const jump = render([ca, us, hk], "zh", "#purchase-table");
  assert.match(jump, /data-track-event="click_internal_link"/);
  assert.match(jump, /data-track-placement="plan_detail"/);
  assert.match(jump, /data-track-button="purchase_regions"/);
  assert.match(zh, /aria-haspopup="dialog"/);
  const en = render([ca, us, hk], "en");
  assert.match(en, /\$1\.56 less than the US/);
  assert.match(en, /\$0\.15 more than the US/);
  assert.match(render([{ ...hk, priceUsd: 2.999 }, us], "en"), /under \$0\.01 less than the US/);
  assert.match(render([us, { ...hk, priceUsd: 3 }]), /与美区同价/);
  const partial = render([ca, hk]);
  assert.match(partial, /暂无可比价格/);
  assert.match(partial, /仅比较汇率可用的地区/);
  assert.doesNotMatch(partial, /比美区|与美区同价|¥0\.00/);
  assert.doesNotMatch(render([]), /data-gs-price|地区最低价|NaN|Infinity/);
});

test("one-time table keeps the US and HK in the preview and an unavailable quote out of comparison", () => {
  const Table = load(resolve(import.meta.dirname, "SoftwarePurchaseTable.tsx"), { "./SharePriceModal": () => null }).default;
  const regions = ["CA", "FR", "DE", "SG", "NZ", "GB", "US"].map((code, index) => ({
    code, country: code, rank: index + 1, priceUsd: index + 1, localPrice: `USD ${index + 1}`, currencyCode: "USD",
    sourceUrl: "https://example.invalid/invalid-source",
  }));
  const pending = [{
    code: "HK", country: "Hong Kong", priceUsd: null, localPrice: "HK$25.00", currencyCode: "HKD",
    sourceUrl: "https://apps.apple.com/hk/app/shadowrocket/id932747118", lastCheckedAt: "2026-12-17",
  }];
  for (const locale of ["zh", "en"] as const) {
    const render = (detail: boolean) => renderToStaticMarkup(createElement(Table, {
      locale, plan: { billing: "one_time", regions }, rates: { USD: 1 }, detail, pending,
      product: { name: "Fixture", slug: "fixture", brand: "Sample", updatedAt: "2026-12-17" },
    }));
    const preview = render(false);
    assert.match(preview, /data-country="US"/);
    assert.match(preview, /data-country="HK"/);
    assert.doesNotMatch(preview, /data-country="GB"/);
    const detail = render(true);
    assert.match(detail, /data-country="GB"/);
    assert.match(detail, /HK\$25\.00/);
    assert.match(detail, /2026-12-17/);
    assert.ok(detail.includes(canvasUiCopy[locale].plan.fxPending));
    assert.doesNotMatch(detail, /\$0\.00|invalid-source|NaN|Infinity/);
    assert.deepEqual(hrefs(detail), [pending[0].sourceUrl]);
  }
});

test("Shadowrocket keeps both sponsored slots, consented event keys, canonical destinations and localized guides", () => {
  const recommendation = { ...getIpPartnerRecommendation(), url: DEFAULT_IP_PARTNER_URL };
  const Banner = load(resolve(import.meta.dirname, "IpCheckPromoBanner.tsx"), {
    "../app/public-ip-check.css": {},
    "../lib/partner-links": { getIpPartnerRecommendation: () => recommendation, appendPartnerUtmParams },
  }).default;
  const Links = load(resolve(import.meta.dirname, "ProductInternalLinksSection.tsx")).default;
  const productSlug = "shadowrocket";
  for (const locale of ["zh", "en"] as const) {
    for (const page of ["overview", "plan"] as const) {
      const placement = page === "overview" ? "product_overview_banner" : "pricing_card_banner";
      const pagePath = `/${locale}/software-pricing/shadowrocket${page === "overview" ? "" : "/shadowrocket-one-time"}`;
      assert.equal(normalizeAggregatePagePath(pagePath), pagePath);
      const html = renderToStaticMarkup(createElement(Banner, { productSlug, locale, placement }));
      if (locale === "zh") {
        assert.ok(html.includes("跨区订阅 / 登录 AI 防锁卡降智 · 低复用美区原生纯净 IP"));
        assert.match(html, /合作推广 · 泡泡银河/);
        assert.match(html, />自检 IP</);
        assert.match(html, />原生出口 ¥5 券</);
      } else {
        assert.match(html, /Sponsored · Paopao Yinhe/);
        assert.doesNotMatch(html, /防锁卡|自检/);
      }
      assert.doesNotMatch(html, /VPN|CN2-GIA|19\.9|不超售/);
      const [internal, external] = html.match(/<a\b[^>]+>/g) ?? [];
      assert.ok(internal && external);
      assert.ok(internal.includes(`data-track-event="${ANALYTICS_EVENTS.CLICK_INTERNAL_LINK}"`));
      assert.ok(external.includes(`data-track-event="${ANALYTICS_EVENTS.CLICK_AFFILIATE}"`));
      assert.ok(internal.includes(`data-track-button="shadowrocket_${page}_ip_check"`));
      assert.ok(external.includes(`data-track-button="shadowrocket_${page}_partner_cta"`));
      for (const anchor of [internal, external]) assert.ok(anchor.includes(`data-track-placement="${placement}"`));
      assert.match(internal, /data-track-source="ip_check_promo_banner"/);
      assert.match(external, /data-track-source="ip_partner"/);
      assert.match(external, /rel="sponsored noopener noreferrer"/);
      assert.match(external, /target="_blank"/);
      assert.deepEqual(hrefs(html).map((href) => href.replaceAll("&amp;", "&")), [
        `/${locale}/ip-check`, `https://ppyh.net/?coupon=geosub5&utm_source=geosub&utm_medium=partner&utm_campaign=native_vpn&utm_content=${placement}`,
      ]);

      const cluster = getProductInternalLinks(locale, productSlug);
      const guides = renderToStaticMarkup(createElement(Links, { cluster, page, showGuides: true }));
      assert.deepEqual(hrefs(guides), ["guides/payment-account", "ip-check", "ai-pricing/chatgpt/plus", "ai-pricing/claude/pro"].map((path) => `/${locale}/${path}`));
      assert.ok(guides.includes(`data-track-button="shadowrocket_ip_check_${page}_guide"`));
      const other = renderToStaticMarkup(createElement(Banner, { productSlug: "chatgpt", locale, placement }));
      assert.equal(other, renderToStaticMarkup(createElement(Banner, { locale, placement })));
      assert.match(other, /VPN/);
      assert.doesNotMatch(other, /shadowrocket/);
    }
  }
  assert.equal(getProductInternalLinks("ja", productSlug), null);
});

test("only direct plan links prefetch and each destination warms once per canvas", () => {
  type LinkProps = { href: string; className?: string; "data-gs-ui"?: string; prefetch?: boolean; onPointerEnter?: () => void; onFocus?: () => void };
  const links: LinkProps[] = [];
  const calls: string[] = [];
  const mocks = {
    "next/link": (props: LinkProps) => { links.push(props); return null; },
    "next/navigation": { useRouter: () => ({ prefetch: (href: string) => calls.push(href) }) },
    "./SharePriceModal": () => null,
  };
  const product = load(resolve(import.meta.dirname, "ProductCanvasPricing.tsx"), mocks).default;
  const keycaps = load(resolve(import.meta.dirname, "PlanCanvasPricing.tsx"), mocks).PlanKeycapSwitcher;
  const overviewHref = "/fixture", href = "/fixture/pro", rates = { USD: 1 };
  const rows = ["US", "JP", "CA", "FR", "DE", "KR", "GB"].map(code => ({ code, country: code, cells: [{ usd: 2 }] }));
  const plan = { slug: "pro", href, name: "Pro", cycle: "monthly", coverage: rows.length, saving: null, lowest: { ...rows[0], usd: 2 } };
  renderToStaticMarkup(createElement(product, { model: { plans: [plan], defaultPlan: 0, rows }, rates }));
  renderToStaticMarkup(createElement(keycaps, { overviewHref, activeSlug: "pro", options: [{ ...plan, label: "Pro", minUsd: 2 }], rates }));
  assert.deepEqual(calls, []);
  const direct = links.filter(link => link["data-gs-ui"] === "button" || link.className === "gs-product-plan-link" || link.className?.includes("gs-plan-keycap"));
  assert.deepEqual(direct.map(link => link.href), [href, href, overviewHref, href]);
  for (const link of [direct[1], direct[2]]) link.onFocus!();
  assert.deepEqual(calls, [href, overviewHref]);
  for (const link of direct) {
    assert.equal(link.prefetch, false);
    link.onPointerEnter!();
    link.onFocus!();
  }
  assert.deepEqual(calls, [href, overviewHref, href]);
  const regions = links.filter(link => link.href.includes("#region-"));
  assert.equal(regions.length, rows.length);
  assert.ok(regions.every(link => link.prefetch === false && !link.onPointerEnter && !link.onFocus));
});

test("Chinese plan switcher shows USD without a display quote and CNY when available", () => {
  const { PlanKeycapSwitcher } = load(resolve(import.meta.dirname, "PlanCanvasPricing.tsx"), {
    "next/link": ({ children }: { children: string }) => createElement("a", null, children),
    "next/navigation": { useRouter: () => ({ prefetch() {} }) },
    "./SharePriceModal": () => null,
  });
  const render = (rates: Record<string, number>) => renderToStaticMarkup(createElement(PlanKeycapSwitcher, {
    overviewHref: "/fixture", productSlug: "fixture", activeSlug: "plus", locale: "zh", rates,
    options: [{ slug: "plus", label: "Plus", href: "/fixture/plus", minUsd: 20 }],
  }));
  assert.match(render({ USD: 1 }), /\$20\.00/);
  assert.match(render({ USD: 1, CNY: 7.2 }), /¥144\.00/);
});
