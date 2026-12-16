import type { PricingFaq } from "./pricing-seo.ts";
import type { ProductPlan, SubscriptionProduct } from "./public-pricing-model.ts";
import { formatUsd, getPlanStats } from "./public-pricing-model.ts";
import { getProductOverviewDecisionPlans } from "./pricing-product-overview-copy.ts";
import { getProductEditorialContent } from "./product-editorial-content.ts";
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

function buildPlanPriceLabels(locale: "zh" | "en", plan: ProductPlan | undefined) {
  if (!plan?.regions.length) {
    return {
      lowestLabel: locale === "zh" ? "地区价格审核中" : "Under review",
      usReferenceLabel: locale === "zh" ? "暂无美区基准" : "No US baseline",
    };
  }
  const { minRegion, usRegion } = getPlanStats(plan);
  const lowestLabel = locale === "zh"
    ? `${formatUsd(minRegion.priceUsd)}（${minRegion.country} · ${plan.regions.length} 区）`
    : `${formatUsd(minRegion.priceUsd)} (${minRegion.country} · ${plan.regions.length} regions)`;
  const usReferenceLabel = usRegion
    ? `${formatUsd(usRegion.priceUsd)} / ${locale === "zh" ? "月" : "mo"}`
    : locale === "zh"
      ? "暂无美区基准"
      : "No US baseline";
  return { lowestLabel, usReferenceLabel };
}

export function getProductOverviewComparisonModule(
  locale: SiteLocale,
  product: SubscriptionProduct,
): OverviewComparisonModule | null {
  if ((locale !== "zh" && locale !== "en") || product.slug !== "chatgpt") {
    return null;
  }

  // Keep the tier descriptions even if a plan has no comparable prices.
  const pricedPlans = new Map(getProductOverviewDecisionPlans(product).map(plan => [plan.slug, plan]));
  const rows: OverviewComparisonRow[] = product.plans.map((plan) => {
    const editorial = getProductEditorialContent(locale, product.slug, plan.slug);
    const displayName =
      locale === "zh"
        ? getChinesePlanDisplayName(product.name, plan.name)
        : getPlanDisplayName(product.name, plan.name);
    const pricedPlan = pricedPlans.get(plan.slug);
    const { lowestLabel, usReferenceLabel } = buildPlanPriceLabels(locale, pricedPlan);
    return {
      slug: plan.slug,
      displayName,
      namingNote: chatgptNamingNotes[locale][plan.slug] ?? displayName,
      bestFor:
        editorial?.plan.bestFor ??
        (locale === "zh" ? "详见对应套餐页与官方说明。" : "See the plan detail page and official guide."),
      keyDifference:
        editorial?.plan.difference ??
        (locale === "zh" ? "按使用额度与可用工具范围区分。" : "Differentiated by included usage and tool access."),
      coverageCount: pricedPlan?.regions.length ?? 0,
      lowestLabel,
      usReferenceLabel,
      href:
        pricedPlan
          ? getPricingPlanPath(locale, product.category, product.slug, plan.slug)
          : null,
    };
  });

  if (rows.length === 0) return null;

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
  if ((locale !== "zh" && locale !== "en") || product.slug !== "chatgpt") {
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
