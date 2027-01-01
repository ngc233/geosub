import { isIP } from "node:net";

const IANA_TIMEZONE_ALIASES: Record<string, string> = {
  "asia/calcutta": "Asia/Kolkata",
  "asia/katmandu": "Asia/Kathmandu",
  "asia/saigon": "Asia/Ho_Chi_Minh",
  "asia/rangoon": "Asia/Yangon",
  "asia/chongqing": "Asia/Shanghai",
  "asia/chungking": "Asia/Shanghai",
  "asia/harbin": "Asia/Shanghai",
  "asia/kashgar": "Asia/Urumqi",
  "asia/macao": "Asia/Macau",
  "asia/ujung_pandang": "Asia/Makassar",
  "europe/kiev": "Europe/Kyiv",
  "europe/uzhgorod": "Europe/Kyiv",
  "europe/zaporozhye": "Europe/Kyiv",
  "america/buenos_aires": "America/Argentina/Buenos_Aires",
  "america/catamarca": "America/Argentina/Catamarca",
  "america/cordoba": "America/Argentina/Cordoba",
  "america/jujuy": "America/Argentina/Jujuy",
  "america/mendoza": "America/Argentina/Mendoza",
  "america/indianapolis": "America/Indiana/Indianapolis",
  "america/louisville": "America/Kentucky/Louisville",
  "america/montreal": "America/Toronto",
  "pacific/samoa": "Pacific/Pago_Pago",
  "etc/utc": "UTC",
  "etc/gmt": "UTC",
  "etc/uct": "UTC",
  gmt: "UTC",
  utc: "UTC",
};

export function cleanCandidateIp(raw: string | null): string | null {
  if (!raw) return null;
  let trimmed = raw.trim();
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    trimmed = trimmed.slice(1, -1);
  }
  if (!trimmed || trimmed.length > 64) return null;
  if (/^[0-9a-fA-F:.]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) return null;
    octets.push(value);
  }
  return [octets[0], octets[1], octets[2], octets[3]];
}

function isPrivateOrReservedIpv4Octets(octets: [number, number, number, number]): boolean {
  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // Link-local 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // Private 172.16.0.0/12
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF protocol / TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return true; // Deprecated 6to4 relay 192.88.99.0/24
  if (a === 192 && b === 168) return true; // Private 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast 224.0.0.0/4 & reserved 240.0.0.0/4
  return false;
}

function hextetsToIpv4(hi: number, lo: number): [number, number, number, number] {
  return [(hi >>> 8) & 0xff, hi & 0xff, (lo >>> 8) & 0xff, lo & 0xff];
}

