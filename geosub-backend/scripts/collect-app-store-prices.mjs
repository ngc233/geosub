#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { matchesStorefront, readEmbeddedPurchaseEvidence } from "./app-store-purchase-evidence.mjs";
import {
  admittedReviewItems, assertIsolatedReviewHistory, assertReviewCatalog, assertScheduledReviewRun,
  isReviewStorePrice, kimiApproval, matchesReviewPlan,
} from "./review-storefront.mjs";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveExchangeRatePlan } from "./exchange-rate-sync-core.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(backendDir, "..");
const planSpecsPath = path.join(backendDir, "data", "product-plan-specs.json");
const rendererPath = path.join(__dirname, "render-app-store-prices.mjs");

const DEFAULT_COUNTRIES = [
  "US", "CA", "MX", "BR", "AR", "CL", "CO",
  "GB", "DE", "FR", "ES", "IT", "NL", "SE", "NO", "DK", "CH", "PL", "TR",
  "JP", "KR", "TW", "SG", "MY", "TH", "ID", "PH", "VN", "IN", "PK",
  "AU", "NZ", "AE", "SA", "IL", "ZA", "EG", "NG", "KE",
];

const DEFAULT_CURRENCY_BY_COUNTRY = {
  US: "USD", CA: "CAD", MX: "MXN", BR: "BRL", AR: "ARS", CL: "CLP", CO: "COP",
  GB: "GBP", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR",
  SE: "SEK", NO: "NOK", DK: "DKK", CH: "CHF", PL: "PLN", TR: "TRY",
  JP: "JPY", KR: "KRW", TW: "TWD", SG: "SGD", MY: "MYR", TH: "THB",
  ID: "IDR", PH: "PHP", VN: "VND", IN: "INR", PK: "PKR",
  AU: "AUD", NZ: "NZD", AE: "AED", SA: "SAR", IL: "ILS", ZA: "ZAR",
  EG: "EGP", NG: "NGN", KE: "KES",
};

const DEFAULT_USER_AGENT =
  "GeoSubPriceResearch/2.8 (+https://geosub.org/data-sources; contact: https://geosub.org/zh/contact)";

export function parseArgs(argv) {
  const map = new Map();
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (!key?.startsWith("--")) continue;
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      map.set(key.slice(2), next);
      i += 1;
    } else {
      map.set(key.slice(2), "true");
    }
  }
  return map;
}

export function normalizePlanMatchText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replaceAll("+", " plus ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function parsePriceNumber(priceText) {
  if (!priceText) return null;
  let normalized = String(priceText)
    .replace(/&nbsp;/gi, " ")
    .replace(/[\u00A0\u202F]/g, " ");
  normalized = normalized.replace(/(?<=[0-9])[^0-9.,]+(?=[0-9])/g, " ");
  const matches = normalized.match(/[0-9](?:[0-9\s.,]*[0-9])?/g) || [];
  const numberTextRaw = matches.sort((a, b) => b.length - a.length)[0]?.trim();
  if (!numberTextRaw) return null;

  const lower = normalized.toLowerCase();
  let multiplier = 1;
  if (lower.includes("ribu")) multiplier = 1000;
  else if (lower.includes("juta")) multiplier = 1000000;

  let numberText = numberTextRaw.replace(/\s+/g, " ");
  const lastDot = numberText.lastIndexOf(".");
  const lastComma = numberText.lastIndexOf(",");
  let decimalSeparator = null;

  if (multiplier > 1 && lastComma >= 0 && lastDot < 0) decimalSeparator = ",";
  else if (multiplier > 1 && lastDot >= 0 && lastComma < 0) decimalSeparator = ".";
  else if (lastDot >= 0 && lastComma >= 0) decimalSeparator = lastDot > lastComma ? "." : ",";
  else if (lastDot >= 0) {
    const digitsAfter = numberText.length - lastDot - 1;
    if (digitsAfter > 0 && digitsAfter <= 2) decimalSeparator = ".";
  } else if (lastComma >= 0) {
    const digitsAfter = numberText.length - lastComma - 1;
    if (digitsAfter > 0 && digitsAfter <= 2) decimalSeparator = ",";
  }

  if (decimalSeparator === null) {
    numberText = numberText.replace(/[ .,]/g, "");
  } else if (decimalSeparator === ".") {
    numberText = numberText.replace(/[ ,]/g, "");
  } else {
    numberText = numberText.replace(/[ .]/g, "").replace(",", ".");
  }

  const parsed = Number(numberText);
  return Number.isFinite(parsed) ? parsed * multiplier : null;
}

const DOLLAR_CURRENCIES = {
  US: "USD", CA: "CAD", C: "CAD", AU: "AUD", A: "AUD", SG: "SGD", S: "SGD",
  BR: "BRL", R: "BRL", NT: "TWD", HK: "HKD", NZ: "NZD", MX: "MXN",
};
const EXPLICIT_USD = /(?<![A-Z])(?:USD(?![A-Z])|US\s*\$)/;

