import test from "node:test";
import assert from "node:assert/strict";
import {sample, at, xboxId} from "./fixtures/game-offers/sample.mjs";
import {collectGameOffer} from "../scripts/collect-game-offer.mjs";

function xboxItem(data) {
  const products = data.state.core2.products;
  const sku = products.productSummaries[xboxId].preferredSkuId;
  return Object.values(products.availabilitySummaries[xboxId][sku])[0];
}
function psCart(data) {
  const cache = data.component.cache;
  return cache[cache["Product:" + data.page.productId].webctas[0].__ref];
}

test("anonymous Hong Kong standard editions have their own public buyout price and evidence", () => {
  for (const store of ["xbox","ps5"]) {
    const {result,target} = sample(store);
    assert.equal(result.purchasable_status, "available");
    assert.equal(result.public_price, "568.00");
    assert.equal(result.currency, "HKD");
    assert.equal(result.public_promotion, false);
    assert.equal(result.promo_ends_at, null);
    assert.equal(result.proof.product_id.toLowerCase(), target.store_product_id.toLowerCase());
  }
});
test("anonymous US Xbox pages without an Offer require one exact public buyout for each edition", () => {
  for (const [edition, id, price] of [["standard","9NP019G7NZXT","79.99"],["ultimate","9PN8DW2WTFF8","99.99"]]) {
    const {result} = sample("xbox-us-" + edition);
    assert.equal(result.purchasable_status, "available");
    assert.equal(result.currency, "USD");
    assert.equal(result.public_price, price);
    assert.equal(result.proof.product_id, id);
    assert.equal(result.proof.sku, "0010");
    assert.equal(result.proof.market, "US");
    assert.equal(result.proof.list, Number(price));
    assert.equal(result.proof.public_offer, null);
  }
});
test("Xbox without an Offer still requires an anonymous, exact and unrestricted purchase", () => {
  for (const [reason, edit] of [
    ["missing_evidence", d => { d.state.user.isSignedIn = true; }],
    ["region_mismatch", d => { d.state.appContext.marketInfo.market = "HK"; }],
    ["region_mismatch", d => { const page = d.structured["@graph"][0]; page.url = page.url.replace("en-US","zh-HK"); }],
    ["sku_mismatch", d => { const page = d.structured["@graph"][0]; page.url = page.url.replace("9np019g7nzxt","9pn8dw2wtff8"); }],
    ["sku_mismatch", d => { d.state.core2.products.productSummaries[xboxId].preferredSkuId = "0000"; }],
    ["sku_mismatch", d => { xboxItem(d).price.availabilityId = "unrelated"; }],
    ["parse_ambiguous", d => { d.state.core2.products.productSummaries[xboxId].productKind = "Durable"; }],
    ["parse_ambiguous", d => { d.state.core2.products.skuSummaries[xboxId]["0010"].isGamesWithGoldSku = true; }],
    ["parse_ambiguous", d => { xboxItem(d).price.eligibilityInfo.eligibility = "Subscription"; }],
    ["parse_ambiguous", d => { xboxItem(d).price.eligibilityInfo.type = "Member"; }],
    ["parse_ambiguous", d => { xboxItem(d).price.hasXPriceOffer = true; }],
    ["parse_ambiguous", d => { xboxItem(d).price.availabilityActions = ["Browse"]; }],
    ["currency_mismatch", d => { xboxItem(d).price.currency = "HKD"; }],
    ["missing_evidence", d => { delete xboxItem(d).price.listPrice; }],
    ["missing_evidence", d => { xboxItem(d).actions = ["Browse"]; }],
    ["missing_evidence", d => { xboxItem(d).actions = "NotPurchase"; }],
    ["parse_ambiguous", d => { d.structured["@graph"].push({"@type":"Offer",price:1}); }],
    ["missing_evidence", d => { d.structured["@graph"] = []; }]
  ]) {
    const {result} = sample("xbox-us-standard", edit);
    assert.equal(result.failure_reason, reason, String(edit));
    assert.equal(result.public_price, undefined);
    assert.equal(result.purchasable_status, undefined);
  }
});
test("Xbox Product URLs, offers and stock declarations cannot be bypassed as absent evidence", () => {
  const offer = edit => sample("xbox", d => edit(d.structured["@graph"][0], xboxItem(d))).result;
  assert.equal(sample("xbox").result.proof.public_offer, 568);
  assert.equal(offer(p => { delete p.offers; }).proof.public_offer, null);
  assert.equal(offer(p => { p.url = p.url.replace("zh-HK","en-US"); }).failure_reason, "region_mismatch");
  assert.equal(offer(p => { p.offers.url = p.url.replace("zh-HK","en-US"); }).failure_reason, "region_mismatch");
  assert.equal(offer(p => { p.offers.priceCurrency = "USD"; }).failure_reason, "parse_ambiguous");
  assert.equal(offer(p => { p.offers = null; }).failure_reason, "parse_ambiguous");
  assert.equal(offer(p => { p.offers["@type"] = "AggregateOffer"; }).failure_reason, "parse_ambiguous");
  const soldOut = p => { p.offers.availability = "https://schema.org/OutOfStock"; };
  assert.equal(offer(soldOut).failure_reason, "parse_ambiguous");
  assert.equal(offer((p,item) => { item.actions = []; }).failure_reason, "missing_evidence");
  const unavailable = offer((p,item) => { soldOut(p); item.actions = []; });
  assert.equal(unavailable.purchasable_status, "unavailable");
  assert.equal(unavailable.public_price, undefined);
  const duplicate = sample("xbox", d => { d.structured["@graph"].push(d.structured["@graph"][0]); });
  assert.equal(duplicate.result.failure_reason, "parse_ambiguous");
});
test("Xbox edition, upgrade and other add-on prices are present but isolated", () => {
  const {result} = sample("xbox", d => {
    const offers = Object.values(d.state.core2.products.availabilitySummaries).flatMap(s=>Object.values(s).flatMap(Object.values));
    assert.deepEqual(offers.map(x=>x.price.listPrice).sort((a,b)=>a-b), [38,140,568,708]);
    xboxItem(d).price.listPrice = 500;
    xboxItem(d).price.endDateUtc = "11/24/2026 12:00:00";
    d.structured["@graph"][0].offers.price = 500;
  });
  assert.equal(result.public_price,"500.00");
  assert.equal(result.promo_ends_at,"2026-11-24T12:00:00.000Z");
  assert.equal(sample("ps5").result.public_price,"568.00");
});
test("explicit anonymous PS upgrade ineligibility carries no price", () => {
  const {result} = sample("upgrade");
  assert.equal(result.purchasable_status,"unavailable");
  assert.deepEqual(result.proof.reasons, ["DONT_OWN"]);
  assert.equal(result.public_price,undefined);
});
test("English Hong Kong and ambiguous dollar signs are handled independently", () => {
  assert.equal(sample("ps5",d=>{d.page.locale="en-HK";d.component.overrides.locale="en-HK";},"en-HK").result.currency,"HKD");
  assert.equal(sample("ps5",d=>{psCart(d).price.currencyCode=null;}).result.failure_reason,"missing_evidence");
  assert.equal(sample("xbox",d=>{xboxItem(d).price.currency="USD";}).result.failure_reason,"currency_mismatch");
});
test("market, SKU, login, missing purchase item and conflicting public prices reject the sample", () => {
  assert.equal(sample("xbox",d=>{d.state.appContext.marketInfo.market="US";}).result.failure_reason,"region_mismatch");
  assert.equal(sample("ps5",d=>{d.page.productId="OTHER";}).result.failure_reason,"sku_mismatch");
  assert.equal(sample("xbox",d=>{d.state.user.isSignedIn=true;}).result.failure_reason,"missing_evidence");
  assert.equal(sample("xbox",d=>{xboxItem(d).skuId="0000";}).result.failure_reason,"sku_mismatch");
  assert.equal(sample("xbox",d=>{d.structured["@graph"][0].offers.price=38;}).result.failure_reason,"parse_ambiguous");
  assert.equal(sample("ps5",d=>{psCart(d).price.qualifications=["UNKNOWN"];}).result.failure_reason,"parse_ambiguous");
});
test("subscription access, targeted discounts and membership never become a public zero", () => {
  const {result}=sample("xbox", d=>{
    const products=d.state.core2.products, plain=xboxItem(d);
    const other=structuredClone(plain);
    other.availabilityId=other.price.availabilityId="member";
    other.price.eligibilityInfo.eligibility="Subscription";
    other.price.listPrice=0;
    products.availabilitySummaries[xboxId][plain.skuId].member=other;
    products.productSummaries[xboxId].includedWithPassesProductIds=["pass"];
  });
  assert.equal(result.public_price,"568.00");
  assert.equal(result.included_in_subscription,true);
  assert.equal(sample("xbox",d=>{xboxItem(d).price.hasXPriceOffer=true;}).result.failure_reason,"parse_ambiguous");
  assert.equal(sample("ps5",d=>{psCart(d).price.isTiedToSubscription=true;}).result.failure_reason,"parse_ambiguous");
});
test("duplicate unrestricted Xbox offers fail closed and elapsed promo prices do not enter review", () => {
  const duplicateItem=d=>{
    const item=structuredClone(xboxItem(d));
    item.availabilityId=item.price.availabilityId="duplicate";
    d.state.core2.products.availabilitySummaries[xboxId][item.skuId].duplicate=item;
  };
  for (const name of ["xbox","xbox-us-standard"]) {
    assert.equal(sample(name,duplicateItem).result.failure_reason,"parse_ambiguous");
  }
  const elapsed=sample("ps5",d=>{
    const p=psCart(d).price;p.discountedValue=50000;p.endTime=at;
  });
  assert.equal(elapsed.result.failure_reason,"parse_ambiguous");
});
test("PS membership buyout is optional detail and an expired or subscription-only offer preserves the public price", () => {
  for (const mode of ["buyout", "expired", "access"]) {
    const {result} = sample("ps5", data => {
      const cache = data.component.cache, product = cache["Product:" + data.page.productId];
      const member = structuredClone(psCart(data));
      member.id += ":MEMBER";
      Object.assign(member.price, {membershipType:"PS Plus", discountedValue:45400,
        isTiedToSubscription:mode === "access", endTime:mode === "expired" ? at : null});
      cache["GameCTA:" + member.id] = member;
      product.webctas.push({__ref:"GameCTA:" + member.id});
    });
    assert.equal(result.public_price,"568.00");
    assert.equal(result.member_price,mode === "buyout" ? "454.00" : undefined);
  }
});
test("HTTP rejects wrong-market redirects before making another request", async () => {
  for (const [name, from, to] of [["xbox","zh-HK","en-US"],["xbox-us-standard","en-US","zh-HK"]]) {
    const {target} = sample(name);
    let count = 0;
    const result = await collectGameOffer(target, {request:async () => {
      count++;
      return Response.redirect(target.store_url.replace(from, to), 302);
    }});
    assert.equal(result.failure_reason, "region_mismatch");
    assert.equal(count, 1);
  }
});
test("HTTP transport handles both a real response shape and a transient failure", async () => {
  const {target,html}=sample("ps5");
  const collected=await collectGameOffer(target,{request:async()=>new Response(html,{headers:{"content-type":"text/html; charset=utf-8"}})});
  assert.equal(collected.public_price,"568.00");
  const failed=await collectGameOffer(target,{request:async()=>new Response(null,{status:503})});
  assert.equal(failed.failure_reason,"fetch_error");
});
