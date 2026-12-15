import test from "node:test";
import assert from "node:assert/strict";
import {
  computeQuotaCadenceStats,
  eventSchema,
  officialSource,
  publicSnapshot,
  readState,
  heartbeat,
  mergedEvents,
  seeds,
  quotaMetadata,
} from "./quota-reset-tracker.ts";
import { getLanguageSwitchHref } from "./language-switch-route.ts";

test("only product-specific HTTPS originals, scoped GitHub and exact status paths", () => {
  for (const name of ["OpenAI", "OpenAIDevs", "thsottiaux"])
    assert.ok(officialSource("codex", `https://x.com/${name}/status/1`));
  for (const name of [
    "_mohansolo",
    "_anshulr",
    "googleaidevs",
    "GoogleDeepMind",
    "googledevs",
  ])
    assert.ok(officialSource("antigravity", `https://x.com/${name}/status/1/`));
  assert.ok(
    officialSource(
      "antigravity",
      "https://github.com/google-gemini/gemini-cli",
    ),
  );
  assert.ok(officialSource("codex", "https://github.com/openai/codex"));
  for (const bad of [
    "http://openai.com",
    "javascript:alert(1)",
    "https://openai.com:443/",
    "https://a@openai.com",
    "https://openai.com.bad.org/",
    "https://github.com/openai/../evil",
    "https://github.com/other/",
    "https://x.com/random/status/1",
    "https://x.com/OpenAI/status/1/photo",
    "https://x.com/_varunmohan/status/1",
    "https://x.com/OpenAI/status/1\\",
  ])
    assert.equal(officialSource("codex", bad), false, bad);
});
test("drafts stay private and archived IDs mask seeds", () => {
  const state = readState(),
    draft = { ...seeds[0], id: "test-only", announcedAtUtc: "2025-01-01" };
  assert.ok(
    seeds.filter((e) => e.kind === "rule_change" && !e.effectiveAtUtc)
      .length === 2,
  );
  state.candidates.push({
    candidateId: "candidate",
    draft,
    detectedAtUtc: "2026-12-13T00:01:00Z",
    evidenceQuote: "fixture",
    status: "pending",
  });
  assert.deepEqual(mergedEvents(state), seeds);
  state.published.push(draft, {
    ...seeds[0],
    archivedAt: "2026-12-13T00:01:00Z",
  });
  assert.deepEqual(mergedEvents(readState(JSON.stringify(state))), [
    ...seeds.slice(1),
    draft,
  ]);
  state.published.push(draft);
  assert.throws(() => readState(JSON.stringify(state)));
  for (const invalid of [
    { scopeNote: { zh: " ", en: "x" } },
    { tiers: [] },
    { announcedAtUtc: "2026-02-31" },
    { effectiveAtUtc: "today" },
    { sources: [...draft.sources, { url: "https://bad.org", label: "bad" }] },
  ])
    assert.ok(!eventSchema.safeParse({ ...draft, ...invalid }).success);
});
test("manual, healthy and delayed monitors never guess success", () => {
  const m = readState().monitor,
    now = Date.now();
  assert.equal(heartbeat(m), "manual");
  m.enabled = true;
  assert.equal(heartbeat(m), "delayed");
  m.lastSucceededAtUtc = new Date(now).toISOString();
  assert.equal(heartbeat(m, now), "active");
  assert.equal(heartbeat(m, now + 1800001), "delayed");
  assert.equal(heartbeat(m, now - 1), "delayed");
  m.lastError = "failed";
  assert.equal(heartbeat(m, now), "delayed");
});
test("disconnected storage returns only reviewed seeds for HTTP rendering", async () => {
  const snapshot = await publicSnapshot(async () => {
    throw Error("offline");
  });
  assert.deepEqual(snapshot.events, seeds);
  assert.equal(snapshot.monitor.enabled, false);
  assert.deepEqual((await publicSnapshot(async () => null)).events, seeds);
});
test("bilingual routes stay out of index", () => {
  for (const tool of ["codex", "antigravity"] as const) {
    const meta = quotaMetadata("zh", tool);
    assert.deepEqual(meta.robots, { index: false, follow: true });
    assert.equal(getLanguageSwitchHref(meta.alternates.canonical, "ja"), "/ja");
    assert.equal(
      getLanguageSwitchHref(meta.alternates.canonical, "en"),
      meta.alternates.languages.en,
    );
  }
});
test("local civil intervals, merged evidence and monthly counts", () => {
  assert.ok(
    !officialSource("antigravity", "https://x.com/_varunmohan/status/1"),
  );
  const rows = ["2026-03-01", "2026-03-04", "2026-03-12"].map((d, i) => ({
    ...seeds[0],
    id: "r-" + i,
    kind: i === 1 ? ("banked_grant" as const) : ("global_reset" as const),
    effectiveAtUtc: d + "T01:00:00Z",
  }));
  const stats = computeQuotaCadenceStats(
    [
      ...rows,
      { ...rows[0], sources: [...rows[0].sources, ...rows[1].sources] },
      { ...rows[0], kind: "rate_boost", id: "boost" },
      { ...rows[0], id: "later", effectiveAtUtc: "2028-01-01" },
    ],
    Date.parse("2026-03-12T04:00:00Z"),
    "America/New_York",
  );
  assert.equal(stats.resets.length, 3);
  assert.equal(stats.median, 5.5);
  assert.equal(stats.longest, 8);
  assert.equal(stats.months.get("2026-02")?.length, 1);
  assert.equal(stats.months.get("2026-03")?.length, 2);
  assert.equal(computeQuotaCadenceStats([], 0).median, null);
});
