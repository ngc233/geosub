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
  canonicalizeIp,
  isPrivateOrLoopbackIp,
  isValidPublicIpInput,
  normalizeIanaTimezone,
} from "../lib/ip-validation.ts";
import { parseIpApiIsResponse } from "../lib/ip-lookup-parsers.ts";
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
  assert.doesNotMatch(clientSrc, /ip_check_verdict/);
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
  const links = client.match(/<PartnerTrackedLink\b[^>]+>/g) ?? [];
  assert.equal(links.length, 1);
  assert.match(links[0], /placement="ip_check_bottom"/);
  assert.match(links[0], /buttonKey="ip_check_bottom_partner_cta"/);
  assert.match(links[0], /rel="sponsored noopener noreferrer"/);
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

test("ip-validation strictly rejects non-canonical IPv4-mapped IPv6 and RFC 6890 reserved ranges", () => {
  assert.equal(isValidPublicIpInput("8.8.8.8"), "8.8.8.8");
  assert.equal(isValidPublicIpInput("[2001:4860:4860::8888]"), "2001:4860:4860::8888");
  assert.equal(isValidPublicIpInput("::ffff:0808:0808"), "8.8.8.8");
  assert.equal(isValidPublicIpInput("fc1::1"), "fc1::1"); // 0fc1:: is not in fc00::/7
  assert.equal(canonicalizeIp("2001:4860:4860:0000:0000:0000:0000:888A"), "2001:4860:4860::888a");

  for (const blocked of [
    "127.0.0.1",
    "0:0:0:0:0:ffff:127.0.0.1",
    "0:0:0:0:0:ffff:7f00:1",
    "0000::ffff:127.0.0.1",
    "0000:0000:0000:0000:0000:ffff:10.0.0.1",
    "::127.0.0.1",
    "64:ff9b::127.0.0.1",
    "64:ff9b:1::1",
    "2002:7f00:0001::1",
    "100::1",
    "2001::1",
    "2001:2::1",
    "2001:10::1",
    "2001:db8::1",
    "fc00::1",
    "fd12:3456::1",
    "fe90::1",
    "fec0::1",
    "ff02::1",
    "::",
    "::1",
    "192.88.99.1",
    "224.0.0.1",
    "240.0.0.1",
    "1:2:3:4:5:6:7:8:9",
    "::ffff:0:127.0.0.1",
    "3fff::1",
    "5f00::1",
    "[8.8.8.8",
  ]) {
    assert.equal(isValidPublicIpInput(blocked), null, `Expected blocked IP: ${blocked}`);
    assert.equal(isPrivateOrLoopbackIp(blocked), true, `Expected private/reserved: ${blocked}`);
  }
});

