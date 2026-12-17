import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
const req=createRequire(path.resolve(import.meta.dirname,'../../ai-price-site/package.json'));
const report=fs.readFileSync(path.join(import.meta.dirname,'../deploy/linux-arm64/production-health-report.sh'),'utf8');
const sqlFor=name=>report.split(`${name}="$(psql_scalar "`)[1]?.split('\")"')[0];
async function healthCounts(db) {
  const { rows } = await db.query(sqlFor('collector_state'));
  const [latest, succeeded, failed, stale, overdue] = rows[0].collector_state.split('|');
  return { latest, succeeded: Number(succeeded), failed: Number(failed), stale: Number(stale), overdue: Number(overdue) };
}
test('real monitoring SQL distinguishes overdue, executing, recovered and archived jobs', {skip:!process.env.DATABASE_URL}, async()=>{
 const url=new URL(process.env.DATABASE_URL);
 assert.ok(['localhost','127.0.0.1','::1','[::1]'].includes(url.hostname),'isolated local database required');
 const {Client}=req('pg');const db=new Client({connectionString:process.env.DATABASE_URL});await db.connect();
 try {
  await db.query('BEGIN');
  await db.query(`CREATE TEMP TABLE collector_jobs(id text,status text,next_run_at timestamptz);
   CREATE TEMP TABLE collector_job_runs(id int,job_id text,status text,started_at timestamptz,raw_payload jsonb);
   CREATE TEMP TABLE system_task_runs(task_key text,status text,finished_at timestamptz);
   INSERT INTO collector_jobs VALUES ('overdue','active',now()-interval '3 hours'),('executing','active',now()-interval '3 hours'),('future','active',now()+interval '1 hour'),('archived','archived',now()-interval '3 hours');
   INSERT INTO collector_job_runs VALUES (1,'executing','running',now()-interval '1 minute'),(2,'overdue','failed',now()-interval '1 hour'),(3,'archived','failed',now());`);
  const health = await healthCounts(db);
  assert.deepEqual([health.stale, health.overdue, health.failed, health.succeeded], [0, 1, 2, 0]);
  assert.equal(Number((await db.query(sqlFor('unrecovered_collector_jobs'))).rows[0].count),1);
  await db.query("INSERT INTO collector_job_runs VALUES (4,'overdue','succeeded',now())");
  assert.equal(Number((await db.query(sqlFor('unrecovered_collector_jobs'))).rows[0].count),0);
  assert.equal(Number((await db.query(sqlFor('missing_task_success'))).rows[0].count),10);
  await db.query("INSERT INTO system_task_runs VALUES ('analytics_aggregation','succeeded',now()),('collector_runner','running',now()),('discovery_scan','succeeded',now()-interval '4 hours')");
  assert.equal(Number((await db.query(sqlFor('missing_task_success'))).rows[0].count),9);
 } finally {await db.query('ROLLBACK');await db.end();}
});
test('real monitoring SQL observes queue, claim and execution clocks and both execution thresholds', {skip:!process.env.DATABASE_URL}, async()=>{
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname), 'isolated local database required');
  const { countStaleCollectorRuns } = req('./scripts/check-price-quality.cjs');
  const { Client } = req('pg');
  const db = new Client({ connectionString: url.href });
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query(`CREATE TEMP TABLE collector_jobs (id int, status text, next_run_at timestamptz);
      CREATE TEMP TABLE collector_job_runs (job_id int, status text, started_at timestamptz, raw_payload jsonb);
      INSERT INTO collector_jobs VALUES (1, 'active', NOW() - INTERVAL '3 hours');
      INSERT INTO collector_job_runs VALUES (1, 'running', NOW(), '{}');`);
    // Keep the exact PostgreSQL precision for strict timeout boundaries.
    const { rows } = await db.query(`SELECT n, (NOW() - make_interval(mins => n))::text AS stamp
      FROM unnest(ARRAY[1, 3, 4, 20, 21, 45, 46, 60]) AS n`);
    const ago = Object.fromEntries(rows.map(({ n, stamp }) => [n, stamp]));
    const queue = { state: 'queued_from_admin', dispatch_mode: 'queue' };
    const claim = { state: 'worker_claimed', dispatch_mode: 'queue' };
    const started = { state: 'started', dispatch_mode: 'queue' };
    const cases = [
      // label, payload, minutes since creation, health (20m), quality (45m), quality (60m)
      ['old queue', queue, 480, 0, 0, 0],
      ['queue returned after a lock conflict', { ...queue, lock_retry_after: ago[1], worker_claimed_at: ago[60] }, 480, 0, 0, 0],
      ['claim boundary', { ...claim, worker_claimed_at: ago[3] }, 480, 0, 0, 0],
      ['stalled claim', { ...claim, worker_claimed_at: ago[4] }, 480, 1, 1, 1],
      ['missing claim timestamp', claim, 4, 1, 1, 1],
      ['invalid claim timestamp', { ...claim, worker_claimed_at: 'bad' }, 1, 0, 0, 0],
      ['execution boundary', { ...started, runner_started_at: ago[20], worker_claimed_at: ago[60] }, 480, 0, 0, 0],
      ['execution past health limit', { ...started, runner_started_at: ago[21] }, 480, 1, 0, 0],
      ['waiting for review at quality boundary', { state: 'collected_waiting_review', runner_started_at: ago[45] }, 480, 1, 0, 0],
      ['past default quality limit', { ...started, runner_started_at: ago[46] }, 480, 1, 1, 0],
      ['invalid execution timestamp', { ...started, runner_started_at: 'bad' }, 61, 1, 1, 1],
      ['spawn startup boundary', { state: 'queued_from_admin', dispatch_mode: 'spawn' }, 3, 0, 0, 0],
      ['old spawn startup', { state: 'queued_from_admin', dispatch_mode: 'spawn' }, 4, 1, 1, 1],
      ['legacy startup with missing mode', { state: 'queued_from_admin' }, 4, 1, 1, 1],
      ['legacy spawned execution', { state: 'spawned' }, 21, 1, 0, 0],
      ['legacy run with no evidence', null, 61, 1, 1, 1],
    ];
    for (const [label, payload, age, healthExpected, quality45, quality60] of cases) {
      await db.query(`UPDATE collector_job_runs
        SET raw_payload = $1::jsonb, started_at = NOW() - make_interval(mins => $2)`, [JSON.stringify(payload), age]);
      const health = await healthCounts(db);
      assert.deepEqual([health.stale, health.overdue], [healthExpected, healthExpected], label);
      assert.equal(await countStaleCollectorRuns(db, 45), quality45, label);
      assert.equal(await countStaleCollectorRuns(db, 60), quality60, label);
    }
    // Another live run covers the job even when its older run has stalled.
    await db.query(`INSERT INTO collector_job_runs VALUES (1, 'running', NOW() - INTERVAL '8 hours', $1::jsonb)`, [JSON.stringify(queue)]);
    let health = await healthCounts(db);
    assert.deepEqual([health.stale, health.overdue], [1, 0]);
    await db.query("UPDATE collector_job_runs SET status='succeeded'");
    assert.equal(await countStaleCollectorRuns(db), 0);
    health = await healthCounts(db);
    assert.deepEqual([health.stale, health.overdue, health.succeeded], [0, 1, 2]);
    await db.query("UPDATE collector_jobs SET next_run_at=NOW()-INTERVAL '2 hours'");
    assert.equal((await healthCounts(db)).overdue, 0, 'overdue must exceed two hours');
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
});
async function withDueJobs(check) {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(['localhost','127.0.0.1','::1','[::1]'].includes(url.hostname));
  const out = spawnSync('pwsh', ['-NoProfile','-File',path.join(import.meta.dirname,'../tests/collector-batch-reliability.ps1')], {
    encoding: 'utf8', env: {...process.env, GEOSUB_TEST_DUE_SQL:'true'},
  });
  assert.equal(out.status, 0, out.stderr);
  const sql = JSON.parse(out.stdout.trim());
  const {Client} = req('pg');
  const db = new Client({connectionString: url.href});
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query(`CREATE TEMP TABLE products(id text,slug text,name text,category text);
      CREATE TEMP TABLE price_sources(id text,type text,base_url text);
      CREATE TEMP TABLE collector_jobs(id text,product_id text,source_id text,job_type text,schedule text,status text,
        next_run_at timestamptz,error_count int,last_error text,job_config jsonb,priority int,created_at timestamptz);
      CREATE TEMP TABLE collector_job_runs(id text,job_id text,status text,started_at timestamptz);`);
    await check(db, async () => (await db.query(sql)).rows[0].coalesce.map(job => job.id));
  } finally {
    await db.query('ROLLBACK');
    await db.end();
  }
}
test('real due-job SQL selects legacy snapshots and both configured game stores within their product scope', {skip:!process.env.DATABASE_URL}, () => withDueJobs(async (db, select) => {
 await db.query(`
 INSERT INTO products VALUES ('p','chatgpt','ChatGPT','ai'),('g','gta-6','GTA 6','game');
 INSERT INTO price_sources VALUES ('s','official_site','https://openai.com/');
 INSERT INTO collector_jobs SELECT n,'p','s',kind,'daily',state,now()-interval '1 hour',0,NULL,config,1,now() FROM (VALUES
 ('legacy','price_check','active','{"collector_kind":"official_site"}'::jsonb),
 ('unrelated','price_check','active','{"collector_kind":"app_store"}'::jsonb),
 ('paused','ai_pricing','paused','{"collector_kind":"official_site"}'::jsonb)
 ) x(n,kind,state,config);
 INSERT INTO collector_jobs SELECT n,product,'s','price_check','daily','active',now(),0,NULL,
   jsonb_build_object('collector_kind','pricing_page','official_web_source_key',source_key),1,now() FROM (VALUES
   ('ps5','g','playstation-store'),('xbox','g','xbox-store'),('other','g','other-store'),('wrong-product','p','xbox-store')
 ) g(n,product,source_key);`);
 assert.deepEqual((await select()).sort(),['legacy','ps5','xbox']);
}));

