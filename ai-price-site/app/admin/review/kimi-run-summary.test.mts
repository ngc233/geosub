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

const stability = {
  ...mixed, collection_outcome: "kimi_us_plus_stability", approval_id: "APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE",
  publication_eligible: true, auto_review_status: "succeeded", scheduled_run_id: "f1695ca4-fb29-4219-96df-41dd507047a4",
  review_outcome: { observed_count: 2, pending_stability_count: 2, approved_count: 0, rejected_count: 0,
    ignored_count: 0, anomaly_count: 0, published_price_count: 0, verified_country_codes: [] },
};

test("US Plus review uses scoped counts for pending, published and duplicate samples", () => {
  for (const [inserted, published] of [[2, 0], [2, 1], [2, 2], [0, 0]]) {
    const skipped = 2 - inserted;
    const summary = run({ ...stability, inserted, skipped, inserted_observation_count: inserted,
      skipped_observation_count: skipped, published_price_count: published,
      review_outcome: { ...stability.review_outcome, observed_count: inserted, approved_count: published,
        pending_stability_count: inserted - published, published_price_count: published,
        verified_country_codes: published ? ["US"] : [] } });
    assert.deepEqual(summary, {
      collection_outcome: "kimi_us_plus_stability", matched_items: 312, matched_storefronts: 39,
      admitted_items: 2, admitted_storefronts: 1, candidate_items: 310, candidate_storefronts: 39,
      observed_count: inserted, pending_observation_count: inserted - published, approved_observation_count: published,
      rejected_observation_count: 0, ignored_observation_count: 0, anomaly_observation_count: 0,
      published_price_count: published,
    });
  }
});

test("invalid US Plus receipts never claim nearby legacy activity or infer publication", () => {
  for (const changed of [
    { app_store_id: "6474233312" }, { approval_id: "wrong" }, { publication_eligible: false },
    { auto_review_status: "failed" }, { published_price_count: 2 }, { review_outcome: null }, { scheduled_run_id: null },
    { published_price_count: 1, review_outcome: { ...stability.review_outcome,
      published_price_count: 1, verified_country_codes: ["CA"] } },
    { review_outcome: { ...stability.review_outcome, observed_count: 3 } },
    { review_outcome: { ...stability.review_outcome, approved_count: 1 } },
    { review_outcome: { ...stability.review_outcome, ignored_count: "0" } },
  ]) assert.deepEqual(run({ ...stability, ...changed }), {});
  assert.deepEqual(run(stability, "failed"), {});
});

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
