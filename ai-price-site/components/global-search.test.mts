import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  getProductSearchAliases,
  getSearchPricingLocale,
  normalizeSearchText,
  scoreSearchText,
} from "../lib/public-search.ts";

import { matchChromeSearchCatalog } from "../lib/public-chrome-search.ts";
import { getPricingDetailPath } from "../lib/pricing-routes.ts";

const root = new URL("../", import.meta.url);

async function source(path: string) {
  return readFile(new URL(path, root), "utf8");
}

test("public search matches compact names, aliases and non-Latin queries", () => {
  assert.equal(normalizeSearchText("ChatGPT Plus"), "chatgptplus");
  assert.equal(normalizeSearchText("Währungsrechner"), "wahrungsrechner");
  assert.ok(scoreSearchText("chatgptplus", ["ChatGPT Plus"]) >= 95);
  assert.ok(scoreSearchText("奈飞", ["Netflix", "奈飞", "网飞"]) >= 95);
  assert.equal(scoreSearchText("x", ["ChatGPT"]), 0);
  assert.ok(getProductSearchAliases("hbo-max").includes("hbomax"));
});

test("standard and Chrome searches match software brands and Office aliases", () => {
  const products = [
    { slug: "microsoft-365", name: "Microsoft 365" },
    { slug: "canva", name: "Canva" },
    { slug: "notion", name: "Notion" },
  ];
  const entries = products.map(({ slug, name }) => ({
    id: slug,
    kind: "product" as const,
    title: name,
    subtitle: "",
    href: getPricingDetailPath("zh", "software", slug),
    minimumUsd: 1,
    logoSlug: slug,
    terms: [name, slug, ...getProductSearchAliases(slug)],
  }));
  const lookupCases = {
    "microsoft-365": ["office", "office 365", "ms office", "ms 365", "word", "excel", "powerpoint", "微软 365"],
    canva: ["canva", "可画"],
    notion: ["notion", "notion 笔记"],
  };

  for (const [slug, queries] of Object.entries(lookupCases)) {
    for (const query of queries) {
      const standardHits = entries.filter((entry) => scoreSearchText(query, entry.terms) === 120);
      assert.ok(standardHits.some((entry) => entry.logoSlug === slug), query);
      assert.equal(matchChromeSearchCatalog(entries, query)[0]?.href, `/zh/software-pricing/${slug}`);
    }
  }
});

test("Office prefixes and mixed queries return only the matching brand and its relevant plans", () => {
  function product(slug: string, title: string, tiers: string[]) {
    const aliases = getProductSearchAliases(slug);
    return {
      id: slug, kind: "product" as const, title, subtitle: "最低 · 埃及", href: `/${slug}`,
      minimumUsd: 2, logoSlug: slug, terms: [...aliases, title, slug, ...tiers], aliasCount: aliases.length,
    };
  }
  function plan(parent: ReturnType<typeof product>, slug: string, label: string, extra = "") {
    const title = `${parent.title} ${label}`;
    return {
      ...parent, kind: "plan" as const, id: `${parent.id}-${slug}`, title, href: `${parent.href}/${slug}`,
      terms: [title, slug, extra, ...getProductSearchAliases(parent.id)],
    };
  }
  const office = product("microsoft-365", "Microsoft 365", ["Basic", "基础版", "Personal", "个人版", "Family", "家庭版"]);
  const apple = product("apple-music", "Apple Music", ["Family", "家庭版"]);
  const spotify = product("spotify", "Spotify", ["Family", "家庭版"]);
  const catalog = [
    apple, spotify, office, plan(apple, "family", "家庭版"), plan(spotify, "family", "家庭版"),
    plan(office, "basic", "基础版"), plan(office, "personal", "Personal", "个人版"), plan(office, "family", "家庭版"),
    plan(office, "premium", "高级版"),
  ];
  for (const query of ["off", "offic", "office", "office 365", "office365"]) {
    const hits = matchChromeSearchCatalog(catalog, query);
    assert.deepEqual(hits.map(hit => hit.id), [
      office.id, office.id + "-basic", office.id + "-personal", office.id + "-family",
    ], query);
    assert.deepEqual(hits.map((result) => result.kind), ["product", "plan", "plan", "plan"], query);
    assert.ok(hits.every((result) => result.logoSlug === office.id), query);
    const label = /365/.test(query) ? "Office 365" : "Office";
    assert.equal(hits[0].subtitle, `${label} · ${office.subtitle}`, query);
  }
  for (const [query, tier] of Object.entries({
    "office family": "family", "office 家庭": "family", office家庭: "family", 家庭office: "family",
    "office personal": "personal", office个人: "personal",
  })) {
    const hits = matchChromeSearchCatalog(catalog, query);
    assert.deepEqual(hits.map((result) => result.id), [office.id, `${office.id}-${tier}`], query);
  }
  assert.equal(matchChromeSearchCatalog([office], "基础版")[0]?.subtitle, office.subtitle);
});

