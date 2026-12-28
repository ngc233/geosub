import Link from "next/link";
import { getPricingPlanPath } from "../lib/pricing-routes";
import { referencePlanGuidance, referencePriceCopy } from "../lib/reference-price-copy";
import type { SiteLocale } from "../lib/site-locale";
import type { ProductPlan, SubscriptionProduct } from "../lib/public-pricing-model";

// These are intentionally separate from the ranked table, client sorting,
// conversion, sharing, structured prices and report downloads.
export function ReferencePrices({ locale, plan }: { locale: SiteLocale; plan: ProductPlan }) {
  const prices = plan.referencePrices;
  if (!prices?.length) return null;
  const copy = referencePriceCopy(locale, [plan]);
  return (
    <section className="gs-plan-panel gs-plan-refresh-notice" data-price-reference="true">
      {plan.regions.length > 0 && <p>{copy.summary}</p>}
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-medium">{copy.heading} ({prices.length})</summary>
        <ul className="space-y-2 text-sm leading-6">
          {prices.map(row => (
            <li key={row.code + row.platform} data-reference-country={row.code}
              data-reference-cycle={plan.billing} data-reference-reason={row.reason}>
              {row.country} · <bdi>{row.currency} {row.amount}</bdi> · {row.platform === "ios" ? "App Store" : row.platform}
              {" · "}<time dateTime={row.date}>{row.date}</time> · {copy.reasons[row.reason]}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

export function ReferencePlanLinks({ locale, product }: { locale: SiteLocale; product: SubscriptionProduct }) {
  const plans = product.plans.filter(plan => !plan.regions.length && plan.referencePrices?.length);
  const guidance = referencePlanGuidance(locale, product.slug, product.plans);
  if (!plans.length) return guidance ? <p className="gs-product-description">{guidance}</p> : null;
  const copy = referencePriceCopy(locale, plans);
  return (
    <section className="gs-product-section" data-price-reference="true">
      <h2>{copy.heading}</h2>
      {guidance && <p className="gs-product-description">{guidance}</p>}
      <ul>
        {plans.map(plan => (
          <li key={plan.slug}>
            <Link className="inline-flex min-h-11 items-center underline underline-offset-4" href={getPricingPlanPath(locale, product.category, product.slug, plan.slug)}>{plan.name}</Link>
            {" · "}{copy.reasons[plan.referencePrices![0].reason]}
          </li>
        ))}
      </ul>
    </section>
  );
}
