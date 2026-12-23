import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { getPublicPricingProduct } from "../lib/pricing-product-store";
import { getPublicPricingProductCacheTag, PUBLIC_PRICING_CACHE_TAG, PUBLIC_PRICING_NAVIGATION_CACHE_TAG,
  PUBLIC_PRICING_REVALIDATE_SECONDS, PUBLIC_EXCHANGE_RATE_CACHE_TAG, PUBLIC_EXCHANGE_RATE_REVALIDATE_SECONDS } from "../lib/public-pricing-cache";
import { getProductSeoGateMode, getProductRobotsPolicy } from "../lib/product-seo-indexing-policy";
import { getProductSeoQualityAudit } from "../lib/product-seo-quality-data";
import { getPricingDetailPath, getPricingPlanPath, getPricingListPath, getPricingLanguageAlternates } from "../lib/pricing-routes";
import { getPricingPagePlan } from "../lib/pricing-page-facts";
import { getPlanExchangeCurrencies } from "../lib/pricing-detail-fx";
import { resolvePurchaseRates } from "../lib/software-purchase-fx";
import { getLatestUsdExchangeRates } from "../lib/exchange-rates";
import { getSoftwarePurchaseCopy } from "../lib/software-purchase-copy";
import { paidApp, purchaseSource, purchaseStorefronts } from "../lib/software-purchase-scope";
import { getProductInternalLinks } from "../lib/product-internal-links";
import { homepageDisplayRates } from "../lib/homepage-summary";
import { shadowrocketApp } from "../lib/shadowrocket-metadata";
import { planFxRows } from "../lib/plan-canvas";
import { serializeJsonLd } from "../lib/json-ld";
import { prisma } from "../lib/prisma";
import { canvasUiCopy } from "../lib/canvas-ui-copy";
import { ANALYTICS_EVENTS } from "../lib/analytics-events";
import ProductSidebar from "./ProductSidebar";
import MobileProductSwitcher from "./MobileProductSwitcher";
import BrandIcon from "./BrandIcon";
import TrackedLink from "./analytics/TrackedLink";
import SoftwarePurchaseSummary from "./SoftwarePurchaseSummary";
import SoftwarePurchaseTable from "./SoftwarePurchaseTable";
import IpCheckPromoBanner from "./IpCheckPromoBanner";
import ProductInternalLinksSection from "./ProductInternalLinksSection";
import type { PricingDetailPageProps } from "./PricingDetailPage";

type Locale = "zh" | "en";
type Props = PricingDetailPageProps & { locale: Locale };
const readRates = (currencies: string[]) => getLatestUsdExchangeRates(currencies, "fresh");
const recoverRates = (currencies: string[]) => getLatestUsdExchangeRates(currencies, "recovery");
const ratesFor = unstable_cache(readRates,
  ["software-purchase-fx-fresh-v1"], { revalidate: PUBLIC_EXCHANGE_RATE_REVALIDATE_SECONDS,
    tags: [PUBLIC_EXCHANGE_RATE_CACHE_TAG, getPublicPricingProductCacheTag(paidApp.slug)] });
const quality = unstable_cache(() => getProductSeoQualityAudit(paidApp.slug), ["software-purchase-quality", paidApp.slug],
  { revalidate: PUBLIC_PRICING_REVALIDATE_SECONDS, tags: [PUBLIC_PRICING_CACHE_TAG, getPublicPricingProductCacheTag(paidApp.slug)] });
