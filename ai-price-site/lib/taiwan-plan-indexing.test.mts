import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readTaiwanPlanPaths, taiwanPlanPaths } from "./seo-indexing-policy.ts";
import { getPlanIndexLocales, getProductPlanSitemapPromotion, getProductRobotsPolicy, getTaiwanPlanOffer } from "./product-seo-indexing-policy.ts";
import { getPricingLanguageAlternates } from "./pricing-routes.ts";
import { getTaiwanReview, taiwanPlanCopy } from "./taiwan-plan-copy.ts";
import { getCollectionRevalidationPaths } from "../app/admin/review/collection-revalidation.ts";
import {
  createSitemapLkgSnapshot,
  resolveSitemapWithLastKnownGood,
  SITEMAP_LKG_DYNAMIC_SENTINELS,
  validateSitemapLkgSnapshot,
} from "./sitemap-lkg.ts";

const now = new Date("2026-12-19T00:00:00Z");
const path = "/zh-tw/ai-pricing/chatgpt/go";
const price = {
  country: { code: "TW" }, status: "PUBLISHED", billingPlatform: "IOS", priceType: "LIST_PRICE",
  dataQuality: "VERIFIED", currency: "TWD", localPrice: 1234, priceUsd: 35, lastCheckedAt: now,
};
const input = {
  path, productStatus: "PUBLISHED", planStatus: "PUBLISHED", editorialStatus: "current" as const,
  billing: "MONTHLY", prices: [price], now,
};

test("only the reviewed six exact monthly paths qualify", () => {
  assert.deepEqual(taiwanPlanPaths.map(p => p.slice("/zh-tw/ai-pricing/".length)),
    ["chatgpt/go", "chatgpt/plus", "claude/pro", "gemini/pro", "perplexity/pro", "perplexity/max"]);
  assert.ok(Object.isFrozen(taiwanPlanPaths));
  for (const bad of [path + "/", path + "?x", path + "#x", path + "-legacy", path + "/tw", path.toUpperCase(),
    "/zh-tw/ai-pricing/chatgpt", "/zh-tw/ai-pricing/grok/super", "/zh-tw/streaming-pricing/chatgpt/go"]) {
    assert.equal(getTaiwanPlanOffer({ ...input, path: bad }), null);
    assert.equal(getTaiwanReview(bad), null);
    assert.deepEqual(getPlanIndexLocales(bad, [bad]), ["zh", "en"]);
  }
  for (const paths of [[path, path], ["*"], [path + "/"], ["/zh-tw/ai-pricing/chatgpt"]]) {
    assert.throws(() => readTaiwanPlanPaths({ version: 1, paths }));
  }
  assert.throws(() => readTaiwanPlanPaths({ version: 0, paths: [] }));
  assert.deepEqual(readTaiwanPlanPaths({ version: 1, paths: [] }), []);
});

test("published product, current plan, exact verified Taiwan price and 14-day cutoff are mandatory", () => {
  for (const patch of [{ productStatus: "DRAFT" }, { planStatus: "ARCHIVED" }, { editorialStatus: "legacy" as const },
    { billing: "YEARLY" }, { prices: [] }]) assert.equal(getTaiwanPlanOffer({ ...input, ...patch }), null);
  for (const patch of [{ status: "DRAFT" }, { priceType: "PROMO_PRICE" }, { dataQuality: "ESTIMATED" },
    { dataQuality: "PENDING_REVIEW" }, { billingPlatform: "WEB" }, { currency: "USD" }, { country: { code: "US" } },
    { localPrice: 0 }, { priceUsd: -1 }, { localPrice: NaN }, { lastCheckedAt: null },
    { lastCheckedAt: new Date(+now + 1) }, { lastCheckedAt: new Date(+now - 14 * 86400000 - 1) }]) {
    assert.equal(getTaiwanPlanOffer({ ...input, prices: [{ ...price, ...patch }] }), null);
  }
  assert.equal(getTaiwanPlanOffer({ ...input, prices: [{ ...price, country: { code: "US" } },
    { ...price, billingPlatform: "WEB" }] }), null);
  assert.equal(getTaiwanPlanOffer({ ...input, prices: [{ ...price, lastCheckedAt: new Date(+now - 14 * 86400000) }] })?.amount, 1234);
});

