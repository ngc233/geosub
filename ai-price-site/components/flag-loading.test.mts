import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import test from "node:test";
import vm from "node:vm";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Exercise the installed config and real components with the same Node-only
// TSX adapter as the other rendering tests. No browser or DOM dependency.
function load(path: string, overrides: Record<string, unknown> = {}) {
  const file = resolve(import.meta.dirname, path);
  const require = createRequire(file);
  const exports: Record<string, unknown> = {};
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  vm.runInNewContext(outputText, {
    exports, __dirname: dirname(file), process, window: overrides.window,
    URL, location: new URL("https://example.test/"), Image: overrides.Image,
    require: Object.assign(
      (name: string) => overrides[name] ?? require(name),
      { resolve: require.resolve },
    ),
  });
  return exports;
}

test("both SVG folders and brand assets have the same one-year immutable cache", async () => {
  const config = load("../next.config.ts").default as typeof import("../next.config.ts").default;
  const rules = await config.headers!();
  for (const path of ["/flags/:path*", "/country-flags/:path*", "/brand-assets/:path*"]) {
    const rule = rules.find(item => item.source === path);
    assert.equal(rule?.headers.find(h => h.key === "Cache-Control")?.value, "public, max-age=31536000, immutable");
  }
});

type Props = { code: string; defer?: boolean };
type ImageProps = {
  src: string; loading: string; decoding: string; width: number; height: number; alt: string; "aria-hidden": string;
  onLoad(event: { currentTarget: { naturalWidth: number } }): void;
  onError(): void;
};
type Slot = { props: { children: { props: ImageProps; type: unknown } | string | null } };

// Preserve state across a rerender and discard it on remount. The module (and
// its loaded set) stays alive. React's real server renderer checks SSR below.
function client() {
  let state: unknown[] = [];
  let index = 0;
  let hydrating = false;
  const react = {
    useRef: () => ({ current: null }),
    useEffect: () => {},
    useSyncExternalStore: (_: unknown, read: () => boolean, server: () => boolean) => hydrating ? server() : read(),
    useState(initial: unknown) {
      const i = index++;
      if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial;
      return [state[i], (next: unknown) => { state[i] = next; }];
    },
  };
  const home = load("HomepageCountryFlag.tsx", { react, window: { Image: class {} } });
  const country = load("CountryIdentity.tsx", {
    react, "./HomepageCountryFlag": home, "../lib/use-deferred-visibility": load("../lib/use-deferred-visibility.ts", { react }),
  });
  return function render(kind: "home" | "country", props: Props, mode: "mount" | "hydrate" | "rerender" = "mount") {
    if (mode !== "rerender") state = [];
    index = 0;
    hydrating = mode === "hydrate";
    const Flag = (kind === "home" ? home : country).default as (props: Props) => Slot;
    const child = Flag(props).props.children;
    return typeof child === "string" || !child ? child : child.type === "noscript" ? null : child.props;
  };
}

for (const kind of ["home", "country"] as const) {
  test(`${kind}: only a decoded flag skips defer on remount, never on first hydration`, () => {
    const render = client();
    const deferred = { code: "TR", defer: true };
    assert.ok(!render(kind, deferred));
    const first = render(kind, { code: "tr" });
    assert.ok(first && typeof first !== "string");
    first.onLoad({ currentTarget: { naturalWidth: 0 } });
    assert.ok(!render(kind, deferred));
    first.onLoad({ currentTarget: { naturalWidth: 32 } });
    assert.ok(!render(kind, deferred, "hydrate"));
    assert.ok(!render(kind, deferred, "rerender"), "offscreen copy must stay deferred");
    assert.ok(!render(kind === "home" ? "country" : "home", deferred), "different SVG folder");
    assert.ok(!render(kind, { code: "JP", defer: true }));
    const warm = render(kind, deferred);
    assert.ok(warm && typeof warm !== "string");
    assert.equal(warm.src, kind === "home" ? "/flags/tr.svg" : "/country-flags/tr.svg");
    assert.deepEqual([warm.width, warm.height], kind === "home" ? [28, 20] : [32, 24]);
    assert.equal(warm.loading, "eager");
    assert.equal(warm.decoding, "sync");
    assert.equal(warm.alt, "");
    assert.equal(warm["aria-hidden"], "true");
    warm.onError();
    assert.equal(render(kind, deferred, "rerender") || null, kind === "home" ? null : "TR");
    assert.ok(!render(kind, deferred), "failed cache hit must be evicted");
  });
}

test("a reused map bubble also remembers its first country when switching back", () => {
  const render = client();
  const first = render("home", { code: "PH" });
  assert.ok(first && typeof first !== "string");
  first.onLoad({ currentTarget: { naturalWidth: 28 } });
  render("home", { code: "AU" }, "rerender");
  const back = render("home", { code: "PH" }, "rerender");
  assert.ok(back && typeof back !== "string");
  assert.equal(back.loading, "eager");
  assert.equal(back.decoding, "sync");
});

test("SSR never warms a later render and keeps the country no-script fallback", () => {
  const home = load("HomepageCountryFlag.tsx");
  const country = load("CountryIdentity.tsx", {
    "./HomepageCountryFlag": home, "../lib/use-deferred-visibility": load("../lib/use-deferred-visibility.ts"),
  });
  for (const component of [home, country]) {
    const Flag = component.default as ComponentType<Props>;
    const markup = (defer: boolean) => renderToStaticMarkup(createElement(Flag, { code: "TR", defer }));
    const cold = markup(true);
    assert.match(markup(false), /<img /);
    assert.equal(markup(true), cold);
    if (component === home) assert.doesNotMatch(cold, /<img /);
    else assert.match(cold, /<noscript><img /);
  }
});

test("share artwork matches page flag requests and rejects invalid country codes", async () => {
  class Artwork {
    src = "";
    crossOrigin: string | null = null;
    async decode() {}
  }
  const { loadCardArtwork } = load("draw-price-card.ts", {
    Image: Artwork,
    "../lib/public-pricing-model": {},
    "../lib/local-flag": load("../lib/local-flag.ts"),
    "../lib/product-brand-assets": { getApprovedLocalBrandAsset: () => null },
  }) as {
    loadCardArtwork: (card: { points: { code: string }[] }, slug: string, theme: string) =>
      Promise<{ logo: Artwork; flags: (Artwork | null)[] }>;
  };
  const card = { points: [{ code: "JP" }, { code: "bad" }] };
  const { logo, flags } = await loadCardArtwork(card, "chatgpt", "dark");
  assert.equal(logo.crossOrigin, "anonymous");
  assert.equal(flags[0]?.src, "/flags/jp.svg");
  assert.equal(flags[0]?.crossOrigin, null);
  assert.equal(flags[1], null);
});
