import { spawnSync } from 'node:child_process';
import './release-candidate.test.mjs';
import './probe-sitemap-urls.test.mjs';
import './collector-batch-lock.test.mjs';
import './rollback-price-gate.test.mjs';
import './rolling-proxy-drain.test.mjs';
import './rolling-proxy-route.test.mjs';
import './rollback-price-probe.test.mjs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {webRuntime,webRuntimeEnv,ownedTaskTimers} from './component-release-lib.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, symlinkSync, rmSync, readdirSync, existsSync, lstatSync, readlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { retainAssets, route, timers, optionalGrowthTimers, systemdSearchDirs, installedOptionalTimers, managedTimers, effectiveSystemdService, effectiveEnvFileFromSystemctlShow, planTemporaryLiveDropIn, reconcileTemporaryLiveDropIn, checkMigrationChanges, safePath, contentRollbackCompatible, taskUnitText, taskLaunch, taskIsBusy, CLOUDFLARE_EDGE_RANGES } from './rolling-release-lib.mjs';
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'geosub-release-'));
  t.after(() => rmSync(root, {
    recursive: true,
    force: true
  }));
  for (const p of ['old', 'next', 'shared']) mkdirSync(join(root, p));
  return root;
}

const sitemapSentinels = [
  'https://geosub.org/zh/ai-pricing/chatgpt',
  'https://geosub.org/en/ai-pricing/chatgpt',
  'https://geosub.org/zh/streaming-pricing/netflix',
];

// Synthetic XML only. Execute the actual gate block without sourcing a server
// environment, accessing a database, or making HTTP requests.
function sitemapXml({ count = 189, position = 'middle', padding = 0, missing, extra = [] } = {}) {
  const required = sitemapSentinels.map(url => url === missing ? `${url}-missing-fixture` : url);
  const filler = Array.from({ length: count - required.length - extra.length }, (_, i) => `https://geosub.org/zh/guides/synthetic-${i}`);
  const at = position === 'start' ? 0 : position === 'end' ? filler.length : Math.floor(filler.length / 2);
  const urls = [...filler.slice(0, at), ...required, ...filler.slice(at)];
  urls.unshift(...extra);
  const before = position === 'start' ? 0 : position === 'end' ? padding : Math.floor(padding / 2);
  return `<urlset>\n<!--${'x'.repeat(before)}-->\n${urls.map(url => `<url><loc>${url}</loc></url>`).join('\n')}\n<!--${'x'.repeat(padding - before)}-->\n</urlset>`;
}

// The installer extracts only the controller. Model the target release inside the fixture.
const taiwanPaths = [
  '/zh-tw/ai-pricing/chatgpt/go',
  '/zh-tw/ai-pricing/chatgpt/plus',
  '/zh-tw/ai-pricing/claude/pro',
  '/zh-tw/ai-pricing/gemini/pro',
  '/zh-tw/ai-pricing/perplexity/pro',
  '/zh-tw/ai-pricing/perplexity/max',
];

function runSitemapGate(t, xml, {
  matcherExit, producerExit, live = [], brokenManifest = false, version = '2.51.1',
  manifest = { version: 1, paths: taiwanPaths }, report = 'TW_PATHS=' + JSON.stringify(live), auditExit = 0,
} = {}) {
  const source = readFileSync(new URL('./post-deploy-check.sh', import.meta.url), 'utf8');
  const strict = source.match(/^set -euo pipefail$/m);
  assert.ok(strict, 'The real script must retain errexit, nounset and pipefail');
  const start = source.indexOf('    sitemap_url_count="$(');
  const split = source.indexOf('    required_sitemap_urls=(', start);
  const end = source.indexOf('    sitemap_urls="$(', split);
  assert.ok(start >= 0 && split > start && end > split, 'Extract the complete real count and three URL checks');
  const limits = ['MIN', 'MAX'].map(name => {
    const line = source.match(new RegExp(`^${name}_SITEMAP_URLS=.*$`, 'm'));
    assert.ok(line, `Missing ${name} sitemap limit`);
    return line[0];
  });
  const root = fixture(t), file = join(root, 'sitemap.xml');
  writeFileSync(file, xml);
  if (version !== null) writeFileSync(join(root, 'package.json'), JSON.stringify({ version }));
  if (!brokenManifest) {
    mkdirSync(join(root, 'lib'));
    writeFileSync(join(root, 'lib/zh-tw-plan-paths.json'), JSON.stringify(manifest));
  }
  // Fault injection happens after the count check, so producer failure is
  // exercised in all three URL checks, including grep's legitimate exit 1.
  const faults = [
    matcherExit === undefined ? '' : `grep() { cat >/dev/null; return ${matcherExit}; }`,
    producerExit === undefined ? '' : `printf() { builtin printf "$@"; return ${producerExit}; }`,
  ].join('\n');
  const program = `${strict[0]}
${limits.join('\n')}
CANONICAL_SITE_URL=https://geosub.org
ENV_FILE=/dev/null
FRONTEND_DIR="$2"
sudo() {
  [[ "$*" == *"npm run check:sitemap -- --emit-taiwan"* ]] || return 2
  builtin printf '%s\\n' "$TEST_TW_REPORT"
  return ${auditExit}
}
failures=0
pass() { builtin printf 'OK %s\\n' "$1"; }
fail() { failures=$((failures + 1)); builtin printf 'FAIL %s\\n' "$1"; }
sitemap_content="$(cat "$1")"
${source.slice(start, split)}
${faults}
${source.slice(split, end)}
if (( failures > 0 )); then exit 1; fi
`;
  const env = { ...process.env, TEST_TW_REPORT: report };
  delete env.GEOSUB_MIN_SITEMAP_URLS;
  delete env.GEOSUB_MAX_SITEMAP_URLS;
  const result = spawnSync('/bin/bash', ['-c', program, 'sitemap-gate-test', file, root], {
    env, encoding: 'utf8', timeout: 10_000, maxBuffer: 1024 * 1024,
  });
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.signal, null);
  assert.equal(result.stderr, '', result.stderr);
  return result;
}

test('sitemap gate accepts complete small and pipe-sized XML with sentinels at any position', t => {
  for (const position of ['start', 'middle', 'end']) {
    // Exercise hits before and after the pipe buffer, including a long unread
    // tail. Small fixtures alone missed the real 31 KB sitemap's SIGPIPE race.
    for (const padding of [0, 32 * 1024, 2 * 1024 * 1024]) {
      const result = runSitemapGate(t, sitemapXml({ position, padding }));
      assert.equal(result.status, 0, `${position}, padding=${padding}: ${result.stdout}`);
      for (const url of sitemapSentinels) assert.ok(result.stdout.includes(`OK public sitemap dynamic sentinel: ${url}\n`));
      assert.match(result.stdout, /OK public sitemap excludes staged locale URLs/);
      assert.match(result.stdout, /OK public sitemap contains canonical path URLs only/);
      assert.doesNotMatch(result.stdout, /FAIL/);
    }
  }
});

test('sitemap gate retains the exact 80 through 500 URL budget', t => {
  for (const [count, accepted] of [[79, false], [80, true], [196, true], [500, true], [501, false]]) {
    const result = runSitemapGate(t, sitemapXml({ count }));
    assert.equal(result.status, accepted ? 0 : 1, result.stdout);
    assert.ok(result.stdout.includes(accepted
      ? `OK public sitemap URL budget: ${count} (80-500)`
      : `FAIL public sitemap URL count outside release range: ${count} (80-500)`));
  }
});

test('sitemap gate rejects each genuinely missing sentinel at an otherwise valid URL count', t => {
  for (const missing of sitemapSentinels) {
    const result = runSitemapGate(t, sitemapXml({ missing, padding: 32 * 1024 }));
    assert.equal(result.status, 1);
    assert.match(result.stdout, /OK public sitemap URL budget: 189/);
    assert.ok(result.stdout.includes(`FAIL public sitemap missing dynamic sentinel: ${missing}\n`));
    assert.equal(result.stdout.split('\n').filter(line => line.startsWith('FAIL')).length, 1, result.stdout);
  }
});

test('sitemap gate rejects every staged locale even when an early match precedes a large tail', t => {
  for (const locale of ['zh-tw', 'ja', 'ko', 'es', 'tr', 'ar', 'fr', 'it', 'de', 'pt']) {
    for (const suffix of ['', '/ai-pricing/chatgpt']) {
      const result = runSitemapGate(t, sitemapXml({ extra: [`https://geosub.org/${locale}${suffix}`], padding: 2 * 1024 * 1024 }));
      assert.equal(result.status, 1, `${locale}${suffix}: ${result.stdout}`);
      assert.match(result.stdout, /FAIL public sitemap contains staged locale URLs/);
      assert.doesNotMatch(result.stdout, /OK public sitemap excludes staged locale URLs/);
    }
  }
});

test('Taiwan sitemap paths require both the exact manifest and live eligibility', t => {
  const path = '/zh-tw/ai-pricing/chatgpt/plus';
  const xml = sitemapXml({ extra: ['https://geosub.org' + path] });
  assert.equal(runSitemapGate(t, xml, {live: [path]}).status, 0);
  assert.equal(runSitemapGate(t, xml).status, 1);
  assert.equal(runSitemapGate(t, sitemapXml(), {live: [path]}).status, 1);
  assert.equal(runSitemapGate(t, xml, {live: [path], brokenManifest: true}).status, 1);
  assert.equal(runSitemapGate(t, xml.replace(path, path+'-other'), {live:[path+'-other']}).status, 1);
});

test('pre-2.51.0 rollback without a manifest skips the audit and rejects every staged locale', t => {
  const legacy = { version: '2.50.6', brokenManifest: true, auditExit: 1 };
  assert.equal(runSitemapGate(t, sitemapXml(), legacy).status, 0);
  for (const path of [taiwanPaths[0], '/zh-tw', '/ja', '/ko', '/es', '/tr', '/ar', '/fr', '/it', '/de', '/pt']) {
    const result = runSitemapGate(t, sitemapXml({ extra: ['https://geosub.org' + path] }), legacy);
    assert.equal(result.status, 1, path);
    assert.match(result.stdout, /FAIL public sitemap contains staged locale URLs/);
  }
  for (const version of ['2.50.6+build.7', '2.51.0-rc.1']) {
    assert.equal(runSitemapGate(t, sitemapXml(), { ...legacy, version }).status, 0, version);
  }
});

