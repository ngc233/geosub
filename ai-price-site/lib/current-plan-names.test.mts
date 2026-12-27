import assert from "node:assert/strict";
import test from "node:test";
import { getCurrentPlanName } from "./current-plan-names.ts";

test("Claude current labels follow the documented migration on stable slugs only", () => {
  assert.equal(getCurrentPlanName("claude", "max-20x", "Claude Max 20x"), "Claude Ultra");
  assert.equal(getCurrentPlanName("claude", "max-5x", "Claude Max 5x"), "Claude Max");
  assert.equal(getCurrentPlanName("claude", "max-20x", "Claude Ultra"), "Claude Ultra");
  assert.equal(getCurrentPlanName("claude", "pro", "Claude Pro"), "Claude Pro");
  assert.equal(getCurrentPlanName("other", "max-20x", "Max 20x"), "Max 20x");
});
