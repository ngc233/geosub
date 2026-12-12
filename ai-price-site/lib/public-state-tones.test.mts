import assert from "node:assert/strict";
import test from "node:test";
import { buildPriceHistoryRadar, type RadarEventItem } from "./public-map-views.ts";
import { getRadarTones, getTimezoneTone } from "./public-state-tones.ts";

function event(direction: RadarEventItem["direction"], day: number): RadarEventItem {
  const amount = direction === "decrease" ? 90.8 : 110;
  return {
    id: String(day), beforeId: String(day - 1), countryCode: "PH",
    productSlug: "sample", productName: "Sample", planName: "Monthly",
    observedAt: new Date(Date.UTC(2026, 0, day)).toISOString(),
    beforeObservedAt: new Date(Date.UTC(2026, 0, day - 1)).toISOString(),
    beforeAmount: 100, afterAmount: amount, currency: "PHP", billingCycle: "monthly",
    direction, percent: direction === "decrease" ? -9.2 : 10,
  };
}

function node(events: RadarEventItem[]) {
  return buildPriceHistoryRadar(events, ["PH"]).nodes[0];
}

for (const [direction, tone] of [["decrease", "low"], ["increase", "high"]] as const) {
  const latest = event(direction, 10);
  const earlier = event(direction === "increase" ? "decrease" : "increase", 5);
  const tones = { tone, pulseTone: tone, bubbleTone: tone, pillTone: tone };

  test(`mixed radar with latest ${direction} uses the latest direction and a neutral count`, () => {
    const mixed = node([earlier, latest]);
    assert.equal(mixed.status, "mixed");
    assert.deepEqual(getRadarTones(mixed), { ...tones, pillTone: undefined });
  });

  test(`filtered single ${direction} colors the percentage like its event`, () => {
    const filtered = [latest, earlier].filter((item) => item.direction === direction);
    assert.deepEqual(getRadarTones(node(filtered)), tones);
  });

  test(`multiple ${direction} events retain the same-direction count color`, () => {
    assert.deepEqual(getRadarTones(node([latest, event(direction, 5)])), tones);
  });
}

test("monitored and absent nodes have no alert, pulse or colored statistic", () => {
  for (const target of [node([]), null]) {
    assert.deepEqual(getRadarTones(target), {
      tone: "monitored", pulseTone: undefined, bubbleTone: "baseline", pillTone: undefined,
    });
  }
});

const mismatch = { timezoneConsistent: false, riskLevel: "medium" } as const;
const self = { loading: false, isCustomQuery: false, assessment: mismatch };

test("initial IP loading and unknown timezones are neutral", () => {
  assert.equal(getTimezoneTone({ ...self, loading: true, assessment: undefined }), undefined);
  assert.equal(getTimezoneTone({ ...self, assessment: { ...mismatch, timezoneConsistent: null } }), undefined);
});

test("rechecking hides the previous timezone result until the new response", () => {
  for (const [assessment, tone] of [
    [mismatch, "medium"],
    [{ ...mismatch, riskLevel: "high" }, "high"],
    [{ ...mismatch, timezoneConsistent: true }, "low"],
  ] as const) {
    assert.equal(getTimezoneTone({ ...self, assessment }), tone);
    assert.equal(getTimezoneTone({ ...self, assessment, loading: true }), undefined);
  }
});

test("custom IP queries never inherit the browser timezone warning", () => {
  assert.equal(getTimezoneTone({ ...self, isCustomQuery: true }), undefined);
});
