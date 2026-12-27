import { paidApp, purchaseStorefronts } from "./software-purchase-scope.ts";

// A storefront listing can be genuine without being a current, comparable new purchase.
// These scope holds need a new identity/eligibility review; another same-price sample
// cannot clear them. See docs/current-price-scope-2026-12-27.md for sources and expiry.
export type ReferenceReason = "renewal" | "unavailable" | "addon" | "cycle" | "promo" | "capacity" | "expired" | "eligibility";
export const PRICE_MAX_AGE_MS = 14 * 86_400_000;
const paidAppMaxAge = 8 * 86_400_000;
const fourMemberFamily = new Set(["MY", "IL", "RO", "EC", "PE"]);
const unavailableKimiMarkets = new Set(
  "AE AR AU BR CA CH CL CO DE DK EG ES FR GB ID IL IN IT JP KE KR MX MY NG NL NO NZ PH PK PL SA SE SG TH TR TW US VN ZA".split(" "),
);
// Lightweight read-side list, with an exact contract test against the editorial
// registry. Do not import the full editorial graph into country and price clients.
export const renewalOnlyPlans = ["manus/basic", "manus/plus", "netflix/basic", "runwayml/unlimited", "suno/basic"] as const;
const renewalKeys = new Set<string>(renewalOnlyPlans);
// Ultimate Fan storefront visibility alone does not establish a new account can subscribe.
const ultimateFanMarkets = new Set("AU BD BT CA IN IE MV NP NZ PK LK GB US".split(" "));
const oldKimiPlans = new Set(["moderato", "allegretto", "allegro", "vivace"]);

export function comparisonHold(
  product: string, plan: string, platform: string, country: string, billing: string,
): ReferenceReason | undefined {
  if (renewalKeys.has(`${product}/${plan}`)) return "renewal";
  if (platform === "web" && product === "spotify" && plan === "family" && fourMemberFamily.has(country)) return "capacity";
  if (platform !== "ios") return;
  if (product === "crunchyroll" && plan === "ultimate-fan" && !ultimateFanMarkets.has(country)) return "eligibility";
  if (product === "kimi" && oldKimiPlans.has(plan) && unavailableKimiMarkets.has(country)) return "unavailable";
  if (product === "you-com" && (plan === "pro" || plan === "pro-yearly")) return "renewal";
  if (product === "goodnotes" && plan === "ai-pass") return "addon";
  if (billing === "monthly" && ((product === "reelshort" && plan === "subscription")
    || (product === "dramabox" && plan === "membership"))) return "cycle";
  if (product === "boomplay" && plan === "premium" && country === "KE") return "promo";
  if (product === "gemini" && plan === "plus" && country === "CA") return "capacity";
}

export function priceValidThrough(product: string, checked: number, maxAgeMs = PRICE_MAX_AGE_MS) {
  return checked + Math.min(maxAgeMs, product === "shadowrocket" ? paidAppMaxAge : PRICE_MAX_AGE_MS);
}

type Quote = {
  product: string; plan: string; billing: string; platform: string; country: string;
  quality: string; priceType: string; confidence: number; checked: number;
  amount: number; currency: string; usd: number;
};

// Use the formal check instant, never the day shown on the page, the last job
// completion, or an editorial or FX timestamp. A missing time fails closed.
export function priceDisposition(q: Quote, now: number, maxAgeMs = PRICE_MAX_AGE_MS): "current" | "invalid" | ReferenceReason {
  if (q.quality !== "verified" || q.priceType !== "list_price" || !(q.confidence >= 80)
    || !Number.isFinite(q.checked) || !Number.isFinite(now) || q.checked > now
    || !Number.isFinite(q.amount) || q.amount <= 0 || !Number.isFinite(q.usd) || q.usd <= 0
    || !/^[A-Z]{3}$/.test(q.currency) || !q.country || !q.platform || q.platform === "unknown") return "invalid";
  if (q.product === "shadowrocket" && q.platform !== "ios") return "invalid";
  const hold = comparisonHold(q.product, q.plan, q.platform, q.country, q.billing);
  if (hold) return hold;
  if (!["monthly", "weekly", "quarterly", "yearly", "lifetime", "one_time"].includes(q.billing)) return "cycle";
  return now <= priceValidThrough(q.product, q.checked, maxAgeMs) ? "current" : "expired";
}

// Prisma enum spelling and exact time are normalized before the list is compacted.
export function listingPriceDisposition(
  product: string,
  plan: { slug: string; billingCycle: string },
  price: { billingPlatform: string; priceType: string; dataQuality: string; confidenceScore: number;
    country: { code: string }; lastCheckedAt: Date | null; localPrice: unknown; currency: string; priceUsd: unknown },
  now: number, maxAgeMs = PRICE_MAX_AGE_MS,
) {
  return priceDisposition({
    product, plan: plan.slug, billing: plan.billingCycle.toLowerCase(),
    platform: price.billingPlatform.toLowerCase(), country: price.country.code.toUpperCase(),
    priceType: price.priceType.toLowerCase(), quality: price.dataQuality.toLowerCase(),
    confidence: price.confidenceScore, checked: price.lastCheckedAt?.getTime() ?? NaN,
    amount: Number(price.localPrice), currency: price.currency, usd: Number(price.priceUsd),
  }, now, maxAgeMs);
}

// Runtime settings may tighten but never loosen the public maximum.
export function publicPriceMaxAge(productSlug: string) {
  const limits = [process.env.GEOSUB_MAX_PUBLISHED_PRICE_AGE_DAYS];
  if (productSlug === "shadowrocket") limits.push(process.env.GEOSUB_MAX_APP_STORE_PRODUCT_RUN_AGE_DAYS);
  return Math.min(PRICE_MAX_AGE_MS, ...limits.filter(Boolean)
    .map(value => Number(value) * 86_400_000).filter(value => Number.isFinite(value) && value > 0));
}

// Paid app publication is authorized for one exact, jointly reviewed batch.
export function paidAppScopeValid(plan: string, billing: string, codes: readonly string[]) {
  const expected = purchaseStorefronts(paidApp.slug, paidApp.plan);
  return plan === paidApp.plan && billing === "one_time"
    && codes.length === expected.length && expected.every(code => codes.includes(code));
}
