import { formatUsd, type PlanStats } from "./public-pricing-model.ts";
import { getPricingChannelLabel } from "./pricing-page-facts.ts";
import {
  EN_CHATGPT_PLUS_GOOGLE_EXPERIMENT_ID,
  EN_GROK_SUPER_GOOGLE_EXPERIMENT_ID,
  ZH_CHATGPT_PRO_BING_EXPERIMENT_ID,
  ZH_GEMINI_PRO_BING_EXPERIMENT_ID,
} from "./seo-experiment-locks.ts";
import type { SiteLocale } from "./site-locale";

export const CHATGPT_PRO_5X_METADATA_EXPERIMENT_ID =
  "en-chatgpt-pro-5x-2026-08-25";
export const CHATGPT_PLUS_BING_METADATA_EXPERIMENT_ID =
  "zh-chatgpt-plus-bing-2026-08-25";

const ctrExperiments = new Map([
  ["en/chatgpt/plus", EN_CHATGPT_PLUS_GOOGLE_EXPERIMENT_ID],
  ["en/grok/super", EN_GROK_SUPER_GOOGLE_EXPERIMENT_ID],
  ["zh/chatgpt/pro", ZH_CHATGPT_PRO_BING_EXPERIMENT_ID],
  ["zh/gemini/pro", ZH_GEMINI_PRO_BING_EXPERIMENT_ID],
]);

type PricingMetadataExperiment = {
  id: string;
  title: string;
  description: string;
  heroDescription?: string;
};

function formatExactUsd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function getPricingMetadataExperiment({
  locale,
  productSlug,
  planSlug,
  displayName,
  stats,
  regionCount,
}: {
  locale: SiteLocale;
  productSlug: string;
  planSlug: string;
  displayName: string;
  stats: PlanStats | null;
  regionCount: number;
}): PricingMetadataExperiment | null {
  if (!stats) return null;

  if (
    locale === "zh" &&
    productSlug === "chatgpt" &&
    planSlug === "plus"
  ) {
    const lowestPrice = formatExactUsd(stats.minRegion.priceUsd);
    const usComparison = stats.usRegion ? `，美国基准 ${formatExactUsd(stats.usRegion.priceUsd)}` : "";
    const year = new Date().getFullYear();

    return {
      id: CHATGPT_PLUS_BING_METADATA_EXPERIMENT_ID,
      title: `${displayName} 多少钱？${regionCount}个地区价格对比（${year}）`,
      description: `${displayName} 月费最低约 ${lowestPrice}（${stats.minRegion.country}）${usComparison}。比较 ${regionCount} 个已核验地区的当地价格、税费、汇率与购买力，数据持续更新。`,
      heroDescription: `比较 ${regionCount} 个已核验地区的 ${displayName} 月费：当前最低约 ${lowestPrice}（${stats.minRegion.country}）${usComparison}；并查看当地货币、税费、汇率与购买力。`,
    };
  }

  const id = ctrExperiments.get(`${locale}/${productSlug}/${planSlug}`);
  if (!id) return null;

  // Both render paths receive the same single-platform FX snapshot. Reject
  // ambiguous or inconsistent quotes instead of guessing a billing channel.
  const billingChannel = getPricingChannelLabel({
    regions: [stats.minRegion, stats.maxRegion, ...(stats.usRegion ? [stats.usRegion] : [])],
  });
  if (billingChannel === "available sources") return null;

  const year = new Date().getFullYear();
  const lowestPrice = formatUsd(stats.minRegion.priceUsd);
  const country = stats.minRegion.country;
  const usPrice = stats.usRegion ? formatUsd(stats.usRegion.priceUsd) : null;
  const english = locale === "en";
  const title = english
    ? `${displayName} Cheapest Country (${year}): From ${lowestPrice}/mo`
    : `${displayName} 多少钱？${regionCount}个地区价格对比（${year}）`;
  if (`${title} - GeoSub`.length > (english ? 65 : 60)) return null;

  // Choose whole sentences for the available space. Never truncate a price or country.
  let description: string | undefined;
  if (english) {
    const monthly = `${lowestPrice}/mo (${country})`;
    const lead = `${displayName} starts at ${monthly}.${usPrice ? ` The US price is ${usPrice}.` : ""}`;
    const coverage = regionCount === 1 ? "in 1 region" : `across ${regionCount} regions`;
    const factors = "taxes, exchange rates and purchasing power";
    const comparison = usPrice ? ` US: ${usPrice}.` : "";
    const overview = `Compare ${billingChannel} prices, ${factors} ${coverage}.`;
    description = [
      `${lead} ${overview}`,
      `${lead} Review ${billingChannel} prices ${coverage} and see how ${factors} vary.`,
      `${lead} Review ${billingChannel} prices ${coverage} and see how local ${factors} affect the cost.`,
      `${displayName} from ${monthly}.${comparison} ${overview}`,
      `From ${monthly}.${comparison} ${overview}`,
    ].find(text => text.length >= 140 && text.length <= 160);
  } else {
    const lead = `${displayName} 月费最低约 ${lowestPrice}（${country}）${usPrice ? `，美国基准价为 ${usPrice}` : ""}。`;
    const scope = `比较 ${regionCount} 个地区的 ${billingChannel} 本地货币标价`;
    description = [
      `${lead}${scope}，了解税费与汇率如何影响折算价格，结合当地购买力判断订阅负担。`,
      `${lead}${scope}，了解不同地区的税费与汇率如何影响折算价格，结合当地收入和购买力差异判断每月订阅负担。`,
      `${lead}${scope}，查看税费、汇率和购买力差异。`,
    ].find(text => text.length >= 90 && text.length <= 115);
  }
  return description ? { id, title, description, heroDescription: description } : null;
}
