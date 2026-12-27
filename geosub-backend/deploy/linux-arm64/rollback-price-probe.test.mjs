import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyPrices } from './rollback-price-probe.mjs';
import { page, us } from './rollback-price-fixture.mjs';

const origin = 'http://127.0.0.1:3001';

function setup(t, render = page) {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'error');
    assert(options.signal instanceof AbortSignal);
    const path = new URL(url).pathname;
    requests.push(path);
    const result = render(path);
    return typeof result === 'string' ? new Response(result, { headers: { 'content-type': 'text/html; charset=utf-8' } }) : result;
  });
  return { requests, run: (rows = [us], overrides = {}) =>
    verifyPrices({ origin, query: async () => ({ rows }), signal: AbortSignal.timeout(1000), ...overrides }) };
}

test('rejects a retained price even when the new amount appears in another plan, script or comment', async t => {
  const { run } = setup(t, path => path.startsWith('/zh/') ? page(path) :
    page(path).replaceAll('$11', '$10') + '<a>$11.00</a><script>' + page(path) + '</script><!--' + page(path) + '-->');
  await assert.rejects(run(), /price/i);
});

test('checks both public language routes and counts each country once per page', async t => {
  const { run, requests } = setup(t);
  assert.deepEqual(await run(), { plans: 1, pages: 2, prices: 2 });
  assert.deepEqual(requests.sort(), ['/en/ai-pricing/sample/basic', '/zh/ai-pricing/sample/basic']);
});

test('binds each amount to its country including rows in the overflow table', async t => {
  const rows = ['US','DE','CA','JP','TW','IN','MY','FR','EG','GB','BR'].map((country, i) =>
    ({ ...us, category: 'streaming', country, amount: (11 + i).toFixed(2) }));
  const { run } = setup(t, path => page(path, rows));
  assert.deepEqual(await run(rows), { plans: 1, pages: 2, prices: 22 });
  for (const i of [0, 9]) {
    const swapped = structuredClone(rows);
    [swapped[i].amount, swapped[i + 1].amount] = [swapped[i + 1].amount, swapped[i].amount];
    await assert.rejects(run(swapped), /mismatch/);
  }
  await assert.rejects(run(rows.slice(0, 10)), /mismatch/);
});

test('compares grouped local prices even when the displayed conversion differs by locale', async t => {
  const jp = { ...us, country: 'JP' };
  const { run } = setup(t, path => path.startsWith('/zh/')
    ? page(path, [jp]).replace('每月', '每年').replaceAll('US$11/月', 'JP¥1,900/年').replace('$11.00', '¥95.00')
    : page(path, [jp]).replace('/mo · 1 region', '/yr · 1 region').replaceAll('$11/mo', '¥1,900/yr').replace('$11.00', '$13.00'));
  const row = { ...jp, cycle: 'yearly', currency: 'JPY', amount: '1900.00' };
  assert.equal((await run([row])).prices, 2);
  await assert.rejects(run([{ ...row, amount: '1901.00' }]), /mismatch/);
});

test('rejects ambiguous prices, missing rows, wrong route, active plan, platform and cycle', async t => {
  let alter;
  const { run } = setup(t, path => alter(page(path)));
  for (alter of [
    s => s.replace('US$11/月','US$10/月'),
    s => s.replace('US$11/月</span>','US$12/月</span>'),
    s => s.replace('$11.00','$10.00'),
    s => s.replace('$11.00',''),
    s => s.replace('data-country="US"', 'data-country="CA"'),
    s => s.replace('gs-plan-row"', 'missing"'),
    s => s.replace('</button>', '<span class="gs-plan-desktop-local">$10/mo</span></button>'),
    s => s.replace('/sample/basic', '/sample/other'),
    s => s.replace('</p>', '</p><a aria-current="page" class="gs-plan-keycap" href="/other">other</a>'),
    s => s.replace('App Store','Web'),
    s => s.replace('每月','每年'),
    s => '<script>' + s + '</script>'
  ]) await assert.rejects(run(), /mismatch/);
});

test('fails closed before HTTP on missing, invalid or out-of-scope samples and origins', async t => {
  const { run, requests } = setup(t);
  await assert.rejects(run([]), /empty/);
  for (const patch of [
    { amount: '0' }, { amount: 'NaN' }, { product: '../admin' }, { plan: 'p?query' },
    { plan: undefined }, { category: 'software' }, { cycle: 'unknown' }, { country: 'United States' }
  ]) await assert.rejects(run([{ ...us, ...patch }]), /Invalid/);
  for (const value of ['https://localhost:3000', origin + '/admin', origin + '@example.test', 'http://127.0.0.1:9000']) {
    await assert.rejects(run([us], { origin: value }), /local web slot/);
  }
  await assert.rejects(run([us], { signal: AbortSignal.abort() }), { name: 'AbortError' });
  assert.deepEqual(requests, []);
});

