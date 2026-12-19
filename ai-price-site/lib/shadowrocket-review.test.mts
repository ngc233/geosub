import assert from "node:assert/strict";
import test from "node:test";
import type { Client } from "pg";
import { shadowrocketCurrencies, shadowrocketPayload } from "../../geosub-backend/scripts/collect-shadowrocket-prices.mjs";
import { paidAppScope as app, purchaseSource, purchaseStorefronts } from "./software-purchase-scope.ts";
import { runShadowrocketReview } from "./shadowrocket-review.mts";

const actorId = "bbbbbbbb-0000-0000-0000-000000000002";
const command = { approvalId: "APR-TEST", batch: "fixture", actorId, digest: "a".repeat(64), reason: "Compared each fixture to the reviewed receipt",
  action: "approve-us" as const, observationIds: ["o-US"] };
const capturedAt = "2026-12-19T01:00:00.000Z";

function fakeTransaction(retained = 0) {
  const observations = purchaseStorefronts(app.slug, app.plan).map(code => {
    const currency = shadowrocketCurrencies[code];
    const sourceUrl = purchaseSource(code);
    const offer = { countryCode: code, currency, sourceUrl, contentHash: "b".repeat(64), rawPrice: 3,
      developerUrl: `https://apps.apple.com/${code.toLowerCase()}/developer/shadow-launch-technology-limited/id${app.developerId}` };
    const payload = shadowrocketPayload(offer, capturedAt, currency, { rate: 1, rate_date: "2026-12-19" }, 3);
    return { id: "o-" + code, status: "pending", currency, code, country_currency: currency,
      raw_payload: { ...payload, batch_id: "fixture", operator_id: actorId, fx_rate: 1 },
      source_url: sourceUrl, raw_price: "3.00", converted_usd: "3.00", eligible: true,
      observed_at: new Date(capturedAt) };
  });
  const history: { action: string; actor_id: string; new_value: Record<string, unknown> }[] = [];
  const previous = { action: "publish_shadowrocket", actor_id: actorId,
    new_value: { batch: "older", planId: "plan", approvalId: "APR-1111", digest: "f".repeat(64), dbUser: "owner" } };
  const audits: unknown[][] = [];
  const approvals: string[] = [];
  const visibility = { product_id: "product", plan_id: "plan", product_status: "draft", plan_status: "review" };
  const db = { query: async (sql: string, args: unknown[]) => {
    if (sql.includes("FOR UPDATE OF p,pl")) return { rows: [visibility] };
    if (sql.includes("SELECT action,actor_id,new_value")) return { rows: history };
    if (sql.includes("FOR UPDATE OF o")) return { rows: observations };
    if (sql.includes("AS reconciled")) {
      const pending = observations.slice(0, retained).filter(row => !approvals.includes(row.id));
      return { rows: [
        ...approvals.map(id => ({ id, code: id.slice(2), scoped: true, reconciled: true })),
        ...pending.map(row => ({ id: row.id, code: row.code, scoped: true, retained: true })),
      ] };
    }
    if (sql.includes("SELECT approve_price_observation")) {
      const row = observations.find(item => item.id === args[0]);
      assert.ok(row && row.status === "pending");
      row.status = "approved";
      visibility.plan_status = "published"; // SQL 054 trigger
      approvals.push(row.id);
      return { rows: [{ id: "price-" + row.code }] };
    }
    if (sql.includes("INSERT INTO audit_logs")) {
      audits.push(args);
      if (sql.includes("'product'")) {
        history.unshift({ action: String(args[1]), actor_id: actorId,
          new_value: { ...args[4] as object, dbUser: "owner" } });
      }
      return { rowCount: 1 };
    }
    if (sql.includes("UPDATE region_prices")) return { rowCount: 40 };
    if (sql.includes("UPDATE plans SET status='review'")) {
      assert.equal(visibility.plan_status, "published");
      visibility.plan_status = "review";
      return { rowCount: 1 };
    }
    if (sql.includes("UPDATE products") || sql.includes("UPDATE plans")) return { rowCount: 1 };
    if (sql.includes("SELECT id,locale FROM seo_meta") || sql.includes("UPDATE seo_meta")) return { rows: [{ locale: "en" }, { locale: "zh" }] };
    if (sql.includes("refresh_plan_affordability_metrics")) return { rows: [{ refreshed: 0 }] };
    if (sql.includes("AS has_job")) throw new Error("stop_at_in_transaction_quality_gate");
    throw new Error("Unexpected query in review fixture");
  } } as unknown as Client;
  return { db, observations, history, audits, approvals, visibility, previous };
}

