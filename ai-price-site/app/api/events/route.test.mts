import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { NextRequest } from "next/server.js";
import ts from "typescript";
import { ANALYTICS_CONSENT_COOKIE_NAME } from "../../../lib/analytics-consent.ts";

const require = createRequire(import.meta.url);
const source = ts.transpileModule(readFileSync(new URL("./route.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const granted = "granted.1786451445";
const denied = "denied.1786451446";
const sensitive = "?note=review-test&email=a@b.com#fragment";

function handler() {
  const rows: Record<string, unknown>[] = [];
  const eventLog = {
    create: ({ data }: { data: Record<string, unknown> }) => rows.push(data),
    createMany: ({ data }: { data: Record<string, unknown>[] }) => rows.push(...data),
  };
  const prisma = {
    eventLog,
    $queryRaw: async () => [{ request_count: 1, window_started_at: new Date() }],
    $executeRaw: async () => 0,
  };
  const route = {} as { POST: (request: NextRequest) => Promise<Response> };
  runInNewContext(source, {
    exports: route, Buffer, console, process,
    require(id: string) {
      if (id === "../../../lib/prisma") return { prisma };
      return require(id.startsWith(".") ? id + ".ts" : id);
    },
  });

  const post = (choice: string, data: Record<string, unknown> = {}) =>
    route.POST(new NextRequest("https://site.example/api/events", {
      method: "POST",
      headers: {
        cookie: choice ? ANALYTICS_CONSENT_COOKIE_NAME + "=" + choice : "",
        referer: "https://previous.example/from" + sensitive,
      },
      body: JSON.stringify({ eventKey: "page_view", ...data }),
    }));
  return { post, rows };
}

for (const setting of ["on", "off"]) {
  test(`events with consent ${setting} honor initial refusal and withdrawal`, async (t) => {
    const previous = process.env.GEOSUB_ANALYTICS_CONSENT_ENABLED;
    t.after(() => {
      if (previous === undefined) delete process.env.GEOSUB_ANALYTICS_CONSENT_ENABLED;
      else process.env.GEOSUB_ANALYTICS_CONSENT_ENABLED = previous;
    });
    process.env.GEOSUB_ANALYTICS_CONSENT_ENABLED = setting;
    const { post, rows } = handler();
    for (const [choice, allowed] of [
      ["", setting === "off"], [denied, false], [granted, true], [denied, false], ["denied", false],
    ] as const) {
      const before = rows.length;
      const response = await post(choice);
      assert.equal(rows.length - before, Number(allowed), choice || "no decision");
      assert.equal(response.status, allowed ? 200 : 204);
      if (!allowed) assert.equal(response.headers.has("set-cookie"), false);
    }
  });
}

for (const eventKey of ["page_view", "click_affiliate"]) {
  test(`${eventKey} removes URL parameters and fragments before writing eventLog`, async () => {
    const { post, rows } = handler();
    const click = eventKey === "click_affiliate";
    const response = await post(granted, {
      eventKey,
      pagePath: "/zh/pricing" + sensitive,
      referrer: click ? "https://origin.example/path" + sensitive : undefined,
      ...(click && {
        eventId: "ab342776-4944-4344-b333-444444444444",
        placement: "affiliate_box",
        buttonKey: "partner_cta",
      }),
      metadata: {
        search: sensitive.slice(1),
        href: "https://partner.example/offer" + sensitive,
        nested: ["/zh/products#fragment", { path: "/plans" + sensitive }],
        resultCount: 2,
      },
    });
    assert.equal(response.status, 200);
    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.doesNotMatch(JSON.stringify(row), /review-test|email|a@b\.com|fragment/);
    assert.equal(row.pagePath, "/zh/pricing");
    assert.equal(row.referrer, click ? "https://origin.example/path" : "https://previous.example/from");
    assert.deepEqual(JSON.parse(JSON.stringify(row.metadata)), {
      href: "https://partner.example/offer",
      nested: ["/zh/products", { path: "/plans" }],
      resultCount: 2,
    });
    if (click) {
      assert.equal(row.placement, "affiliate_box");
      assert.equal(row.buttonKey, "partner_cta");
      assert.equal(row.id, "ab342776-4944-4344-b333-444444444444");
    }
  });
}
