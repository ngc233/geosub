import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildSponsorReportFileName,
  buildSponsorReportPayload,
  formatSponsorCtr,
  getSponsorReportUtcWindow,
  isCorePricingPagePath,
  parseSponsorReportParams,
  renderSponsorReportCsv,
  renderSponsorReportMarkdown,
  SPONSOR_REPORT_METHODOLOGY_NOTE,
  type SponsorReportPageDailyRow,
  type SponsorReportParams,
} from "./sponsor-report.ts";

const capturedAt = new Date("2027-01-03T00:01:00+08:00");
const window7 = getSponsorReportUtcWindow(7, capturedAt);
const { dates } = window7;
const pagePath = "/zh/ai-pricing/demo";
const row = { date: dates[0], pagePath, clicks: 2, impressions: 20 };

function report(pageDailyRows: SponsorReportPageDailyRow[] = [], overrides: Partial<SponsorReportParams> = {}) {
  return buildSponsorReportPayload({
    params: { ...parseSponsorReportParams({ locale: "zh" }), ...overrides },
    capturedAt,
    ...window7,
    pageDailyRows,
    placementRows: [{ placement: "pricing_card_banner", clicks: 99, impressions: 1000 }],
  });
}

test("支持两种参数来源，非法值回退，品牌去除控制字符并限制长度", () => {
  const query = new URLSearchParams("days=30&locale=en&placement=product_overview_banner&format=json");
  query.set("brand", "  A\nB\t\u0000" + "品".repeat(70));
  assert.deepEqual(parseSponsorReportParams(query), {
    days: 30, locale: "en", placement: "product_overview_banner", format: "json", brand: "AB" + "品".repeat(62),
  });
  assert.deepEqual(parseSponsorReportParams({
    days: "7", locale: ["zh"], placement: "pricing_card_banner", format: "csv", brand: "  示例  ",
  }), { days: 7, locale: "zh", placement: "pricing_card_banner", format: "csv", brand: "示例" });
  assert.deepEqual(parseSponsorReportParams({
    days: "30days", locale: "zh-tw", placement: "ip_check_bottom", format: "html", brand: " \n\t ",
  }), { days: 7, locale: "all", placement: "all", format: "md", brand: null });
});

test("限定中英文三类价格页，排除测试、IP 自检和异常路径", () => {
  for (const locale of ["zh", "en"] as const) {
    for (const category of ["ai-pricing", "streaming-pricing", "software-pricing"]) {
      const base = "/" + locale + "/" + category;
      assert.ok(isCorePricingPagePath(base));
      assert.ok(isCorePricingPagePath(base + "/demo/plan/?ref=x#top", locale));
      assert.equal(isCorePricingPagePath(base, locale === "zh" ? "en" : "zh"), false);
    }
    for (const slug of ["ip-check", "tracking-test", "cms-test", "guides"]) {
      assert.equal(isCorePricingPagePath("/" + locale + "/" + slug + "/demo"), false);
    }
  }
  for (const path of [
    "", "/ja/ai-pricing/demo", "/zh-tw/software-pricing", "/en/ai-pricing-other",
    pagePath + "/../x", pagePath + "/%2f", pagePath + "\\x", pagePath + " x", pagePath + "\u0001",
  ]) assert.equal(isCorePricingPagePath(path), false, path);
});

