#!/usr/bin/env node
// Root-owned control plane; application builds and processes run as geosub.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scheduleWindow, writeTimers, atomic, retainAssets, route, timers, optionalGrowthTimers, managedTimers, effectiveSystemdService, effectiveEnvFileFromSystemctlShow, planTemporaryLiveDropIn, reconcileTemporaryLiveDropIn, safePath, digest, checkMigrationChanges, taskUnitText, taskLaunch, taskIsBusy, parseUpgradeCommit, verifyUpgradeCommit } from './rolling-release-lib.mjs';
import { preparedArgs, verifyController, buildProof, readPrepared, consumePrepared } from './rolling-prepared.mjs';
import { migrationPlan, executeMigrationPlan, webRuntime, webRuntimeEnv, ownedTaskTimers } from './component-release-lib.mjs';
import contentContract from './content-release-contract.cjs';
import { acquireCollectorBatchLock } from './collector-batch-lock.mjs';
import { finalizeExistingCandidate } from './rolling-finalize-lib.mjs';
import { verifyProxyRoute } from './rolling-proxy-route.mjs';
import { createProxyDrain, readProxyWorkers } from './rolling-proxy-drain.mjs';
import { guardPriceSwitch, proxyPort, assertIdlePort } from './rollback-price-gate.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const run = (bin, args = [], options = {}) => execFileSync(bin, args, {
  stdio: 'inherit',
  ...options
});
const read = (bin, args = []) => run(bin, args, {
  stdio: ['ignore', 'pipe', 'pipe'],
  encoding: 'utf8'
}).trim();
const ok = (bin, args) => spawnSync(bin, args, {
  stdio: 'ignore'
}).status === 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const save = (f, v) => atomic(f, JSON.stringify(v, null, 2) + '\n');
const env = process.env;
const root = safePath(env.GEOSUB_RELEASE_DIR || '/opt/geosub/releases');
const repo = safePath(env.GEOSUB_REPO_DIR || '/opt/geosub/geosub');
const envFile = safePath(env.GEOSUB_ENV_FILE || '/etc/geosub/geosub.env');
const configFile = safePath(env.GEOSUB_ROLLING_CONFIG || '/etc/geosub/rolling.json');
const systemdDir = safePath(env.GEOSUB_SYSTEMD_DIR || '/etc/systemd/system');
const stateFile = path.join(root, 'rolling-state.json'),
  assets = safePath(env.GEOSUB_ASSET_DIR || path.join(root, 'assets')),
  live = path.join(root, 'live');
const [operation, ...args] = process.argv.slice(2);
let drain, config,
  state,
  beforeState,
  attempt,
  old,
  switched = false,
  paused = false,
  lock = false,
  schedule, collectorAdmission;
