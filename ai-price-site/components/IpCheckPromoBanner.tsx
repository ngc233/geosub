import "../app/public-ip-check.css";
import PublicIcon from "./PublicIcon";
import PartnerTrackedLink from "./PartnerTrackedLink";
import TrackedLink from "./analytics/TrackedLink";
import { ANALYTICS_EVENTS } from "../lib/analytics-events";
import type { PartnerClickPlacement } from "../lib/partner-click-tracking";
import {
  appendPartnerUtmParams,
  getIpPartnerRecommendation,
} from "../lib/partner-links";

const shadowrocketBanner = {
  zh: {
    label: "IP 自检与合作推广",
    heading: "跨区订阅 / 登录 AI 防锁卡降智 · 低复用美区原生纯净 IP",
    disclosure: "合作推广 · 泡泡银河",
    cta: "原生出口 ¥5 券",
  },
  en: {
    label: "IP check and sponsored offer",
    heading: "Check your current IP or explore US IP options",
    disclosure: "Sponsored · Paopao Yinhe (ppyh.net)",
    cta: "US IP · ¥5 coupon",
  },
};

export default function IpCheckPromoBanner({
  locale,
  placement = "pricing_card_banner",
  productSlug,
}: {
  locale: "zh" | "en";
  legacy?: boolean;
  placement?: PartnerClickPlacement;
  productSlug?: string;
}) {
  const isEn = locale === "en";
  const ipCheckHref = `/${locale}/ip-check`;
  const partner = getIpPartnerRecommendation();
  const isOverview = placement === "product_overview_banner";
  const copy = productSlug === "shadowrocket" && (isOverview || placement === "pricing_card_banner")
    ? shadowrocketBanner[locale]
    : null;
  const buttonPrefix = copy
    ? (isOverview ? "shadowrocket_overview" : "shadowrocket_plan")
    : (isOverview ? "overview_banner" : "pricing_banner");

  return (
    <aside
      data-gs-ui="card"
      className="gs-public-unified gs-ip-pricing-strip"
      aria-label={copy?.label ?? (isEn ? "US native VPN & IP check notice" : "美区原生 VPN 与 IP 自检提示")}
    >
      <div className="gs-ip-pricing-strip-copy">
        <strong>
          {copy?.heading ?? (isEn
            ? "Need a clean US VPN for ChatGPT, Claude & US billing?"
            : "稳用 ChatGPT / Claude & 美区订阅？配个干净的美区 VPN")}
        </strong>
        <span>{copy?.disclosure ?? (isEn ? partner.badgeEn : partner.badgeZh)}</span>
      </div>
      <div className="gs-ip-pricing-strip-actions">
        <TrackedLink
          href={ipCheckHref}
          eventKey={ANALYTICS_EVENTS.CLICK_INTERNAL_LINK}
          eventName={isOverview ? "IP Check Overview Banner Internal Link" : "IP Check Banner Internal Link"}
          buttonKey={`${buttonPrefix}_ip_check`}
          placement={placement}
          source="ip_check_promo_banner"
          data-gs-ui="button"
        >
          <span>{isEn ? "Check IP" : "自检 IP"}</span>
        </TrackedLink>
        <PartnerTrackedLink
          href={appendPartnerUtmParams(partner.url, placement)}
          placement={placement}
          buttonKey={`${buttonPrefix}_partner_cta`}
          eventName={isOverview ? "IP Partner Click (Overview Banner)" : "IP Partner Click (Pricing Banner)"}
          target="_blank"
          rel="sponsored noopener noreferrer"
          data-gs-ui="button"
          data-gs-variant="primary"
        >
          <span>{copy?.cta ?? (isEn ? "Get US VPN (From ¥19.9)" : "获取美区 VPN（券后 ¥19.9 起）")}</span>
          <PublicIcon name="ExternalLink" size={16} />
        </PartnerTrackedLink>
      </div>
    </aside>
  );
}
