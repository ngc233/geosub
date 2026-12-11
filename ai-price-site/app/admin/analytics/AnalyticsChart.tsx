import { useEffect, useId, useRef, useState } from "react";
import { trafficPaths } from "../../../lib/admin-traffic-model";
import { getNiceAxisScale } from "../dashboard-trend";
import { metrics, metricValue, tooltipLeft, type Metric, type SeriesRow } from "./analytics-series";

const top = 18, bottom = 202, margin = 43;
type Point = { x: number; y: number | null };

function Line({ points, color, prior, gradient }: { points: Point[]; color: string; prior?: boolean; gradient?: string }) {
  const paths = trafficPaths(points);
  const starts = points.filter((p, i) => p.y !== null && points[i - 1]?.y == null);
  const ends = points.filter((p, i) => p.y !== null && points[i + 1]?.y == null);
  return (
    <g opacity={prior ? 0.38 : 1}>
      {paths.map((path, i) => (
        <g key={i}>
          {gradient && <path d={`${path} L${ends[i].x},${bottom} L${starts[i].x},${bottom} Z`} fill={`url(#${gradient})`} />}
          <path d={path} fill="none" stroke={color} strokeWidth={prior ? 1.8 : 2.6}
            strokeLinecap="round" strokeDasharray={prior ? "4 4" : undefined} />
          {starts[i] === ends[i] && <circle cx={starts[i].x} cy={starts[i].y!} r={3} fill={color} />}
        </g>
      ))}
    </g>
  );
}

