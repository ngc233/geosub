import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { scoreRun, summarizeRuns, summarizePrices, healthLimits, readSnapshot, report } from './report-collector-health.mjs';

const now = new Date('2026-12-27T07:00:00Z');
const ago = hours => new Date(+now - hours * 3600_000).toISOString();
const codes = ['US', 'GB', 'CA', 'NO', 'SE', 'TH', 'VN', 'ZA', 'FR', 'JP'];
const run = (age, count, countries = codes) => ({
  product: 'test', platform: 'ios', schedule: 'weekly_full', status: 'succeeded',
  started_at: ago(age), requested: countries, inserted: 0,
  stores: countries.map(country_code => ({ country_code, status: 'available_with_prices' })),
  verified: countries.slice(0, count),
});

test('404 is a completed probe, never an updated price; historical empty runs stay diagnosable', () => {
  const outage = age => ({ ...run(age, 0), product: 'kimi', verified: null, observed: 0,
    stores: codes.map(country_code => ({country_code, status: 'not_available'})) });
  const result = scoreRun(outage(0));
  assert.equal(result.completed,10);
  assert.equal(result.parsed,0);
  assert.equal(result.effective,0);
  assert.equal(result.event,'all_unavailable');
  const [incident] = summarizeRuns([outage(24),outage(0)]);
  assert.equal(incident.severity,'critical');
  assert.equal(incident.consecutive,2);
  assert.deepEqual(incident.affected,codes.toSorted());
  const [recovery] = summarizeRuns([outage(24),outage(48),{ ...run(0,10), product: 'kimi' }]);
  assert.equal(recovery.event,'recovered');
});

test('same-price revalidation counts once per target; only identical scopes establish a baseline', () => {
  const latest = run(1,7);
  latest.verified.push('US','ZZ');
  const history = Array.from({length:7},(_,i)=>run(24*i+12,10));
  const [drop] = summarizeRuns([latest,...history]);
  assert.equal(drop.effective,7);
  assert.equal(drop.rate,0.7);
  assert.equal(drop.event,'coverage_drop');
  const subsets = history.map(r=>({...r,requested:['CA','GB','US']}));
  assert.ok(!summarizeRuns([latest,...subsets]).some(r=>r.event==='coverage_drop'));
  assert.equal(scoreRun(run(0,10)).event,'ok');
  assert.equal(scoreRun(run(0,0,[])).rate,null);
  assert.equal(scoreRun({...latest,verified:null}).effective,null,'older stores lack a precise effective count');
});

test('zero evidence alerts distinguish retries, capture failures, and evidence pending approval',()=>{
  const idle = run(0,0);
  assert.equal(scoreRun(idle).event,'zero_effective');
  assert.equal(scoreRun({...idle,skipped:10}).event,'sampling_cooldown');
  assert.equal(scoreRun({...idle,skipped:1}).event,'zero_effective');
  assert.equal(scoreRun({...idle,status:'failed'}).event,'review_or_job_failed');
  assert.equal(scoreRun({...idle,anomalies:4}).event,'isolated');
  assert.equal(scoreRun({...idle,waiting:2}).event,'pending_review');
  assert.equal(scoreRun({...idle,stores:[],status:'failed'}).event,'failed');
  assert.equal(summarizeRuns([idle,{...run(1,0),review_retry:true}])[0].consecutive,1);
  const web = {...run(0,0),platform:'web',requested:['US','CA'],markets:[
    {country_code:'US',status:'complete',http_status:200,verified_this_run:2},
    {country_code:'CA',status:'failed',http_status:429},
  ]};
  const partial = scoreRun(web);
  assert.equal(partial.effective,1);
  assert.equal(partial.parsed,1);
  assert.deepEqual(partial.failed,['CA']);
  assert.equal(partial.event,'partial_failure');
});

