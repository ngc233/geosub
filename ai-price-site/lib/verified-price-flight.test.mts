import test from "node:test";
import assert from "node:assert/strict";
import { readPriceFlight, invalidatePriceFlights } from "./verified-price-flight.ts";

const empty = () => ({ plans: [], prices: [], rates: {} });

test("concurrent and warm reads share a query, previews are separate and failures retry", async () => {
  let calls = 0;
  const load = async () => { calls++; return empty(); };
  const all = await Promise.all([...Array.from({ length: 46 }, () => readPriceFlight("public", load)),
    readPriceFlight("preview", load)]);
  assert.equal(calls, 2);
  assert.notEqual(all[0], all.at(-1));
  await readPriceFlight("public", load);
  assert.equal(calls, 2);
  invalidatePriceFlights();
  await assert.rejects(readPriceFlight("public", async () => { throw new Error("temporary"); }));
  await readPriceFlight("public", load);
  assert.equal(calls, 3);
});

test("an approval during a pending read prevents old data from returning to the cache", async () => {
  invalidatePriceFlights();
  let finish!: (value: ReturnType<typeof empty>) => void;
  const old = new Promise<ReturnType<typeof empty>>(resolve => { finish = resolve; });
  const fresh = empty();
  let calls = 0;
  const read = () => readPriceFlight("public", async () => ++calls === 1 ? old : fresh);
  const pending = read();
  await Promise.resolve();
  invalidatePriceFlights();
  const current = read();
  finish(empty());
  assert.equal(await pending, fresh);
  assert.equal(await current, fresh);
  assert.equal(calls, 2);
});

test("maximum one hour, reversed clock, and no reuse after invalidation", async () => {
  invalidatePriceFlights();
  let now = 100;
  const read = () => readPriceFlight("public", async () => empty(), () => now);
  const first = await read();
  now += 3_599_999;
  assert.equal(await read(), first);
  now++;
  const second = await read();
  assert.notEqual(second, first);
  now--;
  assert.notEqual(await read(), second);
});

test("a superseded failure does not discard a newer committed snapshot", async () => {
  invalidatePriceFlights();
  let fail!: (reason: Error) => void;
  const stale = new Promise<never>((_, reject) => { fail = reject; });
  const pending = readPriceFlight("public", () => stale);
  await Promise.resolve();
  invalidatePriceFlights();
  const updated = await readPriceFlight("public", async () => empty());
  fail(new Error("old read failed"));
  assert.equal(await pending, updated);
});
