import contentContract from './content-release-contract.cjs';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, lstatSync, statSync, readlinkSync, realpathSync, existsSync, mkdirSync, copyFileSync, renameSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
export const timers = ['exchange-rate-sync', 'price-pipeline', 'collector-jobs', 'discovery-scan', 'analytics-aggregation', 'operations-brief', 'db-backup', 'event-retention'].map(x => `geosub-${x}.timer`);
export const optionalGrowthTimers = ['growth-bing-shadow', 'growth-google-shadow'].map(x => `geosub-${x}.timer`);

const asciiCompare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function systemdSearchDirs(
  systemdDir = '/etc/systemd/system',
  runtimeSystemdDir = undefined,
  searchDirs = null,
) {
  let rawDirs;
  if (Array.isArray(searchDirs) && searchDirs.length > 0) {
    rawDirs = searchDirs;
  } else if (Array.isArray(systemdDir)) {
    rawDirs = systemdDir;
  } else if (typeof systemdDir === 'string' && systemdDir.endsWith('/etc/systemd/system')) {
    const prefix = systemdDir.slice(0, -'/etc/systemd/system'.length);
    const runDir =
      runtimeSystemdDir === null
        ? null
        : runtimeSystemdDir !== undefined
          ? runtimeSystemdDir
          : `${prefix}/run/systemd/system`;
    rawDirs = [
      systemdDir,
      runDir,
      `${prefix}/usr/local/lib/systemd/system`,
      `${prefix}/usr/lib/systemd/system`,
      `${prefix}/lib/systemd/system`,
    ];
  } else {
    rawDirs = [systemdDir, runtimeSystemdDir || null];
  }

  const out = [];
  const seenPhysical = new Set();
  for (const dir of rawDirs) {
    if (!dir) continue;
    const normalized = resolve(dir);
    let physicalKey = normalized;
    try {
      if (existsSync(normalized)) physicalKey = realpathSync(normalized);
    } catch {}
    if (seenPhysical.has(physicalKey)) continue;
    seenPhysical.add(physicalKey);
    out.push(normalized);
  }
  return out;
}

function classifySystemdEntry(entryPath) {
  let st;
  try {
    st = lstatSync(entryPath);
  } catch {
    return { kind: 'missing', path: entryPath, resolvedPath: null };
  }
  if (st.isSymbolicLink()) {
    let cur = entryPath;
    for (let hop = 0; hop < 16; hop++) {
      let rawTarget;
      try {
        rawTarget = readlinkSync(cur);
      } catch {
        return { kind: 'dangling', path: entryPath, resolvedPath: null };
      }
      const nextPath = resolve(dirname(cur), rawTarget);
      if (rawTarget === '/dev/null' || nextPath === '/dev/null' || nextPath.endsWith('/dev/null')) {
        return { kind: 'masked', path: entryPath, resolvedPath: '/dev/null' };
      }
      let nextStat;
      try {
        nextStat = lstatSync(nextPath);
      } catch {
        return { kind: 'dangling', path: entryPath, resolvedPath: null };
      }
      if (nextStat.isSymbolicLink()) {
        cur = nextPath;
        continue;
      }
      if (nextStat.isDirectory()) {
        return { kind: 'directory', path: entryPath, resolvedPath: nextPath };
      }
      if (nextStat.isCharacterDevice()) {
        return { kind: 'masked', path: entryPath, resolvedPath: nextPath };
      }
      if (nextStat.isFile()) {
        return nextStat.size === 0
          ? { kind: 'masked', path: entryPath, resolvedPath: nextPath }
          : { kind: 'regular', path: entryPath, resolvedPath: nextPath };
      }
      return { kind: 'other', path: entryPath, resolvedPath: nextPath };
    }
    return { kind: 'dangling', path: entryPath, resolvedPath: null };
  }
  if (st.isCharacterDevice()) {
    return { kind: 'masked', path: entryPath, resolvedPath: entryPath };
  }
  if (st.isDirectory()) {
    return { kind: 'directory', path: entryPath, resolvedPath: entryPath };
  }
  if (st.isFile()) {
    return st.size === 0
      ? { kind: 'masked', path: entryPath, resolvedPath: entryPath }
      : { kind: 'regular', path: entryPath, resolvedPath: entryPath };
  }
  return { kind: 'other', path: entryPath, resolvedPath: entryPath };
}

export function isMaskedSystemdUnit(unitPath) {
  return classifySystemdEntry(unitPath).kind === 'masked';
}

