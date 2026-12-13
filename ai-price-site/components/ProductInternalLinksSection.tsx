import Link from "next/link";
import type { ProductInternalLinkCluster } from "../lib/product-internal-links";
import PublicIcon from "./PublicIcon";

export default function ProductInternalLinksSection({
  cluster,
  showGuides = false,
  guidesHeading,
}: {
  cluster: ProductInternalLinkCluster;
  showGuides?: boolean;
  guidesHeading?: string;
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
              <Link key={guide.href} href={guide.href} className="gs-canvas-pilot-card">
                <span className="gs-canvas-pilot-copy">
                  <strong>{guide.title}</strong>
                  <small>{guide.description}</small>
                </span>
                <span className="gs-canvas-pilot-action">
                  <PublicIcon name="ArrowRight" size={16} />
                </span>
              </Link>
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
