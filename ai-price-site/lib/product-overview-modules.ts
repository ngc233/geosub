import type { PricingFaq } from "./pricing-seo.ts";
import type { ProductPlan, SubscriptionProduct } from "./public-pricing-model.ts";
import { formatUsd, getDefaultPlanRegions, getPlanStats } from "./public-pricing-model.ts";
import { getPricingChannelLabel } from "./pricing-page-facts.ts";
import { getProductEditorialContent } from "./product-editorial-content.ts";
import { batchA1Editorial } from "./batch-a1-editorial.ts";
import { getPlanBillingContent } from "./plan-billing-content.ts";
import { getChinesePlanDisplayName, getPlanDisplayName } from "./pricing-labels.ts";
import { getPricingPlanPath } from "./pricing-routes.ts";
import type { SiteLocale } from "./site-locale.ts";

export type OverviewComparisonRow = {
  slug: string;
  displayName: string;
  namingNote: string;
  bestFor: string;
  keyDifference: string;
  coverageCount: number;
  lowestLabel: string;
  usReferenceLabel: string;
  href: string | null;
};

export type OverviewComparisonModule = {
  heading: string;
  subheading: string;
  columns: readonly [string, string, string, string, string, string];
  rows: OverviewComparisonRow[];
  channelBoundaryHeading: string;
  channelBoundaryBody: string;
  sources: readonly { label: string; href: string }[];
};

const chatgptNamingNotes: Record<"zh" | "en", Record<string, string>> = {
  zh: {
    go: "官方入门档（Go）",
    plus: "官方主流档（Plus）",
    "pro-5x": "现称 Pro 100（保留 pro-5x 稳定路径）",
    pro: "现称 Pro 200（保留 pro 稳定路径）",
    "pro-500": "现称 Pro 500（独立高阶档，含 Ultrafast）",
  },
  en: {
    go: "Entry personal tier (Go)",
    plus: "Standard personal tier (Plus)",
    "pro-5x": "Officially Pro 100 (stable pro-5x URL)",
    pro: "Officially Pro 200 (stable pro URL)",
    "pro-500": "Officially Pro 500 (separate top tier with Ultrafast)",
  },
};

const chatgptSources: Record<"zh" | "en", readonly { label: string; href: string }[]> = {
  zh: [
    { label: "OpenAI ChatGPT 官方定价页", href: "https://openai.com/chatgpt/pricing/" },
    { label: "OpenAI Pro 档位官方说明", href: "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers" },
    { label: "ChatGPT 订阅与 API 计费区分", href: "https://help.openai.com/en/articles/7039783-how-can-i-access-the-chatgpt-api" },
  ],
  en: [
    { label: "Official ChatGPT pricing", href: "https://openai.com/chatgpt/pricing/" },
    { label: "About ChatGPT Pro tiers", href: "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers" },
    { label: "ChatGPT subscription vs API billing", href: "https://help.openai.com/en/articles/7039783-how-can-i-access-the-chatgpt-api" },
  ],
};

function formatBillingUnit(locale: "zh" | "en", billing: ProductPlan["billing"]): string {
  switch (billing) {
    case "monthly":
      return locale === "zh" ? " / 月" : " / mo";
    case "yearly":
      return locale === "zh" ? " / 年" : " / yr";
    case "quarterly":
      return locale === "zh" ? " / 季" : " / qtr";
    case "weekly":
      return locale === "zh" ? " / 周" : " / wk";
    case "one_time":
      return locale === "zh" ? "（一次性）" : " (one-time)";
    case "lifetime":
      return locale === "zh" ? "（终身）" : " (lifetime)";
    case "unknown":
    default:
      return "";
  }
}

function formatBillingCycleLabel(locale: "zh" | "en", billing: ProductPlan["billing"]): string {
  switch (billing) {
    case "monthly":
      return locale === "zh" ? "月付" : "monthly";
    case "yearly":
      return locale === "zh" ? "年付" : "annual";
    case "quarterly":
      return locale === "zh" ? "季付" : "quarterly";
    case "weekly":
      return locale === "zh" ? "周付" : "weekly";
    case "one_time":
      return locale === "zh" ? "一次性付费" : "one-time";
    case "lifetime":
      return locale === "zh" ? "终身买断" : "lifetime";
    case "unknown":
    default:
      return "";
  }
}

function isUnverifiedRegion(region: { dataQuality?: string }): boolean {
  return Boolean(region.dataQuality && region.dataQuality !== "verified");
}

function formatDataQualityTag(locale: "zh" | "en", dataQuality?: string): string {
  switch (dataQuality) {
    case "estimated":
      return locale === "zh" ? " · 估算" : " · estimated";
    case "stale":
      return locale === "zh" ? " · 待更新" : " · stale";
    case "pending_review":
      return locale === "zh" ? " · 待复核" : " · pending review";
    case "unknown":
      return locale === "zh" ? " · 未核验" : " · unverified";
    default:
      return "";
  }
}

