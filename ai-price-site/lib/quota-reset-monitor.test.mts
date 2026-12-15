import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  fetchVerifiedXPostOembed,
  applyScan,
  cursorSchema,
  endpoints,
  extractCandidate,
  handles,
  mergePending,
  newCursor,
  persistScan,
  scan,
  type Evidence,
} from "./quota-reset-monitor.ts";
import {
  heartbeat,
  quotaKey,
  readState,
  seeds,
  type QuotaResetEvent,
} from "./quota-reset-tracker.ts";

const now = new Date("2026-12-13T08:00:00Z");
const occurred = "We just reset Codex limits for all Pro users.";
const when = "2026-12-13T07:01:23Z";
const source: Evidence = {
  tool: "codex",
  text: occurred,
  url: "https://x.com/thsottiaux/status/101",
  announcedAtUtc: when,
};
const decision = (
  text = occurred,
  kind: QuotaResetEvent["kind"] = "global_reset",
) => ({
  actionable: true,
  tense: "occurred",
  kind,
  tiers: ["Pro"],
  title: { zh: "测试重置", en: "Test reset" },
  summary: { zh: "测试摘要", en: "Fixture" },
  scopeNote: { zh: "仅限 Pro", en: "Pro only" },
  evidenceQuote: text,
});
const examples = [
  [occurred, "occurred", "global_reset"],
  ["We will reset limits tomorrow.", "future_scheduled", null],
  ["We are considering another reset.", "speculative", null],
  ["Everyone gets a banked reset.", "occurred", "banked_grant"],
  ["We've doubled rate limits for the weekend.", "occurred", "rate_boost"],
  [
    "The service is back online after the outage.",
    "outage_recovery_only",
    null,
  ],
] as const;
const json = (obj: unknown) => new Response(JSON.stringify(obj));
const users = Object.keys(handles).map((username, i) => ({
  username,
  id: String(i + 1),
}));
const env = { GEOSUB_X_BEARER_TOKEN: "offline" };
function mock() {
  const requests: URL[] = [];
  const bodies: Record<string, string> = {
    [endpoints.index]: JSON.stringify({
      docs: [
        { sha: "first", url: "/docs/plans/", markdownUrl: "/docs/plans.md" },
      ],
    }),
    [endpoints.rss]:
      "<rss><item><title>Quota update</title><pubDate>Sat, 12 Dec 2026 12:00:00 GMT</pubDate><link>https://antigravity.google/blog/limits</link></item></rss>",
    [endpoints.atom]:
      "<feed><entry><updated>" +
      when +
      '</updated><title>Quota</title><link href="https://github.com/openai/codex/releases/tag/fixture"/></entry></feed>',
    [endpoints.releases]: JSON.stringify({
      releases: [
        {
          product: "cli",
          version: "1",
          url: "/docs/changelog/#cli",
          date: "2026-12-12",
          description: "Quota changes",
        },
      ],
    }),
    [endpoints.help]:
      "<article><div>Updated: today</div>Codex limits</article>",
    [endpoints.status]: JSON.stringify({
      status: { description: "Operational" },
      page: { updated_at: when },
      components: [],
    }),
  };
  const posts = new Map<string, string>();
  const fetchFn: typeof fetch = async (input) => {
    const u = new URL(String(input));
    requests.push(u);
    if (u.pathname === "/2/users/by") return json({ data: users });
    if (u.hostname === "api.x.com") {
      const id = u.pathname.split("/")[3],
        text = posts.get(id),
        cold = !u.searchParams.has("since_id");
      const newest_id = cold ? "100" : "101";
      if (!cold && !text) return json({ meta: { result_count: 0 } });
      return json({
        data: [
          {
            author_id: id,
            id: newest_id,
            text: "truncated",
            created_at: cold ? "2020-01-01T00:00:00Z" : when,
            note_tweet: { text: text ?? occurred },
          },
        ],
        meta: { newest_id, result_count: 1 },
      });
    }
    if (!(u.href in bodies)) throw Error("not a fixture");
    return new Response(bodies[u.href]);
  };
  return { fetchFn, bodies, requests, posts };
}
for (const [text, tense, kind] of examples)
  test("golden: " + text, async () => {
    const fixture = mock();
    const cursor = newCursor(now);
    cursor.since.thsottiaux = "100";
    fixture.posts.set("1", text);
    const report = await scan(cursor, {
      now,
      env,
      fetchFn: fixture.fetchFn,
      classifyFn: async (item) => {
        assert.equal(item.text, text);
        return kind ? decision(text, kind) : { actionable: false, tense };
      },
    });
    assert.deepEqual(report.errors, []);
    assert.equal(report.counts.classified, 1);
    assert.equal(report.candidates.length, kind ? 1 : 0);
    if (kind) {
      const [c] = report.candidates;
      assert.equal(c.status, "pending");
      assert.equal(c.draft.kind, kind);
      assert.equal(c.draft.scopeNote.en, "Pro only");
      assert.equal(c.draft.announcedAtUtc, when);
      assert.equal(
        c.draft.effectiveAtUtc,
        kind === "global_reset" ? when : null,
      );
    } else
      assert.equal(
        extractCandidate({ ...source, text }, decision(text), now),
        null,
      );
  });
