import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { assertIdlePort, guardPriceSwitch, isolateFetchCache, proxyPort } from './rollback-price-gate.mjs';
import { page } from './rollback-price-fixture.mjs';

const row = { product: 'sample', plan: 'basic', category: 'ai', cycle: 'monthly',
  country: 'US', currency: 'USD', amount: '11.00' };
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'price-switch-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const app = path.join(dir, 'ai-price-site');
  const cache = path.join(app, '.next/cache');
  for (const sub of ['fetch-cache','images','../static']) {
    fs.mkdirSync(path.join(cache,sub), {recursive:true});
    fs.writeFileSync(path.join(cache,sub,'keep'), sub);
  }
  const to = { dir, app, dist: '.next', port: 3001, unit: 'old', version: '2.52.0', commit: 'a'.repeat(40) };
  const from = { port: 3002, unit: 'current', app: path.join(dir,'serving') };
  const events = [];
  const state = { port: from.port, revision: '9:initial', commit: to.commit, amount: row.amount };
  const options = {
    from, to, retained: true, checkRoute: async () => state.port,
    checkIdle: async port => assert.equal(port, to.port),
    stop: () => { events.push('stop'); assert.ok(fs.existsSync(path.join(cache,'fetch-cache'))); },
    start: () => { events.push('start'); assert.ok(!fs.existsSync(path.join(cache,'fetch-cache'))); },
    verify: () => { events.push('content'); },
    afterSwitch: async () => { events.push('drain'); },
    switchTraffic: async (_, verifyLease, confirmTarget) => {
      await verifyLease();
      events.push('reload');
      state.port = to.port;
      await confirmTarget();
    }
  };
  const db = {
    priceMarker: () => state.revision,
    readPriceSample: () => ({ rows: [row] }),
    async withPriceLock(marker, action) {
      events.push('lock');
      if (marker !== state.revision) throw Error('revision changed');
      try { await action(async () => events.push('lease')); } finally { events.push('release'); }
    }
  };
  t.mock.method(globalThis, 'fetch', async url => {
    const name = new URL(url).pathname;
    if (name === '/api/health') return Response.json({
      status: 'ok', commit: state.commit, version: to.version, checks: { database: 'ok' }
    });
    events.push(name.slice(1,3));
    return new Response(page(name,[{...row,amount:state.amount}]), {headers:{'content-type':'text/html'}});
  });
  return { cache, options, state, events, invoke: () => guardPriceSwitch(options,db) };
}

test('inactive slot restarts cold and both languages pass before switching under the price lock', async t => {
  const {invoke,cache,events} = setup(t);
  const receipt = await invoke();
  assert.deepEqual(receipt, {plans:1,pages:2,prices:2,isolated:true,revision:'9'});
  assert.deepEqual(events, ['stop','start','content','zh','en','lock','lease','reload','release','drain','lock','release']);
  const retired = fs.readdirSync(cache).find(name => name.startsWith('retired-fetch-'));
  for (const [folder, value] of [[retired,'fetch-cache'],['images','images'],['../static','../static']]) {
    assert.equal(fs.readFileSync(path.join(cache,folder,'keep'),'utf8'), value);
  }
});

test('draining is mandatory, outside the lease, and followed by a fresh lock on the original price and FX', async t => {
  const a = setup(t);
  delete a.options.afterSwitch;
  await assert.rejects(a.invoke(), /Proxy drain required/);
  assert.deepEqual(a.events, []);
  for (const fault of ['fx', 'price', 'port', 'timeout']) {
    const {options, state, events, invoke} = setup(t);
    options.afterSwitch = async () => {
      assert.equal(events.at(-1), 'release');
      if (fault === 'port') state.port = 3002;
      else if (fault === 'timeout') throw Error('drain timeout');
      else state.revision = fault === 'fx' ? '9:changed-fx' : '10:initial';
    };
    await assert.rejects(invoke(), /Proxy changed after drain|revision changed|drain timeout/);
    assert.equal(events.filter(e => e === 'lock').length, fault === 'timeout' ? 1 : 2);
  }
});

