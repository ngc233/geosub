import Link from "next/link";
import type { ReactNode } from "react";
import { ANALYTICS_EVENTS, ANALYTICS_PLACEMENTS } from "../lib/analytics-events";
import type { ProductGuideLinkItem, ProductInternalLinkCluster } from "../lib/product-internal-links";
import TrackedLink from "./analytics/TrackedLink";
import PublicIcon from "./PublicIcon";

function ProductGuideLink({
  guide,
  page,
  className,
  children,
}: {
  guide: ProductGuideLinkItem;
  page: "overview" | "plan";
  className?: string;
  children: ReactNode;
}) {
  if (!guide.trackingKey) {
    return <Link href={guide.href} className={className}>{children}</Link>;
  }

  return (
    <TrackedLink
      href={guide.href}
      className={className}
      eventKey={ANALYTICS_EVENTS.CLICK_INTERNAL_LINK}
      buttonKey={`${guide.trackingKey}_${page}_guide`}
      placement={page === "overview" ? ANALYTICS_PLACEMENTS.PRODUCT_OVERVIEW : ANALYTICS_PLACEMENTS.PLAN_DETAIL}
      source="product_internal_links"
    >
      {children}
    </TrackedLink>
  );
}

export default function ProductInternalLinksSection({
  cluster,
  showGuides = false,
  guidesHeading,
  page = "overview",
}: {
  cluster: ProductInternalLinkCluster;
  showGuides?: boolean;
  guidesHeading?: string;
  page?: "overview" | "plan";
}) {
  return (
    <section className="gs-internal-links" aria-label={cluster.peersHeading}>
      {cluster.tracker && (
        <Link href={cluster.tracker.href} className="gs-canvas-pilot-card">
          <strong>{cluster.tracker.title}</strong>
          <PublicIcon name="ArrowRight" size={16} />
        </Link>
      )}
      {showGuides && cluster.guides.length > 0 ? (
        <div className="gs-internal-links-group">
          <div className="gs-canvas-section-head">
            <h2>{guidesHeading}</h2>
          </div>
          <div className="gs-internal-links-grid">
            {cluster.guides.map((guide) => (
              <ProductGuideLink key={guide.href} guide={guide} page={page} className="gs-canvas-pilot-card">
                <span className="gs-canvas-pilot-copy">
                  <strong>{guide.title}</strong>
                  <small>{guide.description}</small>
                </span>
                <span className="gs-canvas-pilot-action">
                  <PublicIcon name="ArrowRight" size={16} />
                </span>
              </ProductGuideLink>
            ))}
          </div>
        </div>
      ) : null}

      {cluster.countryHubs.length > 0 && <div className="gs-internal-links-group">
        <div className="gs-canvas-section-head">
          <h2>{cluster.countryHubsHeading}</h2>
        </div>
        <div className="gs-internal-links-grid">
          {cluster.countryHubs.map((item) => (
            <Link key={item.href} href={item.href} className="gs-canvas-pilot-card">
              <span className="gs-canvas-pilot-copy">
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </span>
              <span className="gs-canvas-pilot-action">
                <span>{item.badge}</span>
                <PublicIcon name="ArrowRight" size={16} />
              </span>
            </Link>
          ))}
        </div>
      </div>}

      {cluster.peers.length > 0 && <div className="gs-internal-links-group">
        <div className="gs-canvas-section-head">
          <h2>{cluster.peersHeading}</h2>
        </div>
        <div className="gs-internal-links-grid gs-internal-links-grid-peers">
          {cluster.peers.map((item) => (
            <Link key={item.href} href={item.href} className="gs-canvas-pilot-card">
              <span className="gs-canvas-pilot-copy">
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </span>
              <span className="gs-canvas-pilot-action">
                <span>{item.badge}</span>
                <PublicIcon name="ArrowRight" size={16} />
              </span>
            </Link>
          ))}
        </div>
      </div>}
    </section>
  );
}
