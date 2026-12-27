import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { atomic, timers, optionalGrowthTimers, writeTimers, scheduleWindow } from './rolling-release-lib.mjs';

const units = [...timers, ...optionalGrowthTimers];
const fx = writeTimers[0], svc = fx.replace('.timer', '.service');
function host() {
  const base = Object.fromEntries(units.map(t => [t, { enabled: 'enabled', active: true }]));
  const show = Object.fromEntries(units.flatMap(t => [
    [t, { LoadState: 'loaded', ActiveState: 'active', Job: '', SubState: 'waiting',
      RandomizedDelayUSec: '0', NextElapseUSecMonotonic: '3000000000s', NextElapseUSecRealtime: '' }],
    [t.replace('.timer', '.service'), { LoadState: 'loaded', ActiveState: 'inactive', Job: '',
      ExecMainStartTimestampMonotonic: '12', Result: 'success' }]
  ]));
  const h = {
    base, show, saved: structuredClone(base), trace: [],
    open: (allowLegacy = true) => scheduleWindow({
      list: () => units, enabled: t => base[t].enabled,
      show: (u, fields) => Object.entries(show[u]).filter(([key]) => fields.split(',').includes(key)).map(([k,v]) => k + '=' + v).join('\n'),
      load: () => structuredClone(h.saved),
      save: v => { h.trace.push('snapshot'); h.saved = structuredClone(v); },
      control(action, names) {
        assert.deepEqual(names, writeTimers);
        h.trace.push(action);
        for (const t of names) show[t].ActiveState = action === 'start' ? 'active' : 'inactive';
      }, allowLegacy
    }),
    hold: () => h.trace.push('hold')
  };
  for (const t of writeTimers) h.saved[t].active = false;
  return h;
}

test('archive the exact legacy discrepancy before stopping, never record transient states', () => {
  const h = host(), prev = structuredClone(h.saved), w = h.open();
  w.pause(h.hold);
  w.verify(true);
  assert.deepEqual(w.previous, prev);
  assert.deepEqual(w.drift, writeTimers);
  assert.deepEqual(h.saved, h.base);
  w.restore();
  w.verify(false);
  assert.deepEqual(h.trace, ['hold', 'snapshot', 'stop', 'start']);
  const next = h.open(false);
  next.pause(h.hold);
  next.stop();
  assert.deepEqual(h.trace.slice(4), ['hold', 'stop', 'stop']);
  assert.deepEqual(h.saved, h.base);
});

test('unapproved drift, a disabled or paused timer, incomplete inventory and failed hold are read-only stops', () => {
  assert.throws(() => host().open(false), /drift/);
  for (const change of [
    h => { h.saved[fx].active = true; },
    h => { h.base[fx].enabled = 'disabled'; },
    h => { h.show[fx].ActiveState = 'inactive'; },
    h => { delete h.saved[units.at(-1)]; },
    h => { h.saved[fx].active = 0; },
    h => { h.hold = () => { throw Error('cannot create exclusive hold'); }; }
  ]) {
    const h = host(); change(h);
    assert.throws(() => h.open().pause(h.hold));
    assert.deepEqual(h.trace, []);
  }
});

test('pending job, missing Job, failed service, no boot history, lost or near trigger prevent pause', () => {
  for (const change of [
    h => { h.show[svc].Job = '34'; },
    h => { delete h.show[svc].Job; },
    h => { h.show[svc].Result = 'exit-code'; },
    h => { h.show[svc].ExecMainStartTimestampMonotonic = '0'; },
    h => { h.show[svc].ActiveState = 'activating'; },
    h => { h.show[fx].SubState = 'elapsed'; },
    h => { h.show[fx].NextElapseUSecMonotonic = 'infinity'; },
    h => { h.show[fx].NextElapseUSecMonotonic = (Number(process.hrtime.bigint()/1000000000n)+60)+'s'; }
  ]) {
    const h = host(); change(h);
    assert.throws(() => h.open().pause(h.hold));
    assert.deepEqual(h.trace, []);
  }
});

test('writer restarted or queued while stopped must not be resumed', () => {
  for (const change of [
    h => { h.show[svc].Job = '11'; },
    h => { h.show[svc].ExecMainStartTimestampMonotonic = '14'; },
    h => { h.saved[fx].active = false; }
  ]) {
    const h = host(), w = h.open();
    w.pause(h.hold); change(h);
    assert.throws(() => w.restore());
    assert.ok(!h.trace.includes('start'));
  }
});

test('active/elapsed after restoration fails even when all ten timers are enabled', () => {
  const h = host(), w = h.open();
  w.pause(h.hold);
  h.show[fx].SubState = 'elapsed';
  assert.throws(() => w.restore(), /trigger/);
  w.stop();
  assert.equal(h.trace.at(-1), 'stop');
});