export function resolveLoadedSystemdUnit(searchDirs, unitName) {
  for (const dir of searchDirs) {
    const candidate = join(dir, unitName);
    const entry = classifySystemdEntry(candidate);
    if (entry.kind === 'masked') {
      return { state: 'masked', path: candidate, resolvedPath: entry.resolvedPath, dir };
    }
    if (entry.kind === 'regular') {
      return { state: 'loaded', path: candidate, resolvedPath: entry.resolvedPath, dir };
    }
  }
  return { state: 'missing', path: null, resolvedPath: null, dir: null };
}

export function isInstalledUnmaskedUnit(unitPathOrDirs, runtimeUnitPath = null) {
  if (Array.isArray(unitPathOrDirs)) {
    return resolveLoadedSystemdUnit(unitPathOrDirs, runtimeUnitPath).state === 'loaded';
  }
  const candidates = [unitPathOrDirs, ...(runtimeUnitPath ? [runtimeUnitPath] : [])];
  for (const candidate of candidates) {
    const entry = classifySystemdEntry(candidate);
    if (entry.kind === 'masked') return false;
    if (entry.kind === 'regular') return true;
  }
  return false;
}

export function installedOptionalTimers(
  systemdDir = '/etc/systemd/system',
  runtimeSystemdDir = undefined,
  searchDirs = null,
) {
  const dirs = systemdSearchDirs(systemdDir, runtimeSystemdDir, searchDirs);
  return optionalGrowthTimers.filter(timer => {
    const service = timer.replace('.timer', '.service');
    return (
      resolveLoadedSystemdUnit(dirs, timer).state === 'loaded' &&
      resolveLoadedSystemdUnit(dirs, service).state === 'loaded'
    );
  });
}

export function managedTimers(
  systemdDir = '/etc/systemd/system',
  runtimeSystemdDir = undefined,
  searchDirs = null,
) {
  return [...timers, ...installedOptionalTimers(systemdDir, runtimeSystemdDir, searchDirs)];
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

function parseSystemdLogicalLines(text) {
  const rawLines = text.split(/\r?\n/);
  const logical = [];
  let continuation = null;
  let bomChecked = false;

  for (let raw of rawLines) {
    if (!bomChecked) {
      if (raw.startsWith('\uFEFF')) raw = raw.slice(1);
      bomChecked = true;
    }
    const trimmedLeading = raw.replace(/^[ \t]+/, '');
    if (trimmedLeading.startsWith('#') || trimmedLeading.startsWith(';')) {
      continue;
    }
    const combined = continuation !== null ? continuation + raw : raw;
    let escaped = false;
    for (let i = 0; i < combined.length; i++) {
      if (escaped) escaped = false;
      else if (combined[i] === '\\') escaped = true;
    }
    if (escaped) {
      continuation = `${combined.slice(0, -1)} `;
    } else {
      continuation = null;
      const trimmed = combined.trim();
      if (trimmed) logical.push(trimmed);
    }
  }
  if (continuation !== null) {
    const trimmed = continuation.trim();
    if (trimmed) logical.push(trimmed);
  }
  return logical;
}

function unescapeSystemdChar(str, idx) {
  const ch = str[idx];
  if (ch === undefined) return { ok: false };
  const simple = {
    a: '\x07',
    b: '\b',
    f: '\f',
    n: '\n',
    r: '\r',
    t: '\t',
    v: '\v',
    '\\': '\\',
    '"': '"',
    "'": "'",
    s: ' ',
    ' ': ' ',
  };
  if (Object.hasOwn(simple, ch)) return { ok: true, value: simple[ch], next: idx + 1 };
  if (ch === 'x') {
    const hex = str.slice(idx + 1, idx + 3);
    if (!/^[0-9a-fA-F]{2}$/.test(hex)) return { ok: false };
    return { ok: true, value: String.fromCodePoint(parseInt(hex, 16)), next: idx + 3 };
  }
  if (ch === 'u') {
    const hex = str.slice(idx + 1, idx + 5);
    if (!/^[0-9a-fA-F]{4}$/.test(hex)) return { ok: false };
    return { ok: true, value: String.fromCodePoint(parseInt(hex, 16)), next: idx + 5 };
  }
  if (ch === 'U') {
    const hex = str.slice(idx + 1, idx + 9);
    if (!/^[0-9a-fA-F]{8}$/.test(hex)) return { ok: false };
    const cp = parseInt(hex, 16);
    if (cp > 0x10ffff) return { ok: false };
    return { ok: true, value: String.fromCodePoint(cp), next: idx + 9 };
  }
  if (/[0-7]/.test(ch)) {
    const oct = str.slice(idx, idx + 3);
    if (!/^[0-7]{3}$/.test(oct)) return { ok: false };
    return { ok: true, value: String.fromCodePoint(parseInt(oct, 8)), next: idx + 3 };
  }
  return { ok: false };
}

function parseSystemdWords(raw) {
  const words = [];
  let i = 0;
  const n = raw.length;
  while (i < n) {
    while (i < n && /\s/.test(raw[i])) i++;
    if (i >= n) break;
    let quote = null;
    if (raw[i] === '"' || raw[i] === "'") {
      quote = raw[i];
      i++;
    }
    let word = '';
    let closed = quote === null;
    while (i < n) {
      const c = raw[i];
      if (quote !== null) {
        if (c === quote) {
          i++;
          closed = true;
          if (i < n && !/\s/.test(raw[i])) return { words: [], invalid: true };
          break;
        }
        if (c === '\\') {
          const esc = unescapeSystemdChar(raw, i + 1);
          if (!esc.ok) return { words: [], invalid: true };
          word += esc.value;
          i = esc.next;
          continue;
        }
        word += c;
        i++;
      } else {
        if (/\s/.test(c)) break;
        if (c === '"' || c === "'") return { words: [], invalid: true };
        if (c === '\\') {
          const esc = unescapeSystemdChar(raw, i + 1);
          if (!esc.ok) return { words: [], invalid: true };
          word += esc.value;
          i = esc.next;
          continue;
        }
        word += c;
        i++;
      }
    }
    if (!closed) return { words: [], invalid: true };
    words.push(word);
  }
  return { words, invalid: false };
}

function expandDeterministicSpecifiers(str) {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '%') {
      if (str[i + 1] === '%') {
        out += '%';
        i++;
        continue;
      }
      return { value: str, unresolved: true };
    }
    out += str[i];
  }
  return { value: out, unresolved: false };
}

