import { sanitizeDownloadFileName } from "../../../../lib/admin-csv";
import { applyAdminResponseHeaders } from "../../../../lib/admin-proxy-policy";
import { adminRouteJson, guardAdminRoute, logAdminRouteError } from "../../../../lib/admin-route-guard";
import { adminPrisma as prisma } from "../../../../lib/prisma";
import {
  buildSponsorReportFileName,
  buildSponsorReportPayload,
  getSponsorReportUtcWindow,
  parseSponsorReportParams,
  renderSponsorReportCsv,
  renderSponsorReportMarkdown,
  SPONSOR_REPORT_METRICS,
  type SponsorReportPlacementRow,
} from "../../../../lib/sponsor-report";

const PAGE_SQL = `
  SELECT to_char(stat_date, 'YYYY-MM-DD') AS date, dimension_key AS "pagePath",
    COALESCE(SUM(metric_value) FILTER (WHERE metric_key = $3), 0)::bigint AS clicks,
    SUM(metric_value) FILTER (WHERE metric_key = $4)::bigint AS impressions
  FROM daily_stats
  WHERE dimension_type = 'page'
    AND stat_date >= $1::date AND stat_date <= $2::date
    AND metric_key IN ($3, $4)
    AND dimension_key ~ '^/(zh|en)/(ai-pricing|streaming-pricing|software-pricing)(/|$)'
    AND dimension_key !~ '^/(zh-tw|zh|en|ja|ko|es|tr|ar|fr|it|de|pt)/(ip-check|tracking-test|cms-test)(/|$)'
  GROUP BY stat_date, dimension_key
`;

const PLACEMENT_SQL = `
  SELECT dimension_key AS placement,
    COALESCE(SUM(metric_value) FILTER (WHERE metric_key = $3), 0)::bigint AS clicks,
    SUM(metric_value) FILTER (WHERE metric_key = $4)::bigint AS impressions
  FROM daily_stats
  WHERE dimension_type = 'partner_placement'
    AND stat_date >= $1::date AND stat_date <= $2::date
    AND dimension_key IN ('pricing_card_banner', 'product_overview_banner')
    AND metric_key IN ($3, $4)
  GROUP BY dimension_key
`;

type DbCounts = { clicks: bigint; impressions: bigint | null };
type PageRow = DbCounts & { date: string; pagePath: string };
type PlacementRow = DbCounts & { placement: SponsorReportPlacementRow["placement"] };

function counts({ clicks, impressions }: DbCounts) {
  return { clicks: Number(clicks), impressions: impressions === null ? null : Number(impressions) };
}

const CONTENT_TYPES = {
  md: "text/markdown; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  json: "application/json; charset=utf-8",
};

export async function GET(request: Request) {
  const guard = await guardAdminRoute(request, {
    capability: "read",
    routeName: "/admin/analytics/sponsor-report",
  });
  if (!guard.ok) return guard.response;

  try {
    const params = parseSponsorReportParams(new URL(request.url).searchParams);
    const capturedAt = new Date();
    const period = getSponsorReportUtcWindow(params.days, capturedAt);
    const bindings = [period.startDate, period.endDate, ...SPONSOR_REPORT_METRICS];
    const [pages, placements] = await Promise.all([
      prisma.$queryRawUnsafe<PageRow[]>(PAGE_SQL, ...bindings),
      prisma.$queryRawUnsafe<PlacementRow[]>(PLACEMENT_SQL, ...bindings),
    ]);
    const report = buildSponsorReportPayload({
      params,
      capturedAt,
      ...period,
      pageDailyRows: pages.map((row) => ({ date: row.date, pagePath: row.pagePath, ...counts(row) })),
      placementRows: placements.map((row) => ({ placement: row.placement, ...counts(row) })),
    });
    const body = params.format === "json" ? JSON.stringify(report)
      : params.format === "csv" ? renderSponsorReportCsv(report)
      : renderSponsorReportMarkdown(report);
    const fileName = sanitizeDownloadFileName(buildSponsorReportFileName(report));
    const headers = new Headers({
      "Content-Type": CONTENT_TYPES[params.format],
      "Content-Disposition": `attachment; filename="${fileName}"`,
    });
    applyAdminResponseHeaders(headers);
    return new Response(body, { headers });
  } catch (error) {
    const requestId = logAdminRouteError("/admin/analytics/sponsor-report", error, {
      actorId: guard.admin.id,
    });
    return adminRouteJson(
      { ok: false, message: "赞助商周报导出失败，请稍后重试。", requestId },
      { status: 500 },
    );
  }
}
