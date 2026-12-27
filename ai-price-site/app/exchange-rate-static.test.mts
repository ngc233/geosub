import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { secretsMatch } from "../lib/secure-secret.ts";

const appDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(appDir, "..");

function readProjectFile(fileName: string) {
  return readFileSync(resolve(rootDir, fileName), "utf8");
}

test("cron secrets use fixed-length timing-safe comparison", () => {
  assert.equal(secretsMatch("cron-secret", "cron-secret"), true);
  assert.equal(secretsMatch("cron-secret-a", "cron-secret-b"), false);
  assert.equal(secretsMatch(null, "cron-secret"), false);
  assert.equal(secretsMatch("short", "a-much-longer-secret"), false);
});

test("exchange-rate HTTP cron accepts POST only", () => {
  const cronRoute = readProjectFile("app/api/cron/exchange-rates/route.ts");
  const linuxRunner = readProjectFile(
    "../geosub-backend/deploy/linux-arm64/run-exchange-rate-sync.sh",
  );
  const syncScript = readProjectFile("scripts/sync-exchange-rates.cjs");
  const runtimeSyncScript = readProjectFile(
    "../geosub-backend/scripts/sync-exchange-rates.mjs",
  );

  assert.match(cronRoute, /export async function POST/);
  assert.doesNotMatch(cronRoute, /export async function GET/);
  assert.match(cronRoute, /secretsMatch\(headerSecret, secret\)/);
  assert.match(cronRoute, /allowing this request outside production/);
  assert.match(linuxRunner, /sync-exchange-rates\.ps1/);
  assert.match(
    linuxRunner,
    /GEOSUB_EXCHANGE_RATE_SHADOW_VERIFY:-0/,
  );
  assert.match(linuxRunner, /verify-exchange-rate-shadow\.mjs/);
  assert.match(linuxRunner, /check-exchange-rate-shadow-evidence\.mjs/);
  assert.match(linuxRunner, /no production cutover is allowed/);
  assert.match(linuxRunner, /the legacy sync remains authoritative/);
  assert.doesNotMatch(linuxRunner, /api\/cron\/exchange-rates/);
  assert.match(syncScript, /sync-exchange-rates\.mjs/);
  assert.match(runtimeSyncScript, /upsert_exchange_rate/);
  assert.doesNotMatch(syncScript, /api\/cron\/exchange-rates/);
});

test("localized exchange-rate fallback never shows a hardcoded estimate", () => {
  const exchangeRates = readProjectFile("lib/exchange-rates.ts");
  const pricingView = readProjectFile("components/PricingPlatformView.tsx");
  const pricingDetail = readProjectFile("components/PricingDetailPage.tsx");
  const cronRoute = readProjectFile("app/api/cron/exchange-rates/route.ts");
  const pricingCopy = readProjectFile("lib/pricing-platform-copy.ts");
  const legacyPricingCopy = readProjectFile("lib/public-pricing-copy.ts");

  assert.match(exchangeRates, /const UNAVAILABLE_USD_CNY_RATE = 0;/);
  assert.match(pricingView, /const UNAVAILABLE_EXCHANGE_RATE = 0;/);
  assert.match(pricingView, /options=\{\[\.\.\.supportedDisplayCurrencies\]\}/);
  assert.match(pricingView, /min-\[420px\]:grid-cols-2/);
  assert.match(pricingView, /max-h-\[360px\]/);
  assert.match(pricingDetail, /supportedDisplayCurrencies\.map/);
  assert.match(cronRoute, /supportedDisplayCurrencies\.filter/);
  assert.match(cronRoute, /frankfurter\+open-er-api/);
  assert.match(cronRoute, /rates:\s*\{\s*\.\.\.primary\.rates,\s*\.\.\.fallback\.rates\s*\}/);
  assert.match(cronRoute, /fetchOpenErApiRates\(base, missingQuotes\)/);
  assert.match(cronRoute, /AbortSignal\.timeout\(EXCHANGE_RATE_FETCH_TIMEOUT_MS\)/);
  assert.match(cronRoute, /rateDate:\s*primary\.rateDate \|\| fallback\.rateDate/);
  assert.doesNotMatch(exchangeRates, /7\.25/);
  assert.doesNotMatch(pricingView, /7\.25/);
  assert.match(
    pricingView,
    /exchangeRate\.isFallback \|\| exchangeRate\.isExpired/,
  );
  assert.match(pricingView, /getStaleRateWarning/);
  assert.match(pricingView, /getPricingPlatformCopy\(locale\)/);
  assert.match(pricingCopy, /getPublicPricingCopy\(locale\)\.pricing/);
  assert.match(
    legacyPricingCopy,
    /CNY estimate unavailable: exchange-rate sync is pending/,
  );
  assert.match(
    legacyPricingCopy,
    /CNY estimate paused: exchange-rate sync is stale/,
  );
  assert.match(pricingCopy, /人民元換算は現在利用できません/);
});

