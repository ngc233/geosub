import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";

const { registerHooks } = createRequire(import.meta.url)("node:module");
const cacheFixture = "data:text/javascript," + encodeURIComponent(`
  export const tags = [], paths = [];
  export function revalidateTag(tag, options) { tags.push([tag, options.expire]); }
  export function revalidatePath(path) { paths.push(path); }
  export function updateTag() { throw new Error("unexpected Server Action"); }
`);

test("Shadowrocket publication and withdrawal invalidate only the fixed bilingual paths with internal authorization", async (t) => {
  const original = process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN;
  const hooks = registerHooks({
    resolve(specifier: string, context: object, next: (id: string, context: object) => object) {
      if (specifier === "server-only" || specifier === "next/cache") {
        return { url: cacheFixture, shortCircuit: true };
      }
      return next(specifier.startsWith(".") && !specifier.endsWith(".ts") && !specifier.endsWith(".json") ? specifier + ".ts" : specifier, context);
    },
  });
  t.after(() => {
    hooks.deregister();
    if (original === undefined) delete process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN;
    else process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN = original;
  });
  const route = await import("./api/internal/revalidate/shadowrocket/route.ts");
  assert.deepEqual(Object.keys(route).sort(), ["POST", "dynamic"]);
  const { tags, paths } = await import(cacheFixture);
  const token = randomBytes(32).toString("hex");
  const url = "http://127.0.0.1/api/internal/revalidate/shadowrocket";
  const send = (value?: string, query = "", body?: string) => route.POST(new Request(url + query, {
    method: "POST", headers: value ? { "x-geosub-internal-revalidation": value } : {}, body,
  }));
  process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN = token;
  assert.equal((await send()).status, 404);
  assert.equal((await send(randomBytes(32).toString("hex"))).status, 404);
  assert.equal((await send(token, "?path=/zh")).status, 400);
  assert.equal((await send(token, "", JSON.stringify({ slug: "chatgpt" }))).status, 400);
  delete process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN;
  const auth = await import("../lib/internal-revalidation-auth.ts");
  assert.equal((await send(auth.getInternalRevalidationToken())).status, 404);
  assert.deepEqual([tags, paths], [[], []]);

  process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN = token;
  for (let i = 0; i < 2; i++) {
    assert.equal((await send(token)).status, 204);
    assert.deepEqual(tags.splice(0), [
      ["public-pricing-list", 0], ["public-pricing-navigation", 0], ["public-pricing:shadowrocket", 0],
    ]);
    assert.deepEqual(paths.splice(0), [
      "/sitemap.xml",
      "/zh/software-pricing", "/zh/software-pricing/shadowrocket",
      "/zh/software-pricing/shadowrocket/shadowrocket-one-time",
      "/en/software-pricing", "/en/software-pricing/shadowrocket",
      "/en/software-pricing/shadowrocket/shadowrocket-one-time",
    ]);
  }
});
