import Link from "next/link";
import { connection } from "next/server";
import { getApprovedLocalBrandAsset, getOptimizedBrandAssetPath } from "../lib/product-brand-assets";
import {
  getRadarSummary,
  planRadarEvents,
  radarProductNames,
  type RadarCategory,
  type RadarEvent,
  type RadarLocale,
} from "../lib/ai-plan-radar";
import { withSiteLocale } from "../lib/site-locale";
import AiPlanRadarClient from "./AiPlanRadarClient";
import PublicIcon from "./PublicIcon";
import "../app/public-ai-plan-radar.css";

const copy = {
  zh: {
    title: "主流 AI 订阅官方套餐与额度规则变更雷达",
    intro: "核对官方套餐档位、用量窗口与计费规则，再比较各地区订阅价格。日期表示 GeoSub 查阅官方说明的时间。",
    latest: "最近一次核验",
    age: "距上次核验天数",
    records: "已核验记录",
    products: "覆盖产品",
    review: "GeoSub 官方说明核验日期",
    list: "规则记录",
    compare: "比较全球套餐价格",
    source: "官方来源",
    categories: {
      plans: "套餐层级结构",
      usage: "官方用量与模型说明",
      billing: "计费渠道与 API 边界",
    },
  },
  en: {
    title: "AI subscription plan and usage radar",
    intro: "Check providers’ plan tiers, usage windows and billing rules, then compare prices by region. Dates show when GeoSub reviewed the official sources.",
    latest: "Latest GeoSub review",
    age: "Days since review",
    records: "Reviewed records",
    products: "Products covered",
    review: "Official documentation reviewed by GeoSub",
    list: "Rule records",
    compare: "Compare regional prices",
    source: "Official source",
    categories: {
      plans: "Plan tiers",
      usage: "Usage and model access",
      billing: "Billing channels and API access",
    },
  },
} satisfies Record<RadarLocale, Record<"categories", Record<RadarCategory, string>> & Record<string, unknown>>;

function EventCard({ event, locale }: { event: RadarEvent; locale: RadarLocale }) {
  const labels = copy[locale];
  const product = radarProductNames[event.productSlug];
  const sourceHost = new URL(event.sourceUrl).hostname;
  const artwork = getApprovedLocalBrandAsset(event.productSlug);
  const headingId = `radar-event-${event.id}`;

  return (
    <article className="gs-radar-card" data-gs-ui="card" aria-labelledby={headingId}>
      <div className="gs-radar-card-head">
        <div className="gs-radar-product">
          {artwork && (
            // The repository provides pre-sized local brand thumbnails for these decorative marks.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="gs-radar-mark" alt="" width={28} height={28} src={getOptimizedBrandAssetPath(artwork)} />
          )}
          <h3 id={headingId}>{product}</h3>
        </div>
        <span data-gs-ui="tag">{labels.categories[event.category]}</span>
      </div>
      <p className="gs-radar-fact">{event.summary[locale]}</p>
      <p className="gs-radar-reviewed">{labels.review} <time dateTime={event.reviewedAt}>{event.reviewedAt}</time></p>
      <div className="gs-radar-card-actions">
        <a className="gs-radar-source" href={event.sourceUrl} target="_blank" rel="noopener noreferrer">
          <span className="gs-sr-only">{labels.source} · </span>{sourceHost}
          <PublicIcon name="ExternalLink" size={16} />
        </a>
        <Link className="gs-radar-compare" href={withSiteLocale(event.comparisonPath, locale)} prefetch={false}>
          {labels.compare}<span className="gs-sr-only"> · {product}</span>
          <PublicIcon name="ArrowRight" size={16} />
        </Link>
      </div>
    </article>
  );
}

export default async function AiPlanRadarPage({ locale }: { locale: RadarLocale }) {
  // The number of days since review follows the current editorial calendar day.
  await connection();
  const labels = copy[locale];
  const { latestReviewedAt, daysSinceReview, eventCount, productCount } = getRadarSummary(planRadarEvents);
  const products = [...new Set(planRadarEvents.map((event) => event.productSlug))];
  const categories = [...new Set(planRadarEvents.map((event) => event.category))];

  return (
    <div className="gs-public-unified gs-radar">
      <div className="gs-radar-inner">
        <header className="gs-radar-header">
          <h1>{labels.title}</h1>
          <p>{labels.intro}</p>
        </header>
        <dl className="gs-radar-stats">
          <div><dt>{labels.latest}</dt><dd><time dateTime={latestReviewedAt}>{latestReviewedAt}</time></dd></div>
          <div><dt>{labels.age}</dt><dd>{daysSinceReview}</dd></div>
          <div><dt>{labels.records}</dt><dd>{eventCount}</dd></div>
          <div><dt>{labels.products}</dt><dd>{productCount}</dd></div>
        </dl>
        <section aria-labelledby="radar-records">
          <h2 id="radar-records">{labels.list}</h2>
          <AiPlanRadarClient
            locale={locale}
            products={products.map((value) => ({ value, label: radarProductNames[value] }))}
            categories={categories.map((value) => ({ value, label: labels.categories[value] }))}
            records={planRadarEvents.map((event) => ({
              id: event.id,
              product: event.productSlug,
              category: event.category,
              card: <EventCard event={event} locale={locale} />,
            }))}
          />
        </section>
      </div>
    </div>
  );
}
