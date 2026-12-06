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
  return productSlug === "claude" && plan.slug === "pro" ? claudeProBilling[locale] : null;
}
