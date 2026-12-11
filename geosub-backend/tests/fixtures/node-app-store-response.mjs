import { createRequire } from "node:module";
import path from "node:path";
import { mock } from "node:test";

const fixture = JSON.parse(process.env.GEOSUB_NODE_APP_STORE_FIXTURE);
mock.timers.enable({ apis: ["Date"], now: new Date(fixture.capturedAt) });

if (path.basename(process.argv[1]) === "render-app-store-prices.mjs") {
  const url = process.argv[process.argv.indexOf("--url") + 1];
  console.log(JSON.stringify({ ok: false, finalUrl: url, status: 503, items: [] }));
  process.exit(0);
}

globalThis.fetch = async (url) => {
  const endpoint = new URL(url);
  if (endpoint.hostname === "apps.apple.com") {
    const code = endpoint.pathname.split("/")[1].toUpperCase();
    const page = fixture.pages[code];
    if (!page) throw new Error(`Unexpected storefront ${code}`);
    const items = (page.items || []).map(([leadingText, trailingText]) => ({ $kind: "textPair", leadingText, trailingText }));
    const html = page.render ? "<html></html>" : `<script>${JSON.stringify({ title: "In-App Purchases", items })}</script>`;
    return { status: page.status ?? 200, url: page.finalUrl ?? url, text: async () => html };
  }
  if (endpoint.hostname === "api.frankfurter.app" || endpoint.hostname === "open.er-api.com") {
    const data = fixture.fx?.[endpoint.hostname];
    console.log(`FIXTURE_FX=${endpoint.href}`);
    return { ok: Boolean(data), status: data ? 200 : 503, json: async () => data };
  }
  throw new Error(`Unexpected fixture request to ${endpoint.hostname}`);
};

if (process.argv.includes("--dry-run")) {
  const { Client } = createRequire(path.join(process.env.GEOSUB_FRONTEND_DIR, "package.json"))("pg");
  const query = Client.prototype.query;
  const verbs = [];
  Client.prototype.query = function (sql, ...args) {
    verbs.push(String(sql).trimStart().split(/\s+/, 1)[0].toUpperCase());
    return query.call(this, sql, ...args);
  };
  process.on("exit", () => console.log(`FIXTURE_SQL=${JSON.stringify(verbs)}`));
}
