import { NextRequest, NextResponse } from "next/server";
import {
  getUtcStatDate,
  normalizeAggregatePagePath,
} from "../../../lib/aggregate-page-views";
import {
  isValidPartnerClickPlacement,
  PARTNER_CLICK_METRIC,
  PARTNER_CLICK_PLACEMENT_LABELS,
  PARTNER_CLICK_SOURCE,
} from "../../../lib/partner-click-tracking";
import { prisma } from "../../../lib/prisma";

const MAX_REQUEST_BYTES = 1024;
const CLICK_WINDOW_MS = 60_000;
const CLICK_GLOBAL_LIMIT_PER_WINDOW = 300;
const CLICK_PLACEMENT_LIMIT_PER_WINDOW = 120;

const clickWindowState = new Map<string, { count: number; startedAt: number }>();

function allowPartnerClickWrite(placement: string, now = Date.now()) {
  for (const [key, limit] of [
    ["global", CLICK_GLOBAL_LIMIT_PER_WINDOW],
    [`placement:${placement}`, CLICK_PLACEMENT_LIMIT_PER_WINDOW],
  ] as const) {
    const current = clickWindowState.get(key);
    if (!current || current.startedAt <= now - CLICK_WINDOW_MS) {
      clickWindowState.set(key, { count: 1, startedAt: now });
      continue;
    }
    if (current.count >= limit) {
      return false;
    }
    current.count += 1;
  }

  return true;
}

function getBrowserRequestOrigin(request: NextRequest) {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || request.headers.get("host");
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol = forwardedProtocol || request.nextUrl.protocol.replace(":", "");

  if (!host || (protocol !== "http" && protocol !== "https")) return null;

  try {
    return new URL(`${protocol}://${host}`).origin;
  } catch {
    return null;
  }
}

function isSameOriginBrowserRequest(request: NextRequest, pagePath: string) {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  const referer = request.headers.get("referer");
  const requestOrigin = getBrowserRequestOrigin(request);

  if (
    !requestOrigin ||
    origin !== requestOrigin ||
    fetchSite !== "same-origin" ||
    !referer
  ) {
    return false;
  }

  try {
    const refererUrl = new URL(referer);
    return (
      refererUrl.origin === requestOrigin &&
      normalizeAggregatePagePath(refererUrl.pathname) === pagePath
    );
  } catch {
    return false;
  }
}

function buildDailyStatInput(
  statDate: Date,
  dimensionType: "global" | "partner_placement" | "page",
  dimensionKey: string,
) {
  return {
    statDate,
    metricKey: PARTNER_CLICK_METRIC,
    dimensionType,
    dimensionKey,
  };
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }

  let rawPayload: string;
  try {
    rawPayload = await request.text();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  if (new TextEncoder().encode(rawPayload).byteLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawPayload);
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const record = payload as { placement?: unknown; pagePath?: unknown } | null;
  const placement = record?.placement;
  const pagePath = normalizeAggregatePagePath(record?.pagePath);

  if (!isValidPartnerClickPlacement(placement) || !pagePath || !isSameOriginBrowserRequest(request, pagePath)) {
    return NextResponse.json({ error: "Invalid partner click." }, { status: 400 });
  }

  if (!allowPartnerClickWrite(placement)) {
    return new NextResponse(null, { status: 202 });
  }

  const statDate = getUtcStatDate();
  const metadata = {
    generatedBy: PARTNER_CLICK_SOURCE,
    storage: "daily_aggregate_only",
    identifiers: "none",
    timezone: "UTC",
  };

  try {
    await prisma.$transaction([
      prisma.dailyStat.upsert({
        where: {
          statDate_metricKey_dimensionType_dimensionKey: buildDailyStatInput(
            statDate,
            "global",
            "global",
          ),
        },
        update: { metricValue: { increment: 1 } },
        create: {
          ...buildDailyStatInput(statDate, "global", "global"),
          metricValue: 1,
          label: "合作推广外链点击总量",
          metadata,
        },
      }),
      prisma.dailyStat.upsert({
        where: {
          statDate_metricKey_dimensionType_dimensionKey: buildDailyStatInput(
            statDate,
            "partner_placement",
            placement,
          ),
        },
        update: { metricValue: { increment: 1 } },
        create: {
          ...buildDailyStatInput(statDate, "partner_placement", placement),
          metricValue: 1,
          label: PARTNER_CLICK_PLACEMENT_LABELS[placement],
          metadata,
        },
      }),
      prisma.dailyStat.upsert({
        where: {
          statDate_metricKey_dimensionType_dimensionKey: buildDailyStatInput(
            statDate,
            "page",
            pagePath,
          ),
        },
        update: { metricValue: { increment: 1 } },
        create: {
          ...buildDailyStatInput(statDate, "page", pagePath),
          metricValue: 1,
          label: pagePath,
          metadata,
        },
      }),
    ]);
  } catch {
    globalThis.console?.warn("Partner click tracking unavailable; skipping aggregate write.");
    return new NextResponse(null, { status: 202 });
  }

  return new NextResponse(null, { status: 204 });
}
