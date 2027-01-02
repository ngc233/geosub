import { getActiveSeoExperimentLock } from "./seo-experiment-locks.ts";

export const PRICING_SPONSOR_SETTING_KEY = "commercial.pricing_sponsor_slots.v1";
export const PUBLIC_PRICING_SPONSOR_CACHE_TAG = "public-pricing-sponsor-slots";

const locales = ["zh", "en"] as const;
const placements = ["pricing_card_banner", "product_overview_banner"] as const;
const categories = ["ai", "streaming", "software"] as const;

export type PricingSponsorLocale = (typeof locales)[number];
export type PricingSponsorPlacement = (typeof placements)[number];
export type PricingSponsorCategory = (typeof categories)[number];

export type PricingSponsorCampaign = {
  id: string;
  enabled: boolean;
  brand: string;
  badgeZh: string;
  badgeEn: string;
  headlineZh: string;
  headlineEn: string;
  ctaZh: string;
  ctaEn: string;
  destinationUrl: string;
  utmCampaign: string;
  locales: PricingSponsorLocale[];
  placements: PricingSponsorPlacement[];
  categories: PricingSponsorCategory[];
  productSlugs: string[];
  priority: number;
  startsAt: string;
  endsAt: string;
};

export type PricingSponsorConfig = {
  version: 1;
  enabled: boolean;
  campaigns: PricingSponsorCampaign[];
};

export type ResolvedPricingSponsorSlot = {
  campaignId: string;
  brand: string;
  badge: string;
  headline: string;
  cta: string;
  href: string;
  placement: PricingSponsorPlacement;
  locale: PricingSponsorLocale;
  utmCampaign: string;
};

export const EMPTY_PRICING_SPONSOR_CONFIG: PricingSponsorConfig = {
  version: 1,
  enabled: false,
  campaigns: [],
};

export function validateSponsorDestinationUrl(rawUrl: string): string | null {
  if (typeof rawUrl !== "string") return null;
  const url = rawUrl.trim();
  // URL 会自动补斜杠、转换国际化域名，先检查原始地址的主机部分。
  if (/[%\\\s\p{Cc}]/u.test(url) || !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:[/?#]|$)/i.test(url)) {
    return null;
  }
  try {
    const { protocol, username, password, port, hostname } = new URL(url);
    if (protocol !== "https:" || username || password || port) return null;
    if (
      !hostname.includes(".") || hostname.length > 253 ||
      /(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(hostname) ||
      /^\d+(?:\.\d+){0,3}$/.test(hostname) ||
      !hostname.split(".").every((label) =>
        !label.startsWith("xn--") && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)
      )
    ) return null;
    return url;
  } catch {
    return null;
  }
}

export function isSafeSponsorHttpsUrl(rawUrl: string): boolean {
  return validateSponsorDestinationUrl(rawUrl) !== null;
}

export function appendSponsorUtmParams(
  rawUrl: string,
  params: { campaign: string; placement: PricingSponsorPlacement },
): string | null {
  const url = validateSponsorDestinationUrl(rawUrl);
  if (!url) return null;
  const parsed = new URL(url);
  parsed.searchParams.set("utm_source", "geosub");
  parsed.searchParams.set("utm_medium", "sponsor");
  parsed.searchParams.set("utm_campaign", params.campaign);
  parsed.searchParams.set("utm_content", params.placement);
  return parsed.toString();
}

function utcMillis(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return NaN;
  const date = new Date(value);
  // 拒绝 Date 自动进位的日期和 24:00:00。
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== value.slice(0, 19)) {
    return NaN;
  }
  return date.getTime();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonemptySubset<T extends string>(value: unknown, choices: readonly T[]): value is T[] {
  return Array.isArray(value) && value.length > 0 && value.every((item) => choices.includes(item));
}

function copyText(value: unknown, limit: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text && text.length <= limit && !/\p{Cc}/u.test(text) ? text : null;
}

function parseCampaign(value: unknown): PricingSponsorCampaign | null {
  if (!isRecord(value) || value.enabled !== true) return null;
  const { id, startsAt, endsAt, priority = 0, productSlugs = [], utmCampaign = "" } = value;
  if (
    typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id) ||
    typeof startsAt !== "string" || typeof endsAt !== "string" ||
    !(utcMillis(startsAt) < utcMillis(endsAt)) ||
    typeof priority !== "number" || !Number.isFinite(priority) ||
    typeof utmCampaign !== "string" || utmCampaign.length > 64 || /\p{Cc}/u.test(utmCampaign) ||
    typeof value.destinationUrl !== "string" ||
    !isNonemptySubset(value.locales, locales) ||
    !isNonemptySubset(value.placements, placements) ||
    !isNonemptySubset(value.categories, categories) ||
    !Array.isArray(productSlugs) ||
    !productSlugs.every((slug) => typeof slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
  ) return null;

  const destinationUrl = validateSponsorDestinationUrl(value.destinationUrl);
  const brand = copyText(value.brand, 64);
  const badgeZh = copyText(value.badgeZh, 32);
  const badgeEn = copyText(value.badgeEn, 32);
  const headlineZh = copyText(value.headlineZh, 160);
  const headlineEn = copyText(value.headlineEn, 160);
  const ctaZh = copyText(value.ctaZh, 64);
  const ctaEn = copyText(value.ctaEn, 64);
  if (!destinationUrl || !brand || !badgeZh || !badgeEn || !headlineZh || !headlineEn || !ctaZh || !ctaEn) {
    return null;
  }
  return {
    id, enabled: true, brand, badgeZh, badgeEn, headlineZh, headlineEn, ctaZh, ctaEn,
    destinationUrl, utmCampaign: utmCampaign.trim() || id,
    locales: value.locales, placements: value.placements, categories: value.categories,
    productSlugs, priority, startsAt, endsAt,
  };
}

export function parsePricingSponsorConfig(raw: string | null | undefined): PricingSponsorConfig {
  if (!raw) return EMPTY_PRICING_SPONSOR_CONFIG;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return EMPTY_PRICING_SPONSOR_CONFIG;
  }
  if (!isRecord(value) || value.version !== 1) return EMPTY_PRICING_SPONSOR_CONFIG;
  const campaigns: PricingSponsorCampaign[] = [];
  if (Array.isArray(value.campaigns)) {
    for (const item of value.campaigns) {
      const campaign = parseCampaign(item);
      if (campaign) campaigns.push(campaign);
    }
  }
  return { version: 1, enabled: value.enabled === true, campaigns };
}

