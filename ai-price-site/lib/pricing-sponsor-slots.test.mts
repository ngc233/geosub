import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  appendSponsorUtmParams,
  EMPTY_PRICING_SPONSOR_CONFIG,
  isSafeSponsorHttpsUrl,
  parsePricingSponsorConfig,
  resolvePricingSponsorSlot,
  validateSponsorDestinationUrl,
} from "./pricing-sponsor-slots.ts";

const campaign = {
  id: "demo-1",
  enabled: true,
  brand: " Demo ",
  badgeZh: "赞助",
  badgeEn: "Sponsored",
  headlineZh: "活动介绍",
  headlineEn: "About the offer",
  ctaZh: "了解详情",
  ctaEn: "Learn more",
  destinationUrl: "https://example.com/offer?ref=abc",
  locales: ["zh"],
  placements: ["pricing_card_banner"],
  categories: ["ai"],
  startsAt: "2027-01-01T00:00:00Z",
  endsAt: "2027-02-01T00:00:00Z",
};

const input = {
  canonicalPath: "/zh/ai-pricing/chatgpt/plus",
  locale: "zh",
  placement: "pricing_card_banner",
  category: "ai",
  productSlug: "chatgpt",
  now: new Date("2027-01-15T00:00:00Z"),
} as const;

function parse(campaigns: unknown[], enabled: unknown = true) {
  return parsePricingSponsorConfig(JSON.stringify({ version: 1, enabled, campaigns }));
}

test("配置损坏或未明确开启时不展示，单条异常不影响合法活动", () => {
  for (const raw of [null, undefined, "", "{", "null", "[]", '{"version":2,"enabled":true}']) {
    assert.deepEqual(parsePricingSponsorConfig(raw), EMPTY_PRICING_SPONSOR_CONFIG);
  }
  for (const enabled of [false, "true", 1]) {
    const config = parse([campaign], enabled);
    assert.equal(config.enabled, false);
    assert.equal(resolvePricingSponsorSlot(config, input), null);
  }

  const invalid = [
    { id: "bad id" }, { id: "a".repeat(65) }, { enabled: false }, { brand: " " },
    { brand: "x".repeat(65) }, { badgeZh: null }, { headlineEn: "" }, { ctaZh: 1 },
    { destinationUrl: "http://example.com" }, { utmCampaign: "bad\nname" },
    { utmCampaign: "x".repeat(65) }, { locales: ["zh", "fr"] }, { placements: [] },
    { categories: ["other"] }, { productSlugs: ["ChatGPT"] }, { priority: "1" },
  ];
  const config = parse([null, 42, ...invalid.map((fields) => ({ ...campaign, ...fields })), campaign]);
  assert.equal(config.campaigns.length, 1);
  const [valid] = config.campaigns;
  assert.equal(valid.brand, "Demo");
  assert.equal(valid.priority, 0);
  assert.deepEqual(valid.productSlugs, []);
  assert.equal(valid.utmCampaign, campaign.id);
});

test("只接受规范的 HTTPS 域名，拒绝凭据、内网、IP 和混淆字符", () => {
  const { destinationUrl } = campaign;
  assert.ok(isSafeSponsorHttpsUrl(destinationUrl));
  assert.equal(validateSponsorDestinationUrl(destinationUrl), destinationUrl);
  for (const url of [
    "", "http://example.com", "javascript:alert(1)", "https://user:pass@example.com",
    "https://example.com:8443", "https://localhost", "https://foo.localhost",
    "https://foo.local", "https://foo.internal", "https://foo.home.arpa", "https://single",
    "https://127.0.0.1", "https://10.0.0.1", "https://127.1", "https://2130706433",
    "https://[::1]", "https://example.com/%2F", "https://example.com/\\path",
    "https://example.com/a b", "https://ex\tample.com", "https://example..com",
    "https://.example.com", "https://example.com.", "https://-bad.com", "https://bad-.com",
    "https://bad_name.com", "https://示例.com",
  ]) {
    assert.equal(isSafeSponsorHttpsUrl(url), false, url);
    assert.equal(validateSponsorDestinationUrl(url), null, url);
  }
});

test("UTM 保留原参数和片段，覆盖旧值并补全缺失项", () => {
  const params = { campaign: "offer-1", placement: "product_overview_banner" } as const;
  assert.equal(appendSponsorUtmParams("http://example.com", params), null);
  const href = appendSponsorUtmParams(`${campaign.destinationUrl}&utm_source=old&utm_medium=old#info`, params);
  assert.ok(href);
  const url = new URL(href);
  assert.equal(url.hash, "#info");
  assert.equal(url.searchParams.size, 5);
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    ref: "abc",
    utm_source: "geosub",
    utm_medium: "sponsor",
    utm_campaign: params.campaign,
    utm_content: params.placement,
  });
});

