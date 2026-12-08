#!/usr/bin/env node

import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const BING_GROWTH_CONTRACT_VERSION = "growth-metrics.v1";
export const BING_API_BASE_URL =
  process.env.GEOSUB_BING_API_BASE_URL ||
  "https://ssl.bing.com/webmaster/api.svc/json";
export const BING_TOKEN_URL = "https://www.bing.com/webmasters/oauth/token";

function assertString(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${label} is required.`);
  }
  return value.trim();
}

function count(value, label) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`${label} must be a nonnegative integer.`);
  }
  return parsed;
}

export function parseBingDate(value) {
  const text = String(value || "").trim();
  const msMatch = text.match(/^\/Date\((\d+)([+-]\d{4})?\)\/$/);
  if (msMatch) {
    const date = new Date(Number(msMatch[1]));
    if (Number.isNaN(date.getTime())) throw new Error("Bing returned an invalid date value.");
    return date.toISOString().slice(0, 10);
  }
  const isoMatch = text.match(/^(\d{4}-\d{2}-\d{2})(?:T|$)/);
  if (isoMatch) {
    const parsed = new Date(`${isoMatch[1]}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === isoMatch[1]) {
      return isoMatch[1];
    }
  }
  throw new Error("Bing returned an invalid date value.");
}

function parseEnvelope(payload, method) {
  if (!payload || typeof payload !== "object" || !Array.isArray(payload.d)) {
    throw new Error(`Bing ${method} response shape is invalid.`);
  }
  return payload.d;
}

function formatBingHttpError(context, status) {
  const prefix = status === 400 || status === 401 || status === 403 ? "[AUTH_ERROR] " : "";
  return `${prefix}Bing ${context} request failed with HTTP ${status}.`;
}

export async function fetchBingJson({
  accessToken,
  apiKey,
  siteUrl,
  method,
  fetchImpl = globalThis.fetch,
}) {
  assertString(siteUrl, "Bing site URL");
  if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required.");
  const resolvedApiKey = typeof apiKey === "string" && apiKey.trim() !== "" ? apiKey.trim() : null;
  const resolvedAccessToken = typeof accessToken === "string" && accessToken.trim() !== "" ? accessToken.trim() : null;
  if (!resolvedApiKey && !resolvedAccessToken) {
    throw new Error("Bing API key or access token is required.");
  }

  const params = new URLSearchParams({ siteUrl: siteUrl.trim() });
  const headers = { Accept: "application/json" };
  if (resolvedApiKey) {
    params.set("apikey", resolvedApiKey);
  } else {
    headers.Authorization = `Bearer ${resolvedAccessToken}`;
  }

  const url = `${BING_API_BASE_URL.replace(/\/$/, "")}/${method}?${params.toString()}`;
  const response = await fetchImpl(url, { headers });
  if (!response.ok) {
    throw new Error(formatBingHttpError(method, response.status));
  }
  return parseEnvelope(await response.json(), method);
}

export async function refreshBingAccessToken({
  clientId,
  clientSecret,
  refreshToken,
  fetchImpl = globalThis.fetch,
}) {
  assertString(clientId, "Bing client ID");
  assertString(clientSecret, "Bing client secret");
  assertString(refreshToken, "Bing refresh token");
  const response = await fetchImpl(BING_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) {
    throw new Error(formatBingHttpError("refresh", response.status));
  }
  const payload = await response.json();
  if (!payload || typeof payload.access_token !== "string" || !payload.access_token) {
    throw new Error("Bing refresh response did not contain an access token.");
  }
  return payload;
}

function enumerateMissingDates(dates) {
  if (dates.length <= 1) return [];
  const present = new Set(dates);
  const start = new Date(`${dates[0]}T00:00:00Z`).getTime();
  const end = new Date(`${dates.at(-1)}T00:00:00Z`).getTime();
  const missing = [];
  for (let ts = start; ts <= end; ts += 86_400_000) {
    const iso = new Date(ts).toISOString().slice(0, 10);
    if (!present.has(iso)) missing.push(iso);
  }
  return missing;
}

