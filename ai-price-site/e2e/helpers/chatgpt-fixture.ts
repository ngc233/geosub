import { expect, test } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { loadSafeE2eEnvironment } from "../../scripts/e2e-environment.cjs";
import fixture from "../../scripts/e2e-fixture.cjs";

export function registerChatGptFixture({ mixedPrices = false } = {}) {
  const productId = randomUUID();
  let seededBySpec = false;
  let db: Client;
  let countryIds: string[] = [];

  // Earlier specs can prefetch a missing ChatGPT page. Use the same production
  // build with a private Next cache so neither misses nor fixture prices leak.
  let server: ChildProcess | undefined;
  let dist: string | undefined;
  let origin: string | undefined;

  async function startChatGptServer(env: ReturnType<typeof loadSafeE2eEnvironment>) {
    dist = mkdtempSync(".next-e2e-chatgpt-");
    cpSync(env.GEOSUB_NEXT_DIST_DIR, dist, {
      recursive: true,
      verbatimSymlinks: true,
      filter: (source) => source !== join(env.GEOSUB_NEXT_DIST_DIR, "cache"),
    });
    const child = spawn(
      process.execPath,
      [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", "0"],
      {
        env: { ...env, GEOSUB_NEXT_DIST_DIR: dist },
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    server = child;
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
    });
    await expect
      .poll(
        () => {
          if (child.exitCode !== null) throw new Error(`ChatGPT server exited: ${output}`);
          return output;
        },
        { timeout: 15000 },
      )
      .toContain("Ready in");
    const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    if (!url) throw new Error(`Missing ChatGPT server URL: ${output}`);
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
        ["plus", "ChatGPT Plus", 20, mixedPrices ? 20 : 19.99],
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
      if (mixedPrices) {
        // A one-country fixture is noindex and cannot exercise hreflang.
        // In addition to US, publish 38 iOS rows and 10 cheaper Web rows.
        const codes =
          "CA GB TR IN ID MX AU SG NZ FR DE NL ES IT AT BE BR MY PH CO AR TH JP KR ZA HK TW SE DK NO FI PL IL VN UA EG AE SA PT RO CH CZ CL PE PK NG BD MA".split(
            " ",
          );
        const created = await db.query<{ id: string }>(
          `INSERT INTO countries(code, name_zh, name_en, currency, is_supported)
           SELECT code, code, code, 'USD', true FROM unnest($1::text[]) AS codes(code)
           ON CONFLICT (code) DO NOTHING RETURNING id`,
          [codes],
        );
        countryIds = created.rows.map((row) => row.id);
        await db.query(
          `INSERT INTO region_prices (
             product_id, plan_id, country_id, local_price, currency, price_usd,
             us_base_price, diff_vs_us_percent, billing_platform, price_type,
             primary_source_id, confidence_score, data_quality, status, last_checked_at, published_at
           )
           SELECT p.product_id, p.id, c.id, price, 'USD', price, price, 0,
                  (CASE WHEN n <= 38 THEN 'ios' ELSE 'web' END)::billing_platform,
                  'list_price', $2, 100, 'verified', 'published', NOW(), NOW()
           FROM plans p CROSS JOIN unnest($3::text[]) WITH ORDINALITY AS sample(code, n)
           JOIN countries c ON c.code = sample.code
           CROSS JOIN LATERAL (SELECT CASE WHEN n <= 38 THEN 20 ELSE 1 END AS price) prices
           WHERE p.product_id = $1 AND p.slug = 'plus'`,
          [productId, fixture.sourceId, codes],
        );
      }
      await db.query("COMMIT");
      seededBySpec = true;
    } catch (error) {
      await db.query("ROLLBACK");
      throw error;
    }
    origin = await startChatGptServer(env);
  });

  test.afterAll(async () => {
    try {
      if (seededBySpec) {
        // Both plans and region_prices cascade on product deletion.
        const removed = await db.query("DELETE FROM products WHERE id = $1 AND slug = 'chatgpt'", [
          productId,
        ]);
        const cleaned = await db.query("DELETE FROM countries WHERE id = ANY($1::uuid[])", [countryIds]);
        expect(removed.rowCount).toBe(1);
        expect(cleaned.rowCount).toBe(countryIds.length);
        const remaining = await db.query(
          "SELECT 1 FROM plans WHERE product_id = $1 UNION ALL SELECT 1 FROM region_prices WHERE product_id = $1",
          [productId],
        );
        expect(remaining.rowCount).toBe(0);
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
  return () => seededBySpec;
}
