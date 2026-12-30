import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { getLanguageSwitchHref, isBilingualEvidencePath } from "./language-switch-route.ts";

for (const [component, ids] of Object.entries({
  PriceHistoryPage: ["snapshot.id"],
  PriceHistoryRadarClient: ["event.beforeId", "event.id"],
  CountryCanvasPricing: ["row.observationId"],
})) {
  test(`${component} marks only direct observation links nofollow and preserves their destinations`, () => {
    const file = `${component}.tsx`;
    const source = readFileSync(new URL(`../components/${file}`, import.meta.url), "utf8");
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    const evidence: string[] = [];
    function visit(node: ts.Node) {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && ["Link", "a"].includes(node.tagName.getText(tree))) {
        const attr = (name: string) => node.attributes.properties
          .find((prop): prop is ts.JsxAttribute => ts.isJsxAttribute(prop) && prop.name.getText(tree) === name)
          ?.initializer?.getText(tree);
        const href = attr("href") ?? "";
        if (href.includes("/price-records/")) {
          assert.equal(attr("rel"), '"nofollow"', href);
          evidence.push(href);
        } else {
          assert.doesNotMatch(attr("rel") ?? "", /\bnofollow\b/, href);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
    assert.deepEqual(evidence, ids.map(id => '{`/${locale}/price-records/${' + id + '}`}'));
  });
}

test("evidence, game, and contact routes stay in place across primary unified locales and fall back cleanly on unexpanded locales", () => {
  for (const path of ["/zh/countries", "/zh/countries/india", "/zh/price-history/chatgpt", "/zh/price-records/10000000-0000-4000-8000-000000000001"]) {
    assert.equal(isBilingualEvidencePath(path), true);
    assert.equal(getLanguageSwitchHref(path, "en"), path.replace("/zh/", "/en/"));
    assert.equal(getLanguageSwitchHref(path, "ja"), path.replace("/zh/", "/ja/"));
    assert.equal(getLanguageSwitchHref(path, "zh-tw"), path.replace("/zh/", "/zh-tw/"));
    assert.equal(getLanguageSwitchHref(path, "ko"), path.replace("/zh/", "/ko/"));
    assert.equal(getLanguageSwitchHref(path, "es"), path.replace("/zh/", "/es/"));
    assert.equal(getLanguageSwitchHref(path, "fr"), "/fr");
  }
  assert.equal(getLanguageSwitchHref("/zh/games/gta-6", "en"), "/en/games/gta-6");
  assert.equal(getLanguageSwitchHref("/zh/games/gta-6", "ja"), "/ja/games/gta-6");
  assert.equal(getLanguageSwitchHref("/zh/games/gta-6", "fr"), "/fr");
  assert.equal(isBilingualEvidencePath("/zh/countries-other"), false);
});
