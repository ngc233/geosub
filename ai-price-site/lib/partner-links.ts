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
    badgeZh: "合作推荐 · 3 人上限不超售 / 单人独享 / 美区原生纯净 IP，通过 GeoSub 链接立减 ¥5",
    badgeEn: "Partner · Max 3 users per exit or dedicated US native IP — save ¥5 via GeoSub",
    summaryZh:
      "泡泡银河提供低复用独立出口（3 人上限不超售 / 单人独享美区原生纯净 IP），适合对 Claude、ChatGPT 稳定性与跨区订阅支付风控敏感的用户。",
    summaryEn:
      "Offers low-contention exits (capped at 3 users or dedicated US native IPs) for users who need a stable network environment for Claude, ChatGPT, and cross-region billing.",
    ctaZh: "了解低复用原生出口方案（立减 ¥5）",
    ctaEn: "View Low-Contention Native IP Plans (¥5 Off)",
  };
}
