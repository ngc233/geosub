import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  buildBingGrowthSnapshot,
  collectBingGrowthSnapshot,
  fetchBingJson,
  parseBingDate,
  resolveBingAuth,
} from "./growth-bing-shadow.mjs";

test("Bing date values normalize both /Date(...)/ and ISO calendar dates", () => {
  assert.equal(parseBingDate("/Date(1788134400000-0700)/"), "2026-08-31");
  assert.equal(parseBingDate("2026-11-15T00:00:00"), "2026-11-15");
});

test("Bing shadow snapshot deduplicates daily rows and reports continuity gaps", () => {
  const snapshot = buildBingGrowthSnapshot({
    collectedAt: "2026-09-03T10:00:00.000Z",
    authMode: "api_key",
    dailyRows: [
      { Date: "/Date(1788220800000-0700)/", Clicks: 5, Impressions: 30 },
      { Date: "/Date(1788048000000-0700)/", Clicks: 3, Impressions: 18 },
      { Date: "/Date(1788048000000-0700)/", Clicks: 4, Impressions: 22 },
    ],
    pageRows: [
      { Query: "https://geosub.org/zh/ai-pricing/chatgpt/plus", Clicks: 4, Impressions: 20, AvgImpressionPosition: 6.2 },
      { Query: "https://geosub.org/zh/ai-pricing/chatgpt/plus/", Clicks: 1, Impressions: 10, AvgImpressionPosition: 8 },
      { Query: "https://other.example/secret", Clicks: 99, Impressions: 99 },
    ],
    queryRows: [{ Query: "raw query must not be returned", Clicks: 1, Impressions: 2 }],
  });
  assert.equal(snapshot.status, "partial");
  assert.equal(snapshot.authMode, "api_key");
  assert.deepEqual(snapshot.daily, [
    { date: "2026-08-30", clicks: 4, impressions: 22 },
    { date: "2026-09-01", clicks: 5, impressions: 30 },
  ]);
  assert.deepEqual(snapshot.continuity, {
    expectedDays: 3,
    observedDays: 2,
    gapCount: 1,
    missingDates: ["2026-08-31"],
    deduplicatedRowCount: 1,
  });
  assert.deepEqual(snapshot.pages.rows, [{ path: "/zh/ai-pricing/chatgpt/plus", clicks: 5, impressions: 30, averagePosition: 6.8 }]);
  assert.deepEqual(snapshot.querySummary, { availableRows: 1 });
  assert.equal(JSON.stringify(snapshot).includes("raw query"), false);
});

test("Bing JSON fetch supports API key auth without leaking key in errors", async () => {
  let seen;
  const rows = await fetchBingJson({
    apiKey: "super-secret-bing-key",
    siteUrl: "https://geosub.org/",
    method: "GetRankAndTrafficStats",
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return { ok: true, status: 200, json: async () => ({ d: [{ Clicks: 1 }] }) };
    },
  });
  assert.equal(rows.length, 1);
  assert.match(seen.url, /GetRankAndTrafficStats\?siteUrl=https%3A%2F%2Fgeosub\.org%2F&apikey=super-secret-bing-key/);
  assert.equal(seen.init.headers.Authorization, undefined);

  await assert.rejects(
    () => fetchBingJson({
      apiKey: "super-secret-bing-key",
      siteUrl: "https://geosub.org/",
      method: "GetRankAndTrafficStats",
      fetchImpl: async () => ({ ok: false, status: 401 }),
    }),
    (error) => {
      assert.match(error.message, /^\[AUTH_ERROR\] Bing GetRankAndTrafficStats request failed with HTTP 401\.$/);
      assert.equal(error.message.includes("super-secret-bing-key"), false);
      return true;
    },
  );
});

