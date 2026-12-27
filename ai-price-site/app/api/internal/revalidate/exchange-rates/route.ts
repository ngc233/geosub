import { readFileSync } from "node:fs";
import path from "node:path";
import { revalidateTag } from "next/cache";
import { PUBLIC_EXCHANGE_RATE_CACHE_TAG } from "../../../../../lib/public-pricing-cache";
import { validScheduledFxProof } from "../../../../../lib/scheduled-fx-proof";
import { invalidatePriceFlights } from "../../../../../lib/verified-price-flight";

// Each rolling slot runs a single immutable build. Retry transient read failures.
let signingKey: string | undefined;
function buildKey() {
  if (signingKey) return signingKey;
  try {
    const manifest = path.join(process.cwd(), process.env.GEOSUB_NEXT_DIST_DIR || ".next", "prerender-manifest.json");
    const key: unknown = JSON.parse(readFileSync(manifest, "utf8")).preview?.previewModeSigningKey;
    if (typeof key === "string" && /^[a-f0-9]{64}$/i.test(key)) signingKey = key;
    return signingKey;
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  const proof = request.headers.get("x-geosub-fx-proof");
  if (!validScheduledFxProof(proof, buildKey)) return new Response(null, { status: 404 });

  invalidatePriceFlights();
  revalidateTag(PUBLIC_EXCHANGE_RATE_CACHE_TAG, { expire: 0 });
  return new Response(null, { status: 204 });
}
