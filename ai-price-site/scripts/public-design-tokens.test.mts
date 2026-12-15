import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { STYLE_FILES, FROZEN_EXEMPTIONS, RUNTIME_VARIABLES, renderTokens, inspectStyles, inspectContrastPolicy, checkContrastUse } from "./public-design-tokens.cjs";
import tokens from "../design/design-tokens.json" with { type: "json" };
import compatibility from "../design/public-theme-compatibility.json" with { type: "json" };

const generated = { filename: "public-tokens.css", css: renderTokens(tokens, compatibility) };
const inspect = (css: string, filename = "public-motion.css") => inspectStyles([generated, { filename, css }]);

test("the shipped foundation, country, product-country and auxiliary stylesheets pass the same CLI gate in npm test", () => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./public-design-tokens.cjs", import.meta.url)), "--check"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
});

test("hover transform and shadow cancellation are rejected, including split files", () => {
  assert.ok(inspect('.gs-public-unified .card:hover { transform:translateY(-2px); } .gs-public-unified .card:hover { transform:none; }').some((issue: string) => issue.includes("resets a hover")));
  assert.ok(inspect('.gs-public-unified .card:hover { box-shadow:var(--gs-shadow-card-hover); } .gs-public-unified .card:hover { box-shadow:none; }').some((issue: string) => issue.includes("resets a hover")));
  const issues = inspectStyles([
    { filename: "public-components.css", css: ".gs-public-unified .card:hover { transform:translateY(-2px); }" },
    { filename: "public-motion.css", css: ".gs-public-unified .card { transform:none; }" },
  ]);
  assert.ok(issues.some((issue: string) => issue.includes("resets a hover")));
});

test("grouped hover selectors and a variable resolving to none cannot hide cancellation", () => {
  const issues = inspect('.gs-public-unified { --gs-no-shadow:none; } .gs-public-unified :is(.card,.tile):hover { box-shadow:var(--gs-no-shadow); }');
  assert.ok(issues.some((issue: string) => issue.includes("resets a hover")));
});

test("reduced-motion reset is allowed only when every media alternative requires reduce", () => {
  const rule = '.gs-public-unified .card:hover { transform:none; }';
  assert.deepEqual(inspect(`@media (prefers-reduced-motion:reduce) { ${rule} }`), []);
  assert.ok(inspect(`@media (prefers-reduced-motion:reduce), (min-width:800px) { ${rule} }`).length);
  assert.ok(inspect(`@media not (prefers-reduced-motion:reduce) { ${rule} }`).length);
});

test("normal hover feedback and token-based declarations pass", () => {
  assert.deepEqual(inspect('.gs-public-unified .card:hover { transform:translateY(-2px); box-shadow:var(--gs-shadow-card-hover); color:var(--gs-text); font-size:var(--gs-body-size); }'), []);
});

test("literal colors, font sizes and un-tokenized shadows fail independently", () => {
  for (const declaration of ["color:#fff", "background:rgb(1 2 3)", "color:oklch(50% 0.2 20)", "color:rebeccapurple", "border:1px solid red", "font-size:14px", "font-size:calc(1rem + 2px)", "box-shadow:0 2px 4px currentColor"]) {
    assert.ok(inspect(`.gs-public-unified .card { ${declaration}; }`).length, declaration);
  }
});

test("token definitions stay scoped; component declarations cannot smuggle a palette", () => {
  assert.deepEqual(inspect('.gs-public-unified { --gs-page:#fff; --gs-body-size:16px; }', "public-tokens.css"), []);
  assert.ok(inspect('.gs-public-unified { --custom:#fff; }', "public-components.css").length);
  assert.ok(inspect('body { color:var(--gs-text); }').length);
  assert.ok(inspect('.gs-public-unified .card { transition:color 120ms; }', "public-components.css").length);
});

