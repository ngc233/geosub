"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, RefreshCw } from "lucide-react";
import AdminAlert from "@/components/admin/AdminAlert";
import { adminButtonClassName } from "@/components/admin/AdminButton";
import AdminSegmentedControl from "@/components/admin/AdminSegmentedControl";
import {
  formatTrafficCount as fmt, trafficPvCoverage, trafficPvExclusions, trafficPvReason, type TrafficSnapshot,
} from "../../../lib/admin-traffic-model";
import type { PartnerAnalyticsSnapshot } from "../../../lib/admin-partner-model";
import PartnerPerformanceSection, { PartnerDiagnostics } from "./PartnerPerformanceSection";
import AnalyticsChart from "./AnalyticsChart";
import { analyticsSeries, metricDelta, metricKeys, metrics, metricValue, seriesCsv, toggleMetric, type Metric } from "./analytics-series";

const card = "min-w-0 overflow-hidden rounded-admin-card border border-admin-border bg-admin-surface shadow-admin-card";

function Delta({ metric, current, previous, fallback = "—" }: {
  metric: Metric; current: number | null; previous: number | null; fallback?: string;
}) {
  const delta = metricDelta(metric, current, previous);
  if (!delta) return <span className="text-xs text-admin-text-muted">{fallback}</span>;
  const color = delta.direction === "up" ? "bg-admin-success-soft text-admin-success"
    : delta.direction === "down" ? "bg-admin-danger-soft text-admin-danger" : "bg-admin-surface-subtle text-admin-text-muted";
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${color}`}>{delta.text}</span>;
}

export default function TrafficDashboard({ data, partnerData = null }: {
  data: TrafficSnapshot | null; partnerData?: PartnerAnalyticsSnapshot | null;
}) {
  const [range, setRange] = useState(data?.hours?.length ? 1 : 7);
  const [selected, setSelected] = useState<Metric[]>(["pv", "clicks"]);
  const [active, setActive] = useState<number | null>(null);
  const [compare, setCompare] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const router = useRouter();
  const hourly = range === 1;
  const { rows, summaries, sessions, sourceNote } = useMemo(
    () => analyticsSeries(data, partnerData, range), [data, partnerData, range],
  );
  const current = data?.totals.find(t => t.range === range && t.side === 0);
  const capture = data?.capturedAt ?? partnerData?.capturedAt;
  const pvCoverage = trafficPvCoverage(current, data?.days ?? []);
  const tableRows = rows.map((row, index) => ({ row, index }))
    .filter(({ row }) => !hourly || showAll || row.state === "collected").reverse();
  const maxPv = Math.max(1, ...rows.map(row => row.current.pv ?? 0));
  const button = adminButtonClassName({ variant: "secondary", size: "sm" });
  function download() {
    if (!capture) return;
    const csv = seriesCsv(rows, hourly, capture, data?.source ?? partnerData?.source);
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = hourly ? `geosub-traffic-hourly-${new Date(Date.parse(capture) + 28800000).toISOString().slice(0, 10)}.csv`
      : `geosub-traffic-${rows[0].label}-${rows.at(-1)?.label}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AdminSegmentedControl ariaLabel="流量日期范围" size="sm" value={String(range)}
          onChange={v => { setRange(Number(v)); setActive(null); setShowAll(false); }}
          items={[
            { value: "1", label: "今天 · 按小时", shortLabel: "今天 · 小时" },
            { value: "7", label: "近 7 天" }, { value: "30", label: "近 30 天" }, { value: "90", label: "近 90 天" },
          ]} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={refreshing} aria-busy={refreshing} onClick={() => startRefresh(() => router.refresh())}>
            <RefreshCw size={14} aria-hidden />{refreshing ? "正在读取…" : "重新读取"}
          </button>
          <button type="button" className={button} disabled={!rows.length || !capture} onClick={download}>
            <Download size={14} aria-hidden />导出 CSV
          </button>
        </div>
      </div>
      {!data && <AdminAlert variant="warning" title="流量数据暂时无法读取">可重新读取流量快照。</AdminAlert>}
      <section aria-label="流量与合作推广趋势" className={card}>
        <div role="group" aria-label="选择一至两个趋势指标" className="grid grid-cols-2 gap-px border-b border-admin-border bg-admin-border lg:grid-cols-4">
          {metricKeys.map(key => {
            const chosen = selected.includes(key), stat = summaries[key];
            const color = `var(--admin-chart-${metrics[key].color})`;
            const rateMissing = key === "ctr" && stat.value === null && stat.note.includes("未采集");
            return <button key={key} type="button" data-traffic-metric={key} aria-pressed={chosen}
              onClick={() => setSelected(currentSelection => toggleMetric(currentSelection, key))}
              className="relative flex min-w-0 flex-col items-start border-t-[3px] bg-admin-surface px-3 py-3 text-left focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-admin-accent sm:px-5 sm:py-4"
              style={{ borderTopColor: chosen ? color : "transparent" }}>
              {chosen && <span className="pointer-events-none absolute inset-0" style={{ background: `var(--admin-chart-${metrics[key].color}-soft)` }} />}
              <span className="relative flex w-full items-center gap-2 text-xs font-semibold text-admin-text-secondary">
                <span aria-hidden className="grid h-4 w-4 shrink-0 place-items-center rounded-sm border"
                  style={{ borderColor: chosen ? color : "var(--admin-border-strong)", background: chosen ? color : undefined }}>
                  {chosen && <Check size={12} strokeWidth={3} className="text-admin-surface" />}
                </span>{metrics[key].label}
              </span>
              <strong className="relative mt-2 block break-all text-2xl font-semibold tracking-tight tabular-nums text-admin-text sm:text-3xl">
                {rateMissing ? "未采集" : metricValue(key, stat.value)}
              </strong>
              <span className="relative mt-1 text-xs text-admin-text-muted">{stat.note}{key === "uv" && ` · 会话 ${fmt(sessions)}`}</span>
              <span className="relative mt-2 block" title={stat.baseline}>
                <Delta metric={key} current={stat.compareValue} previous={stat.previous}
                  fallback={hourly && stat.baseline === "小时基线累计中" ? stat.baseline : "暂无可比基线"} />
              </span>
              {hourly && stat.previous !== null && stat.compareValue !== null && <span className="relative mt-1 text-[11px] text-admin-text-muted">{stat.baseline}</span>}
            </button>;
          })}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 text-xs text-admin-text-secondary sm:px-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {selected.map((k, i) => <span key={k} className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full" style={{ backgroundColor: `var(--admin-chart-${metrics[k].color})` }} />
              {metrics[k].label} · {i === 0 ? "左轴" : "右轴"}
            </span>)}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={compare} onChange={e => setCompare(e.target.checked)} className="h-4 w-4 accent-[var(--admin-chart-blue)]" />
            对比{hourly ? "昨日" : "上期"}（虚线）
          </label>
        </div>
        {sourceNote && <p className="mx-4 mt-2 text-xs leading-5 text-admin-text-muted sm:mx-5">{sourceNote}</p>}
        <AnalyticsChart rows={rows} selected={selected} compare={compare} hourly={hourly} active={active} onActive={setActive} />
        <div className="flex flex-wrap justify-between gap-2 border-t border-admin-border px-4 py-2.5 text-xs leading-5 text-admin-text-muted sm:px-5">
          <span>{hourly ? "北京时间 · 00:00–23:00 · 环比取两天均有数据的完整小时" :
            rows.length ? `${rows[0].label} 至 ${rows.at(-1)!.label} · UTC 完整自然日` : "UTC 完整自然日"}</span>
          {capture && <span>{data?.source ?? partnerData?.source} · 截至 {new Date(capture).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })} 北京时间</span>}
        </div>
      </section>

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section className={card} aria-label="流量明细">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-border px-4 py-3 sm:px-5">
            <h2 className="text-sm font-semibold text-admin-text">{hourly ? "分时段明细（北京时间）" : "每日明细（UTC）"}</h2>
            {hourly && rows.length > 0 && <button type="button" className="rounded-md px-2 py-1 text-xs font-medium text-admin-chart-blue hover:bg-admin-chart-blue-soft focus-visible:outline-2"
              aria-expanded={showAll} onClick={() => setShowAll(v => !v)}>{showAll ? "仅看已采集" : "展开全部 24 小时"}</button>}
          </div>
          <div className="admin-scrollbar max-h-[36rem] overflow-auto">
            <table className="w-full whitespace-nowrap text-right text-xs tabular-nums text-admin-text">
              <thead className="sticky top-0 z-10 bg-admin-surface-subtle text-admin-text-secondary">
                <tr>{[hourly ? "时段" : "日期", "浏览量 PV", hourly ? "较昨日同刻" : "较前一日", "推广点击", ...(hourly ? ["推广曝光", "点击率 CTR"] : ["样本访客 UV"])].map((col, i) =>
                  <th key={col} scope="col" className={`px-3 py-2.5 font-medium ${i === 0 ? "text-left" : ""}`}>{col}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-admin-border" onPointerLeave={() => setActive(null)}>
                {tableRows.map(({ row, index }) => {
                  const state = row.state === "future" ? "未到点" : row.state === "uncollected" ? "未采集" : row.partial ? "部分时段" : "";
                  return <tr key={row.label} className={active === index ? "bg-admin-row-hover" : ""}
                    onPointerEnter={() => setActive(index)} onClick={() => setActive(index)}>
                    <th scope="row" className="px-3 py-2.5 text-left font-medium">
                      {row.label}{state && <span className="ml-1 text-admin-text-muted">{state}</span>}
                    </th>
                    <td className="px-3"><div className="relative isolate inline-flex min-w-14 justify-end px-1 py-1" title={row.day && row.current.pv === null ? trafficPvReason(row.day) : undefined}>
                      {row.current.pv !== null && <span aria-hidden className="absolute inset-y-0 right-0 -z-10 rounded-sm bg-admin-chart-blue-soft"
                        style={{ width: `${row.current.pv / maxPv * 100}%` }} />}
                      {fmt(row.current.pv)}
                    </div></td>
                    <td className="px-3"><Delta metric="pv" current={row.current.pv} previous={row.baselinePv} /></td>
                    <td className="px-3">{fmt(row.current.clicks)}</td>
                    {hourly && <td className="px-3">{row.current.impressions === null && row.state !== "future" ? "未采集" : fmt(row.current.impressions)}</td>}
                    <td className="px-3">{hourly ? row.current.impressions === null && row.state !== "future" ? "未采集" : metricValue("ctr", row.current.ctr) : fmt(row.current.uv)}</td>
                  </tr>;
                })}
              </tbody>
            </table>
            {!tableRows.length && <p className="px-4 py-6 text-sm text-admin-text-muted">{hourly ? "小时粒度自新版本上线起累计。" : "当前周期暂无明细。"}</p>}
          </div>
        </section>
        <PartnerPerformanceSection data={partnerData} range={range} />
      </div>

      <details className={card}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-admin-text focus-visible:outline-2">统计口径与数据完整性</summary>
        <div className="space-y-2 border-t border-admin-border px-4 py-3 text-xs leading-6 text-admin-text-secondary">
          <p>浏览量使用第一方无 Cookie 计数，排除已标记的内部、自动化和未知访问。推广点击与曝光使用各自的无 Cookie 计数。CTR 按同一采集区间的总点击除以总曝光计算。</p>
          <p>访客与会话仅计入同意统计且标识完整的公开页面访问，排除测试事件。周期内按访客标识、访客与会话标识组合分别去重。每小时或每日的样本人数可能重复。</p>
          {hourly ? <p>小时粒度自新版本上线起累计。时段内的已知值计入今日读数。环比排除进行中的小时、采集上线的首个不完整小时，以及任一侧缺数的时段。</p> :
            <p>浏览量{pvCoverage.text}。{pvCoverage.reason} {trafficPvExclusions(current)}。同意样本浏览 {fmt(current?.consented_views)}，标识完整的样本 PV {fmt(current?.sample_views)}，缺少标识 {fmt(current?.missing_identity)}。</p>}
          <p>“—”表示数据不可用或比率无定义，0 表示实际零计数。导出 CSV 包含对应时区、覆盖状态与单项读数。</p>
          {data?.source?.includes("快照") && <p>重新读取会刷新本地快照文件。</p>}
        </div>
      </details>
      <PartnerDiagnostics data={partnerData} range={range} />
    </div>
  );
}
