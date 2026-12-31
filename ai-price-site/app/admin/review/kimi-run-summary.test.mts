import assert from "node:assert/strict";
import test from "node:test";
import { kimiRunSummary } from "./kimi-run-summary.ts";
import { assessCollectorExecution } from "../collector-jobs/execution-status.ts";

const evidence = {
  app_store_id: "6826112518", developer_id: "6825736926", review_only: true,
  publication_eligible: false, collection_outcome: "kimi_review_only",
  matched_items: 312, matched_storefronts: 39, published_price_count: 0, inserted_observation_count: 0,
};
const run = (payload: unknown, status = "succeeded", product = "kimi", kind = "app_store") =>
  kimiRunSummary(product, kind, status, payload);

const mixed = {
  ...evidence, collection_outcome: "kimi_us_plus_pending", bundle_id: "com.moonshot.kimichat-oversea",
  review_only: false, review_state: "pending_review", admitted_items: 2, admitted_storefronts: 1,
  candidate_items: 310, candidate_storefronts: 39, inserted: 2, skipped: 0,
  inserted_observation_count: 2, skipped_observation_count: 0,
};

test("US admission reports only this run's held observations, including duplicate samples", () => {
  for (const inserted of [2, 1, 0]) {
    const skipped = 2 - inserted;
    const summary = run({ ...mixed, inserted, skipped, inserted_observation_count: inserted, skipped_observation_count: skipped });
    assert.deepEqual(summary, {
      collection_outcome: "kimi_us_plus_pending", matched_items: 312, matched_storefronts: 39,
      admitted_items: 2, admitted_storefronts: 1, candidate_items: 310, candidate_storefronts: 39,
      observed_count: inserted, ignored_observation_count: inserted, anomaly_observation_count: inserted,
    });
    const state = assessCollectorExecution({ ...summary, product_slug: "kimi", collector_kind: "app_store",
      status: "succeeded", published_count: 4 });
    assert.equal(state.variant, "review");
    assert.ok(state.reason.includes(`新增 ${inserted} 条隔离观测`));
    assert.match(state.reason, /39 个地区的 310 条候选价.*未更新/);
  }
  const usOnly = { ...mixed, matched_items: 2, matched_storefronts: 1, candidate_items: 0, candidate_storefronts: 0 };
  assert.equal(run(usOnly)?.observed_count, 2);
  const partial = run({ ...usOnly, collection_outcome: "partial_success" }, "failed");
  assert.equal(partial?.collection_outcome, "partial_success");
  assert.equal(partial?.ignored_observation_count, 2);
  assert.equal(assessCollectorExecution({ ...partial, product_slug: "kimi", collector_kind: "app_store",
    status: "failed", job_status: "active", next_run_at: "2026-12-31" }).label, "等待自动重试");
});

test("invalid mixed evidence never falls back to prices from the legacy listing", () => {
  for (const changed of [
    { app_store_id: "6474233312" }, { developer_id: "wrong" }, { bundle_id: "wrong" },
    { publication_eligible: true }, { published_price_count: 1 }, { review_only: true }, { review_state: null },
    { admitted_items: 3 }, { admitted_storefronts: 2 }, { candidate_items: 312 }, { candidate_storefronts: 38 },
    { inserted_observation_count: 0 }, { skipped: -1 }, { skipped_observation_count: 1 }, { inserted: "2" },
  ]) assert.deepEqual(run({ ...mixed, ...changed }), {});
  assert.deepEqual(run(mixed, "failed"), {});
});

test("the replacement job reports review items independently of legacy time-window matches", () => {
  assert.deepEqual(run(evidence), { collection_outcome:"kimi_review_only", matched_items:312, matched_storefronts:39 });
  for (const field of ["app_store_id","developer_id","review_only","publication_eligible","matched_items","matched_storefronts"]) {
    assert.equal(run({...evidence,[field]:null})?.collection_outcome, undefined);
  }
  for (const changed of [{matched_items:313},{matched_items:0},{matched_storefronts:40},{matched_storefronts:0},
    {published_price_count:1},{inserted_observation_count:2},{review_only:"true"},{publication_eligible:true}]) {
    assert.equal(run({...evidence,...changed})?.collection_outcome, undefined);
  }
  assert.equal(run(evidence,"succeeded","other"),null);
  assert.equal(run(evidence,"succeeded","kimi","pricing_page"),null);
  assert.equal(run(evidence,"failed")?.collection_outcome,undefined);
});

test("only scoped no-match events replace nearby unrelated price activity", () => {
  const legacy={app_store_id:"6474233312",collection_outcome:"no_matching_prices"};
  assert.deepEqual(run(legacy,"failed"),{collection_outcome:"no_matching_prices"});
  assert.equal(run(legacy),null);
  assert.equal(run({...legacy,app_store_id:"unknown"},"failed"),null);
  assert.deepEqual(run({...evidence,matched_items:0,matched_storefronts:0,collection_outcome:"no_matching_prices"},"failed"),
    {collection_outcome:"no_matching_prices"});
  assert.deepEqual(run({...evidence,collection_outcome:"partial_success"},"failed"),{});
});