function parseSystemdEnvFile(content) {
  // Mirrors systemd src/basic/env-file.c parse_env_file_internal state machine.
  const entries = [];
  let hasInvalidKey = false;
  let state = 'PRE_KEY';
  let key = '';
  let value = '';
  let lastKeyWs = -1;
  let lastValWs = -1;
  const isWs = c => c === ' ' || c === '\t';
  const isNl = c => c === '\n' || c === '\r';
  const pushEntry = () => {
    const cleanKey = lastKeyWs >= 0 ? key.slice(0, lastKeyWs) : key;
    const cleanVal = state === 'VALUE' && lastValWs >= 0 ? value.slice(0, lastValWs) : value;
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(cleanKey)) {
      entries.push([cleanKey, cleanVal]);
    } else {
      hasInvalidKey = true;
    }
    key = '';
    value = '';
    lastKeyWs = -1;
    lastValWs = -1;
  };

  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    if (c === '\0') return { entries: [], invalid: true };
    switch (state) {
      case 'PRE_KEY':
        if (c === '#' || c === ';') state = 'COMMENT';
        else if (!isWs(c) && !isNl(c)) {
          state = 'KEY';
          lastKeyWs = -1;
          key = c;
        }
        break;
      case 'KEY':
        if (isNl(c)) {
          state = 'PRE_KEY';
          key = '';
          lastKeyWs = -1;
        } else if (c === '=') {
          state = 'PRE_VALUE';
          lastValWs = -1;
        } else {
          if (!isWs(c)) lastKeyWs = -1;
          else if (lastKeyWs === -1) lastKeyWs = key.length;
          key += c;
        }
        break;
      case 'PRE_VALUE':
        if (isNl(c)) {
          pushEntry();
          state = 'PRE_KEY';
        } else if (c === "'") {
          state = 'SINGLE_QUOTE_VALUE';
        } else if (c === '"') {
          state = 'DOUBLE_QUOTE_VALUE';
        } else if (c === '\\') {
          state = 'VALUE_ESCAPE';
        } else if (!isWs(c)) {
          state = 'VALUE';
          value += c;
        }
        break;
      case 'VALUE':
        if (isNl(c)) {
          pushEntry();
          state = 'PRE_KEY';
        } else if (c === '\\') {
          state = 'VALUE_ESCAPE';
          lastValWs = -1;
        } else {
          if (!isWs(c)) lastValWs = -1;
          else if (lastValWs === -1) lastValWs = value.length;
          value += c;
        }
        break;
      case 'VALUE_ESCAPE':
        state = 'VALUE';
        if (!isNl(c)) value += c;
        break;
      case 'SINGLE_QUOTE_VALUE':
        if (c === "'") state = 'PRE_VALUE';
        else value += c;
        break;
      case 'DOUBLE_QUOTE_VALUE':
        if (c === '"') state = 'PRE_VALUE';
        else if (c === '\\') state = 'DOUBLE_QUOTE_VALUE_ESCAPE';
        else value += c;
        break;
      case 'DOUBLE_QUOTE_VALUE_ESCAPE':
        state = 'DOUBLE_QUOTE_VALUE';
        if (c === '"' || c === '\\' || c === '`' || c === '$') {
          value += c;
        } else if (c === '\r' && content[i + 1] === '\n') {
          i++;
        } else if (c !== '\n') {
          value += '\\' + c;
        }
        break;
      case 'COMMENT':
        if (c === '\\') state = 'COMMENT_ESCAPE';
        else if (isNl(c)) state = 'PRE_KEY';
        break;
      case 'COMMENT_ESCAPE':
        if (isNl(c)) state = 'PRE_KEY';
        else state = 'COMMENT';
        break;
    }
  }

  if (state === 'SINGLE_QUOTE_VALUE' || state === 'DOUBLE_QUOTE_VALUE' || state === 'DOUBLE_QUOTE_VALUE_ESCAPE') {
    return { entries, invalid: true };
  }
  if (state === 'PRE_VALUE' || state === 'VALUE' || state === 'VALUE_ESCAPE') {
    pushEntry();
  }
  return { entries, invalid: false, hasInvalidKey };
}

