import { xPremiumBilling } from "./x-premium-editorial.ts";
import type { ProductPlan } from "./public-pricing-model";
import type { PricingFaq } from "./pricing-seo";
import type { SiteLocale } from "./site-locale";

export type PlanBillingContent = {
  title: string;
  body: string;
  faqs: PricingFaq[];
  sources: { label: string; href: string }[];
};

const proSource = "https://support.claude.com/en/articles/8325606-what-is-the-pro-plan";
const apiSource = "https://support.claude.com/en/articles/9876003-i-have-a-paid-claude-subscription-pro-max-team-or-enterprise-plans-why-do-i-have-to-pay-separately-to-use-the-claude-api-and-console";

const claudeProBilling: Record<"zh" | "en", PlanBillingContent> = {
  zh: {
    title: "比较价格前，先确认平台和付费周期",
    body: "本页比较 Claude Pro 的 App Store 月付订阅价格。比较官网或其他平台报价时，请先确认是否同为月付、是否包含税费，以及页面显示的是实际扣款金额还是年付折算的月均价格。年付方案通常一次收取全年费用；把年费除以十二得到的月均成本，不代表可以按这个金额逐月付款。请以对应平台的官方结算页为准。",
    faqs: [
      {
        q: "本页的月付价格可以直接与年付月均价比较吗？",
        a: "可以作为了解成本的参考，但需要分别标注。请同时核对计费平台、全年总额、扣款周期和税费。GeoSub 的地区月付价格排名不混入官网年付折算价，也不据此断言某个平台一定更便宜。",
      },
      {
        q: "Claude Pro 订阅是否包含 API 调用费用？",
        a: "不包含。Claude Pro 订阅与 Claude Console/API 属于不同的计费产品。使用 API 构建应用需要单独开通并支付相应使用费用，不能把本页的订阅月费当作 API 的总成本。",
      },
    ],
    sources: [
      { label: "Claude Pro 官方计费说明", href: proSource },
      { label: "订阅与 API 的计费区别", href: apiSource },
    ],
  },
  en: {
    title: "Check the billing platform and payment schedule",
    body: "This page compares monthly Claude Pro subscriptions offered through the App Store. Before comparing a quote from the website or another platform, check its billing period, tax treatment, and whether it shows the amount charged or an annual plan's monthly equivalent. An annual subscription is charged for the year; dividing that amount by twelve does not make it a monthly payment plan. Check the relevant platform's checkout for the final amount.",
    faqs: [
      {
        q: "Can I compare these monthly prices with an annual plan's monthly equivalent?",
        a: "You can use both to understand costs, but keep the billing platform, annual total, payment schedule, and taxes visible. GeoSub's monthly regional rankings do not mix in annual website prices divided by twelve, and do not establish that one platform is always cheaper.",
      },
      {
        q: "Does Claude Pro include API usage?",
        a: "No. A Claude Pro subscription and Claude Console/API usage are billed separately. If you use the API to build an application, you need separate Console access and usage billing. The subscription price shown here is not the total cost of running an API application.",
      },
    ],
    sources: [
      { label: "Official Claude Pro billing guide", href: proSource },
      { label: "Subscription and API billing explained", href: apiSource },
    ],
  },
};