function resolveBatchA1OverviewBilling(
  locale: "zh" | "en",
  productSlug: string,
  scopedPlans: ProductPlan[],
) {
  const pricedPlans = scopedPlans.filter((plan) => plan.regions.length > 0);
  if (pricedPlans.length === 0) return null;
  if (pricedPlans.some((plan) => plan.regions.some(isUnverifiedRegion))) {
    return null;
  }
  const planBillings = pricedPlans.map((plan) =>
    getPlanBillingContent({ locale, productSlug, plan }),
  );
  if (planBillings.some((item) => item === null)) {
    return null;
  }
  return planBillings[0];
}

function buildPlanPriceLabels(locale: "zh" | "en", scopedPlan: ProductPlan) {
  if (scopedPlan.regions.length === 0) {
    return {
      lowestLabel: locale === "zh" ? "地区价格审核中" : "Under review",
      usReferenceLabel: locale === "zh" ? "暂无美区基准" : "No US baseline",
    };
  }
  const stats = getPlanStats(scopedPlan);
  const usRegion = scopedPlan.regions.find((r) => r.code.toUpperCase() === "US");
  const billingUnit = formatBillingUnit(locale, scopedPlan.billing);
  const minQualityTag = stats ? formatDataQualityTag(locale, stats.minRegion.dataQuality) : "";
  const usQualityTag = usRegion ? formatDataQualityTag(locale, usRegion.dataQuality) : "";
  const lowestLabel = stats
    ? locale === "zh"
      ? `${formatUsd(stats.minRegion.priceUsd)}（${stats.minRegion.country} · ${scopedPlan.regions.length} 区${minQualityTag}）`
      : `${formatUsd(stats.minRegion.priceUsd)} (${stats.minRegion.country} · ${scopedPlan.regions.length} ${scopedPlan.regions.length === 1 ? "region" : "regions"}${minQualityTag})`
    : locale === "zh"
      ? `已覆盖 ${scopedPlan.regions.length} 区`
      : `${scopedPlan.regions.length} regions`;
  const usReferenceLabel = usRegion
    ? `${formatUsd(usRegion.priceUsd)}${billingUnit}${usQualityTag}`
    : locale === "zh"
      ? "暂无美区基准"
      : "No US baseline";
  return { lowestLabel, usReferenceLabel };
}