test("only quoted evidence, locked URLs, validated scope and explicit times", () => {
  const raw = decision();
  for (const invalid of [
    { evidenceQuote: "We reset all limits today." },
    { evidenceQuote: "We just" },
    { scopeNote: { zh: "", en: "all" } },
    { url: "https://example.org" },
    { actionable: false },
    { tense: "irrelevant" },
  ])
    assert.equal(extractCandidate(source, { ...raw, ...invalid }, now), null);
  assert.equal(
    extractCandidate(
      { ...source, url: "https://x.com/outsider/status/1" },
      raw,
      now,
    ),
    null,
  );
  assert.equal(
    extractCandidate(
      { ...source, text: occurred.replace("just", "  just\n") },
      raw,
      now,
    )?.draft.sources[0].url,
    source.url,
  );
  const text = "Codex weekly limits reset at " + when;
  assert.equal(
    extractCandidate(
      { ...source, text },
      { ...decision(text), effectiveAtUtc: when },
      now,
    )?.draft.effectiveAtUtc,
    when,
  );
  assert.equal(
    extractCandidate(
      { ...source, text },
      { ...decision(text), effectiveAtUtc: now.toISOString() },
      now,
    )?.draft.effectiveAtUtc,
    null,
  );
});
test("batch account resolution, no historic backfill, since_id and independent evidence", async () => {
  const f = mock();
  const options = {
    now,
    env,
    fetchFn: f.fetchFn,
    classifyFn: async () => decision(),
  };
  const first = await scan(newCursor(now), options);
  assert.equal(first.counts.classified, 0);
  assert.equal(first.candidates.length, 0);
  assert.equal(first.cursor.posts, 8);
  assert.equal(f.requests.filter((u) => u.pathname.endsWith("/by")).length, 1);
  assert.ok(
    f.requests
      .filter((u) => u.pathname.endsWith("/tweets"))
      .every(
        (u) =>
          u.searchParams.get("max_results") === "5" &&
          u.searchParams.get("exclude") === "replies,retweets",
      ),
  );
  f.requests.length = 0;
  f.posts.set("1", occurred);
  f.posts.set("2", occurred);
  const second = await scan(first.cursor, options);
  assert.equal(second.cursor.since.thsottiaux, "101");
  assert.ok(!f.requests.some((u) => u.pathname.endsWith("/by")));
  assert.ok(
    f.requests
      .filter((u) => u.pathname.endsWith("/tweets"))
      .every((u) => u.searchParams.get("since_id") === "100"),
  );
  const state = readState();
  assert.deepEqual(applyScan(state, second), { added: 1, merged: 1 });
  assert.equal(state.candidates.length, 1);
  assert.equal(state.candidates[0].draft.sources.length, 2);
  assert.deepEqual(state.published, []);
  assert.deepEqual(mergePending(state, second.candidates), {
    added: 0,
    merged: 0,
  });
  assert.equal(heartbeat(state.monitor, +now), "active");
  const published = readState();
  published.published.push(state.candidates[0].draft);
  assert.equal(mergePending(published, second.candidates).added, 0);
  const later = extractCandidate(
    { ...source, announcedAtUtc: "2026-12-12T00:00:00Z" },
    decision(),
    now,
  )!;
  assert.equal(mergePending(state, [later]).added, 1);
});
test("explicit user IDs bypass lookup and a mismatched author fails closed", async () => {
  const f = mock();
  const settings = {
    ...env,
    GEOSUB_X_USER_IDS_JSON: JSON.stringify(
      Object.fromEntries(users.map((u) => [u.username, u.id])),
    ),
  };
  const report = await scan(newCursor(now), {
    env: settings,
    now,
    fetchFn: async (u) =>
      String(u).includes("/1/tweets")
        ? json({
            data: [
              { id: "123", author_id: "77", text: occurred, created_at: when },
            ],
            meta: { result_count: 1, newest_id: "123" },
          })
        : f.fetchFn(u),
  });
  assert.ok(report.errors.length);
  assert.equal(report.cursor.since.thsottiaux, undefined);
  assert.ok(!f.requests.some((u) => u.pathname.endsWith("/by")));
  assert.throws(() => cursorSchema.parse({ ...report.cursor, other: true }));
});
test("budget halts X only, rolls at UTC midnight, missing credentials are explicit", async () => {
  const f = mock();
  const cursor = newCursor(now);
  cursor.posts = 80;
  const a = await scan(cursor, { env, now, fetchFn: f.fetchFn });
  assert.equal(a.x, "x_daily_budget_reached");
  assert.ok(!a.activeSources.includes("x.com"));
  assert.equal(f.requests.length, 6);
  const b = await scan(a.cursor, {
    env,
    now: new Date("2026-12-14T00:00:00Z"),
    fetchFn: f.fetchFn,
  });
  assert.equal(b.cursor.posts, 8);
  assert.ok(b.activeSources.includes("x.com"));
  const c = await scan(cursor, { env: {}, now, fetchFn: f.fetchFn });
  assert.equal(c.x, "x_skipped_no_token");
  assert.deepEqual(c.errors, []);
  assert.ok(!c.activeSources.includes("x.com"));
  assert.ok(
    (
      await scan(cursor, {
        env: { GEOSUB_QUOTA_RESET_REQUIRE_X: "true" },
        now,
        fetchFn: f.fetchFn,
      })
    ).errors.includes("x_required_missing"),
  );
});
test("document and feed baseline, volatile markup, changes and canonical evidence", async () => {
  const f = mock();
  const opts = {
    now,
    env: {},
    fetchFn: f.fetchFn,
    classifyFn: async (item: Evidence) => decision(item.text, "rule_change"),
  };
  const first = await scan(newCursor(now), opts);
  f.bodies[endpoints.help] = f.bodies[endpoints.help].replace(
    "today",
    "yesterday",
  );
  const stable = await scan(first.cursor, opts);
  assert.equal(stable.counts.classified, 0);
  f.bodies[endpoints.help] =
    "<article>Codex limits now include weekly allowances.</article>";
  f.bodies[endpoints.index] = f.bodies[endpoints.index].replace(
    "first",
    "second",
  );
  f.bodies["https://antigravity.google/docs/plans.md"] =
    "Plan quotas now refresh weekly.";
  f.bodies[endpoints.rss] = f.bodies[endpoints.rss].replace(
    "blog/limits",
    "blog/new-limits",
  );
  const result = await scan(stable.cursor, opts);
  assert.deepEqual(result.errors, []);
  assert.equal(result.counts.classified, 3);
  assert.equal(result.candidates.length, 3);
  assert.equal(
    result.candidates[0].draft.sources[0].url,
    "https://antigravity.google/docs/plans.md",
  );
  assert.equal(result.candidates[2].draft.effectiveAtUtc, null);
  assert.equal((await scan(result.cursor, opts)).counts.classified, 0);
});
for (const status of [429, 500])
  test(
    "failed upstream " + status + " preserves success without secrets",
    async () => {
      const f = mock(),
        state = readState();
      state.monitor.lastSucceededAtUtc = when;
      const r = await scan(newCursor(now), {
        now,
        env: {},
        fetchFn: async (u) =>
          u === endpoints.atom
            ? new Response("Bearer secret-token", { status })
            : f.fetchFn(u),
      });
      applyScan(state, r);
      assert.equal(heartbeat(state.monitor, +now), "delayed");
      assert.equal(state.monitor.lastSucceededAtUtc, when);
      assert.match(state.monitor.lastError!, /\[REDACTED\]/);
      assert.ok(!JSON.stringify(r).includes("secret-token"));
    },
  );