// Official plan and X benefit descriptions reviewed on 2026-09-13.
// This date is separate from the live price collection timestamp.
const grokHeavyBilling: Record<"zh" | "en", PlanBillingContent> = {
  "zh": {
    "title": "比较 Heavy 前，先核对套餐名称",
    "body": "官方比较列表包含 SuperGrok Lite、SuperGrok、SuperGrok Plus 和 SuperGrok Heavy。本站这张价格表对应 Heavy；其他层级的价格和权益不能直接套用到这里。比较时请同时核对套餐、计费周期和付款平台。",
    "faqs": [
      {
        "q": "SuperGrok Plus 和 SuperGrok Heavy 是同一个套餐吗？",
        "a": "官方将 Plus 与 Heavy 分列。不要把 Plus 的报价当成 Heavy 的价格；请在官方订阅页面核对所选层级。"
      },
      {
        "q": "X Premium+ 附带的 SuperGrok 是否就是 Heavy？",
        "a": "X 的官方说明列出 SuperGrok 访问权益，但该条说明没有明确写为 Heavy。订阅前请核对账号显示的套餐名称和权益，不能仅凭 Premium+ 名称认定已包含 Heavy。"
      }
    ],
    "sources": [
      {
        "label": "Grok 官方套餐比较",
        "href": "https://x.ai/pricing"
      },
      {
        "label": "X Premium 官方权益说明",
        "href": "https://help.x.com/en/using-x/x-premium"
      }
    ]
  },
  "en": {
    "title": "Check the tier before comparing Heavy",
    "body": "The official comparison lists SuperGrok Lite, SuperGrok, SuperGrok Plus and SuperGrok Heavy. This price table is for Heavy. Match the tier, billing period and payment platform before comparing another offer.",
    "faqs": [
      {
        "q": "Are SuperGrok Plus and SuperGrok Heavy the same plan?",
        "a": "The official comparison lists them separately. A Plus quote is not a Heavy price; check the selected tier on the official subscription page."
      },
      {
        "q": "Does the SuperGrok benefit in X Premium+ mean Heavy?",
        "a": "X lists SuperGrok access as a Premium+ benefit, but that description does not explicitly name Heavy. Check the tier and benefits shown in your account before treating Premium+ as Heavy access."
      }
    ],
    "sources": [
      {
        "label": "Official Grok plan comparison",
        "href": "https://x.ai/pricing"
      },
      {
        "label": "Official X Premium benefits",
        "href": "https://help.x.com/en/using-x/x-premium"
      }
    ]
  }
};

const openaiPricingSource = "https://openai.com/chatgpt/pricing/";
const openaiProTiersSource = "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers";
const openaiApiBillingSource = "https://help.openai.com/en/articles/7039783-how-can-i-access-the-chatgpt-api";

