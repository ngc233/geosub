import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import ts from "typescript";
import * as assets from "../lib/product-brand-assets.ts";

const require = createRequire(import.meta.url);
const code = ts.transpileModule(readFileSync(new URL("./BrandIcon.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;

// Drive the real image error callback and retain its state for the next render.
function mount() {
  let failed = false;
  const imports: Record<string, unknown> = {
    react: { useState: () => [failed, (value: boolean) => { failed = value; }] },
    "../lib/use-deferred-visibility": { useDeferredVisibility: () => ({ visible: true }) },
    "../lib/product-brand-assets": assets,
  };
  const exports = {} as { default: typeof import("./BrandIcon").default };
  vm.runInNewContext(code, { exports, require: (id: string) => imports[id] ?? require(id) });
  return exports.default;
}

for (const appearance of ["public", "admin"] as const) {
  for (const decorative of [true, false]) {
    for (const image of [false, true]) {
      test(`BrandIcon ${appearance} decorative=${decorative} ${image ? "image error" : "missing asset"}`, () => {
        const icon = mount();
        const product = image ? { slug: "x-premium", name: "X Premium" } : { slug: "e2e-atlas", name: "E2E Atlas" };
        const render = () => icon({ product, appearance, decorative });
        if (image) {
          const initial = render();
          assert.match(renderToStaticMarkup(initial), /data-brand-source="approved-local"/);
          const img = initial.props.children as ReactElement<{ onError(): void; alt: string }>;
          assert.equal(img.props.alt, decorative ? "" : "X Premium logo");
          img.props.onError();
        }
        const html = renderToStaticMarkup(render());
        const outer = html.slice(0, html.indexOf(">"));
        assert.match(outer, /data-brand-source="neutral"/);
        assert.ok(outer.includes(`title="${product.name}"`));
        assert.equal(outer.includes('aria-hidden="true"'), decorative);
        assert.match(html, /<span aria-hidden="true" class="font-black tracking-normal /);
        const text = appearance === "admin" && decorative ? "" : image ? "XP" : "EA";
        assert.ok(html.endsWith(`>${text}</span></span>`));
        if (appearance === "admin") {
          assert.match(outer, /border-admin-border bg-admin-surface-subtle text-admin-text-secondary/);
          assert.match(html, /tracking-normal text-admin-text-secondary/);
        }
      });
    }
  }
}

test("an approved image with a standard fallback still prefers the SVG", () => {
  const icon = mount();
  const props = { product: { slug: "spotify", name: "Spotify" }, decorative: true };
  const img = icon(props).props.children as ReactElement<{ onError(): void }>;
  img.props.onError();
  const html = renderToStaticMarkup(icon(props));
  assert.match(html, /data-brand-source="simple-icons"/);
  assert.match(html, /<svg [^>]*aria-hidden="true"/);
});
