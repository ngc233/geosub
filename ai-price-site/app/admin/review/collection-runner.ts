import "server-only";

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { appStoreJobSql } from "../../../lib/admin-product-scope";
import { adminPrisma as prisma } from "../../../lib/prisma";
import { invalidatePublicPricingFromRoute } from "../../../lib/public-pricing-cache-actions";
import { requestSuccessfulCollectorRevalidation } from "../../../lib/internal-collector-revalidation";
import {
  type CollectionRunResult,
  type CollectionRunStatus,
} from "./collection-status";
import type { BatchCollectionResult } from "../pipeline/batch-collection";
import { getCollectionRevalidationPaths } from "./collection-revalidation";

const MANUAL_COLLECTION_COOLDOWN_SECONDS = 120;
const MANUAL_COLLECTION_FRESH_HOURS = 12;
const COLLECTOR_START_TIMEOUT_MINUTES = 3;
const COLLECTOR_RUN_TIMEOUT_MINUTES = 20;
const BATCH_IMMEDIATE_START_LIMIT = 1;

export type CollectorDispatchMode = "spawn" | "queue";

export function getCollectorDispatchMode(
  env: NodeJS.ProcessEnv = process.env,
): CollectorDispatchMode {
  return env.GEOSUB_COLLECTOR_DISPATCH_MODE?.trim().toLowerCase() === "queue"
    ? "queue"
    : "spawn";
}

type StartedCollectorProcess = {
  pid: number | null;
  backendRoot: string;
  runnerPath: string;
  command: string;
};

function resolveBackendRoot() {
  const candidates = [
    process.env.GEOSUB_BACKEND_ROOT,
    process.env.GEOSUB_BACKEND_DIR,
    path.resolve(process.cwd(), "geosub-backend"),
    path.resolve(process.cwd(), "..", "geosub-backend"),
    path.resolve(process.cwd(), "..", "..", "geosub-backend"),
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    const scriptRunnerPath = path.join(candidate, "scripts", "run-collector-jobs.ps1");
    const linuxRunnerPath = path.join(candidate, "deploy", "linux-arm64", "run-collector-jobs.sh");

    if (existsSync(scriptRunnerPath) || existsSync(linuxRunnerPath)) {
      return candidate;
    }
  }

  throw new Error("Collector backend directory was not found. Set GEOSUB_BACKEND_ROOT or GEOSUB_BACKEND_DIR.");
}

async function getProductCollectionReadiness(productSlug: string) {
  const rows = await prisma.$queryRaw<
    Array<{
      product_id: string | null;
      app_store_job_count: number;
    }>
  >`
    SELECT
      product.id::text AS product_id,
      COUNT(job.id) FILTER (WHERE ${appStoreJobSql()})::int AS app_store_job_count
    FROM products product
    LEFT JOIN collector_jobs job
      ON job.product_id = product.id
      AND job.status <> 'archived'
    LEFT JOIN price_sources source ON source.id = job.source_id
    WHERE product.slug = ${productSlug}
    GROUP BY product.id
    LIMIT 1
  `;

  return rows[0] ?? null;
}

async function markCollectorRunProcessExit(
  runId: string | null | undefined,
  status: "spawn_failed" | "process_failed",
  message: string,
) {
  if (!runId) {
    return;
  }

  const failurePhase = status === "spawn_failed" ? "spawn" : "collector";

  try {
    await prisma.$queryRaw`
      UPDATE collector_job_runs
      SET
        status = 'failed',
        finished_at = COALESCE(finished_at, NOW()),
        duration_ms = GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(finished_at, NOW()) - started_at)) * 1000)::int,
        error_message = COALESCE(error_message, ${message}),
        raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object(
          'state', ${status}::text,
          'failure_phase', ${failurePhase}::text,
          'error_code', ${status}::text
        )
      WHERE id = ${runId}::uuid
        AND status = 'running'
    `;
  } catch {
    // The scheduled runner and collection-status endpoint provide reconciliation fallbacks.
  }
}

