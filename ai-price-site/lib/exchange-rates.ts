import { readCurrentPriceGeneration } from "./verified-price-flight.ts";
import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export type ExchangeRateSnapshot = {
  baseCurrency: string;
  quoteCurrency: string;
  rate: number;
  source: string | null;
  rateDate: string | null;
  fetchedAt: string | null;
  isFallback: boolean;
  isStale?: boolean;
  isExpired?: boolean;
};

type RawExchangeRate = {
  base_currency: string;
  quote_currency: string;
  rate: unknown;
  source: string | null;
  rate_date: Date | string | null;
  fetched_at: Date | string | null;
};

const UNAVAILABLE_USD_CNY_RATE = 0;
const MAX_FRESH_RATE_AGE_HOURS = 18;
const MAX_USABLE_RATE_AGE_HOURS = 24 * 7;

function toNumber(value: unknown) {
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value);

  if (value && typeof value === "object" && "toString" in value) {
    return Number(value.toString());
  }

  return 0;
}

function formatDateOnly(value: Date | string | null) {
  if (!value) return null;

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return String(value).slice(0, 10);
}

function formatDateTime(value: Date | string | null) {
  if (!value) return null;

  if (value instanceof Date) {
    return value.toISOString();
  }

  return String(value);
}

function getRateAgeHours(value: Date | string | null) {
  if (!value) return Number.POSITIVE_INFINITY;

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return Number.POSITIVE_INFINITY;

  return Math.max(0, Date.now() - date.getTime()) / (60 * 60 * 1000);
}

function toSnapshot(row: RawExchangeRate, rate: number): ExchangeRateSnapshot {
  const ageHours = getRateAgeHours(row.fetched_at);

  return {
    baseCurrency: row.base_currency,
    quoteCurrency: row.quote_currency,
    rate,
    source: row.source,
    rateDate: formatDateOnly(row.rate_date),
    fetchedAt: formatDateTime(row.fetched_at),
    isFallback: false,
    isStale: ageHours > MAX_FRESH_RATE_AGE_HOURS,
    isExpired: ageHours > MAX_USABLE_RATE_AGE_HOURS,
  };
}

export async function getLatestExchangeRate(
  baseCurrency: string,
  quoteCurrency: string,
): Promise<ExchangeRateSnapshot> {
  const base = baseCurrency.trim().toUpperCase();
  const quote = quoteCurrency.trim().toUpperCase();

  try {
    const rows = await prisma.$queryRaw<RawExchangeRate[]>`
      SELECT
        base_currency,
        quote_currency,
        rate,
        source,
        rate_date,
        fetched_at
      FROM get_latest_exchange_rate(${base}, ${quote})
      LIMIT 1
    `;

    const row = rows[0];
    const rate = row ? toNumber(row.rate) : 0;

    if (row && rate > 0) {
      return toSnapshot(row, rate);
    }
  } catch (error) {
    console.error("Failed to load exchange rate", error);
  }

  try {
    const rows = await prisma.$queryRaw<RawExchangeRate[]>`
      SELECT
        base_currency,
        quote_currency,
        rate,
        source,
        rate_date,
        fetched_at
      FROM exchange_rates
      WHERE base_currency = ${base}
        AND quote_currency = ${quote}
        AND status = 'active'
      ORDER BY rate_date DESC, fetched_at DESC
      LIMIT 1
    `;

    const row = rows[0];
    const rate = row ? toNumber(row.rate) : 0;

    if (row && rate > 0) {
      return toSnapshot(row, rate);
    }
  } catch (error) {
    console.error("Failed to load exchange rate table fallback", error);
  }

  return {
    baseCurrency: base,
    quoteCurrency: quote,
    rate: base === "USD" && quote === "CNY" ? UNAVAILABLE_USD_CNY_RATE : 1,
    source: null,
    rateDate: null,
    fetchedAt: null,
    isFallback: true,
    isStale: true,
    isExpired: true,
  };
}

export async function getLatestUsdExchangeRates(
  quoteCurrencies: readonly string[],
  selection: "latest" | "fresh" | "recovery" = "latest",
): Promise<Record<string, ExchangeRateSnapshot>> {
  const quotes = Array.from(
    new Set(
      quoteCurrencies
        .map((currency) => currency.trim().toUpperCase())
        .filter((currency) => currency && currency !== "USD"),
    ),
  );

  if (quotes.length === 0) return {};
  return readCurrentPriceGeneration(() => loadQuotes(quotes, selection));
}

async function loadQuotes(
  quotes: string[], selection: "latest" | "fresh" | "recovery",
): Promise<Record<string, ExchangeRateSnapshot>> {

  try {
    // A newer reference date at one provider can hide a more recently fetched
    // quote at another. Filter before DISTINCT ON for fresh-only consumers.
    const fresh = selection !== "latest" ? Prisma.sql`
      AND rate > 0 AND rate <> 'NaN'::numeric AND length(trim(source)) > 0
      AND rate_date <= CURRENT_DATE
      AND fetched_at BETWEEN NOW() - make_interval(hours => ${MAX_FRESH_RATE_AGE_HOURS}::int) AND NOW()
    ` : Prisma.empty;
    // On recovery prefer the quote with the most validity left. A newer
    // reference date can belong to a feed expiring while this query runs.
    const order = selection === "recovery"
      ? Prisma.sql`fetched_at DESC, rate_date DESC, source, id`
      : Prisma.sql`rate_date DESC, fetched_at DESC${selection === "fresh" ? Prisma.sql`, source, id` : Prisma.empty}`;
    const rows = await prisma.$queryRaw<RawExchangeRate[]>(Prisma.sql`
      SELECT DISTINCT ON (quote_currency)
        base_currency,
        quote_currency,
        rate,
        source,
        rate_date,
        fetched_at
      FROM exchange_rates
      WHERE base_currency = 'USD'
        AND quote_currency IN (${Prisma.join(quotes)})
        AND status = 'active'
      ${fresh}
      ORDER BY quote_currency, ${order}
    `);

    return Object.fromEntries(
      rows.flatMap((row) => {
        const rate = toNumber(row.rate);
        return rate > 0 ? [[row.quote_currency, toSnapshot(row, rate)]] : [];
      }),
    );
  } catch (error) {
    console.error("Failed to load exchange rates in one batch", error);
    return {};
  }
}
