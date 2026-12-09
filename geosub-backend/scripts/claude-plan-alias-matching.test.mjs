import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const specs = JSON.parse(
  readFileSync(path.resolve(dir, "../data/product-plan-specs.json"), "utf8"),
);

// Exact mirror of Normalize-PlanMatchText + Resolve-PlanSpec in collect-app-store-prices.ps1
// (preserves "monthly" / "annual" tokens verbatim, matching production PowerShell behavior).
function normalizePlanMatchText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolvePlanSpec(productSpec, itemName, productName) {
  let itemText = normalizePlanMatchText(itemName);
  const productText = normalizePlanMatchText(productSpec.match_product_name || productName);
  if (productText) {
    itemText = itemText.replace(new RegExp(`\\b${productText}\\b`, "g"), "").replace(/\s+/g, " ").trim();
  }
  const exactAliases = productSpec.exact_plan_aliases === true;
  const matches = [];
  for (const plan of productSpec.plans) {
    const aliases = exactAliases ? [...plan.aliases] : [...plan.aliases, plan.slug, plan.name];
    for (const alias of aliases) {
      let aliasText = normalizePlanMatchText(alias);
      if (!aliasText) continue;
      if (exactAliases && productText) {
        aliasText = aliasText.replace(new RegExp(`\\b${productText}\\b`, "g"), "").replace(/\s+/g, " ").trim();
      }
      if (itemText === aliasText || (!exactAliases && new RegExp(`\\b${aliasText}\\b`).test(itemText))) {
        matches.push({ plan, aliasLength: aliasText.length });
      }
    }
  }
  if (!matches.length) return null;
  matches.sort((a, b) => b.aliasLength - a.aliasLength);
  return matches[0].plan.slug;
}

test("Claude plan spec matches live Monthly IAP names verbatim without stripping cycle tokens", () => {
  const claude = specs.claude;
  assert.equal(claude.exact_plan_aliases, true);
  assert.deepEqual(
    claude.plans.map((p) => p.slug),
    ["pro", "max-5x", "max-20x"],
  );

  // Verify production Normalize-PlanMatchText keeps "monthly" intact
  assert.equal(normalizePlanMatchText("Claude Pro - Monthly"), "claude pro monthly");

  // Current post-2026-10-30 live App Store IAP names across all 39 countries
  assert.equal(resolvePlanSpec(claude, "Claude Pro - Monthly", "Claude"), "pro");
  assert.equal(resolvePlanSpec(claude, "Claude Max - Monthly", "Claude"), "max-5x");
  assert.equal(resolvePlanSpec(claude, "Claude Ultra - Monthly", "Claude"), "max-20x");

  // Bare names & historical pre-2026-10-30 App Store IAP names remain supported
  assert.equal(resolvePlanSpec(claude, "Claude Pro", "Claude"), "pro");
  assert.equal(resolvePlanSpec(claude, "Claude Max 5x - Monthly", "Claude"), "max-5x");
  assert.equal(resolvePlanSpec(claude, "Claude Max 20x - Monthly", "Claude"), "max-20x");

  // Annual, consumables, and unrelated future tiers MUST return null
  for (const ignoredItem of [
    "Claude Pro - Annual",
    "Claude Max - Annual",
    "Claude Ultra - Annual",
    "Usage Credits (20)",
    "Usage Credits (50)",
    "Usage Credits (100)",
    "Usage Credits (250)",
    "Usage Credits (500)",
    "Usage Credits (1000)",
    "100 Credits",
    "250 Credits",
    "1000 Credits",
    "Claude Max Team - Monthly",
    "Claude Enterprise - Monthly",
  ]) {
    assert.equal(resolvePlanSpec(claude, ignoredItem, "Claude"), null, `Should not match ${ignoredItem}`);
  }
});
