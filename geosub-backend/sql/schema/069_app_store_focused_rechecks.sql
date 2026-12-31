-- A product job is a transport for multiple independent published prices.
-- Historical runs without an exact sample link deliberately earn no credit.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE VIEW app_store_focused_recheck_counts AS
WITH RECURSIVE samples AS (
  SELECT price.id AS region_price_id, run.id AS run_id, MAX(obs.observed_at) AS checked_at
  FROM region_prices price
  JOIN countries country ON country.id = price.country_id
  JOIN price_observations obs
    ON obs.product_id = price.product_id
   AND obs.plan_id = price.plan_id
   AND obs.country_id = price.country_id
   AND obs.billing_platform = price.billing_platform
   AND obs.price_type = price.price_type
   AND obs.source_id = price.primary_source_id
  JOIN price_sources source ON source.id = obs.source_id
  JOIN collector_jobs job ON job.product_id = price.product_id
  JOIN collector_job_runs run
    ON run.job_id = job.id AND run.product_id = price.product_id
   AND obs.raw_payload ->> 'focused_run_id' = run.id::TEXT
  WHERE price.status = 'published' AND price.billing_platform = 'ios' AND price.price_usd IS NOT NULL
    AND (price.last_checked_at IS NULL OR price.last_checked_at < NOW() - INTERVAL '14 days')
    AND job.schedule = 'stale_refresh' AND job.status <> 'archived'
    AND run.collector_kind = 'app_store' AND run.status = 'succeeded'
    AND run.raw_payload @> '{"schedule":"stale_refresh","collector_status":"succeeded",
      "auto_review_status":"succeeded","collection_outcome":"complete","transient_failures":0,"dry_run":0}'
    AND NOT (run.raw_payload ? 'review_only_retry')
    AND run.raw_payload -> 'requested_country_codes' @> jsonb_build_array(UPPER(country.code))
    AND source.type = 'app_store' AND source.source_level = 'A' AND obs.source_level = 'A'
    AND NOT obs.anomaly_flag AND obs.status IN ('pending', 'approved') AND obs.confidence_score >= 80
    AND obs.raw_price > 0 AND obs.currency = price.currency AND obs.converted_usd >= 1
    AND COALESCE(obs.raw_payload #>> '{raw_snapshot,fromCache}', 'false') = 'false'
    -- The price must already exist and be stale when the request begins.
    AND price.created_at <= run.started_at
    AND (price.last_checked_at IS NULL OR price.last_checked_at < run.started_at - INTERVAL '14 days')
    AND obs.created_at BETWEEN run.started_at AND run.finished_at
    AND obs.observed_at BETWEEN run.started_at AND run.finished_at
    AND run.finished_at <= NOW()
    -- Exclude reused captures, including those taken after an admin run
    -- was queued but before its collector actually started. Compare JSON
    -- numbers directly so malformed historical fields never raise a cast.
    AND jsonb_typeof(run.raw_payload -> 'focused_started_ms') = 'number'
    AND jsonb_typeof(run.raw_payload -> 'focused_finished_ms') = 'number'
    AND to_jsonb(FLOOR(EXTRACT(EPOCH FROM obs.observed_at) * 1000))
        BETWEEN run.raw_payload -> 'focused_started_ms' AND run.raw_payload -> 'focused_finished_ms'
  GROUP BY price.id, run.id
), ordered AS (
  SELECT region_price_id, checked_at,
    ROW_NUMBER() OVER (PARTITION BY region_price_id ORDER BY checked_at, run_id) AS seq
  FROM samples
), rounds AS (
  -- Walk from the last *accepted* sample, not the previous attempt. An
  -- intervening retry must neither consume a round nor extend the cooldown.
  SELECT region_price_id, seq, checked_at AS last_rechecked_at, 1 AS successful_rechecks
  FROM ordered WHERE seq = 1
  UNION ALL
  SELECT next.region_price_id, next.seq,
    CASE WHEN next.checked_at >= prev.last_rechecked_at + INTERVAL '24 hours'
      THEN next.checked_at ELSE prev.last_rechecked_at END,
    prev.successful_rechecks + (next.checked_at >= prev.last_rechecked_at + INTERVAL '24 hours')::INTEGER
  FROM rounds prev
  JOIN ordered next ON next.region_price_id = prev.region_price_id AND next.seq = prev.seq + 1
)
SELECT region_price_id, MAX(successful_rechecks) AS successful_rechecks, MAX(last_rechecked_at) AS last_rechecked_at
FROM rounds GROUP BY region_price_id;