const controlEnv = process.env;
const enabled = name => {
  const value = spawnSync('systemctl', ['is-enabled', name], {encoding:'utf8'}).stdout.trim();
  if (!['enabled','disabled','static','indirect','enabled-runtime','linked','linked-runtime','alias','generated','transient'].includes(value)) throw Error('Unknown timer enablement');
  return value;
};
function proxy(args, capture = false) {
  const bin = config.proxyContainer ? 'docker' : config.proxyBin;
  const argv = config.proxyContainer ? ['exec', config.proxyContainer, config.proxyBin, ...args, ...config.proxyArgs] : [...args, ...config.proxyArgs];
  return run(bin, argv, {
    timeout: 2500,
    ...(capture ? { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' } : {})
  });
}
function serviceActive(name) {
  return ok('systemctl', ['is-active', '--quiet', name]);
}
function envFor(release) {
  return {
    ...controlEnv,
    GEOSUB_ENV_FILE: release.envFile
  };
}
function user(release, command, args = []) {
  run('sudo', ['-u', 'geosub', '--', 'bash', '-c', 'set -ae; source "$1"; shift; cd "$1"; shift; exec "$@"', 'geosub', release.envFile, release.app, command, ...args]);
}
function script(release, name, args = []) {
  run('bash', [path.join(release.dir, 'geosub-backend/deploy/linux-arm64', name), ...args], {
    env: envFor(release)
  });
}
function evidence(step, status = 'running', detail = '') {
  attempt = {
    ...attempt,
    step,
    status,
    detail,
    updatedAt: new Date().toISOString()
  };
  save(path.join(root, 'attempts', attempt.id, 'rolling.json'), attempt);
}
function waitForCollectorBatch() {
  // Legacy adoption retains its existing timer-drain path. Independent
  // collectors share this file with run-collector-jobs.sh for the whole batch.
  if (!fs.existsSync(path.join(root, 'collector-state.json'))) return;
  if (attempt) evidence('collector_batch_wait');
  console.log('Waiting for collector batch admission (maximum 120 seconds).');
  collectorAdmission = acquireCollectorBatchLock();
  if (attempt) evidence('collector_batch_ready');
  console.log('Collector batch admission held through verification and recording.');
}
function point(dir) {
  const tmp = `${live}.pending`;
  fs.rmSync(tmp, {
    force: true
  });
  fs.symlinkSync(dir, tmp);
  fs.renameSync(tmp, live);
}
function envWrapper(release) {
  const f = path.join(root, 'environments', `${release.id}.sh`);
  atomic(f, `source '${envFile}'\nexport GEOSUB_BACKEND_DIR='${release.dir}/geosub-backend'\nexport GEOSUB_FRONTEND_DIR='${release.app}'\nexport GEOSUB_NEXT_DIST_DIR='${release.dist}'\nexport GEOSUB_WEB_SERVICE='${release.unit}'\nexport GEOSUB_WEB_HEALTH_URL='http://127.0.0.1:${release.port}/api/health'\nexport GEOSUB_TIMER_STATE_FILE='${root}/timers.json'\nexport GEOSUB_ENV_FILE='${f}'\nexport GEOSUB_BACKEND_ROOT='${root}/collector-live/geosub-backend'\nexport GEOSUB_COLLECTOR_ENV_FILE='${root}/collector.env'\nexport GEOSUB_COLLECTOR_LOCK_DIR='/run/geosub'\nexport GEOSUB_COLLECTOR_LOCK_FILE='/run/geosub/collector-jobs.lock'\n`, 0o640);
  run('chown', ['root:geosub', f]);
  return f;
}
async function health(release) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${release.port}/api/health`, {
        redirect: 'error',
        signal: AbortSignal.timeout(3000)
      });
      if (r.status === 200) {
        const login = await fetch(`http://127.0.0.1:${release.port}/admin-login`, {
          redirect: 'error',
        signal: AbortSignal.timeout(3000)
        });
        if (login.status === 200) return;
      }
    } catch {}
    await sleep(500);
  }
  throw Error(`Candidate health failed: ${release.id}`);
}
async function proxyHealth(release) {
  for (let i = 0; i < 20; i++) {
    try {
      const r = await fetch(`${config.origin}/api/health`, {
        redirect: 'error',
        signal: AbortSignal.timeout(3000),
        headers: {
          Connection: 'close',
          'Cache-Control': 'no-cache'
        }
      });
      if (r.status === 200 && r.headers.get('x-geosub-release') === String(release.port)) {
        const html = await (await fetch(`${config.origin}/admin-login`, {
          redirect: 'error',
          headers: { Connection: 'close' },
          signal: AbortSignal.timeout(3000)
        })).text();
        if (html.includes(release.buildId)) return; // pages embed buildId only on some Next versions; fall back to an exact candidate asset.
        const asset = release.assets.find(a => a.file.endsWith('.js'));
        const a = await fetch(`${config.origin}/_next/static/${asset.file}`, {
          redirect: 'error',
          headers: { Connection: 'close' },
          signal: AbortSignal.timeout(3000)
        });
        if (a.status === 200 && Buffer.from(await a.arrayBuffer()).equals(fs.readFileSync(path.join(assets, asset.file)))) return;
      }
    } catch {}
    await sleep(500);
  }
  throw Error('Proxy health/static readback failed');
}
async function proxySwitch(release, verifyLease, confirmTarget, beforeReload) {
  const previousRoute = fs.readFileSync(config.routeFile);
  const nextRoute = route(release.port, config.proxyAssets || assets);
  atomic(config.routeFile, nextRoute, 0o644);
  try {
    await verifyProxyRoute(config, nextRoute);
    proxy(['-t']);
    if (!proxy(['-T'], true).includes(nextRoute.trim())) throw Error('Proxy mounted configuration is stale or differs from candidate route');
    const arm = drain.prepare();
    await verifyProxyRoute(config, nextRoute);
    await verifyLease();
    beforeReload();
    arm();
    proxy(['-s', 'reload']);
    await confirmTarget();
  } catch (error) {
    // A later unrelated nginx reload must not publish a rejected configuration.
    try {
      atomic(config.routeFile, previousRoute, 0o644);
      await verifyProxyRoute(config, previousRoute);
    } catch {
      drain.block();
      throw Error('Previous proxy route could not be confirmed after: ' + error.message);
    }
    throw error;
  }
}
async function confirmOffTraffic(serving, retiring) {
  if (serving.unit === retiring.unit || serving.port === retiring.port) throw Error('Cannot retire active slot');
  const proof = await drain.confirm(serving.port);
  if (fs.readFileSync(config.routeFile, 'utf8') !== route(serving.port, config.proxyAssets || assets)) {
    throw Error('Cannot retire while disk and live routes differ');
  }
  await verifyProxyRoute(config, route(serving.port, config.proxyAssets || assets));
  collectorAdmission?.assertHeld();
  return proof;
}
// An already disabled, stopped spare needs no manager reload. A stopped
// but enabled spare still needs disabling before its port can be reused.
async function vacatePreparedSlot(release) {
  if (state.previous?.port === release.port) {
    const spare = state.previous;
    attempt.beforeBuildStop = await confirmOffTraffic(old, spare);
    const fields = read('systemctl', ['show', spare.unit, '--all',
      '--property=LoadState,ActiveState,UnitFileState,Job']).split('\n');
    if (!fields.includes('LoadState=loaded') || !fields.includes('Job=')) {
      throw Error('Unknown or busy retained slot');
    }
    if (fields.includes('UnitFileState=disabled') &&
        (fields.includes('ActiveState=inactive') || fields.includes('ActiveState=failed'))) {
      attempt.spareAlreadyStopped = true;
    } else if (fields.includes('ActiveState=active')) {
      run('systemctl', ['disable', '--now', spare.unit]);
    } else if (fields.includes('UnitFileState=enabled') &&
        (fields.includes('ActiveState=inactive') || fields.includes('ActiveState=failed'))) {
      let status = stoppedState(spare.unit, 'enabled');
      if (!fields.includes(`ActiveState=${status.ActiveState}`)) throw Error('Unexpected retained slot state');
      if (status.ActiveState === 'failed') {
        if (status.ExecMainStatus !== '143') throw Error('Unexpected retained slot state');
        run('systemctl', ['reset-failed', spare.unit]);
        status = stoppedState(spare.unit, 'enabled');
      }
      if (status.ActiveState !== 'inactive') throw Error('Unexpected retained slot state');
      run('systemctl', ['disable', '--now', spare.unit]);
      if (stoppedState(spare.unit, 'disabled').ActiveState !== 'inactive') {
        throw Error('Unexpected retained slot state');
      }
    } else throw Error('Unexpected retained slot state');
  }
  await assertIdlePort(release.port);
}

function stoppedState(unit, expectedUnitFileState) {
  const fields = 'LoadState,Job,ActiveState,MainPID,ExecMainStatus' + (expectedUnitFileState ? ',UnitFileState' : '');
  const values = Object.create(null);
  for (const line of read('systemctl', ['show', unit, '--all', '--property=' + fields]).split('\n')) {
    const i = line.indexOf('='), key = line.slice(0, i);
    if (i < 1 || key in values) throw Error('Ambiguous retained instance status');
    values[key] = line.slice(i + 1);
  }
  if (values.LoadState !== 'loaded' || values.Job !== '' || values.MainPID !== '0' ||
      !/^\d+$/.test(values.ExecMainStatus)) throw Error('Retained instance did not stop');
  if (expectedUnitFileState && values.UnitFileState !== expectedUnitFileState) throw Error('Unexpected retained slot state');
  return values;
}

