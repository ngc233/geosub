import { NextRequest, NextResponse } from "next/server";
import { isValidPublicIpInput, lookupIpIntelligence } from "../../../lib/ip-lookup";
import { evaluateIpRisk } from "../../../lib/ip-risk-evaluator";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const rawCustomIp = request.nextUrl.searchParams.get("ip")?.trim() || null;
  const clientTimezone = request.nextUrl.searchParams.get("tz")?.slice(0, 80) ?? null;

  let validatedCustomIp: string | null = null;
  if (rawCustomIp) {
    validatedCustomIp = isValidPublicIpInput(rawCustomIp);
    if (!validatedCustomIp) {
      return NextResponse.json(
        {
          error: "invalid_ip",
          message: "请输入有效的公网 IPv4 或 IPv6 地址（不支持内网或回环地址）。",
        },
        {
          status: 400,
          headers: {
            "Cache-Control": "no-store",
          },
        },
      );
    }
  }

  try {
    const intelligence = await lookupIpIntelligence(request.headers, validatedCustomIp);
    // Only compare browser timezone when checking the user's own egress IP.
    const assessment = evaluateIpRisk(
      intelligence,
      validatedCustomIp ? null : clientTimezone,
    );

    return NextResponse.json(
      {
        checkedAt: new Date().toISOString(),
        isCustomQuery: Boolean(validatedCustomIp),
        intelligence,
        assessment,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        error: "ip_check_failed",
        message: "IP purity check is temporarily unavailable. Please try again shortly.",
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
