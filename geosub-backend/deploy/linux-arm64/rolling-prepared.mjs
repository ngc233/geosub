// A prepared build is a new, successful offline phase, never a failed deployment.
// The same rolling.lock protects creation, validation and the single consumption.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const attemptId = /^\d{8}T\d{6}Z-\d{3}$/;
const hash = () => createHash('sha256');
const read = p => fs.readFileSync(p, 'utf8');

export function preparedArgs(extra) {
  if (extra.length === 1 && extra[0] === '--prepare-only') return { prepare: true };
  if (extra.length === 2 && extra[0] === '--activate-prepared' && attemptId.test(extra[1])) {
    return { ref: extra[1] };
  }
  throw Error('Upgrade requires an exact 40-character candidate SHA and valid phase arguments');
}

// Include server code, dependency trees, cached outputs, file modes and links.
// npm's internal links are hashed as links; never traverse a link during the walk.
export function treeDigest(dir) {
  const h = hash(), buf = Buffer.allocUnsafe(128 * 1024);
  const base = fs.realpathSync(dir);
  function walk(rel) {
    const p = path.join(base, rel);
    const st = fs.lstatSync(p);
    if (st.uid !== process.getuid() || (!st.isSymbolicLink() && (st.mode & 0o022))) {
      throw Error('Prepared files must be owned by the controller and not writable by others');
    }
    h.update(JSON.stringify([rel, st.mode, st.gid]));
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(p).sort()) walk(path.join(rel, name));
    } else if (st.isSymbolicLink()) {
      const link = fs.readlinkSync(p);
      if (path.isAbsolute(link) || !fs.realpathSync(p).startsWith(base + path.sep)) {
        throw Error('External prepared build link');
      }
      h.update(JSON.stringify(link));
    } else if (st.isFile()) {
      const file = hash();
      const fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      try {
        let n;
        while ((n = fs.readSync(fd, buf, 0, buf.length, null))) file.update(buf.subarray(0, n));
      } finally { fs.closeSync(fd); }
      h.update(file.digest());
    } else throw Error('Unexpected prepared file type');
  }
  walk('');
  return h.digest('hex');
}

export function verifyController({root, here, commit}) {
  const installed = path.join(root, 'controllers', commit);
  if (here !== installed || fs.realpathSync(path.join(root, 'control')) !== installed) {
    throw Error('Prepared release requires the installed candidate controller');
  }
}

export function buildProof(ctx, id, target) {
  const {root, here, commit, old, envFile, configFile} = ctx;
  verifyController(ctx);
  const slot = commit.slice(0, 12) + '-' + id;
  const dir = path.join(root, 'builds', slot);
  if (!attemptId.test(id) || target.id !== slot || target.commit !== commit ||
      target.dir !== dir || fs.realpathSync(dir) !== dir || target.app !== path.join(dir, 'ai-price-site') ||
      target.port !== (old.port === 3001 ? 3002 : 3001) || target.dist !== '.next' ||
      target.unit !== 'geosub-web-' + slot + '.service' ||
      target.envFile !== path.join(root, 'environments', slot + '.sh') ||
      !target.buildId || read(path.join(target.app, '.next/BUILD_ID')).trim() !== target.buildId ||
      read(path.join(target.app, 'build-commit.txt')).trim() !== commit ||
      read(path.join(dir, 'VERSION')).trim() !== target.version ||
      fs.realpathSync(path.join(root, 'live')) !== fs.realpathSync(old.dir) ||
      fs.readlinkSync(path.join(root, 'collector-live')) !== JSON.parse(read(path.join(root, 'collector-state.json'))).active?.dir ||
      fs.lstatSync(path.join('/etc/systemd/system', target.unit), {throwIfNoEntry:false})) {
    throw Error('Prepared slot, application or release identity changed');
  }
  // Only the combined digest is recorded. No configuration values enter receipts.
  const h = hash().update(JSON.stringify([target, process.version, process.arch, process.execPath]));
  const inputs = ['rolling-state.json','current.env','collector-state.json','collector-current.env',
    'web-runtime.env','web-runtime.json','collector.env','task.env','timers.json'].map(f => path.join(root,f));
  for (const f of [...inputs, configFile, envFile, target.envFile]) {
    const st = fs.lstatSync(f);
    if (!st.isFile() || st.uid !== process.getuid() || (st.mode & 0o022)) throw Error('Unsafe prepared release input');
    h.update(JSON.stringify([f, st.mode, st.gid])).update(hash().update(fs.readFileSync(f)).digest());
  }
  h.update(treeDigest(here));
  return h.update(treeDigest(dir)).digest('hex');
}

function record(root, id) {
  const file = path.join(root, 'attempts', id, 'rolling.json');
  const st = fs.lstatSync(file);
  if (!st.isFile() || fs.realpathSync(file) !== file || st.uid !== process.getuid() || (st.mode & 0o077)) {
    throw Error('Unsafe prepared receipt');
  }
  const value = JSON.parse(read(file));
  if (value.id !== id) throw Error('Wrong prepared receipt ID');
  return value;
}

export function readPrepared(ctx, ref, current) {
  if (!attemptId.test(ref) || ref >= current) throw Error('Invalid preparation reference');
  const p = record(ctx.root, ref);
  if (p.operation !== 'prepare' || p.step !== 'prepared' || p.status !== 'succeeded' ||
      p.migration?.required !== false || p.previous?.id !== ctx.old.id || !p.proof) {
    throw Error('Expected a successful migration-free preparation');
  }
  // Permit another *explicit* request only after an untouched time refusal.
  for (const id of fs.readdirSync(path.join(ctx.root, 'attempts'))) {
    if (id <= ref || id === current || !/^\d{8}T\d{6}Z(?:-\d{3})?$/.test(id)) continue;
    const later = record(ctx.root, id);
    if (id > current || later.preparedAttempt !== ref || later.status !== 'failed' ||
        later.step !== 'timer_baseline' || later.untouchedWindowRefusal !== true ||
        later.timers || later.manualHold || later.beforeBuildStop) throw Error('Superseded or used preparation');
  }
  if (fs.existsSync(path.join(ctx.root,'attempts',ref,'consumed')) ||
      buildProof(ctx, ref, p.target) !== p.proof) throw Error('Used or changed prepared release');
  return p.target;
}

export function consumePrepared(root, ref, id) {
  fs.writeFileSync(path.join(root, 'attempts', ref, 'consumed'), id + '\n', {flag:'wx', mode:0o600});
}
