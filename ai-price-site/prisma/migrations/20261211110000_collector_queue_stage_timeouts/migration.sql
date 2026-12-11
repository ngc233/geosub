-- Queue residence, worker start and collection execution have separate clocks.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION reconcile_stale_collector_runs(
  p_admin_start_timeout_minutes INTEGER DEFAULT 3,
  p_worker_timeout_minutes INTEGER DEFAULT 20,
  p_max_recovery_attempts INTEGER DEFAULT 3
)
RETURNS TABLE (
  stale_runs_failed INTEGER,
  jobs_requeued INTEGER,
  jobs_quarantined INTEGER
)
LANGUAGE sql
AS $$
  WITH stale_runs AS (
    UPDATE collector_job_runs run
    SET
      status = 'failed',
      finished_at = NOW(),
      duration_ms = LEAST(2147483647, GREATEST(0, EXTRACT(EPOCH FROM (NOW() - run.started_at)) * 1000))::int,
      error_message = COALESCE(
        run.error_message,
        CASE
          WHEN run.raw_payload ->> 'state' IN ('queued_from_admin', 'worker_claimed')
            THEN format('Collector process did not start reporting within %s minutes.', p_admin_start_timeout_minutes)
          ELSE format('Collector process did not finish within %s minutes.', p_worker_timeout_minutes)
        END
      ),
      raw_payload = COALESCE(run.raw_payload, '{}'::jsonb) || jsonb_build_object(
        'state', 'stale_running_marked_failed',
        'recovered_at', NOW(),
        'timeout_minutes', CASE
          WHEN run.raw_payload ->> 'state' IN ('queued_from_admin', 'worker_claimed')
            THEN p_admin_start_timeout_minutes
          ELSE p_worker_timeout_minutes
        END
      )
    WHERE run.status = 'running'
      AND CASE
        WHEN run.raw_payload ->> 'state' = 'queued_from_admin'
          THEN COALESCE(run.raw_payload ->> 'dispatch_mode', 'spawn') <> 'queue'
            AND run.started_at < NOW() - make_interval(mins => p_admin_start_timeout_minutes)
        WHEN run.raw_payload ->> 'state' = 'worker_claimed'
          THEN COALESCE(CASE WHEN pg_input_is_valid(run.raw_payload ->> 'worker_claimed_at', 'timestamptz')
            THEN (run.raw_payload ->> 'worker_claimed_at')::timestamptz END, run.started_at)
            < NOW() - make_interval(mins => p_admin_start_timeout_minutes)
        ELSE COALESCE(CASE WHEN pg_input_is_valid(run.raw_payload ->> 'runner_started_at', 'timestamptz')
          THEN (run.raw_payload ->> 'runner_started_at')::timestamptz END, run.started_at)
          < NOW() - make_interval(mins => p_worker_timeout_minutes)
      END
    RETURNING run.job_id
  ), stale_job_failures AS (
    SELECT job_id, COUNT(*)::int AS failure_count
    FROM stale_runs
    GROUP BY job_id
  ), job_updates AS (
    SELECT
      job.id AS job_id,
      failures.failure_count,
      COALESCE((job.job_config ->> 'recovery_failure_count')::integer, 0) + failures.failure_count AS recovery_count,
      CASE
        WHEN COALESCE(job.job_config ->> 'collector_kind', 'unknown') NOT IN (
          'app_store', 'google_play', 'pricing_page', 'official_site'
        ) THEN TRUE
        WHEN job.job_config ->> 'collector_kind' = 'app_store'
          AND NULLIF(BTRIM(job.job_config ->> 'app_store_id'), '') IS NULL THEN TRUE
        WHEN job.job_config ->> 'collector_kind' = 'google_play'
          AND NULLIF(BTRIM(job.job_config ->> 'google_play_package'), '') IS NULL THEN TRUE
        ELSE FALSE
      END AS invalid_config
    FROM stale_job_failures failures
    JOIN collector_jobs job ON job.id = failures.job_id
    WHERE job.status <> 'archived'
  ), updated_jobs AS (
    UPDATE collector_jobs job
    SET
      status = CASE
        WHEN update_row.invalid_config OR update_row.recovery_count > p_max_recovery_attempts THEN 'failed'
        ELSE 'active'
      END,
      next_run_at = CASE
        WHEN update_row.invalid_config OR update_row.recovery_count > p_max_recovery_attempts THEN NULL
        ELSE NOW() + CASE LEAST(update_row.recovery_count, p_max_recovery_attempts)
          WHEN 1 THEN INTERVAL '15 minutes'
          WHEN 2 THEN INTERVAL '1 hour'
          ELSE INTERVAL '4 hours'
        END
      END,
      error_count = job.error_count + update_row.failure_count,
      last_error = 'Collector execution timed out and was recovered automatically.',
      job_config = COALESCE(job.job_config, '{}'::jsonb) || jsonb_build_object(
        'operational_state', CASE
          WHEN update_row.invalid_config THEN 'permanent_failure'
          WHEN update_row.recovery_count > p_max_recovery_attempts THEN 'retry_exhausted'
          ELSE 'recovery_retry_scheduled'
        END,
        'operational_note', CASE
          WHEN update_row.invalid_config THEN 'Collector configuration is incomplete or unsupported.'
          WHEN update_row.recovery_count > p_max_recovery_attempts THEN 'Automatic recovery attempts were exhausted.'
          ELSE 'A stale collector run was closed and scheduled for retry.'
        END,
        'recovery_failure_count', update_row.recovery_count,
        'last_recovered_at', NOW()
      ),
      updated_at = NOW()
    FROM job_updates update_row
    WHERE job.id = update_row.job_id
    RETURNING job.status
  )
  SELECT
    (SELECT COUNT(*)::int FROM stale_runs),
    COUNT(*) FILTER (WHERE status = 'active')::int,
    COUNT(*) FILTER (WHERE status = 'failed')::int
  FROM updated_jobs;
$$;

COMMIT;