test("evaluateIpRisk applies word boundaries, datacenter precedence, and timezone alias normalization", () => {
  const base: IpIntelligenceRecord = {
    ip: "1.2.3.4",
    ipVersion: "IPv4",
    country: "United States",
    countryCode: "US",
    city: "Los Angeles",
    timezone: "America/Los_Angeles",
    asn: "AS99999",
    org: null,
    isp: null,
    isHosting: null,
    isProxy: null,
    isMobile: null,
    source: "ipwho.is",
    intelligenceAvailable: true,
  };

  assert.equal(
    evaluateIpRisk({ ...base, org: "Alibaba Cloud Telecom", isp: "Alibaba Cloud Telecom" }, "America/Los_Angeles").networkType,
    "datacenter",
  );
  assert.notEqual(
    evaluateIpRisk({ ...base, org: "Cloud Mobile VPS", isp: "Cloud Mobile VPS" }, "America/Los_Angeles").networkType,
    "residential",
  );
  assert.notEqual(
    evaluateIpRisk({ ...base, org: "No Doubt Hosting", isp: "Doubt Inc" }, "America/Los_Angeles").networkType,
    "residential",
  );
  assert.notEqual(
    evaluateIpRisk({ ...base, org: "Dawson Corp", isp: "Dawson Corp" }, "America/Los_Angeles").networkType,
    "datacenter",
  );
  assert.notEqual(
    evaluateIpRisk({ ...base, org: "Novhost ISP", isp: "Novhost" }, "America/Los_Angeles").networkType,
    "datacenter",
  );
  assert.equal(
    evaluateIpRisk({ ...base, org: "NTT East Communications", isp: "NTT East", isHosting: false }, "America/Los_Angeles").networkType,
    "residential",
  );
  assert.equal(
    evaluateIpRisk({ ...base, org: "PCCW-HKT DataCom", isp: "PCCW-HKT", isHosting: false }, "America/Los_Angeles").networkType,
    "residential",
  );
  assert.equal(
    evaluateIpRisk({ ...base, asn: null, org: null, isp: null, isHosting: false, isProxy: false }, "America/Los_Angeles").riskLevel,
    "unknown",
  );
  assert.equal(
    evaluateIpRisk({ ...base, asn: "AS99999", org: null, isp: null, isHosting: null, isProxy: null }, "America/Los_Angeles").riskLevel,
    "unknown",
  );
  assert.equal(
    evaluateIpRisk({ ...base, asn: "AS99999", org: null, isp: null, isHosting: null, isProxy: null }, "America/Los_Angeles").score,
    null,
  );
  assert.notEqual(
    evaluateIpRisk({ ...base, org: "Example BT Transit", isp: "BT Transit" }, "America/Los_Angeles").networkType,
    "residential",
  );

  // Timezone alias normalization & invalid tz rejection
  assert.equal(normalizeIanaTimezone("Asia/Calcutta"), "Asia/Kolkata");
  assert.equal(normalizeIanaTimezone("Europe/Kiev"), "Europe/Kyiv");
  assert.equal(normalizeIanaTimezone("hello"), null);
  assert.equal(normalizeIanaTimezone("+08:00"), null);
  assert.equal(normalizeIanaTimezone("-05:00"), null);
  assert.equal(
    evaluateIpRisk({ ...base, timezone: "Asia/Kolkata", org: "Example Telecom", isHosting: false }, "Asia/Calcutta").timezoneConsistent,
    true,
  );
  assert.equal(
    evaluateIpRisk({ ...base, timezone: "Asia/Kolkata", org: "Example Telecom", isHosting: false }, "hello").timezoneConsistent,
    null,
  );

  // Residential IP timezone mismatch must not claim hosting signals in payment detail
  const resMismatch = evaluateIpRisk(
    { ...base, org: "Comcast Cable", isp: "Comcast Cable", isHosting: false, isProxy: false },
    "Asia/Shanghai",
  );
  assert.doesNotMatch(resMismatch.scenarios[1].detailEn, /hosting signals/i);
  assert.doesNotMatch(resMismatch.scenarios[1].detailZh, /机房特征/);
});

test("evaluateIpRisk reports undetected public exit honestly for local fallback", () => {
  const result = evaluateIpRisk(
    {
      ip: "",
      ipVersion: "unknown",
      country: null,
      countryCode: null,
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
      isLocalFallback: true,
    },
    "Asia/Shanghai",
  );
  assert.equal(result.riskLevel, "unknown");
  assert.equal(result.score, null);
  assert.match(result.riskLabelZh, /未检测到公网出口/);
  assert.match(result.riskLabelEn, /Not Detected/);
});