test('rejects redirects, non-HTML, error pages, oversized or interrupted responses', async t => {
  let response;
  const { run } = setup(t, () => response);
  const headers = { 'content-type': 'text/html' };
  for (response of [
    new Response(null, { status: 302, headers }),
    new Response('error', { status: 500, headers }),
    new Response(page('/zh/ai-pricing/sample/basic')),
    new Response('x'.repeat(2_000_001), { headers })
  ]) await assert.rejects(run(), /page/);
  response = new Response(new ReadableStream({ pull(controller) { controller.error(Error('origin closed')); } }), { headers });
  await assert.rejects(run(), /origin closed/);
});

test('forwards a deadline cancellation during a request and stops probing', async t => {
  const controller = new AbortController();
  const request = t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    controller.abort(new Error('Probe deadline reached'));
    signal.throwIfAborted();
  });
  await assert.rejects(verifyPrices({
    origin, signal: controller.signal, query: async () => ({ rows: [us] })
  }), /Probe deadline reached/);
  assert.equal(request.mock.callCount(), 1);
});

function references(path, row, reason) {
  const day = new Date(row.checked).toISOString().slice(0, 10);
  const title = path.startsWith('/zh/') ? '参考标价' : 'Reference prices';
  return '<section class="gs-plan-panel gs-plan-refresh-notice" data-price-reference="true"><details>' +
    `<summary>${title} (1)</summary><ul><li data-reference-country="${row.country}" data-reference-cycle="${row.cycle}" data-reference-reason="${reason}">` +
    `Country · <bdi>${row.currency} ${Number(row.amount)}</bdi> · App Store · <time dateTime="${day}">${day}</time> · ${reason}</li></ul></details></section>`;
}

test('2.56 checks each reference in its own country, including the date and original currency', async t => {
  const row = { ...us, product: 'netflix', category: 'streaming', checked: Date.now()-1000, confidence: 85 };
  const target = { version: '2.56.0' };
  let alter = html => html;
  const { run } = setup(t, path => alter(page(path).replace(/<p>App Store.*?<\/p>/, '')
    .replace(/<section class="gs-plan-regions"[\s\S]*<\/main>/, references(path, row, 'renewal') + '</main>')));
  assert.deepEqual(await run([row], target), { plans:1, pages:2, prices:2 });
  await assert.rejects(run([row], {version:'2.55.0'}), /mismatch/);
  for (alter of [
    s=>s.replace('USD 11','EUR 11'), s=>s.replace('USD 11','USD 10'),
    s=>s.replace('App Store','Web'), s=>s.replace('country="US"','country="CA"'),
    s=>s.replace('monthly','weekly'), s=>s.replace('reason="renewal"','reason="expired"'),
    s=>s.replace('dateTime="','dateTime="1'), s=>s.replace('</time>','1</time>'),
    s=>s.replace('</ul>','<li>extra</li></ul>'), s=>s.replace('<li ', '<li hidden '),
    s=>s.replace('<section','<script><section').replace('</section>','</section></script>'),
    s=>s.replace('</main>','<section class="gs-plan-regions"></section></main>'),
  ]) await assert.rejects(run([row], target), /mismatch/);
});

test('current and reference subsets cannot substitute for each other or change the sampled population', async t => {
  const row = { ...us, checked: Date.now()-1000, confidence: 90 };
  const held = { ...row, country:'CA', amount:'12', checked: Date.now()-15*86400000 };
  const target = { version:'2.56.0' };
  let render = path => page(path).replace('</main>',references(path, held, 'expired')+'</main>');
  const { run } = setup(t, path=>render(path));
  assert.equal((await run([row,held],target)).prices,4);
  await assert.rejects(run([row,{...held,checked:row.checked}],target),/mismatch/);
  await assert.rejects(run([row,{...held,country:'US'}],target),/mismatch/);
  for (const patch of [{checked:null},{checked:Date.now()+60000},{confidence:0}])
    await assert.rejects(run([row,{...held,...patch}],target),/Invalid/);
  render=path=>page(path,[row,held]);
  await assert.rejects(run([row,held],target),/mismatch/);
  assert.equal((await run([row,held],{version:'2.55.0'})).prices,4);
  render=path=>page(path);
  await assert.rejects(run([row,held],target),/mismatch/);
});
