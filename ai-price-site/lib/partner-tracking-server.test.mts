import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  getPartnerTrackingDiagnostics,
  isSameOriginBrowserRequest,
  PartnerTrackingRateLimiter,
  processPartnerTrackingPost,
  resetPartnerTrackingRuntimeForTest,
  type DailyStatUpsertArgs,
  type HeaderReadableRequest,
  type PartnerTrackingDbClient,
} from "./partner-tracking-core.ts";
import {
  PARTNER_CLICK_METRIC,
  PARTNER_CLICK_PLACEMENTS,
  PARTNER_IMPRESSION_METRIC,
} from "./partner-click-tracking.ts";

const libDir = dirname(fileURLToPath(import.meta.url));
const siteDir = resolve(libDir, "..");

function makeRequest(options: {
  body: unknown;
  origin?: string | null;
  fetchSite?: string | null;
  referer?: string | null;
  host?: string;
  proto?: string;
}): HeaderReadableRequest & { text(): Promise<string> } {
  const raw = typeof options.body === "string" ? options.body : JSON.stringify(options.body);
  const headers = new Map<string, string>();
  headers.set("host", options.host ?? "geosub.org");
  headers.set("x-forwarded-proto", options.proto ?? "https");
  if (options.origin !== null) {
    headers.set("origin", options.origin ?? "https://geosub.org");
  }
  if (options.fetchSite !== null) {
    headers.set("sec-fetch-site", options.fetchSite ?? "same-origin");
  }
  if (options.referer !== null) {
    headers.set("referer", options.referer ?? "https://geosub.org/zh/ip-check");
  }
  return {
    headers: {
      get(name: string) {
        return headers.get(name.toLowerCase()) ?? null;
      },
    },
    url: "https://geosub.org/api/partner-clicks",
    async text() {
      return raw;
    },
  };
}

function createInMemoryDailyStatDb(options?: { failTransaction?: boolean }) {
  const rows = new Map<string, { metricValue: number; statDate: string; metricKey: string; dimensionType: string; dimensionKey: string }>();

  const db: PartnerTrackingDbClient = {
    dailyStat: {
      upsert(args: DailyStatUpsertArgs) {
        return args;
      },
    },
    async $transaction(operations: unknown[]) {
      if (options?.failTransaction) {
        throw new Error("Simulated DB transaction failure");
      }
      const upserts = operations as DailyStatUpsertArgs[];
      for (const op of upserts) {
        const keyObj = op.where.statDate_metricKey_dimensionType_dimensionKey;
        const statDateStr = keyObj.statDate.toISOString().slice(0, 10);
        const compositeKey = `${statDateStr}|${keyObj.metricKey}|${keyObj.dimensionType}|${keyObj.dimensionKey}`;
        const existing = rows.get(compositeKey);
        if (existing) {
          existing.metricValue += op.update.metricValue.increment;
        } else {
          rows.set(compositeKey, {
            statDate: statDateStr,
            metricKey: keyObj.metricKey,
            dimensionType: keyObj.dimensionType,
            dimensionKey: keyObj.dimensionKey,
            metricValue: op.create.metricValue,
          });
        }
      }
      return upserts.length;
    },
  };

  return { db, rows };
}

test("rate limiter checks global and placement quotas atomically before incrementing", () => {
  const limiter = new PartnerTrackingRateLimiter({
    windowMs: 60_000,
    globalLimit: 300,
    placementLimit: 120,
  });
  const t0 = 1_700_000_000_000;

  let allowedForBanner = 0;
  for (let i = 0; i < 300; i += 1) {
    if (limiter.allow("pricing_card_banner", t0)) {
      allowedForBanner += 1;
    }
  }
  assert.equal(allowedForBanner, 120);
  // Saturated placement must NOT consume global quota beyond 120
  assert.equal(limiter.getCount("global", t0), 120);
  assert.equal(limiter.getCount("placement:pricing_card_banner", t0), 120);

  // Other three placements can still consume the remaining 180 global quota
  let allowedForOthers = 0;
  for (const placement of ["ip_check_verdict", "ip_check_bottom", "ip_guide_card"] as const) {
    for (let i = 0; i < 60; i += 1) {
      if (limiter.allow(placement, t0)) {
        allowedForOthers += 1;
      }
    }
  }
  assert.equal(allowedForOthers, 180);
  assert.equal(limiter.getCount("global", t0), 300);

  // Next request on any placement is blocked by global limit
  assert.equal(limiter.allow("ip_guide_card", t0), false);

  // After window expires, quotas reset cleanly
  assert.equal(limiter.allow("pricing_card_banner", t0 + 60_001), true);
  assert.equal(limiter.getCount("global", t0 + 60_001), 1);
});

