import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  evaluateObservationAnomaly,
  getObservedCurrency,
  parsePriceNumber,
  resolvePlanSpec,
} from "./collect-app-store-prices.mjs";
import {
  buildSoftwareCatalogSql,
  defaultCatalogPath,
  defaultPlanSpecsPath,
  normalizePlanMatchText,
  validateSoftwareCatalog,
} from "./generate-software-catalog-sql.mjs";

const scriptsDir = import.meta.dirname;
const runnerSource = fs.readFileSync(path.join(scriptsDir, "run-collector-jobs.ps1"), "utf8");
const catalog = JSON.parse(fs.readFileSync(defaultCatalogPath, "utf8"));
const aiCatalogPath = path.join(path.dirname(defaultCatalogPath), "ai-catalog-batch1.json");
const aiCatalog = JSON.parse(fs.readFileSync(aiCatalogPath, "utf8"));
const planSpecs = JSON.parse(fs.readFileSync(defaultPlanSpecsPath, "utf8"));

function resolveExactPlanSpec(productSpec, itemName) {
  const normalizedItem = normalizePlanMatchText(itemName);
  for (const plan of productSpec.plans || []) {
    for (const alias of plan.aliases || []) {
      if (normalizePlanMatchText(alias) === normalizedItem) {
        return plan;
      }
    }
  }
  return null;
}

test("scheduler enables category-generic software App Store collection without per-product branches", () => {
  assert.match(
    runnerSource,
    /job\.job_type = 'price_check' AND product\.category = 'software'\s+AND COALESCE\(job\.job_config ->> 'collector_kind', source\.type::text, 'unknown'\) = 'app_store'/,
  );
  for (const slug of ["canva", "notion", "capcut", "adobe-lightroom", "goodnotes"]) {
    assert.doesNotMatch(runnerSource, new RegExp(`['"]${slug}['"]`, "i"));
  }
});

test("software catalog passes cross-validation against product-plan-specs.json", () => {
  assert.doesNotThrow(() => validateSoftwareCatalog(catalog, planSpecs));
  assert.deepEqual(
    catalog.products.map((product) => product.slug),
    [
      "canva",
      "notion",
      "capcut",
      "adobe-lightroom",
      "goodnotes",
      "duolingo",
      "1password",
      "microsoft-365",
      "todoist",
      "notability",
      "dropbox",
      "grammarly",
      "vsco",
      "strava",
    ],
  );
  for (const product of catalog.products) {
    const spec = planSpecs[product.slug];
    assert.ok(spec, `Missing spec for ${product.slug}`);
    assert.equal(spec.exact_plan_aliases, true);
    for (const plan of spec.plans) {
      assert.notEqual(plan.review_only, true, `${product.slug}/${plan.slug} should allow auto-review`);
    }
  }
});

