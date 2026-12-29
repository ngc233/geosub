import { readFileSync, realpathSync, writeSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { setTimeout as sleep } from 'node:timers/promises';

// Older Node 22 installations lack import.meta.main.
const cli = import.meta.main ?? (process.argv[1] && process.argv[1] !== '-' &&
  realpathSync(process.argv[1]) === realpathSync(import.meta.filename));

// Match curl's transient HTTP failures. A redirect or permanent error fails immediately.
const transient = new Set([408, 429, 500, 502, 503, 504, 522, 524]);

function origin(value) {
  if (!/^https?:\/\/[^/\\?#@\s]+\/?$/i.test(value) || !URL.canParse(value)) {
    throw Error('Expected a bare HTTP(S) origin');
  }
  return value.replace(/\/$/, '');
}

function targets(urls, expectedCount, canonical, site) {
  if (!Array.isArray(urls) || !urls.length || urls.length !== expectedCount) {
    throw Error('Sitemap URL count mismatch or empty list');
  }
  const prefix = origin(canonical) + '/';
  const destination = origin(site);
  // Validate the entire batch before opening any socket. Do not resolve "//host"
  // as a relative URL or let URL normalization silently change the path under test.
  return urls.map((url, index) => {
    if (typeof url !== 'string' || !url.startsWith(prefix) || /[\s\\?#\x00-\x1f\x7f]/u.test(url)) {
      throw Error('Invalid canonical sitemap URL at entry ' + (index + 1));
    }
    const path = url.slice(prefix.length - 1);
    if (path.startsWith('//') || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path)) {
      throw Error('Invalid sitemap path at entry ' + (index + 1));
    }
    return new URL(destination + path);
  });
}

// Core http(s).get never follows Location. Bound the entire transfer, including
// DNS, TLS and a slowly streaming body, rather than only socket inactivity.
function getStatus(client, agent, url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const request = client.get(url, { agent, signal }, response => {
      // A broken redirect body must never turn a definitive failure into a retry.
      if (response.statusCode !== 200 && !transient.has(response.statusCode)) {
        resolve(response.statusCode);
        response.destroy();
        return;
      }
      response.on('error', reject);
      response.on('end', () => {
        if (response.complete) resolve(response.statusCode);
        else reject(Error('Incomplete response'));
      });
      response.resume();
    });
    request.on('error', reject);
  });
}

export async function probeSitemap(urls, {
  canonical, site, expectedCount, concurrency = '10', timeoutMs = 25_000, retryDelayMs = 1_000,
}) {
  const started = performance.now();
  if (!/^(?:[1-9]|1[0-2])$/.test(concurrency)) {
    throw Error('POST_DEPLOY_SITEMAP_CONCURRENCY must be an integer from 1 to 12');
  }
  const limit = Number(concurrency);
  const batch = targets(urls, expectedCount, canonical, site);
  const client = batch[0].protocol === 'https:' ? https : http;
  const agent = new client.Agent({ keepAlive: true, maxSockets: limit, maxFreeSockets: limit });
  const results = [];
  const pending = batch.values();
  const active = new Map();
  function snapshot() {
    return { results, elapsedMs: Math.round(performance.now() - started), concurrency: limit };
  }
  // The controller can interrupt this gate before any worker has finished.
  // Write a bounded snapshot synchronously and preserve termination by signal.
  function interrupted() {
    try {
      const ongoing = Array.from(active, ([url, start]) => ({
        url: url.href, status: 'in-flight', ms: Math.round(performance.now() - start),
      }));
      writeSync(2, 'FAIL  sitemap interrupted: completed=' + results.length + '/' + batch.length +
        ' active=' + active.size + '\n' + diagnostics(snapshot(), ongoing) + '\n');
    } finally {
      process.kill(process.pid, 'SIGTERM');
    }
  }
  async function worker() {
    for (const url of pending) {
      const start = performance.now();
      active.set(url, start);
      let status, attempts = 0;
      while (attempts < 3) {
        if (attempts > 0) await sleep(retryDelayMs);
        attempts++;
        try {
          status = await getStatus(client, agent, url, timeoutMs);
          if (!transient.has(status)) break;
        } catch (error) {
          status = error.code === 'ABORT_ERR' ? 'timeout' : error.code || error.message;
        }
      }
      active.delete(url);
      results.push({ url: url.href, status, attempts, ms: Math.round(performance.now() - start) });
    }
  }
  if (cli) process.once('SIGTERM', interrupted);
  try {
    await Promise.all(Array.from({ length: limit }, worker));
  } finally {
    if (cli) process.off('SIGTERM', interrupted);
    agent.destroy();
  }
  return snapshot();
}

function diagnostics({ results, elapsedMs, concurrency }, ongoing = []) {
  const failed = results.filter(row => row.status !== 200);
  const slowest = results.concat(ongoing).sort((a, b) => b.ms - a.ms).slice(0, 5);
  const describe = ({ url, status, attempts, ms }) =>
    [status, url, ms + 'ms', 'attempts=' + (attempts ?? 'pending')].join(' ');
  return [
    `Sitemap HTTP: urls=${results.length} failed=${failed.length} concurrency=${concurrency} elapsed=${elapsedMs}ms`,
    ...slowest.map(row => '  slowest: ' + describe(row)),
    ...failed.slice(0, 5).map(row => '  failed: ' + describe(row)),
  ].join('\n');
}

// Bash execs this last gate so the controller's existing SIGTERM deadline also
// stops outstanding GETs. Preserve failures and warnings from all earlier gates.
if (cli) {
  const [canonical, site, expected, previous, warnings] = process.argv.slice(2);
  let failures = Number(previous);
  try {
    const report = await probeSitemap(JSON.parse(readFileSync(0, 'utf8')), {
      canonical, site, expectedCount: Number(expected), concurrency: process.env.POST_DEPLOY_SITEMAP_CONCURRENCY,
    });
    console.log(diagnostics(report));
    if (report.results.some(row => row.status !== 200)) {
      failures++;
      console.log('FAIL  public sitemap contains non-200 or redirecting URLs');
    } else {
      console.log('OK    every public sitemap URL returns direct HTTP 200');
    }
  } catch (error) {
    failures++;
    console.log('FAIL  public sitemap probe:', error.message);
  }
  console.log('\nPost-deploy check finished: failures=%d warnings=%s', failures, warnings);
  process.exitCode = failures === 0 ? 0 : 1;
}
