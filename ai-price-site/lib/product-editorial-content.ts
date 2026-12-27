import { entitlement, entitlementReviewDate, entitlementText } from "./entitlement-facts.ts";
import { xPremiumEditorial } from "./x-premium-editorial.ts";
import { spotifyEditorial } from './spotify-editorial.ts';
import { grokSuperEvidence } from "./grok-super-decision.ts";
import type { SiteLocale } from "./site-locale";
import {
  expandedEditorialContent,
  localizedEditorialContent,
} from "./product-editorial-expansion.ts";

export type ProductPlanEditorialContent = {
  bestFor: string;
  difference: string;
  availabilityNote?: string;
  indexingStatus?: "current" | "legacy";
  sourceUrl: string;
};

export type ProductEditorialContent = {
  summary: string;
  sectionTitle: string;
  bestForLabel: string;
  differenceLabel: string;
  availabilityLabel: string;
  sourceLabel: string;
  plans: Record<string, ProductPlanEditorialContent>;
};

type EditorialLocale = "zh" | "en";

const editorialContent: Record<
  EditorialLocale,
  Record<string, ProductEditorialContent>
> = {
  zh: {
    ...expandedEditorialContent.zh,
    "x-premium": xPremiumEditorial.zh,
    spotify: spotifyEditorial.zh,
    chatgpt: {
      summary: "ChatGPT 个人付费套餐提供对话、分析与编程工具。各档的模型、用量和工具权限不同。下列月费来自 App Store，官网报价、团队订阅和 API 账单另算。API 赠额需按订阅档位和账户条件核对。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 OpenAI 官方套餐说明",
      plans: {
        go: {
          bestFor:
            "预算优先，希望比免费版获得更多消息、文件上传和图片生成额度的日常用户。",
          difference:
            "定位较低价的个人入门层。它扩展免费版的常用额度，但深度推理和更长工作流更适合 Plus 或 Pro。",
          sourceUrl: "https://openai.com/index/introducing-chatgpt-go/",
        },
        plus: {
          bestFor:
            "经常用于写作、学习、研究、数据分析，或需要更深推理能力的个人用户。",
          difference:
            "比 Go 提供更高的消息、上传、记忆和上下文额度，并扩大高级模型与 Codex 的使用范围。",
          sourceUrl: "https://openai.com/chatgpt/pricing/",
        },
        "pro-5x": {
          bestFor:
            "使用频率明显高于 Plus，但暂时不需要最高额度的专业个人用户。",
          difference:
            "当前官方名称为 Pro 100。旧 5x 名称用于识别历史套餐，不代表当前固定倍数；包含用量以官方套餐页为准。",
          get availabilityNote() { return entitlementText("chatgpt-ultrafast", "zh"); },
          sourceUrl:
            "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers",
        },
        pro: {
          bestFor:
            "每天高强度使用高级模型、长上下文或 Codex，并需要比 Pro 100 更多包含用量的用户。",
          difference: "Pro 200 的周用量高于 Pro 100，适合需要更多高级模型和编程额度的用户。",
          get availabilityNote() { return entitlementText("chatgpt-ultrafast", "zh"); },
          sourceUrl:
            "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers",
        },
        "pro-500": {
          bestFor: "每天长时间进行专业研究或编程、希望获得个人 Pro 档位最高周用量的用户。",
          difference: "Pro 500 是独立月付档，周用量高于 Pro 100 和 Pro 200，适合高强度使用多款模型的人。",
          get availabilityNote() { return entitlementText("chatgpt-ultrafast", "zh"); },
          sourceUrl: "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers",
        },
      },
    },
    claude: {
      summary: "Claude 个人订阅分为 Pro、Max 和 Ultra。比较套餐时，先看手头的工作容易触及五小时用量限制还是每周上限。原 Max 20x 已转为 Ultra，旧档名仍可用来核对历史账单。API 赠额的申领条件请按实际档位核对。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 Anthropic 官方套餐说明",
      plans: {
        pro: {
          bestFor:
            "日常规律使用 Claude，但不需要全天高强度额度的个人用户。",
          difference:
            "这是标准个人付费层，容量高于免费版；需要更高频持续使用时再考虑 Max。",
          sourceUrl:
            "https://support.anthropic.com/en/articles/11049762-choosing-a-claude-ai-plan",
        },
        "max-5x": {
          bestFor:
            "频繁处理长文档、代码或研究任务，Pro 额度经常不足的专业用户。",
          get difference() { return entitlementText("claude-max", "zh"); },
          get availabilityNote() { return entitlementText("claude-api", "zh"); },
          sourceUrl: entitlement("claude-max").sources[0],
        },
        "max-20x": {
          bestFor:
            "把 Claude 作为核心生产工具，需要个人套餐最高使用容量的重度用户。",
          get difference() { return entitlementText("claude-ultra", "zh"); },
          get availabilityNote() { return entitlementText("claude-api", "zh"); },
          sourceUrl: entitlement("claude-ultra").sources[0],
        },
      },
    },
    netflix: {
      summary:
        "Netflix 套餐通常按画质、同时观看设备数和下载设备数区分，但具体套餐名称、权益和新用户可选范围会随国家或地区变化。本页比较 App Store 中可核验的续订价格，并将新用户可购买性单独说明。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "可购买性说明",
      sourceLabel: "查看 Netflix 官方套餐说明",
      plans: {
        basic: {
          bestFor:
            "仍在续订旧套餐、观看设备较少，并且更在意月费而非最高画质的用户。",
          difference:
            "Basic 通常是较早期的低价层。它在部分地区仍可能存在续订价格，但不代表当地新用户仍能选择。",
          availabilityNote:
            "App Store 出现可续订价格，不等于当地新账号一定可以选择 Basic。请以 Netflix 注册页或账户中的“更改套餐”页面为准。",
          indexingStatus: "legacy",
          sourceUrl: "https://help.netflix.com/en/node/412",
        },
        standard: {
          bestFor:
            "希望在价格、画质和同时观看设备数之间取得平衡的家庭或个人用户。",
          difference:
            "通常比入门层提供更高画质和更多同时观看设备，但低于 Premium 的最高配置。",
          sourceUrl: "https://help.netflix.com/en/node/412",
        },
        premium: {
          bestFor:
            "优先考虑最高可用画质，并需要更多同时观看设备和下载设备的家庭用户。",
          difference:
            "通常是 Netflix 消费者套餐中的最高配置和最高月费层；实际画质和设备支持仍取决于内容、硬件与地区。",
          sourceUrl: "https://help.netflix.com/en/node/412",
        },
      },
    },
    gemini: {
      summary:
        "Google AI 套餐把 Gemini 模型、Google 应用内 AI 功能和云存储组合在一起。Plus、Pro、Ultra 的主要差异是模型与生成工具的使用额度、Google 产品集成范围和存储容量，部分权益会因国家、年龄与语言而不同。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 Google AI 官方套餐说明",
      plans: {
        plus: {
          bestFor:
            "希望以较低成本提高 Gemini、NotebookLM 和 Google 应用内 AI 使用额度的个人用户。",
          difference:
            "这是 Google AI 的个人入门付费层，提供更多 Gemini 与 Flow 使用量和云存储，但额度低于 Pro 与 Ultra。",
          get availabilityNote() { return entitlementText("gemini-storage", "zh"); },
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
        pro: {
          bestFor:
            "经常使用 Gemini 深度研究、Google 应用和生成式工具，并需要更高额度的个人用户。",
          difference:
            "包含 Plus 的主要能力，并扩大 Gemini、Flow、AI Studio 与 NotebookLM 的额度，同时提供更大的云存储。",
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
        "pro-10tb": {
          bestFor:
            "需要 Google AI Pro 权益，同时对 Google One 大容量云存储（10 TB）有强需求的个人或家庭共享用户。",
          difference:
            "AI 能力与标准 Pro 处于同一档位，但将配套的 Google One 云存储扩展至 10 TB，适合同时需要大容量云盘与 AI 工具的用户。",
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
        "ultra-20tb": {
          bestFor:
            "需要高于 Pro 的模型与生成额度（5x 档）以及 20 TB 云存储，但预算低于顶配 30 TB 档的重度用户。",
          difference:
            "介于 Pro 与顶配 Ultra（20x / 30 TB）之间的 Ultra 档位，提供更高模型额度与 20 TB 云存储，具体地区权益以官方账号页为准。",
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
        ultra: {
          bestFor:
            "需要 Google AI 最高模型额度、Deep Think 等高级能力和大容量云存储的重度专业用户。",
          difference:
            "这是最高个人层级，提供高于 Pro 的模型与生成额度，并包含部分地区限定的高级权益。",
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
      },
    },
    grok: {
      get summary() { return `本站记录的是 Apple 商店中 SuperGrok Lite、SuperGrok 和 Heavy 的月付条目。${entitlementText("grok-channel", "zh")}`; },
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 xAI 官方套餐说明",
      plans: {
        "super-lite": {
          bestFor: "正在续订 Lite，或在应用内看到了这一档且主要使用搜索和日常问答的个人用户。",
          difference:
            "Lite 是 SuperGrok 的低额度付费层，保留核心应用能力，但可用容量低于标准版与 Heavy。",
          get availabilityNote() { return entitlementText("grok-channel", "zh"); },
          sourceUrl: entitlement("grok-channel").sources[0],
        },
        super: {
          bestFor:
            "经常使用 Grok 搜索、专家模式、连接器和图片视频生成，需要稳定较高额度的个人用户。",
          difference:
            "标准 SuperGrok 提供高级模型和更高功能限额，是 Lite 与 Heavy 之间的主流个人层。",
          get availabilityNote() { return entitlementText("grok-channel", "zh"); },
          sourceUrl: entitlement("grok-channel").sources[0],
        },
        "super-heavy": {
          bestFor: "仍在使用原 Heavy 方案处理研究或创作任务，希望核对当前账单和可用额度的人。",
          difference: "Heavy 在原 SuperGrok 系列中提供较高用量。官网新套餐采用另一套档名，请分别核对。",
          get availabilityNote() { return entitlementText("grok-channel", "zh"); },
          sourceUrl: entitlement("grok-channel").sources[0],
        },
      },
    },
    manus: {
      summary:
        "Manus 是面向研究、报告、网站部署和幻灯片生成等任务的通用智能体。官方当前面向个人的新套餐名称是 Pro；App Store 中仍出现的 Basic 和 Plus 价格可能属于历史会员续订，不能直接视作新用户仍可选择。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "可购买性说明",
      sourceLabel: "查看 Manus 官方会员说明",
      plans: {
        basic: {
          bestFor:
            "仍在续订原 Basic 会员，并希望核对历史 App Store 扣费金额的现有用户。",
          difference:
            "官方已将原 Basic 与 Plus 重命名为 Pro，因此这一名称不应再作为当前新用户套餐推广。",
          availabilityNote:
            "此价格更适合作为历史续订参考。新用户请以 Manus 当前定价页中的 Free、Pro 和 Team 方案为准。",
          indexingStatus: "legacy",
          sourceUrl:
            "https://help.manus.im/en/articles/11711111-what-is-the-current-membership-pricing-for-manus",
        },
        pro: {
          bestFor:
            "需要更高月度积分、并发任务、深度研究、网站部署和专业报告生成能力的个人用户。",
          difference:
            "Pro 是当前个人付费主线，官方提供不同积分容量选项；实际价格和积分以当前定价页为准。",
          sourceUrl:
            "https://help.manus.im/en/articles/11711111-what-is-the-current-membership-pricing-for-manus",
        },
        plus: {
          bestFor:
            "仍在续订原 Plus 会员，并希望核对历史 App Store 扣费金额的现有用户。",
          difference:
            "官方已将原 Plus 重命名为 Pro，因此这一名称不应再作为独立的当前套餐解释。",
          availabilityNote:
            "此价格更适合作为历史续订参考。升级或重新订阅时，请以 Manus 当前 Pro 方案为准。",
          indexingStatus: "legacy",
          sourceUrl:
            "https://help.manus.im/en/articles/11711111-what-is-the-current-membership-pricing-for-manus",
        },
      },
    },
    perplexity: {
      summary:
        "Perplexity 是带来源引用的 AI 搜索与研究工具。个人付费层级主要按高级模型、Pro Search、Research、文件与应用创建、上传额度和支持级别区分：Pro 面向规律研究，Max 面向需要更高使用量和最新功能的专业用户。API 与企业套餐不纳入本页比较。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 Perplexity 官方套餐说明",
      plans: {
        pro: {
          bestFor:
            "经常进行资料检索、文件分析和深度研究，希望使用高级模型但不需要最高用量的个人用户。",
          difference:
            "Pro 提供更多带引用的搜索、Research、文件上传、图像生成及高级模型访问，是个人付费入门层。",
          sourceUrl:
            "https://www.perplexity.ai/help-center/en/articles/9385876-what-is-perplexity-pro",
        },
        max: {
          bestFor:
            "需要更高频研究、文件与应用创建、最新高级模型和优先支持的研究者、创作者及专业用户。",
          difference:
            "Max 包含 Pro 权益，并提高高级模型、Research 和创建功能的使用量，同时优先开放部分新功能。",
          sourceUrl:
            "https://www.perplexity.ai/help-center/en/articles/11680686-perplexity-max",
        },
      },
    },
    suno: {
      get summary() { return `${entitlementText("suno-quota", "zh")} 本页比较可识别的 App Store 条目。核对订阅时，分别查看生成积分和下载次数。`; },
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 Suno 官方套餐说明",
      plans: {
        basic: {
          bestFor:
            "希望先体验 AI 音乐生成，只用于个人和非商业场景，并且可以接受每日有限创作额度的用户。",
          difference:
            "Suno 当前把 Basic 定义为免费层，每日补充 50 积分；免费层作品不包含付费方案的商业使用权。",
          availabilityNote:
            "App Store 中出现的历史 Basic 付费记录不代表当前官网仍提供 Basic 订阅，新用户应以 Suno 当前账户页为准。",
          indexingStatus: "legacy",
          sourceUrl: "https://help.suno.com/en/articles/2410049",
        },
        pro: {
          bestFor:
            "持续创作音乐、需要每月稳定额度，并希望将订阅期间生成的歌曲用于商业发布的个人创作者。",
          difference: "Pro 是付费入门档，适合规律制作音乐的个人创作者。歌曲下载次数和创作积分分别计算。",
          get availabilityNote() { return entitlementText("suno-quota", "zh"); },
          sourceUrl: entitlement("suno-quota").sources[0],
        },
        "premier-plan": {
          bestFor:
            "创作频率较高、每月需要大量生成额度，并计划持续制作和发布音乐内容的专业或重度用户。",
          difference: "Premier 比 Pro 提供更多生成额度和下载次数，还可进入 Studio 制作音乐。",
          get availabilityNote() { return entitlementText("suno-quota", "zh"); },
          sourceUrl: entitlement("suno-quota").sources[0],
        },
      },
    },
    disney: {
      summary:
        "Disney+ 套餐主要按是否插播广告、最高画质、同时观看设备数和离线下载区分。不同国家可能提供不同组合，直播、体育和宣传内容即使在无广告套餐中也可能包含广告，具体权益以当地结算页为准。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 Disney+ 官方套餐说明",
      plans: {
        "standard-with-ads": {
          bestFor:
            "优先降低月费，可以接受广告，并且不需要离线下载或最高 4K 画质的用户。",
          difference:
            "通常支持最高 1080p 和两台设备同时观看，但包含广告，且多数地区不提供离线下载。",
          sourceUrl:
            "https://www.disneyplus.com/en-nz/explore/what-is-disneyplus",
        },
        standard: {
          bestFor:
            "希望无常规广告观看、支持离线下载，并在价格和画质之间取得平衡的家庭用户。",
          difference:
            "通常提供最高 1080p、两台设备同时观看和下载能力，但低于 Premium 的 4K 与四设备配置。",
          sourceUrl:
            "https://www.disneyplus.com/en-nz/explore/what-is-disneyplus",
        },
        premium: {
          bestFor:
            "需要最高 4K HDR 画质、Dolby Atmos 和更多同时观看设备的家庭用户。",
          difference:
            "Premium 通常提供最高画质、四台设备同时观看及离线下载，是 Disney+ 的最高个人层。",
          sourceUrl:
            "https://www.disneyplus.com/en-nz/explore/what-is-disneyplus",
        },
      },
    },
    "hbo-max": {
      summary:
        "HBO Max 套餐主要按广告、最高画质、同时观看设备数和下载数量区分。部分地区把最高层称为 Premium，另一些地区称为 Platinum；GeoSub 将同等权益归并为一个最高层，避免重复套餐。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 HBO Max 官方套餐说明",
      plans: {
        "basic-with-ads": {
          bestFor:
            "希望以最低月费观看 HBO Max，可以接受广告且不需要离线下载的用户。",
          difference:
            "通常支持最高 1080p 和两台设备同时观看，但包含广告，也不提供标准套餐的离线下载额度。",
          sourceUrl: "https://help.max.com/US/Answer/Detail/000002547",
        },
        standard: {
          bestFor:
            "希望无常规广告观看、支持离线下载，但不需要最高 4K 画质的家庭或个人用户。",
          difference:
            "通常提供 1080p、两台设备同时观看和约 30 个离线下载，低于 Premium 的最高配置。",
          sourceUrl: "https://help.max.com/US/Answer/Detail/000002547",
        },
        premium: {
          bestFor:
            "需要 4K、Dolby Atmos、更多同时观看设备和更高离线下载额度的家庭用户。",
          difference:
            "通常支持四台设备同时观看和约 100 个下载，是 HBO Max 的最高个人层；部分地区称 Platinum。",
          sourceUrl: "https://help.max.com/US/Answer/Detail/000002547",
        },
      },
    },
  },
  en: {
    ...expandedEditorialContent.en,
    "x-premium": xPremiumEditorial.en,
    spotify: spotifyEditorial.en,
    chatgpt: {
      summary: "ChatGPT personal plans differ in models, usage limits and coding tools. Prices here cover monthly App Store subscriptions. Website offers, team plans and API bills are separate. Check the API credit rules for your plan and account.",
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Before subscribing",
      sourceLabel: "OpenAI plan guide",
      plans: {
        go: {
          bestFor:
            "Budget-conscious users who need higher limits for image generation, file uploads and data analysis than the Free plan.",
          difference:
            "Free and Go both include unlimited everyday text chats, subject to abuse-prevention safeguards. Go raises limits for eligible tools; check current feature availability before subscribing.",
          sourceUrl: "https://openai.com/index/introducing-chatgpt-go/",
        },
        plus: {
          bestFor:
            "Individuals who regularly use ChatGPT for writing, study, research, data analysis or deeper reasoning.",
          difference:
            "Higher message, upload, memory and context limits than Go, with broader access to advanced models and Codex.",
          sourceUrl: "https://openai.com/chatgpt/pricing/",
        },
        "pro-5x": {
          bestFor:
            "Professional individuals whose usage frequently exceeds Plus but who do not need the highest allowance.",
          difference:
            "Now officially named Pro 100. The older 5x label identifies the historical tier rather than a guaranteed current multiplier. Check the official plan page for included usage.",
          get availabilityNote() { return entitlementText("chatgpt-ultrafast", "en"); },
          sourceUrl:
            "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers",
        },
        pro: {
          bestFor:
            "Heavy daily users of advanced models, long context or Codex who need more included usage than Pro 100.",
          difference: "Pro 200 includes more weekly usage than Pro 100 for heavier model and coding workloads.",
          get availabilityNote() { return entitlementText("chatgpt-ultrafast", "en"); },
          sourceUrl:
            "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers",
        },
        "pro-500": {
          bestFor: "Professionals using ChatGPT for sustained research or coding who need the highest weekly Pro allowance.",
          difference: "Pro 500 is a separate monthly tier with more weekly usage than Pro 100 and Pro 200.",
          get availabilityNote() { return entitlementText("chatgpt-ultrafast", "en"); },
          sourceUrl: "https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers",
        },
      },
    },
    claude: {
      summary: "Claude offers Pro, Max and Ultra for individuals. Compare the five-hour and weekly allowances separately. Max 20x has moved to Ultra. Keep the old name for checking past bills. Check the API credit eligibility for your plan.",
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Before subscribing",
      sourceLabel: "Anthropic plan guide",
      plans: {
        pro: {
          bestFor:
            "Individuals who use Claude regularly but do not require high-capacity access throughout the day.",
          difference:
            "The standard paid individual tier, with more capacity than Free. Max is intended for users who repeatedly reach Pro limits.",
          sourceUrl:
            "https://support.anthropic.com/en/articles/11049762-choosing-a-claude-ai-plan",
        },
        "max-5x": {
          bestFor:
            "Professionals handling long documents, code or research tasks who frequently exhaust Pro capacity.",
          get difference() { return entitlementText("claude-max", "en"); },
          get availabilityNote() { return entitlementText("claude-api", "en"); },
          sourceUrl: entitlement("claude-max").sources[0],
        },
        "max-20x": {
          bestFor:
            "Heavy users who rely on Claude as a primary production tool and need the highest individual capacity.",
          get difference() { return entitlementText("claude-ultra", "en"); },
          get availabilityNote() { return entitlementText("claude-api", "en"); },
          sourceUrl: entitlement("claude-ultra").sources[0],
        },
      },
    },
    netflix: {
      summary:
        "Netflix plans generally differ by video quality, simultaneous streams and download devices, but names, benefits and new-customer availability vary by country. This page compares verified App Store renewal prices and explains availability separately.",
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Availability note",
      sourceLabel: "Netflix plan guide",
      plans: {
        basic: {
          bestFor:
            "Existing subscribers retaining a legacy lower-cost plan with modest viewing needs.",
          difference:
            "Basic is generally a legacy entry tier. Renewal pricing may still appear in some regions even when new customers cannot select it.",
          availabilityNote:
            "An App Store renewal price does not prove that a new account can choose Basic in that country. Check Netflix signup or the account Change Plan page.",
          indexingStatus: "legacy",
          sourceUrl: "https://help.netflix.com/en/node/412",
        },
        standard: {
          bestFor:
            "Households or individuals seeking a balance of price, video quality and simultaneous viewing.",
          difference:
            "Typically offers better quality and more simultaneous viewing than an entry tier, while remaining below Premium's highest configuration.",
          sourceUrl: "https://help.netflix.com/en/node/412",
        },
        premium: {
          bestFor:
            "Households prioritizing the highest available picture quality and more simultaneous viewing devices.",
          difference:
            "Usually Netflix's highest consumer configuration and highest monthly price. Resolution and device support still depend on content, hardware and region.",
          sourceUrl: "https://help.netflix.com/en/node/412",
        },
      },
    },
    gemini: {
      summary:
        "Google AI plans combine Gemini models, AI features inside Google apps and cloud storage. Plus, Pro and Ultra mainly differ in model and generation limits, product integrations and storage. Some benefits vary by country, age and language.",
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Before subscribing",
      sourceLabel: "Google AI plan guide",
      plans: {
        plus: {
          bestFor:
            "Individuals seeking an affordable increase in Gemini, NotebookLM and Google app AI usage.",
          difference:
            "Google AI's entry paid consumer tier, with more Gemini and Flow access plus cloud storage, below Pro and Ultra limits.",
          get availabilityNote() { return entitlementText("gemini-storage", "en"); },
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
        pro: {
          bestFor:
            "Frequent users of Gemini research, Google apps and generative tools who need expanded capacity.",
          difference:
            "Includes the main Plus benefits with higher Gemini, Flow, AI Studio and NotebookLM limits and more cloud storage.",
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
        "pro-10tb": {
          bestFor:
            "Users who want Google AI Pro capabilities combined with 10 TB of shared Google One cloud storage.",
          difference:
            "Pairs Google AI Pro benefits with an expanded 10 TB Google One storage tier compared with standard Pro.",
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
        "ultra-20tb": {
          bestFor:
            "Power users seeking Ultra-tier AI limits (5x tier) and 20 TB cloud storage at a lower price than the top 30 TB tier.",
          difference:
            "Sits between Pro and top-tier Ultra (20x / 30 TB), offering expanded Ultra model limits with 20 TB storage; exact perks vary by region.",
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
        ultra: {
          bestFor:
            "Heavy professional users needing Google's highest model limits, advanced capabilities and large cloud storage.",
          difference:
            "The highest individual tier, with more capacity than Pro and additional advanced benefits that may be region limited.",
          sourceUrl: "https://one.google.com/about/google-ai-plans/",
        },
      },
    },
    grok: {
      get summary() { return `This comparison covers monthly App Store listings for SuperGrok Lite, SuperGrok and Heavy. ${entitlementText("grok-channel", "en")}`; },
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Before subscribing",
      sourceLabel: "xAI plan guide",
      plans: {
        "super-lite": {
          bestFor: "Existing Lite subscribers and people whose app checkout still offers this plan for occasional searches and questions.",
          difference:
            "The lower-capacity paid SuperGrok tier, retaining core app capabilities below standard SuperGrok and Heavy limits.",
          get availabilityNote() { return entitlementText("grok-channel", "en"); },
          sourceUrl: entitlement("grok-channel").sources[0],
        },
        super: {
          ...grokSuperEvidence.choices.super,
          get availabilityNote() { return `${entitlementText("grok-channel", "en")} A country listing does not establish new-purchase availability.`; },
          sourceUrl: entitlement("grok-channel").sources[0],
        },
        "super-heavy": {
          bestFor: "Existing Heavy users who want to check renewal costs and the usage allowance for research or production.",
          difference: "Heavy is a higher-usage tier in the older SuperGrok lineup. Check the current website bundle separately.",
          get availabilityNote() { return entitlementText("grok-channel", "en"); },
          sourceUrl: entitlement("grok-channel").sources[0],
        },
      },
    },
    manus: {
      summary:
        "Manus is a general-purpose agent for research, reports, website deployment and slide generation. Its current individual paid line is named Pro. Basic and Plus prices still found in the App Store may be legacy renewals rather than plans available to new customers.",
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Availability note",
      sourceLabel: "Manus membership guide",
      plans: {
        basic: {
          bestFor:
            "Existing members retaining the former Basic subscription and checking a historical App Store renewal charge.",
          difference:
            "Manus says the former Basic and Plus plans were renamed Pro, so Basic should not be promoted as a current new-customer tier.",
          availabilityNote:
            "Treat this as legacy renewal evidence. New customers should use the current Free, Pro and Team offers on the Manus pricing page.",
          indexingStatus: "legacy",
          sourceUrl:
            "https://help.manus.im/en/articles/11711111-what-is-the-current-membership-pricing-for-manus",
        },
        pro: {
          bestFor:
            "Individuals needing more credits, concurrent tasks, deep research, website deployment and professional report generation.",
          difference:
            "Pro is the current individual paid line with multiple credit capacities. Current pricing and credits remain subject to the live pricing page.",
          sourceUrl:
            "https://help.manus.im/en/articles/11711111-what-is-the-current-membership-pricing-for-manus",
        },
        plus: {
          bestFor:
            "Existing members retaining the former Plus subscription and checking a historical App Store renewal charge.",
          difference:
            "Manus says the former Plus plan was renamed Pro, so Plus should not be described as a separate current offer.",
          availabilityNote:
            "Treat this as legacy renewal evidence. Upgrades and new subscriptions should follow the current Manus Pro offers.",
          indexingStatus: "legacy",
          sourceUrl:
            "https://help.manus.im/en/articles/11711111-what-is-the-current-membership-pricing-for-manus",
        },
      },
    },
    perplexity: {
      summary:
        "Perplexity is an AI search and research service that answers with cited sources. Consumer tiers mainly differ in advanced-model access, Pro Search, Research, file and app creation, upload limits and support. Pro suits regular research, while Max is built for professionals who need higher usage and earlier access to new features. API and enterprise plans are excluded here.",
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Before subscribing",
      sourceLabel: "Perplexity plan guide",
      plans: {
        pro: {
          bestFor:
            "Individuals who regularly research, analyze files and need advanced AI models without requiring the highest usage tier.",
          difference:
            "Pro adds more cited searches, Research, file uploads, image generation and advanced-model access as the entry consumer tier.",
          sourceUrl:
            "https://www.perplexity.ai/help-center/en/articles/9385876-what-is-perplexity-pro",
        },
        max: {
          bestFor:
            "Researchers, creators and professionals needing higher-volume research, file and app creation, newer models and priority support.",
          difference:
            "Max includes Pro benefits with higher access to advanced models, Research and creation tools, plus earlier access to selected new features.",
          sourceUrl:
            "https://www.perplexity.ai/help-center/en/articles/11680686-perplexity-max",
        },
      },
    },
    suno: {
      get summary() { return `${entitlementText("suno-quota", "en")} These figures describe the website. Verify both allowances for your specific App Store offer.`; },
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Before subscribing",
      sourceLabel: "Suno plan guide",
      plans: {
        basic: {
          bestFor:
            "People trying AI music creation for personal, non-commercial use who can work within a limited daily credit allowance.",
          difference:
            "Suno currently describes Basic as a free tier with 50 daily credits; its songs do not receive the paid plans' commercial-use rights.",
          availabilityNote:
            "Historical paid Basic records in the App Store do not prove that a current Basic subscription is available to new customers.",
          indexingStatus: "legacy",
          sourceUrl: "https://help.suno.com/en/articles/2410049",
        },
        pro: {
          bestFor:
            "Individual creators making music regularly who need a monthly allowance and commercial-use rights for songs made while subscribed.",
          difference: "Pro is the entry paid tier for regular music creation. Downloads and song credits have separate allowances.",
          get availabilityNote() { return entitlementText("suno-quota", "en"); },
          sourceUrl: entitlement("suno-quota").sources[0],
        },
        "premier-plan": {
          bestFor:
            "High-volume creators and professionals who need substantially more generations each month for ongoing music production.",
          difference: "Premier includes Studio and greater generation and download allowances than Pro.",
          get availabilityNote() { return entitlementText("suno-quota", "en"); },
          sourceUrl: entitlement("suno-quota").sources[0],
        },
      },
    },
    disney: {
      summary:
        "Disney+ plans mainly differ by ads, maximum video quality, simultaneous streams and offline downloads. Country offerings vary, and live, sports or promotional content may still contain ads even on otherwise ad-free tiers.",
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Before subscribing",
      sourceLabel: "Disney+ plan guide",
      plans: {
        "standard-with-ads": {
          bestFor:
            "Price-conscious viewers who accept ads and do not need offline downloads or the highest 4K quality.",
          difference:
            "Typically supports up to 1080p and two simultaneous streams, with ads and no offline downloads in most markets.",
          sourceUrl:
            "https://www.disneyplus.com/en-nz/explore/what-is-disneyplus",
        },
        standard: {
          bestFor:
            "Households wanting regular ad-free viewing and downloads while balancing price and picture quality.",
          difference:
            "Typically includes up to 1080p, two simultaneous streams and downloads, below Premium's 4K and four-stream configuration.",
          sourceUrl:
            "https://www.disneyplus.com/en-nz/explore/what-is-disneyplus",
        },
        premium: {
          bestFor:
            "Households wanting the highest 4K HDR quality, Dolby Atmos and more simultaneous viewing devices.",
          difference:
            "Typically provides the highest picture quality, four simultaneous streams and downloads as Disney+'s top consumer tier.",
          sourceUrl:
            "https://www.disneyplus.com/en-nz/explore/what-is-disneyplus",
        },
      },
    },
    "hbo-max": {
      summary:
        "HBO Max plans mainly differ by ads, maximum video quality, simultaneous streams and download allowances. The highest tier is called Premium in some markets and Platinum in others; GeoSub groups equivalent benefits together.",
      sectionTitle: "Who this plan is for",
      bestForLabel: "Best for",
      differenceLabel: "Main difference",
      availabilityLabel: "Before subscribing",
      sourceLabel: "HBO Max plan guide",
      plans: {
        "basic-with-ads": {
          bestFor:
            "Viewers seeking the lowest monthly price who accept ads and do not need offline downloads.",
          difference:
            "Typically supports up to 1080p and two simultaneous streams, with ads and without Standard's download allowance.",
          sourceUrl: "https://help.max.com/US/Answer/Detail/000002547",
        },
        standard: {
          bestFor:
            "Households wanting regular ad-free viewing and downloads without requiring the highest 4K tier.",
          difference:
            "Typically offers 1080p, two simultaneous streams and about 30 downloads, below Premium's maximum configuration.",
          sourceUrl: "https://help.max.com/US/Answer/Detail/000002547",
        },
        premium: {
          bestFor:
            "Households needing 4K, Dolby Atmos, more simultaneous streams and a larger offline download allowance.",
          difference:
            "Typically supports four simultaneous streams and about 100 downloads. This top tier is called Platinum in some markets.",
          sourceUrl: "https://help.max.com/US/Answer/Detail/000002547",
        },
      },
    },
  },
};

export function getProductEditorialContent(
  locale: SiteLocale,
  productSlug: string,
  planSlug: string,
) {
  const product =
    locale === "zh" || locale === "en"
      ? editorialContent[locale][productSlug]
      : localizedEditorialContent[locale][productSlug];
  if (!product) return null;

  const plan = product.plans[planSlug];
  if (!plan) return null;

  const date = locale === "zh" || locale === "en"
    ? entitlementReviewDate(productSlug, planSlug)
    : undefined;
  return {
    ...product,
    sourceLabel: date
      ? product.sourceLabel + (locale === "zh" ? " · 权益复核 " : " · Benefits reviewed ") + date
      : product.sourceLabel,
    plan,
  };
}

export function getProductEditorialCoverage(
  productSlug: string,
  planSlugs: string[],
) {
  const product = editorialContent.zh[productSlug];

  return {
    summary: product?.summary || null,
    describedPlanCount: product
      ? planSlugs.filter((slug) => Boolean(product.plans[slug])).length
      : 0,
  };
}

export function getPlanEditorialIndexingStatus(
  productSlug: string,
  planSlug: string,
) {
  return (
    editorialContent.zh[productSlug]?.plans[planSlug]?.indexingStatus ||
    "current"
  );
}

export function getProductEditorialCatalog(locale: EditorialLocale) {
  return Object.entries(editorialContent[locale]).flatMap(
    ([productSlug, product]) =>
      Object.entries(product.plans).map(([planSlug, plan]) => ({
        locale,
        productSlug,
        planSlug,
        content: {
          ...product,
          plan,
        },
      })),
  );
}
