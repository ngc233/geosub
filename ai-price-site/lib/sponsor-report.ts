import { formatSafeCsvRow, sanitizeDownloadFileName } from "./admin-csv.ts";
import { PARTNER_CLICK_METRIC, PARTNER_IMPRESSION_METRIC } from "./partner-click-tracking.ts";

export const SPONSOR_REPORT_PLACEMENTS = ["pricing_card_banner", "product_overview_banner"] as const;
export const SPONSOR_REPORT_METRICS = [PARTNER_CLICK_METRIC, PARTNER_IMPRESSION_METRIC] as const;
export const SPONSOR_REPORT_METHODOLOGY_NOTE = "按页面与按版位为各自独立聚合维度，不进行交叉虚构拆分。";

export type SponsorReportDays = 7 | 30;
export type SponsorReportLocale = "all" | "zh" | "en";
export type SponsorReportPlacement = "all" | (typeof SPONSOR_REPORT_PLACEMENTS)[number];
export type SponsorReportFormat = "md" | "csv" | "json";

export type SponsorReportParams = {
  days: SponsorReportDays;
  locale: SponsorReportLocale;
  placement: SponsorReportPlacement;
  format: SponsorReportFormat;
  brand: string | null;
};

type Counts = { clicks: number; impressions: number | null };
type Ctr = { ctr: number | null; ctrText: string };
export type SponsorReportPageSummary = Counts & { pagePath: string };
export type SponsorReportPageDailyRow = SponsorReportPageSummary & { date: string };
export type SponsorReportPlacementRow = Counts & { placement: (typeof SPONSOR_REPORT_PLACEMENTS)[number] };
export type SponsorReportDailySummary = Counts & Ctr & { date: string };

export type SponsorReportPayload = {
  params: SponsorReportParams;
  capturedAt: string;
  startDate: string;
  endDate: string;
  summary: Ctr & {
    totalClicks: number;
    totalImpressions: number | null;
    impressionDays: number;
    completeExposureCoverage: boolean;
  };
  daily: SponsorReportDailySummary[];
  topPages: SponsorReportPageSummary[];
  placements: SponsorReportPlacementRow[];
  methodologyNote: string;
};

export function parseSponsorReportParams(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): SponsorReportParams {
  function get(key: string) {
    const value = input instanceof URLSearchParams ? input.get(key) : input[key];
    return Array.isArray(value) ? value[0] : value;
  }
  const locale = get("locale");
  const placement = get("placement");
  const format = get("format");
  const brand = get("brand")?.replace(/[\p{Cc}\u2028\u2029]/gu, "").trim() ?? "";
  return {
    days: get("days") === "30" ? 30 : 7,
    locale: locale === "zh" || locale === "en" ? locale : "all",
    placement: SPONSOR_REPORT_PLACEMENTS.find((item) => item === placement) ?? "all",
    format: format === "csv" || format === "json" ? format : "md",
    brand: Array.from(brand).slice(0, 64).join("").trim() || null,
  };
}

function corePricingPath(pagePath: string, locale: SponsorReportLocale): string | null {
  if (typeof pagePath !== "string" || !pagePath || /[%\\\s\p{Cc}]|\.\./u.test(pagePath)) return null;
  const path = pagePath.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  if (/\/(?:ip-check|tracking-test|cms-test)(?:\/|$)/.test(path)) return null;
  const match = /^\/(zh|en)\/(?:ai-pricing|streaming-pricing|software-pricing)(?:\/|$)/.exec(path);
  return match && (locale === "all" || match[1] === locale) ? path : null;
}

export function isCorePricingPagePath(pagePath: string, locale: SponsorReportLocale = "all"): boolean {
  return corePricingPath(pagePath, locale) !== null;
}

export function formatSponsorCtr(clicks: number, impressions: number | null, completeCoverage = true): string {
  if (impressions === null) return "未采集";
  if (!completeCoverage) return "覆盖不足";
  if (impressions <= 0) return "—";
  return `${((clicks / impressions) * 100).toFixed(1)}%`;
}

