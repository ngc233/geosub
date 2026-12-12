import { readdirSync } from "node:fs";
import { join } from "node:path";
import { ArrowRight, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { priorityCountries } from "../lib/country-hubs";
import { getPublicDataSourcesTelemetry } from "../lib/public-data-sources-telemetry";
import StaticCountryFlag from "./StaticCountryFlag";

const flagFiles = new Set(readdirSync(join(process.cwd(), "public/flags")));

const copy = {
  zh: {
    title: "数据覆盖与核验状态",
    unavailable: "核验统计暂时无法读取。下方仍可查阅数据来源和审核方法。",
    catalog: "有已核验价格的产品与套餐", ai: "AI 产品", streaming: "流媒体产品", software: "软件产品",
    plans: "已发布套餐", countries: "两渠道覆盖地区（去重）",
    channels: "已核验地区价格", ios: "App Store", web: "官方网站",
    checked: "最近核验采集", fx: "汇率快照", fetched: "最近获取",
    rateDate: "汇率日期", currencies: "18 小时内有效的报价币种",
    stale: "快照已过期（超过 18 小时）", missing: "尚无可用记录",
    changes: "最近已核验调价", historyScope: "公开价格历史中的 App Store 变动，近 120 天",
    audit: "查看公开价格历史", review: "近 30 天观测审核",
    approved: "新价格或调价通过", confirmed: "同价巡检确认", held: "异常拦截、待审或淘汰",
    noSamples: "近 30 天没有观测样本，无法计算占比。",
    regions: "查看国家和地区覆盖明细", regionOrder: "按有已核验价格的不同套餐数排序，最多展示 12 个地区。",
    country: "国家或地区", lastCheck: "最近核验日期（UTC）",
    noRegions: "尚无已核验的地区价格。",
  },
  en: {
    title: "Data coverage and verification",
    unavailable: "Verification totals are temporarily unavailable. The sources and review methods are described below.",
    catalog: "Products and plans with verified prices", ai: "AI products", streaming: "Streaming products", software: "Software products",
    plans: "Published plans", countries: "Distinct regions across both channels",
    channels: "Verified regional price records", ios: "App Store", web: "Official Web",
    checked: "Latest verified collection", fx: "Exchange-rate snapshot", fetched: "Last fetched",
    rateDate: "Rate date", currencies: "Quote currencies valid within 18 hours",
    stale: "Stale snapshot (over 18 hours old)", missing: "No record available",
    changes: "Latest verified price change", historyScope: "App Store changes in public price history over the past 120 days",
    audit: "View public price history", review: "Observation reviews in the past 30 days",
    approved: "Approved new or changed quotes", confirmed: "Routine unchanged confirmations",
    held: "Quarantined, pending or superseded",
    noSamples: "There were no observations in the past 30 days to calculate a share.",
    regions: "View coverage by country and region", regionOrder: "Up to 12 regions, ranked by the number of distinct plans with verified prices.",
    country: "Country or region", lastCheck: "Last verified (UTC)",
    noRegions: "No verified regional price records yet.",
  },
} as const;

type Locale = keyof typeof copy;

function UtcTime({ value, locale, dateOnly = false }: {
  value: string | null; locale: Locale; dateOnly?: boolean;
}) {
  if (!value) return copy[locale].missing;
  const date = value.slice(0, 10);
  return dateOnly
    ? <time dateTime={date}>{date}</time>
    : <time dateTime={value}>{date} {value.slice(11, 16)} UTC</time>;
}

export default async function DataSourcesTelemetryPanel({ locale }: { locale: Locale }) {
  const data = await getPublicDataSourcesTelemetry();
  const t = copy[locale];
  const title = <h2 id="data-verification">{t.title}</h2>;
  if (!data) {
    return (
      <section aria-labelledby="data-verification" className="gs-aux-note">
        {title}
        <p>{t.unavailable}</p>
      </section>
    );
  }

  const counts = new Intl.NumberFormat(locale);
  const shares = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const reviewStatuses = ["approved", "confirmed", "held"] as const;
  const samples = reviewStatuses.reduce((sum, status) => sum + data.observations[status], 0);
  const catalog = [
    [t.ai, data.products.ai], [t.streaming, data.products.streaming], [t.software, data.products.software],
    [t.plans, data.plans], [t.countries, data.countries],
  ] as const;

  return (
    <section aria-labelledby="data-verification" className="gs-aux-telemetry">
      <div className="gs-aux-section-head">{title}</div>
      <div className="gs-aux-stack">
        <div className="gs-aux-block">
          <h3>{t.catalog}</h3>
          <dl className="gs-aux-metrics">
            {catalog.map(([label, count]) => (
              <div key={label}><dt>{label}</dt><dd data-gs-number>{counts.format(count)}</dd></div>
            ))}
          </dl>
        </div>

        <div className="gs-aux-grid-2">
          {(["ios", "web"] as const).map((channel) => (
            <div className="gs-aux-block" key={channel}>
              <h3>{t[channel]}</h3>
              <dl className="gs-aux-metrics">
                <div><dt>{t.channels}</dt><dd data-gs-number>{counts.format(data[channel].count)}</dd></div>
                <div><dt>{t.checked}</dt><dd><UtcTime value={data[channel].checkedAt} locale={locale} /></dd></div>
              </dl>
            </div>
          ))}
        </div>

        <div className="gs-aux-grid-2">
          <div className="gs-aux-block">
            <h3>{t.fx}</h3>
            <dl className="gs-aux-metrics">
              <div><dt>{t.fetched}</dt><dd><UtcTime value={data.fx.fetchedAt} locale={locale} /></dd></div>
              <div><dt>{t.rateDate}</dt><dd><UtcTime value={data.fx.rateDate} locale={locale} dateOnly /></dd></div>
              <div><dt>{t.currencies}</dt><dd data-gs-number>{counts.format(data.fx.freshCurrencies)}</dd></div>
            </dl>
            {data.fx.stale && data.fx.fetchedAt && (
              <p className="gs-aux-icon-line gs-aux-stale">
                <TriangleAlert size={16} aria-hidden="true" />{t.stale}
              </p>
            )}
          </div>
          <div className="gs-aux-block">
            <h3>{t.changes}</h3>
            <dl className="gs-aux-metrics">
              <div><dt>{t.historyScope}</dt><dd><UtcTime value={data.latestChangeAt} locale={locale} /></dd></div>
            </dl>
            <div className="gs-aux-actions">
              <Link href={`/${locale}/price-history`} className="gs-aux-link">
                {t.audit}<ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>

        <div className="gs-aux-block">
          <h3>{t.review}</h3>
          <dl className="gs-aux-metrics">
            {reviewStatuses.map((status) => (
              <div key={status}>
                <dt>{t[status]}</dt>
                <dd data-gs-number>
                  {counts.format(data.observations[status])}
                  {samples > 0 && ` (${shares.format(data.observations[status] / samples)})`}
                </dd>
              </div>
            ))}
          </dl>
          {samples === 0 && <p>{t.noSamples}</p>}
        </div>

        <details className="gs-aux-block gs-aux-coverage">
          <summary>{t.regions}</summary>
          {data.regions.length > 0 ? (
            <table>
              <caption>{t.regionOrder}</caption>
              <thead>
                <tr>{[t.country, t.ios, t.web, t.lastCheck].map(label => <th key={label} scope="col">{label}</th>)}</tr>
              </thead>
              <tbody>
                {data.regions.map(region => {
                  const hub = priorityCountries.find(country => country.code === region.code);
                  const name = locale === "zh" ? region.nameZh : region.nameEn;
                  return (
                    <tr key={region.code}>
                      <th scope="row">
                        <span className="gs-aux-icon-line">
                          {flagFiles.has(`${region.code.toLowerCase()}.svg`) && <StaticCountryFlag code={region.code} />}
                          {hub ? <Link href={`/${locale}/countries/${hub.slug}`}>{name}</Link> : name}
                        </span>
                      </th>
                      <td data-label={t.ios}>{counts.format(region.ios)}</td>
                      <td data-label={t.web}>{counts.format(region.web)}</td>
                      <td data-label={t.lastCheck}><UtcTime value={region.checkedAt} locale={locale} dateOnly /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p>{t.noRegions}</p>}
        </details>
      </div>
    </section>
  );
}
