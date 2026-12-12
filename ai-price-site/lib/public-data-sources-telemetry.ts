import "server-only";
import { unstable_cache } from "next/cache";
import type { HubRate } from "./country-hubs";
import { homepageDisplayRates } from "./homepage-summary";
import { PUBLIC_EXCHANGE_RATE_CACHE_TAG, PUBLIC_PRICING_CACHE_TAG, PUBLIC_PRICING_REVALIDATE_SECONDS } from "./public-pricing-cache";
import { isHomepageFixtureEnabled } from "./test-fixtures/homepage";

type Channel = { count: number; checkedAt: string | null };
type CoverageRegion = {
  code: string;
  nameZh: string;
  nameEn: string;
  ios: number;
  web: number;
  checkedAt: string | null;
};

export type PublicDataSourcesTelemetry = {
  products: { ai: number; streaming: number; software: number };
  plans: number;
  countries: number;
  ios: Channel;
  web: Channel;
  fx: { fetchedAt: string | null; rateDate: string | null; freshCurrencies: number; stale: boolean };
  latestChangeAt: string | null;
  observations: { approved: number; confirmed: number; held: number };
  regions: CoverageRegion[];
};

type AggregateRow = Omit<PublicDataSourcesTelemetry, "fx" | "latestChangeAt"> & {
  rates: Record<string, HubRate>;
};

async function readAggregates(): Promise<AggregateRow> {
  // A missing database configuration must not prevent the static article from loading.
  const { prisma } = await import("./prisma");
  // A single statement gives the catalog, coverage, FX and review counts the same DB snapshot.
  const [row] = await prisma.$queryRaw<AggregateRow[]>`
    WITH formal_prices AS (
      SELECT p.id AS product_id, p.category, rp.plan_id, rp.country_id, rp.billing_platform,
        to_char(rp.last_checked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS checked_at
      FROM region_prices rp
      JOIN products p ON p.id = rp.product_id AND p.status = 'published'
      JOIN plans pl ON pl.id = rp.plan_id AND pl.product_id = p.id AND pl.status = 'published'
      LEFT JOIN price_sources s ON s.id = rp.primary_source_id
      WHERE p.category IN ('ai', 'streaming', 'software')
        AND rp.status = 'published' AND rp.data_quality = 'verified'
        AND (rp.billing_platform = 'ios' OR (rp.billing_platform = 'web' AND s.type = 'official_page'))
        AND rp.local_price > 0 AND rp.local_price <> 'NaN'::numeric AND rp.currency ~ '^[A-Z]{3}$'
        AND (rp.last_checked_at IS NULL OR rp.last_checked_at <= NOW())
    ), coverage AS (
      SELECT country_id, COUNT(DISTINCT plan_id) AS covered_plans,
        COUNT(*) FILTER (WHERE billing_platform = 'ios') AS ios,
        COUNT(*) FILTER (WHERE billing_platform = 'web') AS web,
        MAX(checked_at) FILTER (WHERE billing_platform = 'ios') AS ios_checked_at,
        MAX(checked_at) FILTER (WHERE billing_platform = 'web') AS web_checked_at
      FROM formal_prices GROUP BY country_id
    ), top_regions AS (
      SELECT c.code, c.name_zh, c.name_en, cov.* FROM coverage cov
      JOIN countries c ON c.id = cov.country_id
      ORDER BY cov.covered_plans DESC, c.code LIMIT 12
    ), recent_reviews AS (
      SELECT CASE
        WHEN COALESCE(anomaly_flag, FALSE) THEN 'held'
        WHEN status = 'approved' THEN 'approved'
        WHEN status = 'ignored' AND (
          raw_payload ->> 'auto_review_reason_code' = 'superseded_by_published_price'
          OR raw_payload ->> 'automatic_resolution' = 'superseded_by_stable_official_web_price'
        ) THEN 'confirmed'
        ELSE 'held'
      END AS outcome
      FROM price_observations
      WHERE observed_at BETWEEN NOW() - INTERVAL '30 days' AND NOW()
    ), latest_quotes AS (
      SELECT DISTINCT ON (quote_currency) quote_currency, rate, source, rate_date, fetched_at
      FROM exchange_rates
      WHERE base_currency = 'USD' AND quote_currency <> 'USD' AND status = 'active'
        AND quote_currency ~ '^[A-Z]{3}$'
      ORDER BY quote_currency, rate_date DESC, fetched_at DESC, id
    )
    SELECT
      (SELECT jsonb_build_object(
        'ai', COUNT(DISTINCT product_id) FILTER (WHERE category = 'ai'),
        'streaming', COUNT(DISTINCT product_id) FILTER (WHERE category = 'streaming'),
        'software', COUNT(DISTINCT product_id) FILTER (WHERE category = 'software')
      ) FROM formal_prices) AS products,
      (SELECT COUNT(DISTINCT plan_id)::int FROM formal_prices) AS plans,
      COUNT(*)::int AS countries,
      jsonb_build_object('count', COALESCE(SUM(ios), 0), 'checkedAt', MAX(ios_checked_at)) AS ios,
      jsonb_build_object('count', COALESCE(SUM(web), 0), 'checkedAt', MAX(web_checked_at)) AS web,
      (SELECT jsonb_build_object(
        'approved', COUNT(*) FILTER (WHERE outcome = 'approved'),
        'confirmed', COUNT(*) FILTER (WHERE outcome = 'confirmed'),
        'held', COUNT(*) FILTER (WHERE outcome = 'held')
      ) FROM recent_reviews) AS observations,
      (SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'code', code, 'nameZh', name_zh, 'nameEn', name_en, 'ios', ios, 'web', web,
        'checkedAt', GREATEST(ios_checked_at, web_checked_at)
      ) ORDER BY covered_plans DESC, code), '[]'::jsonb) FROM top_regions) AS regions,
      (SELECT COALESCE(jsonb_object_agg(quote_currency, jsonb_build_object(
        'rate', rate, 'source', source, 'rateDate', rate_date::text,
        'fetchedAt', to_char(fetched_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'isFallback', FALSE
      )), '{}'::jsonb) FROM latest_quotes
       WHERE rate > 0 AND rate <> 'NaN'::numeric AND NULLIF(trim(source), '') IS NOT NULL
         AND rate_date <= (NOW() AT TIME ZONE 'UTC')::date AND fetched_at <= NOW()) AS rates
    FROM coverage
  `;
  if (!row) throw new Error("Missing public telemetry aggregate");
  return row;
}