test('overdue work wins both within a product and across a saturated batch', {skip:!process.env.DATABASE_URL}, () => withDueJobs(async (db, select) => {
  await db.query(`
    INSERT INTO products SELECT n,n,n,'ai' FROM generate_series(1,12) n;
    INSERT INTO collector_jobs SELECT 'hot-'||id,id,NULL,'ai_pricing','anomaly_watch','active',now(),0,NULL,
      '{"collector_kind":"app_store"}',99,now() FROM products;
    INSERT INTO collector_jobs SELECT name,product,NULL,'ai_pricing','weekly_full',state,due,0,NULL,
      '{"collector_kind":"app_store"}',priority,created FROM (VALUES
        ('running','1','active',now()-interval '2 days',100,now()),
        ('paused','1','paused',now()-interval '2 days',100,now()),
        ('future','1','active',now()+interval '1 hour',100,now()),
        ('weekly','1','active',now()-interval '4 hours',50,now()),
        ('initial','2','active',NULL,10,now()-interval '3 hours'),
        ('recent','3','active',now()-interval '1 hour',10,now()),
        ('urgent','4','active',now(),100,now())
      ) v(name,product,state,due,priority,created);
    INSERT INTO collector_job_runs VALUES ('r','running','running',now());`);
  const ids = await select();
  assert.deepEqual(ids.slice(0,3), ['weekly','initial','urgent']);
  assert.equal(ids.length,5);
  assert.ok(ids.slice(3).every(id => /^hot-/.test(id) && !['hot-1','hot-2','hot-4'].includes(id)));
  // A new wave of priority 99 jobs is eligible every half hour.
  for (let tick=1; tick<=3; tick++) {
    await db.query(`UPDATE collector_jobs SET next_run_at=next_run_at-interval '30 minutes' WHERE id='recent'`);
    assert.equal((await select()).includes('recent'), tick === 3, 'age must exceed two hours');
  }
}));