const chatgptAppStoreBilling: Record<"zh" | "en", PlanBillingContent> = {
  zh: {
    title: "订阅渠道、套餐命名与 OpenAI API 计费边界",
    body: "本页主表比较的是已核验的 ChatGPT App Store 月付公开标价，不与 OpenAI 官网 Web 美元或本地币种报价混排。App Store 与官网在税费展示方式、结算币种和调价节奏上可能存在差异；Pro 100（路径 pro-5x）、Pro 200（路径 pro）与 Pro 500 均按独立个人月付档位区分。此外，ChatGPT 个人订阅不包含 OpenAI API 开发者调用额度。",
    faqs: [
      {
        q: "ChatGPT 官网 Web 订阅和 App Store 订阅价格为什么会有差异？",
        a: "App Store 各地区标价遵循苹果商店价格档位、当地含税展示规则和商店汇率调整节奏，而官网 Web 订阅按 OpenAI 自身计费币种与结账税费规则结算。GeoSub 保持单一 App Store 口径排名，避免跨渠道混比造成误判。",
      },
      {
        q: "订阅 ChatGPT Go、Plus 或 Pro 是否包含 OpenAI API 费用？",
        a: "不包含。ChatGPT 消费者订阅与 OpenAI Platform API 属于两套独立账单系统。在程序或第三方工具中调用 OpenAI API 需要单独开通 API 账户并按实际 token 用量付费。",
      },
      {
        q: "ChatGPT Pro 100、Pro 200 和 Pro 500 与历史 5x/20x 命名是什么关系？",
        a: "OpenAI 现行官方命名将个人高阶档位区分为 Pro 100、Pro 200 与 Pro 500（含 Ultrafast）。为保证历史链接与搜索收录稳定，GeoSub 继续保留 pro-5x（对应 Pro 100）和 pro（对应 Pro 200）规范路径；历史倍数标签不代表固定额度倍率，实际包含用量以官方套餐说明为准。",
      },
    ],
    sources: [
      { label: "OpenAI ChatGPT 官方定价", href: openaiPricingSource },
      { label: "ChatGPT Pro 档位官方说明", href: openaiProTiersSource },
      { label: "ChatGPT 订阅与 API 计费区别", href: openaiApiBillingSource },
    ],
  },
  en: {
    title: "Billing channel, tier naming, and OpenAI API boundaries",
    body: "This table compares reviewed monthly ChatGPT App Store list prices and keeps OpenAI website quotes out of the same ranking scope. App Store and website checkouts can differ in billing currency, tax display, and exchange-rate updates. Pro 100 (pro-5x URL), Pro 200 (pro URL), and Pro 500 are separate personal monthly tiers, and none of the consumer ChatGPT subscriptions include OpenAI API usage credits.",
    faqs: [
      {
        q: "Why do ChatGPT App Store prices differ from OpenAI website prices?",
        a: "Regional App Store prices reflect Apple storefront price tiers, local tax-inclusive display rules, and store FX update timing, whereas OpenAI website checkout follows OpenAI's own currency and tax policies. GeoSub compares reviewed App Store monthly prices within one consistent scope rather than mixing channels.",
      },
      {
        q: "Does a ChatGPT Go, Plus, or Pro subscription include OpenAI API usage?",
        a: "No. ChatGPT personal subscriptions and OpenAI Platform API access are billed separately. Running applications or developer integrations through the API requires separate API billing based on token usage.",
      },
      {
        q: "How do ChatGPT Pro 100, Pro 200, and Pro 500 relate to legacy 5x and 20x labels?",
        a: "OpenAI now names its higher personal tiers Pro 100, Pro 200, and Pro 500 (including Ultrafast). GeoSub preserves the stable pro-5x (Pro 100) and pro (Pro 200) URLs for link continuity; legacy multiplier names do not represent fixed usage ratios, and current limits follow OpenAI's official tier guide.",
      },
    ],
    sources: [
      { label: "Official ChatGPT pricing", href: openaiPricingSource },
      { label: "About ChatGPT Pro tiers", href: openaiProTiersSource },
      { label: "ChatGPT subscription vs API billing", href: openaiApiBillingSource },
    ],
  },
};

const ms365PricingSource = "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products";
const f1TvPricingSource = "https://www.formula1.com/en-us/subscribe-to-f1-tv";
const runwayPricingSource = "https://runwayml.com/pricing";
const characterAiPlusSource = "https://character.ai/plus";

