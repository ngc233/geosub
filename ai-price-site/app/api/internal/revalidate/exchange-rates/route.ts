import { readFileSync } from "node:fs";
import path from "node:path";
import { revalidateTag } from "next/cache";
import { PUBLIC_EXCHANGE_RATE_CACHE_TAG } from "../../../../../lib/public-pricing-cache";
import { validScheduledFxProof } from "../../../../../lib/scheduled-fx-proof";
import { invalidatePriceFlights } from "../../../../../lib/verified-price-flight";

export async function POST(request: Request) {
  const proof = request.headers.get("x-geosub-fx-proof");
  if (!proof) return new Response(null, { status: 404 });
  let key: unknown;
  try {
    const manifest = path.join(process.cwd(), process.env.GEOSUB_NEXT_DIST_DIR || ".next", "prerender-manifest.json");
    key = JSON.parse(readFileSync(manifest, "utf8")).preview?.previewModeSigningKey;
  } catch {
    return new Response(null, { status: 404 });
  }
  if (!validScheduledFxProof(proof, key)) return new Response(null, { status: 404 });

  invalidatePriceFlights();
  revalidateTag(PUBLIC_EXCHANGE_RATE_CACHE_TAG, { expire: 0 });
  return new Response(null, { status: 204 });
}
