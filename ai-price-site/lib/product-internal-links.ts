import type { SiteLocale } from "./site-locale";

export type ProductInternalLinkItem = {
  href: string;
  title: string;
  description: string;
  badge: string;
};

export type ProductGuideLinkItem = {
  slug: string;
  href: string;
  title: string;
  description: string;
  trackingKey?: "shadowrocket_payment_account" | "shadowrocket_ip_check";
};

export type ProductInternalLinkCluster = {
  tracker?: { href: string; title: string };
  guides: readonly ProductGuideLinkItem[];
  countryHubsHeading: string;
  countryHubs: readonly ProductInternalLinkItem[];
  peersHeading: string;
  peers: readonly ProductInternalLinkItem[];
};

const chatgptInternalLinks: Record<"zh" | "en", ProductInternalLinkCluster> = {
  zh: {
    guides: [
      {
        slug: "chatgpt-downgrade",
        href: "/zh/guides/chatgpt-downgrade",
        title: "ChatGPT 变笨/降智怎么办？出口 IP 纯净度排查指南",
        description: "排查 ChatGPT 触发会话降级、联网失败与验证码异常的常见网络诱因。",
      },
      {
        slug: "cross-region-ip",
        href: "/zh/guides/cross-region-ip",
        title: "跨区订阅海外 AI 防锁卡与支付风控自查",
        description: "结账前核对出口地区、时区与账号环境，减少不必要的扣款失败。",
      },
      {
        slug: "payment-account",
        href: "/zh/guides/payment-account",
        title: "跨区订阅账号、地区与支付注意事项",
        description: "了解 App Store 地区限制、账单地址与本地税费口径。",
      },
      {
        slug: "price-guide",
        href: "/zh/guides/price-guide",
        title: "如何看懂全球数字订阅地区价格差异",
        description: "区分本币标价、美元汇率折算与当地实际购买力负担。",
      },
    ],
    countryHubsHeading: "热门地区订阅价格中心",
    countryHubs: [
      {
        href: "/zh/countries/japan",
        title: "日本区订阅价格总览",
        description: "查看日本 App Store 已核验的 AI 与流媒体月付标价及美区差价。",
        badge: "日本 JPY",
      },
      {
        href: "/zh/countries/turkey",
        title: "土耳其区订阅价格总览",
        description: "横向对比土耳其区多款订阅的本币标价与美元折算变化。",
        badge: "土耳其 TRY",
      },
      {
        href: "/zh/countries/india",
        title: "印度区订阅价格总览",
        description: "查看印度 App Store 涵盖低价入门档与主流月付套餐的实测价格。",
        badge: "印度 INR",
      },
      {
        href: "/zh/countries/philippines",
        title: "菲律宾区订阅价格总览",
        description: "查看菲律宾区 App Store 订阅价目与已核验采集日期。",
        badge: "菲律宾 PHP",
      },
    ],
    peersHeading: "同类 AI 订阅横向对比",
    peers: [
      {
        href: "/zh/ai-pricing/claude/pro",
        title: "Claude Pro 全球价格对比",
        description: "对比 Anthropic 同档个人付费套餐在各地区 App Store 的月费与计费边界。",
        badge: "同档 AI",
      },
      {
        href: "/zh/ai-pricing/gemini/pro",
        title: "Google AI Pro（Gemini）全球价格对比",
        description: "对比包含 Google One 云存储的 Gemini 个人档在全球各地区的价格差异。",
        badge: "含云存储",
      },
      {
        href: "/zh/ai-pricing/perplexity/pro",
        title: "Perplexity Pro 全球价格对比",
        description: "对比以深度检索与研究为主的 AI 订阅在各地区的公开月付标价。",
        badge: "AI 搜索",
      },
    ],
  },
  en: {
    guides: [
      {
        slug: "payment-account",
        href: "/en/guides/payment-account",
        title: "Account region, billing and payment checks",
        description: "Understand App Store region requirements, checkout taxes and billing constraints.",
      },
      {
        slug: "price-guide",
        href: "/en/guides/price-guide",
        title: "How to read regional subscription price differences",
        description: "Separate local storefront list prices, USD FX conversions and affordability.",
      },
      {
        slug: "methodology",
        href: "/en/guides/methodology",
        title: "GeoSub pricing data & verification methodology",
        description: "See how GeoSub verifies storefront snapshots, FX dates and tax notes.",
      },
    ],
    countryHubsHeading: "Popular regional pricing hubs",
    countryHubs: [
      {
        href: "/en/countries/japan",
        title: "Japan subscription prices",
        description: "Compare verified monthly App Store prices in Japan against US same-plan baselines.",
        badge: "Japan JPY",
      },
      {
        href: "/en/countries/turkey",
        title: "Turkey subscription prices",
        description: "Review verified Turkish App Store monthly plans with local prices and collection dates.",
        badge: "Turkey TRY",
      },
      {
        href: "/en/countries/india",
        title: "India subscription prices",
        description: "Compare reviewed Indian App Store AI and streaming monthly plans side by side.",
        badge: "India INR",
      },
      {
        href: "/en/countries/philippines",
        title: "Philippines subscription prices",
        description: "Explore reviewed Philippine App Store prices and US baseline comparisons.",
        badge: "Philippines PHP",
      },
    ],
    peersHeading: "Compare peer AI subscriptions",
    peers: [
      {
        href: "/en/ai-pricing/claude/pro",
        title: "Claude Pro price by country",
        description: "Compare Anthropic's standard personal tier across reviewed App Store regions.",
        badge: "AI Peer",
      },
      {
        href: "/en/ai-pricing/gemini/pro",
        title: "Google AI Pro (Gemini) price by country",
        description: "Compare Gemini's personal AI tier bundled with Google One cloud storage.",
        badge: "AI + Storage",
      },
      {
        href: "/en/ai-pricing/perplexity/pro",
        title: "Perplexity Pro price by country",
        description: "Compare regional monthly prices for AI search and research subscriptions.",
        badge: "AI Search",
      },
    ],
  },
};