const batchA1Billing: Record<string, Record<"zh" | "en", PlanBillingContent>> = {
  "microsoft-copilot": {
    zh: {
      title: "Copilot 套餐演进与 App Store 计费边界",
      body: "微软已将原独立 Copilot Pro 整合至 Microsoft 365 个人与家庭订阅体系中。本页统一比较 App Store 已核验的月付标价；官网年付及企业版 Copilot Business/Enterprise 独立计费，不混入本页。",
      faqs: [
        {
          q: "原来的 Copilot Pro 和现在的 Microsoft 365 Premium 是什么关系？",
          a: "微软已下线独立销售的 Copilot Pro（原美区约 20 美元/月），并将其高阶 AI 额度整合进 Microsoft 365 Premium。目前 Personal 已内置应用内 Copilot、Family 已支持最多 6 人共享，而 Premium 的核心区别在于更高的 AI 使用上限与进阶 Copilot 能力。",
        },
        {
          q: "Microsoft 365 Premium 共享给家人后，所有成员都能用高级 Copilot AI 吗？",
          a: "通常只有主订阅账号本人可使用包含的高阶 Copilot AI 权益，其他被共享的家庭成员主要共享 Office 应用与 OneDrive 云空间，具体以微软官方当前权益页为准。",
        },
        {
          q: "Microsoft Copilot 在 App Store 买和微软官网买有什么区别？",
          a: "App Store 按苹果地区价格档位与本地税费口径展示月付标价；微软官网则常提供年付折扣或地区促销。GeoSub 在同一 App Store 月付口径下做跨区对比，避免混算渠道。",
        },
      ],
      sources: [{ label: "微软官方 Microsoft 365 套餐对比", href: ms365PricingSource }],
    },
    en: {
      title: "Copilot tier evolution & App Store billing scope",
      body: "Microsoft folded its retired standalone Copilot Pro tier into consumer Microsoft 365 subscriptions. This page compares reviewed monthly App Store prices within one consistent scope and excludes annual web promos and commercial Copilot Business/Enterprise seats.",
      faqs: [
        {
          q: "What happened to standalone Copilot Pro compared with Microsoft 365 Premium?",
          a: "Microsoft retired standalone Copilot Pro ($20/month previously) and folded its higher-tier AI allowances into Microsoft 365 Premium ($19.99/month US web benchmark). While Personal already includes in-app Copilot and Family already supports up to 6 users, Premium distinguishes itself with higher AI usage limits and advanced Copilot features.",
        },
        {
          q: "Do shared household members receive full Copilot AI features on Microsoft 365 Premium?",
          a: "While apps and storage can be shared with up to 6 people, advanced Copilot AI entitlements are scoped to the primary account owner under Microsoft's official consumer terms.",
        },
        {
          q: "Why do App Store monthly prices differ from Microsoft.com?",
          a: "App Store monthly list prices follow Apple storefront tiers and local tax display rules, whereas Microsoft.com often offers annual billing discounts. GeoSub compares reviewed monthly App Store prices without mixing billing channels.",
        },
      ],
      sources: [{ label: "Official Microsoft 365 plan comparison", href: ms365PricingSource }],
    },
  },
  "f1-tv": {
    zh: {
      title: "F1 TV 版权地区限制与订阅口径说明",
      body: "F1 TV 各套餐的可用性受各国 F1 独家转播权严格约束。本页统一比较 App Store 已核验的月付标价，订阅前务必确认目标地区是否开放 F1 TV Pro 实时视频直播。",
      faqs: [
        {
          q: "F1 TV Access 和 F1 TV Pro 最核心的区别是什么？",
          a: "F1 TV Access 仅提供实时计时遥测数据、历史档案及延迟点播录像，不含赛事视频直播；F1 TV Pro 解锁 F1、F2、F3 与 F1 Academy 全程高清直播、实时车载镜头与车队无线电。",
        },
        {
          q: "为什么有些国家买不到 F1 TV Pro？",
          a: "F1 在部分国家/地区将独家直播权授予了本地电视台或流媒体平台，因此 F1 官方仅在拥有直售权的地区开放 F1 TV Pro，受限地区通常只提供 F1 TV Access。",
        },
        {
          q: "跨区比较 F1 TV 价格前需要确认什么？",
          a: "除 App Store 标价与汇率差价外，F1 TV 会结合账号订阅地区与实际播放所在地校验可用内容与直播权限，请以 F1 官方地区内容表与 App Store 结账页为准。",
        },
      ],
      sources: [{ label: "F1 TV 官方订阅与权益说明", href: f1TvPricingSource }],
    },
    en: {
      title: "F1 TV broadcast-rights availability & billing scope",
      body: "F1 TV plan availability depends strictly on regional Formula 1 broadcast rights. This page compares reviewed monthly App Store list prices; always confirm whether F1 TV Pro live streaming is permitted in your viewing territory before subscribing.",
      faqs: [
        {
          q: "What is the main difference between F1 TV Access and F1 TV Pro?",
          a: "F1 TV Access provides live timing telemetry, archives, and delayed full race replays without live video; F1 TV Pro unlocks live HD broadcasts of every F1, F2, F3, and F1 Academy session plus live driver onboard cameras and team radio.",
        },
        {
          q: "Why is F1 TV Pro unavailable in some countries?",
          a: "In territories where third-party broadcasters hold exclusive live Formula 1 rights, F1 only offers F1 TV Access rather than F1 TV Pro.",
        },
        {
          q: "What should I check besides price when comparing F1 TV regions?",
          a: "Beyond local App Store list prices and FX conversion, F1 TV enforces regional content and playback rules tied to local rights agreements. Check Formula 1's official territory schedule before purchasing.",
        },
      ],
      sources: [{ label: "Official F1 TV subscription guide", href: f1TvPricingSource }],
    },
  },
  runwayml: {
    zh: {
      title: "Runway 积分体系与 App Store / 网页端命名差异",
      body: "Runway 按视频模型与时长消耗月度积分（Credits）。本页统一比较 App Store 已核验的 Standard、Pro、Unlimited 月付标价；官网端已逐步将历史 Unlimited 过渡至 Max 档位，请核对应用内实发权益。",
      faqs: [
        {
          q: "Runway Standard、Pro 和 Unlimited（网页端 Max）怎么选？",
          a: "Standard 适合轻度尝鲜并去除水印；Pro 提供更高月度积分池、更高并发与自定义语音功能，适合稳定创作者；Unlimited/Max 面向高频生成与重度视频迭代用户。",
        },
        {
          q: "为什么 App Store 仍显示 Unlimited 而 Runway 官网主推 Max？",
          a: "Runway 在网页端将历史 Unlimited 档位调整为高积分 Max 体系，而 App Store 商店内购项仍保留 Unlimited 命名。购买前请以苹果订阅确认页显示的最新权益说明为准。",
        },
        {
          q: "Runway 官网年付和 App Store 月付哪个划算？",
          a: "Runway 官网年付通常约有 20% 折扣且支持更灵活的积分包管理；本页聚焦各地区 App Store 月付标价对比，便于在同一计费渠道内查看汇率和税费差异。",
        },
      ],
      sources: [{ label: "Runway 官方定价与积分说明", href: runwayPricingSource }],
    },
    en: {
      title: "Runway credits & App Store vs Web tier naming",
      body: "Runway meters AI video and image generation with monthly credits. This page compares reviewed monthly App Store prices for Standard, Pro, and Unlimited while noting that Runway's website transitioned legacy Unlimited toward its Max plan.",
      faqs: [
        {
          q: "How should creators choose between Runway Standard, Pro, and Unlimited/Max?",
          a: "Standard removes watermarks for light exploratory use; Pro raises monthly credits, parallel jobs, and voice/lip-sync tools for regular creators; Unlimited (transitioned to Max on the web) targets heavy solo production.",
        },
        {
          q: "Why does the App Store still list Unlimited when Runway.com highlights Max?",
          a: "Runway updated its direct web plan lineup from Unlimited to the high-credit Max tier while legacy App Store in-app purchase labels still appear as Unlimited. Verify current monthly allowances on the in-app purchase sheet before subscribing.",
        },
        {
          q: "How do App Store monthly prices compare with Runway web billing?",
          a: "Runway's web checkout offers ~20% discounts on annual billing, whereas this page tracks monthly App Store storefront list prices so regional comparisons stay within one consistent channel.",
        },
      ],
      sources: [{ label: "Official Runway pricing page", href: runwayPricingSource }],
    },
  },
  "character-ai": {
    zh: {
      title: "c.ai+ 权益边界与 App Store 计费说明",
      body: "Character.AI+（c.ai+）是面向高频角色对话用户的体验升级档位，本页统一比较各地区 App Store 已核验月付标价，与网页端直接结账保持口径隔离。",
      faqs: [
        {
          q: "订阅 c.ai+ 会关闭内容过滤或改变年龄限制吗？",
          a: "不会。c.ai+ 仅提供无广告、跳过高峰慢速队列、更快回复、优先语音通话及更高记忆上限等体验升级，平台的内容安全过滤与年龄校验规则与免费版完全一致。",
        },
        {
          q: "c.ai+ 在 App Store 订阅和官网订阅价格一样吗？",
          a: "两者可能因苹果商店地区价格档位、汇率更新节奏与当地税费展示规则而出现差异。GeoSub 统一展示已核验的 App Store 月付标价以便跨区比较。",
        },
        {
          q: "重度用户升级 c.ai+ 最明显的提升是什么？",
          a: "主要是去除对话中插入的广告、在高峰时段免排队更快响应，以及获得无限次重生成（Swipes）和优先体验新对话模型与语音功能。",
        },
      ],
      sources: [{ label: "Character.AI+ 官方介绍", href: characterAiPlusSource }],
    },
    en: {
      title: "c.ai+ feature boundaries & App Store billing scope",
      body: "Character.AI+ (c.ai+) upgrades speed, ad-free chat, and voice convenience for frequent users. This page compares reviewed monthly App Store list prices separately from direct web checkout.",
      faqs: [
        {
          q: "Does c.ai+ disable safety filters or change age restrictions?",
          a: "No. c.ai+ focuses on ad-free chats, faster peak-hour responses, priority voice calls, unlimited swipes, and expanded memory limits; safety policies and age rules remain identical to the free tier.",
        },
        {
          q: "Why can c.ai+ App Store prices differ from Character.AI web pricing?",
          a: "Apple storefront tiers, regional tax display rules, and FX timing can cause App Store list prices to differ from web checkout. GeoSub compares reviewed App Store monthly prices under one consistent scope.",
        },
        {
          q: "What are the main practical upgrades in c.ai+ over the free plan?",
          a: "Removing mid-chat ads, bypassing peak-traffic slow modes for faster replies, unlocking unlimited response regenerations, and priority access to voice calls and new features.",
        },
      ],
      sources: [{ label: "Official Character.AI+ page", href: characterAiPlusSource }],
    },
  },
};

