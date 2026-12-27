import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("cover selects the next plan, shows date range, separates missing FX provenance and moves links to regions", () => {
  const result = spawnSync(process.execPath, ["--conditions=react-server","--experimental-strip-types","--input-type=module","-e",`
    import assert from "node:assert/strict";
    import PDF from "pdfkit";
    import {buildPricingReportDataset} from "./lib/pricing-report.ts";
    import {renderPricingReportPdf} from "./lib/pricing-report-pdf.ts";
    const original = PDF.prototype.text;
    const labels = [];
    PDF.prototype.text=function(value,...args) {
      labels.push(value);
      return original.call(this,value,...args);
    };
    const url="https://apps.apple.com/jp/app/sample/id123?uo=4";
    const plans=["Go","Plus","Pro"].map((name,i)=>({
      slug:name,name,billing:"monthly",regions:[{country:"日本",code:"JP",billingPlatform:"ios",
      currencyCode:"USD",localPriceValue:5+i,lastCheckedAt:i?"2026-12-22":"2026-12-01",
      priceType:"list_price",sourceUrl:url,sourceName:"Apple App Store",dataQuality:"verified"}]
    }));
    for(const defaultPlan of ["Go","Pro"]) {
      labels.length=0;
      const product={name:"Sample",slug:"chatgpt",defaultPlan,plans};
      const d=buildPricingReportDataset({product,locale:"zh",exchangeRates:{},generatedAt:new Date("2026-12-23")});
      d.freshness.unrecorded=[{date:"2026-12-21",count:1}];
      const pdf=Buffer.from(await renderPricingReportPdf(d)).toString("latin1");
      assert.ok(labels.includes((defaultPlan==="Go"?"Plus":"Pro")+" · 最低价"));
      assert.ok(labels.includes("12-01 – 12-22"));
      assert.equal(labels.filter(v=>v==="超过 14 天未核验 · 1").length,2);
      assert.ok(labels.includes("汇率来源 · 0"));
      assert.ok(labels.includes("汇率来源未记录"));
      assert.ok(labels.includes("无美国同套餐基准"));
      assert.ok(!labels.join("").includes("US —"));
      for(const label of ["产品图标","美国基准","采集方式","链接规则"]) assert.ok(labels.includes(label));
      assert.ok(labels.includes("https://apps.apple.com/{国家代码}/app/sample/id123（共 1 个地区）"));
      assert.equal(pdf.split(url).length-1,3);
    }
  `], {encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);
});
