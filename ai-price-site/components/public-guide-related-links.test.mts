import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("CMS-backed core guides render their persisted content-cluster links", async () => {
  const [cmsSource, guideSource] = await Promise.all([
    readFile(new URL("./CmsBackedGuidePage.tsx", import.meta.url), "utf8"),
    readFile(new URL("./PublicGuidePage.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(cmsSource, /article\?\.relations/);
  assert.match(cmsSource, /streaming-pricing/);
  assert.match(cmsSource, /relatedLinks=\{relatedLinks\}/);
  assert.match(cmsSource, /function resolveSeoDescription/);
  assert.match(cmsSource, /previousSeoDescriptions\?\.includes\(candidate\)/);
  assert.match(guideSource, /relatedLinks\.map/);
  assert.match(guideSource, /md:grid-cols-2/);
});

test("related guide cards keep URLs out of serialized React keys", async () => {
  const source = await readFile(new URL("./GuideArticle.tsx", import.meta.url), "utf8");
  const card = source.match(/relatedLinks\.map\([\s\S]*?<Link\b[^>]*>/)?.[0];
  assert.ok(card);
  assert.match(card, /href=\{link\.href\}/);
  // Next serializes keys into the HTML payload, including URL-like strings such as /zh/ai-pricing/chatgpt-0.
  assert.match(card, /key=\{i\}/);
});
