import type { GuideLink } from "./guide-presentation";

export type IpGuideSlug =
  | "claude-ban-ip"
  | "chatgpt-downgrade"
  | "cross-region-ip";

export interface IpGuideTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface IpGuideSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: IpGuideTable;
}

export interface IpGuideFaq {
  question: string;
  answer: string;
}

export interface IpGuideDefinition {
  slug: IpGuideSlug;
  eyebrow: string;
  title: string;
  seoTitle: string;
  description: string;
  publishedAt: string;
  updatedAt: string;
  readingTime: number;
  topCallout: string;
  sections: IpGuideSection[];
  faqs: IpGuideFaq[];
  relatedLinks: GuideLink[];
}

export const IP_GUIDE_SLUGS: readonly IpGuideSlug[] = [
  "claude-ban-ip",
  "chatgpt-downgrade",
  "cross-region-ip",
] as const;

export const IP_GUIDES: Record<IpGuideSlug, IpGuideDefinition> = {
  "claude-ban-ip": {
    slug: "claude-ban-ip",
    eyebrow: "AI 账号风控排查",
    title: "Claude 封号原因排查与防封指南：为什么共享 IP 最容易触发风控？",
    seoTitle: "Claude 封号原因排查与防封指南：共享 IP 与 ASN 风控自查",
    description:
      "系统拆解 Claude 账号被封的常见网络与支付诱因，重点解释高复用机房 IP、ASN 归属与频繁跳区如何触发风控，并提供注册与日常使用的防封自查清单。",
    publishedAt: "2026-12-04",
    updatedAt: "2026-12-04",
    readingTime: 6,
    topCallout:
      "在登录或升级 Claude Pro / Max 前，建议先花 3 秒检测当前出口 IP 的 ASN 归属与机房复用风险。",
    sections: [
      {
        id: "why-claude-bans",
        heading: "一、Claude 为什么比其他 AI 更容易触发封号？",
        paragraphs: [
          "Anthropic 对账号合规与地区访问限制的执行非常严格。与仅靠单次验证码拦截的平台不同，Claude 的风控系统会持续关联登录出口 IP 信誉、ASN 归属、历史请求行为以及支付账单一致性。一旦多个风险信号叠加，账号往往会直接进入停用（Account Disabled）状态，甚至连申诉恢复的成功率都很低。",
          "从大量真实排查案例来看，绝大多数非违规内容导致的封号，核心诱因并非对话本身，而是「高复用公共机房出口」叠加「频繁跨国切换地区」。",
        ],
        bullets: [
          "出口 IP 属于百人共享的公有云数据中心段，同段存在大量自动化脚本或异常账号。",
          "短时间内出口国家频繁变动（例如上午日本、下午美国、晚上新加坡）。",
          "注册地区、登录出口地区与支付卡发卡地区明显冲突。",
          "浏览器本地时区或 WebRTC 暴露地区与出口 IP 归属地不一致。",
        ],
      },
      {
        id: "shared-ip-comparison",
        heading: "二、不同出口网络环境对 Claude 风控的影响对比",
        paragraphs: [
          "很多用户以为只要能打开网页就代表网络没问题，但风控系统看到的并不是“能否连通”，而是你的出口 ASN 编号、IP 类型以及该 IP 段的并发共享密度。下表汇总了四类常见出口环境在 Claude 场景下的风险差异：",
        ],
        table: {
          caption: "常见出口 IP 类型与 Claude 风控风险对比",
          headers: ["出口类型", "典型 ASN 特征", "共享复用度", "Claude 风控风险", "适用建议"],
          rows: [
            [
              "免费公共出口 / 公共代理",
              "常见公有云与公开中转段",
              "极高（数百至上千人）",
              "极高（极易秒封）",
              "严禁用于登录或注册主力账号",
            ],
            [
              "大通铺共享机房出口",
              "AWS / DigitalOcean / Vultr 等数据中心",
              "高（数十至百人共享）",
              "高（易连坐触发停用）",
              "仅适合临时浏览，不建议长期养号",
            ],
            [
              "少人共享美区原生 IP",
              "低复用 ISP / 原生运营商段（如 3 人上限）",
              "低（严格控人数）",
              "较低（环境相对平稳）",
              "适合多数 Claude Pro 日常稳定使用",
            ],
            [
              "单人独享原生纯净 IP",
              "独立原生 ISP / 静态住宅特征",
              "单人独享（无邻居污染）",
              "低（风控信号最干净）",
              "适合高频生产力用户与 API / Max 账号",
            ],
          ],
        },
      },
      {
        id: "checklist-steps",
        heading: "三、Claude 防封 5 步自查清单",
        paragraphs: [
          "无论你是准备新注册账号，还是已经升级了 Claude Pro / Max，按以下 5 步检查都能明显降低误封概率：",
        ],
        bullets: [
          "固定单一可用地区：优先固定美区或英国等 Claude 官方支持地区，避免使用不支持地区的出口或开启“自动负载均衡切节点”。",
          "先测 ASN 与机房属性：登录前通过 GeoSub IP 纯净度检测工具确认当前出口是否命中数据中心高风控段。",
          "保持时区与语言环境一致：确保系统/浏览器时区尽量贴近常用环境，不要在同一账号上同时多地并发登录。",
          "避免共用异常支付方式：使用正规渠道的个人支付方式或对应地区 App Store 订阅，请勿购买或共用来路不明的账号。",
          "减少高频自动化脚本行为：网页端保持正常人工对话节奏，批量调用需求请通过官方 API 完成。",
        ],
      },
    ],
    faqs: [
      {
        question: "已经升级 Claude Pro 还会因为共享 IP 被封吗？",
        answer:
          "会的。付费状态并不能豁免风控系统对高风险出口 IP 与异常登录环境的判定。一旦触发封号，官方通常会自动退还当期费用，但账号与历史对话难以恢复。",
      },
      {
        question: "切换更纯净的 IP 后，被封的 Claude 账号会自动解封吗？",
        answer:
          "不会。更换低复用独立出口可以保护新账号和未受限的现有账号，已停用的账号需要通过官方申诉表单提交说明，无法单靠换 IP 自动恢复。",
      },
      {
        question: "手机端 App Store 订阅 Claude 后，网页端登录也需要注意 IP 吗？",
        answer:
          "需要。App Store 订阅只是支付渠道，你在电脑网页端或移动端日常对话时的登录出口依然会经过 Anthropic 的风控检测，建议保持同一稳定地区。",
      },
    ],
    relatedLinks: [
      {
        href: "/zh/ai-pricing/claude",
        title: "Claude 全球订阅价格对比",
        description: "查看 Claude Pro / Max 在各地区 App Store 与网页端的公开标价差异。",
        badge: "AI 比价",
      },
      {
        href: "/zh/guides/chatgpt-downgrade",
        title: "ChatGPT 变笨/降智怎么办？出口 IP 纯净度自检与恢复方法",
        description: "同样由出口 IP 信誉引发的 AI 降智现象排查与恢复步骤。",
        badge: "防封避坑",
      },
      {
        href: "/zh/guides/cross-region-ip",
        title: "跨区订阅海外 AI 与流媒体防锁卡指南",
        description: "订阅结账前核对 IP 地区、时区与 ASN 归属，减少锁卡与拒付。",
        badge: "支付风控",
      },
    ],
  },

  "chatgpt-downgrade": {
    slug: "chatgpt-downgrade",
    eyebrow: "AI 使用体验排查",
    title: "ChatGPT 变笨/降智怎么办？出口 IP 纯净度自检与恢复方法",
    seoTitle: "ChatGPT 变笨/降智怎么办？出口 IP 纯净度自检与恢复指南",
    description:
      "遇到 ChatGPT 频繁弹验证码、无法联网搜索、回答敷衍变笨？本文教你用出口 IP 纯净度检测定位降智原因，并通过校准网络与时区恢复正常模型体验。",
    publishedAt: "2026-12-04",
    updatedAt: "2026-12-04",
    readingTime: 5,
    topCallout:
      "怀疑 ChatGPT Plus 触发降智？先检测当前出口 IP 是否落入高复用机房段或存在时区异常。",
    sections: [
      {
        id: "downgrade-symptoms",
        heading: "一、如何判断你的 ChatGPT 是否触发了“降智”？",
        paragraphs: [
          "很多 ChatGPT Plus 或 Pro 订阅用户会发现，明明选的是高阶推理模型，却突然变得逻辑敷衍、拒绝调用联网搜索或代码解释器，或者几乎每次提问前都要完成 Cloudflare 人机校验。这类现象在社区中常被称为“降智”（实质是风控静默降级）。",
          "当 OpenAI 判定当前访问会话的出口 IP 信誉较低时，系统不会直接封禁账号，而是优先对高成本工具调用（搜索、生图、长上下文推理）进行限流或降级处理，从而导致体验明显变差。",
        ],
        bullets: [
          "高频出现人机验证（Turnstile / 拼图校验）或提示“Unusual activity detected”。",
          "联网搜索、文件上传、数据分析等功能频繁报错或直接跳过。",
          "复杂代码与逻辑推理质量骤降，回复变短且容易答非所问。",
          "页面频繁出现“Something went wrong”或需要反复刷新才能继续对话。",
        ],
      },
      {
        id: "ip-vs-downgrade",
        heading: "二、为什么出口 IP 纯净度会直接导致 ChatGPT 降级？",
        paragraphs: [
          "OpenAI 会在请求层结合 Cloudflare 风险分、ASN 类型（数据中心 vs 原生宽带 ISP）和同 IP 并发请求量来评估当前会话是否属于自动化滥用。以下是不同网络状态的常见表现对比：",
        ],
        table: {
          caption: "不同网络出口下 ChatGPT 典型表现对比",
          headers: ["网络出口特征", "人机验证频率", "联网/插件可用性", "模型推理稳定性", "建议动作"],
          rows: [
            [
              "高复用公有云机房 IP",
              "极高（几乎每轮或每次刷新触发）",
              "频繁失败或不可用",
              "容易触发静默降级",
              "尽快更换低复用原生出口",
            ],
            [
              "商业托管 IP + 时区不一致",
              "中等（高峰期明显增多）",
              "偶发超时或重试",
              "基本正常，高峰期波动",
              "校准系统时区并固定出口地区",
            ],
            [
              "低复用美区原生 / 独享 IP",
              "极低（几乎无感）",
              "搜索、代码与多模态稳定",
              "完整模型能力稳定输出",
              "保持当前地区与浏览器环境",
            ],
          ],
        },
      },
      {
        id: "recovery-steps",
        heading: "三、4 步恢复 ChatGPT 正常体验",
        paragraphs: [
          "如果你确认近期出现了明显的降智或高频验证，可以按以下顺序逐一排查，通常 5 分钟内即可验证是否由出口 IP 引起：",
        ],
        bullets: [
          "第 1 步：点击上方工具检测当前出口 IP，查看 ASN 归属是否显示为数据中心/云机房段，以及本地时区是否与出口地区一致。",
          "第 2 步：切换到低复用原生出口（优先美区原生纯净 IP，尽量避开百人共享机房段），随后重新检测确认风险等级降为低风险。",
          "第 3 步：清理浏览器中 `chatgpt.com` 与 `openai.com` 的旧 Cookie / 缓存，或先用无痕窗口重新登录测试（旧会话可能仍缓存了低信誉令牌）。",
          "第 4 步：登录恢复后固定使用同一地区的稳定出口，避免在单日内反复跨国切换。",
        ],
      },
    ],
    faqs: [
      {
        question: "开了 ChatGPT Plus 付费会员，为什么还是会触发降智？",
        answer:
          "出口 IP 的风控评分独立于会员等级运行。即便是 Plus 或 Pro 账号，只要从高滥用机房 IP 发起请求，依然会触发 Cloudflare 与 OpenAI 的会话级风控限流。",
      },
      {
        question: "换了纯净 IP 后多久能恢复正常？",
        answer:
          "大多数会话级降级在更换低风险出口并清理站点 Cookie 重新登录后会立即改善；如果账号此前触发过多次异常提示，保持稳定环境使用 24 小时左右通常会完全恢复。",
      },
      {
        question: "手机端 ChatGPT App 会不会也受出口 IP 影响？",
        answer:
          "会。虽然移动端 App 的设备指纹通常比网页端更干净，但如果底层网络出口落在高风险机房段，同样可能遇到语音模式断开、联网失败或登录报错。",
      },
    ],
    relatedLinks: [
      {
        href: "/zh/ai-pricing/chatgpt",
        title: "ChatGPT 全球各地区订阅价格对比",
        description: "查看 ChatGPT Go / Plus / Pro 在全球不同地区的官方标价与换算差价。",
        badge: "AI 比价",
      },
      {
        href: "/zh/ai-pricing/chatgpt/plus",
        title: "ChatGPT Plus 39 个地区价格明细",
        description: "查看 ChatGPT Plus 最低价地区、美国基准与当地税费说明。",
        badge: "Plus 价格",
      },
      {
        href: "/zh/guides/claude-ban-ip",
        title: "Claude 封号原因排查与防封指南",
        description: "了解 Anthropic 如何判定共享机房 IP 与跨区风险。",
        badge: "防封避坑",
      },
      {
        href: "/zh/guides/cross-region-ip",
        title: "跨区订阅海外 AI 与流媒体防锁卡指南",
        description: "在支付前核对出口地区、时区与 ASN，减少扣款失败。",
        badge: "支付风控",
      },
    ],
  },

  "cross-region-ip": {
    slug: "cross-region-ip",
    eyebrow: "跨区订阅风控指南",
    title: "跨区订阅海外 AI 与流媒体防锁卡指南：IP 地区、ASN 与纯净度自查",
    seoTitle: "跨区订阅海外 AI 与流媒体防锁卡指南：IP 地区与 ASN 自查",
    description:
      "跨区订阅 ChatGPT、YouTube Premium、HBO Max 或 Netflix 时频繁遇到银行卡被拒、App Store 锁区？本文详解 IP 地区、时区与 ASN 纯净度的支付风控自查要点。",
    publishedAt: "2026-12-04",
    updatedAt: "2026-12-04",
    readingTime: 6,
    topCallout:
      "在进入 Stripe 结账页或切换 App Store 地区付款前，建议先自查当前出口 IP 归属地、时区与 ASN 类型。",
    sections: [
      {
        id: "why-payment-fails",
        heading: "一、为什么跨区订阅经常出现锁卡、拒付或“无法完成购买”？",
        paragraphs: [
          "在 GeoSub 对比全球订阅价格后，许多用户准备实际订阅海外 AI（ChatGPT、Claude、Grok）或流媒体（YouTube Premium、HBO Max、Netflix）时，会遇到“Your card was declined”“无法验证你的地区”或 App Store 账号受限。",
          "支付网关（如 Stripe、Apple 账单风控、Google Play 风控）在扣款瞬间会实时比对三组信号：出口 IP 所在国家与 ASN 信誉、发卡行/账单地址地区、以及设备时区与历史环境。只要其中两项出现明显冲突，交易就会被自动拦截。",
        ],
        bullets: [
          "出口 IP 与目标订阅地区不匹配，或结账前刚经历跨国切换。",
          "使用高复用数据中心机房 IP 访问 Stripe 结账页，被反欺诈模型直接打高风险分。",
          "短时间内用同一张银行卡在多个高风险出口反复重试，触发发卡行或商户临时锁卡。",
          "浏览器时区与出口 IP 所在地区严重不一致。",
        ],
      },
      {
        id: "platform-sensitivity",
        heading: "二、主流订阅渠道对出口 IP 纯净度的敏感度对比",
        paragraphs: [
          "不同平台和结算渠道对网络环境的审核侧重点并不相同，订阅前可先对照下表提前准备：",
        ],
        table: {
          caption: "常见订阅平台与结算渠道的风控侧重点对比",
          headers: ["平台 / 渠道", "IP 地区要求", "ASN 纯净度敏感度", "常见拦截表现", "建议做法"],
          rows: [
            [
              "网页端 Stripe（ChatGPT / Claude / Grok）",
              "需与账单/目标区尽量一致",
              "高（极排斥公共机房段）",
              "Card declined / 无法完成验证",
              "优先使用低复用美区原生出口，避免连续重试",
            ],
            [
              "Apple App Store 内购",
              "以 Apple ID 账号地区为主，环境异常时加严",
              "中高（高频切区易锁号）",
              "无法完成购买 / 账号需联系支持",
              "保持出口地区与常用地区稳定，不频繁换卡",
            ],
            [
              "YouTube Premium / Google Play",
              "严格校验归属国家一致性",
              "高（识别机房与跨区特征）",
              "无法验证你的国家/地区",
              "确保账号地区、支付方式与原生出口一致",
            ],
            [
              "Netflix / HBO Max / Disney+",
              "订阅与播放均校验地区库",
              "极高（机房 ASN 易限流或报错）",
              "仅显示自制剧 / 地区不可用提示",
              "选择非数据中心特征的原生 ISP 出口",
            ],
          ],
        },
      },
      {
        id: "before-checkout-list",
        heading: "三、结账前的 4 项防锁卡自查动作",
        paragraphs: [
          "GeoSub 始终强调：任何工具都不能承诺 100% 跨区扣款成功，但做好以下 4 项前置自查，可以避开绝大多数无谓的风控拒绝和账号连带受损：",
        ],
        bullets: [
          "先测出口纯净度：使用 GeoSub IP 纯净度检测确认 ASN 不是高复用公有云机房段，且国家代码与目标区一致。",
          "核对时区一致性：确保浏览器/系统时区与出口 IP 所在时区匹配，避免明显环境矛盾。",
          "拒绝连续盲目重试：如果同一张卡连续被拒 2 次，立刻停止重试并排查出口 IP 与账单地址，连续失败极易直接触发锁卡。",
          "把高价值主力账号与低质量出口隔离：日常使用与订阅续费尽量长期固定在少人共享原生 IP 或单人独享出口上。",
        ],
      },
    ],
    faqs: [
      {
        question: "支付失败一次后，换个纯净 IP 可以马上再试吗？",
        answer:
          "建议更换低风险原生出口并清理浏览器缓存后，等待至少 15–30 分钟再尝试；如果已经连续失败多次，最好间隔 24 小时，避免触发商户或银行的短时频控。",
      },
      {
        question: "App Store 礼品卡充值订阅，还需要关注出口 IP 吗？",
        answer:
          "虽然礼品卡不直接经过银行卡网关，但在兑换礼品卡、绑定新设备以及后续日常使用 AI/流媒体服务时，稳定且纯净的出口 IP 依然能显著降低账号风控与播放受限概率。",
      },
      {
        question: "GeoSub 上的低价地区价格，代表我一定能跨区买成功吗？",
        answer:
          "不代表。GeoSub 展示的是经核验的公开地区标价与汇率折算，用于辅助比价决策；实际能否完成订阅仍受平台地区政策、支付卡发卡行及网络环境共同影响。",
      },
    ],
    relatedLinks: [
      {
        href: "/zh/ai-pricing/chatgpt",
        title: "ChatGPT 全球各地区订阅价格对比",
        description: "对比 ChatGPT Go / Plus / Pro 100 / Pro 200 在全球各地区的官方标价。",
        badge: "AI 比价",
      },
      {
        href: "/zh/streaming-pricing/youtube-premium",
        title: "YouTube Premium 全球价格对比",
        description: "查看 YouTube Premium 各地区公开标价与差价明细。",
        badge: "流媒体比价",
      },
      {
        href: "/zh/streaming-pricing/hbo-max",
        title: "HBO Max 全球价格对比",
        description: "查看 HBO Max 覆盖地区价格与折算对比。",
        badge: "流媒体比价",
      },
      {
        href: "/zh/guides/claude-ban-ip",
        title: "Claude 封号原因排查与防封指南",
        description: "了解共享机房 IP 对 Claude 账号风控的具体影响。",
        badge: "防封避坑",
      },
    ],
  },
};

export function getIpGuideDefinition(slug: IpGuideSlug): IpGuideDefinition {
  return IP_GUIDES[slug];
}

export function getAllIpGuideCards() {
  return IP_GUIDE_SLUGS.map((slug) => {
    const guide = IP_GUIDES[slug];
    return {
      href: `/zh/guides/${guide.slug}`,
      title: guide.title,
      description: guide.description,
      category: guide.eyebrow,
      date: guide.publishedAt,
      minutes: guide.readingTime,
    };
  });
}

export function getIpCheckAndGuideRoutes(
  locales: readonly string[] = ["zh", "en"],
): Array<{ path: string; changeFrequency: "weekly" | "monthly"; priority: number }> {
  const toolRoutes = locales.map((localePath) => ({
    path: `/${localePath}/ip-check`,
    changeFrequency: "weekly" as const,
    priority: localePath === "zh" ? 0.76 : 0.68,
  }));
  const guideRoutes = IP_GUIDE_SLUGS.map((slug) => ({
    path: `/zh/guides/${slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.72,
  }));
  return [...toolRoutes, ...guideRoutes];
}
