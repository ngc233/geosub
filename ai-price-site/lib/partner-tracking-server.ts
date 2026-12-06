import { NextResponse, type NextRequest } from "next/server";
import type { PartnerTrackingKind } from "./partner-click-tracking";
import {
  processPartnerTrackingPost,
  type PartnerTrackingDbClient,
} from "./partner-tracking-core";
import { prisma } from "./prisma";

export {
  getPartnerTrackingDiagnostics,
  type PartnerTrackingDiagnosticsSnapshot,
} from "./partner-tracking-core";

export async function handlePartnerTrackingPost(
  request: NextRequest,
  kind: PartnerTrackingKind,
): Promise<NextResponse> {
  const result = await processPartnerTrackingPost(request, kind, {
    db: prisma as unknown as PartnerTrackingDbClient,
  });

  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return new NextResponse(null, { status: result.status });
}