test("classification failure charges reads without advancing and retries the same post", async () => {
  const f = mock();
  const opts = { env, now, fetchFn: f.fetchFn };
  const first = await scan(newCursor(now), opts);
  f.posts.set("1", occurred);
  const failed = await scan(first.cursor, {
    ...opts,
    classifyFn: async () => {
      throw Error("Bearer secret-token");
    },
  });
  assert.equal(failed.cursor.posts, 9);
  assert.equal(failed.cursor.since.thsottiaux, "100");
  assert.ok(!JSON.stringify(failed).includes("secret-token"));
  assert.ok(failed.errors.length);
  const retried = await scan(failed.cursor, {
    ...opts,
    env: { ...env, GEOSUB_QUOTA_CLASSIFIER_API_KEY: "test-only" },
    fetchFn: async (u, init) => {
      if (String(u).endsWith("/chat/completions")) {
        assert.equal(init?.redirect, "error");
        assert.equal(JSON.parse(String(init?.body)).temperature, 0);
        return json({
          choices: [{ message: { content: JSON.stringify(decision()) } }],
        });
      }
      return f.fetchFn(u);
    },
  });
  assert.equal(retried.cursor.since.thsottiaux, "101");
  assert.equal(retried.candidates.length, 1);
});
test("transaction re-reads admin writes under the shared lock, never publishes, and rolls back on failure", async () => {
  const f = mock();
  const r = await scan(newCursor(now), { env: {}, now, fetchFn: f.fetchFn });
  r.candidates.push(extractCandidate(source, decision(), now)!);
  const state = readState(),
    sql: string[] = [];
  let saved = readState(),
    fail = false;
  const db = {
    query: async (q: string, args?: string[]) => {
      sql.push(q);
      if (q.includes("pg_advisory_xact_lock(721091525)"))
        state.published = [{ ...seeds[0], archivedAt: when }];
      if (q.startsWith("SELECT value_text"))
        return { rows: [{ value_text: JSON.stringify(state) }] };
      if (args?.[1] === quotaKey) saved = readState(args[3]);
      else if (fail && q.startsWith("INSERT")) throw Error("write failed");
      return { rows: [] };
    },
  } as unknown as Parameters<typeof persistScan>[0];
  await persistScan(db, r);
  assert.deepEqual(saved.published, state.published);
  assert.equal(saved.candidates.length, 1);
  assert.equal(sql[0], "BEGIN");
  assert.match(sql[1], /721091525/);
  assert.equal(sql.at(-1), "COMMIT");
  fail = true;
  await assert.rejects(persistScan(db, r));
  assert.equal(sql.at(-1), "ROLLBACK");
});
test("native Node CLI loads the real graph without Next, credentials or network", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--conditions=react-server",
      "--experimental-strip-types",
      "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      fileURLToPath(
        new URL("../scripts/run-quota-reset-monitor.mts", import.meta.url),
      ),
      "--dry-run",
    ],
    {
      encoding: "utf8",
      env: { NODE_ENV: "test", GEOSUB_QUOTA_RESET_MONITOR_ENABLED: "false" },
      timeout: 15000,
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).dryRun, true);
});

