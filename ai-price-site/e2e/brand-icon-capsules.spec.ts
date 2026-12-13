import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { loadSafeE2eEnvironment } from "../scripts/e2e-environment.cjs";
import fixture from "../scripts/e2e-fixture.cjs";

let db: Client;
let server: ChildProcess | undefined;
let dist: string | undefined;
let origin: string | undefined;

async function startCapsuleServer(env: ReturnType<typeof loadSafeE2eEnvironment>) {
  dist = mkdtempSync(".next-e2e-capsule-");
  cpSync(env.GEOSUB_NEXT_DIST_DIR, dist, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (source) => source !== join(env.GEOSUB_NEXT_DIST_DIR, "cache"),
  });
  const child = spawn(process.execPath, [
    require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", "0",
  ], {
    env: { ...env, GEOSUB_NEXT_DIST_DIR: dist },
    stdio: ["ignore", "pipe", "inherit"],
  });
  server = child;
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  await expect.poll(() => {
    if (child.exitCode !== null) throw new Error(`Capsule server exited: ${output}`);
    return output;
  }, { timeout: 15000 }).toContain("Ready in");
  const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  if (!url) throw new Error(`Missing matrix server URL: ${output}`);
  return url;
}

test.use({
  baseURL: async ({ baseURL }, provide) => provide(origin ?? baseURL),
});

// Keep the default Atlas price intact. Only add the evidence needed by the
// country page and three radar streams, isolated from other specs' Next caches.
const countryId = randomUUID();
const evidence: string[] = [];

test.beforeAll(async () => {
  const env = loadSafeE2eEnvironment();
  db = new Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  await db.query("BEGIN");
  try {
    await db.query(
      `INSERT INTO countries (id, code, name_zh, name_en, currency)
       VALUES ($1, 'TR', '土耳其', 'Turkey', 'TRY') ON CONFLICT (code) DO NOTHING`,
      [countryId],
    );
    const rows = await db.query<{ id: string }>(
      `INSERT INTO price_observations (
         product_id, plan_id, country_id, source_id, raw_price, currency,
         billing_platform, price_type, source_level, status, confidence_score,
         observed_at, source_url, raw_payload
       )
       SELECT $1, $2, c.id, $3, sample.amount, c.currency,
              'ios', 'list_price', 'A', 'approved', 100,
              NOW() - sample.age, 'https://apps.apple.com/' || lower(c.code) || '/app/e2e-atlas/id123456789',
              jsonb_build_object('item_name', 'Atlas', 'raw_snapshot', jsonb_build_object(
                'country', c.code, 'planSpecSlug', $4::text, 'billingCycle', 'monthly',
                'originalObservedPriceText', sample.amount::text,
                'inAppPurchases', jsonb_build_array(jsonb_build_object('Name', 'Atlas', 'PriceText', sample.amount::text))
              ))
       FROM countries c CROSS JOIN (VALUES (INTERVAL '5 days', 24.99), (INTERVAL '2 days', 19.99)) sample(age, amount)
       WHERE c.code IN ('US','CA','TR') RETURNING id`,
      [fixture.productId, fixture.planId, fixture.sourceId, fixture.planSlug],
    );
    evidence.push(...rows.rows.map((row) => row.id));
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
  origin = await startCapsuleServer(env);
});

test.afterAll(async () => {
  try {
    await db?.query("DELETE FROM price_observations WHERE id = ANY($1::uuid[])", [evidence]);
    await db?.query("DELETE FROM countries WHERE id = $1", [countryId]);
  } finally {
    try {
      if (server && server.exitCode === null && server.signalCode === null) {
        const stopped = once(server, "exit");
        server.kill();
        await stopped;
      }
      if (dist) rmSync(dist, { recursive: true, force: true });
    } finally {
      await db?.end();
    }
  }
});

async function checkPage(page: Page) {
  const widths = await page.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth]);
  expect(Math.max(...widths)).toBeLessThanOrEqual(390);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`Public fallback and capsule bar in ${colorScheme}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme });

    test("decorative initials remain visible without duplicating the link name", async ({ page }) => {
      await page.goto("/zh/countries/united-states");
      const icon = page.locator('.gs-country-product [data-brand-source="neutral"][title="E2E Atlas"]');
      await expect(icon).toHaveAttribute("aria-hidden", "true");
      const letters = icon.locator("span");
      await expect(letters).toBeVisible();
      await expect(letters).toHaveText("EA");
      await expect(letters).toHaveAttribute("aria-hidden", "true");
      await expect(page.locator(".gs-country-row").filter({ has: icon })).not.toHaveAccessibleName(/\bEA\b/);
      await checkPage(page);
    });

    test("touch scrolls the radar and Tab reveals every outline without hiding table scrollbars", async ({ page }) => {
      await page.goto("/zh/price-history");
      const bar = page.locator(".gs-home-products");
      const pills = bar.locator(".gs-home-product-pill");
      await expect(pills.nth(3)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(bar).toHaveAttribute("data-jelly-ready", "true");
      const decline = page.getByRole("button", { name: "拒绝统计", exact: true });
      if (await decline.isVisible()) await decline.click();
      await bar.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await expect.poll(() => bar.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(rect.x + rect.width * 0.15, rect.y + rect.height / 2));
      })).toBe(true);
      const metrics = await bar.evaluate((el) => ({
        track: Math.round(el.getBoundingClientRect().height) - el.clientHeight,
        scrollbar: getComputedStyle(el).scrollbarWidth,
        overflow: el.scrollWidth - el.clientWidth,
      }));
      expect(metrics.track).toBe(0);
      expect(metrics.scrollbar).toBe("none");
      expect(metrics.overflow).toBeGreaterThan(0);
      await pills.nth(1).focus();
      for (let i = 0; i < await pills.count(); i++) {
        await page.keyboard.press(i ? "Tab" : "Shift+Tab");
        const pill = pills.nth(i);
        await expect(pill).toBeFocused();
        await expect(pill).toHaveCSS("outline-style", "solid");
        await expect(pill).toHaveCSS("outline-width", "3px");
        await expect(pill).toHaveCSS("outline-offset", "2px");
        await expect.poll(() => pill.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          const parent = el.parentElement!;
          const clip = parent.getBoundingClientRect();
          return Math.min(rect.left - clip.left, clip.left + parent.clientWidth - rect.right,
            rect.top - clip.top, clip.top + parent.clientHeight - rect.bottom);
        })).toBeGreaterThanOrEqual(5);
      }
      await expect.poll(() => bar.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
      await checkPage(page);

      const start = await bar.evaluate((el) => el.scrollLeft);
      const session = await page.context().newCDPSession(page);
      const box = (await bar.boundingBox())!;
      for (let i = 0; i <= 10; i++) {
        await session.send("Input.dispatchTouchEvent", {
          type: i ? "touchMove" : "touchStart",
          touchPoints: [{ x: box.x + box.width * (0.15 + i * 0.07), y: box.y + box.height / 2 }],
        });
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
      }
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(() => bar.evaluate((el) => el.scrollLeft)).toBeLessThan(start);
      await checkPage(page);

      await page.goto("/zh/guides/claude-ban-ip");
      const table = page.locator(".gs-ip-table-wrap");
      await expect(table).toHaveCSS("overflow-x", "auto");
      await expect(table).not.toHaveCSS("scrollbar-width", "none");
      expect(await table.evaluate((el) => getComputedStyle(el, "::-webkit-scrollbar").display)).not.toBe("none");
      expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
      await checkPage(page);
    });
  });
}
