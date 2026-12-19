#!/usr/bin/env node
// Opt-in, paid app only. The IAP collector, scheduler and publication rules stay untouched.
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { evaluateObservationAnomaly } from "./collect-app-store-prices.mjs";

const appId = "932747118";
const developer = "Shadow Launch Technology Limited";
const plan = { slug: "shadowrocket-one-time", billing_cycle: "one_time", review_only: true };
const parser = "shadowrocket-app-offer-v1";
// Expected storefront currencies, not national currency defaults. No implicit global rollout.
const currencies = Object.freeze({
  US: "USD", CA: "CAD", MX: "MXN", BR: "BRL", AR: "USD", CL: "CLP", CO: "COP",
  GB: "GBP", DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", SE: "SEK",
  NO: "NOK", DK: "DKK", CH: "CHF", PL: "PLN", TR: "TRY", JP: "JPY", KR: "KRW",
  HK: "HKD", TW: "TWD", SG: "SGD", MY: "MYR", TH: "THB", ID: "IDR", PH: "PHP",
  VN: "VND", IN: "INR", PK: "PKR", AU: "AUD", NZ: "NZD", AE: "AED", SA: "SAR",
  IL: "ILS", ZA: "ZAR", EG: "EGP", NG: "NGN", KE: "USD",
});

export { currencies as shadowrocketCurrencies };

class EvidenceError extends Error {}

function storefront(countryCode) {
  if (typeof countryCode !== "string" || !Object.hasOwn(currencies, countryCode)) {
    throw new EvidenceError("unsupported_storefront");
  }
  return `https://apps.apple.com/${countryCode.toLowerCase()}/app/shadowrocket/id${appId}`;
}

