// The parent seeds a one-product database. Only the HTTP response is synthetic:
// both the selector and switch transaction use the real deployment transport.
import assert from 'node:assert/strict';
import { Client } from 'pg';
import { priceMarker, readPriceSample, withPriceLock } from '../../geosub-backend/deploy/linux-arm64/rollback-price-db.mjs';
import { verifyPrices } from '../../geosub-backend/deploy/linux-arm64/rollback-price-probe.mjs';
import { page } from '../../geosub-backend/deploy/linux-arm64/rollback-price-fixture.mjs';

const { PGHOST, GEOSUB_DB_NAME, GEOSUB_DB_USER, GEOSUB_DB_TRANSPORT } = process.env;
assert(['localhost', '127.0.0.1'].includes(PGHOST));
assert.equal(GEOSUB_DB_TRANSPORT, 'native');
assert.match(GEOSUB_DB_NAME, /^geosub_price_version_test_[a-z0-9_]+_e2e$/);
assert(GEOSUB_DB_USER);
const db = new Client({ database: GEOSUB_DB_NAME, user: GEOSUB_DB_USER, host: PGHOST });
await db.connect();
const originalFetch = globalThis.fetch;
try {
  const initial = priceMarker();
  const probe = amount => {
    globalThis.fetch = async url => {
      const {pathname} = new URL(url);
      assert.match(pathname, /^\/(zh|en)\/ai-pricing\/e2e-atlas\/plus$/);
      return new Response(page(pathname, [{country:'US',amount}]), {headers:{'content-type':'text/html'}});
    };
    return verifyPrices({query:readPriceSample, origin:'http://127.0.0.1:3001'});
  };
  await assert.rejects(probe('18.99'), /price mismatch/);
  assert.deepEqual(await probe('19.99'), {plans:1, pages:2, prices:2});

  let switches = 0;
  const switchOnce = () => { switches++; };
  await assert.rejects(withPriceLock('obsolete', switchOnce), /changed/);
  // The public batch reader sorts active USD rates by date, even when the
  // same provider's older quote still carries the is_latest flag.
  const { rows: rates } = await db.query(`
    INSERT INTO exchange_rates (base_currency, quote_currency, rate, source, rate_date, status, is_latest)
    VALUES ('USD', 'CNY', 7.0, 'switch-test', CURRENT_DATE - 1, 'active', true),
           ('USD', 'CNY', 7.1, 'switch-test', CURRENT_DATE, 'active', false)
    RETURNING id, is_latest
  `);
  try {
    const current = rates.find(rate => !rate.is_latest);
    const publicQuote = await db.query(`
      SELECT id FROM exchange_rates
      WHERE base_currency = 'USD' AND quote_currency = 'CNY' AND status = 'active'
      ORDER BY rate_date DESC, fetched_at DESC LIMIT 1
    `);
    assert.equal(publicQuote.rows[0].id, current.id);
    const before = priceMarker();
    await db.query('UPDATE exchange_rates SET rate = 7.2 WHERE id = $1', [current.id]);
    const after = priceMarker();
    assert.deepEqual(after.split(':').slice(0, 2), before.split(':').slice(0, 2));
    assert.notEqual(after, before, 'Public FX changed without advancing the formal price revision');
    await assert.rejects(withPriceLock(before, switchOnce), /changed/);
    assert.equal(switches, 0);
  } finally {
    await db.query('DELETE FROM exchange_rates WHERE id = ANY($1::uuid[])', [rates.map(rate => rate.id)]);
  }
  assert.equal(priceMarker(), initial);
  await db.query('BEGIN; LOCK TABLE region_prices IN ROW EXCLUSIVE MODE');
  try {
    await assert.rejects(withPriceLock(initial, switchOnce), /transaction failed|unavailable/);
  } finally { await db.query('ROLLBACK'); }
  assert.equal(switches, 0);
  // A regular writer, unlike a NOWAIT probe, will wait until the switch
  // transaction ends. Reject it as a cutover condition, never cancel its work.
  const writer = new Client({ database: GEOSUB_DB_NAME, user: GEOSUB_DB_USER, host: PGHOST });
  await writer.connect();
  try {
    for (const phase of ['before-reload', 'during-reload']) {
      let queued;
      let reload = false;
      await writer.query("BEGIN; SET LOCAL lock_timeout='6s'");
      try {
        await assert.rejects(withPriceLock(initial, async verify => {
          if (phase === 'during-reload') { await verify(); reload = true; }
          queued = writer.query('LOCK TABLE region_prices IN ROW EXCLUSIVE MODE').catch(e => e);
          const deadline = performance.now() + 3000;
          while (!(await db.query('SELECT cardinality(pg_blocking_pids($1)) > 0 AS waiting',
              [writer.processID])).rows[0].waiting) {
            assert(performance.now() < deadline, 'Writer never queued');
            await new Promise(resolve => setTimeout(resolve, 15));
          }
          if (phase === 'before-reload') { await verify(); reload = true; }
        }), /Price writer queued/);
        assert.equal(reload, phase === 'during-reload');
        assert.equal((await queued).command, 'LOCK');
      } finally { await writer.query('ROLLBACK'); }
    }
  } finally { await writer.end(); }
  await withPriceLock(initial, async () => {
    await db.query("BEGIN; SET LOCAL lock_timeout='250ms'");
    try {
      assert.equal((await db.query('SELECT count(*)::int AS n FROM region_prices')).rows[0].n, 1);
      await assert.rejects(db.query('LOCK TABLE region_prices IN ROW EXCLUSIVE MODE'), e => e.code === '55P03');
      switchOnce();
    } finally { await db.query('ROLLBACK'); }
  });
  assert.equal(switches, 1);
  await assert.rejects(withPriceLock(initial, () => { throw Error('reload refused'); }), /reload refused/);
  await db.query('BEGIN; LOCK TABLE region_prices IN ROW EXCLUSIVE MODE NOWAIT; ROLLBACK');
  assert.equal(priceMarker(), initial);
  console.log('Price switch PG: real sample, stale HTML, public FX drift, busy and queued writers, lock, and failure cleanup passed');
} finally {
  globalThis.fetch = originalFetch;
  await db.end();
}
