import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { PUBLIC_EXCHANGE_RATE_CACHE_TAG as fx, PUBLIC_PRICING_NAVIGATION_CACHE_TAG as nav } from "../lib/public-pricing-cache.ts";

const load = createRequire(import.meta.url);
const Handler = load("./fx-cache-handler.cjs");
const read = { kind: "FETCH", tags: [fx] };
const write = { fetchCache: true, tags: [fx] };
const value = (body: string) => ({ kind: "FETCH", data: { body }, revalidate: 3600 });

test("FX ignores old disk values, fences late fills and honors mixed tag purges", async () => {
  // No fs supplied: any attempt to write an FX value to disk fails.
  const old = new Handler({ flushToDisk: true });
  await old.set("quote", value("old"), write);
  const other = new Handler({});
  assert.equal((await other.get("quote", read)).value.data.body, "old");
  await other.revalidateTag(fx, { expire: 0 });
  const current = new Handler({});
  assert.equal(await current.get("quote", read), null);
  await current.set("quote", value("new"), write);
  await old.set("quote", value("late"), write);
  assert.equal((await current.get("quote", read)).value.data.body, "new");
  await current.set("index", value("snapshot"), { ...write, tags: [nav, fx] });
  await current.revalidateTag([nav]);
  assert.equal(await current.get("index", { ...read, tags: [nav, fx] }), null);
  assert.equal((await current.get("quote", read)).value.data.body, "new");
  delete load.cache[load.resolve("./fx-cache-handler.cjs")];
  const Restarted = load("./fx-cache-handler.cjs");
  assert.equal(await new Restarted({}).get("quote", read), null);
});

test("unrelated fetches retain Next file cache and the 2 MiB limit", async () => {
  const files = new Map();
  const handler = new Handler({ fs: {
    mkdir: async () => {},
    writeFile: async (name: string, content: string) => files.set(name, content),
  }, serverDistDir: "/test/server", flushToDisk: true });
  await handler.set("nav", value("payload"), { ...write, tags: [nav] });
  assert.equal(files.size, 1);
  await handler.set("large", value("a".repeat(2097152)), { ...write, tags: [nav] });
  assert.equal(files.size, 1);
});

test("mixed FX entries respect implicit path expiry supplied only on reads", async () => {
  const handler = new Handler({});
  await handler.set("shared", value("payload"), { ...write, tags: [fx, nav] });
  const path = "_N_T_/zh/test";
  await new Promise(resolve => setTimeout(resolve, 10));
  await handler.revalidateTag(path, { expire: 0 });
  await new Promise(resolve => setTimeout(resolve, 10));
  const ctx = { ...read, tags: [fx, nav] };
  assert.equal(await handler.get("shared", { ...ctx, softTags: [path] }), null);
  assert.ok(await handler.get("shared", ctx));
});

test("128-entry LRU keeps the hot quote and rejects an old fill after eviction", async () => {
  const handler = new Handler({});
  for (let i = 0; i < 128; i++) await handler.set(String(i), value("x"), write);
  assert.ok(await handler.get("0", read));
  await handler.set("128", value("x"), write);
  assert.equal(await handler.get("1", read), null);
  assert.ok(await handler.get("0", read));
  await handler.revalidateTag(fx);
  await handler.set("1", value("late"), write);
  assert.equal(await handler.get("1", read), null);
});

test("UTF-8 budget, replacements, deletion and oversized entries", async () => {
  const handler = new Handler({});
  const large = value("中".repeat(1_000_000));
  await handler.set("a", large, write);
  for (let i = 0; i < 4; i++) await handler.set("b", large, write);
  assert.ok(await handler.get("a", read));
  await handler.set("c", large, write);
  assert.equal(await handler.get("b", read), null);
  assert.ok(await handler.get("a", read));
  await handler.set("a", undefined, write);
  assert.equal(await handler.get("a", read), null);
  await handler.set("d", value("中".repeat(3_000_000)), { ...write, isImplicitBuildTimeCache: true });
  assert.equal(await handler.get("d", read), null);
  assert.ok(await handler.get("c", read));
});