export function getObservedCurrency(priceText, fallbackCurrency) {
  const upper = String(priceText || "").replace(/&nbsp;/gi, " ").toUpperCase();
  const dollar = upper.match(/(?<![A-Z])(US|CA|AU|SG|BR|NT|HK|NZ|MX|C|A|S|R)\s*\$/);
  if (dollar) return DOLLAR_CURRENCIES[dollar[1]];
  const isoCode = upper.match(/(?<![A-Z])(USD|CAD|AUD|SGD|BRL|TWD|HKD|NZD|MXN)(?![A-Z])/);
  if (isoCode) return isoCode[1];
  if (/(?<![A-Z])(?:EG|E)£/.test(upper)) return "EGP";
  if (/\bEUR\b|€/.test(upper)) return "EUR";
  if (/\bGBP\b|£/.test(upper)) return "GBP";
  if (/\bJPY\b|¥|￥/.test(upper) && fallbackCurrency !== "CNY") return "JPY";
  if (/₹|\bINR\b/.test(upper)) return "INR";
  if (/₺|\bTRY\b/.test(upper)) return "TRY";
  if (/₩|\bKRW\b/.test(upper)) return "KRW";
  if (/₦|\bNGN\b/.test(upper)) return "NGN";
  if (/₫|\bVND\b/.test(upper)) return "VND";
  if (/₱|\bPHP\b/.test(upper)) return "PHP";
  if (/฿|\bTHB\b/.test(upper)) return "THB";
  if (/CHF/.test(upper)) return "CHF";
  return (fallbackCurrency || "USD").toUpperCase();
}

// A replacement app is an explicit review job. Never fall back to its predecessor,
// interpret website-only plans as IAPs or record them as absent in the new app.
export function storefrontSpec(catalog, appId, countryCodes) {
  const scope = catalog.review_storefront;
  if (!scope) return catalog;
  if (appId !== scope.app_store_id || appId === catalog.app_store_id) {
    throw new Error("Collector identity mismatch for the replacement App Store listing.");
  }
  if (!countryCodes.length || new Set(countryCodes).size !== countryCodes.length ||
      !countryCodes.every(code => scope.country_codes.includes(code))) {
    throw new Error("Requested countries outside the reviewed storefront scope.");
  }
  assertReviewCatalog(catalog);
  return { ...scope, review_storefront: scope, exact_plan_aliases: true };
}

// A replacement job must never enroll other review items or refresh the
// predecessor's availability. Only separately provisioned US plans can bind.
export function validateReviewBinding(catalog, jobs, plansBySlug) {
  const scope = catalog.review_storefront;
  const admitted = assertReviewCatalog(catalog);
  if (!jobs.some(job => job.status === "active") || jobs.some(({ job_config: job }) =>
    job.collector_kind !== "app_store" || job.app_store_id !== scope.app_store_id || job.collector_runtime !== "mjs" ||
    (Object.hasOwn(job, "developer_id") && job.developer_id !== scope.developer_id) ||
    (Object.hasOwn(job, "bundle_id") && job.bundle_id !== scope.bundle_id))) {
    throw new Error("Collector identity mismatch: replacement storefront has no exclusive job binding.");
  }
  if (scope.plans.some(plan => plansBySlug.has(plan.slug) && !admitted.some(p => p.slug === plan.slug)) ||
      catalog.plans.some(plan => !plansBySlug.has(plan.slug))) {
    throw new Error("Unapproved replacement proposals must stay outside the legacy plan catalog.");
  }
  for (const plan of admitted) {
    const row = plansBySlug.get(plan.slug);
    if (row && !matchesReviewPlan(row, plan)) {
      throw new Error("Collector identity mismatch: Kimi plan requires its exact review binding.");
    }
  }
  return admitted.filter(plan => plansBySlug.has(plan.slug)).map(plan => plansBySlug.get(plan.slug).id);
}

export function reviewStorefrontRow({code, page, selection, admitted = new Map()}) {
  const items = [...selection.selected.values()].map(({planSpec, item, rawPrice, currency}) => ({
    plan_slug: planSpec.slug, item_name: item.name, admitted: admitted.has(planSpec.slug),
    billing_cycle: admitted.get(planSpec.slug)?.planSpec.billing_cycle ?? planSpec.billing_cycle,
    raw_price: rawPrice, price_text: item.priceText, currency,
  }));
  return {
    country_code: code, http_status: page.status, final_url: page.finalUrl, captured_at: page.capturedAt,
    status: page.notAvailable ? "not_available" : items.length ? "available_with_prices" : "available_unmatched_items",
    items,
  };
}

export function resolvePlanSpec(productSpec, itemName) {
  if (!productSpec || !Array.isArray(productSpec.plans)) return null;
  if (productSpec.review_storefront) {
    if (productSpec.app_store_id !== productSpec.review_storefront.app_store_id) return null;
    return productSpec.plans.find(p => p.aliases.includes(itemName)) ?? null;
  }
  const normalizedItem = normalizePlanMatchText(itemName);
  if (!normalizedItem) return null;

  for (const plan of productSpec.plans) {
    for (const alias of plan.aliases || []) {
      if (normalizePlanMatchText(alias) === normalizedItem) {
        return plan;
      }
    }
  }
  return null;
}