async function markCollectorRunSpawned(runId: string | null, started: StartedCollectorProcess) {
  if (!runId) {
    return;
  }

  try {
    await prisma.$queryRaw`
      UPDATE collector_job_runs
      SET raw_payload = COALESCE(raw_payload, '{}'::jsonb) || jsonb_build_object(
        'state', 'spawned',
        'pid', ${started.pid}::integer,
        'backend_root', ${started.backendRoot}::text,
        'runner_path', ${started.runnerPath}::text,
        'command', ${started.command}::text
      )
      WHERE id = ${runId}::uuid
        AND status = 'running' AND raw_payload ->> 'state' = 'queued_from_admin'
    `;
  } catch {
    // This metadata is diagnostic only; the collector can still finish normally.
  }
}

export async function reconcileStaleCollectorRuns(jobId?: string | null) {
  void jobId;
  await prisma.$queryRaw`
    SELECT *
    FROM reconcile_stale_collector_runs(
      ${COLLECTOR_START_TIMEOUT_MINUTES},
      ${COLLECTOR_RUN_TIMEOUT_MINUTES},
      3
    )
  `;
}

export function startCollectorJobInBackground(
  jobId: string,
  runId?: string | null,
): StartedCollectorProcess {
  const backendRoot = resolveBackendRoot();
  const scriptRunnerPath = path.join(backendRoot, "scripts", "run-collector-jobs.ps1");
  const linuxRunnerPath = path.join(backendRoot, "deploy", "linux-arm64", "run-collector-jobs.sh");
  const useLinuxRunner = process.platform !== "win32" && existsSync(linuxRunnerPath);
  const runnerPath = useLinuxRunner ? linuxRunnerPath : scriptRunnerPath;

  if (!existsSync(runnerPath)) {
    throw new Error(`Collector runner was not found at ${runnerPath}.`);
  }

  const command = useLinuxRunner ? "bash" : process.platform === "win32" ? "powershell.exe" : "pwsh";
  const args = useLinuxRunner
    ? [linuxRunnerPath, "-JobId", jobId, "-Force", ...(runId ? ["-RunId", runId] : [])]
    : [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptRunnerPath,
        "-JobId",
        jobId,
        "-Force",
        "-Limit",
        "1",
        ...(runId ? ["-RunId", runId] : []),
      ];
  const child = spawn(
    command,
    args,
    {
      cwd: backendRoot,
      detached: true,
      env: useLinuxRunner
        ? {
            ...process.env,
            GEOSUB_BACKEND_DIR: backendRoot,
            GEOSUB_COLLECTOR_JOB_LIMIT: "1",
          }
        : process.env,
      stdio: "ignore",
      windowsHide: true,
    }
  );

  child.once("error", (error) => {
    void markCollectorRunProcessExit(runId, "spawn_failed", error.message);
  });
  child.once("exit", (code, signal) => {
    if (code === 0 && !signal) {
      void requestSuccessfulCollectorRevalidation(jobId).catch((error) => {
        console.error(
          `Collector cache invalidation failed after successful job ${jobId}.`,
          error,
        );
      });
    } else {
      const message = signal
        ? `Collector process exited${code === null ? "" : ` with code ${code}`} and signal ${signal}.`
        : `Collector process exited with code ${code}.`;
      void markCollectorRunProcessExit(runId, "process_failed", message);
    }
  });
  child.unref();
  if (!child.pid) throw new Error("Collector process did not start.");

  return {
    pid: child.pid ?? null,
    backendRoot,
    runnerPath,
    command,
  };
}

type DispatchResult =
  | { state: "queued" | "existing"; runId: string }
  | { state: "cooldown" }
  | { state: "scheduled" };

