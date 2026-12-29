import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getFeaturedCurrencyPairs } from "./currency-pairs.ts";
import { getCmsGuideTranslationTarget, getLanguageSwitchHref } from "./language-switch-route.ts";
import { shouldHideFromPublicNavigation } from "./public-launch-routes.ts";
import { filterPublicNavigation } from "./public-navigation-filter.ts";
import { supportedSiteLocales } from "./site-locale.ts";

test("only dynamic zh/en guide details request translation data for the header", () => {
  for (const path of [
    "/zh", "/zh/guides", "/en/guides/category/news", "/zh/guides/tag/ai", "/en/guides/price-guide",
    "/zh/guides/claude-ban-ip", "/zh/guides/gift-card-guide", "/ja/guides/news",
  ]) {
    assert.equal(getCmsGuideTranslationTarget(path), null, path);
  }
  assert.deepEqual(getCmsGuideTranslationTarget("/zh/guides/news"), { slug: "news", locale: "en", href: "/en/guides/news" });
  assert.deepEqual(getCmsGuideTranslationTarget("/en/guides/news"), { slug: "news", locale: "zh", href: "/zh/guides/news" });
});

test("CMS switches require a published translation of this slug and ignore stale targets", () => {
  for (const slug of ["us-apple-account-registration-guide", "claude-opus-sonnet-5-6-free-pro-api-pricing"]) {
    const path = `/zh/guides/${slug}`;
    assert.equal(getLanguageSwitchHref(path, "en"), "/en/guides");
    assert.equal(getLanguageSwitchHref(path, "en", null), "/en/guides");
    assert.equal(getLanguageSwitchHref(path, "en", "/en/guides/other-guide"), "/en/guides");
    assert.equal(getLanguageSwitchHref(path, "zh"), path);
  }
  const zh = "/zh/guides/bilingual";
  const en = "/en/guides/bilingual";
  assert.equal(getLanguageSwitchHref(zh, "en", en), en);
  assert.equal(getLanguageSwitchHref(en, "zh", zh), zh);
  assert.equal(getLanguageSwitchHref(en, "zh", null), "/zh/guides");
  assert.equal(getLanguageSwitchHref(zh, "ja", en), "/ja/guides");
  assert.equal(getLanguageSwitchHref(`${zh}/?x=1#faq`, "en", en), `${en}/?x=1#faq`);
  assert.equal(getLanguageSwitchHref("/zh/guides/price-guide", "en"), "/en/guides/price-guide");
  assert.equal(getLanguageSwitchHref("/zh/guides/tag/ai", "en"), "/en/guides/tag/ai");
});

test("both legacy language menus mark only non-indexable locales nofollow", () => {
  const source = readFileSync(new URL("../components/Header.tsx", import.meta.url), "utf8");
  const links = [...source.matchAll(/<Link\s+key=\{language\.code\}([\s\S]*?)\n\s*>/g)];
  assert.equal(links.length, 2);
  for (const [, props] of links) {
    assert.match(props, /href=\{getLanguageSwitchHref\(pathname, language\.code/);
    assert.match(props, /rel=\{isSeoIndexableLocale\(language\.code\) \? undefined : "nofollow"\}/);
  }
});

test("the language switch keeps supported currency pairs and otherwise opens the localized converter", () => {
  const base = "/tools/currency-converter";
  assert.equal(getLanguageSwitchHref(`/zh${base}/usd-cny`, "en"), `/en${base}`);
  assert.equal(getLanguageSwitchHref(`/en${base}/usd-jpy`, "ja"), `/ja${base}/usd-jpy`);
  assert.equal(getLanguageSwitchHref(`/zh${base}/usd-twd?amount=1`, "zh-tw"), `/zh-tw${base}/usd-twd?amount=1`);
  assert.equal(getLanguageSwitchHref(`/zh${base}/usd-hkd/#examples`, "es"), `/es${base}`);
  assert.equal(getLanguageSwitchHref(`/en${base}`, "ko"), `/ko${base}`);
  for (const to of ["fr", "it", "ja"] as const) {
    assert.equal(getLanguageSwitchHref(`/zh${base}/usd-twd`, to), `/${to}${base}`);
    assert.equal(getLanguageSwitchHref(`/ko${base}/cny-krw`, to), `/${to}${base}`);
  }
  for (const from of supportedSiteLocales) {
    for (const { slug } of getFeaturedCurrencyPairs(from)) {
      for (const to of supportedSiteLocales) {
        const available = getFeaturedCurrencyPairs(to).some((pair) => pair.slug === slug);
        const path = `/${from}${base}/${slug}`;
        assert.equal(getLanguageSwitchHref(path, to), `/${to}${base}${available ? `/${slug}` : ""}`, `${path} -> ${to}`);
      }
    }
  }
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