test("UTC 窗口跨年，排除当天，完整覆盖时以总点击除以总曝光", () => {
  assert.deepEqual(dates, ["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  const month = getSponsorReportUtcWindow(30, capturedAt);
  assert.equal(month.dates.length, 30);
  assert.equal(month.startDate, "2026-12-03");
  assert.equal(month.endDate, "2027-01-01");
  const data = report([
    ...dates.map((date) => ({ ...row, date })),
    { ...row, pagePath: "/zh/software-pricing/tools", clicks: 1, impressions: 60 },
    { ...row, date: "2026-12-25" }, { ...row, date: "2027-01-02" },
    { ...row, pagePath: "/en/ai-pricing/demo" }, { ...row, pagePath: "/zh/ip-check" },
    { ...row, clicks: NaN, impressions: -1 },
  ]);
  assert.deepEqual(data.summary, {
    totalClicks: 15, totalImpressions: 200, impressionDays: 7,
    completeExposureCoverage: true, ctr: 0.075, ctrText: "7.5%",
  });
  assert.deepEqual(data.daily.map((day) => day.date), dates);
  assert.deepEqual(data.daily[0], { date: dates[0], clicks: 3, impressions: 80, ctr: 0.0375, ctrText: "3.8%" });
  assert.equal(data.topPages[0].clicks, 14);
  assert.equal(data.topPages[0].impressions, 140);
  assert.deepEqual(data.placements.map((p) => [p.placement, p.clicks, p.impressions]), [
    ["pricing_card_banner", 99, 1000], ["product_overview_banner", 0, null],
  ]);
});

test("按天去重曝光覆盖，区分未采集、覆盖不足、零曝光与版位参考", () => {
  const missing = report([{ ...row, impressions: null }]);
  assert.equal(missing.summary.totalImpressions, null);
  assert.equal(missing.summary.ctr, null);
  assert.equal(missing.summary.ctrText, "未采集");
  const partial = report([
    row, { ...row, pagePath: pagePath + "/plus" }, { ...row, date: dates[1], impressions: 0 },
  ], { placement: "product_overview_banner" });
  assert.equal(partial.summary.impressionDays, 2);
  assert.equal(partial.summary.completeExposureCoverage, false);
  assert.equal(partial.summary.ctr, null);
  assert.equal(partial.summary.ctrText, "覆盖不足");
  assert.equal(partial.daily[1].ctrText, "—");
  assert.deepEqual(partial.daily[2], { date: dates[2], clicks: 0, impressions: null, ctr: null, ctrText: "未采集" });
  assert.deepEqual(partial.placements.map((p) => p.placement), ["product_overview_banner"]);
  assert.equal(partial.summary.totalClicks, 6);
  assert.equal(formatSponsorCtr(1, null, false), "未采集");
  assert.equal(formatSponsorCtr(1, 0, false), "覆盖不足");
  assert.equal(formatSponsorCtr(1, 3), "33.3%");
});

test("Top 页面按点击、曝光、路径排序，只取前 20，汇总保留全部页面", () => {
  const data = report([
    ...Array.from({ length: 21 }, (_, i) => ({ ...row, pagePath: pagePath + "/" + (30 - i) })),
    { ...row, pagePath: pagePath + "/high", impressions: 30 },
    { ...row, pagePath: pagePath + "/first", clicks: 3, impressions: 10 },
  ]);
  assert.equal(data.summary.totalClicks, 47);
  assert.equal(data.topPages.length, 20);
  assert.deepEqual(data.topPages.slice(0, 3).map((p) => p.pagePath), [pagePath + "/first", pagePath + "/high", pagePath + "/10"]);
});

test("Markdown 声明独立聚合维度，品牌和路径不能插入新行或拆分表格", () => {
  const data = report([row], { brand: "甲|乙\n冒充标题" });
  assert.equal(SPONSOR_REPORT_METHODOLOGY_NOTE, "按页面与按版位为各自独立聚合维度，不进行交叉虚构拆分。");
  assert.ok(data.methodologyNote.includes(SPONSOR_REPORT_METHODOLOGY_NOTE));
  for (const key of ["UTC", "/ip-check", "/tracking-test", "/cms-test"]) assert.ok(data.methodologyNote.includes(key));
  const md = renderSponsorReportMarkdown({
    ...data, topPages: [{ ...data.topPages[0], pagePath: pagePath + "|列\r\n新行" }],
  });
  for (const key of [data.startDate, data.endDate, "UTC", "甲\\|乙 冒充标题", "demo\\|列 新行", SPONSOR_REPORT_METHODOLOGY_NOTE]) {
    assert.ok(md.includes(key), key);
  }
  assert.equal(buildSponsorReportFileName(report()), "geosub-sponsor-report-7d-zh-2027-01-01.md");
});

test("CSV 使用 BOM 和 CRLF，按行类型导出并中和公式前缀", () => {
  for (const brand of ["=1+1", "+SUM(A1)", "@cmd"]) {
    const csv = renderSponsorReportCsv(report([row], { format: "csv", brand }));
    assert.ok(csv.startsWith("\uFEFFrow_type,"));
    const lines = csv.trimEnd().split("\r\n");
    const types = lines.slice(1).map((line) => line.split(",")[0]);
    const firstNote = types.indexOf("note");
    assert.ok(firstNote > 0 && types.slice(firstNote).every((type) => type === "note"));
    assert.deepEqual(types.slice(0, firstNote), ["summary", ...dates.map(() => "daily"), "page", "placement", "placement"]);
    assert.ok(lines.some((line) => line.split(",").includes("'" + brand)), brand);
  }
});

test("下载路由使用后台只读鉴权、安全响应头和两条参数化 SQL，统计卡提供四个入口", () => {
  const read = (file: string) => readFileSync(new URL("../app/admin/analytics/" + file, import.meta.url), "utf8");
  const route = read("sponsor-report/route.ts");
  assert.match(route, /guardAdminRoute\(request,\s*\{\s*capability:\s*"read",\s*routeName:\s*"\/admin\/analytics\/sponsor-report"/);
  assert.match(route, /adminPrisma as prisma/);
  for (const token of ["applyAdminResponseHeaders(", "sanitizeDownloadFileName(", "logAdminRouteError(", "Content-Disposition"]) {
    assert.ok(route.includes(token), token);
  }
  const queries = route.match(/`[^`]*FROM\s+daily_stats\b[^`]*`/gi) ?? [];
  assert.equal(queries.length, 2);
  assert.match(route, /dimension_type\s*=\s*'page'/);
  assert.match(route, /dimension_type\s*=\s*'partner_placement'/);
  for (const sql of queries) {
    assert.doesNotMatch(sql, /\$\{/);
    for (const bind of ["$1::date", "$2::date", "$3", "$4"]) assert.ok(sql.includes(bind), bind);
  }
  assert.doesNotMatch(route, /\$queryRawUnsafe[^;]*\+/);
  const card = read("PartnerPerformanceSection.tsx");
  for (const query of [
    "days=7&locale=zh&format=md", "days=7&locale=en&format=md",
    "days=7&locale=all&format=csv", "days=30&locale=all&format=csv",
  ]) assert.ok(card.includes("/admin/analytics/sponsor-report?" + query + '"'), query);
});
