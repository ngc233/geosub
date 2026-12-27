import type {
  ProductPlan,
  SubscriptionProduct,
} from "./public-pricing-model";
import { getBillingSourceText } from "./billing-source-copy.ts";
import { getPricingChannelLabel } from "./pricing-page-facts.ts";
import { getOneTimePurchaseCopy } from "./one-time-purchase-copy.ts";
import { shadowrocketApp } from "./shadowrocket-metadata.ts";
import {
  getSiteLocaleDefinition,
  type SiteLocale,
} from "./site-locale.ts";

export type PricingFaq = {
  q: string;
  a: string;
};

const shadowrocketIdentity = {
  "@type": "SoftwareApplication",
  name: "Shadowrocket",
  alternateName: "小火箭",
  applicationCategory: "UtilitiesApplication",
  identifier: shadowrocketApp.identifier,
  sameAs: shadowrocketApp.url,
} as const;

const regionalPricePropertyLabels: Record<SiteLocale, string> =
  {
  zh: "App Store 地区订阅价格",
  "zh-tw": "App Store 地區訂閱價格",
  en: "Regional App Store subscription price",
  ja: "App Store の地域別サブスクリプション価格",
  ko: "App Store 지역별 구독 가격",
  es: "Precio regional de la suscripción en App Store",
  tr: "Bölgesel App Store abonelik fiyatı",
  ar: "سعر اشتراك App Store حسب المنطقة",
  fr: "Prix régional de l’abonnement sur l’App Store",
  it: "Prezzo regionale dell’abbonamento su App Store",
  de: "Regionaler App-Store-Abonnementpreis",
  pt: "Preço regional da subscrição na App Store",
  };

export function buildPricingStructuredData({
  locale,
  path,
  title,
  description,
  product,
  plan,
  faqs,
}: {
  locale: SiteLocale;
  path: string;
  title: string;
  description: string;
  product: SubscriptionProduct;
  plan: ProductPlan;
  faqs: PricingFaq[];
}) {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://geosub.org"
  ).replace(/\/$/, "");
  const pageUrl = new URL(path, siteUrl).toString();
  const language = getSiteLocaleDefinition(locale).htmlLang;
  const dateModified = plan.freshness?.pageUpdatedAt || product.updatedAt;
  const hasRegionalPrices = plan.regions.length > 0;
  const channel = getPricingChannelLabel(plan);
  const appDetails = product.slug === "shadowrocket" && plan.slug === "shadowrocket-one-time" &&
    plan.billing === "one_time" && (!hasRegionalPrices || channel === "App Store")
    ? { about: shadowrocketIdentity } : {};

  const primaryNode = hasRegionalPrices
    ? {
        "@type": "Dataset",
        ...appDetails,
        "@id": `${pageUrl}#dataset`,
        name: title,
        description,
        url: pageUrl,
        inLanguage: language,
        dateModified,
        creator: {
          "@type": "Organization",
          "@id": `${siteUrl}/#organization`,
          name: "GeoSub",
          url: siteUrl,
        },
        variableMeasured: [
          {
            "@type": "PropertyValue",
            name: plan.billing === "one_time"
              ? `${channel} · ${getOneTimePurchaseCopy(locale, product.name, channel).heading}`
              : getBillingSourceText(regionalPricePropertyLabels[locale], channel),
            unitText: "USD",
          },
        ],
        spatialCoverage: plan.regions.map((region) => ({
          "@type": "Place",
          name: region.country,
          identifier: region.code,
        })),
      }
    : {
        "@type": "WebPage",
        ...appDetails,
        "@id": `${pageUrl}#webpage`,
        name: title,
        description,
        url: pageUrl,
        inLanguage: language,
        ...(dateModified ? { dateModified } : {}),
      };

  const graph: Array<Record<string, unknown>> = [primaryNode];
  if (faqs.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${pageUrl}#faq`,
      url: pageUrl,
      inLanguage: language,
      mainEntity: faqs.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.a,
        },
      })),
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

export function buildProductOverviewStructuredData({
  locale,
  path,
  title,
  description,
  product,
  faqs = [],
}: {
  locale: SiteLocale;
  path: string;
  title: string;
  description: string;
  product: SubscriptionProduct;
  faqs?: PricingFaq[];
}) {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://geosub.org"
  ).replace(/\/$/, "");
  const pageUrl = new URL(path, siteUrl).toString();
  const language = getSiteLocaleDefinition(locale).htmlLang;
  const plans = product.plans.filter((plan) => plan.regions.length > 0);
  const oneTimeOnly = product.plans.length > 0 &&
    product.plans.every((plan) => plan.billing === "one_time");

  const graph = [
    {
      "@type": "CollectionPage",
      "@id": `${pageUrl}#page`,
      name: title,
      description,
      url: pageUrl,
      inLanguage: language,
      ...(product.updatedAt ? { dateModified: product.updatedAt } : {}),
      ...(oneTimeOnly && product.slug === "shadowrocket" && plans.length === 1
        ? { spatialCoverage: plans[0].regions.map(({ country, code }) => ({
            "@type": "Place", name: country, identifier: code,
          })) }
        : {}),
      isPartOf: {
        "@id": `${siteUrl}/#website`,
      },
      about: product.slug === "shadowrocket" ? shadowrocketIdentity : {
        "@type": "SoftwareApplication",
        name: product.name,
        applicationCategory:
          product.category === "streaming"
            ? "MultimediaApplication"
            : "ProductivityApplication",
      },
    },
    {
      "@type": "ItemList",
      "@id": `${pageUrl}#plans`,
      name: oneTimeOnly ? title : `${product.name} plans`,
      numberOfItems: plans.length,
      itemListElement: plans.map((plan, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: plan.name,
        url: new URL(`${path}/${plan.slug}`, siteUrl).toString(),
      })),
    },
    ...(faqs.length > 0
      ? [
          {
            "@type": "FAQPage",
            "@id": `${pageUrl}#faq`,
            url: pageUrl,
            inLanguage: language,
            mainEntity: faqs.map((faq) => ({
              "@type": "Question",
              name: faq.q,
              acceptedAnswer: {
                "@type": "Answer",
                text: faq.a,
              },
            })),
          },
        ]
      : []),
  ];

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}
