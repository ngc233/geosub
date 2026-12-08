import { readFile } from "node:fs/promises";
import path from "node:path";
import type { DailyOperationItem } from "./admin-daily-operations.ts";

export type GrowthShadowProvider = "bing" | "google";

export type GrowthShadowTaskSnapshot = {
  provider: GrowthShadowProvider;
  taskKey: "growth_bing_shadow" | "growth_google_shadow";
  label: string;
  latestRunStatus: string | null;
  consecutiveFailures: number;
  latestErrorMessage: string | null;
  snapshotExists: boolean;
  collectedAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  latestObservedDate?: string | null;
  dailyCount: number;
  recentMissingDates: string[];
};

export type GrowthShadowHealthEvaluation = {
  provider: GrowthShadowProvider;
  taskKey: "growth_bing_shadow" | "growth_google_shadow";
  label: string;
  severity: "ok" | "warning" | "critical";
  codes: string[];
  summary: string;
  backlogLabel: string;
};

const PROVIDER_LIMITS: Record<
  GrowthShadowProvider,
  {
    maxCollectionAgeHours: number;
    maxDataLagDays: number;
    continuityWindowDays: number;
    fileName: string;
    taskKey: "growth_bing_shadow" | "growth_google_shadow";
    label: string;
  }
> = {
  bing: {
    maxCollectionAgeHours: 30,
    maxDataLagDays: 5,
    continuityWindowDays: 14,
    fileName: "bing-shadow-latest.json",
    taskKey: "growth_bing_shadow",
    label: "Bing 增长数据快照",
  },
  google: {
    maxCollectionAgeHours: 30,
    maxDataLagDays: 6,
    continuityWindowDays: 14,
    fileName: "google-shadow-latest.json",
    taskKey: "growth_google_shadow",
    label: "Google 增长数据快照",
  },
};

function parseIsoDateMs(dateStr: string | null | undefined) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

export function findRecentMissingDates(
  dailyDates: string[],
  windowDays = 14,
  expectedRange?: { start?: string | null; end?: string | null },
): string[] {
  const unique = [...new Set(dailyDates.filter((d) => parseIsoDateMs(d) !== null))].sort();
  const rangeStartMs = parseIsoDateMs(expectedRange?.start);
  const rangeEndMs = parseIsoDateMs(expectedRange?.end);
  const firstObsMs = unique.length > 0 ? parseIsoDateMs(unique[0]) : null;
  const lastObsMs = unique.length > 0 ? parseIsoDateMs(unique[unique.length - 1]) : null;

  const endMs =
    rangeEndMs !== null && lastObsMs !== null
      ? Math.max(rangeEndMs, lastObsMs)
      : rangeEndMs ?? lastObsMs;
  const anchorStartMs =
    rangeStartMs !== null && firstObsMs !== null
      ? Math.min(rangeStartMs, firstObsMs)
      : rangeStartMs ?? firstObsMs;

  if (endMs === null || anchorStartMs === null || endMs < anchorStartMs) {
    return [];
  }

  const windowStartMs = Math.max(
    anchorStartMs,
    endMs - (Math.max(2, windowDays) - 1) * 86_400_000,
  );
  const present = new Set(unique);
  const missing: string[] = [];
  for (let ts = windowStartMs; ts <= endMs; ts += 86_400_000) {
    const iso = new Date(ts).toISOString().slice(0, 10);
    if (!present.has(iso)) missing.push(iso);
  }
  return missing;
}

