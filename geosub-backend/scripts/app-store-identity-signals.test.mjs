import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const database = process.env.GEOSUB_IDENTITY_TEST_DATABASE_URL;
const migrations = new URL('../sql/schema/', import.meta.url);
const ps = 'Multiple App Store prices matched this plan without a clear consensus.';
const node = 'Ambiguous App Store prices: different prices have tied counts for this plan on the same page.';
const collector = 'collect-app-store-prices.mjs';
const signal = { collector, app_store_identity_signal: 'same_page_price_ambiguity' };
const current = { payload: signal, reason: 'New wording.' };
const legacyNode = { payload: { collector }, reason: node };
const legacyPS = { reason: ps };
const three = event => [event, event, event];
const cases = {
  'legacy-node': three(legacyNode),
  'legacy-ps': three(legacyPS),
  'legacy-a': three({ reason: ps, source: 'missing' }),
  'legacy-both': [legacyNode, { reason: `${ps} Another reason.` }, { reason: `${node} More detail.` }],
  'new-node': three(current),
  'new-ps': three({ payload: { ...signal, collector: 'collect-app-store-prices.ps1' } }),
  mixed: [
    { reason: 'Check the amount. ' + ps + ' This may indicate monthly/yearly or tier parsing ambiguity.' },
    { ...legacyNode, status: 'ignored' },
    { payload: { ...signal, collector: 'collect-app-store-prices.ps1/render-app-store-prices.mjs' } },
  ],
  'only-two': [current, current],
  'short-span': [{ ...current, hours: 35 }, current, current],
  duplicate: [current, { ...current, hours: 36 }, current],
  expired: [{ ...current, hours: 337 }, current, current],
  future: [current, current, { ...current, hours: -1 }],
  clean: [...three(current), { ...current, anomaly: false }],
  interrupted: [current, current, { reason: 'Currency mismatch.' }, current],
  'missing-reason': [current, {}, current],
  'not-ambiguous': three({ reason: 'Ambiguous App Store prices: poor evidence.' }),
  'quoted-text': three({ reason: 'No match for ' + ps }),
  'quoted-node': three({ reason: 'No match for ' + node }),
  'wrong-code': three({ reason: ps, payload: { collector, app_store_identity_signal: 'network_error' } }),
  'null-code': [current, { reason: node, payload: { collector, app_store_identity_signal: null } }, current],
  'wrong-collector': three({ payload: { ...signal, collector: 'manual' } }),
  'unknown-collector': three({ payload: { app_store_identity_signal: signal.app_store_identity_signal } }),
  'wrong-source': three({ ...current, source: 'manual' }),
  'unknown-source': three({ ...current, source: 'missing' }),
  'node-manual-source': three({ ...legacyNode, source: 'manual' }),
  'node-missing-source': three({ ...legacyNode, source: 'missing' }),
  untrusted: three({ ...legacyNode, level: 'C', source: 'missing' }),
};
const events = Object.entries(cases).flatMap(([slug, rows]) => rows.map((row, i) => ({
  slug, hours: (rows.length - i) * 12, source: 'apple', level: 'A', anomaly: true, status: 'pending', ...row,
})));

