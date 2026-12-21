// Installed controllers have no npm dependencies. Use the same operator database
// transport as db-smoke-check.sh. Neither SQL nor connection strings go in argv.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const args = ['-ec', `
  source "$1"
  DB_CONTAINER="\${GEOSUB_DB_CONTAINER:-geosub-postgres}"
  geosub_db_exec psql -X -qAtw -v ON_ERROR_STOP=1 -U "\${GEOSUB_DB_USER:-geosub_admin}" -d "\${GEOSUB_DB_NAME:-geosub_app}"
`, 'price-gate', fileURLToPath(new URL('./db-transport.sh', import.meta.url))];

// A publication may be approved manually even while the collector is paused.
// Include the exchange-rate inputs, which do not advance the formal price ledger.
// Follow lib/exchange-rates.ts, including ties, regardless of source/is_latest.
const marker = `
  SELECT revision::text || ':' || fingerprint || ':' ||
    encode(sha256(convert_to(COALESCE((SELECT jsonb_agg(jsonb_build_array(
        fx.id, fx.base_currency, fx.quote_currency, fx.rate, fx.rate_date, fx.fetched_at, fx.source) ORDER BY
        fx.base_currency,fx.quote_currency,fx.id)::text
        FROM (SELECT id, base_currency, quote_currency, rate, rate_date, fetched_at, source,
                rank() OVER (PARTITION BY base_currency, quote_currency
                             ORDER BY rate_date DESC, fetched_at DESC) AS freshness
              FROM public.exchange_rates WHERE status = 'active') fx
        WHERE fx.freshness = 1), '[]'), 'UTF8')), 'hex')
  FROM public.price_dataset_versions ORDER BY revision DESC LIMIT 1`;

function read(sql) {
  const res = spawnSync('bash', args, {
    input: `BEGIN READ ONLY; SET LOCAL statement_timeout='6s';\n${sql};\nROLLBACK;\n`,
    timeout: 9000, maxBuffer: 2 * 1024 * 1024, encoding: 'utf8'
  });
  if (res.status !== 0 || !res.stdout.trim()) throw Error('Price gate database read failed');
  return res.stdout.trim();
}

export function priceMarker() {
  const value = read(marker);
  if (!/^[1-9]\d*:[0-9a-f]{64}:[0-9a-f]{64}$/.test(value)) throw Error('Invalid price revision');
  return value;
}

// The query is fixed controller source, never an HTTP parameter or a CLI argument.
export function readPriceSample(sql) {
  const rows = JSON.parse(read(`SELECT json_agg(sample) FROM (${sql}) AS sample`));
  if (!Array.isArray(rows) || !rows.length) throw Error('Empty price sample');
  return { rows };
}

// Do not lock prices during startup, content verification or public renders.
// NOWAIT refuses existing writers. A later approval may instead wait behind
// us and invalidate only the outgoing process after we release the lock.
// Check for actual waiters on each heartbeat, including just before reload.
// Requests still outside SQL require the operator's write drain (runbook).
// The session performs no DML and always rolls back, even on controller EOF.
export async function withPriceLock(expected, switchTraffic) {
  const db = spawn('bash', args, { stdio: ['pipe', 'pipe', 'ignore'] });
  const closed = once(db, 'close').catch(() => [-1]);
  const output = createInterface({ input: db.stdout });
  const lines = output[Symbol.asyncIterator]();
  let failed = false;
  db.stdin.on('error', () => { failed = true; });
  db.on('exit', () => { failed = true; });
  const timeout = setTimeout(() => { failed = true; db.stdin.destroy(); db.kill(); }, 18000);
  const verifyLease = async () => {
    if (failed || db.stdin.destroyed) throw Error('Price switch lock unavailable');
    db.stdin.write(`SELECT CASE WHEN EXISTS (
      SELECT 1 FROM pg_catalog.pg_locks
      WHERE NOT granted AND locktype = 'relation'
        AND pg_backend_pid() = ANY(pg_catalog.pg_blocking_pids(pid))
    ) THEN 'queued' ELSE (${marker}) END;\n`);
    const { done, value } = await lines.next();
    if (value === 'queued') throw Error('Price writer queued during switch');
    if (failed || done || value !== expected) throw Error('Price inputs changed or switch lock unavailable');
  };
  try {
    db.stdin.write(`BEGIN;
      SET LOCAL statement_timeout='5s';
      SET LOCAL idle_in_transaction_session_timeout='15s';
      LOCK TABLE public.region_prices, public.products, public.plans, public.countries,
          public.price_sources, public.exchange_rates IN SHARE MODE NOWAIT;
`);
    await verifyLease();
    await switchTraffic(verifyLease);
    await verifyLease();
  } finally {
    db.stdin.end('ROLLBACK;\n');
    const [status] = await closed;
    clearTimeout(timeout);
    output.close();
    if (status !== 0) throw Error('Price switch transaction failed');
  }
}
