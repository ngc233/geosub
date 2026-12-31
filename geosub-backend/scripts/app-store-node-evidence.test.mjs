import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateObservationAnomaly, fetchStorefront, getObservedCurrency,
  selectBestItemPerPlan,
} from "./collect-app-store-prices.mjs";
import { readEmbeddedPurchaseEvidence, readRenderedPurchaseEvidence } from "./app-store-purchase-evidence.mjs";

const gbUrl = "https://apps.apple.com/gb/iphone/app/example/id123";
const renderTime = "2025-01-01T00:00:00.000Z";
const item = (priceText) => ({ name: "Pro Monthly", priceText });
const plan = { slug: "pro", billing_cycle: "monthly", aliases: ["Pro Monthly"] };
const script = json => '<script type="application/json">' + JSON.stringify(json) + '</script>';
const purchases = (...prices) => ({
  title: "In-App Purchases",
  items: prices.map(trailingText => ({ $kind: "textPair", leadingText: "Pro Monthly", trailingText })),
});
const domOnly = "<html>App Store</html>";
const renderedPage = {
  ok: true, status: 200, finalUrl: gbUrl, items: [item("£14.99")],
  capturedAt: renderTime, parserSource: "text-pair-dom", purchaseEvidenceVerified: true,
};

async function collect({ responseUrl = gbUrl, status = 200, html = domOnly, render } = {}) {
  let renders = 0;
  const result = await fetchStorefront("GB", "123", gbUrl, "", "fixture", {
    fetchImpl: async () => ({ status, url: responseUrl, text: async () => html }),
    render: async () => { renders++; return render?.(); },
  });
  return { result, renders };
}

test("HTTP and browser successes retain the matching storefront evidence and capture time", async () => {
  const direct = await collect({ html: script(purchases("£14.99")) });
  assert.equal(direct.renders, 0);
  assert.equal(direct.result.ok, true);
  assert.equal(direct.result.finalUrl, gbUrl);
  assert.deepEqual(direct.result.items, [item("£14.99")]);
  const rendered = await collect({ render: () => renderedPage });
  assert.equal(rendered.result.ok, true);
  assert.equal(rendered.result.capturedAt, renderTime);
  assert.deepEqual(rendered.result.items, [item("£14.99")]);
});

test("both acquisition paths reject missing or wrong final URL before accepting prices", async () => {
  for (const wrong of [gbUrl.replace("/gb/", "/us/"), gbUrl.replace("123", "1234"),
    gbUrl.replace("apps.apple.com", "apps.example.org"), gbUrl.replace("https:", "http:"),
    gbUrl.replace(".com", ".com:444"), gbUrl.replace(".com", ".com@other.example"),
    gbUrl + "/reviews", "", null]) {
    const direct = await collect({ responseUrl: wrong, html: script(purchases("$19.99")) });
    assert.equal(direct.result.transient, true, String(wrong));
    assert.equal(direct.renders, 0);
    const rendered = await collect({ render: () => ({ ...renderedPage, finalUrl: wrong }) });
    assert.equal(rendered.result.transient, true, String(wrong));
    assert.deepEqual(rendered.result.items, []);
  }
});

test("only a 404 for the requested app and storefront is an availability result", async () => {
  assert.equal((await collect({ status: 404 })).result.notAvailable, true);
  assert.equal((await collect({ status: 404, responseUrl: gbUrl.replace("/gb/", "/us/") })).result.transient, true);
  assert.equal((await collect({ render: () => ({ ...renderedPage, status: 404, ok: false }) })).result.notAvailable, true);
  for (const status of [204, 302, 403, 408, 425, 429, 500, 503]) {
    const direct = await collect({ status });
    assert.equal(direct.result.transient, true);
    assert.equal(direct.renders, 0);
    assert.equal((await collect({ render: () => ({ ...renderedPage, status, ok: false }) })).result.transient, true);
  }
});

test("renderer errors, incomplete output and unsupported empty pages cannot confirm a storefront", async () => {
  for (const output of [null, { ...renderedPage, ok: false }, { ...renderedPage, items: null },
    { ...renderedPage, items: [{ name: "Pro Monthly" }] }, { ...renderedPage, items: [] },
    { ...renderedPage, items: [], hasInAppPurchasesSection: true },
    { ...renderedPage, purchaseEvidenceVerified: false },
    { ...renderedPage, capturedAt: undefined }, { ...renderedPage, capturedAt: "2025-01-01" },
    { ...renderedPage, capturedAt: "2999-01-01T00:00:00Z" }]) {
    assert.equal((await collect({ render: () => output })).result.transient, true);
  }
  assert.equal((await collect({ render: () => { throw new SyntaxError("Invalid renderer JSON"); } })).result.transient, true);
  assert.equal((await collect({ render: () => ({ ...renderedPage, items: [], confirmedNoIap: true }) })).result.ok, true);
  assert.equal((await collect({ html: script(purchases()) })).result.confirmedNoIap, true);
  const information = { $kind: "ShelfBasedProductPage", isIncomplete: false, canonicalURL: gbUrl,
    shelfMapping: { information: { id: "information", itemCount: { type: "all" }, items: [{ title: "Size" }, { title: "Seller" }] } } };
  assert.equal((await collect({ html: script(information) })).result.confirmedNoIap, true);
  for (const damaged of [
    { title: "In-App Purchases", items: [{ $kind: "unknownPrice" }] },
    { title: "In-App Purchases", items: [...purchases("£10").items, { $kind: "unknownPrice" }] },
    { title: "In-App Purchases", items: [...purchases("£10").items, { $kind: "textPair", leadingText: "Plus" }] },
    { title: "In-App Purchases", items: [{ textPairs: [["Pro", null]] }] },
  ]) {
    for (const html of [script({ information, damaged }), script(damaged) + script(information),
      script(information) + script(damaged), script(purchases("£10")) + script(damaged)]) {
      assert.equal((await collect({ html })).result.transient, true);
    }
  }
  for (const page of [{ ...information, isIncomplete: true }, { ...information, canonicalURL: gbUrl.replace("/gb/", "/us/") }]) {
    assert.equal((await collect({ html: script(page) })).result.transient, true);
  }
  const broken = '<script>{"title":"In-App Purchases",oops}</script>';
  assert.equal((await collect({ html: script(information) + broken })).result.transient, true);
});

