import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as collector from "./collect-app-store-prices.mjs";
import { admittedReviewItems, assertReviewCatalog } from "./review-storefront.mjs";

const kimi = JSON.parse(readFileSync(new URL("../data/product-plan-specs.json", import.meta.url))).kimi;
const appId = "6826112518";
const developer = "6825736926";
const names = ["Plus", "Pro", "Max", "Ultra"];
const scoped = () => collector.storefrontSpec(kimi, appId, ["US", "TW"]);
const item = (name, priceText = "$19.00") => ({ name, priceText });

test("Kimi keeps historical identities and the China Web catalog out of the new iOS scope", () => {
  assert.equal(kimi.app_store_id, "6474233312");
  assert.deepEqual(kimi.plans, [
    ["Moderato", 10, 12, 35], ["Allegretto", 20, 25, 75], ["Allegro", 30, 65, 180], ["Vivace", 40, 130, 360],
  ].map(([title, sort, min, max]) => ({
    slug: title.toLowerCase(), name: "Kimi " + title,
    aliases: [title.toLowerCase(), "kimi " + title.toLowerCase()], sort_order: sort,
    price_selection_strategy: "lowest_in_expected_range", expected_monthly_usd_min: min, expected_monthly_usd_max: max,
  })));
  const web = kimi.review_web.plans;
  assert.deepEqual(web.map(p => p.slug), ["go","plus","pro","max","ultra"].map(s => "cn-web-" + s));
  assert.deepEqual(web.map(p => p.amount), [49, 99, 199, 699, 1399]);
  assert.equal(kimi.review_web.country_code, "CN");
  assert.equal(kimi.review_web.currency, "CNY");
  assert.equal(kimi.review_web.billing_cycle, "monthly");
  assert.equal(kimi.review_web.review_only, true);
  assert.ok(web.every(p => !p.aliases));
  assert.equal(collector.resolvePlanSpec(kimi, "Plus"), null);
  const spec = scoped();
  assert.equal(spec.plans.length, 8);
  const result = collector.selectBestItemPerPlan(
    ["Moderato", "Allegretto", "Allegro", "Vivace", "Go", "Andante", "Plus Weekly", "Pro 年卡",
      "Max Trial", "Ultra Monthly", "Pro+", "Kimi Plus", "Plus 年卡"].map(name => item(name)), spec, "USD", "US");
  assert.equal(result.selected.size, 0);
  assert.equal(result.unmatchedItems.length, 13);
});

test("Kimi iOS title-only and annual items stay distinct and flagged even at the same price", () => {
  const spec = scoped();
  const items = names.flatMap(name => [item(name), item(name + " Annual Plan")]);
  const { selected } = collector.selectBestItemPerPlan(items, spec, "USD", "US");
  assert.equal(selected.size, 8);
  for (const name of names) {
    for (const [suffix, cycle] of [["", "unknown"], ["-yearly", "yearly"]]) {
      const entry = selected.get("ios-" + name.toLowerCase() + suffix);
      assert.equal(entry.priceSelection.billingCycle, cycle);
      assert.equal(entry.planSpec.review_only, true);
      assert.equal(collector.evaluateObservationAnomaly({
        countryCurrency: "USD", observedCurrency: "USD", convertedUsd: 19,
        originalPriceText: entry.item.priceText, planSpec: entry.planSpec, priceSelection: entry.priceSelection,
      }).flag, true);
    }
  }
});

test("unapproved app, country or release of a review plan prevents Kimi intake", () => {
  for (const id of [kimi.app_store_id, "123", ""]) {
    assert.throws(() => collector.storefrontSpec(kimi, id, ["US"]), /identity/i);
  }
  for (const codes of [[], ["US","CN"], ["HK"], ["ZZ"]]) {
    assert.throws(() => collector.storefrontSpec(kimi, appId, codes), /scope/i);
  }
  const bad = structuredClone(kimi);
  bad.review_storefront.plans.find(p => p.slug === "ios-plus").review_only = false;
  assert.throws(() => collector.storefrontSpec(bad, appId, ["US"]), /review/i);
  const ordinary = { plans: [{ slug:"plus" }] };
  assert.equal(collector.storefrontSpec(ordinary, "123", ["US"]), ordinary);
});

