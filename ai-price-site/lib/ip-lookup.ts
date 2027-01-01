import "server-only";
import {
  detectIpVersion,
  normalizeAsn,
  type IpIntelligenceRecord,
} from "./ip-risk-evaluator";
import { parseIpApiIsResponse, type IpApiIsResponse } from "./ip-lookup-parsers";
import {
  canonicalizeIp,
  cleanCandidateIp,
  isPrivateOrLoopbackIp,
  isValidPublicIpInput,
} from "./ip-validation";

export { canonicalizeIp, cleanCandidateIp, isPrivateOrLoopbackIp, isValidPublicIpInput };

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const UPSTREAM_TIMEOUT_MS = 3500;

interface CacheEntry {
  expiresAt: number;
  record: IpIntelligenceRecord;
}

const ipIntelCache = new Map<string, CacheEntry>();
const inFlightLookups = new Map<string, Promise<IpIntelligenceRecord>>();

function pruneCache(now: number) {
  for (const [key, entry] of ipIntelCache.entries()) {
    if (entry.expiresAt <= now) {
      ipIntelCache.delete(key);
    }
  }
  while (ipIntelCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ipIntelCache.keys().next().value;
    if (!oldestKey) break;
    ipIntelCache.delete(oldestKey);
  }
}

export function extractClientIpFromHeaders(headers: Headers): {
  ip: string | null;
  headerCountryCode: string | null;
} {
  const headerCountryCode =
    headers.get("cf-ipcountry") ||
    headers.get("x-vercel-ip-country") ||
    headers.get("x-country-code") ||
    null;

  const candidates: string[] = [];

  const cfIp = cleanCandidateIp(headers.get("cf-connecting-ip"));
  if (cfIp) candidates.push(cfIp);

  const realIp = cleanCandidateIp(headers.get("x-real-ip"));
  if (realIp) candidates.push(realIp);

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    // Prefer the right-most public entry when behind trusted proxies to reduce client spoofing exposure.
    const parts = forwardedFor.split(",").map((part) => cleanCandidateIp(part)).filter(Boolean) as string[];
    for (let i = parts.length - 1; i >= 0; i--) {
      candidates.push(parts[i]);
    }
  }

  const publicIp = candidates.find((candidate) => !isPrivateOrLoopbackIp(candidate));
  return {
    ip: publicIp ? canonicalizeIp(publicIp) : null,
    headerCountryCode:
      headerCountryCode && /^[A-Za-z]{2}$/.test(headerCountryCode.trim())
        ? headerCountryCode.trim().toUpperCase()
        : null,
  };
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "User-Agent": "GeoSub-IP-Check/1.0 (+https://geosub.org)",
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

async function lookupViaIpApiIs(
  targetIp: string,
  headerCountryCode: string | null,
): Promise<IpIntelligenceRecord | null> {
  const apiKey = process.env.IPAPI_IS_API_KEY?.trim() || null;
  const params = new URLSearchParams({ q: targetIp });
  if (apiKey) {
    params.set("key", apiKey);
  }
  const url = `https://api.ipapi.is/?${params.toString()}`;
  const data = await fetchJsonWithTimeout<IpApiIsResponse>(url);
  return parseIpApiIsResponse(data, headerCountryCode);
}

async function lookupViaIpWhoIs(targetIp: string): Promise<IpIntelligenceRecord | null> {
  const url = `https://ipwho.is/${encodeURIComponent(targetIp)}`;
  const data = await fetchJsonWithTimeout<{
    success?: boolean;
    ip?: string;
    country?: string;
    country_code?: string;
    city?: string;
    timezone?: { id?: string };
    connection?: { asn?: number; org?: string; isp?: string };
  }>(url);

  if (!data.success || !data.ip) {
    return null;
  }

  return {
    ip: canonicalizeIp(data.ip) ?? data.ip,
    ipVersion: detectIpVersion(data.ip),
    country: data.country || null,
    countryCode: data.country_code || null,
    city: data.city || null,
    timezone: data.timezone?.id || null,
    asn: data.connection?.asn ? `AS${data.connection.asn}` : null,
    org: data.connection?.org || data.connection?.isp || null,
    isp: data.connection?.isp || data.connection?.org || null,
    isHosting: null,
    isProxy: null,
    isMobile: null,
    source: "ipwho.is",
    intelligenceAvailable: true,
    isLocalFallback: false,
  };
}

