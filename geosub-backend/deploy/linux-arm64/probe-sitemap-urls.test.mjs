import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { probeSitemap } from './probe-sitemap-urls.mjs';

const canonical = 'https://canonical.invalid';
async function fixture(t, handle) {
  const calls = [];
  const server = http.createServer((req, res) => {
    calls.push(req.url);
    handle(req, res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  const site = 'http://127.0.0.1:' + server.address().port;
  function run(paths, options) {
    return probeSitemap(paths.map(path => canonical + path), {
      canonical, site, expectedCount: paths.length, retryDelayMs: 1, ...options,
    });
  }
  return { site, calls, run };
}

test('sitemap GET checks all 350 entries including repeats, reuses sockets and bounds concurrency', async t => {
  let active = 0, peak = 0;
  const sockets = new Set();
  const waiting = [];
  let firstBatchSize;
  // Hold the first responses until all ten requests overlap, even on slow hosts.
  function releaseFirstBatch() {
    clearTimeout(deadline);
    firstBatchSize = waiting.length;
    for (const response of waiting.splice(0)) response.end('ok');
  }
  const { run, calls } = await fixture(t, (req, res) => {
    assert.equal(req.method, 'GET');
    sockets.add(req.socket);
    peak = Math.max(peak, ++active);
    res.on('finish', () => active--);
    if (firstBatchSize !== undefined) return res.end('ok');
    waiting.push(res);
    if (waiting.length === 10) releaseFirstBatch();
  });
  const paths = Array.from({ length: 350 }, (_, i) => '/en/guides/' + (i % 349));
  // If too few requests arrive, drain the batch before the probe starts retrying.
  const deadline = setTimeout(releaseFirstBatch, 5_000);
  t.after(() => clearTimeout(deadline));
  const { results, concurrency } = await run(paths);
  assert.equal(firstBatchSize, 10, 'timed out waiting for ten concurrent requests');
  assert.equal(concurrency, 10);
  assert.equal(peak, 10);
  assert.equal(sockets.size, 10);
  assert.deepEqual(calls.sort(), paths.sort());
  assert.equal(results.length, paths.length);
  assert.ok(results.every(row => row.status === 200 && row.attempts === 1));
});

test('sitemap never follows redirects, rejects non-200 and continues after failures', async t => {
  const { run, calls } = await fixture(t, (req, res) => {
    if (req.url === '/301') {
      res.writeHead(301, { Location: '/do-not-follow', 'Content-Length': 100, Connection: 'close' });
      res.end('cut');
      return;
    }
    res.writeHead(Number(req.url.slice(1)), { Location: '/do-not-follow' });
    res.end();
  });
  const codes = [301, 302, 307, 308, 204, 404, 200];
  const paths = codes.map(code => '/' + code);
  const { results } = await run(paths, { concurrency: '1' });
  assert.deepEqual(calls, paths);
  assert.deepEqual(results.map(row => row.status), codes);
  assert.ok(results.every(row => row.attempts === 1));
});

test('sitemap retries transient responses twice and records the final response', async t => {
  let tries = 0;
  const { run, calls } = await fixture(t, (req, res) => {
    res.statusCode = req.url === '/recover' && ++tries === 3 ? 200 : 500;
    res.end();
  });
  const { results } = await run(['/down', '/recover'], { concurrency: '1' });
  assert.deepEqual(results.map(row => [row.status, row.attempts]), [[500, 3], [200, 3]]);
  assert.equal(calls.length, 6);
});

test('sitemap hard timeout covers missing headers and a trickling 200 body; incomplete 200 fails', async t => {
  const { run, calls } = await fixture(t, (req, res) => {
    if (req.url === '/silent') return;
    if (req.url === '/short') {
      res.writeHead(200, { 'Content-Length': 100, Connection: 'close' });
      res.end('cut');
      return;
    }
    res.write('start');
    const timer = setInterval(() => res.write('x'), 10);
    res.on('close', () => clearInterval(timer));
  });
  const { results } = await run(['/silent', '/slow', '/short'], { timeoutMs: 150 });
  assert.equal(calls.length, 9);
  assert.ok(results.every(row => row.attempts === 3 && row.status !== 200));
  assert.equal(results.filter(row => row.status === 'timeout').length, 2);
});

test('sitemap rejects invalid batches and unsafe origin replacements before any GET', async t => {
  const { run, calls, site } = await fixture(t, (_, res) => res.end());
  for (const invalid of [
    '.other.invalid/en', '@other.invalid/zh', '//other.invalid/zh', '/\\other.invalid',
    '/zh/../en', '/zh/%2e./en', '/zh?q', '/zh#frag', '/zh\n/en',
  ]) {
    await assert.rejects(run(['/en', invalid]), /Invalid/);
  }
  await assert.rejects(run(['/en'], { site: site + '/base' }), /origin/);
  await assert.rejects(run(['/en'], { site: 'file:///tmp' }), /origin/);
  await assert.rejects(run(['/en'], { site: 'https://user:pw@example.invalid' }), /origin/);
  await assert.rejects(run(['/en'], { expectedCount: 2 }), /count/);
  await assert.rejects(run([]), /count/);
  for (const concurrency of ['', '0', '-1', '1.5', '13', '1000', '10oops']) {
    await assert.rejects(run(['/zh'], { concurrency }), /CONCURRENCY/);
  }
  assert.deepEqual(calls, []);
});

// Run the actual last shell gate in isolation, including its stdin and exit code.
// The controller installer extracts only this directory, with no app or npm packages.
function shellGate(site, paths, failures = 0, onStart) {
  const file = fileURLToPath(new URL('./post-deploy-check.sh', import.meta.url));
  const source = readFileSync(file, 'utf8');
  const start = source.indexOf('    sitemap_urls="$(');
  const end = source.indexOf('\n  fi\nelse\n  warn "curl', start);
  assert.ok(start > 0 && end > start);
  const xml = '<urlset>' + paths.map(path => '<url><loc>' + canonical + path + '</loc></url>').join('') + '</urlset>';
  const program = 'set -euo pipefail\n' + source.slice(start, end);
  const env = {
    ...process.env, CANONICAL_SITE_URL: canonical, PUBLIC_SITE_URL: site,
    POST_DEPLOY_SITEMAP_CONCURRENCY: '2', sitemap_content: xml, sitemap_url_count: String(paths.length),
    failures: String(failures), warnings: '3',
  };
  return new Promise(resolve => {
    const child = execFile('bash', ['-c', program, file], { env, timeout: 10_000 }, (error, stdout, stderr) => {
      resolve({ code: error ? error.code : 0, signal: error?.signal, stdout, stderr });
    });
    onStart?.(child);
  });
}

test('sitemap shell gate preserves prior failures, bounds diagnostics and exits nonzero on redirects', async t => {
  const { site, calls } = await fixture(t, (req, res) => {
    res.statusCode = req.url === '/zh/ok' ? 200 : 302;
    res.end();
  });
  const success = await shellGate(site, ['/zh/ok']);
  assert.equal(success.code, 0, success.stderr);
  assert.match(success.stdout, /OK    every public sitemap URL returns direct HTTP 200/);
  const prior = await shellGate(site, ['/zh/ok'], 1);
  assert.equal(prior.code, 1);
  assert.match(prior.stdout, /failures=1 warnings=3/);
  const failure = await shellGate(site, Array.from({ length: 7 }, (_, i) => '/en/' + i), 1);
  assert.equal(failure.code, 1);
  assert.match(failure.stdout, /urls=7 failed=7 concurrency=2 elapsed=\d+ms/);
  assert.equal(failure.stdout.match(/  slowest: 302 /g)?.length, 5);
  assert.equal(failure.stdout.match(/  failed: 302 /g)?.length, 5);
  assert.match(failure.stdout, /failures=2 warnings=3/);
  assert.equal(calls.length, 9);
});

test('controller SIGTERM to the shell PID closes in-flight sitemap requests', { timeout: 5000 }, async t => {
  let child;
  let closed;
  const { site } = await fixture(t, (req, res) => {
    closed = once(res, 'close');
    child.kill('SIGTERM');
  });
  const result = await shellGate(site, ['/zh/blocked'], 0, proc => { child = proc; });
  assert.equal(result.signal, 'SIGTERM');
  assert.match(result.stderr, /FAIL  sitemap interrupted: completed=0\/1 active=1/);
  assert.match(result.stderr, /elapsed=\d+ms/);
  assert.match(result.stderr, /slowest: in-flight .*\/zh\/blocked/);
  assert.ok(closed);
  await closed;
});
