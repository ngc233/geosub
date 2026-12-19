import { DEFAULT_APP_STORE_COUNTRY_CODES } from "./app-store-country-policy.ts";

// A paid download has a separate evidence source. Other products keep the existing list.
export const paidApp = {
  slug: "shadowrocket",
  plan: "shadowrocket-one-time",
  id: "932747118",
} as const;

// Paid downloads are not aliases for any recurring in-app purchase. The reviewed
// 40-storefront pilot spanned USD 2.672165–4.152408, rounded out to half dollars.
export const paidAppScope = {
  ...paidApp,
  developerId: "687237009",
  name: "Shadowrocket",
  provider: "Shadow Launch Technology Limited",
  sortOrder: 0,
  minUsd: 2.5,
  maxUsd: 4.5,
} as const;

export function isPaidAppUsd(value: number): boolean {
  return Number.isFinite(value) && value >= paidAppScope.minUsd && value <= paidAppScope.maxUsd;
}

export function purchaseStorefronts(productSlug: string, planSlug: string) {
  return productSlug === paidApp.slug && planSlug === paidApp.plan
    ? [...DEFAULT_APP_STORE_COUNTRY_CODES, "HK"] as const
    : DEFAULT_APP_STORE_COUNTRY_CODES;
}

export function overviewOwnsSearchIntent(slug: string) {
  return slug === paidApp.slug;
}

export function purchaseSource(code: string) {
  if (!/^[A-Z]{2}$/.test(code)) throw new Error("Invalid storefront");
  return `https://apps.apple.com/${code.toLowerCase()}/app/shadowrocket/id${paidApp.id}`;
}
