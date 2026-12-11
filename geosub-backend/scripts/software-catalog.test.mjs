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
  selectBestItemPerPlan,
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

const aiBatch2 = JSON.parse(fs.readFileSync(path.join(path.dirname(defaultCatalogPath), "ai-catalog-batch2.json"), "utf8"));

test("second AI batch has 10 ordered products and 30 canonical subscriptions", () => {
  validateSoftwareCatalog(aiBatch2, planSpecs);
  assert.equal(aiBatch2.version, 1);
  assert.equal(aiBatch2.category, "ai");
  assert.equal(aiBatch2.catalog_source, "ai-catalog-batch2");
  assert.deepEqual(aiBatch2.products.map(({slug}) => slug), [
    "adobe-firefly", "wispr-flow", "lovable", "quillbot", "monica",
    "you-com", "plaud", "speechify", "viggle", "recraft",
  ]);
  assert.equal(aiBatch2.products.flatMap(({plans}) => plans).length, 30);
  for (const [index, product] of aiBatch2.products.entries()) {
    assert.equal(product.category, "ai");
    assert.equal(product.sort_order, 555 + index * 5);
    assert.equal(product.app_store.collector_enabled, true);
    const spec = planSpecs[product.slug];
    assert.equal(spec.exact_plan_aliases, true);
    assert.equal(spec.evidence_url, `https://apps.apple.com/us/app/id${product.app_store.id}`);
    assert.deepEqual(spec.plans.map(({slug, name, billing_cycle, sort_order}) => ({
      slug, name, billing_cycle, sort_order,
    })), product.plans);
    const midpoints = new Map();
    for (const [i, plan] of spec.plans.entries()) {
      assert.equal(plan.sort_order, 10 * (i + 1));
      const midpoint = (plan.expected_monthly_usd_min + plan.expected_monthly_usd_max) / 2;
      assert(midpoint > (midpoints.get(plan.billing_cycle) ?? 0), `${product.slug}/${plan.slug}`);
      midpoints.set(plan.billing_cycle, midpoint);
    }
  }
});

test("second AI seed uses the official source, review lifecycle, and a separate catalog payload", () => {
  const sql = buildSoftwareCatalogSql(aiBatch2);
  assert.match(sql, /'ai'::product_category/);
  assert.equal(sql.match(/'review'::publish_status/g)?.length, 2);
  assert.match(sql, /JOIN price_sources source ON source\.source_key = 'apple-app-store'/);
  assert.match(sql, /product\.id,\s*source\.id,\s*'ai_pricing',\s*variant\.schedule/);
  assert.match(sql, /'collector_kind', 'app_store',\s*'collector_runtime', 'mjs'/);
  assert.doesNotMatch(sql, /'price_check'/);
  const seenSlugs = new Set();
  for (const batch of [aiBatch2, aiCatalog, catalog]) {
    const generated = buildSoftwareCatalogSql(batch);
    assert.ok(generated.includes(`'created_from', '${batch.catalog_source}'`));
    const payload = generated.match(/VALUES \(\$software_catalog\$([\s\S]*?)\$software_catalog\$::jsonb\)/);
    assert.ok(payload, batch.catalog_source);
    assert.deepEqual(JSON.parse(payload[1]), batch.products);
    for (const {slug} of batch.products) {
      assert(!seenSlugs.has(slug), slug);
      seenSlugs.add(slug);
    }
  }
});

