import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  formatPartnerCtr,
  formatPartnerSampleRatio,
  validatePartnerAnalyticsSnapshot,
} from "./admin-partner-model.ts";
import { ADMIN_PARTNER_SQL } from "./admin-partner-query.ts";
import { PARTNER_CLICK_PLACEMENTS } from "./partner-click-tracking.ts";

const require = createRequire(import.meta.url);
const { Client } = require("pg");
const libDir = dirname(fileURLToPath(import.meta.url));
const siteDir = resolve(libDir, "..");

const url =
  process.env.GEOSUB_TRAFFIC_TEST_DATABASE_URL ||
  (process.env.CI ? process.env.DATABASE_URL : undefined);

test("formatPartnerCtr shows 未采集 when impressions are null, never 0%", () => {
  assert.equal(formatPartnerCtr(10, null), "未采集");
  assert.equal(formatPartnerCtr(0, null), "未采集");
  assert.equal(formatPartnerCtr(0, 0), "—");
  assert.equal(formatPartnerCtr(5, 0), "—");
  assert.equal(formatPartnerCtr(10, 100), "10.0%");
  assert.equal(formatPartnerCtr(20, 1000), "2.0%");
});

test("formatPartnerSampleRatio handles zero cookieless clicks cleanly", () => {
  assert.equal(formatPartnerSampleRatio(0, 0), "—");
  assert.equal(formatPartnerSampleRatio(35, 100), "35.0%");
});

test("validatePartnerAnalyticsSnapshot accepts valid snapshot and rejects invalid data", () => {
  const valid = validatePartnerAnalyticsSnapshot({
    version: 1,
    capturedAt: "2026-12-06T08:00:00.000Z",
    timezone: "UTC",
    ranges: [
      {
        range: 7,
        start: "2026-11-29",
        end: "2026-12-05",
        clicks: 100,
        impressions: null,
        impressionDays: 0,
        consentedClicks: 35,
        placements: [
          { placement: "pricing_card_banner", clicks: 60, impressions: null },
          { placement: "ip_check_verdict", clicks: 20, impressions: null },
          { placement: "ip_check_bottom", clicks: 12, impressions: null },
          { placement: "ip_guide_card", clicks: 8, impressions: null },
        ],
        topPages: [{ pagePath: "/zh/ai-pricing/chatgpt", clicks: 50, impressions: null }],
      },
    ],
  });
  assert.equal(valid.ranges[0].clicks, 100);
  assert.equal(valid.ranges[0].impressions, null);

  const day = { date: "2026-12-05", clicks: 0, impressions: null };
  assert.deepEqual(validatePartnerAnalyticsSnapshot({ ...valid, days: [day] }).days, [day]);
  for (const days of [[day, day], [{ ...day, clicks: -1 }], [{ ...day, impressions: -1 }]]) {
    assert.throws(() => validatePartnerAnalyticsSnapshot({ ...valid, days }));
  }
  assert.throws(() => validatePartnerAnalyticsSnapshot({
    ...valid,
    ranges: [{ ...valid.ranges[0], prevClickDays: 8 }],
  }));
  assert.throws(() => validatePartnerAnalyticsSnapshot({}));
  assert.throws(() =>
    validatePartnerAnalyticsSnapshot({
      version: 1,
      capturedAt: "2026-12-06T08:00:00.000Z",
      timezone: "UTC",
      ranges: [
        {
          range: 7,
          start: "2026-11-29",
          end: "2026-12-05",
          clicks: -1,
          impressions: null,
          impressionDays: 0,
          consentedClicks: 0,
          placements: [],
          topPages: [],
        },
      ],
    }),
  );
});

test("commercial product attribution only extracts button_key prefix when colon-delimited product key matches", () => {
  const queriesSrc = readFileSync(
    resolve(siteDir, "app", "admin", "queries.ts"),
    "utf8",
  );
  assert.equal(
    queriesSrc.includes("NULLIF(SPLIT_PART(event.button_key, ':', 1), '')"),
    false,
    "Legacy unguarded SPLIT_PART(button_key, ':', 1) must not remain in queries.ts",
  );
  assert.match(
    queriesSrc,
    /WHEN event\.button_key ~ '\^\[a-z0-9\]\[a-z0-9-\]\*:'/,
  );
});

