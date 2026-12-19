import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import type { Client } from "pg";
import {
  isPaidAppUsd,
  paidAppScope as app,
  purchaseSource,
  purchaseStorefronts,
} from "../lib/software-purchase-scope.ts";
import { shadowrocketCurrencies } from "../../geosub-backend/scripts/collect-shadowrocket-prices.mjs";
import { assertPaidAppPrices, checkPaidAppCatalog, receipt, verifyPaidAppCoverage } from "./shadowrocket-quality.mts";

const catalog = {
  id: "product", name: app.name, category: "software", provider: app.provider,
  official_url: purchaseSource("US"), status: "published", has_job: false,
  plan_id: "plan", plan_slug: app.plan, plan_name: app.name, plan_status: "published",
  billing_cycle: "one_time", sort_order: 0,
};

const codes = purchaseStorefronts(app.slug, app.plan);
const facts = codes.map(code => ({ code, evidence: { batch_id: "test", fx_rate: 1 } }));
const digest = createHash("sha256").update(JSON.stringify(facts)).digest("hex");
const started = Date.parse("2026-12-18T18:00:00.000Z") * 1000;
const event = { owner: "owner", dbUser: "operator", batch: "test", digest, noted: true };
const approvedEvent = { ...event, approvalId: "APR-PILOT-1" };
type Prices = Parameters<typeof verifyPaidAppCoverage>[0];
const prices: Prices = codes.map(code => ({
  code, source_url: purchaseSource(code), currency: String(shadowrocketCurrencies[code]),
  usd: "3.00", local_price: "3.00", valid: true,
  observation_id: "observation-" + code, action: "publish_shadowrocket",
  stage: { ...event, micros: started }, inspection: { ...event, micros: started + 1 },
  intent: null, approval: { ...approvedEvent, micros: started + (code === "US" ? 2 : 3) },
  publication: { ...approvedEvent, micros: started + 4 },
  fx_time: "2026-12-18T00:00:00.000Z", fx_rate: "1",
}));
const refreshed: Prices = prices.map(row => ({
  ...row, action: "refresh_shadowrocket",
  intent: { ...approvedEvent, observationId: "observation-US", micros: started + 2 },
  approval: { ...approvedEvent, micros: started + 4 },
}));

function fixture(catalogRows: object[], priceRows = prices, evidence = facts) {
  return {
    async query(sql: string, params: string[]) {
      if (sql.includes("FROM price_observations o")) {
        assert.match(sql, /o\.raw_payload->>'batch_id'=\$3/);
        assert.deepEqual(params.slice(0, 2), [app.slug, app.plan]);
        return { rows: evidence.filter(row => row.evidence.batch_id === params[2]) };
      }
      if (sql.includes("WITH latest AS")) {
        assert.match(sql, /'publish_shadowrocket','refresh_shadowrocket','hide_shadowrocket'/);
        assert.match(sql, /ORDER BY created_at DESC FETCH FIRST 1 ROW WITH TIES/);
        assert.match(sql, /po\.raw_payload->>'batch_id' = latest\.batch/);
      }
      return { rows: sql.includes("FROM products p") ? catalogRows : priceRows };
    },
  } as unknown as Client;
}

test("the audited paid-download band is inclusive and cannot accept non-numeric amounts", () => {
  for (const amount of [2.5, 2.672165, 4.152408, 4.5]) assert.ok(isPaidAppUsd(amount));
  for (const amount of [0, 2.49, 4.51, NaN, Infinity, -Infinity]) assert.ok(!isPaidAppUsd(amount));
});

test("the original approval digest binds the FX facts but not approval status", async () => {
  const approved = facts.map(row => ({ ...row, status: "approved" }));
  assert.equal((await receipt(fixture([catalog], prices, approved), "test")).digest, digest);
  const history = facts.map(row => ({ ...row, evidence: { ...row.evidence, batch_id: "earlier" } }));
  const db = fixture([catalog], refreshed, [...history, ...approved]);
  assert.equal((await receipt(db, "test", true)).digest, digest);
  assert.equal((await receipt(db, "missing")).count, 0);
  await assertPaidAppPrices(db, 8);
  const tampered = facts.map(row => ({ ...row, evidence: { ...row.evidence, fx_rate: 2 } }));
  await assert.rejects(assertPaidAppPrices(fixture([catalog], prices, tampered), 8), /digest mismatch/);
  await assert.rejects(receipt(fixture([catalog], prices, facts.slice(1)), "test"), /partial_batch/);
});

test("cancellation preserves the batch digest and returns the rejection evidence only for rejected rows", async () => {
  function history(status: string) {
    return facts.map(row => ({
      ...row, status, evidence: { ...row.evidence, rejected_at: "2026-12-19", reject_reason: "cancelled" },
    }));
  }
  const cancelled = await receipt(fixture([catalog], prices, history("rejected")), "test");
  assert.equal(cancelled.digest, digest);
  assert.equal(cancelled.rows?.[0].evidence.reject_reason, "cancelled");
  for (const status of ["pending", "approved"]) {
    assert.notEqual((await receipt(fixture([catalog], prices, history(status)), "test")).digest, digest);
  }
});

