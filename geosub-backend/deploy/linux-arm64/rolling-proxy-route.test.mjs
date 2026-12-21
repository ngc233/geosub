import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { verifyProxyRoute } from './rolling-proxy-route.mjs';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'route-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const config = { proxyContainer: 'edge', routeFile: path.join(dir,'route'), proxyRouteFile: '/mounted/route' };
  const expected = Buffer.from('new route\n');
  fs.writeFileSync(config.routeFile, expected);
  const state = { calls: 0, time: 0 };
  const run = read => verifyProxyRoute(config, expected, {
    execute: (bin,args,opts) => {
      assert.equal(bin,'docker');
      assert.deepEqual(args.slice(0,4), ['exec','edge','sh','-ec']);
      assert.equal(args.at(-1),config.proxyRouteFile);
      assert.ok(opts.timeout > 0 && opts.timeout <= 2000);
      return read(++state.calls);
    },
    now: () => state.time, sleep: async ms => { state.time += ms; }
  });
  return { run, state, config, expected };
}
const missing = () => { throw Object.assign(Error(), { status: 75 }); };

test('only retry missing mount reads and accept the exact bytes after visibility catches up', async t => {
  const {run,state,expected} = fixture(t);
  await run(n => n < 5 ? missing() : expected);
  assert.equal(state.calls,5);
});

test('a missing mount has a total deadline, including a late successful read', async t => {
  const {run,state,expected} = fixture(t);
  await assert.rejects(run(missing), /timed out/);
  assert.equal(state.time,2000);
  await assert.rejects(run(() => { state.time += 2100; return expected; }), /timed out/);
});

test('stale content, unreadable configuration and a concurrent host change fail closed', async t => {
  const {run,state,config,expected} = fixture(t);
  await assert.rejects(run(() => Buffer.from('new route')), /differs/);
  await assert.rejects(run(() => { throw Error('sensitive'); }), /Cannot read/);
  await assert.rejects(run(() => { fs.writeFileSync(config.routeFile,'changed'); return expected; }), /changed/);
  assert.equal(state.calls,3);
});

test('native proxy verifies both configured paths without docker', async t => {
  const {config,run,expected,state} = fixture(t);
  delete config.proxyContainer;
  config.proxyRouteFile = config.routeFile + '.other';
  await assert.rejects(run(), /ENOENT/);
  fs.writeFileSync(config.proxyRouteFile,expected);
  await run();
  assert.equal(state.calls,0);
});
