import {
  trafficCsv, trafficPvCoverage,
  type TrafficDay, type TrafficHour, type TrafficSnapshot,
} from "../../../lib/admin-traffic-model.ts";
import type { PartnerAnalyticsSnapshot } from "../../../lib/admin-partner-model.ts";

export const metrics = {
  pv: { label: "浏览量 PV", color: "blue" },
  clicks: { label: "合作推广点击", color: "green" },
  ctr: { label: "推广点击率 CTR", color: "purple" },
  uv: { label: "样本访客 UV", color: "teal" },
} as const;
export type Metric = keyof typeof metrics;
export const metricKeys = Object.keys(metrics) as Metric[];
type Count = number | null;
type Values = Record<Metric | "impressions" | "sessions", Count>;
export type SeriesRow = {
  label: string;
  previousLabel: string;
  current: Values;
  previous: Values;
  baselinePv: Count;
  state?: TrafficHour["state"];
  partial?: boolean;
  previousPartial?: boolean;
  start?: string;
  day?: TrafficDay;
};
type Summary = { value: Count; compareValue: Count; previous: Count; note: string; baseline: string };
type Summaries = Record<Metric, Summary>;

export function toggleMetric(selected: Metric[], key: Metric): Metric[] {
  if (selected.includes(key)) return selected.length === 1 ? selected : selected.filter(metric => metric !== key);
  return [selected[0], key];
}

export function tooltipLeft(x: number, fraction: number, width: number, tooltipWidth: number) {
  const preferred = fraction > 0.55 ? x - tooltipWidth - 16 : x + 16;
  return Math.max(0, Math.min(preferred, width - tooltipWidth));
}

export function metricValue(metric: Metric, value: Count) {
  if (value === null) return "—";
  return metric === "ctr" ? `${value.toFixed(2)}%` : value.toLocaleString("zh-CN");
}

export function metricDelta(metric: Metric, current: Count, previous: Count) {
  if (current === null || previous === null) return null;
  const difference = current - previous;
  if (difference === 0) return { direction: "flat", text: "持平" } as const;
  const sign = difference > 0 ? "+" : "-";
  const arrow = difference > 0 ? "↑" : "↓";
  const absolute = metric === "ctr"
    ? `${Math.abs(difference).toFixed(2)} 个百分点`
    : Math.abs(difference).toLocaleString("zh-CN");
  const relative = metric !== "ctr" && previous > 0
    ? ` (${sign}${(Math.abs(difference) / previous * 100).toFixed(1)}%)` : "";
  return { direction: difference > 0 ? "up" : "down", text: `${arrow} ${sign}${absolute}${relative}` } as const;
}

const rate = (clicks: Count, impressions: Count) => clicks !== null && impressions !== null && impressions > 0
  ? clicks / impressions * 100 : null;

function values(traffic?: { pv: Count; uv: Count; sessions: Count }, partner?: { clicks: Count; impressions: Count }): Values {
  const clicks = partner?.clicks ?? null, impressions = partner?.impressions ?? null;
  return { pv: traffic?.pv ?? null, uv: traffic?.uv ?? null, sessions: traffic?.sessions ?? null,
    clicks, impressions, ctr: rate(clicks, impressions) };
}
function shifted(date: string, offset: number) {
  return new Date(Date.parse(date + "T00:00:00Z") + offset * 86400000).toISOString().slice(0, 10);
}

function summary(value: Count, previous: Count, note: string, baseline: string, compareValue: Count = value): Summary {
  return { value, previous, note, baseline, compareValue };
}

function hourlySeries(data: TrafficSnapshot | null) {
  const hours = data?.hours ?? [];
  const yesterday = new Map(hours.filter(h => h.side === 1).map(h => [h.hour, h]));
  const today = hours.filter(h => h.side === 0).sort((a, b) => a.hour - b.hour);
  const rows: SeriesRow[] = today.map(hour => {
    const prior = yesterday.get(hour.hour);
    const label = String(hour.hour).padStart(2, "0") + ":00";
    return { label, previousLabel: `昨日 ${label}`, state: hour.state, start: new Date(hour.start).toISOString(), partial: hour.partial, previousPartial: prior?.partial,
      current: values(hour, hour), previous: values(prior, prior),
      baselinePv: hour.partial || prior?.partial ? null : prior?.pv ?? null };
  });
  const collected = today.filter(h => h.state === "collected");
  function aggregate(group: TrafficHour[], key: "pv" | "clicks" | "ctr"): Count {
    const usable = group.filter(h => key === "ctr" ? h.clicks !== null && h.impressions !== null : h[key] !== null);
    if (!usable.length) return null;
    if (key === "ctr") return rate(usable.reduce((sum, h) => sum + h.clicks!, 0), usable.reduce((sum, h) => sum + h.impressions!, 0));
    return usable.reduce((sum, h) => sum + h[key]!, 0);
  }
  function cookieless(key: "pv" | "clicks" | "ctr") {
    const available = (h: TrafficHour) => key === "ctr" ? h.clicks !== null && h.impressions !== null : h[key] !== null;
    const usable = collected.filter(available);
    const aligned = usable.filter(h => {
      const p = yesterday.get(h.hour);
      return !h.partial && p?.state === "collected" && !p.partial && available(p);
    });
    const note = key === "ctr" && !usable.length ? "曝光未采集" : `已采集 ${usable.length} 小时`;
    return summary(aggregate(usable, key), aggregate(aligned.map(h => yesterday.get(h.hour)!), key),
      note, aligned.length ? `对比昨日同期 · ${aligned.length} 个完整时段` : "小时基线累计中", aggregate(aligned, key));
  }
  const sample = data?.hourlySample;
  const summaries: Summaries = {
    pv: cookieless("pv"), clicks: cookieless("clicks"), ctr: cookieless("ctr"),
    uv: summary(sample?.uv ?? null, sample?.prevComparableUv ?? null, "同意统计样本",
      sample?.comparableHourCount ? `对比昨日同期 · ${sample.comparableHourCount} 个完整时段` : "小时基线累计中",
      sample?.comparableUv ?? null),
  };
  return { rows, summaries, sessions: sample?.sessions ?? null, sourceNote: "" };
}