function expandIpv6ToHextets(ip: string): number[] | null {
  let working = ip.toLowerCase();

  // Convert trailing dotted IPv4 segment (if any) into two 16-bit hextets.
  const lastColon = working.lastIndexOf(":");
  if (lastColon !== -1 && working.includes(".")) {
    const ipv4Part = working.slice(lastColon + 1);
    const octets = parseIpv4Octets(ipv4Part);
    if (!octets) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = working.split("::");
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];

  let groups: string[];
  if (halves.length === 2) {
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...Array<string>(missing).fill("0"), ...right];
  } else {
    if (left.length !== 8) return null;
    groups = left;
  }

  const hextets: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    hextets.push(Number.parseInt(group, 16));
  }
  return hextets.length === 8 ? hextets : null;
}

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const normalized = cleanCandidateIp(ip)?.toLowerCase();
  if (!normalized || normalized === "localhost") return true;

  const family = isIP(normalized);
  if (family === 4) {
    const octets = parseIpv4Octets(normalized);
    if (!octets) return true;
    return isPrivateOrReservedIpv4Octets(octets);
  }

  if (family === 6) {
    const hextets = expandIpv6ToHextets(normalized);
    if (!hextets) return true;
    const [h0, h1, h2, h3, h4, h5, h6, h7] = hextets;

    const isAllZero = hextets.every((h) => h === 0);
    if (isAllZero) return true; // Unspecified ::/128

    const isLoopback = h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0 && h6 === 0 && h7 === 1;
    if (isLoopback) return true; // Loopback ::1/128

    // IPv4-mapped IPv6 ::ffff:0:0/96 (handles compressed, expanded & hex forms)
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
      return isPrivateOrReservedIpv4Octets(hextetsToIpv4(h6, h7));
    }

    // IPv4-translated IPv6 ::ffff:0:0:0/96
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0xffff && h5 === 0) {
      return isPrivateOrReservedIpv4Octets(hextetsToIpv4(h6, h7));
    }

    // Deprecated IPv4-compatible IPv6 ::/96
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
      return isPrivateOrReservedIpv4Octets(hextetsToIpv4(h6, h7));
    }

    // NAT64 well-known prefix 64:ff9b::/96
    if (h0 === 0x0064 && h1 === 0xff9b && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
      return isPrivateOrReservedIpv4Octets(hextetsToIpv4(h6, h7));
    }

    // NAT64 local-use prefix 64:ff9b:1::/48
    if (h0 === 0x0064 && h1 === 0xff9b && h2 === 0x0001) return true;

    // 6to4 prefix 2002::/16 carrying embedded IPv4 in h1:h2
    if (h0 === 0x2002) {
      return isPrivateOrReservedIpv4Octets(hextetsToIpv4(h1, h2));
    }

    if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) return true; // Discard 100::/64
    if (h0 === 0x2001 && h1 === 0x0000) return true; // Teredo 2001::/32
    if (h0 === 0x2001 && h1 === 0x0002 && h2 === 0) return true; // Benchmarking 2001:2::/48
    if (h0 === 0x2001 && (h1 & 0xfff0) === 0x0010) return true; // ORCHID 2001:10::/28
    if (h0 === 0x2001 && h1 === 0x0db8) return true; // Documentation 2001:db8::/32
    if (h0 === 0x3fff && (h1 & 0xf000) === 0x0000) return true; // Documentation 3fff::/20 (RFC 9637)
    if (h0 === 0x5f00) return true; // SRv6 SIDs 5f00::/16 (RFC 9602)
    if (h0 >= 0xfc00 && h0 <= 0xfdff) return true; // Unique local fc00::/7
    if ((h0 & 0xffc0) === 0xfe80) return true; // Link-local fe80::/10
    if ((h0 & 0xffc0) === 0xfec0) return true; // Deprecated site-local fec0::/10
    if ((h0 & 0xff00) === 0xff00) return true; // Multicast ff00::/8
    return false;
  }

  return true;
}

export function canonicalizeIp(raw: string): string | null {
  const cleaned = cleanCandidateIp(raw);
  if (!cleaned) return null;
  const family = isIP(cleaned);
  if (family === 4) {
    return cleaned;
  }
  if (family === 6) {
    const hextets = expandIpv6ToHextets(cleaned);
    if (!hextets) return null;
    // Unwrap valid IPv4-mapped IPv6 to dotted IPv4 for upstream lookup & cache keys
    if (
      hextets[0] === 0 &&
      hextets[1] === 0 &&
      hextets[2] === 0 &&
      hextets[3] === 0 &&
      hextets[4] === 0 &&
      hextets[5] === 0xffff
    ) {
      return hextetsToIpv4(hextets[6], hextets[7]).join(".");
    }
    try {
      return new URL(`http://[${cleaned}]/`).hostname.slice(1, -1).toLowerCase();
    } catch {
      return cleaned.toLowerCase();
    }
  }
  return null;
}

export function isValidPublicIpInput(raw: string): string | null {
  const cleaned = cleanCandidateIp(raw);
  if (!cleaned) return null;
  if (isIP(cleaned) === 0) return null;
  if (isPrivateOrLoopbackIp(cleaned)) return null;
  return canonicalizeIp(cleaned);
}

export function normalizeIanaTimezone(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return null;
  if (/^[+-]\d{2}:?\d{2}$/.test(trimmed)) return null;
  const aliased = IANA_TIMEZONE_ALIASES[trimmed.toLowerCase()];
  if (aliased) return aliased;

  try {
    const resolved = new Intl.DateTimeFormat("en-US", { timeZone: trimmed }).resolvedOptions().timeZone;
    if (!resolved) return null;
    const normalized = IANA_TIMEZONE_ALIASES[resolved.toLowerCase()] ?? resolved;
    if (normalized !== "UTC" && !normalized.includes("/")) return null;
    return normalized;
  } catch {
    return null;
  }
}