test("Bing JSON fetch keeps bearer authorization compatibility", async () => {
  let seen;
  const rows = await fetchBingJson({
    accessToken: "test-token",
    siteUrl: "https://geosub.org/",
    method: "GetRankAndTrafficStats",
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return { ok: true, status: 200, json: async () => ({ d: [{ Clicks: 1 }] }) };
    },
  });
  assert.equal(rows.length, 1);
  assert.match(seen.url, /GetRankAndTrafficStats\?siteUrl=https%3A%2F%2Fgeosub\.org%2F$/);
  assert.equal(seen.init.headers.Authorization, "Bearer test-token");
});

test("resolveBingAuth prioritizes GEOSUB_BING_API_KEY and persists rotated refresh tokens when using tokenFile", async () => {
  const apiKeyAuth = await resolveBingAuth({
    env: {
      GEOSUB_BING_API_KEY: "my-api-key",
      GEOSUB_BING_REFRESH_TOKEN: "stale-refresh",
      GEOSUB_BING_CLIENT_ID: "cid",
      GEOSUB_BING_CLIENT_SECRET: "csec",
    },
  });
  assert.deepEqual(apiKeyAuth, { authMode: "api_key", apiKey: "my-api-key" });

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geosub-bing-auth-"));
  try {
    const tokenFile = path.join(tmpDir, "bing-token.json");
    await writeFile(tokenFile, JSON.stringify({ refresh_token: "old-refresh" }), { mode: 0o600 });
    const oauthAuth = await resolveBingAuth({
      env: {
        GEOSUB_BING_CLIENT_ID: "cid",
        GEOSUB_BING_CLIENT_SECRET: "csec",
      },
      tokenFile,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ access_token: "new-access", refresh_token: "rotated-refresh" }),
      }),
    });
    assert.deepEqual(oauthAuth, { authMode: "oauth", accessToken: "new-access" });
    const saved = JSON.parse(await readFile(tokenFile, "utf8"));
    assert.equal(saved.refresh_token, "rotated-refresh");

    // Second refresh with BOTH stale env seed and persisted tokenFile must use rotated-refresh
    const seenRefreshTokens = [];
    const secondAuth = await resolveBingAuth({
      env: {
        GEOSUB_BING_CLIENT_ID: "cid",
        GEOSUB_BING_CLIENT_SECRET: "csec",
        GEOSUB_BING_REFRESH_TOKEN: "old-refresh",
      },
      tokenFile,
      fetchImpl: async (_url, init) => {
        const sent = init.body.get("refresh_token");
        seenRefreshTokens.push(sent);
        if (sent === "old-refresh") return { ok: false, status: 401 };
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: "second-access", refresh_token: "rotated-refresh-2" }),
        };
      },
    });
    assert.deepEqual(seenRefreshTokens, ["rotated-refresh"]);
    assert.deepEqual(secondAuth, { authMode: "oauth", accessToken: "second-access" });
    const saved2 = JSON.parse(await readFile(tokenFile, "utf8"));
    assert.equal(saved2.refresh_token, "rotated-refresh-2");
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test("collectBingGrowthSnapshot propagates api_key authMode to all three Bing methods", async () => {
  const methods = [];
  const snapshot = await collectBingGrowthSnapshot({
    apiKey: "k-123",
    siteUrl: "https://geosub.org/",
    collectedAt: "2026-12-06T00:00:00.000Z",
    fetchImpl: async (url) => {
      if (url.includes("GetRankAndTrafficStats")) {
        methods.push("daily");
        return { ok: true, status: 200, json: async () => ({ d: [{ Date: "2026-12-04T00:00:00", Clicks: 200, Impressions: 5000 }] }) };
      }
      if (url.includes("GetPageStats")) {
        methods.push("pages");
        return { ok: true, status: 200, json: async () => ({ d: [] }) };
      }
      methods.push("queries");
      return { ok: true, status: 200, json: async () => ({ d: [] }) };
    },
  });
  assert.deepEqual(methods.sort(), ["daily", "pages", "queries"]);
  assert.equal(snapshot.authMode, "api_key");
  assert.equal(snapshot.periodEnd, "2026-12-04");
  assert.equal(snapshot.continuity.gapCount, 0);
});
