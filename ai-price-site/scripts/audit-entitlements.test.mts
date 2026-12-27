import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { acceptBaseline, audit, extract, readSource, reviewDates, sourceURL } from "./audit-entitlements.mjs";

const facts = JSON.parse(await readFile(new URL("../lib/entitlement-facts.json", import.meta.url), "utf8"));
const now = Date.parse("2026-12-27T15:00:00Z");
const sample = facts.find((x: { id: string }) => x.id === "spotify-seats");
const link = sample.sources[0];
const one = { ...sample, sources: [link] };
const body = (n: number) => "<main>Here are the benefits for the household sharing plan at the same address. Up to " +
  n + " Premium accounts included in this recurring monthly plan. Additional members cost extra.</main>";
const pilot = { now, scan: true, pause: async () => {}, load: async () => extract(body(4)) };

test("the committed review roster has real URLs and an event for the next Microsoft transition", async () => {
  const report = await audit(facts, { now });
  assert.equal(report.scanned, 0);
  assert.ok(report.facts >= 19);
  const ms = facts.find((x: { id: string }) => x.id === "microsoft-365-renewal");
  for (const [date, phase] of [["2027-04-25", "upcoming"], ["2027-05-02", "today"], ["2027-05-09", "follow_up"]])
    assert.ok(reviewDates(ms, date).includes("nextMilestone_" + phase));
  assert.ok(reviewDates(one, one.reviewDueAt).includes("due"));
  assert.ok(reviewDates(one, "2030-01-01").includes("overdue"));
});

test("one fetch per shared source, weekly cadence, no refresh of the editorial review date", async () => {
  const prior = await audit([one, { ...one, id: "other" }], pilot);
  assert.equal(prior.scanned, 1);
  const same = await audit([one], { ...pilot, now: now + 60_000, prior });
  assert.equal(same.scanned, 0);
  const changed = await audit([one], { ...pilot, now: now + 7 * 86400000, prior, load: async () => extract(body(6)) });
  assert.equal(changed.scanned, 1);
  assert.deepEqual(changed.sources[link].added, ["6 premium accounts"]);
  assert.deepEqual(changed.sources[link].removed, ["4 premium accounts"]);
  assert.equal(changed.queue[0].reviewedAt, one.reviewedAt);
  assert.ok(changed.queue[0].signals.includes("terms_changed"));
  const repeated = await audit([one], { ...pilot, prior: changed, force: true, load: async () => extract(body(6)) });
  assert.deepEqual(changed.sources[link].baseline, repeated.sources[link].baseline);
  assert.equal(repeated.queue.length, 1);
  assert.throws(() => acceptBaseline(repeated, "000"), /invalid_baseline/);
  const ack = acceptBaseline(repeated, repeated.sources[link].latest.hash);
  const done = await audit([one], { now, prior: ack });
  assert.equal(done.queue.length, 0);
  assert.equal(repeated.sources[link].status, "changed");
});

test("an unavailable source escalates without losing the last good signature", async () => {
  const prior = await audit([one], pilot);
  const failing = { ...pilot, force: true, load: async () => { throw Error("transient"); } };
  const first = await audit([one], { ...failing, prior });
  assert.equal(first.sources[link].status, "source_error");
  const second = await audit([one], { ...failing, prior: first });
  assert.ok(second.queue[0].signals.includes("source_review"));
  const ok = await audit([one], { ...pilot, force: true, prior: second });
  assert.equal(ok.sources[link].status, "unchanged");
  assert.equal(ok.queue.length, 0);
});

test("exclude navigation, detect negation and decline redirects or non-HTML", async () => {
  assert.deepEqual(extract("<nav>7</nav>" + body(4)), extract(body(4)));
  assert.notEqual(extract(body(4).replace("included", "not included")).hash, extract(body(4)).hash);
  assert.throws(() => extract("<html>log in</html>"), /source_unreadable/);
  assert.throws(() => sourceURL("http://localhost"), /unapproved_source/);
  assert.throws(() => sourceURL("https://www.spotify.com.example.org/"), /unapproved_source/);
  await assert.rejects(readSource(link, async () => new Response(null, {status:302})), /http_302/);
  await assert.rejects(readSource(link, async () => new Response("test")), /manual_format/);
});
