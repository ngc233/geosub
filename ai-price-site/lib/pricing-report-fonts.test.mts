import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import test from "node:test";
import { getPricingReportFontFiles } from "./pricing-report-fonts.ts";

// Use PDFKit's installed font reader, so this verifies real font coverage rather
// than just a filename or PDF response status. No additional runtime dependency.
const require = createRequire(import.meta.url);
const fontkit = require("fontkit") as {
  openSync(file: string): { hasGlyphForCodePoint(code: number): boolean };
};
const required = "Spotify Premium Individual Family USD $12.99 $21.99 0123456789 éèçâœüöäßğİıŞş – · ’";

for (const locale of ["es", "tr", "fr", "it", "de", "pt"] as const) {
  test(`${locale} PDF fonts cover prices, basic Latin, accents and Turkish characters`, () => {
    const files = getPricingReportFontFiles(locale);
    for (const file of [files.regular, files.bold]) {
      const font = fontkit.openSync(path.resolve(file.startsWith("assets/") ? file : `node_modules/${file}`));
      const missing = [...new Set(required)].filter(char => !font.hasGlyphForCodePoint(char.codePointAt(0)!));
      assert.deepEqual(missing, [], `${locale} missing glyphs: ${missing.join("")}`);
    }
  });
}

import { spawnSync } from "node:child_process";
import { launchedSiteLocales } from "./site-locale.ts";

test("each report embeds separate regular and bold font objects at 400 and 700", () => {
  // PDFKit removes OS/2 from its subsets. Read it on the actual drawing face,
  // then match the PostScript names against distinct embedded PDF descriptors.
  const run = spawnSync(process.execPath, ["--conditions=react-server", "--experimental-strip-types", "--input-type=module", "-e", `
    import assert from "node:assert/strict";
    import PDF from "pdfkit";
    import { renderPricingReportPdf } from "./lib/pricing-report-pdf.ts";
    import { buildPricingReportDataset } from "./lib/pricing-report.ts";
    const text = PDF.prototype.text, faces = new Map();
    PDF.prototype.text = function(...args) {
      const f = this._font.font;
      faces.set(f.postscriptName, f["OS/2"].usWeightClass);
      return text.apply(this, args);
    };
    for (const locale of ${JSON.stringify(launchedSiteLocales)}) {
      faces.clear();
      const dataset = buildPricingReportDataset({ locale, product: {name:"Sample",slug:"test",plans:[]}, exchangeRates:{} });
      const pdf = Buffer.from(await renderPricingReportPdf(dataset)).toString("latin1");
      const objects = new Map();
      for (const [name, weight] of faces) {
        assert.ok([400,700].includes(weight), locale + name);
        const part = pdf.split("/FontName /").find(s => s.startsWith(name,7));
        const ref = part?.split("endobj")[0].match(/FontFile[23] (\\d+) 0 R/);
        assert.ok(ref, locale + name);
        objects.set(weight,ref[1]);
      }
      assert.equal(new Set(objects.values()).size, 2, locale);
    }
  `], { encoding: "utf8", timeout: 120000 });
  assert.equal(run.status, 0, run.stderr);
});
