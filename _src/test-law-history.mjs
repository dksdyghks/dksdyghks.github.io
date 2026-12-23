import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPart } from './lib-module-harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.join(here, '..');
const officialSample = fs.readFileSync(path.join(process.env.DATA_ROOT || root, '1502/lawhist/지방자치법/법률/1.json'));
const sample = JSON.parse(officialSample);
const law = { full:'지방자치법', dir:'지방자치법', file:'법률', key:'지방자치법', promulgated:'20261013' };
const idx = { built:'2026-11-26', head:'a'.repeat(40), laws:{'지방자치법':['법률', 76, '1949-07-04', '2026-10-13', 220]} };

for (const file of ['1502/laws.js','0608/laws.js','_src/site/shelf/laws.js']) {
  // laws.js as shipped (loaded twice, each with its own collaborators played): the device's cache and the network are the test's
  const dir = pathToFileURL(path.dirname(path.join(root, file)) + '/');
  let kv = new Map(), requests = 0, offline = false, status = 200;
  const navigator = { get onLine(){return !offline;} };
  const store = { get: async(_,k)=>kv.get(k), put:async(_,k,v)=>kv.set(k,v) };
  const fetch = async(url)=>{
    requests++;
    if (status===500) throw Error('unavailable');
    assert.equal(url.searchParams.get('v'), 'law-history-' + idx.head);
    return { ok:status===200, status, json:async()=>structuredClone(sample) };
  };
  const { histFile, builtHistory } = await loadPart(dir, 'laws.js', { store, fetch, navigator }, { expose:['histFile','builtHistory'], replace:{ histIndex:async()=>idx, highParas:(t)=>t } });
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

  const hist={list:sample.arts['13'],src:'built',done:true,covered:idx.built};
  let history=hist, rawReads=0, found=null, versionData=null, rawSeq=[];
  const { versionAt }=await loadPart(dir, 'laws.js', { store, navigator }, { replace:{ lawText:async()=>law, findArt:()=>null, artHistory:async()=>history, LAWS:{}, loadAny:()=>null, resolveLaw:()=>null,
   versionOn:async()=>{rawReads++;return rawSeq.length?rawSeq.shift():found;}, readVersion:async()=>versionData, today:()=> '20261215' } });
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
  // The number is another article's since a 전부개정: the record begins with the new one, the old text is the mirror's.
  const again=[{d:'2025-04-01',how:'new',title:'새 조문',text:'합성'}], parted=async(revs,day)=>{ const p=await loadPart(dir,'laws.js',{store:{get:async()=>null,put:async()=>{}},navigator},{replace:{ lawText:async()=>({...law,dir:'지방자치법',file:'법률'}), findArt:()=>null, artHistory:async()=>({...hist,list:again}), LAWS:{},
    wholeRevisions:async()=>revs, versionOn:async()=>({sha:'x',d:'2018-12-24',kind:''}), readVersion:async()=>({arts:[{art:13,sub:0,title:'옛 조문',text:'합성'}],promulgated:'20181224',rev:'20181224'}), today:()=>'20261215' }}); return (await p.versionAt(law.full,13,day,0,{before:true}))?.title; };
  assert.equal(await parted([{d:'2021-01-12'}],'2021. 1. 12.'),'옛 조문');
  assert.equal(await parted([{d:'2021-01-12'}],'2023. 1. 12.'),undefined); assert.equal(await parted([],'2021. 1. 12.'),undefined);
  console.log(file + ': history/cache/date fixture passed');
}