test("only the purchase section supplies candidates without duplicating a second serialization", () => {
  const unrelated = { ...purchases("$2.00"), title: "Other" };
  const expected = [item("$10.00"), item("$14.00")];
  const html = script({ sections: [unrelated, purchases("$10.00", "$14.00")] });
  assert.deepEqual(readEmbeddedPurchaseEvidence(html + html).items, expected);
  assert.equal(readEmbeddedPurchaseEvidence(script(unrelated)), null);
  assert.equal(readEmbeddedPurchaseEvidence("<!--" + html + "-->"), null);
  assert.equal(readEmbeddedPurchaseEvidence('<script>{"title":"In-App Purchases",oops}</script>').invalid, true);
  assert.equal(readEmbeddedPurchaseEvidence(script({ title: "In-App Purchases", items: [{ $kind: "newItemKind" }] })).invalid, true);
});

test("browser reads only the matching dt/dd and rejects any incomplete purchase row", () => {
  function term(label, rows, text = "") {
    const pairs = rows.filter(Array.isArray).map(cells => ({
      querySelectorAll: () => cells.map(textContent => ({ textContent })),
    }));
    const list = rows.map(row => ({ querySelector: () => Array.isArray(row) || row === "button" ? {} : null }));
    return { textContent: label, nextElementSibling: {
      tagName: "DD", textContent: text, querySelectorAll: selector => selector === "li" ? list : pairs,
    } };
  }
  const info = [term("Seller", [["Pro Monthly", "$1"]]), term("Size", [["App size", "10 MB"]])];
  const read = (...headings) => readRenderedPurchaseEvidence({ querySelectorAll: () => [...info, ...headings] });
  assert.equal(read(), null);
  assert.deepEqual(read(term("In-App Purchases", [["Pro Monthly", "$14"], "button"])).items, [item("$14")]);
  for (const rows of [[["Pro Monthly","$14"], "new kind"], [["Pro Monthly","$14"], ["Basic", ""]],
    [["Basic", "not parsed"]], []]) {
    assert.equal(read(term("In-App Purchases", rows, "Yes")).invalid, true);
  }
  assert.deepEqual(read(term("In-App Purchases", [], "No")).items, []);
});

test("dollar prefixes require a letter boundary and retain explicit currency ahead of storefront fallback", () => {
  for (const [s, expected] of Object.entries({
    "CA$29/mo":"CAD", "C$29":"CAD", "USD19.99":"USD", "US$19":"USD", "US $19":"USD",
    "A$10":"AUD", "S$10":"SGD", "R$10":"BRL", "NT$10":"TWD",
    "HK$10":"HKD", "NZ$10":"NZD", "MX$10":"MXN", "EG£249.99":"EGP",
    "XCA$29":"GBP", "XUS$10":"GBP", "XUSD 10":"GBP", "$10":"GBP",
  })) assert.equal(getObservedCurrency(s, "GBP"), expected, s);
});

test("observations keep counts per distinct currency and amount and flag tied winners", () => {
  function choose(prices) {
    const { selected } = selectBestItemPerPlan(prices.map(item), { plans: [plan] }, "USD");
    const entry = selected.get("pro");
    const anomaly = evaluateObservationAnomaly({
      planSpec: plan, countryCurrency: "USD", convertedUsd: 10, observedCurrency: entry.currency,
      originalPriceText: entry.item.priceText, priceSelection: entry.priceSelection,
    });
    return { ...entry.priceSelection, anomaly };
  }
  const tie = choose(["$14", "$10"]);
  assert.deepEqual(tie.variants, [{ currency: "USD", rawPrice: 10, count: 1 }, { currency: "USD", rawPrice: 14, count: 1 }]);
  assert.equal(tie.selectedCount, 1);
  assert.equal(tie.runnerUpCount, 1);
  assert.equal(tie.selectedRawPrice, 10);
  assert.equal(tie.variantCount, 2);
  assert.equal(tie.billingCycle, "monthly");
  assert.equal(tie.anomaly.flag, true);
  assert.equal(tie.anomaly.identitySignal, "same_page_price_ambiguity");
  assert.match(tie.anomaly.reason, /ambiguous.*prices/i);
  const mode = choose(["$14.00", "$10", "$14"]);
  assert.equal(mode.selectedRawPrice, 14);
  assert.equal(mode.selectedCount, 2);
  assert.equal(mode.runnerUpCount, 1);
  assert.equal(mode.anomaly.flag, false);
  assert.equal(mode.anomaly.identitySignal, undefined);
  assert.equal(choose(["US$10", "CA$10"]).anomaly.flag, true);
  const invalid = selectBestItemPerPlan([item("Unavailable")], { plans:[plan] }, "USD");
  assert.deepEqual(invalid.invalidPlanSlugs, ["pro"]);
});
