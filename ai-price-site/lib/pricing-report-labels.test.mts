import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import type { ProductPlan, RegionPrice } from "./public-pricing-model.ts";
import { launchedSiteLocales } from "./site-locale.ts";

const treatments = {
  unknown: true, tax_included: true, tax_excluded: true,
  included_likely: true, varies_by_region: true, checkout_may_add: true,
} satisfies Record<NonNullable<RegionPrice["taxTreatment"]> | "tax_included" | "tax_excluded", true>;
const cycles = {
  monthly: true, yearly: true, weekly: true, quarterly: true, lifetime: true, one_time: true, unknown: true,
} satisfies Record<ProductPlan["billing"], true>;

// Test actual strings sent to PDFKit, including fallback values outside the typed input.
const keys = [...Object.keys(treatments), "future_tax", "constructor"];
const periods = [...Object.keys(cycles), "future_cycle"];
const result = spawnSync(process.execPath, ["--conditions=react-server", "--experimental-strip-types", "--input-type=module", "-e", `
import PDF from "pdfkit";
import {renderPricingReportPdf,formatTaxNote,reportBilling} from "./lib/pricing-report-pdf.ts";
import {buildPricingReportDataset} from "./lib/pricing-report.ts";
const out={}, original=PDF.prototype.text;
let items;
PDF.prototype.text=function(value,...args) {
  items.push(value);
  return original.call(this,value,...args);
};
for(const locale of ${JSON.stringify(launchedSiteLocales)}) {
 const plans=${JSON.stringify(periods)}.map(billing=>({slug:billing,name:"Plan",billing,
   regions:${JSON.stringify(keys)}.map((taxTreatment,i)=>({taxTreatment,code:"R"+i,country:"Test",tax:"LABELTEST",
   billingPlatform:"ios",priceType:"list_price",localPriceValue:i+1,currencyCode:"USD",dataQuality:"verified"}))}));
 if(formatTaxNote("unknown"," ",locale)!==formatTaxNote("unknown","LABELTEST",locale).split(/[；;،.]/)[0]) throw Error(locale);
 items=[];
 await renderPricingReportPdf(buildPricingReportDataset({product:{name:"Test",slug:"test",plans},exchangeRates:{},locale}));
 const text=items.join("").replaceAll(" ","");
 if(!text.includes("LABELTEST") || !text.includes("AppStore")) throw Error(locale);
 out[locale]=plans.flatMap(p=>{
   const cycle=reportBilling(p.billing,locale);
   if(!text.includes(cycle.replaceAll(" ",""))) throw Error(locale+" "+cycle);
   return [cycle,...p.regions.map(r=>formatTaxNote(r.taxTreatment,r.tax,locale))];
 });
}
console.log(JSON.stringify(out));
`], { encoding: "utf8", timeout: 120000 });
assert.equal(result.status, 0, result.stderr);
const output = JSON.parse(result.stdout);
for (const locale of launchedSiteLocales) test(`${locale} report tax and billing matrix`, () => {
  const items: string[] = output[locale];
  assert.equal(items.length, periods.length * (keys.length + 1));
  const headings: string[] = [];
  for (const period of periods) {
    const heading = items.shift()!;
    headings.push(heading);
    assert.doesNotMatch(heading, /_|\b(monthly|yearly|weekly|quarterly|lifetime|unknown)\b/);
    if (period === "monthly" && locale === "zh") assert.match(heading, /月付/);
    const labels = items.splice(0, keys.length);
    for (const label of labels) assert.doesNotMatch(label, /_|included likely|varies by region|checkout may add|future tax/i);
    for (const label of labels) {
      const cjk = ["zh", "zh-tw", "ja"].includes(locale);
      assert.ok(label.endsWith((cjk ? "；" : locale === "ko" ? "; " : locale === "ar" ? "، " : ". ") + "LABELTEST"));
      if (cjk) assert.doesNotMatch(label, /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]\./u);
    }
    assert.equal(new Set(labels.slice(0, 6)).size, 6, "unmapped known treatment fell back to unknown");
    assert.equal(labels[6], labels[0]);
    assert.equal(labels[7], labels[0]);
    if (locale === "zh") {
      assert.match(labels[3], /^通常含税 · 未确认/);
      assert.match(labels[4], /^因地区而异/);
    }
  }
  assert.equal(new Set(headings).size, 7);
  assert.equal(headings.at(-1), headings.at(-2));
});
