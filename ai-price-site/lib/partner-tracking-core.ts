import {
  getUtcStatDate,
  getUtcStatHourKey,
  normalizeAggregatePagePath,
} from "./aggregate-page-views.ts";
import {
  isValidPartnerClickPlacement,
  PARTNER_CLICK_METRIC,
  PARTNER_CLICK_PLACEMENT_LABELS,
  PARTNER_CLICK_PLACEMENTS,
  PARTNER_CLICK_SOURCE,
  PARTNER_IMPRESSION_METRIC,
  PARTNER_IMPRESSION_SOURCE,
  type PartnerClickPlacement,
  type PartnerTrackingKind,
} from "./partner-click-tracking.ts";

export const PARTNER_TRACKING_MAX_REQUEST_BYTES = 1024;
export const PARTNER_TRACKING_WINDOW_MS = 60_000;

export const PARTNER_RATE_LIMITS: Record<
  PartnerTrackingKind,
  { global: number; placement: number }
> = {
  click: { global: 300, placement: 120 },
  impression: { global: 600, placement: 240 },
};

export interface PartnerPlacementDiagnosticCounters {
  rateLimited: number;
  writeFailed: number;
}

export interface PartnerKindDiagnostics {
  rateLimitedTotal: number;
  writeFailedTotal: number;
  byPlacement: Record<PartnerClickPlacement, PartnerPlacementDiagnosticCounters>;
}

export interface PartnerTrackingDiagnosticsSnapshot {
  startedAt: string;
  clicks: PartnerKindDiagnostics;
  impressions: PartnerKindDiagnostics;
}

interface WindowEntry {
  count: number;
  startedAt: number;
}

/**
 * Two-phase atomic in-process rate limiter.
 * Checks BOTH global and placement quotas before incrementing either,
 * so a saturated placement never consumes global quota for other placements.
 */
export class PartnerTrackingRateLimiter {
  private readonly state = new Map<string, WindowEntry>();
  private readonly windowMs: number;
  private readonly globalLimit: number;
  private readonly placementLimit: number;

  constructor(options: {
    windowMs?: number;
    globalLimit: number;
    placementLimit: number;
  }) {
    this.windowMs = options.windowMs ?? PARTNER_TRACKING_WINDOW_MS;
    this.globalLimit = options.globalLimit;
    this.placementLimit = options.placementLimit;
  }

  allow(placement: PartnerClickPlacement, now = Date.now()): boolean {
    const globalKey = "global";
    const placementKey = `placement:${placement}`;

    const globalEntry = this.readActive(globalKey, now);
    const placementEntry = this.readActive(placementKey, now);

    if (
      (globalEntry && globalEntry.count >= this.globalLimit) ||
      (placementEntry && placementEntry.count >= this.placementLimit)
    ) {
      return false;
    }

    this.increment(globalKey, globalEntry, now);
    this.increment(placementKey, placementEntry, now);
    return true;
  }

  getCount(key: string, now = Date.now()): number {
    return this.readActive(key, now)?.count ?? 0;
  }

  reset(): void {
    this.state.clear();
  }

  private readActive(key: string, now: number): WindowEntry | null {
    const entry = this.state.get(key);
    if (!entry || entry.startedAt <= now - this.windowMs) {
      return null;
    }
    return entry;
  }

  private increment(key: string, existing: WindowEntry | null, now: number): void {
    if (!existing) {
      this.state.set(key, { count: 1, startedAt: now });
      return;
    }
    existing.count += 1;
  }
}

function createEmptyKindDiagnostics(): PartnerKindDiagnostics {
  const byPlacement = {} as Record<
    PartnerClickPlacement,
    PartnerPlacementDiagnosticCounters
  >;
  for (const placement of PARTNER_CLICK_PLACEMENTS) {
    byPlacement[placement] = { rateLimited: 0, writeFailed: 0 };
  }
  return {
    rateLimitedTotal: 0,
    writeFailedTotal: 0,
    byPlacement,
  };
}

interface PartnerTrackingRuntimeStore {
  startedAt: string;
  limiters: Record<PartnerTrackingKind, PartnerTrackingRateLimiter>;
  diagnostics: Record<PartnerTrackingKind, PartnerKindDiagnostics>;
}

const GLOBAL_STORE_KEY = "__geosubPartnerTrackingRuntimeStore__";

function getRuntimeStore(): PartnerTrackingRuntimeStore {
  const host = globalThis as Record<string, unknown>;
  let store = host[GLOBAL_STORE_KEY] as PartnerTrackingRuntimeStore | undefined;
  if (!store) {
    store = {
      startedAt: new Date().toISOString(),
      limiters: {
        click: new PartnerTrackingRateLimiter({
          globalLimit: PARTNER_RATE_LIMITS.click.global,
          placementLimit: PARTNER_RATE_LIMITS.click.placement,
        }),
        impression: new PartnerTrackingRateLimiter({
          globalLimit: PARTNER_RATE_LIMITS.impression.global,
          placementLimit: PARTNER_RATE_LIMITS.impression.placement,
        }),
      },
      diagnostics: {
        click: createEmptyKindDiagnostics(),
        impression: createEmptyKindDiagnostics(),
      },
    };
    host[GLOBAL_STORE_KEY] = store;
  }
  return store;
}

