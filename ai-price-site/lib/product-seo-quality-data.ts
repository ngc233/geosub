import { getCurrentPlanName } from "./current-plan-names.ts";
import { listingPriceDisposition, publicPriceMaxAge, paidAppScopeValid } from "./current-price-eligibility.ts";
import { getTaiwanPlanOffer, isProductIndexReleaseHeld } from "./product-seo-indexing-policy.ts";
import { ProductCategory } from "@prisma/client";
import { prisma } from "./prisma.ts";
import {
  countPlanPriceOutliers,
  scoreProductSeoQuality,
  type ProductSeoQualityResult,
} from "./seo-page-quality.ts";
import { getProductSeoEffectiveCopy, isCompleteProductSeoMeta } from "./product-seo-effective-copy.ts";
import { getLowestOverviewPriceFact, getPrimaryProductBillingPlatform } from "./pricing-product-overview-copy.ts";
import { getLocalizedCountryName } from "./country-name.ts";
import { selectCurrentOrLegacyPlans } from "./current-plan-scope.ts";
import {
  getPlanEditorialIndexingStatus,
  getProductEditorialCoverage,
} from "./product-editorial-content.ts";
import { readAdminReadModel } from "./admin-read-model-cache.ts";

type TaxGapRow = {
  product_id: string;
  missing_tax_profile_count: number;
};

type ProductSeoQualityQuery = {
  slug?: string;
  take?: number;
};

export type ProductSeoQualityAudit = ProductSeoQualityResult & {
  id: string;
  slug: string;
  title: string;
  category: string;
  path: string;
  editPath: string;
  planCount: number;
  currentPlanCount: number;
  taiwanPaths?: string[];
  taiwanOffers?: { path: string; amount: number }[];
  legacyPlanCount: number;
  priceCount: number;
  countryCount: number;
  stalePriceCount: number;
  taxGapCount: number;
  completeSeoLocaleCount: number;
  requiredSeoLocaleCount: number;
};

const requiredProductSeoLocales = [
  { database: "ZH", site: "zh" },
  { database: "EN", site: "en" },
] as const;

function countDuplicatePlanGroups(plans: Array<{ name: string }>) {
  const counts = new Map<string, number>();
  for (const plan of plans) {
    const key = plan.name.trim().toLocaleLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.values()].filter((count) => count > 1).length;
}

function countPublishedOutliers(
  plans: Array<{ regionPrices: Array<{ priceUsd: unknown }> }>,
  primaryPlatform: "ios" | "web" | null,
) {
  return plans.reduce((total, plan) => {
    const prices = plan.regionPrices
      .map((price) => Number(price.priceUsd))
      .filter(Number.isFinite);
    return total + countPlanPriceOutliers(prices, primaryPlatform);
  }, 0);
}