CREATE OR REPLACE FUNCTION queue_stale_app_store_price_rechecks(
  p_stale_days INTEGER DEFAULT 14,
  p_max_countries INTEGER DEFAULT 20,
  p_retry_cooldown_hours INTEGER DEFAULT 24
)
RETURNS TABLE (
  product_slug TEXT,
  country_codes TEXT[],
  retry_count INTEGER,
  queued_job_id UUID
)
LANGUAGE plpgsql
AS $$
BEGIN
  -- Maintenance and the collector can begin the first batch concurrently.
  PERFORM pg_advisory_xact_lock(hashtextextended('geosub_queue_stale_app_store_price_rechecks', 0));
  RETURN QUERY
  WITH stale_countries AS (
    SELECT price.product_id, UPPER(country.code) AS code,
      MIN(COALESCE(price.last_checked_at, price.created_at)) AS reference_at
    FROM region_prices price
    JOIN countries country ON country.id = price.country_id
    WHERE price.status = 'published'
      AND price.billing_platform = 'ios'
      AND price.price_usd IS NOT NULL
      AND (
        price.last_checked_at IS NULL
        OR price.last_checked_at < NOW() - MAKE_INTERVAL(days => GREATEST(14, p_stale_days))
      )
    GROUP BY price.product_id, UPPER(country.code)
  ), previous AS (
    SELECT DISTINCT ON (job.product_id) job.id, job.product_id, job.job_config,
      UPPER(job.job_config -> 'country_codes' ->> -1) AS cursor_code
    FROM collector_jobs job
    WHERE job.schedule = 'stale_refresh' AND job.status <> 'archived'
    ORDER BY job.product_id, job.updated_at DESC, job.id
  ), stale_groups AS (
    -- Continue after the previous batch's last country, then wrap around.
    SELECT c.product_id, previous.id AS job_id,
      (ARRAY_AGG(c.code ORDER BY c.code <= previous.cursor_code, c.code))[1:LEAST(20,GREATEST(1,p_max_countries))] AS codes,
      EXTRACT(EPOCH FROM MIN(c.reference_at))::BIGINT AS reference_epoch
    FROM stale_countries c
    LEFT JOIN previous ON previous.product_id = c.product_id
    GROUP BY c.product_id, previous.id
  ), batches AS (
    SELECT g.product_id, g.job_id,
      jsonb_build_object(
        'schedule_strategy', 'stale_refresh',
        'country_codes', TO_JSONB(g.codes),
        'accuracy_policy', 'published_price_freshness',
        'queued_reason', 'stale_published_prices',
        'queued_at', NOW()::TEXT,
        'stale_days', GREATEST(14, p_stale_days),
        'stale_reference_epoch', g.reference_epoch,
        'stale_retry_count', CASE
          WHEN previous.job_config ->> 'stale_reference_epoch' = g.reference_epoch::TEXT
            AND previous.job_config ->> 'stale_retry_count' ~ '^[0-9]{1,8}$'
          THEN (previous.job_config ->> 'stale_retry_count')::INTEGER + 1
          ELSE 1
        END
      ) AS config
    FROM stale_groups g
    LEFT JOIN previous ON previous.id = g.job_id
  ), updated AS (
    UPDATE collector_jobs job
    SET status = 'active', next_run_at = NOW(), priority = 99, error_count = 0,
      job_config = (job.job_config - 'stale_success_count' - 'retry_country_codes'
        - 'review_retry' - 'review_retry_attempt') || b.config,
      updated_at = NOW()
    FROM batches b
    WHERE job.id = b.job_id AND job.status IN ('paused', 'failed')
      AND job.updated_at <= NOW() - MAKE_INTERVAL(hours => GREATEST(24, p_retry_cooldown_hours))
    RETURNING job.id, job.product_id, job.job_config
  ), inserted AS (
    INSERT INTO collector_jobs (
      id, source_id, product_id, job_type, schedule, status, next_run_at,
      success_count, error_count, last_error, job_config, priority, created_at, updated_at
    )
    SELECT gen_random_uuid(), source.source_id, b.product_id, 'ai_pricing', 'stale_refresh', 'active', NOW(),
      0, 0, NULL, (source.job_config - 'stale_success_count' - 'retry_country_codes'
        - 'review_retry' - 'review_retry_attempt') || b.config, 99, NOW(), NOW()
    FROM batches b
    JOIN LATERAL (
      SELECT job.source_id, job.job_config
      FROM collector_jobs job
      WHERE job.product_id = b.product_id
        AND job.job_config ->> 'collector_kind' = 'app_store'
        AND COALESCE(job.job_config ->> 'app_store_id', '') <> ''
        AND job.schedule <> 'stale_refresh' AND job.status <> 'archived'
      ORDER BY job.priority DESC, job.created_at DESC, job.id
      LIMIT 1
    ) source ON TRUE
    WHERE b.job_id IS NULL
    RETURNING id, product_id, job_config
  ), queued AS (
    SELECT * FROM updated
    UNION ALL
    SELECT * FROM inserted
  )
  SELECT product.slug, ARRAY(SELECT jsonb_array_elements_text(queued.job_config -> 'country_codes')),
    (queued.job_config ->> 'stale_retry_count')::INTEGER, queued.id
  FROM queued
  JOIN products product ON product.id = queued.product_id
  ORDER BY product.slug;
END;
$$;