export function recordPartnerTrackingRateLimited(
  kind: PartnerTrackingKind,
  placement: PartnerClickPlacement,
): void {
  const bucket = getRuntimeStore().diagnostics[kind];
  bucket.rateLimitedTotal += 1;
  bucket.byPlacement[placement].rateLimited += 1;
}

export function recordPartnerTrackingWriteFailed(
  kind: PartnerTrackingKind,
  placement: PartnerClickPlacement,
): void {
  const bucket = getRuntimeStore().diagnostics[kind];
  bucket.writeFailedTotal += 1;
  bucket.byPlacement[placement].writeFailed += 1;
}

export function getPartnerTrackingDiagnostics(): PartnerTrackingDiagnosticsSnapshot {
  const store = getRuntimeStore();
  const cloneKind = (src: PartnerKindDiagnostics): PartnerKindDiagnostics => {
    const byPlacement = {} as Record<
      PartnerClickPlacement,
      PartnerPlacementDiagnosticCounters
    >;
    for (const placement of PARTNER_CLICK_PLACEMENTS) {
      byPlacement[placement] = { ...src.byPlacement[placement] };
    }
    return {
      rateLimitedTotal: src.rateLimitedTotal,
      writeFailedTotal: src.writeFailedTotal,
      byPlacement,
    };
  };

  return {
    startedAt: store.startedAt,
    clicks: cloneKind(store.diagnostics.click),
    impressions: cloneKind(store.diagnostics.impression),
  };
}

export function resetPartnerTrackingRuntimeForTest(): void {
  const store = getRuntimeStore();
  store.startedAt = new Date().toISOString();
  store.limiters.click.reset();
  store.limiters.impression.reset();
  store.diagnostics.click = createEmptyKindDiagnostics();
  store.diagnostics.impression = createEmptyKindDiagnostics();
}

export interface HeaderReadableRequest {
  headers: { get(name: string): string | null };
  nextUrl?: { protocol?: string };
  url?: string;
}

export function getBrowserRequestOrigin(request: HeaderReadableRequest): string | null {
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || request.headers.get("host");
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  let fallbackProtocol = request.nextUrl?.protocol?.replace(":", "") || "";
  if (!fallbackProtocol && request.url) {
    try {
      fallbackProtocol = new URL(request.url).protocol.replace(":", "");
    } catch {
      fallbackProtocol = "";
    }
  }

  const protocol = forwardedProtocol || fallbackProtocol;

  if (!host || (protocol !== "http" && protocol !== "https")) return null;

  try {
    return new URL(`${protocol}://${host}`).origin;
  } catch {
    return null;
  }
}

/**
 * Validates that a POST tracking request originates from the same site.
 * Always requires Origin === requestOrigin.
 * Preserves compatibility with privacy browsers (origin-only Referer) and
 * older WebViews (missing Sec-Fetch-Site) while rejecting cross-origin or
 * path-spoofed Referer requests.
 */
export function isSameOriginBrowserRequest(
  request: HeaderReadableRequest,
  pagePath: string,
): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  const referer = request.headers.get("referer");
  const requestOrigin = getBrowserRequestOrigin(request);

  if (!requestOrigin || origin !== requestOrigin) {
    return false;
  }

  if (fetchSite !== null && fetchSite !== "same-origin") {
    return false;
  }

  let hasMatchingReferer = false;
  if (referer) {
    try {
      const refererUrl = new URL(referer);
      if (refererUrl.origin !== requestOrigin) {
        return false;
      }
      const refererPath = refererUrl.pathname;
      if (refererPath === "/" || refererPath === "") {
        hasMatchingReferer = fetchSite === "same-origin";
      } else if (normalizeAggregatePagePath(refererPath) === pagePath) {
        hasMatchingReferer = true;
      } else {
        return false;
      }
    } catch {
      return false;
    }
  }

  return fetchSite === "same-origin" || hasMatchingReferer;
}

export interface DailyStatUpsertArgs {
  where: {
    statDate_metricKey_dimensionType_dimensionKey: {
      statDate: Date;
      metricKey: string;
      dimensionType: "global" | "partner_placement" | "page" | "utc_hour";
      dimensionKey: string;
    };
  };
  update: { metricValue: { increment: 1 } };
  create: {
    statDate: Date;
    metricKey: string;
    dimensionType: "global" | "partner_placement" | "page" | "utc_hour";
    dimensionKey: string;
    metricValue: 1;
    label: string;
    metadata: Record<string, string>;
  };
}