function publicPath(value, siteUrl) {
  try {
    const url = new URL(String(value || ""), siteUrl);
    const site = new URL(siteUrl);
    if (url.hostname.toLowerCase().replace(/^www\./, "") !== site.hostname.toLowerCase().replace(/^www\./, "")) return null;
    if (!/^\/(?:zh-tw|zh|en|ja|ko|es|tr|ar|fr|it|de|pt)(?:\/|$)/.test(url.pathname)) return null;
    return url.pathname.replace(/\/$/, "") || "/zh";
  } catch {
    return null;
  }
}

export function buildBingGrowthSnapshot({
  dailyRows,
  pageRows,
  queryRows,
  siteUrl = "https://geosub.org/",
  collectedAt = new Date().toISOString(),
  authMode = "oauth",
}) {
  const dailyByDate = new Map();
  let deduplicatedRowCount = 0;
  for (const row of dailyRows) {
    const parsed = {
      date: parseBingDate(row.Date),
      clicks: count(row.Clicks, "Bing clicks"),
      impressions: count(row.Impressions, "Bing impressions"),
    };
    if (parsed.clicks > parsed.impressions) {
      throw new Error("Bing clicks exceed impressions.");
    }
    const existing = dailyByDate.get(parsed.date);
    if (existing) {
      deduplicatedRowCount += 1;
      if (
        parsed.impressions > existing.impressions ||
        (parsed.impressions === existing.impressions && parsed.clicks >= existing.clicks)
      ) {
        dailyByDate.set(parsed.date, parsed);
      }
    } else {
      dailyByDate.set(parsed.date, parsed);
    }
  }
  const daily = [...dailyByDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (!daily.length) throw new Error("Bing returned no daily traffic rows.");
  const missingDates = enumerateMissingDates(daily.map((row) => row.date));

  const pageBuckets = new Map();
  pageRows.forEach((row) => {
    const pathValue = publicPath(row.Query, siteUrl);
    if (!pathValue) return;
    const clicks = count(row.Clicks, "Bing page clicks");
    const impressions = count(row.Impressions, "Bing page impressions");
    if (clicks > impressions) return;
    const position = row.AvgImpressionPosition == null ? undefined : Number(row.AvgImpressionPosition);
    const validPosition = Number.isFinite(position) && position >= 0 && position <= 1000 ? position : undefined;
    const existing = pageBuckets.get(pathValue) || { path: pathValue, clicks: 0, impressions: 0, positionWeighted: 0, positionWeight: 0 };
    existing.clicks += clicks;
    existing.impressions += impressions;
    if (validPosition !== undefined && impressions > 0) {
      existing.positionWeighted += validPosition * impressions;
      existing.positionWeight += impressions;
    }
    pageBuckets.set(pathValue, existing);
  });
  const pages = [...pageBuckets.values()].map(({ path: pathValue, clicks, impressions, positionWeighted, positionWeight }) => ({
    path: pathValue, clicks, impressions,
    ...(positionWeight > 0 ? { averagePosition: positionWeighted / positionWeight } : {}),
  })).sort((a, b) => b.impressions - a.impressions || a.path.localeCompare(b.path));

  return {
    schemaVersion: BING_GROWTH_CONTRACT_VERSION,
    source: "bing_webmaster",
    site: siteUrl,
    periodStart: daily[0].date,
    periodEnd: daily.at(-1).date,
    settledThrough: null,
    sourceTimezone: "unknown",
    collectedAt,
    status: "partial",
    authMode,
    sampling: { kind: "provider_reporting", missingShare: null },
    contractVersion: BING_GROWTH_CONTRACT_VERSION,
    endpointKind: "legacy_json",
    continuity: {
      expectedDays: daily.length + missingDates.length,
      observedDays: daily.length,
      gapCount: missingDates.length,
      missingDates: missingDates.slice(-30),
      deduplicatedRowCount,
    },
    daily,
    pages: { availableRows: pages.length, rows: pages.slice(0, 500) },
    querySummary: { availableRows: queryRows.length },
    limitations: [
      "Bing daily traffic is available, but provider settlement is not asserted by this adapter.",
      "Bing page and query details are reported separately from site totals and may update weekly.",
      "The currently verified endpoint is the legacy JSON service; REST endpoint migration remains a deployment gate.",
    ],
  };
}

export async function collectBingGrowthSnapshot({
  accessToken,
  apiKey,
  siteUrl = "https://geosub.org/",
  collectedAt = new Date().toISOString(),
  fetchImpl = globalThis.fetch,
}) {
  const authMode = apiKey ? "api_key" : "oauth";
  const [dailyRows, pageRows, queryRows] = await Promise.all([
    fetchBingJson({ accessToken, apiKey, siteUrl, method: "GetRankAndTrafficStats", fetchImpl }),
    fetchBingJson({ accessToken, apiKey, siteUrl, method: "GetPageStats", fetchImpl }),
    fetchBingJson({ accessToken, apiKey, siteUrl, method: "GetQueryStats", fetchImpl }),
  ]);
  return buildBingGrowthSnapshot({ dailyRows, pageRows, queryRows, siteUrl, collectedAt, authMode });
}

export async function resolveBingAuth({
  env = process.env,
  tokenFile = env.GEOSUB_BING_TOKEN_FILE,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (typeof env.GEOSUB_BING_API_KEY === "string" && env.GEOSUB_BING_API_KEY.trim() !== "") {
    return { authMode: "api_key", apiKey: env.GEOSUB_BING_API_KEY.trim() };
  }
  if (typeof env.GEOSUB_BING_ACCESS_TOKEN === "string" && env.GEOSUB_BING_ACCESS_TOKEN.trim() !== "") {
    return { authMode: "oauth", accessToken: env.GEOSUB_BING_ACCESS_TOKEN.trim() };
  }

  let fileToken = null;
  if (tokenFile) {
    try {
      fileToken = JSON.parse(await readFile(tokenFile, "utf8"));
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }

  // Prefer the persisted rotated token in tokenFile over the static env seed so
  // subsequent refreshes always use the newest rotated refresh token.
  const refreshToken =
    (typeof fileToken?.refresh_token === "string" && fileToken.refresh_token.trim()) ||
    (typeof env.GEOSUB_BING_REFRESH_TOKEN === "string" && env.GEOSUB_BING_REFRESH_TOKEN.trim()) ||
    "";

  if (env.GEOSUB_BING_CLIENT_ID && env.GEOSUB_BING_CLIENT_SECRET && refreshToken) {
    const refreshed = await refreshBingAccessToken({
      clientId: env.GEOSUB_BING_CLIENT_ID,
      clientSecret: env.GEOSUB_BING_CLIENT_SECRET,
      refreshToken,
      fetchImpl,
    });
    if (tokenFile && typeof refreshed.refresh_token === "string" && refreshed.refresh_token.trim() !== "") {
      const nextPayload = {
        ...(fileToken && typeof fileToken === "object" ? fileToken : {}),
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token,
        updated_at: new Date().toISOString(),
      };
      const tmpPath = `${tokenFile}.tmp-${process.pid}`;
      await writeFile(tmpPath, `${JSON.stringify(nextPayload, null, 2)}\n`, { mode: 0o600 });
      await rename(tmpPath, tokenFile);
    }
    return { authMode: "oauth", accessToken: refreshed.access_token };
  }

  if (fileToken) {
    return { authMode: "oauth", accessToken: assertString(fileToken.access_token, "Bing access token") };
  }
  throw new Error("Bing credentials are not configured.");
}

async function main() {
  const tokenFile = process.env.GEOSUB_BING_TOKEN_FILE;
  const outputFile = process.env.GEOSUB_BING_OUTPUT_FILE;
  const siteUrl = process.env.GEOSUB_BING_SITE_URL || "https://geosub.org/";
  if (!outputFile) throw new Error("GEOSUB_BING_OUTPUT_FILE is required.");
  const auth = await resolveBingAuth({ tokenFile });
  const snapshot = await collectBingGrowthSnapshot({ ...auth, siteUrl });
  await mkdir(path.dirname(outputFile), { recursive: true, mode: 0o700 });
  await writeFile(outputFile, `${JSON.stringify(snapshot, null, 2)}\n`, { mode: 0o600 });
  process.stdout.write(JSON.stringify({
    status: snapshot.status,
    authMode: snapshot.authMode,
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    dailyRows: snapshot.daily.length,
    gapCount: snapshot.continuity.gapCount,
    deduplicatedRowCount: snapshot.continuity.deduplicatedRowCount,
    pageRows: snapshot.pages.availableRows,
    queryRows: snapshot.querySummary.availableRows,
  }) + "\n");
}

const entryPath = process.argv[1] ? realpathSync(process.argv[1]) : null;
const modulePath = realpathSync(fileURLToPath(import.meta.url));
if (entryPath && entryPath === modulePath) {
  main().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
}
