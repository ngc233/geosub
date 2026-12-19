import { getPlanSearchIntentCopy } from "./plan-search-intent.ts";
import { getPlanDisplayName } from "./pricing-labels.ts";
import { getPricingChannelLabel } from "./pricing-page-facts.ts";
import { getPricingProductOverviewCopy } from "./pricing-product-overview-copy.ts";
import { getPricingDetailPageCopy } from "./pricing-detail-page-copy.ts";
import { getPricingDetailSeoCopy } from "./pricing-detail-seo-copy.ts";
import { getPricingDetailPath, getPricingPlanPath } from "./pricing-routes.ts";
import {
  buildPricingStructuredData,
  buildProductOverviewStructuredData,
  type PricingFaq,
} from "./pricing-seo.ts";
import { getProductEditorialContent } from "./product-editorial-content.ts";
import { getProductOverviewSearchFaqs } from "./product-overview-search-intent.ts";
import {
  formatUsd,
  getPlanStats,
  type ProductPlan,
  type SubscriptionProduct,
} from "./public-pricing-model.ts";

/** The caller has already applied the storefront and FX checks. Never read a
 * second set of prices from the product when composing metadata or JSON-LD. */
export function getSoftwarePurchaseCopy({
  product, plan, locale, detail, incomplete,
}: {
  product: SubscriptionProduct;
  plan: ProductPlan;
  locale: "zh" | "en";
  detail: boolean;
  incomplete: boolean;
}) {
  const scopedProduct = { ...product, plans: [plan] };
  const regionCount = plan.regions.length;
  const stats = !incomplete && regionCount ? getPlanStats(plan) : null;
  const input = {
    productName: product.name,
    productSlug: product.slug,
    planName: plan.name,
    oneTimeOnly: true,
    locale,
    stats,
    regionCount,
    billingChannel: regionCount ? getPricingChannelLabel(plan) : "App Store",
  };
  const overviewFaqs = getProductOverviewSearchFaqs({ locale, product: scopedProduct, oneTimeOnly: true });
  // The first overview question concerns the minimum. With partial FX the
  // table can still explain the purchase and compare an available pair.
  const [, ...topics] = overviewFaqs;
  if (!detail) {
    const overview = getPricingProductOverviewCopy({ ...input, planCount: 1 });
    const { metadataTitle: title, pageTitle: h1, description } = overview;
    const faqs = incomplete ? topics : overviewFaqs;
    const path = getPricingDetailPath(locale, product.category, product.slug);
    const schema = buildProductOverviewStructuredData({
      locale, path, title: h1, description, product: scopedProduct, faqs,
    });
    return { title, description, h1, faqs, schema };
  }

  const { pageTitle: h1 } = getPricingDetailPageCopy(input);
  const { title, description } = getPricingDetailSeoCopy(input);
  const content = getProductEditorialContent(locale, product.slug, plan.slug);
  const path = getPricingPlanPath(locale, product.category, product.slug, plan.slug);
  const intent = getPlanSearchIntentCopy({
    ...input,
    canonicalPath: path,
    displayName: getPlanDisplayName(product.name, plan.name),
    billing: plan.billing,
    platformLabel: input.billingChannel,
    lowestCountry: stats?.minRegion.country,
    lowestPrice: stats ? formatUsd(stats.minRegion.priceUsd) : null,
    content,
  });
  // The table explains purchase scope in its own app-identity answer. Reuse
  // the regional comparison and dated availability notes without duplicates.
  const faqs: PricingFaq[] = intent
    ? [...intent.faqs, ...topics.slice(1).filter(({ q }) => !intent.faqs.some((faq) => faq.q === q))]
    : topics;
  const schema = buildPricingStructuredData({
    locale, path, title: h1, description, product: scopedProduct, plan, faqs,
  });
  return { title, description, h1, faqs, schema };
}
