import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getLatestUsdExchangeRates } from "../../../../lib/exchange-rates";
import { conversionDeadline } from "../../../../lib/price-fx";
import { getPricingDetailProduct } from "../../../../lib/pricing-detail-adapter";
import { buildPricingReportDataset } from "../../../../lib/pricing-report";
import { renderPricingReportPdf } from "../../../../lib/pricing-report-pdf";
import { isSiteLocale } from "../../../../lib/site-locale";

export const runtime = "nodejs";
export const revalidate = 300;

const REPORT_SUFFIX = "-global-pricing.pdf";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string; filename: string }> },
) {
  const { locale, filename } = await params;
  if (!isSiteLocale(locale) || !filename.endsWith(REPORT_SUFFIX)) {
    return new NextResponse("Report not found", { status: 404 });
  }

  const productSlug = filename.slice(0, -REPORT_SUFFIX.length);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(productSlug)) {
    return new NextResponse("Report not found", { status: 404 });
  }

  const product = await getPricingDetailProduct(productSlug, locale);
  if (!product || !product.plans.some((plan) => plan.regions.length > 0)) {
    return new NextResponse("Report not found", { status: 404 });
  }

  const currencies = product.plans.flatMap((plan) =>
    plan.regions.map((region) => region.currencyCode || "USD"),
  );
  const exchangeRates = await getLatestUsdExchangeRates(currencies);
  const generatedAt = new Date();
  const dataset = buildPricingReportDataset({ product, exchangeRates, locale, generatedAt });
  if (dataset.rows.length === 0) {
    return new NextResponse("Report not found", { status: 404 });
  }
  const pdf = await renderPricingReportPdf(dataset);

  // Rendering and font loading take time. Never ship a file whose first
  // contributing quote expired mid-render, or cache past that instant.
  const deadline = Math.min(conversionDeadline(exchangeRates, generatedAt), ...product.plans.flatMap(plan =>
    plan.regions.map(region => region.validThroughMs ?? Number.MAX_SAFE_INTEGER)));
  const ttl = Math.min(300, Math.floor((deadline - Date.now()) / 1000));
  if (ttl < 0) {
    return new NextResponse("Report expired", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const cdnCache = ttl ? `public, max-age=${ttl}, must-revalidate` : "no-store";

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Cache-Control": "no-cache, max-age=0, must-revalidate",
      "CDN-Cache-Control": cdnCache,
      "Cloudflare-CDN-Cache-Control": cdnCache,
      "Content-Disposition": `inline; filename="${productSlug}-${locale}-global-pricing.pdf"`,
      "Content-Type": "application/pdf",
      "Content-Language": locale,
      "X-Robots-Tag": "noindex, nofollow",
      // Validate the rendered file, including renderer/font/link fixes that do
      // not change the canonical pricing snapshot.
      ETag: `"${createHash("sha256").update(pdf).digest("hex")}"`,
      Link: `<${dataset.canonicalReportUrl}>; rel="canonical"`,
      "X-GeoSub-Dataset-Version": dataset.datasetVersion,
      "X-GeoSub-Snapshot-Id": dataset.snapshotId,
    },
  });
}