test("brand aliases add a subtitle hint while direct hits keep their original subtitle and price", () => {
  const entry = {
    id: "netflix", kind: "product" as const, title: "Netflix", subtitle: "标准版 · 最低 · 巴西",
    href: "/zh/streaming-pricing/netflix", minimumUsd: 3.25, logoSlug: "netflix",
    terms: ["奈飞", "网飞", "Netflix"], aliasCount: 2,
  };
  const [alias] = matchChromeSearchCatalog([entry], "奈飞");
  assert.equal(alias.subtitle, `奈飞 · ${entry.subtitle}`);
  assert.equal(alias.minimumUsd, entry.minimumUsd);
  assert.equal(alias.title, entry.title);
  assert.equal(matchChromeSearchCatalog([entry], "netf")[0].subtitle, entry.subtitle);
  for (const slug of ["microsoft-copilot", "copilot"]) {
    assert.equal(scoreSearchText("bing chat", getProductSearchAliases(slug)), 120);
  }
  assert.equal(scoreSearchText("copilot", getProductSearchAliases("microsoft-copilot")), 120);
  assert.equal(scoreSearchText("off", ["office"]), 95);
  assert.equal(scoreSearchText("ffi", ["office"]), 75);
  assert.equal(scoreSearchText("office pro", ["Spotify Pro", "pro"]), 0);
});

test("software search results link to the nearest supported canonical locale", () => {
  assert.equal(getSearchPricingLocale("zh", "software"), "zh");
  assert.equal(getSearchPricingLocale("en", "software"), "en");
  assert.equal(getSearchPricingLocale("ja", "software"), "en");
  assert.equal(getSearchPricingLocale("ja", "ai"), "ja");
  assert.equal(getSearchPricingLocale("ja", "streaming"), "ja");
});

test("public search tolerates cautious product-name typos", () => {
  assert.ok(scoreSearchText("chatgtp", ["ChatGPT"]) >= 60);
  assert.ok(scoreSearchText("netlfix", ["Netflix"]) >= 60);
  assert.ok(scoreSearchText("perpelxity", ["Perplexity"]) >= 60);
  assert.equal(scoreSearchText("max", ["Manus"]), 0);
  assert.equal(scoreSearchText("netflix", ["Next.js"]), 0);
  assert.equal(scoreSearchText("ai", ["ChatGPT"]), 0);
});