test('reject omitted confirmation and a successful reload still serving the old port', async t => {
  const {options,invoke} = setup(t);
  options.switchTraffic = async () => {};
  await assert.rejects(invoke(), /Missing proxy confirmation/);
  const second = setup(t);
  second.options.switchTraffic = async (_, verify, confirm) => { await verify(); await confirm(); };
  await assert.rejects(second.invoke(), /not confirmed by proxy/);
});

test('new build drops build-time data without stopping the live service', async t => {
  const {options,invoke,events} = setup(t);
  options.retained = false;
  await invoke();
  assert.ok(!events.includes('stop'));
  assert.ok(events.includes('reload'));
});

test('a same-commit retry cannot mistake a surviving listener for the new instance', async t => {
  // Use a private ephemeral listener, never the host release ports.
  const server = createServer(socket => socket.end());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { if (server.listening) server.close(); });
  const {port} = server.address();
  for (const retained of [false,true]) {
    const {options,invoke,events,cache} = setup(t);
    options.retained = retained;
    options.checkIdle = target => {
      assert.equal(target, options.to.port);
      return assertIdlePort(port);
    };
    await assert.rejects(invoke(), /port is still in use/);
    assert.deepEqual(events,retained ? ['stop'] : []);
    assert.ok(fs.existsSync(path.join(cache,'fetch-cache/keep')));
  }
  await new Promise(resolve => server.close(resolve));
  await assertIdlePort(port);
});

test('unknown traffic, slot alias or failed stop cannot rotate a live cache', async t => {
  const {options,state,invoke,events,cache} = setup(t);
  for (const port of [null,3001,3000]) {
    state.port = port;
    await assert.rejects(invoke(), /traffic slot/);
  }
  state.port = 3002;
  options.to.unit = options.from.unit;
  await assert.rejects(invoke(), /slots/);
  options.to.unit = 'old';
  options.stop = () => { throw Error('busy'); };
  await assert.rejects(invoke(), /busy/);
  assert.deepEqual(events,[]);
  assert.ok(fs.existsSync(path.join(cache,'fetch-cache/keep')));
});

test('reject path traversal and cache symlinks without touching their targets', t => {
  const {options:{to},cache} = setup(t);
  assert.throws(() => isolateFetchCache(to.app, '../.next'));
  const data = path.join(cache,'fetch-cache');
  fs.renameSync(data, data+'-real');
  fs.symlinkSync(data+'-real',data,'dir');
  assert.throws(() => isolateFetchCache(to.app,to.dist));
  assert.equal(fs.readFileSync(path.join(data,'keep'),'utf8'),'fetch-cache');
});

for (const [name, breakGate] of [
  ['old price', ({state}) => { state.amount = '10.00'; }],
  ['wrong commit', ({state}) => { state.commit = 'b'.repeat(40); }],
  ['changed revision', ({options,state}) => { options.verify = () => { state.revision = '10:changed'; }; }],
  ['content failure', ({options}) => { options.verify = () => { throw Error('closed'); }; }],
  ['route drift', ({options,state}) => { options.verify = () => { state.port = 3000; }; }]
]) test(name + ' keeps traffic off the target', async t => {
  const f = setup(t);
  breakGate(f);
  await assert.rejects(f.invoke());
  assert.ok(!f.events.includes('reload'));
});

test('proxy must identify a local slot even on upstream failure', async t => {
  let port = '3001';
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(options.redirect,'error');
    assert.equal(options.headers.Connection,'close');
    return new Response(null,{status:502,headers:{'x-geosub-release':port}});
  });
  assert.equal(await proxyPort('http://127.0.0.1:3080'),3001);
  port = '3001, 3002';
  await assert.rejects(proxyPort('http://127.0.0.1:3080'));
});
