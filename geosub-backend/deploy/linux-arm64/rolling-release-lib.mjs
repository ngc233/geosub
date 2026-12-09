import contentContract from './content-release-contract.cjs';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, lstatSync, statSync, readlinkSync, realpathSync, existsSync, mkdirSync, copyFileSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
export const timers = ['exchange-rate-sync', 'price-pipeline', 'collector-jobs', 'discovery-scan', 'analytics-aggregation', 'operations-brief', 'db-backup', 'event-retention'].map(x => `geosub-${x}.timer`);
export const optionalGrowthTimers = ['growth-bing-shadow', 'growth-google-shadow'].map(x => `geosub-${x}.timer`);

export function isMaskedSystemdUnit(unitPath) {
  let st;
  try {
    st = lstatSync(unitPath);
  } catch {
    return false;
  }
  if (st.isSymbolicLink()) {
    const rawTarget = readlinkSync(unitPath);
    const resolvedTarget = resolve(dirname(unitPath), rawTarget);
    if (rawTarget === '/dev/null' || resolvedTarget === '/dev/null') return true;
    try {
      if (realpathSync(unitPath) === '/dev/null') return true;
      const targetStat = statSync(unitPath);
      return targetStat.isFile() && targetStat.size === 0;
    } catch {
      return true;
    }
  }
  return st.isFile() && st.size === 0;
}

export function isInstalledUnmaskedUnit(unitPath, runtimeUnitPath = null) {
  if (runtimeUnitPath && isMaskedSystemdUnit(runtimeUnitPath)) return false;
  let st;
  try {
    st = lstatSync(unitPath);
  } catch {
    return false;
  }
  if (isMaskedSystemdUnit(unitPath)) return false;
  if (st.isSymbolicLink()) {
    try {
      return statSync(unitPath).isFile();
    } catch {
      return false;
    }
  }
  return st.isFile();
}

export function installedOptionalTimers(
  systemdDir = '/etc/systemd/system',
  runtimeSystemdDir = systemdDir === '/etc/systemd/system' ? '/run/systemd/system' : null,
) {
  return optionalGrowthTimers.filter(timer => {
    const service = timer.replace('.timer', '.service');
    return (
      isInstalledUnmaskedUnit(
        join(systemdDir, timer),
        runtimeSystemdDir ? join(runtimeSystemdDir, timer) : null,
      ) &&
      isInstalledUnmaskedUnit(
        join(systemdDir, service),
        runtimeSystemdDir ? join(runtimeSystemdDir, service) : null,
      )
    );
  });
}

export function managedTimers(
  systemdDir = '/etc/systemd/system',
  runtimeSystemdDir = systemdDir === '/etc/systemd/system' ? '/run/systemd/system' : null,
) {
  return [...timers, ...installedOptionalTimers(systemdDir, runtimeSystemdDir)];
}
export const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
export function parseUpgradeCommit(args) {
  if (args.length !== 2 || args[0] !== '--commit' || typeof args[1] !== 'string' || args[1].length !== 40 || !/^[a-f0-9]{40}$/.test(args[1])) {
    throw Error('Upgrade requires --commit with an exact 40-character candidate SHA');
  }
  return args[1];
}
export function verifyUpgradeCommit(expected, fetched) {
  parseUpgradeCommit(['--commit', expected]);
  if (fetched !== expected) throw Error(`Candidate commit mismatch: expected ${expected}; fetched ${fetched}`);
  return fetched;
}
export function atomic(file, text, mode = 0o600) {
  mkdirSync(dirname(file), {
    recursive: true
  });
  const temp = `${file}.pending-${process.pid}`;
  writeFileSync(temp, text, {
    mode
  });
  renameSync(temp, file);
}
export function safePath(p) {
  if (!/^\/[a-zA-Z0-9_./-]+$/.test(p) || p.split('/').includes('..')) throw Error('Unsafe absolute deployment path');
  return p;
}
export function files(root, prefix = '') {
  return readdirSync(join(root, prefix)).flatMap(name => {
    const rel = join(prefix, name),
      s = lstatSync(join(root, rel));
    if (s.isSymbolicLink()) throw Error('Symbolic link in static assets');
    return s.isDirectory() ? files(root, rel) : [rel];
  });
}
export function retainAssets(source, target) {
  const entries = files(source);
  if (!entries.length) throw Error('Empty static asset set');
  for (const file of entries) {
    const from = join(source, file),
      to = join(target, file);
    if (existsSync(to) && digest(from) !== digest(to)) throw Error(`Static asset collision: ${file}`);
  }
  for (const file of entries) {
    const from = join(source, file),
      to = join(target, file);
    if (!existsSync(to)) {
      mkdirSync(dirname(to), {
        recursive: true,
        mode: 0o755
      });
      copyFileSync(from, to);
    }
  }
  return entries.map(file => ({
    file,
    hash: digest(join(source, file))
  }));
}
// Cloudflare edge ranges from https://www.cloudflare.com/ips/ (checked 2026-10-28).
// Only these peers may supply CF-Connecting-IP; direct-to-origin clients keep their
// own TCP address, so X-Real-IP is the visitor either way.
export const CLOUDFLARE_EDGE_RANGES = Object.freeze([
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'
]);
export function route(port, assets) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid release port');
  safePath(assets);
  return `# Managed by GeoSub rolling-v1. Include inside this site's server block only.
${CLOUDFLARE_EDGE_RANGES.map(range => `set_real_ip_from ${range};`).join('\n')}
real_ip_header CF-Connecting-IP;
location ^~ /_next/static/ {
  alias ${assets}/;
  add_header Cache-Control "public, max-age=31536000, immutable";
}
location ^~ / {
  proxy_pass http://127.0.0.1:${port};
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header REMOTE-HOST $remote_addr;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection $http_connection;
  proxy_set_header X-Forwarded-Port $server_port;
  proxy_set_header X-Forwarded-Host $host;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_http_version 1.1;
  proxy_hide_header X-Geosub-Release;
  add_header X-Geosub-Release "${port}" always;
  proxy_buffering off;
  proxy_cache off;
}
`;
}
export function checkMigrationChanges(changes, approved) {
  for (const row of changes) {
    if (!(row.path.startsWith('geosub-backend/sql/') && !row.path.startsWith('geosub-backend/sql/isolated/') && row.path.endsWith('.sql')) && !row.path.startsWith('ai-price-site/prisma/migrations/')) continue;
    if (row.status !== 'A' || approved[row.path] !== row.hash) throw Error(`Unapproved or non-additive migration: ${row.path}`);
  }
}

