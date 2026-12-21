import 'server-only';
import { queuedCollectorRunSql } from './collector-run-stage-sql';
import { adminPrisma as prisma } from './prisma';
import {
  appStoreJobSql,
  isAutoReviewFailureSql,
  pricingJobSql,
  officialWebEligibleJobSql,
  webPricingScopeJoinSql,
} from './admin-product-scope';
import type { WorkspaceRow } from './admin-workspace-model';

export async function readWorkspaceProducts() {
  const officialWebFilter = officialWebEligibleJobSql('p', 'jobs');
  const scopeJoin = webPricingScopeJoinSql({
    statsAlias: 'supported',
    officialWebCountColumn: 'official_web_count',
    appStoreCountColumn: 'app_store_count',
    scopeAlias: 'scope',
  });
  const reviewFailureCondition = isAutoReviewFailureSql('latest');

  const rows = await prisma.$queryRaw<WorkspaceRow[]>`
  SELECT p.id::text,p.slug,p.name,p.status::text AS publish_status,
  scope.billing_platform,
  COALESCE(pr.price_count,0)::int AS price_count,COALESCE(pr.stale_count,0)::int AS stale_count,pr.latest_checked::text,
  COALESCE(j.job_count,0)::int AS job_count,COALESCE(j.running_count,0)::int AS running_count,
  COALESCE(j.failed_count,0)::int AS failed_count,COALESCE(j.queued_count,0)::int AS queued_count,
  COALESCE(j.review_failed_count,0)::int AS review_failed_count
  FROM products p
  LEFT JOIN LATERAL(
   SELECT
    count(*) FILTER(WHERE COALESCE(jobs.job_config->>'collector_kind',source.type::text,'unknown')='app_store') AS app_store_count,
    count(*) FILTER(WHERE ${officialWebFilter}) AS official_web_count
   FROM collector_jobs jobs
   LEFT JOIN price_sources source ON source.id=jobs.source_id
   WHERE jobs.product_id=p.id AND ${pricingJobSql('p', 'jobs')} AND jobs.status<>'archived'
  ) supported ON true
  ${scopeJoin}
  LEFT JOIN LATERAL(
   SELECT count(*) AS price_count,
    count(*) FILTER(WHERE last_checked_at IS NULL OR last_checked_at<NOW()-INTERVAL '14 days') AS stale_count,
    max(last_checked_at) AS latest_checked
   FROM region_prices
   WHERE product_id=p.id AND status::text='published' AND billing_platform::text=scope.billing_platform
  ) pr ON true
  LEFT JOIN LATERAL(
   SELECT count(*) AS job_count,
    count(*) FILTER(WHERE latest.status='running' AND latest.waiting_for_worker IS NOT TRUE) AS running_count,
    count(*) FILTER(WHERE latest.status='failed') AS failed_count,
    count(*) FILTER(WHERE latest.status='failed' AND ${reviewFailureCondition}) AS review_failed_count,
    count(*) FILTER(WHERE (latest.status='running' AND latest.waiting_for_worker) OR (latest.status IS DISTINCT FROM 'running' AND jobs.next_run_at<=NOW())) AS queued_count
   FROM collector_jobs jobs
   LEFT JOIN price_sources source ON source.id=jobs.source_id
   LEFT JOIN LATERAL(
    SELECT run.status,run.raw_payload,run.error_message,${queuedCollectorRunSql} AS waiting_for_worker
    FROM collector_job_runs run WHERE run.job_id=jobs.id
    ORDER BY run.started_at DESC, run.created_at DESC, run.id DESC LIMIT 1
   ) latest ON true
   WHERE jobs.product_id=p.id AND jobs.status='active'
    AND CASE WHEN scope.billing_platform='web'
     THEN jobs.job_type IN ('ai_pricing','streaming_pricing')
      AND jobs.job_config->>'collector_kind'='pricing_page'
      AND jobs.job_config->>'official_web_source_key'=p.slug
     ELSE ${appStoreJobSql('p', 'jobs')}
    END
  ) j ON true
  WHERE p.status::text<>'archived' ORDER BY p.name`;
  return rows;
}
