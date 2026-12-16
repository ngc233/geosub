import assert from "node:assert/strict";
import test from "node:test";
import { optionalAffordability } from "./optional-affordability.ts";

test("failed and slow reads yield no income, redact diagnostics and allow retry", async t => {
  const errors = t.mock.method(console, "error", () => {});
  assert.equal(await optionalAffordability(async () => { throw new Error("private SQL"); }), null);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const slow = optionalAffordability(() => new Promise(resolve => setTimeout(resolve, 5000)));
  t.mock.timers.tick(500);
  assert.equal(await slow, null);
  assert.deepEqual(errors.mock.calls.map(call => call.arguments), [
    ["plan-affordability-read-failed", "read-error"],
    ["plan-affordability-read-failed", "timeout"],
  ]);
  assert.deepEqual(await optionalAffordability(async () => [1]), [1]);
});