test("Shadowrocket binds the owner, approval and explicit IDs, US first, then all 39, with one audit per approved ID", async () => {
  const { db, observations, audits, approvals, visibility } = fakeTransaction();
  const rest = observations.filter(row => row.code !== "US").map(row => row.id).reverse();
  const regions = { ...command, action: "approve-rest" as const, observationIds: rest };
  await assert.rejects(runShadowrocketReview(db, { ...command, actorId: "foreign" }), /invalid_offer_evidence/);
  await assert.rejects(runShadowrocketReview(db, { ...command, approvalId: "" }), /invalid_review_command/);
  await assert.rejects(runShadowrocketReview(db, { ...command, observationIds: ["o-HK"] }), /ids_mismatch/);
  await assert.rejects(runShadowrocketReview(db, regions), /us_baseline_required/);
  assert.equal(approvals.length, 0);
  await runShadowrocketReview(db, command);
  assert.equal(visibility.plan_status, "review");
  assert.deepEqual(audits[0], [actorId, "o-US", { status: "approved", batch: "fixture", digest: command.digest, approvalId: command.approvalId,
    contentHash: "b".repeat(64), promotedRegionPriceId: "price-US", country: "US", taxProfiles: false }, command.reason]);
  assert.equal((await runShadowrocketReview(db, command)).changed, false);
  await assert.rejects(runShadowrocketReview(db, { ...command, action: "publish", observationIds: observations.map(row => row.id) }), /incomplete_approvals/);
  for (const observationIds of [rest.slice(1), rest.concat("o-US"), [...rest.slice(1), rest[1]]]) {
    await assert.rejects(runShadowrocketReview(db, { ...regions, observationIds }), /ids_mismatch/);
  }
  assert.equal(audits.length, 1);
  await runShadowrocketReview(db, regions);
  assert.equal((await runShadowrocketReview(db, regions)).changed, false);
  assert.equal(visibility.plan_status, "review");
  assert.equal(new Set(approvals).size, 40);
  assert.equal(audits.length, 40);
  await assert.rejects(runShadowrocketReview(db, { ...command, action: "publish", observationIds: rest }), /ids_mismatch/);
  await assert.rejects(runShadowrocketReview(db, { ...command, action: "publish",
    observationIds: observations.map(row => row.id) }), /in_transaction_quality_gate/);
  assert.equal(audits.at(-1)?.[1], "publish_shadowrocket");
});

test("SQL 065 can annotate a pending offer, but cannot change its original anomaly reason", async () => {
  const { db, observations, approvals } = fakeTransaction();
  const sample = observations[0].raw_payload;
  const original = sample.anomaly_reason;
  Object.assign(sample, { auto_review_rule: "app_store_stability", auto_review_decision: "manual_review",
    review_note: "Pending manual review", anomaly_reason: "changed" });
  await assert.rejects(runShadowrocketReview(db, command), /invalid_offer_evidence/);
  assert.equal(approvals.length, 0);
  sample.anomaly_reason = original;
  assert.equal((await runShadowrocketReview(db, command)).changed, true);
});

test("Shadowrocket stops before promoting US if any other store's evidence is invalid", async () => {
  const { db, observations, approvals } = fakeTransaction();
  const row = observations.find(item => item.code === "HK")!;
  row.raw_payload.raw_snapshot.developerId = "foreign";
  await assert.rejects(runShadowrocketReview(db, command), /invalid_offer_evidence/);
  row.raw_payload.raw_snapshot.developerId = app.developerId;
  row.eligible = false;
  await assert.rejects(runShadowrocketReview(db, command), /invalid_offer_evidence/);
  row.eligible = true;
  row.converted_usd = "100.00";
  await assert.rejects(runShadowrocketReview(db, command), /invalid_offer_price/);
  row.converted_usd = "3.00";
  row.status = "approved";
  await assert.rejects(runShadowrocketReview(db, command), /us_baseline_required/);
  row.status = "pending";
  await assert.rejects(runShadowrocketReview(db, { ...command, batch: "other" }), /invalid_offer_evidence/);
  observations.pop();
  await assert.rejects(runShadowrocketReview(db, command), /invalid_storefront_coverage/);
  assert.equal(approvals.length, 0);
});

