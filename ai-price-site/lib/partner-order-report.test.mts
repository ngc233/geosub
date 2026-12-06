import assert from "node:assert/strict";
import test from "node:test";
import type { PartnerAnalyticsSnapshot, PartnerRangeSummary } from "./admin-partner-model.ts";
import { PARTNER_CLICK_PLACEMENTS } from "./partner-click-tracking.ts";
import { withPartnerOrders } from "./partner-order-report.ts";

function range(days: number, start: string, end: string): PartnerRangeSummary {
  return { range: days, start, end, clicks: 4, impressions: 8, impressionDays: 1, consentedClicks: 1,
    placements: PARTNER_CLICK_PLACEMENTS.map((placement) => ({ placement, clicks: 1, impressions: 2 })),
    topPages: [] };
}
const snapshot: PartnerAnalyticsSnapshot = {
  version: 1, timezone: "UTC", capturedAt: "2026-12-06T12:30:00.000Z",
  ranges: [range(1, "2026-12-06", "2026-12-06"), range(7, "2026-11-29", "2026-12-05")],
};
const fixtureToken = "t".repeat(32);
const from = Date.parse("2026-11-29T00:00:00Z") / 1000;
const until = Date.parse(snapshot.capturedAt) / 1000 + 1;
const row = { date: "2026-12-06", placement: "ip_check_bottom", first_purchases: 4 };

test("reads only merchant aggregates and joins first purchases to the matching UTC window and position", async () => {
  const data = await withPartnerOrders(snapshot, fixtureToken, async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://ppyh.net");
    assert.equal(url.pathname, "/api/v1/hangxian/reports/geosub-first-purchases");
    assert.equal(url.searchParams.get("from"), String(from));
    assert.equal(url.searchParams.get("until"), String(until));
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + fixtureToken);
    assert.equal(init?.redirect, "error");
    return Response.json({ version: 1, from, until, rows: [
      row, { date: "2026-11-29", placement: "ip_guide_card", first_purchases: 2 },
      { date: "2026-12-05", placement: "ip_guide_card", first_purchases: 3 },
    ] });
  });
  assert.equal(data.orderReportStatus, "available");
  assert.deepEqual(data.ranges[0].placements.map((p) => p.firstPurchases), [0, 0, 4, 0]);
  assert.deepEqual(data.ranges[1].placements.map((p) => p.firstPurchases), [0, 0, 0, 5]);
});

test("empty reports mean zero, but unconfigured, failed, or invalid reports leave counts unknown", async () => {
  const empty = await withPartnerOrders(snapshot, fixtureToken, async () => Response.json({ version: 1, from, until, rows: [] }));
  assert.equal(empty.ranges[0].placements[0].firstPurchases, 0);
  const absent = await withPartnerOrders(snapshot, undefined, () => { throw Error("unexpected request"); });
  assert.equal(absent.orderReportStatus, "unconfigured");
  for (const [status, payload] of [
    [401, {}], [200, { version: 1, from, until: until - 1, rows: [] }],
    ...[[row, row], [{ ...row, placement: "unknown" }], [{ ...row, first_purchases: -1 }],
      [{ ...row, date: "2026-11-28" }]].map((rows) => [200, { version: 1, from, until, rows }]),
  ] as [number, unknown][]) {
    const failed = await withPartnerOrders(snapshot, fixtureToken, async () => Response.json(payload, { status }));
    assert.equal(failed.orderReportStatus, "unavailable");
    assert.equal(failed.ranges[0].placements[0].firstPurchases, undefined);
    assert.equal(failed.ranges[0].clicks, 4);
  }
});
