import { selectCurrentOrLegacyPlans } from "./current-plan-scope.ts";
import type { SiteLocale } from "./site-locale.ts";
import {
  formatUsd,
  getDefaultPlanRegions,
  type ProductPlan,
  type RegionPrice,
  type SubscriptionProduct,
} from "./public-pricing-model.ts";
import { getPlanDisplayName } from "./pricing-labels.ts";
import { getPlanEditorialIndexingStatus } from "./product-editorial-content.ts";
import { shadowrocketMetadata } from "./shadowrocket-metadata.ts";
import { getOneTimePurchaseCopy } from "./one-time-purchase-copy.ts";
import { getBillingSourceText } from './billing-source-copy.ts';

type OverviewCopy = {
  title: (productName: string, year: number) => string;
  description: (
    productName: string,
    planCount: number,
    regionCount: number,
    lowest?: ProductOverviewPriceFact | null,
  ) => string;
  heading: string;
  intro: (
    productName: string,
    lowest?: ProductOverviewPriceFact | null,
  ) => string;
  monthly: string;
  yearly: string;
  regions: (count: number) => string;
  priceRange: string;
  coverage: string;
  channel: string;
  viewPlan: string;
};

export type ProductOverviewPriceFact = {
  planName: string;
  country: string;
  price: string;
};

export function getPrimaryProductBillingPlatform(platforms: readonly (string | undefined)[]) {
  const available = new Set(platforms.map((platform) => platform?.toLowerCase()));
  if (available.has("ios")) return "ios";
  if (available.has("web")) return "web";
  return null;
}

export function getProductOverviewDecisionPlans(
  product: SubscriptionProduct,
) {
  const comparablePlans = product.plans.map(plan => ({
    ...plan,
    regions: getDefaultPlanRegions(plan),
  }));
  const primaryPlatform = getPrimaryProductBillingPlatform(
    comparablePlans.flatMap(plan => plan.regions.map(region => region.billingPlatform)),
  );
  const publishedPlans = comparablePlans.filter(plan =>
    plan.regions.length > 0 && (!primaryPlatform || plan.regions[0].billingPlatform?.toLowerCase() === primaryPlatform),
  );
  return selectCurrentOrLegacyPlans(publishedPlans, (plan) =>
    getPlanEditorialIndexingStatus(product.slug, plan.slug) === "current",
  );
}

export function getProductOverviewRegionCount(product: SubscriptionProduct) {
  return new Set(getProductOverviewDecisionPlans(product).flatMap((plan) => plan.regions.map((region) => region.code))).size;
}

export function getProductOverviewChannel(product: SubscriptionProduct) {
  const regions = getProductOverviewDecisionPlans(product).flatMap(plan => plan.regions);
  return regions.length > 0 && regions.every(region => region.billingPlatform === 'web') ? 'Web' : 'App Store';
}

export function getProductOverviewPriceFact(
  product: SubscriptionProduct,
): ProductOverviewPriceFact | null {
  return getLowestOverviewPriceFact(product.name, getProductOverviewDecisionPlans(product));
}

type OverviewPricedPlan = Pick<ProductPlan, "name"> & {
  billing: string;
  regions: ReadonlyArray<Pick<RegionPrice, "code" | "country" | "priceUsd">>;
};

export function getLowestOverviewPriceFact(
  productName: string,
  plans: readonly OverviewPricedPlan[],
): ProductOverviewPriceFact | null {
  const pricedPlans = plans.filter((plan) => plan.regions.length > 0);
  const monthlyPlans = pricedPlans.filter((plan) => plan.billing === "monthly");
  // A mixed weekly/yearly fallback has no single lowest comparable price.
  if (!monthlyPlans.length && (pricedPlans.some(plan => plan.billing === "unknown") ||
    new Set(pricedPlans.map(plan => plan.billing)).size > 1)) return null;
  const comparablePlans = monthlyPlans.length ? monthlyPlans : pricedPlans;
  const lowest = comparablePlans
    .map((plan) => ({
      plan,
      region: [...plan.regions].sort(
        (a, b) => a.priceUsd - b.priceUsd || a.code.localeCompare(b.code),
      )[0],
    }))
    .sort((a, b) => a.region.priceUsd - b.region.priceUsd)[0];

  return lowest ? {
    planName: getPlanDisplayName(productName, lowest.plan.name),
    country: lowest.region.country,
    price: formatUsd(lowest.region.priceUsd),
  } : null;
}