test("Shadowrocket refuses duplicate or foreign formal prices before the approval function can upsert", async () => {
  const { db, approvals, audits } = fakeTransaction();
  approvals.push("foreign");
  await assert.rejects(runShadowrocketReview(db, command), /promotion_mismatch/);
  assert.equal(audits.length, 0);
});

test("withdrawal binds the latest published digest and a separate emergency approval", async () => {
  const { db, observations, audits, history, visibility, previous } = fakeTransaction();
  const hide = { ...command, action: "hide" as const, batch: previous.new_value.batch,
    digest: undefined, observationIds: [] };
  observations.length = 0;
  await assert.rejects(runShadowrocketReview(db, hide), /wrong_withdrawal_batch/);
  history.push(previous);
  visibility.product_status = visibility.plan_status = "published";
  await assert.rejects(runShadowrocketReview(db, { ...hide, batch: "another" }), /wrong_withdrawal_batch/);
  assert.equal((await runShadowrocketReview(db, hide)).changed, true);
  assert.equal(audits[0][1], "hide_shadowrocket");
  assert.equal(history[0].new_value.digest, previous.new_value.digest);
  visibility.product_status = "draft";
  visibility.plan_status = "review";
  assert.equal((await runShadowrocketReview(db, hide)).changed, false);
  await assert.rejects(runShadowrocketReview(db, { ...hide, approvalId: "APR-DIFF" }), /withdrawal_mismatch/);
  await assert.rejects(runShadowrocketReview(db, { ...command, batch: hide.batch }), /withdrawn_or_superseded_batch/);
  assert.equal(audits.length, 1);
});

test("draft promotions after cancellation or withdrawal keep the SQL 054 plan hidden on upsert", async () => {
  for (const count of [1, 40]) {
    const { db, observations, visibility, approvals } = fakeTransaction(count);
    await runShadowrocketReview(db, command);
    assert.equal(visibility.plan_status, "review");
    await runShadowrocketReview(db, { ...command, action: "approve-rest",
      observationIds: observations.filter(row => row.code !== "US").map(row => row.id) });
    assert.equal(approvals.length, 40);
    assert.equal(visibility.plan_status, "review");
  }
});

test("online refresh authorizes US without changing prices, then promotes US and all 39 before commit", async () => {
  const { db, observations, visibility, history, previous, approvals, audits } = fakeTransaction(40);
  visibility.product_status = visibility.plan_status = "published";
  history.push(previous);
  const regions = { ...command, action: "approve-rest" as const,
    observationIds: observations.filter(row => row.code !== "US").map(row => row.id) };
  await assert.rejects(runShadowrocketReview(db, regions), /us_authorization_required/);
  assert.equal((await runShadowrocketReview(db, command)).changed, true);
  assert.equal((await runShadowrocketReview(db, command)).changed, false);
  assert.equal(audits.length, 1);
  assert.equal(audits[0][1], "authorize_us_shadowrocket");
  for (const invalid of [{ approvalId: "APR-DIFF" }, { digest: "0".repeat(64) }]) {
    await assert.rejects(runShadowrocketReview(db, { ...regions, ...invalid }), /authorization_mismatch/);
  }
  assert.equal(approvals.length, 0);
  // This stub deliberately fails at the real gate. The exception must propagate to the CLI transaction.
  await assert.rejects(runShadowrocketReview(db, regions), /in_transaction_quality_gate/);
  assert.equal(approvals[0], "o-US");
  assert.equal(new Set(approvals).size, 40);
  assert.equal(audits.length, 42);
  assert.equal(audits.at(-1)?.[1], "refresh_shadowrocket");
  assert.equal(visibility.plan_status, "published");
  await assert.rejects(runShadowrocketReview(db, { ...command, action: "hide",
    batch: previous.new_value.batch, observationIds: [] }), /wrong_withdrawal_batch/);
});