test("unfinished X pages resume without skipping older posts across the daily cutoff", async () => {
  const f = mock(),
    cursor = newCursor(now);
  cursor.since.thsottiaux = "100";
  cursor.posts = 75;
  const ranges: string[] = [];
  const fetchFn: typeof fetch = async (input) => {
    const url = new URL(String(input));
    if (!url.pathname.endsWith("/1/tweets")) return f.fetchFn(input);
    ranges.push(url.searchParams.get("until_id") ?? "first");
    const older = url.searchParams.has("until_id");
    const data = (older ? ["101"] : ["106", "105", "104", "103", "102"]).map(
      (id) => ({ id, author_id: "1", text: occurred, created_at: when }),
    );
    return json({
      data,
      meta: {
        newest_id: data[0].id,
        result_count: data.length,
        ...(older ? {} : { next_token: "more" }),
      },
    });
  };
  const opts = { fetchFn, env, classifyFn: async () => decision() };
  const a = await scan(cursor, { ...opts, now });
  assert.equal(a.cursor.posts, 80);
  assert.equal(a.x, "x_daily_budget_reached");
  assert.equal(a.cursor.since.thsottiaux, "100");
  assert.equal(a.cursor.pages.thsottiaux?.until, "102");
  const b = await scan(a.cursor, {
    ...opts,
    now: new Date("2026-12-14T00:01:00Z"),
  });
  assert.deepEqual(ranges, ["first", "102"]);
  assert.equal(b.cursor.since.thsottiaux, "106");
  assert.equal(b.cursor.pages.thsottiaux, undefined);
  assert.equal(a.candidates.length + b.candidates.length, 6);
});
test("invalid account lookup cannot poison the persistent user map", async () => {
  const f = mock();
  const r = await scan(newCursor(now), {
    now,
    env,
    fetchFn: async (u) =>
      String(u).includes("users/by")
        ? json({ data: users.map((row) => ({ ...row, id: "1" })) })
        : f.fetchFn(u),
  });
  assert.deepEqual(r.cursor.userIds, {});
  assert.ok(r.errors.length);
  assert.ok(!r.activeSources.includes("x.com"));
});
test("oversized feeds, unrelated updates and wrong actions cannot produce candidates", async () => {
  const f = mock();
  const first = await scan(newCursor(now), {
    now,
    env: {},
    fetchFn: f.fetchFn,
  });
  f.bodies[endpoints.atom] = f.bodies[endpoints.atom]
    .replace("tag/fixture", "tag/other")
    .replace("Quota", "Sidebar colors");
  const second = await scan(first.cursor, {
    now,
    env: {},
    fetchFn: async (u) =>
      u === endpoints.rss ? new Response("x".repeat(2000001)) : f.fetchFn(u),
  });
  assert.equal(second.counts.filtered, 1);
  assert.equal(second.counts.classified, 0);
  assert.equal(second.errors.length, 1);
  assert.deepEqual(second.cursor.feeds.rss, first.cursor.feeds.rss);
  assert.equal(
    extractCandidate(source, decision(occurred, "rate_boost"), now),
    null,
  );
});