CREATE OR REPLACE FUNCTION quarantine_unconfirmed_stale_app_store_prices(
  p_stale_days INTEGER DEFAULT 14,
  p_min_successful_rechecks INTEGER DEFAULT 3
)
RETURNS INTEGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_quarantined INTEGER := 0;
BEGIN
  WITH latest_stale_jobs AS (
    SELECT DISTINCT ON (job.product_id)
      job.product_id,
      ARRAY(
        SELECT UPPER(code) FROM jsonb_array_elements_text(
          CASE WHEN jsonb_typeof(job.job_config -> 'country_codes') = 'array'
            THEN job.job_config -> 'country_codes' ELSE '[]'::JSONB END
        ) AS code
      ) AS country_codes
    FROM collector_jobs job
    WHERE job.schedule = 'stale_refresh'
      AND job.status <> 'archived'
    ORDER BY job.product_id, job.updated_at DESC, job.id
  ),
  candidates AS (
    SELECT
      price.id, price.updated_at, price.last_checked_at, price.primary_source_id,
      price.product_id, price.plan_id, price.country_id, price.billing_platform, price.price_type,
      price.local_price, price.currency, price.price_usd,
      CASE
        WHEN availability.status = 'not_available'
          AND availability.checked_at > COALESCE(price.last_checked_at, price.created_at) AND availability.checked_at <= NOW()
          THEN 'The App Store reports that this product is no longer available in the region.'
        WHEN availability.status = 'available_no_iap'
          AND availability.checked_at > COALESCE(price.last_checked_at, price.created_at) AND availability.checked_at <= NOW()
          THEN 'The App Store reports that the product no longer exposes subscription items in the region.'
        WHEN plan_availability.status = 'confirmed_absent'
          AND plan_availability.checked_at > COALESCE(price.last_checked_at, price.created_at) AND plan_availability.checked_at <= NOW()
          THEN 'The App Store confirmed that this plan is no longer offered in the region.'
        ELSE FORMAT(
          'The published price remained unconfirmed after %s successful focused App Store refresh rounds.',
          focused.successful_rechecks
        )
      END AS quarantine_reason
    FROM region_prices price
    JOIN latest_stale_jobs stale_job ON stale_job.product_id = price.product_id
    JOIN countries country ON country.id = price.country_id
    LEFT JOIN app_store_focused_recheck_counts focused ON focused.region_price_id = price.id
    LEFT JOIN app_store_availability_checks availability
      ON availability.product_id = price.product_id
     AND availability.country_id = price.country_id
     AND availability.billing_platform = price.billing_platform
    LEFT JOIN app_store_plan_availability_checks plan_availability
      ON plan_availability.product_id = price.product_id
     AND plan_availability.plan_id = price.plan_id
     AND plan_availability.country_id = price.country_id
     AND plan_availability.billing_platform = price.billing_platform
    WHERE price.status = 'published'
      AND price.billing_platform = 'ios'
      AND price.price_usd IS NOT NULL
      AND (
        price.last_checked_at IS NULL
        OR price.last_checked_at < NOW() - MAKE_INTERVAL(days => GREATEST(14, p_stale_days))
      )
      AND (
        (
          UPPER(country.code) = ANY(stale_job.country_codes)
          AND (
            (availability.status IN ('not_available', 'available_no_iap')
              AND availability.checked_at > COALESCE(price.last_checked_at, price.created_at) AND availability.checked_at <= NOW())
            OR (plan_availability.status = 'confirmed_absent'
              AND plan_availability.checked_at > COALESCE(price.last_checked_at, price.created_at) AND plan_availability.checked_at <= NOW())
          )
        )
        -- Proven per-price requests survive rotation out of the current batch.
        OR focused.successful_rechecks >= GREATEST(3, p_min_successful_rechecks)
      )
  )
  UPDATE region_prices price
  SET
    status = 'review',
    data_quality = 'pending_review',
    availability_note = CONCAT_WS(
      ' ',
      NULLIF(price.availability_note, ''),
      'Automatically hidden pending a fresh App Store confirmation.'
    ),
    source_summary = CONCAT_WS(
      ' ',
      NULLIF(price.source_summary, ''),
      candidates.quarantine_reason
    ),
    updated_at = NOW()
  FROM candidates
  -- PostgreSQL may wait for a concurrent verification after selecting a
  -- candidate. Recheck the locked target against the original price.
  WHERE price.id = candidates.id
    AND price.status = 'published'
    AND price.updated_at = candidates.updated_at
    AND price.last_checked_at IS NOT DISTINCT FROM candidates.last_checked_at
    AND price.primary_source_id IS NOT DISTINCT FROM candidates.primary_source_id
    AND (price.product_id, price.plan_id, price.country_id, price.billing_platform, price.price_type,
         price.local_price, price.currency, price.price_usd) =
        (candidates.product_id, candidates.plan_id, candidates.country_id, candidates.billing_platform, candidates.price_type,
         candidates.local_price, candidates.currency, candidates.price_usd);

  GET DIAGNOSTICS v_quarantined = ROW_COUNT;
  RETURN v_quarantined;
END;
$$;

COMMIT;