async function getRunState(db: Prisma.TransactionClient, jobId: string) {
  const [state] = await db.$queryRaw<Array<{ in_cooldown: boolean; running_id: string | null }>>`
    SELECT
      EXISTS (
        SELECT 1 FROM collector_job_runs
        WHERE job_id = ${jobId}::uuid AND
          (started_at > NOW() - make_interval(secs => ${MANUAL_COLLECTION_COOLDOWN_SECONDS}::int)
           OR (status = 'succeeded' AND finished_at > NOW() - make_interval(secs => ${MANUAL_COLLECTION_COOLDOWN_SECONDS}::int)))
      ) AS in_cooldown,
      (SELECT id::text FROM collector_job_runs WHERE job_id = ${jobId}::uuid AND status = 'running') AS running_id
  `;
  return state;
}

async function createRunningCollectorRun(jobId: string, dispatchMode: CollectorDispatchMode, scheduleOnly: boolean): Promise<DispatchResult> {
  const current = await getRunState(prisma, jobId);
  if (current.in_cooldown) return { state: "cooldown" };
  if (current.running_id) await reconcileStaleCollectorRuns(jobId);

  return prisma.$transaction(async (tx): Promise<DispatchResult> => {
    const [job] = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id::text FROM collector_jobs WHERE id = ${jobId}::uuid AND status <> 'archived' FOR UPDATE
    `;
    if (!job) throw new Error("Collector job is unavailable.");

    // Use a fresh statement snapshot after obtaining the job lock so simultaneous admin requests see each other.
    const state = await getRunState(tx, jobId);
    if (state.in_cooldown) return { state: "cooldown" };
    if (state.running_id) return { state: "existing", runId: state.running_id };

    let result: DispatchResult = { state: "scheduled" };
    if (!scheduleOnly) {
      const [run] = await tx.$queryRaw<Array<{ run_id: string }>>`
        INSERT INTO collector_job_runs (job_id, product_id, source_id, status, collector_kind, started_at, raw_payload)
        SELECT job.id, job.product_id, job.source_id, 'running',
          COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown'), NOW(),
          jsonb_build_object('state', 'queued_from_admin', 'dispatch_mode', ${dispatchMode}::text)
        FROM collector_jobs job LEFT JOIN price_sources source ON source.id = job.source_id
        WHERE job.id = ${jobId}::uuid
        ON CONFLICT (job_id) WHERE status = 'running' DO NOTHING
        RETURNING id::text AS run_id
      `;
      if (!run?.run_id) {
        const winner = await getRunState(tx, jobId);
        if (winner.running_id) return { state: "existing", runId: winner.running_id };
        throw new Error("Collector run was not created.");
      }
      result = { state: "queued", runId: run.run_id };
    }

    const updated = await tx.$executeRaw`
      UPDATE collector_jobs SET status = 'active', next_run_at = NOW(), last_error = NULL,
        priority = GREATEST(priority, 100), updated_at = NOW()
      WHERE id = ${jobId}::uuid
    `;
    if (updated !== 1) throw new Error("Collector job was not scheduled.");
    return result;
  });
}

async function dispatchCollectorJob(jobId: string, dispatchMode: CollectorDispatchMode, scheduleOnly = false) {
  const result = await createRunningCollectorRun(jobId, dispatchMode, scheduleOnly);
  if (result.state === "queued" && dispatchMode === "spawn") {
    try {
      const started = startCollectorJobInBackground(jobId, result.runId);
      await markCollectorRunSpawned(result.runId, started);
    } catch (error) {
      await markCollectorRunProcessExit(
        result.runId, "spawn_failed", error instanceof Error ? error.message : "Failed to start collector process.",
      );
      throw error;
    }
  }
  return result;
}

export function startCollectorJobRunInBackground(jobId: string) {
  return dispatchCollectorJob(jobId, getCollectorDispatchMode());
}

async function getRankedAppStoreJobs(scope: Prisma.Sql) {
  return prisma.$queryRaw<Array<{ job_id: string }>>`
    WITH ranked_jobs AS (
      SELECT job.id, product.slug, ROW_NUMBER() OVER (
        PARTITION BY job.product_id
        ORDER BY job.priority DESC, (COALESCE(job.job_config ->> 'app_store_id', '') <> '') DESC,
          job.updated_at DESC, job.created_at DESC, job.id
      ) AS product_rank
      FROM collector_jobs job
      JOIN products product ON product.id = job.product_id
      LEFT JOIN price_sources source ON source.id = job.source_id
      WHERE ${appStoreJobSql()} AND job.status <> 'archived' AND ${scope}
    )
    SELECT ranked.id::text AS job_id FROM ranked_jobs ranked
    WHERE ranked.product_rank = 1 ORDER BY ranked.slug
  `;
}

export async function queueBatchAppStoreCollections(productSlugs: string[]): Promise<BatchCollectionResult> {
  const uniqueSlugs = [...new Set(productSlugs.map((slug) => slug.trim().toLowerCase()).filter(Boolean))];
  const candidates = uniqueSlugs.length
    ? await getRankedAppStoreJobs(Prisma.sql`product.slug IN (${Prisma.join(uniqueSlugs)})`) : [];
  const mode = getCollectorDispatchMode();
  let queuedCount = 0, startedCount = 0, protectedCount = 0, failedToStartCount = 0;

  for (const { job_id } of candidates) {
    try {
      const scheduleOnly = mode === "spawn" && startedCount >= BATCH_IMMEDIATE_START_LIMIT;
      const result = await dispatchCollectorJob(job_id, mode, scheduleOnly);
      if (result.state === "queued" || result.state === "scheduled") {
        queuedCount++;
        if (result.state === "queued" && mode === "spawn") startedCount++;
      } else {
        protectedCount++;
      }
    } catch {
      failedToStartCount++;
    }
  }
  if (queuedCount > 0) invalidatePublicPricingFromRoute(null);
  if (uniqueSlugs.length > 0) {
    for (const pathname of getCollectionRevalidationPaths()) revalidatePath(pathname);
  }

  return {
    requestedCount: uniqueSlugs.length, queuedCount, startedCount, protectedCount,
    skippedCount: uniqueSlugs.length - candidates.length + protectedCount, failedToStartCount,
  };
}

export async function queueAndRunAppStoreCollection(productSlug: string): Promise<CollectionRunResult> {
  if (productSlug) {
    const readiness = await getProductCollectionReadiness(productSlug);
    if (!readiness) return { queuedCount: 0, runStatus: "not_found" };
    if (readiness.app_store_job_count <= 0) return { queuedCount: 0, runStatus: "not_configured" };
  }

  const scope = productSlug ? Prisma.sql`product.slug = ${productSlug}` : Prisma.sql`
    (EXISTS (
       SELECT 1 FROM price_observations po WHERE po.status = 'pending' AND po.billing_platform = 'ios'
         AND po.product_id = product.id
     ) OR NOT EXISTS (
       SELECT 1 FROM price_observations po WHERE po.status = 'pending' AND po.billing_platform = 'ios'
     ))
     AND NOT EXISTS (
       SELECT 1 FROM collector_job_runs run WHERE run.job_id = job.id AND run.status = 'succeeded'
         AND run.started_at > NOW() - make_interval(hours => ${MANUAL_COLLECTION_FRESH_HOURS}::int)
     )`;
  const candidates = await getRankedAppStoreJobs(scope);
  const runIds: string[] = [];
  let failed = false;
  for (const { job_id } of candidates) {
    try {
      const result = await startCollectorJobRunInBackground(job_id);
      if (result.state === "queued" || result.state === "existing") runIds.push(result.runId);
    } catch {
      failed = true;
    }
  }

  let runStatus: CollectionRunStatus;
  if (runIds.length > 0) {
    runStatus = "queued";
    invalidatePublicPricingFromRoute(productSlug || null);
  } else if (failed) {
    runStatus = "failed";
  } else if (candidates.length > 0) {
    runStatus = "cooldown";
  } else {
    runStatus = productSlug ? "not_configured" : "none";
  }
  for (const pathname of getCollectionRevalidationPaths(productSlug)) revalidatePath(pathname);
  return { queuedCount: runIds.length, runStatus, runIds };
}