test("observe cannot bypass the Taiwan gate or index another locale", () => {
  for (const mode of ["observe", "enforce"] as const) {
    assert.equal(getProductRobotsPolicy("zh-tw", "indexable", mode, "current", "chatgpt").index, false);
    assert.equal(getProductRobotsPolicy("zh-tw", "hold", mode, "current", "chatgpt", path).index, false);
    assert.equal(getProductRobotsPolicy("zh-tw", "indexable", mode, "legacy", "chatgpt", path).index, false);
    assert.equal(getProductRobotsPolicy("ja", "indexable", mode, "current", "chatgpt", path).index, false);
    assert.equal(getProductRobotsPolicy("zh-tw", "indexable", mode, "current", "chatgpt", path).index, true);
  }
});

test("each approval shares its editorial facts, distinct FAQs and reciprocal alternates across all three pages", () => {
  const titles = new Set();
  for (const path of taiwanPlanPaths) {
    const [, , , slug, plan] = path.split("/");
    const live = taiwanPlanCopy(path, getTaiwanPlanOffer({ ...input, path })?.amount, 27, "加拿大")!;
    const unavailable = taiwanPlanCopy(path, undefined, 26, "加拿大")!;
    titles.add(live.title);
    for (const text of [live.title, live.description]) {
      assert.match(text, /台灣 App Store 月費 NT\$1,234.*27 個地區.*加拿大/);
      assert.doesNotMatch(text, /GeoSub/);
    }
    assert.match(unavailable.description, /月費待確認/);
    assert.doesNotMatch(JSON.stringify(unavailable), /NT\$/);
    assert.equal(new Set(live.faqs.map(faq => faq.q)).size, 3);
    assert.match(live.editorial.plan.sourceUrl, /^https:/);
    const refreshed = getCollectionRevalidationPaths(slug, []);
    for (const locale of ["zh", "en", "zh-tw"] as const) {
      assert.deepEqual(getPricingLanguageAlternates(locale, "ai", slug, plan, path), {
        "zh-CN": path.replace("zh-tw", "zh"), "en-US": path.replace("zh-tw", "en"),
        "zh-TW": path, "x-default": path.replace("zh-tw", "en"),
      });
      assert.equal(getPricingLanguageAlternates(locale, "ai", slug, plan)?.["zh-TW"], undefined);
      assert.ok(refreshed.includes(path.replace("zh-tw", locale)));
    }
    assert.ok(!refreshed.includes("/zh-tw/ai-pricing/" + slug));
  }
  assert.equal(titles.size, 6);
});

test("promotion counts each active Taiwan URL once, including replacement capacity", () => {
  const args = { productSlug: "chatgpt", currentPlanCount: 5, qualityStatus: "indexable" as const,
    gateMode: "enforce" as const, taiwanPaths: [path, path, path + "/x", taiwanPlanPaths[2]] };
  const current = getProductPlanSitemapPromotion(args);
  assert.equal(current.includedPlanPages, 11);
  assert.equal(current.productOverviewPages, 2);
  const removed = getProductPlanSitemapPromotion({ ...args, promotedProductSlugs: [] });
  assert.equal(removed.includedPlanPages, 0);
  assert.equal(removed.potentialPlanPages, 11);
  assert.equal(getProductPlanSitemapPromotion({ ...args, gateMode: "observe", qualityStatus: "hold" }).includedPlanPages, 10);
});

