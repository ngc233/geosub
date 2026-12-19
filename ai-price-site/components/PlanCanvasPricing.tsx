"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ProductPlan, RegionPrice } from "../lib/public-pricing-model";
import { getPlanStats } from "../lib/public-pricing-model";
import { planTable, planSaving, planPriceTone, type PendingPrice, type planWorkHours } from "../lib/plan-canvas";
import { formatPublicPrice } from "../lib/public-price-format";
import { formatPublicDate } from "../lib/public-date";
import {
  canvasIntlLocale,
  canvasUiCopy,
  type CanvasLocale,
} from "../lib/canvas-ui-copy";
import { savingsLabel } from "../lib/homepage-display";
import PublicCurrencySelect, { useCanvasCurrency, usePageDisplayRates } from "./PublicCurrencySelect";
import { PublicDisclosure, PublicExpandButton, PublicSegments } from "./PublicControls";
import PublicPriceNumber from "./PublicPriceNumber";
import PublicIcon from "./PublicIcon";
import HomepageCountryFlag from "./HomepageCountryFlag";
import SharePriceModal, { type SharePriceProduct } from "./SharePriceModal";

function Country({ row, defer = false }: { row: Pick<RegionPrice, "code" | "country">; defer?: boolean }) {
  return (
    <span className="gs-plan-country">
      <HomepageCountryFlag code={row.code} defer={defer} />
      {row.country}
    </span>
  );
}

function Saving({
  usd,
  usPrice,
  locale,
}: {
  usd: number;
  usPrice?: number;
  locale: CanvasLocale;
}) {
  const saving = planSaving(usd, usPrice);
  const copy = canvasUiCopy[locale];
  if (saving === null) return <span data-tone="baseline">{copy.plan.noBaseline}</span>;
  if (saving === 0) return <span data-tone="baseline">{copy.plan.sameAsUs}</span>;
  return <span data-tone={planPriceTone(usd, usPrice)}>{savingsLabel(saving, locale)}</span>;
}