/** Legacy boolean API; v2 callers must also enforce the per-target capability plan. */
export function contentRollbackCompatible(from, to, policy) {
  return contentContract.rollbackPlan(from, to, policy).mode === 'audited-compatible-readers';
}

/** Normalize both new templates and retained legacy units during rollback. */
export function taskUnitText(source, releaseRoot, controlRoot) {
  safePath(releaseRoot); safePath(controlRoot);
  return normalizeTaskLaunch(source).replaceAll('/opt/geosub/geosub-backend', `${releaseRoot}/geosub-backend`)
    .replaceAll('/opt/geosub/ai-price-site', `${releaseRoot}/ai-price-site`)
    .replace('[Service]', '[Service]\nEnvironment=GEOSUB_ENV_FILE=' + controlRoot + '/task.env');
}
export function normalizeTaskLaunch(source) {
  return source.replace(/^ExecStart=(\/\S+\.sh)(?=\s|$)/gm, 'ExecStart=/bin/bash $1')
    .replace(/ -- (\/\S+\.sh)(?=\s|$)/g, ' -- /bin/bash $1')
;
}
export function taskLaunch(text) {
  const commands = [...text.matchAll(/^ExecStart=(.+)$/gm)];
  if (commands.length !== 1) throw Error('Exactly one task ExecStart required');
  const args = commands[0][1].trim().split(/\s+/);
  const scripts = args.filter((arg, i) => {
    if (!arg.endsWith('.sh')) return false;
    safePath(arg);
    if (!['/bin/bash', 'bash'].includes(args[i-1])) throw Error('Task shell script must use explicit Bash');
    return true;
  });
  if (!scripts.length) throw Error('Task audit wrapper missing');
  return {user: text.match(/^User=(.+)$/m)?.[1] || 'root', executable: args[0], scripts};
}

// systemctl is-active exits nonzero for an executing Type=oneshot service.
// Only terminal states are safe; unknown states fail closed.
export const taskIsBusy = state => !['inactive', 'failed'].includes(state);

function parseEnvTokens(raw) {
  const tokens = [];
  const rx = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = rx.exec(raw)) !== null) {
    tokens.push(m[1] ?? m[2] ?? m[3]);
  }
  return tokens;
}

export function effectiveSystemdService(baseUnitText, dropIns = []) {
  const layers = [
    { name: '00-base.service', text: baseUnitText },
    ...[...dropIns].sort((a, b) => a.name.localeCompare(b.name)),
  ];
  let execStarts = [];
  let workingDirectory = '';
  let envEntries = [];

  for (const layer of layers) {
    let section = '';
    for (const rawLine of layer.text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith(';')) continue;
      const secMatch = line.match(/^\[([^\]]+)\]$/);
      if (secMatch) {
        section = secMatch[1];
        continue;
      }
      if (section !== 'Service') continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim();
      if (key === 'ExecStart') {
        if (!val) execStarts = [];
        else execStarts.push(val);
      } else if (key === 'WorkingDirectory') {
        workingDirectory = val;
      } else if (key === 'Environment') {
        if (!val) envEntries = [];
        else envEntries.push(...parseEnvTokens(val));
      }
    }
  }

  const envMap = new Map();
  for (const entry of envEntries) {
    const eq = entry.indexOf('=');
    if (eq > 0) envMap.set(entry.slice(0, eq), entry.slice(eq + 1));
  }

  return {
    execStarts,
    workingDirectory,
    envFile: envMap.get('GEOSUB_ENV_FILE') || '',
  };
}

