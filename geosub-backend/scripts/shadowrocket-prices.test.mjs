import test from "node:test";
import assert from "node:assert/strict";
import {
  collectShadowrocketPrices, parseShadowrocketOffer, stageShadowrocketOffer,
} from "./collect-shadowrocket-prices.mjs";

function page(country = "US", currency = "USD", price = 2.99) {
  const store = "https://apps.apple.com/" + country.toLowerCase();
  const finalUrl = store + "/app/shadowrocket/id932747118";
  const app = {
    "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Shadowrocket",
    author: { "@type": "Organization", name: "Shadow Launch Technology Limited",
      url: store + "/developer/shadow-launch-technology-limited/id687237009" },
    offers: { "@type": "Offer", price, priceCurrency: currency },
  };
  const tag = `<script id=software-application type="application/ld+json">${JSON.stringify(app)}</script>`;
  const canonical = `<link rel="canonical" href="${finalUrl}">`;
  const html = canonical + '<script type="application/ld+json">{"@type":"Organization"}</script>' + tag
    + '</head><script type="application/json">{"title":"In-App Purchases","price":9.99}</script>';
  return { html, countryCode: country, finalUrl, tag, canonical, capturedAt: new Date().toISOString() };
}

test("only the paid app offer counts, including USD storefronts in AR and KE", () => {
  for (const [code, unit, amount] of [["US","USD",2.99],["AR","USD",2.99],["KE","USD",3.99],["HK","HKD",22]]) {
    const result = parseShadowrocketOffer(page(code, unit, amount));
    assert.deepEqual([result.countryCode, result.currency, result.rawPrice], [code, unit, amount]);
    assert.match(result.contentHash, /^[a-f0-9]{64}$/);
  }
});

test("reject redirects, conflicting canonical links, impostors, bad or absent JSON-LD and IAP-only documents", () => {
  const p = page();
  for (const finalUrl of [undefined, page("GB").finalUrl, p.finalUrl + "?redirect", p.finalUrl.replace("https:", "http:")]) {
    assert.throws(() => parseShadowrocketOffer({ ...p, finalUrl }), /wrong_storefront/);
  }
  for (const html of [
    p.html.replace(p.canonical, ""), p.canonical + p.html, p.html.replace("/us/app/", "/fr/app/"),
    p.html.replace("932747118", "932747119"), p.html.replace("687237009", "687237008"),
    p.html.replace("Shadow Launch", "Other"), p.html.replace("Shadowrocket", "Other"),
    p.html.replace("/us/developer/", "/ar/developer/"), p.html.replace(p.tag, ""), p.tag + p.html,
    p.html.replace(p.tag, "<!--" + p.tag + "-->"), p.html.replace('{"@context"', 'x{"@context"'),
    p.html.replace("SoftwareApplication", "Product"), p.html.replace('"Offer"', '"AggregateOffer"'),
    p.html.replace('"Offer"', '"Offer","availability":"https://schema.org/OutOfStock"'),
  ]) assert.throws(() => parseShadowrocketOffer({ ...p, html }));
});

test("never infer price, presence or currency from missing, rounded or incompatible values", () => {
  for (const price of [0, -1, null, true, "2.99", {}, [2.99], 0.001, 1e10]) {
    assert.throws(() => parseShadowrocketOffer(page("US", "USD", price)), /invalid_paid_offer/);
  }
  for (const [code, unit] of [["AR", "ARS"], ["KE", "KES"], ["JP", "USD"], ["US", null]]) {
    assert.throws(() => parseShadowrocketOffer(page(code, unit)), /invalid_paid_offer/);
  }
});

test("explicit scope, no default rollout, repeat market fetched once, no storage by default", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, "manual");
    return { status: 200, url, text: async () => page().html };
  };
  for (const countryCodes of [[], ["US", "CN"], ["ALL"], ["../../"], ["us"], ["toString"]]) {
    await assert.rejects(collectShadowrocketPrices({ countryCodes, fetchImpl }));
  }
  assert.equal(calls.length, 0);
  const report = await collectShadowrocketPrices({ countryCodes: ["US", "US"], fetchImpl });
  assert.deepEqual(calls, [page().finalUrl]);
  assert.deepEqual([report.dry_run, report.inserted, report.failed], [1, 0, 0]);
});

test("per-store failures and timeouts are isolated, with no redirection, leaked response or false zero", async () => {
  const report = await collectShadowrocketPrices({
    countryCodes: ["GB","CA","FR","DE","JP","KR","US"], timeoutMs: 20, delayMs: 0,
    async fetchImpl(url, { signal }) {
      if (url.includes("/gb/")) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(resolve, 200);
          signal.addEventListener("abort", () => { clearTimeout(timeout); reject(signal.reason); });
        });
      }
      if (url.includes("/ca/")) return { url, status: 302 };
      if (url.includes("/fr/")) return { url: page().finalUrl, status: 200 };
      if (url.includes("/de/")) throw new Error("private response");
      if (url.includes("/jp/")) return { url, redirected: true, status: 200 };
      if (url.includes("/kr/")) return { url, status: 404 };
      return { url, status: 200, text: async () => page().html };
    },
  });
  assert.deepEqual([report.failed, report.dry_run, report.results[0].reason], [6, 1, "timeout"]);
  assert.ok(report.results.filter(item => item.status === "failed").every(item => !("rawPrice" in item)));
  assert.doesNotMatch(JSON.stringify(report), /private response/);
});