test("exchange-rate freshness is stricter than the public 12-hour refresh window", () => {
  const exchangeRates = readProjectFile("lib/exchange-rates.ts");
  const cronRoute = readProjectFile("app/api/cron/exchange-rates/route.ts");
  const runtimeSyncScript = readProjectFile(
    "../geosub-backend/scripts/sync-exchange-rates.mjs",
  );
  const runtimeCore = readProjectFile(
    "../geosub-backend/scripts/exchange-rate-sync-core.mjs",
  );
  const localCheck = readProjectFile("scripts/check-local-env.cjs");
  const qualityCheck = readProjectFile("scripts/check-price-quality.cjs");
  const collector = readProjectFile("../geosub-backend/scripts/collect-app-store-prices.ps1");
  const linuxSync = readProjectFile("../geosub-backend/deploy/linux-arm64/run-exchange-rate-sync.sh");
  const postDeployCheck = readProjectFile(
    "../geosub-backend/deploy/linux-arm64/post-deploy-check.sh",
  );
  const requiredQuotes =
    "AED,ARS,AUD,BRL,CAD,CHF,CLP,CNY,COP,DKK,EGP,EUR,GBP,HKD,IDR,ILS,INR,JPY,KES,KRW,MXN,MYR,NGN,NOK,NZD,PHP,PKR,PLN,SAR,SEK,SGD,THB,TRY,TWD,VND,ZAR";

  assert.match(cronRoute, /recommendedSchedule:\s*"Every 12 hours"/);
  assert.match(exchangeRates, /const MAX_FRESH_RATE_AGE_HOURS = 18;/);
  assert.match(exchangeRates, /const MAX_USABLE_RATE_AGE_HOURS = 24 \* 7;/);
  assert.equal(requiredQuotes.split(",").length, 36);
  assert.match(runtimeCore, /DEFAULT_EXCHANGE_RATE_QUOTES/);
  assert.ok(localCheck.includes(requiredQuotes));
  assert.ok(qualityCheck.includes(requiredQuotes));
  assert.ok(linuxSync.includes(requiredQuotes));
  assert.ok(postDeployCheck.includes(requiredQuotes));
  assert.match(linuxSync, /-QuoteCurrencies "\$QUOTE_CURRENCIES"/);
  assert.doesNotMatch(linuxSync, /-QuoteCurrencies "\$\{QUOTE_ARGS\[@\]\}"/);
  assert.match(
    readProjectFile("../geosub-backend/scripts/sync-exchange-rates.ps1"),
    /ForEach-Object \{ \$_ -split "," \}/,
  );
  assert.match(runtimeCore, /api\.frankfurter\.app\/latest/);
  assert.match(runtimeCore, /open\.er-api\.com\/v6\/latest/);
  assert.match(runtimeCore, /Frankfurter omitted/);
  assert.match(runtimeSyncScript, /upsert_exchange_rate/);
  assert.match(collector, /FROM latest_exchange_rates/);
  assert.match(collector, /SELECT DISTINCT ON \(quote_currency\)/);
  assert.match(collector, /jsonb_object_agg/);
  assert.match(collector, /fetched_at >= NOW\(\) - INTERVAL '18 hours'/);
  assert.match(collector, /Run the exchange-rate sync first/);
  assert.match(collector, /transientFailures/);
  assert.match(collector, /Temporary storefront failures must be retried/);
});

test("only purchase recovery prioritizes remaining quote lifetime, with the same freshness filter", () => {
  const reader = readProjectFile("lib/exchange-rates.ts");
  const purchase = readProjectFile("components/SoftwarePurchasePage.tsx");
  assert.match(purchase, /getLatestUsdExchangeRates\(currencies, "fresh"\)/);
  assert.match(purchase, /recoverRates = .*getLatestUsdExchangeRates\(currencies, "recovery"\)/);
  assert.match(purchase, /resolvePurchaseRates\(regions, cached, recoverRates\)/);
  assert.match(reader, /selection !== "latest"[\s\S]*?fetched_at BETWEEN NOW\(\) - make_interval[\s\S]*?AND NOW\(\)/);
  assert.match(reader, /selection === "recovery"\s*\? Prisma\.sql`fetched_at DESC, rate_date DESC, source, id`\s*: Prisma\.sql`rate_date DESC, fetched_at DESC/);
});