export function isCanonicalLiveServiceState(
  effective,
  expectedBaseUnitText,
  liveDir,
  controlRoot,
) {
  safePath(liveDir);
  safePath(controlRoot);
  const expected = effectiveSystemdService(expectedBaseUnitText, []);
  if (expected.execStarts.length !== 1 || !expected.workingDirectory) return false;
  if (effective.execStarts.length !== 1) return false;
  if (effective.execStarts[0] !== expected.execStarts[0]) return false;
  if (effective.workingDirectory !== expected.workingDirectory) return false;
  if (effective.envFile !== `${controlRoot}/task.env` || expected.envFile !== `${controlRoot}/task.env`) {
    return false;
  }
  if (
    effective.workingDirectory !== liveDir &&
    !effective.workingDirectory.startsWith(`${liveDir}/`)
  ) {
    return false;
  }
  const cmd = effective.execStarts[0];
  if (
    cmd.includes('/opt/geosub/geosub-backend/') ||
    cmd.includes('/opt/geosub/ai-price-site/')
  ) {
    return false;
  }
  try {
    const launch = taskLaunch(`[Service]\nExecStart=${cmd}\n`);
    return launch.scripts.every(script => script.startsWith(`${liveDir}/`));
  } catch {
    return false;
  }
}

export function liveSlotDropInText(normalizedUnitText, liveDir, controlRoot) {
  safePath(liveDir);
  safePath(controlRoot);
  const base = effectiveSystemdService(normalizedUnitText, []);
  if (base.execStarts.length !== 1 || !base.workingDirectory) {
    throw Error('Normalized task unit must define WorkingDirectory and a single ExecStart');
  }
  return [
    '[Service]',
    `Environment=GEOSUB_ENV_FILE=${controlRoot}/task.env`,
    `WorkingDirectory=${base.workingDirectory}`,
    'ExecStart=',
    `ExecStart=${base.execStarts[0]}`,
    '',
  ].join('\n');
}

function collectSystemdDropIns(systemdDir, unit, runtimeSystemdDir = null) {
  // In systemd, drop-ins across /run/systemd/system/<unit>.d and /etc/systemd/system/<unit>.d
  // merge by filename, with /etc overriding /run on identical filenames.
  const byName = new Map();
  for (const baseDir of [runtimeSystemdDir, systemdDir]) {
    if (!baseDir) continue;
    const dir = join(baseDir, `${unit}.d`);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter(n => n.endsWith('.conf')).sort()) {
      const full = join(dir, name);
      if (isMaskedSystemdUnit(full)) {
        byName.set(name, { name, text: '' });
      } else {
        byName.set(name, { name, text: readFileSync(full, 'utf8') });
      }
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function planTemporaryLiveDropIn({
  systemdDir = '/etc/systemd/system',
  runtimeSystemdDir = systemdDir === '/etc/systemd/system' ? '/run/systemd/system' : null,
  unit,
  baseUnitText,
  liveDir,
  controlRoot,
}) {
  safePath(systemdDir);
  if (runtimeSystemdDir) safePath(runtimeSystemdDir);
  safePath(liveDir);
  safePath(controlRoot);
  const dropInDir = join(systemdDir, `${unit}.d`);
  const tempName = '20-live-slot.conf';
  const tempPath = join(dropInDir, tempName);
  const confs = collectSystemdDropIns(systemdDir, unit, runtimeSystemdDir);
  const otherConfs = confs.filter(c => c.name !== tempName);
  const withoutTemp = effectiveSystemdService(baseUnitText, otherConfs);

  if (isCanonicalLiveServiceState(withoutTemp, baseUnitText, liveDir, controlRoot)) {
    return {
      action: existsSync(tempPath) ? 'remove' : 'clean',
      dropInDir,
      tempPath,
      dropInText: null,
      effective: withoutTemp,
    };
  }

  const dropInText = liveSlotDropInText(baseUnitText, liveDir, controlRoot);
  const withTemp = effectiveSystemdService(baseUnitText, [
    ...otherConfs,
    { name: tempName, text: dropInText },
  ]);
  if (!isCanonicalLiveServiceState(withTemp, baseUnitText, liveDir, controlRoot)) {
    throw Error(`Conflicting systemd drop-in override on ${unit}; effective ExecStart cannot match template under ${liveDir}`);
  }
  return {
    action: 'retain',
    dropInDir,
    tempPath,
    dropInText,
    effective: withTemp,
  };
}

export function reconcileTemporaryLiveDropIn(options) {
  // Always validate completely in memory BEFORE mutating any file on disk.
  const plan = planTemporaryLiveDropIn(options);
  if (plan.action === 'remove') {
    rmSync(plan.tempPath, { force: true });
    if (existsSync(plan.dropInDir) && readdirSync(plan.dropInDir).length === 0) {
      rmSync(plan.dropInDir, { recursive: true, force: true });
    }
    return { action: 'removed', effective: plan.effective };
  }
  if (plan.action === 'clean') {
    return { action: 'clean', effective: plan.effective };
  }
  atomic(plan.tempPath, plan.dropInText, 0o644);
  return { action: 'retained', effective: plan.effective };
}
