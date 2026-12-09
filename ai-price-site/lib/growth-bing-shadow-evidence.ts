import { growthDateOffset, growthIsoDate, validateGrowthSearchEvidence, type GrowthSearchEvidence } from "./growth-search-evidence.ts";

const BING_SNAPSHOT_SCHEMA = "growth-metrics.v1";
const MAX_EVIDENCE_DAYS = 91;

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[], label: string) {
  if (Object.keys(value).some((key) => !keys.includes(key))) {
    throw new TypeError(`${label} contains an unsupported field.`);
  }
}

function integer(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${label} must be a nonnegative integer.`);
  }
  return value;
}

function validateContinuity(value: unknown, periodStart: string, expectedDays: number, observedDates: ReadonlySet<string>) {
  const continuity = record(value, "Bing continuity");
  exactKeys(continuity, ["expectedDays", "observedDays", "gapCount", "missingDates", "deduplicatedRowCount"], "Bing continuity");
  integer(continuity.deduplicatedRowCount, "Bing continuity deduplicatedRowCount");

  const gapCount = expectedDays - observedDates.size;
  const recentMissingDates: string[] = [];
  for (let offset = expectedDays - 1; offset >= 0 && recentMissingDates.length < Math.min(gapCount, 30); offset -= 1) {
    const date = growthDateOffset(periodStart, offset);
    if (!observedDates.has(date)) recentMissingDates.push(date);
  }
  recentMissingDates.reverse();
  const reportedMissingDates = continuity.missingDates;

  if (continuity.expectedDays !== expectedDays || continuity.observedDays !== observedDates.size
    || continuity.gapCount !== gapCount || !Array.isArray(reportedMissingDates)
    || reportedMissingDates.length !== recentMissingDates.length
    || recentMissingDates.some((date, index) => date !== reportedMissingDates[index])) {
    throw new TypeError("Bing continuity does not match the daily rows.");
  }
}

/** Convert one validated server shadow snapshot into the report evidence contract. */
export function bingShadowSnapshotToGrowthEvidence(input: unknown): GrowthSearchEvidence {
  const snapshot = record(input, "Bing shadow snapshot");
  exactKeys(snapshot, [
    "schemaVersion", "source", "site", "periodStart", "periodEnd", "settledThrough",
    "sourceTimezone", "collectedAt", "status", "sampling", "contractVersion", "endpointKind",
    "daily", "pages", "querySummary", "limitations", "authMode", "continuity",
  ], "Bing shadow snapshot");
  if (snapshot.schemaVersion !== BING_SNAPSHOT_SCHEMA || snapshot.contractVersion !== BING_SNAPSHOT_SCHEMA
    || snapshot.source !== "bing_webmaster" || snapshot.site !== "https://geosub.org/"
    || snapshot.settledThrough !== null || !["partial", "complete"].includes(String(snapshot.status))
    || snapshot.endpointKind !== "legacy_json") {
    throw new TypeError("Unsupported Bing shadow snapshot contract.");
  }
  if (snapshot.authMode !== undefined && snapshot.authMode !== "api_key" && snapshot.authMode !== "oauth") {
    throw new TypeError("Bing authMode must be api_key or oauth.");
  }
  const sampling = record(snapshot.sampling, "Bing sampling");
  exactKeys(sampling, ["kind", "missingShare"], "Bing sampling");
  const querySummary = record(snapshot.querySummary, "Bing query summary");
  exactKeys(querySummary, ["availableRows"], "Bing query summary");
  integer(querySummary.availableRows, "Bing query rows");
  if (!Array.isArray(snapshot.limitations) || snapshot.limitations.some((item) => typeof item !== "string")) {
    throw new TypeError("Bing limitations must be strings.");
  }

  const periodStart = growthIsoDate(snapshot.periodStart);
  const periodEnd = growthIsoDate(snapshot.periodEnd);
  if (periodStart > periodEnd) throw new TypeError("Invalid Bing snapshot period.");

  if (!Array.isArray(snapshot.daily)) throw new TypeError("Bing daily rows must be an array.");
  const observedDates = new Set<string>();
  const daily = snapshot.daily.map((item) => {
    const row = record(item, "Bing daily row");
    exactKeys(row, ["date", "clicks", "impressions"], "Bing daily row");
    const date = growthIsoDate(row.date);
    if (date < periodStart || date > periodEnd) throw new TypeError("Bing daily row outside the snapshot period.");
    if (observedDates.has(date)) throw new TypeError("Duplicate daily date.");
    observedDates.add(date);
    const clicks = integer(row.clicks, "Bing daily clicks");
    const impressions = integer(row.impressions, "Bing daily impressions");
    if (clicks > impressions) throw new TypeError("Clicks exceed impressions.");
    return { date, clicks, impressions };
  }).sort((a, b) => a.date.localeCompare(b.date));

  const expectedDays = (Date.parse(periodEnd) - Date.parse(periodStart)) / 86_400_000 + 1;
  if (snapshot.continuity !== undefined) {
    validateContinuity(snapshot.continuity, periodStart, expectedDays, observedDates);
  }

  const needsTrimming = expectedDays > MAX_EVIDENCE_DAYS;
  const evidenceCutoff = needsTrimming ? growthDateOffset(periodEnd, 1 - MAX_EVIDENCE_DAYS) : periodStart;
  const days = needsTrimming ? daily.filter((row) => row.date >= evidenceCutoff) : daily;

  const pages = record(snapshot.pages, "Bing pages");
  exactKeys(pages, ["availableRows", "rows"], "Bing pages");
  integer(pages.availableRows, "Bing available page rows");
  if (!Array.isArray(pages.rows)) throw new TypeError("Bing page rows must be an array.");
  const rows = pages.rows.map((item) => {
    const row = record(item, "Bing page row");
    exactKeys(row, ["path", "clicks", "impressions", "averagePosition"], "Bing page row");
    return {
      path: row.path,
      clicks: integer(row.clicks, "Bing page clicks"),
      impressions: integer(row.impressions, "Bing page impressions"),
      ...(row.averagePosition === undefined ? {} : { averagePosition: row.averagePosition }),
    };
  });

  return validateGrowthSearchEvidence({
    schemaVersion: "growth-search-evidence.v1",
    site: "https://geosub.org",
    engine: "bing",
    searchType: "web_and_chat",
    sourceTimezone: snapshot.sourceTimezone,
    method: "server_api",
    collectedAt: snapshot.collectedAt,
    periodStart: needsTrimming ? days[0]?.date ?? periodEnd : periodStart,
    periodEnd,
    settledThrough: null,
    days,
    pages: { searchType: "web", coverage: "selected_rows", availableRows: pages.availableRows, rows },
  });
}