test('Historical Kimi Plus holds never become verified prices or extra candidate regions', () => {
  const admission = { identity_ok:true, matched_items:312, matched_storefronts:39, admitted_items:2,
    candidate_storefronts:39, candidate_items:310 };
  const countries=JSON.parse(readFileSync(new URL('../data/product-plan-specs.json', import.meta.url),'utf8'))
    .kimi.review_storefront.country_codes;
  const sample = { ...run(0,0,countries), product:'kimi', kimi_admission:admission, observed:2, inserted:2, skipped:0 };
  for (const inserted of [2,1,0]) {
    const result=scoreRun({...sample, observed:inserted, inserted, skipped:2-inserted});
    assert.equal(result.event,'pending_review');
    assert.equal(result.effective,0);
    assert.deepEqual([result.admitted_storefronts,result.admitted_items,result.candidate_storefronts,result.candidate_items],
      [1,2,39,310]);
    assert.equal(result.inserted_observation_count,inserted);
    assert.equal(result.skipped_observation_count,2-inserted);
  }
  for (const changed of [{verified:['US']}, {skipped:1}, {observed:0}, {kimi_admission:{...admission,identity_ok:false}},
    {kimi_admission:{...admission,candidate_items:312}}, {kimi_admission:{...admission,candidate_storefronts:38}}]) {
    const result = scoreRun({...sample,...changed});
    assert.equal(result.event,'unknown_evidence');
    assert.equal(result.admitted_items,undefined);
    assert.equal(result.effective,null);
  }
  const partial={...sample,status:'failed',requested:['US','CA'],transient:['CA'],
    stores:[{country_code:'US',status:'available_with_prices'}],
    kimi_admission:{...admission,matched_items:2,matched_storefronts:1,candidate_items:0,candidate_storefronts:0}};
  const result=report({at:now,runs:[partial],jobs:[],prices:[],plans:[]});
  assert.equal(result.coverage[0].event,'partial_failure');
  assert.equal(result.coverage[0].inserted_observation_count,2);
  assert.deepEqual(result.incidents.map(i=>i.key),['kimi/ios/CA']);
});

test('Kimi stability receipts verify US once and leave other candidates pending', () => {
  const admission = {identity_ok:true, stability:true, matched_items:16, matched_storefronts:2, admitted_items:2,
    candidate_storefronts:2, candidate_items:14, published:2};
  const sample = {...run(0,1,['US','CA']), product:'kimi', kimi_admission:admission, observed:2, inserted:2, skipped:0};
  const scored = scoreRun(sample);
  assert.deepEqual([scored.event,scored.effective,scored.published_price_count,scored.review_markets],
    ['ok',1,2,['CA']]);
  const pending = {...sample, verified:[], kimi_admission:{...admission,published:0}};
  assert.equal(scoreRun(pending).event,'pending_review');
  assert.equal(scoreRun({...pending,inserted:0,observed:0,skipped:2}).effective,0);
  for (const changed of [{verified:[]}, {verified:['CA']}, {verified:['US','CA']}, {inserted:1,observed:1,skipped:1},
    {kimi_admission:{...admission,identity_ok:false}}, {kimi_admission:{...admission,published:0}}]) {
    assert.equal(scoreRun({...sample,...changed}).event,'unknown_evidence');
  }
});

