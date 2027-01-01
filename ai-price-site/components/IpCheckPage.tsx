import type { Metadata } from "next";
import "../app/public-ip-check.css";
import IpCheckClient from "./IpCheckClient";
import { PublicDisclosure, PublicTutorialCard } from "./PublicControls";
import { serializeJsonLd } from "../lib/json-ld";
import { getIpPartnerRecommendation } from "../lib/partner-links";
import { getLocaleRobotsPolicy } from "../lib/seo-indexing-policy";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://geosub.org").replace(/\/$/, "");

export type IpCheckLocale = "zh" | "en";

const CHECKLIST_ITEMS: Record<
  IpCheckLocale,
  Array<{ index: string; title: string; detail: string }>
> = {
  zh: [
    {
      index: "01",
      title: "固定出口地区",
      detail: "登录 AI 或跨区结账时避免短时间跨国跳区。",
    },
    {
      index: "02",
      title: "避开高复用机房段",
      detail: "公有云共享机房段易触发降智与人机验证。",
    },
    {
      index: "03",
      title: "核对浏览器与系统时区",
      detail: "尽量让设备时区与当前出口 IP 所在时区保持一致。",
    },
    {
      index: "04",
      title: "不混用免费公共节点",
      detail: "高风控免费出口易给主力账号留下风险标记。",
    },
  ],
  en: [
    {
      index: "01",
      title: "Keep one fixed region",
      detail: "Avoid switching countries during AI or checkout sessions.",
    },
    {
      index: "02",
      title: "Avoid crowded cloud subnets",
      detail: "Public datacenter exits frequently trigger throttling.",
    },
    {
      index: "03",
      title: "Align device timezone",
      detail: "Match browser and OS timezone with your egress IP region.",
    },
    {
      index: "04",
      title: "Avoid free public relays",
      detail: "Abused relays can flag your account after a single login.",
    },
  ],
};

const FAQ_ITEMS: Record<IpCheckLocale, Array<{ q: string; a: string }>> = {
  zh: [
    {
      q: "为什么机房 IP 更容易触发 ChatGPT 降智和 Claude 封号？",
      a: "主流 AI 平台会对访问来源的 ASN 归属、机房复用度和历史滥用记录进行评分。公有云数据中心 IP 段往往被大量自动化脚本和多人共享出口同时使用，信誉分偏低，因此更容易触发强制人机验证、回复降级或账号风控审核。",
    },
    {
      q: "出口 IP 纯净度检测会记录我的隐私或账号信息吗？",
      a: "不会。GeoSub 仅实时读取当前请求的出口 IP 并查询公开 ASN 归属与运营商类型，不要求登录，也不会关联任何 AI 账号或支付信息。",
    },
    {
      q: "本工具会检测 WebRTC 泄漏吗？",
      a: "不会。当前检测仅基于服务端获取的公网出口 IP、公开 ASN / 运营商情报及浏览器报告的时区做比对，不发起 WebRTC STUN 探测。",
    },
    {
      q: "检测到中等或高风险 IP 后，应该怎么排查和改善？",
      a: "先保持固定出口地区并核对浏览器与系统时区；若 ASN 明确属于高复用公有云机房段或命中代理标记，建议切换到低复用原生 ISP 或独立出口后重新检测确认。",
    },
    {
      q: "IP 纯净度低风险就一定能保证跨区订阅扣款成功吗？",
      a: "不能做绝对承诺。纯净且地区一致的出口能降低风控拦截概率，最终扣款结果仍取决于发卡行政策、账单地址匹配度及平台账号地区限制。",
    },
  ],
  en: [
    {
      q: "Why do datacenter IPs trigger ChatGPT throttling and Claude restrictions?",
      a: "AI platforms score traffic by ASN reputation and shared-exit density. Public cloud subnets are heavily reused by bots and crowded relays, triggering captchas, downgrades, or account reviews.",
    },
    {
      q: "Does this check store my personal or account data?",
      a: "No. GeoSub only inspects your request egress IP against public ASN intelligence without requiring login.",
    },
    {
      q: "Does this tool run a WebRTC leak test?",
      a: "No. It evaluates your public egress IP, ASN and hosting intelligence, and browser-reported timezone alignment only—it does not run WebRTC STUN probes.",
    },
    {
      q: "What should I do if my IP shows medium or high risk?",
      a: "Keep a fixed region, match browser timezone with IP location, and switch from crowded datacenter ranges to a low-contention native ISP or dedicated exit.",
    },
    {
      q: "Does a low-risk IP guarantee cross-region billing approval?",
      a: "No tool can guarantee payment approval. A clean IP lowers automated fraud triggers, while final approval also depends on card issuer and account region rules.",
    },
  ],
};

const RELATED_GUIDES: Record<
  IpCheckLocale,
  Array<{ href: string; title: string; summary: string }>
