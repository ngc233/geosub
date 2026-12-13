import Link from "next/link";
import { connection } from "next/server";
import { getQuotaSnapshot } from "../lib/quota-reset-store";
import {
  heartbeat,
  kinds,
  platforms,
  seeds,
  type Tool,
  type Locale,
  type QuotaResetEvent,
} from "../lib/quota-reset-tracker";
import { getPublicPricingProduct } from "../lib/pricing-product-store";
import {
  getPricingPagePlan,
  getPricingChannelLabel,
} from "../lib/pricing-page-facts";
import { formatUsd, getDefaultPlanRegions } from "../lib/public-pricing-model";
import { Timer, Timeline, MonitorBadge } from "./QuotaResetTrackerClient";
import "../app/public-quota-reset.css";

type Props = { locale: Locale; tool: Tool };
const rules = {
  codex: [
    [
      "自动重置",
      "Automatic",
      "只刷新公告指定的额度，无需兑换，也不会存入余额。",
      "Only the allowances covered by the offer refresh. No redemption or saved balance.",
    ],
    [
      "重置券",
      "Banked",
      "在用量设置中，至少一项受覆盖额度剩余低于 80% 才能兑换。CLI 输入 /usage → Redeem reset。",
      "At least one covered allowance must be below 80% remaining in Usage settings. In the CLI use /usage → Redeem reset.",
    ],
    [
      "覆盖窗口",
      "Coverage",
      "完整重置券覆盖 Plus 的 5 小时和周额度，Pro 100、200、500 覆盖周额度。独立功能限制不变。",
      "A full reset covers five-hour and weekly allowances on Plus, and weekly usage on Pro 100, 200 and 500. Separate feature limits stay in place.",
    ],
    [
      "付费即时重置",
      "Paid reset",
      "仅部分 Plus 和 Pro 个人账户可购买，购买后即时使用。",
      "Selected personal Plus and Pro accounts can buy a reset for immediate use.",
    ],
  ],
  antigravity: [
    [
      "Free · AI Plus",
      "Free · AI Plus",
      "仅每周刷新，不适用 5 小时窗口。",
      "Weekly refresh only. The five-hour window does not apply.",
    ],
    [
      "AI Pro · Ultra",
      "AI Pro · Ultra",
      "付费档每 5 小时刷新，达到周上限后须等待周额度恢复。普通 Pro 试用额度更低，模型更少，部分设备赠送试用例外。",
      "Paid plans refresh every five hours until the weekly cap. Standard Pro trials have lower quotas and fewer models. Eligible device trials can differ.",
    ],
    [
      "模型组",
      "Model groups",
      "同组模型共享上限。CLI v1.5.22 起用 agy usage --json 分组查询。API 密钥登录除外。",
      "Models share limits within each group. Use agy usage --json from CLI v1.5.22, except with API key sign-in.",
    ],
    [
      "超额使用",
      "Overages",
      "Pro 和 Ultra 用户可在 /config 中开关 Use AI Credits。开启后超额用量会消耗可用点数。",
      "Pro and Ultra users can toggle Use AI Credits in /config. When enabled, extra usage draws on available credits.",
    ],
  ],
};
function stamp(value: string | null, locale: Locale) {
  return value ? (
    <time dateTime={value}>
      {value.replace("T", " ").replace(/(?:\.\d+)?Z$/, " UTC")}
    </time>
  ) : locale === "zh" ? (
    "未说明"
  ) : (
    "Unspecified"
  );
}
function Card({
  event: e,
  locale: l,
}: {
  event: QuotaResetEvent;
  locale: Locale;
}) {
  const zh = l === "zh",
    baseline = seeds.some((s) => s.id === e.id);
  return (
    <article data-gs-ui="card" className="qr-panel">
      <div className="qr-split">
        <span className="qr-tag">{kinds[e.kind][l]}</span>
        <strong className="qr-verified">
          {zh ? "✓ 已核验" : "✓ Verified"}
        </strong>
      </div>
      <h3>{e.title[l]}</h3>
      <p>{e.summary[l]}</p>
      <p>
        <strong>
          {zh ? "适用范围" : "Scope"} · {e.tiers.join(" / ")}
        </strong>{" "}
        — {e.scopeNote[l]}
      </p>
      <small>
        {baseline
          ? zh
            ? "规则收录（公告日期未注明）"
            : "Baseline recorded (announcement date unknown)"
          : zh
            ? "公告"
            : "Announced"}{" "}
        {stamp(e.announcedAtUtc, l)} · {zh ? "生效" : "Effective"}{" "}
        {stamp(e.effectiveAtUtc, l)} · {zh ? "GeoSub 核验" : "GeoSub review"}{" "}
        {stamp(e.reviewedAt, l)}
      </small>
      <div className="qr-row">
        {e.sources.map((s, i) => (
          <a key={i} href={s.url} target="_blank" rel="noopener noreferrer">
            {s.label}
          </a>
        ))}
      </div>
    </article>
  );
}
async function Prices({ locale, tool }: Props) {
  const slug = platforms[tool].product,
    href = "/" + locale + "/ai-pricing/" + slug,
    zh = locale === "zh";
  const product = await getPublicPricingProduct(slug, locale).catch(() => {
    console.warn("quota_price_unavailable");
    return null;
  });
  const personal =
    tool === "codex"
      ? ["go", "plus", "pro-5x", "pro", "pro-500"]
      : ["plus", "pro", "pro-10tb", "ultra-20tb", "ultra"];
  const rows =
    product?.plans.flatMap((plan) => {
      if (
        plan.billing !== "monthly" ||
        !personal.includes(plan.slug) ||
        (plan.priceStatus && plan.priceStatus !== "published")
      )
        return [];
      const path = href + "/" + plan.slug,
        view = getPricingPagePlan(plan, path);
      const regions = getDefaultPlanRegions(view)
        .slice()
        .sort((a, b) => a.priceUsd - b.priceUsd);
      const low = regions[0],
        us = regions.find((r) => r.code.toUpperCase() === "US");
      if (
        !low ||
        getPricingChannelLabel({ ...view, regions }) === "available sources"
      )
        return [];
      return [
        <Link key={path} href={path} className="qr-panel" data-gs-ui="card">
          <h3>{plan.name}</h3>
          <small>
            {getPricingChannelLabel({ ...view, regions })} · USD /{" "}
            {zh ? "月" : "month"}
          </small>
          <strong>
            {zh ? "最低" : "Lowest"} · {low.country} {formatUsd(low.priceUsd)}
          </strong>
          <span>
            {zh ? "美国" : "US"} {us ? formatUsd(us.priceUsd) : "—"}
          </span>
          <u>{zh ? "比较各地月费" : "Compare monthly prices"}</u>
        </Link>,
      ];
    }) ?? [];
  return (
    <section>
      <h2>{zh ? "全球订阅月费对比" : "Monthly subscription prices"}</h2>
      <div className="qr-grid">
        {rows.length ? (
          rows
        ) : (
          <Link data-gs-ui="button" href={href}>
            {zh ? "查看全球价格" : "Compare regional prices"} ·{" "}
            {tool === "codex" ? "ChatGPT" : "Gemini"}
          </Link>
        )}
      </div>
    </section>
  );
}
function latestReset(events: QuotaResetEvent[], now = Date.now()) {
  const date = (e: QuotaResetEvent) =>
    Date.parse(e.effectiveAtUtc ?? e.announcedAtUtc);
  return events
    .filter((e) => e.kind === "global_reset" && date(e) <= now)
    .sort((a, b) => date(b) - date(a))[0];
}