export function resolvePricingSponsorSlot(
  config: PricingSponsorConfig,
  input: {
    canonicalPath: string;
    locale: PricingSponsorLocale;
    placement: PricingSponsorPlacement;
    category: PricingSponsorCategory;
    productSlug: string;
    now?: Date;
  },
): ResolvedPricingSponsorSlot | null {
  if (getActiveSeoExperimentLock(input.canonicalPath) !== null) return null;
  if (config?.enabled !== true) return null;
  const { locale, placement, category, productSlug } = input;
  const nowMs = input.now?.getTime() ?? Date.now();
  const matches = config.campaigns.filter((campaign) =>
    campaign.enabled === true &&
    nowMs >= Date.parse(campaign.startsAt) && nowMs < Date.parse(campaign.endsAt) &&
    campaign.locales.includes(locale) && campaign.placements.includes(placement) &&
    campaign.categories.includes(category) &&
    (!campaign.productSlugs.length || campaign.productSlugs.includes(productSlug))
  );
  matches.sort((a, b) =>
    b.priority - a.priority || Date.parse(b.startsAt) - Date.parse(a.startsAt) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
  for (const campaign of matches) {
    const badge = locale === "zh" ? campaign.badgeZh : campaign.badgeEn;
    const headline = locale === "zh" ? campaign.headlineZh : campaign.headlineEn;
    const cta = locale === "zh" ? campaign.ctaZh : campaign.ctaEn;
    if (!badge?.trim() || !headline?.trim() || !cta?.trim()) continue;
    const href = appendSponsorUtmParams(campaign.destinationUrl, { campaign: campaign.utmCampaign, placement });
    if (href) {
      return {
        campaignId: campaign.id, brand: campaign.brand, badge, headline, cta, href,
        placement, locale, utmCampaign: campaign.utmCampaign,
      };
    }
  }
  return null;
}
