import { DEFAULT_APP_STORE_COUNTRY_CODES } from "./app-store-country-policy.ts";

// A paid download has a separate evidence source. Other products keep the existing list.
export const paidApp = {
  slug: "shadowrocket",
  plan: "shadowrocket-one-time",
  id: "932747118",
} as const;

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