function globToRegExp(pattern) {
  let rx = '^';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') rx += '[^/]*';
    else if (c === '?') rx += '[^/]';
    else if ('\\^$.|+()[]{}'.includes(c)) rx += '\\' + c;
    else rx += c;
  }
  rx += '$';
  return new RegExp(rx);
}

function resolveEnvFilePaths(rawPath, envOptions = {}) {
  const { rootPrefix = '', isolatedTest = false } = envOptions;
  let mapped = rawPath;
  if (rootPrefix) {
    const resolvedRoot = resolve(rootPrefix);
    const resolvedRaw = resolve(rawPath);
    if (
      rawPath !== rootPrefix &&
      !rawPath.startsWith(`${rootPrefix}/`) &&
      resolvedRaw !== resolvedRoot &&
      !resolvedRaw.startsWith(`${resolvedRoot}/`)
    ) {
      mapped = join(rootPrefix, rawPath);
    }
  } else if (isolatedTest && rawPath === '/etc/geosub/geosub.env') {
    return { skippedIsolatedDefault: true, paths: [] };
  }

  const base = basename(mapped);
  if (base.includes('*') || base.includes('?')) {
    const parent = dirname(mapped);
    if (dirname(parent) !== dirname(parent) || parent.includes('*') || parent.includes('?')) {
      return { error: true, paths: [] };
    }
    if (!existsSync(parent)) return { skippedMissingGlob: true, paths: [] };
    const rx = globToRegExp(base);
    let matches;
    try {
      matches = readdirSync(parent).filter(name => !name.startsWith('.') && rx.test(name)).sort(asciiCompare);
    } catch {
      return { error: true, paths: [] };
    }
    return { paths: matches.map(name => join(parent, name)) };
  }
  return { paths: [mapped] };
}

