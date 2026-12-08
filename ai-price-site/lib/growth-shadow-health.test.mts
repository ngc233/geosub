import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  evaluateGrowthShadowHealth,
  findRecentMissingDates,
  growthShadowHealthToOperationItems,
  readGrowthShadowSnapshotFile,
} from "./growth-shadow-health.ts";

test("findRecentMissingDates detects missing calendar days inside the recent window", () => {
  assert.deepEqual(
    findRecentMissingDates(["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05"], 14),
    ["2026-12-03"],
  );
  assert.deepEqual(
    findRecentMissingDates(["2026-12-01", "2026-12-02", "2026-12-03"], 14),
    [],
  );
});

test("evaluateGrowthShadowHealth alerts when process succeeds (exit 0) but data periodEnd is stale", () => {
  const result = evaluateGrowthShadowHealth(
    {
      provider: "bing",
      taskKey: "growth_bing_shadow",
      label: "Bing 增长数据快照",
      latestRunStatus: "succeeded",
      consecutiveFailures: 0,
      latestErrorMessage: null,
      snapshotExists: true,
      collectedAt: "2026-12-06T02:00:00.000Z",
      periodStart: "2026-07-24",
      periodEnd: "2026-11-28",
      dailyCount: 120,
      recentMissingDates: [],
    },
    new Date("2026-12-06T08:00:00.000Z"),
  );

  assert.equal(result.severity, "critical");
  assert.deepEqual(result.codes, ["data_lag"]);
  assert.match(result.summary, /2026-11-28/);
});

test("evaluateGrowthShadowHealth alerts on consecutive failures and continuity gaps", () => {
  const result = evaluateGrowthShadowHealth(
    {
      provider: "bing",
      taskKey: "growth_bing_shadow",
      label: "Bing 增长数据快照",
      latestRunStatus: "failed",
      consecutiveFailures: 5,
      latestErrorMessage: "[AUTH_ERROR] Bing refresh request failed with HTTP 400.",
      snapshotExists: true,
      collectedAt: "2026-11-05T18:46:10.000Z",
      periodStart: "2026-07-24",
      periodEnd: "2026-11-03",
      dailyCount: 103,
      recentMissingDates: ["2026-10-30"],
    },
    new Date("2026-12-06T08:00:00.000Z"),
  );

  assert.equal(result.severity, "critical");
  assert.equal(result.codes.includes("run_failed"), true);
  assert.equal(result.codes.includes("snapshot_stale"), true);
  assert.equal(result.codes.includes("data_lag"), true);
  assert.equal(result.codes.includes("continuity_gap"), true);

  const items = growthShadowHealthToOperationItems([result]);
  assert.equal(items.length, 1);
  assert.equal(items[0].productSlug, "growth_bing_shadow");
  assert.equal(items[0].state, "failed");
});

test("evaluateGrowthShadowHealth stays ok for fresh continuous Google and Bing snapshots", () => {
  const google = evaluateGrowthShadowHealth(
    {
      provider: "google",
      taskKey: "growth_google_shadow",
      label: "Google 增长数据快照",
      latestRunStatus: "succeeded",
      consecutiveFailures: 0,
      latestErrorMessage: null,
      snapshotExists: true,
      collectedAt: "2026-12-06T02:35:11.000Z",
      periodStart: "2026-11-05",
      periodEnd: "2026-12-02",
      dailyCount: 28,
      recentMissingDates: [],
    },
    new Date("2026-12-06T08:00:00.000Z"),
  );

  assert.equal(google.severity, "ok");
  assert.deepEqual(google.codes, []);
  assert.equal(growthShadowHealthToOperationItems([google]).length, 0);
});

test("Google snapshot with fresh query periodEnd but only one stale daily row flags data_lag and continuity_gap", async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geosub-growth-health-"));
  try {
    await writeFile(
      path.join(tmpDir, "google-shadow-latest.json"),
      JSON.stringify({
        collectedAt: "2026-12-06T02:35:11.000Z",
        periodStart: "2026-11-05",
        periodEnd: "2026-12-02",
        daily: [{ date: "2026-11-05", clicks: 1, impressions: 10 }],
      }),
    );
    const fileState = await readGrowthShadowSnapshotFile("google", tmpDir);
    assert.equal(fileState.latestObservedDate, "2026-11-05");
    assert.equal(fileState.recentMissingDates.length, 14);

    const evaluation = evaluateGrowthShadowHealth(
      {
        provider: "google",
        taskKey: "growth_google_shadow",
        label: "Google 增长数据快照",
        latestRunStatus: "succeeded",
        consecutiveFailures: 0,
        latestErrorMessage: null,
        ...fileState,
      },
      new Date("2026-12-06T08:00:00.000Z"),
    );

    assert.equal(evaluation.severity, "critical");
    assert.equal(evaluation.codes.includes("data_lag"), true);
    assert.equal(evaluation.codes.includes("continuity_gap"), true);
    assert.match(evaluation.backlogLabel, /2026-11-05/);
    assert.match(evaluation.backlogLabel, /缺 14 天/);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
