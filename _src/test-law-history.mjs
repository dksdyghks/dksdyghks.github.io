import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.join(here, '..');
const officialSample = fs.readFileSync(path.join(process.env.DATA_ROOT || root, '1502/lawhist/지방자치법/법률/1.json'));
const sample = JSON.parse(officialSample);
const match = (slice, name) => slice.replace('export async function ' + name, 'async function ' + name);
const law = { full:'지방자치법', dir:'지방자치법', file:'법률', key:'지방자치법', promulgated:'20261013' };
const idx = { built:'2026-11-26', head:'a'.repeat(40), laws:{'지방자치법':['법률', 76, '1949-07-04', '2026-10-13', 220]} };

for (const file of ['1502/laws.js','0608/laws.js','_src/site/shelf/laws.js']) {
  const code = fs.readFileSync(path.join(root, file), 'utf8');
  const ymd = code.slice(code.indexOf('const ymdDash = '), code.indexOf('// what an article reads'));
  const key = code.slice(code.indexOf('const artKey = '), code.indexOf('// one file of the record'));
  const day = code.slice(code.indexOf('const dayOf = '), code.indexOf('const dotDay = '));
  const histCode = code.slice(code.indexOf('const histHigh = '), code.indexOf('// where the record begins')).replaceAll('import.meta.url', "'https://example.test/1502/laws.js'");
  let kv = new Map(), requests = 0, offline = false, status = 200;
  const navigator = { get onLine(){return !offline;} };
  const store = { get: async(_,k)=>kv.get(k), put:async(_,k,v)=>kv.set(k,v) };
  const fetch = async(url)=>{
    requests++;
    if (status===500) throw Error('unavailable');
    assert.equal(url.searchParams.get('v'), 'law-history-' + idx.head);
    return { ok:status===200, status, json:async()=>structuredClone(sample) };
  };
  const { histFile, builtHistory } = new Function('store','fetch','navigator','histIndex','highParas',ymd+key+histCode+'return {histFile,builtHistory};')(store,fetch,navigator,async()=>idx,(t)=>t);
  const shardKey='lawhist:지방자치법/법률/1';
  kv.set(shardKey,{built:'2026-11-25',head:'b'.repeat(40),d:sample});
  status=500;
  assert.equal(await histFile(law.dir,law.file,1,idx),null, file+' stale shard');
  assert.equal(await builtHistory(law.dir,law.file,{art:13,sub:0}),null,file+' missing shard must not be empty record');
  requests=0;status=200;
  await Promise.all([histFile(law.dir,law.file,1,idx), histFile(law.dir,law.file,1,idx)]);
  assert.equal(requests,1,file+' duplicate fetch');
  offline=true; requests=0;
  assert.equal((await builtHistory(law.dir,law.file,{art:13,sub:0})).list[0].no,'19951');
  assert.equal(requests,0,file+' offline history read');
  offline=false; status=404;kv.delete(shardKey);
  assert.equal(await builtHistory(law.dir,law.file,{art:13,sub:0}),null,file+' absent shard');

  const versionCode=match(code.slice(code.indexOf('export async function versionAt('),code.indexOf('// what took an old article\'s place.')), 'versionAt');
  const hist={list:sample.arts['13'],src:'built',done:true,covered:idx.built};
  let history=hist, rawReads=0, found=null, versionData=null, rawSeq=[];
  const { versionAt }=new Function('store','navigator','lawText','findArt','artHistory','LAWS','loadAny','resolveLaw','versionOn','readVersion','today',
   ymd+day+key+versionCode+'return {versionAt};')(store,navigator,async()=>law,()=>null,async()=>history,{},()=>null,()=>null,async()=>{rawReads++;return rawSeq.length?rawSeq.shift():found;},async()=>versionData,()=> '20261215');
  let r=await versionAt(law.full,13,'20240201');
  assert.equal(r.no,'19951'); assert.equal(r.d,'2024-01-09'); assert.equal(r.eff,'2024-05-17');
  assert.equal(r.inForce,false); assert.equal(r.basis,'promulgated'); assert.equal(r.effScope,'version');
  assert.equal((await versionAt(law.full,13,'20240517')).inForce,true);
  assert.equal((await versionAt(law.full,13,'20240517',0,{before:true})).inForce,false);
  assert.equal(rawReads,0);
  history={...hist,list:[{d:'2024-01-09',title:'시행일 미상',text:'합성'}]};
  assert.equal((await versionAt(law.full,13,'20240201')).inForce,null);
  assert.equal(await versionAt(law.full,13,'20240230'),null);
  history=hist; offline=true;
  r=await versionAt(law.full,13,'20240201');
  assert.equal(r.cached,true);assert.equal(r.asOf,idx.built);
  offline=false;

  // Incomplete/bisection history cannot be asserted even after the rounds finish.
  for (const done of [false,true]) {
    history={...hist,src:'live',done};
    assert.equal(await versionAt(law.full,13,'20240201',0,{read:false}),null);
  }
  history=hist;
  assert.equal(await versionAt(law.full,13,'20261201',0,{read:false}),null);
  // Old negative v1 cache cannot suppress an available exact version.
  const dateKey='lawat:지방자치법/법률|2026-12-01|13';
  kv.set(dateKey,{v:1,r:null});
  found={sha:'x',d:'2026-10-13',kind:'일부개정'};
  versionData={arts:[{art:13,sub:0,title:'정확한 판본',text:'합성'}],promulgated:'20261013',rev:'20261120'};
  r=await versionAt(law.full,13,'20261201');
  assert.equal(r.src,'mirror');assert.equal(r.title,'정확한 판본');
  assert.equal(kv.get(dateKey).v,2);
  rawReads=0;offline=true;r=await versionAt(law.full,13,'20261201');assert.equal(r.cached,true);assert.equal(rawReads,0);
  offline=false;kv.delete(dateKey);
  // An incorrectly dated commit cannot leak a future text into the answer.
  versionData={...versionData,promulgated:'20261202'};
  assert.equal(await versionAt(law.full,13,'20261201'),null);
  assert.equal(kv.get(dateKey),undefined);
  // Lost or missing exact response shouldn't create a negative-cache entry.
  versionData=null;
  assert.equal(await versionAt(law.full,13,'20261201'),null);assert.equal(kv.get(dateKey),undefined);
  console.log(file + ': history/cache/date fixture passed');
}
