import { ReferencePrices } from "./ReferencePrices";
import { isKimiLegacyReference } from "../lib/reference-price-copy";
import Link from "next/link";
import type { ReactNode } from "react";
import { getDefaultPlanRegions, type SubscriptionProduct, type ProductPlan } from "../lib/public-pricing-model";
import type { PlanWorkIncome } from "../lib/affordability";
import type { ExchangeRateSnapshot } from "../lib/exchange-rates";
import type { getProductEditorialContent } from "../lib/product-editorial-content";
import type { PlanBillingContent } from "../lib/plan-billing-content";
import type { PlanAvailabilityResolution } from "../lib/plan-availability-state";
import type { ResolvedPricingSponsorSlot } from "../lib/pricing-sponsor-slots";
import { comparablePlan, planFxRows, planWorkHours, planIncomeSources, planDistribution, planKeycapPrice } from "../lib/plan-canvas";
import { homepageDisplayRates } from "../lib/homepage-summary";
import { getCoreGuideDefinition } from "../lib/core-guide-content";
import { getProductInternalLinks } from "../lib/product-internal-links";
import ProductInternalLinksSection from "./ProductInternalLinksSection";
import { publicBillingLabel } from "../lib/public-price-format";
import { getLowestPriceCollectedAt, getPricingChannelLabel } from "../lib/pricing-page-facts";
import { getChinesePlanDisplayName, getPlanDisplayName, getPlanTabLabel } from "../lib/pricing-labels";
import { getPricingDetailPath, getPricingPlanPath } from "../lib/pricing-routes";
import { formatPublicDate } from "../lib/public-date";
import { canvasIntlLocale, canvasUiCopy, isDatePrefixLocale, type CanvasLocale } from "../lib/canvas-ui-copy";
import PlanPriceChangeLog from "./PlanPriceChangeLog";
import PublicIcon from "./PublicIcon";
import IpCheckPromoBanner from "./IpCheckPromoBanner";
import PricingSponsorSlot from "./PricingSponsorSlot";
import TrackedLink from "./analytics/TrackedLink";
import PlanCanvasPricing, { PlanKeycapSwitcher, PlanWorkRows } from "./PlanCanvasPricing";

type PlanEditorialData = {
  content: NonNullable<ReturnType<typeof getProductEditorialContent>>;
  billing?: PlanBillingContent | null;
};

