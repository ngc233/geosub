import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { loadSafeE2eEnvironment } from "../scripts/e2e-environment.cjs";
import fixture from "../scripts/e2e-fixture.cjs";

const productId = randomUUID();
let seededBySpec = false;
let db: Client;

// Earlier specs can prefetch a missing ChatGPT page. Use the same production
// build with a private Next cache so neither misses nor fixture prices leak.
let server: ChildProcess | undefined;
let dist: string | undefined;
let origin: string | undefined;

async function startMatrixServer(env: ReturnType<typeof loadSafeE2eEnvironment>) {
  dist = mkdtempSync(".next-e2e-matrix-");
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
    if (child.exitCode !== null) throw new Error(`Matrix server exited: ${output}`);
    return output;
  }, { timeout: 15000 }).toContain("Ready in");
  const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  if (!url) throw new Error(`Missing matrix server URL: ${output}`);
  return url;
}

test.use({
  baseURL: async ({ baseURL }, provide) => provide(origin ?? baseURL),
});

test.beforeAll(async () => {
  const env = loadSafeE2eEnvironment();
  db = new Client({ connectionString: env.DATABASE_URL });
  await db.connect();

  const existing = await db.query("SELECT 1 FROM products WHERE slug = 'chatgpt'");
  if (existing.rowCount) return;

  // Reuse seed-e2e's US storefront and source without changing the shared fixture.
  await db.query("BEGIN");
  try {
    await db.query(
      `INSERT INTO products (id, slug, name, category, provider, status)
       VALUES ($1, 'chatgpt', 'ChatGPT', 'ai', 'OpenAI', 'published')`,
      [productId],
    );
    const tiers = [
      ["go", "ChatGPT Go", 10, 7.99],
      ["plus", "ChatGPT Plus", 20, 19.99],
      ["pro", "ChatGPT Pro 200", 40, 199.99],
    ] as const;
    for (const [slug, name, order, price] of tiers) {
      const planId = randomUUID();
      await db.query(
        `INSERT INTO plans (id, product_id, slug, name, billing_cycle, status, sort_order)
         VALUES ($1, $2, $3, $4, 'monthly', 'published', $5)`,
        [planId, productId, slug, name, order],
      );
      await db.query(
        `INSERT INTO region_prices (
           product_id, plan_id, country_id, local_price, currency, price_usd,
           us_base_price, diff_vs_us_percent, billing_platform, price_type,
           primary_source_id, confidence_score, data_quality, status, last_checked_at, published_at
         ) VALUES (
           $1, $2, (SELECT id FROM countries WHERE code = 'US'), $3, 'USD', $3,
           $3, 0, 'ios', 'list_price', $4, 100, 'verified', 'published', NOW(), NOW()
         )`,
        [productId, planId, price, fixture.sourceId],
      );
    }
    await db.query("COMMIT");
    seededBySpec = true;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
  origin = await startMatrixServer(env);
});

test.afterAll(async () => {
  try {
    if (seededBySpec) {
      // Both plans and region_prices cascade on product deletion.
      await db.query("DELETE FROM products WHERE id = $1 AND slug = 'chatgpt'", [productId]);
      seededBySpec = false;
    }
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

async function expectContained(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const { viewport, root, body } = await page.evaluate(() => ({
    viewport: window.innerWidth,
    root: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  expect(root).toBeLessThanOrEqual(viewport);
  expect(body).toBeLessThanOrEqual(viewport);
}

for (const width of [390, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`Canvas tables at ${width}px in ${colorScheme}`, () => {
      test.use({ viewport: { width, height: width === 390 ? 844 : 720 }, colorScheme });

      for (const locale of ["zh", "en"]) {
        test(`${locale} ChatGPT keeps scrolling inside the matrix`, async ({ page }) => {
          await page.goto(`/${locale}/ai-pricing/chatgpt`);
          const scroller = page.locator(".gs-overview-matrix > .gs-overflow-table-scroll");
          const table = scroller.locator(":scope > table");
          await expect(table).toBeVisible();
          await expectContained(page);
          for (const selector of [".gs-product-content h1", ".gs-product-conclusion", ".gs-product-plan", ".gs-ip-pricing-strip"]) {
            const blocks = page.locator(selector);
            await expect(blocks.first()).toBeVisible();
            for (const block of await blocks.all()) {
              const rect = await block.evaluate((el) => el.getBoundingClientRect().toJSON());
              expect(rect.left).toBeGreaterThanOrEqual(0);
              expect(rect.right).toBeLessThanOrEqual(width);
            }
          }

          const layers = await table.evaluate((el) => {
            let count = 0;
            for (let node: Element | null = el; node; node = node.parentElement) {
              if (["auto", "scroll"].includes(getComputedStyle(node).overflowX)) count++;
            }
            return count;
          });
          expect(layers).toBe(1);
          const range = await scroller.evaluate((el) => el.scrollWidth - el.clientWidth);
          if (width === 390) expect(range).toBeGreaterThan(0);
          await scroller.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: "smooth" }));
          await expect.poll(() => scroller.evaluate((el) => el.scrollLeft)).toBeCloseTo(range, 0);
          const link = table.locator("td:last-child a").first();
          await expect(link).toHaveText(locale === "zh" ? "查看明细" : "Compare");
          const bounds = await scroller.evaluate((el) => el.getBoundingClientRect().toJSON());
          const cell = await link.evaluate((el) => el.closest("td")!.getBoundingClientRect().toJSON());
          expect(cell.left).toBeGreaterThanOrEqual(bounds.left);
          expect(cell.right).toBeLessThanOrEqual(Math.min(bounds.right, width));
          await link.click({ trial: true });
        });
      }

      test("IP guide keeps the wide table inside the article", async ({ page }) => {
        await page.goto("/zh/guides/claude-ban-ip");
        const wrap = page.locator(".gs-guide-prose .gs-ip-table-wrap");
        await expect(wrap.locator(":scope > table")).toBeVisible();
        await expectContained(page);
        const sizes = await wrap.evaluate((el) => ({
          client: el.clientWidth,
          scroll: el.scrollWidth,
          right: el.getBoundingClientRect().right,
          prose: el.closest(".gs-guide-prose")!.getBoundingClientRect().right,
        }));
        expect(sizes.right).toBeLessThanOrEqual(sizes.prose);
        if (width === 390) expect(sizes.scroll).toBeGreaterThan(sizes.client);
        if (width === 1280) {
          const article = await page.locator(".gs-guide-article").boundingBox();
          const sidebar = await page.locator(".gs-guide-side").boundingBox();
          expect(article!.x + article!.width).toBeLessThanOrEqual(sidebar!.x);
        }
      });
    });
  }
}
