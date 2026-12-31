import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { samples } from "../tests/fixtures/kimi-storefront-prices.mjs";
import { admittedReviewItems, assertReviewCatalog, isReviewStorePrice } from "./review-storefront.mjs";
import { selectBestItemPerPlan, storefrontSpec } from "./collect-app-store-prices.mjs";

const kimi = JSON.parse(readFileSync(new URL("../data/product-plan-specs.json", import.meta.url))).kimi;
const scope = kimi.review_storefront;
const spec = storefrontSpec(kimi, scope.app_store_id, scope.country_codes);

test("Kimi review rejects ambiguous aliases, wrong periods and cross-catalog identities", () => {
  assert.doesNotThrow(() => assertReviewCatalog(kimi));
  for (const corrupt of [
    plan => { plan.aliases = "Plus"; },
    plan => { plan.aliases = [""]; },
    plan => { plan.aliases = ["Moderato"]; },
    plan => { plan.aliases = ["Plus", "Go"]; },
    plan => { plan.aliases = ["Pro"]; },
    plan => { plan.slug = "cn-web-plus"; },
    plan => { plan.slug = "moderato"; },
    plan => { plan.billing_cycle = "yearly"; },
    plan => { plan.review_only = false; },
    (_, c) => { c.review_storefront.plans.pop(); },
    (_, c) => { c.review_storefront.country_codes.push("CN"); },
    (_, c) => { c.review_web.plans[0].slug = "ios-plus"; },
    (_, c) => { c.plans[0].aliases.push(" plus "); },
  ]) {
    const catalog = structuredClone(kimi);
    corrupt(catalog.review_storefront.plans[0], catalog);
    assert.throws(() => assertReviewCatalog(catalog), /review/);
  }
});

test("Kimi's admission policy fails closed on scope, identity, cycle, currency or guardrail drift", () => {
  for (const corrupt of [
    s => { s.app_store_id = kimi.app_store_id; },
    s => { s.developer_id = "0"; },
    s => { s.bundle_id = "com.moonshot.kimichat"; },
    s => { s.seller = "Other"; },
    s => { s.country_codes.pop(); },
    s => { delete s.observation_admission; },
    (_, a) => { a.country_code = "CA"; },
    (_, a) => { a.billing_platform = "web"; },
    (_, a) => { a.currency = "CAD"; },
    (_, a) => { a.plans.push({ ...a.plans[0], slug: "ios-pro" }); },
    (_, a) => { a.plans[0].slug = "ios-plus-yearly"; },
    (_, a) => { a.plans[0].item_name = "Pro"; },
    (_, a) => { a.plans[0].billing_cycle = "unknown"; },
    (_, a) => { a.plans[1].billing_cycle = "monthly"; },
    (_, a) => { a.plans[0].baseline_usd = 20; },
    (_, a) => { a.plans[0].expected_usd_min = 0; },
    (_, a) => { a.plans[1].expected_usd_max = 9999; },
  ]) {
    const catalog = structuredClone(kimi);
    corrupt(catalog.review_storefront, catalog.review_storefront.observation_admission);
    assert.throws(() => assertReviewCatalog(catalog), /review/);
  }
});

const reviewPlans = new Map(assertReviewCatalog(kimi).map(plan => [plan.slug, { ...plan, status: "review" }]));

test("only US Plus monthly and annual are admitted, even when other items have identical dollar prices", () => {
  const items = scope.plans.map(plan => ({
    name: plan.aliases[0], priceText: plan.billing_cycle === "yearly" ? "$180.99" : "$19.00",
  }));
  const { selected } = selectBestItemPerPlan(items, spec, "USD", "US");
  assert.equal(selected.size, 8);
  assert.deepEqual([...admittedReviewItems(kimi, "US", selected, reviewPlans)].map(([slug, entry]) =>
    [slug, entry.item.name, entry.planSpec.billing_cycle, entry.priceSelection.billingCycle, entry.rawPrice]), [
    ["ios-plus", "Plus", "monthly", "monthly", 19],
    ["ios-plus-yearly", "Plus Annual Plan", "yearly", "yearly", 180.99],
  ]);
  assert.equal(selected.get("ios-plus").planSpec.billing_cycle, "unknown");
  for (const code of scope.country_codes.filter(code => code !== "US")) {
    assert.equal(admittedReviewItems(kimi, code, selected, reviewPlans).size, 0, code);
  }
  assert.equal(admittedReviewItems(kimi, "US", selected, new Map()).size, 0);
  const monthlyOnly = new Map([["ios-plus", reviewPlans.get("ios-plus")]]);
  assert.deepEqual([...admittedReviewItems(kimi, "US", selected, monthlyOnly).keys()], ["ios-plus"]);
});

test("the US guard checks the whole observed billing period and never substitutes the baseline", () => {
  for (const [name, allowed, denied] of [
    ["Plus", [15.20, 18.99, 22.80], [1, 15.19, 22.81, 180.99]],
    ["Plus Annual Plan", [144.80, 199, 217.18], [15.08, 19, 144.79, 217.19, 228]],
  ]) {
    for (const amount of [...allowed, ...denied]) {
      const { selected } = selectBestItemPerPlan([{ name, priceText: "$" + amount.toFixed(2) }], spec, "USD", "US");
      const observed = admittedReviewItems(kimi, "US", selected, reviewPlans);
      assert.deepEqual([...observed.values()].map(e => e.rawPrice), allowed.includes(amount) ? [amount] : []);
    }
  }
});

test("the shared price parser and the Kimi guard agree for each reviewed market", () => {
  assert.deepEqual(samples.map(([code]) => code).sort(), [...scope.country_codes].sort());
  for (const [code, priceText, currency, amount] of [...samples, ["ID", "Rp 399ribu", "IDR", 399000]]) {
    const fallback = { AR: "ARS", KE: "KES" }[code] ?? currency;
    const selection = selectBestItemPerPlan([{ name: "Plus", priceText }], spec, fallback, code);
    const item = selection.selected.get("ios-plus");
    assert.equal(item?.rawPrice, amount, code);
    assert.equal(item.currency, currency, code);
    assert.equal(isReviewStorePrice(code, priceText, currency, amount + 1), false, code);
    assert.equal(isReviewStorePrice(code, priceText, "CNY", amount), false, code);
  }
});

test("Kimi rejects fallback guesses, malformed grouping and offer text even beside a valid price", () => {
  for (const priceText of ["19% OFF", "$19% OFF", "19 days", "19 29", "$19 29", "$1,99.00",
    "EGP 999.99", "¥49", "USD 19 / month", "19.00", "$0", "$-19", "$19.000", "$19 or $39"]) {
    const result = selectBestItemPerPlan([priceText, "$19.00"].map(text => ({ name: "Plus", priceText: text })),
      spec, "USD", "US");
    assert.deepEqual(result.invalidPlanSlugs, ["ios-plus"], priceText);
    assert.equal(result.selected.size, 0, priceText);
  }
  for (const args of [
    ["AR", "$19.00", "USD", 19], ["KE", "KSh 19", "KES", 19], ["CN", "¥49", "CNY", 49],
    ["ID", "Rp 3,999juta", "IDR", 3999], ["ID", "Rp 399ribu juta", "IDR", 399000],
    ["DE", "1,999.00 €", "EUR", 1999], ["US", "$19.00", "USD", NaN], ["US", null, "USD", 19],
  ]) assert.equal(isReviewStorePrice(...args), false, args.join(" "));
});