export async function getProductSeoQualityAudits({
  slug,
  take,
}: ProductSeoQualityQuery = {}): Promise<ProductSeoQualityAudit[]> {
  const [products, taxGapRows, databaseClockRows] = await Promise.all([
    prisma.product.findMany({
      where: {
        status: "PUBLISHED",
        ...(slug ? { slug } : {}),
      },
      include: {
        seoMetas: {
          where: {
            locale: {
              in: requiredProductSeoLocales.map(({ database }) => database),
            },
            status: "PUBLISHED",
            planId: null,
            articleId: null,
            categoryId: null,
          },
          orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        },
        plans: {
          where: {
            status: "PUBLISHED",
          },
          orderBy: { sortOrder: "asc" },
          select: {
            slug: true,
            name: true,
            billingCycle: true,
            status: true,
            regionPrices: {
              where: {
                status: "PUBLISHED",
                billingPlatform: { in: ["IOS", "WEB"] },
              },
              select: {
                countryId: true,
                status: true, dataQuality: true, priceType: true, confidenceScore: true,
                localPrice: true, currency: true,
                billingPlatform: true,
                country: { select: { code: true, nameZh: true, nameEn: true } },
                priceUsd: true,
                lastCheckedAt: true,
              },
            },
          },
        },
      },
      orderBy: {
        updatedAt: "desc",
      },
      ...(take ? { take } : {}),
    }),
    prisma.$queryRaw<TaxGapRow[]>`
      SELECT
        price.product_id,
        COUNT(DISTINCT price.country_id) FILTER (
          WHERE tax.id IS NULL
        )::int AS missing_tax_profile_count
      FROM region_prices price
      JOIN plans plan
        ON plan.id = price.plan_id
       AND plan.status = 'published'
      LEFT JOIN country_tax_profiles tax
        ON tax.country_id = price.country_id
       AND tax.status = 'active'
      WHERE price.status::text = 'published'
        AND price.billing_platform::text = 'ios'
      GROUP BY price.product_id
    `,
    prisma.$queryRaw<Array<{ current_time: Date }>>`
      SELECT NOW() AS current_time
    `,
  ]);

  const taxGapByProduct = new Map(
    taxGapRows.map((row) => [row.product_id, row.missing_tax_profile_count]),
  );
  const staleBefore =
    databaseClockRows[0].current_time.getTime() - 14 * 24 * 60 * 60 * 1000;

  return products
    .map((product) => {
      const primaryPlatform = getPrimaryProductBillingPlatform(
        product.plans.flatMap((plan) => plan.regionPrices.map((price) => price.billingPlatform)),
      );
      const plans = product.plans.map((plan) => ({
        ...plan,
        regionPrices: plan.regionPrices.filter(
          (price) => price.billingPlatform.toLowerCase() === primaryPlatform,
        ),
      }));
      const prices = plans.flatMap((plan) => plan.regionPrices);
      const countryCount = new Set(prices.map((price) => price.countryId)).size;
      const stalePriceCount = prices.filter(
        (price) =>
          !price.lastCheckedAt ||
          price.lastCheckedAt.getTime() < staleBefore,
      ).length;
      const taxGapCount = primaryPlatform === "ios" ? taxGapByProduct.get(product.id) || 0 : 0;
      const legacyPlanCount = product.plans.filter(
        (plan) =>
          getPlanEditorialIndexingStatus(product.slug, plan.slug) === "legacy",
      ).length;
      const currentPlanCount = product.plans.length - legacyPlanCount;
      // Keep ineligible rows in the quality audit. Exclude them only from public price claims.
      const maxAge = publicPriceMaxAge(product.slug);
      const overviewPlans = selectCurrentOrLegacyPlans(
        plans.map(plan => ({
          ...plan,
          name: getCurrentPlanName(product.slug, plan.slug, plan.name),
          regionPrices: plan.regionPrices.filter(price =>
            listingPriceDisposition(product.slug, plan, price, databaseClockRows[0].current_time.getTime(), maxAge) === "current"),
        })).filter((plan) => plan.regionPrices.length > 0 && (product.slug !== "shadowrocket"
          || paidAppScopeValid(plan.slug, plan.billingCycle.toLowerCase(), plan.regionPrices.map(row => row.country.code)))),
        (plan) => getPlanEditorialIndexingStatus(product.slug, plan.slug) === "current",
      );
      const overviewCountries = new Map(overviewPlans.flatMap((plan) =>
        plan.regionPrices.map(({ country }) => [country.code, country] as const),
      ));
      const lowest = getLowestOverviewPriceFact(product.name, overviewPlans.map((plan) => ({
        name: plan.name,
        billing: plan.billingCycle.toLowerCase(),
        regions: plan.regionPrices.map(({ country, priceUsd }) => ({
          code: country.code,
          country: country.code,
          priceUsd: Number(priceUsd),
        })),
      })));
      const localizedSeo = requiredProductSeoLocales.map(({ database, site }) => {
        const country = lowest ? overviewCountries.get(lowest.country) : undefined;
        const generated = getProductSeoEffectiveCopy({
          locale: site,
          category: product.category,
          slug: product.slug,
          productName: product.name,
          billingChannel: primaryPlatform === "web" ? "Web" : "App Store",
          planCount: overviewPlans.length,
          oneTimeOnly: overviewPlans.length > 0 &&
            overviewPlans.every((plan) => plan.billingCycle === "ONE_TIME"),
          regionCount: overviewCountries.size,
          lowest: lowest && country ? {
            ...lowest,
            country: getLocalizedCountryName({
              code: country.code,
              locale: site,
              nameZh: country.nameZh,
              nameEn: country.nameEn,
            }),
          } : null,
        });
        const configured = product.seoMetas.find((item) => item.locale === database);
        return {
          generated,
          configured,
          complete: isCompleteProductSeoMeta(configured, generated, site),
        };
      });
      const completeSeoLocaleCount = localizedSeo.filter(({ complete }) => complete).length;
      const [chineseSeo] = localizedSeo;
      const searchCopy = chineseSeo.configured ?? chineseSeo.generated;
      const editorialCoverage = getProductEditorialCoverage(
        product.slug,
        product.plans.map((plan) => plan.slug),
      );
      const quality = scoreProductSeoQuality({
        title: searchCopy.title,
        description: searchCopy.description,
        h1: searchCopy.h1,
        officialUrl: product.officialUrl,
        productDescription: editorialCoverage.summary,
        publishedPlanCount: product.plans.length,
        describedPlanCount: editorialCoverage.describedPlanCount,
        publishedPriceCount: prices.length,
        publishedCountryCount: countryCount,
        stalePriceCount,
        missingTaxProfileCount: taxGapCount,
        duplicatePlanGroupCount: countDuplicatePlanGroups(product.plans),
        publishedOutlierCount: countPublishedOutliers(plans, primaryPlatform),
        requiredSeoLocaleCount: requiredProductSeoLocales.length,
        completeSeoLocaleCount,
      });

      const taiwanOffers = product.category === ProductCategory.AI
        ? product.plans.flatMap(plan => {
          const offer = getTaiwanPlanOffer({
            path: `/zh-tw/ai-pricing/${product.slug}/${plan.slug}`,
            productStatus: product.status, planStatus: plan.status,
            editorialStatus: getPlanEditorialIndexingStatus(product.slug, plan.slug),
            billing: plan.billingCycle, prices: plan.regionPrices, now: databaseClockRows[0].current_time,
          });
          return offer ? [offer] : [];
        }) : [];
      const taiwanPaths = quality.status === "indexable" && !isProductIndexReleaseHeld(product.slug)
        ? taiwanOffers.map(offer => offer.path) : [];

      return {
        taiwanPaths, taiwanOffers,
        id: product.id,
        slug: product.slug,
        title: product.name,
        category: product.category,
        path: `/${product.category === ProductCategory.STREAMING ? "zh/streaming-pricing" : product.category === ProductCategory.SOFTWARE ? "zh/software-pricing" : "zh/ai-pricing"}/${product.slug}`,
        editPath: `/admin/products/${product.id}/edit`,
        planCount: product.plans.length,
        currentPlanCount,
        legacyPlanCount,
        priceCount: prices.length,
        countryCount,
        stalePriceCount,
        taxGapCount,
        completeSeoLocaleCount,
        requiredSeoLocaleCount: requiredProductSeoLocales.length,
        ...quality,
      };
    })
    .sort((a, b) => a.score - b.score);
}

export async function getCachedProductSeoQualityAudits(
  query: ProductSeoQualityQuery = {},
): Promise<ProductSeoQualityAudit[]> {
  const slug = query.slug?.trim().toLowerCase() || "all";
  const take = query.take && query.take > 0 ? Math.trunc(query.take) : "all";

  return readAdminReadModel(
    `product-seo-quality:${slug}:${take}`,
    () => getProductSeoQualityAudits(query),
    15_000,
  );
}

export async function getProductSeoQualityAudit(slug: string) {
  const audits = await getProductSeoQualityAudits({ slug, take: 1 });
  return audits[0] || null;
}