export default function PlanCanvasPage({
  product,
  plan,
  title,
  description,
  availability = null,
  rates,
  fxNow,
  incomes,
  basePath,
  backLabel,
  schema,
  eligibility,
  editorial,
  pilots,
  faq,
  navigation,
  reference,
  sponsorSlot = null,
  locale = "zh",
}: {
  product: SubscriptionProduct;
  plan: ProductPlan;
  title: string;
  description: string;
  availability?: PlanAvailabilityResolution | null;
  rates: Record<string, ExchangeRateSnapshot>;
  fxNow: Date;
  incomes: PlanWorkIncome[];
  basePath: string;
  backLabel: string;
  schema: ReactNode;
  eligibility: ReactNode;
  editorial: PlanEditorialData | null;
  pilots: ReactNode;
  faq: ReactNode;
  navigation: ReactNode;
  reference: ReactNode;
  sponsorSlot?: ResolvedPricingSponsorSlot | null;
  locale?: CanvasLocale;
}) {
  const copy = canvasUiCopy[locale];
  const legacyKimi = isKimiLegacyReference(product.slug, [plan]);
  const intlLocale = canvasIntlLocale(locale);
  const defaultGuides = (["payment-account", "price-guide", "methodology"] as const).map((slug) => ({
    ...getCoreGuideDefinition(locale, slug),
    href: `/${locale}/guides/${slug}`,
  }));
  const internalLinks = getProductInternalLinks(locale, product.slug);
  const guides = internalLinks?.guides.length ? internalLinks.guides : defaultGuides;
  const { comparable, pending } = planFxRows(plan, rates, fxNow);
  const work = planWorkHours(comparable, incomes);
  const { us, lowest } = planDistribution(comparable);
  const sources = planIncomeSources(work.rows);
  const displayPlanName =
    locale === "en"
      ? getPlanDisplayName(product.name, plan.name)
      : getChinesePlanDisplayName(product.name, plan.name);
  const name = getPlanTabLabel(product.name, displayPlanName);
  const updated = formatPublicDate(plan.freshness?.priceCollectedAt, new Date(), locale);
  const categoryKey = basePath.includes("streaming-pricing")
    ? "streaming"
    : basePath.includes("software-pricing")
      ? "software"
      : "ai";
  const overviewHref = getPricingDetailPath(locale, categoryKey, product.slug);
  const editorialLead = editorial?.content.plan.difference
    .trim()
    .split(/[。.!?！？]/u, 1)[0]
    ?.trim();
  const channelLabel = getPricingChannelLabel(plan);
  const heroDescription = description.trim()
    ? description
    : plan.regions.length > 0
      ? copy.plan.conciseDesc(editorialLead, plan.regions.length, channelLabel, work.rows.length >= 3)
      : description;
  const displayRates = homepageDisplayRates(rates, fxNow);

  const keycapOptions = product.plans.map((option) => {
    const optDisplay =
      locale === "en"
        ? getPlanDisplayName(product.name, option.name)
        : getChinesePlanDisplayName(product.name, option.name);
    const label = getPlanTabLabel(product.name, optDisplay);
    const defaultRegions = getDefaultPlanRegions(option);
    const converted = comparablePlan({ ...option, regions: defaultRegions }, rates, fxNow);
    const price = planKeycapPrice(converted.regions.length === defaultRegions.length ? converted.regions : []);
    if (!defaultRegions.length && !option.referencePrices?.length) {
      return {
        slug: option.slug,
        label,
        href: null,
        ...price,
        disabledHint:
          option.priceStatus === "pending"
            ? copy.plan.disabledPending
            : copy.plan.disabledUnavailable,
      };
    }
    return {
      slug: option.slug,
      label,
      href: getPricingPlanPath(locale, categoryKey, product.slug, option.slug),
      ...price,
    };
  });

  return (
    <div className="gs-public-unified gs-plan-scope">
      <div className="gs-plan-page gs-pricing-layout">
        <div className="gs-pricing-navigation" role="region" aria-label={copy.common.productNavAria}>
          {navigation}
        </div>
        <div className="gs-plan-content">
          <link
            rel="preload"
            href={new URL("../assets/fonts/web/geosub-price-numerals-700.woff2", import.meta.url).href}
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          {schema}
          <nav className="gs-plan-breadcrumb" aria-label={copy.common.breadcrumbAria}>
            <Link href={basePath}>{backLabel}</Link>
            <span aria-hidden="true">/</span>
            <Link href={overviewHref}>{product.name}</Link>
            <span aria-hidden="true">/</span>
            <span>{name}</span>
          </nav>
          <header className="gs-plan-intro">
            <div className="gs-plan-title-row">
              <div className="gs-plan-title-block">
                <h1>{title}</h1>
                {!legacyKimi && (plan.regions.length > 0 || !plan.referencePrices?.length) && <p>
                  {copy.plan.metaLine(
                    channelLabel,
                    publicBillingLabel(plan.billing, intlLocale),
                    plan.regions.length,
                  )}
                  {updated && (
                    <>
                      {" "}
                      ·{" "}
                      {isDatePrefixLocale(locale) ? (
                        <>
                          {copy.plan.collectedSuffix}{" "}
                          <time dateTime={updated.dateTime}>{updated.text}</time>
                        </>
                      ) : (
                        <>
                          <time dateTime={updated.dateTime}>{updated.text}</time>
                          {copy.plan.collectedSuffix}
                        </>
                      )}
                    </>
                  )}
                </p>}
              </div>
              {product.plans.length > 1 && (
                <PlanKeycapSwitcher
                  locale={locale}
                  overviewHref={overviewHref}
                  productSlug={product.slug}
                  activeSlug={plan.slug}
                  options={keycapOptions}
                  rates={displayRates}
                />
              )}
            </div>
            <p className="gs-plan-description">{heroDescription}</p>
          </header>

          {plan.regions.length > 0 ? (
            <PlanCanvasPricing
              locale={locale}
              plan={comparable}
              lowestCollectedAt={getLowestPriceCollectedAt(
                getPricingPlanPath(locale, product.category, product.slug, plan.slug),
                comparable,
                lowest,
              )}
              pending={pending}
              product={{
                name: product.name,
                slug: product.slug,
                brand: product.brand,
                updatedAt: product.updatedAt,
              }}
              rates={displayRates}
              rateDates={Object.fromEntries(
                Object.entries(rates).map(([code, rate]) => [code, rate.rateDate]),
              )}
              afterSummary={
                locale === "zh" || locale === "en" ? (
                  sponsorSlot ? (
                    <PricingSponsorSlot slot={sponsorSlot} />
                  ) : (
                    <IpCheckPromoBanner locale={locale} />
                  )
                ) : null
              }
            />
          ) : legacyKimi || plan.referencePrices?.length ? null : (
            <section
              className="gs-plan-panel gs-plan-refresh-notice"
              aria-labelledby="plan-refresh-notice-title"
              data-availability-state={availability?.state || "temporarily_unpriced"}
            >
              <h2 id="plan-refresh-notice-title">
                {availability?.state === "superseded"
                  ? locale === "zh"
                    ? `${displayPlanName} 已由新版套餐替代`
                    : `${displayPlanName} has been superseded`
                  : locale === "zh"
                    ? `${displayPlanName} 地区价格正在更新与复核中`
                    : `${displayPlanName} regional prices are currently being refreshed`}
              </h2>
              <p>
                {availability?.state === "superseded"
                  ? (locale === "zh" ? availability.noteZh : availability.noteEn) ||
                    (locale === "zh"
                      ? "该套餐属于历史或已替代档位，页面保留用于说明套餐演变，不展示已失效的旧价格。"
                      : "This tier has been superseded. We keep this page for tier context and do not display outdated prices.")
                  : locale === "zh"
                    ? "由于官方套餐命名或渠道标价发生变动，GeoSub 已暂停展示过期价格并正在重新采集与核验最新地区标价。在最新核验数据上线前，您可先查看下方套餐定位、FAQ 或切换查看当前已更新的其他套餐。"
                    : "Because official tier naming or store pricing changed, GeoSub has paused outdated figures while collecting and verifying fresh regional prices. Meanwhile, review the plan guide below or compare other active tiers."}
              </p>
              <div className="gs-plan-refresh-actions">
                <Link href={overviewHref} className="gs-plan-refresh-link">
                  {locale === "zh"
                    ? `查看 ${product.name} 全系列套餐总览`
                    : `View all ${product.name} plans`}
                </Link>
                {availability?.replacedByPlanSlug ? (
                  <Link
                    href={getPricingPlanPath(
                      locale,
                      categoryKey,
                      product.slug,
                      availability.replacedByPlanSlug,
                    )}
                    className="gs-plan-refresh-link"
                  >
                    {locale === "zh" ? "查看替代套餐价格" : "View replacement plan"}
                  </Link>
                ) : (
                  product.plans
                    .filter((option) => option.regions.length > 0)
                    .slice(0, 2)
                    .map((option) => (
                      <Link
                        key={option.slug}
                        href={getPricingPlanPath(
                          locale,
                          categoryKey,
                          product.slug,
                          option.slug,
                        )}
                        className="gs-plan-refresh-link"
                      >
                        {locale === "zh"
                          ? `查看 ${getChinesePlanDisplayName(product.name, option.name)} 实时价格`
                          : `See ${getPlanDisplayName(product.name, option.name)} prices`}
                      </Link>
                    ))
                )}
              </div>
            </section>
          )}

          <ReferencePrices locale={locale} plan={plan} />

          {editorial && (
            <section className="gs-plan-panel gs-canvas-editorial" aria-labelledby="plan-editorial-title">
              <div className="gs-canvas-editorial-head">
                <h2 id="plan-editorial-title">{copy.plan.editorialHeading(name)}</h2>
                <TrackedLink
                  href={editorial.content.plan.sourceUrl}
                  eventKey="click_official"
                  eventName="Open official plan guide"
                  buttonKey={`${product.slug}-plan-guide`}
                  placement="plan_editorial"
                  target="_blank"
                  rel="noreferrer"
                  className="gs-canvas-editorial-source"
                >
                  {editorial.content.sourceLabel}
                  <PublicIcon name="ExternalLink" size={16} />
                </TrackedLink>
              </div>
              <div className="gs-canvas-editorial-grid">
                <div className="gs-canvas-editorial-item">
                  <h3>{editorial.content.bestForLabel}</h3>
                  <p>{editorial.content.plan.bestFor}</p>
                </div>
                <div className="gs-canvas-editorial-item">
                  <h3>{editorial.content.differenceLabel}</h3>
                  <p>{editorial.content.plan.difference}</p>
                </div>
              </div>
              {editorial.billing ? (
                <div className="gs-canvas-editorial-billing">
                  <h3>{editorial.billing.title}</h3>
                  <p>{editorial.billing.body}</p>
                  <div className="gs-canvas-editorial-links">
                    {editorial.billing.sources.map((source, index) => (
                      <TrackedLink
                        key={source.href}
                        href={source.href}
                        eventKey="click_official"
                        eventName="Open official billing guide"
                        buttonKey={`${product.slug}-billing-guide-${index + 1}`}
                        placement="plan_editorial"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {source.label}
                        <PublicIcon name="ExternalLink" size={16} />
                      </TrackedLink>
                    ))}
                  </div>
                </div>
              ) : null}
              {editorial.content.plan.availabilityNote ? (
                <p className="gs-canvas-editorial-note">
                  <strong>
                    {editorial.content.availabilityLabel}
                    {locale === "en" ? ": " : "："}
                  </strong>
                  {editorial.content.plan.availabilityNote}
                </p>
              ) : null}
            </section>
          )}

          {work.rows.length >= 3 && (
            <section className="gs-plan-panel gs-plan-work" aria-labelledby="plan-work-title">
              <div>
                <h2 id="plan-work-title">{copy.plan.workHeading}</h2>
                <p>{copy.plan.workDesc}</p>
                <p className="gs-plan-work-note">{copy.plan.workNote}</p>
                <small>{copy.plan.workFootnote}</small>
              </div>
              <PlanWorkRows
                locale={locale}
                rows={work.rows}
                rates={displayRates}
                usPrice={us?.priceUsd}
                lowestCode={pending.length ? undefined : lowest?.code}
              />
              <div className="gs-plan-work-sources">
                {sources.map((group) => (
                  <small key={group.source}>
                    {copy.plan.sourcePrefix}
                    {group.source}
                    {sources.length > 1 && (
                      <>
                        {locale === "en"
                          ? ` (${group.countries.join(copy.plan.countryJoiner)})`
                          : `（${group.countries.join(copy.plan.countryJoiner)}）`}
                      </>
                    )}
                  </small>
                ))}
              </div>
            </section>
          )}

          {pilots}

          <PlanPriceChangeLog locale={locale} category={product.category} productSlug={product.slug} plan={plan} />

          {!legacyKimi && <div className="gs-plan-guidance" data-has-notes={Boolean(eligibility)}>
            <section className="gs-plan-panel gs-plan-buy">
              <div className="gs-plan-buy-intro">
                <div>
                  <h2>{copy.plan.howToBuyHeading}</h2>
                  <p>{guides[0].description}</p>
                </div>
                <div className="gs-plan-official">
                  <span>{copy.plan.officialPricingRef}</span>
                  {reference}
                </div>
              </div>
              <div className="gs-plan-guide-links">
                {guides.map((guide) => (
                  <Link key={guide.slug} href={guide.href}>
                    {guide.title}
                    <PublicIcon name="ArrowRight" size={16} />
                  </Link>
                ))}
              </div>
            </section>
            {eligibility && (
              <section className="gs-plan-panel gs-plan-notes">
                <h2>{copy.plan.beforeBuyHeading}</h2>
                {eligibility}
              </section>
            )}
          </div>}
          {internalLinks ? <ProductInternalLinksSection cluster={internalLinks} /> : null}
          {faq}
        </div>
      </div>
    </div>
  );
}
