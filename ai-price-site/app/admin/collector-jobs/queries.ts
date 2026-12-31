import { claudeReviewPolicyId } from "./claude-reuse-model";
import { parseAdminProductFilter } from "@/lib/admin-workflow-context";
import { measureAdminWorkload } from "../../../lib/admin-performance";
import { parseRequestedSqlPage } from "../../../lib/admin-product-summary-model";
import { adminPrisma } from "../../../lib/prisma";
import { kimiRunSummary } from "../review/kimi-run-summary";
import type { AvailabilityRow, JobRow, RunRow } from "./model";

export const COLLECTOR_PRODUCT_PAGE_SIZE = 10;
export const COLLECTOR_RUN_PAGE_SIZE = 25;
export const COLLECTOR_CHECK_PAGE_SIZE = 25;

// Reuse the review page's identity checks without returning nested purchase
// details or the full run payload on the collector dashboard.
const kimiFields = JSON.stringify(["app_store_id", "developer_id", "bundle_id", "review_only", "publication_eligible",
  "review_state", "admitted_items", "admitted_storefronts", "candidate_items", "candidate_storefronts", "inserted", "skipped",
  "collection_outcome", "matched_items", "matched_storefronts", "inserted_observation_count", "skipped_observation_count", "published_price_count"]);

function withKimiSummary<T extends JobRow | RunRow>(row: T & { kimi_evidence?: unknown }): T {
  const evidence = row.kimi_evidence;
  delete row.kimi_evidence;
  if (!evidence) return row;
  const status = "latest_run_status" in row ? row.latest_run_status : row.status;
  const summary = kimiRunSummary(row.product_slug, row.collector_kind, status ?? "", evidence);
  const partial = row.collection_outcome === "partial_success";
  if (partial && !summary) return row;
  if (summary && (row.collection_outcome === "kimi_us_plus_pending" || partial)) {
    const inserted = summary.observed_count ?? 0;
    // No fallback to unrelated observations, approvals or price writes in the same time window.
    const counts = "latest_run_status" in row
      ? { latest_observed_count: inserted, latest_isolated_count: inserted, latest_published_price_count: 0,
          latest_approved_count: 0, latest_pending_stability_count: 0 }
      : { observed_count: inserted, ignored_observation_count: inserted, anomaly_observation_count: inserted,
          pending_observation_count: 0, approved_observation_count: 0, rejected_observation_count: 0, published_price_count: 0 };
    return { ...row, ...counts, collected_count: inserted, collection_outcome: partial ? "partial_success" : null, ...summary };
  }
  return { ...row, collection_outcome: null, ...summary };
}