test("CLI checks four foundation files plus country/product-country/auxiliary CSS, fails on constructed cancellation and succeeds after repair", () => {
  assert.deepEqual([...STYLE_FILES], ["public-tokens.css", "public-base.css", "public-components.css", "public-motion.css", "public-country.css", "public-country-index.css", "public-product-country.css", "public-listing.css", "public-auxiliary-article.css", "public-auxiliary-contact.css", "../public/styles/v7-auxiliary-tools.css", "public-auxiliary-evidence.css", "../public/styles/v7-auxiliary-states.css", "en/public-english.css", "public-ip-check.css", "public-ai-plan-radar.css", "zh/games/games.css", "public-quota-reset.css"]);
  assert.deepEqual([...FROZEN_EXEMPTIONS], ["app/globals.css", "app/zh/games/[slug]/game.css", "components/ManagedContent.module.css", "components/PriceEvidencePages.module.css"]);
  const root = mkdtempSync(join(tmpdir(), "geosub-u1-css-"));
  try {
    mkdirSync(join(root, "app/en"), { recursive:true }); mkdirSync(join(root, "design")); mkdirSync(join(root, "public/styles"), { recursive:true });
    mkdirSync(join(root, "app/zh/games"), { recursive: true });
    for (const file of FROZEN_EXEMPTIONS) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), "body { color: red; }");
    }
    writeFileSync(join(root, "design/design-tokens.json"), JSON.stringify(tokens));
    writeFileSync(join(root, "design/public-theme-compatibility.json"), JSON.stringify(compatibility));
    writeFileSync(join(root, "app/public-tokens.css"), renderTokens(tokens, compatibility));
    for (const filename of STYLE_FILES.slice(1)) writeFileSync(join(root, "app", filename), ".gs-public-unified .card { color:var(--gs-text); }\n");
    const motion = join(root, "app/public-motion.css");
    const execute = () => spawnSync(process.execPath, [fileURLToPath(new URL("./public-design-tokens.cjs", import.meta.url)), "--check", "--root", root], { encoding: "utf8" });
    writeFileSync(motion, ".gs-public-unified .card:hover { transform:translateY(-2px); }\n.gs-public-unified .card:hover { transform:none; }");
    const failed = execute();
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /resets a hover effect/);
    writeFileSync(motion, ".gs-public-unified .card:hover { transform:translateY(-2px); box-shadow:var(--gs-shadow-card-hover); }");
    const passed = execute();
    assert.equal(passed.status, 0, passed.stderr);
    // Run the real CLI against the route stylesheet: registering its filename
    // must enforce every existing gate, not just the most common color rule.
    const productCountry = join(root, "app/public-product-country.css");
    const invalidProductCountryRules = [
      ['body { color:var(--gs-text); }', /Selector escapes/],
      ['.gs-public-unified .pilot { color:#fff; }', /Literal color/],
      ['.gs-public-unified .pilot { font-size:14px; }', /Literal font-size/],
      ['.gs-public-unified .pilot { box-shadow:none; }', /box-shadow must use a variable/],
      ['.gs-public-unified .pilot { transition:color 120ms; }', /Motion belongs/],
      ['.gs-public-unified .pilot { animation:enter 120ms; }', /Motion belongs/],
      ['.gs-public-unified .pilot { transform:scale(1.1); }', /Transforms belong/],
      ['@keyframes enter { from { opacity:0; } to { opacity:1; } }', /Keyframes belong/],
    ] as const;
    for (const [css, expected] of invalidProductCountryRules) {
      writeFileSync(productCountry, css);
      const rejected = execute();
      assert.equal(rejected.status, 1, `Product-country stylesheet must reject ${css}`);
      assert.match(rejected.stderr, expected);
    }
    writeFileSync(productCountry, '.gs-public-unified .pilot { color:var(--gs-text); font-size:var(--gs-body-size); box-shadow:var(--gs-shadow-card); }');
    const repairedProductCountry = execute();
    assert.equal(repairedProductCountry.status, 0, repairedProductCountry.stderr);
    for (const folder of ["app", "components", "public"]) {
      const unknown = folder + "/nested/deep/a/b/c/d/e/f/extra.module.css";
      mkdirSync(dirname(join(root, unknown)), { recursive: true });
      writeFileSync(join(root, unknown), ".gs-public-unified { display:grid; }");
      const rejected = execute();
      assert.equal(rejected.status, 1);
      assert.ok(rejected.stderr.includes(unknown), rejected.stderr);
      rmSync(join(root, unknown));
    }
    assert.equal(execute().status, 0);
    // There are deliberately no PublicControls/StyleReview/Codex component files.
    assert.match(passed.stdout, /four foundation stylesheets/);
    const country = join(root, "app/public-country.css");
    for (const declaration of ["color:#fff", "font-size:14px", "box-shadow:none", "transition:color 120ms", "transform:scale(1.1)"]) {
      writeFileSync(country, `.gs-public-unified .gs-country-page { ${declaration}; }`);
      assert.equal(execute().status, 1, `Country stylesheet must reject ${declaration}`);
    }
    writeFileSync(country, ".gs-public-unified .gs-country-page { color:var(--gs-text); }");
    assert.equal(execute().status, 0);
    for (const file of ["app/public-country-index.css", "app/public-listing.css", "app/public-auxiliary-article.css", "app/public-auxiliary-contact.css", "public/styles/v7-auxiliary-tools.css", "app/public-auxiliary-evidence.css", "public/styles/v7-auxiliary-states.css"]) {
    const auxiliary = join(root, file);
    for (const declaration of ["color:#fff", "font-size:14px", "box-shadow:none", "transition:color 120ms", "transform:scale(1.1)"]) {
      writeFileSync(auxiliary, `.gs-public-unified .gs-converter { ${declaration}; }`);
      assert.equal(execute().status, 1, `Auxiliary stylesheet must reject ${declaration}`);
    }
    writeFileSync(auxiliary, ".gs-public-unified .gs-converter { color:var(--gs-text); }");
    assert.equal(execute().status, 0);
    }

  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("transforms cannot escape the single motion file", () => {
  for (const declaration of ["transform:translateY(-2px)", "translate:0 4px", "scale:.98", "rotate:180deg", "animation-name:enter", "transition:opacity 120ms"]) {
    assert.ok(inspect(`.gs-public-unified .item { ${declaration}; }`, "public-components.css").length, declaration);
    assert.deepEqual(inspect(`.gs-public-unified .item { ${declaration}; }`), []);
  }
});

