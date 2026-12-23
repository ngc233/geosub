import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

// Run the real server-only renderer in its supported condition. Count actual
// PDF page objects, so a footer that silently creates pages fails this test.
const run = spawnSync(process.execPath, ["--conditions=react-server", "--experimental-strip-types", "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "--input-type=module", "-e", `
import {renderPricingReportPdf} from './lib/pricing-report-pdf.ts';
import {buildPricingReportDataset} from './lib/pricing-report.ts';
import PDF from "pdfkit";
let headers=0;
const pageText = new Map();
const original=PDF.prototype.text;
PDF.prototype.text=function(value,...args){
 if(value==="#")headers++;
 if (!pageText.has(this.page)) pageText.set(this.page,[]);
 pageText.get(this.page).push(value);
 return original.call(this,value,...args);
};
const rows=[];
for(const locale of ['zh','zh-tw','en','ja','ko','es','tr','ar','fr','it','de','pt']) {
 for(const scenario of ['empty','short','mixed','separate','full','continued']) {
  const plans=scenario==='empty'?[]:Array.from({length:['short','mixed','separate'].includes(scenario)?2:1},(_,i)=>({slug:'plan-'+i,name:'Premium '+i,billing:'monthly',regions:Array.from({length:scenario==='separate'?22:['short','mixed'].includes(scenario)?5:scenario==='full'?39:100},(_,n)=>({rank:n+1,country:'Region '+n,code:n===0 && scenario!=='short' && !(scenario==='mixed' && i===0)?'US':'R'+n,billingPlatform:'web',priceType:'list_price',priceUsd:12.99+i,localPriceValue:12.99+i,currencyCode:'USD',tax:'Tax varies',lastCheckedAt:'2026-10-25',sourceName:'Official',sourceUrl:'https://www.spotify.com/us/premium/',dataQuality:'verified'}))}));
  const dataset=buildPricingReportDataset({product:{slug:'fixture',category:'streaming',name:'Premium',plans},exchangeRates:{},locale,generatedAt:new Date('2026-10-25T00:00:00Z')});
  headers=0;pageText.clear();
  const before=JSON.stringify(dataset),pdf=await renderPricingReportPdf(dataset);
  if(JSON.stringify(dataset)!==before)throw Error('Renderer mutated canonical input');
  const tables=[...pageText.values()].filter(items=>items.includes("#"));
  if(locale==="zh" && (scenario==="short" || scenario==="mixed")){
    const text=tables[0].join("");
    const count=value=>text.split(value).length-1;
    const mixed=scenario==="mixed";
    if(count("暂无美国同套餐价格")!==(mixed?1:2) || count("对比美国")!==(mixed?1:0)
       || count("美国基准")!==(mixed?2:0) || text.includes("无美国基准")) throw Error(text);
  }
  rows.push({locale,scenario,headers,tables:tables.length,pages:[...Buffer.from(pdf).toString('latin1').matchAll(/\\/Type \\/Page\\b/g)].length});
 }
}
console.log(JSON.stringify(rows));
`], { cwd: process.cwd(), encoding: "utf8", timeout: 120000 });
assert.equal(run.status, 0, run.stderr);
const results = JSON.parse(run.stdout) as Array<{locale:string;scenario:string;headers:number;tables:number;pages:number}>;
for (const row of results) {
  test(`${row.locale} ${row.scenario} report has content pages only`, () => {
    assert.equal(row.headers, row.scenario==="empty"?0:["short","mixed","separate"].includes(row.scenario)?2:row.scenario==="full"?1:3);
    assert.equal(row.tables, ["short","mixed"].includes(row.scenario)?1:row.headers);
    if(row.scenario==="separate") assert.equal(row.pages,4);
    else if(row.scenario==="full") assert.equal(row.pages,3);
    else if(row.scenario === "empty") assert.equal(row.pages, 2);
    else if(["short","mixed"].includes(row.scenario)) assert.equal(row.pages, 3);
    else assert.ok(row.pages >= 6 && row.pages <= 8, `100 rows should continue across content pages, got ${row.pages}`);
  });
}
