import type { NextRequest } from "next/server";

const PUBLIC_PRICING_SHARED_CACHE_SECONDS = 5 * 60;
const PUBLIC_PRICING_STALE_WHILE_REVALIDATE_SECONDS = 10 * 60;

const publicPricingPathPattern =
  /^\/(?:zh|zh-tw|en|ja|ko|es|tr|ar|fr|it|de|pt)\/(?:ai-pricing|streaming-pricing|software-pricing)(?:\/[^/]+(?:\/[^/]+)?)?\/?$/;

export const PUBLIC_PRICING_SHARED_CACHE_CONTROL = [
  "public",
  "max-age=0",
  `s-maxage=${PUBLIC_PRICING_SHARED_CACHE_SECONDS}`,
  `stale-while-revalidate=${PUBLIC_PRICING_STALE_WHILE_REVALIDATE_SECONDS}`,
].join(", ");

export function shouldCachePublicPricingResponse(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return false;
  }

  if (request.nextUrl.search) {
    return false;
  }

  // Managed-content HTML has one CDN key. RSC/prefetch variants must not share it.
  if (request.nextUrl.pathname === "/en/ai-pricing/chatgpt" &&
      (request.headers.has("rsc") || request.headers.has("next-router-state-tree") || request.headers.has("next-router-prefetch"))) return false;
  return publicPricingPathPattern.test(request.nextUrl.pathname);
}

// Next strips Flight headers and _rsc before Proxy. Opt in only a browser
// document navigation. Fetch, prefetch and ambiguous clients use app/page.tsx.
export function isRootDocumentNavigation(request: NextRequest) {
  return request.nextUrl.pathname === "/" && !request.nextUrl.search
    && request.method === "GET"
    && request.headers.get("sec-fetch-mode") === "navigate"
    && request.headers.get("sec-fetch-dest") === "document"
    && request.headers.get("accept")?.includes("text/html") === true
    && !request.headers.has("purpose") && !request.headers.has("sec-purpose");
}