test("same-origin browser validation preserves security and browser compatibility", () => {
  // Standard Chrome/Safari/Firefox request
  assert.equal(
    isSameOriginBrowserRequest(
      makeRequest({
        body: {},
        origin: "https://geosub.org",
        fetchSite: "same-origin",
        referer: "https://geosub.org/zh/ip-check",
      }),
      "/zh/ip-check",
    ),
    true,
  );

  // Privacy browser truncating Referer to origin-only while keeping Sec-Fetch-Site: same-origin
  assert.equal(
    isSameOriginBrowserRequest(
      makeRequest({
        body: {},
        origin: "https://geosub.org",
        fetchSite: "same-origin",
        referer: "https://geosub.org/",
      }),
      "/zh/ip-check",
    ),
    true,
  );

  // Older WebView omitting Sec-Fetch-Site but sending valid Origin + full matching Referer
  assert.equal(
    isSameOriginBrowserRequest(
      makeRequest({
        body: {},
        origin: "https://geosub.org",
        fetchSite: null,
        referer: "https://geosub.org/zh/ip-check",
      }),
      "/zh/ip-check",
    ),
    true,
  );

  // Cross-site request rejected
  assert.equal(
    isSameOriginBrowserRequest(
      makeRequest({
        body: {},
        origin: "https://evil.example",
        fetchSite: "cross-site",
        referer: "https://evil.example/zh/ip-check",
      }),
      "/zh/ip-check",
    ),
    false,
  );

  // Spoofed Referer path rejected
  assert.equal(
    isSameOriginBrowserRequest(
      makeRequest({
        body: {},
        origin: "https://geosub.org",
        fetchSite: "same-origin",
        referer: "https://geosub.org/zh/ai-pricing/chatgpt",
      }),
      "/zh/ip-check",
    ),
    false,
  );

  // Missing both Sec-Fetch-Site and Referer rejected
  assert.equal(
    isSameOriginBrowserRequest(
      makeRequest({
        body: {},
        origin: "https://geosub.org",
        fetchSite: null,
        referer: null,
      }),
      "/zh/ip-check",
    ),
    false,
  );
});

test("API handler rejects invalid placement and excluded paths with 400 without DB writes", async () => {
  resetPartnerTrackingRuntimeForTest();
  const { db, rows } = createInMemoryDailyStatDb();

  const invalidPlacementRes = await processPartnerTrackingPost(
    makeRequest({ body: { placement: "unknown_slot", pagePath: "/zh/ip-check" } }),
    "click",
    { db },
  );
  assert.equal(invalidPlacementRes.status, 400);

  const testPathRes = await processPartnerTrackingPost(
    makeRequest({
      body: { placement: "ip_check_verdict", pagePath: "/zh/tracking-test" },
      referer: "https://geosub.org/zh/tracking-test",
    }),
    "click",
    { db },
  );
  assert.equal(testPathRes.status, 400);
  assert.equal(rows.size, 0);
});