function shadowrocketInternalLinks(locale: "zh" | "en"): ProductInternalLinkCluster {
  const zh = locale === "zh";
  return {
    guides: [
      {
        slug: "payment-account",
        href: `/${locale}/guides/payment-account`,
        title: zh ? "App Store 账户地区与付款方式" : "App Store region and payment methods",
        description: zh
          ? "购买前核对 Apple 账户地区、当地可用的付款方式和结算金额。"
          : "Check your Apple Account region, accepted payment methods and checkout total before buying.",
        trackingKey: "shadowrocket_payment_account",
      },
      {
        slug: "ip-check",
        href: `/${locale}/ip-check`,
        title: zh ? "检查当前出口 IP" : "Check your public IP",
        description: zh
          ? "查看浏览器当前的出口地区和网络运营商。出口地区不决定 App Store 商店地区。"
          : "See your browser’s network and IP location. Your Apple Account sets the App Store region.",
        trackingKey: "shadowrocket_ip_check",
      },
    ],
    countryHubsHeading: "",
    countryHubs: [],
    peersHeading: zh ? "更多应用的地区价格" : "Regional prices for other apps",
    peers: [
      {
        href: `/${locale}/ai-pricing/chatgpt/plus`,
        title: zh ? "ChatGPT Plus 各区价格" : "ChatGPT Plus by region",
        description: zh ? "比较各地区的 Plus 本币标价与美元折算价。" : "Compare local Plus prices and USD equivalents.",
        badge: "OpenAI",
      },
      {
        href: `/${locale}/ai-pricing/claude/pro`,
        title: zh ? "Claude Pro 各区价格" : "Claude Pro by region",
        description: zh ? "查看 Claude Pro 各地区的本币标价。" : "Check local prices for Claude Pro in each region.",
        badge: "Anthropic",
      },
    ],
  };
}

const internalLinksByProduct: Record<
  string,
  Record<"zh" | "en", ProductInternalLinkCluster>
> = {
  chatgpt: chatgptInternalLinks,
  shadowrocket: { zh: shadowrocketInternalLinks("zh"), en: shadowrocketInternalLinks("en") },
};

export function getProductInternalLinks(
  locale: SiteLocale,
  productSlug: string,
): ProductInternalLinkCluster | null {
  if (locale !== "zh" && locale !== "en") return null;
  const cluster = internalLinksByProduct[productSlug]?.[locale];
  if (productSlug !== "gemini" && productSlug !== "chatgpt") return cluster ?? null;
  const codex = productSlug === "chatgpt";
  const tracker = {
    href: "/" + locale + "/tools/" + (codex ? "codex" : "antigravity") + "-reset",
    title: (codex ? "Codex" : "Antigravity") + (locale === "zh" ? " 额度重置追踪" : " quota reset tracker"),
  };
  return { ...(cluster ?? { guides: [], countryHubsHeading: "", countryHubs: [], peersHeading: tracker.title, peers: [] }), tracker };
}
