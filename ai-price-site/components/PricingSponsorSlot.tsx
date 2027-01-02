import "../app/public-ip-check.css";
import PublicIcon from "./PublicIcon";
import PartnerTrackedLink from "./PartnerTrackedLink";
import type { ResolvedPricingSponsorSlot } from "../lib/pricing-sponsor-slots";

export default function PricingSponsorSlot({ slot }: { slot: ResolvedPricingSponsorSlot }) {
  return (
    <aside
      data-gs-ui="card"
      className="gs-public-unified gs-ip-pricing-strip gs-pricing-sponsor-slot"
      data-sponsor-campaign={slot.campaignId}
      data-sponsor-placement={slot.placement}
      aria-label={`${slot.badge} · ${slot.brand}`}
    >
      <div className="gs-ip-pricing-strip-copy">
        <div className="gs-pricing-sponsor-meta">
          <span className="gs-pricing-sponsor-badge">{slot.badge}</span>
          <span className="gs-pricing-sponsor-brand">{slot.brand}</span>
        </div>
        <strong>{slot.headline}</strong>
      </div>
      <div className="gs-ip-pricing-strip-actions">
        <PartnerTrackedLink
          href={slot.href}
          placement={slot.placement}
          source="pricing_sponsor"
          buttonKey={`pricing_sponsor_${slot.placement}_${slot.campaignId}`}
          eventName={slot.placement === "product_overview_banner"
            ? "Pricing Sponsor Click (Overview Banner)"
            : "Pricing Sponsor Click (Pricing Banner)"}
          target="_blank"
          rel="sponsored nofollow noopener"
          referrerPolicy="no-referrer"
          data-gs-ui="button"
          data-gs-variant="primary"
        >
          <span>{slot.cta}</span>
          <PublicIcon name="ExternalLink" size={16} />
        </PartnerTrackedLink>
      </div>
    </aside>
  );
}
