import { formatUsd, type PlanStats } from "./public-pricing-model.ts";
import { getPlanDisplayName } from "./pricing-labels.ts";
import { getOneTimePurchaseCopy } from "./one-time-purchase-copy.ts";
import { getShadowrocketPlanCopy } from "./shadowrocket-metadata.ts";
import type { SiteLocale } from "./site-locale";
import { getBillingSourceText } from './billing-source-copy.ts';

type SeoTemplate = {
  title: (name: string, year: number) => string;
  description: (
    name: string,
    regionCount: number,
    lowestCountry: string,
    lowestPrice: string,
  ) => string;
  fallbackDescription: (name: string) => string;
};

const seoTemplates = {
  zh: {
    title: (name, year) => `${name} 多少钱？各地区价格对比（${year}）`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `比较 ${regionCount} 个国家和地区的 ${name} App Store 订阅价格。当前最低约 ${lowestPrice}（${lowestCountry}），并查看本地价格、税费、汇率与购买力差异。`,
    fallbackDescription: (name) =>
      `比较 ${name} 在不同国家和地区的 App Store 订阅价格、本地货币、税费、汇率与购买力差异。`,
  },
  "zh-tw": {
    title: (name, year) => `${name} 多少錢？各地區價格對比（${year}）`,
    description: (name, regionCount, lowestCountry, lowestPrice) => `比較 ${regionCount} 個國家和地區的 ${name} App Store 訂閱價格。當前最低約 ${lowestPrice}（${lowestCountry}），並檢視本地價格、稅費、匯率與購買力差異。`,
    fallbackDescription: (name) => `比較 ${name} 在不同國家和地區的 App Store 訂閱價格、本地貨幣、稅費、匯率與購買力差異。`,
},
  en: {
    title: (name, year) => `${name} Price by Country (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `${name} starts at about ${lowestPrice} per month in ${lowestCountry}. Compare reviewed App Store prices across ${regionCount} countries and regions, including taxes, exchange rates and affordability.`,
    fallbackDescription: (name) =>
      `Compare ${name} App Store subscription prices by country, including local prices, taxes, exchange rates and affordability.`,
  },
  ja: {
    title: (name, year) => `${name}の国別料金比較（${year}年）`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `${name}のApp Store料金を${regionCount}の国・地域で比較。現在の最安値は${lowestCountry}の約${lowestPrice}です。現地価格、税、為替、購買力も確認できます。`,
    fallbackDescription: (name) =>
      `${name}のApp Store料金を国・地域別に比較。現地価格、税、為替、購買力の違いを確認できます。`,
  },
  ko: {
    title: (name, year) => `${name} 국가별 가격 비교 (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `${regionCount}개 국가·지역의 ${name} App Store 가격을 비교하세요. 현재 최저가는 ${lowestCountry}의 약 ${lowestPrice}이며 현지 가격, 세금, 환율, 구매력도 확인할 수 있습니다.`,
    fallbackDescription: (name) =>
      `${name} App Store 구독 가격을 국가별로 비교하고 현지 가격, 세금, 환율, 구매력 차이를 확인하세요.`,
  },
  es: {
    title: (name, year) => `Precio de ${name} por país (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `Compara el precio de ${name} en App Store en ${regionCount} países y regiones. El más bajo es de unos ${lowestPrice} en ${lowestCountry}, con precios locales, impuestos, cambio y poder adquisitivo.`,
    fallbackDescription: (name) =>
      `Compara el precio de suscripción de ${name} en App Store por país, con precios locales, impuestos, tipos de cambio y poder adquisitivo.`,
  },
  tr: {
    title: (name, year) => `${name} ülkelere göre fiyatları (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `${name} App Store fiyatlarını ${regionCount} ülke ve bölgede karşılaştırın. Güncel en düşük fiyat ${lowestCountry} için yaklaşık ${lowestPrice}; yerel fiyat, vergi, kur ve satın alma gücü ayrıntılarını inceleyin.`,
    fallbackDescription: (name) =>
      `${name} App Store abonelik fiyatlarını ülkelere göre; yerel fiyat, vergi, döviz kuru ve satın alma gücüyle karşılaştırın.`,
  },
  ar: {
    title: (name, year) => `سعر ${name} حسب الدولة (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `قارن سعر ${name} في App Store عبر ${regionCount} دولة ومنطقة. أقل سعر حاليًا نحو ${lowestPrice} في ${lowestCountry}، مع الأسعار المحلية والضرائب وسعر الصرف والقدرة الشرائية.`,
    fallbackDescription: (name) =>
      `قارن سعر اشتراك ${name} في App Store حسب الدولة، مع الأسعار المحلية والضرائب وأسعار الصرف والقدرة الشرائية.`,
  },
  fr: {
    title: (name, year) => `Prix de ${name} par pays (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `Comparez le prix App Store de ${name} dans ${regionCount} pays et régions. Le moins cher est d’environ ${lowestPrice} en ${lowestCountry}, avec prix locaux, taxes, taux de change et pouvoir d’achat.`,
    fallbackDescription: (name) =>
      `Comparez le prix de l’abonnement App Store à ${name} par pays, avec les prix locaux, les taxes, les taux de change et le pouvoir d’achat.`,
  },
  it: {
    title: (name, year) => `Prezzo di ${name} per paese (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `Confronta il prezzo App Store di ${name} in ${regionCount} paesi e regioni. Il più basso è circa ${lowestPrice} in ${lowestCountry}, con prezzi locali, imposte, cambio e potere d’acquisto.`,
    fallbackDescription: (name) =>
      `Confronta il prezzo dell’abbonamento App Store a ${name} per paese, con prezzi locali, imposte, tassi di cambio e potere d’acquisto.`,
  },
  de: {
    title: (name, year) => `${name} Preise nach Land (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `Vergleichen Sie die App-Store-Preise für ${name} in ${regionCount} Ländern und Regionen. Am günstigsten ist derzeit ${lowestCountry} mit etwa ${lowestPrice}; inklusive lokaler Preise, Steuern, Wechselkurse und Kaufkraft.`,
    fallbackDescription: (name) =>
      `Vergleichen Sie die App-Store-Abopreise für ${name} nach Land, einschließlich lokaler Preise, Steuern, Wechselkurse und Kaufkraft.`,
  },
  pt: {
    title: (name, year) => `Preço do ${name} por país (${year})`,
    description: (name, regionCount, lowestCountry, lowestPrice) =>
      `Compare o preço de ${name} na App Store em ${regionCount} países e regiões. O mais baixo é cerca de ${lowestPrice} em ${lowestCountry}, com preços locais, impostos, câmbio e poder de compra.`,
    fallbackDescription: (name) =>
      `Compare o preço da assinatura de ${name} na App Store por país, incluindo preços locais, impostos, câmbio e poder de compra.`,
  },
} satisfies Record<SiteLocale, SeoTemplate>;

export function getPricingDetailSeoCopy({
  locale,
  productName,
  productSlug,
  planName,
  stats,
  regionCount,
  year = new Date().getFullYear(),
  billingChannel = 'App Store',
  oneTimeOnly = false,
}: {
  locale: SiteLocale;
  productName: string;
  productSlug?: string;
  planName: string;
  stats: PlanStats | null;
  regionCount: number;
  year?: number;
  billingChannel?: string;
  oneTimeOnly?: boolean;
}) {
  const name = getPlanDisplayName(productName, planName);
  if (oneTimeOnly) {
    const detail = getShadowrocketPlanCopy(locale, productSlug, billingChannel, {
      regionCount,
      lowestCountry: stats?.minRegion.country,
      lowestPrice: stats ? formatUsd(stats.minRegion.priceUsd) : null,
    });
    if (detail) return { title: detail.title, description: detail.description };
    const { title, description } = getOneTimePurchaseCopy(locale, name, billingChannel);
    if (!stats || regionCount < 1) return { title, description };
    const country = stats.minRegion.country;
    const price = formatUsd(stats.minRegion.priceUsd);
    const minimum = locale === "zh"
      ? `本次比较的 ${regionCount} 个地区中，${country}的价格最低，约 ${price}。`
      : locale === "en" ? ` The lowest of ${regionCount} regional prices is about ${price} in ${country}.` : "";
    return { title, description: description + minimum };
  }
  const template = seoTemplates[locale];

  return {
    title: template.title(name, year),
    description: getBillingSourceText(stats
      ? template.description(
          name,
          regionCount,
          stats.minRegion.country,
          formatUsd(stats.minRegion.priceUsd),
        )
      : template.fallbackDescription(name), billingChannel),
  };
}