function compactTaxLabel(tax: string | undefined, locale: CanvasLocale) {
  const normalized = tax?.trim();
  const copy = canvasUiCopy[locale];
  if (
    !normalized ||
    normalized === "以结算页为准" ||
    normalized === "App Store 标价，税费以结算页为准" ||
    normalized === "以結帳頁為準" ||
    normalized === "App Store 標價，稅費以結帳頁為準" ||
    /^subject to checkout\.?$/i.test(normalized) ||
    /^app store list price[,;·—-]?\s*tax(?:es)? (?:at|depend on|subject to) checkout\.?$/i.test(normalized)
  ) {
    return copy.plan.taxAtCheckout;
  }
  if (locale === "zh") {
    return normalized.replace(/^App Store 标价，/u, "");
  }
  if (locale === "zh-tw") {
    return normalized.replace(/^App Store [標标][價价]，/u, "");
  }
  const stripped = normalized
    .replace(/^App Store list price[,;·—-]\s*/i, "")
    .replace(/\.$/, "");
  if (/^sales tax varies by state$/i.test(stripped)) {
    const variesByState: Record<CanvasLocale, string> = {
      zh: "因州而异",
      "zh-tw": "依各州而異",
      en: "Varies by state",
      ja: "州により異なる",
      ko: "주별로 상이",
      es: "Varía según el estado",
    };
    return variesByState[locale];
  }
  if (/^taxes? depend on checkout$/i.test(stripped)) return copy.plan.taxAtCheckout;
  return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

function PlanPriceDistribution({
  rows,
  min,
  max,
  us,
  currency,
  rate,
  locale,
  onSelect,
}: {
  rows: RegionPrice[];
  min: number;
  max: number;
  us?: RegionPrice;
  currency: Parameters<typeof formatPublicPrice>[1];
  rate: number;
  locale: CanvasLocale;
  onSelect: (code: string) => void;
}) {
  const copy = canvasUiCopy[locale];
  const intlLocale = canvasIntlLocale(locale);
  const span = max - min;
  const offset = (usd: number) => (span > 0 ? ((usd - min) / span) * 100 : 50);
  const amount = (row: RegionPrice) => formatPublicPrice(row.priceUsd * rate, currency, intlLocale);
  return (
    <div
      className="gs-plan-distribution-chart"
      role="img"
      aria-label={copy.plan.distChartAria(Boolean(us))}
    >
      <div className="gs-plan-distribution-track" aria-hidden="true" />
      {rows.map((row) => (
        <span
          key={row.code}
          className="gs-plan-dot"
          aria-hidden="true"
          data-tone={planPriceTone(row.priceUsd, us?.priceUsd)}
          style={{ left: `${offset(row.priceUsd)}%` }}
          title={`${row.country} · ${amount(row)}`}
          onClick={() => onSelect(row.code)}
        />
      ))}
      {us && (
        <span className="gs-plan-us-marker" aria-hidden="true" style={{ left: `${offset(us.priceUsd)}%` }}>
          <span>{copy.plan.usName}</span>
        </span>
      )}
    </div>
  );
}

export type PlanKeycapOption = {
  slug: string;
  label: string;
  href: string | null;
  minUsd: number | null;
  hasDiscount: boolean;
  disabledHint?: string;
};

export function PlanKeycapSwitcher({
  overviewHref,
  productSlug,
  activeSlug,
  options,
  rates,
  locale = "zh",
}: {
  overviewHref: string;
  productSlug: string;
  activeSlug: string;
  options: PlanKeycapOption[];
  rates: Record<string, number>;
  locale?: CanvasLocale;
}) {
  const copy = canvasUiCopy[locale];
  const intlLocale = canvasIntlLocale(locale);
  const { currency, rate } = useCanvasCurrency(locale, rates);

  const router = useRouter();
  const prefetched = useRef(new Set<string>());
  function prefetchOnce(href: string) {
    if (prefetched.current.has(href)) return;
    prefetched.current.add(href);
    router.prefetch(href);
  }
  const [pending, setPending] = useState<{ fromSlug: string; target: string } | null>(null);
  if (pending && pending.fromSlug !== activeSlug) setPending(null);
  const pendingTarget = pending?.fromSlug === activeSlug ? pending.target : null;

  return (
    <nav className="gs-plan-keycaps" aria-label={copy.plan.keycapAria}>
      <Link
        href={overviewHref}
        prefetch={false}
        onPointerEnter={() => prefetchOnce(overviewHref)}
        onFocus={() => prefetchOnce(overviewHref)}
        onNavigate={() => setPending({ fromSlug: activeSlug, target: overviewHref })}
        data-pending-active={pendingTarget ? pendingTarget === overviewHref : undefined}
        className="gs-plan-keycap gs-plan-keycap-overview"
      >
        <PublicIcon name="ArrowLeft" size={16} />
        <span>{copy.plan.keycapOverview}</span>
      </Link>
      <span className="gs-plan-keycap-divider" aria-hidden="true" />
      {options.map((option) => {
        const active = option.slug === activeSlug;
        const formattedPrice =
          option.minUsd !== null ? formatPublicPrice(option.minUsd * rate, currency, intlLocale) : null;
        const { href } = option;
        if (!href) {
          return (
            <span key={option.slug} className="gs-plan-keycap gs-plan-keycap-disabled" aria-disabled="true">
              <span>{option.label}</span>
              {option.disabledHint ? <small className="gs-plan-keycap-price">{option.disabledHint}</small> : null}
            </span>
          );
        }
        return (
          <Link
            key={option.slug}
            href={href}
            prefetch={false}
            onPointerEnter={() => prefetchOnce(href)}
            onFocus={() => prefetchOnce(href)}
            onNavigate={() => setPending(active ? null : { fromSlug: activeSlug, target: option.slug })}
            data-pending-active={pendingTarget ? pendingTarget === option.slug : undefined}
            aria-current={active ? "page" : undefined}
            className="gs-plan-keycap"
            data-cheaper={formattedPrice && option.hasDiscount ? "true" : undefined}
            data-track-event="select_plan"
            data-track-name="Select subscription plan"
            data-track-button={`${productSlug}:${option.slug}`}
            data-track-placement="plan_tabs"
            data-track-source="keycap_bar"
          >
            <span>{option.label}</span>
            {formattedPrice ? <small className="gs-plan-keycap-price">{formattedPrice}</small> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function PlanWorkRows({
  rows,
  rates,
  usPrice,
  lowestCode,
  locale = "zh",
}: {
  rows: ReturnType<typeof planWorkHours>["rows"];
  rates: Record<string, number>;
  usPrice?: number;
  lowestCode?: string;
  locale?: CanvasLocale;
}) {
  const copy = canvasUiCopy[locale];
  const intlLocale = canvasIntlLocale(locale);
  const { currency, rate } = useCanvasCurrency(locale, rates);
  const maxHours = Math.max(...rows.map((row) => row.hours), 1);

  return (
    <div className="gs-plan-work-rows">
      <div className="gs-plan-work-heading">
        {copy.plan.workCols.map((col) => (
          <span key={col}>{col}</span>
        ))}
      </div>
      {rows.map((row) => (
        <div
          key={row.code}
          className="gs-plan-work-row"
          data-country={row.code}
          data-lowest={row.code === lowestCode}
        >
          <span>
            <Country row={row} />
          </span>
          <span
            className="gs-plan-work-price"
            data-tone={planPriceTone(row.usd, usPrice)}
          >
            {formatPublicPrice(row.usd * rate, currency, intlLocale)}
          </span>
          <span className="gs-plan-work-bar" aria-hidden="true">
            <span style={{ width: `${(row.hours / maxHours) * 100}%` }} />
          </span>
          <strong>
            {row.hours.toFixed(1)} {copy.plan.hoursUnit}
          </strong>
          <small>
            {row.metric === "GNI_ATLAS" ? copy.plan.gniLabel : copy.plan.gdpLabel} · {row.year}
          </small>
        </div>
      ))}
      <small>{copy.plan.workOrderNote}</small>
    </div>
  );
}

type ComparisonView = {
  filter: string;
  query: string;
  sortOrder: "asc" | "desc";
  expanded: boolean;
  openCodes: string[];
};

const initialView: ComparisonView = {
  filter: "all", query: "", sortOrder: "asc", expanded: false, openCodes: [],
};

function lastOpenRow(view: ComparisonView) {
  const code = view.openCodes.at(-1);
  return code ? document.querySelector<HTMLElement>(`.gs-plan-row[data-country="${CSS.escape(code)}"]`) : null;
}

function useComparisonHistory() {
  const [view, setView] = useState(initialView);

  useLayoutEffect(() => {
    const path = location.pathname;
    let frame = 0;
    function restore() {
      if (location.pathname !== path) return;
      const saved = history.state?.geosubPlan;
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      // A fresh Next.js link has a new entry. A reload may retain the old
      // entry, but must not inherit the previous document's comparison.
      if (saved?.path !== path || (saved.documentTime !== performance.timeOrigin && navigation?.type !== "back_forward")) {
        setView(initialView);
        return;
      }
      setView(saved.view);
      // Links to related pages may sit well below the selected region.
      // Restore the viewport after the full list has been committed.
      frame = requestAnimationFrame(() => {
        const row = lastOpenRow(saved.view);
        if (row && saved.rowTop != null) {
          window.scrollBy({ top: row.getBoundingClientRect().top - saved.rowTop, behavior: "instant" });
        } else {
          window.scrollTo({ top: saved.scrollY, behavior: "instant" });
          row?.scrollIntoView({ block: "nearest", behavior: "instant" });
        }
      });
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("popstate", restore);
    };
  }, []);

  useEffect(() => {
    const path = location.pathname;
    let rowTop: number | undefined;
    function save(event?: Event) {
      if (event?.type === "click" && !(event.target instanceof Element && event.target.closest("a[href]"))) return;
      if (location.pathname !== path) return;
      const bounds = lastOpenRow(view)?.getBoundingClientRect();
      if (bounds && bounds.top >= 0 && bounds.bottom <= window.innerHeight) rowTop = bounds.top;
      const geosubPlan = { path, documentTime: performance.timeOrigin, view, scrollY: window.scrollY, rowTop };
      history.replaceState({ ...history.state, geosubPlan }, "");
    }
    // Capture the leaving position before Next commits the destination.
    if (view !== initialView) save();
    document.addEventListener("click", save, true);
    window.addEventListener("scrollend", save);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("click", save, true);
      window.removeEventListener("scrollend", save);
      window.removeEventListener("pagehide", save);
    };
  }, [view]);

  return [view, setView] as const;
}

export default function PlanCanvasPricing({
  plan,
  lowestCollectedAt,
  pending,
  product,
  rates,
  rateDates,
  afterCards,
  afterSummary,
  locale = "zh",
}: {
  plan: ProductPlan;
  lowestCollectedAt: string | undefined;
  pending: PendingPrice[];
  product: SharePriceProduct;
  rates: Record<string, number>;
  rateDates: Record<string, string | null>;
  afterCards?: ReactNode;
  afterSummary?: ReactNode;
  locale?: CanvasLocale;
}) {
  usePageDisplayRates(rates);
  const copy = canvasUiCopy[locale];
  const intlLocale = canvasIntlLocale(locale);
  const { preferred, currency, rate } = useCanvasCurrency(locale, rates);
  const fallbackStatus = currency !== preferred && (
    <p role="status">{copy.common.fxFallbackStatus(preferred)}</p>
  );
  const priceFont = /[a-z]/i.test(formatPublicPrice(0, currency, intlLocale)) ? "latin" : "numerals";
  const [view, setView] = useComparisonHistory();
  const { filter, query, sortOrder, expanded, openCodes } = view;

  const { distribution, activeFilter, sorted } = planTable(plan, pending, rate > 0, filter, query, sortOrder);
  const { lowest, highest, us, rows } = distribution;
  const rankByCode = new Map(rows.map((row, idx) => [row.code, idx + 1]));
  const shown = expanded ? sorted : sorted.slice(0, 9);
  const overflowRows = !expanded && sorted.length > 9 ? sorted.slice(9) : [];

  const focusCountry = useCallback((code: string) => {
    setView(old => ({ ...old, filter: "all", query: "", expanded: true }));
    requestAnimationFrame(() => {
      const target = list.current
        ?.querySelector<HTMLElement>(`[data-country="${code}"]`)
        ?.closest<HTMLElement>("[data-gs-disclosure]");
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target?.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "center" });
      target?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
    });
  }, [setView]);

  const list = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const applyHash = () => {
      const match = window.location.hash.match(/^#region-([A-Za-z]{2})$/);
      if (match) focusCountry(match[1].toUpperCase());
    };
    const frame = requestAnimationFrame(applyHash);
    window.addEventListener("hashchange", applyHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", applyHash);
    };
  }, [focusCountry]);

  useEffect(() => {
    const inner = list.current;
    const outer = viewport.current;
    if (!inner || !outer) return;
    const observer = new ResizeObserver(() =>
      outer.style.setProperty("--gs-plan-list-height", `${inner.getBoundingClientRect().height}px`),
    );
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  const dateText = (value?: string) =>
    formatPublicDate(value, new Date(), locale)?.text ?? copy.common.notProvided;
  const price = (usd: number, cycle?: string, size: "row" | "hero" = "row", countIn?: boolean) => (
    <PublicPriceNumber
      value={usd * rate}
      currency={currency}
      locale={intlLocale}
      cycle={cycle}
      size={size}
      changeKey={currency}
      countIn={countIn}
    />
  );

  const max = highest?.priceUsd || 1;
  const complete = lowest && highest && !pending.length;
  const fxDate = (source?: string) => {
    const dates = [source, rateDates[currency]].filter((date): date is string => Boolean(date));
    return dates.length ? [...new Set(dates)].map(dateText).join(" / ") : copy.plan.usdOriginal;
  };

  return (
    <>
      {complete ? <div className="gs-plan-summary" data-price-font={priceFont}>
        <section className="gs-plan-panel gs-plan-lowest" aria-label={copy.plan.lowestAria}>
          <div className="gs-plan-card-top">
            <strong>
              {copy.plan.lowestKicker}
              <Country row={lowest} defer={false} />
            </strong>
            <div className="gs-plan-tools">
              <PublicCurrencySelect displayCurrency={currency} locale={locale} />
              {us && (
                <SharePriceModal
                  unifiedTrigger
                  product={product}
                  plan={plan}
                  stats={getPlanStats(plan)}
                  locale={locale}
                />
              )}
            </div>
          </div>
          <div className="gs-plan-hero-price">{price(lowest.priceUsd, plan.billing, "hero")}</div>
          <div className="gs-plan-local">
            <span className={us && lowest.priceUsd < us.priceUsd ? "gs-plan-saving" : undefined}>
              <Saving usd={lowest.priceUsd} usPrice={us?.priceUsd} locale={locale} />
            </span>
            <span>
              {copy.plan.localPricePrefix}
              {lowest.localPrice} · {compactTaxLabel(lowest.tax, locale)}
            </span>
          </div>
          <div className="gs-plan-lowest-facts">
            <div>
              <span>{copy.plan.usSamePlan}</span>
              <strong>{us ? price(us.priceUsd, plan.billing) : copy.plan.noBaseline}</strong>
            </div>
            <div>
              <span>
                {us && lowest.priceUsd < us.priceUsd
                  ? plan.billing === "monthly"
                    ? copy.plan.annualSaved
                    : copy.plan.periodSaved
                  : copy.plan.maxMultiple}
              </span>
              <strong data-tone={us && lowest.priceUsd < us.priceUsd ? "low" : undefined}>
                {us && lowest.priceUsd < us.priceUsd
                  ? price((us.priceUsd - lowest.priceUsd) * (plan.billing === "monthly" ? 12 : 1), undefined, "row", true)
                  : distribution.multiple !== null
                    ? `${distribution.multiple.toFixed(1)}x`
                    : "—"}
              </strong>
            </div>
          </div>
          <div className="gs-plan-lowest-footer">
            <div className="gs-plan-lowest-meta">
              <span>
                {plan.freshness?.trustStatus === "verified"
                  ? copy.plan.trustVerified
                  : plan.freshness?.trustStatus === "reviewed"
                    ? copy.plan.trustReviewed
                    : copy.plan.trustPending}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {copy.plan.collectedLabel} {dateText(lowestCollectedAt)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {currency === "USD" && !lowest.fxRateDate
                  ? copy.plan.usdOriginal
                  : `${copy.plan.fxLabel} ${fxDate(lowest.fxRateDate)}`}
              </span>
              {afterCards}
            </div>
          </div>
          {fallbackStatus}
        </section>

        {distribution.visible && (
          <section className="gs-plan-panel gs-plan-distribution" aria-label={copy.plan.distAria}>
            <div className="gs-plan-card-top">
              <h2>{copy.plan.distTitle}</h2>
              <span>{copy.plan.distCount(rows.length)}</span>
            </div>
            <PlanPriceDistribution
              rows={rows}
              min={lowest.priceUsd}
              max={max}
              us={us}
              currency={currency}
              rate={rate}
              locale={locale}
              onSelect={focusCountry}
            />
            <div className="gs-plan-extremes">
              <span>
                {copy.plan.lowestPrefix}
                {lowest.country}
              </span>
              <span>
                {copy.plan.highestPrefix}
                {highest.country}
              </span>
            </div>
            <div className="gs-plan-statistics">
              <div>
                <span>
                  <strong>{us ? copy.plan.usBaselineTitle : copy.plan.usSamePlan}</strong>
                  <small>{us ? compactTaxLabel(us.tax, locale) : copy.plan.missingBaseline}</small>
                </span>
                {us ? price(us.priceUsd) : <span>{copy.plan.noneShort}</span>}
              </div>
              <div>
                <span>
                  <strong>{copy.plan.medianTitle}</strong>
                  <small>{copy.plan.medianSub}</small>
                </span>
                {price(distribution.median!)}
              </div>
              <div>
                <span>
                  <strong>
                    {copy.plan.highestPrefix}
                    {highest.country}
                  </strong>
                  <small>
                    {distribution.multiple !== null
                      ? copy.plan.multipleSub(distribution.multiple.toFixed(1))
                      : highest.localPrice}
                  </small>
                </span>
                <span data-tone={planPriceTone(highest.priceUsd, us?.priceUsd)}>{price(highest.priceUsd)}</span>
              </div>
            </div>
            {distribution.cheaper !== null && (
              <p className="gs-plan-distribution-note">
                <strong>{distribution.cheaper}</strong>
                {copy.plan.cheaperNote(distribution.cheaper, rows.length)}
              </p>
            )}
          </section>
        )}
      </div> : (
        <section className="gs-plan-panel">
          <div className="gs-plan-card-top">
            <span role="status">{rows.length ? copy.plan.fxIncomplete : copy.plan.fxPending}</span>
            <PublicCurrencySelect displayCurrency={currency} locale={locale} />
          </div>
          {fallbackStatus}
        </section>
      )}

      {afterSummary}

      <section className="gs-plan-regions" data-price-font={priceFont} aria-labelledby="plan-regions-title">
        <div className="gs-plan-region-heading">
          <h2 id="plan-regions-title">{copy.plan.regionsHeading}</h2>
          <div className="gs-plan-filters">
            <PublicSegments
              label={copy.plan.filterLabel}
              value={activeFilter}
              onChange={(value) => {
                setView({ ...view, filter: value, expanded: false });
              }}
              options={[
                { value: "all", label: copy.common.all },
                ...(us
                  ? [
                      { value: "low", label: copy.plan.filterCheaper },
                      { value: "high", label: copy.plan.filterHigher },
                    ]
                  : []),
              ]}
            />
            <button
              type="button"
              data-gs-ui="button"
              aria-label={copy.plan.sortToggleAria}
              disabled={rows.length < 2}
              onClick={() => setView({ ...view, sortOrder: sortOrder === "asc" ? "desc" : "asc" })}
            >
              {sortOrder === "asc" ? copy.common.sortAsc : copy.common.sortDesc}
              <PublicIcon name={sortOrder === "asc" ? "ArrowDown" : "ArrowUp"} size={16} />
            </button>
            <label className="gs-plan-search" data-gs-input>
              <PublicIcon name="Search" size={16} />
              <span className="gs-sr-only">{copy.plan.searchRegionLabel}</span>
              <input
                type="search"
                aria-label={copy.plan.searchRegionLabel}
                placeholder={copy.plan.searchRegionPlaceholder}
                value={query}
                onChange={(e) => {
                  setView({ ...view, query: e.target.value, expanded: false });
                }}
              />
            </label>
          </div>
        </div>
        <div className="gs-plan-region-panel">
          <div className="gs-plan-row-heading" aria-hidden="true">
            {copy.plan.cols.map((col) => (
              <span key={col}>{col}</span>
            ))}
          </div>
          <div ref={viewport} className="gs-plan-list-viewport">
            <div ref={list}>
              {shown.map((row, index) => (
                <PublicDisclosure
                  key={row.code}
                  open={openCodes.includes(row.code)}
                  onOpenChange={open => setView({
                    ...view,
                    openCodes: open ? [...openCodes, row.code] : openCodes.filter(code => code !== row.code),
                  })}
                  title={
                    <span className="gs-plan-row" data-country={row.code}>
                      <span className="gs-plan-rank">{rankByCode.get(row.code) ?? "—"}</span>
                      <strong>
                        <Country row={row} defer={index >= 12} />
                        <small className="gs-plan-mobile-local">
                          {row.localPrice} · {compactTaxLabel(row.tax, locale)}
                        </small>
                      </strong>
                      <span
                        className="gs-plan-row-price"
                        data-tone={row.priceUsd === null ? "baseline" : planPriceTone(row.priceUsd, us?.priceUsd)}
                      >
                        {row.priceUsd === null ? <small>{copy.plan.fxPending}</small> : price(row.priceUsd, plan.billing)}
                        <small className="gs-plan-mobile-diff">
                          {row.priceUsd === null ? null : row.code === "US" ? (
                            copy.plan.usBaselineMobile
                          ) : (
                            <Saving usd={row.priceUsd} usPrice={us?.priceUsd} locale={locale} />
                          )}
                        </small>
                      </span>
                      <span className="gs-plan-desktop-local">{row.localPrice}</span>
                      <span className="gs-plan-comparison">
                        {row.priceUsd === null ? "—" : <>
                          <span className="gs-plan-bar" aria-hidden="true">
                            <span
                              data-tone={planPriceTone(row.priceUsd, us?.priceUsd)}
                              style={{ width: `${(row.priceUsd / max) * 100}%` }}
                            />
                            {us && <i style={{ left: `${(us.priceUsd / max) * 100}%` }} />}
                          </span>
                          <small>
                            {row.code === "US" ? (
                              copy.plan.usBaselineShort
                            ) : (
                              <Saving usd={row.priceUsd} usPrice={us?.priceUsd} locale={locale} />
                            )}
                          </small>
                        </>}
                      </span>
                      <span className="gs-plan-tax">{compactTaxLabel(row.tax, locale)}</span>
                    </span>
                  }
                >
                  <div className="gs-plan-evidence">
                    <span>
                      {copy.plan.evidenceSource}
                      {row.sourceName || copy.common.notProvided}
                    </span>
                    <span>
                      {copy.plan.evidenceCollected}
                      {dateText(row.lastCheckedAt)}
                    </span>
                    <span>
                      {copy.plan.evidenceFx}
                      {row.priceUsd === null ? copy.plan.fxPending : fxDate(row.fxRateDate)}
                    </span>
                    <span>
                      {copy.plan.evidenceStatus}
                      {row.dataQuality === "verified"
                        ? copy.plan.qualityVerified
                        : row.dataQuality === "estimated"
                          ? copy.plan.qualityEstimated
                          : copy.plan.qualityPending}
                    </span>
                    {row.sourceUrl && (
                      <a href={row.sourceUrl} target="_blank" rel="noreferrer">
                        {copy.plan.officialSource}
                        <PublicIcon name="ExternalLink" size={16} />
                      </a>
                    )}
                    {row.observationId && (
                      <Link href={`/${locale}/price-records/${row.observationId}`}>
                        {copy.plan.viewSnapshot}
                        <PublicIcon name="ArrowRight" size={16} />
                      </Link>
                    )}
                  </div>
                </PublicDisclosure>
              ))}
              {!shown.length && (
                <p role="status" className="gs-plan-empty">
                  {copy.plan.noMatchingRegions}
                </p>
              )}
            </div>
          </div>
          <div className="gs-plan-table-footer">
            <span>{copy.plan.tableFooter(shown.length, sorted.length)}</span>
            {sorted.length > 9 && (
              <PublicExpandButton
                expanded={expanded}
                label={expanded ? copy.plan.collapseRegions : copy.plan.expandRegions(sorted.length)}
                hint={expanded ? undefined : copy.plan.remainingHint(sorted.length - shown.length)}
                onClick={() => setView({ ...view, expanded: !expanded })}
              />
            )}
          </div>
          {overflowRows.length > 0 && (
            <details className="gs-plan-ssr-overflow">
              <summary className="gs-plan-ssr-overflow-summary">
                <span>{copy.plan.overflowTableSummary(overflowRows.length)}</span>
                <PublicIcon name="ChevronDown" size={16} className="gs-canvas-faq-chevron" />
              </summary>
              <div className="gs-overflow-table-scroll">
                <table className="gs-overflow-table">
                  <thead>
                    <tr>
                      {copy.plan.cols.map((col) => (
                        <th key={col} scope="col">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {overflowRows.map((row) => (
                      <tr key={row.code} data-overflow-country={row.code}>
                        <td>{rankByCode.get(row.code) ?? "—"}</td>
                        <td>{row.country}</td>
                        <td>{row.priceUsd === null ? copy.plan.fxPending : formatPublicPrice(row.priceUsd * rate, currency, intlLocale)}</td>
                        <td>{row.localPrice}</td>
                        <td>
                          {row.priceUsd === null ? "—" : row.code === "US" ? (
                            copy.plan.usBaselineShort
                          ) : (
                            <Saving usd={row.priceUsd} usPrice={us?.priceUsd} locale={locale} />
                          )}
                        </td>
                        <td>{compactTaxLabel(row.tax, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      </section>
    </>
  );
}
