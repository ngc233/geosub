import { readdirSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { canvasIntlLocale, canvasUiCopy, type CanvasLocale } from "../lib/canvas-ui-copy";
import { formatLocalizedPercent, getLocalizedRegionName } from "../lib/locale-format";
import { getPlanPriceChangeLog, hasPublicProductPriceHistory } from "../lib/plan-price-change-log";
import type { ProductCategory, ProductPlan } from "../lib/public-pricing-model";
import PublicIcon from "./PublicIcon";
import StaticCountryFlag from "./StaticCountryFlag";

const flagFiles = new Set(readdirSync(join(process.cwd(), "public/flags")));

export default async function PlanPriceChangeLog({ locale, category, productSlug, plan }: {
  locale: CanvasLocale;
  category: ProductCategory;
  productSlug: string;
  plan: ProductPlan;
}) {
  const events = await getPlanPriceChangeLog(category, productSlug, plan);
  if (events.length === 0) return null;

  const hasHistory = await hasPublicProductPriceHistory(productSlug);
  if (hasHistory === null) return null;
  const copy = canvasUiCopy[locale];
  return (
    <section className="gs-plan-panel gs-plan-change-log" aria-labelledby="plan-change-log-heading">
      <h2 id="plan-change-log-heading">{copy.plan.changesHeading}</h2>
      <p>{copy.plan.changesScope}</p>
      <ol>
        {events.map(event => {
          const country = getLocalizedRegionName(event.countryCode, locale) ?? event.countryCode;
          const date = event.observedAt.slice(0, 10);
          const amount = new Intl.NumberFormat(canvasIntlLocale(locale), {
            style: "currency", currency: event.currency, currencyDisplay: "code", maximumFractionDigits: 2,
          });
          const increase = event.direction === "increase";
          return (
            <li key={event.id}>
              <div className="gs-plan-change-region">
                <strong>
                  {flagFiles.has(`${event.countryCode.toLowerCase()}.svg`) && <StaticCountryFlag code={event.countryCode} />}
                  {country}
                </strong>
                <time dateTime={event.observedAt}>{date} UTC</time>
              </div>
              <div className="gs-plan-change-prices">
                <span><span className="gs-sr-only">{copy.plan.previousPrice} </span>{amount.format(event.beforeAmount)}</span>
                <PublicIcon name="ArrowRight" size={16} />
                <strong><span className="gs-sr-only">{copy.plan.newPrice} </span>{amount.format(event.afterAmount)}</strong>
                <span className="gs-plan-change-percent" data-direction={event.direction}>
                  <span className="gs-sr-only">{copy.home.recentSrDirection(increase)} </span>
                  {formatLocalizedPercent(event.percent / 100, locale, { signDisplay: "always", maximumFractionDigits: 1 })}
                </span>
              </div>
              <Link href={`/${locale}/price-records/${event.id}`}>
                {copy.plan.viewSnapshot}<span className="gs-sr-only"> · {country} · {date} UTC</span>
              </Link>
            </li>
          );
        })}
      </ol>
      {hasHistory && (
        <Link href={`/${locale}/price-history/${productSlug}`}>
          {copy.plan.fullPriceHistory}<PublicIcon name="ArrowRight" size={16} />
        </Link>
      )}
    </section>
  );
}
