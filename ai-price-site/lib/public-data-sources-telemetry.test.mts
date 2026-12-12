import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { inspect } from "node:util";
import vm from "node:vm";
import { Client } from "pg";
import ts from "typescript";
import * as cachePolicy from "./public-pricing-cache.ts";
import * as fixtures from "./test-fixtures/homepage.ts";
import type { PublicDataSourcesTelemetry } from "./public-data-sources-telemetry.ts";

const require = createRequire(import.meta.url);
const readerUrl = new URL("./public-data-sources-telemetry.ts", import.meta.url);
const compiled = ts.transpileModule(readFileSync(readerUrl, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const empty = {
  products: { ai: 0, streaming: 0, software: 0 }, plans: 0, countries: 0,
  ios: { count: 0, checkedAt: null }, web: { count: 0, checkedAt: null },
  observations: { approved: 0, confirmed: 0, held: 0 }, regions: [], rates: {},
};

function reader({
  query = async () => [empty], fixture = false, history = [],
}: {
  query?: (sql: string) => Promise<unknown[]>;
  fixture?: boolean;
  history?: { observedAt: string; id?: string; afterAmount?: number }[];
} = {}) {
  const logs: unknown[][] = [];
  const settings: { tags: string[]; revalidate: number }[] = [];
  let queries = 0;
  const runtime = {
    "./prisma": { prisma: {
      $queryRaw: async (statement: TemplateStringsArray | { text: string }) => {
        queries++;
        const sql = "text" in statement ? statement.text : statement.join("");
        return query(sql);
      },
    } },
    "./test-fixtures/homepage": { ...fixtures, isHomepageFixtureEnabled: () => fixture },
    "./cached-price-history-radar": {
      loadPriceHistoryGlobalRadar: async () => ({ events: history, observedCodes: [] }),
    },
    "next/cache": {
      unstable_cache: (load: () => Promise<unknown>, _keys: string[], options: typeof settings[number]) => {
        settings.push(options);
        let cached: unknown;
        return async () => (cached ??= await load());
      },
    },
    "server-only": {},
  };
  const exports = {} as { getPublicDataSourcesTelemetry: () => Promise<PublicDataSourcesTelemetry | null> };
  vm.runInNewContext(compiled, {
    exports, Date, Intl, console: { error: (...args: unknown[]) => logs.push(args) },
    require(id: string) {
      const key = id.replace(/\.ts$/, "");
      if (Object.hasOwn(runtime, key)) return runtime[key as keyof typeof runtime];
      return require(key.startsWith(".") ? key + ".ts" : id);
    },
  }, { filename: readerUrl.pathname });
  return { read: exports.getPublicDataSourcesTelemetry, logs, settings, queryCount: () => queries };
}

test("an empty database reports measured zero counts and missing dates", async () => {
  const r = reader();
  const data = await r.read();
  assert.ok(data);
  assert.deepEqual(JSON.parse(JSON.stringify(data)), {
    products: empty.products, plans: 0, countries: 0, ios: empty.ios, web: empty.web,
    observations: empty.observations, regions: [], latestChangeAt: null,
    fx: { fetchedAt: null, rateDate: null, freshCurrencies: 0, stale: false },
  });
  assert.equal(r.logs.length, 0);
});

test("a failed read returns unavailable and logs only a structured failure", async () => {
  const secret = "private-job-id /admin/queue SELECT raw_payload FROM price_observations";
  const r = reader({ query: async () => { throw new Error(secret); } });
  assert.equal(await r.read(), null);
  assert.ok(r.logs.some(args => args.some(arg => typeof arg === "object" && arg !== null)));
  assert.doesNotMatch(inspect(r.logs, { depth: null }), /private-job-id|\/admin\/|SELECT|raw_payload/);
});

test("the pricing cache keeps both channel clocks and rechecks FX expiry at read time", async t => {
  const now = Date.parse("2026-02-04T12:00:00.000Z");
  t.mock.timers.enable({ apis: ["Date"], now });
  const fetchedAt = new Date(now - 18 * 3_600_000).toISOString();
  const rate = { rate: 1.5, source: "private FX source", rateDate: "2026-02-03", fetchedAt, isFallback: false };
  const ios = { count: 17, checkedAt: "2026-02-04T06:00:00.000Z" };
  const web = { count: 2, checkedAt: "2026-02-03T18:31:00.000Z" };
  const changed = "2026-02-01T09:11:00.000Z";
  const r = reader({
    query: async () => [{ ...empty, ios, web, rates: { CAD: rate } }],
    history: [{ observedAt: changed, afterAmount: 777.77, id: "private-event-id" }],
  });
  const data = await r.read();
  assert.ok(data);
  assert.deepEqual(data.ios, ios);
  assert.deepEqual(data.web, web);
  assert.equal(data.latestChangeAt, changed);
  assert.equal(data.fx.freshCurrencies, 1);
  assert.equal(data.fx.fetchedAt, fetchedAt);
  assert.equal(data.fx.rateDate, rate.rateDate);
  assert.equal(data.fx.stale, false);
  assert.doesNotMatch(JSON.stringify(data), /private|777\.77|afterAmount|raw_payload/);
  t.mock.timers.tick(1);
  const expired = await r.read();
  assert.ok(expired);
  assert.equal(expired.fx.stale, true);
  assert.equal(expired.fx.freshCurrencies, 0);
  assert.equal(expired.fx.fetchedAt, fetchedAt);
  assert.equal(r.queryCount(), 1);
  assert.ok(r.settings.some(options => options.tags.includes(cachePolicy.PUBLIC_PRICING_CACHE_TAG)
    && options.tags.includes(cachePolicy.PUBLIC_EXCHANGE_RATE_CACHE_TAG)
    && options.revalidate === cachePolicy.PUBLIC_PRICING_REVALIDATE_SECONDS));
});

test("the development fixture follows the test clock on every read, including across UTC dates", async t => {
  const hour = 3_600_000;
  const start = Date.parse("2026-06-01T01:30:00.000Z");
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const r = reader({ fixture: true, query: async () => { throw new Error("unexpected database read"); } });

  for (const now of [start, start + 49 * hour]) {
    t.mock.timers.setTime(now);
    const snapshot = await r.read();
    assert.ok(snapshot && snapshot.ios.count > 0 && snapshot.regions.length > 0);
    const hoursAgo = (hours: number) => new Date(now - hours * hour).toISOString();
    assert.equal(snapshot.ios.checkedAt, hoursAgo(1));
    assert.equal(snapshot.web.checkedAt, hoursAgo(2));
    assert.equal(snapshot.latestChangeAt, hoursAgo(48));
    assert.deepEqual({ ...snapshot.fx }, {
      fetchedAt: hoursAgo(3), rateDate: hoursAgo(3).slice(0, 10), freshCurrencies: 2, stale: false,
    });
    assert.deepEqual({ ...snapshot.observations }, { approved: 24, confirmed: 90, held: 6 });
    assert.deepEqual(await r.read(), snapshot);
  }
  assert.equal(r.queryCount(), 0);
});

const testUrl = process.env.GEOSUB_TELEMETRY_TEST_DATABASE_URL;
const pgTest = { skip: testUrl ? false : "requires a local PostgreSQL test database with the GeoSub schema" };

async function withTemporaryTables(run: (db: Client) => Promise<void>) {
  const url = new URL(testUrl!);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
  const db = new Client({ connectionString: testUrl });
  await db.connect();
  try {
    await db.query("BEGIN");
    for (const table of ["products", "plans", "countries", "price_sources", "region_prices", "price_observations", "exchange_rates"]) {
      await db.query(`CREATE TEMP TABLE ${table} ON COMMIT DROP AS SELECT * FROM public.${table} WITH NO DATA`);
    }
    await db.query("SET LOCAL search_path = pg_temp, pg_catalog");
    await run(db);
  } finally {
    await db.query("ROLLBACK").finally(() => db.end());
  }
}

test("PostgreSQL counts only the distinct products and plans with formal prices and ranks twelve regions", pgTest, async () => {
  await withTemporaryTables(async db => {
    await db.query(`
      INSERT INTO products (id, category, status) VALUES
        (md5('A')::uuid, 'ai', 'published'), (md5('B')::uuid, 'software', 'published'),
        (md5('C')::uuid, 'streaming', 'published'), (md5('D')::uuid, 'ai', 'draft'),
        (md5('E')::uuid, 'ai', 'published'), (md5('F')::uuid, 'ai', 'published');
      INSERT INTO plans (id, product_id, status) VALUES
        (md5('a')::uuid, md5('A')::uuid, 'published'), (md5('b')::uuid, md5('B')::uuid, 'published'),
        (md5('c')::uuid, md5('A')::uuid, 'review'), (md5('d')::uuid, md5('D')::uuid, 'published'),
        (md5('a2')::uuid, md5('A')::uuid, 'published'), (md5('no-price')::uuid, md5('B')::uuid, 'published'),
        (md5('e')::uuid, md5('E')::uuid, 'published'), (md5('f')::uuid, md5('F')::uuid, 'published');
      INSERT INTO countries (id, code, name_en, name_zh, is_supported)
        SELECT md5(code)::uuid, code, code, code, true FROM unnest(
          ARRAY['US','JP','TR','HK','TW','GB','CA','AU','BR','IN','DE','ES','FR','PH']) code;
      INSERT INTO price_sources (id, type) VALUES
        (md5('web')::uuid,'official_page'), (md5('other')::uuid,'third_party');
      INSERT INTO region_prices (product_id, plan_id, country_id, billing_platform, price_type, status,
        data_quality, local_price, price_usd, currency, last_checked_at, primary_source_id)
        SELECT md5('A')::uuid, md5('a')::uuid, id, 'ios', 'list_price', 'published',
          'verified', 5, 5, 'USD', NOW() - INTERVAL '2 hours', NULL FROM countries;
      INSERT INTO region_prices (product_id, plan_id, country_id, billing_platform, price_type, status,
        data_quality, local_price, price_usd, currency, last_checked_at, primary_source_id)
        SELECT md5(product)::uuid, md5(plan)::uuid, md5(region)::uuid, platform::public.billing_platform,
          'list_price', state::public.publish_status, quality::public.data_quality, 9, 9, 'USD',
          NOW() - INTERVAL '3 hours', md5(source)::uuid
        FROM (VALUES ('A','a','US','web','published','verified','web'),
          ('A','a','TR','web','published','verified','web'), ('B','b','TR','web','published','verified','web'),
          ('A','a','HK','web','published','verified','other'), ('A','a','JP','android','published','verified','web'),
          ('A','a','TW','web','published','estimated','web'), ('A','a','FR','web','review','verified','web'),
          ('A','c','GB','web','published','verified','web'), ('D','d','PH','web','published','verified','web'),
          ('A','a2','TR','web','published','verified','web'), ('E','e','JP','android','published','verified','web'),
          ('F','f','US','web','published','verified','other')
        ) x(product,plan,region,platform,state,quality,source);
      INSERT INTO exchange_rates (base_currency, quote_currency, rate, source, status, rate_date, fetched_at)
        VALUES ('USD','JPY',140,'official','active',CURRENT_DATE,NOW() - INTERVAL '2 hours'),
          ('USD','JPY',139,'official','active',CURRENT_DATE - 1,NOW() - INTERVAL '22 hours'),
          ('USD','EUR',1,'official','active',CURRENT_DATE - 1,NOW() - INTERVAL '19 hours'),
          ('USD','AUD',2,'official','inactive',CURRENT_DATE,NOW()), ('USD','CAD',0,'official','active',CURRENT_DATE,NOW());
    `);
    const data = await reader({ query: async sql => (await db.query(sql)).rows }).read();
    assert.ok(data);
    // A has two eligible plans and overlaps both channels. C is a published shell.
    // B also has an unpriced plan, while E and F have only ineligible prices.
    assert.deepEqual({ ...data.products }, { ai: 1, streaming: 0, software: 1 });
    assert.equal(data.plans, 3);
    assert.equal(data.countries, 14);
    assert.equal(data.ios.count, 14);
    assert.equal(data.web.count, 4);
    assert.ok(data.ios.checkedAt && data.web.checkedAt && data.ios.checkedAt > data.web.checkedAt);
    assert.equal(data.regions.length, 12);
    assert.deepEqual(Array.from(data.regions, region => region.code),
      ["TR", "AU", "BR", "CA", "DE", "ES", "FR", "GB", "HK", "IN", "JP", "PH"]);
    assert.equal(data.regions[0].ios, 1);
    assert.equal(data.regions[0].web, 3);
    assert.equal(data.regions[0].checkedAt, data.ios.checkedAt);
    assert.equal(data.fx.freshCurrencies, 1);
  });
});

test("PostgreSQL assigns each observation to exactly one review bucket within the inclusive 30-day window", pgTest, async () => {
  const apple = { auto_review_reason_code: "superseded_by_published_price" };
  const web = { automatic_resolution: "superseded_by_stable_official_web_price" };
  const consensus = { auto_review_reason_code: "superseded_by_app_store_consensus" };
  type Bucket = keyof PublicDataSourcesTelemetry["observations"];
  type Example = [description: string, status: string, anomaly: boolean | null,
    payload: Record<string, string> | null, expected: Bucket | null, age?: string];
  const examples: Example[] = [
    ["published-price confirmation", "ignored", false, apple, "confirmed"],
    ["stable official Web confirmation", "ignored", false, web, "confirmed"],
    ["older conflicting App Store consensus sample", "ignored", false, consensus, "held"],
    ["two confirmation markers still count once", "ignored", false, { ...apple, ...web }, "confirmed"],
    ["flagged routine ignores go to review", "ignored", true, apple, "held"],
    ["flagged approvals go to review", "approved", true, null, "held"],
    ["null flag on an approval", "approved", null, null, "approved"],
    ["null flag on a Web confirmation", "ignored", null, web, "confirmed"],
    ["ignored without either key", "ignored", false, { internal: "private-job-id" }, "held"],
    ["ignored with SQL NULL payload", "ignored", false, null, "held"],
    ["pending with a confirmation marker", "pending", false, apple, "held"],
    ["rejected with a confirmation marker", "rejected", false, web, "held"],
    ["approval with both markers remains approved", "approved", false, { ...apple, ...web }, "approved"],
    ["window starts exactly 30 days ago", "approved", false, null, "approved", "30 days"],
    ["current instant is included", "ignored", false, web, "confirmed", "0 seconds"],
    ["just before the window", "ignored", false, apple, null, "30 days 1 microsecond"],
    ["just after the window", "approved", false, null, null, "-1 microsecond"],
  ];

  await withTemporaryTables(async db => {
    const expected = { approved: 0, confirmed: 0, held: 0 };
    for (const [description, status, anomaly, payload, bucket, age = "1 day"] of examples) {
      await db.query(`INSERT INTO pg_temp.price_observations (observed_at, status, anomaly_flag, raw_payload)
        VALUES (NOW() - $1::interval, $2::public.observation_status, $3, $4::jsonb)`,
      [age, status, anomaly, payload]);
      if (bucket) expected[bucket]++;
      // Read after each insertion so mutually cancelling misclassifications cannot pass.
      const data = await reader({ query: async sql => (await db.query(sql)).rows }).read();
      assert.ok(data, description);
      assert.deepEqual({ ...data.observations }, expected, description);
      assert.doesNotMatch(JSON.stringify(data), /raw_payload|private-job-id|superseded_by/);
    }
    const { rows: [window] } = await db.query(`SELECT count(*)::integer AS samples
      FROM pg_temp.price_observations WHERE observed_at BETWEEN NOW() - INTERVAL '30 days' AND NOW()`);
    assert.equal(expected.approved + expected.confirmed + expected.held, window.samples);
  });
});
