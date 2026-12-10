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

export default function IpCheckPromoBanner({
  locale,
  legacy = false,
  placement = "pricing_card_banner",
}: {
  locale: "zh" | "en";
  legacy?: boolean;
  placement?: PartnerClickPlacement;
}) {
  const isEn = locale === "en";
  const ipCheckHref = `/${locale}/ip-check`;
  const partner = getIpPartnerRecommendation();
  const isOverview = placement === "product_overview_banner";

  return (
    <aside
      data-gs-ui={legacy ? undefined : "card"}
      className={legacy ? "gs-ip-pricing-strip-legacy" : "gs-ip-pricing-strip"}
      aria-label={isEn ? "US native VPN & IP check notice" : "美区原生 VPN 与 IP 自检提示"}
    >
      <div className="gs-ip-pricing-strip-copy">
        <strong>
          {isEn
            ? "Need a clean US VPN for ChatGPT, Claude & US billing?"
            : "稳用 ChatGPT / Claude & 美区订阅？配个干净的美区 VPN"}
        </strong>
        <span>{isEn ? partner.badgeEn : partner.badgeZh}</span>
      </div>
      <div className="gs-ip-pricing-strip-actions">
        <TrackedLink
          href={ipCheckHref}
          eventKey={ANALYTICS_EVENTS.CLICK_INTERNAL_LINK}
          eventName={isOverview ? "IP Check Overview Banner Internal Link" : "IP Check Banner Internal Link"}
          buttonKey={isOverview ? "overview_banner_ip_check" : "pricing_banner_ip_check"}
          placement={placement}
          source="ip_check_promo_banner"
          data-gs-ui={legacy ? undefined : "button"}
          className={legacy ? "gs-ip-legacy-ghost-btn" : "gs-ip-strip-btn"}
        >
          <span>{isEn ? "Check IP" : "自检 IP"}</span>
        </TrackedLink>
        <PartnerTrackedLink
          href={appendPartnerUtmParams(partner.url, placement)}
          placement={placement}
          buttonKey={isOverview ? "overview_banner_partner_cta" : "pricing_banner_partner_cta"}
          eventName={isOverview ? "IP Partner Click (Overview Banner)" : "IP Partner Click (Pricing Banner)"}
          target="_blank"
          rel="sponsored noopener noreferrer"
          data-gs-ui={legacy ? undefined : "button"}
          className={legacy ? "gs-ip-legacy-accent-btn" : "gs-ip-accent-btn gs-ip-strip-btn"}
        >
          <span>{isEn ? "Get US VPN (From ¥19.9)" : "获取美区 VPN（券后 ¥19.9 起）"}</span>
          <PublicIcon name="ExternalLink" size={16} />
        </PartnerTrackedLink>
      </div>
    </aside>
  );
}
