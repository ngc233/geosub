import {
  isValidPartnerClickPlacement,
  type PartnerClickPlacement,
} from "./partner-click-tracking.ts";
import type { PartnerTrackingDiagnosticsSnapshot } from "./partner-tracking-core.ts";

export interface PartnerPlacementSummary {
  placement: PartnerClickPlacement;
  clicks: number;
  impressions: number | null;
  firstPurchases?: number;
}

export interface PartnerPageSummary {
  pagePath: string;
  clicks: number;
  impressions: number | null;
}

export interface PartnerRangeSummary {
  range: number;
  start: string;
  end: string;
  clicks: number;
  impressions: number | null;
  impressionDays: number;
  consentedClicks: number;
  placements: PartnerPlacementSummary[];
  topPages: PartnerPageSummary[];
}

export interface PartnerAnalyticsSnapshot {
  version: 1;
  capturedAt: string;
  timezone: "UTC";
  source?: string;
  ranges: PartnerRangeSummary[];
  diagnostics?: PartnerTrackingDiagnosticsSnapshot;
  orderReportStatus?: "available" | "unconfigured" | "unavailable";
}

function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isNullableNonNegativeSafeInt(value: unknown): value is number | null {
  return value === null || isNonNegativeSafeInt(value);
}

export function validatePartnerAnalyticsSnapshot(
  value: unknown,
): PartnerAnalyticsSnapshot {
  const data = value as PartnerAnalyticsSnapshot;
  if (
    !data ||
    data.version !== 1 ||
    data.timezone !== "UTC" ||
    !Number.isFinite(Date.parse(data.capturedAt)) ||
    !Array.isArray(data.ranges)
  ) {
    throw new Error("合作推广统计快照格式错误");
  }

  for (const row of data.ranges) {
    if (
      !row ||
      !isNonNegativeSafeInt(row.range) ||
      typeof row.start !== "string" ||
      typeof row.end !== "string" ||
      !isNonNegativeSafeInt(row.clicks) ||
      !isNullableNonNegativeSafeInt(row.impressions) ||
      !isNonNegativeSafeInt(row.impressionDays) ||
      !isNonNegativeSafeInt(row.consentedClicks) ||
      !Array.isArray(row.placements) ||
      !Array.isArray(row.topPages)
    ) {
      throw new Error("合作推广统计周期数据无效");
    }

    for (const item of row.placements) {
      if (
        !item ||
        !isValidPartnerClickPlacement(item.placement) ||
        !isNonNegativeSafeInt(item.clicks) ||
        !isNullableNonNegativeSafeInt(item.impressions)
      ) {
        throw new Error("合作推广位置数据无效");
      }
    }

    for (const page of row.topPages) {
      if (
        !page ||
        typeof page.pagePath !== "string" ||
        !isNonNegativeSafeInt(page.clicks) ||
        !isNullableNonNegativeSafeInt(page.impressions)
      ) {
        throw new Error("合作推广页面数据无效");
      }
    }
  }

  return data;
}

/**
 * Formats CTR strictly:
 * - When impressions have not been collected (null), returns "未采集" (never "0%").
 * - When impressions are 0, returns "—" (undefined ratio).
 * - Otherwise returns percentage to 1 decimal place.
 */
export function formatPartnerCtr(
  clicks: number,
  impressions: number | null,
): string {
  if (impressions === null) return "未采集";
  if (impressions <= 0) return "—";
  return `${((clicks / impressions) * 100).toFixed(1)}%`;
}

/**
 * Formats consented sample clicks / cookieless clicks ratio as an observation reference only.
 */
export function formatPartnerSampleRatio(
  consentedClicks: number,
  cookielessClicks: number,
): string {
  if (cookielessClicks <= 0) return "—";
  return `${((consentedClicks / cookielessClicks) * 100).toFixed(1)}%`;
}