test("ink verdicts require a matching dark surface in the same stylesheet", () => {
  const hero = '.gs-public-unified .hero[data-gs-ui="verdict"]';
  const ink = `${hero} { background:var(--gs-text); color:var(--gs-on-primary); }`;
  const dark = (rule: string) => `@media (prefers-color-scheme: dark) { ${rule} }`;
  const surface = `${hero} { background-color:var(--gs-surface); }`;
  assert.deepEqual(inspect(ink + dark(surface)), []);
  assert.deepEqual(inspect(ink + dark(`${hero} { background:var(--gs-page); }`)), []);
  for (const override of ["", surface, dark(surface.replace(".hero", ".other")), dark(surface.replace("--gs-surface", "--gs-subtle"))]) {
    assert.ok(inspect(ink + override).some((issue: string) => issue.includes("matching dark surface")), override);
  }
  assert.ok(inspectStyles([generated, { filename: "public-a.css", css: ink }, { filename: "public-b.css", css: dark(surface) }])
    .some((issue: string) => issue.includes("matching dark surface")));
  for (const target of [hero + " .panel", hero + ">.panel", '.gs-public-unified :not([data-gs-ui="verdict"])']) {
    assert.ok(inspect(`${target} { background:var(--gs-text); }` + dark(surface)).some((issue: string) => issue.includes("Main text background")));
  }
});

