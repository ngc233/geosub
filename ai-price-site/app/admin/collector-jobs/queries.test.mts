import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { groupCollectorJobs, type JobRow } from "./model.ts";

const source = readFileSync(new URL("./queries.ts", import.meta.url), "utf8");

test("job cards use the same run order within a job and across a product's jobs", () => {
  const jobs = source.match(/\$queryRaw<JobRow\[\]>`([^`]+)`/)?.[1];
  assert.ok(jobs);
  assert.match(jobs, /WHERE run\.job_id = job\.id\s+ORDER BY run\.started_at DESC, run\.created_at DESC, run\.id DESC\s+LIMIT 1/);
  assert.match(jobs, /PARTITION BY job\.product_id\s+ORDER BY COALESCE\(latest_runs\.started_at, job\.last_run_at\) DESC NULLS LAST,\s+latest_runs\.created_at DESC NULLS LAST,\s+latest_runs\.id DESC NULLS LAST/);
});

test("grouping honors the database's choice even when JavaScript timestamps tie", () => {
  const running = {
    id: "run-job", product_id: "example", status: "active", collector_kind: "app_store",
    latest_run_started_at: new Date("2026-12-21T00:00:00Z"), latest_run_status: "running",
    is_latest_for_product: true,
  } as JobRow;
  const failed = { ...running, id: "failed-job", latest_run_status: "failed", is_latest_for_product: false };
  for (const jobs of [[failed, running], [running, failed]]) {
    const [group] = groupCollectorJobs(jobs);
    assert.equal(group.latestJob, running);
    assert.equal(group.hasRunningJob, true);
    assert.equal(group.hasFailedJob, true);
  }
  const empty = { ...running, latest_run_started_at: null, latest_run_status: null, is_latest_for_product: false };
  assert.equal(groupCollectorJobs([empty])[0].latestJob, null);
});

test("collector runs count the filtered history before paging, then enrich only page IDs", () => {
  const sql = source.match(/\$queryRaw<RunRow\[\]>`([^`]+)`/)?.[1];
  assert.ok(sql);
  const [page, details] = sql.split(/\s+LIMIT \$\{COLLECTOR_RUN_PAGE_SIZE\}\s+OFFSET \$\{runOffset\}/);
  assert.ok(details);
  assert.match(page, /COUNT\(\*\) OVER\(\)::int AS total_run_count/);
  assert.match(page, /product\.slug = \$\{productSlug\}/);
  assert.match(page, /product\.name ILIKE \$\{pattern\}/);
  assert.match(page, /\$\{platform\} = 'ios'/);
  assert.match(page, /\$\{platform\} = 'web'/);
  assert.match(page, /SELECT run\.id, run\.started_at, run\.created_at,/);
  assert.match(page, /ORDER BY run\.started_at DESC, run\.created_at DESC, run\.id DESC/);
  assert.doesNotMatch(page, /raw_payload|LATERAL|price_observations|region_prices/);
  assert.match(details, /paged\.total_run_count\s+FROM paged_runs paged\s+JOIN collector_job_runs run ON run\.id = paged\.id/);
  assert.match(details, /observation\.product_id = run\.product_id/);
  assert.match(details, /price\.product_id = run\.product_id/);
  assert.match(details, /ORDER BY paged\.started_at DESC, paged\.created_at DESC, paged\.id DESC\s*$/);
});
