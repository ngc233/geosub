import "server-only";
import {
  detectIpVersion,
  normalizeAsn,
  type IpIntelligenceRecord,
} from "./ip-risk-evaluator";

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const UPSTREAM_TIMEOUT_MS = 3500;

interface CacheEntry {
  expiresAt: number;
  record: IpIntelligenceRecord;
}

const ipIntelCache = new Map<string, CacheEntry>();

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

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase().replace(/^::ffff:/, "");
  if (!normalized) return true;
  if (
    normalized === "::1" ||
    normalized === "localhost" ||
    normalized.startsWith("fe80:") ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd")
  ) {
    return true;
  }

  const ipv4Match = normalized.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

function cleanCandidateIp(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^\[|\]$/g, "").replace(/^::ffff:/i, "");
  if (!trimmed || trimmed.length > 64) return null;
  if (/^[0-9a-fA-F:.]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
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
    for (const part of forwardedFor.split(",")) {
      const cleaned = cleanCandidateIp(part);
      if (cleaned) candidates.push(cleaned);
    }
  }

  const publicIp = candidates.find((candidate) => !isPrivateOrLoopbackIp(candidate));
  return {
    ip: publicIp ?? null,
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

async function lookupViaIpApi(targetIp: string | null): Promise<IpIntelligenceRecord | null> {
  const path = targetIp ? encodeURIComponent(targetIp) : "";
  const url = `http://ip-api.com/json/${path}?fields=status,country,countryCode,city,timezone,isp,org,as,hosting,proxy,mobile,query`;
  const data = await fetchJsonWithTimeout<{
    status?: string;
    country?: string;
    countryCode?: string;
    city?: string;
    timezone?: string;
    isp?: string;
    org?: string;
    as?: string;
    hosting?: boolean;
    proxy?: boolean;
    mobile?: boolean;
    query?: string;
  }>(url);

  if (data.status !== "success" || !data.query) {
    return null;
  }

  return {
    ip: data.query,
    ipVersion: detectIpVersion(data.query),
    country: data.country || null,
    countryCode: data.countryCode || null,
    city: data.city || null,
    timezone: data.timezone || null,
    asn: normalizeAsn(data.as),
    org: data.org || data.isp || null,
    isp: data.isp || data.org || null,
    isHosting: typeof data.hosting === "boolean" ? data.hosting : null,
    isProxy: typeof data.proxy === "boolean" ? data.proxy : null,
    isMobile: typeof data.mobile === "boolean" ? data.mobile : null,
    source: "ip-api",
    intelligenceAvailable: true,
    isLocalFallback: !targetIp,
  };
}

async function lookupViaIpWhoIs(targetIp: string | null): Promise<IpIntelligenceRecord | null> {
  const path = targetIp ? encodeURIComponent(targetIp) : "";
  const url = `https://ipwho.is/${path}`;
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
    ip: data.ip,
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
    isLocalFallback: !targetIp,
  };
}

async function lookupViaIpApiCo(targetIp: string | null): Promise<IpIntelligenceRecord | null> {
  const url = targetIp
    ? `https://ipapi.co/${encodeURIComponent(targetIp)}/json/`
    : "https://ipapi.co/json/";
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
    ip: data.ip,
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
    isLocalFallback: !targetIp,
  };
}

export function isValidPublicIpInput(raw: string): string | null {
  const cleaned = cleanCandidateIp(raw);
  if (!cleaned) return null;

  // Validate IPv4 octets 0-255
  if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    if (parts.length !== 4) return null;
    for (const part of parts) {
      if (!/^\d{1,3}$/.test(part)) return null;
      const num = Number(part);
      if (num < 0 || num > 255) return null;
    }
  } else if (cleaned.includes(":")) {
    // Basic IPv6 structural validation
    if (!/^[0-9a-fA-F:]+$/.test(cleaned) || cleaned.split("::").length > 2) {
      return null;
    }
  } else {
    return null;
  }

  if (isPrivateOrLoopbackIp(cleaned)) return null;
  return cleaned;
}

export async function lookupIpIntelligence(
  headers: Headers,
  customIp?: string | null,
): Promise<IpIntelligenceRecord> {
  const extracted = customIp
    ? { ip: customIp, headerCountryCode: null }
    : extractClientIpFromHeaders(headers);
  const { ip: extractedIp, headerCountryCode } = extracted;
  const now = Date.now();

  if (extractedIp) {
    const cached = ipIntelCache.get(extractedIp);
    if (cached && cached.expiresAt > now) {
      return cached.record;
    }
  }

  const providers = [lookupViaIpApi, lookupViaIpWhoIs, lookupViaIpApiCo];

  for (const provider of providers) {
    try {
      const record = await provider(extractedIp);
      if (record) {
        pruneCache(now);
        ipIntelCache.set(record.ip, {
          expiresAt: now + CACHE_TTL_MS,
          record,
        });
        return record;
      }
    } catch {
      // Fall through to the next provider.
    }
  }

  return {
    ip: extractedIp ?? "Unavailable",
    ipVersion: detectIpVersion(extractedIp),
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
    isLocalFallback: !extractedIp,
  };
}