test(
  "partner analytics SQL keeps dimensions separate, never mixes consented events, and distinguishes null impressions",
  { skip: !url },
  async (t) => {
    const target = new URL(url!);
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) &&
        /(?:_test|_ci)$/.test(target.pathname),
      "Partner SQL tests require an explicitly configured local test/CI database",
    );
    const db = new Client({ connectionString: url });
    await db.connect();
    try {
      await db.query("BEGIN");
      await db.query(`
        CREATE TEMP TABLE event_logs(
          created_at timestamptz,
          event_key text,
          page_path text,
          source text
        ) ON COMMIT DROP;
        CREATE TEMP TABLE daily_stats(
          stat_date date,
          metric_key text,
          metric_value int,
          dimension_type text,
          dimension_key text
        ) ON COMMIT DROP;

        -- 100 clicks written across all 3 dimensions on 2026-12-06 UTC (today)
        INSERT INTO daily_stats VALUES
          ('2026-12-06', 'cookieless_partner_clicks_v1', 100, 'global', 'global'),
          ('2026-12-06', 'cookieless_partner_clicks_v1', 60, 'partner_placement', 'pricing_card_banner'),
          ('2026-12-06', 'cookieless_partner_clicks_v1', 25, 'partner_placement', 'ip_check_verdict'),
          ('2026-12-06', 'cookieless_partner_clicks_v1', 10, 'partner_placement', 'ip_check_bottom'),
          ('2026-12-06', 'cookieless_partner_clicks_v1', 5, 'partner_placement', 'ip_guide_card'),
          ('2026-12-06', 'cookieless_partner_clicks_v1', 60, 'page', '/zh/ai-pricing/chatgpt'),
          ('2026-12-06', 'cookieless_partner_clicks_v1', 40, 'page', '/zh/ip-check');

        -- 35 consented click_affiliate events + 1 internal link click (must not be counted)
        INSERT INTO event_logs
        SELECT '2026-12-06T06:00:00Z'::timestamptz, 'click_affiliate', '/zh/ai-pricing/chatgpt', 'ip_partner'
        FROM generate_series(1, 35);
        INSERT INTO event_logs VALUES
          ('2026-12-06T06:05:00Z', 'click_internal_link', '/zh/ai-pricing/chatgpt', 'ip_check_promo_banner'),
          ('2026-12-06T06:06:00Z', 'click_affiliate', '/zh/tracking-test', 'ip_partner');
      `);

      const read = async () =>
        validatePartnerAnalyticsSnapshot(
          (await db.query(ADMIN_PARTNER_SQL, ["2026-12-06T08:00:00.000Z"])).rows[0].data,
        );

      await t.test("total is 100 (not 300, not 135) and impressions are null before collection", async () => {
        const snapshot = await read();
        const today = snapshot.ranges.find((r) => r.range === 1)!;
        assert.equal(today.clicks, 100);
        assert.equal(today.consentedClicks, 35);
        assert.equal(today.impressions, null);
        assert.equal(formatPartnerCtr(today.clicks, today.impressions), "未采集");
        assert.deepEqual(today.placements.map(({ placement }) => placement), PARTNER_CLICK_PLACEMENTS);
        assert.equal(
          today.placements.reduce((sum, p) => sum + p.clicks, 0),
          100,
        );
        assert.equal(today.topPages[0].pagePath, "/zh/ai-pricing/chatgpt");
        assert.equal(today.topPages[0].clicks, 60);
      });

      await t.test("impressions populate CTR accurately once collected", async () => {
        await db.query(`
          INSERT INTO daily_stats VALUES
            ('2026-12-06', 'cookieless_partner_impressions_v1', 1000, 'global', 'global'),
            ('2026-12-06', 'cookieless_partner_impressions_v1', 600, 'partner_placement', 'pricing_card_banner'),
            ('2026-12-06', 'cookieless_partner_impressions_v1', 250, 'partner_placement', 'ip_check_verdict');
        `);
        const snapshot = await read();
        const today = snapshot.ranges.find((r) => r.range === 1)!;
        assert.equal(today.impressions, 1000);
        assert.equal(formatPartnerCtr(today.clicks, today.impressions), "10.0%");
        const verdict = today.placements.find((p) => p.placement === "ip_check_verdict")!;
        assert.equal(verdict.impressions, 250);
        assert.equal(formatPartnerCtr(verdict.clicks, verdict.impressions), "10.0%");
      });
      await t.test("complete UTC periods include real zeroes and only global daily counters", async () => {
        await db.query(`
          INSERT INTO daily_stats VALUES
            ('2026-11-22', 'cookieless_partner_clicks_v1', 8, 'global', 'global'),
            ('2026-11-22', 'cookieless_partner_impressions_v1', 40, 'global', 'global'),
            ('2026-11-30', 'cookieless_partner_clicks_v1', 5, 'global', 'global'),
            ('2026-11-30', 'cookieless_partner_clicks_v1', 5, 'partner_placement', 'product_overview_banner'),
            ('2026-11-30', 'cookieless_partner_clicks_v1', 5, 'utc_hour', '23'),
            ('2026-12-01', 'cookieless_partner_impressions_v1', 0, 'global', 'global');
        `);
        const snapshot = await read();
        const week = snapshot.ranges.find((r) => r.range === 7)!;
        assert.deepEqual([week.clicks, week.impressions, week.clickDays, week.impressionDays], [5, 0, 7, 1]);
        assert.deepEqual([week.prevClicks, week.prevImpressions, week.prevClickDays, week.prevImpressionDays], [8, 40, 7, 1]);
        assert.equal(week.placements.find(p => p.placement === "product_overview_banner")?.clicks, 5);
        const days = snapshot.days!;
        assert.equal(days.length, 14);
        assert.equal(days[0].date, "2026-11-22");
        assert.deepEqual(days.at(-1), { date: "2026-12-05", clicks: 0, impressions: null });
        assert.deepEqual(days.find(day => day.date === "2026-12-01"), { date: "2026-12-01", clicks: 0, impressions: 0 });
        assert.deepEqual(days.find(day => day.date === "2026-11-30"), { date: "2026-11-30", clicks: 5, impressions: null });
        const quarter = snapshot.ranges.find(r => r.range === 90)!;
        assert.equal(quarter.clickDays, 14);
        assert.equal(quarter.prevClicks, null);
      });
    } finally {
      await db.query("ROLLBACK");
      await db.end();
    }
  },
);