export default async function QuotaResetTrackerPage({
  locale: l,
  tool,
}: Props) {
  await connection();
  const zh = l === "zh",
    platform = platforms[tool];
  const snapshot = await getQuotaSnapshot(),
    m = snapshot.monitor,
    mode = heartbeat(m);
  const events = snapshot.events.filter((e) => e.tool === tool);
  const latest = latestReset(events);
  const reviewed = events
    .map((e) => e.reviewedAt)
    .sort()
    .at(-1);
  const sources = m.enabled
    ? m.activeSources
    : [
        ...new Set(
          events.flatMap((e) => e.sources.map((s) => new URL(s.url).hostname)),
        ),
      ];
  const labels = {
    manual: zh ? "人工核验模式" : "Manual review",
    active: zh ? "● 自动监控中" : "● Monitoring",
    delayed: zh ? "● 监控延迟" : "● Monitoring delayed",
  };
  return (
    <div className="gs-public-unified gs-quota-reset">
      <div className="qr-wrap">
        <div className="qr-split">
          <nav className="qr-row" aria-label={zh ? "选择平台" : "Platform"}>
            {Object.entries(platforms).map(([key, p]) => (
              <Link
                key={key}
                data-gs-ui="button"
                aria-current={key === tool ? "page" : undefined}
                href={`/${l}/tools/${key}-reset`}
              >
                {p.name}
              </Link>
            ))}
          </nav>
          <MonitorBadge
            initial={mode}
            labels={labels}
            expires={
              m.lastSucceededAtUtc
                ? Date.parse(m.lastSucceededAtUtc) + m.staleAfterMinutes * 60000
                : 0
            }
          />
        </div>
        <h1>
          {platform.name} {zh ? "额度重置追踪" : "quota reset tracker"}
        </h1>
        <div className="qr-grid">
          <section data-gs-ui="card" className="qr-panel">
            <h2>{zh ? "最近官方突发重置" : "Latest official reset"}</h2>
            {latest ? (
              <>
                <h3>{latest.title[l]}</h3>
                <p>
                  {zh ? "生效" : "Effective"} {stamp(latest.effectiveAtUtc, l)}{" "}
                  · {zh ? "公告" : "Announced"}{" "}
                  {stamp(latest.announcedAtUtc, l)}
                </p>
                <p>{latest.scopeNote[l]}</p>
              </>
            ) : (
              <>
                <h3>
                  {zh
                    ? "暂无已核验突发重置记录"
                    : "No verified global drop recorded yet"}
                </h3>
                <p>
                  {zh
                    ? "个人窗口按账户用量刷新。官方重置的适用范围以每次公告为准。"
                    : "Your usage window follows your account. Official resets apply only to the limits and accounts named in each notice."}
                </p>
              </>
            )}
            <small>
              {m.enabled
                ? zh
                  ? "最近成功检查"
                  : "Last successful check"
                : zh
                  ? "最近人工核验"
                  : "Last manual review"}{" "}
              ·{" "}
              {stamp(m.enabled ? m.lastSucceededAtUtc : (reviewed ?? null), l)}
            </small>
            <div className="qr-row">
              {sources.map((s) => (
                <span className="qr-tag" key={s}>
                  {s}
                </span>
              ))}
            </div>
          </section>
          <Timer key={tool} tool={tool} locale={l} />
        </div>
        <section>
          <h2>{zh ? "已核验时间轴" : "Verified timeline"}</h2>
          <Timeline
            locale={l}
            filters={{
              all: zh ? "全部" : "All",
              global_reset: kinds.global_reset[l],
              banked_grant: kinds.banked_grant[l],
              rate_boost: kinds.rate_boost[l],
              rule_change: kinds.rule_change[l],
            }}
            items={events.map((e) => ({
              id: e.id,
              kind: e.kind,
              card: <Card event={e} locale={l} />,
            }))}
          />
        </section>
        <section>
          <h2>{zh ? "重置机制速查" : "How limits work"}</h2>
          <dl data-gs-ui="card">
            {rules[tool].map(([a, b, c, d]) => (
              <div key={b}>
                <dt>{zh ? a : b}</dt>
                <dd>{zh ? c : d}</dd>
              </div>
            ))}
          </dl>
        </section>
        <Prices locale={l} tool={tool} />
      </div>
    </div>
  );
}