test('price clock is per row, with stricter paid-app and FX deadlines and independent evidence reasons',()=>{
  const limits=healthLimits({});
  const row=(code,hours)=>({product:'gemini',plan:'pro',platform:'ios',country:code,
    checked:ago(hours),status:'published',quality:'verified',currency:'USD'});
  const summary=summarizePrices([
    row('US',336),{...row('SG',337),queued:true,successes:2,plan_state:'pending_absence'},
    {...row('TH',337),queued:true,successes:3}, {...row('SE',336),status:'review'},
    {...row('CA',1),currency:'CAD',fx_at:ago(19)}, {...row('JP',192.01),product:'shadowrocket'},
    {...row('UK',337),checked:null}, {...row('VN',337),identity_due:true},
    {...row('PL',337),queued:true,plan_state:'confirmed_absent',plan_at:ago(360)},
  ],now,limits);
  const status=country=>summary.attention.find(a=>a.country===country);
  assert.equal(status('US').state,'due_48h');
  assert.equal(status('SG').reason,'awaiting_focused_rechecks');
  assert.equal(status('TH').reason,'isolation_due');
  assert.equal(status('VN').reason,'identity_isolation_due');
  assert.equal(status('PL').reason,'awaiting_focused_rechecks');
  assert.equal(status('UK').state,'invalid_clock');
  assert.equal(status('JP').state,'expired');
  assert.equal(status('JP').reason,'paid_app_manual_review');
  assert.equal(status('CA').state,'fx_unavailable');
  assert.equal(status('SE'),undefined);
  assert.equal(summary.review.total,1);
  assert.equal(healthLimits({GEOSUB_MAX_PUBLISHED_PRICE_AGE_DAYS:'9'}).priceDays,9);
  assert.equal(healthLimits({GEOSUB_MAX_PUBLISHED_PRICE_AGE_DAYS:'90'}).priceDays,14);
  assert.throws(()=>healthLimits({GEOSUB_MAX_PUBLISHED_PRICE_AGE_DAYS:'-1'}));
});

