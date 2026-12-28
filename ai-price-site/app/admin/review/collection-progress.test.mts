import assert from "node:assert/strict";
import test from "node:test";
import { buildCollectionProgressState } from "./collection-progress.ts";
import type { CollectorRunHistoryRow } from "./types.ts";

function row(overrides: Partial<CollectorRunHistoryRow> = {}): CollectorRunHistoryRow {
  return {
    id: "run-1",
    product_slug: "chatgpt",
    product_name: "ChatGPT",
    source_type: "app_store",
    status: "running",
    collector_kind: "app_store",
    started_at: new Date("2026-07-10T00:00:00Z"),
    finished_at: null,
    duration_ms: null,
    error_message: null,
    output_excerpt: null,
    diagnosis: null,
    process_id: null,
    runner_state: "queued_from_admin",
    dispatch_mode: null,
    run_age_seconds: 12,
    observed_count: 0,
    pending_observation_count: 0,
    approved_observation_count: 0,
    rejected_observation_count: 0,
    ignored_observation_count: 0,
    anomaly_observation_count: 0,
    published_price_count: 0,
    ...overrides,
  };
}

test("review failure preserves collection success in the scoped progress panel", () => {
  for (const evidence of [
    { collector_status: "succeeded", auto_review_status: "failed" },
    { error_message: "Automatic review failed after collection: synthetic error" },
  ]) {
    const state = buildCollectionProgressState({
      rows: [row({ status: "failed", ...evidence })],
      collectionRun: "queued", collectionScope: "chatgpt", collectionRunId: "run-1",
    });
    assert.equal(state.label, "采集成功，审核失败");
    assert.equal(state.active, false);
    assert.match(state.detail, /复用证据/);
  }
});

test("queued collection without a run keeps a visible progress panel", () => {
  const state = buildCollectionProgressState({
    rows: [],
    collectionRun: "queued",
    collectionScope: "netflix",
  });

  assert.equal(state.visible, true);
  assert.equal(state.active, true);
  assert.equal(state.progress, null);
  assert.match(state.label, /netflix/);
});

test("admin-created running row shows script startup progress", () => {
  const state = buildCollectionProgressState({
    rows: [row()],
    collectionRun: "queued",
    collectionScope: "chatgpt",
  });

  assert.equal(state.visible, true);
  assert.equal(state.active, true);
  assert.equal(state.progress, null);
  assert.match(state.detail, /3 分钟/);
});

test("a queue run can wait for a worker, then shows startup measured from its claim", () => {
  const stateFor = (runner_state: string) => buildCollectionProgressState({
    rows: [row({ runner_state, dispatch_mode: "queue", run_age_seconds: 240 })],
    collectionRun: "queued",
    collectionScope: "chatgpt",
  });
  const queued = stateFor("queued_from_admin");
  assert.match(queued.label, /已排队/);
  assert.doesNotMatch(queued.detail, /3 分钟|失败/);
  const claimed = stateFor("worker_claimed");
  assert.match(claimed.label, /已领取/);
  assert.match(claimed.detail, /领取后 3 分钟/);
});

test("spawned running row advances the visible progress", () => {
  const state = buildCollectionProgressState({
    rows: [
      row({
        process_id: "12345",
        runner_state: "spawned",
        run_age_seconds: 61,
      }),
    ],
    collectionRun: "queued",
    collectionScope: "chatgpt",
  });

  assert.equal(state.active, true);
  assert.equal(state.progress, null);
  assert.equal(state.elapsedLabel, "1 分 01 秒");
  assert.match(state.detail, /12345/);
});

test("completed run turns the progress panel into a result panel", () => {
  const state = buildCollectionProgressState({
    rows: [
      row({
        status: "succeeded",
        runner_state: "spawned",
        process_id: "12345",
        duration_ms: 24000,
        finished_at: new Date("2026-07-10T00:00:24Z"),
        run_age_seconds: 24,
        observed_count: 15,
        published_price_count: 12,
      }),
    ],
    collectionRun: "queued",
    collectionScope: "chatgpt",
    collectionRunId: "run-1",
  });

  assert.equal(state.active, false);
  assert.equal(state.tone, "success");
  assert.equal(state.progress, null);
  assert.match(state.detail, /正式库/);
});

test("failed run keeps the failure visible in the progress panel", () => {
  const state = buildCollectionProgressState({
    rows: [
      row({
        status: "failed",
        runner_state: "stale_running_marked_failed",
        error_message: "Collector process did not start reporting within 3 minutes.",
      }),
    ],
    collectionRun: "queued",
    collectionScope: "chatgpt",
    collectionRunId: "run-1",
  });

  assert.equal(state.active, false);
  assert.equal(state.tone, "danger");
  assert.equal(state.progress, null);
  assert.match(state.detail, /3 minutes/);
});


test("a new queued request never adopts an old successful run",()=>{
 const state=buildCollectionProgressState({rows:[row({status:"succeeded",finished_at:new Date()})],collectionRun:"queued",collectionScope:"chatgpt"});
 assert.equal(state.runId,null);assert.equal(state.active,true);assert.equal(state.progress,null);
});
test("the requested run wins over a different currently running task",()=>{
 const state=buildCollectionProgressState({rows:[row({id:"other"}),row({id:"requested",status:"succeeded"})],collectionRun:"queued",collectionScope:"chatgpt",collectionRunId:"requested"});
 assert.equal(state.runId,"requested");assert.equal(state.runStatus,"succeeded");assert.equal(state.active,false);
});
test("a run from another product is never used to report completion",()=>{
 const state=buildCollectionProgressState({rows:[row({product_slug:"spotify",status:"succeeded"})],collectionRun:"queued",collectionScope:"chatgpt",collectionRunId:"run-1"});
 assert.equal(state.runId,null);assert.equal(state.active,true);
});
test("unknown backend status does not manufacture a percentage or successful result",()=>{
 const state=buildCollectionProgressState({rows:[row({status:"unknown"})],collectionRun:"queued",collectionScope:"chatgpt",collectionRunId:"run-1"});
 assert.equal(state.tone,"warning");assert.equal(state.progress,null);assert.match(state.label,/待确认/);
});

test("a finished run uses recorded duration instead of growing wall-clock age",()=>{
 const state=buildCollectionProgressState({rows:[row({status:"succeeded",duration_ms:24000,run_age_seconds:900})],collectionRun:"queued",collectionScope:"chatgpt",collectionRunId:"run-1"});
 assert.equal(state.elapsedLabel,"24 秒");
});

test("Kimi discovery, unmatched and skipped repairs do not imply formal price updates", () => {
  for (const [status, outcome, tone, label] of [
    ["succeeded","kimi_review_only","warning","候选待核"],
    ["failed","no_matching_prices","danger","未匹配到价格"],
    ["skipped","kimi_repair_skipped","neutral","已跳过旧档修复"],
  ] as const) {
    const state=buildCollectionProgressState({
      rows:[row({status,product_slug:"kimi",collector_kind:"app_store",collection_outcome:outcome,
        matched_storefronts:39,matched_items:312})],
      collectionScope:"kimi",collectionRun:"queued",collectionRunId:"run-1",
    });
    assert.equal(state.tone,tone);
    assert.equal(state.label,label);
    assert.equal(state.active,false);
    if(status==="succeeded")assert.match(state.detail,/39.*312.*未更新/);
  }
});
