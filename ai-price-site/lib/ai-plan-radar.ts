import type { Metadata } from "next";
import rawEvents from "../data/verified-ai-plan-events.json" with { type: "json" };
import { formatPublicDate } from "./public-date.ts";
import { withSiteLocale } from "./site-locale.ts";

export type RadarLocale = "zh" | "en";
export type RadarCategory = "plans" | "usage" | "billing";

export const radarProductNames = {
  chatgpt: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
  grok: "Grok",
  perplexity: "Perplexity",
} as const;

type ProductSlug = keyof typeof radarProductNames;

const officialHosts: Record<ProductSlug, readonly string[]> = {
  chatgpt: ["openai.com", "help.openai.com"],
  claude: ["support.claude.com"],
  gemini: ["one.google.com"],
  grok: ["x.ai", "help.x.com"],
  perplexity: ["www.perplexity.ai"],
};

export type RadarEvent = {
  id: string;
  productSlug: ProductSlug;
  reviewedAt: string;
  category: RadarCategory;
  sourceUrl: string;
  comparisonPath: string;
  summary: Record<RadarLocale, string>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isProductSlug(value: unknown): value is ProductSlug {
  return typeof value === "string" && Object.hasOwn(officialHosts, value);
}

function isOfficialSource(value: unknown, product: ProductSlug): value is string {
  if (typeof value !== "string" || !value.startsWith("https://") || /[\s\\]/.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.port && officialHosts[product].includes(url.hostname);
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseRadarEvents(input: unknown): RadarEvent[] {
  if (!Array.isArray(input) || !input.length) throw new Error("Expected at least one reviewed radar record.");
  const ids = new Set<string>();
  const records = input.map((record, index): RadarEvent => {
    if (!isRecord(record)) throw new Error(`Invalid radar record at index ${index}.`);
    const { id, productSlug, reviewedAt, category, sourceUrl, comparisonPath, summary } = record;
    if (typeof id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id)) {
      throw new Error(`Invalid or duplicate radar ID at index ${index}.`);
    }
    ids.add(id);
    if (!isProductSlug(productSlug)) throw new Error(`Unknown radar product for ${id}.`);
    if (typeof reviewedAt !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(reviewedAt) || !formatPublicDate(reviewedAt)) {
      throw new Error(`Invalid review date for ${id}.`);
    }
    if (category !== "plans" && category !== "usage" && category !== "billing") {
      throw new Error(`Unknown rule category for ${id}.`);
    }
    if (!isOfficialSource(sourceUrl, productSlug)) throw new Error(`Invalid official source for ${id}.`);
    if (comparisonPath !== `/ai-pricing/${productSlug}`) throw new Error(`Invalid comparison path for ${id}.`);
    if (!isRecord(summary) || !hasText(summary.zh) || !hasText(summary.en)) {
      throw new Error(`Missing bilingual summary for ${id}.`);
    }
    return { id, productSlug, reviewedAt, category, sourceUrl, comparisonPath, summary: { zh: summary.zh, en: summary.en } };
  });

  return records.sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt));
}

export const planRadarEvents = parseRadarEvents(rawEvents);

export function getRadarSummary(events: readonly RadarEvent[], now = new Date()) {
  if (!events.length) throw new Error("Cannot calculate a review date for an empty radar.");
  const latestReviewedAt = events.reduce(
    (latest, row) => row.reviewedAt > latest ? row.reviewedAt : latest,
    events[0].reviewedAt,
  );
  // Use the same editorial calendar day as the site's public date labels.
  const today = formatPublicDate(now, now);
  if (!today) throw new Error("Invalid radar reference date.");
  const daysSinceReview = (Date.parse(today.dateTime) - Date.parse(latestReviewedAt)) / 86_400_000;
  if (daysSinceReview < 0) throw new Error("Radar review date is in the future.");
  return {
    latestReviewedAt,
    daysSinceReview,
    eventCount: events.length,
    productCount: new Set(events.map(row => row.productSlug)).size,
  };
}

export function getRadarMetadata(locale: RadarLocale) {
  const path = "/tools/ai-plan-radar";
  const title = locale === "zh" ? "AI 订阅套餐与额度规则变更雷达" : "AI Plan Radar: Subscription Tiers and Usage Limits";
  const description = locale === "zh"
    ? "查阅主流 AI 订阅的套餐、额度和计费规则，核对官方说明与 GeoSub 核验日期，比较各地区价格。"
    : "Check official AI subscription tiers, usage limits and billing rules, see when GeoSub reviewed each source, and compare prices by region.";
  const canonical = withSiteLocale(path, locale);

  return {
    title,
    description,
    alternates: { canonical, languages: { zh: withSiteLocale(path, "zh"), en: withSiteLocale(path, "en") } },
    robots: { index: false, follow: true },
    openGraph: { type: "website", siteName: "GeoSub", title, description, url: canonical, locale: locale === "zh" ? "zh_CN" : "en_US" },
    twitter: { card: "summary", title, description },
  } satisfies Metadata;
}
