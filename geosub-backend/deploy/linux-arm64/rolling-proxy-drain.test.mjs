import test from 'node:test';
import assert from 'node:assert/strict';
import { createProxyDrain, parseProxyWorkers } from './rolling-proxy-drain.mjs';

const master = 'pid:[100]\nmaster 1 0 100';
test('require one proxy master, unique child identities and a readable namespace', () => {
  assert.deepEqual(parseProxyWorkers(master + '\nretiring 8 1 777\nworker 9 1 778\nhelper 10 1 111\nchildren 8 9 10'), {
    master: 'pid:[100]/1/100', workers: ['8/777','9/778'], retiring: ['8/777']
  });
  assert.throws(() => parseProxyWorkers(master + '\nworker 2 1 4\nworker 3 1 4\nchildren 2'));
  assert.throws(() => parseProxyWorkers(master + '\nworker 2 1 4\nworker 3 1 4\nchildren 2 2'));
  for (const s of ['', master, 'pid:[1]\nworker 2 1 1', master+'\nworker 2 99 4',
    master+'\nworker 2 1 4\nmaster 7 0 42',master+'\nworker 2 1 4\nworker 2 1 4',
    master+'\nworker 2 1 4\nunknown',master+'\nworker 2 1 ?']) {
    assert.throws(() => parseProxyWorkers(s+'\nchildren 2'));
  }
  for (const s of ['','\nchildren 2 3','\nchildren 1','\nchildren unknown']) {
    assert.throws(() => parseProxyWorkers(master+'\nworker 2 1 4'+s));
  }
});

function fixture() {
  let clock = 0;
  const state = { master: 'pid:[100]/1/222', workers: ['2/3','3/4'], retiring: [], ports: [], probes: 0 };
  const drain = createProxyDrain({
    snapshot() {
      if (state.fail) throw Error('proc unavailable');
      return state;
    },
    readPort: async () => { state.probes++; return state.ports.shift() ?? 3002; },
    sleep: async ms => { clock += ms; state.tick?.(clock); }, now: () => clock, timeoutMs: 1200
  });
  return { state, drain };
}

test('wait for every pre-reload identity, including old workers not yet marked shutting down', async () => {
  const {state,drain} = fixture();
  drain.prepare()();
  state.workers = ['3/4','4/5'];
  state.tick = now => {
    if (now <= 450) assert.equal(state.probes, 0);
    if (now === 300) state.retiring = ['3/4'];
    if (now === 450) {
      state.retiring = [];
      // PID 3 recycled, but with a different start time.
      state.workers = ['3/8','4/5'];
    }
  };
  assert.deepEqual(await drain.confirm(3002), { previousWorkers: 2, workers: 2, probes: 3 });
  assert.equal(state.probes, 3);
});

test('master replacement, namespace restart, unknown readers, overlap and ignored reloads fail closed', async () => {
  for (const change of [{master:'pid:[100]/1/999'}, {master:'pid:[101]/1/222'},
    {workers:[]}, {fail:true}, {}, {workers:['4/5'], retiring:['4/5']},
    {workers:['4/5'], ports:[3002,3001]}]) {
    const {state,drain} = fixture();
    drain.prepare()();
    Object.assign(state, change);
    await assert.rejects(drain.confirm(3002));
    assert.equal(drain.blocked,true);
    assert.throws(() => drain.prepare()());
    await assert.rejects(drain.confirm(3002));
  }
  const {state,drain} = fixture();
  state.retiring = ['3/4'];
  assert.throws(() => drain.prepare()());
});

test('do not reuse probes across worker churn, even without a pending switch', async () => {
  const {state,drain} = fixture();
  state.tick = now => { if (now === 300) state.workers = ['5/9']; };
  await drain.confirm(3002);
  assert.equal(state.probes, 5);
  drain.prepare()();
  assert.throws(() => drain.prepare()());
});


test('a rejected lease leaves no pending reload and each signal can only be armed once', async () => {
  const {drain,state} = fixture();
  drain.prepare();
  await drain.confirm(3002);
  const arm = drain.prepare();
  arm();
  state.workers = ['6/1'];
  await drain.confirm(3002);
  assert.throws(arm);
});
