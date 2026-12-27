import assert from "node:assert/strict";
import test from "node:test";
import {
  PUBLIC_PRICING_SHARED_CACHE_CONTROL,
  shouldCachePublicPricingResponse,
  isRootDocumentNavigation,
} from "./public-response-cache.ts";

function request(method: string, pathname: string, search = "") {
  return {
    method,
    headers: new Headers(),
    nextUrl: {
      pathname,
      search,
    },
  } as never;
}

test("shared pricing cache accepts only canonical public GET and HEAD routes", () => {
  assert.equal(
    shouldCachePublicPricingResponse(request("GET", "/zh/ai-pricing")),
    true,
  );
  assert.equal(
    shouldCachePublicPricingResponse(
      request("HEAD", "/en/streaming-pricing/netflix/premium"),
    ),
    true,
  );
  for (const path of [
    "/zh/software-pricing",
    "/zh/software-pricing/goodnotes",
    "/en/software-pricing/goodnotes/pro",
  ]) {
    assert.equal(shouldCachePublicPricingResponse(request("GET", path)), true);
  }
  assert.equal(
    shouldCachePublicPricingResponse(request("GET", "/en/software-pricing/goodnotes", "?platform=web")),
    false,
  );
  assert.equal(
    shouldCachePublicPricingResponse(request("POST", "/zh/ai-pricing")),
    false,
  );
  assert.equal(
    shouldCachePublicPricingResponse(
      request("GET", "/zh/ai-pricing/chatgpt", "?plan=plus"),
    ),
    false,
  );
  assert.equal(
    shouldCachePublicPricingResponse(request("GET", "/admin/prices")),
    false,
  );
  assert.equal(
    shouldCachePublicPricingResponse(request("GET", "/api/events")),
    false,
  );
});

test("shared pricing cache keeps browsers fresh and bounds shared staleness", () => {
  assert.match(PUBLIC_PRICING_SHARED_CACHE_CONTROL, /max-age=0/);
  assert.match(PUBLIC_PRICING_SHARED_CACHE_CONTROL, /s-maxage=300/);
  assert.match(
    PUBLIC_PRICING_SHARED_CACHE_CONTROL,
    /stale-while-revalidate=600/,
  );
});


test("managed content RSC and prefetch requests never share the HTML cache key", () => {
  for (const header of ["rsc", "next-router-state-tree", "next-router-prefetch"]) {
    const input = {method:"GET",nextUrl:{pathname:"/en/ai-pricing/chatgpt",search:""},headers:new Headers({[header]:"1"})};
    assert.equal(shouldCachePublicPricingResponse(input as never),false);
  }
  assert.equal(shouldCachePublicPricingResponse(request("GET","/en/ai-pricing/chatgpt")),true);
  assert.equal(shouldCachePublicPricingResponse(request("GET","/en/ai-pricing/chatgpt","?_rsc=test")),false);
});

test("only a root HTML document gets the fast path after Next normalizes Flight headers", () => {
  const navigation = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", accept: "text/html,*/*" };
  const check = (headers: Record<string, string>, pathname = "/", search = "", method = "GET") =>
    isRootDocumentNavigation({ headers: new Headers(headers), nextUrl: { pathname, search }, method } as never);
  assert.ok(check(navigation));
  assert.ok(!check({}, "/"));
  assert.ok(!check(navigation, "/admin"));
  assert.ok(!check(navigation, "/", "?utm_source=test"));
  assert.ok(!check(navigation, "/", "", "POST"));
  assert.ok(!check(navigation, "/", "", "HEAD"));
  assert.ok(!check({ ...navigation, purpose: "prefetch" }));
  assert.ok(!check({ ...navigation, "sec-purpose": "prefetch" }));
  assert.ok(!check({ ...navigation, "sec-fetch-dest": "empty" }));
  assert.ok(!check({ ...navigation, accept: "text/x-component" }));
  assert.ok(!check({ "sec-fetch-mode": "cors", "sec-fetch-dest": "empty", accept: "*/*" }));
});
