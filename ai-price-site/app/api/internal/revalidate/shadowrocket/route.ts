import { revalidatePath } from "next/cache";
import { isValidInternalRevalidationToken } from "../../../../../lib/internal-revalidation-auth";
import { getPricingDetailPath, getPricingListPath, getPricingPlanPath } from "../../../../../lib/pricing-routes";
import { invalidatePublicPricingFromRoute } from "../../../../../lib/public-pricing-cache-actions";
import { paidApp } from "../../../../../lib/software-purchase-scope";

export const dynamic = "force-dynamic";

// No collector job exists for this pilot. Only invalidate the fixed software
// paths after a committed publication or withdrawal, never a caller's URL.
export async function POST(request: Request) {
  const token = request.headers.get("x-geosub-internal-revalidation");
  if (!process.env.GEOSUB_INTERNAL_REVALIDATE_TOKEN?.trim() ||
      !isValidInternalRevalidationToken(token)) {
    return new Response(null, { status: 404 });
  }
  if (new URL(request.url).search || request.headers.has("transfer-encoding") ||
      (request.headers.get("content-length") ?? "0") !== "0" || (await request.text()) !== "") {
    return new Response(null, { status: 400 });
  }

  invalidatePublicPricingFromRoute(paidApp.slug);
  revalidatePath("/sitemap.xml");
  for (const locale of ["zh", "en"] as const) {
    revalidatePath(getPricingListPath(locale, "software"));
    revalidatePath(getPricingDetailPath(locale, "software", paidApp.slug));
    revalidatePath(getPricingPlanPath(locale, "software", paidApp.slug, paidApp.plan));
  }
  return new Response(null, { status: 204 });
}