async function switchWithPrices(from, to, recovery, switchTraffic) {
  const retained = recovery || operation === 'rollback';
  identity(to);
  collectorAdmission?.assertHeld();
  evidence(recovery ? 'recovery_prices' : 'switch_prices');
  return guardPriceSwitch({
    from, to, retained,
    checkRoute: () => proxyPort(config.origin),
    stop: async () => {
      attempt[recovery ? 'beforeRecoveryStop' : 'beforeRollbackStop'] = await confirmOffTraffic(from, to);
      run('systemctl', ['stop', to.unit]);
      let status = stoppedState(to.unit);
      // The wrapper can exit 143 on SIGTERM after the last process has exited.
      if (status.ActiveState === 'failed' && status.ExecMainStatus === '143') {
        collectorAdmission?.assertHeld();
        run('systemctl', ['reset-failed', to.unit]);
        status = stoppedState(to.unit);
      }
      if (status.ActiveState !== 'inactive') throw Error('Retained instance did not stop');
    },
    start: async () => {
      if (retained) run('systemctl', ['start', to.unit]);
      else installWeb(to);
      await health(to);
      identity(to);
    },
    verify: () => {
      contentGate(to, ['verify-closed', '--production']);
      contentGate(to, ['verify-origin', `http://127.0.0.1:${to.port}`, '--production']);
    },
    switchTraffic,
    afterSwitch: async () => {
      attempt[recovery ? 'recoveryDrain' : 'switchDrain'] = await drain.confirm(to.port);
      await verifyProxyRoute(config, route(to.port, config.proxyAssets || assets));
      collectorAdmission?.assertHeld();
    }
  });
}
const activeTimers = () => managedTimers(systemdDir);
const holdFile = path.join(root, 'schedule-hold.json');

function verifyWriterFiles() {
  for (const name of ['task.env', 'collector.env', 'web-runtime.json', 'web-runtime.env']) {
    const file = path.join(root, name);
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.uid !== 0 || (st.mode & 0o7777) !== 0o640 ||
        !ok('sudo', ['-u', 'geosub', 'test', '-r', file])) throw Error('Unsafe writer configuration: ' + name);
  }
  const collector = fs.readFileSync(path.join(root, 'collector.env'), 'utf8');
  const lockSettings = collector.split('\n').filter(line => line.includes('GEOSUB_COLLECTOR_LOCK_'));
  if (lockSettings.length !== 2 || lockSettings[0] !== "export GEOSUB_COLLECTOR_LOCK_DIR='/run/geosub'" ||
      lockSettings[1] !== "export GEOSUB_COLLECTOR_LOCK_FILE='/run/geosub/collector-jobs.lock'") {
    throw Error('Unexpected independent collector lock');
  }
}

function writerWindow() {
  verifyWriterFiles();
  const file = path.join(root, 'timers.json');
  const window = scheduleWindow({
    list: activeTimers, enabled, load: () => json(file), save: data => save(file, data),
    show: (unit, fields) => read('env', ['LC_ALL=C', 'TZ=UTC', 'systemctl', 'show', unit, '--all', '--property=' + fields]),
    control: (action, units) => run('systemctl', [action, ...units]),
    allowLegacy: operation === 'upgrade' && old.version === '2.53.1' && attempt.target.version === '2.53.2'
  });
  attempt.schedule = { previous: window.previous, normal: window.baseline, drift: window.drift };
  evidence('timer_baseline');
  return window;
}

function pauseWriters(window = writerWindow()) {
  verifyWriterFiles();
  window.pause(() => {
    // Never take over an interrupted window. Preserve the original evidence
    // before changing either the shared snapshot or a running timer.
    fs.writeFileSync(holdFile, JSON.stringify({id: attempt.id, ...attempt.schedule}) + '\n', {
      flag: 'wx', mode: 0o600
    });
    schedule = window;
    attempt.timers = Object.fromEntries(writeTimers.map(t => [t, window.baseline[t]]));
    evidence('pause_writers');
  });
}

function verifyWriters(stopped) {
  if (!schedule) return;
  if (json(holdFile).id !== attempt.id) throw Error('Schedule ownership changed');
  verifyWriterFiles();
  schedule.verify(stopped);
}

