import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { createRequire } from "node:module";
import sharp from "sharp";
import ts from "typescript";
import { renderArticleMarkdown } from "./article-markdown.ts";
import { sanitizeArticleHtml } from "./content-safety.ts";

const require = createRequire(import.meta.url);

test("article uploads validate bytes, strip EXIF and follow current article references", async t => {
  const root = mkdtempSync(join(tmpdir(), "geosub-article-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = readFileSync(new URL("./article-images.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const exports = {} as typeof import("./article-images.ts");
  let asset: { publicUrl: string; storagePath: string } | null = null;
  let scans = 0;
  let failWrite = false;
  const published = { id: "article", bodyMarkdown: "", bodyHtml: "", coverImageUrl: "", ogImageUrl: "" };
  const db = {
    mediaAsset: { findUnique: async () => asset },
    article: {
      findMany: async () => { scans++; return [published]; },
      findFirst: async () => published,
    },
  };
  runInNewContext(js, {
    exports, Buffer, Response, process: { env: { GEOSUB_ARTICLE_IMAGE_DIR: root } },
    require: (id: string) => {
      if (id === "server-only") return {};
      if (id === "./articles") return { renderArticleMarkdown, publicArticleWhere: () => ({}) };
      if (id === "./content-safety") return { sanitizeArticleHtml };
      if (id === "./prisma") return { adminPrisma: db, prisma: db };
      if (id === "node:fs/promises") return {
        ...require(id),
        open: async (file: string, flags: string, mode: number) => {
          const handle = await require(id).open(file, flags, mode);
          if (failWrite) handle.writeFile = async () => { throw new Error("disk full"); };
          return handle;
        },
      };
      return require(id);
    },
  });
  const png = await sharp({ create: { width: 20, height: 2000, channels: 3, background: "white" } })
    .withMetadata({ orientation: 6 }).png().toBuffer();
  const prepare = (buf = png, type = "image/png", size = buf.length, alt = "menu") =>
    exports.prepareArticleImage(new Request("https://example.test", {
      method: "POST", body: new Uint8Array(buf),
      headers: { "content-type": type, "content-length": String(size), "x-image-alt": alt },
    }));
  for (const invalid of [
    () => prepare(png, "image/jpeg"), () => prepare(Buffer.from("invalid")),
    () => prepare(png, "image/png", 5 * 1024 * 1024 + 1), () => prepare(png, "image/svg+xml"),
    () => prepare(png, "image/png", png.length, ""), () => prepare(png, "image/png", 2),
  ]) await assert.rejects(invalid, exports.ImageInputError);

  const withoutLength = (body: Uint8Array<ArrayBuffer>) => exports.prepareArticleImage(
    new Request("https://example.test", { method: "POST", body,
      headers: { "content-type": "image/png; charset=binary", "x-image-alt": "image" } }),
  );
  await withoutLength(new Uint8Array(png));
  await assert.rejects(withoutLength(new Uint8Array(0)), exports.ImageInputError);
  await assert.rejects(withoutLength(new Uint8Array(5242881)), exports.ImageInputError);
  const result = await prepare();
  const metadata = await sharp(result.data).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 1920);
  assert.equal(metadata.exif, undefined);
  const file = result.asset.fileName;
  const read = (preview = false) => exports.articleImageResponse(file, preview);
  failWrite = true;
  await assert.rejects(exports.writeArticleImage(file, result.data), /disk full/);
  assert.equal(existsSync(join(root, file)), false);
  failWrite = false;
  await exports.writeArticleImage(file, result.data);
  await assert.rejects(exports.writeArticleImage(file, result.data), /EEXIST/);
  assert.equal(existsSync(join(root, file)), true);
  assert.equal((await read(true)).status, 404);
  asset = result.asset;
  assert.equal((await read(true)).status, 200);
  assert.equal((await read()).status, 404);
  published.bodyMarkdown = "仅提及 " + asset.publicUrl;
  assert.equal((await read()).status, 404);
  published.bodyMarkdown = "![插图](" + asset.publicUrl + ")";
  const image = await read();
  assert.equal(image.status, 200);
  assert.match(image.headers.get("cache-control")!, /no-store/);
  const coldScans = scans;
  assert.equal((await read()).status, 200);
  assert.equal(scans, coldScans);
  published.bodyHtml = "<p>legacy</p>";
  assert.equal((await read()).status, 404);
  published.coverImageUrl = asset.publicUrl;
  assert.equal((await read()).status, 200);
  await exports.discardArticleImage(file);
  assert.equal((await read(true)).status, 404);
});
