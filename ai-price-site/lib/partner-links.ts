export const DEFAULT_IP_PARTNER_URL = "https://ppyh.net/?coupon=geosub5";

export const IP_PARTNER_COUPON_CODE = "geosub5";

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
    ctaZh: "获取洛杉矶原生 VPN（立减 ¥5）",
    ctaEn: "Get Los Angeles Native VPN (¥5 Off)",
  };
}