function compileSystemdEnvironment({
  passEnvironment,
  envEntries,
  environmentFiles,
  unsetEnvironment,
  envOptions = {},
}) {
  const envMap = new Map();
  const passedFromManager = new Set();
  let envError = false;

  for (const name of passEnvironment) {
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      passedFromManager.add(name);
    }
  }

  for (const entry of envEntries) {
    const eq = entry.indexOf('=');
    if (eq <= 0) continue;
    const key = entry.slice(0, eq);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    const rawVal = entry.slice(eq + 1);
    const expanded = expandDeterministicSpecifiers(rawVal);
    if (key === 'GEOSUB_ENV_FILE' && expanded.unresolved) {
      envError = true;
    }
    envMap.set(key, expanded.value);
    passedFromManager.delete(key);
  }

  // Per systemd.exec(5), settings read from EnvironmentFile= override Environment=.
  for (const spec of environmentFiles) {
    const expandedPath = expandDeterministicSpecifiers(spec.path);
    if (expandedPath.unresolved || !expandedPath.value.startsWith('/')) {
      envError = true;
      continue;
    }
    const resolved = resolveEnvFilePaths(expandedPath.value, envOptions);
    if (resolved.error) {
      if (!spec.optional) envError = true;
      continue;
    }
    if (resolved.skippedIsolatedDefault || resolved.skippedMissingGlob) {
      continue;
    }
    if (resolved.paths.length === 0) {
      continue;
    }
    for (const filePath of resolved.paths) {
      let content;
      try {
        content = readFileSync(filePath, 'utf8');
      } catch {
        if (!spec.optional) envError = true;
        continue;
      }
      const parsed = parseSystemdEnvFile(content);
      if (parsed.invalid) {
        if (!spec.optional) envError = true;
        continue;
      }
      for (const [k, v] of parsed.entries) {
        envMap.set(k, v);
        passedFromManager.delete(k);
      }
    }
  }

  // Per systemd.exec(5), UnsetEnvironment= is applied as the final step after all sources.
  for (const item of unsetEnvironment) {
    const eq = item.indexOf('=');
    if (eq === -1) {
      envMap.delete(item);
      passedFromManager.delete(item);
    } else if (eq > 0) {
      const k = item.slice(0, eq);
      const v = item.slice(eq + 1);
      const expanded = expandDeterministicSpecifiers(v);
      if (k === 'GEOSUB_ENV_FILE' && (expanded.unresolved || passedFromManager.has(k))) {
        envError = true;
      }
      if (envMap.get(k) === expanded.value) {
        envMap.delete(k);
      }
    }
  }

  return {
    envFile: envMap.get('GEOSUB_ENV_FILE') || '',
    ambiguousPassEnv: passedFromManager.has('GEOSUB_ENV_FILE') && !envMap.has('GEOSUB_ENV_FILE'),
    envError,
  };
}

export function effectiveEnvFileFromSystemctlShow({
  passOut = '',
  envOut = '',
  envFilesOut = '',
  unsetOut = '',
  envOptions = {},
}) {
  const passParsed = parseSystemdWords(passOut);
  const envParsed = parseSystemdWords(envOut);
  const unsetParsed = parseSystemdWords(unsetOut);
  if (passParsed.invalid || envParsed.invalid || unsetParsed.invalid) {
    return { envFile: '', envError: true, ambiguousPassEnv: false };
  }
  const environmentFiles = [];
  const trimmedFiles = envFilesOut.trim();
  if (trimmedFiles) {
    const rx = /(.*?)\s*\(ignore_errors=(yes|no)\)/g;
    let matchedAny = false;
    let lastEnd = 0;
    let m;
    while ((m = rx.exec(trimmedFiles)) !== null) {
      matchedAny = true;
      const p = m[1].trim();
      if (!p) return { envFile: '', envError: true, ambiguousPassEnv: false };
      environmentFiles.push({ path: p, optional: m[2] === 'yes' });
      lastEnd = rx.lastIndex;
    }
    if (!matchedAny || trimmedFiles.slice(lastEnd).trim() !== '') {
      return { envFile: '', envError: true, ambiguousPassEnv: false };
    }
  }
  return compileSystemdEnvironment({
    passEnvironment: passParsed.words,
    envEntries: envParsed.words,
    environmentFiles,
    unsetEnvironment: unsetParsed.words,
    envOptions,
  });
}