async function pauseTimers(selected = activeTimers()) {
  const snapshot = {};
  for (const timer of selected) {
    snapshot[timer] = {
      active: serviceActive(timer),
      enabled: enabled(timer)
    };
  }
  const baseline = json(path.join(root, 'timers.json'));
  save(path.join(root, 'timers.json'), {...baseline, ...snapshot});
  attempt.timers = snapshot;
  paused = true;
  evidence('pause_timers');
  for (const timer of selected) if (snapshot[timer].active) run('systemctl', ['stop', timer]);
  for (let i = 0; i < 120; i++) {
    if (selected.every(t => !taskIsBusy(read('systemctl', ['show', t.replace('.timer', '.service'), '--property=ActiveState', '--value'])))) return;
    await sleep(1000);
  }
  throw Error('Scheduled task still running; migration was not started');
}
function restoreTimers() {
  for (const [timer, value] of Object.entries(attempt.timers || {})) {
    if (value.active) run('systemctl', ['start', timer]);else run('systemctl', ['stop', timer]);
    if (enabled(timer) !== value.enabled) throw Error('Timer enabled state changed');
  }
  paused = false;
}
function validateTaskUnits(release) {
  for (const timer of activeTimers()) {
    const unit = timer.replace('.timer', '.service');
    const source = path.join(release.dir, 'geosub-backend/deploy/linux-arm64/systemd', unit);
    if (optionalGrowthTimers.includes(timer) && operation === 'rollback' && !fs.existsSync(source)) continue;
    const rawTemplate = fs.readFileSync(source, 'utf8');
    const launch = taskLaunch(taskUnitText(rawTemplate, release.dir, root));
    run('sudo', ['-u', launch.user, 'test', '-x', launch.executable]);
    for (const script of launch.scripts) run('sudo', ['-u', launch.user, '/bin/bash', '-n', script]);
    if (optionalGrowthTimers.includes(timer)) {
      // Preflight drop-in overrides BEFORE content fence, migration, traffic switch or disk writes.
      planTemporaryLiveDropIn({
        systemdDir,
        unit,
        baseUnitText: taskUnitText(rawTemplate, live, root),
        liveDir: live,
        controlRoot: root,
      });
    }
  }
}
function verifyOptionalLiveUnits(expectedUnits) {
  for (const { unit, expected } of expectedUnits) {
    if (!fs.existsSync(path.join(systemdDir, unit))) continue;
    const loadOut = read('systemctl', ['show', unit, '--property=LoadState', '--value']);
    const typeOut = read('systemctl', ['show', unit, '--property=Type', '--value']);
    const execOut = read('systemctl', ['show', unit, '--property=ExecStart', '--value']);
    const wdOut = read('systemctl', ['show', unit, '--property=WorkingDirectory', '--value']);
    const rootDirOut = read('systemctl', ['show', unit, '--property=RootDirectory', '--value']);
    const userOut = read('systemctl', ['show', unit, '--property=User', '--value']);
    const groupOut = read('systemctl', ['show', unit, '--property=Group', '--value']);
    const passOut = read('systemctl', ['show', unit, '--property=PassEnvironment', '--value']);
    const envOut = read('systemctl', ['show', unit, '--property=Environment', '--value']);
    const envFilesOut = read('systemctl', ['show', unit, '--property=EnvironmentFiles', '--value']);
    const unsetOut = read('systemctl', ['show', unit, '--property=UnsetEnvironment', '--value']);
    const execCount = (execOut.match(/path=/g) || []).length;
    const argvMatch = execOut.match(/argv\[\]=([^;]+?)\s*;/);
    const actualCmd = argvMatch ? argvMatch[1].trim() : '';
    const compiledEnv = effectiveEnvFileFromSystemctlShow({
      passOut,
      envOut,
      envFilesOut,
      unsetOut,
      systemdDir,
    });
    const extraHooksMatch = Object.entries(expected.extraExecHooks || {}).every(([prop, arr]) => {
      const hookOut = read('systemctl', ['show', unit, `--property=${prop}`, '--value']);
      return (hookOut.match(/path=/g) || []).length === arr.length;
    });
    if (
      loadOut !== 'loaded' ||
      (expected.serviceType && typeOut !== expected.serviceType) ||
      execCount !== 1 ||
      actualCmd !== expected.execStarts[0] ||
      execOut.includes('ignore_errors=yes') ||
      execOut.includes('ignore-failure') ||
      !extraHooksMatch ||
      wdOut !== expected.workingDirectory ||
      rootDirOut !== expected.rootDirectory ||
      userOut !== expected.user ||
      groupOut !== expected.group ||
      compiledEnv.envError ||
      compiledEnv.ambiguousPassEnv ||
      compiledEnv.envFile !== `${root}/task.env`
    ) {
      throw Error(`Optional service ${unit} effective systemd configuration differs from normalized template under ${live}`);
    }
  }
}
function taskUnits(release) {
  const targetSystemdDir = typeof systemdDir === 'string' ? systemdDir : '/etc/systemd/system';
  const selectedTimers = typeof activeTimers === 'function' ? activeTimers() : timers;
  const pendingWrites = [];
  const expectedOptionalUnits = [];
  for (const timer of ownedTaskTimers(selectedTimers, fs.existsSync(path.join(root, 'collector-state.json')))) {
    const unit = timer.replace('.timer', '.service');
    const source = path.join(release.dir, 'geosub-backend/deploy/linux-arm64/systemd', unit);
    if (typeof optionalGrowthTimers !== 'undefined' && optionalGrowthTimers.includes(timer) && !fs.existsSync(source)) continue;
    const text = taskUnitText(fs.readFileSync(source, 'utf8'), live, root);
    if (typeof planTemporaryLiveDropIn === 'function' && optionalGrowthTimers.includes(timer)) {
      const planned = planTemporaryLiveDropIn({ systemdDir: targetSystemdDir, unit, baseUnitText: text, liveDir: live, controlRoot: root });
      if (typeof effectiveSystemdService === 'function') {
        expectedOptionalUnits.push({ unit, expected: planned.effective });
      }
    }
    pendingWrites.push({ timer, unit, text });
  }
  run('install', ['-d', '-o', 'geosub', '-g', 'geosub', '-m', '0700', '/run/geosub']);
  atomic(path.join(root, 'web-runtime.json'), JSON.stringify(webRuntime(release)) + '\n', 0o640);
  atomic(path.join(root, 'web-runtime.env'), webRuntimeEnv(release), 0o640);
  run('chown', ['root:geosub', path.join(root, 'web-runtime.json'), path.join(root, 'web-runtime.env')]);
  for (const { timer, unit, text } of pendingWrites) {
    atomic(`${targetSystemdDir}/${unit}`, text, 0o644);
    if (typeof reconcileTemporaryLiveDropIn === 'function' && optionalGrowthTimers.includes(timer)) {
      reconcileTemporaryLiveDropIn({ systemdDir: targetSystemdDir, unit, baseUnitText: text, liveDir: live, controlRoot: root });
    }
  }
  const taskEnvFile = path.join(root, 'task.env');
  atomic(taskEnvFile, `source '${envFile}'\nexport GEOSUB_BACKEND_DIR='${live}/geosub-backend'\nexport GEOSUB_FRONTEND_DIR='${release.app}'\nexport GEOSUB_NEXT_DIST_DIR='${release.dist}'\nexport GEOSUB_WEB_HEALTH_URL='http://127.0.0.1:${release.port}/api/health'\nexport GEOSUB_ENV_FILE='${taskEnvFile}'\nexport GEOSUB_COLLECTOR_LOCK_DIR='/run/geosub'\nexport GEOSUB_COLLECTOR_LOCK_FILE='/run/geosub/collector-jobs.lock'\n`, 0o640);
  run('chown', ['root:geosub', taskEnvFile]);
  run('systemctl', ['daemon-reload']);
  if (typeof verifyOptionalLiveUnits === 'function' && expectedOptionalUnits.length) verifyOptionalLiveUnits(expectedOptionalUnits);
}
function installWeb(release) {
  const unit = `[Unit]\nDescription=GeoSub retained release ${release.id}\nAfter=network-online.target\n[Service]\nUser=geosub\nGroup=geosub\nWorkingDirectory=${release.app}\nExecStart=/bin/bash -c 'set -ae; source "${release.envFile}"; exec ${process.execPath} node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port ${release.port}'\nRestart=on-failure\nRestartSec=3\nEnvironment=NODE_ENV=production\nMemoryMax=2200M\nNoNewPrivileges=true\nPrivateTmp=true\n[Install]\nWantedBy=multi-user.target\n`;
  atomic(`/etc/systemd/system/${release.unit}`, unit, 0o644);
  run('systemctl', ['daemon-reload']);
  run('systemctl', ['enable', '--now', release.unit]);
}
function identity(release) {
  if (fs.readFileSync(path.join(release.app, release.dist, 'BUILD_ID'), 'utf8').trim() !== release.buildId) throw Error('Retained build identity changed');
  for (const a of release.assets) if (digest(path.join(assets, a.file)) !== a.hash) throw Error('Retained static asset changed');
}
function contentGate(release, args) {
  // Use the audited controller's protocol with the retained app's Prisma runtime.
  // An N-1 app-local script might know only ChatGPT and silently miss Claude.
  const modulePath = path.join(here, 'content-release-fence.cjs');
  const code = `require(${JSON.stringify(modulePath)}).runCli(readOnly=>new(require('@prisma/client').PrismaClient)({adapter:new(require('@prisma/adapter-pg').PrismaPg)({connectionString:process.env.DATABASE_URL,...(readOnly?{options:'-c default_transaction_read_only=on'}:{})})}),process.argv.slice(1))`;
  user(release, 'node', ['-e', code, ...args]);
}
function rollbackFence(from, to) {
  const policyFile = path.join(here, 'rolling-content-compatibility.json');
  const plan = contentContract.rollbackPlan(from.dir, to.dir, json(policyFile));
  attempt.contentRollbackPolicy = plan;
  evidence('content_fence');
  contentGate(from, ['rollback', '--from-root', from.dir, '--to-root', to.dir, '--policy', policyFile]);
  contentGate(from, ['verify-closed', '--production']);
}
function record(release) {
  atomic(path.join(root, 'current.env'), `GEOSUB_VERSION=${release.version}\nGEOSUB_COMMIT=${release.commit}\nGEOSUB_BRANCH=rolling-v1\nGEOSUB_DEPLOYED_AT=${new Date().toISOString()}\n`);
  save(stateFile, state);
}
function checkedConfig() {
  if (process.getuid() !== 0 || process.platform !== 'linux') throw Error('Linux root required');
  if (!['upgrade', 'rollback', 'adopt', 'finalize'].includes(operation)) throw Error('Use upgrade, rollback, adopt, or finalize with explicit identity');
  for (const f of [configFile, envFile]) {
    const s = fs.statSync(f);
    if (s.uid !== 0 || s.mode & 0o022) throw Error('Configuration must be root-owned and not group/world writable');
  }
  config = json(configFile);
  safePath(config.routeFile);
  safePath(config.proxyBin);
  if (config.proxyAssets) safePath(config.proxyAssets);
  if (config.proxyRouteFile) safePath(config.proxyRouteFile);
  if (config.proxyContainer && !/^[a-zA-Z0-9_.-]+$/.test(config.proxyContainer)) throw Error('Invalid proxy container');
  if (!Array.isArray(config.proxyArgs) || config.proxyArgs.some(x => typeof x !== 'string')) throw Error('proxyArgs required');
  const origin = new URL(config.origin);
  if (!['127.0.0.1', 'localhost'].includes(origin.hostname) || origin.protocol !== 'http:') throw Error('Origin probe must use local HTTP listener');
  if (env.GEOSUB_RUN_BACKFILLS === 'true' || env.GEOSUB_RUN_CONTENT_MIGRATIONS === 'true') throw Error('Backfills forbidden in rolling deployment');
  if (!fs.existsSync(path.join(root, 'current.env'))) throw Error('Successful release record required');
  if (!ok('systemctl', ['is-active', '--quiet', 'basic.target'])) throw Error('Real systemd is required');
  fs.mkdirSync(root, {
    recursive: true
  });
  fs.mkdirSync(path.join(root, 'rolling.lock'));
  lock = true;
}
try {
  const expectedUpgradeCommit = operation === 'upgrade' ? parseUpgradeCommit(args.slice(0, 2)) : null;
  const split = expectedUpgradeCommit && args.length > 2 ? preparedArgs(args.slice(2)) : null;
  checkedConfig();
  if (fs.existsSync(holdFile)) throw Error('Unresolved schedule hold; manual review required');
  drain = createProxyDrain({
    snapshot: () => readProxyWorkers(config),
    readPort: () => proxyPort(config.origin)
  });
  if (operation === 'finalize') {
    const opt = Object.fromEntries(Array.from({ length: args.length / 2 }, (_, i) => [args[i * 2], args[i * 2 + 1]]));
    const ref = opt['--attempt'];
    if (args.length !== 6 || Object.keys(opt).length !== 3 || !/^\d{8}T\d{6}Z(?:-\d{3})?$/.test(ref || '') || opt['--confirm'] !== ref) throw Error('Explicit attempt, confirmation and candidate commit required');
    const prior = json(path.join(root, 'attempts', ref, 'rolling.json'));
    if (prior.id !== ref) throw Error('Mismatched original attempt');
    const currentState = json(stateFile);
    const target = prior.target;
    const latestAttempt = fs.readdirSync(path.join(root, 'attempts')).filter(x => /^\d{8}T\d{6}Z(?:-\d{3})?$/.test(x)).sort().at(-1);
    await finalizeExistingCandidate({ prior, state: currentState, expectedCommit: opt['--commit'], latestAttempt,
      liveDir: fs.realpathSync(live),
      routeMatches: fs.readFileSync(config.routeFile, 'utf8') === route(target.port, config.proxyAssets || assets),
      runtimeMatches: JSON.stringify(json(path.join(root, 'web-runtime.json'))) === JSON.stringify(webRuntime(target)),
    }, {
      readSchedule: () => {
        if (fs.existsSync(holdFile) || !fs.existsSync(path.join(root, 'collector-state.json'))) {
          throw Error('Finalize requires resolved schedule and independent collector');
        }
        verifyWriterFiles();
        // Read-only inventory. No pause, restore or baseline replacement.
        return scheduleWindow({
          list: activeTimers, enabled, load: () => json(path.join(root, 'timers.json')),
          show: (unit, fields) => read('env', ['LC_ALL=C', 'TZ=UTC', 'systemctl', 'show', unit, '--all', '--property=' + fields]),
        }).baseline;
      },
      verify: async release => {
        waitForCollectorBatch();
        identity(release);
        if (fs.readFileSync(path.join(release.dir, 'VERSION'), 'utf8').trim() !== release.version) throw Error('Candidate version changed');
        await health(release);
        await proxyHealth(release);
        contentGate(release, ['verify-closed', '--production']);
        contentGate(release, ['verify-origin', `http://127.0.0.1:${release.port}`, '--production']);
        contentGate(release, ['check-rollback', '--from-root', release.dir, '--to-root', prior.previous.dir, '--policy', path.join(here, 'rolling-content-compatibility.json')]);
        collectorAdmission?.assertHeld();
        run('bash', [path.join(here, 'post-deploy-check.sh')], { env: { ...envFor(release), PGOPTIONS: '-c default_transaction_read_only=on' } });
        // Recheck pointers after the potentially long verification. No switch,
        // service start/stop, task install, migration or content write is allowed.
        await drain.confirm(release.port);
        await verifyProxyRoute(config, route(release.port, config.proxyAssets || assets));
        if (JSON.stringify(json(stateFile)) !== JSON.stringify(currentState) || fs.realpathSync(live) !== release.dir ||
            JSON.stringify(json(path.join(root, 'web-runtime.json'))) !== JSON.stringify(webRuntime(release)) ||
            fs.readFileSync(config.routeFile, 'utf8') !== route(release.port, config.proxyAssets || assets)) throw Error('Runtime changed during finalization');
      },
      record: next => {
        collectorAdmission?.assertHeld();
        if (fs.existsSync(holdFile)) throw Error('Unresolved schedule hold; manual review required');
        const id = new Date().toISOString().replace(/[-:]/g, '').replace(/\.(\d+)Z$/, 'Z-$1');
        attempt = { id, operation: 'finalize', previous: prior.previous, target, migration: prior.migration, originalAttempt: ref, createdAt: new Date().toISOString() };
        evidence('record');
        state = next;
        record(target);
        evidence('complete', 'succeeded');
      },
    });
    console.log(`Existing release ${target.version} finalized; original failure retained; no runtime restart or switch.`);
  } else if (operation === 'adopt') {
    if (fs.existsSync(stateFile)) throw Error('Already adopted');
    const commit = read('git', ['-c', `safe.directory=${repo}`, '-C', repo, 'rev-parse', 'HEAD']);
    if (args.join(' ') !== `--confirm ${commit}`) throw Error('Explicit current commit confirmation required');
    if (read('git', ['-c', `safe.directory=${repo}`, '-C', repo, 'status', '--porcelain'])) throw Error('Current checkout must be clean');
    run('node', [path.join(repo, 'scripts/check-release-version.mjs'), '--root', repo]);
    const current = fs.readFileSync(path.join(root, 'current.env'), 'utf8');
    if (!current.includes(`GEOSUB_COMMIT=${commit}\n`) && !current.includes(`GEOSUB_COMMIT=${commit.slice(0, 7)}\n`)) throw Error('Current release record differs from checkout');
    const release = {
      id: `adopted-${commit.slice(0, 12)}`,
      dir: repo,
      app: path.join(repo, 'ai-price-site'),
      dist: env.GEOSUB_NEXT_DIST_DIR || '.next',
      port: 3000,
      unit: 'geosub-web.service',
      commit,
      version: fs.readFileSync(path.join(repo, 'VERSION'), 'utf8').trim()
    };
    release.buildId = fs.readFileSync(path.join(release.app, release.dist, 'BUILD_ID'), 'utf8').trim();
    release.envFile = envWrapper(release);
    await health(release);
    release.assets = retainAssets(path.join(release.app, release.dist, 'static'), assets);
    // The site's include is installed separately in the approved adoption window.
    // Validate that this exact file participates in the running proxy configuration.
    const before = fs.existsSync(config.routeFile) ? fs.readFileSync(config.routeFile) : null;
    try {
      const initial = route(3000, config.proxyAssets || assets);
      atomic(config.routeFile, initial, 0o644);
      await verifyProxyRoute(config, initial);
      const dump = proxy(['-T'], true);
      if (!dump.includes(`# configuration file ${config.proxyRouteFile || config.routeFile}:`)) throw Error('Proxy does not include managed route file');
      proxy(['-t']);
      const arm = drain.prepare();
      await verifyProxyRoute(config, initial);
      arm();
      proxy(['-s', 'reload']);
      await drain.confirm(release.port);
      await proxyHealth(release);
    } catch (error) {
      if (before) {
        atomic(config.routeFile, before, 0o644);
        await verifyProxyRoute(config, before);
      } else fs.rmSync(config.routeFile, {
        force: true
      });
      throw error;
    }
    point(repo);
    state = {
      active: release,
      previous: null
    };
    record(release);
    console.log('Existing release adopted; no application restart.');
  } else {
    state = json(stateFile);
    beforeState = structuredClone(state);
    old = state.active;
    identity(old);
    await health(old);
    let pinned, databasePlan;
    if (operation === 'upgrade') {
      if (read('git', ['-c', `safe.directory=${repo}`, '-C', repo, 'status', '--porcelain', '--untracked-files=normal'])) throw Error('Release repository must be clean');
      run('sudo', ['-u', 'geosub', 'git', '-C', repo, 'fetch', 'origin', env.GEOSUB_GIT_BRANCH || 'main']);
      const commit = verifyUpgradeCommit(expectedUpgradeCommit, read('git', ['-c', `safe.directory=${repo}`, '-C', repo, 'rev-parse', 'FETCH_HEAD']));
      run('node', [path.join(repo, 'scripts/check-release-version.mjs'), '--root', repo, '--ref', commit, '--current', path.join(root, 'current.env')]);
      const changes = read('git', ['-c', `safe.directory=${repo}`, '-C', repo, 'diff', '--name-status', '--no-renames', old.commit, commit]).split('\n').filter(Boolean).map(line => {
        const [status, p] = line.split('\t');
        return {
          status,
          path: p,
          hash: ''
        };
      });
      const approved = json(path.join(here, 'rolling-migrations.json'));
      // Hash exact git blobs; whitespace normalization is deliberately not used here.
      for (const row of changes) {
        if (row.status !== 'D' && (row.path.startsWith('geosub-backend/sql/') || row.path.startsWith('ai-price-site/prisma/migrations/'))) {
          const bytes = run('git', ['-c', `safe.directory=${repo}`, '-C', repo, 'show', `${commit}:${row.path}`], {
            stdio: ['ignore', 'pipe', 'pipe']
          });
          const {
            createHash
          } = await import('node:crypto');
          row.hash = createHash('sha256').update(bytes).digest('hex');
        }
      }
      checkMigrationChanges(changes, approved);
      databasePlan = migrationPlan(changes);
      if (fs.statfsSync(root).bavail * fs.statfsSync(root).bsize < 3 * 1024 ** 3) throw Error('At least 3 GiB free space required; retained resources will not be deleted');
      pinned = commit;
    }
    const stamp = new Date().toISOString();
    const id = stamp.replace(/[-:]/g, '').replace(/\.(\d+)Z$/, 'Z-$1');
    attempt = {
      id,
      operation: split?.prepare ? 'prepare' : operation,
      ...(split?.ref ? { preparedAttempt: split.ref } : {}),
      previous: old,
      status: 'started',
      createdAt: new Date().toISOString(),
      migration: databasePlan || { required: false, reason: 'application-rollback-no-database-restore', files: [] }
    };
    evidence('preflight');
    const controlled = !databasePlan?.required && fs.existsSync(path.join(root, 'collector-state.json'));
    if (split && !controlled) throw Error('Prepared upgrade requires independent collector and no migration');
    if (!controlled) {
      if (!databasePlan?.required && fs.existsSync(path.join(root, 'collector.env'))) {
        throw Error('Missing independent collector state');
      }
      const names = activeTimers();
      save(path.join(root, 'timers.json'), Object.fromEntries(names.map(timer =>
        [timer, { active: serviceActive(timer), enabled: enabled(timer) }])));
    }
    if (operation === 'upgrade') {
      const commit = pinned;
      const ctx = split && { root, here, commit, old, envFile, configFile };
      if (split) verifyController(ctx);
      let release;
      if (split?.ref) {
        evidence('verify_prepared');
        release = readPrepared(ctx, split.ref, id);
        attempt.target = release;
      } else {
        const dir = path.join(root, 'builds', `${commit.slice(0, 12)}-${id}`);
        safePath(dir);
        fs.mkdirSync(dir, {
          recursive: true
        });
        run('bash', ['-o', 'pipefail', '-c', 'git -c safe.directory="$1" -C "$1" archive "$2" | tar -x -C "$3"', 'archive', repo, commit, dir]);
        run('chown', ['-R', 'geosub:geosub', dir]);
        release = {
          id: `${commit.slice(0, 12)}-${id}`,
          dir,
          app: path.join(dir, 'ai-price-site'),
          dist: '.next',
          port: old.port === 3001 ? 3002 : 3001,
          unit: `geosub-web-${commit.slice(0, 12)}-${id}.service`,
          commit,
          version: fs.readFileSync(path.join(dir, 'VERSION'), 'utf8').trim()
        };
        release.envFile = envWrapper(release);
        attempt.target = release;
        evidence('build');
        if (!split && state.previous?.port === release.port) {
          attempt.beforeBuildStop = await confirmOffTraffic(old, state.previous);
          run('systemctl', ['disable', '--now', state.previous.unit]);
        }
        // Build is deliberately before the content fence, task pause and migration.
        run('sudo', ['-u', 'geosub', '--', 'bash', '-c', 'cd "$1" && npm ci --omit=dev', 'backend', path.join(dir, 'geosub-backend')]);
        user(release, 'npm', ['ci']);
        user(release, 'npx', ['prisma', 'generate']);
        user(release, 'npm', ['run', 'build']);
        release.buildId = fs.readFileSync(path.join(release.app, '.next/BUILD_ID'), 'utf8').trim();
        if (!split) release.assets = retainAssets(path.join(release.app, '.next/static'), assets);
        run('chown', ['-R', 'root:geosub', dir]);
        fs.mkdirSync(path.join(release.app, '.next/cache'), {
          recursive: true
        });
        if (split) run('chmod', ['-R', 'go-w', dir]);
        else run('chown', ['-R', 'geosub:geosub', path.join(release.app, '.next/cache')]);
      }
      validateTaskUnits(release);
      // Reject a missing exact rollback contract before closing content or pausing tasks.
      evidence('content_rollback_preflight');
      contentGate(old, ['check-rollback', '--from-root', release.dir, '--to-root', old.dir, '--policy', path.join(here, 'rolling-content-compatibility.json')]);
      if (split?.prepare) {
        attempt.proof = buildProof(ctx, id, release);
        evidence('prepared', 'succeeded');
        console.log('Prepared web attempt ' + id + ' for ' + commit + '. Traffic unchanged.');
      } else {
        if (split?.ref) {
          const window = writerWindow();
          try {
            window.precheck();
          } catch (error) {
            if (error.code === 'WINDOW_SHORT') attempt.untouchedWindowRefusal = true;
            throw error;
          }
          // Burn the reference under rolling.lock before the first side effect.
          consumePrepared(root, split.ref, id);
          await vacatePreparedSlot(release);
          release.assets = retainAssets(path.join(release.app, '.next/static'), assets);
          run('chown', ['-R', 'geosub:geosub', path.join(release.app, '.next/cache')]);
          // A manager reload can redraw NEXT. Keep the earlier bound as well.
          pauseWriters(window);
        } else if (controlled) pauseWriters();
        evidence('content_fence');
        contentGate(old, ['upgrade']);
        contentGate(old, ['verify-closed', '--production']);
        await executeMigrationPlan(databasePlan, {
          pause: pauseTimers,
          backup: async () => {
            evidence('backup');
            script(release, 'db-backup.sh');
            const backupDir = env.GEOSUB_BACKUP_DIR || '/opt/geosub/backups';
            const backups = fs.readdirSync(backupDir).filter(x => x.startsWith(`${env.GEOSUB_DB_NAME || 'geosub_app'}_`) && x.endsWith('.dump')).sort();
            if (!backups.length) throw Error('No verified backup');
            attempt.backup = path.join(backupDir, backups.at(-1));
            run('sha256sum', ['-c', attempt.backup + '.sha256']);
          },
          migrate: async () => {
            evidence('migrate');
            script(release, 'db-apply-sql.sh', ['schema']);
            user(release, 'node', ['scripts/prepare-prisma-baseline.cjs']);
            user(release, 'npx', ['prisma', 'migrate', 'deploy']);
          },
          skipped: reason => { evidence('migration_skipped', 'running', reason); console.log(`Database migration skipped: ${reason}`); }
        });
        if (!databasePlan.required && !fs.existsSync(path.join(root, 'collector-state.json'))) await pauseTimers(['geosub-collector-jobs.timer']);
        waitForCollectorBatch();
        script(release, 'db-smoke-check.sh');
        user(release, 'npm', ['run', 'sync:logos']);
        evidence('candidate_start');
      }
    } else {
      const opt = Object.fromEntries(Array.from({
        length: args.length / 2
      }, (_, i) => [args[i * 2], args[i * 2 + 1]]));
      const ref = opt['--attempt'];
      if (!/^\d{8}T\d{6}Z(?:-\d{3})?$/.test(ref || '') || opt['--confirm'] !== ref || Object.keys(opt).length !== 2) throw Error('Explicit --attempt ID --confirm ID required');
      const prior = json(path.join(root, 'attempts', ref, 'rolling.json'));
      if (prior.status !== 'succeeded' || !['upgrade', 'finalize'].includes(prior.operation) || old.id !== prior.target?.id || state.previous?.id !== prior.previous?.id) throw Error('Stale or already rolled-back attempt');
      if (prior.migration?.required !== false) {
        if (!prior.backup) throw Error('Rollback backup missing');
        run('sha256sum', ['-c', prior.backup + '.sha256']);
      }
      attempt.target = prior.previous;
      attempt.backup = prior.backup;
      identity(attempt.target);
      validateTaskUnits(attempt.target);
      if (controlled) pauseWriters();
      waitForCollectorBatch();
      evidence('content_fence');
      rollbackFence(old, attempt.target);
    }
    if (!split?.prepare) {
      verifyWriters(true);
      await switchWithPrices(old, attempt.target, false, (receipt, verifyLease, confirmTarget) => {
        collectorAdmission?.assertHeld();
        verifyWriters(true);
        attempt.priceCheck = receipt;
        evidence('switch');
        return proxySwitch(attempt.target, verifyLease, confirmTarget, () => {
          collectorAdmission?.assertHeld();
          switched = true;
        });
      });
      await proxyHealth(attempt.target);
      point(attempt.target.dir);
      taskUnits(attempt.target);
      verifyWriters(true);
      if (schedule) schedule.restore();
      else restoreTimers();
      collectorAdmission?.assertHeld();
      evidence('post_deploy');
      run('bash', [path.join(here, 'post-deploy-check.sh')], {
        env: envFor(attempt.target),
        ...(schedule ? { timeout: schedule.gateBudget() } : {})
      });
      evidence('post_deploy_verified');
      state = {
        active: attempt.target,
        previous: old
      };
      collectorAdmission?.assertHeld();
      // A previously occupied build slot was already disabled before build.
      // Only the original third (adopted) slot can still require cleanup.
      const previous = beforeState.previous;
      if (previous && ![old.id, attempt.target.id].includes(previous.id) && previous.port !== attempt.target.port) {
        if (previous.unit === old.unit || previous.port === old.port) throw Error('Cannot retire retained slot');
        attempt.beforeCleanup = await confirmOffTraffic(attempt.target, previous);
        run('systemctl', ['disable', '--now', previous.unit]);
      }
      verifyWriters(false);
      collectorAdmission?.assertHeld();
      record(attempt.target);
      verifyWriters(false);
      evidence('complete', 'succeeded');
      if (schedule) fs.unlinkSync(holdFile);
      console.log(`Release ${attempt.target.version} ${operation} verified; previous build retained.`);
    }
  }
} catch (error) {
  console.error(error.message);
  if (attempt) {
    // Recovery writes its own steps into the same rolling.json.
    attempt.failureStep = attempt.step;
    let recovered = !drain.blocked;
    try {
      // Re-close even partially restored timers before any automatic
      // reverse switch. An uncertain queue or clock forbids that switch.
      if (schedule) {
        attempt.manualHold = true;
        schedule.stop();
        verifyWriters(true);
        collectorAdmission?.assertHeld();
      }
      if (switched && recovered) {
        rollbackFence(attempt.target, old);
        await switchWithPrices(attempt.target, old, true, (receipt, verifyLease, confirmTarget) => {
          collectorAdmission?.assertHeld();
          verifyWriters(true);
          attempt.recoveryPriceCheck = receipt;
          evidence('recovery_switch');
          return proxySwitch(old, verifyLease, confirmTarget, () => collectorAdmission?.assertHeld());
        });
        await proxyHealth(old);
        point(old.dir);
        taskUnits(old);
        verifyWriters(true);
        state = beforeState;
        record(old);
      }
    } catch (recovery) {
      recovered = false;
      console.error(`Recovery requires attention: ${recovery.message}`);
      attempt.recoveryFailure = attempt.step;
    }
    try {
      if (!schedule && (paused || switched)) restoreTimers();
      if (recovered && attempt.operation !== 'prepare' && attempt.target && attempt.target.id !== old.id && operation === 'upgrade' && fs.existsSync('/etc/systemd/system/' + attempt.target.unit)) {
        attempt.beforeCandidateStop = await confirmOffTraffic(old, attempt.target);
        run('systemctl', ['disable', '--now', attempt.target.unit]);
      }
    } catch (cleanup) {
      recovered = false;
      console.error(`Recovery cleanup requires attention: ${cleanup.message}`);
    }
    if (schedule) {
      attempt.routeRecovery = !switched ? 'not-switched' : recovered ? 'verified' : 'incomplete';
      recovered = false; // scheduling stays closed, even when the old route was restored
      console.error('Scheduled writes require manual review; keep external writers blocked');
    }
    evidence(attempt.step, 'failed', `${error.message}; recovery=${recovered ? 'verified' : 'incomplete'}`);
  }
  process.exitCode = 1;
} finally {
  try { collectorAdmission?.release(); } finally {
    if (lock) fs.rmdirSync(path.join(root, 'rolling.lock'));
  }
}