export default function AnalyticsChart({ rows, selected, compare, hourly, active, onActive }: {
  rows: SeriesRow[]; selected: Metric[]; compare: boolean; hourly: boolean;
  active: number | null; onActive: (index: number | null) => void;
}) {
  const id = useId();
  const scroll = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState(600);
  const [scrollLeft, setScrollLeft] = useState(0);
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setViewport(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const width = Math.max(260, viewport, rows.length * 7 + margin * 2);
  const plot = width - margin * 2;
  const x = (index: number) => margin + (rows.length <= 1 ? plot / 2 : index * plot / (rows.length - 1));
  const scales = selected.map(metric => {
    const maximum = Math.max(0, ...rows.flatMap(row => [row.current[metric] ?? 0, compare ? row.previous[metric] ?? 0 : 0]));
    return metric === "ctr" ? getNiceAxisScale(maximum * 100).axisMax / 100 : getNiceAxisScale(maximum).axisMax;
  });
  const y = (value: number, axis: number) => bottom - value / scales[axis] * (bottom - top);
  const point = active === null ? undefined : rows[active];
  const pointX = active === null ? 0 : x(active);
  useEffect(() => {
    const el = scroll.current;
    if (!el || active === null) return;
    if (pointX < el.scrollLeft + 16) el.scrollLeft = Math.max(0, pointX - margin);
    else if (pointX > el.scrollLeft + el.clientWidth - 16) el.scrollLeft = pointX - el.clientWidth + margin;
  }, [pointX, active]);
  const tipWidth = Math.max(0, Math.min(212, viewport - 8));
  const tipX = pointX - scrollLeft;
  const tickCount = Math.min(rows.length, Math.max(3, Math.floor(width / 82)));
  const ticks = Array.from({ length: tickCount }, (_, i) => Math.round(i * (rows.length - 1) / Math.max(1, tickCount - 1)));
  const hasSeries = rows.some(r => selected.some(k => r.current[k] !== null || (compare && r.previous[k] !== null)));
  function reading(row: SeriesRow, metric: Metric, side: "current" | "previous") {
    if (side === "current" && row.state === "future") return "未到点";
    if (row[side][metric] === null && (metric === "ctr" && row[side].impressions === null || metric !== "uv" && side === "current" && row.state === "uncollected")) return "未采集";
    return metricValue(metric, row[side][metric]);
  }
  return (
    <div className="relative mx-2 mb-2 mt-2 sm:mx-4">
      <div ref={scroll} className="admin-scrollbar overflow-x-auto rounded-md focus-visible:outline-2 focus-visible:outline-admin-accent"
        role="slider" aria-label="趋势节点" aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={Math.max(0, rows.length - 1)}
        aria-valuenow={active ?? 0} aria-valuetext={point ? [point.label, ...selected.map(k => metrics[k].label + " " + reading(point, k, "current"))].join("，") : rows[0]?.label}
        tabIndex={rows.length ? 0 : -1}
        onFocus={() => { if (rows.length) onActive(active ?? 0); }} onBlur={() => onActive(null)}
        onKeyDown={event => {
          const index = active ?? 0;
          const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: rows.length - 1 }[event.key];
          if (next !== undefined && rows.length) { event.preventDefault(); onActive(Math.max(0, Math.min(rows.length - 1, next))); }
          if (event.key === "Escape") onActive(null);
        }}
        onScroll={e => setScrollLeft(e.currentTarget.scrollLeft)}
        onPointerLeave={e => { if (e.pointerType !== "touch") onActive(null); }}>
        <svg width={width} height={238} viewBox={`0 0 ${width} 238`} className="block max-w-none select-none" aria-hidden="true"
          onPointerMove={e => {
            if (e.pointerType === "touch" || !rows.length) return;
            const ratio = (e.clientX - e.currentTarget.getBoundingClientRect().left - margin) / plot;
            onActive(Math.round(Math.max(0, Math.min(1, ratio)) * (rows.length - 1)));
          }}
          onClick={e => {
            if (!rows.length) return;
            const ratio = (e.clientX - e.currentTarget.getBoundingClientRect().left - margin) / plot;
            onActive(Math.round(Math.max(0, Math.min(1, ratio)) * (rows.length - 1)));
          }}>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">
            <stop offset="0%" stopColor={`var(--admin-chart-${metrics[selected[0]].color})`} stopOpacity=".18" />
            <stop offset="100%" stopColor={`var(--admin-chart-${metrics[selected[0]].color})`} stopOpacity=".01" />
          </linearGradient></defs>
          {[0, 1, 2, 3, 4].map(tick => (
            <g key={tick}>
              <line x1={margin} x2={width - margin} y1={bottom - (bottom - top) * tick / 4} y2={bottom - (bottom - top) * tick / 4}
                stroke="var(--admin-border)" strokeDasharray={tick === 0 ? undefined : "2 4"} />
              {selected.map((metric, axis) => {
                const value = scales[axis] * tick / 4;
                const text = metric === "ctr" ? `${Number(value.toFixed(2))}%`
                  : Intl.NumberFormat("zh-CN", { notation: "compact" }).format(value);
                return <text key={metric} x={axis === 0 ? margin - 7 : width - margin + 7} y={bottom - (bottom - top) * tick / 4 + 4}
                  fontSize={10} textAnchor={axis === 0 ? "end" : "start"} fill={`var(--admin-chart-${metrics[metric].color})`}>{text}</text>;
              })}
            </g>
          ))}
          {ticks.map(i => <text key={i} x={x(i)} y={226} textAnchor="middle" fill="var(--admin-text-muted)" fontSize={11}>
            {hourly ? rows[i].label : rows[i].label.slice(5)}</text>)}
          {(compare ? ["previous", "current"] as const : ["current"] as const).map(side => selected.map((metric, axis) => {
            const points = rows.map((r, i) => ({ x: x(i), y: r[side][metric] === null ? null : y(r[side][metric], axis) }));
            return <Line key={side + metric} points={points} prior={side === "previous"}
              gradient={side === "current" && selected.length === 1 ? id : undefined} color={`var(--admin-chart-${metrics[metric].color})`} />;
          }))}
          {point && <g>
            <line x1={pointX} x2={pointX} y1={top} y2={bottom} stroke="var(--admin-text-muted)" strokeDasharray="3 4" />
            {selected.map((k, axis) => point.current[k] !== null && <circle key={k} cx={pointX} cy={y(point.current[k], axis)} r={4.5}
              fill={`var(--admin-chart-${metrics[k].color})`} stroke="var(--admin-surface)" strokeWidth={2} />)}
          </g>}
        </svg>
      </div>
      {!hasSeries && <p className="pointer-events-none absolute inset-x-10 top-24 text-center text-xs text-admin-text-muted">
        {hourly ? "小时粒度自新版本上线起累计" : "所选指标在此期间暂无趋势数据"}
      </p>}
      {point && <div role="tooltip" className="pointer-events-none absolute top-3 z-10 rounded-lg border border-admin-border bg-admin-surface px-3 py-2.5 text-xs tabular-nums text-admin-text shadow-admin-card"
        style={{ width: tipWidth, left: tooltipLeft(tipX, tipX / viewport, viewport, tipWidth) }}>
        <p className="font-semibold">{point.label} · {hourly ? "北京时间" : "UTC"}</p>
        <div className="mt-2 grid grid-cols-[1fr_auto_auto] gap-x-2 gap-y-1.5">
          <span /><span className="text-right text-admin-text-muted">本期</span><span className="text-right text-admin-text-muted">{compare && (hourly ? "昨日" : "上期")}</span>
          {selected.map(k => <div key={k} className="contents">
            <span style={{ color: `var(--admin-chart-${metrics[k].color})` }}>{metrics[k].label}</span>
            <b className="text-right">{reading(point, k, "current")}</b><span className="text-right">{compare && reading(point, k, "previous")}</span>
          </div>)}
        </div>
        {hourly && (point.partial || (compare && point.previousPartial)) && <p className="mt-2 text-admin-text-muted">
          {point.partial ? "本时段为部分小时" : "昨日对应时段为部分小时"}，该时段不计入无 Cookie 环比。
        </p>}
        {compare && !hourly && <p className="mt-2 text-admin-text-muted">上期对应日 {point.previousLabel}</p>}
      </div>}
    </div>
  );
}
