import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const database = process.env.GEOSUB_IDENTITY_TEST_DATABASE_URL;
const sql = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const migrations = readdirSync(new URL('../sql/schema/', import.meta.url));
function migration(prefix) {
  const files = migrations.filter(file => file.startsWith(`${prefix}_`));
  assert.equal(files.length, 1, `expected one migration ${prefix}`);
  return sql(`sql/schema/${files[0]}`);
}

test('067 preserves the installed functions outside the ordering and price guards', () => {
  const refresh = migration('036');
  const publication = migration('064');
  const reviewer = migration('065');
  const entry = 'CREATE OR REPLACE FUNCTION run_app_store_stability_auto_review_unlocked(';
  const approval = 'CREATE OR REPLACE FUNCTION approve_price_observation(';
  const prior = publication.slice(publication.indexOf('BEGIN;'), publication.indexOf(approval))
    + refresh.slice(refresh.indexOf('CREATE OR REPLACE FUNCTION refresh_matching_app_store_prices()')).trimEnd()
    + '\n\n' + publication.slice(publication.indexOf(approval), publication.indexOf(entry))
    + reviewer.slice(reviewer.indexOf(entry));
  const current = migration('067');
  assert.match(current, /EXCLUDED\.billing_platform <> 'ios' OR target\.last_checked_at IS NULL\s+OR target\.last_checked_at <= EXCLUDED\.last_checked_at/);
  assert.match(current, /ARRAY_AGG\(id ORDER BY observed_at ASC, created_at ASC, id ASC\)/);
  assert.match(current, /g\.upper_review_price_usd > peer_median_usd \* 3\.5/);
  assert.match(current, /g\.upper_review_price_usd > sibling_latest\.converted_usd \* 1\.25/);

  // Remove only the new guard and ordering expressions. In particular,
  // compare the full lock, cleanup, approval, counts and exception paths.
  const normalized = current
    .replace(/^-- [^\n]*\n/, '')
    .replace('      published.product_id, published.country_id, published.price_type,\n      published.currency, published.local_price,\n', '')
    .replace(/      -- A concurrent approval[^;]+?(?=    RETURNING published.plan_id)/, '')
    .replace(/    -- Check the locked target[^;]+?(?=  RETURNING id INTO v_region_price_id;)/, '')
    .replace(/    IF v_observation\.billing_platform = 'ios' AND EXISTS \([^;]+?RAISE EXCEPTION 'price_observation % is older than the current iOS price', p_observation_id;\n    END IF;\n/, '')
    .replace('  v_current_checked_at TIMESTAMPTZ;\n', '')
    .replace("        MAX(ls.observed_at) FILTER (WHERE ls.status = 'pending') AS latest_pending_at,\n", '')
    .replace(/    -- A quarantined price [\s\S]+?\n    END IF;\n\n(?=    INSERT INTO price_auto_review_decisions)/, '')
    .replace('\n        AND (v_current_checked_at IS NULL OR observed_at >= v_current_checked_at)', '')
    .replace(/(po|ls)\.created_at DESC, \1\.id DESC/g, '$1.created_at DESC')
    .replace(/        \(ARRAY_AGG\(ls\.converted_usd ORDER BY [^\n]+\n          FILTER \(WHERE ls\.status = 'pending'\)\)\[1\] AS latest_pending_usd,\n/, '')
    .replace(/END AS review_price_usd,\n[^;]+?END AS upper_review_price_usd/, 'END AS review_price_usd')
    .replaceAll('g.upper_review_price_usd >', 'g.review_price_usd >')
    .replace(/ROUND\(CASE WHEN current_plan\.effective_rank [^\n]+\n[^\n]+END, 2\)/, 'ROUND(g.review_price_usd, 2)')
    .replace(/ROUND\(CASE WHEN v_group\.upper_review_price_usd [^\n]+\n[^\n]+END, 2\)/, 'ROUND(v_group.review_price_usd, 2)')
    .replace(/      -- Keep UUID lock order[^;]+?INTO v_observation_ids_to_approve/, '      SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::UUID[]) INTO v_observation_ids_to_approve');
  assert.equal(normalized, prior);
});

test('public App Store reviewer writes deterministic evidence under the existing hard gates', {skip: !database}, async t => {
  const url = new URL(database);
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  assert.match(url.pathname, /^\/geosub_identity_test(?:_\w+)?$/);
  assert.equal(url.search + url.hash, '');
  const schema = `approval_order_${randomUUID().replaceAll('-', '')}`;
  const run = (input) => {
    const result = spawnSync(process.env.GEOSUB_TEST_PSQL || 'psql', [
      '-XqAt', '-v', 'ON_ERROR_STOP=1', '-h', url.hostname.replace(/^\[|\]$/g, ''),
      '-p', url.port || '5432', '-d', url.pathname.slice(1),
      ...(url.username ? ['-U', decodeURIComponent(url.username)] : []),
    ], {
      input, encoding: 'utf8', timeout: 30_000,
      env: {
        PATH: process.env.PATH,
        PGPASSWORD: decodeURIComponent(url.password) || process.env.PGPASSWORD,
        PGOPTIONS: `-c search_path=${schema},public`,
      },
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    return result;
  };
  const scenario = () => run(sql('tests/app-store-approval-order.sql')).stdout.trim().split('\n').map(line => JSON.parse(line));
  run(`CREATE SCHEMA ${schema};`);
  try {
    for (const prefix of ['001','002','006','010','026','034','036','048','064','065']) run(migration(prefix));
    const before = scenario();
    // Do not assert a particular accidental heap order for 065. Its upper
    // bound bypass and lack of a stale-write guard are deterministic.
    for (const slug of ['peer-high', 'peer-mixed', 'order-high']) {
      assert.equal(before.find(group => group.slug === slug)?.decision, 'auto_approve', slug);
    }
    assert.equal(before.find(row => row.manual_stale_status)?.manual_stale_status, 'approved');
    run(migration('067'));
    run(migration('067')); // repeatable installation
    const [dry, actual, ...results] = scenario();
    assert.deepEqual(dry, {dry: 17, manual: 14, writes: 0, pending: 31});
    assert.deepEqual(actual, {actual: 17, manual: 14, checked: 11, status: 'succeeded'});

    const groups = results.slice(0, 11);
    assert.equal(groups.length, 11);
    for (const slug of ['reverse', 'created', 'uuid', 'mixed', 'peer-edge', 'order-edge']) {
      const group = groups.find(row => row.slug === slug);
      assert.deepEqual(group, {
        slug, decision: 'auto_approve', code: 'app_store_three_sample_consensus',
        reason: 'The latest 3 App Store samples match: GBP 9.00. Auto approved.',
        approved: slug === 'mixed' ? 2 : 3, pending: 0, newest: true, dry_agrees: true,
      });
    }
    const blocked = {
      'peer-high': '35.01', 'peer-mixed': '35.01', 'peer-low': '1.99',
      'order-high': '12.51', 'order-low': '7.49',
    };
    for (const [slug, price] of Object.entries(blocked)) {
      const group = groups.find(row => row.slug === slug);
      const code = slug.startsWith('peer')
        ? 'app_store_global_price_outlier' : 'app_store_plan_order_conflict';
      assert.ok(group.reason.includes(`${price} USD`), group.reason);
      assert.deepEqual(group, {
        slug, decision: 'manual_review', code, reason: group.reason,
        approved: 0, pending: slug === 'peer-mixed' ? 2 : 3, newest: null, dry_agrees: true,
      });
    }
    assert.deepEqual(results.slice(11), [
      {manual: 14, repeat: 0, preserved: true},
      {manual_stale_status: 'pending'},
      {slug: 'mixed', price: 'review', reason: 'waiting_for_more_app_store_samples',
        payload: 'waiting_for_more_app_store_samples', preserved: true, observation: 'pending'},
      {slug: 'reverse', price: 'published', reason: null,
        payload: 'superseded_by_published_price', preserved: true, observation: 'ignored'},
      {blocked: 'low_confidence', count: 3, status: 'review', approved: 0},
      {recovered: 'app_store_three_sample_consensus', count: 3, status: 'published',
        current: true, approved: 1, late: 'pending', run: 'succeeded'},
    ]);

    // Existing fault injection, platform isolation and hard-gate assertions
    // run unmodified against the new functions, not just the old migrations.
    assert.match(run(sql('tests/collector-review-isolation.sql')).stderr,
      /PASS: failed group recovers without recollection/);
    assert.match(run(sql('tests/price-review-platform-isolation.sql')).stderr,
      /PASS: valid recovery promotes one clean sample and ignores the historical anomaly/);

    await t.test('exact-local refresh rechecks the price after waiting for an approval', async () => {
      await concurrentRefresh(schema);
    });
  } finally {
    run(`DROP SCHEMA ${schema} CASCADE;`);
  }
});

// Use two independent sessions to reproduce a stale refresh snapshot. Verify
// the actual row-lock wait rather than assuming a particular scheduler delay.
async function concurrentRefresh(schema) {
  const {Client} = createRequire(new URL('../../ai-price-site/package.json', import.meta.url))('pg');
  const config = {connectionString: database, options: `-c search_path=${schema},public`, statement_timeout: 8000};
  const writer = new Client(config);
  const reader = new Client(config);
  const refresh = async () => (await reader.query('SELECT refresh_matching_app_store_prices() AS n')).rows[0].n;
  try {
    await writer.connect();
    await reader.connect();
    await writer.query(`
      INSERT INTO products(slug,name,category) VALUES ('race','Test','ai');
      INSERT INTO plans(product_id,slug,name,sort_order)
        SELECT id,'plan','Plan',20 FROM products;
      INSERT INTO countries(code,name_zh,name_en,currency)
        SELECT c,c,c,'GBP' FROM unnest(ARRAY['GB','IE','GI']) c;
      INSERT INTO region_prices(product_id,plan_id,country_id,local_price,currency,price_usd,
        billing_platform,status,last_checked_at)
        SELECT pl.product_id,pl.id,c.id,9,'GBP',10,'ios','published',now()-interval '2 days'
        FROM plans pl CROSS JOIN countries c;
      INSERT INTO price_observations(product_id,plan_id,country_id,source_level,billing_platform,
        raw_price,currency,converted_usd,observed_at,confidence_score)
        SELECT pl.product_id,pl.id,c.id,'A','ios',9,'GBP',11,now()-interval '1 day',90
        FROM plans pl CROSS JOIN countries c;

      -- GB changes the original price and timestamp, IE only advances the
      -- timestamp, GI changes the price before the matching capture.
      INSERT INTO price_observations(product_id,plan_id,country_id,source_level,billing_platform,
        raw_price,currency,converted_usd,observed_at,confidence_score)
        SELECT pl.product_id,pl.id,c.id,'A','ios',CASE WHEN c.code='IE' THEN 9 ELSE 10 END,'GBP',12,
          now()-CASE WHEN c.code='GI' THEN interval '36 hours' ELSE interval '1 hour' END,90
        FROM plans pl CROSS JOIN countries c;
    `);
    await writer.query('BEGIN');
    await writer.query('SELECT approve_price_observation(id) FROM price_observations WHERE converted_usd=12');
    const prices = async () => (await writer.query(
      'SELECT id,local_price,price_usd,last_checked_at FROM region_prices ORDER BY id')).rows;
    const approved = await prices();
    assert.equal(approved.length, 3);
    assert.ok(approved.every(row => row.price_usd === '12.00'));

    const waiting = refresh().catch(error => error);
    let blocked = false;
    for (let attempt = 0; attempt < 200 && !blocked; attempt++) {
      blocked = (await writer.query(
        'SELECT pg_backend_pid() = ANY(pg_blocking_pids($1)) AS blocked', [reader.processID])).rows[0].blocked;
      if (!blocked) await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(blocked, true, 'refresh must be waiting on the uncommitted approval');
    await writer.query('COMMIT');
    assert.equal(await waiting, 0);
    assert.deepEqual(await prices(), approved);

    await writer.query(`
      INSERT INTO price_observations(product_id,plan_id,country_id,source_level,billing_platform,
        raw_price,currency,converted_usd,observed_at,confidence_score)
        SELECT product_id,plan_id,country_id,'A','ios',local_price,currency,13,now()-interval '10 minutes',90
        FROM region_prices`);
    assert.equal(await refresh(), 3, 'subsequent exact captures are still eligible');
    assert.ok((await prices()).every(row => row.price_usd === '13.00'));
    assert.equal(await refresh(), 0, 'matching refresh is idempotent');
  } finally {
    await writer.end();
    await reader.end();
  }
}
