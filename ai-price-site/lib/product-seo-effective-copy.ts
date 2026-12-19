import { getPricingProductOverviewCopy } from "./pricing-product-overview-copy.ts";
import { getPricingDetailPath } from "./pricing-routes.ts";

type ProductSeoLocale = "zh" | "en";

type ProductSeoMeta = {
  title: string;
  description: string | null;
  h1: string | null;
  canonicalUrl: string | null;
};

const chineseText = /\p{Script=Han}/u;

export function isCompleteProductSeoMeta(
  configured: ProductSeoMeta | undefined,
  generated: ProductSeoMeta & { canonicalUrl: string },
  locale: ProductSeoLocale,
) {
  const meta = configured ?? generated;
  const canonicalPath = generated.canonicalUrl;
  const title = meta.title.trim();
  const description = meta.description?.trim() || "";
  const h1 = meta.h1?.trim() || "";
  const canonical = meta.canonicalUrl?.trim();
  const matchesLanguage = (text: string) => locale === "zh"
    ? chineseText.test(text)
    : /[A-Za-z]/.test(text) && !chineseText.test(text);

  return (
    title.length >= 10 && title.length <= 65 &&
    description.length >= 70 && description.length <= 180 &&
    h1.length >= 10 &&
    (canonical === canonicalPath || canonical === `https://geosub.org${canonicalPath}`) &&
    [title, description, h1].every(matchesLanguage)
  );
}

export function getProductSeoEffectiveCopy({
  category,
  slug,
  ...input
}: Parameters<typeof getPricingProductOverviewCopy>[0] & {
  category: string;
  slug: string;
  locale: ProductSeoLocale;
}) {
  const copy = getPricingProductOverviewCopy({ ...input, productSlug: slug });
  return {
    title: copy.metadataTitle,
    description: copy.description,
    h1: copy.pageTitle,
    canonicalUrl: getPricingDetailPath(input.locale, category, slug),
  };
}
