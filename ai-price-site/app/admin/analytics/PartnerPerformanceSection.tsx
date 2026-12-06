"use client";

import { AdminCard } from "@/components/admin/AdminCard";
import AdminAlert from "@/components/admin/AdminAlert";
import { formatTrafficCount } from "../../../lib/admin-traffic-model";
import {
  formatPartnerCtr,
  formatPartnerSampleRatio,
  type PartnerAnalyticsSnapshot,
} from "../../../lib/admin-partner-model";
import {
  PARTNER_CLICK_PLACEMENT_LABELS,
  type PartnerClickPlacement,
} from "../../../lib/partner-click-tracking";

const SHORT_PLACEMENT_LABELS: Record<PartnerClickPlacement, string> = {
  pricing_card_banner: "价格页横幅",
  ip_check_verdict: "IP 检测结论区",
  ip_check_bottom: "IP 检测底部",
  ip_guide_card: "防封指南推荐卡",
};

export default function PartnerPerformanceSection({
  data,
  range,
}: {
  data: PartnerAnalyticsSnapshot | null;
  range: number;
}) {
  const current = data?.ranges.find((item) => item.range === range) ?? null;
  const diagnostics = data?.diagnostics;
  const ordersAvailable = data?.orderReportStatus === "available";
  const totalRateLimited = diagnostics
    ? diagnostics.clicks.rateLimitedTotal +
      diagnostics.impressions.rateLimitedTotal
    : null;
  const totalWriteFailed = diagnostics
    ? diagnostics.clicks.writeFailedTotal +
      diagnostics.impressions.writeFailedTotal
    : null;

  return (
    <section
      aria-labelledby="partner-performance-heading"
      className="space-y-4"
      data-partner-performance-section
    >
      <AdminCard>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-admin-border pb-4">
          <div>
            <h2
              id="partner-performance-heading"
              className="text-base font-semibold text-admin-text"
            >
              合作推广效果
            </h2>
            <p className="mt-1 text-xs leading-5 text-admin-text-muted">
              曝光和点击取自 GeoSub 的无 Cookie 聚合计数（
              <code className="font-mono text-[11px]">
                cookieless_partner_clicks_v1
              </code>{" "}
              /{" "}
              <code className="font-mono text-[11px]">
                cookieless_partner_impressions_v1
              </code>
              ）。首购取自泡泡银河已记录广告位的订单。
            </p>
          </div>
          <div className="text-right text-xs tabular-nums text-admin-text-muted">
            <div>
              {current
                ? `统计区间：${current.start} — ${current.end}（UTC 自然日）`
                : "统计区间不可用"}
            </div>
            {data?.capturedAt ? (
              <div className="mt-0.5 text-[11px] text-admin-text-faint">
                更新时间：
                {new Date(data.capturedAt).toLocaleString("zh-CN", {
                  timeZone: "Asia/Shanghai",
                  hour12: false,
                })}{" "}
                北京时间（非日界线）
              </div>
            ) : null}
          </div>
        </div>

        {!data || !current ? (
          <div className="mt-4">
            <AdminAlert variant="warning" title="合作推广聚合数据暂时无法读取">
              当前未显示零值或演示数据；请检查数据库连接后重新读取。
            </AdminAlert>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-admin-control border border-admin-border bg-admin-surface-subtle p-4">
                <div className="text-xs font-medium text-admin-text-muted">
                  推广曝光
                </div>
                <div
                  className="mt-1.5 text-2xl font-semibold tabular-nums text-admin-text"
                  data-partner-kpi="impressions"
                >
                  {current.impressions === null
                    ? "未采集"
                    : formatTrafficCount(current.impressions)}
                </div>
                <div className="mt-1 text-[11px] text-admin-text-faint">
                  {current.impressions === null
                    ? "该周期尚无可见曝光记录"
                    : `有效曝光覆盖 ${current.impressionDays} 天 · 可见 ≥50% 且 ≥1s`}
                </div>
              </div>

              <div className="rounded-admin-control border border-admin-border bg-admin-surface-subtle p-4">
                <div className="text-xs font-medium text-admin-text-muted">
                  推广点击（主计数）
                </div>
                <div
                  className="mt-1.5 text-2xl font-semibold tabular-nums text-admin-text"
                  data-partner-kpi="clicks"
                >
                  {formatTrafficCount(current.clicks)}
                </div>
                <div className="mt-1 text-[11px] text-admin-text-faint">
                  仅取 global/global 聚合维度
                </div>
              </div>

              <div className="rounded-admin-control border border-admin-border bg-admin-surface-subtle p-4">
                <div className="text-xs font-medium text-admin-text-muted">
                  点击率 CTR
                </div>
                <div
                  className="mt-1.5 text-2xl font-semibold tabular-nums text-admin-text"
                  data-partner-kpi="ctr"
                >
                  {formatPartnerCtr(current.clicks, current.impressions)}
                </div>
                <div className="mt-1 text-[11px] text-admin-text-faint">
                  {current.impressions === null
                    ? "曝光未采集时不显示 0%"
                    : "无 Cookie 点击 ÷ 无 Cookie 曝光"}
                </div>
              </div>

              <div className="rounded-admin-control border border-admin-border bg-admin-surface-subtle p-4">
                <div className="text-xs font-medium text-admin-text-muted">
                  归因首购
                </div>
                <div
                  className="mt-1.5 text-2xl font-semibold tabular-nums text-admin-text"
                  data-partner-kpi="orders"
                >
                  {ordersAvailable ? formatTrafficCount(current.placements.reduce(
                    (sum, item) => sum + (item.firstPurchases ?? 0), 0,
                  )) : "—"}
                </div>
                <div className="mt-1 text-[11px] text-admin-text-faint">
                  {ordersAvailable ? "含余额支付。后续退款保留首次付款归属。"
                    : data.orderReportStatus === "unconfigured" ? "尚未配置商城报表连接" : "暂时无法读取商城首购数据"}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-admin-control border border-admin-border">
              <table className="min-w-full divide-y divide-admin-border text-xs tabular-nums">
                <thead className="bg-admin-surface-subtle">
                  <tr className="text-right text-admin-text-muted">
                    <th className="px-4 py-2.5 text-left font-medium">
                      推广位置
                    </th>
                    <th className="px-3 py-2.5 font-medium">曝光</th>
                    <th className="px-3 py-2.5 font-medium">点击</th>
                    <th className="px-3 py-2.5 font-medium">CTR</th>
                    <th className="px-4 py-2.5 font-medium">首购</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-admin-border text-right text-admin-text-body">
                  {current.placements.map((item) => (
                    <tr
                      key={item.placement}
                      className="hover:bg-admin-row-hover"
                      data-partner-placement-row={item.placement}
                    >
                      <td className="px-4 py-2.5 text-left">
                        <div className="font-medium text-admin-text">
                          {SHORT_PLACEMENT_LABELS[item.placement]}
                        </div>
                        <div className="font-mono text-[11px] text-admin-text-faint">
                          {item.placement}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {item.impressions === null
                          ? "未采集"
                          : formatTrafficCount(item.impressions)}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-admin-text">
                        {formatTrafficCount(item.clicks)}
                      </td>
                      <td className="px-3 py-2.5">
                        {formatPartnerCtr(item.clicks, item.impressions)}
                      </td>
                      <td className="px-4 py-2.5 text-admin-text-muted">
                        {ordersAvailable && item.firstPurchases !== undefined ? formatTrafficCount(item.firstPurchases) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-admin-control border border-admin-border px-4 py-3 text-xs">
                <div className="text-admin-text-muted">授权分析样本点击</div>
                <div
                  className="mt-1 flex items-baseline gap-2"
                  data-partner-diagnostic="consented-clicks"
                >
                  <span className="text-base font-semibold tabular-nums text-admin-text">
                    {formatTrafficCount(current.consentedClicks)}
                  </span>
                  <span className="text-[11px] tabular-nums text-admin-text-faint">
                    与聚合比值{" "}
                    {formatPartnerSampleRatio(
                      current.consentedClicks,
                      current.clicks,
                    )}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-4 text-admin-text-faint">
                  仅作行为分析样本参考，不代表用户授权率，不与主计数相加。
                </p>
              </div>

              <div className="rounded-admin-control border border-admin-border px-4 py-3 text-xs">
                <div className="text-admin-text-muted">
                  限流拒绝请求（当前进程）
                </div>
                <div
                  className="mt-1 text-base font-semibold tabular-nums text-admin-text"
                  data-partner-diagnostic="rate-limited"
                >
                  {formatTrafficCount(totalRateLimited)}
                </div>
                <p className="mt-1 text-[11px] leading-4 text-admin-text-faint">
                  {diagnostics
                    ? `点击 ${formatTrafficCount(diagnostics.clicks.rateLimitedTotal)} · 曝光 ${formatTrafficCount(diagnostics.impressions.rateLimitedTotal)}（进程重启清零）`
                    : "进程运行期观测不可用"}
                </p>
              </div>

              <div className="rounded-admin-control border border-admin-border px-4 py-3 text-xs">
                <div className="text-admin-text-muted">
                  统计写入失败（当前进程）
                </div>
                <div
                  className="mt-1 text-base font-semibold tabular-nums text-admin-text"
                  data-partner-diagnostic="write-failed"
                >
                  {formatTrafficCount(totalWriteFailed)}
                </div>
                <p className="mt-1 text-[11px] leading-4 text-admin-text-faint">
                  {diagnostics
                    ? `点击 ${formatTrafficCount(diagnostics.clicks.writeFailedTotal)} · 曝光 ${formatTrafficCount(diagnostics.impressions.writeFailedTotal)}（进程重启清零）`
                    : "进程运行期观测不可用"}
                </p>
              </div>
            </div>

            <details className="rounded-admin-control border border-admin-border">
              <summary className="cursor-pointer px-4 py-3 text-xs font-medium text-admin-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-admin-accent">
                查看来源页面排行（Top 10 · 仅取 page 维度）与位置诊断明细
              </summary>
              <div className="space-y-4 border-t border-admin-border px-4 py-3">
                {current.topPages.length === 0 ? (
                  <p className="text-xs text-admin-text-muted">
                    当前周期暂无页面维度推广记录。
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-admin-border text-xs tabular-nums">
                      <thead>
                        <tr className="text-right text-admin-text-muted">
                          <th className="py-2 pr-4 text-left font-medium">
                            页面路径
                          </th>
                          <th className="px-3 py-2 font-medium">曝光</th>
                          <th className="px-3 py-2 font-medium">点击</th>
                          <th className="pl-3 py-2 font-medium">CTR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-admin-border text-right text-admin-text-body">
                        {current.topPages.map((page) => (
                          <tr key={page.pagePath}>
                            <td className="py-2 pr-4 text-left font-mono">
                              {page.pagePath}
                            </td>
                            <td className="px-3 py-2">
                              {page.impressions === null
                                ? "未采集"
                                : formatTrafficCount(page.impressions)}
                            </td>
                            <td className="px-3 py-2 font-medium text-admin-text">
                              {formatTrafficCount(page.clicks)}
                            </td>
                            <td className="pl-3 py-2">
                              {formatPartnerCtr(page.clicks, page.impressions)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {diagnostics ? (
                  <div className="border-t border-admin-border pt-3">
                    <div className="mb-2 text-xs font-medium text-admin-text">
                      按位置运行期异常计数（点击 / 曝光）
                    </div>
                    <div className="grid gap-2 text-xs sm:grid-cols-2">
                      {(
                        Object.keys(
                          PARTNER_CLICK_PLACEMENT_LABELS,
                        ) as PartnerClickPlacement[]
                      ).map((placement) => {
                        const c = diagnostics.clicks.byPlacement[placement];
                        const im =
                          diagnostics.impressions.byPlacement[placement];
                        return (
                          <div
                            key={placement}
                            className="flex items-center justify-between gap-2 rounded-admin-control bg-admin-surface-subtle px-3 py-2"
                          >
                            <span className="text-admin-text-secondary">
                              {SHORT_PLACEMENT_LABELS[placement]}
                            </span>
                            <span className="tabular-nums text-admin-text-muted">
                              限流 {c.rateLimited}/{im.rateLimited} · 失败{" "}
                              {c.writeFailed}/{im.writeFailed}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </details>
          </div>
        )}
      </AdminCard>
    </section>
  );
}
