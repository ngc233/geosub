const fs = require("node:fs");
const path = require("node:path");
const dotenv = require("dotenv");
const { Client } = require("pg");

const appDir = path.resolve(__dirname, "..");
const repoDir = path.resolve(appDir, "..");
const specPath = path.join(repoDir, "geosub-backend", "data", "product-plan-specs.json");
const expansionPath = path.join(
  repoDir,
  "geosub-backend",
  "data",
  "catalog-expansion-2026-08.json",
);
const configuredProducts = (process.env.GEOSUB_PLAN_CHECK_PRODUCTS || "")
  .split(",")
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);

dotenv.config({ path: path.join(appDir, ".env.local") });
dotenv.config({ path: path.join(appDir, ".env") });

const mojibakePattern = /\uFFFD|Ã.|Â.|â€|ðŸ|锟/;

const allowedBillingCycles = new Set([
  "monthly",
  "yearly",
  "weekly",
  "quarterly",
  "one_time",
  "lifetime",
  "unknown",
]);

function normalizeAlias(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replaceAll("+", " plus ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function loadAllSpecs() {
  const maintainedSpecs = JSON.parse(fs.readFileSync(specPath, "utf8"));
  const expansion = JSON.parse(fs.readFileSync(expansionPath, "utf8"));
  const specs = {};

  for (const product of [
    ...(expansion.products || []),
    ...(expansion.required_products || []),
    ...(expansion.existing_plan_specs || []),
  ]) {
    if (!product.app_store?.collector_enabled) continue;

    specs[product.slug] = {
      name: product.name,
      app_store_id: product.app_store.id,
      excluded_aliases: product.excluded_aliases || [],
      country_scoped_aliases: product.country_scoped_aliases || [],
      plans: product.plans.map((plan) => ({
        slug: plan.slug,
        name: plan.name,
        billing_cycle: plan.billing_cycle,
        aliases: plan.aliases,
        sort_order: plan.sort_order,
        price_selection_strategy: plan.price_selection_strategy,
        expected_monthly_usd_min: plan.expected_usd_min,
        expected_monthly_usd_max: plan.expected_usd_max,
      })),
    };
  }

  // Maintained specifications override review-first expansion defaults.
  Object.assign(specs, maintainedSpecs);

  return specs;
}

function validateSpecs(specs) {
  const failures = [];

  for (const [productSlug, product] of Object.entries(specs)) {
    const planSlugs = new Set();
    const aliasOwners = new Map();

    if (!Array.isArray(product.plans) || product.plans.length === 0) {
      failures.push(`${productSlug} has no canonical plans.`);
      continue;
    }

    for (const plan of product.plans) {
      if (!plan.slug || !plan.name || planSlugs.has(plan.slug)) {
        failures.push(`${productSlug} has a missing or duplicate plan slug: ${plan.slug || "<empty>"}.`);
      }
      planSlugs.add(plan.slug);

      if (!Number.isFinite(plan.sort_order)) {
        failures.push(`${productSlug}/${plan.slug} has no numeric sort_order.`);
      }
      const billingCycle = plan.billing_cycle || "monthly";
      if (!allowedBillingCycles.has(billingCycle)) {
        failures.push(`${productSlug}/${plan.slug} has invalid billing cycle ${billingCycle}.`);
      }
      if (
        plan.review_only !== true && (
        !Number.isFinite(plan.expected_monthly_usd_min) ||
        !Number.isFinite(plan.expected_monthly_usd_max) ||
        plan.expected_monthly_usd_min <= 0 ||
        plan.expected_monthly_usd_max <= plan.expected_monthly_usd_min)
      ) {
        failures.push(`${productSlug}/${plan.slug} has an invalid expected monthly USD range.`);
      }

      const aliases = [...new Set([...(plan.aliases || []), plan.slug, plan.name])];
      if (aliases.length < 2) {
        failures.push(`${productSlug}/${plan.slug} has insufficient aliases.`);
      }

      for (const alias of aliases) {
        if (mojibakePattern.test(alias)) {
          failures.push(`${productSlug}/${plan.slug} contains a mojibake alias: ${alias}.`);
        }

        const normalized = normalizeAlias(alias);
        if (!normalized) {
          failures.push(`${productSlug}/${plan.slug} contains an empty normalized alias.`);
          continue;
        }

        const owner = aliasOwners.get(normalized);
        if (owner && owner !== plan.slug) {
          failures.push(
            `${productSlug} alias "${alias}" resolves to both ${owner} and ${plan.slug}.`,
          );
        } else {
          aliasOwners.set(normalized, plan.slug);
        }
      }
    }
  }

  return failures;
}

async function validateDatabase(specs, paidSlug) {
  const { assertIsolatedReviewHistory, assertReviewCatalog } =
    await import("../../geosub-backend/scripts/review-storefront.mjs");
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing.");
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    const productSlugs = Object.keys(specs);
    const productResult = await client.query(
        `
          SELECT slug
          FROM products
          WHERE slug = ANY($1::text[])
            AND status <> 'archived'::publish_status
        `,
        [productSlugs],
      );
    const planResult = await client.query(
        `
          SELECT
            product.slug AS product_slug,
            plan.id AS plan_id,
            plan.slug AS plan_slug,
            plan.name AS plan_name,
            plan.billing_cycle::text AS billing_cycle,
            plan.sort_order,
            plan.status::text AS plan_status
          FROM products product
          JOIN plans plan ON plan.product_id = product.id
          WHERE product.slug = ANY($1::text[])
            AND plan.status <> 'archived'::publish_status
          ORDER BY product.slug, plan.sort_order, plan.slug
        `,
        [productSlugs],
      );
    const collectorResult = await client.query(`
        SELECT DISTINCT product.slug, job.job_config ->> 'app_store_id' AS app_id,
          job.job_config ->> 'collector_runtime' AS runtime, job.status AS job_status,
          job.job_config ->> 'collector_kind' AS collector_kind,
          job.job_config ? 'developer_id' AS has_developer, job.job_config -> 'developer_id' AS developer_id,
          job.job_config ? 'bundle_id' AS has_bundle, job.job_config -> 'bundle_id' AS bundle_id,
          source.source_key, source.status AS source_status, source.type AS source_type
        FROM products product
        JOIN collector_jobs job ON job.product_id = product.id
        LEFT JOIN price_sources source ON source.id = job.source_id
        WHERE product.status <> 'archived'::publish_status
          AND job.status <> 'archived'
          AND (job.job_config ->> 'collector_kind' = 'app_store'
            OR (product.slug = 'kimi' AND job.job_config ? 'app_store_id'))
        ORDER BY product.slug
      `);

    const failures = [];
    const existingProducts = new Set(productResult.rows.map((row) => row.slug));
    const collectorProducts = new Set(collectorResult.rows.map((row) => row.slug));
    const rowsByProduct = new Map();
    for (const row of planResult.rows) {
      const rows = rowsByProduct.get(row.product_slug) || [];
      rows.push(row);
      rowsByProduct.set(row.product_slug, rows);
    }

    for (const [productSlug, product] of Object.entries(specs)) {
      if (!existingProducts.has(productSlug)) {
        failures.push(`${productSlug} is missing from the active product catalog.`);
        continue;
      }

      if (!collectorProducts.has(productSlug)) {
        failures.push(`${productSlug} has no active App Store collector.`);
      }

      const actualPlans = rowsByProduct.get(productSlug) || [];
      const actualBySlug = new Map(actualPlans.map((plan) => [plan.plan_slug, plan]));
      // An independently provisioned US plan may coexist with legacy plans.
      // The other replacement offers must never enter the active catalog.
      const scope = product.review_storefront;
      const admission = productSlug === "kimi" ? assertReviewCatalog(product) : [];
      const jobs = collectorResult.rows.filter(row => row.slug === productSlug);
      const useReview = scope && jobs.some(job => job.app_id === scope.app_store_id);
      // The collector checks every non-archived binding, including paused
      // recovery jobs. A null or discovery source fails the same check at run time.
      if (useReview && (!jobs.some(job => job.job_status === "active") || jobs.some(job =>
        job.app_id !== scope.app_store_id || job.runtime !== "mjs" ||
        (job.has_developer && job.developer_id !== scope.developer_id) ||
        (job.has_bundle && job.bundle_id !== scope.bundle_id) ||
        job.collector_kind !== "app_store" || job.source_type !== "app_store" ||
        job.source_key !== "apple-app-store" || job.source_status !== "active"
      ))) {
        failures.push(`${productSlug} has conflicting App Store job identities.`);
      }
      const bound = admission.filter(plan => actualBySlug.has(plan.slug));
      const expectedPlans = [...product.plans, ...bound];
      const expectedSlugs = new Set(expectedPlans.map((plan) => plan.slug));
      if (bound.length) {
        if (!useReview || bound.some(plan => !["review", "published"].includes(actualBySlug.get(plan.slug).plan_status))) {
          failures.push("Kimi US Plus observations require the replacement job and review or published plans.");
        }
        await assertIsolatedReviewHistory(client, bound.map(plan => actualBySlug.get(plan.slug).plan_id), product);
      }

      for (const plan of expectedPlans) {
        const actual = actualBySlug.get(plan.slug);
        if (!actual) {
          failures.push(`${productSlug}/${plan.slug} is missing from active database plans.`);
          continue;
        }
        if (plan.review_only === true && actual.plan_status !== "review" && actual.plan_status !== "draft") {
          failures.push(`${productSlug}/${plan.slug} must remain unpublished while review_only is set.`);
        }
        if (actual.plan_name !== plan.name) {
          failures.push(
            `${productSlug}/${plan.slug} name differs: database "${actual.plan_name}", spec "${plan.name}".`,
          );
        }
        if (actual.billing_cycle !== (plan.billing_cycle || "monthly")) {
          failures.push(
            `${productSlug}/${plan.slug} billing cycle differs: database ${actual.billing_cycle}, spec ${plan.billing_cycle || "monthly"}.`,
          );
        }
        if (Number(actual.sort_order) !== Number(plan.sort_order)) {
          failures.push(
            `${productSlug}/${plan.slug} sort order differs: database ${actual.sort_order}, spec ${plan.sort_order}.`,
          );
        }
      }

      for (const actual of actualPlans) {
        if (!expectedSlugs.has(actual.plan_slug)) {
          failures.push(`${productSlug}/${actual.plan_slug} is active but absent from the canonical spec.`);
        }
      }
    }

    if (configuredProducts.length === 0) {
      for (const row of collectorResult.rows) {
        if (!specs[row.slug]) {
          failures.push(`${row.slug} has an active App Store collector but no canonical product plan spec.`);
        }
      }
    }

    if (configuredProducts.length === 0 || configuredProducts.includes(paidSlug)) {
      const { checkPaidAppCatalog, assertPaidAppPrices } = await import("./shadowrocket-quality.mts");
      const app = await checkPaidAppCatalog(client, configuredProducts.includes(paidSlug));
      if (app) {
        if (app.status === "published") await assertPaidAppPrices(client, 8);
        console.log(`Paid download: ${paidSlug}/${app.plan_slug} (${app.status}, no scheduled collector).`);
      }
    }
    return failures;
  } finally {
    await client.end();
  }
}

async function main() {
  const { paidApp } = await import("../lib/software-purchase-scope.ts");
  const allSpecs = loadAllSpecs();
  if (allSpecs[paidApp.slug]) throw new Error("A paid download must not be mapped to an IAP spec.");
  const selectedIap = configuredProducts.filter((slug) => slug !== paidApp.slug);
  const missingConfiguredProducts = selectedIap.filter(
    (productSlug) => !allSpecs[productSlug],
  );
  if (missingConfiguredProducts.length > 0) {
    throw new Error(
      `Unknown configured plan product(s): ${missingConfiguredProducts.join(", ")}.`,
    );
  }

  const specs =
    configuredProducts.length > 0
      ? Object.fromEntries(
          selectedIap.map((productSlug) => [
            productSlug,
            allSpecs[productSlug],
          ]),
        )
      : allSpecs;
  const failures = [...validateSpecs(specs), ...(await validateDatabase(specs, paidApp.slug))];

  console.log(`Canonical plan products: ${Object.keys(specs).join(", ")}`);
  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL  ${failure}`);
    throw new Error(`${failures.length} product plan specification problem(s) found.`);
  }

  console.log("Product plan specification check passed.");
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