test("oEmbed authenticates author, status, UTC millisecond and plain paragraph", async () => {
  const url = "https://x.com/thsottiaux/status/2131602423676641488";
  const post = {
    url,
    author_url: "https://x.com/thsottiaux",
    author_name: "Tibo",
    html: '<blockquote><p lang="en">Reset &amp; <a href="#">grant</a><br>today!</p>metadata</blockquote>',
  };
  assert.equal(handles._anshulr, "antigravity");
  assert.equal(handles._mohansolo, "antigravity");
  assert.equal("_varunmohan" in handles, false);
  const result = await fetchVerifiedXPostOembed(
    url + "?s=20",
    async (input, init) => {
      assert.equal(new URL(String(input)).searchParams.get("url"), url);
      assert.equal(init?.redirect, "error");
      assert.ok(init?.signal);
      return Response.json(post);
    },
  );
  assert.equal(result.evidenceQuote, "Reset & grant\ntoday!");
  assert.equal(
    result.announcedAtUtc,
    new Date(
      Number(
        (BigInt("2131602423676641488") >> BigInt(22)) + BigInt(1288834974657),
      ),
    ).toISOString(),
  );
  for (const invalid of [
    { author_url: "https://x.com/OpenAI" },
    { url: url + "1" },
    { html: "<p></p>" },
    { html: "x".repeat(65537) },
  ])
    await assert.rejects(
      fetchVerifiedXPostOembed(url, async () =>
        Response.json({ ...post, ...invalid }),
      ),
    );
  for (const status of [201, 301, 404])
    await assert.rejects(
      fetchVerifiedXPostOembed(
        url,
        async () => new Response("bad", { status }),
      ),
    );
  await assert.rejects(
    fetchVerifiedXPostOembed("https://x.com/bad/status/1", async () => {
      throw Error("unexpected request");
    }),
    /untrusted/,
  );
});
