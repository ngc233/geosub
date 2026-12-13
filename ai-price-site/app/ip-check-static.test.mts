import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  evaluateIpRisk,
  detectIpVersion,
  normalizeAsn,
  type IpIntelligenceRecord,
} from "../lib/ip-risk-evaluator.ts";
import {
  appendPartnerUtmParams,
  DEFAULT_IP_PARTNER_URL,
  getIpPartnerRecommendation,
  getIpPartnerUrl,
  getIpPartnerUrlForPlacement,
} from "../lib/partner-links.ts";
import { getLanguageSwitchHref } from "../lib/language-switch-route.ts";
import { IP_GUIDE_SLUGS, IP_GUIDES } from "../lib/ip-guides-content.ts";
import {
  isValidPartnerClickPlacement,
  PARTNER_CLICK_PLACEMENTS,
} from "../lib/partner-click-tracking.ts";

const appDir = dirname(fileURLToPath(import.meta.url));
const siteDir = resolve(appDir, "..");

test("evaluateIpRisk classifies public cloud datacenter without proxy flag as medium risk and proxy-flagged IP as high risk", () => {
  const record: IpIntelligenceRecord = {
    ip: "143.198.10.20",
    ipVersion: "IPv4",
    country: "United States",
    countryCode: "US",
    city: "San Francisco",
    timezone: "America/Los_Angeles",
    asn: "AS14061",
    org: "DigitalOcean, LLC",
    isp: "DigitalOcean, LLC",
    isHosting: true,
    isProxy: false,
    isMobile: false,
    source: "ip-api",
    intelligenceAvailable: true,
  };

  const result = evaluateIpRisk(record, "America/Los_Angeles");
  assert.equal(result.networkType, "datacenter");
  assert.equal(result.riskLevel, "medium");
  assert.equal(result.timezoneConsistent, true);
  assert.equal(result.scenarios.length, 3);
  assert.equal(result.scenarios[0].status, "caution");

  const proxyResult = evaluateIpRisk({ ...record, isProxy: true }, "America/Los_Angeles");
  assert.equal(proxyResult.riskLevel, "high");
  assert.equal(proxyResult.scenarios[0].status, "warning");
});

test("evaluateIpRisk classifies clean independent hosting without proxy flag as moderate_low (4-tier model)", () => {
  const record: IpIntelligenceRecord = {
    ip: "206.187.196.61",
    ipVersion: "IPv4",
    country: "United States",
    countryCode: "US",
    city: "Los Angeles",
    timezone: "America/Los_Angeles",
    asn: "AS402506",
    org: "Skyvoro Inc",
    isp: "Zenixcloud Inc",
    isHosting: true,
    isProxy: false,
    isMobile: false,
    source: "ip-api",
    intelligenceAvailable: true,
  };

  const matched = evaluateIpRisk(record, "America/Los_Angeles");
  assert.equal(matched.networkType, "commercial_hosting");
  assert.equal(matched.riskLevel, "moderate_low");
  assert.equal(matched.timezoneConsistent, true);
  assert.equal(matched.scenarios[0].status, "info");
  assert.equal(matched.scenarios[0].labelZh, "可用（看同机人数）");
  assert.match(matched.summaryZh, /1–3 人/);

  const customQuery = evaluateIpRisk(record, null);
  assert.equal(customQuery.riskLevel, "moderate_low");
  assert.equal(customQuery.timezoneConsistent, null);

  const mismatched = evaluateIpRisk(record, "Asia/Shanghai");
  assert.equal(mismatched.networkType, "commercial_hosting");
  assert.equal(mismatched.riskLevel, "medium");
  assert.equal(mismatched.timezoneConsistent, false);
  assert.equal(mismatched.scenarios[1].status, "warning");

  const flaggedProxy = evaluateIpRisk({ ...record, isProxy: true }, "America/Los_Angeles");
  assert.equal(flaggedProxy.riskLevel, "high");
  assert.equal(flaggedProxy.scenarios[0].status, "warning");
});

