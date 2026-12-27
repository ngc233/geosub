import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { preparedArgs, buildProof, readPrepared, consumePrepared } from './rolling-prepared.mjs';

const ref = '20261223T134319Z-820', next = '20261223T135319Z-821', now = '20261223T140319Z-822';
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'prepare-')));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const commit = 'a'.repeat(40), id = commit.slice(0,12) + '-' + ref;
  const dir = path.join(root, 'builds', id), app = path.join(dir,'ai-price-site');
  const here = path.join(root,'controllers',commit);
  const old = {id:'prior',port:3002,dir:path.join(root,'previous')};
  const target = {id,dir,app,commit,port:3001,dist:'.next',buildId:'artifact',version:'2.53.2',
    unit:'geosub-web-'+id+'.service', envFile:path.join(root,'environments',id+'.sh')};
  const ctx = {root,here,commit,old,envFile:path.join(root,'config.env'),configFile:path.join(root,'config.json')};
  function put(f, value = 'fixture') {
    fs.mkdirSync(path.dirname(f),{recursive:true,mode:0o755});
    fs.writeFileSync(f,value,{mode:0o600});
  }
  for (const name of ['rolling-state.json','current.env','collector-current.env','web-runtime.env',
    'web-runtime.json','collector.env','task.env','timers.json']) put(path.join(root,name));
  put(path.join(root,'collector-state.json'),JSON.stringify({active:{dir:old.dir}}));
  for (const f of [ctx.envFile,ctx.configFile,target.envFile,path.join(here,'controller'),path.join(old.dir,'prior')]) put(f);
  for (const [n,d] of [['control',here],['live',old.dir],['collector-live',old.dir]]) fs.symlinkSync(d,path.join(root,n));
  put(path.join(dir,'VERSION'),target.version);
  put(path.join(app,'build-commit.txt'),commit);
  put(path.join(app,'.next/BUILD_ID'),target.buildId);
  put(path.join(app,'.next/server/main.js'));
  put(path.join(app,'node_modules/module/index.js'));
  fs.symlinkSync('module/index.js',path.join(app,'node_modules/entry'));
  const record = (id, row) => put(path.join(root,'attempts',id,'rolling.json'),JSON.stringify({id,...row}));
  const proof = buildProof(ctx,ref,target);
  const prepared = {operation:'prepare',step:'prepared',status:'succeeded',migration:{required:false},previous:old,target,proof};
  record(ref,prepared);
  return {root,app,ctx,target,put,record,prepared,load:()=>readPrepared(ctx,ref,now)};
}

test('explicit phases require the full native preparation ID', () => {
  assert.deepEqual(preparedArgs(['--prepare-only']),{prepare:true});
  assert.deepEqual(preparedArgs(['--activate-prepared',ref]),{ref});
  for (const args of [[],['--prepare-only',ref],['--activate-prepared'],['--activate-prepared','../'+ref],
    ['--activate-prepared',ref.slice(0,-4)],['--activate-prepared',ref,'--prepare-only']]) {
    assert.throws(()=>preparedArgs(args));
  }
});

test('only an untouched time refusal permits a fresh request, consumption is exclusive', t => {
  const {target,root,record,load} = fixture(t);
  assert.deepEqual(load(),target);
  const refused = {preparedAttempt:ref,status:'failed',step:'timer_baseline',untouchedWindowRefusal:true};
  for (const extra of [{status:'running'},{manualHold:true},{timers:{}},{beforeBuildStop:{}},
    {untouchedWindowRefusal:false},{step:'pause_writers'},{preparedAttempt:'unknown'}]) {
    record(next,{...refused,...extra});
    assert.throws(load,/Superseded/);
  }
  record(next,refused);
  assert.deepEqual(load(),target);
  consumePrepared(root,ref,now);
  assert.throws(()=>consumePrepared(root,ref,now),/EEXIST/);
  assert.throws(load,/Used/);
});

test('reject prior failed one-shot builds, mismatched identities, migrations and unsafe receipts', t => {
  const {root,ctx,target,record,prepared,load} = fixture(t);
  for (const changed of [{operation:'upgrade',status:'failed',step:'timer_baseline'},{operation:'upgrade'},
    {previous:{id:'different'}},{migration:{required:true}},{proof:null},{target:{...target,port:3002}},
    {target:{...target,commit:'b'.repeat(40)}},{target:{...target,app:root}}]) {
    record(ref,{...prepared,...changed});
    assert.throws(load);
  }
  record(ref,prepared);
  assert.throws(()=>readPrepared(ctx,ref,ref));
  fs.chmodSync(path.join(root,'attempts',ref,'rolling.json'),0o644);
  assert.throws(load,/Unsafe/);
});

test('recheck bytes, modes, links and live inputs before spending the preparation', t => {
  const {root,app,ctx,put,load} = fixture(t);
  for (const f of [path.join(app,'.next/server/main.js'),path.join(app,'node_modules/module/index.js'),
    path.join(root,'task.env'),path.join(root,'timers.json'),path.join(ctx.here,'controller'),ctx.configFile]) {
    put(f,'changed');
    assert.throws(load,/changed/);
    put(f);
    load();
  }
  const server = path.join(app,'.next/server/main.js');
  fs.chmodSync(server,0o666);
  assert.throws(load,/writable/);
  fs.chmodSync(server,0o600);
  fs.symlinkSync(ctx.configFile,path.join(app,'outside'));
  assert.throws(load,/External/);
  fs.unlinkSync(path.join(app,'outside'));
  fs.unlinkSync(path.join(root,'collector-live'));
  fs.symlinkSync(app,path.join(root,'collector-live'));
  assert.throws(load,/identity/);
});