export function getProductOverviewComparisonModule(
  locale: SiteLocale,
  product: SubscriptionProduct,
): OverviewComparisonModule | null {
  if (locale !== "zh" && locale !== "en") {
    return null;
  }

  const batchA1 = batchA1Editorial[locale][product.slug];
  if (product.slug !== "chatgpt" && !batchA1) {
    return null;
  }

  const scopedPlans = product.plans.map((plan) => ({
    ...plan,
    regions: getDefaultPlanRegions(plan),
  }));

  const rows: OverviewComparisonRow[] = scopedPlans.map((plan) => {
    const editorial = getProductEditorialContent(locale, product.slug, plan.slug);
    const displayName =
      locale === "zh"
        ? getChinesePlanDisplayName(product.name, plan.name)
        : getPlanDisplayName(product.name, plan.name);
    const { lowestLabel, usReferenceLabel } = buildPlanPriceLabels(locale, plan);
    const planMatchesCuratedAppStoreMonthly =
      plan.regions.length > 0 &&
      !plan.regions.some(isUnverifiedRegion) &&
      getPlanBillingContent({ locale, productSlug: product.slug, plan }) !== null;
    const dynamicPlanNote = (() => {
      const ch = getPricingChannelLabel(plan);
      const cy = formatBillingCycleLabel(locale, plan.billing);
      if (ch && cy) return `${ch} · ${cy}`;
      if (ch) return ch;
      if (cy) return cy;
      return displayName;
    })();
    return {
      slug: plan.slug,
      displayName,
      namingNote:
        product.slug === "chatgpt"
          ? chatgptNamingNotes[locale][plan.slug] ?? displayName
          : batchA1 && !planMatchesCuratedAppStoreMonthly
            ? dynamicPlanNote
            : editorial?.plan.availabilityNote ?? displayName,
      bestFor:
        editorial?.plan.bestFor ??
        (locale === "zh" ? "详见对应套餐页与官方说明。" : "See the plan detail page and official guide."),
      keyDifference:
        editorial?.plan.difference ??
        (locale === "zh" ? "按使用额度与可用工具范围区分。" : "Differentiated by included usage and tool access."),
      coverageCount: plan.regions.length,
      lowestLabel,
      usReferenceLabel,
      href:
        plan.regions.length > 0
          ? getPricingPlanPath(locale, product.category, product.slug, plan.slug)
          : null,
    };
  });

  if (rows.length === 0) return null;

  if (batchA1) {
    const pricedPlans = scopedPlans.filter((plan) => plan.regions.length > 0);
    const activePlans = pricedPlans.length > 0 ? pricedPlans : scopedPlans;
    const hasUnverifiedPrices = activePlans.some((plan) =>
      plan.regions.some(isUnverifiedRegion),
    );
    const billing = resolveBatchA1OverviewBilling(locale, product.slug, scopedPlans);
    const channels = Array.from(
      new Set(activePlans.map((plan) => getPricingChannelLabel(plan)).filter(Boolean)),
    ).sort();
    const cycleLabels = Array.from(
      new Set(
        activePlans
          .map((plan) => formatBillingCycleLabel(locale, plan.billing))
          .filter(Boolean),
      ),
    ).sort();
    const hasUnknownCycle = activePlans.some(
      (plan) => !formatBillingCycleLabel(locale, plan.billing),
    );
    const channelText =
      channels.length > 0
        ? channels.join(" / ")
        : locale === "zh"
          ? "当前收录渠道"
          : "available sources";
    const cycleText = cycleLabels.join(" / ");
    const qualityPrefixZh = hasUnverifiedPrices ? "当前收录" : "已核验";
    const qualityPrefixEn = hasUnverifiedPrices ? "recorded" : "reviewed";
    const isMixedScope =
      channels.length > 1 ||
      cycleLabels.length > 1 ||
      (hasUnknownCycle && cycleLabels.length > 0);
    const fallbackBody = isMixedScope
      ? locale === "zh"
        ? `本页各套餐分别按各自对应的${qualityPrefixZh}渠道（${channelText}）${cycleText ? `与计费周期（${cycleText}${hasUnknownCycle ? " / 部分未标注周期" : ""}）` : ""}单独比较地区差异，不跨渠道或跨周期混排。`
        : `Each plan on this page compares ${qualityPrefixEn} regional prices within its own channel (${channelText})${cycleText ? ` and billing cycle (${cycleText}${hasUnknownCycle ? " / unspecified cycle" : ""})` : ""} without mixing channels or cycles.`
      : locale === "zh"
        ? `本页统一按${qualityPrefixZh}的 ${channelText}${cycleText ? ` ${cycleText}` : ""}公开标价比较各地区差异，不混入其他渠道或不同计费周期的报价。`
        : `This page compares ${qualityPrefixEn} ${cycleText ? `${cycleText} ` : ""}${channelText} list prices within one consistent scope without mixing other billing channels or cycles.`;
    const canonicalSourceUrls = Array.from(
      new Set(
        Object.keys(batchA1.plans)
          .sort()
          .map((slug) => batchA1.plans[slug]?.sourceUrl)
          .filter((url): url is string => Boolean(url)),
      ),
    );
    const sources = billing?.sources?.length
      ? billing.sources
      : canonicalSourceUrls.map((href) => ({ label: batchA1.sourceLabel, href }));
    const lowestColLabel = hasUnverifiedPrices
      ? locale === "zh"
        ? "最低价"
        : "Lowest Price"
      : locale === "zh"
        ? "最低价（已核验）"
        : "Lowest Verified";
    const subheading = billing
      ? batchA1.summary
      : locale === "zh"
        ? `按 ${product.name} 当前收录套餐的${channelText}${cycleText && !hasUnknownCycle ? `（${cycleText}）` : ""}公开标价整理，请结合各套餐行标注的渠道与计费周期对比。`
        : `Structured comparison of ${product.name} plans using current ${channelText}${cycleText && !hasUnknownCycle ? ` (${cycleText})` : ""} list prices; check each plan row for exact channel and billing cycle.`;
    return {
      heading:
        locale === "zh"
          ? `${product.name} 套餐定位与选型说明`
          : `${product.name} plan positioning & selection guide`,
      subheading,
      columns:
        locale === "zh"
          ? ["套餐与说明", "核心适用场景", "层级定位与区别", lowestColLabel, "美国基准", "详情"]
          : ["Plan & Notes", "Best For", "Key Differentiation", lowestColLabel, "US Baseline", "Details"],
      rows,
      channelBoundaryHeading:
        billing?.title ??
        (locale === "zh" ? "订阅渠道与计费口径说明" : "Billing channel & pricing scope"),
      channelBoundaryBody: billing?.body ?? fallbackBody,
      sources,
    };
  }

  if (locale === "zh") {
    return {
      heading: "ChatGPT 全系列套餐选型对比（Go / Plus / Pro）",
      subheading:
        "按官方个人月付定位与 GeoSub 已核验的 App Store 公开价格整理，不混入 Team/Enterprise 或 OpenAI API 按量计费。",
      columns: ["套餐与命名", "核心适用场景", "层级定位与区别", "最低价（已核验）", "美国基准", "详情"],
      rows,
      channelBoundaryHeading: "订阅渠道与 API 计费口径说明",
      channelBoundaryBody:
        "本页价格表统一采用已核验的 App Store 月付公开标价，不把 OpenAI 官网 Web 美元/当地币种报价直接混入同一排行。不同渠道在税费显示、汇率和续订管理上可能存在差异；此外，ChatGPT 个人订阅（Go / Plus / Pro）与 OpenAI API 开发者按量计费属于两套独立账单，互相不包含额度。",
      sources: chatgptSources.zh,
    };
  }

  return {
    heading: "ChatGPT plan selection matrix (Go, Plus & Pro tiers)",
    subheading:
      "Structured comparison combining OpenAI's official personal tier positioning with GeoSub's reviewed monthly App Store prices. Team, Enterprise, and API usage billing are excluded.",
    columns: ["Tier & Naming", "Best For", "Key Differentiation", "Lowest Verified", "US Baseline", "Details"],
    rows,
    channelBoundaryHeading: "Billing channel & OpenAI API boundary",
    channelBoundaryBody:
      "Regional rankings on this page use reviewed monthly App Store list prices and do not mix OpenAI website quotes into the same scope. Web and App Store checkouts can differ in currency, tax display, and billing management. ChatGPT personal subscriptions (Go, Plus, and Pro) are billed separately from OpenAI API usage.",
    sources: chatgptSources.en,
  };
}