test("software exact plan aliases match live IAP subscription titles and reject ambiguous or consumable items", () => {
  const cases = [
    ["canva", "Canva Pro - Monthly", "pro"],
    ["canva", "Canva Business - Monthly", "business"],
    ["canva", "Canva Pro - Yearly", null],
    ["canva", "Canva Credit", null],
    ["notion", "Notion – Plus Monthly", "plus"],
    ["notion", "Notion Business", null],
    ["notion", "Notion – Plus Yearly", null],
    ["capcut", "Standard Monthly Subscription", "standard"],
    ["capcut", "Pro Monthly Subscription", "pro"],
    ["capcut", "Monthly Subscription", null],
    ["capcut", "Yearly Subscription", null],
    ["capcut", "Purchased Credits", null],
    ["adobe-lightroom", "Premium monthly 40GB", "premium-40gb"],
    ["adobe-lightroom", "Premium Monthly 40GB", "premium-40gb"],
    ["adobe-lightroom", "Premium Monthly 100GB", "premium-100gb"],
    ["adobe-lightroom", "Premium Yearly 100GB", null],
    ["adobe-lightroom", "Premium Weekly 100GB", null],
    ["adobe-lightroom", "Lightroom plan 1TB", null],
    ["goodnotes", "Essential (Yearly)", "essential-yearly"],
    ["goodnotes", "Goodnotes Pro (Yearly)", "pro-yearly"],
    ["goodnotes", "Pro (Yearly)", "pro-yearly"],
    ["goodnotes", "AI Pass (Monthly)", "ai-pass"],
    ["goodnotes", "Goodnotes 6 Free Trial", null],
    ["goodnotes", "Goodnotes 6 One-Time Payment", null],
    ["goodnotes", "Marketplace Content", null],
    ["duolingo", "Super Duolingo", "super"],
    ["duolingo", "Barrel of Gems (1200)", null],
    ["1password", "1Password Individual Monthly", "individual-monthly"],
    ["1password", "1Password Family Annual", "family-yearly"],
    ["1password", "1Password Teams Monthly", null],
    ["microsoft-365", "Microsoft 365 Personal", "personal"],
    ["microsoft-365", "Microsoft 365 Premium Monthly", "premium"],
    ["microsoft-365", "Microsoft 365 Premium Annual", null],
    ["todoist", "Todoist Pro - Monthly", "pro-monthly"],
    ["todoist", "Todoist Pro - Yearly", "pro-yearly"],
    ["notability", "Notability Plus", "plus-yearly"],
    ["notability", "Notability Pro", "pro"],
    ["dropbox", "Dropbox Plus - Monthly", "plus-monthly"],
    ["dropbox", "Dropbox Plus - Annual", "plus-yearly"],
    ["grammarly", "Monthly Plan", "monthly"],
    ["grammarly", "Annual Plan", "yearly"],
    ["vsco", "Monthly Plus", "plus-monthly"],
    ["vsco", "Yearly Pro", "pro-yearly"],
    ["vsco", "The Aesthetic Series", null],
    ["strava", "Strava Subscription", "subscription"],
    ["strava", "Strava Family Plan Subscription", "family-yearly"],
  ];

  for (const [slug, itemName, expectedPlanSlug] of cases) {
    const resolved = resolveExactPlanSpec(planSpecs[slug], itemName);
    assert.equal(resolved?.slug ?? null, expectedPlanSlug, `${slug}: ${itemName}`);
  }
});

test("validateSoftwareCatalog rejects missing plan specs and mismatched App Store IDs", () => {
  const missingSpecCatalog = {
    ...catalog,
    products: [{ ...catalog.products[0], slug: "unregistered-software" }],
  };
  assert.throws(
    () => validateSoftwareCatalog(missingSpecCatalog, planSpecs),
    /missing a maintained spec/,
  );

  const mismatchedIdCatalog = {
    ...catalog,
    products: [
      {
        ...catalog.products[0],
        app_store: { ...catalog.products[0].app_store, id: "999999999" },
      },
    ],
  };
  assert.throws(
    () => validateSoftwareCatalog(mismatchedIdCatalog, planSpecs),
    /does not match product-plan-specs\.json/,
  );
});

test("scheduler dispatches software App Store jobs to collect-app-store-prices.mjs while keeping legacy ps1 untouched", () => {
  assert.match(runnerSource, /product\.category::text AS product_category/);
  assert.match(runnerSource, /\[string\]\$Job\.product_category -eq "software"/);
  assert.match(runnerSource, /Join-Path \$PSScriptRoot "collect-app-store-prices\.mjs"/);
  assert.match(runnerSource, /Join-Path \$PSScriptRoot "collect-app-store-prices\.ps1"/);
});

test("collect-app-store-prices.mjs parses localized prices, currencies, and outlier anomalies", () => {
  assert.equal(parsePriceNumber("$14.99"), 14.99);
  assert.equal(parsePriceNumber("₺1.919,99"), 1919.99);
  assert.equal(parsePriceNumber("₹\u00A01,199"), 1199);
  assert.equal(getObservedCurrency("£12.99", "GBP"), "GBP");
  assert.equal(getObservedCurrency("₺239,99", "TRY"), "TRY");

  const normal = evaluateObservationAnomaly({
    countryCurrency: "USD",
    observedCurrency: "USD",
    convertedUsd: 14.99,
    originalPriceText: "$14.99",
    planSpec: planSpecs.canva.plans[0],
  });
  assert.equal(normal.flag, false);

  const outlier = evaluateObservationAnomaly({
    countryCurrency: "TRY",
    observedCurrency: "TRY",
    convertedUsd: 0.37,
    originalPriceText: "₺19,00",
    planSpec: planSpecs["adobe-lightroom"].plans[0],
  });
  assert.equal(outlier.flag, true);
  assert.match(outlier.reason, /below 1 USD/);
});

