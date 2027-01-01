import { NextRequest, NextResponse } from "next/server";
import {
  extractClientIpFromHeaders,
  isValidPublicIpInput,
  lookupIpIntelligence,
} from "../../../lib/ip-lookup";
import { evaluateIpRisk } from "../../../lib/ip-risk-evaluator";
import { normalizeIanaTimezone } from "../../../lib/ip-validation";

export const dynamic = "force-dynamic";

const WINDOW_MS = 60_000;
const CUSTOM_QUERY_MAX_PER_WINDOW = 30;
const SELF_QUERY_MAX_PER_WINDOW = 60;
const GLOBAL_MAX_PER_WINDOW = 60;
const MAX_RATE_LIMIT_KEYS = 1000;

const clientBuckets = new Map<string, number[]>();
let globalTimestamps: number[] = [];

function tryConsumeQuota(
  bucketKey: string,
  perClientLimit: number,
  now: number,
): boolean {
  const cutoff = now - WINDOW_MS;
  for (const [key, timestamps] of clientBuckets) {
    const fresh = timestamps.filter((ts) => ts > cutoff);
    if (fresh.length === 0) {
      clientBuckets.delete(key);
    } else if (fresh.length !== timestamps.length) {
      clientBuckets.set(key, fresh);
    }
  }
  globalTimestamps = globalTimestamps.filter((ts) => ts > cutoff);

  const recent = clientBuckets.get(bucketKey) ?? [];
  if (recent.length >= perClientLimit || globalTimestamps.length >= GLOBAL_MAX_PER_WINDOW) {
    return false;
  }

  while (clientBuckets.size >= MAX_RATE_LIMIT_KEYS && !clientBuckets.has(bucketKey)) {
    const oldestKey = clientBuckets.keys().next().value;
    if (!oldestKey) break;
    clientBuckets.delete(oldestKey);
  }

  // 两个窗口都允许时才同步记账，避免被拒绝的请求扣减另一方的配额。
  recent.push(now);
  clientBuckets.set(bucketKey, recent);
  globalTimestamps.push(now);
  return true;
}

export async function GET(request: NextRequest) {
  const rawCustomIp = request.nextUrl.searchParams.get("ip")?.trim() || null;
  const rawTimezone = request.nextUrl.searchParams.get("tz") ?? null;
  const clientTimezone = normalizeIanaTimezone(rawTimezone);
  const now = Date.now();
  const clientKey = extractClientIpFromHeaders(request.headers).ip ?? "local";

  let validatedCustomIp: string | null = null;
  if (rawCustomIp) {
    validatedCustomIp = isValidPublicIpInput(rawCustomIp);
    if (!validatedCustomIp) {
      return NextResponse.json(
        {
          error: "invalid_ip",
          message: "Please enter a valid public IPv4 or IPv6 address.",
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
          },
        },
      );
    }
  }

  const perClientLimit = validatedCustomIp
    ? CUSTOM_QUERY_MAX_PER_WINDOW
    : SELF_QUERY_MAX_PER_WINDOW;
  const bucketKey = `${validatedCustomIp ? "custom" : "self"}:${clientKey}`;

  if (!tryConsumeQuota(bucketKey, perClientLimit, now)) {
    return NextResponse.json(
      {
        error: "rate_limited",
        message: "Too many IP check requests. Please wait a moment and try again.",
      },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": "60",
        },
      },
    );
  }

  try {
    const intelligence = await lookupIpIntelligence(request.headers, validatedCustomIp);
    const comparedTimezone = validatedCustomIp ? null : clientTimezone;
    const assessment = evaluateIpRisk(intelligence, comparedTimezone);

    return NextResponse.json(
      {
        checkedAt: new Date().toISOString(),
        isCustomQuery: Boolean(validatedCustomIp),
        clientTimezone: comparedTimezone,
        intelligence,
        assessment,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        error: "ip_check_failed",
        message: "IP purity check is temporarily unavailable. Please try again shortly.",
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
