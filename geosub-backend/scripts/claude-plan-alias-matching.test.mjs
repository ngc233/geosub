import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const specs = JSON.parse(
  readFileSync(path.resolve(dir, "../data/product-plan-specs.json"), "utf8"),
);

// Mirrors Normalize-PlanMatchText + Resolve-PlanSpec in collect-app-store-prices.ps1
function normalizePlanMatchText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\b(monthly|month|mo|weekly|week|yearly|year|annual|annually|subscription|plan|membership)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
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

test("Claude plan spec maps renamed App Store Max/Ultra IAPs cleanly while preserving stable slugs", () => {
  const claude = specs.claude;
  assert.equal(claude.exact_plan_aliases, true);
  assert.deepEqual(
    claude.plans.map((p) => p.slug),
    ["pro", "max-5x", "max-20x"],
  );

  // Current post-2026-10-30 live App Store IAP names across all 39 countries
  assert.equal(resolvePlanSpec(claude, "Claude Pro - Monthly", "Claude"), "pro");
  assert.equal(resolvePlanSpec(claude, "Claude Max - Monthly", "Claude"), "max-5x");
  assert.equal(resolvePlanSpec(claude, "Claude Ultra - Monthly", "Claude"), "max-20x");

  // Historical pre-2026-10-30 App Store IAP names remain supported
  assert.equal(resolvePlanSpec(claude, "Claude Max 5x - Monthly", "Claude"), "max-5x");
  assert.equal(resolvePlanSpec(claude, "Claude Max 20x - Monthly", "Claude"), "max-20x");

  // Consumables & unrelated future tiers must never match
  for (const ignoredItem of [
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
