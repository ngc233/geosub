import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getIpCheckAndGuideRoutes } from "../lib/ip-guides-content.ts";
import {
  resolveSitemapWithLastKnownGood,
  SITEMAP_LKG_DYNAMIC_SENTINELS,
} from "../lib/sitemap-lkg.ts";
import test from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = dirname(fileURLToPath(import.meta.url));
const siteDir = resolve(appDir, "..");

const EXPECTED_IP_AND_GUIDE_PATHS = [
  "/zh/ip-check",
  "/en/ip-check",
  "/zh/guides/claude-ban-ip",
  "/zh/guides/chatgpt-downgrade",
  "/zh/guides/cross-region-ip",
] as const;

export function diffExpectedUrlSet(
  baselineUrls: readonly string[],
  actualUrls: readonly string[],
) {
  const baseline = new Set(baselineUrls);
  const actual = new Set(actualUrls);
  const expected = new Set([
    ...baseline,
    ...EXPECTED_IP_AND_GUIDE_PATHS.map((p) => `https://geosub.org${p}`),
  ]);

  const missing = [...expected].filter((u) => !actual.has(u));
  const extra = [...actual].filter((u) => !expected.has(u));
  return {
    ok: actualUrls.length === expected.size && missing.length === 0 && extra.length === 0,
    missing,
    extra,
  };
}

test("check-sitemap-budget.mts accounts for all 5 IP tool and anti-ban guide paths shared with sitemap.ts", () => {
  const budgetCheckerSource = readFileSync(
    resolve(siteDir, "scripts", "check-sitemap-budget.mts"),
    "utf8",
  );
  const sitemapSource = readFileSync(
    resolve(appDir, "sitemap.ts"),
    "utf8",
  );

  // Both runtime sitemap and budget checker must share the same static IP/guide path enumeration
  assert.match(
    sitemapSource,
    /getIpCheckAndGuideRoutes/,
    "app/sitemap.ts must use shared getIpCheckAndGuideRoutes helper",
  );
  assert.match(
    budgetCheckerSource,
    /getIpCheckAndGuideRoutes/,
    "scripts/check-sitemap-budget.mts must include shared getIpCheckAndGuideRoutes paths",
  );
  assert.equal(EXPECTED_IP_AND_GUIDE_PATHS.length, 5);
});

test("diffExpectedUrlSet detects missing URL or unexpected replacement even when total stays 196", () => {
  const baseline = Array.from(
    { length: 191 },
    (_, idx) => `https://geosub.org/zh/item-${idx + 1}`,
  );
  const validActual = [
    ...baseline,
    ...EXPECTED_IP_AND_GUIDE_PATHS.map((p) => `https://geosub.org${p}`),
  ];
  assert.equal(diffExpectedUrlSet(baseline, validActual).ok, true);

  // Missing one of the 5 expected paths
  const missingOne = validActual.filter((u) => !u.endsWith("/zh/ip-check"));
  const missingResult = diffExpectedUrlSet(baseline, missingOne);
  assert.equal(missingResult.ok, false);
  assert.deepEqual(missingResult.missing, ["https://geosub.org/zh/ip-check"]);

  // Swapped an unexpected URL so total is still 196
  const swappedUnexpected = [
    ...validActual.filter((u) => !u.endsWith("/en/ip-check")),
    "https://geosub.org/zh/unexpected-rogue-page",
  ];
  assert.equal(swappedUnexpected.length, 196);
  const swappedResult = diffExpectedUrlSet(baseline, swappedUnexpected);
  assert.equal(swappedResult.ok, false);
  assert.deepEqual(swappedResult.missing, ["https://geosub.org/en/ip-check"]);
  assert.deepEqual(swappedResult.extra, ["https://geosub.org/zh/unexpected-rogue-page"]);
});

test("getIpCheckAndGuideRoutes returns exact 5 canonical paths", () => {
  const routes = getIpCheckAndGuideRoutes(["zh", "en"]).map((r) => r.path);
  assert.deepEqual(routes, [...EXPECTED_IP_AND_GUIDE_PATHS]);
});

test("LKG snapshot accepts 196 URLs under budget 500, rejects 196 under budget 192, and expires after 24h + 1ms", async () => {
  const dir = mkdtempSync(join(tmpdir(), "geosub-lkg-budget-"));
  const snapshotPath = join(dir, "lkg.json");
  const baseEntries = Array.from({ length: 188 }, (_, idx) => ({
    url: `https://geosub.org/zh/sample-${idx + 1}`,
  }));
  const sentinels = SITEMAP_LKG_DYNAMIC_SENTINELS.map((p) => ({
    url: `https://geosub.org${p}`,
  }));
  const entries191 = [...baseEntries, ...sentinels];
  const entries196 = [
    ...entries191,
    ...EXPECTED_IP_AND_GUIDE_PATHS.map((p) => ({ url: `https://geosub.org${p}` })),
  ];
  assert.equal(entries191.length, 191);
  assert.equal(entries196.length, 196);

  const t0 = new Date("2026-12-05T00:00:00.000Z");
  try {
    // 1. Old budget (192) writes valid 191
    const res191 = await resolveSitemapWithLastKnownGood({
      generate: async () => entries191,
      snapshotPath,
      siteOrigin: "https://geosub.org",
      now: t0,
      totalBudget: 192,
      requiredSentinelPaths: SITEMAP_LKG_DYNAMIC_SENTINELS,
    });
    assert.equal(res191.source, "fresh");
    assert.equal(res191.entries.length, 191);

    // 2. Old budget (192) rejects live 196 and falls back to 191 LKG within 24h
    const fallback191 = await resolveSitemapWithLastKnownGood({
      generate: async () => entries196,
      snapshotPath,
      siteOrigin: "https://geosub.org",
      now: new Date(t0.getTime() + 1000),
      totalBudget: 192,
      requiredSentinelPaths: SITEMAP_LKG_DYNAMIC_SENTINELS,
    });
    assert.equal(fallback191.source, "last_known_good");
    assert.equal(fallback191.entries.length, 191);

    // 3. Old budget fails closed once LKG exceeds 24h by 1ms
    const expiredAt = new Date(t0.getTime() + 24 * 60 * 60 * 1000 + 1);
    await assert.rejects(
      resolveSitemapWithLastKnownGood({
        generate: async () => entries196,
        snapshotPath,
        siteOrigin: "https://geosub.org",
        now: expiredAt,
        totalBudget: 192,
        requiredSentinelPaths: SITEMAP_LKG_DYNAMIC_SENTINELS,
      }),
    );

    // 4. New budget (500) generates and persists 196 cleanly
    const res196 = await resolveSitemapWithLastKnownGood({
      generate: async () => entries196,
      snapshotPath,
      siteOrigin: "https://geosub.org",
      now: expiredAt,
      totalBudget: 500,
      requiredSentinelPaths: SITEMAP_LKG_DYNAMIC_SENTINELS,
    });
    assert.equal(res196.source, "fresh");
    assert.equal(res196.entries.length, 196);

    // 5. Old budget (192) rejects both live 196 and 196 LKG snapshot
    await assert.rejects(
      resolveSitemapWithLastKnownGood({
        generate: async () => entries196,
        snapshotPath,
        siteOrigin: "https://geosub.org",
        now: new Date(expiredAt.getTime() + 1000),
        totalBudget: 192,
        requiredSentinelPaths: SITEMAP_LKG_DYNAMIC_SENTINELS,
      }),
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
