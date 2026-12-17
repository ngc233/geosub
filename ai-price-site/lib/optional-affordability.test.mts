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
    ["plan-affordability-read-failed", "timeout-outer"],
  ]);
  assert.deepEqual(await optionalAffordability(async () => [1]), [1]);
});

test("only fixed diagnostic labels escape, and each failed lookup can be retried", async t => {
  const errors = t.mock.method(console, "error", () => {});
  const cases = [
    [{ code: "P2028", message: "Transaction API error: Unable to start a transaction in the given time. PRIVATE" }, "timeout-prisma-max-wait"],
    [{ code: "P2028", meta: { error: "A query cannot be executed on an expired transaction. PRIVATE" } }, "timeout-prisma-transaction"],
    [{ code: "P2028", meta: { timeout: 400, timeTaken: 410 } }, "timeout-prisma-transaction"],
    [{ code: "P2028", message: "PRIVATE" }, "timeout"],
    [{ code: "57014" }, "timeout-pg-57014"],
    [{ code: "P2010", meta: { code: "57014" } }, "timeout-pg-57014"],
    [{ meta: { driverAdapterError: { cause: { originalCode: "57014", originalMessage: "PRIVATE" } } } }, "timeout-pg-57014"],
    [{ code: "P2010", message: "PRIVATE timeout 57014" }, "read-error"],
  ] as const;
  for (const [error, label] of cases) {
    assert.equal(await optionalAffordability(async () => { throw error; }), null);
    assert.deepEqual(errors.mock.calls.at(-1)?.arguments, ["plan-affordability-read-failed", label]);
    assert.equal(await optionalAffordability(async () => "available"), "available");
  }
  assert.equal(errors.mock.calls.length, cases.length);
});