const overviewCopy = {
  zh: {
    title: (name, year) => `${name} 套餐价格与最便宜地区（${year}）`,
    description: (name, plans, regions, lowest) =>
      lowest
        ? `比较 ${name} 的 ${plans} 个订阅套餐及最多 ${regions} 个国家和地区的 App Store 价格。当前已核验最低价为 ${lowest.country}的 ${lowest.planName}，约 ${lowest.price}。`
        : `比较 ${name} 的 ${plans} 个订阅套餐及最多 ${regions} 个国家和地区的 App Store 价格，查看各套餐价格范围、覆盖地区和独立地区价格明细。`,
    heading: "套餐概览",
    intro: (name, lowest) =>
      lowest
        ? `${name} 当前已核验的最低价来自 ${lowest.country}的 ${lowest.planName}，约 ${lowest.price}。先比较套餐，再进入具体套餐查看各地区价格、税费和购买力差异。`
        : `先比较 ${name} 的套餐，再进入具体套餐查看各地区价格、税费和购买力差异。`,
    monthly: "月付",
    yearly: "年付",
    regions: (count) => `${count} 个地区`,
    priceRange: "美元价格范围",
    coverage: "覆盖地区",
    channel: "价格渠道",
    viewPlan: "查看地区价格",
  },
  "zh-tw": {
    title: (name, year) => `${name} 套餐價格與最便宜地區（${year}）`,
    description: (name, plans, regions, lowest) => lowest
        ? `比較 ${name} 的 ${plans} 個訂閱套餐及最多 ${regions} 個國家和地區的 App Store 價格。當前已核驗最低價為 ${lowest.country}的 ${lowest.planName}，約 ${lowest.price}。`
        : `比較 ${name} 的 ${plans} 個訂閱套餐及最多 ${regions} 個國家和地區的 App Store 價格，檢視各套餐價格範圍、覆蓋地區和獨立地區價格明細。`,
    heading: "套餐概覽",
    intro: (name, lowest) => lowest
        ? `${name} 當前已核驗的最低價來自 ${lowest.country}的 ${lowest.planName}，約 ${lowest.price}。先比較套餐，再進入具體套餐檢視各地區價格、稅費和購買力差異。`
        : `先比較 ${name} 的套餐，再進入具體套餐檢視各地區價格、稅費和購買力差異。`,
    monthly: "月付",
    yearly: "年付",
    regions: (count) => `${count} 個地區`,
    priceRange: "美元價格範圍",
    coverage: "覆蓋地區",
    channel: "價格渠道",
    viewPlan: "檢視地區價格",
},
  en: {
    title: (name, year) => `${name} Plans & Prices by Country (${year})`,
    description: (name, plans, regions, lowest) =>
      lowest
        ? `The lowest reviewed ${name} price is ${lowest.price} for ${lowest.planName} in ${lowest.country}. Compare ${plans} plans across up to ${regions} App Store regions.`
        : `Compare ${plans} ${name} subscription plans across up to ${regions} App Store regions, including plan-level price ranges and links to verified country pricing.`,
    heading: "Plan overview",
    intro: (name, lowest) =>
      lowest
        ? `The lowest reviewed ${name} price is ${lowest.price} for ${lowest.planName} in ${lowest.country}. Compare plans first, then review regional prices, taxes and purchasing-power differences.`
        : `Compare ${name} plans first, then open a plan to review regional prices, taxes and purchasing-power differences.`,
    monthly: "Monthly",
    yearly: "Yearly",
    regions: (count) => `${count} regions`,
    priceRange: "USD price range",
    coverage: "Coverage",
    channel: "Price channel",
    viewPlan: "View regional prices",
  },
  ja: {
    title: (name, year) => `${name} のプランと国別料金（${year}年）`,
    description: (name, plans, regions) =>
      `${name} の${plans}件のプランを最大${regions}地域の App Store 料金で比較し、各プランの価格帯と国別料金を確認できます。`,
    heading: "プラン概要",
    intro: (name) => `${name} のプランを比較してから、各プランの地域別料金、税金、購買力の違いを確認できます。`,
    monthly: "月額",
    yearly: "年額",
    regions: (count) => `${count}地域`,
    priceRange: "米ドル換算の価格帯",
    coverage: "対象地域",
    channel: "価格チャネル",
    viewPlan: "地域別料金を見る",
  },
  ko: {
    title: (name, year) => `${name} 요금제와 국가별 가격 (${year})`,
    description: (name, plans, regions) =>
      `${name}의 ${plans}개 구독 요금제를 최대 ${regions}개 App Store 지역에서 비교하고 요금제별 가격 범위와 국가별 가격을 확인하세요.`,
    heading: "요금제 개요",
    intro: (name) => `${name} 요금제를 먼저 비교한 뒤 각 요금제의 지역별 가격, 세금, 구매력 차이를 확인하세요.`,
    monthly: "월간",
    yearly: "연간",
    regions: (count) => `${count}개 지역`,
    priceRange: "미국 달러 가격 범위",
    coverage: "지원 지역",
    channel: "가격 채널",
    viewPlan: "지역별 가격 보기",
  },
  es: {
    title: (name, year) => `Planes y precios de ${name} por país (${year})`,
    description: (name, plans, regions) =>
      `Compara ${plans} planes de ${name} en hasta ${regions} regiones de la App Store, con rangos de precios y detalles por país para cada plan.`,
    heading: "Resumen de planes",
    intro: (name) => `Compara primero los planes de ${name} y abre cada uno para consultar precios regionales, impuestos y poder adquisitivo.`,
    monthly: "Mensual",
    yearly: "Anual",
    regions: (count) => `${count} regiones`,
    priceRange: "Rango de precios en USD",
    coverage: "Cobertura",
    channel: "Canal de precios",
    viewPlan: "Ver precios regionales",
  },
  tr: {
    title: (name, year) => `${name} Paketleri ve Ülkelere Göre Fiyatlar (${year})`,
    description: (name, plans, regions) =>
      `${name} için ${plans} abonelik paketini en fazla ${regions} App Store bölgesinde karşılaştırın; paket bazında fiyat aralıklarını ve ülke fiyatlarını inceleyin.`,
    heading: "Paket özeti",
    intro: (name) => `Önce ${name} paketlerini karşılaştırın, ardından bölgesel fiyatları, vergileri ve satın alma gücü farklarını inceleyin.`,
    monthly: "Aylık",
    yearly: "Yıllık",
    regions: (count) => `${count} bölge`,
    priceRange: "USD fiyat aralığı",
    coverage: "Kapsam",
    channel: "Fiyat kanalı",
    viewPlan: "Bölgesel fiyatları gör",
  },
  ar: {
    title: (name, year) => `باقات ${name} والأسعار حسب البلد (${year})`,
    description: (name, plans, regions) =>
      `قارن ${plans} من باقات ${name} عبر ما يصل إلى ${regions} منطقة في App Store، مع نطاق السعر وتفاصيل الأسعار حسب البلد لكل باقة.`,
    heading: "نظرة عامة على الباقات",
    intro: (name) => `قارن باقات ${name} أولاً، ثم افتح كل باقة لمراجعة الأسعار الإقليمية والضرائب وفروق القوة الشرائية.`,
    monthly: "شهري",
    yearly: "سنوي",
    regions: (count) => `${count} منطقة`,
    priceRange: "نطاق السعر بالدولار",
    coverage: "التغطية",
    channel: "قناة السعر",
    viewPlan: "عرض الأسعار الإقليمية",
  },
  fr: {
    title: (name, year) => `Offres ${name} et prix par pays (${year})`,
    description: (name, plans, regions) =>
      `Comparez ${plans} offres ${name} dans jusqu’à ${regions} régions de l’App Store, avec la fourchette de prix et le détail par pays pour chaque offre.`,
    heading: "Vue d’ensemble des offres",
    intro: (name) => `Comparez d’abord les offres ${name}, puis consultez les prix régionaux, les taxes et les écarts de pouvoir d’achat.`,
    monthly: "Mensuel",
    yearly: "Annuel",
    regions: (count) => `${count} régions`,
    priceRange: "Fourchette en USD",
    coverage: "Couverture",
    channel: "Canal de prix",
    viewPlan: "Voir les prix régionaux",
  },
  it: {
    title: (name, year) => `Piani ${name} e prezzi per paese (${year})`,
    description: (name, plans, regions) =>
      `Confronta ${plans} piani ${name} in un massimo di ${regions} aree dell’App Store, con intervalli di prezzo e dettagli per paese per ogni piano.`,
    heading: "Panoramica dei piani",
    intro: (name) => `Confronta prima i piani ${name}, poi consulta prezzi regionali, imposte e differenze di potere d’acquisto.`,
    monthly: "Mensile",
    yearly: "Annuale",
    regions: (count) => `${count} aree`,
    priceRange: "Intervallo in USD",
    coverage: "Copertura",
    channel: "Canale di prezzo",
    viewPlan: "Vedi i prezzi regionali",
  },
  de: {
    title: (name, year) => `${name}-Tarife und Preise nach Land (${year})`,
    description: (name, plans, regions) =>
      `Vergleichen Sie ${plans} ${name}-Tarife in bis zu ${regions} App-Store-Regionen, einschließlich Preisspannen und Länderpreisen für jeden Tarif.`,
    heading: "Tarifübersicht",
    intro: (name) => `Vergleichen Sie zuerst die ${name}-Tarife und prüfen Sie anschließend regionale Preise, Steuern und Kaufkraftunterschiede.`,
    monthly: "Monatlich",
    yearly: "Jährlich",
    regions: (count) => `${count} Regionen`,
    priceRange: "Preisspanne in USD",
    coverage: "Abdeckung",
    channel: "Preiskanal",
    viewPlan: "Regionale Preise ansehen",
  },
  pt: {
    title: (name, year) => `Planos e preços do ${name} por país (${year})`,
    description: (name, plans, regions) =>
      `Compare ${plans} planos do ${name} em até ${regions} regiões da App Store, com intervalos de preço e detalhes por país para cada plano.`,
    heading: "Visão geral dos planos",
    intro: (name) => `Compare primeiro os planos do ${name} e consulte depois os preços regionais, impostos e diferenças de poder de compra.`,
    monthly: "Mensal",
    yearly: "Anual",
    regions: (count) => `${count} regiões`,
    priceRange: "Intervalo de preços em USD",
    coverage: "Cobertura",
    channel: "Canal de preços",
    viewPlan: "Ver preços regionais",
  },
} satisfies Record<SiteLocale, OverviewCopy>;

