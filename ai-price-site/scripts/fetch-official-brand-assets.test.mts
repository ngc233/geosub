import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  rmSync, statSync, utimesSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test, type TestContext } from "node:test";

const app = resolve(import.meta.dirname, "..");
const script = "fetch-official-brand-assets.cjs";
const original = readFileSync(join(app, "data/product-brand-assets.json"), "utf8");

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "geosub-brand-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = join(root, "data/product-brand-assets.json");
  const entry = join(root, "scripts", script);
  const mock = join(root, "apple.cjs");
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, "data"));
  copyFileSync(join(app, "scripts", script), entry);
  const data = JSON.parse(original);
  const image = join(app, "public", data.products.chatgpt.path);
  writeFileSync(mock, `
    const bytes = require("node:fs").readFileSync(process.env.TEST_IMAGE);
    const result = JSON.parse(process.env.TEST_LOOKUP);
    global.fetch = async (input) => {
      const url = new URL(input);
      if (url.origin === "https://itunes.apple.com" && url.pathname === "/lookup") {
        return Response.json({ results: [result] });
      }
      if (url.href !== result.artworkUrl512) throw new Error("Unexpected request");
      return new Response(bytes, { headers: { "Content-Type": "image/jpeg" } });
    };
  `);
  function run(slug: string, overrides: Record<string, unknown> = {}) {
    const copilot = slug === "microsoft-copilot";
    const result = {
      trackId: copilot ? 541164041 : 6448311069,
      trackName: copilot ? "Microsoft Copilot" : "ChatGPT",
      sellerName: data.products[slug]?.sellerName,
      artworkUrl512: "https://is1-ssl.mzstatic.com/image/test.jpg",
      ...overrides,
    };
    writeFileSync(manifest, JSON.stringify(data));
    return spawnSync(process.execPath, ["--require", mock, entry, slug], {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        NODE_PATH: join(app, "node_modules"),
        TEST_IMAGE: image,
        TEST_LOOKUP: JSON.stringify(result),
      },
    });
  }
  return { root, manifest, data, run, image };
}

test("single-product refresh retains other registrations and skips identical files", (t) => {
  const { root, manifest, data, run, image } = fixture(t);
  const dir = join(root, "public/brand-assets");
  mkdirSync(join(dir, "thumbs"), { recursive: true });
  const local = join(dir, "chatgpt.jpg");
  const thumb = join(dir, "thumbs/chatgpt.webp");
  copyFileSync(image, local);
  copyFileSync(join(app, "public/brand-assets/thumbs/chatgpt.webp"), thumb);
  for (const file of [local, thumb]) utimesSync(file, 1000, 1000);
  const result = run("chatgpt");
  assert.equal(result.status, 0, result.stderr);
  const updated = JSON.parse(readFileSync(manifest, "utf8")).products;
  assert.ok(Object.keys(updated).length >= 73);
  assert.deepEqual(Object.keys(updated), Object.keys(data.products));
  assert.equal(updated.chatgpt.sourceUrl, "https://is1-ssl.mzstatic.com/image/test.jpg");
  for (const slug of Object.keys(data.products)) {
    if (slug !== "chatgpt") assert.deepEqual(updated[slug], data.products[slug]);
  }
  for (const file of [local, thumb]) assert.equal(statSync(file).mtimeMs, 1000000);
  rmSync(thumb);
  const repair = run("chatgpt");
  assert.equal(repair.status, 0, repair.stderr);
  assert.equal(readFileSync(thumb).toString("ascii", 8, 12), "WEBP");
  assert.equal(statSync(local).mtimeMs, 1000000);
});

test("Copilot migrates only from the registered predecessor without changing Microsoft 365", (t) => {
  const { data, run, manifest } = fixture(t);
  data.products["microsoft-copilot"].appStoreId = "6472538445";
  const result = run("microsoft-copilot");
  assert.equal(result.status, 0, result.stderr);
  const updated = JSON.parse(readFileSync(manifest, "utf8")).products;
  assert.equal(updated["microsoft-copilot"].appStoreId, "541164041");
  assert.deepEqual(updated["microsoft-365"], data.products["microsoft-365"]);
});

const invalid: [string, string, string | null, Record<string, unknown>, RegExp][] = [
  ["unapproved ID", "chatgpt", "1", {}, /registered ID changed/],
  ["unlisted predecessor", "microsoft-copilot", "1", {}, /registered ID changed/],
  ["developer", "microsoft-copilot", "6472538445", { sellerName: "Other" }, /developer changed/],
  ["name", "microsoft-copilot", "6472538445", { trackName: "Another Copilot" }, /expected product name/],
  ["artwork host", "chatgpt", null, { artworkUrl512: "https://a.mzstatic.com.invalid/icon" }, /unexpected artwork origin/],
  ["insecure artwork", "chatgpt", null, { artworkUrl512: "http://a.mzstatic.com/icon" }, /unexpected artwork origin/],
  ["unknown slug", "not-registered", null, {}, /Unknown product/],
];
for (const [label, slug, priorId, changes, error] of invalid) {
  test("refresh rejects " + label + " before writing assets or manifest", (t) => {
    const { root, data, run, manifest } = fixture(t);
    if (priorId) data.products[slug].appStoreId = priorId;
    const result = run(slug, changes);
    assert.equal(result.status, 1);
    assert.match(result.stderr, error);
    assert.equal(readFileSync(manifest, "utf8"), JSON.stringify(data));
    assert.equal(existsSync(join(root, "public")), false);
  });
}