test('one due Web sample gets through a permanent backlog without monopolizing the batch', {skip:!process.env.DATABASE_URL}, () => withDueJobs(async (db, select) => {
  await db.query(`
    INSERT INTO products SELECT n,n,n,'ai' FROM generate_series(1,250) n;
    INSERT INTO collector_jobs SELECT 'hot-'||id,id,NULL,'ai_pricing','daily_light','active',now()-interval '1 day',0,NULL,
      '{"collector_kind":"app_store"}',100,now() FROM products;
    INSERT INTO products VALUES ('spotify','spotify','Spotify','streaming'),('apple-music','apple-music','Apple Music','streaming'),
      ('snapshot','snapshot','Snapshot','streaming');
    INSERT INTO collector_jobs SELECT id,id,NULL,'streaming_pricing','daily','active',now(),0,NULL,
      jsonb_build_object('collector_kind','pricing_page','official_web_source_key',id,'automatic_review_rule','sample','interval_hours',12),
      CASE WHEN id='spotify' THEN 10 ELSE 90 END,now() FROM products WHERE category='streaming';
    UPDATE collector_jobs SET job_config=job_config-'official_web_source_key', priority=100 WHERE id='snapshot';`);
  // Advance the fixture's clock in half-hour ticks. The high-priority backlog never drains.
  const samples = {'apple-music':[],spotify:[]};
  for (let tick=0; tick<=49; tick++) {
    const ids = await select();
    assert.equal(ids.length,5);
    assert.ok(ids.filter(id => id.startsWith('hot-')).length >= 4);
    assert.ok(!ids.includes('snapshot'), 'an unconfigured snapshot cannot take the reserved slot');
    for (const id of ids) if (samples[id]) samples[id].push(tick);
    await db.query(`UPDATE collector_jobs SET next_run_at = (CASE
      WHEN NOT (id = ANY($1)) THEN next_run_at
      WHEN job_type='streaming_pricing' THEN now()+interval '12 hours'
      ELSE now()+interval '24 hours' END) - interval '30 minutes'`, [ids]);
  }
  assert.deepEqual(Object.values(samples).sort((a,b)=>a[0]-b[0]), [[0,24,48],[1,25,49]]);
}));

