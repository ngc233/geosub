import assert from "node:assert/strict";
import test from "node:test";
import { getBeijingHourSlots } from "../../../lib/aggregate-page-views.ts";
import { trafficPaths, type TrafficSnapshot, type TrafficHour } from "../../../lib/admin-traffic-model.ts";
import { ADMIN_PARTNER_SQL } from "../../../lib/admin-partner-query.ts";
import { PARTNER_CLICK_PLACEMENTS } from "../../../lib/partner-click-tracking.ts";
import { analyticsSeries, metricDelta, seriesCsv, toggleMetric, tooltipLeft } from "./analytics-series.ts";

const capture = "2026-12-11T20:30:00Z"; // Beijing, December 12 at 04:30.
function snapshot(): TrafficSnapshot {
  function hours(side: 0 | 1): TrafficHour[] {
    return getBeijingHourSlots(new Date(capture), side).map(({ start, hour }) => {
      const state = side === 0 && hour > 4 ? "future" : side === 1 && hour === 2 ? "uncollected" : "collected";
      const measured = state === "collected";
      return { side, hour, start, state, partial: side === 0 && hour === 4 || side === 1 && hour === 3,
        pv: measured ? (side === 1 ? 2 : 10) : null,
        clicks: measured ? (hour === 1 ? 1 : 0) : null,
        impressions: measured ? (hour === 1 ? 4 : 0) : null,
        uv: state === "future" ? null : 1, sessions: state === "future" ? null : 2 };
    });
  }
  return { version: 2, timezone: "UTC", capturedAt: capture, days: [], totals: [], hours: [...hours(0), ...hours(1)],
    hourlySample: { uv: 3, sessions: 7, comparableUv: 2, prevComparableUv: 1,
      comparableSessions: 4, prevComparableSessions: 2, comparableHourCount: 4 } };
}
test("24 Shanghai hours in each local day map to consecutive UTC buckets across midnight", () => {
  const today = getBeijingHourSlots(new Date(capture)), yesterday = getBeijingHourSlots(new Date(capture), 1);
  assert.equal(today.length, 24);
  assert.deepEqual(today[0], { hour: 0, start: "2026-12-11T16:00:00.000Z", statDate: "2026-12-11", utcHourKey: "16" });
  assert.equal(today[8].statDate, "2026-12-12");
  assert.equal(today[8].utcHourKey, "00");
  assert.equal(new Set([...yesterday, ...today].map(s => s.start)).size, 48);
});
test("only comparable complete hours enter deltas; sample uniques use server-side period counts", () => {
  const { rows, summaries, sessions } = analyticsSeries(snapshot(), null, 1);
  assert.equal(rows[5].state, "future");
  assert.equal(rows[5].current.pv, null);
  assert.equal(rows[2].previous.pv, null);
  assert.equal(rows[2].previous.uv, 1);
  assert.equal(rows[0].current.clicks, 0);
  assert.equal(rows[0].current.ctr, null);
  assert.equal(summaries.pv.value, 50);
  assert.equal(summaries.pv.compareValue, 20);
  assert.equal(summaries.pv.previous, 4);
  assert.deepEqual([summaries.uv.value, summaries.uv.compareValue, summaries.uv.previous, sessions], [3, 2, 1, 7]);
  assert.equal(summaries.ctr.value, 25);
  assert.equal(rows[3].baselinePv, null);
  assert.equal(rows[4].baselinePv, null);
});
test("no matched hour baseline preserves current and missing exposures remain unknown", () => {
  const data = snapshot();
  for (const h of data.hours!) {
    h.impressions = null;
    if (h.side === 1) Object.assign(h, { state: "uncollected", pv: null, clicks: null });
  }
  const { summaries } = analyticsSeries(data, null, 1);
  assert.equal(summaries.pv.value, 50);
  assert.equal(summaries.pv.previous, null);
  assert.equal(summaries.pv.baseline, "小时基线累计中");
  assert.equal(summaries.ctr.value, null);
  assert.equal(summaries.ctr.note, "曝光未采集");
});
test("selection retains a primary axis, replaces secondary, and keeps at least one", () => {
  assert.deepEqual(toggleMetric(["pv", "clicks"], "ctr"), ["pv", "ctr"]);
  assert.deepEqual(toggleMetric(["pv", "ctr"], "pv"), ["ctr"]);
  assert.deepEqual(toggleMetric(["ctr"], "ctr"), ["ctr"]);
  assert.deepEqual(toggleMetric(["ctr"], "uv"), ["ctr", "uv"]);
});
test("tooltip flips after 55% and clamps to the visible mobile viewport", () => {
  assert.equal(tooltipLeft(300, .55, 1000, 212), 316);
  assert.equal(tooltipLeft(600, .551, 1000, 212), 372);
  for (const x of [0, 1, 100, 194, 260, 388, 390]) {
    const left = tooltipLeft(x, x / 390, 390, 212);
    assert.ok(left >= 0 && left + 212 <= 390);
  }
});
test("count deltas include signed amounts and relative percent, CTR uses percentage points", () => {
  assert.equal(metricDelta("pv", 1227, 960)?.text, "↑ +267 (+27.8%)");
  assert.equal(metricDelta("clicks", 991, 1076)?.text, "↓ -85 (-7.9%)");
  assert.equal(metricDelta("ctr", 4.42, 4)?.text, "↑ +0.42 个百分点");
  assert.equal(metricDelta("pv", 1, 0)?.text, "↑ +1");
  assert.equal(metricDelta("pv", 0, 0)?.text, "持平");
  assert.equal(metricDelta("pv", 0, null), null);
});
test("cubic paths split on missing data and stay inside neighboring observations", () => {
  const values = [0, 68, 0, 0, 91, 1, 2, null, 3, 100, 0];
  const paths = trafficPaths(values.map((y, x) => ({ x, y })));
  assert.equal(paths.length, 2);
  const segments = paths.flatMap(path => Array.from(path.matchAll(/ C([^ ]+) ([^ ]+) ([^ ]+)/g)));
  assert.equal(segments.length, 8);
  for (const [, left, right, endpoint] of segments) {
    const [end, y3] = endpoint.split(",").map(Number), y0 = values[end - 1]!;
    const y1 = Number(left.split(",")[1]), y2 = Number(right.split(",")[1]);
    for (let step = 0; step <= 20; step++) {
      const t = step / 20, u = 1 - t;
      const y = u ** 3 * y0 + 3 * u ** 2 * t * y1 + 3 * u * t ** 2 * y2 + t ** 3 * y3;
      assert.ok(y >= Math.min(y0, y3) - 1e-9 && y <= Math.max(y0, y3) + 1e-9);
    }
  }
});
test("partner SQL includes all placements in canonical order", () => {
  const cte = ADMIN_PARTNER_SQL.match(/placements\(placement, sort_order\) AS \(([\s\S]+?)\n\)/)?.[1];
  assert.ok(cte);
  assert.deepEqual(Array.from(cte.matchAll(/\('([^']+)', (\d+)\)/g), m => m[1]), [...PARTNER_CLICK_PLACEMENTS]);
});
test("the hourly CSV retains timezone, collection state and actual zero separately", () => {
  const { rows } = analyticsSeries(snapshot(), null, 1);
  const lines = seriesCsv(rows, true, capture).split("\n");
  const offsetSnapshot = snapshot();
  offsetSnapshot.hours![0].start = "2026-12-12T00:00:00+08:00";
  const exported = seriesCsv(analyticsSeries(offsetSnapshot, null, 1).rows, true, capture);
  assert.match(exported.split("\n")[1], /^"2026-12-11T16:00:00.000Z","00:00"/);
  assert.equal(lines.length, 25);
  assert.match(lines[0], /slot_start_utc,hour_asia_shanghai,state,partial,pv_eligible,partner_clicks,partner_impressions/);
  assert.match(lines[1], /"collected","false","10","0","0",""/);
  assert.match(lines[6], /"future","false","","","","","",""/);
});

test("daily aggregation joins dates from the same source and leaves gaps on their calendar dates", () => {
  const day = { date: "2026-12-07", pv: 12, uv: 4, sessions: 6, raw_views: 12, consented_views: 6, missing_session: 0 };
  const data: TrafficSnapshot = { ...snapshot(), days: [day], totals: [{ ...day, range: 7, side: 0, start: "2026-12-04", end: "2026-12-10" }] };
  const partner = { version: 1 as const, timezone: "UTC" as const, capturedAt: capture, source: "当前数据库实时聚合（daily_stats）",
    ranges: [{ range: 7, start: "2026-12-04", end: "2026-12-10", clicks: 6, prevClicks: 5,
      impressions: 20, impressionDays: 1, clickDays: 7, prevClickDays: 7, consentedClicks: 0, placements: [], topPages: [] }],
    days: [{ date: day.date, clicks: 6, impressions: 20 }] };
  const { rows, summaries } = analyticsSeries(data, partner, 7);
  assert.equal(rows[3].label, day.date);
  assert.equal(rows[3].current.ctr, 30);
  assert.equal(rows[4].current.clicks, null);
  assert.equal(rows[4].baselinePv, 12);
  assert.equal(rows[3].baselinePv, null);
  assert.equal(summaries.pv.previous, null);
  assert.equal(summaries.ctr.value, null, "partial exposure coverage must not yield a period CTR");
  assert.equal(summaries.clicks.previous, 5);
  const snapshotSeries = analyticsSeries({ ...data, source: "生产只读聚合快照" }, partner, 7);
  const differentDates = analyticsSeries(data, { ...partner, ranges: [{ ...partner.ranges[0], end: "2026-12-09" }] }, 7);
  for (const series of [snapshotSeries, differentDates]) {
    assert.notEqual(series.sourceNote, "");
    assert.equal(series.rows[3].current.clicks, null);
    assert.equal(series.summaries.clicks.value, null);
    assert.equal(series.summaries.clicks.previous, null);
    assert.match(seriesCsv(series.rows, false, capture).split("\n")[4], /,"","",""$/);
  }
  assert.equal(analyticsSeries(null, partner, 7).rows[3].current.clicks, 6);
  assert.equal(analyticsSeries({ ...data, source: "生产只读聚合快照" }, partner, 1).rows[1].current.clicks, 1);
});
