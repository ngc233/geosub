import assert from "node:assert/strict";
import test from "node:test";
import { buildBingGrowthSnapshot } from "../../geosub-backend/scripts/growth-bing-shadow.mjs";
import { bingShadowSnapshotToGrowthEvidence } from "./growth-bing-shadow-evidence.ts";
import { growthDateOffset } from "./growth-search-evidence.ts";

function snapshot() {
  return {
    schemaVersion: "growth-metrics.v1",
    source: "bing_webmaster",
    site: "https://geosub.org/",
    periodStart: "2026-08-30",
    periodEnd: "2026-08-31",
    settledThrough: null,
    sourceTimezone: "unknown",
    collectedAt: "2026-09-03T11:55:32Z",
    status: "partial",
    sampling: { kind: "provider_reporting", missingShare: null },
    contractVersion: "growth-metrics.v1",
    endpointKind: "legacy_json",
    daily: [
      { date: "2026-08-30", clicks: 4, impressions: 40 },
      { date: "2026-08-31", clicks: 5, impressions: 50 },
    ],
    pages: {
      availableRows: 1,
      rows: [{ path: "/zh/ai-pricing/chatgpt", clicks: 2, impressions: 12, averagePosition: 4.5 }],
    },
    querySummary: { availableRows: 7 },
    limitations: ["Provider settlement is not asserted."],
  };
}

test("Bing shadow snapshots become server API growth evidence", () => {
  const evidence = bingShadowSnapshotToGrowthEvidence(snapshot());
  assert.equal(evidence.engine, "bing");
  assert.equal(evidence.method, "server_api");
  assert.equal(evidence.searchType, "web_and_chat");
  assert.equal(evidence.pages.rows[0].path, "/zh/ai-pricing/chatgpt");
  assert.equal(evidence.days.length, 2);
});

test("Bing shadow conversion accepts diagnostics from the snapshot producer", () => {
  const produced = buildBingGrowthSnapshot({
    dailyRows: [
      { Date: "2026-08-30", Clicks: 4, Impressions: 40 },
      { Date: "2026-09-01", Clicks: 4, Impressions: 49 },
      { Date: "2026-09-01", Clicks: 5, Impressions: 50 },
    ],
    pageRows: [],
    queryRows: [],
    collectedAt: "2026-09-03T11:55:32Z",
    authMode: "api_key",
  });
  assert.deepEqual(produced.continuity, {
    expectedDays: 3,
    observedDays: 2,
    gapCount: 1,
    missingDates: ["2026-08-31"],
    deduplicatedRowCount: 1,
  });

  const evidence = bingShadowSnapshotToGrowthEvidence(produced);
  assert.equal(evidence.method, "server_api");
  assert.deepEqual(evidence.days, produced.daily);
  assert.equal("authMode" in evidence, false);
  assert.equal("continuity" in evidence, false);
  assert.deepEqual(bingShadowSnapshotToGrowthEvidence({ ...produced, authMode: "oauth" }), evidence);
});

test("Bing shadow conversion validates a full provider history before keeping recent daily rows", () => {
  const missedCutoff = "2026-08-05";
  const missedMiddle = "2026-09-15";
  const produced = buildBingGrowthSnapshot({
    dailyRows: Array.from({ length: 103 }, (_, offset) => ({
      Date: growthDateOffset("2026-07-24", offset),
      Clicks: 1,
      Impressions: 2,
    })).filter((row) => row.Date !== missedCutoff && row.Date !== missedMiddle),
    pageRows: [{ Query: "https://geosub.org/zh", Clicks: 5, Impressions: 10, AvgImpressionPosition: 4 }],
    queryRows: [],
    collectedAt: "2026-11-04T12:00:00Z",
    authMode: "api_key",
  });
  assert.equal(produced.continuity.expectedDays, 103);
  assert.deepEqual(produced.continuity.missingDates, [missedCutoff, missedMiddle]);

  const evidence = bingShadowSnapshotToGrowthEvidence(produced);
  assert.equal(evidence.periodStart, "2026-08-06");
  assert.equal(evidence.periodEnd, "2026-11-03");
  assert.equal(evidence.days.length, 89);
  assert.ok(evidence.days.every((row) => row.date >= "2026-08-06" && row.date !== missedMiddle));
  assert.deepEqual(evidence.pages.rows, produced.pages.rows);

  const { authMode, continuity, ...legacy } = produced;
  assert.equal(authMode, "api_key");
  assert.equal(continuity.expectedDays, 103);
  assert.deepEqual(bingShadowSnapshotToGrowthEvidence(legacy), evidence);
  assert.throws(() => bingShadowSnapshotToGrowthEvidence({
    ...produced,
    daily: [{ ...produced.daily[0], clicks: 3 }, ...produced.daily.slice(1)],
  }), /Clicks exceed impressions/);
  assert.throws(() => bingShadowSnapshotToGrowthEvidence({
    ...produced,
    daily: [produced.daily[0], ...produced.daily],
  }), /Duplicate daily date/);
  assert.throws(() => bingShadowSnapshotToGrowthEvidence({
    ...produced,
    continuity: { ...produced.continuity, missingDates: [missedMiddle] },
  }), /continuity/);
});

test("Bing shadow conversion rejects invalid diagnostics", () => {
  const continuity = {
    expectedDays: 2,
    observedDays: 2,
    gapCount: 0,
    missingDates: [],
    deduplicatedRowCount: 0,
  };

  assert.throws(() => bingShadowSnapshotToGrowthEvidence({ ...snapshot(), authMode: "other" }), /authMode/);
  for (const invalidContinuity of [
    null,
    { ...continuity, expectedDays: 3 },
    { ...continuity, observedDays: 1 },
    { ...continuity, gapCount: 1 },
    { ...continuity, missingDates: ["2026-08-30"] },
    { ...continuity, missingDates: "" },
    { ...continuity, deduplicatedRowCount: -1 },
    { ...continuity, deduplicatedRowCount: undefined },
    { ...continuity, queries: ["private"] },
  ]) {
    assert.throws(() => bingShadowSnapshotToGrowthEvidence({ ...snapshot(), continuity: invalidContinuity }), /continuity/);
  }
});

test("Bing shadow conversion rejects contract drift and raw query fields", () => {
  const unsupported = { ...snapshot(), unexpected: true };
  assert.throws(() => bingShadowSnapshotToGrowthEvidence(unsupported), /unsupported field/);
  const queryLeak = { ...snapshot(), querySummary: { availableRows: 7, rows: ["private"] } };
  assert.throws(() => bingShadowSnapshotToGrowthEvidence(queryLeak), /unsupported field/);
});
