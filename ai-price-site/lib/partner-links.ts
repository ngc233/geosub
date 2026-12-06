import type { PartnerClickPlacement } from "./partner-click-tracking";

export const IP_PARTNER_COUPON_CODE = "geosub5";
const PARTNER_ORIGIN = "https://ppyh.net";
const LA_PLANS_HASH = "#/shop?region=us-la&mode=shared";
export const DEFAULT_IP_PARTNER_URL = `${PARTNER_ORIGIN}/?coupon=${IP_PARTNER_COUPON_CODE}${LA_PLANS_HASH}`;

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
    // Older deployments configure the partner's home page as the landing URL.
    if (parsed.origin === PARTNER_ORIGIN && parsed.pathname === "/" && !parsed.hash) {
      parsed.hash = LA_PLANS_HASH;
      parsed.searchParams.set("coupon", IP_PARTNER_COUPON_CODE);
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
    badgeZh: "合作推荐 · 泡泡银河洛杉矶原生 VPN（3 人上限不超售 / 可选独享，GeoSub 链接立减 ¥5）",
    badgeEn: "Partner · Los Angeles native VPN (max 3 users or dedicated) — save ¥5 via GeoSub",
    summaryZh:
      "泡泡银河提供洛杉矶原生低复用 VPN 节点（3 人上限不超售 / 单人独享），适合对 Claude、ChatGPT 稳定性与美区订阅支付风控敏感的用户。",
    summaryEn:
      "Offers low-contention Los Angeles native VPN nodes (capped at 3 users or dedicated) for users who need a stable US network for Claude, ChatGPT, and US billing.",
    ctaZh: "查看洛杉矶套餐（立减 ¥5）",
    ctaEn: "View Los Angeles plans (¥5 off)",
  };
}