test("evaluateIpRisk classifies residential ISP with matching timezone as low risk", () => {
  const record: IpIntelligenceRecord = {
    ip: "73.15.20.11",
    ipVersion: "IPv4",
    country: "United States",
    countryCode: "US",
    city: "Seattle",
    timezone: "America/Los_Angeles",
    asn: "AS7922",
    org: "Comcast Cable Communications, LLC",
    isp: "Comcast Cable",
    isHosting: false,
    isProxy: false,
    isMobile: false,
    source: "ip-api",
    intelligenceAvailable: true,
  };

  const result = evaluateIpRisk(record, "America/Los_Angeles");
  assert.equal(result.networkType, "residential");
  assert.equal(result.riskLevel, "low");
  assert.equal(result.timezoneConsistent, true);
  assert.equal(result.scenarios[0].status, "good");
});

test("evaluateIpRisk flags timezone mismatch on native ISP as elevated risk", () => {
  const record: IpIntelligenceRecord = {
    ip: "73.15.20.11",
    ipVersion: "IPv4",
    country: "United States",
    countryCode: "US",
    city: "Seattle",
    timezone: "America/Los_Angeles",
    asn: "AS20940",
    org: "Example Regional Telecom",
    isp: "Example Regional Telecom",
    isHosting: false,
    isProxy: false,
    isMobile: false,
    source: "ipwho.is",
    intelligenceAvailable: true,
  };

  const result = evaluateIpRisk(record, "Asia/Shanghai");
  assert.equal(result.timezoneConsistent, false);
  assert.equal(result.riskLevel, "medium");
  assert.equal(result.scenarios[1].status, "warning");
});

test("evaluateIpRisk degrades honestly when upstream intelligence is unavailable", () => {
  const record: IpIntelligenceRecord = {
    ip: "203.0.113.5",
    ipVersion: "IPv4",
    country: "US",
    countryCode: "US",
    city: null,
    timezone: null,
    asn: null,
    org: null,
    isp: null,
    isHosting: null,
    isProxy: null,
    isMobile: null,
    source: "headers-fallback",
    intelligenceAvailable: false,
  };

  const result = evaluateIpRisk(record, "America/Los_Angeles");
  assert.equal(result.networkType, "unknown");
  assert.equal(result.riskLevel, "unknown");
  assert.equal(result.score, null);
  assert.ok(result.scenarios.every((s) => s.status === "unknown"));
});

test("helper functions detect IPv4/IPv6 and normalize ASN", () => {
  assert.equal(detectIpVersion("8.8.8.8"), "IPv4");
  assert.equal(detectIpVersion("2001:4860:4860::8888"), "IPv6");
  assert.equal(detectIpVersion("invalid"), "unknown");
  assert.equal(normalizeAsn("AS14061 DigitalOcean, LLC"), "AS14061");
  assert.equal(normalizeAsn("15169"), "AS15169");
  assert.equal(normalizeAsn(null), null);
});

test("partner link defaults to geosub5 coupon and supports env override", () => {
  const original = process.env.NEXT_PUBLIC_IP_PARTNER_URL;
  try {
    delete process.env.NEXT_PUBLIC_IP_PARTNER_URL;
    assert.equal(getIpPartnerUrl(), DEFAULT_IP_PARTNER_URL);
    assert.match(getIpPartnerRecommendation().url, /coupon=geosub5/);

    process.env.NEXT_PUBLIC_IP_PARTNER_URL = "https://example.com/?coupon=geosub5";
    assert.equal(getIpPartnerUrl(), "https://example.com/?coupon=geosub5");

    process.env.NEXT_PUBLIC_IP_PARTNER_URL = "javascript:alert(1)";
    assert.equal(getIpPartnerUrl(), DEFAULT_IP_PARTNER_URL);
  } finally {
    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_IP_PARTNER_URL;
    } else {
      process.env.NEXT_PUBLIC_IP_PARTNER_URL = original;
    }
  }
});