test("IP check UI localizes English guides, restores evidence bullets, and handles error states cleanly", () => {
  const pageSrc = readFileSync(resolve(siteDir, "components", "IpCheckPage.tsx"), "utf8");
  const clientSrc = readFileSync(resolve(siteDir, "components", "IpCheckClient.tsx"), "utf8");
  const cssSrc = readFileSync(resolve(siteDir, "app", "public-ip-check.css"), "utf8");

  const guidesBlock = pageSrc.match(/const RELATED_GUIDES[\s\S]*?en:\s*\[([\s\S]*?)\],\s*\};/);
  assert.ok(guidesBlock, "Expected localized English RELATED_GUIDES");
  assert.doesNotMatch(guidesBlock[1], /\/zh\/guides\//);
  assert.match(guidesBlock[1], /\/en\/guides\//);
  assert.match(pageSrc, /og-image\.png/);
  assert.match(pageSrc, /"x-default": `\$\{siteUrl\}\/en\/ip-check`/);

  assert.match(clientSrc, /setData\(null\)/);
  assert.match(clientSrc, /role="alert"/);
  assert.match(clientSrc, /aria-invalid=/);
  assert.match(clientSrc, /aria-describedby=/);
  assert.match(clientSrc, /Risk score/);
  assert.match(clientSrc, /风险分/);
  assert.match(clientSrc, /SOURCE_LABELS\[intelligence\.source\]\?\./);
  assert.match(cssSrc, /list-style:\s*disc/);
});

test("IP 指南宽表在容器内横向滚动并保留滚动条", () => {
  const css = readFileSync(resolve(appDir, "public-ip-check.css"), "utf8");
  assert.match(css, /\.gs-public-unified\s+\.gs-ip-table-wrap\s*\{[^}]*\boverflow-x:\s*auto\b/);
  assert.match(css, /\.gs-public-unified\s+\.gs-ip-table-wrap\s+table\s*\{[^}]*\bmin-width:\s*600px\b/);
  assert.doesNotMatch(css, /scrollbar-width\s*:\s*none\b/i);
  assert.doesNotMatch(css, /::-webkit-scrollbar\b[^{}]*\{[^}]*(?:display\s*:\s*none|(?:width|height)\s*:\s*0(?:px)?)\b/i);
});

test("清空 IP 输入时同步取消无效输入标记", () => {
  const client = readFileSync(resolve(siteDir, "components", "IpCheckClient.tsx"), "utf8");
  const clearButton = client.match(/className="gs-ip-clear-btn"[\s\S]*?<\/button>/)?.[0] ?? "";
  assert.match(clearButton, /aria-label=\{isEn \? "Clear IP input" : "清空输入"\}/);
  assert.match(clearButton, /onClick=\{\(\) => \{\s*setInputIp\(""\);\s*setInvalidInput\(false\);/);
});

test("提交、测本机和重试均拦截重复查询，并先清理复制反馈定时器", () => {
  const client = readFileSync(resolve(siteDir, "components", "IpCheckClient.tsx"), "utf8");
  const callbacks = client.split(/\bconst\s+(?=\w+ = useCallback\()/);
  const reset = callbacks.find((block) => block.startsWith("resetCopyIpFeedback = useCallback(")) ?? "";
  assert.match(reset, /window\.clearTimeout\(copyTimerRef\.current\);\s*copyTimerRef\.current = null;/);
  assert.match(reset, /copyTimerRef\.current = null;\s*\}\s*setCopyIpStatus\("idle"\);/);
  for (const name of ["handleSubmit", "handleCheckSelf", "handleRetry"]) {
    const handler = callbacks.find((block) => block.startsWith(name + " = useCallback(")) ?? "";
    assert.match(handler, /if \(loading\) return;[\s\S]*resetCopyIpFeedback\(\);[\s\S]*setQueryTarget\(/, name);
    assert.match(handler, /\[[^\]]*\bloading\b[^\]]*\]/, name);
  }
});

test("IP 检测先检查客户端和全局额度，拒绝请求时不扣减任一额度", () => {
  const route = readFileSync(resolve(appDir, "api", "ip-check", "route.ts"), "utf8");
  const quota = route.match(/function tryConsumeQuota\([\s\S]*?\n\}/)?.[0] ?? "";
  const [check, record] = quota.split("return false;");
  assert.match(check, /recent\.length >= perClientLimit\s*\|\|\s*globalTimestamps\.length >= GLOBAL_MAX_PER_WINDOW/);
  assert.doesNotMatch(check, /\.push\(\s*now\s*\)/);
  assert.match(record, /recent\.push\(now\);\s*clientBuckets\.set\(bucketKey, recent\);/);
  assert.match(record, /globalTimestamps\.push\(now\);\s*return true;/);
  assert.match(route, /if \(!tryConsumeQuota\(bucketKey, perClientLimit, now\)\)\s*\{[\s\S]*?status: 429/);
});

test("同一 IP 共享上游查询和缓存，各调用方仅在返回副本中补充请求头国家码", () => {
  const lookup = readFileSync(resolve(siteDir, "lib", "ip-lookup.ts"), "utf8");
  const [upstream, caller] = lookup.split("export async function lookupIpIntelligence(");
  const shared = upstream.split("async function lookupViaIpApiIs(")[1] ?? "";
  assert.doesNotMatch(shared, /\bheaderCountryCode\b/);
  assert.match(shared, /country: null,\s*countryCode: null,/);
  assert.match(shared, /ipIntelCache\.get\(cacheKey\)/);
  assert.match(shared, /inFlightLookups\.get\(cacheKey\)/);
  assert.match(shared, /resolveUpstream\(cacheKey\)\.finally\(/);
  assert.match(shared, /inFlightLookups\.set\(cacheKey, lookupPromise\)/);
  assert.match(caller, /customIp\s*\?\s*\{[^}]*headerCountryCode: null/);
  assert.match(caller, /const record = await getSharedRecord\(cacheKey\);\s*return \{\s*\.\.\.record,/);
  assert.match(caller, /country: record\.source === "headers-fallback"\s*\?\s*headerCountryCode\s*:\s*record\.country/);
  assert.match(caller, /countryCode: record\.countryCode \?\? headerCountryCode/);
  assert.doesNotMatch(caller, /record\.country(?:Code)?\s*=(?!=)|ipIntelCache\.set\(/);
});

test("parseIpApiIsResponse handles authenticated nested payloads, flat free-tier payloads, and errors over HTTPS", () => {
  const authenticated = parseIpApiIsResponse({
    ip: "143.198.10.20",
    location: {
      country: "United States",
      country_code: "us",
      city: "Clifton",
      timezone: "America/New_York",
    },
    asn: {
      asn: 14061,
      org: "DigitalOcean, LLC",
      type: "hosting",
    },
    company: {
      name: "DigitalOcean, LLC",
      type: "hosting",
    },
    is_datacenter: true,
    is_proxy: false,
    is_vpn: true,
    is_tor: false,
    is_abuser: false,
    is_mobile: false,
  });
  assert.ok(authenticated);
  assert.equal(authenticated.source, "ipapi.is");
  assert.equal(authenticated.countryCode, "US");
  assert.equal(authenticated.asn, "AS14061");
  assert.equal(authenticated.org, "DigitalOcean, LLC");
  assert.equal(authenticated.isp, "DigitalOcean, LLC");
  assert.equal(authenticated.isHosting, true);
  assert.equal(authenticated.isProxy, true);
  assert.equal(authenticated.isMobile, false);
  assert.equal(authenticated.intelligenceAvailable, true);
  assert.equal(authenticated.isLocalFallback, false);

  const flat = parseIpApiIsResponse(
    {
      ip: "143.198.10.20",
      company: "DigitalOcean, LLC",
      asn: "AS14061 DigitalOcean, LLC",
      city: "Clifton",
      country: "United States",
      timezone: "America/New_York",
    },
    "US",
  );
  assert.ok(flat);
  assert.equal(flat.source, "ipapi.is");
  assert.equal(flat.country, "United States");
  assert.equal(flat.countryCode, "US");
  assert.equal(flat.city, "Clifton");
  assert.equal(flat.timezone, "America/New_York");
  assert.equal(flat.asn, "AS14061");
  assert.equal(flat.org, "DigitalOcean, LLC");
  assert.equal(flat.isHosting, null);
  assert.equal(flat.isProxy, null);
  assert.equal(flat.isMobile, null);

  assert.equal(
    parseIpApiIsResponse({ error: "Rate limit exceeded", ip: "143.198.10.20" }),
    null,
  );
  assert.equal(parseIpApiIsResponse({ country: "United States" }), null);

  const lookupSrc = readFileSync(resolve(siteDir, "lib", "ip-lookup.ts"), "utf8");
  assert.doesNotMatch(lookupSrc, /http:\/\//);
  assert.match(lookupSrc, /https:\/\/api\.ipapi\.is\//);
  assert.match(lookupSrc, /IPAPI_IS_API_KEY/);

  const routeSrc = readFileSync(resolve(siteDir, "app", "api", "ip-check", "route.ts"), "utf8");
  assert.match(routeSrc, /GLOBAL_MAX_PER_WINDOW = 60;/);
});