const readCachedAggregates = unstable_cache(async () => {
  try {
    return await readAggregates();
  } catch {
    // Next may also log a background revalidation failure. Keep its exception safe.
    throw new Error("Public telemetry unavailable");
  }
}, ["public-data-sources-telemetry-v2"], {
  tags: [PUBLIC_PRICING_CACHE_TAG, PUBLIC_EXCHANGE_RATE_CACHE_TAG],
  revalidate: PUBLIC_PRICING_REVALIDATE_SECONDS,
});

function summarizeExchangeRates(rates: Record<string, HubRate>, now: Date): PublicDataSourcesTelemetry["fx"] {
  const latest = Object.values(rates).sort((a, b) => (b.fetchedAt ?? "").localeCompare(a.fetchedAt ?? ""))[0];
  // Re-evaluate the established 18-hour rule even on cache hits. USD is the identity conversion.
  const freshCurrencies = Object.keys(homepageDisplayRates(rates, now)).filter(code => code !== "USD").length;
  return {
    fetchedAt: latest?.fetchedAt ?? null,
    rateDate: latest?.rateDate ?? null,
    freshCurrencies,
    stale: Boolean(latest) && freshCurrencies === 0,
  };
}

function fictionalTelemetry(now = new Date()): PublicDataSourcesTelemetry {
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
  const iosAt = hoursAgo(1);
  const webAt = hoursAgo(2);
  const fetchedAt = hoursAgo(3);
  const quote = { source: "FICTIONAL", fetchedAt, rateDate: fetchedAt.slice(0, 10), isFallback: false };
  return {
    products: { ai: 2, streaming: 1, software: 1 }, plans: 5, countries: 3,
    ios: { count: 5, checkedAt: iosAt }, web: { count: 3, checkedAt: webAt },
    fx: summarizeExchangeRates({ EUR: { ...quote, rate: 0.9 }, JPY: { ...quote, rate: 150 } }, now),
    latestChangeAt: hoursAgo(48),
    observations: { approved: 24, confirmed: 90, held: 6 },
    regions: [
      { code: "JP", nameZh: "日本", nameEn: "Japan", ios: 3, web: 1, checkedAt: iosAt },
      { code: "US", nameZh: "美国", nameEn: "United States", ios: 2, web: 1, checkedAt: webAt },
      { code: "TR", nameZh: "土耳其", nameEn: "Turkey", ios: 0, web: 1, checkedAt: webAt },
    ],
  };
}

export async function getPublicDataSourcesTelemetry(): Promise<PublicDataSourcesTelemetry | null> {
  if (isHomepageFixtureEnabled()) return fictionalTelemetry();
  try {
    const { products, plans, countries, ios, web, rates, observations, regions } = await readCachedAggregates();
    // The public history reader enforces snapshot identity, continuity and review boundaries.
    const { loadPriceHistoryGlobalRadar } = await import("./cached-price-history-radar");
    const { events } = await loadPriceHistoryGlobalRadar();
    return {
      products, plans, countries, ios, web, observations, regions,
      fx: summarizeExchangeRates(rates, new Date()),
      latestChangeAt: events[0]?.observedAt ?? null,
    };
  } catch {
    console.error({ event: "public_data_sources_read_failed" });
    return null;
  }
}
