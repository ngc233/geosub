import {
  detectIpVersion,
  normalizeAsn,
  type IpIntelligenceRecord,
} from "./ip-risk-evaluator.ts";
import { canonicalizeIp } from "./ip-validation.ts";

export interface IpApiIsResponse {
  error?: string | boolean;
  ip?: string;
  country?: string;
  country_code?: string;
  city?: string;
  timezone?: string;
  location?: {
    country?: string;
    country_code?: string;
    city?: string;
    timezone?: string;
  };
  asn?:
    | number
    | string
    | {
        asn?: number | string;
        org?: string;
        type?: string;
      };
  company?:
    | string
    | {
        name?: string;
        type?: string;
      };
  is_datacenter?: boolean;
  is_proxy?: boolean;
  is_vpn?: boolean;
  is_tor?: boolean;
  is_abuser?: boolean;
  is_mobile?: boolean;
}

function nonEmpty(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeCountryCode(
  ...candidates: Array<string | null | undefined>
): string | null {
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const normalized = candidate.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(normalized)) {
      return normalized;
    }
  }
  return null;
}

export function parseIpApiIsResponse(
  data: IpApiIsResponse,
  fallbackCountryCode: string | null = null,
): IpIntelligenceRecord | null {
  if (data.error || !nonEmpty(data.ip)) {
    return null;
  }

  const rawIp = data.ip!.trim();
  const ip = canonicalizeIp(rawIp) ?? rawIp;

  const country = nonEmpty(data.location?.country) ?? nonEmpty(data.country);
  const countryCode = normalizeCountryCode(
    data.location?.country_code,
    data.country_code,
    fallbackCountryCode,
  );
  const city = nonEmpty(data.location?.city) ?? nonEmpty(data.city);
  const timezone = nonEmpty(data.location?.timezone) ?? nonEmpty(data.timezone);

  const asnObject =
    typeof data.asn === "object" && data.asn !== null ? data.asn : null;
  const rawAsn: string | null = asnObject
    ? asnObject.asn !== undefined && asnObject.asn !== null
      ? String(asnObject.asn)
      : null
    : typeof data.asn === "number"
      ? String(data.asn)
      : typeof data.asn === "string"
        ? data.asn
        : null;
  const asn = normalizeAsn(rawAsn);

  const companyObject =
    typeof data.company === "object" && data.company !== null
      ? data.company
      : null;
  const companyName =
    typeof data.company === "string"
      ? nonEmpty(data.company)
      : nonEmpty(companyObject?.name);
  const asnOrg = nonEmpty(asnObject?.org);

  const org = companyName ?? asnOrg;
  const isp = asnOrg ?? companyName;

  const asnType = nonEmpty(asnObject?.type)?.toLowerCase() ?? null;
  const companyType = nonEmpty(companyObject?.type)?.toLowerCase() ?? null;

  const isHosting =
    typeof data.is_datacenter === "boolean"
      ? data.is_datacenter
      : asnType === "hosting" || companyType === "hosting"
        ? true
        : null;

  const hasProxyFlag = [
    data.is_proxy,
    data.is_vpn,
    data.is_tor,
    data.is_abuser,
  ].some((flag) => typeof flag === "boolean");
  const isProxy = hasProxyFlag
    ? Boolean(data.is_proxy || data.is_vpn || data.is_tor || data.is_abuser)
    : null;

  const isMobile =
    typeof data.is_mobile === "boolean" ? data.is_mobile : null;

  return {
    ip,
    ipVersion: detectIpVersion(ip),
    country,
    countryCode,
    city,
    timezone,
    asn,
    org,
    isp,
    isHosting,
    isProxy,
    isMobile,
    source: "ipapi.is",
    intelligenceAvailable: true,
    isLocalFallback: false,
  };
}
