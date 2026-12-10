export const PARTNER_CLICK_METRIC = "cookieless_partner_clicks_v1";
export const PARTNER_CLICK_SOURCE = "first_party_cookieless_partner_click_counter";

export const PARTNER_IMPRESSION_METRIC = "cookieless_partner_impressions_v1";
export const PARTNER_IMPRESSION_SOURCE = "first_party_cookieless_partner_impression_counter";

export type PartnerTrackingKind = "click" | "impression";

export const PARTNER_CLICK_PLACEMENTS = [
  "pricing_card_banner",
  "product_overview_banner",
  "ip_check_verdict",
  "ip_check_bottom",
  "ip_guide_card",
] as const;

export type PartnerClickPlacement = (typeof PARTNER_CLICK_PLACEMENTS)[number];

const PARTNER_CLICK_PLACEMENT_SET = new Set<string>(PARTNER_CLICK_PLACEMENTS);

export const PARTNER_CLICK_PLACEMENT_LABELS: Record<PartnerClickPlacement, string> = {
  pricing_card_banner: "价格页横幅广告",
  product_overview_banner: "产品总览页横幅广告",
  ip_check_verdict: "IP检测页结论区按钮",
  ip_check_bottom: "IP检测页底部推荐卡",
  ip_guide_card: "防封指南页底部推荐卡",
};

export function isValidPartnerClickPlacement(value: unknown): value is PartnerClickPlacement {
  return typeof value === "string" && PARTNER_CLICK_PLACEMENT_SET.has(value);
}
