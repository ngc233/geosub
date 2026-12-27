import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

// Run the real server renderer. Record PDFKit draw calls before font subsetting,
// including horizontal scale and position, so an invisible or squeezed label fails.
function checkReport(checks: string) {
  const result = spawnSync(process.execPath, [
    "--conditions=react-server", "--experimental-strip-types", "--input-type=module", "-e",
    String.raw`
      import assert from "node:assert/strict";
      import PDF from "pdfkit";
      import { buildPricingReportDataset } from "./lib/pricing-report.ts";
      import { renderPricingReportPdf } from "./lib/pricing-report-pdf.ts";
      import { reportMetadata, incompleteConversion } from "./lib/pricing-report-layout-copy.ts";
      import { planFxRows } from "./lib/plan-canvas.ts";

      const region = (code, country, currencyCode, localPriceValue) => ({
        code, country, currencyCode, localPriceValue, billingPlatform: "ios",
        priceType: "list_price", dataQuality: "verified", lastCheckedAt: "2026-12-22",
        sourceName: "Apple App Store",
        sourceUrl: "https://apps.apple.com/" + code.toLowerCase() + "/app/chatgpt/id6448311069?uo=4"
      });
      const us = region("US", "美国", "USD", 8);
      const id = region("ID", "印度尼西亚", "IDR", 75000);
      const go = { slug: "go", name: "ChatGPT Go", billing: "monthly", regions: [us, id] };
      const rates = { IDR: { quoteCurrency: "IDR", source: "frankfurter", rate: 18430,
        fetchedAt: "2026-12-23T01:00:00Z", rateDate: "2026-12-22", isFallback: false } };
      const draw = PDF.prototype.text;
      const pages = new Map();
      PDF.prototype.text = function(value, ...args) {
        if (!pages.has(this.page)) pages.set(this.page, []);
        const [scale, , , , x, bottom] = this._ctm;
        pages.get(this.page).push({ value, x: x + args[0] * scale, y: this.page.height - bottom, scale });
        return draw.call(this, value, ...args);
      };
      const labels = calls => calls.map(c => c.value).join(" ");
      async function render(locale, plans = [go], exchangeRates = rates, hour = "07") {
        pages.clear();
        const generatedAt = new Date("2026-12-23T" + hour + ":00:00Z");
        const product = { name: "ChatGPT", slug: "chatgpt", defaultPlan: "go", plans };
        const data = buildPricingReportDataset({ locale, product, exchangeRates, generatedAt });
        const pdf = Buffer.from(await renderPricingReportPdf(data)).toString("latin1");
        const [cover, plan, ...rest] = pages.values();
        return { cover, plan, rest: rest.flat(), pdf, web: planFxRows(plans[0], exchangeRates, generatedAt) };
      }
    ` + checks,
  ], { encoding: "utf8", timeout: 120_000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
}

test("PDF ranks match the web for current, missing, expired and entirely unavailable FX", () => {
  checkReport(String.raw`
    for (const mode of ["current", "missing", "expired", "none"]) {
      const regions = mode === "none" ? [id] : go.regions;
      const { cover, plan, web } = await render("zh", [{ ...go, regions }],
        mode === "missing" || mode === "none" ? {} : rates, mode === "expired" ? "20" : "07");
      const ranks = plan.filter(c => c.x === 43 && /^(\d+|—)$/.test(c.value)).map(c => c.value);
      assert.deepEqual(ranks, [...web.comparable.regions.map(r => String(r.rank)), ...web.pending.map(() => "—")], mode);
      assert.match(labels(plan), /IDR 75,000/);
      if (mode === "current") {
        for (const page of [cover, plan]) {
          for (const label of ["最低价", "最高价", "$4.07", "$8.00", "1.97×"]) assert.ok(labels(page).includes(label), label);
        }
        continue;
      }
      for (const page of [cover, plan]) {
        assert.doesNotMatch(labels(page), /最低价|最高价|×|按美元从低到高/);
        assert.ok(labels(page).includes(incompleteConversion.zh));
      }
      assert.equal(cover.filter(c => c.y < 215 && c.value === incompleteConversion.zh).length, 1);
      assert.match(labels(plan), /无法折算/);
      if (mode !== "none") assert.match(labels(plan), /\$8\.00/);
      else assert.doesNotMatch(labels(plan), /美国基准/);
    }
  `);
});

test("a pending plan suppresses the cross-plan claim but retains other plans' own comparisons", () => {
  checkReport(String.raw`
    const plus = { ...go, slug: "plus", name: "ChatGPT Plus", regions: [us, region("JP", "日本", "USD", 10)] };
    for (const plans of [[go, plus], [plus, go]]) {
      const { cover, plan } = await render("zh", plans, {});
      const cards = labels(cover.filter(c => c.y >= 140 && c.y < 216));
      assert.doesNotMatch(cards, /最低价|最高价/);
      assert.ok(cards.includes(incompleteConversion.zh));
      assert.match(labels(cover), /1\.25×/);
      assert.match(labels(plan), /1\.25×/);
    }
  `);
});

test("Arabic rule is one LTR URL with a separate key and monthly prices have no stray slash", () => {
  checkReport(String.raw`
    const { cover, plan, rest, pdf } = await render("ar");
    const url = rest.find(c => c.value === "https://apps.apple.com/{CC}/app/chatgpt/id6448311069");
    assert.ok(url);
    assert.ok(rest.some(c => c.y > url.y && c.value.includes(reportMetadata.ar.code)));
    for (const row of go.regions) assert.ok(pdf.includes(row.sourceUrl));
    for (const [page, amount] of [[cover, "$4.07"], [plan, "USD"]]) {
      const unit = page.find(c => c.value.includes("شهريًا") && (page === plan || c.y > 160));
      assert.ok(unit);
      const sameLine = page.filter(c => Math.abs(c.y - unit.y) < 0.1);
      assert.ok(sameLine.some(c => c.x > unit.x && c.value.includes(amount)));
      assert.doesNotMatch(labels(sameLine), /\//);
    }
  `);
});

test("long overview baseline headings fit at full width and Spanish guide keeps EE. UU. together", () => {
  checkReport(String.raw`
    for (const locale of ["fr", "pt", "it", "es"]) {
      const { cover } = await render(locale);
      const header = cover.filter(c => c.y > 247 && c.y < 275 && c.x === 136);
      assert.equal(labels(header).replace(/\s+/g," "), reportMetadata[locale].us);
      assert.ok(header.every(c => c.scale >= 0.999), locale);
      if (locale !== "es") continue;
      assert.ok(header.some(c => /EE\.\sUU\./.test(c.value)));
      const bullets = cover.filter(c => c.value.startsWith("•"));
      assert.equal(bullets.length, 2);
      assert.ok(cover.some(c => c.value.includes("EE. UU.")));
      assert.ok(bullets[1].value.startsWith("• Comprueba"));
    }
  `);
});
