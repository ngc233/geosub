import Link from "next/link";
import { getPublicPricingProduct } from "../lib/pricing-product-store";
import { minimumSearchPrice } from "../lib/public-chrome-search";
import { getLatestUsdExchangeRates } from "../lib/exchange-rates";
import { getPlanExchangeCurrencies } from "../lib/pricing-detail-fx";
import { homepageDisplayRates } from "../lib/homepage-summary";
import { getGuideArticleUiCopy } from "../lib/guide-hub-copy";
import { guidePriceLinks, type GuideLink } from "../lib/guide-presentation";
import type { CanvasLocale } from "../lib/canvas-ui-copy";
import GuidePrice from "./GuidePrice";

async function readRelatedPrices(links: GuideLink[], locale: CanvasLocale) {
  const candidates = guidePriceLinks(links, locale as "zh" | "en");
  if (!candidates.length) return null;
  try {
    const products = await Promise.all(candidates.map(link => getPublicPricingProduct(link.productSlug, locale)));
    const currencies = getPlanExchangeCurrencies(products.flatMap(product => product?.plans ?? []));
    const snapshots = await getLatestUsdExchangeRates(currencies);
    const fxNow = new Date();
    const rows = candidates.flatMap((link, i) => {
      const product = products[i];
      const price = product && minimumSearchPrice(product, link.planSlug, locale, snapshots, fxNow);
      return price ? [{ link, price }] : [];
    });
    if (!rows.length) return null;
    const rates = homepageDisplayRates(snapshots, fxNow);
    return { rows, rates };
  } catch (error) {
    console.error("guide_related_prices_unavailable", error instanceof Error ? "Error" : typeof error);
    return null;
  }
}

export default async function GuideRelatedPrices({
  links,
  locale = "zh",
}: {
  links: GuideLink[];
  locale?: CanvasLocale;
}) {
  const result = await readRelatedPrices(links, locale);
  if (!result) return null;
  const { rows, rates } = result;
  const uiCopy = getGuideArticleUiCopy(locale);
  return (
    <section className="gs-guide-prices p-3.5">
      <h2 className="mt-1 mx-2.5 mb-1.5">{uiCopy.relatedPricesHeading}</h2>
      {rows.map(({ link, price }) => (
        <Link
          key={link.href}
          href={link.href}
          className="gs-guide-price-row flex justify-between items-center gap-2.5 p-2.5"
        >
          <span className="flex flex-col gap-0.5 min-w-0">
            <strong className="font-semibold">{link.title}</strong>
            <small>
              {uiCopy.lowestPrefix}
              {price.country}
            </small>
          </span>
          <GuidePrice usd={price.usd} cycle={price.cycle} rates={rates} locale={locale} />
        </Link>
      ))}
      <p className="mt-1.5 mx-2.5 mb-0.5">{uiCopy.relatedPricesNote}</p>
    </section>
  );
}
