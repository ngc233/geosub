import type { PartnerAnalyticsSnapshot } from "./admin-partner-model.ts";
import { isValidPartnerClickPlacement, PARTNER_CLICK_PLACEMENTS, type PartnerClickPlacement } from "./partner-click-tracking.ts";

const REPORT_URL = "https://ppyh.net/api/v1/hangxian/reports/geosub-first-purchases";

interface DailyPurchases {
  date: string;
  placement: PartnerClickPlacement;
  first_purchases: number;
}

function validRows(data: unknown, from: number, until: number): DailyPurchases[] {
  const report = data as { version?: number; from?: number; until?: number; rows?: DailyPurchases[] } | null;
  if (report?.version !== 1 || report.from !== from || report.until !== until ||
      !Array.isArray(report.rows) || report.rows.length > 91 * PARTNER_CLICK_PLACEMENTS.length) {
    throw new Error("Invalid purchase report envelope");
  }
  const firstDay = new Date(from * 1000).toISOString().slice(0, 10);
  const lastDay = new Date((until - 1) * 1000).toISOString().slice(0, 10);
  const seen = new Set<string>();
  for (const row of report.rows) {
    if (!row || !isValidPartnerClickPlacement(row.placement) ||
        !Number.isSafeInteger(row.first_purchases) || row.first_purchases < 0 ||
        typeof row.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
        row.date < firstDay || row.date > lastDay ||
        new Date(row.date).toISOString().slice(0, 10) !== row.date) {
      throw new Error("Invalid purchase report row");
    }
    const key = row.date + "/" + row.placement;
    if (seen.has(key)) throw new Error("Duplicate purchase report row");
    seen.add(key);
  }
  return report.rows;
}

/** Joins merchant-confirmed UTC payment dates to the existing dashboard windows. */
export async function withPartnerOrders(
  snapshot: PartnerAnalyticsSnapshot,
  token: string | undefined,
  fetchReport: typeof fetch = fetch,
): Promise<PartnerAnalyticsSnapshot> {
  if (!token || token.length < 32) return { ...snapshot, orderReportStatus: "unconfigured" };
  try {
    const from = Math.min(...snapshot.ranges.map((r) => Date.parse(r.start + "T00:00:00Z") / 1000));
    const until = Math.floor(Date.parse(snapshot.capturedAt) / 1000) + 1;
    const url = new URL(REPORT_URL);
    url.searchParams.set("from", String(from));
    url.searchParams.set("until", String(until));
    const response = await fetchReport(url, {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw new Error("Purchase report unavailable");
    const rows = validRows(await response.json(), from, until);
    const ranges = snapshot.ranges.map((range) => {
      const totals = new Map<PartnerClickPlacement, number>();
      for (const row of rows) {
        if (row.date >= range.start && row.date <= range.end) {
          const count = (totals.get(row.placement) ?? 0) + row.first_purchases;
          if (!Number.isSafeInteger(count)) throw new Error("Invalid purchase total");
          totals.set(row.placement, count);
        }
      }
      return { ...range, placements: range.placements.map((p) => ({
        ...p, firstPurchases: totals.get(p.placement) ?? 0,
      })) };
    });
    return { ...snapshot, ranges, orderReportStatus: "available" };
  } catch {
    return { ...snapshot, orderReportStatus: "unavailable" };
  }
}