function calculateCtr({ clicks, impressions }: Counts, completeCoverage = true): Ctr {
  return {
    ctr: completeCoverage && impressions !== null && impressions > 0 ? clicks / impressions : null,
    ctrText: formatSponsorCtr(clicks, impressions, completeCoverage),
  };
}

export function getSponsorReportUtcWindow(days: SponsorReportDays, capturedAt = new Date()) {
  const today = Date.UTC(capturedAt.getUTCFullYear(), capturedAt.getUTCMonth(), capturedAt.getUTCDate());
  const dates = Array.from({ length: days }, (_, index) =>
    new Date(today - (days - index) * 86_400_000).toISOString().slice(0, 10)
  );
  return { startDate: dates[0], endDate: dates[days - 1], dates };
}

function emptyCounts(): Counts {
  return { clicks: 0, impressions: null };
}

function addCounts(target: Counts, { clicks, impressions }: Counts) {
  if (Number.isSafeInteger(clicks) && clicks >= 0) target.clicks += clicks;
  // 缺少曝光记录与实际记录为零不同，前者不能算作已覆盖。
  if (impressions !== null && Number.isSafeInteger(impressions) && impressions >= 0) {
    target.impressions = (target.impressions ?? 0) + impressions;
  }
}

export function buildSponsorReportPayload({
  params, capturedAt, startDate, endDate, dates, pageDailyRows, placementRows,
}: {
  params: SponsorReportParams;
  capturedAt: Date;
  startDate: string;
  endDate: string;
  dates: string[];
  pageDailyRows: SponsorReportPageDailyRow[];
  placementRows: SponsorReportPlacementRow[];
}): SponsorReportPayload {
  const byDate = new Map<string, Counts>();
  for (const date of [...dates].sort()) {
    if (date >= startDate && date <= endDate) byDate.set(date, emptyCounts());
  }
  const byPage = new Map<string, Counts>();
  for (const row of pageDailyRows) {
    const day = byDate.get(row.date);
    const path = corePricingPath(row.pagePath, params.locale);
    if (!day || !path) continue;
    addCounts(day, row);
    const page = byPage.get(path) ?? emptyCounts();
    addCounts(page, row);
    byPage.set(path, page);
  }

  const totals = emptyCounts();
  const daily = Array.from(byDate, ([date, counts]) => {
    addCounts(totals, counts);
    return { date, ...counts, ...calculateCtr(counts) };
  });
  const impressionDays = daily.filter((day) => day.impressions !== null).length;
  const completeExposureCoverage = impressionDays === params.days;
  const topPages = Array.from(byPage, ([pagePath, counts]) => ({ pagePath, ...counts }))
    .sort((a, b) =>
      b.clicks - a.clicks || (b.impressions ?? -1) - (a.impressions ?? -1) ||
      (a.pagePath < b.pagePath ? -1 : a.pagePath > b.pagePath ? 1 : 0)
    )
    .slice(0, 20);
  const placements = SPONSOR_REPORT_PLACEMENTS
    .filter((placement) => params.placement === "all" || placement === params.placement)
    .map((placement) => {
      const counts = emptyCounts();
      for (const row of placementRows) {
        if (row.placement === placement) addCounts(counts, row);
      }
      return { placement, ...counts };
    });

  return {
    params,
    capturedAt: capturedAt.toISOString(),
    startDate,
    endDate,
    summary: {
      totalClicks: totals.clicks,
      totalImpressions: totals.impressions,
      impressionDays,
      completeExposureCoverage,
      ...calculateCtr(totals, completeExposureCoverage),
    },
    daily,
    topPages,
    placements,
    methodologyNote: [
      SPONSOR_REPORT_METHODOLOGY_NOTE,
      "按 UTC 自然日统计，仅含完整日期。页面统计排除 /ip-check、/tracking-test、/cms-test。",
      "语言只筛选价格页，版位只筛选参考表。品牌仅作标签，数据可能包含同版位的其他推广，无法按品牌归因。",
      "当日至少有一条曝光记录才计入覆盖天数。覆盖不足时不计算全期点击率。",
    ].join(""),
  };
}