test('service artifacts remain readable under umask 077, private state stays 0600', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schedule-mode-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const f = path.join(dir, 'artifact');
  const old = process.umask(0o077);
  try {
    for (const mode of [0o640, 0o644, 0o600]) {
      atomic(f, 'fixture', mode);
      assert.equal(fs.statSync(f).mode & 0o777, mode);
    }
  } finally { process.umask(old); }
});

const collector = 'geosub-collector-jobs.timer';
const nextIn = seconds => (Number(process.hrtime.bigint() / 1000000000n) + seconds) + 's';

test('a 230s earlier draw can consume a reported 210s window: reject before snapshot and stop', () => {
  const h = host();
  const timer = h.show[collector];
  timer.RandomizedDelayUSec = '5min';
  for (const left of [210, 230, 480]) {
    timer.NextElapseUSecMonotonic = nextIn(left);
    assert.throws(() => h.open().pause(h.hold), /trigger/);
    assert.deepEqual(h.trace, []);
  }
});

test('elapsed time consumes the conservative deadline before any start command', t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const h = host(), timer = h.show[collector];
  timer.RandomizedDelayUSec = '5min';
  timer.NextElapseUSecMonotonic = nextIn(500);
  const w = h.open();
  w.pause(h.hold);
  now = 140000; // 500 - 300 - 140 <= 60, while the old NEXT still has 360s
  assert.throws(() => w.restore(), /deadline/);
  assert.deepEqual(h.trace, ['hold', 'snapshot', 'stop']);
});

test('the new NEXT after a 230s advance shortens the gate budget exactly once', () => {
  const h = host(), timer = h.show[collector];
  timer.RandomizedDelayUSec = '5min';
  timer.NextElapseUSecMonotonic = nextIn(766);
  const w = h.open();
  w.pause(h.hold);
  timer.NextElapseUSecMonotonic = nextIn(536);
  w.restore();
  w.verify(false);
  const left = w.gateBudget();
  assert.ok(left > 187000 && left <= 191000, String(left)); // 536 - 300 - 45
});

test('calendar writers and unreadable systemd delay bounds fail closed', () => {
  const calendar = 'geosub-price-pipeline.timer';
  for (const max of ['20min', '19min 59s 999ms', 'infinity', '', '-1s', 'bad', undefined]) {
    const h = host(), timer = h.show[calendar];
    timer.NextElapseUSecMonotonic = '0';
    timer.NextElapseUSecRealtime = new Date(Date.now() + 1300000).toISOString()
      .replace('T', ' ').replace(/\.\d+Z$/, ' UTC').replace(/^/, 'Mon ');
    if (max === undefined) delete timer.RandomizedDelayUSec;
    else timer.RandomizedDelayUSec = max;
    assert.throws(() => h.open().pause(h.hold));
    assert.deepEqual(h.trace, []);
  }
});

test('a changed maximum or a missing bound while paused prevents start', () => {
  for (const max of ['0', '10min', undefined]) {
    const h = host(), timer = h.show[collector];
    timer.RandomizedDelayUSec = '5min';
    const w = h.open();
    w.pause(h.hold);
    if (max === undefined) delete timer.RandomizedDelayUSec;
    else timer.RandomizedDelayUSec = max;
    assert.throws(() => w.restore(), max === undefined ? /unknown systemd state/ : /changed RandomizedDelayUSec/);
    assert.deepEqual(h.trace, ['hold', 'snapshot', 'stop']);
  }
});

test('a later redraw cannot extend the original conservative gate budget', () => {
  const h = host(), timer = h.show[collector];
  timer.RandomizedDelayUSec = '5min';
  timer.NextElapseUSecMonotonic = nextIn(500);
  const w = h.open();
  w.pause(h.hold);
  timer.NextElapseUSecMonotonic = nextIn(730);
  w.restore();
  assert.ok(w.gateBudget() <= 155000);
});

test('prepared activation refuses the observed short window and rechecks before pause without side effects', () => {
  for (const redraw of [false,true]) {
    const h = host(), w = h.open();
    const t = h.show['geosub-collector-jobs.timer'];
    t.RandomizedDelayUSec = '5min';
    if (redraw) w.precheck();
    t.NextElapseUSecMonotonic = (Number(process.hrtime.bigint()) / 1e9 + 217.5).toFixed(3) + 's';
    assert.throws(()=>redraw ? w.pause(h.hold) : w.precheck(),
      e=>e.code==='WINDOW_SHORT' && e.message.includes('earliestSeconds=-83'));
    assert.deepEqual(h.trace,[]);
  }
});
