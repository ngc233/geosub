import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { acquireCollectorBatchLock } from './collector-batch-lock.mjs';
import { verifyProxyRoute } from './rolling-proxy-route.mjs';
import { createProxyDrain } from './rolling-proxy-drain.mjs';
import { executeMigrationPlan } from './component-release-lib.mjs';
import { atomic, route, timers, optionalGrowthTimers, writeTimers, scheduleWindow } from './rolling-release-lib.mjs';
import { finalizeExistingCandidate } from './rolling-finalize-lib.mjs';
import { preparedArgs } from './rolling-prepared.mjs';

const cli = fs.readFileSync(new URL('./rolling-release.mjs', import.meta.url), 'utf8');
const lockModule = new URL('./collector-batch-lock.mjs', import.meta.url).href;
function fixture(t) {
  assert.equal(process.platform, 'linux', 'Execute the controller suite in Linux (CI, installer or local Linux container)');
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'geosub-batch-lock-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'collector.lock');
  fs.writeFileSync(file, 'synthetic lock contents\n', { mode: 0o600 });
  return { dir, file };
}
function available(file) {
  const result = spawnSync('flock', ['-n', file, '/bin/true'], { timeout: 2000 });
  assert.equal(result.error, undefined);
  assert.ok([0, 1].includes(result.status), String(result.stderr));
  return result.status === 0;
}
async function child(t, code, args = []) {
  const proc = spawn(process.execPath, ['--input-type=module', '-e', code, ...args], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  proc.stderr.on('data', chunk => { stderr += chunk; });
  const finished = once(proc, 'exit');
  const timer = setTimeout(() => proc.kill('SIGKILL'), 8000);
  t.after(() => { clearTimeout(timer); proc.kill('SIGKILL'); });
  await once(proc.stdout, 'data');
  assert.equal(stderr, '');
  return { proc, finished };
}

// Extract the unchanged real shell gate. Only its database boundary is stubbed
// with a synthetic count; SQL, comparison, failure accounting and pipefail run.
function exactLocalGate(count) {
  const source = fs.readFileSync(new URL('./post-deploy-check.sh', import.meta.url), 'utf8');
  const start = source.indexOf('  unrefreshed_exact_local_prices="$(');
  const end = source.indexOf('\n  fi', start) + '\n  fi'.length;
  assert.ok(start > 0 && end > start);
  const script = `set -euo pipefail
MIN_PUBLISHED_SUBSCRIPTION_USD=0.25
failures=0
psql_scalar() { printf '%s' "$1" > /dev/null; printf '%s' "$SYNTHETIC_COUNT"; }
pass() { printf 'OK %s\\n' "$1"; }
fail() { failures=$((failures + 1)); printf 'FAIL %s\\n' "$1"; }
${source.slice(start, end)}
(( failures == 0 ))
`;
  return spawnSync('/bin/bash', ['-c', script], {
    env: { ...process.env, SYNTHETIC_COUNT: String(count) }, encoding: 'utf8', timeout: 2000,
  });
}

test('real Linux admission waits for the batch review, not merely the observation write', async t => {
  const { dir, file } = fixture(t), phase = path.join(dir, 'phase');
  const { finished } = await child(t, `
    import fs from 'node:fs';
    import { acquireCollectorBatchLock } from ${JSON.stringify(lockModule)};
    const held = acquireCollectorBatchLock({lockFile:process.argv[1]});
    fs.writeFileSync(process.argv[2], '3');
    process.stdout.write('observed');
    const timer = setInterval(() => {
      if (!fs.existsSync(process.argv[2] + '.review')) return;
      clearInterval(timer);
      setTimeout(() => { fs.writeFileSync(process.argv[2], '0'); held.release(); }, 100);
    }, 10);
  `, [file, phase]);
  // Reproduce the old race before fixing admission: three same-price rows fail.
  assert.equal(exactLocalGate(fs.readFileSync(phase, 'utf8')).status, 1);
  fs.writeFileSync(phase + '.review', 'complete this synthetic batch');
  const lock = acquireCollectorBatchLock({ lockFile: file, timeoutSeconds: 2 });
  try {
    assert.equal(fs.readFileSync(phase, 'utf8'), '0');
    assert.equal(exactLocalGate('0').status, 0);
    assert.equal(available(file), false, 'next collector cannot enter during verification');
  } finally { lock.release(); }
  assert.deepEqual(await finished, [0, null]);
  assert.equal(available(file), true);
});

test('same-price gate still fails on 1 or 3 blockers after batch completion; malformed counts fail closed', t => {
  const { file } = fixture(t);
  for (const count of [1, 3, '', 'not-a-count']) {
    const lock = acquireCollectorBatchLock({ lockFile: file });
    try {
      const gate = exactLocalGate(count);
      assert.equal(gate.status, 1, gate.stdout);
      assert.match(gate.stdout, /FAIL published App Store prices have newer exact-local observations/);
      assert.equal(available(file), false);
    } finally { lock.release(); }
    assert.equal(available(file), true);
  }
});

test('bounded wait fails without stopping the current batch or leaking a lock', async t => {
  const { file } = fixture(t);
  const { proc, finished } = await child(t, `
    import { acquireCollectorBatchLock } from ${JSON.stringify(lockModule)};
    const held=acquireCollectorBatchLock({lockFile:process.argv[1]});
    process.stdout.write('ready');
    process.stdin.resume(); process.stdin.on('end',()=>held.release());
  `, [file]);
  const started = performance.now();
  assert.throws(() => acquireCollectorBatchLock({ lockFile: file, timeoutSeconds: 0.1 }), /did not finish/);
  assert.ok(performance.now() - started < 3000);
  assert.equal(proc.exitCode, null, 'batch was not killed');
  proc.stdin.end();
  assert.deepEqual(await finished, [0, null]);
  assert.equal(available(file), true);
});

test('lock is existing-file only, unchanged, regular and no-follow; timeout cannot exceed 120s', t => {
  const { dir, file } = fixture(t), original = fs.statSync(file);
  for (const timeoutSeconds of [0, -1, 121, Infinity, NaN, '120']) {
    assert.throws(() => acquireCollectorBatchLock({ lockFile: file, timeoutSeconds }), /timeout/);
  }
  const missing = path.join(dir, 'missing');
  assert.throws(() => acquireCollectorBatchLock({ lockFile: missing }), /ENOENT/);
  assert.equal(fs.existsSync(missing), false);
  fs.symlinkSync(file, path.join(dir, 'symlink'));
  assert.throws(() => acquireCollectorBatchLock({ lockFile: path.join(dir, 'symlink') }));
  assert.throws(() => acquireCollectorBatchLock({ lockFile: dir }), /not a regular file/);
  assert.equal(spawnSync('mkfifo', [path.join(dir, 'fifo')]).status, 0);
  assert.throws(() => acquireCollectorBatchLock({ lockFile: path.join(dir, 'fifo') }), /not a regular file/);
  const lock = acquireCollectorBatchLock({ lockFile: file });
  assert.equal(fs.readFileSync(file, 'utf8'), 'synthetic lock contents\n');
  const after = fs.statSync(file);
  for (const key of ['mode', 'uid', 'gid', 'ino', 'mtimeMs']) assert.equal(after[key], original[key]);
  lock.release(); lock.release();
  assert.throws(() => lock.assertHeld(), /no longer held/);
});

test('missing flock and non-timeout flock failures are not treated as a completed batch', t => {
  const { dir, file } = fixture(t);
  const program = `import {acquireCollectorBatchLock} from ${JSON.stringify(lockModule)}; acquireCollectorBatchLock({lockFile:process.argv[1]});`;
  for (const mode of ['missing', 'exit-2']) {
    if (mode === 'exit-2') fs.writeFileSync(path.join(dir, 'flock'), '#!/bin/sh\nexit 2\n', { mode: 0o755 });
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', program, file], {
      env: { ...process.env, PATH: dir }, encoding: 'utf8', timeout: 2000,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /could not be acquired/);
    assert.equal(available(file), true);
  }
});