export function parseShadowrocketOffer({ html, countryCode, finalUrl }) {
  const sourceUrl = storefront(countryCode);
  if (finalUrl !== sourceUrl) throw new EvidenceError("wrong_storefront");
  if (typeof html !== "string" || html.length > 5_000_000) throw new EvidenceError("invalid_page");
  const head = html.split(/<\/head\s*>/i, 1)[0].replace(/<!--[\s\S]*?-->/g, "");
  const apps = [];
  const markup = head.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_, attributes, text) => {
    if (/\stype\s*=\s*["']application\/ld\+json["']/i.test(attributes)) {
      let data;
      try { data = JSON.parse(text); } catch { throw new EvidenceError("invalid_json_ld"); }
      if (data?.["@type"] === "SoftwareApplication") apps.push(data);
    }
    return "";
  });
  const canonical = [...markup.matchAll(/<link\b[^>]*>/gi)]
    .filter(([tag]) => /\srel\s*=\s*["']canonical["']/i.test(tag));
  if (canonical.length !== 1 || canonical[0][0].match(/\shref\s*=\s*["']([^"']+)["']/i)?.[1] !== sourceUrl) {
    throw new EvidenceError("wrong_canonical");
  }
  const app = apps[0];
  const developerUrl = `https://apps.apple.com/${countryCode.toLowerCase()}/developer/shadow-launch-technology-limited/id687237009`;
  if (apps.length !== 1 || app["@context"] !== "https://schema.org" || app.name !== "Shadowrocket"
      || app.author?.["@type"] !== "Organization" || app.author.name !== developer || app.author.url !== developerUrl
      || (app.url !== undefined && app.url !== sourceUrl)) {
    throw new EvidenceError("unverified_application");
  }
  const offer = app.offers;
  const rawPrice = offer?.price;
  if (offer?.["@type"] !== "Offer" || offer.priceCurrency !== currencies[countryCode]
      || (offer.availability !== undefined && offer.availability !== "https://schema.org/InStock")
      || (offer.url !== undefined && offer.url !== sourceUrl) || !Number.isFinite(rawPrice)
      || rawPrice <= 0 || rawPrice >= 1e10 || rawPrice !== Number(rawPrice.toFixed(2))) {
    throw new EvidenceError("invalid_paid_offer");
  }
  return { countryCode, sourceUrl, rawPrice, currency: offer.priceCurrency,
    developerUrl, contentHash: createHash("sha256").update(html).digest("hex") };
}

export function shadowrocketPayload(offer, capturedAt, countryCurrency, fx, convertedUsd) {
  const { countryCode, currency, rawPrice, sourceUrl } = offer;
  const priceText = `${currency} ${rawPrice}`;
  const anomaly = evaluateObservationAnomaly({
    countryCurrency: countryCurrency, observedCurrency: currency, convertedUsd,
    originalPriceText: priceText, planSpec: plan,
  });
  if (!anomaly.flag) throw new EvidenceError("review_guard_missing");
  return {
    collector: "collect-shadowrocket-prices.mjs", parser, review_only: true,
    review_note: anomaly.reason, anomaly_reason: anomaly.reason,
    observed_price_text: priceText, item_name: "Shadowrocket", app_store_country: countryCode,
    fx_rate_to_usd: Number((1 / fx.rate).toFixed(8)), fx_rate_date: fx.rate_date,
    raw_snapshot: {
      snapshotSchemaVersion: 1, capturedAt, originalObservedPriceText: priceText,
      billingCycle: plan.billing_cycle, planSpecSlug: plan.slug, country: countryCode,
      observedCurrency: currency, sourceUrl, finalUrl: sourceUrl, parserVersion: parser,
      identityEvidence: "SoftwareApplication.offers", appId, developer, developerId: "687237009", developerUrl: offer.developerUrl,
      contentHash: offer.contentHash, price: rawPrice,
      priceSelection: {
        selectedCurrency: currency, selectedRawPrice: rawPrice, selectedCount: 1, runnerUpCount: 0,
        variantCount: 1, variants: [{ currency, rawPrice, count: 1 }],
        identityEvidence: "SoftwareApplication.offers", billingCycle: plan.billing_cycle,
      },
    },
  };
}

// A caller must supply a dedicated connected client. Never read DATABASE_URL or open a connection here.
function assertTestClient(client) {
  const params = client?.connectionParameters;
  if (!["127.0.0.1", "::1", "localhost"].includes(params?.host)
      || params.database !== "geosub_collector_test_shadowrocket") {
    throw new EvidenceError("requires_disposable_database");
  }
}

export async function stageShadowrocketOffer(client, evidence) {
  assertTestClient(client);
  const offer = parseShadowrocketOffer(evidence);
  const { countryCode, sourceUrl, currency, rawPrice } = offer;
  const { capturedAt } = evidence;
  if (typeof capturedAt !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(capturedAt)
      || !Number.isFinite(Date.parse(capturedAt)) || Date.parse(capturedAt) > Date.now()) {
    throw new EvidenceError("invalid_capture_time");
  }
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL statement_timeout = '5s'");
    const { rows: [lock] } = await client.query(
      `SELECT current_database() AS db, pg_try_advisory_xact_lock(hashtext($1)) AS acquired`,
      [`shadowrocket-app-offer:${countryCode}`]);
    if (lock.db !== client.connectionParameters.database) throw new EvidenceError("requires_disposable_database");
    if (!lock.acquired) {
      await client.query("ROLLBACK");
      return { countryCode, status: "lock_busy" };
    }
    const { rows: [identity] } = await client.query(
      `SELECT p.id AS product_id, pl.id AS plan_id, c.id AS country_id, c.currency, s.id AS source_id
       FROM products p JOIN plans pl ON pl.product_id=p.id
       JOIN countries c ON c.code=$1 AND c.is_supported
       JOIN price_sources s ON s.source_key='apple-app-store' AND s.type='app_store'
         AND s.source_level='A' AND s.status='active'
       WHERE p.slug='shadowrocket' AND p.category='software' AND p.name='Shadowrocket'
         AND p.provider=$2 AND p.status IN ('draft','review')
         AND pl.slug=$3 AND pl.billing_cycle='one_time' AND pl.status='review'
       FOR SHARE OF p, pl, s, c`, [countryCode, developer, plan.slug]);
    if (!identity) throw new EvidenceError("unverified_catalog");
    const ids = [identity.product_id, identity.plan_id, identity.country_id, identity.source_id];
    // Discard replays and stale captures. Keep genuine price changes even within the retry window.
    const { rows: [last] } = await client.query(
      `SELECT observed_at >= $5::timestamptz OR (observed_at > $5::timestamptz - INTERVAL '3 hours'
         AND raw_price=$6 AND currency=$7) AS duplicate
       FROM price_observations WHERE product_id=$1 AND plan_id=$2 AND country_id=$3 AND source_id=$4
         AND billing_platform='ios' AND price_type='list_price'
       ORDER BY observed_at DESC, created_at DESC, id DESC LIMIT 1`, [...ids, capturedAt, rawPrice, currency]);
    if (last?.duplicate) {
      await client.query("COMMIT");
      return { ...offer, status: "skipped" };
    }
    const fx = currency === "USD" ? { rate: 1, rate_date: new Date(capturedAt).toISOString().slice(0, 10) }
      : (await client.query(
        `SELECT rate::float8 AS rate, rate_date::text FROM latest_exchange_rates
         WHERE base_currency='USD' AND quote_currency=$1 AND rate > 0 AND rate_date <= CURRENT_DATE
           AND fetched_at BETWEEN NOW() - INTERVAL '18 hours' AND NOW()
         ORDER BY fetched_at DESC, rate_date DESC LIMIT 1`, [currency])).rows[0];
    if (!Number.isFinite(fx?.rate) || fx.rate <= 0) throw new EvidenceError("missing_fresh_fx");
    const convertedUsd = Number((rawPrice / fx.rate).toFixed(2));
    if (!(convertedUsd > 0 && convertedUsd < 1e10)) throw new EvidenceError("invalid_conversion");
    const payload = shadowrocketPayload(offer, capturedAt, identity.currency, fx, convertedUsd);
    await client.query(
      `INSERT INTO price_observations (
         product_id, plan_id, country_id, source_id, source_level, billing_platform, price_type,
         raw_price, currency, converted_usd, source_url, raw_payload,
         confidence_score, status, anomaly_flag, anomaly_reason, parser_version, observed_at
       ) VALUES ($1,$2,$3,$4,'A','ios','list_price',$5,$6,$7,$8,$9::jsonb,88,'pending',TRUE,$10,$11,$12)`,
      [...ids, rawPrice, currency, convertedUsd, sourceUrl, JSON.stringify(payload), payload.anomaly_reason, parser, capturedAt]);
    await client.query("COMMIT");
    return { ...offer, status: "inserted", convertedUsd, capturedAt };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

export async function collectShadowrocketPrices({
  countryCodes, client = null, fetchImpl = fetch, timeoutMs = 15000, delayMs = 500,
}) {
  if (process.env.GEOSUB_APP_STORE_COLLECTION_ENABLED === "false") throw new EvidenceError("collection_disabled");
  if (client) assertTestClient(client);
  if (!Array.isArray(countryCodes) || !countryCodes.length) throw new EvidenceError("explicit_storefronts_required");
  const codes = [...new Set(countryCodes)];
  const urls = codes.map(storefront);
  const results = [];
  for (const [i, countryCode] of codes.entries()) {
    if (i > 0) await sleep(delayMs);
    try {
      const response = await fetchImpl(urls[i], {
        redirect: "manual", signal: AbortSignal.timeout(timeoutMs),
        headers: { "User-Agent": "GeoSubPriceResearch/2.8 (+https://geosub.org/data-sources; contact: https://geosub.org/zh/contact)" },
      });
      if (response.status !== 200 || response.redirected || response.url !== urls[i]) {
        throw new EvidenceError("unexpected_storefront_response");
      }
      const html = await response.text();
      const evidence = { html, countryCode, finalUrl: response.url, capturedAt: new Date().toISOString() };
      results.push(client ? await stageShadowrocketOffer(client, evidence)
        : { ...parseShadowrocketOffer(evidence), status: "dry_run", capturedAt: evidence.capturedAt });
    } catch (error) {
      const reason = error instanceof EvidenceError ? error.message
        : error?.name === "TimeoutError" ? "timeout" : "collection_failed";
      results.push({ countryCode, status: "failed", reason });
    }
  }
  const count = status => results.filter(item => item.status === status).length;
  return { results, inserted: count("inserted"), skipped: count("skipped"), failed: count("failed"),
    dry_run: count("dry_run"), lock_busy: count("lock_busy") };
}

// CLI supports dry runs only. No scheduler registration, default countries, database or promotion.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== "--country-codes") {
      throw new EvidenceError("usage: --country-codes US,JP");
    }
    const summary = await collectShadowrocketPrices({ countryCodes: process.argv[3].split(",") });
    console.log(`GEOSUB_COLLECTION_RESULT=${JSON.stringify(summary)}`);
    if (summary.failed) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof EvidenceError ? error.message : "collection_failed");
    process.exitCode = 1;
  }
}
