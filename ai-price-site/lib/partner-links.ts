import type { PartnerClickPlacement } from "./partner-click-tracking";

export const DEFAULT_IP_PARTNER_URL = "https://ppyh.net/?coupon=geosub5";

export const IP_PARTNER_COUPON_CODE = "geosub5";

export const PARTNER_UTM_PARAMS = {
  utm_source: "geosub",
  utm_medium: "partner",
  utm_campaign: "native_vpn",
} as const;

export interface IpPartnerRecommendation {
  name: string;
  url: string;
  couponCode: string;
  badgeZh: string;
  badgeEn: string;
  summaryZh: string;
  summaryEn: string;
  ctaZh: string;
  ctaEn: string;
}

function normalizePartnerUrl(rawUrl: string | undefined): string {
  const candidate = rawUrl?.trim();
  if (!candidate) return DEFAULT_IP_PARTNER_URL;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return DEFAULT_IP_PARTNER_URL;
    }
    return parsed.toString();
  } catch {
    return DEFAULT_IP_PARTNER_URL;
  }
}

export function getIpPartnerUrl(): string {
  return normalizePartnerUrl(process.env.NEXT_PUBLIC_IP_PARTNER_URL);
}

export function appendPartnerUtmParams(
  baseUrl: string,
  placement: PartnerClickPlacement,
): string {
  const normalized = normalizePartnerUrl(baseUrl);
  const parsed = new URL(normalized);
  parsed.searchParams.set("utm_source", PARTNER_UTM_PARAMS.utm_source);
  parsed.searchParams.set("utm_medium", PARTNER_UTM_PARAMS.utm_medium);
  parsed.searchParams.set("utm_campaign", PARTNER_UTM_PARAMS.utm_campaign);
  parsed.searchParams.set("utm_content", placement);
  return parsed.toString();
}

export function getIpPartnerUrlForPlacement(
  placement: PartnerClickPlacement,
): string {
  return appendPartnerUtmParams(getIpPartnerUrl(), placement);
}

export function getIpPartnerRecommendation(): IpPartnerRecommendation {
  return {
    name: "泡泡银河",
    url: getIpPartnerUrl(),
    couponCode: IP_PARTNER_COUPON_CODE,
    badgeZh: "合作推荐 · 泡泡银河洛杉矶 CN2-GIA 原生 VPN（3 人上限不超售 / 可选独享，券后 ¥19.9/月起）",
    badgeEn: "Partner · Paopao Yinhe (ppyh.net) · Los Angeles CN2-GIA native VPN (max 3 users or dedicated) — from ¥19.9/mo after ¥5 off",
    summaryZh:
      "泡泡银河提供洛杉矶 CN2-GIA 原生低复用 VPN（3 人上限不超售 / 单人独享，通过 GeoSub 链接立减 ¥5，券后 ¥19.9/月起），适合对 Claude、ChatGPT 稳定性与美区订阅风控敏感的用户。",
    summaryEn:
      "Offers low-contention Los Angeles CN2-GIA native VPN nodes (capped at 3 users or dedicated, from ¥19.9/mo after ¥5 off via GeoSub) for Claude, ChatGPT, and US billing stability.",
    ctaZh: "获取洛杉矶 CN2-GIA VPN（券后 ¥19.9 起）",
    ctaEn: "Get LA CN2-GIA VPN (From ¥19.9)",
  };
}
