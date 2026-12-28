import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { assertReviewCatalog, isReviewStorePrice } from "./review-storefront.mjs";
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

// One price from each verified English Apple storefront, including markets
// that use the same symbol but different currencies or digit grouping.
const samples = [
  ["US", "$1,999.00", "USD", 1999], ["CA", "$2,799.99", "CAD", 2799.99],
  ["MX", "$39,999.00", "MXN", 39999], ["BR", "R$ 12.999,00", "BRL", 12999],
  ["AR", "USD 1,999.00", "USD", 1999], ["CL", "$2.299.990", "CLP", 2299990],
  ["CO", "$ 9.999.900,00", "COP", 9999900], ["GB", "£399.99", "GBP", 399.99],
  ...["DE", "FR", "ES", "IT"].map(code => [code, "2.299,99 €", "EUR", 2299.99]),
  ["NL", "€ 2.299,99", "EUR", 2299.99], ["SE", "24 995,00 kr", "SEK", 24995],
  ["NO", "24.990,00 kr", "NOK", 24990], ["DK", "17.999,00 kr", "DKK", 17999],
  ["CH", "CHF 1,800.00", "CHF", 1800], ["PL", "9 999,99 zł", "PLN", 9999.99],
  ["TR", "₺1.999,99", "TRY", 1999.99], ["JP", "¥3,000", "JPY", 3000],
  ["KR", "￦2,990,000", "KRW", 2990000], ["TW", "NT$1,290.00", "TWD", 1290],
  ["SG", "S$ 2,999.00", "SGD", 2999], ["MY", "RM8,999.00", "MYR", 8999],
  ["TH", "฿69,900.00", "THB", 69900], ["ID", "Rp 39,999juta", "IDR", 39999000],
  ["PH", "₱ 129,900.00", "PHP", 129900], ["VN", "59.999.000đ", "VND", 59999000],
  ["IN", "₹ 199,900", "INR", 199900], ["PK", "Rs 499,900.00", "PKR", 499900],
  ["AU", "$1,499.99", "AUD", 1499.99], ["NZ", "$3,499.99", "NZD", 3499.99],
  ["AE", "AED 7,999.99", "AED", 7999.99], ["SA", "SAR 8,999.99", "SAR", 8999.99],
  ["IL", "₪5,999.90", "ILS", 5999.9], ["ZA", "R39,999.99", "ZAR", 39999.99],
  ["EG", "EGP 999.99", "EGP", 999.99], ["NG", "₦ 3,299,000.00", "NGN", 3299000],
  ["KE", "USD 2,299.99", "USD", 2299.99],
];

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