test("ink backgrounds fail for cards and aliases but pass for buttons and tags", () => {
  for (const target of [".card", "section", '.card, button', '[data-gs-ui="button"], .panel', '[data-gs-ui="button"] .panel', ':not([data-gs-ui="button"])', ':is([data-gs-ui="button"], .panel)']) {
    assert.ok(inspect(`.gs-public-unified { --alias:var(--gs-text); } .gs-public-unified ${target} { background:var(--alias); }`).some((issue: string) => issue.includes("Main text background")), target);
  }
  for (const target of ['button', '[data-gs-ui="button"]', '[data-gs-ui="tag"]', ':is([data-gs-ui="button"], [data-gs-ui="tag"])']) {
    assert.deepEqual(inspect(`.gs-public-unified ${target} { background:var(--gs-text); }`), []);
  }
});

test("contrast rulings fail closed for text, standalone graphs and unsupported exemptions", async () => {
  const { checkContrastUse, CONTRAST_ALLOWLIST } = await import("./public-design-tokens.cjs");
  const palette = Object.fromEntries(Object.entries(tokens.colors).map(([k, v]) => [k.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`), v]));
  const check = (category: string, foreground: string, background: string, role = "", support = "") => checkContrastUse(palette, { category, foreground, background, role, support });
  assert.equal(check("text", "low", "subtle", "pulse-ring", "visible-text").pass, false);
  assert.equal(check("text", "low", "surface").pass, true);
  assert.equal(check("graphic-only", "bar-low", "surface").pass, true);
  for (const background of ["page", "subtle"]) assert.equal(check("graphic-only", "bar-low", background).pass, false);
  for (const background of ["page", "surface", "subtle"]) {
    assert.equal(check("graphic-only", "graphic", background).pass, false);
    assert.equal(check("redundant", "graphic", background, "nav-underline", "aria-current").pass, true);
    assert.equal(check("redundant", "graphic", background, "nav-underline").pass, false);
    assert.equal(check("redundant", "graphic", background, "map-minimum", "visible-text").pass, false);
  }
  for (const [role, entry] of Object.entries(CONTRAST_ALLOWLIST) as Array<[string, {tokens: string[]; support: string[]; reason: string}]>) {
    const result = check("redundant", entry.tokens[0], "page", role, entry.support[0]);
    assert.equal(result.pass, true); assert.ok(result.reason.length > 20);
    assert.equal(check("redundant", entry.tokens[0], "page", role, "unrelated-label").pass, false);
  }
});

 test("standalone graphic tokens require the approved panel and still enforce 3:1", async () => {
  const { checkContrastUse } = await import("./public-design-tokens.cjs");
  const light = Object.fromEntries(Object.entries(tokens.colors).map(([k,v]) => [k.replace(/[A-Z]/g,c=>`-${c.toLowerCase()}`),v]));
  for (const palette of [light, { ...light, ...compatibility.dark }]) {
    for (const foreground of ["bar-low", "low", "bar-high", "baseline"]) {
      const check = (background: string) => checkContrastUse(palette,{ category:"graphic-only",foreground,background });
      assert.equal(check("surface").pass,true,foreground);
      for (const background of ["page","subtle","accent-soft"]) assert.equal(check(background).pass,false);
      assert.equal(checkContrastUse({...palette,[foreground]:palette.surface},{category:"graphic-only",foreground,background:"surface"}).pass,false);
    }
  }
});

test("the inline tool numeral font is byte-identical to the approved asset and keeps swap", () => {
  const css = readFileSync(new URL("../public/styles/v7-auxiliary-tools.css", import.meta.url), "utf8");
  const encoded = css.match(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/)?.[1];
  assert.ok(encoded);
  assert.deepEqual(Buffer.from(encoded, "base64"), readFileSync(new URL("../assets/fonts/web/geosub-price-numerals-700.woff2", import.meta.url)));
  assert.match(css, /font-display:\s*swap/);
});

test("Canvas requires the exact leading class in every grouped selector", () => {
  for (const suffix of ["", ".gs-radar", " .card", ":is(.a,.b)", "[hidden]", ">a", "+a", "~a"]) {
    assert.deepEqual(inspect(".gs-public-unified" + suffix + " { display:block }"), []);
  }
  for (const root of [".gs-public-unified-fake", ".gs-public-unified2", "body .gs-public-unified"]) {
    assert.ok(inspect(".gs-public-unified, " + root + " { display:block }").some((s: string) => s.includes("Selector escapes")));
  }
});

test("only documented runtime values, declared locals and generated tokens resolve", () => {
  const spec = readFileSync(new URL("../../docs/DESIGN_SYSTEM.md", import.meta.url), "utf8").split("### 5.2")[1];
  const names = spec.split("\n").filter(line => line.startsWith("| ")).join(" ").match(/--gs-[\w-]+/g) ?? [];
  assert.equal(names.length, 21);
  assert.deepEqual([...RUNTIME_VARIABLES].sort(), names.sort());
  for (const name of names) assert.deepEqual(inspect(".gs-public-unified { width:var(" + name + ") }"), []);
  assert.deepEqual(inspect(".gs-public-unified { padding:var(--gs-local); --gs-local:var(--gs-space-8) }"), []);
  for (const name of ["--gs-nonexistent", "--gs-radius-md", "--gs-jelly-unknown", "--gs-product-table-height"]) {
    const css = ".gs-public-unified { width:calc(var(--gs-count, var( " + name + ", auto)) * 1px) }";
    assert.ok(inspect(css).some((s: string) => s.includes(name)));
  }
  assert.ok(inspect(".gs-public-unified { color:var(--gs-text, #abc) }").some((s: string) => s.includes("Literal color")));
});

test("IP text is restricted to page and surface and a verdict bar requires its risk label", () => {
  const light = Object.fromEntries(Object.entries(tokens.colors).map(([k,v]) => [k.replace(/[A-Z]/g, c => "-" + c.toLowerCase()), v]));
  assert.deepEqual(inspectContrastPolicy(tokens, compatibility), []);
  for (const palette of [light, { ...light, ...compatibility.dark }]) {
    for (const foreground of ["info", "warn", "low"]) {
      for (const background of ["page", "surface", "subtle"]) {
        assert.equal(checkContrastUse(palette, { category: "text", foreground, background }).pass, background !== "subtle");
      }
    }
    for (const foreground of ["bar-low", "bar-info", "bar-warn", "bar-high"]) {
      const bar = { foreground, background: "page", category: "redundant", role: "ip-verdict-rule" };
      assert.equal(checkContrastUse(palette, { ...bar, support: "visible-text" }).pass, true);
      assert.equal(checkContrastUse(palette, bar).pass, false);
      assert.equal(checkContrastUse(palette, { ...bar, support: "visible-text", background: "subtle" }).pass, false);
    }
  }
  const broken = { ...compatibility, dark: { ...compatibility.dark, warn: compatibility.dark.page } };
  assert.ok(inspectContrastPolicy(tokens, broken).some((s: string) => s.includes("dark text warn/page")));
});

test("IP promotion backgrounds and direct status text pairs cannot regress", () => {
  const promo = ".gs-public-unified .gs-ip-partner-card [data-gs-ui=button]";
  for (const token of ["accent", "graphic"]) {
    assert.ok(inspect(promo + " { background:var(--gs-" + token + ") }").some((s: string) => s.includes("solid brand")));
  }
  for (const token of ["warn", "low", "info"]) {
    const text = ".gs-public-unified .status { color:var(--gs-" + token + "); background-color:var(--gs-subtle) }";
    assert.ok(inspect(text).some((s: string) => s.includes("subtle background")));
  }
  const ip = readFileSync(new URL("../app/public-ip-check.css", import.meta.url), "utf8");
  assert.match(ip, /\.gs-ip-pricing-banner\s*\{[^}]*background:\s*var\(--gs-(?:surface|page)\)/);
  assert.match(ip, /\.gs-ip-verdict\s*\{[^}]*background:\s*var\(--gs-page\)/);
  assert.match(ip, /\.gs-ip-verdict::before\s*\{[^}]*width:\s*var\(--gs-rule\)/);
});