export function effectiveSystemdService(baseUnitText, dropIns = [], envOptions = {}) {
  const layers = [
    { name: '00-base.service', text: baseUnitText },
    ...[...dropIns].sort((a, b) => asciiCompare(a.name, b.name)),
  ];
  let execStarts = [];
  const extraExecHooks = {
    ExecCondition: [],
    ExecStartPre: [],
    ExecStartPost: [],
    ExecReload: [],
    ExecStop: [],
    ExecStopPost: [],
  };
  let workingDirectory = '';
  let rootDirectory = '';
  let rootImage = '';
  let user = '';
  let group = '';
  let dynamicUser = '';
  let passEnvironment = [];
  let envEntries = [];
  let environmentFiles = [];
  let unsetEnvironment = [];
  let syntaxError = false;

  for (const layer of layers) {
    let section = '';
    for (const line of parseSystemdLogicalLines(layer.text)) {
      const secMatch = line.match(/^\[([^\]]+)\]$/);
      if (secMatch) {
        section = secMatch[1].trim();
        continue;
      }
      if (section !== 'Service') continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim();
      if (key === 'ExecStart') {
        if (!val) execStarts = [];
        else execStarts.push(val);
      } else if (Object.hasOwn(extraExecHooks, key)) {
        if (!val) extraExecHooks[key] = [];
        else extraExecHooks[key].push(val);
      } else if (key === 'WorkingDirectory') {
        workingDirectory = val;
      } else if (key === 'RootDirectory') {
        rootDirectory = val;
      } else if (key === 'RootImage') {
        rootImage = val;
      } else if (key === 'User') {
        user = val;
      } else if (key === 'Group') {
        group = val;
      } else if (key === 'DynamicUser') {
        dynamicUser = val;
      } else if (key === 'PassEnvironment') {
        if (!val) passEnvironment = [];
        else {
          const parsed = parseSystemdWords(val);
          if (parsed.invalid) syntaxError = true;
          else passEnvironment.push(...parsed.words);
        }
      } else if (key === 'Environment') {
        if (!val) envEntries = [];
        else {
          const parsed = parseSystemdWords(val);
          if (parsed.invalid) syntaxError = true;
          else envEntries.push(...parsed.words);
        }
      } else if (key === 'EnvironmentFile') {
        if (!val) environmentFiles = [];
        else {
          let optional = false;
          let rest = val;
          if (rest.startsWith('-') && !rest.startsWith('-\t') && !rest.startsWith('- ')) {
            optional = true;
            rest = rest.slice(1).trim();
          }
          const parsed = parseSystemdWords(rest);
          if (parsed.invalid || parsed.words.length !== 1) {
            syntaxError = true;
          } else {
            let fileArg = parsed.words[0];
            if (!optional && fileArg.startsWith('-')) {
              optional = true;
              fileArg = fileArg.slice(1);
            }
            if (!fileArg) syntaxError = true;
            else environmentFiles.push({ path: fileArg, optional });
          }
        }
      } else if (key === 'UnsetEnvironment') {
        if (!val) unsetEnvironment = [];
        else {
          const parsed = parseSystemdWords(val);
          if (parsed.invalid) syntaxError = true;
          else unsetEnvironment.push(...parsed.words);
        }
      }
    }
  }

  const compiledEnv = compileSystemdEnvironment({
    passEnvironment,
    envEntries,
    environmentFiles,
    unsetEnvironment,
    envOptions,
  });

  return {
    execStarts,
    extraExecHooks,
    workingDirectory,
    rootDirectory,
    rootImage,
    user,
    group,
    dynamicUser,
    envFile: compiledEnv.envFile,
    ambiguousPassEnv: compiledEnv.ambiguousPassEnv,
    envError: compiledEnv.envError,
    syntaxError,
  };
}

export function isCanonicalLiveServiceState(
  effective,
  expectedBaseUnitText,
  liveDir,
  controlRoot,
  envOptions = {},
) {
  safePath(liveDir);
  safePath(controlRoot);
  const expected = effectiveSystemdService(expectedBaseUnitText, [], envOptions);
  if (effective.syntaxError || effective.envError || effective.ambiguousPassEnv) return false;
  if (expected.syntaxError || expected.envError || expected.ambiguousPassEnv) return false;
  if (expected.execStarts.length !== 1 || !expected.workingDirectory) return false;
  if (effective.execStarts.length !== 1) return false;
  if (effective.execStarts[0] !== expected.execStarts[0]) return false;
  if (JSON.stringify(effective.extraExecHooks) !== JSON.stringify(expected.extraExecHooks)) return false;
  if (effective.workingDirectory !== expected.workingDirectory) return false;
  if (effective.rootDirectory !== expected.rootDirectory || effective.rootImage !== expected.rootImage) return false;
  if (
    effective.user !== expected.user ||
    effective.group !== expected.group ||
    effective.dynamicUser !== expected.dynamicUser
  ) {
    return false;
  }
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
  const base = effectiveSystemdService(normalizedUnitText, [], { isolatedTest: true });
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

export function expandSystemdDropInUnitNames(unitName, out = []) {
  const dot = unitName.lastIndexOf('.');
  if (dot <= 0 || dot === unitName.length - 1) return out;
  const stem = unitName.slice(0, dot);
  const unitType = unitName.slice(dot + 1);
  if (!out.includes(unitName)) out.push(unitName);

  const at = stem.indexOf('@');
  const isInstance = at > 0 && at < stem.length - 1;
  if (isInstance) {
    const templateName = `${stem.slice(0, at + 1)}.${unitType}`;
    expandSystemdDropInUnitNames(templateName, out);
  }

  const rawPrefix = at >= 0 ? stem.slice(0, at) : stem;
  const instance = isInstance ? stem.slice(at + 1) : null;
  const trimmedPrefix = rawPrefix.endsWith('-') ? rawPrefix.slice(0, -1) : rawPrefix;
  const dash = trimmedPrefix.lastIndexOf('-');
  if (dash > 0) {
    const nextPrefix = trimmedPrefix.slice(0, dash + 1);
    const built =
      instance !== null
        ? `${nextPrefix}@${instance}.${unitType}`
        : at >= 0
          ? `${nextPrefix}@.${unitType}`
          : `${nextPrefix}.${unitType}`;
    expandSystemdDropInUnitNames(built, out);
  }
  return out;
}

function discoverSystemdUnitAliases(dirs, unitName, unitType) {
  const aliases = new Set();
  for (const dir of dirs) {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const d of entries) {
      if (!d.isSymbolicLink() || d.name === unitName || !d.name.endsWith(`.${unitType}`)) continue;
      if (d.name.startsWith('.')) continue;
      try {
        const rawTarget = readlinkSync(join(dir, d.name));
        const loaded = resolveLoadedSystemdUnit(dirs, d.name);
        if (loaded.state !== 'loaded') continue;
        if (
          basename(rawTarget) === unitName ||
          (loaded.resolvedPath && basename(loaded.resolvedPath) === unitName)
        ) {
          aliases.add(d.name);
        }
      } catch {}
    }
  }
  return [...aliases].sort(asciiCompare);
}