const dsn=process.env.GEOSUB_IDENTITY_TEST_DATABASE_URL;
test('read-only diagnostic matches the real 056 lifecycle and runner SQL excludes benchmark-only updates', {skip:!dsn}, async()=>{
  const url=new URL(dsn);
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
  assert.match(url.pathname,/^\/geosub_identity_test(?:_\w+)?$/);
  const {Client}=createRequire(new URL('../../ai-price-site/package.json',import.meta.url))('pg');
  const db=new Client({connectionString:dsn});
  const schema='collector_scope_'+process.pid;
  const dir=new URL('../sql/schema/',import.meta.url);
  await db.connect();
  await db.query(`CREATE SCHEMA ${schema}; SET search_path=${schema},public`);
  try {
    for (const prefix of ['001','018','021','032','044','045','056','058']) {
      await db.query(readFileSync(new URL(readdirSync(dir).find(file=>file.startsWith(prefix+'_')),dir),'utf8'));
      if (prefix==='001') await db.query("ALTER TABLE collector_jobs ADD COLUMN job_config jsonb DEFAULT '{}'::jsonb, ADD COLUMN priority int DEFAULT 50");
    }
    await db.query(`
      INSERT INTO products(slug,name,status) VALUES ('kimi','Test','published');
      INSERT INTO plans(product_id,slug,name,status) SELECT id,'old','Test','published' FROM products;
      INSERT INTO countries(code,name_zh,name_en,currency) VALUES ('US','US','US','USD'),('CA','CA','CA','CAD'),('GB','GB','GB','GBP');
      INSERT INTO price_sources(source_key,name,source_level,type) VALUES ('test','Test','A','app_store');
      INSERT INTO region_prices(product_id,plan_id,country_id,local_price,currency,price_usd,
        primary_source_id,billing_platform,status,data_quality,last_checked_at)
        SELECT p.product_id,p.id,c.id,10,c.currency,10,s.id,'ios','published','verified',
          now()-CASE WHEN c.code='CA' THEN interval '16 days' ELSE interval '1 hour' END
          FROM plans p CROSS JOIN countries c CROSS JOIN price_sources s;
      INSERT INTO price_observations(product_id,plan_id,country_id,source_id,billing_platform,price_type,raw_price,currency,observed_at,status,raw_payload)
        SELECT product_id,plan_id,country_id,primary_source_id,'ios',price_type,local_price,currency,last_checked_at,'ignored',
          '{"auto_review_reason_code":"superseded_by_published_price"}'::jsonb
          FROM region_prices WHERE currency='USD';
      INSERT INTO collector_jobs(product_id,schedule,status,job_config)
        SELECT id,'daily','active','{"collector_kind":"app_store"}' FROM products;
      INSERT INTO collector_job_runs(job_id,product_id,status,collector_kind,started_at,finished_at,raw_payload)
        SELECT id,product_id,'succeeded','app_store',now()-interval '2 hours',now(),
          '{"requested_country_codes":["US","CA"],"collection_evidence":{"verified_country_codes":["US"],
          "storefront_evidence":[{"country_code":"US","status":"available_with_prices"},{"country_code":"CA","status":"not_available"}]},
          "unmatched_plan_candidates":[{"name":"New monthly","countries":["CA","US"]}],"error":"MUST_NOT_LEAK"}'
          FROM collector_jobs;
      INSERT INTO collector_jobs(product_id,schedule,status,job_config)
        SELECT id,'stale_refresh','paused','{"country_codes":["CA"],"stale_success_count":2}' FROM products;
      INSERT INTO app_store_plan_availability_checks(product_id,plan_id,country_id,status,consecutive_missing_count)
        SELECT product_id,plan_id,country_id,'pending_absence',52 FROM region_prices WHERE currency='CAD';
    `);
    const snapshot=await readSnapshot(db);
    assert.ok(!JSON.stringify(snapshot).includes('MUST_NOT_LEAK'));
    const result=report(snapshot);
    assert.equal(result.coverage[0].rate,0.5);
    assert.equal(result.discovery.candidates[0].countries.length,2);
    const ca=r=>r.attention.find(a=>a.country==='CA');
    assert.equal(ca(result).reason,'awaiting_focused_rechecks');
    assert.equal(ca(result).missing,52);
    const mixed = {
      app_store_id:'6826112518', developer_id:'6825736926', bundle_id:'com.moonshot.kimichat-oversea',
      publication_eligible:false, published_price_count:0, review_only:false, review_state:'pending_review',
      collection_outcome:'kimi_us_plus_pending', requested_country_codes:['US','CA'],
      matched_items:10, matched_storefronts:2, admitted_items:2, admitted_storefronts:1,
      candidate_items:8, candidate_storefronts:1, inserted:2, skipped:0, inserted_observation_count:2,
      skipped_observation_count:0, collection_evidence:{ observed_count:2, verified_country_codes:[],
        storefront_evidence:['US','CA'].map(country_code=>({country_code,status:'available_with_prices'})) },
      review_storefronts:[{private:'MUST_NOT_LEAK'}],
    };
    await db.query(`INSERT INTO collector_job_runs(job_id,product_id,status,collector_kind,started_at,finished_at,raw_payload)
      SELECT id,product_id,'succeeded','app_store',now()-interval '1 hour',now(),$1::jsonb
        FROM collector_jobs WHERE schedule='daily'`,[mixed]);
    const staged = await readSnapshot(db);
    assert.ok(!JSON.stringify(staged).includes('MUST_NOT_LEAK'));
    const held=report(staged).coverage[0];
    assert.deepEqual([held.event,held.effective,held.admitted_items,held.candidate_items,held.candidate_storefronts],
      ['pending_review',0,2,8,1]);
    const evidence={...mixed.collection_evidence,published_price_count:2,verified_country_codes:['US']};
    const stability={...mixed, publication_eligible:true, published_price_count:2, scheduled_sample:true,
      approval_id:'APR-2027-01-01-KIMI-US-PLUS-IOS-RELEASE', auto_review_status:'succeeded',
      collection_outcome:'kimi_us_plus_stability',collection_evidence:evidence,review_outcome:evidence};
    await db.query(`INSERT INTO collector_job_runs(id,job_id,product_id,status,collector_kind,started_at,finished_at,raw_payload)
      SELECT r.id,j.id,j.product_id,'succeeded','app_store',now()-interval '30 minutes',now(),
        $1::jsonb || jsonb_build_object('scheduled_run_id',r.id)
        FROM collector_jobs j CROSS JOIN (SELECT gen_random_uuid() AS id) r WHERE j.schedule='daily'`,[stability]);
    const published=report(await readSnapshot(db)).coverage[0];
    assert.deepEqual([published.event,published.effective,published.published_price_count,published.review_markets],
      ['ok',1,2,['CA']]);
    await db.query(`
      INSERT INTO products(slug,name,status) VALUES ('spotify','Test Web','published');
      INSERT INTO collector_jobs(product_id,schedule,status,job_config)
        SELECT id,'daily','active','{"collector_kind":"pricing_page","official_web_source_key":"spotify"}'
          FROM products WHERE slug='spotify';
      INSERT INTO collector_job_runs(job_id,product_id,status,collector_kind,started_at,finished_at,raw_payload)
        SELECT id,product_id,'succeeded','pricing_page',now()-interval '2 hours',now(),
          '{"requested_country_codes":["US"],"markets":[{"country_code":"US","status":"complete",
            "verified_this_run":0,"auto_review":{"decisions":[{"decision":"waiting"}]}}]}'
          FROM collector_jobs WHERE job_config->>'collector_kind'='pricing_page';
    `);
    const web=report(await readSnapshot(db)).coverage.find(r=>r.product==='spotify');
    assert.equal(web.event,'pending_review');
    const quarantine=async()=>(await db.query('SELECT quarantine_unconfirmed_stale_app_store_prices(14,3) AS n')).rows[0].n;
    assert.equal(await quarantine(),0);
    await db.query("UPDATE collector_jobs SET job_config=jsonb_set(job_config,'{stale_success_count}','3') WHERE schedule='stale_refresh'");
    assert.equal(ca(report(await readSnapshot(db))).reason,'isolation_due');
    assert.equal(await quarantine(),1);
    assert.equal(await quarantine(),0);
    assert.equal(report(await readSnapshot(db)).review.total,1);
    const id=(await db.query("SELECT id FROM products WHERE slug='kimi'")).rows[0].id;
    const script=`
      $ErrorActionPreference='Stop'
      $ast=[System.Management.Automation.Language.Parser]::ParseFile((Resolve-Path ./run-collector-jobs.ps1),[ref]$null,[ref]$null)
      foreach ($f in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -in @('Get-AppStoreReviewOutcome','Quote-SqlString') },$true)) { . ([scriptblock]::Create($f.Extent.Text)) }
      function Invoke-PsqlJson { param($Sql) $Sql }
      Get-AppStoreReviewOutcome -Job @{product_id='${id}'} -StartedAt ([datetime]::UtcNow.AddHours(-2))
    `;
    const captured=spawnSync('pwsh',['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8',cwd:import.meta.dirname});
    assert.equal(captured.status,0,captured.stderr);
    const {rows}=await db.query(captured.stdout);
    assert.deepEqual(rows[0].row_to_json.verified_country_codes,['US'],'GB only had its derived fields updated');
  } finally {
    await db.query(`SET search_path=public; DROP SCHEMA ${schema} CASCADE`);
    await db.end();
  }
});

