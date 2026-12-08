import { ProductCategory } from "@prisma/client";
import { prisma } from "./prisma.ts";
import {
  scoreProductSeoQuality,
  type ProductSeoQualityResult,
} from "./seo-page-quality.ts";
import { getProductSeoEffectiveCopy } from "./product-seo-effective-copy.ts";
import {
  getPlanEditorialIndexingStatus,
  getProductEditorialCoverage,
} from "./product-editorial-content.ts";
import { readAdminReadModel } from "./admin-read-model-cache.ts";
import {
  classifyProductPlanPrices,
  type CanonicalBillingPlatform,
} from "./price-quality-classifier.ts";

type TaxGapRow = {
  product_id: string;
  billing_platform: string;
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
  canonicalBillingPlatform?: CanonicalBillingPlatform;
  path: string;
  editPath: string;
  planCount: number;
  currentPlanCount: number;
  legacyPlanCount: number;
  priceCount: number;
  countryCount: number;
  stalePriceCount: number;
  taxGapCount: number;
  deterministicErrorCount?: number;
  publishedOutlierCount?: number;
  verifiedOfficialExtremeCount?: number;
  expiredExceptionCount?: number;
  outlierPlanCount?: number;
  completeSeoLocaleCount: number;
  requiredSeoLocaleCount: number;
};

const requiredProductSeoLocales = ["ZH", "EN"] as const;

function isCompleteProductSeoMeta(meta: {
  title: string;
  description: string | null;
  h1: string | null;
  canonicalUrl: string | null;
}) {
  const titleLength = meta.title.trim().length;
  const descriptionLength = meta.description?.trim().length || 0;
  const h1Length = meta.h1?.trim().length || 0;

  return (
    titleLength >= 10 &&
    titleLength <= 65 &&
    descriptionLength >= 70 &&
    descriptionLength <= 180 &&
    h1Length >= 10 &&
    Boolean(meta.canonicalUrl?.trim())
  );
}

function countDuplicatePlanGroups(plans: Array<{ name: string }>) {
  const counts = new Map<string, number>();
  for (const plan of plans) {
    const key = plan.name.trim().toLocaleLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.values()].filter((count) => count > 1).length;
}

