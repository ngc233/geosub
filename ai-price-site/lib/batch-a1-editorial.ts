import type { ProductEditorialContent } from "./product-editorial-content.ts";

export const batchA1Editorial: Record<"zh" | "en", Record<string, ProductEditorialContent>> = {
  zh: {
    "microsoft-copilot": {
      summary:
        "Microsoft Copilot 已直接整合进个人与家庭版 Microsoft 365 订阅体系。Microsoft 365 Personal 面向单人用户并已包含 Word、Excel、PowerPoint 等应用内 Copilot 与 1 TB 云存储，Microsoft 365 Family 支持最多 6 人共享，而承接原独立 Copilot Pro 的 Microsoft 365 Premium 进一步提供更高的 AI 使用额度与进阶功能。本页统一按 App Store 月付标价比较各地区差异。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看微软官方套餐说明",
      plans: {
        personal: {
          bestFor:
            "单人使用 Word、Excel、PowerPoint、Outlook 与 1 TB OneDrive 云存储，并需要日常应用内 Copilot 辅助的个人用户。",
          difference:
            "已包含 Microsoft 365 桌面/移动应用、1 TB 云存储以及面向单人的应用内 Copilot 基础额度；若需要多人共享（最多 6 人）可看 Family，若需要更高的 Copilot 高阶用量上限与专属 AI 权益则需升级至 Microsoft 365 Premium。",
          availabilityNote:
            "微软官网年付折合月费通常低于 App Store 月付，结账前建议同时核对本地苹果商店标价与微软账户地区规则。",
          sourceUrl:
            "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
        },
        premium: {
          bestFor:
            "在 Word、Excel、PowerPoint、Outlook 中高频使用 Copilot，并需要比 Personal/Family 更高 AI 使用额度与优先高阶能力的用户。",
          difference:
            "承接原独立 Copilot Pro（美区约 20 美元档）的高阶个人 AI 额度，同时包含最多 6 人共享的 Microsoft 365 应用与云存储（与 Family 共享人数一致，但高阶 Copilot AI 权益限主订阅账号本人使用）。",
          availabilityNote:
            "本页仅展示 App Store 已核验的个人月付标价，不包含企业版 Copilot Business 或 Copilot Enterprise 席位计费。",
          sourceUrl:
            "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
        },
      },
    },
    "f1-tv": {
      summary:
        "F1 TV 是 Formula 1 官方推出的赛事数据与流媒体订阅服务，核心分为专注实时遥测与赛后回放的 F1 TV Access，以及支持全程赛事直播与车手车载镜头的 F1 TV Pro。不同国家和地区的转播版权直接决定 F1 TV Pro 是否开放以及当地标价。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 F1 TV 官方套餐说明",
      plans: {
        access: {
          bestFor:
            "主要关注实时圈速遥测、轮胎策略数据、历史经典赛事档案，且可以接受赛后延迟点播录像的车迷。",
          difference:
            "包含实时计时数据、车手位置追踪与 2,000+ 小时历史档案，但不提供练习赛、排位赛与正赛的实时视频直播；完整录像需在当地延迟窗口结束后观看。",
          availabilityNote:
            "不同国家正赛录像的延迟解锁时长因当地电视转播协议而异，购买前请以 F1 官方地区内容表为准。",
          sourceUrl: "https://www.formula1.com/en-us/subscribe-to-f1-tv",
        },
        pro: {
          bestFor:
            "希望实时观看每一站 F1 练习赛、冲刺赛、排位赛与正赛高清直播，并自由切换车手车载视角与实时车队无线电的深度车迷。",
          difference:
            "在 F1 TV Access 全部数据与档案基础上解锁 F1、F2、F3 与 F1 Academy 全程实时视频直播及多路车载镜头；部分高阶地区另设支持 4K 与多画面的 Premium 档位。",
          availabilityNote:
            "F1 TV Pro 仅在官方拥有流媒体直售权的国家/地区提供，受本地独家转播权限制的地区可能无法新购或观看直播。",
          sourceUrl: "https://www.formula1.com/en-us/subscribe-to-f1-tv",
        },
      },
    },
    runwayml: {
      summary:
        "Runway（原 RunwayML）是面向视频创作者与视觉团队的 AI 视频与图像生成平台，采用按月发放生成积分（Credits）的阶梯计费方式。本页汇总 App Store 已核验的 Standard、Pro 与 Unlimited 月付标价，并与官方网页端套餐演变保持清晰区分。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 Runway 官方定价说明",
      plans: {
        standard: {
          bestFor:
            "初次尝试 AI 视频生成、每月制作少量短片并希望去除水印与获得 4K 放大能力的轻度创作者。",
          difference:
            "付费入门层，提供基础月度积分（官网基准为 625 Credits/月）与基础并发生成数，适合测试工作流；高频生成或自定义语音配音建议选择 Pro。",
          availabilityNote:
            "不同视频模型按秒消耗的积分不同，购买前请核对 App Store 订阅页显示的当月实发积分与续订周期。",
          sourceUrl: "https://runwayml.com/pricing",
        },
        pro: {
          bestFor:
            "每周稳定产出 AI 视频内容、需要更高并发数、自定义语音/口型同步及额外积分增购权限的常规创作者。",
          difference:
            "相比 Standard 大幅提升月度积分池（官网基准为 2,250 Credits/月）与云存储容量，并开放按需加购积分包及更高并发任务队列。",
          availabilityNote:
            "官网年付通常提供约 20% 折扣，App Store 月付标价受苹果档位与当地税费影响可能高于网页端折算价。",
          sourceUrl: "https://runwayml.com/pricing",
        },
        unlimited: {
          bestFor:
            "需要大量反复抽卡测试、持续生成高分辨率素材且对单月消耗上限敏感的重度个人视频创作者。",
          difference:
            "对应 App Store 最高档个人月付订阅；需注意 Runway 官方网页端已逐步将历史 Unlimited 档位过渡至高积分 Max 档位，请以应用内订阅详情显示的最新权益为准。",
          availabilityNote:
            "App Store 内购名称保留 Unlimited，而网页端已调整为 Max 体系；请勿默认两个渠道的积分结转或无限排队规则完全一致。",
          sourceUrl: "https://runwayml.com/pricing",
        },
      },
    },
    "character-ai": {
      summary:
        "Character.AI 是主打角色对话与虚拟陪伴的交互式 AI 平台。付费档位 c.ai+（Character.AI+）主要提供无广告、高峰期免排队提速、语音通话优先权与更高记忆上限，不会改变平台既有的内容安全与年龄合规规则。",
      sectionTitle: "这个套餐适合谁",
      bestForLabel: "适合",
      differenceLabel: "与其他套餐的主要区别",
      availabilityLabel: "订阅前注意",
      sourceLabel: "查看 Character.AI 官方说明",
      plans: {
        plus: {
          bestFor:
            "高频使用角色对话与语音互动，希望去除广告、跳过高峰期慢速队列并获得更快回复与更长上下文记忆的忠实用户。",
          difference:
            "相比免费版去除对话广告、大幅降低高峰等待延迟、解锁无限次重生成（Swipes）及优先体验新模型与语音功能；核心安全过滤与年龄规则与免费版保持一致。",
          availabilityNote:
            "c.ai+ 不解除平台内容安全策略或年龄限制；App Store 地区标价可能与官网网页端存在汇率和税费差价。",
          sourceUrl: "https://character.ai/plus",
        },
      },
    },
  },
  en: {
    "microsoft-copilot": {
      summary:
        "Microsoft Copilot is built directly into consumer Microsoft 365 plans. Microsoft 365 Personal already includes in-app Copilot across Word, Excel, PowerPoint, Outlook, and OneNote plus 1 TB of OneDrive for one person, Microsoft 365 Family supports sharing with up to 6 people, and Microsoft 365 Premium (successor to standalone Copilot Pro) adds higher AI usage limits and advanced Copilot features. This page compares reviewed monthly App Store prices under one scope.",
      sectionTitle: "Who this plan fits",
      bestForLabel: "Best for",
      differenceLabel: "How it differs from other plans",
      availabilityLabel: "Check before subscribing",
      sourceLabel: "Read official Microsoft 365 plan guide",
      plans: {
        personal: {
          bestFor:
            "Individual users who want Microsoft 365 apps, 1 TB of OneDrive storage, and standard in-app Copilot assistance for one account.",
          difference:
            "Already includes Copilot inside Microsoft 365 apps and 1 TB storage for 1 person; Microsoft 365 Family adds sharing for up to 6 people, while Microsoft 365 Premium raises Copilot AI usage limits and unlocks higher-tier AI features.",
          availabilityNote:
            "Annual billing on Microsoft.com often works out lower per month than monthly App Store billing; confirm local storefront taxes before checkout.",
          sourceUrl:
            "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
        },
        premium: {
          bestFor:
            "Heavy Copilot users who want higher AI usage allowances and expanded advanced Copilot capabilities on top of Microsoft 365 apps and cloud storage.",
          difference:
            "Replaces the retired standalone Copilot Pro tier ($19.99/mo US web benchmark) with higher Copilot usage limits and advanced AI features alongside up to 6-person Microsoft 365 sharing (matching Family's seat count, with AI features scoped to the primary owner).",
          availabilityNote:
            "Figures on this page reflect reviewed monthly App Store list prices only and do not include commercial Copilot Business or Enterprise seat licensing.",
          sourceUrl:
            "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
        },
      },
    },
    "f1-tv": {
      summary:
        "F1 TV is Formula 1's official direct-to-consumer streaming and telemetry subscription. F1 TV Access focuses on live timing data and delayed replays, while F1 TV Pro unlocks live race broadcasts and onboard cameras in markets where F1 holds direct streaming rights.",
      sectionTitle: "Who this plan fits",
      bestForLabel: "Best for",
      differenceLabel: "How it differs from other plans",
      availabilityLabel: "Check before subscribing",
      sourceLabel: "Read official F1 TV plan comparison",
      plans: {
        access: {
          bestFor:
            "Fans who follow live timing, telemetry, and tyre strategy alongside the historical archive and are comfortable watching race replays after a delay.",
          difference:
            "Includes live timing screens, driver tracker, and 2,000+ hours of archive races, but excludes live video streams of F1, F2, and F3 sessions.",
          availabilityNote:
            "Full race replay delay windows vary by country depending on local broadcast agreements; verify your territory's F1 content schedule before subscribing.",
          sourceUrl: "https://www.formula1.com/en-us/subscribe-to-f1-tv",
        },
        pro: {
          bestFor:
            "Viewers who want live HD broadcasts of every Practice, Sprint, Qualifying, and Grand Prix session with live driver onboards and team radio.",
          difference:
            "Adds live video streaming across F1, F2, F3, F1 Academy, and Porsche Supercup on top of everything in F1 TV Access; select markets also offer a higher 4K Multiview Premium tier.",
          availabilityNote:
            "F1 TV Pro availability depends strictly on regional F1 broadcast rights and is not sold in territories with exclusive third-party TV contracts.",
          sourceUrl: "https://www.formula1.com/en-us/subscribe-to-f1-tv",
        },
      },
    },
    runwayml: {
      summary:
        "Runway (formerly RunwayML) is an AI video and image creation platform built around monthly credit allotments. This page compares reviewed monthly App Store prices for Standard, Pro, and Unlimited while noting where Runway's web tiers have evolved toward Max.",
      sectionTitle: "Who this plan fits",
      bestForLabel: "Best for",
      differenceLabel: "How it differs from other plans",
      availabilityLabel: "Check before subscribing",
      sourceLabel: "Read official Runway pricing guide",
      plans: {
        standard: {
          bestFor:
            "Creators exploring AI video workflows who want watermark-free exports, 4K upscaling, and a starter monthly credit budget.",
          difference:
            "Entry paid tier (625 monthly credits on web benchmark) with lower parallel generation limits than Pro and without custom voice or larger storage pools.",
          availabilityNote:
            "Credit burn rates vary by model and clip duration; confirm the exact monthly allowance shown on the App Store subscription sheet before subscribing.",
          sourceUrl: "https://runwayml.com/pricing",
        },
        pro: {
          bestFor:
            "Regular video creators needing substantially higher monthly credits, faster parallel jobs, custom voice lip-sync, and top-up credit purchases.",
          difference:
            "Expands monthly credits (2,250 credits/mo web benchmark), cloud storage, and creative tooling over Standard while remaining below top-tier heavy production plans.",
          availabilityNote:
            "Runway's web annual plans typically discount monthly rates by ~20%, whereas this page tracks monthly App Store storefront prices within one consistent scope.",
          sourceUrl: "https://runwayml.com/pricing",
        },
        unlimited: {
          bestFor:
            "High-volume solo creators iterating heavily on AI video generations who need Runway's top personal App Store subscription tier.",
          difference:
            "Represents the top personal App Store subscription listing; on the web Runway has transitioned legacy Unlimited users toward the high-credit Max tier, so verify current credit/queue rules in-app.",
          availabilityNote:
            "App Store listings still label this tier Unlimited while Runway's website promotes Max; do not assume identical rollover or queue behavior across billing channels.",
          sourceUrl: "https://runwayml.com/pricing",
        },
      },
    },
    "character-ai": {
      summary:
        "Character.AI is an interactive character chat and voice AI platform. Its paid c.ai+ (Character.AI+) tier upgrades speed, removes ads, and increases convenience limits without changing platform safety or age-verification policies.",
      sectionTitle: "Who this plan fits",
      bestForLabel: "Best for",
      differenceLabel: "How it differs from other plans",
      availabilityLabel: "Check before subscribing",
      sourceLabel: "Read official Character.AI+ overview",
      plans: {
        plus: {
          bestFor:
            "Frequent Character.AI users who want an ad-free experience, faster responses during peak hours, priority voice calls, and expanded memory limits.",
          difference:
            "Removes mid-chat ads, bypasses high-traffic slow modes, and unlocks unlimited swipes and early feature previews over the free tier, while keeping content safety rules identical.",
          availabilityNote:
            "c.ai+ does not alter content safety filters or age restrictions; App Store monthly prices can differ from direct web checkout due to store tiers and local taxes.",
          sourceUrl: "https://character.ai/plus",
        },
      },
    },
  },
};