test('lock replacement is detected before the release can record success', t => {
  const { file } = fixture(t), lock = acquireCollectorBatchLock({ lockFile: file });
  try {
    fs.renameSync(file, `${file}.old`);
    fs.writeFileSync(file, 'different inode');
    assert.throws(() => lock.assertHeld(), /replaced/);
    assert.equal(available(`${file}.old`), false);
  } finally { lock.release(); }
  assert.equal(available(`${file}.old`), true);
});

test('controller SIGKILL releases admission without an orphan lock-holder process', async t => {
  const { file } = fixture(t);
  const { proc, finished } = await child(t, `
    import { acquireCollectorBatchLock } from ${JSON.stringify(lockModule)};
    acquireCollectorBatchLock({lockFile:process.argv[1]});
    process.stdout.write('ready'); setInterval(()=>{},1000);
  `, [file]);
  assert.equal(available(file), false);
  proc.kill('SIGKILL');
  assert.deepEqual(await finished, [null, 'SIGKILL']);
  assert.equal(available(file), true);
});

// Run the actual top-level controller, batch admission and proxy switch.
// Use real flock, route files and the shell gate above. Systemd, builds,
// nginx and the HTTP/DB price guard are doubles. No production commands run.
const inactiveUnit = 'LoadState=loaded\nJob=\nActiveState=inactive\nMainPID=0\nExecMainStatus=0';
const terminatedUnit = inactiveUnit.replace('inactive', 'failed').replace('Status=0', 'Status=143');

