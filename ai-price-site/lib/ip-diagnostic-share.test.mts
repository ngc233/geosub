import assert from "node:assert/strict";
import test from "node:test";
import { priorityCountries } from "./country-hubs.ts";
import { evaluateIpRisk, type IpIntelligenceRecord, type IpRiskLevel } from "./ip-risk-evaluator.ts";
import {
  formatIpDiagnosticShare, getIpShareFacts, getStoreRegionHref,
  maskDiagnosticIp, storeRegionCaveat, targetStoreRegions,
} from "./ip-diagnostic-share.ts";

const record: IpIntelligenceRecord = {
  ip: "143.198.31.217", ipVersion: "IPv4", countryCode: "US", country: "United States",
  city: "Test City", timezone: "America/Chicago", asn: "AS7922", org: "Residential Cable", isp: null,
  isHosting: false, isMobile: false, isProxy: false, intelligenceAvailable: true, source: "ip-api",
};
const assessment = evaluateIpRisk(record, record.timezone);

test("IPv4 and normalized IPv6 retain only their first two groups, including compressed and mixed forms", () => {
  for (const [ip, masked] of [
    ["143.198.31.217", "143.198.*.*"], ["0.0.0.0", "0.0.*.*"], ["255.255.255.255", "255.255.*.*"],
    ["2001:0DB8:1234:5678:90AB:CDEF:0000:0001", "2001:db8:*:*:*:*:*:*"],
    ["2001:dB8::", "2001:db8:*:*:*:*:*:*"], ["2001::dead:beef", "2001:0:*:*:*:*:*:*"],
    ["::1", "0:0:*:*:*:*:*:*"], ["::", "0:0:*:*:*:*:*:*"],
    ["::2:3:4:5:6:7:8", "0:2:*:*:*:*:*:*"], ["::ffff:192.0.2.128", "0:0:*:*:*:*:*:*"],
    ["2001:db8:1:2:3:4:192.0.2.128", "2001:db8:*:*:*:*:*:*"],
  ]) {
    assert.equal(maskDiagnosticIp(ip), masked);
    const card = formatIpDiagnosticShare({ ...record, ip }, assessment, false, "en", null);
    assert.ok(card.includes(`IP: ${masked}\n`));
    assert.ok(!card.includes(ip), ip);
  }
});

test("missing, ambiguous and malformed addresses fail closed", () => {
  for (const ip of [
    null, undefined, "", "Unavailable", "256.0.0.1", "1.2.3", "1.2.3.4.5", "01.2.3.4", "-1.2.3.4",
    "0x7f.0.0.1", " 10.0.0.1", "8.8.8.8:443", "1.2.3.4\nASN", "1::2::3", "2001:db8:",
    "1:2:3:4:5:6:7", "1:2:3:4:5:6:7:8:9", "2001:abcd0::1", "fe80::a%eth0", "[::1]:80",
    "2001:db8::/32", "https://[::1]", "::ffff:999.2.3.4", "[2001:db8::1]", "1.2.3.4,8.8.8.8",
  ]) {
    assert.equal(maskDiagnosticIp(ip), "[masked]", String(ip));
    const card = formatIpDiagnosticShare({ ...record, ip: ip ?? "" }, assessment, true, "en", null);
    assert.ok(card.includes("IP: [masked]\n"));
    if (ip) assert.ok(!card.includes(ip), ip);
  }
});

test("both query modes and languages use the evaluator's exact five risk labels and network labels", () => {
  const tiers: [IpRiskLevel, Partial<IpIntelligenceRecord>][] = [
    ["low", {}], ["moderate_low", { org: "Independent Hosting", isHosting: true }],
    ["medium", { asn: "AS14061" }], ["high", { asn: "AS14061", isProxy: true }],
    ["unknown", { intelligenceAvailable: false, asn: null }],
  ];
  for (const [level, overrides] of tiers) {
    const source = { ...record, ...overrides };
    for (const custom of [false, true]) {
      const result = evaluateIpRisk(source, custom ? null : source.timezone);
      assert.equal(result.riskLevel, level);
      for (const locale of ["en", "zh"] as const) {
        const en = locale === "en";
        const card = formatIpDiagnosticShare(source, result, custom, locale, "US");
        assert.ok(card.includes(en ? result.riskLabelEn : result.riskLabelZh));
        assert.ok(card.includes(en ? result.networkTypeLabelEn : result.networkTypeLabelZh));
        assert.ok(card.includes(`ASN: ${source.asn ?? (en ? "Unknown" : "未知")}`));
        assert.ok(card.includes(custom ? (en ? "N/A (custom IP query)" : "不适用（自定义 IP 查询）")
          : (en ? "Browser vs. exit timezone: Match" : "浏览器与出口时区: 一致")));
        assert.ok(card.includes(storeRegionCaveat[locale]));
        assert.ok(card.endsWith(`https://geosub.org/${locale}/ip-check`));
      }
    }
  }
});

test("store countries match, differ or stay unknown independently of browser timezone", () => {
  assert.deepEqual(targetStoreRegions, ["US", "JP", "TR", "HK", "TW", "GB"]);
  for (const target of targetStoreRegions) {
    for (const locale of ["zh", "en"] as const) {
      const en = locale === "en";
      for (const [code, expected] of [[target.toLowerCase(), en ? "Match" : "一致"], ["CA", en ? "Mismatch" : "不一致"],
        [null, en ? "Unknown" : "未知"], ["", en ? "Unknown" : "未知"]] as const) {
        const src = { ...record, countryCode: code };
        const facts = getIpShareFacts(src, assessment, false, locale, target);
        assert.equal(facts.matchLabel, expected);
        assert.ok(formatIpDiagnosticShare(src, assessment, false, locale, target).includes(`(${target}) · ${expected}`));
      }
      const entry = priorityCountries.find(country => country.code === target);
      assert.equal(getStoreRegionHref(locale, target), entry ? `/${locale}/countries/${entry.slug}` : `/${locale}/ai-pricing`);
    }
  }
  assert.equal(getStoreRegionHref("en", null), "/en/ai-pricing");
  for (const timezoneConsistent of [true, false, null]) {
    const result = { ...assessment, timezoneConsistent };
    const local = getIpShareFacts(record, result, false, "en", "JP");
    assert.equal(local.matchLabel, "Mismatch");
    assert.equal(local.timezoneLabel, timezoneConsistent === null ? "Unknown" : timezoneConsistent ? "Match" : "Mismatch");
    assert.equal(getIpShareFacts(record, result, true, "en", "JP").timezoneLabel, "N/A (custom IP query)");
  }
});

test("sharing excludes free-form provider metadata, raw addresses and unselected target information", () => {
  const secret = record.ip;
  const src = { ...record, countryCode: secret, country: secret, asn: `AS123 ${secret}`, timezone: secret,
    city: secret, isp: secret, org: secret };
  const card = formatIpDiagnosticShare(src, assessment, true, "en", null);
  assert.ok(card.includes("Exit country/region: Unknown"));
  assert.ok(card.includes("ASN: Unknown"));
  assert.ok(!card.includes(secret));
  assert.ok(!card.includes("Target store"));
  assert.equal(getIpShareFacts(src, assessment, true, "en", null).matchLabel, null);
});