export function collectSystemdDropIns(
  systemdDirOrDirs,
  unit,
  runtimeSystemdDirOrOptions = undefined,
) {
  let dirs;
  let ignorePaths = new Set();
  let overlayFiles = new Map();

  if (
    runtimeSystemdDirOrOptions &&
    typeof runtimeSystemdDirOrOptions === 'object' &&
    !Array.isArray(runtimeSystemdDirOrOptions)
  ) {
    dirs = systemdSearchDirs(
      systemdDirOrDirs,
      runtimeSystemdDirOrOptions.runtimeSystemdDir,
      runtimeSystemdDirOrOptions.searchDirs,
    );
    if (runtimeSystemdDirOrOptions.ignorePaths) {
      ignorePaths = new Set([...runtimeSystemdDirOrOptions.ignorePaths].map(p => resolve(p)));
    }
    if (runtimeSystemdDirOrOptions.overlayFiles) {
      overlayFiles = new Map(
        [...runtimeSystemdDirOrOptions.overlayFiles.entries()].map(([p, t]) => [resolve(p), t]),
      );
    }
  } else {
    dirs = systemdSearchDirs(systemdDirOrDirs, runtimeSystemdDirOrOptions);
  }

  const dot = unit.lastIndexOf('.');
  if (dot <= 0 || dot === unit.length - 1) return [];
  const unitType = unit.slice(dot + 1);
  const expandedNames = expandSystemdDropInUnitNames(unit);
  const aliases = discoverSystemdUnitAliases(dirs, unit, unitType);

  // Follow systemd src/shared/dropin.c (unit_file_find_dropin_dirs) directory priority order:
  // 1. Unit + template + dash-prefix hierarchy across search paths (/etc > /run > /usr/local/lib > /usr/lib > /lib)
  // 2. Unit aliases across search paths
  // 3. Top-level <type>.d (e.g. service.d) across search paths (lowest specificity)
  const dropInDirs = [];
  const seenDirs = new Set();
  const pushDropInDir = d => {
    const resolved = resolve(d);
    if (!seenDirs.has(resolved)) {
      seenDirs.add(resolved);
      dropInDirs.push(resolved);
    }
  };

  for (const baseDir of dirs) {
    for (const candidate of expandedNames) {
      pushDropInDir(join(baseDir, `${candidate}.d`));
    }
  }
  for (const alias of aliases) {
    const aliasExpanded = expandSystemdDropInUnitNames(alias);
    for (const baseDir of dirs) {
      for (const candidate of aliasExpanded) {
        pushDropInDir(join(baseDir, `${candidate}.d`));
      }
    }
  }
  for (const baseDir of dirs) {
    pushDropInDir(join(baseDir, `${unitType}.d`));
  }

  const seenNames = new Set();
  const activeDropIns = [];

  for (const dir of dropInDirs) {
    const candidateNames = new Set();
    try {
      if (existsSync(dir) && statSync(dir).isDirectory()) {
        for (const n of readdirSync(dir)) candidateNames.add(n);
      }
    } catch {}
    for (const overlayPath of overlayFiles.keys()) {
      if (dirname(overlayPath) === dir) {
        candidateNames.add(basename(overlayPath));
      }
    }

    const sortedNames = [...candidateNames]
      .filter(n => n.endsWith('.conf') && !n.startsWith('.'))
      .sort(asciiCompare);

    for (const name of sortedNames) {
      const full = resolve(join(dir, name));
      if (ignorePaths.has(full)) continue;
      if (seenNames.has(name)) continue;

      if (overlayFiles.has(full)) {
        seenNames.add(name);
        const overlayText = overlayFiles.get(full);
        if (overlayText !== null) {
          activeDropIns.push({ name, path: full, text: overlayText });
        }
        continue;
      }

      const entry = classifySystemdEntry(full);
      if (entry.kind === 'masked') {
        seenNames.add(name);
      } else if (entry.kind === 'regular') {
        seenNames.add(name);
        activeDropIns.push({ name, path: full, text: readFileSync(full, 'utf8') });
      }
    }
  }

  return activeDropIns.sort((a, b) => asciiCompare(a.name, b.name));
}

