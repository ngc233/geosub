import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(currentDir, "collection-runner.ts"), "utf8");
const collectorRunnerSource = readFileSync(
  resolve(currentDir, "../../../../geosub-backend/scripts/run-collector-jobs.ps1"),
  "utf8",
);

test("manual collection selects one canonical App Store job per product", () => {
  assert.match(source, /ROW_NUMBER\(\) OVER \(\s*PARTITION BY job\.product_id/);
  assert.match(source, /job\.priority DESC/);
  assert.match(source, /job_config ->> 'app_store_id'/);
  assert.match(source, /ranked\.product_rank = 1/g);
});

test("collector runner adopts a valid queued or claimed run before recovery", () => {
  const begin = collectorRunnerSource.indexOf("if (!$DryRun -and $RunId)");
  const reconcile = collectorRunnerSource.indexOf("reconcile_stale_collector_runs(3, 20, 3)");
  assert(begin >= 0 && reconcile > begin);
  const admission = collectorRunnerSource.slice(begin, reconcile);
  assert.match(admission, /UPDATE collector_job_runs[\s\S]*?'state', 'started', 'runner_started_at', NOW\(\)/);
  assert.match(admission, /status = 'running' \$jobMatch/);
  assert.match(admission, /'state' IN \('queued_from_admin',\s*'worker_claimed',\s*'spawned'\)/);
  assert.match(admission, /if \(!\$admitted\) \{ throw/);
  assert.match(collectorRunnerSource, /if \(!\[string\]::IsNullOrWhiteSpace\(\$ExistingRunId\)\) \{\s*return \$ExistingRunId/);
});

test("scheduled collector maintenance reconciles stale runs without mutating dry runs", () => {
  assert.match(
    collectorRunnerSource,
    /if \(!\$DryRun\) \{[\s\S]*?reconcile_stale_collector_runs\(3, 20, 3\)[\s\S]*?\}/,
  );
  assert.ok(
    collectorRunnerSource.indexOf("reconcile_stale_collector_runs(3, 20, 3)") <
      collectorRunnerSource.indexOf("$jobs = @(Get-DueJobs)"),
  );
});

test("successful collector completion performs a second public cache invalidation", () => {
  assert.match(source, /code === 0 && !signal/);
  assert.match(source, /requestSuccessfulCollectorRevalidation\(jobId\)/);
  assert.match(source, /Collector cache invalidation failed after successful job/);
});