test("a Kimi storefront requires the right app, country, author and visible purchase evidence", async () => {
  const url = "https://apps.apple.com/us/app/kimi/id" + appId;
  const info = { title: "In-App Purchases", items: [{ $kind:"textPair", leadingText:"Plus", trailingText:"$19" }] };
  const page = { $kind: "ShelfBasedProductPage", canonicalURL: url, isIncomplete: false,
    lockup: { adamId: appId, bundleId: "com.moonshot.kimichat-oversea" },
    developerAction: { title:"NOVASCENT PRIVATE LIMITED", destination:{
      id: developer, storefront: "us", $kind: "DeveloperPageIntent" } },
    shelfMapping: { information: { id:"information", itemCount:{type:"all"}, items:[info] } } };
  const html = "<script>" + JSON.stringify(page) + "</script>";
  const fetchPage = (body, final = url, status = 200) => collector.fetchStorefront("US", appId, url, "", "", {
    expectedDeveloper: kimi.review_storefront,
    fetchImpl: async () => ({ url: final, status, text: async () => body }),
    render: () => assert.fail("Never fall back to an unattributed page"),
  });
  assert.equal((await fetchPage(html)).items.length, 1);
  const bound = new Map(assertReviewCatalog(kimi).map(plan => [plan.slug, { ...plan, status: "review" }]));
  for (const [fields, expected] of [
    [{ billingCycle: "monthly" }, 1], [{ billing_cycle: "yearly" }, 0],
    [{ billingCycle: "monthly", subscriptionPeriod: "weekly" }, 0],
  ]) {
    const duplicate = { ...info.items[0], ...fields };
    const response = await fetchPage(html.replace(JSON.stringify(info.items), JSON.stringify([...info.items, duplicate])));
    const { selected } = collector.selectBestItemPerPlan(response.items, scoped(), "USD", "US");
    assert.equal(selected.size, 1);
    assert.equal(admittedReviewItems(kimi, "US", selected, bound).size, expected);
  }
  for (const invalid of [html.replace(developer, "0"), html.replace("NOVASCENT", "OTHER"),
    html.replace('"us"', '"ca"'), html.replace("kimichat-oversea", "kimichat"),
    html.replace(appId, kimi.app_store_id), html.replace('"adamId":"' + appId, '"adamId":"0'),
    "<!--" + html + "--><script>" + JSON.stringify(info) + "</script>",
    html.replace('"isIncomplete":false', '"isIncomplete":true')]) {
    assert.equal((await fetchPage(invalid)).transient, true);
  }
  assert.equal((await fetchPage(html, url.replace("/us/", "/ca/"))).transient, true);
  const missing = await fetchPage("", url, 404);
  assert.equal(missing.notAvailable, true);
  assert.deepEqual(missing.items, []);
});

test("replacement probes retain source evidence without enrolling any catalog or plan-country gap", () => {
  const job = { status:"active", job_config:{collector_kind:"app_store", app_store_id:appId, collector_runtime:"mjs"} };
  const oldPlans = new Map(kimi.plans.map(plan=>[plan.slug,plan]));
  assert.doesNotThrow(()=>collector.validateReviewBinding(kimi,[job],oldPlans));
  for (const bad of [[], [{...job,status:"paused"}], [job,{...job,job_config:{...job.job_config,app_store_id:kimi.app_store_id}}],
    [{...job,job_config:{...job.job_config,bundle_id:"other"}}],
    [{...job,job_config:{...job.job_config,developer_id:"other"}}],
    [{...job,job_config:{...job.job_config,collector_runtime:"ps1"}}]]) {
    assert.throws(()=>collector.validateReviewBinding(kimi,bad,oldPlans),/identity/);
  }
  const premature = new Map(oldPlans).set("ios-pro",{status:"review"});
  assert.throws(()=>collector.validateReviewBinding(kimi,[job],premature),/outside/);
  for (const plan of assertReviewCatalog(kimi)) {
    const bound = { ...plan, status: "review" };
    const plans = new Map(oldPlans).set(plan.slug, bound);
    assert.doesNotThrow(() => collector.validateReviewBinding(kimi, [job], plans));
    plans.set(plan.slug, { ...bound, status: "published" });
    assert.doesNotThrow(() => collector.validateReviewBinding(kimi, [job], plans));
    for (const bad of [{ status: "draft" }, { billing_cycle: "unknown" },
      { name: "Other Plan" }, { sort_order: 1 }]) {
      plans.set(plan.slug, { ...bound, ...bad });
      assert.throws(() => collector.validateReviewBinding(kimi, [job], plans), /identity/);
    }
  }
  const page = {status:200, finalUrl:"https://apps.apple.com/us/app/kimi/id"+appId, capturedAt:"2026-12-28T05:00:00.000Z"};
  const items = [item("Plus"),item("Pro Annual Plan","$374.99")];
  const selection = collector.selectBestItemPerPlan(items, scoped(), "USD", "US");
  const row = collector.reviewStorefrontRow({code:"US",page,selection});
  assert.equal(row.status,"available_with_prices");
  assert.equal(row.captured_at,page.capturedAt);
  assert.equal(row.final_url,page.finalUrl);
  assert.deepEqual(row.items.map(i=>[i.plan_slug,i.item_name,i.billing_cycle,i.raw_price,i.price_text,i.currency]),[
    ["ios-plus","Plus","unknown",19,"$19.00","USD"],
    ["ios-pro-yearly","Pro Annual Plan","yearly",374.99,"$374.99","USD"],
  ]);
  const empty=collector.selectBestItemPerPlan([],scoped(),"USD","US");
  assert.equal(collector.reviewStorefrontRow({code:"US",page:{...page,status:404,notAvailable:true},selection:empty}).status,"not_available");
  assert.equal(collector.reviewStorefrontRow({code:"US",page,selection:empty}).status,"available_unmatched_items");
});

test("replacement evidence refuses duplicate scopes and conflicting same-name prices", () => {
  assert.throws(()=>collector.storefrontSpec(kimi,appId,["US","US"]), /scope/);
  const copy=structuredClone(kimi);
  copy.review_storefront.plans[1].aliases=["Plus"];
  assert.throws(()=>collector.storefrontSpec(copy,appId,["US"]), /review/);
  for (const values of [[item("Plus"),item("Plus","$15.99")],[item("Plus","-$19")],[item("Plus","$19 or $39")]]) {
    const result=collector.selectBestItemPerPlan(values,scoped(),"USD","US");
    assert.deepEqual(result.invalidPlanSlugs,["ios-plus"]);
    assert.equal(result.selected.size,0);
  }
});
