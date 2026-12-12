import type { IpIntelligenceRecord, IpRiskAssessment } from "./ip-risk-evaluator.ts";
import { getLocalizedRegionName } from "./locale-format.ts";

type Locale = "zh" | "en";
export const targetStoreRegions = ["US", "JP", "TR", "HK", "TW", "GB"] as const;
export type TargetStoreRegion = typeof targetStoreRegions[number];

// Kept client-safe. The unit test checks these destinations against priorityCountries.
const countryPages: Partial<Record<TargetStoreRegion, string>> = { JP: "japan", TR: "turkey" };

export function getStoreRegionHref(locale: Locale, target: TargetStoreRegion | null) {
  const slug = target && countryPages[target];
  return slug ? `/${locale}/countries/${slug}` : `/${locale}/ai-pricing`;
}

export function getStoreRegionName(code: TargetStoreRegion, locale: Locale) {
  return getLocalizedRegionName(code, locale) ?? code;
}

export const storeRegionCaveat = {
  zh: "地区与时区一致仅代表网络出口环境匹配，最终订阅结算仍取决于账号地区、发卡行与平台结算规则。",
  en: "Matching region and timezone only describes the network exit environment. Subscription checkout still depends on the account region, card issuer and platform billing rules.",
};

export function maskDiagnosticIp(ip: string | null | undefined): string {
  if (typeof ip !== "string" || !ip || ip.length > 45 || ip !== ip.trim()) return "[masked]";
  if (!ip.includes(":")) {
    const octets = ip.split(".");
    if (octets.length !== 4 || !octets.every(octet => /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255)) {
      return "[masked]";
    }
    return `${octets[0]}.${octets[1]}.*.*`;
  }

  if (!/^[\da-f:.]+$/i.test(ip)) return "[masked]";
  try {
    // URL's IPv6 parser also validates and canonicalizes a dotted IPv4 tail.
    const host = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
    const [head, tail] = host.split("::");
    const groups = head ? head.split(":") : [];
    if (tail !== undefined) {
      const suffix = tail ? tail.split(":") : [];
      groups.push(...Array(8 - groups.length - suffix.length).fill("0"), ...suffix);
    }
    return `${groups[0]}:${groups[1]}:*:*:*:*:*:*`;
  } catch {
    return "[masked]";
  }
}

function describeMatch(matches: boolean | null, locale: Locale) {
  if (matches === null) return locale === "en" ? "Unknown" : "未知";
  if (matches) return locale === "en" ? "Match" : "一致";
  return locale === "en" ? "Mismatch" : "不一致";
}

export function getIpShareFacts(
  intelligence: IpIntelligenceRecord, assessment: IpRiskAssessment, isCustomQuery: boolean,
  locale: Locale, target: TargetStoreRegion | null,
) {
  const en = locale === "en";
  const unknown = en ? "Unknown" : "未知";
  const code = intelligence.countryCode;
  const countryCode = code && /^[a-z]{2}$/i.test(code) && !/^(xx|zz)$/i.test(code) ? code.toUpperCase() : null;
  const asnDigits = /^(?:AS)?(\d{1,10})$/i.exec(intelligence.asn ?? "")?.[1];
  const asn = asnDigits && Number(asnDigits) <= 4294967295 ? `AS${asnDigits}` : unknown;
  const timezoneLabel = isCustomQuery
    ? (en ? "N/A (custom IP query)" : "不适用（自定义 IP 查询）")
    : describeMatch(assessment.timezoneConsistent, locale);
  return {
    countryCode, asn, timezoneLabel,
    matchLabel: target && describeMatch(countryCode === null ? null : countryCode === target, locale),
    riskLabel: en ? assessment.riskLabelEn : assessment.riskLabelZh,
    networkLabel: en ? assessment.networkTypeLabelEn : assessment.networkTypeLabelZh,
  };
}

export function formatIpDiagnosticShare(
  intelligence: IpIntelligenceRecord, assessment: IpRiskAssessment, isCustomQuery: boolean,
  locale: Locale, target: TargetStoreRegion | null,
) {
  const en = locale === "en";
  const facts = getIpShareFacts(intelligence, assessment, isCustomQuery, locale, target);
  const country = facts.countryCode;
  const countryName = country && getLocalizedRegionName(country, locale);
  const lines = [
    en ? "GeoSub · IP diagnostic summary" : "GeoSub · IP 诊断摘要",
    `IP: ${maskDiagnosticIp(intelligence.ip)}`,
    `${en ? "Risk" : "风险等级"}: ${facts.riskLabel}`,
    `${en ? "Network type" : "网络类型"}: ${facts.networkLabel}`,
    `ASN: ${facts.asn}`,
    `${en ? "Exit country/region" : "出口国家/地区"}: ${countryName ? `${countryName} (${country})` : country ?? (en ? "Unknown" : "未知")}`,
    `${en ? "Browser vs. exit timezone" : "浏览器与出口时区"}: ${facts.timezoneLabel}`,
  ];
  if (target) {
    lines.push(`${en ? "Target store vs. exit" : "目标商店区与出口地区"}: ${getStoreRegionName(target, locale)} (${target}) · ${facts.matchLabel}`,
      storeRegionCaveat[locale]);
  }
  lines.push(`https://geosub.org/${locale}/ip-check`);
  return lines.join("\n");
}