test("language switch handles /ip-check and Chinese-only IP guides without 404s", () => {
  assert.equal(getLanguageSwitchHref("/zh/ip-check", "en"), "/en/ip-check");
  assert.equal(getLanguageSwitchHref("/en/ip-check", "zh"), "/zh/ip-check");
  assert.equal(getLanguageSwitchHref("/zh/ip-check", "ja"), "/ja");
  assert.equal(getLanguageSwitchHref("/zh/guides/claude-ban-ip", "en"), "/en/guides");
  assert.equal(getLanguageSwitchHref("/zh/guides/chatgpt-downgrade", "ja"), "/ja/guides");
  assert.equal(getLanguageSwitchHref("/zh/guides/cross-region-ip", "zh"), "/zh/guides/cross-region-ip");
});

test("all new IP check and guide modules obey strict compliance wording", () => {
  const forbiddenTerms = ["翻墙", "梯子", "机场", "VPN 推荐", "VPN推荐"];
  const filesToCheck = [
    resolve(siteDir, "lib", "partner-links.ts"),
    resolve(siteDir, "lib", "ip-risk-evaluator.ts"),
    resolve(siteDir, "lib", "ip-diagnostic-share.ts"),
    resolve(siteDir, "lib", "ip-guides-content.ts"),
    resolve(siteDir, "components", "IpCheckPage.tsx"),
    resolve(siteDir, "components", "IpCheckClient.tsx"),
    resolve(siteDir, "components", "IpGuidePage.tsx"),
    resolve(siteDir, "components", "IpCheckPromoBanner.tsx"),
  ];

  for (const file of filesToCheck) {
    const source = readFileSync(file, "utf8");
    for (const term of forbiddenTerms) {
      assert.equal(
        source.includes(term),
        false,
        `Forbidden term "${term}" found in ${file}`,
      );
    }
  }

  assert.equal(IP_GUIDE_SLUGS.length, 3);
  for (const slug of IP_GUIDE_SLUGS) {
    assert.ok(IP_GUIDES[slug].sections.some((s) => Boolean(s.table)));
    assert.ok(IP_GUIDES[slug].faqs.length >= 3);
  }
});

test("partner ad placements are wired with cookieless + consented click tracking", () => {
  for (const placement of PARTNER_CLICK_PLACEMENTS) {
    assert.equal(isValidPartnerClickPlacement(placement), true);
  }
  assert.equal(isValidPartnerClickPlacement("arbitrary_slot"), false);
  assert.equal(isValidPartnerClickPlacement(null), false);

  const bannerSrc = readFileSync(resolve(siteDir, "components", "IpCheckPromoBanner.tsx"), "utf8");
  const overviewSrc = readFileSync(resolve(siteDir, "components", "ProductCanvasOverview.tsx"), "utf8");
  const clientSrc = readFileSync(resolve(siteDir, "components", "IpCheckClient.tsx"), "utf8");
  const guideSrc = readFileSync(resolve(siteDir, "components", "IpGuidePage.tsx"), "utf8");
  const trackedSrc = readFileSync(resolve(siteDir, "components", "PartnerTrackedLink.tsx"), "utf8");
  const cssSrc = readFileSync(resolve(siteDir, "app", "public-ip-check.css"), "utf8");
  const analyticsProviderSrc = readFileSync(
    resolve(siteDir, "components", "analytics", "AnalyticsProvider.tsx"),
    "utf8",
  );

  assert.match(bannerSrc, /placement\s*=\s*"pricing_card_banner"/);
  assert.match(overviewSrc, /placement="product_overview_banner"/);
  assert.match(clientSrc, /placement="ip_check_verdict"/);
  assert.match(clientSrc, /placement="ip_check_bottom"/);
  assert.match(guideSrc, /placement="ip_guide_card"/);
  assert.match(cssSrc, /flex-direction:\s*column/);
  assert.match(cssSrc, /white-space:\s*normal/);
  assert.match(trackedSrc, /\/api\/partner-clicks/);
  assert.match(trackedSrc, /\/api\/partner-impressions/);
  assert.match(trackedSrc, /credentials:\s*"omit"/);
  assert.match(trackedSrc, /ANALYTICS_EVENTS\.CLICK_AFFILIATE/);
  assert.match(trackedSrc, /onAuxClick/);
  assert.match(trackedSrc, /IntersectionObserver/);
  assert.match(analyticsProviderSrc, /auxclick/);
});

