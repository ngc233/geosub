export const AGGREGATE_PAGE_VIEW_METRIC = "cookieless_page_views";
export const AGGREGATE_PAGE_VIEW_SOURCE = "first_party_cookieless_daily_counter";

const MAX_PAGE_PATH_LENGTH = 300;
const PUBLIC_LOCALE_PATH =
  /^\/(?:zh-tw|zh|en|ja|ko|es|tr|ar|fr|it|de|pt)(?:\/|$)/;

const EXCLUDED_PATHS = [
  "/zh/tracking-test",
  "/zh/cms-test",
] as const;

export function normalizeAggregatePagePath(value: unknown) {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_PAGE_PATH_LENGTH ||
    trimmed.includes("?") ||
    trimmed.includes("#") ||
    !PUBLIC_LOCALE_PATH.test(trimmed) ||
    EXCLUDED_PATHS.some(
      (path) => trimmed === path || trimmed.startsWith(`${path}/`),
    )
  ) {
    return null;
  }

  return trimmed.length > 1 && trimmed.endsWith("/")
    ? trimmed.slice(0, -1)
    : trimmed;
}

export function getUtcStatDate(date = new Date()) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function getUtcStatHourKey(now = new Date()): string {
  return String(now.getUTCHours()).padStart(2, "0");
}

/** Contemporary Asia/Shanghai hours, independent of the server's local timezone. */
export function getBeijingHourSlots(now = new Date(), side: 0 | 1 = 0) {
  const hourMs = 3_600_000;
  const offset = 8 * hourMs;
  const midnight = getUtcStatDate(new Date(now.getTime() + offset)).getTime() - offset;
  return Array.from({ length: 24 }, (_, hour) => {
    const start = new Date(midnight + (hour - side * 24) * hourMs);
    return { hour, start: start.toISOString(), statDate: start.toISOString().slice(0, 10), utcHourKey: getUtcStatHourKey(start) };
  });
}
