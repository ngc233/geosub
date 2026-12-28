import { channel } from "node:diagnostics_channel";

const maxBytes = 16 * 1024;
const counts = channel("geosub.csp.report-count");

function result(status: number) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

function sameOrigin(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  // Browser-generated reports may omit Origin. Require Fetch Metadata in that case.
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return site === "same-origin";
  const url = new URL(request.url);
  const host = request.headers.get("host") || url.host;
  const protocol = request.headers.get("x-forwarded-proto") || url.protocol.slice(0, -1);
  return (protocol === "https" || protocol === "http") && origin === protocol + "://" + host;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return result(403);
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/reports+json" && type !== "application/csp-report") return result(415);
  if (Number(request.headers.get("content-length")) > maxBytes) return result(413);
  if (!request.body) return result(400);

  // Bound chunked input as well. Never log or persist URLs, samples or headers.
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let bytes = 0;
  let payload: unknown;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return result(413);
      }
      text += decoder.decode(value, { stream: true });
    }
    payload = JSON.parse(text + decoder.decode());
  } catch {
    return result(400);
  } finally {
    reader.releaseLock();
  }

  if (type === "application/csp-report") {
    if (!isRecord(payload) || !isRecord(payload["csp-report"])) return result(400);
    counts.publish(1);
  } else {
    if (!Array.isArray(payload) || !payload.length || !payload.every(
      report => isRecord(report) && report.type === "csp-violation" && isRecord(report.body),
    )) return result(400);
    counts.publish(payload.length);
  }
  return result(204);
}