export function evaluateObservationAnomaly({
  countryCurrency,
  observedCurrency,
  convertedUsd,
  originalPriceText,
  planSpec,
  priceSelection,
}) {
  const reasons = [];
  if (priceSelection?.variantCount > 1 && priceSelection.selectedCount === priceSelection.runnerUpCount) {
    reasons.push("Ambiguous App Store prices: different prices have tied counts for this plan on the same page.");
  }
  if (planSpec?.review_only === true) {
    reasons.push("This new plan requires manual identity and regional price review before publication.");
  }
  if (Number.isFinite(convertedUsd) && convertedUsd < 1) {
    reasons.push("Converted App Store price is below 1 USD. Check whether the price text or currency was parsed incorrectly.");
  }
  const upperText = String(originalPriceText || "").replace(/&nbsp;/gi, " ").toUpperCase();
  if (EXPLICIT_USD.test(upperText) && observedCurrency !== "USD") {
    reasons.push(`Original App Store price text contains USD, but the observation currency is ${observedCurrency}.`);
  }
  if (observedCurrency === "USD" && countryCurrency !== "USD" && !EXPLICIT_USD.test(upperText)) {
    reasons.push("Parsed currency is USD for a non-USD storefront, but the original price text did not explicitly contain USD.");
  }
  if (
    Number.isFinite(convertedUsd) &&
    Number.isFinite(planSpec?.expected_monthly_usd_min) &&
    Number.isFinite(planSpec?.expected_monthly_usd_max)
  ) {
    const tol = Number.isFinite(planSpec.expected_range_tolerance_percent)
      ? Math.max(0, planSpec.expected_range_tolerance_percent) / 100
      : 0.03;
    const min = Math.max(0, planSpec.expected_monthly_usd_min * (1 - tol));
    const max = planSpec.expected_monthly_usd_max * (1 + tol);
    if (convertedUsd < min) {
      reasons.push(`Converted App Store price is below the expected range for ${planSpec.slug}.`);
    }
    if (convertedUsd > max) {
      reasons.push(`Converted App Store price is above the expected range for ${planSpec.slug}.`);
    }
  }
  return { flag: reasons.length > 0, reason: reasons.length > 0 ? reasons.join(" ") : null };
}

export function extractIapItemsFromHtml(html) {
  return readEmbeddedPurchaseEvidence(html)?.items ?? [];
}

function getAppStoreUrl(countryCode, appId, configuredUrl) {
  const cc = countryCode.toLowerCase();
  let url = new URL(`https://apps.apple.com/${cc}/app/id${appId}`);
  if (configuredUrl && URL.canParse(configuredUrl)) {
    const candidate = new URL(configuredUrl);
    candidate.pathname = candidate.pathname.replace(/^\/(?:[a-z]{2}\/)?/i, `/${cc}/`);
    if (matchesStorefront(candidate.href, cc, appId)) url = candidate;
  }
  if (!url.searchParams.has("l")) url.searchParams.set("l", "en-US");
  return url.href;
}

function renderStorefront({ countryCode, appId, url, chromePath, userAgent }) {
  const args = [rendererPath, "--country", countryCode, "--app-id", appId, "--url", url, "--user-agent", userAgent, "--verify-purchase-section"];
  if (chromePath) args.push("--chrome-path", chromePath);
  const result = spawnSync(process.execPath, args, { encoding: "utf8", timeout: 120000 });
  if (result.status !== 0) throw new Error("App Store renderer failed.");
  return JSON.parse(result.stdout);
}

export async function fetchStorefront(countryCode, appId, configuredUrl, chromePath, userAgent,
  { fetchImpl = fetch, render = renderStorefront, expectedDeveloper } = {}) {
  const url = getAppStoreUrl(countryCode, appId, configuredUrl);
  const page = { url, finalUrl: null, status: null, items: [], parserVersion: "app-store-html-iap-v2" };
  try {
    const res = await fetchImpl(url, {
      headers: { "User-Agent": userAgent, "Accept-Language": "en-US,en;q=0.9" },
      signal: AbortSignal.timeout(25000),
    });
    page.status = res.status;
    page.finalUrl = res.url;
    if (!matchesStorefront(res.url, countryCode, appId)) return { ...page, ok: false, transient: true };
    if (res.status === 404) return { ...page, ok: false, notAvailable: true, capturedAt: new Date().toISOString() };
    if (res.status !== 200) return { ...page, ok: false, transient: true };

    const html = await res.text();
    const evidence = readEmbeddedPurchaseEvidence(html, countryCode, appId, expectedDeveloper);
    // A second, rendered request cannot inherit this response's seller identity.
    if (expectedDeveloper && !evidence?.items?.length) return { ...page, ok: false, transient: true };
    if (evidence?.invalid) return { ...page, ok: false, transient: true };
    if (evidence) return { ...page, ...evidence, ok: true, capturedAt: new Date().toISOString() };

    const rendered = await render({ countryCode, appId, url, chromePath, userAgent });
    page.finalUrl = rendered.finalUrl;
    page.status = rendered.status;
    page.parserVersion = `app-store-rendered-${rendered.parserSource || "dom"}`;
    if (!matchesStorefront(page.finalUrl, countryCode, appId)) return { ...page, ok: false, transient: true };
    if (page.status === 404) return { ...page, ok: false, notAvailable: true, capturedAt: new Date().toISOString() };

    const hasCaptureTime = typeof rendered.capturedAt === "string"
      && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/.test(rendered.capturedAt)
      && Date.parse(rendered.capturedAt) <= Date.now();
    const validItems = Array.isArray(rendered.items) && rendered.items.every(item =>
      typeof item?.name === "string" && item.name.trim() && typeof item.priceText === "string" && item.priceText.trim());
    if (page.status === 200 && rendered.ok === true && hasCaptureTime && validItems
      && rendered.purchaseEvidenceVerified === true && (rendered.items.length > 0 || rendered.confirmedNoIap === true)) {
      return { ...page, ok: true, items: rendered.items, capturedAt: rendered.capturedAt };
    }
  } catch {
    // A failed page read, renderer exit or invalid JSON leaves this storefront retryable.
  }
  return { ...page, ok: false, transient: true };
}

function loadEnvFile(filePath) {
  let text = "";
  try {
    text = readFileSync(filePath, "utf8");
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const sep = trimmed.indexOf("=");
    if (sep <= 0) continue;
    const key = trimmed.slice(0, sep).trim();
    let value = trimmed.slice(sep + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

async function openDbClientIfNeeded(dryRun) {
  loadEnvFile(path.join(repoRoot, "ai-price-site", ".env.local"));
  loadEnvFile(path.join(repoRoot, "ai-price-site", ".env"));
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    if (dryRun) return null;
    throw new Error("DATABASE_URL is required when running without --dry-run.");
  }
  const frontendDir = process.env.GEOSUB_FRONTEND_DIR || path.join(repoRoot, "ai-price-site");
  const requireFromSite = createRequire(path.join(frontendDir, "package.json"));
  const { Client } = requireFromSite("pg");
  const client = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 10000 });
  await client.connect();
  return client;
}