export function getPlanBillingContent({
  locale,
  productSlug,
  plan,
}: {
  locale: SiteLocale;
  productSlug: string;
  plan: ProductPlan;
}): PlanBillingContent | null {
  // This copy describes App Store monthly prices. Suppress it if the page
  // becomes empty, changes billing period, or gains another platform's prices.
  if (
    (locale !== "zh" && locale !== "en") ||
    plan.billing !== "monthly" ||
    plan.regions.length === 0 ||
    !plan.regions.every((region) => region.billingPlatform?.toLowerCase() === "ios")
  ) {
    return null;
  }
  if (productSlug === "x-premium" && ["basic", "premium", "premium-plus"].includes(plan.slug)) {
    return xPremiumBilling[locale];
  }
  if (productSlug === "grok" && plan.slug === "super-heavy") {
    return grokHeavyBilling[locale];
  }
  if (
    productSlug === "chatgpt" &&
    ["go", "plus", "pro-5x", "pro", "pro-500"].includes(plan.slug)
  ) {
    // Keep /zh/ai-pricing/chatgpt/plus unchanged during active zh-plus-region-entry-v8 experiment.
    if (locale === "zh" && plan.slug === "plus") {
      return null;
    }
    return chatgptAppStoreBilling[locale];
  }
  if (productSlug === "microsoft-copilot" && ["personal", "premium"].includes(plan.slug)) {
    return batchA1Billing["microsoft-copilot"][locale];
  }
  if (productSlug === "f1-tv" && ["access", "pro"].includes(plan.slug)) {
    return batchA1Billing["f1-tv"][locale];
  }
  if (productSlug === "runwayml" && ["standard", "pro", "unlimited"].includes(plan.slug)) {
    return batchA1Billing.runwayml[locale];
  }
  if (productSlug === "character-ai" && plan.slug === "plus") {
    return batchA1Billing["character-ai"][locale];
  }
  return productSlug === "claude" && plan.slug === "pro" ? claudeProBilling[locale] : null;
}
