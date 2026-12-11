import "server-only";

import { Prisma } from "@prisma/client";

// 066_collector_queue_stage_timeouts uses the same phase clocks for recovery.
export const workerClaimedAtSql = Prisma.sql`CASE
  WHEN pg_input_is_valid(run.raw_payload ->> 'worker_claimed_at', 'timestamptz')
    THEN (run.raw_payload ->> 'worker_claimed_at')::timestamptz END`;

export const queuedCollectorRunSql = Prisma.sql`(
  run.raw_payload ->> 'state' = 'queued_from_admin'
  AND run.raw_payload ->> 'dispatch_mode' = 'queue'
)`;

export const staleCollectorRunSql = Prisma.sql`CASE
  WHEN run.raw_payload ->> 'state' = 'queued_from_admin'
    THEN COALESCE(run.raw_payload ->> 'dispatch_mode', 'spawn') <> 'queue'
      AND run.started_at < NOW() - INTERVAL '3 minutes'
  WHEN run.raw_payload ->> 'state' = 'worker_claimed'
    THEN COALESCE(${workerClaimedAtSql}, run.started_at) < NOW() - INTERVAL '3 minutes'
  ELSE COALESCE(CASE WHEN pg_input_is_valid(run.raw_payload ->> 'runner_started_at', 'timestamptz')
    THEN (run.raw_payload ->> 'runner_started_at')::timestamptz END, run.started_at)
    < NOW() - INTERVAL '20 minutes'
END`;