async function loadFxRates(client, currencies) {
  const rates = new Map([["USD", { rate: 1, rateDate: new Date().toISOString().slice(0, 10) }]]);
  const quotes = [...currencies].filter((currency) => currency !== "USD");
  if (quotes.length === 0) return rates;

  if (client) {
    const { rows } = await client.query(
      `SELECT DISTINCT ON (quote_currency) quote_currency, rate::float8 AS rate, rate_date::text AS rate_date
       FROM latest_exchange_rates
       WHERE base_currency = 'USD' AND quote_currency = ANY($1::text[])
         AND fetched_at >= NOW() - INTERVAL '18 hours' AND rate > 0
       ORDER BY quote_currency, fetched_at DESC, rate_date DESC`,
      [quotes],
    );
    for (const row of rows) {
      if (Number.isFinite(row.rate) && row.rate > 0) {
        rates.set(row.quote_currency, { rate: row.rate, rateDate: row.rate_date });
      }
    }
  }

  const missing = quotes.filter((currency) => !rates.has(currency));
  if (missing.length === 0) return rates;
  const plan = await resolveExchangeRatePlan({
    quoteCurrencies: missing,
    async fetchJson(url, provider) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        const date = provider === "frankfurter" ? data.date : data.time_last_update_utc;
        if (!Number.isFinite(Date.parse(date)) || (data.base || data.base_code) !== "USD") {
          throw new Error("Invalid USD exchange-rate response");
        }
        return data;
      } catch (error) {
        console.warn(`FX lookup failed for ${provider}: ${error.message}`);
        // Preserve usable rows from the other provider if one request fails.
        return null;
      }
    },
  });
  for (const { quote, rate, rateDate } of plan.rows) rates.set(quote, { rate, rateDate });
  return rates;
}

async function recordPlanAvailability(client, context, country, canonicalPlans, selected, capturedAt) {
  const planIds = [];
  const foundIds = [];
  for (const plan of canonicalPlans) {
    const row = context.plansBySlug.get(plan.slug);
    if (!row) continue;
    planIds.push(row.id);
    if (selected.has(plan.slug)) foundIds.push(row.id);
  }
  if (foundIds.length === 0) return;
  await client.query(
    `INSERT INTO app_store_plan_availability_checks AS existing
       (product_id, plan_id, country_id, billing_platform, status, consecutive_missing_count, reason, checked_at, last_seen_at)
     SELECT $1, plan_id, $2, 'ios', CASE WHEN found THEN 'available' ELSE 'pending_absence' END,
       CASE WHEN found THEN 0 ELSE 1 END,
       CASE WHEN found THEN 'Canonical plan was present on the public App Store page.'
            ELSE 'Canonical plan was not shown on the public App Store page; complete availability is unknown.' END,
       $5::timestamptz, CASE WHEN found THEN $5::timestamptz END
     FROM (SELECT id AS plan_id, id = ANY($4::uuid[]) AS found FROM unnest($3::uuid[]) AS id) AS plans
     ORDER BY plan_id
     ON CONFLICT (plan_id, country_id, billing_platform) DO UPDATE
     SET status = EXCLUDED.status, reason = EXCLUDED.reason, checked_at = EXCLUDED.checked_at,
         consecutive_missing_count = CASE WHEN EXCLUDED.status = 'available' THEN 0 ELSE existing.consecutive_missing_count + 1 END,
         last_seen_at = COALESCE(EXCLUDED.last_seen_at, existing.last_seen_at)
     WHERE EXCLUDED.checked_at > existing.checked_at OR
       (EXCLUDED.checked_at = existing.checked_at AND EXCLUDED.status = 'available' AND existing.status <> 'available')`,
    [context.product.id, country.id, planIds, foundIds, capturedAt],
  );
}

const CONSUMABLE_IAP_RE = /\b(coins?|credits?|tokens?|gems?|diamonds?|top[- ]?up|pack|bundle\s*\d+|points?|stars?|hearts?|energy|boosts?)\b/i;

export function recordUnmatchedPlanCandidate(unmatchedMap, { name, country, priceText }) {
  const trimmedName = String(name || "").trim();
  if (!trimmedName || CONSUMABLE_IAP_RE.test(trimmedName)) return;
  const key = normalizePlanMatchText(trimmedName);
  if (!key) return;
  let entry = unmatchedMap.get(key);
  if (!entry) {
    entry = { name: trimmedName, countries: new Set(), sample_price: String(priceText || "").trim(), count: 0 };
    unmatchedMap.set(key, entry);
  }
  entry.count += 1;
  if (country) entry.countries.add(String(country).toUpperCase());
}