> = {
  zh: [
    {
      href: "/zh/guides/claude-ban-ip",
      title: "Claude 封号原因排查与防封指南",
      summary: "为什么共享机房 IP 最容易触发 Claude 风控，及 5 步防封自查清单。",
    },
    {
      href: "/zh/guides/chatgpt-downgrade",
      title: "ChatGPT 变笨/降智怎么办？出口 IP 纯净度自检与恢复方法",
      summary: "识别静默降级信号，4 步恢复稳定联网与高阶模型体验。",
    },
    {
      href: "/zh/guides/cross-region-ip",
      title: "跨区订阅海外 AI 与流媒体防锁卡指南",
      summary: "结账前核对 IP 地区、时区与 ASN 归属，减少锁卡与拒付。",
    },
  ],
  en: [
    {
      href: "/en/guides/payment-account",
      title: "Payment Methods & Account Region Guide",
      summary: "How regional billing rules, card issuers, and account regions affect subscription checkout.",
    },
    {
      href: "/en/guides/price-guide",
      title: "Regional Subscription Pricing Guide",
      summary: "Compare local prices, taxes, and purchasing power signals before choosing a plan.",
    },
    {
      href: "/en/guides/methodology",
      title: "GeoSub Data Methodology & Verification",
      summary: "How we collect, validate, and refresh public digital subscription price records.",
    },
  ],
};

export function getIpCheckMetadata(locale: IpCheckLocale): Metadata {
  const isEn = locale === "en";
  const path = `/${locale}/ip-check`;
  const url = `${siteUrl}${path}`;
  const ogImageUrl = `${siteUrl}/og-image.png`;
  const title = isEn
    ? "IP Purity & ASN Risk Checker for ChatGPT, Claude & Streaming"
    : "出口 IP 纯净度自检工具：ASN 归属与 AI / 流媒体风控评估";
  const description = isEn
    ? "Check your egress IPv4/IPv6, ASN classification, datacenter reuse risk, browser timezone alignment, and suitability for ChatGPT, Claude, cross-region billing, and streaming."
    : "免费一键检测当前出口 IPv4/IPv6、国家城市、时区一致度、ASN 归属与机房复用度，快速评估 ChatGPT 降智、Claude 封号、跨区订阅锁卡及流媒体解锁风险。";

  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: {
        "zh-CN": `${siteUrl}/zh/ip-check`,
        en: `${siteUrl}/en/ip-check`,
        "x-default": `${siteUrl}/en/ip-check`,
      },
    },
    robots: getLocaleRobotsPolicy(locale),
    openGraph: {
      type: "website",
      title,
      description,
      url,
      locale: isEn ? "en_US" : "zh_CN",
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default function IpCheckPage({ locale }: { locale: IpCheckLocale }) {
  const isEn = locale === "en";
  const partner = getIpPartnerRecommendation();
  const checklist = CHECKLIST_ITEMS[locale];
  const faqs = FAQ_ITEMS[locale];
  const guides = RELATED_GUIDES[locale];
  const pageUrl = `${siteUrl}/${locale}/ip-check`;

  const webAppJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: isEn ? "GeoSub IP Purity Checker" : "GeoSub 出口 IP 纯净度自检工具",
    url: pageUrl,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    description: isEn
      ? "Inspect egress IPv4/IPv6, ASN classification, datacenter reuse risk, and AI/streaming suitability."
      : "在线检测当前出口 IP、ASN 归属、机房复用度及 AI 账号与跨区订阅风控参考。",
    publisher: {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "GeoSub",
    },
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  return (
    <div className="gs-public-unified gs-ip-scope">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(webAppJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
      />

      <div className="gs-ip-container">
        <header className="gs-ip-hero">
          <h1>{isEn ? "Egress IP Purity Check" : "出口 IP 纯净度检测"}</h1>
          <p>
            {isEn
              ? "Inspect ASN ownership, datacenter reuse risk, and timezone alignment for ChatGPT, Claude, and cross-region billing."
              : "核验出口归属、ASN 机房属性与时区一致度，快速评估 AI 账号与跨区订阅风险。"}
          </p>
        </header>

        <IpCheckClient locale={locale} partner={partner} />

        <section className="gs-ip-section" aria-labelledby="ip-checklist-title">
          <div className="gs-ip-section-head">
            <h2 id="ip-checklist-title">{isEn ? "4-Point Self-Check" : "4 项快速自查"}</h2>
            <span>
              {isEn
                ? "Reference only · No account data stored"
                : "仅供参考 · 不记录账号隐私"}
            </span>
          </div>
          <ol className="gs-ip-checklist">
            {checklist.map((item) => (
              <li key={item.index}>
                <span className="gs-ip-checklist-index" aria-hidden="true">
                  {item.index}
                </span>
                <div className="gs-ip-checklist-body">
                  <strong>{item.title}</strong>
                  <span>{item.detail}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="gs-ip-section" aria-labelledby="ip-guides-title">
          <div className="gs-ip-section-head">
            <h2 id="ip-guides-title">{isEn ? "Related Guides" : "防封与避坑指南"}</h2>
          </div>
          <div className="gs-ip-guides-grid">
            {guides.map((article) => (
              <PublicTutorialCard key={article.href} article={article} />
            ))}
          </div>
        </section>

        <section className="gs-ip-section" aria-labelledby="ip-faq-title">
          <div className="gs-ip-section-head">
            <h2 id="ip-faq-title">{isEn ? "FAQ" : "常见问题"}</h2>
          </div>
          <div className="gs-ip-faq-stack">
            {faqs.map((item) => (
              <PublicDisclosure key={item.q} title={item.q}>
                <p className="gs-ip-faq-answer">{item.a}</p>
              </PublicDisclosure>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
