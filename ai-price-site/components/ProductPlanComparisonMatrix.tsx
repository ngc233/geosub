import Link from "next/link";
import type { OverviewComparisonModule } from "../lib/product-overview-modules";
import TrackedLink from "./analytics/TrackedLink";
import PublicIcon from "./PublicIcon";

export default function ProductPlanComparisonMatrix({
  module,
  productSlug,
  locale,
}: {
  module: OverviewComparisonModule;
  productSlug: string;
  locale: "zh" | "en";
}) {
  return (
    <section
      className="gs-canvas-panel gs-overview-matrix"
      aria-labelledby="overview-plan-matrix-title"
    >
      <div className="gs-overview-matrix-head">
        <div>
          <h2 id="overview-plan-matrix-title">{module.heading}</h2>
          <p>{module.subheading}</p>
        </div>
      </div>

      <div className="gs-overflow-table-scroll">
        <table className="gs-overflow-table gs-overview-comparison-table">
          <thead>
            <tr>
              {module.columns.map((col) => (
                <th key={col} scope="col">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {module.rows.map((row) => (
              <tr key={row.slug} data-matrix-plan={row.slug}>
                <td>
                  <strong>{row.displayName}</strong>
                  <small className="gs-overview-matrix-sub">{row.namingNote}</small>
                </td>
                <td className="gs-overview-matrix-wrap">{row.bestFor}</td>
                <td className="gs-overview-matrix-wrap">{row.keyDifference}</td>
                <td>{row.lowestLabel}</td>
                <td>{row.usReferenceLabel}</td>
                <td>
                  {row.href ? (
                    <Link
                      href={row.href}
                      prefetch={false}
                      className="gs-product-matrix-link"
                    >
                      {locale === "zh" ? "查看明细" : "Compare"}
                      <PublicIcon name="ArrowRight" size={16} />
                    </Link>
                  ) : (
                    <span>{locale === "zh" ? "待核验" : "Pending"}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="gs-overview-matrix-boundary">
        <h3>{module.channelBoundaryHeading}</h3>
        <p>{module.channelBoundaryBody}</p>
        <div className="gs-canvas-editorial-links">
          {module.sources.map((source, index) => (
            <TrackedLink
              key={source.href}
              href={source.href}
              eventKey="click_official"
              eventName="Open official overview reference"
              buttonKey={`${productSlug}-overview-source-${index + 1}`}
              placement="product_overview_matrix"
              target="_blank"
              rel="noopener noreferrer"
            >
              {source.label}
              <PublicIcon name="ExternalLink" size={16} />
            </TrackedLink>
          ))}
        </div>
      </div>
    </section>
  );
}
