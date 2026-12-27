import { ProductCategory } from "@prisma/client";
import { unstable_cache } from "next/cache";
import Link from "next/link";
import { getDbAiPricingProducts } from "../lib/db-ai-pricing";
import { getPricingListCopy } from "../lib/pricing-list-copy";
import type { ProductCategory as PublicProductCategory } from "../lib/public-pricing-model";
import {
  PUBLIC_PRICING_CACHE_TAG,
  PUBLIC_PRICING_LIST_CACHE_TAG,
  PUBLIC_PRICING_REVALIDATE_SECONDS,
} from "../lib/public-pricing-cache";
import type { SiteLocale } from "../lib/site-locale";
import DbAiPricingClient from "./DbAiPricingClient";
import PublicIcon from "./PublicIcon";

const dbCategoryByPublicCategory: Record<
  PublicProductCategory,
  ProductCategory
> = {
  ai: ProductCategory.AI,
  streaming: ProductCategory.STREAMING,
  software: ProductCategory.SOFTWARE,
};

function getCachedPricingListProducts(
  locale: SiteLocale,
  category: PublicProductCategory,
) {
  return unstable_cache(
    () => getDbAiPricingProducts({
      locale,
      categories: [dbCategoryByPublicCategory[category]],
      compactForListing: true,
    }),
    ["public-pricing-list-v3", locale, category],
    {
      revalidate: PUBLIC_PRICING_REVALIDATE_SECONDS,
      tags: [PUBLIC_PRICING_CACHE_TAG, PUBLIC_PRICING_LIST_CACHE_TAG],
    },
  )();
}

function getCachedUnifiedPricingListProducts(locale: SiteLocale) {
  return unstable_cache(
    () => getDbAiPricingProducts({
      locale,
      categories: [ProductCategory.AI, ProductCategory.STREAMING, ProductCategory.SOFTWARE],
      compactForListing: true,
    }),
    ["public-pricing-list-unified-v5", locale],
    {
      revalidate: PUBLIC_PRICING_REVALIDATE_SECONDS,
      tags: [PUBLIC_PRICING_CACHE_TAG, PUBLIC_PRICING_LIST_CACHE_TAG],
    },
  )();
}

async function loadCurrentList(locale: SiteLocale, category: PublicProductCategory, unifiedCanvas: boolean) {
  const cached = unifiedCanvas
    ? await getCachedUnifiedPricingListProducts(locale)
    : await getCachedPricingListProducts(locale, category);
  const now = Date.now();
  return cached.some(product => (product.validThroughMs ?? 0) < now)
    ? await getDbAiPricingProducts({
        locale, compactForListing: true,
        categories: unifiedCanvas
          ? [ProductCategory.AI, ProductCategory.STREAMING, ProductCategory.SOFTWARE]
          : [dbCategoryByPublicCategory[category]],
      })
    : cached;
}

export default async function PricingListPage({
  locale,
  category,
}: {
  locale: SiteLocale;
  category: PublicProductCategory;
}) {
  const canvas = locale === "zh" || locale === "en";
  const unifiedCanvas = canvas;
  const products = await loadCurrentList(locale, category, unifiedCanvas);
  const copy = getPricingListCopy(locale).pages[category];
  const ui = (name: string, legacy: string) => canvas ? name : legacy;

  const content = (
    <div className={ui("gs-public-unified gs-listing", "gs-legacy-pricing mx-auto max-w-6xl overflow-visible px-5 py-12 md:py-14")}>
      {!unifiedCanvas ? (
        <div className={ui("gs-listing-intro", "mb-9 text-center")}>
          {!canvas ? (
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--public-muted)]">
              {copy.eyebrow}
            </p>
          ) : null}

          <h1 className={ui("", "mb-4 text-3xl font-semibold tracking-[-0.025em] text-zinc-950 md:text-4xl dark:text-white")}>
            {copy.title}
          </h1>

          <p className={ui("", "mx-auto max-w-2xl text-base leading-7 text-zinc-500 dark:text-zinc-400")}>
            {copy.description}
          </p>
        </div>
      ) : null}

      <DbAiPricingClient products={products} locale={locale} canvas={canvas} initialCategory={category} showCategoryHeader={unifiedCanvas} />
      {category === "ai" && (locale === "zh" || locale === "en") && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href={`/${locale}/tools/ai-plan-radar`}
            data-gs-ui="card"
            className="gs-listing-card mt-6"
          >
            <span className="flex items-center justify-between gap-3">
              {locale === "zh" ? "AI 订阅套餐与额度规则雷达" : "AI plan and usage limit radar"}
              <PublicIcon name="ArrowRight" size={16} className="shrink-0" />
            </span>
          </Link>
          <Link
            href={`/${locale}/tools/codex-reset`}
            data-gs-ui="card"
            className="gs-listing-card mt-6"
          >
            <span className="flex items-center justify-between gap-3">
              {locale === "zh" ? "Codex 与 Antigravity 额度重置追踪" : "Codex and Antigravity quota resets"}
              <PublicIcon name="ArrowRight" size={16} className="shrink-0" />
            </span>
          </Link>
        </div>
      )}
    </div>
  );
  return canvas ? <div className="gs-public-unified gs-listing-page">
    <link rel="preload" href={new URL("../assets/fonts/web/geosub-price-numerals-700.woff2", import.meta.url).href} as="font" type="font/woff2" crossOrigin="anonymous" />
    {content}
  </div> : content;
}