export async function getCollectorJobsPageData(
  raw: {
    product?: string;
    q?: string;
    platform?: string;
    page?: string | string[];
    runPage?: string | string[];
    checkPage?: string | string[];
  } = {},
) {
  const { product: productSlug, q, platform } = parseAdminProductFilter(raw);
  const pattern = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const productPage = parseRequestedSqlPage(raw.page);
  const runPage = parseRequestedSqlPage(raw.runPage);
  const checkPage = parseRequestedSqlPage(raw.checkPage);
  const productOffset = (productPage - 1) * COLLECTOR_PRODUCT_PAGE_SIZE;
  const runOffset = (runPage - 1) * COLLECTOR_RUN_PAGE_SIZE;
  const checkOffset = (checkPage - 1) * COLLECTOR_CHECK_PAGE_SIZE;

  return measureAdminWorkload("collector-jobs.page-data", () =>
    Promise.all([
      measureAdminWorkload("collector-jobs.products", () => adminPrisma.$queryRaw<JobRow[]>`
      WITH filtered_jobs AS (
        SELECT
          job.id,
          job.product_id,
          product.name AS product_name,
          product.slug AS product_slug,
          product.status::text AS product_status,
          source.name AS source_name,
          source.type::text AS source_type,
          job.job_type,
          job.schedule,
          job.status,
          job.next_run_at,
          job.last_run_at,
          job.success_count,
          job.error_count,
          job.last_error,
          job.priority,
          job.job_config,
          job.updated_at,
          job.created_at,
          candidate.name AS discovery_candidate_name
        FROM collector_jobs job
        JOIN products product ON product.id = job.product_id
        LEFT JOIN price_sources source ON source.id = job.source_id
        LEFT JOIN product_discovery_candidates candidate ON candidate.id = job.discovery_candidate_id
        WHERE job.status <> 'archived' AND (${productSlug} = '' OR product.slug = ${productSlug})
        AND (${q} = '' OR product.slug ILIKE ${pattern} OR product.name ILIKE ${pattern})
        AND (${platform} = ''
          OR (${platform} = 'ios'
            AND COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown') = 'app_store')
          OR (${platform} = 'web'
            AND (COALESCE(job.job_config ->> 'collector_kind', source.type::text, 'unknown')
              IN ('official_page','official_site','pricing_page')
              OR source.type::text = 'official_page')))
      ),
      product_buckets AS (
        SELECT
          product_id,
          MIN(
            CASE status
              WHEN 'failed' THEN 1
              WHEN 'active' THEN 2
              WHEN 'paused' THEN 3
              ELSE 4
            END
          ) AS status_rank,
          MAX(priority) AS top_priority,
          MIN(next_run_at) AS earliest_next_run,
          MAX(created_at) AS latest_created_at,
          COUNT(*) FILTER (WHERE status = 'active')::int AS active_job_count
        FROM filtered_jobs
        GROUP BY product_id
      ),
      paged_products AS (
        SELECT
          product_id,
          COUNT(*) OVER()::int AS total_product_count,
          COALESCE(SUM(active_job_count) OVER(), 0)::int AS total_active_job_count
        FROM product_buckets
        ORDER BY
          status_rank ASC,
          top_priority DESC,
          earliest_next_run NULLS FIRST,
          latest_created_at DESC
        LIMIT ${COLLECTOR_PRODUCT_PAGE_SIZE}
        OFFSET ${productOffset}
      ),
      job_scope AS (
        SELECT
          job.*,
          paged.total_product_count,
          paged.total_active_job_count
        FROM filtered_jobs job
        JOIN paged_products paged ON paged.product_id = job.product_id
      ),
      published_price_state AS (
        SELECT
          price.product_id,
          COUNT(*) FILTER (
            WHERE price.status = 'published'::publish_status
          )::int AS published_price_count
        FROM region_prices price
        JOIN (SELECT DISTINCT product_id FROM job_scope WHERE product_id IS NOT NULL) scoped_product
          ON scoped_product.product_id = price.product_id
        WHERE (${platform} = '' OR price.billing_platform::text = ${platform})
        GROUP BY price.product_id
      ),
      observation_state AS (
        SELECT
          observation.product_id,
          COUNT(*) FILTER (
            WHERE observation.status = 'pending'::observation_status
          )::int AS pending_observation_count,
          COUNT(*) FILTER (
            WHERE observation.status = 'approved'::observation_status
          )::int AS approved_observation_count,
          COUNT(*) FILTER (
            WHERE observation.billing_platform = 'ios'::billing_platform
              AND observation.observed_at >= NOW() - INTERVAL '14 days'
          )::int AS recent_app_store_observation_count
        FROM price_observations observation
        JOIN (SELECT DISTINCT product_id FROM job_scope WHERE product_id IS NOT NULL) scoped_product
          ON scoped_product.product_id = observation.product_id
        WHERE (${platform} = '' OR observation.billing_platform::text = ${platform})
        GROUP BY observation.product_id
      )
      SELECT
        job.id::text,
        job.product_id::text,
        job.product_name,
        job.product_slug,
        job.product_status,
        job.source_name,
        job.source_type,
        job.job_type,
        job.schedule,
        job.status,
        job.next_run_at,
        job.last_run_at,
        job.success_count,
        job.error_count,
        job.last_error,
        job.priority,
        job.job_config ->> 'collector_kind' AS collector_kind,
        CASE
          WHEN job.job_config ->> 'official_web_review_policy' IS NULL THEN 'pending'
          WHEN job.job_config ->> 'official_web_review_policy' = ${claudeReviewPolicyId} THEN 'candidate'
          ELSE 'unknown'
        END AS review_mode,
        job.job_config ->> 'operational_state' AS operational_state,
        job.job_config ->> 'repair_state' AS repair_state,
        latest_runs.raw_payload ->> 'collection_outcome' AS collection_outcome,
        CASE WHEN job.product_slug = 'kimi' AND latest_runs.raw_payload ->> 'collection_outcome'
          IN ('kimi_review_only','kimi_us_plus_pending','partial_success','no_matching_prices','kimi_repair_skipped') THEN (
            SELECT jsonb_object_agg(k, latest_runs.raw_payload -> k)
            FROM jsonb_array_elements_text(${kimiFields}::jsonb) AS fields(k)
          ) END AS kimi_evidence,
        (latest_runs.raw_payload ->> 'inserted_observation_count')::int AS collected_count,
        (latest_runs.raw_payload ->> 'skipped_observation_count')::int AS skipped_count,
        COALESCE(latest_runs.raw_payload ? 'review_outcome', FALSE)
          OR COALESCE(jsonb_path_exists(latest_runs.raw_payload,
            '$.markets[*].auto_review ? (@.type() == "object")'), FALSE) AS has_automatic_review,
        jsonb_path_query_first(latest_runs.raw_payload, '$.markets[*].issues[*]') #>> '{}' AS failure_reason,
        job.discovery_candidate_name,
        -- Choose across this page's jobs before JS dates lose sub-millisecond precision.
        (COALESCE(latest_runs.started_at, job.last_run_at) IS NOT NULL AND ROW_NUMBER() OVER (
          PARTITION BY job.product_id
          ORDER BY COALESCE(latest_runs.started_at, job.last_run_at) DESC NULLS LAST,
            latest_runs.created_at DESC NULLS LAST,
            latest_runs.id DESC NULLS LAST
        ) = 1) AS is_latest_for_product,
        latest_runs.status AS latest_run_status,
        latest_runs.raw_payload ->> 'failure_phase' AS failure_phase,
        latest_runs.raw_payload ->> 'failure_stage' AS failure_stage,
        latest_runs.raw_payload ->> 'collector_status' AS collector_status,
        latest_runs.raw_payload ->> 'auto_review_status' AS auto_review_status,
        latest_runs.started_at AS latest_run_started_at,
        latest_runs.error_message AS latest_run_error,
        latest_runs.output_excerpt AS latest_run_output,
        latest_runs.raw_payload ->> 'diagnosis' AS latest_run_diagnosis,
        latest_runs.raw_payload ->> 'state' AS latest_runner_state,
        latest_runs.raw_payload ->> 'dispatch_mode' AS latest_dispatch_mode,
        latest_runs.raw_payload ->> 'pid' AS latest_process_id,
        COALESCE(latest_runs.raw_payload ? 'review_outcome', FALSE) AS latest_has_review_outcome,
        COALESCE((latest_runs.raw_payload #>> '{review_outcome,observed_count}')::int, 0) AS latest_observed_count,
        COALESCE((latest_runs.raw_payload #>> '{review_outcome,approved_count}')::int, 0) AS latest_approved_count,
        COALESCE((latest_runs.raw_payload #>> '{review_outcome,pending_stability_count}')::int, 0) AS latest_pending_stability_count,
        COALESCE((latest_runs.raw_payload #>> '{review_outcome,isolated_count}')::int, 0) AS latest_isolated_count,
        COALESCE((latest_runs.raw_payload ->> 'published_price_count')::int,
          (latest_runs.raw_payload #>> '{review_outcome,published_price_count}')::int, 0) AS latest_published_price_count,
        COALESCE((latest_runs.raw_payload #>> '{review_outcome,storefront_count}')::int, 0) AS latest_storefront_count,
        CASE
          WHEN latest_runs.started_at IS NULL THEN NULL
          ELSE GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(latest_runs.finished_at, NOW()) - latest_runs.started_at)))::int
        END AS latest_run_age_seconds,
        COALESCE(published_price_state.published_price_count, 0)::int AS published_price_count,
        COALESCE(observation_state.pending_observation_count, 0)::int AS pending_observation_count,
        COALESCE(observation_state.approved_observation_count, 0)::int AS approved_observation_count,
        COALESCE(observation_state.recent_app_store_observation_count, 0)::int AS recent_app_store_observation_count,
        (
          job.status = 'active'
          AND (
            job.next_run_at IS NULL
            OR job.next_run_at <= NOW()
          )
        ) AS is_due,
        (
          job.status = 'active'
          AND job.priority >= 100
          AND (
            job.next_run_at IS NULL
            OR job.next_run_at <= NOW()
          )
          AND (
            latest_runs.started_at IS NULL
            OR job.updated_at > latest_runs.started_at
          )
        ) AS queue_pending,
        job.total_product_count,
        job.total_active_job_count
      FROM job_scope job
      LEFT JOIN LATERAL (
        SELECT
          run.id,
          run.created_at,
          run.status,
          run.started_at,
          run.finished_at,
          run.error_message,
          run.output_excerpt,
          run.raw_payload
        FROM collector_job_runs run
        WHERE run.job_id = job.id
        ORDER BY run.started_at DESC, run.created_at DESC, run.id DESC
        LIMIT 1
      ) latest_runs ON TRUE
      LEFT JOIN published_price_state ON published_price_state.product_id = job.product_id
      LEFT JOIN observation_state ON observation_state.product_id = job.product_id
      ORDER BY
        CASE job.status
          WHEN 'failed' THEN 1
          WHEN 'active' THEN 2
          WHEN 'paused' THEN 3
          ELSE 4
        END,
        job.priority DESC,
        job.next_run_at NULLS FIRST,
        job.created_at DESC
    `.then(rows => rows.map(withKimiSummary<JobRow>))),
      // Count the full filtered history, but fetch payloads and compute the
      // two per-run outcome summaries only for the requested page.
      measureAdminWorkload("collector-jobs.runs", () => adminPrisma.$queryRaw<RunRow[]>`
      WITH paged_runs AS MATERIALIZED (
        SELECT run.id, run.started_at, run.created_at, COUNT(*) OVER()::int AS total_run_count
        FROM collector_job_runs run
        LEFT JOIN products product ON product.id = run.product_id
        LEFT JOIN price_sources source ON source.id = run.source_id
        WHERE (${productSlug} = '' OR product.slug = ${productSlug})
          AND (${q} = '' OR product.slug ILIKE ${pattern} OR product.name ILIKE ${pattern})
          AND (${platform} = ''
            OR (${platform} = 'ios' AND COALESCE(run.collector_kind,source.type::text) = 'app_store')
            OR (${platform} = 'web'
              AND (COALESCE(run.collector_kind,source.type::text)
                IN ('official_page','official_site','pricing_page')
                OR source.type::text = 'official_page')))
        ORDER BY run.started_at DESC, run.created_at DESC, run.id DESC
        LIMIT ${COLLECTOR_RUN_PAGE_SIZE}
        OFFSET ${runOffset}
      )
      SELECT
        run.id::text,
        run.job_id::text,
        product.slug AS product_slug,
        product.name AS product_name,
        source.name AS source_name,
        run.status,
        run.collector_kind,
        run.raw_payload ->> 'failure_phase' AS failure_phase,
        run.raw_payload ->> 'failure_stage' AS failure_stage,
        run.raw_payload ->> 'collector_status' AS collector_status,
        run.raw_payload ->> 'auto_review_status' AS auto_review_status,
        run.raw_payload ->> 'collection_outcome' AS collection_outcome,
        CASE WHEN product.slug = 'kimi' AND run.raw_payload ->> 'collection_outcome'
          IN ('kimi_review_only','kimi_us_plus_pending','partial_success','no_matching_prices','kimi_repair_skipped') THEN (
            SELECT jsonb_object_agg(k, run.raw_payload -> k)
            FROM jsonb_array_elements_text(${kimiFields}::jsonb) AS fields(k)
          ) END AS kimi_evidence,
        (run.raw_payload ->> 'inserted_observation_count')::int AS collected_count,
        (run.raw_payload ->> 'skipped_observation_count')::int AS skipped_count,
        run.raw_payload #>> '{repair_resolution,state}' AS repair_state,
        COALESCE(run.raw_payload ? 'review_outcome', FALSE)
          OR COALESCE(jsonb_path_exists(run.raw_payload,
            '$.markets[*].auto_review ? (@.type() == "object")'), FALSE) AS has_automatic_review,
        jsonb_path_query_first(run.raw_payload, '$.markets[*].issues[*]') #>> '{}' AS failure_reason,
        run.started_at,
        run.finished_at,
        run.duration_ms,
        run.error_message,
        run.output_excerpt,
        run.raw_payload ->> 'diagnosis' AS diagnosis,
        run.raw_payload ->> 'pid' AS process_id,
        run.raw_payload ->> 'state' AS runner_state,
        run.raw_payload ->> 'dispatch_mode' AS dispatch_mode,
        GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(run.finished_at, NOW()) - run.started_at)))::int AS run_age_seconds,
        COALESCE(
          (run.raw_payload ->> 'inserted_observation_count')::int,
          (run.raw_payload #>> '{review_outcome,observed_count}')::int,
          observation_outcome.observed_count,
          0
        )::int AS observed_count,
        COALESCE(
          (run.raw_payload #>> '{review_outcome,pending_stability_count}')::int,
          observation_outcome.pending_observation_count,
          0
        )::int AS pending_observation_count,
        COALESCE(
          (run.raw_payload #>> '{review_outcome,approved_count}')::int,
          observation_outcome.approved_observation_count,
          0
        )::int AS approved_observation_count,
        COALESCE(
          (run.raw_payload #>> '{review_outcome,rejected_count}')::int,
          observation_outcome.rejected_observation_count,
          0
        )::int AS rejected_observation_count,
        COALESCE(
          (run.raw_payload #>> '{review_outcome,ignored_count}')::int,
          observation_outcome.ignored_observation_count,
          0
        )::int AS ignored_observation_count,
        COALESCE(
          (run.raw_payload #>> '{review_outcome,anomaly_count}')::int,
          observation_outcome.anomaly_observation_count,
          0
        )::int AS anomaly_observation_count,
        COALESCE(
          (run.raw_payload ->> 'published_price_count')::int,
          (run.raw_payload #>> '{review_outcome,published_price_count}')::int,
          published_outcome.published_price_count,
          0
        )::int AS published_price_count,
        paged.total_run_count
      FROM paged_runs paged
      JOIN collector_job_runs run ON run.id = paged.id
      LEFT JOIN products product ON product.id = run.product_id
      LEFT JOIN price_sources source ON source.id = run.source_id
      LEFT JOIN LATERAL (
        SELECT
          COUNT(observation.id)::int AS observed_count,
          COUNT(*) FILTER (
            WHERE observation.status = 'pending'::observation_status
          )::int AS pending_observation_count,
          COUNT(*) FILTER (
            WHERE observation.status = 'approved'::observation_status
          )::int AS approved_observation_count,
          COUNT(*) FILTER (
            WHERE observation.status = 'rejected'::observation_status
          )::int AS rejected_observation_count,
          COUNT(*) FILTER (
            WHERE observation.status = 'ignored'::observation_status
          )::int AS ignored_observation_count,
          COUNT(*) FILTER (
            WHERE COALESCE(observation.anomaly_flag, FALSE)
          )::int AS anomaly_observation_count
        FROM price_observations observation
        WHERE run.product_id IS NOT NULL
          AND observation.product_id = run.product_id
          AND (
            run.source_id IS NULL
            OR observation.source_id IS NULL
            OR observation.source_id = run.source_id
          )
          AND observation.observed_at >= run.started_at - INTERVAL '2 minutes'
          AND observation.observed_at <= LEAST(
            COALESCE(run.finished_at, NOW()) + INTERVAL '10 minutes',
            run.started_at + INTERVAL '2 hours'
          )
      ) observation_outcome ON NOT COALESCE(product.slug = 'kimi' AND run.collector_kind = 'app_store'
        AND run.raw_payload ->> 'app_store_id' = '6826112518', FALSE)
      LEFT JOIN LATERAL (
        SELECT
          COUNT(price.id)::int AS published_price_count
        FROM region_prices price
        WHERE run.product_id IS NOT NULL
          AND price.product_id = run.product_id
          AND (
            run.source_id IS NULL
            OR price.primary_source_id IS NULL
            OR price.primary_source_id = run.source_id
          )
          AND price.status = 'published'::publish_status
          AND price.last_checked_at >= run.started_at - INTERVAL '2 minutes'
          AND price.last_checked_at <= LEAST(
            COALESCE(run.finished_at, NOW()) + INTERVAL '10 minutes',
            run.started_at + INTERVAL '2 hours'
          )
      ) published_outcome ON NOT COALESCE(product.slug = 'kimi' AND run.collector_kind = 'app_store'
        AND run.raw_payload ->> 'app_store_id' = '6826112518', FALSE)
      ORDER BY paged.started_at DESC, paged.created_at DESC, paged.id DESC
    `.then(rows => rows.map(withKimiSummary<RunRow>))),
      measureAdminWorkload("collector-jobs.availability", () => adminPrisma.$queryRaw<AvailabilityRow[]>`
      SELECT
        availability.id::text,
        availability.product_name,
        availability.product_slug,
        availability.country_code,
        availability.country_name_zh,
        availability.status,
        availability.source_name,
        availability.item_count,
        availability.subscription_item_count,
        availability.ignored_item_count,
        availability.reason,
        availability.checked_at,
        COUNT(*) OVER()::int AS total_check_count
      FROM app_store_availability_latest_view availability
      WHERE (${productSlug} = '' OR availability.product_slug = ${productSlug})
        AND (${q} = '' OR availability.product_slug ILIKE ${pattern} OR availability.product_name ILIKE ${pattern})
        AND ${platform} <> 'web'
      ORDER BY availability.checked_at DESC, availability.product_name, availability.country_code
      LIMIT ${COLLECTOR_CHECK_PAGE_SIZE}
      OFFSET ${checkOffset}
    `),
    ]),
  );
}
