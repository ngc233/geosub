// Run after npm run build with GEOSUB_FX_TEST_DATABASE_URL pointing to a
// disposable, seeded local GeoSub DB named fxpr_test. Writes synthetic rates.
// Uses the production shell, Node writer, Next server and PostgreSQL function.
// Only the external provider and shadow comparison evidence are fixtures.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { Client } from 'pg';

const database = new URL(process.env.GEOSUB_FX_TEST_DATABASE_URL);
assert.equal(database.protocol, 'postgresql:');
assert.equal(database.hostname, '127.0.0.1');
assert.equal(database.pathname, '/fxpr_test');
assert.equal(database.search, '');
const app = join(import.meta.dirname, '..');
const backend = join(app, '../geosub-backend');
const origin = 'http://127.0.0.1:52689';
const dir = await mkdtemp(join(tmpdir(), 'fx-schedule-'));
const db = new Client({ connectionString: database.href });
const env = {
  PATH: process.env.PATH, DATABASE_URL: database.href, ADMIN_DATABASE_URL: database.href,
  NEXT_TELEMETRY_DISABLED: '1', GEOSUB_ENV_FILE: '/dev/null', GEOSUB_BACKEND_DIR: backend,
  GEOSUB_FRONTEND_DIR: app, GEOSUB_WEB_HEALTH_URL: origin + '/api/health',
  GEOSUB_EXCHANGE_RATE_SHADOW_EVIDENCE_DIR: dir, GEOSUB_EXCHANGE_RATE_RUNTIME: 'node',
};
async function homepage() {
  const response = await fetch(origin + '/zh', { redirect: 'error' });
  assert.equal(response.status, 200);
  const html = (await response.text()).replaceAll('\\', '');
  return JSON.parse(html.match(/"rates":(\{[^}]+\})/)[1]).CNY;
}
async function databaseRate() {
  const { rows } = await db.query(`SELECT rate FROM exchange_rates WHERE base_currency='USD'
    AND quote_currency='CNY' AND status='active' ORDER BY rate_date DESC, fetched_at DESC LIMIT 1`);
  return Number(rows[0].rate);
}
let server;
try {
  await db.connect();
  await writeFile(join(dir, '2026-01-01.jsonl'), [1, 2, 3].map(id => JSON.stringify({
    legacyRunId: 'fixture-' + id, checkedAt: new Date(Date.now() - id * 1000), comparison: { passed: true },
  })).join('\n') + '\n');
  const fixture = join(dir, 'provider.cjs');
  await writeFile(fixture, `
    const original = global.fetch;
    global.fetch = async (url, options) => {
      if (url === '${origin}/api/internal/revalidate/exchange-rates') return original(url, options);
      if (!url.startsWith('https://api.frankfurter.app/')) throw Error('offline');
      const rates = Object.fromEntries(new URL(url).searchParams.get('to').split(',').map(q => [q, 2]));
      rates.CNY = Number(process.env.TEST_CNY);
      if (process.env.TEST_FAIL) rates.EUR = 1e100;
      return Response.json({ rates, date: new Date().toISOString().slice(0, 10) });
    };
  `);
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '52689'],
    { cwd: app, env, stdio: ['ignore', 'pipe', 'inherit'] });
  let ready = false;
  server.stdout.on('data', data => { if (data.toString().includes('Ready in')) ready = true; });
  for (let i = 0; i < 150 && !ready && server.exitCode === null; i++) await delay(100);
  assert.ok(ready && server.exitCode === null, 'test Next server did not start');
  const endpoint = origin + '/api/internal/revalidate/exchange-rates';
  assert.equal((await fetch(endpoint, { method: 'POST' })).status, 404);
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { 'x-geosub-fx-proof': 'bad' } })).status, 404);
  assert.equal((await fetch(endpoint)).status, 405);
  for (const [rate, fail] of [[7.5123, false], [7.6123, true]]) {
    const before = await homepage();
    assert.notEqual(before, rate);
    const job = promisify(execFile)('bash', [join(backend, 'deploy/linux-arm64/run-exchange-rate-sync.sh')], {
      env: { ...env, NODE_OPTIONS: '--require=' + JSON.stringify(fixture), TEST_CNY: String(rate), TEST_FAIL: fail ? '1' : '' },
      timeout: 30_000,
    });
    if (fail) await assert.rejects(job, /numeric field overflow/);
    else await job;
    assert.equal(await databaseRate(), rate);
    assert.equal(await homepage(), rate);
    console.log({ before, rate, partialFailure: fail, firstReadMatched: true });
  }
} finally {
  if (server && server.exitCode === null && server.kill()) await once(server, 'exit');
  await db.end();
  await rm(dir, { recursive: true, force: true });
}