test('health report resolves the active rolling release and rejects malformed identity', async()=>{
 const os=await import('node:os');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'geosub-report-'));
 const block=report.slice(report.indexOf('rolling_state='),report.indexOf('generated_at='));
 const script=`set -euo pipefail\nENV_FILE=/unused\n${block}\nprintf '%s|%s|%s|%s' "$REPO_DIR" "$WEB_SERVICE" "$LOCAL_URL" "$rolling_version"`;
 const state=path.join(dir,'rolling-state.json');
 const active={envFile:'/opt/geosub/releases/environments/new.sh',dir:'/opt/geosub/releases/builds/new',unit:'geosub-web-new.service',port:3002,version:'2.13.1',commit:'a'.repeat(40)};
 try {
  fs.writeFileSync(state,JSON.stringify({active}));
  const run=()=>spawnSync('bash',['-c',script],{encoding:'utf8',env:{...process.env,GEOSUB_RELEASE_DIR:dir}});
  let r=run();assert.equal(r.status,0,r.stderr);
  assert.equal(r.stdout,'/opt/geosub/releases/builds/new|geosub-web-new.service|http://127.0.0.1:3002/api/health|2.13.1');
  fs.writeFileSync(state,JSON.stringify({active:{...active,unit:'unrelated.service'}}));
  r=run();assert.notEqual(r.status,0);assert.match(r.stderr,/Invalid active rolling release identity/);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