export function analyticsSeries(data: TrafficSnapshot | null, partner: PartnerAnalyticsSnapshot | null, range: number) {
  if (range === 1) return hourlySeries(data);
  const current = data?.totals.find(t => t.range === range && t.side === 0);
  const previous = data?.totals.find(t => t.range === range && t.side === 1);
  const partnerPeriod = partner?.ranges.find(t => t.range === range);
  const start = current?.start ?? partnerPeriod?.start;
  const separateSources = Boolean(partner) && data?.source === "生产只读聚合快照" && partner?.source !== data.source;
  const matchingDates = !current || current.start === partnerPeriod?.start && current.end === partnerPeriod?.end;
  const period = !separateSources && matchingDates ? partnerPeriod : undefined;
  const sourceNote = separateSources ? "生产流量快照缺少同源推广日序列。位置排行显示当前数据库的推广归因。"
    : partnerPeriod && !matchingDates ? "推广快照的日期区间与流量快照不同。位置排行单独显示其统计日期。" : "";
  const td = new Map(data?.days.map(r => [r.date, r]));
  const pd = new Map(period ? partner?.days?.map(r => [r.date, r]) : []);
  const rows: SeriesRow[] = !start ? [] : Array.from({ length: range }, (_, index) => {
    const label = shifted(start, index), previousLabel = shifted(label, -range);
    return { label, previousLabel, day: td.get(label), current: values(td.get(label), pd.get(label)),
      previous: values(td.get(previousLabel), pd.get(previousLabel)), baselinePv: td.get(shifted(label, -1))?.pv ?? null };
  });
  const coverage = trafficPvCoverage(current, data?.days ?? []);
  const oldCoverage = trafficPvCoverage(previous, data?.days ?? []);
  const clickCoverage = period?.clickDays;
  const comparableClicks = clickCoverage === range && period?.prevClickDays === range;
  const impressionCoverage = period?.impressionDays === range;
  const ctrCurrent = impressionCoverage && (clickCoverage === undefined || clickCoverage === range)
    ? rate(period?.clicks ?? null, period?.impressions ?? null) : null;
  const comparableSamples = !current?.missing_identity && !current?.missing_session && !previous?.missing_identity && !previous?.missing_session;
  const summaries: Summaries = {
    pv: summary(current?.pv ?? null, coverage.complete && oldCoverage.complete ? previous?.pv ?? null : null,
      coverage.text + (current?.pv != null && !coverage.complete ? " · 可用日期合计" : ""), "较上期"),
    clicks: summary(clickCoverage === 0 ? null : period?.clicks ?? null, comparableClicks ? period?.prevClicks ?? null : null,
      period == null ? "推广数据不可用" : clickCoverage === undefined ? "第一方无 Cookie 计数" : `覆盖 ${clickCoverage}/${range} 天`, "较上期"),
    ctr: summary(ctrCurrent, comparableClicks && period?.prevImpressionDays === range
      ? rate(period.prevClicks ?? null, period.prevImpressions ?? null) : null,
      period == null ? "推广数据不可用" : period.impressions == null ? "曝光未采集" : `曝光覆盖 ${period.impressionDays}/${range} 天`, "较上期"),
    uv: summary(current?.uv ?? null, comparableSamples ? previous?.uv ?? null : null, "同意统计样本", "较上期"),
  };
  return { rows, summaries, sessions: current?.sessions ?? null, sourceNote };
}

export function seriesCsv(rows: SeriesRow[], hourly: boolean, capturedAt: string, source?: string) {
  const cell = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const partnerFields = ["partner_clicks", "partner_impressions", "partner_ctr_percent"];
  if (hourly) {
    const header = ["slot_start_utc", "hour_asia_shanghai", "state", "partial", "pv_eligible", ...partnerFields,
      "visitors_consented_complete_identity", "sessions_consented_visitor_scoped", "captured_at", "source"];
    return [header.join(","), ...rows.map(r => [r.start, r.label, r.state, r.partial, r.current.pv, r.current.clicks,
      r.current.impressions, r.current.ctr, r.current.uv, r.current.sessions, capturedAt, source].map(cell).join(","))].join("\n");
  }
  const header = trafficCsv([], capturedAt, source);
  return [header + "," + partnerFields.join(","), ...rows.map(r => {
    const dayRecord = r.day ? trafficCsv([r.day], capturedAt, source).slice(header.length + 1)
      : [r.label, null, "no", "缺少日期记录", ...Array(9).fill(null), "no", capturedAt, source].map(cell).join(",");
    return dayRecord + "," + [r.current.clicks, r.current.impressions, r.current.ctr].map(cell).join(",");
  })].join("\n");
}