const navigation = unstable_cache(async () => {
  const products = await prisma.product.findMany({
    where: { category: "SOFTWARE", status: "PUBLISHED", plans: { some: {
      status: "PUBLISHED", regionPrices: { some: { status: "PUBLISHED" } },
    } } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { slug: true, name: true, logoUrl: true, officialUrl: true },
  });
  return products.map(row => ({ ...row, category: "software" as const }));
}, ["software-purchase-navigation"], { revalidate: PUBLIC_PRICING_REVALIDATE_SECONDS,
  tags: [PUBLIC_PRICING_CACHE_TAG, PUBLIC_PRICING_NAVIGATION_CACHE_TAG] });

// Only this single-SKU route enters this projection. Managed subscription readers,
// plan histories and the product quality threshold stay on their existing paths.
const snapshot = cache(async (locale: Locale, slug: string, selected?: string) => {
  const product = await getPublicPricingProduct(slug, locale);
  if (!product || product.slug !== paidApp.slug || product.category !== "software" ||
      product.plans.length !== 1 || (selected && selected !== paidApp.plan)) notFound();
  const original = product.plans[0];
  if (original.slug !== paidApp.plan || original.billing !== "one_time") notFound();
  const overview = getPricingDetailPath(locale, "software", slug);
  const child = getPricingPlanPath(locale, "software", slug, original.slug);
  const detail = Boolean(selected);
  const canonical = detail ? child : overview;
  const scope = getPricingPagePlan(original, canonical);
  const allowed = new Set<string>(purchaseStorefronts(slug, original.slug));
  const regions = scope.regions.filter(row => allowed.has(row.code) && row.billingPlatform === "ios" &&
    row.priceType === "list_price" && row.dataQuality === "verified" && row.sourceUrl === purchaseSource(row.code));
  const plan = { ...scope, regions };
  const cached = await ratesFor(getPlanExchangeCurrencies([plan]));
  const { rates, now } = await resolvePurchaseRates(regions, cached, recoverRates);
  const { comparable, pending } = planFxRows(plan, rates, now);
  const incomplete = pending.length > 0 || !comparable.regions.length;
  const copy = getSoftwarePurchaseCopy({ locale, detail, plan: comparable, product, incomplete });
  return { product, plan: comparable, pending, incomplete, detail, canonical, overview, child, copy,
    rates: homepageDisplayRates(rates, now), excluded: scope.regions.length !== regions.length };
});

export async function softwarePurchaseMetadata({ params, locale }: Props): Promise<Metadata> {
  const { slug, plan } = await params;
  const [{ copy, canonical, detail, incomplete, excluded, plan: scoped }, audit] = await Promise.all([
    snapshot(locale, slug, plan), quality(),
  ]);
  const mode = getProductSeoGateMode();
  const gate = getProductRobotsPolicy(locale, audit?.status ?? "hold", mode, "current", slug);
  const robots = detail || incomplete || excluded || !scoped.regions.some(row => row.code === "US")
    ? { index: false, follow: true } : gate;
  const { title, description } = copy;
  return {
    title, description, robots,
    keywords: null,
    alternates: { canonical, ...(robots.index ? { languages: getPricingLanguageAlternates(locale, "software", slug) } : {}) },
    openGraph: { title, description, type: "website", url: canonical },
    twitter: { title, description, card: "summary" },
  };
}

export default async function SoftwarePurchasePage({ params, searchParams, locale }: Props) {
  const { slug, plan: selected } = await params;
  const [{ product, plan, pending, rates, detail, copy, overview, child, incomplete }, nav] =
    await Promise.all([snapshot(locale, slug, selected), navigation()]);
  if ((await searchParams)?.plan) permanentRedirect(overview);
  const basePath = getPricingListPath(locale, "software");
  const zh = locale === "zh";
  const labels = canvasUiCopy[locale];
  const links = getProductInternalLinks(locale, slug);
  const faqTitle = zh ? "Shadowrocket（小火箭）购买常见问题" : "Shadowrocket purchase questions";
  const hero = <div className="gs-product-intro">
    <div className="gs-product-identity">
      <BrandIcon product={product} size="xl" priority decorative />
      <div>
        <h1 className="text-balance">{copy.h1}</h1>
        <p>App Store · {labels.product.regionsCount(plan.regions.length)} · {plan.freshness?.priceCollectedAt || "—"}</p>
      </div>
    </div>
    <p>{copy.description}</p>
    <p>{zh ? "中国大陆商店于 2026-12-19 核验时返回 404，当次未见上架。" : "The mainland China store returned 404 on 2026-12-19. No listing was found at that check."}</p>
    <div className="gs-product-intro-actions">
      <TrackedLink href={shadowrocketApp.url} eventKey={ANALYTICS_EVENTS.CLICK_OFFICIAL} eventName="Open App Store"
        placement="product_hero" buttonKey={product.slug} target="_blank" rel="noopener noreferrer" data-gs-ui="button">
        Apple App Store · {shadowrocketApp.identifier}
      </TrackedLink>
    </div>
  </div>;
  return <div className="gs-public-unified gs-product-scope gs-plan-scope">
    <main className="gs-product-page gs-pricing-layout">
      <div className="gs-pricing-navigation" role="region" aria-label={labels.common.productNavAria}>
        <ProductSidebar products={nav} currentSlug={slug} basePath={basePath} locale={locale} />
        <MobileProductSwitcher products={nav} currentSlug={slug} basePath={basePath} locale={locale} />
      </div>
      <div className="gs-product-content">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(copy.schema) }} />
        <nav className="gs-product-breadcrumb" aria-label={labels.common.breadcrumbAria}>
          <Link href={basePath}>{zh ? "软件价格" : "Software prices"}</Link><span aria-hidden="true">/</span>
          {detail ? <><Link href={overview}>{product.name}</Link><span aria-hidden="true">/</span>
            <span>{zh ? "各区标价" : "Regional prices"}</span></> : <span>{product.name}</span>}
        </nav>
        <SoftwarePurchaseSummary locale={locale} plan={plan} rates={rates} hero={hero}
          href={detail ? "#purchase-table" : child} incomplete={incomplete} />
        <IpCheckPromoBanner locale={locale} productSlug={slug}
          placement={detail ? "pricing_card_banner" : "product_overview_banner"} />
        <SoftwarePurchaseTable locale={locale} plan={plan} pending={pending} rates={rates} detail={detail}
          product={{ slug, brand: product.brand, name: product.name, updatedAt: product.updatedAt }} />
        <div className="gs-product-related">
          {links && <ProductInternalLinksSection cluster={links} showGuides
            guidesHeading={zh ? "购买前检查" : "Before you buy"} page={detail ? "plan" : "overview"} />}
          <section className="gs-canvas-panel gs-canvas-faq" aria-label={faqTitle}>
            <div className="gs-canvas-faq-head"><h2>{faqTitle}</h2></div>
            <div className="gs-canvas-faq-list">
              {copy.faqs.map(({ q, a }, i) => <details key={q} className="gs-canvas-faq-item" open={i === 0}>
                <summary><span>{q}</span></summary><p>{a}</p>
              </details>)}
            </div>
          </section>
        </div>
      </div>
    </main>
  </div>;
}
