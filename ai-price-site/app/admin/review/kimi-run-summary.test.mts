import assert from "node:assert/strict";
import test from "node:test";
import { kimiRunSummary } from "./kimi-run-summary.ts";

const evidence = {
  app_store_id: "6826112518", developer_id: "6825736926", review_only: true,
  publication_eligible: false, collection_outcome: "kimi_review_only",
  matched_items: 312, matched_storefronts: 39, published_price_count: 0, inserted_observation_count: 0,
};
const run = (payload: unknown, status = "succeeded", product = "kimi", kind = "app_store") =>
  kimiRunSummary(product, kind, status, payload);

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