export function summarizeUnmatchedPlanCandidates(unmatchedMap, limit = 25) {
  return [...unmatchedMap.values()]
    .sort((a, b) => b.countries.size - a.countries.size || b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((entry) => ({
      name: entry.name,
      countries: [...entry.countries].sort(),
      country_count: entry.countries.size,
      sample_price: entry.sample_price,
      count: entry.count,
    }));
}

export function selectBestItemPerPlan(items, productSpec, countryCurrency, countryCode) {
  const buckets = new Map();
  const unmatchedItems = [];
  const invalidPlanSlugs = new Set();
  let matchedCount = 0;
  let ignoredCount = 0;

  for (const item of items) {
    const planSpec = resolvePlanSpec(productSpec, item.name);
    if (!planSpec) {
      ignoredCount += 1;
      unmatchedItems.push(item);
      continue;
    }
    const rawPrice = parsePriceNumber(item.priceText);
    const currency = getObservedCurrency(item.priceText, countryCurrency);
    const invalidReview = productSpec?.review_storefront && !isReviewStorePrice(countryCode, item.priceText, currency, rawPrice);
    if (invalidReview || !Number.isFinite(rawPrice) || rawPrice <= 0) {
      ignoredCount += 1;
      invalidPlanSlugs.add(planSpec.slug);
      continue;
    }
    matchedCount += 1;
    const variants = buckets.get(planSpec.slug) || new Map();
    const key = `${currency}:${rawPrice}`;
    const variant = variants.get(key) || { item, planSpec, rawPrice, currency, count: 0 };
    if (productSpec?.review_storefront) {
      variant.billingCycles ??= [];
      variant.billingCycles.push(...(item.billingCycles ?? []));
    }
    variant.count += 1;
    variants.set(key, variant);
    buckets.set(planSpec.slug, variants);
  }

  const selected = new Map();
  for (const [planSlug, byPrice] of buckets) {
    if (productSpec?.review_storefront && (byPrice.size !== 1 || invalidPlanSlugs.has(planSlug))) {
      invalidPlanSlugs.add(planSlug);
      continue;
    }
    const variants = [...byPrice.values()].sort((a, b) =>
      b.count - a.count || a.rawPrice - b.rawPrice || a.currency.localeCompare(b.currency));
    const winner = variants[0];
    const cycle = Object.hasOwn(winner.planSpec, "billing_cycle")
      ? String(winner.planSpec.billing_cycle).trim().toLowerCase() : "monthly";
    const priceSelection = {
      selectedCurrency: winner.currency,
      selectedRawPrice: winner.rawPrice,
      selectedCount: winner.count,
      runnerUpCount: variants[1]?.count ?? 0,
      variantCount: variants.length,
      billingCycle: ["monthly", "yearly", "weekly", "quarterly", "one_time", "lifetime"].includes(cycle) ? cycle : "unknown",
      identityEvidence: "app_store_display_name_only",
      variants: variants.map(({ currency, rawPrice, count }) => ({ currency, rawPrice, count })),
    };
    selected.set(planSlug, { ...winner, priceSelection });
  }
  return { selected, matchedCount, ignoredCount, unmatchedItems, invalidPlanSlugs: [...invalidPlanSlugs] };
}

async function main() {
  if (process.env.GEOSUB_APP_STORE_COLLECTION_ENABLED === "false") {
    throw new Error("App Store collection is disabled by GEOSUB_APP_STORE_COLLECTION_ENABLED.");
  }

  const args = parseArgs(process.argv);
  const productSlug = args.get("product-slug");
  if (!productSlug) {
    throw new Error("--product-slug is required.");
  }

  const dryRun = args.get("dry-run") === "true";
  const force = args.get("force") === "true";
  const chromePath = args.get("chrome-path") || process.env.CHROME_PATH || "";
  const userAgent = process.env.GEOSUB_APP_STORE_USER_AGENT?.trim() || DEFAULT_USER_AGENT;
  const delayMs = Math.min(10000, Math.max(250, Number(process.env.GEOSUB_APP_STORE_REQUEST_DELAY_MS || 500)));

  const planSpecs = JSON.parse(readFileSync(planSpecsPath, "utf8"));
  const catalog = planSpecs[productSlug];
  if (!catalog || (catalog.exact_plan_aliases !== true && !catalog.review_storefront)) {
    throw new Error(
      `Product '${productSlug}' requires a maintained exact-alias spec in data/product-plan-specs.json before .mjs App Store collection.`,
    );
  }
  const appId = args.get("app-id") || String(catalog.app_store_id || "");
  if ((catalog.review_storefront || appId === planSpecs.kimi?.review_storefront?.app_store_id) && productSlug !== "kimi") {
    throw new Error("Collector identity mismatch: the replacement listing is reserved for Kimi.");
  }
  if (!/^\d+$/.test(appId)) {
    throw new Error(`App Store app id is required for '${productSlug}'.`);
  }

  const client = await openDbClientIfNeeded(dryRun);
  let contextData = null;
  let sourceId = null;

  try {
    if (client) {
      const prodRes = await client.query(
        "SELECT id, slug, name, category::text AS category, status::text AS status FROM products WHERE slug = $1",
        [productSlug],
      );
      if (prodRes.rowCount === 0) {
        throw new Error(`Product '${productSlug}' not found in database.`);
      }
      const product = prodRes.rows[0];
      const plansRes = await client.query(
        "SELECT id, slug, name, status, billing_cycle, sort_order FROM plans WHERE product_id = $1",
        [product.id],
      );
      const countriesRes = await client.query(
        "SELECT id, code, currency FROM countries",
      );
      if (!dryRun && !catalog.review_storefront) {
        const srcRes = await client.query(
          `INSERT INTO price_sources (
             id, source_key, name, source_level, type, provider, base_url,
             requires_javascript, requires_account, requires_geo, terms_risk,
             reliability_score, status, created_at, updated_at
           )
           VALUES (
             gen_random_uuid(), 'apple-app-store', 'Apple App Store', 'A'::source_level,
             'app_store'::price_source_type, 'Apple', 'https://apps.apple.com/',
             FALSE, FALSE, TRUE, 'low'::risk_level, 88, 'active'::source_status, NOW(), NOW()
           )
           ON CONFLICT (source_key) DO UPDATE SET updated_at = NOW()
           RETURNING id`,
        );
        sourceId = srcRes.rows[0].id;
      } else if (!dryRun) {
        const { rows } = await client.query("SELECT id FROM price_sources WHERE source_key = 'apple-app-store' AND status = 'active' AND type = 'app_store'");
        if (!rows.length) throw new Error("Missing active Apple App Store source.");
        sourceId = rows[0].id;
      }
      contextData = {
        product,
        plansBySlug: new Map(plansRes.rows.map((r) => [r.slug, r])),
        countriesByCode: new Map(countriesRes.rows.map((r) => [r.code.toUpperCase(), r])),
      };
    }

    const excluded = new Set(
      (args.get("excluded-country-codes") || "CN,HK")
        .split(",")
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean),
    );

    const requestedRaw = (args.get("country-codes") || "DEFAULT")
      .split(",")
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean);

    let countryCodes;
    if (requestedRaw.includes("ALL") || requestedRaw.includes("*")) {
      countryCodes = contextData
        ? [...contextData.countriesByCode.keys()].filter((c) => !excluded.has(c))
        : DEFAULT_COUNTRIES.filter((c) => !excluded.has(c));
    } else if (requestedRaw.includes("DEFAULT")) {
      countryCodes = DEFAULT_COUNTRIES.filter((c) => !excluded.has(c));
    } else {
      countryCodes = requestedRaw.filter((c) => !excluded.has(c));
    }

    const productSpec = storefrontSpec(catalog, appId, countryCodes);
    const scope = productSpec.review_storefront;
    const scheduledRunId = scope && !force ? args.get("scheduled-run-id") : null;
    const configuredUrl = args.get("app-store-url") || scope?.evidence_url || productSpec.evidence_url || `https://apps.apple.com/us/app/id${appId}`;
    if (scope && contextData && !dryRun) {
      const jobs = await client.query(
        `SELECT job_config, status, source_id FROM collector_jobs WHERE product_id = $1 AND status <> 'archived'
         AND (job_config->>'collector_kind' = 'app_store' OR job_config ? 'app_store_id')`,
        [contextData.product.id],
      );
      const boundPlanIds = validateReviewBinding(catalog, jobs.rows, contextData.plansBySlug);
      if (jobs.rows.some(job => job.source_id !== sourceId)) throw new Error("Collector identity mismatch: Apple source.");
      if (countryCodes.some(code => !contextData.countriesByCode.has(code))) throw new Error("Missing reviewed country.");
      await assertIsolatedReviewHistory(client, boundPlanIds, catalog);
    }
    console.log(`Using App Store app id ${appId} for ${productSlug}.`);
    const summary = {
      inserted: 0,
      skipped: 0,
      dry_run: 0,
      missing: 0,
      confirmed_storefronts: 0,
      transient_failures: 0,
      transient_country_codes: [],
    };
    const unmatchedCandidates = new Map();

    const cacheDir = process.env.GEOSUB_APP_STORE_CACHE_DIR || path.join(os.tmpdir(), "geosub-app-store-cache");
    mkdirSync(cacheDir, { recursive: true });

    const storefronts = [];
    const currencies = new Set();
    for (const [index, code] of countryCodes.entries()) {
      if (index > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
      const countryRow = contextData?.countriesByCode.get(code);
      const countryCurrency = (scope ? DEFAULT_CURRENCY_BY_COUNTRY[code] :
        countryRow?.currency || DEFAULT_CURRENCY_BY_COUNTRY[code] || "USD").toUpperCase();
      const page = await fetchStorefront(code, appId, configuredUrl, chromePath, userAgent, { expectedDeveloper: scope });
      if (!page.ok && !page.notAvailable) {
        summary.transient_failures += 1;
        summary.transient_country_codes.push(code);
        continue;
      }
      const selection = selectBestItemPerPlan(page.items, productSpec, countryCurrency, code);
      if (selection.invalidPlanSlugs.length > 0) {
        console.warn(`Invalid App Store prices for ${code}: ${selection.invalidPlanSlugs.join(", ")}`);
        summary.transient_failures += 1;
        summary.transient_country_codes.push(code);
        continue;
      }
      for (const entry of selection.selected.values()) currencies.add(entry.currency);
      storefronts.push({ code, countryRow, countryCurrency, page, selection });
    }

    // Only USD observations can be admitted from a replacement listing.
    // Never request FX for review-only items, or touch the legacy availability rows.
    const fx = await loadFxRates(client, scope ? ["USD"] : currencies);
    async function recordStorefront(storefront, writable) {
      const { code, countryRow, countryCurrency, page, selection } = storefront;
      const { matchedCount, ignoredCount, unmatchedItems } = selection;
      let selected = selection.selected;
      for (const item of unmatchedItems) {
        recordUnmatchedPlanCandidate(unmatchedCandidates, { name: item.name, country: code, priceText: item.priceText });
      }
      if (scope && (!writable || page.notAvailable)) {
        if (page.notAvailable) summary.missing += 1;
        else summary.confirmed_storefronts += 1;
        if (dryRun) summary.dry_run += selected.size;
        return;
      }
      let observationPlans = contextData?.plansBySlug;
      if (scope) {
        if (countryRow.currency !== "USD") throw new Error("Kimi US currency mismatch.");
        await assertScheduledReviewRun(client, scheduledRunId, contextData.product.id, sourceId);
        // The replacement app has no availability row lock. Serialize all US
        // writers on the provisioned plan rows, then recheck the current state.
        const { rows } = await client.query(
          `SELECT id, slug, name, status, billing_cycle, sort_order FROM plans
           WHERE product_id = $1 AND slug = ANY($2::text[]) ORDER BY id FOR UPDATE`,
          [contextData.product.id, scope.observation_admission.plans.map(plan => plan.slug)],
        );
        observationPlans = new Map(rows.map(row => [row.slug, row]));
        await assertIsolatedReviewHistory(client, rows.map(row => row.id), catalog);
        selected = admittedReviewItems(catalog, code, selection.selected, observationPlans);
        storefront.admitted = selected;
      }
      const availabilityStatus = page.notAvailable ? "not_available"
        : page.items.length === 0 ? "available_no_iap"
        : matchedCount === 0 ? "available_unmatched_items"
        : "available_with_prices";
      if (writable && !scope) {
        const reason = page.notAvailable ? "App Store returned HTTP 404 for storefront."
          : selected.size ? "Matched exact software plan aliases." : `No matched plan (${availabilityStatus}).`;
        await client.query(
          `INSERT INTO app_store_availability_checks AS existing
             (product_id, source_id, country_id, billing_platform, status, app_store_id, storefront, source_url,
              final_url, http_status, item_count, subscription_item_count, ignored_item_count, reason, checked_at)
           VALUES ($1, $2, $3, 'ios', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::timestamptz)
           ON CONFLICT (product_id, country_id, billing_platform) DO UPDATE
           SET source_id = EXCLUDED.source_id, status = EXCLUDED.status, app_store_id = EXCLUDED.app_store_id,
               storefront = EXCLUDED.storefront, source_url = EXCLUDED.source_url, final_url = EXCLUDED.final_url,
               http_status = EXCLUDED.http_status, item_count = EXCLUDED.item_count,
               subscription_item_count = EXCLUDED.subscription_item_count, ignored_item_count = EXCLUDED.ignored_item_count,
               reason = EXCLUDED.reason, checked_at = EXCLUDED.checked_at, updated_at = NOW()
           WHERE EXCLUDED.checked_at >= existing.checked_at`,
          [contextData.product.id, sourceId, countryRow.id, availabilityStatus, appId, code, page.url,
            page.finalUrl, page.status, page.items.length, matchedCount, ignoredCount, reason, page.capturedAt],
        );
        if (selected.size > 0) {
          await recordPlanAvailability(client, contextData, countryRow, productSpec.plans, selected, page.capturedAt);
        }
      }
      if (page.notAvailable) {
        summary.missing += 1;
        return;
      }

      const missingFx = new Set([...selected.values()].map((entry) => entry.currency).filter((currency) => !fx.has(currency)));
      if (missingFx.size > 0) {
        console.warn(`Missing fresh FX rates for ${code}: ${[...missingFx].join(", ")}`);
        summary.transient_failures += 1;
        summary.transient_country_codes.push(code);
        return;
      }
      summary.confirmed_storefronts += 1;

      for (const [planSlug, entry] of selected.entries()) {
        const { rate, rateDate } = fx.get(entry.currency);
        const convertedUsd = Number((entry.rawPrice / rate).toFixed(2));
        const fxRateToUsd = Number((1 / rate).toFixed(8));
        const anomaly = evaluateObservationAnomaly({
          countryCurrency,
          observedCurrency: entry.currency,
          convertedUsd,
          priceSelection: entry.priceSelection,
          originalPriceText: entry.item.priceText,
          planSpec: entry.planSpec,
        });

        if (dryRun) {
          summary.dry_run += 1;
          console.log(`[dry-run] ${code} ${planSlug} (${entry.item.name}) ${entry.item.priceText} -> USD ${convertedUsd} via ${page.parserVersion}`);
          continue;
        }

        const planRow = observationPlans.get(planSlug);
        if (!planRow || !countryRow) {
          summary.skipped += 1;
          continue;
        }

        if (scope && anomaly.flag) throw new Error("Unexpected Kimi admission anomaly.");
        // Ignore the old hold for deduplication. A scheduled run can supply
        // at most one fresh observation per plan, even if its price changes.
        if (!force || scope) {
          const dupRes = await client.query(
            `WITH scoped AS NOT MATERIALIZED (
               SELECT id, raw_price, currency, parser_version, anomaly_flag, anomaly_reason, observed_at, created_at,
                 CASE WHEN $11::boolean THEN raw_payload->>'scheduled_run_id' END AS run_id
               FROM price_observations
               WHERE product_id = $1 AND plan_id = $2 AND country_id = $3 AND source_id = $4
                 AND billing_platform = 'ios' AND price_type = 'list_price'
                 AND status IN ('pending', 'approved', 'ignored')
                 AND (NOT $11::boolean OR raw_payload->>'approval_id' = $12)
             ), latest AS (
               SELECT id FROM scoped ORDER BY observed_at DESC, created_at DESC, id DESC LIMIT 1
             )
             SELECT COUNT(*)::int AS cnt FROM scoped
             WHERE run_id = $13 OR (raw_price = $5 AND currency = $6
               AND ($11::boolean OR (COALESCE(anomaly_flag, FALSE) = $7
                 AND anomaly_reason IS NOT DISTINCT FROM $8 AND parser_version IS NOT DISTINCT FROM $9))
               AND (observed_at = $10::timestamptz OR
                 (($11::boolean OR id = (SELECT id FROM latest)) AND observed_at > $10::timestamptz - CASE
                   WHEN EXISTS (
                     SELECT 1 FROM region_prices rp
                     WHERE rp.plan_id = $2 AND rp.country_id = $3 AND rp.billing_platform = 'ios'
                       AND rp.price_type = 'list_price' AND rp.status = 'published'
                   ) THEN INTERVAL '12 hours' ELSE INTERVAL '3 hours' END)))`,
            [contextData.product.id, planRow.id, countryRow.id, sourceId, entry.rawPrice, entry.currency,
              anomaly.flag, anomaly.reason, page.parserVersion, page.capturedAt, Boolean(scope), kimiApproval, scheduledRunId],
          );
          if (dupRes.rows[0].cnt > 0) {
            summary.skipped += 1;
            continue;
          }
        }

        const payload = {
          ...(scope && {
            app_store_id: appId,
            developer_id: scope.developer_id,
            bundle_id: scope.bundle_id,
            billing_cycle_evidence: "2027-01-01 US Apple subscription confirmation",
            purchase_eligibility: "confirmation_page_verified",
            publication_eligible: true,
            approval_id: kimiApproval,
            scheduled_run_id: scheduledRunId,
          }),
          observed_price_text: entry.item.priceText,
          item_name: entry.item.name,
          app_store_country: code,
          fx_rate_to_usd: fxRateToUsd,
          fx_rate_date: rateDate,
          raw_snapshot: {
            snapshotSchemaVersion: 1,
            capturedAt: page.capturedAt,
            originalObservedPriceText: entry.item.priceText,
            billingCycle: entry.priceSelection.billingCycle,
            priceSelection: entry.priceSelection,
            observedCurrency: entry.currency,
            planSpecSlug: planSlug,
            country: code,
            sourceUrl: page.url,
            finalUrl: page.finalUrl,
            parserVersion: page.parserVersion,
          },
          collector: "collect-app-store-prices.mjs",
          parser: page.parserVersion,
          anomaly_reason: anomaly.reason,
          review_note: anomaly.reason,
        };

        await client.query(
          `INSERT INTO price_observations (
            id, product_id, plan_id, country_id, source_id, source_level, billing_platform, price_type,
            raw_price, currency, converted_usd, source_url, raw_payload,
            confidence_score, status, anomaly_flag, anomaly_reason, parser_version, observed_at, created_at
          ) VALUES (
            gen_random_uuid(), $1, $2, $3, $4, 'A'::source_level, 'ios'::billing_platform, 'list_price'::price_type,
            $5, $6, $7, $8, $9::jsonb,
            88, 'pending', $10, $11, $12, $13::timestamptz, NOW()
          )`,
          [
            contextData.product.id,
            planRow.id,
            countryRow.id,
            sourceId,
            entry.rawPrice,
            entry.currency,
            convertedUsd,
            page.url,
            JSON.stringify(payload),
            anomaly.flag,
            anomaly.reason,
            page.parserVersion,
            page.capturedAt,
          ],
        );
        summary.inserted += 1;
      }
    }

    for (const storefront of storefronts) {
      const writable = Boolean(client && storefront.countryRow && !dryRun &&
        (!scope || (scheduledRunId && !summary.transient_failures && !storefront.page.notAvailable &&
          storefront.code === scope.observation_admission.country_code)));
      if (writable) await client.query("BEGIN");
      try {
        // The availability upsert or the US plan locks cover deduplication and insertion.
        await recordStorefront(storefront, writable);
        if (writable) await client.query("COMMIT");
      } catch (error) {
        if (writable) await client.query("ROLLBACK");
        throw error;
      }
    }

    const collectionOutcome =
      summary.transient_failures === 0
        ? "complete"
        : summary.confirmed_storefronts > 0
          ? "partial_success"
          : "transient_failure";

    const matched = storefronts.filter(s => s.selection.selected.size > 0);
    const noMatches = scope && matched.length === 0;
    const matchedItems = matched.reduce((total, s) => total + s.selection.selected.size, 0);
    const admittedItems = matched.reduce((total, s) => total + (s.admitted?.size ?? 0), 0);
    const machineSummary = {
      collection_outcome: noMatches && !summary.transient_failures ? "no_matching_prices" : collectionOutcome,
      ...(scope && {
        review_only: admittedItems === 0,
        publication_eligible: admittedItems > 0,
        ...(admittedItems > 0 && { approval_id: kimiApproval, scheduled_run_id: scheduledRunId }),
        app_store_id: appId,
        developer_id: scope.developer_id,
        bundle_id: scope.bundle_id,
        review_storefronts: storefronts.map(reviewStorefrontRow),
        matched_storefronts: matched.length,
        matched_items: matchedItems,
        admitted_items: admittedItems,
        candidate_items: matchedItems - admittedItems,
        admitted_storefronts: matched.filter(s => s.admitted?.size).length,
        candidate_storefronts: matched.filter(s => s.selection.selected.size > (s.admitted?.size ?? 0)).length,
        review_state: noMatches ? "no_matching_prices" : "pending_review",
      }),
      requested_country_codes: countryCodes,
      ...summary,
      transient_country_codes: [...new Set(summary.transient_country_codes)],
      unmatched_plan_candidates: summarizeUnmatchedPlanCandidates(unmatchedCandidates),
    };

    console.log(`GEOSUB_COLLECTION_RESULT=${JSON.stringify(machineSummary)}`);
    if (noMatches) throw new Error("No matching App Store prices for the replacement listing.");
    if (summary.transient_failures > 0) {
      throw new Error(`App Store collection incomplete. Transient failures: ${summary.transient_failures}`);
    }
    console.log(
      `App Store collection complete. Inserted: ${summary.inserted}. Skipped: ${summary.skipped}. Dry-run: ${summary.dry_run}. Missing: ${summary.missing}. Confirmed storefronts: ${summary.confirmed_storefronts}.`,
    );
  } finally {
    if (client) await client.end().catch(() => {});
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