test("buildSoftwareCatalogSql generates idempotent review-only onboarding SQL with price_check app_store jobs", () => {
  const sql = buildSoftwareCatalogSql(catalog);
  assert.match(sql, /'software'::product_category/);
  assert.match(sql, /'review'::publish_status/);
  assert.match(sql, /'price_check'/);
  assert.match(sql, /'collector_kind', 'app_store'/);
  assert.match(sql, /ON CONFLICT \(slug\) DO UPDATE/);
  assert.match(sql, /ON CONFLICT \(product_id, slug\) DO UPDATE/);
  assert.doesNotMatch(sql, /ai_pricing|collector_runtime/);
});

test("both catalog seeds reuse the canonical Apple source when creating jobs", () => {
  for (const source of [catalog, aiCatalog]) {
    const sql = buildSoftwareCatalogSql(source);
    assert.match(sql, /INSERT INTO price_sources \(\s*source_key,.*?'apple-app-store'.*?ON CONFLICT \(source_key\) DO NOTHING;\s+WITH app_store_catalog AS/s);
    assert.match(sql, /INSERT INTO collector_jobs \(\s*id, product_id, source_id, job_type,/);
    assert.match(sql, /product\.id,\s*source\.id,\s*'(price_check|ai_pricing)',\s*variant\.schedule/);
    assert.match(sql, /JOIN price_sources source ON source\.source_key = 'apple-app-store'/);
  }
});

test("AI catalog agrees with the collector's exact aliases and canonical plan identities", () => {
  validateSoftwareCatalog(aiCatalog, planSpecs);
  assert.deepEqual(aiCatalog.products.map((product) => product.slug), [
    "dreamina", "elevenlabs", "udio", "github-copilot", "gamma", "pika",
    "luma-dream-machine", "ideogram", "opusclip", "otter-ai",
  ]);
  assert.equal(aiCatalog.products.flatMap((product) => product.plans).length, 33);
  for (const [index, product] of aiCatalog.products.entries()) {
    assert.equal(product.sort_order, 460 + 10 * index);
    assert.equal(product.app_store.collector_enabled, true);
    const spec = planSpecs[product.slug];
    assert.equal(spec.evidence_url, `https://apps.apple.com/us/app/id${product.app_store.id}`);
    assert.deepEqual(spec.plans.map(({ slug, name, billing_cycle, sort_order }) => ({
      slug, name, billing_cycle, sort_order,
    })), product.plans);
    for (const [i, plan] of spec.plans.entries()) {
      assert.equal(plan.sort_order, (i + 1) * 10);
      for (const alias of plan.aliases) assert.equal(resolvePlanSpec(spec, alias), plan);
    }
  }
  assert.throws(() => validateSoftwareCatalog({ ...aiCatalog, category: "software" }, planSpecs), /must have category/);
  assert.throws(() => validateSoftwareCatalog({ ...aiCatalog, category: "game" }, planSpecs), /category/);
});

test("captured App Store titles and full-cycle prices map to the AI batch without anomalies", () => {
  // 2026-12-10 UTC Apple storefronts (?l=en-US), in US, TR, IN, NG order.
  // FX for that date: Frankfurter (TRY/INR), open.er-api.com (NGN).
  // Dreamina was absent in India; its Nigerian Advanced item used a different title.
  const markets = [["USD", 1], ["TRY", 51.098], ["INR", 92.78], ["NGN", 1374.60111]];
  const samples = [
    ["dreamina", "basic", "Basic Monthly Subscription", "$15.00", "₺719,00", null, "₦\u00a024,900.00"],
    ["dreamina", "advanced", "Advanced Monthly Subscription", "$79.00", "₺3.749,99", null, null],
    ["dreamina", "standard", "Standard Monthly Subscription", "$36.00", "₺1.719,99", null, "₦\u00a049,000.00"],
    ["dreamina", "advanced", "Advanced Member_One - Month", null, null, null, "₦\u00a0129,900.00"],
    ["elevenlabs", "creator", "Creator Monthly", "$22.00", "₺999,99", "₹\u00a02,299", "₦\u00a034,900.00"],
    ["elevenlabs", "creator-yearly", "Creator Annual", "$219.00", "₺9.999,99", "₹\u00a022,900", "₦\u00a0349,900.00"],
    ["udio", "standard", "Udio Standard - Monthly", "$10.00", "₺449,99", "₹\u00a0999", "₦\u00a014,900.00"],
    ["udio", "pro", "Udio Pro - Monthly", "$30.00", "₺1.299,99", "₹\u00a02,999", "₦\u00a049,900.00"],
    ["udio", "standard-yearly", "Udio Standard - Annual", "$96.00", "₺3.999,99", "₹\u00a09,900", "₦\u00a0149,900.00"],
    ["udio", "pro-yearly", "Udio Pro - Annual", "$289.00", "₺12.999,99", "₹\u00a029,900", "₦\u00a0499,900.00"],
    ["github-copilot", "pro", "Copilot Pro", "$10.00", "₺299,99", "₹\u00a0999", "₦\u00a07,900.00"],
    ["github-copilot", "pro-plus", "Copilot Pro+", "$39.99", "₺1.799,99", "₹\u00a03,999", "₦\u00a069,900.00"],
    ["github-copilot", "max", "Copilot Max", "$99.00", "₺3.999,99", "₹\u00a09,900", "₦\u00a0149,900.00"],
    ["gamma", "plus", "Plus Monthly", "$12.00", "₺599,99", "₹\u00a0700", "₦\u00a019,900.00"],
    ["gamma", "plus-yearly", "Plus Annual", "$107.99", "₺5.999,99", "₹\u00a06,700", "₦\u00a0179,900.00"],
    ["pika", "pro", "Pro Monthly", "$35.00", "₺1.299,99", "₹\u00a03,499", "₦\u00a059,900.00"],
    ["pika", "standard", "Standard Monthly", "$16.00", "₺599,99", "₹\u00a01,499", "₦\u00a024,900.00"],
    ["pika", "pro-yearly", "Pro Yearly", "$199.00", "₺7.999,99", "₹\u00a019,900", "₦\u00a0299,900.00"],
    ["luma-dream-machine", "lite", "Lite", "$9.99", "₺399,99", "₹\u00a0999", "₦\u00a014,900.00"],
    ["luma-dream-machine", "plus", "Plus", "$29.99", "₺999,99", "₹\u00a02,999", "₦\u00a049,900.00"],
    ["luma-dream-machine", "unlimited", "Unlimited", "$94.99", "₺3.999,99", "₹\u00a09,900", "₦\u00a0149,900.00"],
    ["ideogram", "basic", "Basic Monthly", "$11.99", "₺499,99", "₹\u00a01,199", "₦\u00a09,900.00"],
    ["ideogram", "plus", "Plus Monthly", "$28.99", "₺999,99", "₹\u00a02,999", "₦\u00a022,900.00"],
    ["ideogram", "pro", "Pro Monthly", "$85.99", "₺2.999,99", "₹\u00a08,900", "₦\u00a069,900.00"],
    ["ideogram", "basic-yearly", "Basic Annual", "$119.99", "₺4.999,99", "₹\u00a011,900", "₦\u00a099,900.00"],
    ["ideogram", "plus-yearly", "Plus Annual", "$274.99", "₺9.999,99", "₹\u00a029,900", "₦\u00a0199,900.00"],
    ["ideogram", "pro-yearly", "Pro Annual", "$829.99", "₺29.999,99", "₹\u00a079,900", "₦\u00a0699,900.00"],
    ["opusclip", "pro", "Pro Monthly 1 Pack", "$29.00", "₺999,99", "₹\u00a01,649", "₦\u00a039,900.00"],
    ["opusclip", "starter", "Starter", "$15.00", "₺499,99", "₹\u00a0789", "₦\u00a019,900.00"],
    ["opusclip", "pro-yearly", "Pro Yearly 1 Pack", "$174.99", "₺5.999,99", "₹\u00a09,899", "₦\u00a0229,900.00"],
    ["otter-ai", "pro", "Otter Pro (monthly)", "$16.99", "₺389,99", "₹\u00a01,549", "₦\u00a07,800.00"],
    ["otter-ai", "pro-yearly", "Otter Pro (yearly)", "$99.99", "₺4.499,99", "₹\u00a09,900", "₦\u00a0149,900.00"],
    ["otter-ai", "business", "Otter Business (monthly)", "$30.00", "₺1.499,99", "₹\u00a02,999", "₦\u00a049,900.00"],
    ["otter-ai", "business-yearly", "Otter Business (yearly)", "$239.99", "₺12.999,99", "₹\u00a024,900", "₦\u00a0399,900.00"],
  ];
  const seen = new Set();
  for (const [product, plan, title, ...prices] of samples) {
    const planSpec = resolvePlanSpec(planSpecs[product], title);
    assert.equal(planSpec?.slug, plan, product + ": " + title);
    for (const [index, originalPriceText] of prices.entries()) {
      if (originalPriceText === null) continue;
      const [countryCurrency, rate] = markets[index];
      const observedCurrency = getObservedCurrency(originalPriceText, countryCurrency);
      assert.equal(observedCurrency, countryCurrency);
      const rawPrice = parsePriceNumber(originalPriceText);
      assert.ok(Number.isFinite(rawPrice) && rawPrice > 0);
      const convertedUsd = Number((rawPrice / rate).toFixed(2));
      const anomaly = evaluateObservationAnomaly({ countryCurrency, observedCurrency, convertedUsd, originalPriceText, planSpec });
      assert.equal(anomaly.flag, false, [product, plan, originalPriceText, anomaly.reason].join(" "));
      seen.add([product, plan, countryCurrency].join("/"));
    }
  }
  assert.equal(seen.size, 129);
  for (const [product, titles] of Object.entries({
    "github-copilot": ["GitHub Pro"],
    dreamina: ["Credits Pack"],
    elevenlabs: ["30k credits", "60k credits"],
    gamma: ["1500 Credits", "3000 Credits", "6000 Credits"],
    "luma-dream-machine": ["Dream Machine Credits"],
    pika: ["1,500 Credits", "3,000 Credits", "6,000 Credits"],
    udio: ["Udio 100 Credits", "Udio 1000 Credits"],
  })) {
    for (const title of titles) assert.equal(resolvePlanSpec(planSpecs[product], title), null, title);
  }
});

test("AI seed uses review status and deduplicates both new and legacy App Store jobs per schedule", () => {
  const sql = buildSoftwareCatalogSql(aiCatalog);
  assert.match(sql, /'ai'::product_category/);
  assert.equal(sql.match(/'review'::publish_status/g)?.length, 2);
  assert.match(sql, /product\.id,\s*source\.id,\s*'ai_pricing',\s*variant\.schedule/);
  assert.match(sql, /'collector_kind', 'app_store',\s*'collector_runtime', 'mjs'/);
  assert.match(sql, /existing\.product_id = product\.id\s+AND \(existing\.job_type = 'ai_pricing' OR existing\.job_config ->> 'collector_kind' = 'app_store'\)\s+AND existing\.schedule = variant\.schedule/);
  assert.doesNotMatch(sql, /'price_check'/);
});

test("catalog CLI works through a collector-live directory symlink and defaults to software", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "geosub-catalog-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const link = path.join(temp, "collector-live");
  fs.symlinkSync(scriptsDir, link, process.platform === "win32" ? "junction" : "dir");
  const cli = path.join(link, "generate-software-catalog-sql.mjs");
  for (const [args, expected] of [[[], catalog], [["--catalog", aiCatalogPath], aiCatalog]]) {
    assert.equal(execFileSync(process.execPath, [cli, ...args], { encoding: "utf8" }), buildSoftwareCatalogSql(expected));
  }
});
