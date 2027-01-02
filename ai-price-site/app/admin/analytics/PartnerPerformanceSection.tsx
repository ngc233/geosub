"use client";

import AdminAlert from "@/components/admin/AdminAlert";
import { AdminCard } from "@/components/admin/AdminCard";
import { formatTrafficCount } from "../../../lib/admin-traffic-model";
import {
  formatPartnerCtr,
  formatPartnerSampleRatio,
  type PartnerAnalyticsSnapshot,
} from "../../../lib/admin-partner-model";
import {
  PARTNER_CLICK_PLACEMENTS,
  type PartnerClickPlacement,
} from "../../../lib/partner-click-tracking";

const SHORT_PLACEMENT_LABELS: Record<PartnerClickPlacement, string> = {
  pricing_card_banner: "价格页横幅",
  product_overview_banner: "产品总览页横幅",
  ip_check_verdict: "IP 检测结论区",
  ip_check_bottom: "IP 检测底部",
  ip_guide_card: "防封指南推荐卡",
};

const SPONSOR_REPORT_LINKS = [
  ["近 7 天中文 MD", "/admin/analytics/sponsor-report?days=7&locale=zh&format=md"],
  ["近 7 天英文 MD", "/admin/analytics/sponsor-report?days=7&locale=en&format=md"],
  ["近 7 天 CSV", "/admin/analytics/sponsor-report?days=7&locale=all&format=csv"],
  ["近 30 天 CSV", "/admin/analytics/sponsor-report?days=30&locale=all&format=csv"],
] as const;

type PartnerProps = { data: PartnerAnalyticsSnapshot | null; range: number };