test("UTC 时间窗含起点、不含终点，拒绝缺失、进位或非 UTC 时间", () => {
  const config = parse([{ ...campaign, startsAt: "2027-01-01T00:00:00.1Z" }]);
  for (const [time, active] of [
    ["2027-01-01T00:00:00.099Z", false],
    ["2027-01-01T00:00:00.100Z", true],
    ["2027-01-31T23:59:59.999Z", true],
    [campaign.endsAt, false],
  ] as const) {
    assert.equal(Boolean(resolvePricingSponsorSlot(config, { ...input, now: new Date(time) })), active, time);
  }
  for (const endsAt of [
    undefined, campaign.startsAt, "2026-12-31T23:59:59Z", "2027-02-30T00:00:00Z",
    "2027-01-31T24:00:00Z", "2027-02-01T00:00:00+00:00", "2027-02-01T00:00:00.1234Z",
  ]) {
    assert.equal(parse([{ ...campaign, endsAt }]).campaigns.length, 0, endsAt);
  }
});

test("逐项匹配语言、版位、品类和产品，并返回对应语言的文案和链接", () => {
  const config = parse([{ ...campaign, productSlugs: ["chatgpt"] }]);
  assert.equal(resolvePricingSponsorSlot(config, { ...input, locale: "en" }), null);
  assert.equal(resolvePricingSponsorSlot(config, { ...input, placement: "product_overview_banner" }), null);
  assert.equal(resolvePricingSponsorSlot(config, { ...input, category: "streaming" }), null);
  assert.equal(resolvePricingSponsorSlot(config, { ...input, productSlug: "grok" }), null);
  const zh = resolvePricingSponsorSlot(config, input);
  assert.ok(zh);
  assert.equal(zh.headline, campaign.headlineZh);
  assert.equal(new URL(zh.href).searchParams.get("utm_campaign"), campaign.id);

  const en = resolvePricingSponsorSlot(parse([{
    ...campaign, locales: ["en"], placements: ["product_overview_banner"],
    categories: ["software"], productSlugs: [], utmCampaign: "custom",
  }]), {
    ...input, canonicalPath: "/en/software-pricing/demo", locale: "en",
    placement: "product_overview_banner", category: "software", productSlug: "demo",
  });
  assert.ok(en);
  assert.equal(en.badge, campaign.badgeEn);
  assert.equal(en.headline, campaign.headlineEn);
  assert.equal(en.cta, campaign.ctaEn);
  assert.equal(new URL(en.href).searchParams.get("utm_campaign"), "custom");
});

test("优先级高者优先，同级按开始时间降序、活动 ID 升序", () => {
  const recent = { ...campaign, priority: 2, startsAt: "2027-01-10T00:00:00Z" };
  const config = parse([
    { ...recent, id: "a", priority: 1, startsAt: "2027-01-11T00:00:00Z" },
    { ...campaign, id: "b", priority: 2 },
    { ...recent, id: "d" },
    { ...recent, id: "c" },
    { ...recent, id: "e", priority: 3, locales: ["en"] },
  ]);
  assert.equal(resolvePricingSponsorSlot(config, input)?.campaignId, "c");
});

test("全站通配活动跳过四个 SEO 锁定页及其尾斜杠变体", () => {
  const config = parse([{
    ...campaign, locales: ["zh", "en"], placements: ["pricing_card_banner", "product_overview_banner"],
    categories: ["ai", "streaming", "software"], productSlugs: [],
  }]);
  assert.equal(resolvePricingSponsorSlot(config, input)?.campaignId, campaign.id);
  const guarded = {
    ...config,
    get enabled(): boolean {
      throw new assert.AssertionError({ message: "SEO 锁检查必须先于配置读取" });
    },
  };
  assert.equal(resolvePricingSponsorSlot(guarded, { ...input, canonicalPath: "/zh/ai-pricing/chatgpt/pro" }), null);
  for (const path of [
    "/en/ai-pricing/chatgpt/plus", "/en/ai-pricing/grok/super",
    "/zh/ai-pricing/chatgpt/pro", "/zh/ai-pricing/gemini/pro",
  ]) {
    for (const canonicalPath of [path, `${path}/`]) {
      assert.equal(resolvePricingSponsorSlot(config, {
        ...input, canonicalPath, locale: path.startsWith("/en/") ? "en" : "zh", productSlug: path.split("/")[3],
      }), null, canonicalPath);
    }
  }
});

test("赞助卡保留外链安全属性、追踪来源及原合作链接默认值", () => {
  const card = readFileSync(new URL("../components/PricingSponsorSlot.tsx", import.meta.url), "utf8");
  for (const token of [
    'data-gs-ui="card"', "gs-pricing-sponsor-slot", "data-sponsor-campaign={slot.campaignId}",
    "data-sponsor-placement={slot.placement}", 'source="pricing_sponsor"', 'target="_blank"',
    'rel="sponsored nofollow noopener"', 'referrerPolicy="no-referrer"',
  ]) {
    assert.ok(card.includes(token), token);
  }
  const link = readFileSync(new URL("../components/PartnerTrackedLink.tsx", import.meta.url), "utf8");
  assert.ok(link.includes('source = "ip_partner"'));
  assert.ok(link.includes("source={source}"));
});