async function releaseFlow(t, {
  stopStates, failedAttempt, preparedSpare,
  failAt, recoveryFails = false, independent = true, migration = false,
  stuckAt, lostMasterAt, previousPort, failAfterSignal, cleanupDrift,
  operation = 'upgrade', stalePort, replaceLockOnPort, expireLeaseOnPort, ignoreReloadOnPort,
} = {}) {
  const { dir, file } = fixture(t), events = [];
  const previous = { id: 'old', unit: 'old.service', dir: '/retained', app: '/retained/app', port: 3001, commit: 'a'.repeat(40), version: 'old' };
  const target = failedAttempt?.target ?? { id: 'new', unit: 'new.service', dir: '/candidate', app: '/candidate/app', port: 3002, commit: 'b'.repeat(40), version: 'new' };
  const prior = failedAttempt ?? { id: '20261110T110000Z-001', operation: 'upgrade', status: 'succeeded', target, previous, migration: { required: false } };
  if (operation === 'finalize' && !failedAttempt) Object.assign(prior, { status: 'failed', detail: 'post-deploy-check.sh; recovery=incomplete' });
  const current = operation === 'rollback' ? { active: target, previous } : { active: previous };
  if (previousPort) current.previous = { id: 'prior', unit: 'prior.service', port: previousPort };
  const spare = preparedSpare && { LoadState: 'loaded', Job: '', UnitFileState: 'enabled',
    ActiveState: 'failed', MainPID: '0', ExecMainStatus: '143', ...preparedSpare };
  const phase = spare ? ['--activate-prepared', '20261230T102800Z-339'] : [];
  const serving = operation === 'finalize' ? target : current.active;
  const runtime = { port: serving.port, live: serving.dir, tasks: serving.port, recorded: current.active.port };
  const switches = [], disabled = [];
  const assets = '/assets', routeFile = path.join(dir, 'route.conf');
  const readRoute = () => fs.readFileSync(routeFile, 'utf8');
  fs.writeFileSync(routeFile, route(serving.port, assets));
  let busy, leaseExpired = false;
  if (failAt === 'timeout') busy = acquireCollectorBatchLock({ lockFile: file });
  const boundary = (name, needsAdmission = false) => {
    events.push(name);
    if (needsAdmission && independent) assert.equal(available(file), false, `${name} must hold batch admission`);
    if ((name === failAt && name !== 'gate') || (recoveryFails && name === 'recovery')) throw Error(`fixture failure: ${name}`);
  };
  let elapsed = 0;
  const holdFile = path.join(dir, 'schedule-hold.json');
  const inventory = [...timers, ...optionalGrowthTimers];
  const normal = Object.fromEntries(inventory.map(t => [t, { active: true, enabled: 'enabled' }]));
  let stopped = false, held = failAt === 'unresolved-hold';
  const context = {
    holdFile, schedule: undefined, scheduleWindow, activeTimers: () => inventory,
    verifyWriterFiles: () => boundary('check-writers'),
    pauseWriters() {
      stopped = held = true;
      context.attempt.schedule = { previous: normal, normal, drift: [] };
      context.attempt.timers = Object.fromEntries(writeTimers.map(t => [t, normal[t]]));
      boundary('freeze-writers');
      context.schedule = {
        gateBudget: () => 15000,
        stop() { stopped = true; boundary('hold-writers'); },
        restore() { stopped = false; boundary('restore-timers'); }
      };
    },
    verifyWriters(expected) {
      if (context.schedule) {
        assert.equal(stopped, expected);
        assert.equal(held, true);
      }
    },
    drain: undefined,
    verifyProxyRoute: async (cfg, text) => {
      if (failAt === 'route-hidden') throw Error('Proxy route visibility timed out');
      await verifyProxyRoute(cfg, text);
    },
    readProxyWorkers: () => {
      const n = switches.length;
      return {
        master: lostMasterAt === n ? 'changed' : 'master',
        workers: stuckAt === n ? ['w' + (n - 1), 'w' + n] : ['w' + n],
        retiring: stuckAt === n ? ['w' + (n - 1)] : []
      };
    },
    createProxyDrain: options => createProxyDrain({
      ...options, now: () => elapsed, sleep: async ms => { elapsed += ms; }, timeoutMs: 1200
    }),
    operation, args: operation === 'upgrade' ? ['--commit', target.commit, ...phase] : ['--attempt', prior.id, '--confirm', prior.id, ...(operation === 'finalize' ? ['--commit', target.commit] : [])],
    preparedArgs, configFile: '/config', verifyController() {}, readPrepared: () => target,
    writerWindow: () => ({ precheck: () => boundary('precheck') }),
    consumePrepared: () => boundary('consume'),
    assertIdlePort: async port => { assert.equal(port, target.port); boundary('idle-port'); },
    root: dir, repo: '/test/repo', here: '/test/controller', stateFile: 'state', live: '/live', config: { routeFile, origin: 'http://127.0.0.1' },
    assets, env: {}, envFile: '/env', path, process: { exitCode: 0 }, console: { log() {}, error(message) { events.push(`error:${message}`); } },
    structuredClone, timers: [], state: undefined, attempt: undefined, old: undefined, beforeState: undefined,
    switched: false, paused: false, lock: false, collectorAdmission: undefined,
    fs: {
      existsSync(p) {
        if (p === holdFile) return held;
        if (spare && p.endsWith('/' + target.unit)) return events.includes('candidate-start');
        return p.endsWith('collector-state.json') || p.endsWith('collector.env') ? independent : true;
      },
      unlinkSync(p) { assert.equal(p, holdFile); held = false; boundary('release-hold'); },
      statfsSync: () => ({ bavail: 4 * 1024 ** 3, bsize: 1 }),
      mkdirSync() {}, rmdirSync: () => boundary('release-operation-lock'),
      readFileSync: (p, ...args) => p === routeFile ? fs.readFileSync(routeFile, ...args) : p.endsWith('VERSION') ? 'new' : 'build',
      realpathSync: () => target.dir, readdirSync: () => [prior.id, 'geosub_app_fixture.dump'],
    },
    checkedConfig: () => { context.lock = true; }, parseUpgradeCommit: () => target.commit, verifyUpgradeCommit: (a,b) => { assert.equal(a,b); return a; },
    safePath() {}, checkMigrationChanges() {}, migrationPlan: () => ({ required: migration, files: [], reason: migration ? 'fixture' : 'database-inputs-unchanged' }),
    executeMigrationPlan, finalizeExistingCandidate,
    json: p => p.endsWith('rolling.json') ? prior : p === 'state' ? current : p.endsWith('timers.json') ? normal : {},
    route, atomic, webRuntime: () => ({}),
    read: (bin, args) => {
      if (args.includes('rev-parse')) return target.commit;
      if (bin === 'systemctl') {
        if (spare && args[1] === 'prior.service') {
          assert.deepEqual([...args].slice(0, 3), ['show', 'prior.service', '--all']);
          boundary('inspect-spare');
          return args[3].split('=')[1].split(',').map(k => k + '=' + spare[k]).join('\n');
        }
        const offTraffic = runtime.port === previous.port ? target : previous;
        assert.deepEqual([...args], ['show', offTraffic.unit, '--all', '--property=LoadState,Job,ActiveState,MainPID,ExecMainStatus']);
        boundary('inspect-' + offTraffic.id, true);
        return stopStates ? stopStates.shift() : inactiveUnit;
      }
      if (bin === 'env' && args.includes('systemctl')) {
        const paused = failAt === 'paused' || (failAt === 'paused-after-gate' && events.includes('gate'));
        const state = paused && args.includes(writeTimers[0]) ? 'inactive' : 'active';
        return `LoadState=loaded\nJob=\nActiveState=${state}\nSubState=waiting`;
      }
      return '';
    },
    run: (bin, args) => {
      if (bin === 'systemctl') {
        if (args.includes('disable')) disabled.push(args.at(-1));
        boundary(args.join(' '));
        if (spare && args.at(-1) === 'prior.service') {
          if (args[0] === 'reset-failed') spare.ActiveState = 'inactive';
          if (args[0] === 'disable') spare.UnitFileState = 'disabled';
        }
      }
      if (args[0]?.endsWith('post-deploy-check.sh')) {
        boundary('gate', true);
        if (failAt === 'gate-timeout') throw Error('spawnSync bash ETIMEDOUT');
        if (failAt === 'hold-after-gate') held = true;
        const gate = exactLocalGate(failAt === 'gate' ? 3 : 0);
        if (gate.status !== 0) throw Error(`post-deploy-check.sh: ${gate.stdout.trim()}`);
      }
    },
    user() {}, script: (release, name) => boundary(name),
    save() {}, enabled: () => 'enabled', serviceActive: () => true, envWrapper: () => '/env', envFor: () => ({}),
    retainAssets: () => [], validateTaskUnits() {}, identity() {}, health: async () => {},
    contentGate: (release, args) => {
      if (args[0] === 'verify-origin') {
        assert.deepEqual([...args], ['verify-origin', `http://127.0.0.1:${release.port}`, '--production']);
        boundary(`origin:${release.port}`, true);
      }
    },
    pauseTimers: async () => { context.paused = true; boundary('pause'); },
    restoreTimers: () => { context.paused = false; boundary('restore-timers'); },
    installWeb: () => boundary('candidate-start', true),
    proxyPort: async () => runtime.port,
    guardPriceSwitch: async ({ from, to, retained, checkRoute, stop, start, verify, switchTraffic, afterSwitch }) => {
      if (await checkRoute() !== from.port) throw Error('Cannot confirm current traffic slot');
      assert.notEqual(from.port, to.port);
      assert.equal(retained, operation === 'rollback' || switches.length > 0);
      if (retained) await stop();
      await start();
      await verify();
      boundary(`prices:${to.port}`, true);
      if (to.port === stalePort) throw Error('price mismatch');
      const verifyLease = async () => {
        events.push(`lease:${to.port}`);
        if (leaseExpired) throw Error('Database lease expired');
      };
      let confirmed = false;
      const confirmTarget = async () => {
        events.push(`confirm:${to.port}`);
        if (await checkRoute() !== to.port) throw Error('Price switch not confirmed by proxy');
        confirmed = true;
      };
      await switchTraffic({ slot: to.port, prices: 276 }, verifyLease, confirmTarget);
      if (!confirmed) throw Error('Missing proxy confirmation');
      await afterSwitch();
      boundary('drained:' + to.port, true);
    },
    proxy: args => {
      const action = args.join(' ');
      boundary(action, true);
      if (action === '-t') return;
      if (action === '-T') {
        if (expireLeaseOnPort && readRoute() === route(expireLeaseOnPort, assets)) {
          leaseExpired = true;
          events.push('lease-expired');
        }
        if (replaceLockOnPort && readRoute() === route(replaceLockOnPort, assets)) {
          fs.renameSync(file, file + '.held');
          fs.writeFileSync(file, 'unlocked replacement');
          events.push('lock-replaced');
        }
        return failAt === 'stale-mount' ? 'wrong route' : readRoute();
      }
      assert.equal(action, '-s reload');
      const port = [3001, 3002].find(port => readRoute() === route(port, assets));
      assert.ok(port, 'expected a known release route');
      boundary(port === previous.port ? 'recovery' : 'switch', true);
      if (port === ignoreReloadOnPort) {
        events.push('reload-ignored');
        return;
      }
      switches.push(port);
      runtime.port = port;
      events.push(`route:${port}`);
      if (failAfterSignal === switches.length) throw Error('signal result lost');
    },
    proxyHealth: async () => {},
    point: dir => { runtime.live = dir; },
    taskUnits: release => { runtime.tasks = release.port; },
    rollbackFence: () => boundary('rollback-fence'),
    record: release => {
      boundary(release === previous && operation !== 'rollback' ? 'record-old' : 'record', true);
      runtime.recorded = release.port;
      if (cleanupDrift && switches.length === 2) runtime.port = 3002;
    },
    evidence: (step, status = 'running', detail = '') => {
      events.push(step);
      Object.assign(context.attempt, { step, status, detail });
    },
    ok: () => true,
    acquireCollectorBatchLock: () => {
      boundary('acquire');
      const held = acquireCollectorBatchLock({ lockFile: file, timeoutSeconds: 0.1 });
      return { assertHeld: held.assertHeld, release: () => { boundary('unlock'); held.release(); } };
    },
  };
  const admission = cli.slice(cli.indexOf('function waitForCollectorBatch() {'), cli.indexOf('function point(dir) {'));
  const switchProxy = cli.slice(cli.lastIndexOf('\n', cli.indexOf('function proxySwitch(')) + 1, cli.indexOf('const activeTimers ='));
  const main = cli.slice(cli.indexOf("try {\n  const expectedUpgradeCommit"));
  assert.ok(admission.startsWith('function') && /^(async )?function proxySwitch\(/.test(switchProxy) && main.startsWith('try {'));
  try { await runInNewContext(`${admission}\n${switchProxy}\n(async()=>{${main}})()`, context); }
  finally { busy?.release(); }
  assert.equal(available(file), true, 'all terminal paths release admission');
  if (replaceLockOnPort) {
    assert.ok(fs.existsSync(file + '.held'), 'fixture must replace the held lock');
    assert.equal(available(file + '.held'), true, 'original inode is unlocked as well');
  }
  if (events.includes('freeze-writers')) {
    assert.equal(held, context.process.exitCode !== 0);
    assert.equal(stopped, held);
    if (held) {
      assert.equal(context.attempt.manualHold, true);
      assert.match(context.attempt.detail, /recovery=incomplete$/);
      assert.ok(!events.slice(events.indexOf('hold-writers')).includes('restore-timers'));
    }
  }
  return { events, exitCode: context.process.exitCode, runtime, switches, disabled, attempt: context.attempt, routeText: readRoute() };
}

test('actual upgrade holds admission before starting candidate through gates and success record', async t => {
  const { events, exitCode } = await releaseFlow(t);
  assert.equal(exitCode, 0, events.join('\n'));
  for (const [a,b] of [['build','acquire'],['migration_skipped','acquire'],['acquire','candidate-start'],['candidate-start','switch'],['switch','gate'],['gate','record'],['record','unlock'],['unlock','release-operation-lock']]) {
    assert.ok(events.indexOf(a) >= 0 && events.indexOf(a) < events.indexOf(b), `${a} before ${b}: ${events}`);
  }
  assert.ok(!events.includes('pause')); // no migration pause
  assert.ok(events.indexOf('freeze-writers') > events.indexOf('build'));
  assert.ok(events.indexOf('freeze-writers') < events.indexOf('acquire'));
  assert.ok(events.indexOf('release-hold') > events.indexOf('record'));
});

test('prepared activation vacates a stopped enabled spare before freezing writers and taking admission', async t => {
  for (const failed of [true, false]) {
    const preparedSpare = failed ? {} : { ActiveState: 'inactive', ExecMainStatus: '0' };
    const { exitCode, events, switches, attempt } = await releaseFlow(t, { previousPort: 3002, preparedSpare });
    assert.equal(exitCode, 0, events.join('\n'));
    assert.ok(attempt.beforeBuildStop);
    assert.deepEqual(switches, [3002]);
    const expected = ['precheck', 'consume', 'inspect-spare', 'inspect-spare',
      ...(failed ? ['reset-failed prior.service', 'inspect-spare'] : []),
      'disable --now prior.service', 'inspect-spare', 'idle-port', 'freeze-writers', 'acquire', 'candidate-start', 'gate'];
    assert.deepEqual(events.filter(e => expected.includes(e) || e.endsWith(' prior.service')), expected);
  }
});

test('prepared activation rejects unsafe spares before changing their state or pausing writers', async t => {
  for (const preparedSpare of [
    { ExecMainStatus: '1' }, { MainPID: '41' }, { ActiveState: 'inactive', MainPID: '41' },
    { ActiveState: 'activating' }, { UnitFileState: 'masked' }, { Job: '42' }, { LoadState: 'not-found' },
  ]) {
    const { exitCode, events, switches, attempt } = await releaseFlow(t, { previousPort: 3002, preparedSpare });
    assert.equal(exitCode, 1);
    assert.ok(attempt.beforeBuildStop);
    assert.match(attempt.detail, /Unexpected retained slot state|Unknown or busy retained slot|Retained instance did not stop/);
    assert.deepEqual(switches, []);
    assert.ok(!events.some(e => /^(disable |reset-failed |freeze-writers|candidate-start|gate$)/.test(e)));
  }
});

test('prepared activation leaves disabled spares alone and still stops a running spare', async t => {
  for (const preparedSpare of [
    { UnitFileState: 'disabled', ActiveState: 'inactive', ExecMainStatus: '0' },
    { UnitFileState: 'disabled' },
    { ActiveState: 'active', MainPID: '41', ExecMainStatus: '0' },
  ]) {
    const { exitCode, events } = await releaseFlow(t, { previousPort: 3002, preparedSpare });
    assert.equal(exitCode, 0, events.join('\n'));
    assert.deepEqual(events.filter(e => e.endsWith(' prior.service')),
      preparedSpare.ActiveState === 'active' ? ['disable --now prior.service'] : []);
    assert.ok(events.includes('idle-port'));
  }
});

test('actual upgrade admission timeout prevents candidate start, traffic switch and gate', async t => {
  const { events, exitCode } = await releaseFlow(t, { failAt: 'timeout' });
  assert.equal(exitCode, 1);
  assert.ok(events.some(x => x.includes('did not finish')));
  for (const event of ['candidate-start','switch','gate','record']) assert.ok(!events.includes(event), event);
});

test('actual gate/record failures recover the old runtime under the same admission and then unlock', async t => {
  for (const failAt of ['gate', 'record']) {
    const { events, exitCode, attempt } = await releaseFlow(t, { failAt });
    assert.equal(exitCode, 1);
    assert.equal(attempt.failureStep, failAt === 'gate' ? 'post_deploy' : 'post_deploy_verified');
    for (const event of [failAt, 'recovery', 'record-old', 'unlock']) assert.ok(events.includes(event), events.join('\n'));
    assert.ok(events.indexOf('record-old') < events.indexOf('unlock'));
  }
});

test('migration pause/drain remains before admission, and legacy timer behavior remains intact', async t => {
  const migrated = await releaseFlow(t, { migration: true });
  assert.equal(migrated.exitCode, 0, migrated.events.join('\n'));
  for (const step of ['pause', 'backup', 'migrate']) assert.ok(migrated.events.indexOf(step) < migrated.events.indexOf('acquire'));
  const legacy = await releaseFlow(t, { independent: false });
  assert.equal(legacy.exitCode, 0, legacy.events.join('\n'));
  assert.ok(legacy.events.includes('pause'));
  assert.ok(!legacy.events.includes('acquire'));
});

test('legacy reverse switch still requires a verified recovery and restores its own timers', async t => {
  const x = await releaseFlow(t, { independent: false, failAt: 'gate' });
  assert.deepEqual(x.switches, [3002, 3001]);
  assert.match(x.attempt.detail, /recovery=verified$/);
  assert.ok(x.events.includes('restore-timers'));
  assert.ok(!x.events.includes('freeze-writers'));
});

test('actual retained rollback and finalize also hold admission through their complete checks', async t => {
  for (const operation of ['rollback', 'finalize']) {
    const { events, exitCode } = await releaseFlow(t, { operation });
    assert.equal(exitCode, 0, events.join('\n'));
    for (const [a,b] of [['acquire','gate'],['gate','record'],['record','unlock']]) assert.ok(events.indexOf(a) < events.indexOf(b), events.join('\n'));
  }
});

test('manual rollback and automatic recovery check prices on the retained origin before switching under admission', async t => {
  for (const options of [{ operation: 'rollback' }, { failAt: 'gate' }]) {
    const { events, switches, exitCode, runtime, attempt } = await releaseFlow(t, options);
    assert.equal(exitCode, options.failAt ? 1 : 0, events.join('\n'));
    assert.deepEqual(switches, options.failAt ? [3002, 3001] : [3001]);
    const order = ['acquire', 'rollback-fence', 'stop old.service', 'start old.service', 'origin:3001', 'prices:3001', 'route:3001', 'unlock'];
    assert.deepEqual(events.filter(name => order.includes(name)), order);
    assert.deepEqual(runtime, { port: 3001, live: '/retained', tasks: 3001, recorded: 3001 });
    assert.equal(attempt.priceCheck.slot, switches[0]);
    if (options.failAt) {
      assert.equal(attempt.recoveryPriceCheck.slot, 3001);
      assert.equal(attempt.routeRecovery, 'verified');
      assert.equal(attempt.manualHold, true);
      assert.match(attempt.detail, /recovery=incomplete$/);
    } else assert.equal(attempt.status, 'succeeded');
  }
});

test('only a stopped SIGTERM wrapper is reset and rechecked before cold restart', async t => {
  for (const options of [{ operation: 'rollback' }, { failAt: 'gate-timeout' }]) {
    const { events, switches, exitCode } = await releaseFlow(t, { ...options, stopStates: [terminatedUnit, inactiveUnit] });
    assert.equal(exitCode, options.failAt ? 1 : 0, events.join('\n'));
    assert.deepEqual(switches, options.failAt ? [3002, 3001] : [3001]);
    const order = ['stop old.service', 'inspect-old', 'reset-failed old.service', 'inspect-old',
      'start old.service', 'origin:3001', 'prices:3001', 'route:3001'];
    assert.deepEqual(events.filter(name => order.includes(name)), order);
  }
});

test('ambiguous or failed stops cannot start the retained unit or switch traffic', async t => {
  for (const state of [
    terminatedUnit.replace('PID=0', 'PID=42'), inactiveUnit.replace('PID=0', 'PID=42'),
    terminatedUnit.replace('143', '1'), terminatedUnit.replace('loaded', 'not-found'),
    terminatedUnit.replace('Job=', 'Job=1'), terminatedUnit.replace('failed', 'deactivating'),
    terminatedUnit.replace('MainPID=0\n', ''), terminatedUnit + '\nMainPID=0',
  ]) {
    const { exitCode, events, switches } = await releaseFlow(t, { operation: 'rollback', stopStates: [state] });
    assert.equal(exitCode, 1);
    assert.deepEqual(switches, []);
    assert.ok(events.includes('inspect-old'));
    assert.ok(!events.some(e => /^(reset-failed|start) /.test(e)));
  }
  for (const failAt of ['stop old.service', 'reset-failed old.service', undefined]) {
    const { exitCode, events, switches } = await releaseFlow(t, {
      operation: 'rollback', failAt, stopStates: [terminatedUnit, terminatedUnit],
    });
    assert.equal(exitCode, 1);
    assert.deepEqual(switches, []);
    assert.equal(events.includes('reset-failed old.service'), failAt !== 'stop old.service');
    assert.ok(!events.includes('start old.service'));
  }
});

test('scheduled timeout receipt needs resolved hold and restored timers through the entire read-only gate', async t => {
  const { attempt, switches } = await releaseFlow(t, { failAt: 'gate-timeout', stopStates: [terminatedUnit.replace('143', '1')] });
  assert.deepEqual(switches, [3002]);
  assert.equal(attempt.failureStep, 'post_deploy');
  assert.equal(attempt.step, 'recovery_prices');
  assert.equal(attempt.detail, 'spawnSync bash ETIMEDOUT; recovery=incomplete');
  const failedAttempt = JSON.parse(JSON.stringify(attempt));
  for (const failAt of ['unresolved-hold', 'paused', 'paused-after-gate', 'hold-after-gate', 'gate', undefined]) {
    const result = await releaseFlow(t, { operation: 'finalize', failedAttempt, failAt });
    assert.equal(result.exitCode, failAt ? 1 : 0, result.events.join('\n'));
    assert.equal(result.events.includes('gate'), !['unresolved-hold', 'paused'].includes(failAt));
    assert.equal(result.runtime.recorded, failAt ? 3001 : 3002);
    assert.deepEqual(result.switches, []);
    assert.ok(!result.events.some(e => /^(start |stop |reset-failed |restore-timers|release-hold|freeze-writers)/.test(e)));
    if (!failAt) assert.deepEqual(result.events.filter(e => ['check-writers', 'gate', 'record'].includes(e)),
      ['check-writers', 'gate', 'check-writers', 'record', 'record']);
  }
});

test('manual rollback rejects stale prices without moving traffic, task pointers or success state', async t => {
  const { events, switches, exitCode, runtime, attempt, disabled } = await releaseFlow(t, { operation: 'rollback', stalePort: 3001 });
  assert.equal(exitCode, 1, events.join('\n'));
  assert.ok(events.includes('prices:3001'));
  assert.deepEqual(switches, []);
  assert.deepEqual(disabled, []);
  assert.deepEqual(runtime, { port: 3002, live: '/candidate', tasks: 3002, recorded: 3002 });
  assert.equal(attempt.status, 'failed');
  assert.equal(attempt.priceCheck, undefined);
  assert.ok(!events.includes('record') && !events.includes('gate'));
});

test('automatic recovery rejects a stale retained slot and keeps the serving candidate available', async t => {
  const { events, switches, exitCode, runtime, attempt, disabled } = await releaseFlow(t, { failAt: 'gate', stalePort: 3001 });
  assert.equal(exitCode, 1, events.join('\n'));
  assert.ok(events.includes('prices:3001'));
  assert.deepEqual(switches, [3002]);
  assert.deepEqual(disabled, []);
  assert.deepEqual(runtime, { port: 3002, live: attempt.target.dir, tasks: 3002, recorded: 3001 });
  assert.equal(attempt.status, 'failed');
  assert.equal(attempt.recoveryPriceCheck, undefined);
  assert.equal(attempt.recoveryFailure, 'recovery_prices');
  assert.ok(events.includes('restore-timers'));
  assert.match(attempt.detail, /recovery=incomplete$/);
  assert.ok(!events.includes('record-old') && !events.includes('record'));
});

test('a rejected candidate price check cannot start a rollback or reload the proxy', async t => {
  const { events, switches, exitCode, runtime, attempt } = await releaseFlow(t, { stalePort: 3002 });
  assert.equal(exitCode, 1, events.join('\n'));
  assert.ok(events.includes('prices:3002'));
  assert.ok(!events.includes('rollback-fence'));
  assert.deepEqual(switches, []);
  assert.deepEqual(runtime, { port: 3001, live: '/retained', tasks: 3001, recorded: 3001 });
  assert.equal(attempt.status, 'failed');
});

test('invalid proxy configuration restores the prior file without initiating recovery against the still-serving slot', async t => {
  for (const operation of ['rollback', 'upgrade']) {
    const active = operation === 'rollback' ? 3002 : 3001;
    for (const failAt of ['-t', '-T', 'stale-mount']) {
      const { events, exitCode, runtime, routeText, attempt } = await releaseFlow(t, { operation, failAt });
      assert.equal(exitCode, 1, events.join('\n'));
      assert.equal(attempt.status, 'failed');
      const commands = events.filter(e => e.startsWith('-'));
      assert.deepEqual(commands, failAt === '-t' ? ['-t'] : ['-t', '-T']);
      assert.equal(events.filter(e => e === 'rollback-fence').length, operation === 'rollback' ? 1 : 0);
      assert.ok(!events.includes(`prices:${active}`));
      assert.equal(runtime.port, active);
      assert.equal(routeText, route(active, '/assets'));
    }
  }
});

test('reload failure restores the prior route and leaves both processes available when traffic is unconfirmed', async t => {
  for (const operation of ['rollback', 'upgrade']) {
    const active = operation === 'rollback' ? 3002 : 3001;
    const { events, switches, exitCode, runtime, routeText, attempt, disabled } =
      await releaseFlow(t, { operation, failAt: '-s reload' });
    assert.equal(exitCode, 1, events.join('\n'));
    assert.deepEqual(switches, []);
    assert.equal(runtime.port, active);
    assert.equal(routeText, route(active, '/assets'));
    assert.deepEqual(disabled, []);
    const reload = events.indexOf('-s reload');
    assert.ok(reload >= 0 && !events.slice(reload).some(e => e.startsWith('stop ')));
    assert.ok(events.some(e => e.includes('Cannot confirm current traffic slot')));
    assert.equal(attempt.status, 'failed');
    assert.match(attempt.detail, /recovery=incomplete$/);
  }
});

// Exercise both primary directions and the reverse switch following a failed post-deploy gate.
const switchScenarios = [
  { operation: 'upgrade', active: 3001, destination: 3002 },
  { operation: 'rollback', active: 3002, destination: 3001 },
  { operation: 'upgrade', failAt: 'gate', active: 3002, destination: 3001 },
  { operation: 'rollback', failAt: 'gate', active: 3001, destination: 3002 },
];

for (const fault of ['ignoreReloadOnPort', 'expireLeaseOnPort']) {
  const ignored = fault === 'ignoreReloadOnPort';
  test(ignored
    ? 'successful reload without a traffic change restores the route and keeps the serving process'
    : 'loss of the database lease during proxy validation prevents reload and restores the route', async t => {
    for (const { operation, failAt, active, destination } of switchScenarios) {
      const { events, switches, exitCode, runtime, routeText, attempt, disabled } =
        await releaseFlow(t, { operation, failAt, [fault]: destination });
      const trace = events.join('\n');
      const at = events.lastIndexOf('-T');
      assert.ok(at >= 0, trace);
      const after = events.slice(at);
      assert.equal(exitCode, 1, trace);
      assert.equal(attempt.status, 'failed', trace);
      assert.deepEqual(switches, failAt ? [active] : [], trace);
      assert.equal(routeText, route(active, '/assets'), trace);
      assert.deepEqual(runtime, {
        port: active, tasks: active, recorded: operation === 'rollback' ? 3002 : 3001,
        live: failAt ? attempt.target.dir : operation === 'rollback' ? '/candidate' : '/retained',
      }, trace);
      const servingUnit = active === 3002 ? 'new.service' : 'old.service';
      assert.ok(!disabled.includes(servingUnit) && !after.includes(`stop ${servingUnit}`), trace);
      assert.ok(!after.includes('record') && !after.includes('record-old'), trace);
      if (ignored) {
        const sequence = ['-T', `lease:${destination}`, '-s reload', 'reload-ignored', `confirm:${destination}`];
        assert.deepEqual(after.filter(e => sequence.includes(e)), sequence, trace);
        assert.match(trace, /Price switch not confirmed by proxy/);
        assert.deepEqual(disabled, [], trace);
      } else {
        assert.deepEqual(after.slice(0, 3), ['-T', 'lease-expired', `lease:${destination}`], trace);
        assert.match(trace, /Database lease expired/);
        assert.ok(!after.includes('-s reload'), trace);
      }
      if (ignored || failAt) assert.match(attempt.detail, /recovery=incomplete$/);
    }
  });
}

test('both rollback paths recheck batch admission after proxy validation and before reload', async t => {
  for (const options of [{ operation: 'rollback' }, { failAt: 'gate' }]) {
    const { events, switches, exitCode, routeText, runtime, attempt } =
      await releaseFlow(t, { ...options, replaceLockOnPort: 3001 });
    assert.equal(exitCode, 1, events.join('\n'));
    assert.equal(attempt.status, 'failed');
    assert.deepEqual(switches, options.failAt ? [3002] : []);
    assert.equal(runtime.port, 3002);
    assert.equal(routeText, route(3002, '/assets'));
    assert.ok(events.some(e => e.includes('lock file was replaced')), events.join('\n'));
    assert.ok(!events.slice(events.indexOf('lock-replaced')).includes('-s reload'));
    if (options.failAt) assert.match(attempt.detail, /recovery=incomplete$/);
  }
});

test('failed manual rollback cannot automatically return traffic to an unchecked newer slot', async t => {
  const options = { operation: 'rollback', failAt: 'gate', stalePort: 3002 };
  const { events, switches, exitCode, runtime, attempt, disabled } = await releaseFlow(t, options);
  assert.equal(exitCode, 1, events.join('\n'));
  assert.deepEqual(events.filter(e => e.startsWith('prices:')), ['prices:3001', 'prices:3002']);
  assert.deepEqual(switches, [3001]);
  assert.deepEqual(disabled, []);
  assert.deepEqual(runtime, { port: 3001, live: '/retained', tasks: 3001, recorded: 3002 });
  assert.equal(attempt.status, 'failed');
  assert.match(attempt.detail, /recovery=incomplete$/);
});

test('candidate startup and recovery failures still release admission without pretending success', async t => {
  for (const options of [{ failAt: 'candidate-start' }, { failAt: 'gate', recoveryFails: true }]) {
    const { events, exitCode } = await releaseFlow(t, options);
    assert.equal(exitCode, 1);
    assert.ok(events.includes('unlock'));
    assert.ok(!events.includes('record'));
    if (options.recoveryFails) assert.ok(events.some(x => x.includes('Recovery requires attention')));
    else assert.ok(!events.includes('switch'));
  }
});

test('a draining or replaced proxy cannot publish success or retire a potentially serving slot', async t => {
  for (const operation of ['upgrade', 'rollback']) {
    for (const n of [1, 2]) {
      for (const fault of ['stuckAt', 'lostMasterAt']) {
        const x = await releaseFlow(t, { operation, [fault]: n, failAt: n === 2 ? 'gate' : undefined });
        const after = x.events.slice(x.events.lastIndexOf('-s reload') + 1);
        assert.equal(x.exitCode, 1);
        assert.equal(x.switches.length, n);
        assert.deepEqual(x.disabled, []);
        assert.ok(!after.some(s => s.startsWith('stop ') || s.startsWith('record')));
        assert.match(x.attempt.detail, /recovery=incomplete$/);
      }
    }
  }
});

test('guard the reusable slot, the third slot, recovery cleanup and finalize', async t => {
  for (const previousPort of [3002, 3000]) {
    const x = await releaseFlow(t, { previousPort });
    assert.equal(x.exitCode, 0, x.events.join('/'));
    assert.deepEqual(x.disabled, ['prior.service']);
    assert.equal((previousPort === 3002 ? x.attempt.beforeBuildStop : x.attempt.beforeCleanup).probes, 3);
  }
  for (const options of [{ previousPort: 3002 }, { operation: 'rollback' }, { operation: 'finalize' }]) {
    const x = await releaseFlow(t, { ...options, stuckAt: 0 });
    assert.equal(x.exitCode, 1);
    assert.deepEqual(x.disabled, []);
    assert.ok(!x.events.some(s => s.startsWith('stop ') || s.startsWith('record')));
  }
  const changed = await releaseFlow(t, {failAt: 'gate', cleanupDrift: true});
  assert.match(changed.attempt.detail, /recovery=incomplete$/);
  assert.deepEqual(changed.disabled, []);
});

test('lost reload result never stops a slot against an inconsistent route file', async t => {
  for (const operation of ['upgrade','rollback']) {
    const x = await releaseFlow(t, {operation, failAfterSignal: 1});
    assert.equal(x.exitCode, 1);
    assert.deepEqual(x.disabled, []);
    assert.ok(!x.events.slice(x.events.indexOf('-s reload')).some(e => e.startsWith('stop ')));
    assert.match(x.attempt.detail, /recovery=incomplete$/);
  }
});

test('successful reverse switch waits for workers before restoring state or disabling a service', async t => {
  for (const operation of ['upgrade','rollback']) {
    const x = await releaseFlow(t, {operation, failAt: 'gate'});
    assert.equal(x.attempt.routeRecovery, 'verified');
    assert.equal(x.attempt.manualHold, true);
    assert.match(x.attempt.detail, /recovery=incomplete$/);
    assert.equal(x.attempt.switchDrain.previousWorkers, 1);
    assert.equal(x.attempt.recoveryDrain.previousWorkers, 1);
    assert.equal(x.attempt.beforeRecoveryStop.probes, 3);
    if (operation === 'upgrade') assert.equal(x.attempt.beforeCandidateStop.probes, 3);
  }
});

test('real queued collector shell cannot start its batch until release admission is relinquished', async t => {
  const { dir, file } = fixture(t);
  const bin = path.join(dir, 'bin'); fs.mkdirSync(bin);
  fs.mkdirSync(path.join(dir, 'scripts'));
  const marker = path.join(dir, 'batch-started');
  fs.writeFileSync(path.join(bin, 'pwsh'), '#!/bin/bash\nprintf "batch started" > "$SYNTHETIC_MARKER"\n', { mode: 0o755 });
  const environment = path.join(dir, 'collector.env');
  fs.writeFileSync(environment, `export GEOSUB_BACKEND_DIR='${dir}'\nexport GEOSUB_COLLECTOR_LOCK_DIR='${dir}'\nexport GEOSUB_COLLECTOR_LOCK_FILE='${file}'\n`);
  const held = acquireCollectorBatchLock({ lockFile: file });
  const proc = spawn('/bin/bash', [new URL('./run-collector-jobs.sh', import.meta.url).pathname], {
    env: { ...process.env, PATH: bin + ':' + process.env.PATH, SYNTHETIC_MARKER: marker, GEOSUB_COLLECTOR_ENV_FILE: environment },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const finished = once(proc, 'exit');
  const timeout = setTimeout(() => proc.kill('SIGKILL'), 5000);
  t.after(() => { clearTimeout(timeout); proc.kill('SIGKILL'); held.release(); });
  await delay(100);
  assert.equal(proc.exitCode, null);
  assert.equal(fs.existsSync(marker), false);
  held.release();
  assert.deepEqual(await finished, [0, null]);
  assert.equal(fs.readFileSync(marker, 'utf8'), 'batch started');
});

test('worker lock contention returns temporary failure before the collector can start, then admits a retry', async t => {
  const { dir, file } = fixture(t);
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  const marker = path.join(dir, 'worker-started');
  fs.writeFileSync(path.join(bin, 'pwsh'), '#!/bin/bash\nprintf "%s\\n" "$@" > "$SYNTHETIC_MARKER"\n', { mode: 0o755 });
  const wrapper = new URL('./run-collector-jobs.sh', import.meta.url).pathname;
  const env = {
    ...process.env, PATH: bin + ':' + process.env.PATH, GEOSUB_COLLECTOR_ENV_FILE: '',
    GEOSUB_ENV_FILE: path.join(dir, 'missing.env'), GEOSUB_BACKEND_DIR: dir,
    GEOSUB_COLLECTOR_LOCK_DIR: dir, GEOSUB_COLLECTOR_LOCK_FILE: file, SYNTHETIC_MARKER: marker,
  };
  const run = () => spawnSync('bash', [wrapper, '--try-queue-lock', '-JobId', 'test-job', '-RunId', 'test-run'], {
    env, encoding: 'utf8', timeout: 2500,
  });
  const held = acquireCollectorBatchLock({ lockFile: file });
  try {
    const busy = run();
    assert.equal(busy.status, 75, busy.stderr);
    assert.match(busy.stderr, /GEOSUB_QUEUE_LOCK_BUSY/);
    assert.equal(fs.existsSync(marker), false);
  } finally { held.release(); }
  const admitted = run();
  assert.equal(admitted.status, 0, admitted.stderr);
  const args = fs.readFileSync(marker, 'utf8');
  assert.match(args, /-JobId\ntest-job\n-RunId\ntest-run/);
  assert.doesNotMatch(args, /try-queue-lock/);
});

test('unconfirmed mount restoration never signals reload or cleans up the candidate', async t => {
  const {events,exitCode,attempt,disabled} = await releaseFlow(t, { operation: 'upgrade', failAt: 'route-hidden' });
  assert.equal(exitCode,1);
  assert.match(attempt.detail,/recovery=incomplete/);
  assert.ok(!events.includes('-s reload') && !events.includes('-t'));
  assert.deepEqual(disabled,[]);
});
