import { Prisma } from "@prisma/client";
import { staleCollectorRunSql } from "../../../lib/collector-run-stage-sql";
import { DEFAULT_APP_STORE_COUNTRY_CODES } from "../../../lib/app-store-country-policy";
import { adminPrisma as prisma } from "../../../lib/prisma";
import type { ProductQualityRow, RepairCycleRow } from "./model";

export async function getProductQualityRows() {
  return prisma.$queryRaw<ProductQualityRow[]>`
    WITH target_country AS (
      SELECT id, code
      FROM countries
      WHERE code IN (${Prisma.join(DEFAULT_APP_STORE_COUNTRY_CODES)})
        AND code NOT IN ('CN', 'HK')
    ),
    product_base AS (
      SELECT
        product.id,
        product.slug,
        product.name,
        product.category::text AS category,
        product.status::text AS status
      FROM products product
      WHERE product.status::text <> 'archived'
    ),
    active_plan AS (
      SELECT plan.id, plan.product_id
      FROM plans plan
      WHERE plan.status::text <> 'archived'
    ),
    published_pair AS (
      SELECT DISTINCT price.plan_id, price.country_id
      FROM region_prices price
      WHERE price.status = 'published'
        AND price.billing_platform::text = 'ios'
    ),
    plan_state AS (
      SELECT
        plan.product_id,
        COUNT(*)::int AS plan_count
      FROM active_plan plan
      GROUP BY plan.product_id
    ),
    coverage_state AS (
      SELECT
        plan.product_id,
        (SELECT COUNT(*)::int FROM target_country)::int AS target_country_count,
        COUNT(*)::int AS target_pair_count,
        COUNT(*) FILTER (WHERE price.plan_id IS NOT NULL)::int AS covered_pair_count,
        COUNT(*) FILTER (
          WHERE availability.status IN ('not_available', 'available_no_iap')
        )::int AS unavailable_pair_count,
        COUNT(DISTINCT country.id) FILTER (
          WHERE availability.status IN ('not_available', 'available_no_iap')
        )::int AS confirmed_unavailable_country_count,
        COUNT(*) FILTER (
          WHERE price.plan_id IS NULL
            AND COALESCE(availability.status, '') NOT IN ('not_available', 'available_no_iap')
        )::int AS missing_pair_count,
        COUNT(DISTINCT country.id) FILTER (
          WHERE price.plan_id IS NULL
            AND COALESCE(availability.status, '') NOT IN ('not_available', 'available_no_iap')
        )::int AS missing_country_count,
        STRING_AGG(DISTINCT country.code, ', ' ORDER BY country.code) FILTER (
          WHERE price.plan_id IS NULL
            AND COALESCE(availability.status, '') NOT IN ('not_available', 'available_no_iap')
        ) AS missing_country_codes
      FROM active_plan plan
      CROSS JOIN target_country country
      LEFT JOIN published_pair price
        ON price.plan_id = plan.id
        AND price.country_id = country.id
      LEFT JOIN app_store_availability_latest_view availability
        ON availability.product_id = plan.product_id
        AND availability.country_id = country.id
        AND availability.billing_platform::text = 'ios'
      GROUP BY plan.product_id
    ),
    price_state AS (
      SELECT
        price.product_id,
        COUNT(*) FILTER (
          WHERE price.billing_platform = 'web' AND price.data_quality = 'verified'
        )::int AS published_web_price_count,
        COUNT(DISTINCT price.country_id) FILTER (
          WHERE price.billing_platform = 'web' AND price.data_quality = 'verified'
        )::int AS published_web_country_count,
        COUNT(*) FILTER (
          WHERE price.billing_platform = 'web'
            AND (price.last_checked_at IS NULL OR price.last_checked_at < NOW() - INTERVAL '14 days')
        )::int AS stale_web_price_count,
        MAX(price.last_checked_at) FILTER (
          WHERE price.billing_platform = 'web' AND price.data_quality = 'verified'
        ) AS latest_web_price_checked_at,
        COUNT(*) FILTER (WHERE price.billing_platform = 'ios')::int AS published_price_count,
        COUNT(DISTINCT price.country_id) FILTER (WHERE price.billing_platform = 'ios')::int AS published_country_count,
        COUNT(*) FILTER (
          WHERE price.billing_platform = 'ios'
            AND (price.last_checked_at IS NULL OR price.last_checked_at < NOW() - INTERVAL '14 days')
        )::int AS stale_published_count,
        MIN(COALESCE(focused.successful_rechecks, 0)) FILTER (
          WHERE price.billing_platform = 'ios'
            AND (price.last_checked_at IS NULL OR price.last_checked_at < NOW() - INTERVAL '14 days')
        )::int AS stale_refresh_success_count,
        MAX(price.last_checked_at) FILTER (WHERE price.billing_platform = 'ios') AS latest_price_checked_at
      FROM region_prices price
      LEFT JOIN app_store_focused_recheck_counts focused ON focused.region_price_id = price.id
      WHERE price.status = 'published' AND price.billing_platform IN ('ios', 'web')
      GROUP BY price.product_id
    ),
    published_plan_stats AS MATERIALIZED (
      SELECT
        price.product_id,
        price.plan_id,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY price.price_usd)::numeric AS median_usd,
        COUNT(*)::int AS region_count
      FROM region_prices price
      WHERE price.status = 'published'
        AND price.billing_platform = 'ios'
        AND price.price_usd IS NOT NULL
        AND price.price_usd >= 1
      GROUP BY price.product_id, price.plan_id
    ),
    outlier_state AS (
      SELECT
        price.product_id,
        COUNT(*) FILTER (
          WHERE price.price_usd < 1
            OR (
              stats.region_count >= 8
              AND (
                price.price_usd < stats.median_usd * 0.2
                OR price.price_usd > stats.median_usd * 3.5
              )
            )
        )::int AS published_outlier_count
      FROM region_prices price
      LEFT JOIN published_plan_stats stats
        ON stats.product_id = price.product_id
       AND stats.plan_id = price.plan_id
      WHERE price.status = 'published'
        AND price.billing_platform = 'ios'
        AND price.price_usd IS NOT NULL
      GROUP BY price.product_id
    ),
    duplicate_plan_state AS (
      SELECT duplicate.product_id, COUNT(*)::int AS duplicate_plan_group_count
      FROM (
        SELECT
          plan.product_id,
          lower(trim(plan.name)) AS normalized_name
        FROM plans plan
        WHERE plan.status::text = 'published'
        GROUP BY plan.product_id, lower(trim(plan.name))
        HAVING COUNT(*) > 1
      ) duplicate
      GROUP BY duplicate.product_id
    ),
    tax_state AS (
      SELECT
        price.product_id,
        COUNT(DISTINCT price.country_id) FILTER (WHERE tax.id IS NULL)::int AS missing_tax_profile_count
      FROM region_prices price
      LEFT JOIN country_tax_profiles tax
        ON tax.country_id = price.country_id
       AND tax.status = 'active'
      WHERE price.status = 'published'
        AND price.billing_platform = 'ios'
      GROUP BY price.product_id
    ),
    -- Match latestObservationIdsSql in the detail page. Check complete keys
    -- by equality; group incomplete keys once instead of comparing every pair
    -- within a product. Newer evidence of any status supersedes a pending row.
    current_pending AS MATERIALIZED (
      SELECT candidate.id FROM price_observations candidate
      WHERE candidate.status = 'pending'
        AND candidate.plan_id IS NOT NULL AND candidate.country_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM price_observations newer
          WHERE newer.product_id = candidate.product_id
            AND newer.plan_id = candidate.plan_id
            AND newer.country_id = candidate.country_id
            AND newer.billing_platform = candidate.billing_platform
            AND newer.price_type = candidate.price_type
            AND (newer.observed_at, newer.created_at, newer.id)
              > (candidate.observed_at, candidate.created_at, candidate.id)
        )
      UNION ALL
      SELECT latest.id FROM (
        SELECT DISTINCT ON (product_id, plan_id, country_id, billing_platform, price_type)
          id, status
        FROM price_observations
        WHERE plan_id IS NULL OR country_id IS NULL
        ORDER BY product_id, plan_id, country_id, billing_platform, price_type,
          observed_at DESC, created_at DESC, id DESC
      ) latest
      WHERE latest.status = 'pending'
    ),
    observation_input AS MATERIALIZED (
      SELECT
        observation.product_id,
        observation.country_id,
        observation.status,
        observation.billing_platform,
        observation.anomaly_flag,
        observation.anomaly_reason,
        observation.updated_at,
        observation.raw_payload ->> 'auto_review_reason_code' AS auto_review_reason_code
      FROM price_observations observation
      -- Recent ignored samples count even when superseded.
      LEFT JOIN current_pending latest ON latest.id = observation.id
      WHERE (observation.status = 'pending' AND latest.id IS NOT NULL)
        OR (
          observation.status = 'ignored'
          AND observation.billing_platform = 'ios'
          AND observation.updated_at > NOW() - INTERVAL '30 days'
        )
    ),
    observation_latest AS (
      SELECT
        observation.product_id,
        MAX(observation.observed_at) AS latest_observed_at,
        MAX(observation.observed_at) FILTER (
          WHERE observation.billing_platform = 'web'
        ) AS latest_web_observed_at
      FROM price_observations observation
      GROUP BY observation.product_id
    ),
    observation_state AS (
      SELECT
        observation.product_id,
        COUNT(*) FILTER (WHERE observation.status::text = 'pending')::int AS pending_observation_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'pending'
            AND observation.billing_platform::text = 'ios'
        )::int AS pending_app_store_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'pending'
            AND observation.billing_platform::text = 'web'
        )::int AS pending_web_observation_count,
        COUNT(DISTINCT observation.country_id) FILTER (
          WHERE observation.status::text = 'pending'
            AND observation.billing_platform::text = 'web'
        )::int AS pending_web_country_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'pending'
            AND observation.billing_platform::text = 'ios'
            AND observation.anomaly_flag
        )::int AS pending_anomaly_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'pending'
            AND observation.billing_platform::text = 'ios'
            AND COALESCE(observation.auto_review_reason_code, '') IN (
              'waiting_for_more_app_store_samples',
              'app_store_price_changed',
              'app_store_samples_too_old',
              'low_confidence'
            )
        )::int AS pending_stability_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'pending'
            AND observation.billing_platform::text = 'ios'
            AND (
              observation.anomaly_flag
              OR lower(COALESCE(observation.anomaly_reason, '')) LIKE '%hard%'
              OR COALESCE(observation.auto_review_reason_code, '') IN (
                'app_store_global_price_outlier',
                'app_store_hard_anomaly_guard',
                'hard_price_guard'
              )
            )
        )::int AS hard_anomaly_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'pending'
            AND observation.auto_review_reason_code = 'app_store_plan_order_conflict'
        )::int AS plan_conflict_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'pending'
            AND observation.anomaly_reason =
              'This new plan requires manual identity and regional price review before publication.'
        )::int AS review_only_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'ignored'
            AND observation.billing_platform::text = 'ios'
            AND observation.updated_at > NOW() - INTERVAL '30 days'
        )::int AS ignored_observation_count,
        COUNT(*) FILTER (
          WHERE observation.status::text = 'ignored'
            AND observation.billing_platform::text = 'ios'
            AND observation.updated_at > NOW() - INTERVAL '30 days'
            AND COALESCE(observation.auto_review_reason_code, '')
              = 'automated_anomaly_rechecks_exhausted'
        )::int AS auto_closed_observation_count
      FROM observation_input observation
      GROUP BY observation.product_id
    ),
    source_profile_state AS (
      SELECT
        COALESCE(profile.product_id, profile_product.id) AS product_id,
        MAX(NULLIF(profile.config ->> 'integration_status', '')) FILTER (
          WHERE profile.is_active
        ) AS source_integration_status,
        MAX(NULLIF(profile.config ->> 'integration_note', '')) FILTER (
          WHERE profile.is_active
        ) AS source_integration_note
      FROM product_source_profiles profile
      LEFT JOIN products profile_product ON profile_product.slug = profile.product_slug
      WHERE COALESCE(profile.product_id, profile_product.id) IS NOT NULL
      GROUP BY COALESCE(profile.product_id, profile_product.id)
    ),
    observation_reason AS (
      SELECT DISTINCT
        observation.product_id,
        CASE
          WHEN observation.status::text = 'pending' THEN 'pending'
          ELSE 'ignored'
        END AS reason_kind,
        NULLIF(COALESCE(
          observation.auto_review_reason_code,
          observation.anomaly_reason
        ), '') AS reason_code
      FROM observation_input observation
      WHERE observation.status::text = 'pending'
        OR (
          observation.status::text = 'ignored'
          AND observation.billing_platform::text = 'ios'
          AND observation.updated_at > NOW() - INTERVAL '30 days'
        )
    ),
    observation_reason_state AS (
      SELECT
        reason.product_id,
        string_agg(reason.reason_code, ',') FILTER (
          WHERE reason.reason_kind = 'ignored'
        ) AS ignored_reason_codes,
        string_agg(reason.reason_code, ', ') FILTER (
          WHERE reason.reason_kind = 'pending'
        ) AS review_reason_codes
      FROM observation_reason reason
      WHERE reason.reason_code IS NOT NULL
      GROUP BY reason.product_id
    ),
    job_state AS (
      SELECT
        job.product_id,
        COUNT(*) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status <> 'archived'
        )::int AS app_store_job_count,
        COUNT(*) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status = 'active'
        )::int AS active_app_store_job_count,
        COUNT(*) FILTER (
          WHERE (
            COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') IN (
              'official_page',
              'official_site',
              'pricing_page'
            )
            OR source.type::text = 'official_page'
          )
            AND job.status <> 'archived'
        )::int AS official_web_job_count,
        COUNT(*) FILTER (
          WHERE (
            COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') IN (
              'official_page',
              'official_site',
              'pricing_page'
            )
            OR source.type::text = 'official_page'
          )
            AND job.status = 'active'
        )::int AS active_official_web_job_count,
        COUNT(*) FILTER (
          WHERE (
            COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') IN (
              'official_page',
              'official_site',
              'pricing_page'
            )
            OR source.type::text = 'official_page'
          )
            AND job.status = 'paused'
        )::int AS paused_official_web_job_count,
        MAX(
          CASE
            WHEN jsonb_typeof(job.job_config -> 'country_codes') = 'array'
              THEN jsonb_array_length(job.job_config -> 'country_codes')
            ELSE 0
          END
        ) FILTER (
          WHERE (
            COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') IN (
              'official_page',
              'official_site',
              'pricing_page'
            )
            OR source.type::text = 'official_page'
          )
            AND job.status <> 'archived'
        )::int AS official_web_target_country_count,
        COUNT(*) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status = 'active'
            AND job.priority >= 100
            AND (
              job.next_run_at IS NULL
              OR job.next_run_at <= NOW()
            )
            AND job.updated_at > NOW() - INTERVAL '15 minutes'
        )::int AS queued_job_count
        ,
        COUNT(*) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status = 'active'
            AND job.priority >= 100
            AND (
              job.next_run_at IS NULL
              OR job.next_run_at <= NOW()
            )
            AND job.updated_at <= NOW() - INTERVAL '15 minutes'
        )::int AS stale_queue_count,
        MAX(job.updated_at) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status = 'active'
            AND job.priority >= 100
            AND (
              job.next_run_at IS NULL
              OR job.next_run_at <= NOW()
            )
        ) AS latest_queued_at,
        MAX(job.status) FILTER (
          WHERE job.schedule = 'stale_refresh'
            AND job.status <> 'archived'
        ) AS stale_refresh_status,
        MAX(COALESCE((job.job_config ->> 'stale_retry_count')::int, 0)) FILTER (
          WHERE job.schedule = 'stale_refresh'
            AND job.status <> 'archived'
        )::int AS stale_refresh_retry_count,
        MAX(job.status) FILTER (
          WHERE job.schedule = 'coverage_refresh'
            AND job.status <> 'archived'
        ) AS coverage_refresh_status,
        MAX(COALESCE((job.job_config ->> 'coverage_retry_count')::int, 0)) FILTER (
          WHERE job.schedule = 'coverage_refresh'
            AND job.status <> 'archived'
        )::int AS coverage_refresh_retry_count,
        MAX(COALESCE((job.job_config ->> 'coverage_success_count')::int, 0)) FILTER (
          WHERE job.schedule = 'coverage_refresh'
            AND job.status <> 'archived'
        )::int AS coverage_refresh_success_count,
        MAX(COALESCE((job.job_config ->> 'coverage_missing_pair_count')::int, 0)) FILTER (
          WHERE job.schedule = 'coverage_refresh'
            AND job.status <> 'archived'
        )::int AS coverage_refresh_missing_pair_count,
        MAX(job.status) FILTER (
          WHERE job.schedule = 'anomaly_watch'
            AND job.status <> 'archived'
        ) AS anomaly_refresh_status,
        MAX(COALESCE((job.job_config ->> 'anomaly_retry_count')::int, 0)) FILTER (
          WHERE job.schedule = 'anomaly_watch'
            AND job.status <> 'archived'
        )::int AS anomaly_refresh_retry_count,
        MAX(COALESCE((job.job_config ->> 'anomaly_success_count')::int, 0)) FILTER (
          WHERE job.schedule = 'anomaly_watch'
            AND job.status <> 'archived'
        )::int AS anomaly_refresh_success_count,
        MIN(job.next_run_at) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status = 'active'
            AND job.next_run_at > NOW()
        ) AS next_scheduled_run_at,
        MIN(job.next_run_at) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status = 'active'
            AND job.schedule = 'stale_refresh'
            AND job.next_run_at > NOW()
        ) AS stale_refresh_next_run_at,
        MIN(job.next_run_at) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status = 'active'
            AND job.schedule = 'coverage_refresh'
        ) AS coverage_refresh_next_run_at
        ,
        MIN(job.next_run_at) FILTER (
          WHERE COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store'
            AND job.status = 'active'
            AND job.schedule = 'anomaly_watch'
        ) AS anomaly_refresh_next_run_at
      FROM collector_jobs job
      LEFT JOIN price_sources source ON source.id = job.source_id
      WHERE job.product_id IS NOT NULL
      GROUP BY job.product_id
    ),
    running_state AS (
      SELECT
        COALESCE(run.product_id, job.product_id) AS product_id,
        COUNT(*)::int AS running_run_count
      FROM collector_job_runs run
      LEFT JOIN collector_jobs job ON job.id = run.job_id
      LEFT JOIN price_sources source ON source.id = COALESCE(run.source_id, job.source_id)
      WHERE run.status = 'running'
        AND NOT (${staleCollectorRunSql})
        AND COALESCE(run.product_id, job.product_id) IS NOT NULL
        AND COALESCE(
          job.job_config ->> 'collector_kind',
          run.collector_kind,
          source.type::text,
          'unknown'
        ) = 'app_store'
      GROUP BY COALESCE(run.product_id, job.product_id)
    ),
    -- Sort the narrow keys before reading JSON and error text for each winner.
    latest_run_ids AS MATERIALIZED (
      SELECT DISTINCT ON (COALESCE(run.product_id, job.product_id))
        COALESCE(run.product_id, job.product_id) AS product_id,
        run.id
      FROM collector_job_runs run
      LEFT JOIN collector_jobs job ON job.id = run.job_id
      LEFT JOIN price_sources source ON source.id = COALESCE(run.source_id, job.source_id)
      WHERE COALESCE(run.product_id, job.product_id) IS NOT NULL
        AND COALESCE(
          job.job_config ->> 'collector_kind',
          run.collector_kind,
          source.type::text,
          'unknown'
        ) = 'app_store'
      ORDER BY COALESCE(run.product_id, job.product_id), run.started_at DESC, run.created_at DESC, run.id DESC
    ),
    latest_run AS (
      SELECT
        latest.product_id,
        run.status AS latest_run_status,
        run.started_at AS latest_run_started_at,
        run.finished_at AS latest_run_finished_at,
        run.error_message AS latest_run_error,
        run.raw_payload ->> 'state' AS latest_runner_state,
        CASE
          WHEN run.started_at IS NULL THEN NULL
          ELSE GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(run.finished_at, NOW()) - run.started_at)))::int
        END AS latest_run_age_seconds
      FROM latest_run_ids latest
      JOIN collector_job_runs run ON run.id = latest.id
    )
    SELECT
      product.id::text,
      product.slug,
      product.name,
      product.category,
      product.status,
      COALESCE(plan_state.plan_count, 0)::int AS plan_count,
      COALESCE(coverage_state.target_country_count, 0)::int AS target_country_count,
      COALESCE(coverage_state.target_pair_count, 0)::int AS target_pair_count,
      COALESCE(coverage_state.covered_pair_count, 0)::int AS covered_pair_count,
      COALESCE(coverage_state.unavailable_pair_count, 0)::int AS unavailable_pair_count,
      COALESCE(coverage_state.confirmed_unavailable_country_count, 0)::int AS confirmed_unavailable_country_count,
      COALESCE(coverage_state.missing_pair_count, 0)::int AS missing_pair_count,
      COALESCE(coverage_state.missing_country_count, 0)::int AS missing_country_count,
      coverage_state.missing_country_codes,
      COALESCE(job_state.app_store_job_count, 0)::int AS app_store_job_count,
      COALESCE(job_state.active_app_store_job_count, 0)::int AS active_app_store_job_count,
      COALESCE(job_state.official_web_job_count, 0)::int AS official_web_job_count,
      COALESCE(job_state.active_official_web_job_count, 0)::int AS active_official_web_job_count,
      COALESCE(job_state.paused_official_web_job_count, 0)::int AS paused_official_web_job_count,
      COALESCE(job_state.official_web_target_country_count, 0)::int AS official_web_target_country_count,
      COALESCE(job_state.queued_job_count, 0)::int AS queued_job_count,
      COALESCE(job_state.stale_queue_count, 0)::int AS stale_queue_count,
      job_state.latest_queued_at,
      job_state.stale_refresh_status,
      COALESCE(job_state.stale_refresh_retry_count, 0)::int AS stale_refresh_retry_count,
      COALESCE(price_state.stale_refresh_success_count, 0)::int AS stale_refresh_success_count,
      job_state.coverage_refresh_status,
      COALESCE(job_state.coverage_refresh_retry_count, 0)::int AS coverage_refresh_retry_count,
      COALESCE(job_state.coverage_refresh_success_count, 0)::int AS coverage_refresh_success_count,
      COALESCE(job_state.coverage_refresh_missing_pair_count, 0)::int AS coverage_refresh_missing_pair_count,
      job_state.anomaly_refresh_status,
      COALESCE(job_state.anomaly_refresh_retry_count, 0)::int AS anomaly_refresh_retry_count,
      COALESCE(job_state.anomaly_refresh_success_count, 0)::int AS anomaly_refresh_success_count,
      job_state.next_scheduled_run_at,
      job_state.stale_refresh_next_run_at,
      job_state.coverage_refresh_next_run_at,
      job_state.anomaly_refresh_next_run_at,
      COALESCE(running_state.running_run_count, 0)::int AS running_run_count,
      latest_run.latest_run_status,
      latest_run.latest_run_started_at,
      latest_run.latest_run_finished_at,
      latest_run.latest_run_error,
      latest_run.latest_runner_state,
      latest_run.latest_run_age_seconds,
      COALESCE(price_state.published_price_count, 0)::int AS published_price_count,
      COALESCE(price_state.published_web_price_count, 0)::int AS published_web_price_count,
      COALESCE(price_state.published_web_country_count, 0)::int AS published_web_country_count,
      COALESCE(price_state.stale_web_price_count, 0)::int AS stale_web_price_count,
      COALESCE(price_state.published_country_count, 0)::int AS published_country_count,
      COALESCE(price_state.published_price_count, 0)::int AS app_store_price_count,
      COALESCE(price_state.stale_published_count, 0)::int AS stale_published_count,
      COALESCE(outlier_state.published_outlier_count, 0)::int AS published_outlier_count,
      COALESCE(duplicate_plan_state.duplicate_plan_group_count, 0)::int AS duplicate_plan_group_count,
      COALESCE(tax_state.missing_tax_profile_count, 0)::int AS missing_tax_profile_count,
      CASE WHEN COALESCE(job_state.app_store_job_count,0)=0
        AND (source_profile_state.source_integration_status='official_page_only'
          OR COALESCE(job_state.official_web_job_count,0)>0)
        THEN price_state.latest_web_price_checked_at ELSE price_state.latest_price_checked_at
        END AS latest_price_checked_at,
      COALESCE(observation_state.pending_observation_count, 0)::int AS pending_observation_count,
      COALESCE(observation_state.pending_app_store_count, 0)::int AS pending_app_store_count,
      COALESCE(observation_state.pending_web_observation_count, 0)::int AS pending_web_observation_count,
      COALESCE(observation_state.pending_web_country_count, 0)::int AS pending_web_country_count,
      COALESCE(observation_state.pending_anomaly_count, 0)::int AS pending_anomaly_count,
      COALESCE(observation_state.pending_stability_count, 0)::int AS pending_stability_count,
      COALESCE(observation_state.hard_anomaly_count, 0)::int AS hard_anomaly_count,
      COALESCE(observation_state.plan_conflict_count, 0)::int AS plan_conflict_count,
      COALESCE(observation_state.review_only_count, 0)::int AS review_only_count,
      COALESCE(observation_state.ignored_observation_count, 0)::int AS ignored_observation_count,
      COALESCE(observation_state.auto_closed_observation_count, 0)::int AS auto_closed_observation_count,
      observation_reason_state.ignored_reason_codes,
      observation_latest.latest_observed_at,
      observation_latest.latest_web_observed_at,
      observation_reason_state.review_reason_codes,
      source_profile_state.source_integration_status,
      source_profile_state.source_integration_note
    FROM product_base product
    LEFT JOIN plan_state ON plan_state.product_id = product.id
    LEFT JOIN coverage_state ON coverage_state.product_id = product.id
    LEFT JOIN price_state ON price_state.product_id = product.id
    LEFT JOIN outlier_state ON outlier_state.product_id = product.id
    LEFT JOIN duplicate_plan_state ON duplicate_plan_state.product_id = product.id
    LEFT JOIN tax_state ON tax_state.product_id = product.id
    LEFT JOIN observation_state ON observation_state.product_id = product.id
    LEFT JOIN observation_latest ON observation_latest.product_id = product.id
    LEFT JOIN observation_reason_state ON observation_reason_state.product_id = product.id
    LEFT JOIN source_profile_state ON source_profile_state.product_id = product.id
    LEFT JOIN job_state ON job_state.product_id = product.id
    LEFT JOIN running_state ON running_state.product_id = product.id
    LEFT JOIN latest_run ON latest_run.product_id = product.id
    ORDER BY
      CASE
        WHEN COALESCE(running_state.running_run_count, 0) > 0 THEN 1
        WHEN COALESCE(job_state.app_store_job_count, 0) <= 0
          AND COALESCE(job_state.official_web_job_count, 0) <= 0
          AND COALESCE(observation_state.pending_web_observation_count, 0) <= 0
          AND COALESCE(source_profile_state.source_integration_status, '') NOT IN (
            'official_page_only',
            'one_time_only'
          ) THEN 2
        WHEN latest_run.latest_run_status = 'failed' THEN 3
        WHEN COALESCE(observation_state.hard_anomaly_count, 0) > 0 THEN 4
        WHEN COALESCE(price_state.published_price_count, 0) <= 0 THEN 5
        WHEN COALESCE(job_state.queued_job_count, 0) > 0 THEN 6
        WHEN COALESCE(job_state.stale_queue_count, 0) > 0 THEN 7
        WHEN COALESCE(observation_state.pending_anomaly_count, 0) > 0 THEN 8
        WHEN COALESCE(observation_state.pending_observation_count, 0) >= 80 THEN 9
        WHEN COALESCE(price_state.stale_published_count, 0) > 0 THEN 10
        ELSE 11
      END,
      COALESCE(observation_state.pending_observation_count, 0) DESC,
      product.name ASC
  `;
}

export async function getLatestRepairCycle() {
  const rows = await prisma.$queryRaw<RepairCycleRow[]>`
    SELECT
      cycle.id::text,
      cycle.trigger_kind,
      cycle.anomaly_jobs_queued,
      cycle.stale_jobs_queued,
      cycle.coverage_jobs_queued,
      cycle.anomaly_observations_closed,
      cycle.published_outliers_quarantined,
      cycle.stale_prices_quarantined,
      cycle.created_at
    FROM data_quality_repair_cycles cycle
    ORDER BY cycle.created_at DESC
    LIMIT 1
  `;

  return rows[0] || null;
}
