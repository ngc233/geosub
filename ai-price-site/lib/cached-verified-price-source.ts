import "server-only";
import { cache } from "react";
import { readPriceFlight } from "./verified-price-flight";
import { readVerifiedPriceSource } from "./verified-price-source";
import { packVerifiedPriceSource, unpackVerifiedPriceSource } from "./verified-price-cache.ts";
import { getPriceEvidencePreview } from "./price-evidence-preview";

// Cache the complete read once, not one Next cache write per waiting request.
// React still shares one decoded snapshot across consumers within the render.
export const loadVerifiedPriceSource = cache(async () => {
  const scope = getPriceEvidencePreview()?.capturedAt || "public";
  const packed = await readPriceFlight(scope, async () => packVerifiedPriceSource(await readVerifiedPriceSource()));
  return unpackVerifiedPriceSource({ ...packed, rates: structuredClone(packed.rates) });
});