test("rejects non-test destinations and fabricated capture times before any database command", async () => {
  const database = "geosub_collector_test_shadowrocket";
  for (const params of [{ host: "other.invalid", database }, { host: "localhost", database: "other" }]) {
    await assert.rejects(stageShadowrocketOffer({ connectionParameters: params }, page()), /requires_disposable/);
  }
  const client = { connectionParameters: { host: "localhost", database } };
  for (const capturedAt of [null, "", "not-a-date", "2099-12-01T00:00:00Z"]) {
    await assert.rejects(stageShadowrocketOffer(client, { ...page(), capturedAt }), /invalid_capture_time/);
  }
});

// Exercise the public staging entry point without opening a database connection or contacting Apple.
function stagingClient({ busy = false, duplicate = false, missing = false, fx, failWrite = false } = {}) {
  const database = "geosub_collector_test_shadowrocket";
  const statements = [];
  const inserts = [];
  const client = {
    connectionParameters: { host: "127.0.0.1", database },
    async query(sql, args) {
      statements.push(sql);
      if (sql.startsWith("SELECT current_database")) return { rows: [{ db: database, acquired: !busy }] };
      if (sql.includes("FROM products")) {
        assert.equal(args[2], "shadowrocket-one-time");
        return { rows: missing ? [] : [{ product_id: "p", plan_id: "pl", source_id: "s",
          country_id: args[0], currency: args[0] === "AR" ? "ARS" : "HKD" }] };
      }
      if (sql.includes("FROM price_observations")) return { rows: [{ duplicate }] };
      if (sql.includes("FROM latest_exchange_rates")) return { rows: fx ? [fx] : [] };
      if (sql.startsWith("INSERT INTO price_observations")) {
        if (failWrite) throw new Error("test write failed");
        inserts.push(args);
      } else {
        assert.match(sql, /^(BEGIN|SET LOCAL|ROLLBACK|COMMIT)/);
      }
      return { rows: [] };
    },
  };
  return { client, statements, inserts };
}

test("lock contention is retryable and a duplicate capture never inserts", async () => {
  const quote = page("AR");
  const blocked = stagingClient({ busy: true });
  assert.equal((await stageShadowrocketOffer(blocked.client, quote)).status, "lock_busy");
  assert.equal(blocked.statements.at(-1), "ROLLBACK");
  assert.equal(blocked.inserts.length, 0);
  const retry = stagingClient();
  assert.equal((await stageShadowrocketOffer(retry.client, quote)).status, "inserted");
  assert.equal(retry.inserts.length, 1);
  const repeated = stagingClient({ duplicate: true });
  assert.equal((await stageShadowrocketOffer(repeated.client, quote)).status, "skipped");
  assert.equal(repeated.inserts.length, 0);
});

test("clean repeatable samples still require manual review, with original amount and independent FX date", async () => {
  const fx = { rate: 7.8, rate_date: "2026-12-18" };
  const { client, statements, inserts } = stagingClient({ fx });
  for (const evidence of [page("AR"), page("HK","HKD",22)]) {
    await stageShadowrocketOffer(client, evidence);
    assert.equal(statements.at(-1), "COMMIT");
  }
  assert.equal(statements.filter(sql => sql.includes("FROM latest_exchange_rates")).length, 1);
  assert.deepEqual(inserts.map(row => row.slice(4,7)), [[2.99,"USD",2.99],[22,"HKD",2.82]]);
  const payload = JSON.parse(inserts[1][8]);
  assert.equal(payload.review_only, true);
  assert.equal(payload.raw_snapshot.billingCycle, "one_time");
  assert.equal(payload.raw_snapshot.identityEvidence, "SoftwareApplication.offers");
  assert.equal(payload.raw_snapshot.priceSelection.selectedRawPrice, 22);
  assert.equal(payload.fx_rate_date, fx.rate_date);
  assert.match(inserts[0][9], /manual identity/);
  assert.doesNotMatch(inserts[0][9], /non-USD storefront/);
  assert.ok(statements.some(sql => sql.includes("'ios','list_price'") && sql.includes("'pending',TRUE")));
  assert.doesNotMatch(statements.join(" "), /region_prices|approve_price_observation|UPDATE products/);
});

test("wrong catalog, unusable FX and storage failure roll back without a replacement price", async () => {
  for (const options of [{ missing: true }, {}, { fx: { rate: 0 } }, { fx: { rate: 7.8 }, failWrite: true }]) {
    const { client, statements, inserts } = stagingClient(options);
    await assert.rejects(stageShadowrocketOffer(client, page("HK","HKD",22)), /unverified_catalog|missing_fresh_fx|test write failed/);
    assert.equal(statements.at(-1), "ROLLBACK");
    assert.equal(inserts.length, 0);
  }
});