export default function PartnerPerformanceSection({ data, range }: PartnerProps) {
  const current = data?.ranges.find((item) => item.range === range);
  const placements = current?.placements.toSorted((a, b) => b.clicks - a.clicks) ?? [];
  const completeExposures = current?.impressionDays === range;
  const collected = current?.clickDays !== 0;

  return (
    <section className="min-w-0" aria-labelledby="partner-performance-heading" data-partner-performance-section>
      <AdminCard>
        <h2 id="partner-performance-heading" className="text-sm font-semibold text-admin-text">推广位置与来源页面</h2>
        {current && data ? (
          <>
            <p className="mt-1 text-xs leading-5 text-admin-text-muted">
              {range === 1 ? `位置归因按 UTC 自然日统计 · ${current.start}` : `${current.start} 至 ${current.end} · UTC`}
            </p>
            <p className="mt-0.5 text-xs leading-5 text-admin-text-muted">
              {data.source ?? "推广统计快照"} · 截至 {new Date(data.capturedAt).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })} 北京时间
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-right text-xs tabular-nums">
                <caption className="sr-only">按点击数排序的推广位置</caption>
                <thead className="border-y border-admin-border bg-admin-surface-subtle text-admin-text-muted">
                  <tr>
                    <th scope="col" className="px-2 py-2 text-left font-medium">推广位置</th>
                    <th scope="col" className="px-2 py-2 font-medium">曝光</th>
                    <th scope="col" className="px-2 py-2 font-medium">点击</th>
                    <th scope="col" className="px-2 py-2 font-medium">CTR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-admin-border text-admin-text-body">
                  {placements.map((item) => {
                    const impressions = completeExposures ? item.impressions : null;
                    const highlighted = impressions !== null && impressions > 0 && item.clicks / impressions >= 0.05;
                    return (
                      <tr key={item.placement} data-partner-placement-row={item.placement} className="hover:bg-admin-row-hover">
                        <th scope="row" className="px-2 py-2.5 text-left font-medium text-admin-text">{SHORT_PLACEMENT_LABELS[item.placement]}</th>
                        <td className="px-2 py-2.5">{item.impressions === null ? "未采集" : formatTrafficCount(item.impressions)}</td>
                        <td className="px-2 py-2.5">{collected ? formatTrafficCount(item.clicks) : "未采集"}</td>
                        <td className="whitespace-nowrap px-2 py-2.5">
                          <span className={highlighted ? "rounded-full bg-admin-success-soft px-2 py-0.5 font-medium text-admin-success" : undefined}>
                            {!completeExposures && current.impressionDays > 0 ? "覆盖不足" : formatPartnerCtr(item.clicks, impressions)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4 border-t border-admin-border pt-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-xs font-semibold text-admin-text">点击来源页面 Top 10</h3>
                <span className="text-xs text-admin-text-muted">点击数</span>
              </div>
              {current.topPages.length > 0 ? (
                <ol className="mt-2 space-y-1.5">
                  {current.topPages.map((page) => (
                    <li key={page.pagePath} className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="min-w-0 break-all font-mono text-admin-text-secondary">{page.pagePath}</span>
                      <span className="shrink-0 tabular-nums text-admin-text">{formatTrafficCount(page.clicks)}</span>
                    </li>
                  ))}
                </ol>
              ) : <p className="mt-2 text-xs text-admin-text-muted">当前周期暂无来源页面记录。</p>}
            </div>
          </>
        ) : (
          <div className="mt-3">
            <AdminAlert variant="warning" title="推广统计暂时无法读取">请重新读取统计数据。</AdminAlert>
          </div>
        )}
        <div className="mt-4 border-t border-admin-border pt-4">
          <h3 className="text-xs font-semibold text-admin-text">赞助商周报导出</h3>
          <p className="mt-1 text-xs text-admin-text-muted">按完整 UTC 自然日统计，价格页与版位分别汇总。中文和英文指页面语言。</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SPONSOR_REPORT_LINKS.map(([label, href]) => (
              <a key={href} href={href} download
                className="rounded-md border border-admin-border px-2.5 py-1 text-xs font-medium text-admin-text hover:bg-admin-row-hover">
                {label}
              </a>
            ))}
          </div>
        </div>
      </AdminCard>
    </section>
  );
}

export function PartnerDiagnostics({ data, range }: PartnerProps) {
  const current = data?.ranges.find((item) => item.range === range);
  const diagnostics = data?.diagnostics;

  return (
    <details className="min-w-0 rounded-admin-card border border-admin-border bg-admin-surface text-xs text-admin-text-secondary">
      <summary className="cursor-pointer rounded-admin-card px-5 py-4 font-medium text-admin-text focus-visible:outline-2 focus-visible:outline-admin-accent">
        推广统计口径与运行诊断
      </summary>
      <div className="space-y-3 border-t border-admin-border px-5 py-4 leading-5">
        <p>推广总量来自无 Cookie 的 global 聚合，位置与页面分别统计。曝光计入条件为可见面积 ≥50% 且持续 ≥1 秒。支付订单待合作侧接入 utm_content 归因。</p>
        {current && (
          <p>
            UTC 区间 {current.start} 至 {current.end}，曝光覆盖 {current.impressionDays}/{range} 天
            （累计 {current.impressions === null ? "未采集" : formatTrafficCount(current.impressions)}）。
            授权分析样本点击 <span data-partner-diagnostic="consented-clicks">{formatTrafficCount(current.consentedClicks)}</span>，
            相当于无 Cookie 点击的 {formatPartnerSampleRatio(current.consentedClicks, current.clicks)}。两者独立计数，该比值仅作观察。
          </p>
        )}
        {diagnostics ? (
          <>
            <p>
              当前进程累计限流 <span data-partner-diagnostic="rate-limited">{formatTrafficCount(diagnostics.clicks.rateLimitedTotal + diagnostics.impressions.rateLimitedTotal)}</span>
              （点击 {formatTrafficCount(diagnostics.clicks.rateLimitedTotal)}，曝光 {formatTrafficCount(diagnostics.impressions.rateLimitedTotal)}），
              写入失败 <span data-partner-diagnostic="write-failed">{formatTrafficCount(diagnostics.clicks.writeFailedTotal + diagnostics.impressions.writeFailedTotal)}</span>
              （点击 {formatTrafficCount(diagnostics.clicks.writeFailedTotal)}，曝光 {formatTrafficCount(diagnostics.impressions.writeFailedTotal)}）。进程重启后重新计数。
            </p>
            <div className="overflow-x-auto">
              <table className="w-full max-w-xl border-collapse text-right tabular-nums">
                <caption className="sr-only">按推广位置统计的进程异常</caption>
                <thead className="border-b border-admin-border text-admin-text-muted">
                  <tr>
                    <th scope="col" className="py-2 text-left font-medium">推广位置</th>
                    <th scope="col" className="px-2 font-medium">限流（点击 / 曝光）</th>
                    <th scope="col" className="px-2 font-medium">失败（点击 / 曝光）</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-admin-border">
                  {PARTNER_CLICK_PLACEMENTS.map((placement) => {
                    const click = diagnostics.clicks.byPlacement[placement];
                    const impression = diagnostics.impressions.byPlacement[placement];
                    return (
                      <tr key={placement}>
                        <th scope="row" className="py-1.5 text-left font-normal">{SHORT_PLACEMENT_LABELS[placement]}</th>
                        <td className="px-2">{formatTrafficCount(click?.rateLimited)} / {formatTrafficCount(impression?.rateLimited)}</td>
                        <td className="px-2">{formatTrafficCount(click?.writeFailed)} / {formatTrafficCount(impression?.writeFailed)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : <p>进程诊断暂时无法读取。</p>}
      </div>
    </details>
  );
}
