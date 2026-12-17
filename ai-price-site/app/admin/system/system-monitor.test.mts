import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  migrationEntriesForLegacyFile,
  readSqlMigration,
} from "../../../test-utils/sql-migrations.mts";

const testDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(testDir, "../../..");

function readProjectFile(fileName: string) {
  return readFileSync(resolve(projectRoot, fileName), "utf8");
}

function readRepoFile(fileName: string) {
  return readFileSync(resolve(projectRoot, "..", fileName), "utf8");
}

test("system monitor exposes every scheduled production task", () => {
  const monitor = readProjectFile("lib/system-task-monitor.ts");
  const page = readProjectFile("app/admin/system/page.tsx");
  const autoRefresh = readProjectFile(
    "app/admin/system/SystemHealthAutoRefresh.tsx",
  );

  for (const taskKey of [
    "exchange_rate_sync",
    "collector_runner",
    "price_pipeline",
    "discovery_scan",
    "analytics_aggregation",
    "operations_brief",
    "database_backup",
    "event_retention",
    "growth_bing_shadow",
    "growth_google_shadow",
  ]) {
    assert.match(monitor, new RegExp(`key: "${taskKey}"`));
  }

  assert.match(page, /自动任务监控中心/);
  assert.match(page, /health\.automationTasks\.map/);
  assert.match(page, /SystemHealthAutoRefresh/);
  assert.match(autoRefresh, /REFRESH_INTERVAL_MS = 60_000/);
  assert.match(autoRefresh, /router\.refresh/);
});

test("Linux scheduled services record start and completion heartbeats", () => {
  const wrapper = readRepoFile(
    "geosub-backend/deploy/linux-arm64/run-system-task.sh",
  );
  const migration = readSqlMigration("sql/063_system_task_runs.sql");
  const postDeploy = readRepoFile(
    "geosub-backend/deploy/linux-arm64/post-deploy-check.sh",
  );

  assert.match(wrapper, /INSERT INTO system_task_runs/);
  assert.match(wrapper, /status = 'succeeded'/);
  assert.match(wrapper, /status = 'failed'/);
  assert.match(wrapper, /"\$@"/);
  assert.match(wrapper, /exit "\$EXIT_CODE"/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS system_task_runs/);
  assert.equal(migrationEntriesForLegacyFile("sql/063_system_task_runs.sql").length, 1);
  assert.match(postDeploy, /entries schema/);
  assert.match(postDeploy, /system_task_runs_running_started_idx/);

  const services: Array<[string, string]> = [
    ["geosub-exchange-rate-sync.service", "exchange_rate_sync"],
    ["geosub-collector-jobs.service", "collector_runner"],
    ["geosub-price-pipeline.service", "price_pipeline"],
    ["geosub-discovery-scan.service", "discovery_scan"],
    ["geosub-analytics-aggregation.service", "analytics_aggregation"],
    ["geosub-operations-brief.service", "operations_brief"],
    ["geosub-db-backup.service", "database_backup"],
    ["geosub-event-retention.service", "event_retention"],
    ["geosub-growth-bing-shadow.service", "growth_bing_shadow"],
    ["geosub-growth-google-shadow.service", "growth_google_shadow"],
  ];

  for (const [serviceName, taskKey] of services) {
    const service = readRepoFile(
      `geosub-backend/deploy/linux-arm64/systemd/${serviceName}`,
    );
    assert.match(service, /run-system-task\.sh/);
    assert.match(service, new RegExp(taskKey));
  }
});

test("Linux collector cadence matches the monitor and keeps small serialized batches", () => {
  const timer = readRepoFile("geosub-backend/deploy/linux-arm64/systemd/geosub-collector-jobs.timer");
  const wrapper = readRepoFile("geosub-backend/deploy/linux-arm64/run-collector-jobs.sh");
  const monitor = readProjectFile("lib/system-task-monitor.ts");
  assert.match(timer, /^OnUnitActiveSec=15min$/m);
  assert.match(timer, /^RandomizedDelaySec=5min$/m);
  assert.match(wrapper, /GEOSUB_COLLECTOR_JOB_LIMIT:-5/);
  assert.match(monitor, /key: "collector_runner",[^}]*cadence: "每 15 分钟",\s*cadenceHours: 0\.25,/);
});

test("Windows collector task records the same operational heartbeat", () => {
  const wrapper = readRepoFile("geosub-backend/scripts/run-collector-jobs-task.ps1");
  const installer = readRepoFile("geosub-backend/scripts/install-collector-jobs-task.ps1");

  assert.match(wrapper, /INSERT INTO system_task_runs/);
  assert.match(wrapper, /'collector_runner'/);
  assert.match(wrapper, /'windows_task'/);
  assert.match(wrapper, /status = '\$status'/);
  assert.match(wrapper, /Console\]::OutputEncoding = \$utf8Encoding/);
  assert.match(installer, /run-collector-jobs-task\.ps1/);
  assert.match(installer, /IntervalMinutes = 30/);
  assert.match(installer, /MultipleInstances IgnoreNew/);
  assert.match(installer, /WindowStyle Hidden/);
});

test("task monitor reports real operational backlog instead of static status", () => {
  const monitor = readProjectFile("lib/system-task-monitor.ts");

  assert.match(monitor, /due_collector_jobs/);
  assert.match(monitor, /failed_collector_runs_24h/);
  assert.match(monitor, /stale_published_prices/);
  assert.match(monitor, /pending_anomalies/);
  assert.match(monitor, /fresh_rates/);
  assert.match(monitor, /MAX\(finished_at\)[\s\S]*status = 'succeeded'/);
  assert.match(monitor, /运行超时/);
  assert.match(monitor, /长时间未成功/);
});

test("system monitor exposes read-only DB pool isolation and collector queue failure-phase telemetry", () => {
  const observability = readProjectFile("lib/system-runtime-observability.ts");
  const page = readProjectFile("app/admin/system/page.tsx");

  assert.match(observability, /FROM pg_stat_activity/);
  assert.match(observability, /adminPrisma/);
  assert.match(observability, /GEOSUB_COLLECTOR_DISPATCH_MODE/);
  assert.match(observability, /failure_phase/);
  assert.match(page, /运行态连接池与队列观测/);
  assert.match(page, /health\.runtimeObservability/);
});
