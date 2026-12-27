import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import test from "node:test";

test("draws registered local icons only and repeats the vector lockup on every page", () => {
  const result = spawnSync(process.execPath, ["--conditions=react-server","--experimental-strip-types","--input-type=module","-e",`
    import assert from "node:assert/strict";
    import PDF from "pdfkit";
    import {renderPricingReportPdf} from "./lib/pricing-report-pdf.ts";
    import {buildPricingReportDataset} from "./lib/pricing-report.ts";
    globalThis.fetch=()=>{throw Error("unexpected network access")};
    const image=PDF.prototype.image, path=PDF.prototype.path;
    let icons, paths;
    PDF.prototype.image=function(file,...args){
      assert.ok(Buffer.isBuffer(file) || file.endsWith("/public/brand-assets/chatgpt.jpg"));
      icons++;
      return image.call(this,file,...args);
    };
    PDF.prototype.path=function(...args){paths++;return path.apply(this,args)};
    for(const slug of ["chatgpt","gta-6","unregistered"]){
      icons=paths=0;
      const product={slug,name:"Sample",plans:[]};
      const bytes=await renderPricingReportPdf(buildPricingReportDataset({product,locale:"zh",exchangeRates:{}}));
      const pdf=Buffer.from(bytes).toString("latin1");
      const pages=pdf.split("/Type /Page\\n").length-1;
      assert.equal(pages,2);
      assert.equal(paths,pages*4);
      assert.equal(icons,slug==="unregistered"?0:pages+1);
      assert.equal(pdf.includes("/Subtype /Image"),slug!=="unregistered");
    }
  `],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);
});