test('both App Store collectors and legacy signals use only three consecutive official observations', {skip: !database}, () => {
  const url = new URL(database);
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  assert.match(url.pathname, /^\/geosub_identity_test(?:_\w+)?$/);
  assert.equal(url.search + url.hash, '');
  const schema = 'identity_signals_' + randomUUID().replaceAll('-', '');
  const run = input => {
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
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const migrate = prefix => {
    const files = readdirSync(migrations).filter(name => name.startsWith(prefix + '_'));
    assert.equal(files.length, 1, 'expected one migration ' + prefix);
    run(readFileSync(new URL(files[0], migrations), 'utf8'));
  };
  run(`CREATE SCHEMA ${schema};`);
  try {
    for (const prefix of ['001','002','006','010','026','034','048','058','064','065','067']) migrate(prefix);
    run(`
      INSERT INTO countries(code,name_zh,name_en,currency) VALUES ('US','美国','United States','USD');
      INSERT INTO price_sources(source_key,name,source_level,type)
        VALUES ('apple','Apple','A','app_store'), ('manual','Manual','C','manual');
      CREATE TEMP TABLE events AS SELECT * FROM jsonb_to_recordset($fixture$${JSON.stringify(events)}$fixture$::jsonb)
        AS e(slug text,hours int,source text,level source_level,anomaly boolean,reason text,payload jsonb,status observation_status);
      INSERT INTO products(slug,name,category,status) SELECT slug,slug,'streaming','published' FROM events GROUP BY slug;
      INSERT INTO plans(product_id,slug,name,status) SELECT id,'standard','Standard','published' FROM products;
      INSERT INTO region_prices(product_id,plan_id,country_id,local_price,currency,price_usd,billing_platform,status,data_quality,last_checked_at)
        SELECT product_id,pl.id,c.id,10,'USD',10,'ios','published','verified',NOW()-INTERVAL '21 days'
        FROM plans pl CROSS JOIN countries c;
      INSERT INTO price_observations(product_id,plan_id,country_id,source_id,source_level,raw_price,currency,
        converted_usd,billing_platform,confidence_score,observed_at,anomaly_flag,anomaly_reason,raw_payload,status)
        SELECT p.id,pl.id,c.id,s.id,e.level,9,'USD',9,'ios',90,NOW()-MAKE_INTERVAL(hours=>e.hours),
          e.anomaly,e.reason,e.payload,e.status
        FROM events e JOIN products p ON p.slug=e.slug JOIN plans pl ON pl.product_id=p.id
        CROSS JOIN countries c LEFT JOIN price_sources s ON s.source_key=e.source;`);
    // A pre-upgrade database still blocks anomalous observations, but misses the Node wording.
    assert.equal(run("SELECT count(*) FROM recurring_app_store_identity_ambiguities('legacy-node')"), '0');
    assert.equal(run("SELECT count(*) FROM recurring_app_store_identity_ambiguities('legacy-ps')"), '1');
    assert.equal(run(`BEGIN;
      SELECT decision FROM run_app_store_stability_auto_review(TRUE,3,80,14) WHERE product_slug='new-node';
      ROLLBACK;`), 'manual_review');
    const snapshot = () => run(`SELECT to_jsonb(r) FROM region_prices r ORDER BY id;
      SELECT to_jsonb(o) FROM price_observations o ORDER BY id;
      SELECT count(*) FROM audit_logs;`);
    const before = snapshot();
    migrate('068');
    migrate('068');
    const matches = run('SELECT product_slug FROM recurring_app_store_identity_ambiguities() ORDER BY product_slug');
    assert.deepEqual(matches.split('\n'), ['legacy-a','legacy-both','legacy-node','legacy-ps','mixed','new-node','new-ps']);
    assert.equal(snapshot(), before, 'migration and preview do not alter observations or prices');
    const ids = run(`SELECT array_agg(o.id ORDER BY observed_at DESC) FROM price_observations o
      JOIN products p ON p.id=o.product_id WHERE p.slug='mixed'`);
    assert.equal(run(`SELECT observation_ids FROM recurring_app_store_identity_ambiguities('mixed')`), ids);
    assert.equal(run("SELECT reconcile_app_store_identity_ambiguities('mixed')"), '1');
    assert.equal(run("SELECT reconcile_app_store_identity_ambiguities('mixed')"), '0');
    assert.equal(run(`SELECT ARRAY(SELECT jsonb_array_elements_text(note::jsonb->'observation_ids'))
      FROM audit_logs WHERE action='auto_quarantine_identity'`), ids);
    assert.equal(run(`SELECT p.slug FROM products p JOIN region_prices r ON r.product_id=p.id
      WHERE r.status='review' AND r.data_quality='pending_review' AND r.local_price=10
        AND r.last_checked_at < NOW()-INTERVAL '20 days'`), 'mixed');
    run(`INSERT INTO price_observations(product_id,plan_id,country_id,source_id,source_level,raw_price,currency,
           converted_usd,billing_platform,confidence_score,observed_at,anomaly_flag,status)
         SELECT p.id,r.plan_id,r.country_id,s.id,'A',9,'USD',9,'ios',90,NOW()-MAKE_INTERVAL(hours=>n),FALSE,'pending'
         FROM products p JOIN region_prices r ON p.id=r.product_id CROSS JOIN price_sources s
         CROSS JOIN generate_series(1,3) n WHERE p.slug='mixed' AND s.source_key='apple';
         SELECT * FROM run_app_store_stability_auto_review(FALSE,3,80,14);`);
    assert.equal(run(`SELECT p.slug FROM products p JOIN region_prices r ON r.product_id=p.id
      WHERE r.status='published' AND r.data_quality='verified' AND r.local_price=9`), 'mixed');
  } finally {
    run(`DROP SCHEMA ${schema} CASCADE;`);
  }
});
