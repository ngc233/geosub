import { getPricingDetailPath } from "./pricing-routes.ts";
import type { SiteLocale } from "./site-locale.ts";
import { paidApp, purchaseSource } from "./software-purchase-scope.ts";

export const shadowrocketApp = {
  identifier: `id${paidApp.id}`,
  url: purchaseSource("US"),
} as const;

const source = `Apple App Store (${shadowrocketApp.identifier})`;
const sourceZh = `Apple App Store（${shadowrocketApp.identifier}）`;

export const shadowrocketMetadata = {
  zh: {
    title: "Shadowrocket（小火箭）多少钱？各区 App Store 价格对比",
    description:
      `Shadowrocket（小火箭）在 ${sourceZh}的一次性购买价仅含客户端，官方不收取月租。比较各区标价，了解港区和美区价格怎么换算，以及购买前需要核对哪些信息。`,
    h1: "Shadowrocket 小火箭比价",
    canonicalUrl: getPricingDetailPath("zh", "software", paidApp.slug),
  },
  en: {
    title: "Shadowrocket Prices by App Store Region",
    description:
      `Compare Shadowrocket prices by region on the ${source}. The one-time price covers only the client. The app has no recurring fee.`,
    h1: "Shadowrocket App Store Prices by Region",
    canonicalUrl: getPricingDetailPath("en", "software", paidApp.slug),
  },
} as const;

export const shadowrocketMainlandCheck = {
  zh: {
    q: "中国大陆 App Store 能找到 Shadowrocket（小火箭）吗？",
    a: `2026-12-19 核对时，${sourceZh}的中国大陆店面页面返回 HTTP 404，当次未见上架。上架情况可能变化，请以当地商店当前显示为准。`,
  },
  en: {
    q: "Was Shadowrocket listed on the mainland China App Store?",
    a: `On 2026-12-19, the mainland China page for ${source} returned HTTP 404. We found no listing at that check. Availability can change.`,
  },
} as const;

export function getShadowrocketPlanCopy(
  locale: SiteLocale,
  productSlug: string | undefined,
  channel: string,
  prices?: {
    regionCount: number;
    lowestCountry?: string | null;
    lowestPrice?: string | null;
  },
) {
  if (productSlug !== paidApp.slug || !["App Store", "available sources"].includes(channel) ||
    (locale !== "zh" && locale !== "en")) return null;
  const zh = locale === "zh";
  const description = zh
    ? `Shadowrocket（小火箭）地区价格表按 ${sourceZh}的当地标价和参考汇率折算。一次性购买仅含客户端，官方不收取月租。`
    : `Shadowrocket on the ${source}. One-time client purchase only. No recurring fee.`;
  const minimum = channel === "App Store" && prices && prices.regionCount > 0 &&
    prices.lowestCountry && prices.lowestPrice
    ? zh
      ? `本次比较的 ${prices.regionCount} 个地区中，${prices.lowestCountry}折合约 ${prices.lowestPrice}，价格最低。`
      : ` ${prices.lowestCountry} is lowest at ${prices.lowestPrice} across ${prices.regionCount} regions.`
    : "";
  return {
    title: zh ? "Shadowrocket（小火箭）地区价格表与汇率换算方法"
      : "Shadowrocket Regional Price Table and Currency Conversion",
    h1: zh ? "Shadowrocket 地区价格表" : "Shadowrocket Regional Price Table",
    description: description.length + minimum.length <= 160 ? description + minimum : description,
  };
}