test('storefront outage incidents are deduplicated and only a fresh regional check clears one',()=>{
  const outage = hours => ({ ...run(hours,0), product:'kimi',
    stores:codes.map(country_code=>({country_code,status:'not_available'})) });
  const snapshot={at:now,runs:[outage(24),outage(48)],jobs:[],prices:[],plans:[]};
  assert.ok(report(snapshot).incidents.every(i=>i.changed && i.severity==='critical'));
  snapshot.runs.push(outage(8));
  const stable=report(snapshot).incidents;
  assert.equal(stable.length,10);
  assert.ok(stable.every(i=>!i.changed));
  snapshot.runs.push({...run(4,1,['US']),product:'kimi',schedule:'repair',verified:null});
  assert.equal(report(snapshot).incidents.find(i=>i.key.endsWith('US')).event,'all_unavailable');
  snapshot.runs.push({...run(2,1,['US']),product:'kimi',schedule:'repair'});
  assert.deepEqual(report(snapshot).incidents.filter(i=>i.changed).map(i=>[i.key,i.event]),[['kimi/ios/US','recovered']]);
  snapshot.runs.push({...run(1,1,['US']),product:'kimi',schedule:'repair'});
  assert.equal(report(snapshot).incidents.length,9);
});

test('independent job clock and Web decisions distinguish evidence gaps, isolation and review',()=>{
  const snapshot={at:now,runs:[],jobs:[
    {product:'a',platform:'ios',next_run_at:ago(3),success_at:ago(193)},
    {product:'b',platform:'ios',next_run_at:ago(3),running_since:ago(2),success_at:ago(193)},
    {product:'b',platform:'ios',next_run_at:ago(1),success_at:ago(192)},
    {product:'c',platform:'ios',next_run_at:ago(1),success_at:ago(-1)},
    {product:'d',platform:'web',next_run_at:ago(1),success_at:ago(193)},
  ],prices:[],plans:[]};
  assert.deepEqual(report(snapshot).schedules.map(s=>[s.overdue,s.product_run_clock]),[
    [true,'past_run_limit'],[false,'ok'],[false,'ok'],[false,'never_succeeded'],[false,null],
  ]);
  assert.equal(report(snapshot).schedules[1].running_overdue,true);
  const web={...run(0,0,['US']),platform:'web',markets:[{country_code:'US',status:'complete'}]};
  assert.equal(scoreRun(web).event,'unknown_evidence');
  web.markets[0].verified_this_run=0;
  web.markets[0].decisions=['waiting'];
  assert.equal(scoreRun(web).event,'pending_review');
  web.markets[0].decisions=['isolated'];
  assert.equal(scoreRun(web).event,'isolated');
});