// Apple public purchase sections captured on 2026-12-11 UTC, in US, TR, IN, NG, BR, JP order.
// Each row contains the App Store title, expected plan (null for exclusions), and six prices.
// Arrays retain every repeated title/price on the page. A null price means the SKU was absent.
const batch2StorefrontItems = {
  "adobe-firefly": [
    ["Adobe Firefly Mobile Monthly", "mobile", "$4.99", "₺229,99", "₹\u00a0499", "₦\u00a07,900.00", "R$\u00a024,90", "¥800"],
    ["Adobe Firefly Mobile Yearly", "mobile-yearly", "$49.99", "₺2.299,99", "₹\u00a04,999", "₦\u00a079,900.00", "R$\u00a0249,90", "¥8,000"],
    ["1,500 Credits", null, ["$14.99", "$149.99"], ["₺799,99", "₺7.999,99"], ["₹\u00a01,499", "₹\u00a014,900"], ["₦\u00a024,900.00", "₦\u00a0249,900.00"], ["R$\u00a099,90", "R$\u00a0999,90"], ["¥2,500", "¥25,000"]],
    ["3,000 Credits", null, ["$29.99", "$299.99"], ["₺1.499,99", "₺14.999,99"], ["₹\u00a02,999", "₹\u00a029,900"], ["₦\u00a049,900.00", "₦\u00a0499,900.00"], ["R$\u00a01.999,90", "R$\u00a0199,90"], ["¥5,000", "¥50,000"]],
    ["5,000 Credits", null, ["$49.99", "$499.99"], ["₺2.499,99", "₺24.999,99"], ["₹\u00a04,999", "₹\u00a049,900"], ["₦\u00a0799,900.00", "₦\u00a079,900.00"], ["R$\u00a0299,90", "R$\u00a02.999,90"], ["¥8,000", "¥80,000"]],
    ["500 Credits", null, ["$4.99", "$49.99"], ["₺249,99", "₺2.499,99"], ["₹\u00a0499", "₹\u00a04,999"], ["₦\u00a07,900.00", "₦\u00a079,900.00"], ["R$\u00a0299,90", "R$\u00a029,90"], ["¥800", "¥8,000"]],
  ],
  "wispr-flow": [
    ["Pro Monthly Plan", "pro", "$15.00", "₺250,00", "₹\u00a0400", "₦\u00a024,900.00", "R$\u00a030,00", "¥1,200"],
    ["Pro Annual Plan", "pro-yearly", "$143.99", "₺2.399,99", "₹\u00a03,849", "₦\u00a0229,900.00", "R$\u00a0289,00", "¥11,500"],
    ["Annual Student Plan", null, "$72.00", "₺1.199,00", "₹\u00a01,900", "₦\u00a0119,900.00", "R$\u00a0143,90", "¥5,780"],
    ["Monthly Student Plan", null, "$7.49", "₺125,00", "₹\u00a0200", "₦\u00a011,900.00", "R$\u00a015,00", "¥600"],
    ["Pro Weekly Plan", null, "$4.49", "₺199,99", "₹\u00a0499", "₦\u00a06,900.00", "R$\u00a029,90", "¥700"],
  ],
  "lovable": [
    ["Pro Plan", "pro", "$39.99", "₺2.499,99", "₹\u00a03,999", "₦\u00a069,900.00", "R$\u00a0249,90", "¥6,000"],
    ["Business Plan", "business", "$79.99", "₺4.999,99", "₹\u00a07,900", "₦\u00a0129,900.00", "R$\u00a0499,90", "¥13,000"],
    ["100 Credits (Mobile Business)", null, "$79.99", "₺4.999,99", "₹\u00a07,900", "₦\u00a0129,900.00", "R$\u00a0499,90", "¥13,000"],
    ["100 Credits (Mobile Pro)", null, "$39.99", "₺2.499,99", "₹\u00a03,999", "₦\u00a069,900.00", "R$\u00a0249,90", "¥6,000"],
    ["25 Credits (Mobile Business)", null, "$19.99", "₺1.299,99", "₹\u00a01,999", "₦\u00a029,900.00", "R$\u00a0129,90", "¥3,000"],
    ["25 Credits (Mobile Pro)", null, "$9.99", "₺599,99", "₹\u00a0999", "₦\u00a014,900.00", "R$\u00a059,90", "¥1,500"],
    ["50 Credits (Mobile Business)", null, "$39.99", "₺2.499,99", "₹\u00a03,999", "₦\u00a069,900.00", "R$\u00a0249,90", "¥6,000"],
    ["50 Credits (Mobile Pro)", null, "$19.99", "₺1.299,99", "₹\u00a01,999", "₦\u00a029,900.00", "R$\u00a0129,90", "¥3,000"],
  ],
  "quillbot": [
    ["Monthly Plan", "premium", "$19.99", "₺349,00", "₹\u00a0799", "₦\u00a013,900.00", "R$\u00a049,90", "¥3,090"],
    ["Annual Plan", "premium-yearly", "$99.99", "₺1.799,00", "₹\u00a03,999", "₦\u00a069,900.00", "R$\u00a0249,90", "¥15,400"],
    ["Semi-Annual Plan", null, "$79.99", "₺1.399,99", "₹\u00a03,299", "₦\u00a055,900.00", "R$\u00a0199,90", "¥12,400"],
  ],
  "monica": [
    ["Monica Pro Monthly", "pro", "$9.99", "₺399,99", "₹\u00a0999", "₦\u00a014,900.00", "R$\u00a049,90", "¥1,500"],
    ["Monica Pro+ Monthly", "pro-plus", "$19.99", "₺799,99", "₹\u00a01,999", "₦\u00a029,900.00", "R$\u00a099,90", "¥3,000"],
    ["Unlimited Monthly", "unlimited", "$24.99", "₺999,99", "₹\u00a02,499", "₦\u00a039,900.00", "R$\u00a0129,90", "¥3,500"],
    ["Monica Pro Yearly", "pro-yearly", ["$99.00", "$99.00"], ["₺3.999,99", "₺3.999,99"], ["₹\u00a09,900", "₹\u00a09,900"], ["₦\u00a0149,900.00", "₦\u00a0149,900.00"], ["R$\u00a0499,90", "R$\u00a0499,90"], ["¥14,000", "¥14,000"]],
    ["Monica Pro+ Yearly", "pro-plus-yearly", "$199.00", "₺7.999,99", "₹\u00a019,900", "₦\u00a0299,900.00", "R$\u00a0999,90", "¥30,000"],
    ["Unlimited Yearly", "unlimited-yearly", "$199.00", "₺7.999,99", "₹\u00a019,900", "₦\u00a0299,900.00", "R$\u00a0999,90", "¥30,000"],
    ["Monica Pro Weekly", null, "$4.99", "₺199,99", "₹\u00a0499", "₦\u00a07,900.00", "R$\u00a024,90", "¥700"],
  ],
  "you-com": [
    ["YouPro (Monthly)", "pro", "$19.99", "₺799,99", "₹\u00a01,999", "₦\u00a029,900.00", "R$\u00a099,90", "¥3,000"],
    ["YouPro (Annual)", "pro-yearly", "$179.99", "₺6.999,99", "₹\u00a019,900", "₦\u00a0299,900.00", "R$\u00a0999,90", "¥25,000"],
  ],
  "plaud": [
    ["Pro Plan(Monthly)", "pro", "$17.99", "₺799,99", "₹\u00a01,999", "₦\u00a029,900.00", "R$\u00a0129,90", "¥3,000"],
    ["Pro Plan(Annually)", "pro-yearly", ["$99.99", "$99.99"], ["₺4.499,99", "₺4.499,99", "₺4.999,99"], ["₹\u00a09,900", "₹\u00a09,900", "₹\u00a09,900"], ["₦\u00a0149,900.00", "₦\u00a0149,900.00", "₦\u00a0149,900.00"], ["R$\u00a0599,00", "R$\u00a0599,00", "R$\u00a0599,90"], ["¥16,800", "¥16,800", "¥15,000"]],
    ["Annual Unlimited", "unlimited-yearly", "$239.99", "₺9.999,99", "₹\u00a024,900", "₦\u00a0399,900.00", "R$\u00a01.499,90", "¥40,000"],
    ["120 Minutes Package", null, "$2.99", "₺199,99", "₹\u00a0299", "₦\u00a04,900.00", "R$\u00a019,90", "¥500"],
    ["20,000 Credit Pack", null, null, null, null, "₦\u00a0299,900.00", null, null],
    ["600 Minutes Package", null, "$12.99", "₺799,99", "₹\u00a01,299", null, "R$\u00a079,90", "¥2,000"],
    ["Unlimited Plan(Annually)", null, ["$239.99", "$239.99"], ["₺9.999,99", "₺12.999,99"], ["₹\u00a024,900", "₹\u00a024,900"], ["₦\u00a0399,900.00", "₦\u00a0399,900.00"], ["R$\u00a01.499,90", "R$\u00a01.499,90"], ["¥40,000", "¥40,000"]],
    ["Unlimited Plan(Monthly)", null, ["$29.99", "$23.99"], "₺1.299,99", "₹\u00a02,999", "₦\u00a049,900.00", "R$\u00a0149,90", "¥5,000"],
  ],
  "speechify": [
    ["Speechify Premium", "premium-yearly", "$159.99", "₺4.999,99", "₹\u00a014,900", "₦\u00a0129,900.00", "R$\u00a0799,90", "¥22,000"],
    ["$160 Donation No HD voices", null, "$9.99", "₺66,99", null, "₦\u00a03,600.00", null, null],
    ["Dyslexia Donation", null, "$139.99", "₺7.999,99", "₹\u00a014,900", null, null, null],
    ["Premium", null, ["$139.99", "$139.99", "$139.99", "$139.99"], ["₺3.499,99", "₺3.499,99", "₺7.999,99", "₺3.499,99", "₺949,99"], ["₹\u00a014,900", "₹\u00a04,999", "₹\u00a014,900", "₹\u00a011,900"], ["₦\u00a069,900.00", "₦\u00a0229,900.00", "₦\u00a069,900.00", "₦\u00a049,900.00", "₦\u00a069,900.00", "₦\u00a027,900.00"], ["R$\u00a0399,90", "R$\u00a0399,90", "R$\u00a029,90", "R$\u00a0159,90", "R$\u00a0399,90", "R$\u00a0999,90", "R$\u00a0119,90"], ["¥20,000", "¥20,000", "¥22,000", "¥9,000", "¥22,000"]],
    ["Premium Monthly", null, ["$11.99", "$24.99"], "₺299,99", ["₹\u00a01,199", "₹\u00a0899"], "₦\u00a05,900.00", "R$\u00a033,99", "¥2,000"],
    ["Speechify Library", null, "$24.99", "₺1.499,99", ["₹\u00a02,499", "₹\u00a02,999"], "₦\u00a039,900.00", "R$\u00a0149,90", ["¥4,000", "¥2,500", "¥5,000"]],
  ],
  "viggle": [
    ["Viggle Pro Plan - Monthly", "pro", "$9.99", "₺399,99", "₹\u00a0999", "₦\u00a014,900.00", "R$\u00a049,90", "¥1,500"],
    ["Live Plan - Monthly", "live", "$24.99", "₺999,99", "₹\u00a02,499", null, "R$\u00a0129,90", "¥4,000"],
    ["Live Max Plan - Monthly", "live-max", "$79.99", "₺3.499,99", "₹\u00a07,900", "₦\u00a0129,900.00", "R$\u00a0399,90", "¥13,000"],
    ["Live Max Plan - Yearly", "live-max-yearly", "$769.00", "₺34.999,99", "₹\u00a079,900", "₦\u00a01,299,000.00", "R$\u00a03.999,90", "¥120,000"],
    ["Extra credits", null, ["$3.00", "$6.00"], "₺199,99", "₹\u00a0299", ["₦\u00a04,900.00", "₦\u00a09,900.00"], "R$\u00a019,90", "¥500"],
    ["Extra credits for Live", null, null, "₺999,99", "₹\u00a01,499", "₦\u00a024,900.00", "R$\u00a099,90", "¥2,500"],
    ["Live Plan - Yearly", null, null, null, null, "₦\u00a0399,900.00", null, null],
    ["Pro Plan - Weekly", null, "$4.99", "₺229,99", "₹\u00a0499", "₦\u00a07,900.00", "R$\u00a029,90", "¥800"],
    ["Pro Plan - Yearly", null, "$95.90", "₺3.999,99", "₹\u00a09,900", null, "R$\u00a0499,90", "¥15,000"],
    ["Viggle Pro Plan - Yearly", null, ["$95.90", "$95.99"], ["₺4.999,99", "₺4.999,99"], ["₹\u00a09,900", "₹\u00a09,900"], ["₦\u00a0149,900.00", "₦\u00a0149,900.00"], ["R$\u00a0599,90", "R$\u00a0599,90"], ["¥15,000", "¥15,000"]],
  ],
  "recraft": [
    ["Basic 1k (Monthly)", "basic", "$11.99", "₺599,99", "₹\u00a01,199", "₦\u00a019,900.00", "R$\u00a079,90", "¥2,000"],
    ["Pro 2k (Monthly)", "pro-2k", "$20.00", "₺999,99", "₹\u00a01,999", null, "R$\u00a0129,90", "¥3,000"],
    ["Pro 4k (Monthly)", "pro-4k", "$40.00", "₺1.999,99", "₹\u00a03,999", "₦\u00a069,900.00", "R$\u00a0249,90", null],
    ["Basic 1k (Yearly)", "basic-yearly", "$119.99", null, null, null, "R$\u00a0799,90", "¥20,000"],
    ["Pro 2k (Yearly)", "pro-2k-yearly", "$191.99", null, null, "₦\u00a0299,900.00", "R$\u00a01.199,90", null],
    ["Pro 4k (Yearly)", "pro-4k-yearly", "$384.99", "₺19.999,99", "₹\u00a039,900", "₦\u00a0599,900.00", null, "¥60,000"],
    ["1600 Credits", null, "$16.00", "₺999,99", "₹\u00a01,499", "₦\u00a024,900.00", "R$\u00a099,90", "¥2,500"],
    ["200 Credits", null, "$2.00", "₺119,99", "₹\u00a0199", "₦\u00a03,200.00", "R$\u00a012,90", "¥300"],
    ["400 Credits", null, "$4.00", "₺249,99", "₹\u00a0399", "₦\u00a06,900.00", "R$\u00a024,90", "¥600"],
    ["800 Credits", null, "$8.00", "₺499,99", "₹\u00a0799", "₦\u00a012,900.00", "R$\u00a049,90", "¥1,300"],
    ["Pro 8k (Monthly)", null, null, "₺3.999,99", "₹\u00a07,900", "₦\u00a0129,900.00", null, "¥13,000"],
    ["Pro 8k (Yearly)", null, null, "₺39.999,99", "₹\u00a079,900", "₦\u00a01,199,000.00", "R$\u00a04.999,90", "¥120,000"],
  ],
};

