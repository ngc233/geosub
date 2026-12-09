import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.ts";
import { getProductSeoQualityAudits } from "../lib/product-seo-quality-data.ts";

async function main() {
  const url = new URL(process.env.DATABASE_URL || "");
  assert(
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
      /^\/geosub_release_\d{8}$/.test(url.pathname),
    `Refusing to run DB test against non-isolated database: ${url.pathname}`,
  );

  const suffix = randomUUID().replaceAll("-", "").slice(0, 8);
  const productSlug = `test-seo-tax-gap-${suffix}`;
  const untaxedCode = `Z${suffix.slice(0, 3).toUpperCase()}`;

  const taxedCountries = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT c.id
    FROM countries c
    JOIN country_tax_profiles t
      ON t.country_id = c.id
     AND t.status = 'active'
    ORDER BY c.code ASC
    LIMIT 10
  `;
  assert(
    taxedCountries.length >= 10,
    `Expected at least 10 countries with active tax profiles, got ${taxedCountries.length}`,
  );

  let createdProductId: string | null = null;
  let createdCountryId: string | null = null;

  try {
    const untaxedCountry = await prisma.country.create({
      data: {
        code: untaxedCode,
        nameZh: `测试无税区-${suffix}`,
        nameEn: `Test Untaxed ${suffix}`,
        currency: "USD",
      },
    });
    createdCountryId = untaxedCountry.id;

    const product = await prisma.product.create({
      data: {
        slug: productSlug,
        name: `Tax Gap Test ${suffix}`,
        category: "AI",
        officialUrl: "https://example.com/pricing",
        status: "PUBLISHED",
      },
    });
    createdProductId = product.id;

    const publishedPlan = await prisma.plan.create({
      data: {
        productId: product.id,
        slug: "standard",
        name: "Standard",
        billingCycle: "MONTHLY",
        status: "PUBLISHED",
      },
    });

    const reviewPlan = await prisma.plan.create({
      data: {
        productId: product.id,
        slug: "review-tier",
        name: "Review Tier",
        billingCycle: "MONTHLY",
        status: "REVIEW",
      },
    });

    const now = new Date();
    await prisma.regionPrice.createMany({
      data: [
        ...taxedCountries.map((country) => ({
          productId: product.id,
          planId: publishedPlan.id,
          countryId: country.id,
          localPrice: 20,
          currency: "USD",
          priceUsd: 20,
          billingPlatform: "IOS" as const,
          dataQuality: "VERIFIED" as const,
          status: "PUBLISHED" as const,
          lastCheckedAt: now,
        })),
        {
          productId: product.id,
          planId: reviewPlan.id,
          countryId: untaxedCountry.id,
          localPrice: 30,
          currency: "USD",
          priceUsd: 30,
          billingPlatform: "IOS" as const,
          dataQuality: "VERIFIED" as const,
          status: "PUBLISHED" as const,
          lastCheckedAt: now,
        },
      ],
    });

    const [beforeAudit] = await getProductSeoQualityAudits({ slug: productSlug });
    assert.ok(beforeAudit, "Expected SEO audit for synthetic product before publishing review plan");
    assert.equal(
      beforeAudit.taxGapCount,
      0,
      "Unpublished REVIEW plan must not contribute to iOS taxGapCount",
    );

    await prisma.plan.update({
      where: { id: reviewPlan.id },
      data: { status: "PUBLISHED" },
    });

    const [afterAudit] = await getProductSeoQualityAudits({ slug: productSlug });
    assert.ok(afterAudit, "Expected SEO audit for synthetic product after publishing review plan");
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
  } finally {
    if (createdProductId) {
      await prisma.product.delete({ where: { id: createdProductId } }).catch(() => {});
    }
    if (createdCountryId) {
      await prisma.country.delete({ where: { id: createdCountryId } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