export interface PartnerTrackingDbClient {
  dailyStat: {
    upsert(args: DailyStatUpsertArgs): unknown;
  };
  $transaction(operations: unknown[]): Promise<unknown>;
}

export interface PartnerTrackingPostResult {
  status: 204 | 202 | 400 | 413;
  error?: string;
}

const TRACKING_CONFIG: Record<
  PartnerTrackingKind,
  { metricKey: string; source: string; globalLabel: string }
> = {
  click: {
    metricKey: PARTNER_CLICK_METRIC,
    source: PARTNER_CLICK_SOURCE,
    globalLabel: "合作推广外链点击总量",
  },
  impression: {
    metricKey: PARTNER_IMPRESSION_METRIC,
    source: PARTNER_IMPRESSION_SOURCE,
    globalLabel: "合作推广位可见曝光总量",
  },
};

export async function processPartnerTrackingPost(
  request: HeaderReadableRequest & { text(): Promise<string> },
  kind: PartnerTrackingKind,
  deps: {
    db: PartnerTrackingDbClient;
    rateLimiter?: PartnerTrackingRateLimiter;
    now?: () => Date;
  },
): Promise<PartnerTrackingPostResult> {
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > PARTNER_TRACKING_MAX_REQUEST_BYTES) {
    return { status: 413, error: "Request is too large." };
  }

  let rawPayload: string;
  try {
    rawPayload = await request.text();
  } catch {
    return { status: 400, error: "Invalid JSON." };
  }

  if (
    new TextEncoder().encode(rawPayload).byteLength >
    PARTNER_TRACKING_MAX_REQUEST_BYTES
  ) {
    return { status: 413, error: "Request is too large." };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawPayload);
  } catch {
    return { status: 400, error: "Invalid JSON." };
  }

  const record = payload as { placement?: unknown; pagePath?: unknown } | null;
  const placement = record?.placement;
  const pagePath = normalizeAggregatePagePath(record?.pagePath);

  if (
    !isValidPartnerClickPlacement(placement) ||
    !pagePath ||
    !isSameOriginBrowserRequest(request, pagePath)
  ) {
    return { status: 400, error: `Invalid partner ${kind}.` };
  }

  const nowDate = deps.now ? deps.now() : new Date();
  const limiter = deps.rateLimiter ?? getRuntimeStore().limiters[kind];

  if (!limiter.allow(placement, nowDate.getTime())) {
    recordPartnerTrackingRateLimited(kind, placement);
    globalThis.console?.warn(
      `Partner ${kind} rate-limited for placement=${placement}.`,
    );
    return { status: 202 };
  }

  const config = TRACKING_CONFIG[kind];
  const statDate = getUtcStatDate(nowDate);
  const metadata = {
    generatedBy: config.source,
    storage: "daily_aggregate_only",
    identifiers: "none",
    timezone: "UTC",
  };

  const buildInput = (
    dimensionType: "global" | "partner_placement" | "page" | "utc_hour",
    dimensionKey: string,
  ) => ({
    statDate,
    metricKey: config.metricKey,
    dimensionType,
    dimensionKey,
  });

  const hourKey = getUtcStatHourKey(nowDate);
  const hourly = buildInput("utc_hour", hourKey);
  try {
    await deps.db.$transaction([
      deps.db.dailyStat.upsert({
        where: {
          statDate_metricKey_dimensionType_dimensionKey: buildInput(
            "global",
            "global",
          ),
        },
        update: { metricValue: { increment: 1 } },
        create: {
          ...buildInput("global", "global"),
          metricValue: 1,
          label: config.globalLabel,
          metadata,
        },
      }),
      deps.db.dailyStat.upsert({
        where: {
          statDate_metricKey_dimensionType_dimensionKey: buildInput(
            "partner_placement",
            placement,
          ),
        },
        update: { metricValue: { increment: 1 } },
        create: {
          ...buildInput("partner_placement", placement),
          metricValue: 1,
          label: PARTNER_CLICK_PLACEMENT_LABELS[placement],
          metadata,
        },
      }),
      deps.db.dailyStat.upsert({
        where: {
          statDate_metricKey_dimensionType_dimensionKey: buildInput(
            "page",
            pagePath,
          ),
        },
        update: { metricValue: { increment: 1 } },
        create: {
          ...buildInput("page", pagePath),
          metricValue: 1,
          label: pagePath,
          metadata,
        },
      }),
      deps.db.dailyStat.upsert({
        where: { statDate_metricKey_dimensionType_dimensionKey: hourly },
        update: { metricValue: { increment: 1 } },
        create: {
          ...hourly, metricValue: 1, label: hourKey,
          metadata: { ...metadata, storage: "hourly_utc_aggregate_only" },
        },
      }),
    ]);
  } catch {
    recordPartnerTrackingWriteFailed(kind, placement);
    globalThis.console?.warn(
      `Partner ${kind} tracking unavailable for placement=${placement}; skipping aggregate write.`,
    );
    return { status: 202 };
  }

  return { status: 204 };
}