test('missing manifest fails closed for modern, unknown and invalid versions even without Taiwan URLs', t => {
  for (const version of ['2.51.0', '2.51.1', '2.51.0+build', '2.100.0', '3.0.0', null, 'bad', '2.050.6', '2.50.6-01']) {
    const result = runSitemapGate(t, sitemapXml(), { version, brokenManifest: true });
    assert.equal(result.status, 1, String(version));
    assert.match(result.stdout, /FAIL public sitemap contains staged locale URLs/);
  }
});

test('present manifest always requires valid live output and exact eligible URLs', t => {
  const xml = sitemapXml({ extra: taiwanPaths.map(path => 'https://geosub.org' + path) });
  assert.equal(runSitemapGate(t, xml, { live: taiwanPaths }).status, 0);
  for (const options of [
    { auditExit: 1 }, { version: '2.50.6', auditExit: 1 }, { version: 'bad', report: '' },
    { report: 'missing' }, { report: 'TW_PATHS=null' }, { manifest: { version: 1, paths: ['/ja'] } },
    { manifest: { version: 1, paths: [taiwanPaths[0], taiwanPaths[0]] } },
  ]) assert.equal(runSitemapGate(t, sitemapXml(), options).status, 1, JSON.stringify(options));
});

test('sitemap gate rejects query-string URLs even when an early match precedes a large tail', t => {
  for (const query of ['?displayCurrency=USD', '?']) {
    const result = runSitemapGate(t, sitemapXml({ extra: [`https://geosub.org/zh/ai-pricing/chatgpt${query}`], padding: 2 * 1024 * 1024 }));
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stdout, /FAIL public sitemap contains query-string URLs/);
    assert.doesNotMatch(result.stdout, /OK public sitemap contains canonical path URLs only/);
  }
});

test('sitemap gate treats matcher execution errors as failures in all three URL checks', t => {
  for (const matcherExit of [2, 127]) {
    const result = runSitemapGate(t, sitemapXml(), { matcherExit });
    assert.equal(result.status, 1);
    assert.equal(result.stdout.split('\n').filter(line => line.startsWith('FAIL')).length, 5, result.stdout);
    for (const kind of ['sentinel', 'locale', 'query-string']) {
      assert.ok(result.stdout.includes(`public sitemap ${kind} check failed (producer=0, matcher=${matcherExit})`), result.stdout);
    }
    assert.doesNotMatch(result.stdout, /missing dynamic sentinel|OK public sitemap excludes|OK public sitemap contains canonical/);
  }
});

test('sitemap gate rejects producer errors including exit 1 paired with no grep match', t => {
  for (const producerExit of [1, 74]) {
    const result = runSitemapGate(t, sitemapXml(), { producerExit });
    assert.equal(result.status, 1);
    assert.equal(result.stdout.split('\n').filter(line => line.startsWith('FAIL')).length, 5, result.stdout);
    assert.ok(result.stdout.includes(`sentinel check failed (producer=${producerExit}, matcher=0)`), result.stdout);
    for (const kind of ['locale', 'query-string']) {
      assert.ok(result.stdout.includes(`${kind} check failed (producer=${producerExit}, matcher=1)`), result.stdout);
    }
    assert.doesNotMatch(result.stdout, /missing dynamic sentinel|OK public sitemap excludes|OK public sitemap contains canonical/);
  }
});

