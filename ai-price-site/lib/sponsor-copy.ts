import { getActiveSeoExperimentLock } from "./seo-experiment-locks.ts";

export type SponsorLocale = "zh" | "en";

export const DEFAULT_SPONSOR_EMAIL = "geosub.business@gmail.com";

export function getSponsorEmail(): string {
  const email = process.env.NEXT_PUBLIC_SPONSOR_EMAIL?.trim();
  return email && /^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(email) ? email : DEFAULT_SPONSOR_EMAIL;
}

export function shouldShowFooterSponsorLink(locale: string, pathname: string): boolean {
  return (locale === "zh" || locale === "en") && getActiveSeoExperimentLock(pathname.split(/[?#]/)[0]) === null;
}

export function getFooterSponsorLabel(locale: SponsorLocale): string {
  return locale === "zh" ? "商务合作" : "Sponsor";
}

const sponsorCopy = {
  zh: {
    metaTitle: "品牌赞助与数据合作",
    metaDescription: "了解 GeoSub 中英文站的读者、订阅比价页赞助版位和联合研究机会，查询 2027 年第一季度排期。",
    hero: {
      kicker: "品牌合作 · 2027 Q1",
      status: "席位开放预订 · 最早 2027 年 1 月中旬上线",
      h1: "在读者比较订阅价格时，让他们认识你的产品",
      lead: "GeoSub 的读者正在比较各地区订阅费用、准备选择付费方案。你可以按垂直品类预订专属赞助位，或与我们开展联合数据研究。",
      ctaPrimary: "预览版位效果",
      ctaSecondary: "咨询排期与刊例",
    },
    metrics: [
      {
        value: "83,000 / 月",
        label: "有效页面浏览",
        detail: "12 月中下旬日均 3,130+ · 月化约 9.4 万次",
      },
      {
        value: "3.19 页",
        label: "人均单次浏览深度",
        detail: "每次访问平均浏览的页面数",
      },
      {
        value: "2.1%",
        label: "实测可见点击率",
        detail: "月化 4.4 万+ 可见曝光 / 930+ 出站点击",
      },
      {
        value: "65%",
        label: "桌面端用户占比",
        detail: "Google 侧实测 · 开发与办公付费人群",
      },
    ],
    periodBadge: "2026-12 · 30 天实测",
    methodologyNote: "口径：2026-12 · 30 天实测 · 已剔除爬虫与内部访问 · 无 Cookie 可见曝光要求 visible area >= 50% 且停留 >= 1s。",
    sandbox: {
      kicker: "版位效果预览",
      h2: "预览你的品牌在价格页上的展示效果",
      desc: "输入品牌名称与简介，实时查看赞助卡片在价格摘要下方、地区价格表上方的排版位置。",
      presetLabel: "选择行业示例",
      presets: [
        {
          key: "pay",
          label: "跨境支付卡",
          name: "NovaCard 跨境卡",
          tagline: "免外汇转换费，直付 ChatGPT、Claude 与海外 SaaS",
          cta: "立即开通",
        },
        {
          key: "ai",
          label: "AI API 平台",
          name: "OpenRelay API",
          tagline: "统一接入全球主流大模型，按量计费零月费",
          cta: "查看定价",
        },
        {
          key: "saas",
          label: "开发者 SaaS",
          name: "DevPulse 账单管家",
          tagline: "自动追踪团队海外订阅汇率波动与续费提醒",
          cta: "免费试用",
        },
      ],
      inputLabel: "自定义品牌信息",
      namePh: "品牌名称",
      tagPh: "一句话产品卖点",
      ctaPh: "按钮文案",
      pageLabel: "切换目标价格页",
      browserTag: "单页唯一赞助位",
      sponsorBadge: "赞助",
      ruleLine: "固定位于价格摘要下方、地区价格表上方 · 绝不插入表格",
      tableHeadL: "地区价格表（示意）",
      tableHeadR: "官方参考价",
      hint: "所有赞助外链统一标注 rel=\"sponsored nofollow noopener\"，支持自定义 UTM，每周交付无 Cookie 实测可见曝光与点击数据回执。",
      fallbackName: "你的品牌名称",
      fallbackTag: "一句话说明如何帮助订阅用户",
      fallbackCta: "立即查看",
    },
    sandboxPages: [
      {
        title: "ChatGPT Pro",
        slug: "/chatgpt/pro",
        subtitle: "官方订阅 · 全球地区比价示意",
        price: "$200 / mo",
        rows: [
          ["美国 US", "$200 / 月"],
          ["日本 JP", "¥30,000 / 月"],
          ["德国 DE", "€229 / 月"],
        ],
      },
      {
        title: "Gemini Ultra",
        slug: "/gemini/ultra",
        subtitle: "官方订阅 · 全球地区比价示意",
        price: "$249.99 / mo",
        rows: [
          ["美国 US", "$249.99 / 月"],
          ["新加坡 SG", "S$329 / 月"],
          ["英国 UK", "£234.99 / 月"],
        ],
      },
      {
        title: "Claude Max",
        slug: "/claude/max",
        subtitle: "官方订阅 · 全球地区比价示意",
        price: "$100 / mo",
        rows: [
          ["美国 US", "$100 / 月"],
          ["日本 JP", "¥15,800 / 月"],
          ["香港 HK", "HK$780 / 月"],
        ],
      },
    ],
    audience: {
      kicker: "读者与流量",
      h2: "中文站与英文站流量概览",
      desc: "不同语言站点覆盖不同地区与搜索渠道，可按目标市场单独或联合预订。",
      zh: {
        route: "中文站 · /zh",
        pill: "Bing 主力大盘",
        clicksNum: "16,600+",
        clicksLbl: "月搜索点击",
        ctrNum: "7.16%",
        ctrLbl: "搜索 CTR",
        desc: "中文站是当前主要流量来源，由 Bing 驱动，高意图精准比价词持续带来自然点击，适合面向华语与出海用户的品牌。",
        fitTitle: "中文站仅接受以下合作",
        fit: ["合规跨境支付、多币种卡、出海收付款工具", "AI 工具、API 聚合、开发者 SaaS", "与科技媒体、行业研究机构开展的联合数据项目"],
        exclusion: "中文站不面向 VPN / 代理节点品牌招商。",
      },
      en: {
        route: "英文站 · /en",
        pill: "Google 高速起量",
        growthNum: "3×+",
        growthLbl: "12 月后半月展示增速",
        desc: "英文站在 Google 上快速增长，头部流量与高价值订阅市场高度重合。",
        pagesMeta: "头部页面：Gemini Ultra · ChatGPT Pro · Grok",
        regionsMeta: "主要地区：US · HK · JP · SG · DE · UK",
        fitTitle: "英文站接受的合作",
        fit: ["跨境支付工具", "AI 工具与开发者 SaaS", "合规海外网络与隐私基础设施品牌"],
        modelsLabel: "模式",
        models: ["Fixed", "Hybrid CPS", "Affiliate"],
      },
      catsLabel: "覆盖品类",
      catsText: "ChatGPT · Claude · Gemini · Grok · GitHub Copilot · 海外订阅与流媒体",
    },
    placements: {
      kicker: "合作形式",
      h2: "三种合作形式",
      desc: "限量垂直席位，按月或按季排期。联系我们获取最新刊例与 2027 Q1 空位。",
      items: [
        {
          num: "01",
          badge: "主推",
          featured: true,
          title: "核心价格页品类固定位",
          desc: "按垂直品类（如跨境支付工具或 AI 开发者工具）锁定高意图比价页，单页仅展示 1 个品牌。",
          specs: [
            ["展示位置", "价格摘要下 / 价格表上"],
            ["独占规则", "单页最多 1 个品牌"],
            ["披露规范", "赞助 + rel=\"sponsored\""],
            ["数据交付", "UTM + 每周无 Cookie 回执"],
          ],
        },
        {
          num: "02",
          badge: "联投",
          featured: false,
          title: "产品总览与品类核心页联投",
          desc: "以首席合作伙伴身份，同时覆盖产品总览页与相关品类核心页，适合阶段性品牌曝光。",
          specs: [
            ["覆盖范围", "产品总览 + 品类核心页"],
            ["合作身份", "首席合作伙伴"],
            ["披露规范", "赞助 + rel=\"sponsored\""],
            ["数据交付", "UTM + 每周无 Cookie 回执"],
          ],
        },
        {
          num: "03",
          badge: "项目制",
          featured: false,
          title: "联合数据报告与专题内容",
          desc: "按项目联合策划地区定价、订阅趋势等研究专题，以数据权威度建立品牌背书。",
          specs: [
            ["交付形态", "专题页 / 联合研究报告"],
            ["内容原则", "编辑与数据结论独立"],
            ["合作署名", "清晰披露联合研究关系"],
            ["排期方式", "按项目沟通档期"],
          ],
        },
      ],
      schedule: "2027 Q1 席位开放预订（最早 2027 年 1 月中旬排期上线）",
      delivery: "支持自定义 UTM 参数，每周提供无 Cookie 实测可见曝光与点击数据回执。",
      cta: "索取刊例与空位",
    },
    pricingNotice: "按月 / 按季排期 · 限量垂直席位 · 支持首月验证试投及固定 + CPS 混合模式 · 联系获取最新刊例与 Q1 空位",
    safetyKicker: "合作原则",
    brandSafetyTitle: "品牌安全与数据中立",
    brandSafety: [
      {
        num: "01",
        title: "严拒灰产",
        desc: "严拒黑号、代充、拼车、未经授权的账号交易或发卡站等灰产。",
      },
      {
        num: "02",
        title: "数据中立",
        desc: "付费合作不会改变任何产品或地区的价格排名，也不会弱化风险提示。",
      },
      {
        num: "03",
        title: "规范披露",
        desc: "所有推广均明确标注赞助属性，链接使用 rel=\"sponsored nofollow noopener\"。",
      },
      {
        num: "04",
        title: "隐私克制",
        desc: "不加载侵入式第三方广告追踪脚本，不出售用户个人数据。",
      },
    ],
    processSteps: [
      {
        num: "01",
        title: "提交合作需求",
        desc: "附上产品网址、目标读者、意向版位与期望上线时间。",
      },
      {
        num: "02",
        title: "1–2 个工作日审核",
        desc: "完成合规与受众匹配审核，并回复最新刊例与 Q1 空位。",
      },
      {
        num: "03",
        title: "上线与每周回执",
        desc: "配置 UTM 上线，每周发送无 Cookie 实测曝光与点击回执。",
      },
    ],
    contactSection: {
      kicker: "商务联系",
      h2: "获取刊例与排期",
      desc: "请附上产品网址、目标读者、意向版位和期望上线时间，我们将在 1–2 个工作日内回复刊例与空位。",
      emailLabel: "商务邮箱",
      copy: "复制",
      copied: "已复制",
      brief: ["产品网址", "目标读者", "意向版位", "期望上线时间"],
      failed: "请手动复制",
    },
  },
  en: {
    metaTitle: "Sponsorships and research partnerships",
    metaDescription: "Explore GeoSub’s English and Chinese audiences, category sponsorships and joint research opportunities. Request Q1 2027 availability.",
    hero: {
      kicker: "Partnerships · Q1 2027",
      status: "Bookings Open · Earliest Mid-Jan 2027 Launch",
      h1: "Reach readers as they compare subscription prices",
      lead: "Readers come to GeoSub to compare regional prices and choose a plan. Book an exclusive category slot or collaborate on original pricing research.",
      ctaPrimary: "Preview your brand live",
      ctaSecondary: "Request Q1 rate card",
    },
    metrics: [
      {
        value: "83,000 / month",
        label: "Valid page views",
        detail: "3,130+ daily from mid-Dec (~94k/mo run rate)",
      },
      {
        value: "3.19 pages",
        label: "Average visit depth",
        detail: "Pages viewed per visit",
      },
      {
        value: "2.1%",
        label: "Viewable CTR",
        detail: "44,000+ impressions / 930+ outbound clicks",
      },
      {
        value: "65%",
        label: "Desktop users",
        detail: "Measured by Google · devs & SaaS buyers",
      },
    ],
    periodBadge: "2026-12 · 30-day measurement",
    methodologyNote: "Methodology: 2026-12 · 30-day measurement · Bots & internal visits excluded · Cookie-free viewability requires visible area >= 50% for >= 1s.",
    sandbox: {
      kicker: "Placement Preview",
      h2: "Type your brand to see how it looks live",
      desc: "Enter your brand name and tagline to preview how your sponsored card sits between the price summary and regional table.",
      presetLabel: "Choose an example",
      presets: [
        {
          key: "pay",
          label: "Cross-Border Card",
          name: "NovaCard Global",
          tagline: "Zero-FX virtual cards built for global AI & SaaS billing",
          cta: "Get started",
        },
        {
          key: "ai",
          label: "AI API Gateway",
          name: "OpenRelay API",
          tagline: "One unified gateway for frontier models, pay-as-you-go",
          cta: "View pricing",
        },
        {
          key: "net",
          label: "Privacy Network",
          name: "NordicMesh Privacy",
          tagline: "Compliant global network infrastructure for remote teams",
          cta: "Learn more",
        },
      ],
      inputLabel: "Customize with your brand",
      namePh: "Brand name",
      tagPh: "One-line value proposition",
      ctaPh: "Button text",
      pageLabel: "Switch target pricing page",
      browserTag: "1 slot per page",
      sponsorBadge: "Sponsored",
      ruleLine: "Fixed below price summary, above regional table · never inside table",
      tableHeadL: "Regional table (sample)",
      tableHeadR: "Reference",
      hint: "Every promotional link uses rel=\"sponsored nofollow noopener\", supports custom UTMs, and delivers weekly cookie-free viewability & click reports.",
      fallbackName: "Your Brand",
      fallbackTag: "One-line value proposition",
      fallbackCta: "Learn more",
    },
    sandboxPages: [
      {
        title: "ChatGPT Pro",
        slug: "/chatgpt/pro",
        subtitle: "Official plan · sample regional comparison",
        price: "$200 / mo",
        rows: [
          ["United States", "$200 / mo"],
          ["Japan", "¥30,000 / mo"],
          ["Germany", "€229 / mo"],
        ],
      },
      {
        title: "Gemini Ultra",
        slug: "/gemini/ultra",
        subtitle: "Official plan · sample regional comparison",
        price: "$249.99 / mo",
        rows: [
          ["United States", "$249.99 / mo"],
          ["Singapore", "S$329 / mo"],
          ["United Kingdom", "£234.99 / mo"],
        ],
      },
      {
        title: "Claude Max",
        slug: "/claude/max",
        subtitle: "Official plan · sample regional comparison",
        price: "$100 / mo",
        rows: [
          ["United States", "$100 / mo"],
          ["Japan", "¥15,800 / mo"],
          ["Hong Kong", "HK$780 / mo"],
        ],
      },
    ],
    audience: {
      kicker: "Audience & Eligibility",
      h2: "Chinese and English edition overview",
      desc: "Each language edition reaches distinct regions and search channels, available individually or together.",
      zh: {
        route: "Chinese · /zh",
        pill: "Bing Core Base",
        clicksNum: "16,600+",
        clicksLbl: "Monthly search clicks",
        ctrNum: "7.16%",
        ctrLbl: "Search CTR",
        desc: "The Chinese site is our largest audience. Bing brings readers searching for specific subscription prices.",
        fitTitle: "Chinese site only accepts",
        fit: ["Compliant cross-border payments, multi-currency cards and international payment collection tools", "AI tools, API aggregators and developer SaaS", "Joint data projects with tech publications and industry researchers"],
        exclusion: "The Chinese site does not accept sponsorships from VPN or proxy network brands.",
      },
      en: {
        route: "English · /en",
        pill: "Google Fast Growth",
        growthNum: "3×+",
        growthLbl: "Impressions growth (late Dec)",
        desc: "Google impressions for the English site grew more than 3× in the second half of December.",
        pagesMeta: "Leading pages: Gemini Ultra · ChatGPT Pro · Grok",
        regionsMeta: "Top regions: US · HK · JP · SG · DE · UK",
        fitTitle: "English site welcomes",
        fit: ["Cross-border payment tools", "AI tools and developer SaaS", "Compliant international network and privacy infrastructure providers"],
        modelsLabel: "Models",
        models: ["Fixed", "Hybrid CPS", "Affiliate"],
      },
      catsLabel: "Core Categories",
      catsText: "ChatGPT · Claude · Gemini · Grok · GitHub Copilot · Streaming & SaaS",
    },
    placements: {
      kicker: "Sponsorship Formats",
      h2: "Three sponsorship formats",
      desc: "Limited category slots scheduled monthly or quarterly. Contact us for our latest rate card and Q1 2027 availability.",
      items: [
        {
          num: "01",
          badge: "Flagship",
          featured: true,
          title: "Fixed category placement",
          desc: "Sponsor pricing pages in a vertical such as cross-border payments or AI developer tools. One brand per page.",
          specs: [
            ["Placement", "Below summary / above table"],
            ["Exclusivity", "Max 1 brand per page"],
            ["Disclosure", "Sponsored + rel=\"sponsored\""],
            ["Reporting", "UTM + weekly cookie-free"],
          ],
        },
        {
          num: "02",
          badge: "Multi-page",
          featured: false,
          title: "Lead product & category sponsorship",
          desc: "Reach readers across both product overviews and key category pages as a lead partner.",
          specs: [
            ["Coverage", "Overviews + category pages"],
            ["Positioning", "Lead partner"],
            ["Disclosure", "Sponsored + rel=\"sponsored\""],
            ["Reporting", "UTM + weekly cookie-free"],
          ],
        },
        {
          num: "03",
          badge: "Project",
          featured: false,
          title: "Joint reports & features",
          desc: "Collaborate on a project exploring regional prices or subscription trends with independent conclusions.",
          specs: [
            ["Format", "Feature / research report"],
            ["Independence", "Editorial conclusions stay neutral"],
            ["Attribution", "Clear joint-project disclosure"],
            ["Scheduling", "Scoped per project"],
          ],
        },
      ],
      schedule: "Q1 2027 bookings are open. The earliest launch is mid-January 2027.",
      delivery: "We support custom UTM parameters and send weekly reports on viewable impressions and clicks measured without cookies.",
      cta: "Request rate card",
    },
    pricingNotice: "Founding Sponsor (Q1 2027) · Monthly / Quarterly Fixed or Hybrid CPS · Limited Category Slots · Request Rate Card & Availability",
    safetyKicker: "Principles",
    brandSafetyTitle: "Brand safety and independence",
    brandSafety: [
      {
        num: "01",
        title: "Zero grey-market ads",
        desc: "We reject illicit accounts, third-party top-ups, account sharing, unauthorized account sales and code resale sites.",
      },
      {
        num: "02",
        title: "Independent rankings",
        desc: "Paid partnerships never affect product or regional price rankings or weaken risk warnings.",
      },
      {
        num: "03",
        title: "Clear disclosure",
        desc: "We clearly label every sponsorship and use rel=\"sponsored nofollow noopener\" on promotional links.",
      },
      {
        num: "04",
        title: "Privacy first",
        desc: "We never load intrusive third-party ad trackers or sell personal data.",
      },
    ],
    processSteps: [
      {
        num: "01",
        title: "Send your brief",
        desc: "Share your product URL, target audience, preferred slot and launch date.",
      },
      {
        num: "02",
        title: "Review in 1–2 days",
        desc: "We review compliance and fit and reply with Q1 availability and rates.",
      },
      {
        num: "03",
        title: "Launch & reporting",
        desc: "Configure UTMs, launch the slot and start weekly cookie-free reports.",
      },
    ],
    contactSection: {
      kicker: "Contact",
      h2: "Request rates & availability",
      desc: "Include your product URL, target audience, preferred placement and launch date. We reply within 1–2 business days.",
      emailLabel: "Business email",
      copy: "Copy",
      copied: "Copied",
      brief: ["Product URL", "Target audience", "Preferred slot", "Launch date"],
      failed: "Copy manually",
    },
  },
};

export type SponsorCopy = typeof sponsorCopy.zh;

export function getSponsorCopy(locale: SponsorLocale): SponsorCopy {
  return sponsorCopy[locale];
}