test('price expiry and FX age are independent of the job clock; archived items stay grouped for review',()=>{
  const price={product:'example',platform:'ios',plan:'one',checked:ago(1),quality:'verified',status:'published',currency:'CAD'};
  const review={...price,status:'review',quality:'pending_review',checked:ago(744)};
  const result=summarizePrices([
    {...price,country:'CA',fx_at:ago(18)},{...price,country:'FR',fx_at:ago(18.001)},
    {...price,country:'JP',product:'shadowrocket',checked:ago(120),currency:'USD'},
    {...price,country:'PL',checked:ago(350),has_usd:false,queued:true,successes:4},
    {...review,country:'GB',plan_status:'archived'},
    {...review,country:'SE',plan_status:'published',plan_state:'pending_absence',plan_at:ago(1)},
  ],now,healthLimits({}));
  assert.equal(result.scopes[0].verified_in_window,2);
  assert.equal(result.scopes[0].with_current_fx,1);
  assert.equal(result.attention.find(r=>r.country==='JP').state,'prepare_paid_app');
  assert.equal(result.attention.find(r=>r.country==='FR').state,'fx_unavailable');
  assert.equal(result.attention.find(r=>r.country==='PL').reason,'missing_usd');
  assert.equal(result.review.older_30_days,2);
  assert.equal(result.review.groups.length,2);
  assert.equal(result.review.groups[0].reason,'archived_plan');
  assert.equal(result.review.groups[1].latest_evidence,ago(1));
});

test("a Kimi proposal supersedes only its own outage without announcing price recovery", () => {
  const old = {...run(3,0,["US","CA"]),product:"kimi",status:"failed",
    stores:["US","CA"].map(country_code=>({country_code,status:"not_available"}))};
  const probe = {...run(2,0,["US","CA"]),product:"kimi",review_candidates:true,
    stores:[{country_code:"US",status:"available_with_prices"},{country_code:"CA",status:"not_available"}]};
  const snapshot={at:now,runs:[old,probe],jobs:[],prices:[],plans:[]};
  const result=report(snapshot);
  assert.equal(result.coverage[0].effective,0);
  assert.equal(result.incidents.find(i=>i.key==="kimi/ios/CA").event,"all_unavailable");
  assert.equal(result.incidents.find(i=>i.key==="kimi/ios/US").event,"pending_review");
  assert.equal(result.incidents.some(i=>i.event==="recovered"),false);
  const again=report({...snapshot,runs:[old,probe,{...probe,started_at:ago(1)}]});
  assert.equal(again.incidents.find(i=>i.key==="kimi/ios/US").changed,false);
  const untrusted=report({...snapshot,runs:[old,{...probe,review_candidates:false,verified:null}]});
  assert(untrusted.incidents.every(i=>i.event==="all_unavailable"));
});
