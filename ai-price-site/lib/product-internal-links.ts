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
};

export type ProductInternalLinkCluster = {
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

const sharedCountryHubs = {
  zh: chatgptInternalLinks.zh.countryHubs,
  en: chatgptInternalLinks.en.countryHubs,
} as const;

const sharedStandardGuides = {
  zh: [
    {
      slug: "cross-region-ip",
      href: "/zh/guides/cross-region-ip",
      title: "跨区订阅海外服务防锁卡与支付风控自查",
      description: "结账前核对出口地区、时区与账号环境，减少不必要的支付失败。",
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
  en: chatgptInternalLinks.en.guides,
} as const;

const internalLinksByProduct: Record<
  string,
  Record<"zh" | "en", ProductInternalLinkCluster>
> = {
  chatgpt: chatgptInternalLinks,
  "microsoft-copilot": {
    zh: {
      guides: sharedStandardGuides.zh,
      countryHubsHeading: "热门地区订阅价格中心",
      countryHubs: sharedCountryHubs.zh,
      peersHeading: "同类 AI 与办公订阅对比",
      peers: [
        {
          href: "/zh/ai-pricing/chatgpt",
          title: "ChatGPT 全系列价格对比",
          description: "横向比较 OpenAI Go / Plus / Pro 档位与 Microsoft 365 Premium 的定位差异。",
          badge: "核心 AI",
        },
        {
          href: "/zh/ai-pricing/claude/pro",
          title: "Claude Pro 全球价格对比",
          description: "对比同约 20 美元档位的 Anthropic Claude Pro 各地区月付标价。",
          badge: "同档 AI",
        },
        {
          href: "/zh/ai-pricing/gemini/pro",
          title: "Google AI Pro（Gemini）全球价格对比",
          description: "对比同样包含办公套件与云存储权益的 Google AI Pro 全球价格。",
          badge: "办公 + 云盘",
        },
      ],
    },
    en: {
      guides: sharedStandardGuides.en,
      countryHubsHeading: "Popular regional pricing hubs",
      countryHubs: sharedCountryHubs.en,
      peersHeading: "Compare peer AI & productivity subscriptions",
      peers: [
        {
          href: "/en/ai-pricing/chatgpt",
          title: "ChatGPT pricing by country",
          description: "Compare OpenAI Go, Plus, and Pro tiers alongside Microsoft 365 Premium.",
          badge: "Core AI",
        },
        {
          href: "/en/ai-pricing/claude/pro",
          title: "Claude Pro price by country",
          description: "Compare Anthropic's ~$20 personal AI tier across reviewed App Store regions.",
          badge: "AI Peer",
        },
        {
          href: "/en/ai-pricing/gemini/pro",
          title: "Google AI Pro (Gemini) price by country",
          description: "Compare Google's AI + cloud storage bundle against Microsoft 365 Premium.",
          badge: "AI + Storage",
        },
      ],
    },
  },
  "f1-tv": {
    zh: {
      guides: sharedStandardGuides.zh,
      countryHubsHeading: "热门地区流媒体订阅中心",
      countryHubs: sharedCountryHubs.zh,
      peersHeading: "同类海外流媒体价格对比",
      peers: [
        {
          href: "/zh/streaming-pricing/youtube-premium",
          title: "YouTube Premium 全球价格对比",
          description: "对比热门跨区视频流媒体在各地区 App Store 的月费与家庭组差价。",
          badge: "视频流媒体",
        },
        {
          href: "/zh/streaming-pricing/netflix",
          title: "Netflix 全球各地区价格对比",
          description: "查看 Netflix Standard 与 Premium 在全球各地区标价与税费口径。",
          badge: "影视订阅",
        },
        {
          href: "/zh/streaming-pricing/disney",
          title: "Disney+ 全球订阅价格对比",
          description: "对比 Disney+ 含广告、标准与高阶套餐在各地区的月付价格。",
          badge: "流媒体",
        },
      ],
    },
    en: {
      guides: sharedStandardGuides.en,
      countryHubsHeading: "Popular regional pricing hubs",
      countryHubs: sharedCountryHubs.en,
      peersHeading: "Compare major streaming subscriptions",
      peers: [
        {
          href: "/en/streaming-pricing/youtube-premium",
          title: "YouTube Premium pricing by country",
          description: "Compare regional monthly prices for YouTube Premium Individual and Family plans.",
          badge: "Streaming",
        },
        {
          href: "/en/streaming-pricing/netflix",
          title: "Netflix pricing by country",
          description: "Compare reviewed Netflix Standard and Premium monthly prices globally.",
          badge: "Video",
        },
        {
          href: "/en/streaming-pricing/disney",
          title: "Disney+ pricing by country",
          description: "Compare Disney+ monthly tiers across reviewed App Store regions.",
          badge: "Streaming",
        },
      ],
    },
  },
  runwayml: {
    zh: {
      guides: sharedStandardGuides.zh,
      countryHubsHeading: "热门地区订阅价格中心",
      countryHubs: sharedCountryHubs.zh,
      peersHeading: "同类 AI 视频与创意工具对比",
      peers: [
        {
          href: "/zh/ai-pricing/kling-ai",
          title: "可灵 Kling AI 全球价格对比",
          description: "对比同为 AI 视频生成主力平台的 Kling AI 各档位全球月付标价。",
          badge: "AI 视频",
        },
        {
          href: "/zh/ai-pricing/leonardo-ai",
          title: "Leonardo.Ai 全球价格对比",
          description: "对比图像与创意生成工具 Leonardo.Ai 各付费档位地区差价。",
          badge: "AI 图像",
        },
        {
          href: "/zh/ai-pricing/suno/pro",
          title: "Suno Pro 全球价格对比",
          description: "对比同为按积分计费的 AI 音乐创作工具 Suno 各地区月费。",
          badge: "AI 创作",
        },
      ],
    },
    en: {
      guides: sharedStandardGuides.en,
      countryHubsHeading: "Popular regional pricing hubs",
      countryHubs: sharedCountryHubs.en,
      peersHeading: "Compare AI video & creative tools",
      peers: [
        {
          href: "/en/ai-pricing/kling-ai",
          title: "Kling AI pricing by country",
          description: "Compare regional monthly prices for Kling AI video generation tiers.",
          badge: "AI Video",
        },
        {
          href: "/en/ai-pricing/leonardo-ai",
          title: "Leonardo.Ai pricing by country",
          description: "Compare regional App Store prices for Leonardo.Ai creative generation plans.",
          badge: "AI Image",
        },
        {
          href: "/en/ai-pricing/suno/pro",
          title: "Suno Pro price by country",
          description: "Compare credit-based AI music subscription pricing across reviewed regions.",
          badge: "AI Media",
        },
      ],
    },
  },
  "character-ai": {
    zh: {
      guides: sharedStandardGuides.zh,
      countryHubsHeading: "热门地区订阅价格中心",
      countryHubs: sharedCountryHubs.zh,
      peersHeading: "同类 AI 对话订阅对比",
      peers: [
        {
          href: "/zh/ai-pricing/chatgpt",
          title: "ChatGPT 全系列价格对比",
          description: "对比通用 AI 对话标杆 ChatGPT Go / Plus 在各地区的月付标价。",
          badge: "通用 AI",
        },
        {
          href: "/zh/ai-pricing/poe",
          title: "Poe 多模型订阅价格对比",
          description: "对比聚合多款角色与对话模型的 Poe 订阅在各地区的价格差异。",
          badge: "多模型对话",
        },
        {
          href: "/zh/ai-pricing/claude/pro",
          title: "Claude Pro 全球价格对比",
          description: "对比长文本对话与写作能力突出的 Claude Pro 各地区月费。",
          badge: "长文本 AI",
        },
      ],
    },
    en: {
      guides: sharedStandardGuides.en,
      countryHubsHeading: "Popular regional pricing hubs",
      countryHubs: sharedCountryHubs.en,
      peersHeading: "Compare AI chat subscriptions",
      peers: [
        {
          href: "/en/ai-pricing/chatgpt",
          title: "ChatGPT pricing by country",
          description: "Compare regional monthly App Store prices for ChatGPT Go and Plus.",
          badge: "General AI",
        },
        {
          href: "/en/ai-pricing/poe",
          title: "Poe pricing by country",
          description: "Compare multi-model AI chat subscriptions across reviewed App Store regions.",
          badge: "Multi-Model",
        },
        {
          href: "/en/ai-pricing/claude/pro",
          title: "Claude Pro price by country",
          description: "Compare regional App Store pricing for Anthropic's Claude Pro subscription.",
          badge: "AI Chat",
        },
      ],
    },
  },
};

export function getProductInternalLinks(
  locale: SiteLocale,
  productSlug: string,
): ProductInternalLinkCluster | null {
  if (locale !== "zh" && locale !== "en") return null;
  return internalLinksByProduct[productSlug]?.[locale] ?? null;
}