export function countPublishedOutliers(
  productSlug: string,
  plans: Array<{
    slug: string;
    regionPrices: Array<{
      priceUsd: unknown;
      localPrice?: unknown;
      currency?: string | null;
      billingPlatform: CanonicalBillingPlatform;
      dataQuality?: string | null;
      country?: { code: string } | null;
    }>;
  }>,
  now = new Date(),
) {
  return classifyProductPlanPrices({
    productSlug,
    now,
    plans: plans.map((plan) => ({
      slug: plan.slug,
      regionPrices: plan.regionPrices.map((price) => ({
        countryCode: price.country?.code || "",
        priceUsd: price.priceUsd,
        localPrice: price.localPrice,
        currency: price.currency,
        dataQuality: price.dataQuality,
        billingPlatform: price.billingPlatform,
      })),
    })),
  });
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
              in: [...requiredProductSeoLocales],
            },
            status: "PUBLISHED",
          },
        },
        plans: {
          where: {
            status: "PUBLISHED",
          },
          select: {
            slug: true,
            name: true,
            description: true,
            regionPrices: {
              where: {
                status: "PUBLISHED",
                billingPlatform: {
                  in: ["IOS", "WEB"],
                },
              },
              select: {
                countryId: true,
                country: {
                  select: {
                    code: true,
                  },
                },
                billingPlatform: true,
                localPrice: true,
                currency: true,
                priceUsd: true,
                dataQuality: true,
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
        UPPER(price.billing_platform::text) AS billing_platform,
        COUNT(DISTINCT price.country_id) FILTER (
          WHERE tax.id IS NULL
        )::int AS missing_tax_profile_count
      FROM region_prices price
      JOIN plans plan
        ON plan.id = price.plan_id
       AND plan.status::text = 'published'
      LEFT JOIN country_tax_profiles tax
        ON tax.country_id = price.country_id
       AND tax.status = 'active'
      WHERE price.status::text = 'published'
        AND price.billing_platform::text = 'ios'
      GROUP BY price.product_id, UPPER(price.billing_platform::text)
    `,
    prisma.$queryRaw<Array<{ current_time: Date }>>`
      SELECT NOW() AS current_time
    `,
  ]);

  const taxGapByProductPlatform = new Map(
    taxGapRows.map((row) => [
      `${row.product_id}:${row.billing_platform}`,
      row.missing_tax_profile_count,
    ]),
  );
  const databaseNow = databaseClockRows[0].current_time;
  const staleBefore = databaseNow.getTime() - 14 * 24 * 60 * 60 * 1000;

  return products
    .map((product) => {
      const meta = product.seoMetas.find((item) => item.locale === "ZH");
      const completeSeoLocaleCount = new Set(
        product.seoMetas
          .filter(isCompleteProductSeoMeta)
          .map((item) => item.locale),
      ).size;

      const normalizedPlans = product.plans.map((plan) => ({
        ...plan,
        regionPrices: plan.regionPrices.filter(
          (price): price is typeof price & { billingPlatform: CanonicalBillingPlatform } =>
            price.billingPlatform === "IOS" || price.billingPlatform === "WEB",
        ),
      }));

      const priceQuality = countPublishedOutliers(
        product.slug,
        normalizedPlans,
        databaseNow,
      );
      const canonicalPlatform = priceQuality.canonicalPlatform;
      const planSelectedPrices = normalizedPlans.map((plan) => {
        const planPlatform = priceQuality.planPlatforms[plan.slug] || canonicalPlatform;
        return plan.regionPrices.filter((price) => price.billingPlatform === planPlatform);
      });
      const pricedPlanCount = planSelectedPrices.filter((rows) => rows.length > 0).length;
      const prices = planSelectedPrices.flat();
      const countryCount = new Set(prices.map((price) => price.countryId)).size;
      const stalePriceCount = prices.filter(
        (price) =>
          !price.lastCheckedAt ||
          price.lastCheckedAt.getTime() < staleBefore,
      ).length;
      // App Store tax profiles apply only to IOS countries; numerator & denominator must match.
      const iosCountryCount = new Set(
        prices
          .filter((price) => price.billingPlatform === "IOS")
          .map((price) => price.countryId),
      ).size;
      const taxGapCount =
        iosCountryCount > 0
          ? taxGapByProductPlatform.get(`${product.id}:IOS`) || 0
          : 0;
      const legacyPlanCount = product.plans.filter(
        (plan) =>
          getPlanEditorialIndexingStatus(product.slug, plan.slug) === "legacy",
      ).length;
      const currentPlanCount = product.plans.length - legacyPlanCount;
      const effectiveCopy = getProductSeoEffectiveCopy({
        productName: product.name,
        countryCount,
        configuredTitle: meta?.title,
        configuredDescription: meta?.description,
        configuredH1: meta?.h1,
      });
      const editorialCoverage = getProductEditorialCoverage(
        product.slug,
        product.plans.map((plan) => plan.slug),
      );
      const quality = scoreProductSeoQuality({
        title: effectiveCopy.title,
        description: effectiveCopy.description,
        h1: effectiveCopy.h1,
        officialUrl: product.officialUrl,
        productDescription: editorialCoverage.summary,
        publishedPlanCount: product.plans.length,
        pricedPlanCount,
        describedPlanCount: editorialCoverage.describedPlanCount,
        publishedPriceCount: prices.length,
        publishedCountryCount: countryCount,
        taxEvaluatedCountryCount: iosCountryCount,
        stalePriceCount,
        missingTaxProfileCount: taxGapCount,
        duplicatePlanGroupCount: countDuplicatePlanGroups(product.plans),
        deterministicErrorCount: priceQuality.deterministicErrorCount,
        publishedOutlierCount: priceQuality.statisticalOutlierCount,
        outlierPlanCount: priceQuality.outlierPlanCount,
        verifiedOfficialExtremeCount: priceQuality.verifiedOfficialExtremeCount,
        requiredSeoLocaleCount: requiredProductSeoLocales.length,
        completeSeoLocaleCount,
      });

      return {
        id: product.id,
        slug: product.slug,
        title: product.name,
        category: product.category,
        canonicalBillingPlatform: canonicalPlatform,
        path: `/${product.category === ProductCategory.STREAMING ? "zh/streaming-pricing" : product.category === ProductCategory.SOFTWARE ? "zh/software-pricing" : "zh/ai-pricing"}/${product.slug}`,
        editPath: `/admin/products/${product.id}/edit`,
        planCount: product.plans.length,
        currentPlanCount,
        legacyPlanCount,
        priceCount: prices.length,
        countryCount,
        stalePriceCount,
        taxGapCount,
        deterministicErrorCount: priceQuality.deterministicErrorCount,
        publishedOutlierCount: priceQuality.statisticalOutlierCount,
        verifiedOfficialExtremeCount: priceQuality.verifiedOfficialExtremeCount,
        expiredExceptionCount: priceQuality.expiredExceptionCount,
        outlierPlanCount: priceQuality.outlierPlanCount,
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
