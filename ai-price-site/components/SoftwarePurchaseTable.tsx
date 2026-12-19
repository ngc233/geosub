"use client";

import { useState } from "react";
import { canvasIntlLocale, canvasUiCopy } from "../lib/canvas-ui-copy";
import { savingsLabel } from "../lib/homepage-display";
import { planPriceTone, planSaving, planTable, type PendingPrice } from "../lib/plan-canvas";
import { planSavingAmount } from "../lib/purchase-comparison";
import { purchaseSource } from "../lib/software-purchase-scope";
import { formatPublicPrice } from "../lib/public-price-format";
import { getPlanStats, type ProductPlan } from "../lib/public-pricing-model";
import { PublicDisclosure, PublicSegments } from "./PublicControls";
import PublicIcon from "./PublicIcon";
import { useCanvasCurrency } from "./PublicCurrencySelect";
import HomepageCountryFlag from "./HomepageCountryFlag";
import SharePriceModal, { type SharePriceProduct } from "./SharePriceModal";

type Props = {
  locale: "zh" | "en";
  plan: ProductPlan;
  pending: PendingPrice[];
  rates: Record<string, number>;
  detail: boolean;
  product: SharePriceProduct;
};

// Unlike a recurring plan, the price basis here is one store purchase. Keep the
// native quote and capture date visible even when its FX rate cannot be used.
export default function SoftwarePurchaseTable({ locale, plan, rates, pending, detail, product }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [expanded, setExpanded] = useState(detail);
  const { currency, rate } = useCanvasCurrency(locale, rates);
  const { sorted, distribution, activeFilter } = planTable(plan, pending, rate > 0, filter, query, order);
  const { us, lowest, highest } = distribution;
  const money = (usd: number) => formatPublicPrice(usd * rate, currency, canvasIntlLocale(locale));
  const saving = planSavingAmount(plan.billing, lowest?.priceUsd, us?.priceUsd);
  const copy = canvasUiCopy[locale];
  const zh = locale === "zh";
  const preview = !expanded && !query && activeFilter === "all" && order === "asc";
  const shown = preview ? sorted.filter((row, i) => i < 5 || row.code === "US" || row.code === "HK") : sorted;
  const total = plan.regions.length + pending.length;
  return (
    <section className="gs-plan-regions" aria-labelledby="purchase-regions" id="purchase-table">
      <div className="gs-plan-region-heading">
        <h2 id="purchase-regions">{copy.plan.regionsHeading} · {total}</h2>
        <div className="gs-plan-filters">
          {us && <PublicSegments label={copy.plan.filterLabel} value={activeFilter} onChange={setFilter}
            options={[{ value: "all", label: copy.common.all }, { value: "low", label: copy.plan.filterCheaper },
              { value: "high", label: copy.plan.filterHigher }]} />}
          <button type="button" data-gs-ui="button" aria-label={copy.plan.sortToggleAria}
            disabled={plan.regions.length < 2} onClick={() => setOrder(order === "asc" ? "desc" : "asc")}>
            {order === "asc" ? copy.common.sortAsc : copy.common.sortDesc}
            <PublicIcon name={order === "asc" ? "ArrowDown" : "ArrowUp"} size={16} />
          </button>
          <label className="gs-plan-search" data-gs-input>
            <PublicIcon name="Search" size={16} />
            <input type="search" aria-label={copy.plan.searchRegionLabel} placeholder={copy.plan.searchRegionPlaceholder}
              value={query} onChange={event => setQuery(event.target.value)} />
          </label>
        </div>
      </div>
      {detail && !pending.length && lowest && highest && (
        <div className="gs-plan-card-top">
          <p>{copy.plan.purchaseLowest}{lowest.country} {money(lowest.priceUsd)}
            {saving && <> · {copy.plan.oneTimeSaved} {money(saving.usd)}</>}
            {" · "}{zh ? "最高" : "Highest"} · {highest.country} {money(highest.priceUsd)}</p>
          {us && <SharePriceModal unifiedTrigger product={product} plan={plan} stats={getPlanStats(plan)} locale={locale} />}
        </div>
      )}
      <div className="gs-plan-region-panel">
        <div className="gs-plan-row-heading" aria-hidden="true">{copy.plan.cols.map(col => <span key={col}>{col}</span>)}</div>
        <div className="gs-plan-list-viewport">
          {shown.map(row => {
            const percent = row.priceUsd === null ? null : planSaving(row.priceUsd, us?.priceUsd);
            const diff = row.code === "US" ? copy.plan.usBaselineShort
              : percent === null ? "—" : percent === 0 ? copy.plan.sameAsUs : savingsLabel(percent, locale);
            const url = row.sourceUrl === purchaseSource(row.code) ? row.sourceUrl : undefined;
            return <PublicDisclosure key={row.code} title={
              <span className="gs-plan-row" data-country={row.code}>
                <span className="gs-plan-rank">{row.priceUsd === null ? "—" : row.rank}</span>
                <strong><HomepageCountryFlag code={row.code} /> {row.country}
                  <small className="gs-plan-mobile-local">{row.localPrice}</small>
                </strong>
                <span className="gs-plan-row-price" data-tone={row.priceUsd === null ? "baseline" : planPriceTone(row.priceUsd, us?.priceUsd)}>
                  {row.priceUsd === null ? copy.plan.fxPending : money(row.priceUsd)}
                  <small className="gs-plan-mobile-diff">{diff}</small>
                </span>
                <span className="gs-plan-desktop-local">{row.localPrice}</span>
                <span className="gs-plan-comparison"><small>{diff}</small></span>
                <span className="gs-plan-tax">{copy.plan.purchaseTax}</span>
              </span>}>
              <div className="gs-plan-lowest-meta">
                <span>{copy.plan.collectedLabel} {row.lastCheckedAt || "—"}</span>
                <span>{copy.plan.fxLabel} {row.currencyCode === "USD" ? copy.plan.usdOriginal : row.fxRateDate || "—"}</span>
                {url && <a href={url} target="_blank" rel="noopener noreferrer" data-gs-ui="button">
                  Apple · {row.code}<PublicIcon name="ExternalLink" size={16} /></a>}
              </div>
            </PublicDisclosure>;
          })}
          {!shown.length && <p className="gs-plan-table-footer" role="status">{zh ? "没有匹配的地区" : "No matching regions"}</p>}
        </div>
        {shown.length < sorted.length && <div className="gs-plan-table-footer">
          <button type="button" data-gs-ui="button" onClick={() => setExpanded(true)}>
            {zh ? `展开全部 ${total} 个地区` : `View all ${total} regions`}
          </button>
        </div>}
      </div>
    </section>
  );
}