async function lookupViaIpApiCo(targetIp: string): Promise<IpIntelligenceRecord | null> {
  const url = `https://ipapi.co/${encodeURIComponent(targetIp)}/json/`;
  const data = await fetchJsonWithTimeout<{
    error?: boolean;
    ip?: string;
    country_name?: string;
    country_code?: string;
    city?: string;
    timezone?: string;
    asn?: string;
    org?: string;
  }>(url);

  if (data.error || !data.ip) {
    return null;
  }

  return {
    ip: canonicalizeIp(data.ip) ?? data.ip,
    ipVersion: detectIpVersion(data.ip),
    country: data.country_name || null,
    countryCode: data.country_code || null,
    city: data.city || null,
    timezone: data.timezone || null,
    asn: normalizeAsn(data.asn),
    org: data.org || null,
    isp: data.org || null,
    isHosting: null,
    isProxy: null,
    isMobile: null,
    source: "ipapi.co",
    intelligenceAvailable: true,
    isLocalFallback: false,
  };
}

async function resolveUpstream(
  cacheKey: string,
  headerCountryCode: string | null,
): Promise<IpIntelligenceRecord> {
  const hasIpApiIsKey = Boolean(process.env.IPAPI_IS_API_KEY?.trim());
  const providers: Array<(targetIp: string) => Promise<IpIntelligenceRecord | null>> =
    hasIpApiIsKey
      ? [
          (ip) => lookupViaIpApiIs(ip, headerCountryCode),
          lookupViaIpWhoIs,
          lookupViaIpApiCo,
        ]
      : [
          lookupViaIpWhoIs,
          (ip) => lookupViaIpApiIs(ip, headerCountryCode),
          lookupViaIpApiCo,
        ];
  const now = Date.now();

  for (const provider of providers) {
    try {
      const record = await provider(cacheKey);
      if (record) {
        pruneCache(now);
        const normalizedRecordKey = canonicalizeIp(record.ip) ?? cacheKey;
        const entry = {
          expiresAt: now + CACHE_TTL_MS,
          record,
        };
        ipIntelCache.set(cacheKey, entry);
        if (normalizedRecordKey !== cacheKey) {
          ipIntelCache.set(normalizedRecordKey, entry);
        }
        return record;
      }
    } catch {
      // Fall through to the next provider.
    }
  }

  return {
    ip: cacheKey,
    ipVersion: detectIpVersion(cacheKey),
    country: headerCountryCode,
    countryCode: headerCountryCode,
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
    isLocalFallback: false,
  };
}

export async function lookupIpIntelligence(
  headers: Headers,
  customIp?: string | null,
): Promise<IpIntelligenceRecord> {
  const extracted = customIp
    ? { ip: canonicalizeIp(customIp), headerCountryCode: null }
    : extractClientIpFromHeaders(headers);
  const { ip: cacheKey, headerCountryCode } = extracted;

  if (!cacheKey) {
    return {
      ip: "",
      ipVersion: "unknown",
      country: headerCountryCode,
      countryCode: headerCountryCode,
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
    };
  }

  const now = Date.now();
  const cached = ipIntelCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.record;
  }

  const pending = inFlightLookups.get(cacheKey);
  if (pending) {
    return pending;
  }

  const lookupPromise = resolveUpstream(cacheKey, headerCountryCode).finally(() => {
    inFlightLookups.delete(cacheKey);
  });
  inFlightLookups.set(cacheKey, lookupPromise);
  return lookupPromise;
}
