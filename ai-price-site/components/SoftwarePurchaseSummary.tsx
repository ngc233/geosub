"use client";

import type { ReactNode } from "react";
import type { ProductPlan, RegionPrice } from "../lib/public-pricing-model";
import { ANALYTICS_EVENTS, ANALYTICS_PLACEMENTS } from "../lib/analytics-events";
import { getBillingCycleLabel } from "../lib/billing-cycle-label";
import { canvasIntlLocale, canvasUiCopy } from "../lib/canvas-ui-copy";
import { supportedDisplayCurrencies } from "../lib/display-currency";
import { formatPublicPrice } from "../lib/public-price-format";
import HomepageCountryFlag from "./HomepageCountryFlag";
import PublicCurrencySelect, { useCanvasCurrency, usePageDisplayRates } from "./PublicCurrencySelect";
import PublicIcon from "./PublicIcon";
import PublicPriceNumber from "./PublicPriceNumber";
import TrackedLink from "./analytics/TrackedLink";

/** Receives only comparable rows, in full-precision USD order, from planFxRows. */
export default function SoftwarePurchaseSummary({
  locale,
  plan,
  rates,
  hero,
  href,
  incomplete,
}: {
  locale: "zh" | "en";
  plan: ProductPlan;
  rates: Record<string, number>;
  hero: ReactNode;
  href: string;
  incomplete: boolean;
}) {
  usePageDisplayRates(rates);
  const { preferred, currency, rate } = useCanvasCurrency(locale, rates);
  const options = supportedDisplayCurrencies.filter((code) => code === "USD" || rates[code] > 0);
  const zh = locale === "zh";
  const jumpsToTable = href.startsWith("#");
  const intlLocale = canvasIntlLocale(locale);
  const [lowest] = plan.regions;
  const us = plan.regions.find((row) => row.code === "US");
  const hk = plan.regions.find((row) => row.code === "HK");
  const money = (usd: number) => formatPublicPrice(usd * rate, currency, intlLocale);
  const priceFont = /[a-z]/i.test(money(0)) ? "latin" : "numerals";
  const pending = zh ? "暂无可比价格" : "No comparable price";

  // Subtract before conversion and presentation. A missing US quote is never
  // replaced with the minimum, and sub-cent differences are not shown as zero.
  function vsUS(row: RegionPrice) {
    if (!us || row.code === "US") return null;
    const delta = row.priceUsd - us.priceUsd;
    if (delta === 0) return zh ? "与美区同价" : "Same as the US";
    const difference = Math.abs(delta);
    const amount = difference * rate < 0.01
      ? (zh ? "不足" : "under ") + formatPublicPrice(0.01, currency, intlLocale)
      : money(difference);
    if (zh) return `比美区${delta < 0 ? "低" : "高"} ${amount}`;
    return `${amount} ${delta < 0 ? "less" : "more"} than the US`;
  }

  function storefront(label: string, row?: RegionPrice) {
    const difference = row && row.code !== lowest?.code ? vsUS(row) : null;
    return (
      <p>
        <strong>{label}</strong>{" "}
        {row ? (
          <>
            {row.localPrice}
            {row.currencyCode !== currency && <> ≈ {money(row.priceUsd)}</>}
            {difference && <> · {difference}</>}
          </>
        ) : pending}
      </p>
    );
  }

  return (
    <section className="gs-product-hero" data-price-font={priceFont}>
      {hero}
      <aside className="gs-product-conclusion">
        <div className="gs-product-conclusion-tools">
          <span className="gs-product-conclusion-kicker">
            {getBillingCycleLabel(plan.billing, locale)}
          </span>
          <PublicCurrencySelect displayCurrency={currency} locale={locale} options={options} />
        </div>
        {lowest ? (
          <>
            <h2>
              {zh ? "可比地区最低价" : "Lowest comparable price"} ·{" "}
              <HomepageCountryFlag code={lowest.code} /> {lowest.country}
            </h2>
            <div className="gs-product-headline-price" data-tone={us && lowest.priceUsd < us.priceUsd ? "low" : "baseline"}>
              <PublicPriceNumber value={lowest.priceUsd * rate} currency={currency} locale={intlLocale} size="hero" changeKey={currency} />
            </div>
            <p>
              {zh ? "当地标价" : "Store price"} {lowest.localPrice}
              {us && us.code !== lowest.code && <> · {vsUS(lowest)}</>}
            </p>
            {storefront(zh ? "美区" : "US", us)}
            {storefront(zh ? "港区" : "Hong Kong", hk)}
          </>
        ) : <h2>{pending}</h2>}
        {incomplete && (
          <p>{zh ? "仅比较汇率可用的地区，其他地区可在详情查看原价。" : "Only regions with current exchange rates are compared. See details for other local prices."}</p>
        )}
        {currency !== preferred && <p role="status">{canvasUiCopy[locale].common.fxFallbackStatus(preferred)}</p>}
        <TrackedLink
          href={href}
          eventKey={jumpsToTable ? ANALYTICS_EVENTS.CLICK_INTERNAL_LINK : ANALYTICS_EVENTS.SELECT_PLAN}
          buttonKey={jumpsToTable ? `${plan.slug}_regions` : plan.slug}
          placement={jumpsToTable ? ANALYTICS_PLACEMENTS.PLAN_DETAIL : ANALYTICS_PLACEMENTS.PRODUCT_OVERVIEW}
          source="software_purchase_summary"
          data-gs-ui="button"
          data-gs-variant="primary"
        >
          {zh ? "查看全部地区价格" : "View all regional prices"}
          <PublicIcon name="ArrowRight" size={16} />
        </TrackedLink>
      </aside>
    </section>
  );
}