test('both release asset sets survive rollback without overwriting', t => {
  const r = fixture(t);
  writeFileSync(join(r, 'old', 'old.js'), 'old');
  writeFileSync(join(r, 'next', 'new.js'), 'new');
  retainAssets(join(r, 'old'), join(r, 'shared'));
  retainAssets(join(r, 'next'), join(r, 'shared'));
  retainAssets(join(r, 'old'), join(r, 'shared'));
  assert.equal(readFileSync(join(r, 'shared', 'new.js'), 'utf8'), 'new');
  assert.equal(readFileSync(join(r, 'shared', 'old.js'), 'utf8'), 'old');
});
test('conflicting bytes reject the entire copy before adding files', t => {
  const r = fixture(t);
  writeFileSync(join(r, 'shared', 'z.js'), 'old');
  writeFileSync(join(r, 'next', 'a.js'), 'new');
  writeFileSync(join(r, 'next', 'z.js'), 'different');
  assert.throws(() => retainAssets(join(r, 'next'), join(r, 'shared')), /collision/);
  assert.throws(() => readFileSync(join(r, 'shared', 'a.js')), /ENOENT/);
  assert.equal(readFileSync(join(r, 'shared', 'z.js'), 'utf8'), 'old');
});
test('static symlinks cannot escape resource store', t => {
  const r = fixture(t);
  symlinkSync('/etc/passwd', join(r, 'next', 'x'));
  assert.throws(() => retainAssets(join(r, 'next'), join(r, 'shared')), /Symbolic/);
});
test('only approved exact additive migration passes', () => {
  const p = 'geosub-backend/sql/schema/057.sql';
  checkMigrationChanges([{
    status: 'A',
    path: p,
    hash: 'a'
  }], {
    [p]: 'a'
  });
  for (const status of ['M', 'D', 'R100']) assert.throws(() => checkMigrationChanges([{
    status,
    path: p,
    hash: 'a'
  }], {
    [p]: 'a'
  }));
  assert.throws(() => checkMigrationChanges([{
    status: 'A',
    path: p,
    hash: 'b'
  }], {
    [p]: 'a'
  }));
  assert.throws(() => checkMigrationChanges([{
    status: 'A',
    path: 'ai-price-site/prisma/migrations/new/migration.sql',
    hash: 'a'
  }], {}));
});
test('proxy uses retained static files and does not cache application responses', () => {
  const s = route(3001, '/srv/assets');
  assert.match(s, /alias \/srv\/assets\//);
  assert.match(s, /proxy_cache off/);
  assert.match(s, /X-Geosub-Release "3001"/);
  assert.throws(() => route(80, '/srv/assets'));
  assert.throws(() => safePath('/tmp/../etc'));
  assert.throws(() => safePath('/srv/assets;evil'));
});
test('proxy restores the visitor IP only from Cloudflare edges', () => {
  const s = route(3001, '/srv/assets');
  const trusted = [...s.matchAll(/^set_real_ip_from (\S+);$/gm)].map(m => m[1]);
  assert.deepEqual(trusted, [...CLOUDFLARE_EDGE_RANGES]);
  assert.equal(trusted.length, 22);
  for (const broad of ['0.0.0.0/0', '::/0', '127.0.0.1', '10.0.0.0/8']) assert.ok(!trusted.includes(broad));
  assert.match(s, /^real_ip_header CF-Connecting-IP;$/m);
  assert.doesNotMatch(s, /real_ip_header X-Forwarded-For/);
  assert.ok(s.indexOf('real_ip_header') < s.indexOf('location '), 'server-level, before locations');
  assert.match(s, /proxy_set_header X-Real-IP \$remote_addr;/);
  assert.match(s, /proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;/);
});

test('content rollback keeps default-only restriction for unknown, reversed or modified readers', t => {
  const r = fixture(t);
  writeFileSync(join(r, 'old', 'reader'), 'old');
  writeFileSync(join(r, 'next', 'reader'), 'new');
  const fp = text => createHash('sha256').update('reader:' + createHash('sha256').update(text).digest('hex')).digest('hex');
  const policy = {files:['reader'], approvedPairs:[{from:fp('new'), to:fp('old')}]};
  assert.equal(contentRollbackCompatible(join(r,'next'), join(r,'old'), policy), true);
  assert.equal(contentRollbackCompatible(join(r,'old'), join(r,'next'), policy), false);
  writeFileSync(join(r,'old','reader'), 'changed');
  assert.equal(contentRollbackCompatible(join(r,'next'), join(r,'old'), policy), false);
  assert.equal(contentRollbackCompatible('/missing', join(r,'old'), policy), false);
  assert.equal(contentRollbackCompatible(join(r,'next'), join(r,'old'), {files:[],approvedPairs:[]}), false);
});

test('legacy and current task units launch 0644 scripts through Bash, including nested commands', t => {
  const r=fixture(t); const wrapper=join(r,'wrapper.sh'), child=join(r,'child.sh');
  writeFileSync(wrapper,'#!/bin/bash\nshift 2\nexec "$@"\n',{mode:0o644});
  writeFileSync(child,'#!/bin/bash\nprintf "%s" "$1"\nexit 7\n',{mode:0o644});
  const unit=taskUnitText(`[Service]\nExecStart=${wrapper} fixture -- ${child} preserved\n`,r,r);
  const launch=taskLaunch(unit);
  assert.equal(launch.scripts.length,2);
  const args=unit.match(/^ExecStart=(.+)$/m)[1].split(' ');
  const result=spawnSync(args.shift(),args,{encoding:'utf8'});
  assert.equal(result.status,7);assert.equal(result.stdout,'preserved');
  assert.throws(()=>taskLaunch(`[Service]\nExecStart=${wrapper} fixture -- ${child}`),/explicit Bash/);
});
const DEPLOY_SCRIPT_PREFIX = '/opt/geosub/geosub-backend/deploy/linux-arm64/';
function shippedTaskScriptUrl(script, baseUrl = import.meta.url) {
  if (script.startsWith(DEPLOY_SCRIPT_PREFIX)) {
    return new URL('./' + script.slice(DEPLOY_SCRIPT_PREFIX.length), baseUrl);
  }
  return new URL('../../../' + script.replace('/opt/geosub/', ''), baseUrl);
}
test('all shipped scheduled task templates have explicit interpreters and readable shell sources', (t) => {
  const dir=new URL('./systemd/',import.meta.url);
  const strippedRoot=fixture(t);
  const strippedController=join(strippedRoot,'releases','controllers','0'.repeat(40));
  mkdirSync(strippedController,{recursive:true});
  for(const file of readdirSync(dir).filter(x=>x.endsWith('.service')&&x!=='geosub-web.service')) {
    const text=readFileSync(new URL(file,dir),'utf8');
    const launch=taskLaunch(text); assert.equal(launch.executable,'/bin/bash',file);
    for(const script of launch.scripts){
      const source=shippedTaskScriptUrl(script);
      assert.equal(spawnSync('/bin/bash',['-n',source.pathname]).status,0,file+': '+script);
      if(script.startsWith(DEPLOY_SCRIPT_PREFIX)){
        const rel=script.slice(DEPLOY_SCRIPT_PREFIX.length);
        writeFileSync(join(strippedController,rel),readFileSync(source));
        const strippedSource=shippedTaskScriptUrl(script,new URL(`file://${strippedController}/rolling-release.test.mjs`));
        assert.equal(strippedSource.pathname,join(strippedController,rel));
        assert.equal(spawnSync('/bin/bash',['-n',strippedSource.pathname]).status,0,file+' (stripped controller): '+script);
      }
    }
  }
});

test('oneshot activating and stopping states block migration until the task terminates', () => {
  for(const state of ['activating','active','deactivating','reloading','unknown','']) assert.equal(taskIsBusy(state),true,state);
  for(const state of ['inactive','failed']) assert.equal(taskIsBusy(state),false,state);
});

test('scheduled task environment targets the active slot after upgrade and rollback', t => {
  const root=fixture(t), envFile=join(root,'base.env'), live=join(root,'live');
  writeFileSync(envFile,'export GEOSUB_WEB_HEALTH_URL=http://127.0.0.1:3000/api/health\n');
  const source=readFileSync(new URL('./rolling-release.mjs',import.meta.url),'utf8');
  const body=source.slice(source.indexOf('function taskUnits(release) {'),source.indexOf('function installWeb(release) {'));
  let wrapper;
  const taskUnits=runInNewContext(body+'; taskUnits',{root,envFile,live,timers:[],path:{join},webRuntime,webRuntimeEnv,ownedTaskTimers,fs:{existsSync:()=>true},atomic:(file,text)=>{if(file===join(root,'task.env'))wrapper=text;},run:()=>{}});
  for(const port of [3001,3002,3001]) {
    taskUnits({port,dist:'.next',app:join(root,'active-web','ai-price-site')});writeFileSync(join(root,'task.env'),wrapper);
    const result=spawnSync('/bin/bash',['-c','source "$1"; printf "%s|%s|%s" "$GEOSUB_WEB_HEALTH_URL" "$GEOSUB_NEXT_DIST_DIR" "$GEOSUB_FRONTEND_DIR"','test',join(root,'task.env')],{encoding:'utf8'});
    assert.equal(result.status,0);assert.equal(result.stdout,`http://127.0.0.1:${port}/api/health|.next|${root}/active-web/ai-price-site`);
  }
});


test('finalization rejects stale, migrated, recovered or differently routed candidates before writing', async () => {
  const {finalizeExistingCandidate} = await import('./rolling-finalize-lib.mjs');
  const previous={id:'old',commit:'b'.repeat(40)};
  const target={id:'new',commit:'a'.repeat(40),dir:'/retained/new'};
  const input={prior:{id:'attempt',operation:'upgrade',status:'failed',detail:'Command failed: post-deploy-check.sh; recovery=incomplete',migration:{required:false},previous,target},state:{active:previous},expectedCommit:target.commit,latestAttempt:'attempt',liveDir:target.dir,routeMatches:true,runtimeMatches:true};
  for(const mutate of [x=>x.prior.status='succeeded',x=>x.prior.operation='rollback',x=>x.prior.detail='recovery=verified',x=>x.prior.migration.required=true,x=>x.prior.timers={timer:{active:true}},x=>x.expectedCommit='c'.repeat(40),x=>x.latestAttempt='later',x=>x.state.active.id='other',x=>x.liveDir='/other',x=>x.routeMatches=false,x=>x.runtimeMatches=false]) {
    const value=JSON.parse(JSON.stringify(input));mutate(value);
    let calls=0;
    await assert.rejects(finalizeExistingCandidate(value,{verify:()=>{calls++;},record:()=>{calls++;}}));
    assert.equal(calls,0);
  }
  let writes=0;
  await assert.rejects(finalizeExistingCandidate(input,{verify:()=>{throw Error('gate still fails');},record:()=>{writes++;}}),/gate still fails/);
  assert.equal(writes,0);
  const calls=[];
  await finalizeExistingCandidate(input,{verify:async release=>{assert.deepEqual(release,target);calls.push('verify');},record:next=>{assert.deepEqual(next,{active:target,previous});calls.push('record');}});
  assert.deepEqual(calls,['verify','record']);
  assert.equal(input.prior.status,'failed','original failure must remain intact');
});

test('legacy timed bash failure requires the prepared candidate and a complete pre-reversal schedule snapshot', async () => {
  const { finalizeExistingCandidate } = await import('./rolling-finalize-lib.mjs');
  const { writeTimers } = await import('./rolling-release-lib.mjs');
  const normal = Object.fromEntries([...timers, ...optionalGrowthTimers].map(t => [t, { active: true, enabled: 'enabled' }]));
  const preparedAttempt = '20261229T142604Z-359';
  const previous = { id: 'old' };
  const target = { id: 'aaaaaaaaaaaa-' + preparedAttempt, commit: 'a'.repeat(40), dir: '/candidate' };
  // Synthetic receipt in the old controller's format. Recovery overwrote post_deploy.
  const prior = {
    id: '20261229T143327Z-184', operation: 'upgrade', status: 'failed', previous, target, preparedAttempt,
    step: 'recovery_prices', recoveryFailure: 'recovery_prices', routeRecovery: 'incomplete', manualHold: true,
    detail: 'spawnSync bash ETIMEDOUT; recovery=incomplete',
    migration: { required: false, reason: 'database-inputs-unchanged', files: [] },
    priceCheck: { plans: 4, pages: 8, prices: 276 }, switchDrain: { probes: 3 }, beforeRecoveryStop: { probes: 3 },
    schedule: { previous: normal, normal, drift: [] },
    timers: Object.fromEntries(writeTimers.map(t => [t, normal[t]])),
  };
  const input = { prior, state: { active: previous }, expectedCommit: target.commit, latestAttempt: prior.id,
    liveDir: target.dir, routeMatches: true, runtimeMatches: true };
  const calls = [];
  const actions = {
    readSchedule: () => { calls.push('inventory'); return normal; },
    verify: () => calls.push('verify'), record: () => calls.push('record'),
  };
  for (const change of [
    p => delete p.preparedAttempt, p => p.target.id = 'other', p => p.failureStep = 'switch',
    p => p.step = 'content_fence', p => p.recoveryFailure = 'recovery_switch',
    p => p.routeRecovery = 'verified', p => p.manualHold = false, p => p.recoveryPriceCheck = {},
    p => p.recoveryDrain = {}, p => p.beforeCleanup = {}, p => delete p.switchDrain,
    p => p.beforeRecoveryStop.probes = '3', p => p.priceCheck.prices = true,
    p => p.detail = 'spawnSync node ETIMEDOUT; recovery=incomplete',
    p => p.detail = 'other post-deploy-check.sh; recovery=incomplete',
    p => p.detail = 'spawnSync bash ETIMEDOUT; recovery=verified',
    p => p.migration.required = true, p => p.migration.files.push('schema.sql'), p => p.backup = '/dump',
    p => delete p.schedule, p => p.schedule.drift.push(writeTimers[0]), p => delete p.schedule.previous[writeTimers[0]],
    p => p.schedule.normal[writeTimers[1]].active = false, p => p.timers = {}, p => p.timers = null,
    p => delete p.timers[writeTimers[0]], p => p.timers.extra = {}, p => p.timers[writeTimers[0]].enabled = 'disabled',
    p => p.timers[writeTimers[0]].active = false, p => p.timers[writeTimers[0]].extra = true,
  ]) {
    const copy = JSON.parse(JSON.stringify(input));
    change(copy.prior);
    await assert.rejects(finalizeExistingCandidate(copy, actions), String(change));
    assert.deepEqual(calls, [], String(change));
  }
  await finalizeExistingCandidate(input, actions);
  assert.deepEqual(calls, ['inventory', 'verify', 'inventory', 'record']);
  assert.equal(prior.status, 'failed');
});

test('v2 exact contracts bind both file scopes and per-target token capability', async t => {
  const {fingerprint,rollbackPlan}=await import('./content-release-contract.cjs').then(m=>m.default);
  const r=fixture(t),from=join(r,'next'),to=join(r,'old');
  writeFileSync(join(from,'reader'),'current tokens');writeFileSync(join(to,'reader'),'retained plain');
  writeFileSync(join(from,'gate'),'all three targets');
  const files=['reader','gate'],toFiles=['reader'];
  const pair={format:2,from:fingerprint(from,files),to:fingerprint(to,toFiles),toFiles,targets:[{id:'overview:zh:claude',facts:false}],reason:'Synthetic exact pair',evidence:'local synthetic test'};
  const policy={files,approvedPairs:[pair]};
  assert.equal(rollbackPlan(from,to,policy).mode,'audited-compatible-readers');
  assert.equal(rollbackPlan(from,to,policy).targets[0].facts,false);
  assert.equal(rollbackPlan(to,from,policy).mode,'code-default-required');
  assert.equal(rollbackPlan(from,to,{...policy,approvedPairs:[{...pair,targets:[{id:'evil',facts:true}]}]}).mode,'code-default-required');
  writeFileSync(join(from,'gate'),'changed gate');
  assert.equal(rollbackPlan(from,to,policy).mode,'code-default-required');
  writeFileSync(join(from,'gate'),'all three targets');writeFileSync(join(to,'reader'),'one changed byte');
  assert.equal(rollbackPlan(from,to,policy).mode,'code-default-required');
  assert.throws(()=>fingerprint(from,['../reader']));
  assert.throws(()=>fingerprint(from,['reader','reader']));
  rmSync(join(from,'gate'));symlinkSync(join(from,'reader'),join(from,'gate'));
  assert.throws(()=>fingerprint(from,files));
});
test('missing files in another retained scope do not hide a later exact pair', async t => {
  const {fingerprint,rollbackPlan}=await import('./content-release-contract.cjs').then(m=>m.default);
  const r=fixture(t),from=join(r,'next'),to=join(r,'old');
  writeFileSync(join(from,'reader'),'current');writeFileSync(join(to,'reader'),'retained');
  const pair={
    format:2,from:fingerprint(from,['reader']),to:fingerprint(to,['reader']),toFiles:['reader'],
    targets:[{id:'overview:en:chatgpt',facts:false}],reason:'Exact synthetic pair',evidence:'local test',
  };
  const other={...pair,toFiles:['reader','absent-in-this-release']};
  const policy={files:['reader'],approvedPairs:[other,pair]};
  assert.deepEqual(rollbackPlan(from,to,policy).targets,pair.targets);
  assert.equal(rollbackPlan(from,to,{...policy,approvedPairs:[other]}).mode,'code-default-required');
  writeFileSync(join(to,'reader'),'changed');
  assert.equal(rollbackPlan(from,to,policy).mode,'code-default-required');
  rmSync(join(to,'reader'));
  assert.equal(rollbackPlan(from,to,policy).mode,'code-default-required');
});

test('prepared spare refuses state drift, incomplete reset or disable, and an occupied port', async () => {
  const source = readFileSync(new URL('./rolling-release.mjs', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('async function vacatePreparedSlot('), source.indexOf('async function switchWithPrices('));
  const spare = { port: 3002, unit: 'spare.service' };
  const reset = 'reset-failed spare.service', disable = 'disable --now spare.service';
  for (const [changeAt, patch, expected] of [
    [2, { ActiveState: 'active' }, []],
    [2, { UnitFileState: 'disabled' }, []],
    [3, { ActiveState: 'failed' }, [reset]],
    [3, { Job: '42' }, [reset]],
    [4, { MainPID: '77' }, [reset, disable]],
    [4, { UnitFileState: 'enabled' }, [reset, disable]],
    [4, { ActiveState: 'failed' }, [reset, disable]],
    [0, {}, [reset, disable, 'port-busy']],
  ]) {
    let reads = 0;
    const events = [];
    const unit = { LoadState: 'loaded', Job: '', UnitFileState: 'enabled', ActiveState: 'failed', MainPID: '0', ExecMainStatus: '143' };
    const context = {
      state: { previous: spare }, attempt: {}, old: { port: 3001 }, release: { port: 3002 },
      confirmOffTraffic: async () => { events.push('off-traffic'); },
      read(bin, args) {
        if (++reads === changeAt) Object.assign(unit, patch);
        return args.at(-1).split('=')[1].split(',').map(k => k + '=' + unit[k]).join('\n');
      },
      run(bin, args) {
        events.push(args.join(' '));
        if (args[0] === 'reset-failed') unit.ActiveState = 'inactive';
        if (args[0] === 'disable') unit.UnitFileState = 'disabled';
      },
      assertIdlePort: async () => { events.push('port-busy'); throw Error('Port occupied'); },
    };
    await assert.rejects(runInNewContext(body + '\nvacatePreparedSlot(release)', context),
      changeAt ? /Unexpected retained slot state|Retained instance did not stop/ : /Port occupied/);
    assert.deepEqual(events, ['off-traffic', ...expected]);
  }
});

test('controller gates precede every switch and finalization uses all-target read-only verification', () => {
  const code=readFileSync(new URL('./rolling-release.mjs',import.meta.url),'utf8');
  assert.ok(code.includes("contentGate(old, ['upgrade'])"));
  assert.ok(code.includes("contentGate(old, ['verify-closed', '--production'])"));
  const guard = code.slice(code.indexOf('async function switchWithPrices('), code.indexOf('const activeTimers ='));
  assert.ok(guard.includes("contentGate(to, ['verify-closed', '--production']);"));
  assert.ok(guard.includes("contentGate(to, ['verify-origin', `http://127.0.0.1:${to.port}`, '--production']);"));
  assert.match(code, /await switchWithPrices\(old, attempt\.target, false, [^\n]+\{\s*collectorAdmission\?\.assertHeld\(\);/);
  assert.match(code, /await switchWithPrices\(attempt\.target, old, true, [^\n]+\{\s*collectorAdmission\?\.assertHeld\(\);/);
  assert.ok(code.includes("contentGate(release, ['verify-closed', '--production'])"));
  assert.ok(code.includes("path.join(here, 'content-release-fence.cjs')"));
  assert.ok(!code.includes("['scripts/content-deploy-fence.cjs', compatible"));
});

test('optional growth timers are included only when both timer and service units are installed on the host', t => {
  const systemdDir = join(fixture(t), 'systemd');
  mkdirSync(systemdDir, { recursive: true });
  assert.deepEqual(installedOptionalTimers(systemdDir), []);
  assert.deepEqual(managedTimers(systemdDir), timers);

  // Timer without service must still be excluded
  writeFileSync(join(systemdDir, 'geosub-growth-bing-shadow.timer'), '[Timer]\n');
  assert.deepEqual(installedOptionalTimers(systemdDir), []);

  // Installed Bing timer+service included; uninstalled Google excluded
  writeFileSync(join(systemdDir, 'geosub-growth-bing-shadow.service'), '[Service]\n');
  assert.deepEqual(installedOptionalTimers(systemdDir), ['geosub-growth-bing-shadow.timer']);
  assert.deepEqual(managedTimers(systemdDir), [...timers, 'geosub-growth-bing-shadow.timer']);

  // Both installed
  writeFileSync(join(systemdDir, 'geosub-growth-google-shadow.timer'), '[Timer]\n');
  writeFileSync(join(systemdDir, 'geosub-growth-google-shadow.service'), '[Service]\n');
  assert.deepEqual(installedOptionalTimers(systemdDir), optionalGrowthTimers);

  // Persistent /dev/null symlink mask on service or timer MUST be preserved (never unmasked)
  rmSync(join(systemdDir, 'geosub-growth-bing-shadow.service'));
  symlinkSync('/dev/null', join(systemdDir, 'geosub-growth-bing-shadow.service'));
  assert.deepEqual(installedOptionalTimers(systemdDir), ['geosub-growth-google-shadow.timer']);
  assert.equal(lstatSync(join(systemdDir, 'geosub-growth-bing-shadow.service')).isSymbolicLink(), true);
  assert.equal(readlinkSync(join(systemdDir, 'geosub-growth-bing-shadow.service')), '/dev/null');

  // Empty 0-byte file mask on timer MUST also be excluded
  rmSync(join(systemdDir, 'geosub-growth-google-shadow.timer'));
  writeFileSync(join(systemdDir, 'geosub-growth-google-shadow.timer'), '');
  assert.deepEqual(installedOptionalTimers(systemdDir), []);

  // Per systemd.unit(5), /etc/systemd/system takes precedence over /run/systemd/system,
  // which takes precedence over /usr/lib/systemd/system:
  // 1) An unmasked unit in /etc overrides a /dev/null mask in /run (actually loaded = /etc -> unmasked).
  const fhsRoot = join(fixture(t), 'fhs');
  const fhsEtc = join(fhsRoot, 'etc/systemd/system');
  const fhsRun = join(fhsRoot, 'run/systemd/system');
  const fhsUsrLib = join(fhsRoot, 'usr/lib/systemd/system');
  mkdirSync(fhsEtc, { recursive: true });
  mkdirSync(fhsRun, { recursive: true });
  mkdirSync(fhsUsrLib, { recursive: true });

  writeFileSync(join(fhsEtc, 'geosub-growth-google-shadow.timer'), '[Timer]\n');
  writeFileSync(join(fhsEtc, 'geosub-growth-google-shadow.service'), '[Service]\n');
  symlinkSync('/dev/null', join(fhsRun, 'geosub-growth-google-shadow.service'));
  assert.deepEqual(
    installedOptionalTimers(fhsEtc),
    ['geosub-growth-google-shadow.timer'],
    'unmasked /etc unit overrides /run mask per systemd.unit(5)',
  );

  // 2) When /etc has no unit file, a /run /dev/null mask shadows /usr/lib vendor unit -> masked.
  writeFileSync(join(fhsUsrLib, 'geosub-growth-bing-shadow.timer'), '[Timer]\n');
  writeFileSync(join(fhsUsrLib, 'geosub-growth-bing-shadow.service'), '[Service]\n');
  assert.deepEqual(
    installedOptionalTimers(fhsEtc),
    optionalGrowthTimers,
    'vendor unit in /usr/lib is loaded when neither /etc nor /run shadows it',
  );
  symlinkSync('/dev/null', join(fhsRun, 'geosub-growth-bing-shadow.service'));
  assert.deepEqual(
    installedOptionalTimers(fhsEtc),
    ['geosub-growth-google-shadow.timer'],
    '/run mask shadows /usr/lib vendor unit when /etc has no unit',
  );

  // 3) A /etc mask shadows an unmasked /run or /usr/lib unit.
  rmSync(join(fhsEtc, 'geosub-growth-google-shadow.service'));
  symlinkSync('/dev/null', join(fhsEtc, 'geosub-growth-google-shadow.service'));
  rmSync(join(fhsRun, 'geosub-growth-google-shadow.service'));
  writeFileSync(join(fhsRun, 'geosub-growth-google-shadow.service'), '[Service]\n');
  assert.deepEqual(installedOptionalTimers(fhsEtc), []);
});

test('pauseTimers and restoreTimers preserve original active and enabled states for optional growth timers', async () => {
  const source = readFileSync(new URL('./rolling-release.mjs', import.meta.url), 'utf8');
  const pauseBody = source.slice(source.indexOf('async function pauseTimers('), source.indexOf('function validateTaskUnits('));
  const states = {
    'geosub-growth-bing-shadow.timer': { active: true, enabled: 'enabled' },
    'geosub-growth-google-shadow.timer': { active: false, enabled: 'disabled' },
  };
  const started = [], stopped = [];
  let savedTimersJson = null;
  const ctx = {
    activeTimers: () => Object.keys(states),
    serviceActive: name => states[name].active,
    enabled: name => states[name].enabled,
    json: () => ({}),
    save: (_f, v) => { savedTimersJson = v; },
    path: { join },
    root: '/opt/geosub/releases',
    attempt: {},
    paused: false,
    evidence: () => {},
    run: (_bin, argv) => {
      if (argv[0] === 'stop') { stopped.push(argv[1]); states[argv[1]].active = false; }
      if (argv[0] === 'start') { started.push(argv[1]); states[argv[1]].active = true; }
    },
    read: () => 'inactive',
    taskIsBusy,
    sleep: async () => {},
  };
  const { pauseTimers, restoreTimers } = runInNewContext(pauseBody + '; ({ pauseTimers, restoreTimers })', ctx);
  await pauseTimers();
  assert.deepEqual(stopped, ['geosub-growth-bing-shadow.timer'], 'only originally active timer is stopped');
  assert.deepEqual(JSON.parse(JSON.stringify(savedTimersJson['geosub-growth-google-shadow.timer'])), { active: false, enabled: 'disabled' });

  restoreTimers();
  assert.deepEqual(started, ['geosub-growth-bing-shadow.timer']);
  assert.equal(states['geosub-growth-bing-shadow.timer'].active, true);
  assert.equal(states['geosub-growth-google-shadow.timer'].active, false);
});

test('drop-in handoff keeps 20-live-slot.conf while 10-bash-launch.conf would re-override ExecStart, and cleans up once safe', t => {
  const root = fixture(t);
  const systemdDir = join(root, 'etc-systemd');
  const controlRoot = join(root, 'releases');
  const liveDir = join(controlRoot, 'live');
  mkdirSync(systemdDir, { recursive: true });

  const unit = 'geosub-growth-bing-shadow.service';
  const dropInDir = join(systemdDir, `${unit}.d`);
  mkdirSync(dropInDir, { recursive: true });

  const shippedTemplate = readFileSync(new URL(`./systemd/${unit}`, import.meta.url), 'utf8');
  const normalizedBaseUnit = taskUnitText(shippedTemplate, liveDir, controlRoot);
  writeFileSync(join(systemdDir, unit), normalizedBaseUnit, { mode: 0o644 });

  // Case 1: Legacy 10-bash-launch.conf pointing to /opt/geosub/geosub-backend + temporary 20-live-slot.conf
  const legacy10Path = join(dropInDir, '10-bash-launch.conf');
  const temp20Path = join(dropInDir, '20-live-slot.conf');
  writeFileSync(
    legacy10Path,
    '[Service]\nExecStart=\nExecStart=/bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-system-task.sh growth_bing_shadow -- /bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-growth-bing-shadow.sh\n',
  );
  writeFileSync(
    temp20Path,
    `[Service]\nEnvironment=GEOSUB_ENV_FILE=${controlRoot}/task.env\nWorkingDirectory=${liveDir}/geosub-backend\nExecStart=\nExecStart=/bin/bash ${liveDir}/geosub-backend/deploy/linux-arm64/run-system-task.sh growth_bing_shadow -- /bin/bash ${liveDir}/geosub-backend/deploy/linux-arm64/run-growth-bing-shadow.sh\n`,
  );

  // Prove why naive removal of 20-live-slot.conf would break: 10-bash-launch.conf re-overrides ExecStart!
  const ifNaivelyRemoved = effectiveSystemdService(normalizedBaseUnit, [
    { name: '10-bash-launch.conf', text: readFileSync(legacy10Path, 'utf8') },
  ]);
  assert.match(ifNaivelyRemoved.execStarts[0], /^\/bin\/bash \/opt\/geosub\/geosub-backend\//);

  // Reconcile MUST retain 20-live-slot.conf so final effective command stays unique and targets liveDir
  const retained = reconcileTemporaryLiveDropIn({
    systemdDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(retained.action, 'retained');
  assert.equal(existsSync(temp20Path), true, '20-live-slot.conf must remain while 10-bash-launch.conf overrides ExecStart');
  assert.equal(retained.effective.execStarts.length, 1);
  assert.ok(retained.effective.execStarts[0].includes(`${liveDir}/geosub-backend/`));
  assert.ok(!retained.effective.execStarts[0].includes('/opt/geosub/geosub-backend/'));

  // Case 2: Once 10-bash-launch.conf is retired, base unit uniquely targets liveDir, so 20-live-slot.conf is cleaned up
  rmSync(legacy10Path);
  const removed = reconcileTemporaryLiveDropIn({
    systemdDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(removed.action, 'removed');
  assert.equal(existsSync(temp20Path), false, '20-live-slot.conf must be removed once base unit uniquely targets live');
  assert.equal(existsSync(dropInDir), false, 'empty drop-in directory is cleaned up');
  assert.equal(removed.effective.execStarts.length, 1);
  assert.ok(removed.effective.execStarts[0].includes(`${liveDir}/geosub-backend/`));

  // Case 3: A higher-priority conflicting drop-in (e.g. 30-conflict.conf) fails closed
  //         in preflight AND never writes 20-live-slot.conf to disk!
  mkdirSync(dropInDir, { recursive: true });
  writeFileSync(
    join(dropInDir, '30-conflict.conf'),
    '[Service]\nExecStart=\nExecStart=/bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-system-task.sh growth_bing_shadow -- /bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-growth-bing-shadow.sh\n',
  );
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );
  assert.throws(
    () =>
      reconcileTemporaryLiveDropIn({
        systemdDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );
  assert.equal(existsSync(temp20Path), false, 'conflicting drop-in must reject before writing 20-live-slot.conf');

  // Verify controller calls planTemporaryLiveDropIn inside validateTaskUnits BEFORE proxySwitch
  const controllerCode = readFileSync(new URL('./rolling-release.mjs', import.meta.url), 'utf8');
  const validateSection = controllerCode.slice(
    controllerCode.indexOf('function validateTaskUnits(release) {'),
    controllerCode.indexOf('function verifyOptionalLiveUnits('),
  );
  assert.ok(validateSection.includes('planTemporaryLiveDropIn('), 'validateTaskUnits must preflight drop-in conflicts before switch');
  const switchAt = controllerCode.indexOf('proxySwitch(attempt.target,');
  for (const step of ['validateTaskUnits(release);', 'validateTaskUnits(attempt.target);']) {
    const at = controllerCode.indexOf(step);
    assert.ok(at >= 0 && at < switchAt, `${step} must precede traffic switch`);
  }

  // Case 4: Exact template command match — a drop-in under liveDir with altered task name/args/WorkingDirectory
  //         MUST NOT be treated as matching the shipped service template!
  rmSync(join(dropInDir, '30-conflict.conf'));
  writeFileSync(
    legacy10Path,
    `[Service]\nExecStart=\nExecStart=/bin/bash ${liveDir}/geosub-backend/deploy/linux-arm64/run-system-task.sh WRONG_TASK_NAME -- /bin/bash ${liveDir}/geosub-backend/deploy/linux-arm64/run-growth-bing-shadow.sh --extra-flag\n`,
  );
  const wrongArgsResult = reconcileTemporaryLiveDropIn({
    systemdDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(wrongArgsResult.action, 'retained', 'must retain 20-live-slot.conf when 10-*.conf alters task arguments');
  assert.equal(existsSync(temp20Path), true);
  assert.equal(
    wrongArgsResult.effective.execStarts[0],
    effectiveSystemdService(normalizedBaseUnit, []).execStarts[0],
    'retained 20-live-slot.conf restores exact template command',
  );
});

test('deleting /etc 20-live-slot.conf is blocked whenever a shadowed /run or inherited 20-live-slot.conf would take effect', t => {
  const root = fixture(t);
  const fhsRoot = join(root, 'chroot');
  const etcDir = join(fhsRoot, 'etc/systemd/system');
  const runDir = join(fhsRoot, 'run/systemd/system');
  const controlRoot = join(root, 'releases');
  const liveDir = join(controlRoot, 'live');
  const unit = 'geosub-growth-bing-shadow.service';

  const etcUnitDropIn = join(etcDir, `${unit}.d`);
  const runUnitDropIn = join(runDir, `${unit}.d`);
  mkdirSync(etcUnitDropIn, { recursive: true });
  mkdirSync(runUnitDropIn, { recursive: true });

  const shippedTemplate = readFileSync(new URL(`./systemd/${unit}`, import.meta.url), 'utf8');
  const normalizedBaseUnit = taskUnitText(shippedTemplate, liveDir, controlRoot);
  writeFileSync(join(etcDir, unit), normalizedBaseUnit, { mode: 0o644 });

  const etcTemp20 = join(etcUnitDropIn, '20-live-slot.conf');
  const runTemp20 = join(runUnitDropIn, '20-live-slot.conf');

  // /run has a same-named 20-live-slot.conf pointing to legacy /opt/geosub/geosub-backend
  writeFileSync(
    runTemp20,
    '[Service]\nExecStart=\nExecStart=/bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-system-task.sh growth_bing_shadow -- /bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-growth-bing-shadow.sh\n',
  );

  // Even before /etc/.../20-live-slot.conf exists, preflight sees /run/.../20-live-slot.conf and plans 'retain' (never 'clean')
  const initialPlan = planTemporaryLiveDropIn({
    systemdDir: etcDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(initialPlan.action, 'retain');

  const written = reconcileTemporaryLiveDropIn({
    systemdDir: etcDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(written.action, 'retained');
  assert.equal(existsSync(etcTemp20), true);

  // Subsequent reconcile while /run/.../20-live-slot.conf is still present MUST NOT delete /etc/.../20-live-slot.conf
  const secondPass = reconcileTemporaryLiveDropIn({
    systemdDir: etcDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(secondPass.action, 'retained', 'must keep /etc 20-live-slot.conf while /run 20-live-slot.conf would unshadow');
  assert.equal(existsSync(etcTemp20), true);

  // Once /run/.../20-live-slot.conf is removed, /etc/.../20-live-slot.conf can finally be removed
  rmSync(runTemp20);
  const cleaned = reconcileTemporaryLiveDropIn({
    systemdDir: etcDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(cleaned.action, 'removed');
  assert.equal(existsSync(etcTemp20), false);
});

test('preflight evaluates inherited systemd drop-in directories (service.d, dash-prefixes, vendor dirs, and aliases)', t => {
  const root = fixture(t);
  const fhsRoot = join(root, 'chroot');
  const etcDir = join(fhsRoot, 'etc/systemd/system');
  const runDir = join(fhsRoot, 'run/systemd/system');
  const usrLibDir = join(fhsRoot, 'usr/lib/systemd/system');
  const controlRoot = join(root, 'releases');
  const liveDir = join(controlRoot, 'live');
  const unit = 'geosub-growth-bing-shadow.service';

  mkdirSync(etcDir, { recursive: true });
  mkdirSync(runDir, { recursive: true });
  mkdirSync(usrLibDir, { recursive: true });

  const shippedTemplate = readFileSync(new URL(`./systemd/${unit}`, import.meta.url), 'utf8');
  const normalizedBaseUnit = taskUnitText(shippedTemplate, liveDir, controlRoot);
  writeFileSync(join(etcDir, unit), normalizedBaseUnit, { mode: 0o644 });

  const conflicting30 =
    '[Service]\nExecStart=\nExecStart=/bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-system-task.sh growth_bing_shadow -- /bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-growth-bing-shadow.sh\n';

  for (const inheritedDir of [
    join(etcDir, 'service.d'),
    join(etcDir, 'geosub-.service.d'),
    join(etcDir, 'geosub-growth-.service.d'),
    join(runDir, 'geosub-growth-bing-.service.d'),
    join(usrLibDir, 'service.d'),
  ]) {
    mkdirSync(inheritedDir, { recursive: true });
    const confFile = join(inheritedDir, '30-inherited-conflict.conf');
    writeFileSync(confFile, conflicting30);
    assert.throws(
      () =>
        planTemporaryLiveDropIn({
          systemdDir: etcDir,
          unit,
          baseUnitText: normalizedBaseUnit,
          liveDir,
          controlRoot,
        }),
      /Conflicting systemd drop-in override/,
      `must catch conflict in ${inheritedDir} before switch`,
    );
    rmSync(confFile);
  }

  // Masking an inherited service.d drop-in in <unit>.d/30-inherited-conflict.conf -> /dev/null neutralizes it per systemd.unit(5)
  mkdirSync(join(etcDir, 'service.d'), { recursive: true });
  writeFileSync(join(etcDir, 'service.d', '30-inherited-conflict.conf'), conflicting30);
  mkdirSync(join(etcDir, `${unit}.d`), { recursive: true });
  symlinkSync('/dev/null', join(etcDir, `${unit}.d`, '30-inherited-conflict.conf'));
  const maskedPlan = planTemporaryLiveDropIn({
    systemdDir: etcDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(maskedPlan.action, 'clean');
  rmSync(join(etcDir, 'service.d', '30-inherited-conflict.conf'));
  rmSync(join(etcDir, `${unit}.d`, '30-inherited-conflict.conf'));

  // A lower-numbered inherited drop-in (e.g. geosub-.service.d/10-legacy.conf) is detected and overridden by retaining 20-live-slot.conf
  mkdirSync(join(etcDir, 'geosub-.service.d'), { recursive: true });
  writeFileSync(join(etcDir, 'geosub-.service.d', '10-legacy.conf'), conflicting30);
  const retainedForPrefix = reconcileTemporaryLiveDropIn({
    systemdDir: etcDir,
    unit,
    baseUnitText: normalizedBaseUnit,
    liveDir,
    controlRoot,
  });
  assert.equal(retainedForPrefix.action, 'retained');
  assert.equal(existsSync(join(etcDir, `${unit}.d`, '20-live-slot.conf')), true);
  rmSync(join(etcDir, 'geosub-.service.d', '10-legacy.conf'));

  // Unit alias drop-in (alias.service -> geosub-growth-bing-shadow.service) is also checked in preflight
  symlinkSync(unit, join(etcDir, 'bing-shadow-alias.service'));
  mkdirSync(join(etcDir, 'bing-shadow-alias.service.d'), { recursive: true });
  writeFileSync(join(etcDir, 'bing-shadow-alias.service.d', '30-alias-conflict.conf'), conflicting30);
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir: etcDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );
});

test('systemd.exec(5) environment precedence: EnvironmentFile, UnsetEnvironment, PassEnvironment, quoting and line continuations', t => {
  const root = fixture(t);
  const fhsRoot = join(root, 'chroot');
  const etcDir = join(fhsRoot, 'etc/systemd/system');
  const controlRoot = join(root, 'releases');
  const liveDir = join(controlRoot, 'live');
  const unit = 'geosub-growth-bing-shadow.service';
  const dropInDir = join(etcDir, `${unit}.d`);
  mkdirSync(dropInDir, { recursive: true });

  const shippedTemplate = readFileSync(new URL(`./systemd/${unit}`, import.meta.url), 'utf8');
  const normalizedBaseUnit = taskUnitText(shippedTemplate, liveDir, controlRoot);
  writeFileSync(join(etcDir, unit), normalizedBaseUnit, { mode: 0o644 });

  // 1) EnvironmentFile= overrides Environment= per systemd.exec(5), even when placed in 10-*.conf BEFORE 20-live-slot.conf
  const benignEnvFile = join(root, 'benign-override.env');
  writeFileSync(benignEnvFile, 'GEOSUB_GROWTH_BING_ENABLED=true\n');
  const conf10 = join(dropInDir, '10-envfile.conf');
  writeFileSync(conf10, `[Service]\nEnvironmentFile=${benignEnvFile}\n`);
  assert.equal(
    planTemporaryLiveDropIn({
      systemdDir: etcDir,
      unit,
      baseUnitText: normalizedBaseUnit,
      liveDir,
      controlRoot,
    }).action,
    'clean',
    'mandatory existing EnvironmentFile that does not alter GEOSUB_ENV_FILE must succeed',
  );

  const badEnvFile = join(root, 'bad-override.env');
  writeFileSync(badEnvFile, 'GEOSUB_ENV_FILE=/opt/geosub/stale.env\n');
  writeFileSync(conf10, `[Service]\nEnvironmentFile=${badEnvFile}\n`);
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir: etcDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );

  // Also check if the base unit's own /etc/geosub/geosub.env defines GEOSUB_ENV_FILE=/wrong (even after shell 'export' lines)
  rmSync(conf10);
  mkdirSync(join(fhsRoot, 'etc/geosub'), { recursive: true });
  writeFileSync(
    join(fhsRoot, 'etc/geosub/geosub.env'),
    'export GEOSUB_GROWTH_BING_ENABLED=true\nGEOSUB_ENV_FILE="/etc/geosub/geosub.env"\n',
  );
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir: etcDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );
  writeFileSync(join(fhsRoot, 'etc/geosub/geosub.env'), 'GEOSUB_GROWTH_BING_ENABLED=true\n');
  assert.equal(
    planTemporaryLiveDropIn({
      systemdDir: etcDir,
      unit,
      baseUnitText: normalizedBaseUnit,
      liveDir,
      controlRoot,
    }).action,
    'clean',
  );

  // Mandatory missing EnvironmentFile= (no '-' prefix) fails service startup and must reject in preflight
  writeFileSync(conf10, `[Service]\nEnvironmentFile=${join(root, 'does-not-exist.env')}\n`);
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir: etcDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );
  rmSync(conf10);

  // 2) UnsetEnvironment= runs last per systemd.exec(5), stripping GEOSUB_ENV_FILE even when defined in 10-*.conf
  const unset10 = join(dropInDir, '10-unset.conf');
  for (const directive of [
    'UnsetEnvironment=GEOSUB_ENV_FILE',
    `UnsetEnvironment="GEOSUB_ENV_FILE=${controlRoot}/task.env"`,
  ]) {
    writeFileSync(unset10, `[Service]\n${directive}\n`);
    assert.throws(
      () =>
        planTemporaryLiveDropIn({
          systemdDir: etcDir,
          unit,
          baseUnitText: normalizedBaseUnit,
          liveDir,
          controlRoot,
        }),
      /Conflicting systemd drop-in override/,
      directive,
    );
  }

  // UnsetEnvironment= for a non-matching value or unrelated variable leaves GEOSUB_ENV_FILE intact
  writeFileSync(unset10, '[Service]\nUnsetEnvironment=OTHER_VAR GEOSUB_ENV_FILE=/nonmatching/task.env\n');
  assert.equal(
    planTemporaryLiveDropIn({
      systemdDir: etcDir,
      unit,
      baseUnitText: normalizedBaseUnit,
      liveDir,
      controlRoot,
    }).action,
    'clean',
  );
  rmSync(unset10);

  // 3) Backslash line continuation (with intervening comment) and quoting in Environment= / User=
  const cont30 = join(dropInDir, '30-continuation.conf');
  writeFileSync(
    cont30,
    '[Service]\nEnvironment="NOTE=hello\\sworld" \\\n# comment inside continuation\n  GEOSUB_ENV_FILE=/wrong/task.env\n',
  );
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir: etcDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );
  rmSync(cont30);

  // 4) systemctl show post-reload verifier evaluates Environment, EnvironmentFiles, and UnsetEnvironment accurately
  assert.equal(
    effectiveEnvFileFromSystemctlShow({
      envOut: `"NOTE=hello world" GEOSUB_ENV_FILE=${controlRoot}/task.env`,
      envFilesOut: `${join(fhsRoot, 'etc/geosub/geosub.env')} (ignore_errors=yes)`,
      unsetOut: 'OTHER_VAR',
    }).envFile,
    `${controlRoot}/task.env`,
  );
  assert.equal(
    effectiveEnvFileFromSystemctlShow({
      envOut: `GEOSUB_ENV_FILE=${controlRoot}/task.env GEOSUB_ENV_FILE=/overridden`,
    }).envFile,
    '/overridden',
  );
  assert.equal(
    effectiveEnvFileFromSystemctlShow({
      envOut: `GEOSUB_ENV_FILE=${controlRoot}/task.env`,
      envFilesOut: `${badEnvFile} (ignore_errors=no)`,
    }).envFile,
    '/opt/geosub/stale.env',
  );
  assert.equal(
    effectiveEnvFileFromSystemctlShow({
      envOut: `GEOSUB_ENV_FILE=${controlRoot}/task.env`,
      unsetOut: 'GEOSUB_ENV_FILE',
    }).envFile,
    '',
  );
});

test('two-layer Bash launch (run-system-task.sh -> run-growth-bing-shadow.sh) keeps reading task.env and selects live backend module', t => {
  const root = fixture(t);
  const envFile = join(root, 'geosub.env');
  const live = join(root, 'live');
  const staleBackend = join(root, 'stale-geosub-backend');
  const liveBackend = join(live, 'geosub-backend');
  const outDir = join(root, 'growth-out');
  const fakeBin = join(root, 'bin');
  mkdirSync(join(staleBackend, 'scripts'), { recursive: true });
  mkdirSync(join(liveBackend, 'scripts'), { recursive: true });
  mkdirSync(outDir, { recursive: true });
  mkdirSync(fakeBin, { recursive: true });

  // Stale backend script writes STALE marker; live backend script writes LIVE marker into GEOSUB_BING_OUTPUT_FILE
  writeFileSync(
    join(staleBackend, 'scripts/growth-bing-shadow.mjs'),
    "import { writeFileSync } from 'node:fs'; writeFileSync(process.env.GEOSUB_BING_OUTPUT_FILE, JSON.stringify({ backend: 'STALE', envFile: process.env.GEOSUB_ENV_FILE }));\n",
  );
  writeFileSync(
    join(liveBackend, 'scripts/growth-bing-shadow.mjs'),
    "import { writeFileSync } from 'node:fs'; writeFileSync(process.env.GEOSUB_BING_OUTPUT_FILE, JSON.stringify({ backend: 'LIVE', envFile: process.env.GEOSUB_ENV_FILE }));\n",
  );

  // Stub docker so run-system-task.sh does not talk to any host Docker daemon
  writeFileSync(join(fakeBin, 'docker'), '#!/bin/bash\nexit 1\n', { mode: 0o755 });

  // Base geosub.env overrides BOTH GEOSUB_ENV_FILE and GEOSUB_BACKEND_DIR (reproducing the two-layer clobber bug)
  writeFileSync(
    envFile,
    [
      `export GEOSUB_ENV_FILE='${envFile}'`,
      `export GEOSUB_BACKEND_DIR='${staleBackend}'`,
      'export GEOSUB_GROWTH_BING_ENABLED=true',
      `export GEOSUB_GROWTH_OUTPUT_DIR='${outDir}'`,
      '',
    ].join('\n'),
  );

  // Generate task.env via the real taskUnits() slice from rolling-release.mjs
  const source = readFileSync(new URL('./rolling-release.mjs', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('function taskUnits(release) {'), source.indexOf('function installWeb(release) {'));
  let taskEnvContent = '';
  const taskUnits = runInNewContext(`${body}; taskUnits`, {
    root,
    envFile,
    live,
    timers: [],
    path: { join },
    webRuntime,
    webRuntimeEnv,
    ownedTaskTimers,
    fs: { existsSync: () => true },
    atomic: (file, text) => {
      if (file === join(root, 'task.env')) taskEnvContent = text;
    },
    run: () => {},
  });
  taskUnits({ port: 3001, dist: '.next', app: join(root, 'active-web', 'ai-price-site') });
  const taskEnvPath = join(root, 'task.env');
  writeFileSync(taskEnvPath, taskEnvContent);

  const runSystemTaskPath = new URL('./run-system-task.sh', import.meta.url).pathname;
  const runBingPath = new URL('./run-growth-bing-shadow.sh', import.meta.url).pathname;

  // 1) Current run-system-task.sh -> run-growth-bing-shadow.sh
  const res = spawnSync('/bin/bash', [runSystemTaskPath, 'growth_bing_shadow', '--', '/bin/bash', runBingPath], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${fakeBin}:${dirname(process.execPath)}:${process.env.PATH || '/usr/bin:/bin'}`,
      GEOSUB_ENV_FILE: taskEnvPath,
    },
  });
  assert.equal(res.status, 0, res.stderr || res.stdout);
  const latestPayload = JSON.parse(readFileSync(join(outDir, 'bing-shadow-latest.json'), 'utf8'));
  assert.equal(latestPayload.backend, 'LIVE', 'child script must execute live backend collector module, never stale backend');
  assert.equal(latestPayload.envFile, taskEnvPath, 'both Bash layers must read the same task.env');

  // 2) Even an N-1 retained run-system-task.sh (without PINNED_ENV_FILE) still selects LIVE because task.env re-exports GEOSUB_ENV_FILE
  const legacyWrapper = join(root, 'legacy-run-system-task.sh');
  const legacySrc = readFileSync(runSystemTaskPath, 'utf8')
    .replace('PINNED_ENV_FILE="$ENV_FILE"\n', '')
    .replace('ENV_FILE="$PINNED_ENV_FILE"\nexport GEOSUB_ENV_FILE="$PINNED_ENV_FILE"\n', '');
  writeFileSync(legacyWrapper, legacySrc, { mode: 0o644 });
  rmSync(join(outDir, 'bing-shadow-latest.json'));

  const legacyRes = spawnSync('/bin/bash', [legacyWrapper, 'growth_bing_shadow', '--', '/bin/bash', runBingPath], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${fakeBin}:${dirname(process.execPath)}:${process.env.PATH || '/usr/bin:/bin'}`,
      GEOSUB_ENV_FILE: taskEnvPath,
    },
  });
  assert.equal(legacyRes.status, 0, legacyRes.stderr || legacyRes.stdout);
  const legacyPayload = JSON.parse(readFileSync(join(outDir, 'bing-shadow-latest.json'), 'utf8'));
  assert.equal(legacyPayload.backend, 'LIVE');
  assert.equal(legacyPayload.envFile, taskEnvPath);
});

test('preflight honors host effective systemd UnitPath, system.control/transient/generator paths, and pre-write unit aliases', t => {
  const root = fixture(t);
  const fhsRoot = join(root, 'chroot');
  const etcControl = join(fhsRoot, 'etc/systemd/system.control');
  const runControl = join(fhsRoot, 'run/systemd/system.control');
  const runTransient = join(fhsRoot, 'run/systemd/transient');
  const runGenEarly = join(fhsRoot, 'run/systemd/generator.early');
  const etcDir = join(fhsRoot, 'etc/systemd/system');
  const etcAttached = join(fhsRoot, 'etc/systemd/system.attached');
  const runDir = join(fhsRoot, 'run/systemd/system');
  const runGen = join(fhsRoot, 'run/systemd/generator');
  const usrLibDir = join(fhsRoot, 'usr/lib/systemd/system');
  const runGenLate = join(fhsRoot, 'run/systemd/generator.late');
  for (const d of [etcControl, runControl, runTransient, runGenEarly, etcDir, etcAttached, runDir, runGen, usrLibDir, runGenLate]) {
    mkdirSync(d, { recursive: true });
  }

  const controlRoot = join(root, 'releases');
  const liveDir = join(controlRoot, 'live');
  const unit = 'geosub-growth-bing-shadow.service';
  const shippedTemplate = readFileSync(new URL(`./systemd/${unit}`, import.meta.url), 'utf8');
  const normalizedBaseUnit = taskUnitText(shippedTemplate, liveDir, controlRoot);
  const staleDropIn =
    '[Service]\nExecStart=\nExecStart=/bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-system-task.sh growth_bing_shadow -- /bin/bash /opt/geosub/geosub-backend/deploy/linux-arm64/run-growth-bing-shadow.sh\n';

  // 1) Full systemd.unit(5) search path: system.control (even same-named 20-live-slot.conf!) has HIGHER priority than /etc/systemd/system
  for (const hiDir of [etcControl, runControl, runTransient, runGenEarly]) {
    const hiDropInDir = join(hiDir, `${unit}.d`);
    mkdirSync(hiDropInDir, { recursive: true });
    const conf = join(hiDropInDir, '20-live-slot.conf');
    writeFileSync(conf, staleDropIn);
    assert.throws(
      () =>
        planTemporaryLiveDropIn({
          systemdDir: etcDir,
          unit,
          baseUnitText: normalizedBaseUnit,
          liveDir,
          controlRoot,
        }),
      /Conflicting systemd drop-in override/,
      `higher-priority ${hiDir} 20-live-slot.conf cannot be overridden by /etc and must fail closed`,
    );
    rmSync(conf);

    // A shadowing base unit in higher-priority dir (e.g. generator.early or transient) must also fail closed
    const hiUnit = join(hiDir, unit);
    writeFileSync(hiUnit, shippedTemplate);
    assert.throws(
      () =>
        planTemporaryLiveDropIn({
          systemdDir: etcDir,
          unit,
          baseUnitText: normalizedBaseUnit,
          liveDir,
          controlRoot,
        }),
      /Conflicting systemd unit override/,
    );
    rmSync(hiUnit);
  }

  // 2) Lower-priority search paths (system.attached, generator, generator.late) are also scanned before switch
  for (const loDir of [etcAttached, runGen, runGenLate]) {
    const loDropInDir = join(loDir, `${unit}.d`);
    mkdirSync(loDropInDir, { recursive: true });
    const conf30 = join(loDropInDir, '30-generator-conflict.conf');
    writeFileSync(conf30, staleDropIn);
    assert.throws(
      () =>
        planTemporaryLiveDropIn({
          systemdDir: etcDir,
          unit,
          baseUnitText: normalizedBaseUnit,
          liveDir,
          controlRoot,
        }),
      /Conflicting systemd drop-in override/,
    );
    rmSync(conf30);
  }

  // 3) Pre-write bare-name alias symlink (when base unit currently exists only in /usr/lib, before taskUnits writes /etc)
  writeFileSync(join(usrLibDir, unit), shippedTemplate);
  symlinkSync(unit, join(etcDir, 'bing-vendor-alias.service'));
  mkdirSync(join(etcDir, 'bing-vendor-alias.service.d'), { recursive: true });
  writeFileSync(join(etcDir, 'bing-vendor-alias.service.d', '30-alias.conf'), staleDropIn);
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir: etcDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );
  rmSync(join(etcDir, 'bing-vendor-alias.service.d', '30-alias.conf'));
  rmSync(join(etcDir, 'bing-vendor-alias.service'));

  // A vendor alias symlink in /usr/lib that is overridden by a standalone regular service in /etc is NOT an active alias
  symlinkSync(unit, join(usrLibDir, 'overridden-vendor-alias.service'));
  writeFileSync(join(etcDir, 'overridden-vendor-alias.service'), '[Service]\nExecStart=/bin/true\n');
  mkdirSync(join(etcDir, 'overridden-vendor-alias.service.d'), { recursive: true });
  writeFileSync(join(etcDir, 'overridden-vendor-alias.service.d', '30-unrelated.conf'), staleDropIn);
  assert.equal(
    planTemporaryLiveDropIn({
      systemdDir: etcDir,
      unit,
      baseUnitText: normalizedBaseUnit,
      liveDir,
      controlRoot,
    }).action,
    'clean',
    'vendor alias shadowed by a standalone /etc service must not block unrelated growth unit',
  );
  rmSync(join(etcDir, 'overridden-vendor-alias.service.d', '30-unrelated.conf'));
  rmSync(join(etcDir, 'overridden-vendor-alias.service'));
  rmSync(join(usrLibDir, 'overridden-vendor-alias.service'));

  // 4) Host effective UnitPath discovery uses PID 1 (systemctl show --property=UnitPath --value),
  //    ignoring any stray SYSTEMD_UNIT_PATH in the controller process environment
  const customHostDir = join(root, 'custom-host-unitpath');
  const decoyControllerEnvDir = join(root, 'decoy-controller-env-unitpath');
  const mockBin = join(root, 'mock-systemctl-bin');
  mkdirSync(join(customHostDir, `${unit}.d`), { recursive: true });
  mkdirSync(decoyControllerEnvDir, { recursive: true });
  mkdirSync(mockBin, { recursive: true });
  writeFileSync(join(customHostDir, `${unit}.d`, '30-host-unitpath.conf'), staleDropIn);
  writeFileSync(
    join(mockBin, 'systemctl'),
    `#!/bin/bash\nif [[ "$1" == "show" && "$2" == "--property=UnitPath" ]]; then\n  printf '%s %s\\n' '${etcDir}' '${customHostDir}'\n  exit 0\nfi\nexit 1\n`,
    { mode: 0o755 },
  );

  const siblingLibHref = new URL('./rolling-release-lib.mjs', import.meta.url).href;
  const siblingDir = new URL('.', import.meta.url).pathname;
  const probe = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { systemdSearchDirs } from ${JSON.stringify(siblingLibHref)};
       console.log(JSON.stringify(systemdSearchDirs('/etc/systemd/system')));`,
    ],
    {
      cwd: siblingDir,
      encoding: 'utf8',
      env: {
        ...process.env,
        SYSTEMD_UNIT_PATH: decoyControllerEnvDir,
        PATH: `${mockBin}:${process.env.PATH || '/usr/bin:/bin'}`,
      },
    },
  );
  assert.equal(probe.status, 0, probe.stderr);
  const discoveredDirs = JSON.parse(probe.stdout.trim());
  assert.ok(discoveredDirs.includes(resolve(customHostDir)), 'systemdSearchDirs must honor PID 1 UnitPath');
  assert.ok(!discoveredDirs.includes(resolve(decoyControllerEnvDir)), 'controller process SYSTEMD_UNIT_PATH must not override PID 1 UnitPath');

  const expectedConflictPath = resolve(join(customHostDir, `${unit}.d`, '30-host-unitpath.conf'));
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir: etcDir,
        searchDirs: discoveredDirs,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    err =>
      /Conflicting systemd drop-in override/.test(err.message) &&
      err.message.includes(expectedConflictPath),
    'preflight conflict error must identify the offending drop-in file path',
  );

  // 5) Host UnitPath query failure (nonzero exit or empty response) MUST stop preflight fail-closed instead of falling back
  for (const brokenScript of [
    '#!/bin/bash\necho "D-Bus unavailable" >&2\nexit 1\n',
    '#!/bin/bash\nprintf "   \\n"\nexit 0\n',
  ]) {
    writeFileSync(join(mockBin, 'systemctl'), brokenScript, { mode: 0o755 });
    const failProbe = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { systemdSearchDirs } from ${JSON.stringify(siblingLibHref)};
         systemdSearchDirs('/etc/systemd/system');`,
      ],
      {
        cwd: siblingDir,
        encoding: 'utf8',
        env: { ...process.env, PATH: `${mockBin}:${process.env.PATH || '/usr/bin:/bin'}` },
      },
    );
    assert.notEqual(failProbe.status, 0, 'host UnitPath query failure must abort preflight');
    assert.match(failProbe.stderr, /Failed to query systemd UnitPath/);
  }
});

test('EnvironmentFile rejects wildcard overrides fail-closed, supports literal paths with spaces, and avoids double-expanding percent in systemctl show', t => {
  const root = fixture(t);
  const fhsRoot = join(root, 'chroot');
  const etcDir = join(fhsRoot, 'etc/systemd/system');
  const controlRoot = join(root, 'releases');
  const liveDir = join(controlRoot, 'live');
  const unit = 'geosub-growth-bing-shadow.service';
  const dropInDir = join(etcDir, `${unit}.d`);
  mkdirSync(dropInDir, { recursive: true });

  const shippedTemplate = readFileSync(new URL(`./systemd/${unit}`, import.meta.url), 'utf8');
  const normalizedBaseUnit = taskUnitText(shippedTemplate, liveDir, controlRoot);
  writeFileSync(join(etcDir, unit), normalizedBaseUnit, { mode: 0o644 });

  const emptyEnvDir = join(root, 'empty-env.d');
  mkdirSync(emptyEnvDir, { recursive: true });
  const conf10 = join(dropInDir, '10-env.conf');

  // 1) Managed GeoSub task units forbid wildcard EnvironmentFile= overrides (fail-closed before traffic switch)
  for (const directive of [
    `EnvironmentFile=${join(emptyEnvDir, '*.env')}`,
    `EnvironmentFile=-${join(emptyEnvDir, '*.env')}`,
    `EnvironmentFile=-${join(emptyEnvDir, '[a-z].env')}`,
  ]) {
    writeFileSync(conf10, `[Service]\n${directive}\n`);
    assert.throws(
      () =>
        planTemporaryLiveDropIn({
          systemdDir: etcDir,
          unit,
          baseUnitText: normalizedBaseUnit,
          liveDir,
          controlRoot,
        }),
      /Conflicting systemd drop-in override/,
      directive,
    );
  }

  // 2) Unquoted literal EnvironmentFile path containing spaces + mid-word quotes in Environment=
  const spacedDir = join(root, 'dir with spaces');
  mkdirSync(spacedDir, { recursive: true });
  writeFileSync(join(spacedDir, 'override.env'), 'GEOSUB_ENV_FILE=/opt/geosub/from-spaced-path.env\n');
  writeFileSync(conf10, `[Service]\nEnvironmentFile=${join(spacedDir, 'override.env')}\n`);
  assert.throws(
    () =>
      planTemporaryLiveDropIn({
        systemdDir: etcDir,
        unit,
        baseUnitText: normalizedBaseUnit,
        liveDir,
        controlRoot,
      }),
    /Conflicting systemd drop-in override/,
  );

  // Unrelated Environment= variables containing '%' (e.g. URL-encoded credentials) must not fail unit parsing or systemctl show
  writeFileSync(
    conf10,
    `[Service]\nEnvironment=HTTPS_PROXY="http://user:p%%40ss@127.0.0.1:8080" NOTE="hello world" GEOSUB_ENV_FILE="${controlRoot}/task.env"\n`,
  );
  assert.equal(
    planTemporaryLiveDropIn({
      systemdDir: etcDir,
      unit,
      baseUnitText: normalizedBaseUnit,
      liveDir,
      controlRoot,
    }).action,
    'clean',
  );

  // Already-expanded systemctl show output containing literal '%' (e.g. %40 or %% from PID 1) must not be re-expanded
  const showWithPercent = effectiveEnvFileFromSystemctlShow({
    envOut: `HTTPS_PROXY=http://user:p%40ss@127.0.0.1:8080 TOKEN=100%raw GEOSUB_ENV_FILE=${controlRoot}/task.env`,
    unsetOut: 'UNUSED_%VAR',
  });
  assert.equal(showWithPercent.envError, false);
  assert.equal(showWithPercent.envFile, `${controlRoot}/task.env`);

  const showLiteralPercentPath = effectiveEnvFileFromSystemctlShow({
    envOut: 'GEOSUB_ENV_FILE=/opt/geosub/releases/%literal/task.env',
  });
  assert.equal(showLiteralPercentPath.envError, false);
  assert.equal(showLiteralPercentPath.envFile, '/opt/geosub/releases/%literal/task.env');
});

import './rolling-prepared.test.mjs';
