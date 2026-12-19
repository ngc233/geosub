import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import test from "node:test";

// Load the actual route, auth, path and cache modules in Node 22. Only the
// framework cache calls and the job lookup are replaced with local fixtures.
const { registerHooks } = createRequire(import.meta.url)("node:module");
const worker = await import(new URL("../../geosub-backend/scripts/collector-queue-worker.mjs", import.meta.url).href);
const jobId = "11111111-1111-4111-8111-111111111111";
const fixture = "data:text/javascript," + encodeURIComponent(`
  export const tags = [], paths = [], reads = [];
  export function revalidateTag(tag, options) { tags.push([tag, options.expire]); }
  export function revalidatePath(path) { paths.push(path); }
  export function updateTag() { throw new Error("unexpected action"); }
  export const prisma = { collectorJob: { async findUnique({where}) {
    reads.push(where.id);
    return {product: {slug: "sample", plans: [{slug: "monthly"}]}};
  }}};
`);

test("queue and spawn reach the real collector POST and invalidate only authenticated jobs", async (t) => {
  const original = process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN;
  const hooks = registerHooks({
    resolve(specifier: string, context: object, next: (id: string, context: object) => object) {
      if (specifier === "server-only" || specifier === "next/cache" || specifier.endsWith("/lib/prisma")) {
        return { url: fixture, shortCircuit: true };
      }
      return next(specifier.startsWith(".") && !specifier.endsWith(".ts") && !specifier.endsWith(".json") ? specifier + ".ts" : specifier, context);
    },
  });
  t.after(() => {
    hooks.deregister();
    if (original === undefined) delete process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN;
    else process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN = original;
  });
  const { POST } = await import("./api/internal/revalidate/collector-success/route.ts");
  const { requestSuccessfulCollectorRevalidation } = await import("../lib/internal-collector-revalidation.ts");
  const { tags, paths, reads } = await import(fixture);
  const token = randomBytes(32).toString("hex");
  process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN = " " + token + " ";
  const { revalidateUrl, revalidateToken } = worker.buildWorkerConfig();
  const send = (value: string) => worker.notifyCollectorCacheRevalidation({
    jobId, revalidateUrl, revalidateToken: value,
    fetchImpl: (url: string, init: RequestInit) => POST(new Request(url, init)),
  });
  const expected = [["public-pricing-list", 0], ["public-pricing-navigation", 0], ["public-pricing:sample", 0]];
  assert.deepEqual(await send(revalidateToken), { ok: true, status: 204 });
  assert.deepEqual(tags.splice(0), expected);
  assert.ok(paths.splice(0).includes("/zh/ai-pricing/sample/monthly"));
  assert.deepEqual(reads.splice(0), [jobId]);

  assert.equal((await send(randomBytes(32).toString("hex"))).status, 404);
  assert.equal((await POST(new Request(revalidateUrl, {
    method: "POST", body: JSON.stringify({ jobId }),
  }))).status, 404);
  process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN = "  ";
  assert.equal((await send(token)).status, 404);
  assert.deepEqual([reads, tags, paths], [[], [], []]);

  let status = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const response = await POST(new Request(url, init));
    status = response.status;
    return response;
  });
  await requestSuccessfulCollectorRevalidation(jobId);
  assert.equal(status, 204);
  assert.deepEqual(tags, expected);
  assert.deepEqual(reads, [jobId]);
});