export function getPricingProductOverviewCopy({
  locale,
  productName,
  productSlug,
  oneTimeOnly = false,
  planCount,
  regionCount,
  lowest = null,
  year = new Date().getFullYear(),
  billingChannel = 'App Store',
}: {
  locale: SiteLocale;
  productName: string;
  productSlug?: string;
  oneTimeOnly?: boolean;
  planCount: number;
  regionCount: number;
  lowest?: ProductOverviewPriceFact | null;
  year?: number;
  billingChannel?: string;
}) {
  const copy = overviewCopy[locale];
  if (oneTimeOnly) {
    const { heading, title, description } = getOneTimePurchaseCopy(locale, productName, billingChannel);
    const meta = productSlug === "shadowrocket" && billingChannel === "App Store" &&
      (locale === "zh" || locale === "en") ? shadowrocketMetadata[locale] : null;
    return {
      ...copy,
      heading,
      metadataTitle: meta?.title ?? title,
      pageTitle: meta?.h1 ?? title,
      description: meta?.description ?? description,
      intro: description,
    };
  }
  return {
    ...copy,
    metadataTitle: copy.title(productName, year),
    pageTitle:
      locale === "zh"
        ? `${productName} 套餐与各地区价格`
        : locale === "en"
          ? `${productName} Plans and Prices by Country`
          : copy.title(productName, year),
    description: getBillingSourceText(copy.description(productName, planCount, regionCount, lowest), billingChannel),
    intro: copy.intro(productName, lowest),
  };
}
