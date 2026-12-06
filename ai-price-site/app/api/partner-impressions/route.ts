import type { NextRequest } from "next/server";
import { handlePartnerTrackingPost } from "../../../lib/partner-tracking-server";

export async function POST(request: NextRequest) {
  return handlePartnerTrackingPost(request, "impression");
}
