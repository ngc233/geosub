import assert from "node:assert/strict";
import test from "node:test";
import { getLanguageSwitchHref } from "./language-switch-route.ts";
import { shouldHideFromPublicNavigation } from "./public-launch-routes.ts";
import { filterPublicNavigation } from "./public-navigation-filter.ts";
import { supportedSiteLocales } from "./site-locale.ts";

test("the language switch keeps supported currency pairs and otherwise opens the localized converter", () => {
  const base = "/tools/currency-converter";
  assert.equal(getLanguageSwitchHref(`/zh${base}/usd-cny`, "en"), `/en${base}`);
  assert.equal(getLanguageSwitchHref(`/en${base}/usd-jpy`, "ja"), `/ja${base}/usd-jpy`);
  assert.equal(getLanguageSwitchHref(`/zh${base}/usd-twd?amount=1`, "zh-tw"), `/zh-tw${base}/usd-twd?amount=1`);
  assert.equal(getLanguageSwitchHref(`/zh${base}/usd-hkd/#examples`, "es"), `/es${base}`);
  assert.equal(getLanguageSwitchHref(`/en${base}`, "ko"), `/ko${base}`);
});

test("software list, overview and plan preserve zh/en links and fall back to every other locale's home", () => {
  for (const from of ["zh", "en"]) {
    for (const to of supportedSiteLocales) {
      const available = to === "zh" || to === "en";
      for (const path of [
        "/software-pricing",
        "/software-pricing/",
        "/software-pricing?currency=HKD",
        "/software-pricing/shadowrocket",
        "/software-pricing/shadowrocket/shadowrocket-one-time#purchase-table",
        "/software-pricing/goodnotes/pro",
      ]) {
        const href = `/${from}${path}`;
        assert.equal(getLanguageSwitchHref(href, to), available ? `/${to}${path}` : `/${to}`);
        assert.equal(shouldHideFromPublicNavigation(path, to), !available);
        assert.equal(shouldHideFromPublicNavigation(href, to), !available);
      }
    }
  }
  assert.equal(getLanguageSwitchHref("/software-pricing", "es"), "/es");
  assert.equal(getLanguageSwitchHref("/en/software-pricing-extra", "ja"), "/ja/software-pricing-extra");
  assert.equal(getLanguageSwitchHref("/zh/ai-pricing/claude/pro", "ko"), "/ko/ai-pricing/claude/pro");
});

test("header and footer navigation exclude unsupported software groups, child links and active matches before serialization", () => {
  const app = { name: "Shadowrocket", href: "/en/software-pricing/shadowrocket" };
  const ai = { name: "AI", href: "/ai-pricing" };
  const group = { ...ai, match: ["/ai-pricing", "/software-pricing"], children: [ai, app] };
  const items = [group, { name: "Software", href: "/software-pricing/" }];
  for (const locale of supportedSiteLocales) {
    const filtered = filterPublicNavigation({ [locale]: items })[locale];
    if (locale === "zh" || locale === "en") {
      assert.equal(filtered?.length, 2);
      assert.deepEqual(filtered[0], group);
    } else {
      assert.deepEqual(filtered, [{ ...ai, match: ["/ai-pricing"], children: [ai] }]);
    }
  }
  assert.equal(group.children.length, 2);
});