export function evaluateGrowthShadowHealth(
  input: GrowthShadowTaskSnapshot,
  now = new Date(),
): GrowthShadowHealthEvaluation {
  const limits = PROVIDER_LIMITS[input.provider];
  const codes: string[] = [];
  const reasons: string[] = [];
  let severity: "ok" | "warning" | "critical" = "ok";

  const escalate = (next: "warning" | "critical") => {
    if (next === "critical" || severity === "ok") severity = next;
  };

  if (input.latestRunStatus === "failed") {
    codes.push("run_failed");
    escalate("critical");
    const streakText =
      input.consecutiveFailures >= 2
        ? `已连续失败 ${input.consecutiveFailures} 次`
        : "最近一次执行失败";
    reasons.push(
      input.latestErrorMessage
        ? `${streakText}（${input.latestErrorMessage}）`
        : streakText,
    );
  }

  // Always judge freshness from the latest actual daily observation date when provided,
  // never trusting a query-window `periodEnd` that has no actual rows.
  const effectiveLatestDate =
    input.latestObservedDate !== undefined ? input.latestObservedDate : input.periodEnd;

  if (!input.snapshotExists) {
    codes.push("snapshot_missing");
    escalate("critical");
    reasons.push("未找到最新快照文件");
  } else {
    const collectedMs = input.collectedAt ? Date.parse(input.collectedAt) : NaN;
    if (!Number.isFinite(collectedMs)) {
      codes.push("collected_at_invalid");
      escalate("critical");
      reasons.push("快照缺少有效采集时间");
    } else {
      const ageHours = (now.getTime() - collectedMs) / 3_600_000;
      if (ageHours > limits.maxCollectionAgeHours) {
        codes.push("snapshot_stale");
        escalate(ageHours > limits.maxCollectionAgeHours * 1.8 ? "critical" : "warning");
        reasons.push(`快照已超过 ${Math.floor(ageHours)} 小时未更新`);
      }
    }

    if (input.dailyCount <= 0) {
      codes.push("daily_empty");
      escalate("critical");
      reasons.push("快照每日流量记录为空");
    } else {
      const latestMs = parseIsoDateMs(effectiveLatestDate);
      if (latestMs === null) {
        codes.push("period_end_invalid");
        escalate("critical");
        reasons.push("快照缺少有效观测日期");
      } else {
        const lagDays = Math.floor((now.getTime() - latestMs) / 86_400_000);
        if (lagDays > limits.maxDataLagDays) {
          codes.push("data_lag");
          escalate("critical");
          reasons.push(
            `最近实际观测日期停留在 ${effectiveLatestDate}（滞后 ${lagDays} 天，即使任务退出码为 0 也需核查数据源）`,
          );
        }
      }

      if (input.recentMissingDates.length > 0) {
        codes.push("continuity_gap");
        escalate(input.recentMissingDates.length >= 3 ? "critical" : "warning");
        reasons.push(
          `近 ${limits.continuityWindowDays} 天存在 ${input.recentMissingDates.length} 天日期断档（如 ${input.recentMissingDates.slice(0, 3).join(", ")}）`,
        );
      }
    }
  }

  const backlogLabel = !input.snapshotExists
    ? "未检测到最新快照文件"
    : `最近观测至 ${effectiveLatestDate || "未知"}（${input.dailyCount} 天${input.recentMissingDates.length > 0 ? `，缺 ${input.recentMissingDates.length} 天` : "，连续"}）`;

  return {
    provider: input.provider,
    taskKey: input.taskKey,
    label: input.label,
    severity,
    codes,
    summary: reasons.length > 0 ? reasons.join("；") : backlogLabel,
    backlogLabel,
  };
}

export function growthShadowHealthToOperationItems(
  evaluations: GrowthShadowHealthEvaluation[],
): DailyOperationItem[] {
  return evaluations
    .filter((entry) => entry.severity !== "ok")
    .map((entry) => ({
      productId: `system:${entry.taskKey}`,
      productSlug: entry.taskKey,
      productName: entry.label,
      state: entry.severity === "critical" ? "failed" : "action",
      reason: entry.summary,
      systemSummary: entry.backlogLabel,
      actionLabel: "查看增长监控",
      actionHref: "/admin/system",
      qualityScore: 0,
      taskEffect: null,
      businessEffect: null,
      businessSummary: null,
    }));
}

export async function readGrowthShadowSnapshotFile(
  provider: GrowthShadowProvider,
  growthDir = process.env.GEOSUB_GROWTH_OUTPUT_DIR || "/var/lib/geosub/growth",
): Promise<Pick<
  GrowthShadowTaskSnapshot,
  | "snapshotExists"
  | "collectedAt"
  | "periodStart"
  | "periodEnd"
  | "latestObservedDate"
  | "dailyCount"
  | "recentMissingDates"
>> {
  const limits = PROVIDER_LIMITS[provider];
  const filePath = path.join(growthDir, limits.fileName);
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as {
      collectedAt?: string;
      periodStart?: string;
      periodEnd?: string;
      daily?: Array<{ date?: string }>;
    };
    const dailyDates = Array.isArray(parsed.daily)
      ? [...new Set(
          parsed.daily
            .map((row) => (typeof row?.date === "string" ? row.date : ""))
            .filter((d) => parseIsoDateMs(d) !== null),
        )].sort()
      : [];
    const periodStart = typeof parsed.periodStart === "string" ? parsed.periodStart : dailyDates[0] || null;
    const periodEnd = typeof parsed.periodEnd === "string" ? parsed.periodEnd : dailyDates[dailyDates.length - 1] || null;
    const latestObservedDate = dailyDates[dailyDates.length - 1] || null;
    return {
      snapshotExists: true,
      collectedAt: typeof parsed.collectedAt === "string" ? parsed.collectedAt : null,
      periodStart,
      periodEnd,
      latestObservedDate,
      dailyCount: dailyDates.length,
      recentMissingDates: findRecentMissingDates(dailyDates, limits.continuityWindowDays, {
        start: periodStart,
        end: periodEnd,
      }),
    };
  } catch {
    return {
      snapshotExists: false,
      collectedAt: null,
      periodStart: null,
      periodEnd: null,
      latestObservedDate: null,
      dailyCount: 0,
      recentMissingDates: [],
    };
  }
}
