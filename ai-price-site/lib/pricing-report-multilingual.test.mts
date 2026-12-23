import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

// Observe real PDFKit text calls: missing glyphs and text clipped by a height
// box must fail, even if the response is a valid PDF with the expected prices.
const result = spawnSync(process.execPath, ["--conditions=react-server", "--experimental-strip-types", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--input-type=module", "-e", `
import PDF from 'pdfkit';
import {renderPricingReportPdf} from './lib/pricing-report-pdf.ts';
import {buildPricingReportDataset} from './lib/pricing-report.ts';
const original=PDF.prototype.text;let state;
PDF.prototype.text=function(text,x,y,options){
 if(state&&typeof text==='string'){
  if (state.labels.includes(text)) {
   state.comparisons.push(text);
   if(this.widthOfString(text)>options.width) state.clipped++;
  }
  state.text.push(text);const face=this._font.font;
  for(const char of text)if(!/[\\s\\p{Default_Ignorable_Code_Point}]/u.test(char)&&face&&!face.hasGlyphForCodePoint(char.codePointAt(0)))state.missing.add(char);
  if(options?.height&&options.width&&/\\((US|TR|HK|KR)\\)/.test(text)&&this.heightOfString(text,{width:options.width})>options.height+0.01)state.clipped++;
 }
 return original.call(this,text,x,y,options);
};
const labels={"zh": ["基准", "同价"], "zh-tw": ["基準", "同價"], "en": ["Baseline", "Same as US"], "ja": ["基準", "同額"], "ko": ["기준", "동일 가격"], "es": ["Base", "Igual"], "tr": ["Temel", "Aynı fiyat"], "ar": ["الأساس", "مطابق"], "fr": ["Référence", "Même prix"], "it": ["Base", "Pari"], "de": ["Basis", "Preisgleich"], "pt": ["Base", "Igual"]};
const results=[];
const codes=['US','TR','HK','KR','AR','CA'];
const countries=['United States of America and associated territories','Amerika Birleşik Devletleri ve bağlı bölgeleri','中华人民共和国香港特别行政区及其相关地区','대한민국 및 관련 지역','Argentina','Canada'];
const source='OpenAI 官网价格核验 / 공식 가격 출처 / المصدر الرسمي / vérifié ğİı';
for(const locale of ['zh','zh-tw','en','ja','ko','es','tr','ar','fr','it','de','pt']){
 state={text:[],labels:labels[locale],comparisons:[],missing:new Set(),clipped:0};
 const product={slug:'fixture',name:'Premium',category:'streaming',plans:[{slug:'individual',name:'Premium Individual',billing:'monthly',regions:countries.map((country,i)=>({rank:i+1,country,code:codes[i],billingPlatform:'ios',priceType:'list_price',priceUsd:19.99,localPriceValue:19.99,currencyCode:'USD',tax:'Tax varies',lastCheckedAt:'2026-10-25',sourceName:source+' '+i,sourceUrl:'https://example.org/pricing/'+('long-path-'.repeat(20))+i,dataQuality:'verified'}))}]};
 Object.assign(product.plans[0].regions[1],{currencyCode:'TRY',localPriceValue:399});
 Object.assign(product.plans[0].regions[2],{currencyCode:'HKD',localPriceValue:8.04});
 Object.assign(product.plans[0].regions[5],{priceUsd:19.991,localPriceValue:19.991});
 const exchangeRates={HKD:{baseCurrency:'USD',quoteCurrency:'HKD',source:'Fixture',rate:8,rateDate:'2026-10-24',fetchedAt:'2026-10-24T23:00:00Z',isFallback:false}};
 const dataset=buildPricingReportDataset({product,exchangeRates,locale,generatedAt:new Date('2026-10-25T00:00:00Z')});const before=JSON.stringify(dataset);const bytes=await renderPricingReportPdf(dataset);const text=state.text.join('').replace(/\\s/gu,'');
 if(locale==="zh"){
  if(state.text.filter(value=>value==="2026-10-25").length!==6 || !text.includes("价格日期范围") || !text.includes("美元标价")) throw Error("Missing price dates or USD count");
  const undated=structuredClone(product);
  for(const r of undated.plans[0].regions) delete r.lastCheckedAt;
  const count=state.text.length;
  const comparisons=state.comparisons;
  state.comparisons=[];
  await renderPricingReportPdf(buildPricingReportDataset({product:undated,exchangeRates,locale,generatedAt:new Date('2026-10-25T00:00:00Z')}));
  if(state.text.splice(count).join("").split("暂无").length<8)throw Error("Undated cover and all six rows need localized placeholders");
  state.comparisons=comparisons;
 }
 const expected=dataset.rows.filter(row=>row.differenceVsUsPercent===0).map(row=>labels[locale][row.regionCode==='US'?0:1]);
 if(!state.text.includes('~0%') || expected.length!==3 || JSON.stringify(state.comparisons.slice(-expected.length))!==JSON.stringify(expected)) throw Error(locale+' incorrect US/equal labels '+JSON.stringify(state.comparisons));
 if(!state.text.includes('2026-10-24') || !state.text.includes('—')) throw Error(locale+' missing FX date or unavailable comparison');
 if(locale==='zh' && (!text.includes('TRY399') || !text.includes('无法折算') || !text.includes('$1.01'))) throw Error('Incorrect local, pending or rounded USD output');
 results.push({locale,missing:[...state.missing],clipped:state.clipped,completeNames:text.includes('AppStore')&&countries.every((c,i)=>text.includes((c+' ('+codes[i]+')').replace(/\\s/gu,'')))&&text.includes(source.replace(/\\s/gu,'')),unchanged:before===JSON.stringify(dataset),pdf:Buffer.from(bytes).subarray(0,5).toString()==='%PDF-'});
}
console.log(JSON.stringify(results));
`], { cwd: process.cwd(), encoding: "utf8", timeout: 120000 });
assert.equal(result.status, 0, result.stderr);
for (const row of JSON.parse(result.stdout) as Array<{locale:string;missing:string[];clipped:number;completeNames:boolean;unchanged:boolean;pdf:boolean}>) {
  test(`${row.locale} PDF distinguishes US from equal prices and fits multilingual labels`, () => {
    assert.deepEqual(row.missing, [], "No .notdef glyphs may be drawn");
    assert.equal(row.clipped, 0, "Name must fit its measured row");
    assert.ok(row.completeNames && row.unchanged && row.pdf);
  });
}