function markdownText(value: string) {
  return value
    .replace(/[\r\n\u2028\u2029]+/g, " ")
    .replace(/([\\|`*[\]])/g, "\\$1")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function renderSponsorReportMarkdown(report: SponsorReportPayload): string {
  const { params, summary, daily, topPages, placements } = report;
  const language = { all: "中文和英文", zh: "中文", en: "英文" }[params.locale];
  const placementNames = {
    all: "全部价格页横幅",
    pricing_card_banner: "套餐页横幅",
    product_overview_banner: "产品概览页横幅",
  };
  return [
    "# GeoSub 赞助商周报",
    "",
    `- 统计周期（UTC）　${report.startDate} 至 ${report.endDate}，共 ${params.days} 天`,
    `- 页面语言　${language}`,
    `- 参考版位　${placementNames[params.placement]}`,
    ...(params.brand ? [`- 品牌标签　${markdownText(params.brand)}`] : []),
    "",
    "## 核心价格页汇总",
    "",
    "| 点击 | 曝光 | 曝光覆盖天数 | 点击率（CTR） |",
    "| ---: | ---: | ---: | ---: |",
    `| ${summary.totalClicks} | ${summary.totalImpressions ?? "未采集"} | ${summary.impressionDays}/${params.days} | ${summary.ctrText} |`,
    "",
    "## 分日明细",
    "",
    "| 日期（UTC） | 点击 | 曝光 | 点击率（CTR） |",
    "| --- | ---: | ---: | ---: |",
    ...daily.map((day) => `| ${day.date} | ${day.clicks} | ${day.impressions ?? "未采集"} | ${day.ctrText} |`),
    "",
    "## Top 页面（按点击数排序，最多 20 页）",
    "",
    ...(topPages.length ? [
      "| 页面路径 | 点击 | 曝光 |",
      "| --- | ---: | ---: |",
      ...topPages.map((page) => `| ${markdownText(page.pagePath)} | ${page.clicks} | ${page.impressions ?? "未采集"} |`),
    ] : ["本期没有符合条件的价格页记录。"]),
    "",
    "## 参考版位（独立聚合维度，不限页面语言）",
    "",
    "| 版位 | 点击 | 曝光 |",
    "| --- | ---: | ---: |",
    ...placements.map((row) => `| ${placementNames[row.placement]} | ${row.clicks} | ${row.impressions ?? "未采集"} |`),
    "",
    "## 口径说明",
    "",
    report.methodologyNote,
    "",
  ].join("\n");
}

export function renderSponsorReportCsv(report: SponsorReportPayload): string {
  const { params, summary, daily, topPages, placements } = report;
  const rows = [
    ["row_type", "date_or_key", "locale", "placement", "clicks", "impressions", "ctr", "note"],
    ["summary", `${report.startDate}/${report.endDate}`, params.locale, "", summary.totalClicks,
      summary.totalImpressions, summary.ctrText, `曝光覆盖 ${summary.impressionDays}/${params.days} 天`],
    ...daily.map((day) => ["daily", day.date, params.locale, "", day.clicks, day.impressions, day.ctrText, ""]),
    ...topPages.map((page) => ["page", page.pagePath, page.pagePath.split("/")[1], "", page.clicks, page.impressions, "", ""]),
    ...placements.map((row) => ["placement", "", "", row.placement, row.clicks, row.impressions, "", "独立聚合，不限页面语言"]),
    ...(params.brand ? [["note", "brand", "", "", "", "", "", params.brand]] : []),
    ["note", "methodology", "", "", "", "", "", report.methodologyNote],
  ];
  return "\uFEFF" + rows.map(formatSafeCsvRow).join("\r\n");
}

export function buildSponsorReportFileName(report: SponsorReportPayload): string {
  const { days, locale, format } = report.params;
  return sanitizeDownloadFileName(`geosub-sponsor-report-${days}d-${locale}-${report.endDate}.${format}`);
}
