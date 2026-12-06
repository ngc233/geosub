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

test("partner analytics binds an explicit UTC instant before PostgreSQL applies its session time zone", async (t) => {
  const instant = "2026-12-06T00:00:01.000Z";
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(instant) });
  const ts = require("typescript");
  const source = readFileSync(resolve(siteDir, "lib", "admin-partner.ts"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const queryObserved = new Error("observed capture-time bind");
  const adminPrisma = { $queryRawUnsafe: async (query: string, parameter: unknown) => {
    assert.equal(query, ADMIN_PARTNER_SQL);
    assert.equal(parameter, instant);
    throw queryObserved;
  } };
  const load = (id: string) => {
    if (id === "./prisma") return { adminPrisma };
    if (id === "./admin-partner-query") return { ADMIN_PARTNER_SQL };
    return {};
  };
  const reader = {} as { readAdminPartnerAnalytics: () => Promise<unknown> };
  new Function("exports", "require", outputText)(reader, load);
  await assert.rejects(reader.readAdminPartnerAnalytics(), queryObserved);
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

      await t.test("UTC windows remain exact across a session's daylight-saving transition", async () => {
        await db.query("SET LOCAL TIME ZONE 'America/Los_Angeles'");
        const snapshot = await read();
        const today = Date.parse("2026-12-06T00:00:00.000Z");
        for (const range of snapshot.ranges) {
          const start = range.range === 1 ? today : today - range.range * 86_400_000;
          const end = range.range === 1 ? today : today - 86_400_000;
          assert.equal(range.start, new Date(start).toISOString().slice(0, 10));
          assert.equal(range.end, new Date(end).toISOString().slice(0, 10));
        }
      });

      await t.test("total is 100 (not 300, not 135) and impressions are null before collection", async () => {
        const snapshot = await read();
        const today = snapshot.ranges.find((r) => r.range === 1)!;
        assert.equal(today.clicks, 100);
        assert.equal(today.consentedClicks, 35);
        assert.equal(today.impressions, null);
        assert.equal(formatPartnerCtr(today.clicks, today.impressions), "未采集");
        assert.equal(today.placements.length, 4);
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
    } finally {
      await db.query("ROLLBACK");
      await db.end();
    }
  },
);