test("public search API exposes only published customer-facing records", async () => {
  const api = await source("app/api/search/route.ts");

  assert.match(api, /status:\s*PublishStatus\.PUBLISHED/);
  assert.match(api, /category:\s*\{\s*in:\s*\[ProductCategory\.AI,\s*ProductCategory\.STREAMING,\s*ProductCategory\.SOFTWARE\]/);
  assert.equal(api.match(/getPublishedSearchProducts\(\)/g)?.length, 2);
  assert.match(api, /status:\s*ArticleStatus\.PUBLISHED/);
  assert.match(api, /noindex:\s*false/);
  assert.match(api, /deletedAt:\s*null/);
  assert.match(api, /regionPrices:\s*\{\s*some:\s*\{\s*status:\s*PublishStatus\.PUBLISHED/);
  assert.match(api, /"X-Robots-Tag":\s*"noindex, nofollow"/);
  assert.match(api, /MAX_QUERY_LENGTH\s*=\s*80/);
  assert.match(api, /MAX_RESULTS\s*=\s*10/);
  assert.match(api, /getPlanResultTitle/);
  assert.doesNotMatch(api, /(?:product|plan)\.description\b/, "official/offers in descriptions must not become search terms");
  assert.match(api, /officialUrl:\s*true/);
  assert.match(api, /unstable_cache/);
  assert.match(api, /public-search-products-v1/);
  assert.match(api, /public-search-articles-v1/);
  assert.match(api, /revalidate:\s*300/);
  assert.match(api, /request\.nextUrl\.searchParams\.get\("popular"\)\s*===\s*"1"/);
  assert.match(api, /"event_key"\s*=\s*'search_digital_service'/);
  assert.match(api, /HAVING COUNT\(\*\)\s*>=\s*3/);
  assert.match(api, /COUNT\(DISTINCT COALESCE\("session_id",\s*"anonymous_id"\)\)\s*>=\s*2/);
  assert.match(api, /public-search-popular-v1/);
  assert.match(api, /revalidate:\s*900/);
  assert.doesNotMatch(api, /"event_key"\s+IN\s+\('search_digital_service',\s*'search_no_result'\)/);
});

test("global search is shared by the header and supports every launched locale", async () => {
  const [header, search, locale] = await Promise.all([
    source("components/Header.tsx"),
    source("components/GlobalSearch.tsx"),
    source("lib/site-locale.ts"),
  ]);

  assert.match(header, /<GlobalSearch locale=\{currentLocaleCode\}\s*\/>/);
  assert.match(search, /Record<PreparedSiteLocale,\s*SearchCopy>/);
  assert.match(search, /role="dialog"/);
  assert.match(search, /createPortal\(/);
  assert.match(search, /document\.body/);
  assert.match(search, /data-global-search-overlay/);
  assert.match(search, /fixed inset-0[^\n]*min-h-dvh/);
  assert.match(search, /onClick=\{\(event\) => \{/);
  assert.match(search, /icon: Bot/);
  assert.match(search, /icon: MonitorPlay/);
  assert.match(search, /icon: BadgeDollarSign/);
  assert.doesNotMatch(search, /icon: Sparkles|icon: Clapperboard/);
  assert.match(search, /event\.key === "Escape"/);
  assert.match(search, /event\.key === "ArrowDown"/);
  assert.match(search, /function trackSearchResult/);
  assert.match(search, /visibleResults/);
  assert.match(search, /setResultKind/);
  assert.match(search, /aria-pressed=\{resultKind === kind\}/);
  assert.match(search, /popularTerms/);
  assert.match(search, /popularLoaded/);
  assert.match(search, /\/api\/search\?popular=1/);
  assert.match(search, /copy\.popular/);

  const launchedBlock = locale.match(/export const launchedSiteLocales = \[([\s\S]*?)\] as const/);
  assert.ok(launchedBlock);
  for (const localeCode of ["zh", "zh-tw", "en", "ja", "ko", "es", "tr", "ar", "fr", "it", "de", "pt"]) {
    assert.match(launchedBlock[1], new RegExp(`"${localeCode.replace("-", "\\-")}"`));
    assert.match(search, new RegExp(`\\n\\s*["']?${localeCode.replace("-", "\\-")}["']?:\\s*\\{`));
  }
});

test("search analytics records useful demand without creating indexable result pages", async () => {
  const [search, analyticsEvents, analyticsProvider, analyticsSession] = await Promise.all([
    source("components/GlobalSearch.tsx"),
    source("lib/analytics-events.ts"),
    source("components/analytics/AnalyticsProvider.tsx"),
    source("lib/client-analytics-session.ts"),
  ]);

  assert.match(search, /search_digital_service/);
  assert.match(search, /search_no_result/);
  assert.match(search, /resultCount/);
  assert.match(search, /hasAnalyticsConsent\(\)/);
  assert.match(search, /getAnalyticsSessionId\(\)/);
  assert.match(analyticsProvider, /getAnalyticsSessionId\(\)/);
  assert.match(analyticsProvider, /consent !== ANALYTICS_CONSENT_GRANTED/);
  assert.match(analyticsSession, /SESSION_TIMEOUT_MS = 30 \* 60 \* 1000/);
  assert.match(analyticsSession, /!hasAnalyticsConsent\(\)/);
  assert.match(analyticsEvents, /CLICK_SEARCH_RESULT:\s*"click_search_result"/);
  assert.doesNotMatch(search, /href:\s*[`"'][^`"']*\/search/);
  for (const localeCode of ["tr", "ar", "fr", "it", "pt"]) {
    assert.match(analyticsProvider, new RegExp(`"${localeCode}"`));
  }
});
