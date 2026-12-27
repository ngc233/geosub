import fs from 'node:fs';
import path from 'node:path';
import { createConnection } from 'node:net';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { priceMarker, readPriceSample, withPriceLock } from './rollback-price-db.mjs';
import { verifyPrices } from './rollback-price-probe.mjs';

function assertDirectory(dir) {
  if (!fs.lstatSync(dir).isDirectory()) throw Error('Unsafe release cache directory');
}

// The service has stopped, or has never started. Keep the build, static assets,
// image cache and prior cache bytes intact. Never traverse or delete cache data.
export function isolateFetchCache(app, dist) {
  if (!path.isAbsolute(app) || path.resolve(app) !== app || !/^\.[a-zA-Z0-9_-]+$/.test(dist)) {
    throw Error('Unsafe release cache path');
  }
  assertDirectory(app);
  const build = path.join(app, dist);
  assertDirectory(build);
  const cache = path.join(build, 'cache');
  const data = path.join(cache, 'fetch-cache');
  try {
    assertDirectory(cache);
    assertDirectory(data);
  } catch (e) {
    if (e.code === 'ENOENT') return false;
    throw e;
  }
  fs.renameSync(data, path.join(cache, 'retired-fetch-' + randomUUID()));
  return true;
}

export async function proxyPort(origin) {
  const res = await fetch(origin + '/api/health', {
    redirect: 'error', headers: { 'Cache-Control': 'no-cache', Connection: 'close' },
    signal: AbortSignal.timeout(1200)
  });
  // nginx sets this header even for a failed upstream. Never infer the
  // serving slot from the on-disk route or a successful reload command.
  const port = res.headers.get('x-geosub-release');
  await res.body?.cancel();
  if (!/^300[012]$/.test(port)) throw Error('Unknown proxy release');
  return Number(port);
}

// A failed reload may leave an unrecorded, same-commit service alive. A
// version/commit health response alone cannot distinguish that warm instance.
export function assertIdlePort(port) {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.setTimeout(1200);
    socket.once('connect', () => {
      socket.destroy();
      reject(Error('Target port is still in use'));
    });
    socket.once('timeout', () => {
      socket.destroy();
      reject(Error('Target port check timed out'));
    });
    socket.once('error', error => {
      if (error.code === 'ECONNREFUSED') resolve();
      else reject(error);
    });
  });
}

async function verifyTarget(origin, to) {
  const response = await fetch(origin + '/api/health', {
    redirect: 'error', signal: AbortSignal.timeout(3000)
  });
  const info = await response.json();
  if (response.status !== 200 || info.status !== 'ok' || info.version !== to.version ||
      info.commit !== to.commit || info.checks?.database !== 'ok') {
    throw Error('Target health or release identity mismatch');
  }
}

// All traffic switches use this sequence. A retained process can have both
// memory and disk entries predating the last approval in the serving slot.
export async function guardPriceSwitch({
  from, to, retained, checkRoute, checkIdle = assertIdlePort, stop, start, verify, switchTraffic, afterSwitch
}, db = { priceMarker, readPriceSample, withPriceLock }) {
  if (typeof afterSwitch !== 'function') throw Error('Proxy drain required');
  if (![from, to].every(slot => [3000,3001,3002].includes(slot.port)) ||
      from.port === to.port || from.unit === to.unit || from.app === to.app ||
      to.app !== path.join(to.dir, 'ai-price-site') || typeof retained !== 'boolean' ||
      !/^\d+\.\d+\.\d+$/.test(to.version) || !/^[a-f0-9]{40}$/.test(to.commit)) throw Error('Invalid price switch slots');
  const origin = 'http://127.0.0.1:' + to.port;
  const confirmSource = async () => {
    if (await checkRoute() !== from.port) throw Error('Cannot confirm current traffic slot');
  };
  const revision = db.priceMarker();
  await confirmSource();
  if (retained) await stop();
  await checkIdle(to.port);
  const isolated = isolateFetchCache(to.app, to.dist);
  await start();
  await verify();
  await verifyTarget(origin, to);
  const counts = await verifyPrices({ query: db.readPriceSample, origin, version: to.version });
  await confirmSource();
  const receipt = { ...counts, isolated, revision: revision.split(':')[0] };
  await db.withPriceLock(revision, async verifyLease => {
    // nginx reload is asynchronous. Require a fresh proxy connection to the
    // selected port. This first hit does not prove the old workers exited.
    let confirmed = false;
    await switchTraffic(receipt, verifyLease, async () => {
      const deadline = performance.now() + 1800;
      while (await checkRoute() !== to.port) {
        if (performance.now() >= deadline) throw Error('Price switch not confirmed by proxy');
        await delay(75);
      }
      confirmed = true;
    });
    if (!confirmed) throw Error('Missing proxy confirmation');
  });
  // The external write pause remains in effect. Do not hold six table
  // locks while long-lived readers finish. Reuse the ORIGINAL marker,
  // including FX, under a fresh NOWAIT lease after the proxy has drained.
  await afterSwitch();
  await db.withPriceLock(revision, async () => {
    if (await checkRoute() !== to.port) throw Error('Proxy changed after drain');
  });
  return receipt;
}