test("six regional purchase lists select only the eligible second-batch plans without price ties or anomalies", () => {
  // Quote units per USD. Frankfurter 2026-12-10; NGN from Open ER 2026-12-11.
  const markets = [
    ["US", "USD", 1], ["TR", "TRY", 51.098], ["IN", "INR", 92.78],
    ["NG", "NGN", 1376.980312], ["BR", "BRL", 5.7119], ["JP", "JPY", 161.2],
  ];
  const coveredPlans = new Set();
  let selectedOffers = 0;
  let capturedItems = 0;
  for (const [product, rows] of Object.entries(batch2StorefrontItems)) {
    const spec = planSpecs[product];
    for (const [index, [region, countryCurrency, rate]] of markets.entries()) {
      const items = [];
      const expectedSlugs = new Set();
      for (const [name, expectedSlug, ...prices] of rows) {
        const price = prices[index];
        if (price === null) continue;
        const resolved = resolvePlanSpec(spec, name);
        assert.equal(resolved?.slug ?? null, expectedSlug, `${product}/${region}: ${name}`);
        if (resolved) expectedSlugs.add(expectedSlug);
        for (const priceText of Array.isArray(price) ? price : [price]) {
          items.push({name, priceText});
        }
      }
      const {selected, invalidPlanSlugs} = selectBestItemPerPlan(items, spec, countryCurrency);
      assert.deepEqual(invalidPlanSlugs, [], `${product}/${region}`);
      assert.deepEqual(new Set(selected.keys()), expectedSlugs, `${product}/${region}`);
      capturedItems += items.length;
      selectedOffers += selected.size;
      for (const [slug, entry] of selected) {
        assert.equal(entry.currency, countryCurrency);
        assert.ok(entry.priceSelection.variantCount >= 1);
        const anomaly = evaluateObservationAnomaly({
          countryCurrency, observedCurrency: entry.currency,
          convertedUsd: Number((entry.rawPrice / rate).toFixed(2)),
          originalPriceText: entry.item.priceText, planSpec: entry.planSpec, priceSelection: entry.priceSelection,
        });
        assert.equal(anomaly.flag, false, `${product}/${slug}/${region}: ${anomaly.reason}`);
        coveredPlans.add(`${product}/${slug}`);
      }
    }
  }
  assert.equal(capturedItems, 456);
  assert.equal(selectedOffers, 170);
  assert.equal(coveredPlans.size, 30);
});