test("concurrent clicks and impressions keep 4 dimensions consistent and archive by UTC day boundary", async () => {
  resetPartnerTrackingRuntimeForTest();
  const { db, rows } = createInMemoryDailyStatDb();
  const limiter = new PartnerTrackingRateLimiter({ globalLimit: 300, placementLimit: 120 });

  const day1 = new Date("2026-12-05T23:59:59.000Z");
  const day2 = new Date("2026-12-06T00:00:01.000Z");

  // 20 concurrent clicks across all 4 placements on day1
  const clickPromises = Array.from({ length: 20 }, (_, i) => {
    const placement = PARTNER_CLICK_PLACEMENTS[i % PARTNER_CLICK_PLACEMENTS.length];
    const pagePath = i % 2 === 0 ? "/zh/ip-check" : "/zh/ai-pricing/chatgpt";
    return processPartnerTrackingPost(
      makeRequest({
        body: { placement, pagePath },
        referer: `https://geosub.org${pagePath}`,
      }),
      "click",
      { db, rateLimiter: limiter, now: () => day1 },
    );
  });

  const responses = await Promise.all(clickPromises);
  assert.ok(responses.every((res) => res.status === 204));

  // Verify global === sum(placements) === sum(pages) === 20
  const globalRow = rows.get(`2026-12-05|${PARTNER_CLICK_METRIC}|global|global`);
  assert.equal(globalRow?.metricValue, 20);

  let placementSum = 0;
  let pageSum = 0;
  for (const row of rows.values()) {
    if (row.metricKey === PARTNER_CLICK_METRIC && row.dimensionType === "partner_placement") {
      placementSum += row.metricValue;
    }
    if (row.metricKey === PARTNER_CLICK_METRIC && row.dimensionType === "page") {
      pageSum += row.metricValue;
    }
  }
  assert.equal(placementSum, 20);
  assert.equal(pageSum, 20);
  assert.equal(rows.get(`2026-12-05|${PARTNER_CLICK_METRIC}|utc_hour|23`)?.metricValue, 20);

  // Impression on day2 archives under 2026-12-06 UTC
  const impRes = await processPartnerTrackingPost(
    makeRequest({
      body: { placement: "ip_check_verdict", pagePath: "/zh/ip-check" },
      referer: "https://geosub.org/zh/ip-check",
    }),
    "impression",
    { db, now: () => day2 },
  );
  assert.equal(impRes.status, 204);
  assert.equal(rows.get(`2026-12-06|${PARTNER_IMPRESSION_METRIC}|utc_hour|00`)?.metricValue, 1);
  assert.equal(
    rows.get(`2026-12-06|${PARTNER_IMPRESSION_METRIC}|global|global`)?.metricValue,
    1,
  );
});

test("transaction failure produces zero partial writes and increments observability counters", async () => {
  resetPartnerTrackingRuntimeForTest();
  const { db, rows } = createInMemoryDailyStatDb({ failTransaction: true });
  const tinyLimiter = new PartnerTrackingRateLimiter({ globalLimit: 2, placementLimit: 1 });

  // 1st click passes limiter, fails DB transaction -> 202, writeFailed +1, 0 rows written
  const failRes = await processPartnerTrackingPost(
    makeRequest({
      body: { placement: "pricing_card_banner", pagePath: "/zh/ip-check" },
    }),
    "click",
    { db, rateLimiter: tinyLimiter },
  );
  assert.equal(failRes.status, 202);
  assert.equal(rows.size, 0);

  // 2nd click on same placement is rate-limited -> 202, rateLimited +1
  const limitedRes = await processPartnerTrackingPost(
    makeRequest({
      body: { placement: "pricing_card_banner", pagePath: "/zh/ip-check" },
    }),
    "click",
    { db, rateLimiter: tinyLimiter },
  );
  assert.equal(limitedRes.status, 202);

  const diag = getPartnerTrackingDiagnostics();
  assert.equal(diag.clicks.writeFailedTotal, 1);
  assert.equal(diag.clicks.byPlacement.pricing_card_banner.writeFailed, 1);
  assert.equal(diag.clicks.rateLimitedTotal, 1);
  assert.equal(diag.clicks.byPlacement.pricing_card_banner.rateLimited, 1);
  assert.equal(diag.impressions.rateLimitedTotal, 0);
  assert.equal(diag.impressions.writeFailedTotal, 0);
});

test("aggregate-daily-stats.cjs never overwrites cookieless partner metrics", () => {
  const scriptSrc = readFileSync(
    resolve(siteDir, "scripts", "aggregate-daily-stats.cjs"),
    "utf8",
  );
  assert.equal(scriptSrc.includes(PARTNER_CLICK_METRIC), false);
  assert.equal(scriptSrc.includes(PARTNER_IMPRESSION_METRIC), false);
});