function deriveEnvOptions(systemdDir, searchDirs) {
  const primaryEtc =
    typeof systemdDir === 'string'
      ? systemdDir
      : Array.isArray(searchDirs) && searchDirs.length > 0
        ? searchDirs[0]
        : '/etc/systemd/system';
  if (primaryEtc === '/etc/systemd/system') {
    return { rootPrefix: '', isolatedTest: false };
  }
  if (primaryEtc.endsWith('/etc/systemd/system')) {
    return {
      rootPrefix: primaryEtc.slice(0, -'/etc/systemd/system'.length),
      isolatedTest: true,
    };
  }
  return { rootPrefix: '', isolatedTest: true };
}

export function planTemporaryLiveDropIn({
  systemdDir = '/etc/systemd/system',
  runtimeSystemdDir = undefined,
  searchDirs = null,
  unit,
  baseUnitText,
  liveDir,
  controlRoot,
}) {
  safePath(systemdDir);
  if (runtimeSystemdDir) safePath(runtimeSystemdDir);
  if (Array.isArray(searchDirs)) {
    for (const d of searchDirs) safePath(d);
  }
  safePath(liveDir);
  safePath(controlRoot);
  const dirs = systemdSearchDirs(systemdDir, runtimeSystemdDir, searchDirs);
  const envOptions = deriveEnvOptions(systemdDir, dirs);
  const etcDir = resolve(systemdDir);
  const dropInDir = join(etcDir, `${unit}.d`);
  const tempName = '20-live-slot.conf';
  const tempPath = resolve(join(dropInDir, tempName));
  const dropInDirEntry = classifySystemdEntry(dropInDir);
  if (dropInDirEntry.kind !== 'missing' && dropInDirEntry.kind !== 'directory') {
    throw Error(`Conflicting systemd drop-in override on ${unit}; ${dropInDir} is not a directory`);
  }
  const tempPathEntry = classifySystemdEntry(tempPath);
  if (tempPathEntry.kind === 'directory') {
    throw Error(`Conflicting systemd drop-in override on ${unit}; ${tempPath} is a directory`);
  }

  // Re-evaluate drop-ins ignoring ONLY /etc's tempPath so any shadowed same-named
  // 20-live-slot.conf in /run, /usr/lib, or inherited *.d directories is exposed.
  const withoutTempDropIns = collectSystemdDropIns(dirs, unit, {
    searchDirs: dirs,
    ignorePaths: new Set([tempPath]),
  });
  const withoutTemp = effectiveSystemdService(baseUnitText, withoutTempDropIns, envOptions);

  if (isCanonicalLiveServiceState(withoutTemp, baseUnitText, liveDir, controlRoot, envOptions)) {
    return {
      action: tempPathEntry.kind !== 'missing' ? 'remove' : 'clean',
      dropInDir,
      tempPath,
      dropInText: null,
      effective: withoutTemp,
    };
  }

  const dropInText = liveSlotDropInText(baseUnitText, liveDir, controlRoot);
  const withTempDropIns = collectSystemdDropIns(dirs, unit, {
    searchDirs: dirs,
    overlayFiles: new Map([[tempPath, dropInText]]),
  });
  const withTemp = effectiveSystemdService(baseUnitText, withTempDropIns, envOptions);
  if (!isCanonicalLiveServiceState(withTemp, baseUnitText, liveDir, controlRoot, envOptions)) {
    throw Error(`Conflicting systemd drop-in override on ${unit}; effective service configuration cannot match template under ${liveDir}`);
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
