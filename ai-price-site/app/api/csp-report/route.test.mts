import assert from "node:assert/strict";
import { channel } from "node:diagnostics_channel";
import test from "node:test";
import { POST } from "./route.ts";

const send = (body: string, headers: Record<string, string> = {}) => POST(
  new Request("https://example.test/api/csp-report", {
    method: "POST",
    headers: { "content-type": "application/reports+json", "sec-fetch-site": "same-origin", ...headers },
    body,
  }),
);

test("CSP reporting emits counts only and rejects cross-origin, malformed and oversized bodies", async () => {
  const counts: unknown[] = [];
  const capture = (n: unknown) => { counts.push(n); };
  const reports = channel("geosub.csp.report-count");
  reports.subscribe(capture);
  try {
    const row = { type: "csp-violation", body: { documentURL: "https://example.test/private" } };
    const batch = JSON.stringify([row, row]);
    const ok = await send(batch, { origin: "https://example.test" });
    assert.equal(ok.status, 204);
    assert.equal(await ok.text(), "");
    assert.equal(ok.headers.get("cache-control"), "no-store");
    assert.equal((await send(JSON.stringify({ "csp-report": row.body }), {
      "content-type": "application/csp-report; charset=utf-8",
    })).status, 204);
    assert.equal((await send(batch, { origin: "https://other.test" })).status, 403);
    assert.equal((await send(batch, { "sec-fetch-site": "cross-site" })).status, 403);
    assert.equal((await send(batch, { "sec-fetch-site": "" })).status, 403);
    assert.equal((await send(batch, { "content-type": "text/plain" })).status, 415);
    assert.equal((await send(batch, { "content-length": "16385" })).status, 413);
    assert.equal((await send("界".repeat(5500))).status, 413);
    for (const invalid of ["{", "null", "[]", "[{}]", '[{"type":"other","body":{}}]']) {
      assert.equal((await send(invalid)).status, 400);
    }
    assert.deepEqual(counts, [2, 1]);
  } finally {
    reports.unsubscribe(capture);
  }
});

test("WebKit sends a single Reporting API object with the legacy CSP media type", async () => {
  const counts: unknown[] = [];
  const capture = (n: unknown) => { counts.push(n); };
  const reports = channel("geosub.csp.report-count");
  const headers = { "content-type": "application/csp-report", origin: "null" };
  const url = "https://example.test/zh?private=1";
  const body = { documentURL: url, effectiveDirective: "script-src-elem" };
  const row = { type: "csp-violation", url, body };
  const single = JSON.stringify(row);
  reports.subscribe(capture);
  try {
    const ok = await send(single, headers);
    assert.equal(ok.status, 204);
    assert.equal(await ok.text(), "");
    assert.equal(ok.headers.get("cache-control"), "no-store");
    assert.equal((await send(single, { ...headers, "sec-fetch-site": "cross-site" })).status, 403);
    assert.equal((await send(single, { ...headers, "sec-fetch-site": "" })).status, 403);
    assert.equal((await send(single, { ...headers, origin: "https://other.test" })).status, 403);
    assert.equal((await send(single + " ".repeat(16384), headers)).status, 413);
    assert.equal((await send(single)).status, 400);
    for (const invalid of [
      [row], { ...row, type: "other" }, { body, type: row.type }, { ...row, url: 42 },
      { ...row, url: "invalid" }, { ...row, url: "https://other.test/" },
      { ...row, body: [] }, { ...row, body: {} }, { ...row, body: { effectiveDirective: "" } },
    ]) {
      assert.equal((await send(JSON.stringify(invalid), headers)).status, 400);
    }
    assert.deepEqual(counts, [1]);
  } finally {
    reports.unsubscribe(capture);
  }
});