test("LKG rejects withdrawn, unconfirmed and spoofed URLs and enforces the product budget", () => {
  const siteOrigin = "https://geosub.org";
  const options = { siteOrigin, now, totalBudget: 500, requiredSentinelPaths: [], confirmedTaiwan: new Set([path]) };
  const snapshot = createSitemapLkgSnapshot([{ url: siteOrigin + path }], options);
  assert.deepEqual(validateSitemapLkgSnapshot(snapshot, options), snapshot);
  const unknown = { ...options, confirmedTaiwan: undefined };
  assert.throws(() => createSitemapLkgSnapshot(snapshot.entries, unknown), /non-indexable locale/);
  assert.throws(() => createSitemapLkgSnapshot(snapshot.entries, { ...options, confirmedTaiwan: new Set() }), /non-indexable locale/);
  assert.deepEqual(validateSitemapLkgSnapshot(snapshot, unknown), snapshot);
  assert.throws(() => validateSitemapLkgSnapshot(snapshot, { ...options, confirmedTaiwan: new Set() }));
  for (const invalid of [path + "/extra", "/ja/ai-pricing/chatgpt/go", path + "?", path + "/../go"]) {
    const entries = [{ url: siteOrigin + invalid }];
    assert.throws(() => createSitemapLkgSnapshot(entries, { ...options, confirmedTaiwan: new Set([invalid]) }));
    assert.throws(() => validateSitemapLkgSnapshot({ ...snapshot, entries }, unknown), /entry URL/);
  }
  const urls = Array.from({ length: 299 }, (_, i) => ({ url: siteOrigin + "/en/ai-pricing/test/" + i }));
  urls.push({ url: siteOrigin + path });
  assert.equal(createSitemapLkgSnapshot(urls, options).urlCount, 300);
  assert.throws(() => createSitemapLkgSnapshot([...urls, { url: siteOrigin + "/zh/ai-pricing/test" }], options));
});

test("LKG preserves Taiwan on early DB failure but rejects live withdrawals and changed allowlists", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "geosub-taiwan-lkg-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const snapshotPath = join(directory, "sitemap.json");
  const siteOrigin = "https://geosub.org";
  const options = { siteOrigin, now, totalBudget: 500, snapshotPath };
  const entries = [...SITEMAP_LKG_DYNAMIC_SENTINELS, path].map(p => ({ url: siteOrigin + p }));
  const fresh = await resolveSitemapWithLastKnownGood({
    ...options,
    confirmedTaiwan: new Set([path]),
    generate: async () => entries,
  });
  assert.equal(fresh.source, "fresh");

  const outage = new Error("ECONNREFUSED: database unavailable");
  const retry = () => resolveSitemapWithLastKnownGood({
    ...options,
    generate: async () => { throw outage; },
  });
  const recovered = await retry();
  assert.equal(recovered.source, "last_known_good");
  assert.deepEqual(recovered.entries, entries);
  assert.equal(recovered.snapshot.contentHash, fresh.snapshot.contentHash);

  let liveConfirmedTaiwan: ReadonlySet<string> | undefined;
  const laterFailure = new Error("article query failed");
  await assert.rejects(resolveSitemapWithLastKnownGood({
    ...options,
    get confirmedTaiwan() { return liveConfirmedTaiwan; },
    generate: async () => {
      liveConfirmedTaiwan = new Set();
      throw laterFailure;
    },
  }), (error) => error instanceof AggregateError && error.errors[0] === laterFailure &&
    /non-indexable locale/.test(error.errors[1].message));

  const digest = (paths: readonly string[]) =>
    createHash("sha256").update(JSON.stringify([...paths].sort())).digest("hex");
  const version = fresh.snapshot.policyVersion;
  assert.ok(version.endsWith(digest(taiwanPlanPaths)));
  const policyVersion = version.replace(digest(taiwanPlanPaths), digest(taiwanPlanPaths.filter(p => p !== path)));
  await writeFile(snapshotPath, JSON.stringify({ ...fresh.snapshot, policyVersion }));
  await assert.rejects(retry(), (error) => error instanceof AggregateError && error.errors[0] === outage &&
    /policyVersion is incompatible/.test(error.errors[1].message));
});
