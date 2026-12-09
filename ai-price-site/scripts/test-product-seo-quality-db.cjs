/* Local DB integration: verifies getProductSeoQualityAudits() only counts iOS
 * tax profile gaps for PUBLISHED plans, ignoring unpublished (e.g. REVIEW) plans.
 * Runs inside a single rolled-back transaction against an isolated local DB. */
const { createRequire } = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const req = createRequire(path.join(process.cwd(), "package.json"));
const ts = req("typescript");
const { PrismaClient } = req("@prisma/client");
const { PrismaPg } = req("@prisma/adapter-pg");

const url = new URL(process.env.DATABASE_URL || "");
assert(
  ["localhost", "127.0.0.1"].includes(url.hostname) &&
    /^\/geosub_release_\d{8}$/.test(url.pathname),
  `Refusing to run DB test against non-isolated database: ${url.pathname}`,
);

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

function loadTsModule(entryFile, prismaMock) {
  const cache = new Map();
  function load(filePath) {
    const abs = path.resolve(filePath);
    if (cache.has(abs)) return cache.get(abs);
    const source = fs.readFileSync(abs, "utf8");
    const output = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    const mod = { exports: {} };
    cache.set(abs, mod.exports);
    const localReq = createRequire(abs);
    new Function("require", "exports", "module", output)(
      (name) => {
        if (name === "server-only") return {};
        if (name === "./prisma" || name === "./prisma.ts") {
          return { prisma: prismaMock, adminPrisma: prismaMock };
        }
        if (name.startsWith(".")) {
          const base = path.resolve(path.dirname(abs), name.replace(/\.ts$/, ""));
          const tsPath = `${base}.ts`;
          if (fs.existsSync(tsPath)) return load(tsPath);
          return localReq(name);
        }
        return localReq(name);
      },
      mod.exports,
      mod,
    );
    cache.set(abs, mod.exports);
    return mod.exports;
  }
  return load(entryFile);
}

(async () => {
  const sentinel = new Error("intentional integration rollback");
  try {
    await db.$transaction(async (tx) => {
      const suffix = randomUUID().replaceAll("-", "").slice(0, 6);
      const productSlug = `test-seo-tax-gap-${suffix}`;
      const taxedCountryIds = [];

      for (let i = 0; i < 10; i += 1) {
        const country = await tx.country.create({
          data: {
            code: `T${i}${suffix.slice(0, 2).toUpperCase()}`,
            nameZh: `测试含税区${i}-${suffix}`,
            nameEn: `Test Taxed ${i} ${suffix}`,
            currency: "USD",
          },
        });
        taxedCountryIds.push(country.id);
        await tx.$executeRaw`
          INSERT INTO country_tax_profiles (
            country_id,
            tax_type,
            display_note_zh,
            display_note_en,
            status
          )
          VALUES (
            ${country.id}::uuid,
            'VAT',
            '含税',
            'Tax included',
            'active'
          )
        `;
      }

      const untaxedCountry = await tx.country.create({
        data: {
          code: `U${suffix.slice(0, 3).toUpperCase()}`,
          nameZh: `测试无税区-${suffix}`,
          nameEn: `Test Untaxed ${suffix}`,
          currency: "USD",
        },
      });

      const product = await tx.product.create({
        data: {
          slug: productSlug,
          name: `Tax Gap Test ${suffix}`,
          category: "AI",
          officialUrl: "https://example.com/pricing",
          status: "PUBLISHED",
        },
      });

      const publishedPlan = await tx.plan.create({
        data: {
          productId: product.id,
          slug: "standard",
          name: "Standard",
          billingCycle: "MONTHLY",
          status: "PUBLISHED",
        },
      });

      const reviewPlan = await tx.plan.create({
        data: {
          productId: product.id,
          slug: "review-tier",
          name: "Review Tier",
          billingCycle: "MONTHLY",
          status: "REVIEW",
        },
      });

      const now = new Date();
      await tx.regionPrice.createMany({
        data: [
          ...taxedCountryIds.map((countryId) => ({
            productId: product.id,
            planId: publishedPlan.id,
            countryId,
            localPrice: 20,
            currency: "USD",
            priceUsd: 20,
            billingPlatform: "IOS",
            dataQuality: "VERIFIED",
            status: "PUBLISHED",
            lastCheckedAt: now,
          })),
          {
            productId: product.id,
            planId: reviewPlan.id,
            countryId: untaxedCountry.id,
            localPrice: 30,
            currency: "USD",
            priceUsd: 30,
            billingPlatform: "IOS",
            dataQuality: "VERIFIED",
            status: "PUBLISHED",
            lastCheckedAt: now,
          },
        ],
      });

      // Inserting a published region_price triggers promote_public_product_from_region_price_trigger
      // to auto-promote draft/review plans to published. Move the plan back to REVIEW afterward
      // (matching the real-world case where an admin unpublishes a plan while old prices remain).
      await tx.plan.update({
        where: { id: reviewPlan.id },
        data: { status: "REVIEW" },
      });

      const qualityData = loadTsModule("lib/product-seo-quality-data.ts", tx);

      const [beforeAudit] = await qualityData.getProductSeoQualityAudits({
        slug: productSlug,
      });
      assert.ok(beforeAudit, "Expected audit before publishing review plan");
      assert.equal(
        beforeAudit.taxGapCount,
        0,
        "Unpublished REVIEW plan must not contribute to iOS taxGapCount",
      );

      await tx.plan.update({
        where: { id: reviewPlan.id },
        data: { status: "PUBLISHED" },
      });

      const [afterAudit] = await qualityData.getProductSeoQualityAudits({
        slug: productSlug,
      });
      assert.ok(afterAudit, "Expected audit after publishing review plan");
      assert.equal(
        afterAudit.taxGapCount,
        1,
        "Publishing the plan with an untaxed iOS country must increase taxGapCount to 1",
      );
      assert(
        afterAudit.score < beforeAudit.score,
        `Expected score to drop when untaxed plan is published (before=${beforeAudit.score}, after=${afterAudit.score})`,
      );

      console.log(
        `PASS test-product-seo-quality-db: REVIEW taxGap=${beforeAudit.taxGapCount} (score=${beforeAudit.score}) -> PUBLISHED taxGap=${afterAudit.taxGapCount} (score=${afterAudit.score})`,
      );
      throw sentinel;
    });
  } catch (err) {
    if (err !== sentinel) {
      console.error(err);
      process.exitCode = 1;
    }
  } finally {
    await db.$disconnect();
  }
})();
