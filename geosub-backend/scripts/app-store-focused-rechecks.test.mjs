import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';
import { spawnSync } from 'node:child_process';

const dsn = process.env.GEOSUB_IDENTITY_TEST_DATABASE_URL;
const schemaDir = new URL('../sql/schema/', import.meta.url);
const migration = prefix => readFileSync(new URL(
  readdirSync(schemaDir).find(name => name.startsWith(prefix + '_')), schemaDir,
), 'utf8');

test('focused collection passes only its own run ID and restores the environment even after failure', { skip: !dsn }, () => {
  const result = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', `
    $ErrorActionPreference = 'Stop'
    $ast = [System.Management.Automation.Language.Parser]::ParseFile((Resolve-Path ./run-collector-jobs.ps1),[ref]$null,[ref]$null)
    foreach ($f in $ast.FindAll({param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Invoke-ScopedCollectorScript'},$true)) {
      . ([scriptblock]::Create($f.Extent.Text))
    }
    function Invoke-CollectorScript {
      param($Job)
      if ($Job.fail) { throw 'collection failed' }
      return @{RawPayload=@{observed=$env:GEOSUB_FOCUSED_RUN_ID}}
    }
    $env:GEOSUB_FOCUSED_RUN_ID = 'previous'
    $id = [guid]::NewGuid().ToString()
    $focused = Invoke-ScopedCollectorScript -Job @{schedule='stale_refresh'} -RunId $id
    if ($focused.RawPayload.observed -ne $id) { throw 'focused ID missing' }
    if ($focused.RawPayload.focused_started_ms -le 0 -or $focused.RawPayload.focused_finished_ms -lt $focused.RawPayload.focused_started_ms) { throw 'bad window' }
    $daily = Invoke-ScopedCollectorScript -Job @{schedule='daily'} -RunId $id
    if ($daily.RawPayload.observed -or $daily.RawPayload.focused_started_ms) { throw 'daily run inherited ID' }
    try { Invoke-ScopedCollectorScript -Job @{schedule='stale_refresh';fail=$true} -RunId $id }
    catch { if ($_.Exception.Message -ne 'collection failed') { throw } }
    if ($env:GEOSUB_FOCUSED_RUN_ID -ne 'previous') { throw 'environment leaked' }
    'verified'
  `], { encoding: 'utf8', cwd: import.meta.dirname });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'verified');
  const runner = readFileSync(new URL('run-collector-jobs.ps1', import.meta.url), 'utf8');
  assert.match(runner, /Invoke-ScopedCollectorScript -Job \$job -RunId \$jobRunId/);
  assert.doesNotMatch(runner, /stale_success_count'\)::INTEGER/);
});

test('focused retries isolate prices, respect fresh evidence, three rounds and 24h, and rotate the country cap', { skip: !dsn }, async () => {
  const url = new URL(dsn);
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  assert.match(url.pathname, /^\/geosub_identity_test(?:_\w+)?$/);
  assert.equal(url.search + url.hash, '');
  const { Client } = createRequire(new URL('../../ai-price-site/package.json', import.meta.url))('pg');
  const db = new Client({ connectionString: dsn });
  const schema = 'focused_' + process.pid;
  const sql = async (text, args) => (await db.query(text, args)).rows;
  const quarantine = async () => (await sql('SELECT quarantine_unconfirmed_stale_app_store_prices(1,1) AS n'))[0].n;
  const counts = () => sql(`
    SELECT p.slug, c.code, r.price_type, v.successful_rechecks AS rounds
    FROM app_store_focused_recheck_counts v JOIN region_prices r ON r.id=v.region_price_id
    JOIN countries c ON c.id=r.country_id JOIN plans p ON p.id=r.plan_id
    WHERE v.successful_rechecks > 0 ORDER BY 1,2,3`);
  await db.connect();
  await db.query(`CREATE SCHEMA ${schema}; SET search_path=${schema},public`);
  try {
    for (const prefix of ['001', '018', '021', '032', '038', '044', '045', '056']) {
      await db.query(migration(prefix));
      if (prefix === '001') await db.query("ALTER TABLE collector_jobs ADD COLUMN job_config jsonb DEFAULT '{}'::jsonb, ADD COLUMN priority int DEFAULT 50");
    }
    await db.query(`
      INSERT INTO products(slug,name,status) VALUES ('app','Test','published');
      INSERT INTO plans(product_id,slug,name,status) SELECT id,s,s,'published' FROM products CROSS JOIN unnest(ARRAY['one','two']) s;
      INSERT INTO countries(code,name_zh,name_en,currency) SELECT s,s,s,'USD' FROM unnest(ARRAY['CA','GB','US','DE','FR','IT','PL']) s;
      INSERT INTO price_sources(source_key,name,source_level,type) VALUES ('apple-app-store','Test','A','app_store');
      INSERT INTO region_prices(product_id,plan_id,country_id,local_price,currency,price_usd,
        primary_source_id,billing_platform,status,data_quality,last_checked_at,created_at,price_type)
      SELECT p.product_id,p.id,c.id,10,c.currency,10,s.id,'ios','published','verified',
        NOW()-CASE WHEN c.code='CA' THEN interval '15 days' WHEN c.code='PL' THEN interval '5 days' ELSE interval '40 days' END,
        NOW()-interval '60 days', t::price_type
      FROM plans p CROSS JOIN countries c CROSS JOIN price_sources s CROSS JOIN unnest(ARRAY['list_price','promo_price']) t
      WHERE (p.slug='one' AND t='list_price') OR c.code='US';
      INSERT INTO collector_jobs(product_id,schedule,status,job_config)
      SELECT id,'daily','active','{"collector_kind":"app_store","app_store_id":"123"}' FROM products;
      INSERT INTO collector_jobs(product_id,schedule,status,job_config)
      SELECT id,'stale_refresh','paused','{"collector_kind":"app_store","country_codes":["CA","GB","US","DE","FR","IT","PL"],"stale_success_count":99}' FROM products;
      INSERT INTO app_store_plan_availability_checks(product_id,plan_id,country_id,status,consecutive_missing_count)
      SELECT r.product_id,r.plan_id,r.country_id,'pending_absence',50 FROM region_prices r JOIN countries c ON c.id=r.country_id WHERE code='GB';
    `);
    await db.query(migration('069'));
    await db.query(migration('069'));
    assert.deepEqual(await counts(), []);
    assert.equal(await quarantine(), 0, 'no credit for legacy job totals or pending absence');
    const round = async (hours, { status='succeeded', requested=['US','CA'], tagged=true, anomaly=false,
      offset=1, extra={}, confidence=88, usd=11, cached=false } = {}) => {
      await sql(`
        WITH attempt AS (
          SELECT gen_random_uuid() AS run_id, date_trunc('hour',NOW()) - make_interval(hours=>$1) AS ts
        ), inserted AS (
          INSERT INTO collector_job_runs(id,job_id,product_id,status,collector_kind,started_at,finished_at,raw_payload)
          SELECT run_id,j.id,j.product_id,$2,'app_store',ts-interval '1 hour',ts+interval '1 minute',
            jsonb_build_object('schedule','stale_refresh','collector_status','succeeded','auto_review_status','succeeded',
              'collection_outcome','complete','transient_failures',0,'dry_run',0,'requested_country_codes',$3::jsonb,
              'focused_started_ms',EXTRACT(EPOCH FROM ts)*1000,'focused_finished_ms',EXTRACT(EPOCH FROM ts)*1000+30000) || $4::jsonb
          FROM collector_jobs j CROSS JOIN attempt WHERE schedule='stale_refresh' RETURNING id
        )
        INSERT INTO price_observations(product_id,plan_id,country_id,source_id,source_level,billing_platform,price_type,
          raw_price,currency,converted_usd,observed_at,created_at,status,anomaly_flag,confidence_score,raw_payload)
        SELECT r.product_id,r.plan_id,r.country_id,r.primary_source_id,'A','ios','list_price',11,'USD',$9,
          ts+make_interval(secs=>$5),ts+interval '5 seconds','pending',$6,$8,
          CASE WHEN $7 THEN jsonb_build_object('focused_run_id',inserted.id,
            'raw_snapshot',jsonb_build_object('fromCache',$10::boolean)) ELSE '{}'::jsonb END
        FROM inserted CROSS JOIN attempt CROSS JOIN region_prices r JOIN countries c ON c.id=r.country_id
        JOIN plans p ON p.id=r.plan_id CROSS JOIN generate_series(1,2)
        WHERE r.price_type='list_price' AND p.slug='one' AND c.code IN ('CA','US')`,
      [hours,status,JSON.stringify(requested),JSON.stringify(extra),offset,anomaly,tagged,confidence,usd,cached]);
    };
    await round(480, { tagged:false });
    await round(450, { status:'failed' });
    await round(420, { extra:{review_only_retry:true} });
    await round(390, { extra:{auto_review_status:'failed'} });
    await round(360, { extra:{collection_outcome:'partial_success'} });
    await round(330, { requested:['GB'] });
    await round(300, { offset:-60 });
    await round(270, { anomaly:true });
    await round(240, { extra:{focused_started_ms:'invalid'} });
    await round(210, { confidence:79 });
    await round(190, { usd:null });
    await round(170, { usd:0.99 });
    await round(150, { cached:true });
    assert.deepEqual(await counts(), [], 'failed, legacy, retry, partial, different scope, cache and anomaly never count');
    await round(120);
    await round(119);
    await round(96);
    assert.deepEqual(await counts(), [{slug:'one',code:'US',price_type:'list_price',rounds:2}]);
    assert.equal(await quarantine(), 0, 'strict three even if a caller asks for fewer');
    await round(12);
    assert.deepEqual(await counts(), [
      {slug:'one',code:'CA',price_type:'list_price',rounds:1},
      {slug:'one',code:'US',price_type:'list_price',rounds:3},
    ]);
    await db.query(`
      UPDATE collector_jobs SET job_config=job_config||'{"country_codes":["GB","DE","FR","IT","PL"],"stale_success_count":999}' WHERE schedule='stale_refresh';
      UPDATE region_prices SET last_checked_at=NOW() WHERE country_id=(SELECT id FROM countries WHERE code='CA');
    `);
    assert.deepEqual(await counts(), [{slug:'one',code:'US',price_type:'list_price',rounds:3}], 'fresh price starts a new cycle');
    assert.equal(await quarantine(), 1, 'rotating country scope cannot erase three proven rounds');
    assert.deepEqual(await sql("SELECT source_summary FROM region_prices WHERE status='review'"),
      [{source_summary:'The published price remained unconfirmed after 3 successful focused App Store refresh rounds.'}]);
    await db.query(`
      INSERT INTO app_store_availability_checks(product_id,country_id,status,storefront)
      SELECT r.product_id,c.id,CASE WHEN c.code='FR' THEN 'not_available' ELSE 'available_no_iap' END,c.code
      FROM region_prices r JOIN countries c ON c.id=r.country_id WHERE c.code IN ('DE','FR','PL');
      INSERT INTO app_store_plan_availability_checks(product_id,plan_id,country_id,status,checked_at)
      SELECT r.product_id,r.plan_id,c.id,'confirmed_absent',NOW()-interval '45 days'
      FROM region_prices r JOIN countries c ON c.id=r.country_id WHERE c.code='IT';
    `);
    assert.equal(await quarantine(), 2, 'explicit regional absence remains scoped to stale prices');
    await db.query("UPDATE app_store_plan_availability_checks SET checked_at=NOW() WHERE status='confirmed_absent'");
    assert.equal(await quarantine(), 1, 'newer confirmed plan absence still isolates');
    assert.equal(await quarantine(), 0, 'idempotent');
    await db.query("UPDATE app_store_plan_availability_checks SET status='confirmed_absent',checked_at=NOW()+interval '1 day' WHERE status='pending_absence'");
    assert.equal(await quarantine(), 0, 'future absence is not evidence');
    await db.query("UPDATE app_store_plan_availability_checks SET checked_at=NOW()-interval '1 hour' WHERE checked_at>NOW()");
    const writer = new Client({connectionString:dsn});
    await writer.connect();
    try {
      await writer.query(`BEGIN; SET LOCAL search_path=${schema},public;
        UPDATE region_prices SET last_checked_at=NOW(),local_price=12,price_usd=12
        WHERE country_id=(SELECT id FROM countries WHERE code='GB')`);
      const pending = quarantine();
      const deadline = Date.now() + 5_000;
      while (!(await writer.query('SELECT pg_backend_pid()=ANY(pg_blocking_pids($1)) AS waiting',[db.processID])).rows[0].waiting) {
        assert.ok(Date.now() < deadline, 'quarantine must wait for the concurrent price write');
        await pause(10);
      }
      await writer.query('COMMIT');
      assert.equal(await pending, 0, 'a stale candidate may not overwrite a concurrent fresh price');
      assert.deepEqual(await sql("SELECT status,local_price::int AS amount FROM region_prices WHERE country_id=(SELECT id FROM countries WHERE code='GB')"),
        [{status:'published',amount:12}]);
    } finally {
      await writer.query('ROLLBACK');
      await writer.end();
    }
    assert.deepEqual(await sql('SELECT * FROM queue_stale_app_store_price_rechecks(1,50,1)'), [], 'no early retry for a changed group');
    await db.query(`
      INSERT INTO countries(code,name_zh,name_en,currency) SELECT 'A'||chr(i),'test','test','USD' FROM generate_series(65,89) i;
      INSERT INTO region_prices(product_id,plan_id,country_id,local_price,currency,price_usd,primary_source_id,billing_platform,status,data_quality,last_checked_at)
      SELECT p.product_id,p.id,c.id,10,'USD',10,s.id,'ios','published','verified',NOW()-interval '25 days'
      FROM plans p CROSS JOIN countries c CROSS JOIN price_sources s WHERE p.slug='one' AND c.code LIKE 'A%';
      UPDATE collector_jobs SET status='archived' WHERE schedule='stale_refresh';
    `);
    const [first] = await sql('SELECT * FROM queue_stale_app_store_price_rechecks(14,50,24)');
    assert.equal(first.country_codes.length,20);
    assert.equal(first.country_codes.at(-1),'AT');
    await db.query("UPDATE collector_jobs SET status='archived' WHERE schedule='stale_refresh'");
    await db.query(`
      INSERT INTO collector_jobs(product_id,schedule,status,job_config,updated_at)
      SELECT product_id,schedule,'paused',job_config||'{"stale_success_count":99,"retry_country_codes":["AA"],"review_retry":true,"review_retry_attempt":2}',NOW()-interval '25 hours'
      FROM collector_jobs WHERE id=$1`, [first.queued_job_id]);
    const [next] = await sql('SELECT * FROM queue_stale_app_store_price_rechecks()');
    assert.equal(next.country_codes.length,20);
    assert.deepEqual(next.country_codes.slice(0,5),['AU','AV','AW','AX','AY']);
    assert.ok(!next.country_codes.includes('PL'));
    const [{job_config}] = await sql('SELECT job_config FROM collector_jobs WHERE id=$1',[next.queued_job_id]);
    assert.equal(job_config.stale_success_count,undefined);
    assert.equal(job_config.retry_country_codes,undefined);
    assert.equal(job_config.review_retry,undefined);
    assert.equal(job_config.review_retry_attempt,undefined);
    await exerciseCollectors(db, schema);
  } finally {
    await db.query(`ROLLBACK; SET search_path=public; DROP SCHEMA ${schema} CASCADE`);
    await db.end();
  }
});

async function exerciseCollectors(db, schema) {
  await db.query(`
    INSERT INTO products(slug,name,category,status) VALUES ('dropbox','Fixture','software','published'),('chatgpt','Fixture','ai','published');
    INSERT INTO plans(product_id,slug,name,billing_cycle,status)
      SELECT id, CASE WHEN slug='chatgpt' THEN 'plus' ELSE 'plus-monthly' END,'Test','monthly','published'
      FROM products WHERE slug IN ('chatgpt','dropbox');
    INSERT INTO plans(product_id,slug,name,billing_cycle,status) SELECT id,'plus-yearly','Test','yearly','published' FROM products WHERE slug='dropbox';
    INSERT INTO region_prices(product_id,plan_id,country_id,local_price,currency,price_usd,
      primary_source_id,billing_platform,status,data_quality,last_checked_at,created_at)
    SELECT p.product_id,p.id,c.id,11,'USD',11,s.id,'ios','published','verified',NOW()-interval '20 days',NOW()-interval '25 days'
    FROM plans p CROSS JOIN countries c CROSS JOIN price_sources s WHERE p.slug IN ('plus','plus-monthly') AND c.code='US';
    INSERT INTO collector_jobs(product_id,schedule,status,job_config)
    SELECT id,'stale_refresh','active',jsonb_build_object('collector_kind','app_store','country_codes',jsonb_build_array('US'),
      'stale_success_count',10,'app_store_id',CASE WHEN slug='chatgpt' THEN '6448311069' ELSE '327630330' END)
    FROM products WHERE slug IN ('chatgpt','dropbox');
  `);
  const connection = new URL(dsn);
  connection.searchParams.set('options', `-c search_path=${schema},public`);
  const cache = mkdtempSync(join(tmpdir(), 'focused-'));
  try {
    const fixture = new URL('../tests/fixtures/node-app-store-response.mjs',import.meta.url);
    const preload = `
      process.env.GEOSUB_NODE_APP_STORE_FIXTURE = JSON.stringify({
        capturedAt: new Date().toISOString(), pages: { US: { items: [['Dropbox Plus - Monthly', '$10']] } }
      });
      if (!process.argv[1].endsWith('db-query.mjs')) await import(${JSON.stringify(fixture.href)});
    `;
    const child = spawnSync('pwsh',['-NoProfile','-NonInteractive','-File','../tests/collector-focused-rechecks.ps1'], {
      cwd:import.meta.dirname, encoding:'utf8', timeout:45_000,
      env:{...process.env, DATABASE_URL:connection.href, GEOSUB_FRONTEND_DIR:fileURLToPath(new URL('../../ai-price-site/',import.meta.url)),
        GEOSUB_APP_STORE_CACHE_DIR:cache, GEOSUB_APP_STORE_MAX_RETRIES:'0', GEOSUB_APP_STORE_REQUEST_DELAY_MS:'250',
        NODE_OPTIONS:'--import=data:text/javascript;base64,' + Buffer.from(preload).toString('base64')},
    });
    assert.equal(child.status,0,child.stdout + child.stderr);
    const {rows} = await db.query(`
      SELECT p.slug, v.successful_rechecks AS rounds, o.raw_payload->>'collector' AS collector
      FROM products p JOIN region_prices r ON r.product_id=p.id
      JOIN app_store_focused_recheck_counts v ON v.region_price_id=r.id
      JOIN price_observations o ON o.plan_id=r.plan_id AND o.country_id=r.country_id
      JOIN collector_job_runs j ON j.id::text=o.raw_payload->>'focused_run_id'
      WHERE p.slug IN ('chatgpt','dropbox') AND v.last_rechecked_at=o.observed_at ORDER BY 1`);
    assert.deepEqual(rows,[
      {slug:'chatgpt',rounds:1,collector:'collect-app-store-prices.ps1'},
      {slug:'dropbox',rounds:1,collector:'collect-app-store-prices.mjs'},
    ]);
  } finally {
    rmSync(cache,{recursive:true,force:true});
  }
}