export function getProductOverviewSpecificFaqs({
  locale,
  product,
}: {
  locale: SiteLocale;
  product: SubscriptionProduct;
}): PricingFaq[] {
  if (locale !== "zh" && locale !== "en") {
    return [];
  }

  if (batchA1Editorial[locale][product.slug]) {
    const scopedPlans = product.plans.map((plan) => ({
      ...plan,
      regions: getDefaultPlanRegions(plan),
    }));
    return resolveBatchA1OverviewBilling(locale, product.slug, scopedPlans)?.faqs ?? [];
  }

  if (product.slug !== "chatgpt") {
    return [];
  }

  if (locale === "zh") {
    return [
      {
        q: "ChatGPT Go、Plus、Pro 100、Pro 200 和 Pro 500 有什么区别？",
        a: "Go 是较低价的日常入门档；Plus 面向需要更高消息、上传、记忆上下文额度及 Codex/高级模型访问的个人用户；Pro 100（原 pro-5x）、Pro 200（原 pro）与 Pro 500 面向更高强度专业使用，其中 Pro 500 属于更高阶档位并包含 Ultrafast。具体动态额度以 OpenAI 官方套餐页为准。",
      },
      {
        q: "ChatGPT 官网 Web 订阅和 App Store 订阅价格为什么不一样？",
        a: "App Store 各地区标价会受到苹果商店定价档位、当地增值税/消费税展示规则以及商店汇率调整节奏影响；官网 Web 订阅则遵循 OpenAI 自身的计费币种与结账税费政策。GeoSub 将 App Store 月付作为统一比较口径，不将不同渠道混排。",
      },
      {
        q: "订阅 ChatGPT Plus 或 Pro 包含 OpenAI API 调用费用吗？",
        a: "不包含。ChatGPT 个人会员订阅与 OpenAI Platform API 属于独立计费产品，在应用中调用 API 需要单独充值或按 token 用量结算，不能用本页订阅月费替代 API 成本。",
      },
    ];
  }

  return [
    {
      q: "How do ChatGPT Go, Plus, Pro 100, Pro 200, and Pro 500 differ?",
      a: "Go is OpenAI's lower-priced entry tier for everyday use. Plus expands message, upload, memory, context, and Codex/advanced model limits for regular personal workflows. Pro 100 (pro-5x URL), Pro 200 (pro URL), and Pro 500 serve progressively heavier professional workloads, with Pro 500 adding Ultrafast. Exact included limits follow OpenAI's official pricing documentation.",
    },
    {
      q: "Why can ChatGPT App Store prices differ from OpenAI website prices?",
      a: "Regional App Store prices reflect Apple storefront price tiers, local VAT/GST display rules, and store FX update cycles, whereas OpenAI website checkout follows OpenAI's own billing currency and tax handling. GeoSub keeps App Store monthly prices in a single comparable scope rather than mixing channels.",
    },
    {
      q: "Does a ChatGPT Plus or Pro subscription include OpenAI API credits?",
      a: "No. ChatGPT personal subscriptions and OpenAI Platform API usage are billed separately. Developer API requests require separate platform billing and cannot be covered by a consumer ChatGPT subscription.",
    },
  ];
}