test("partner links generate independent UTM attribution per placement while preserving coupon", () => {
  for (const placement of PARTNER_CLICK_PLACEMENTS) {
    const url = new URL(getIpPartnerUrlForPlacement(placement));
    assert.equal(url.searchParams.get("coupon"), "geosub5");
    assert.equal(url.searchParams.get("utm_source"), "geosub");
    assert.equal(url.searchParams.get("utm_medium"), "partner");
    assert.equal(url.searchParams.get("utm_campaign"), "native_vpn");
    assert.equal(url.searchParams.get("utm_content"), placement);
  }

  const custom = new URL(
    appendPartnerUtmParams("https://example.com/landing?coupon=custom10&ref=1", "ip_check_verdict"),
  );
  assert.equal(custom.searchParams.get("coupon"), "custom10");
  assert.equal(custom.searchParams.get("ref"), "1");
  assert.equal(custom.searchParams.get("utm_content"), "ip_check_verdict");
});

test("the opt-in diagnostic card uses a success-only result and a local clipboard write", () => {
  const client = readFileSync(resolve(siteDir, "components", "IpCheckClient.tsx"), "utf8");
  assert.match(client, /!loading && !error && intelligence && assessment && \(\s*<IpShareCard\b/);
  assert.match(client, /await navigator\.clipboard\.writeText\(formatIpDiagnosticShare\(/);
  assert.match(client, /role="status" aria-live="polite"/);

  const helper = readFileSync(resolve(siteDir, "lib", "ip-diagnostic-share.ts"), "utf8");
  assert.doesNotMatch(helper, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB)\b/);
  for (const placement of ["ip_check_verdict", "ip_check_bottom"]) {
    const links = client.match(/<PartnerTrackedLink\b[^>]+>/g) ?? [];
    const link = links.find(markup => markup.includes(`placement="${placement}"`));
    assert.ok(link);
    assert.match(link, /rel="sponsored noopener noreferrer"/);
  }
});

test("store comparisons and shared summaries make no payment, card or account guarantees", () => {
  const prohibitedClaims = /可成功绑卡|保证支付通过|防封号保证|保证绑卡成功|保证不封号|guaranteed (?:payment|checkout|card linking)|guarantees? (?:successful )?(?:payment|checkout)|ban[- ]proof/i;
  for (const path of ["lib/ip-diagnostic-share.ts", "components/IpCheckClient.tsx"]) {
    assert.doesNotMatch(readFileSync(resolve(siteDir, path), "utf8"), prohibitedClaims, path);
  }
});

test("IP verdict bars retain a visible localized risk label and promotions use Canvas controls", () => {
  const client = readFileSync(resolve(siteDir, "components/IpCheckClient.tsx"), "utf8");
  const banner = readFileSync(resolve(siteDir, "components/IpCheckPromoBanner.tsx"), "utf8");
  const guide = readFileSync(resolve(siteDir, "components/IpGuidePage.tsx"), "utf8");
  const label = client.match(/<strong className="gs-ip-verdict-title">([\s\S]*?)<\/strong>/)?.[1] ?? "";
  assert.match(label, /assessment\.riskLabelEn/);
  assert.match(label, /assessment\.riskLabelZh/);
  assert.match(banner, /className="gs-public-unified gs-ip-pricing-strip"/);
  assert.match(banner, /legacy\?: boolean/);
  for (const source of [client, banner, guide]) {
    assert.doesNotMatch(source, /gs-ip-(?:legacy-)?accent-btn/);
    assert.match(source, /rel="sponsored noopener noreferrer"\s+data-gs-ui="button"\s+data-gs-variant="primary"/);
  }
});
