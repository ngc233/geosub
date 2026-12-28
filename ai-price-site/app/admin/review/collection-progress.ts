import type { CollectorRunHistoryRow } from "./types";
import { collectorStartupPhase, isCollectorReviewFailure, kimiCollectionAssessment } from "../collector-jobs/execution-status.ts";

export type CollectionProgressTone = "info" | "success" | "warning" | "danger" | "neutral";

export type CollectionProgressState = {
  visible: boolean;
  active: boolean;
  tone: CollectionProgressTone;
  label: string;
  detail: string;
  progress: null;
  elapsedLabel: string | null;
  runStatus: string | null;
  runId: string | null;
};

type BuildCollectionProgressStateOptions = {
  rows: CollectorRunHistoryRow[];
  collectionRun: string | null;
  collectionScope: string | null;
  collectionRunId?: string | null;
};

function formatElapsed(seconds: number | null) {
  if (seconds === null || seconds === undefined) return null;

  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;

  if (minutes <= 0) return `${rest} 秒`;
  return `${minutes} 分 ${String(rest).padStart(2, "0")} 秒`;
}

function scopeText(collectionScope: string | null) {
  return collectionScope ? ` ${collectionScope}` : "";
}

function pickProgressRun(rows: CollectorRunHistoryRow[], collectionRun: string | null, runId?:string|null, scope?:string|null) {
  const scoped=scope ? rows.filter(row=>row.product_slug===scope) : rows;
  if(runId)return scoped.find(row=>row.id===runId) ?? null;
  // A queued request without an ID cannot be attributed to an old completed run.
  return scoped.find(row=>row.status==="running") ?? null;
}

export function buildCollectionProgressState({
  rows,
  collectionRun,
  collectionScope,
  collectionRunId,
}: BuildCollectionProgressStateOptions): CollectionProgressState {
  const run = pickProgressRun(rows, collectionRun, collectionRunId, collectionScope);

  if (!run && collectionRun !== "queued") {
    return {
      visible: false,
      active: false,
      tone: "neutral",
      label: "",
      detail: "",
      progress: null,
      elapsedLabel: null,
      runStatus: null,
      runId: null,
    };
  }

  if (!run) {
    return {
      visible: true,
      active: true,
      tone: "info",
      label: `已提交${scopeText(collectionScope)} 采集请求`,
      detail: "暂未读到本次运行记录；不会把历史成功记录当成本次结果。本区块会继续查询。",
      progress: null,
      elapsedLabel: null,
      runStatus: "queued",
      runId: null,
    };
  }

  const elapsedLabel = formatElapsed(run.status === "running" ? run.run_age_seconds : run.duration_ms == null ? null : Math.max(0,Math.round(run.duration_ms / 1000)));
  const started = Boolean(run.process_id) || run.runner_state === "spawned" || run.runner_state === "started";
  const outputCount =
    Number(run.observed_count || 0) +
    Number(run.pending_observation_count || 0) +
    Number(run.approved_observation_count || 0) +
    Number(run.published_price_count || 0);

  if (run.status === "running") {
    if (started) {
      return {
        visible: true,
        active: true,
        tone: "info",
        label: "脚本已启动，正在采集价格",
        detail: run.process_id
          ? `后台进程 ${run.process_id} 正在运行；完成后会写回成功、失败和输出摘要。`
          : "后台脚本已接管这一轮任务；完成后会写回结果。",
        progress: null,
        elapsedLabel,
        runStatus: run.status,
        runId: run.id,
      };
    }

    const startup = collectorStartupPhase(run.runner_state, run.dispatch_mode);
    const awaitingReview = run.runner_state === "collected_waiting_review";
    return {
      visible: true,
      active: true,
      tone: "info",
      label: startup?.label ?? (awaitingReview ? "采集完成，等待自动审核" : "等待脚本写回"),
      detail: startup?.detail ?? (awaitingReview ? "采集结果已写回，正在等待本轮自动审核。" : "运行记录已创建，等待脚本写回结果。"),
      progress: null,
      elapsedLabel,
      runStatus: run.status,
      runId: run.id,
    };
  }

  const review = kimiCollectionAssessment(run);
  if (review) {
    return {
      visible: true, active: false,
      tone: review.variant === "review" ? "warning" : review.variant === "danger" ? "danger" : "neutral",
      label: review.label, detail: review.reason,
      progress: null, elapsedLabel, runStatus: run.status, runId: run.id,
    };
  }

  if (run.status === "succeeded") {
    return {
      visible: true,
      active: false,
      tone: "success",
      label: "采集完成",
      detail:
        outputCount > 0
          ? "本轮已经写回采集结果；稳定价格会进入正式库，异常会留在审核中心。"
          : "本轮完成但没有归因到新增价格，可能是无变更或采集器跳过。",
      progress: null,
      elapsedLabel,
      runStatus: run.status,
      runId: run.id,
    };
  }

  if (run.status === "failed") {
    return {
      visible: true,
      active: false,
      tone: "danger",
      label: isCollectorReviewFailure(run) ? "采集成功，审核失败" : "采集失败",
      detail: isCollectorReviewFailure(run)
        ? "已有采集证据，自动审核未完成；修复审核错误后复用证据重试。"
        : run.error_message || "本轮采集没有成功完成，请查看下方运行记录和输出摘要。",
      progress: null,
      elapsedLabel,
      runStatus: run.status,
      runId: run.id,
    };
  }

  if (run.status === "skipped") {
    return {
      visible: true,
      active: false,
      tone: "neutral",
      label: "本轮跳过",
      detail: run.output_excerpt || "脚本判断本轮无需采集或该来源暂不支持。",
      progress: null,
      elapsedLabel,
      runStatus: run.status,
      runId: run.id,
    };
  }

  return {
    visible: true,
    active: false,
    tone: "warning",
    label: "采集状态待确认",
    detail: "运行记录已经出现，但状态不在常见集合里；请查看下方明细。",
    progress: null,
    elapsedLabel,
    runStatus: run.status,
    runId: run.id,
  };
}
