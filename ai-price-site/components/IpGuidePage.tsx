import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import "../app/public-ip-check.css";
import GuideArticle from "./GuideArticle";
import { PublicDisclosure } from "./PublicControls";
import PublicIcon from "./PublicIcon";
import PartnerTrackedLink from "./PartnerTrackedLink";
import { getIpGuideDefinition, type IpGuideSlug } from "../lib/ip-guides-content";
import { serializeJsonLd } from "../lib/json-ld";
import {
  appendPartnerUtmParams,
  getIpPartnerRecommendation,
} from "../lib/partner-links";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://geosub.org").replace(/\/$/, "");

export function getIpGuideMetadata(slug: IpGuideSlug): Metadata {
  const guide = getIpGuideDefinition(slug);
  const url = `${siteUrl}/zh/guides/${guide.slug}`;

  return {
    title: guide.seoTitle,
    description: guide.description,
    alternates: {
      canonical: url,
    },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      type: "article",
      title: guide.seoTitle,
      description: guide.description,
      url,
      locale: "zh_CN",
      publishedTime: `${guide.publishedAt}T00:00:00.000Z`,
      modifiedTime: `${guide.updatedAt}T00:00:00.000Z`,
    },
    twitter: {
      card: "summary",
      title: guide.seoTitle,
      description: guide.description,
    },
  };
}

export default function IpGuidePage({ slug }: { slug: IpGuideSlug }) {
  const guide = getIpGuideDefinition(slug);
  const partner = getIpPartnerRecommendation();
  const url = `${siteUrl}/zh/guides/${guide.slug}`;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.description,
    datePublished: `${guide.publishedAt}T00:00:00.000Z`,
    dateModified: `${guide.updatedAt}T00:00:00.000Z`,
    author: {
      "@type": "Organization",
      name: "GeoSub 编辑部",
    },
    publisher: {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: "GeoSub",
      logo: {
        "@type": "ImageObject",
        url: `${siteUrl}/logo.png`,
      },
    },
    mainEntityOfPage: url,
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: guide.faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
      />

      <GuideArticle
        locale="zh"
        eyebrow={guide.eyebrow}
        title={guide.title}
        description={guide.description}
        relatedLinks={guide.relatedLinks}
        tocEnabled
        quickTools={[
          {
            href: "/zh/ip-check",
            title: "一键出口 IP 纯净度检测",
            description: "实时检查当前 ASN、机房复用度与 AI 风控风险",
            icon: "methodology",
          },
          {
            href: "/zh/ai-pricing",
            title: "AI 订阅全球比价",
            description: "对比 ChatGPT、Claude、Grok 各地区官方标价",
            icon: "ai",
          },
          {
            href: "/zh/streaming-pricing",
            title: "流媒体全球比价",
            description: "对比 YouTube Premium、HBO Max、Netflix 价格",
            icon: "streaming",
          },
        ]}
        metadata={
          <>
            <span>{guide.eyebrow}</span>
            <span>更新于 {guide.updatedAt}</span>
            <span>约 {guide.readingTime} 分钟读完</span>
          </>
        }
      >
        <div className="gs-guide-prose flex flex-col gap-6" data-guide-body>
          <div className="gs-ip-pricing-banner">
            <span className="gs-ip-pricing-banner-text">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>{guide.topCallout}</span>
            </span>
            <Link href="/zh/ip-check" className="gs-ip-pricing-banner-link">
              <span>一键自检 IP</span>
              <PublicIcon name="ArrowRight" size={16} />
            </Link>
          </div>

          {guide.sections.map((section) => (
            <section key={section.id} className="flex flex-col gap-3">
              <h2 id={section.id}>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {section.bullets && (
                <ul>
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
              {section.table && (
                <div className="gs-ip-table-wrap my-2">
                  <table>
                    <caption className="sr-only">{section.table.caption}</caption>
                    <thead>
                      <tr>
                        {section.table.headers.map((header) => (
                          <th key={header} scope="col">
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((row) => (
                        <tr key={row[0]}>
                          {row.map((cell, cellIndex) => (
                            <td key={`${row[0]}-${cellIndex}`}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}

          <section className="flex flex-col gap-3">
            <h2 id="faq">常见问题解答（FAQ）</h2>
            <div className="gs-ip-faq-stack">
              {guide.faqs.map((faq) => (
                <PublicDisclosure key={faq.question} title={faq.question}>
                  <p className="gs-ip-faq-answer">{faq.answer}</p>
                </PublicDisclosure>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-4 pt-2">
            <h2 id="next-steps">下一步排查与环境优化建议</h2>
            <div className="gs-ip-pricing-banner">
              <span className="gs-ip-pricing-banner-text">
                <ShieldCheck size={16} aria-hidden="true" />
                <span>不确定当前出口是否落在高复用机房段？先免费测一次再操作账号或绑卡。</span>
              </span>
              <Link href="/zh/ip-check" className="gs-ip-pricing-banner-link">
                <span>前往 IP 纯净度检测</span>
                <PublicIcon name="ArrowRight" size={16} />
              </Link>
            </div>

            <aside data-gs-ui="card" className="gs-ip-partner-card">
              <span className="gs-ip-partner-badge">{partner.badgeZh}</span>
              <h3>如果当前出口长期处于中高风险，如何稳妥改善？</h3>
              <p>
                相比几十人甚至上百人共用的「大通铺共享出口」，「少人共享原生 IP」或「单人独享低复用独立出口」能有效隔离邻居污染，让 Claude、ChatGPT 与跨区支付环境保持长期稳定。
              </p>
              <p>{partner.summaryZh}</p>
              <div className="pt-1">
                <PartnerTrackedLink
                  href={appendPartnerUtmParams(partner.url, "ip_guide_card")}
                  placement="ip_guide_card"
                  buttonKey="ip_guide_partner_cta"
                  eventName="IP Partner Click (Guide Card)"
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  data-gs-ui="button"
                  className="gs-ip-accent-btn"
                >
                  <span>{partner.ctaZh}</span>
                  <PublicIcon name="ExternalLink" size={16} />
                </PartnerTrackedLink>
              </div>
            </aside>
          </section>
        </div>
      </GuideArticle>
    </>
  );
}