test("no scheduled job is allowed only for the single canonical paid download", async () => {
  assert.equal(await checkPaidAppCatalog(fixture([]), false), null);
  await assert.rejects(checkPaidAppCatalog(fixture([]), true), /canonical/);
  await assert.rejects(checkPaidAppCatalog(fixture([catalog, catalog]), true), /canonical/);
  for (const changed of [
    { name: "Other" }, { provider: "Other" }, { category: "ai" },
    { official_url: purchaseSource("CA") }, { plan_slug: "plus" }, { plan_name: "Monthly" },
    { billing_cycle: "monthly" }, { sort_order: 1 }, { has_job: true }, { plan_status: "review" },
  ]) {
    await assert.rejects(checkPaidAppCatalog(fixture([{ ...catalog, ...changed }]), false), /canonical/);
  }
  const draft = fixture([{ ...catalog, status: "draft", plan_status: "review" }]);
  assert.equal((await checkPaidAppCatalog(draft, true))?.status, "draft");
  await assert.rejects(assertPaidAppPrices(draft, 8), /published/);
  await assert.rejects(assertPaidAppPrices(fixture([catalog]), NaN), /freshness/);
  await assertPaidAppPrices(fixture([catalog]), 8);
});

test("40 approvals require all storefronts in the same batch with exact sources, currencies and receipts", () => {
  verifyPaidAppCoverage(prices);
  assert.throws(() => verifyPaidAppCoverage(prices.slice(1)), /40 storefronts/);
  assert.throws(() => verifyPaidAppCoverage([...prices, prices[0]]), /40 storefronts/);
  assert.throws(() => verifyPaidAppCoverage([prices[1], ...prices.slice(1)]), /publication/);
  for (const changed of [
    { code: "CN" }, { usd: "1.50" }, { usd: "4.51" },
    { valid: false }, { source_url: purchaseSource("CA") }, { currency: "USD" },
    { fx_time: "2026-12-17T23:59:59Z" }, { fx_time: "2026-12-18T18:00:01Z" },
    { fx_time: "missing" }, { fx_rate: "2" }, { fx_rate: "0" }, { local_price: "2.80" },
  ]) {
    const altered = prices.map(row => row.code === "HK" ? { ...row, ...changed } : row);
    assert.throws(() => verifyPaidAppCoverage(altered), /evidence/);
  }
});

test("one owner may use one login, but every step must bind the inspected facts and authorization", () => {
  for (const source of [prices, refreshed]) {
    verifyPaidAppCoverage(source);
    verifyPaidAppCoverage(source.map(row => ({
      ...row, approval: { ...row.approval, dbUser: "other_audited_login" },
    })));
    for (const step of ["stage", "inspection", "approval", "publication", "intent"] as const) {
      if (step === "intent" && source === prices) continue;
      for (const change of [
        { dbUser: " " }, { owner: "other" }, { noted: false }, { batch: "other" }, { digest: "a".repeat(64) },
        ...(["stage", "inspection"].includes(step) ? [] : [{ approvalId: "APR-DIFFERENT" }]),
      ]) {
        const modified = source.map(row => row.code === "HK"
          ? { ...row, [step]: { ...row[step], ...change } } : row);
        assert.throws(() => verifyPaidAppCoverage(modified), /authorization/);
      }
    }
  }
  for (const approvalId of ["", "APR-123", "APR-lowercase", "APR-" + "A".repeat(65)]) {
    assert.throws(() => verifyPaidAppCoverage(prices.map(row => ({
      ...row, publication: { ...row.publication, approvalId }, approval: { ...row.approval, approvalId },
    }))), /publication/);
  }
});

test("latest hide blocks publication and live replacement requires prior US intent and atomic approvals", () => {
  assert.throws(() => verifyPaidAppCoverage(prices.map(row => ({ ...row, action: "hide_shadowrocket" }))), /publication/);
  assert.throws(() => verifyPaidAppCoverage(prices.map(row => ({
    ...row, inspection: { ...row.inspection, micros: started },
  }))), /sequence/);
  assert.throws(() => verifyPaidAppCoverage(prices.map(row => ({
    ...row, approval: { ...row.approval, micros: started + 2 },
  }))), /sequence/);
  for (const changed of [
    { intent: null }, { intent: { ...refreshed[0].intent!, observationId: "observation-HK" } },
    { intent: { ...refreshed[0].intent!, micros: started + 4 } },
    { approval: { ...approvedEvent, micros: started + 3 } },
    { action: "publish_shadowrocket" },
  ]) {
    assert.throws(() => verifyPaidAppCoverage(refreshed.map(row => row.code === "HK"
      ? { ...row, ...changed } : row)), /sequence/);
  }
});
