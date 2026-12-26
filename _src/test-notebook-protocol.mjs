// node --test _src/test-notebook-protocol.mjs
// Fault injection at the transport boundary, using the real Worker and
// a temporary R2 store. The browser suite exercises real IndexedDB separately.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomPage, skip } from './lib-room-page.mjs';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import worker from './site/shelf-server/worker.js';
import { MockR2 } from './site/shelf-server/mock.mjs';
import * as core from './site/shelf/store.js';
import { runNotebookSync } from './site/shelf/notebook-sync.js';

const text = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const digest = code => createHash('sha256').update(code).digest('hex').slice(0,10);
const fileId = 'a'.repeat(24);
const note = (body, rev, id='n') => ({
  id, rev, p:1, end:1, y:.2, body, quote:'', category:'생각', topics:[], created:1, updated:1
});
const docs = (...notes) => notes.length ? [{fileId,notes}] : [];
const first = note('초안','r1'), second = note('수정본','r2');

for(const room of ['1502','0608']) {
  test(room+' uses the canonical engine, store and verified offline module',()=>{
    const read = name => text('../'+room+'/'+name);
    const html = read('index.html');
    const map = html.match(/<script type="importmap">([^<]+)<\/script>/)[1];
    const spec = read('app.js').match(/from '(\.\/notebook-sync\.js)'/)[1];
    const expected = './notebook-sync.js?v='+digest(read('notebook-sync.js'));
    assert.equal(JSON.parse(map).imports[spec],expected);
    assert.ok(html.includes('href="'+expected.slice(2)+'"'));
    assert.equal(JSON.parse(read('release.json')).files[expected.slice(2)],digest(read('notebook-sync.js')));
    for(const file of ['notebook-sync.js','store.js']){
      assert.equal(read(file),text('site/shelf/'+file),file);
    }
  });
}

test('restored conflict copies retain identity across devices and import order',()=>{
  const copy={...second,id:'copy',originId:'n',conflict:true};
  for (const backup of [[first,copy],[copy,first]]) {
    const restored=core.mergeMemoBackup([],backup,()=>assert.fail('unexpected new id'));
    const result=core.reconcileNotebook(docs(...restored.list),docs(first,copy),[],randomUUID);
    assert.deepEqual(result.documents,docs(first,copy));
  }
});

test('divergent backup bodies with a reused revision do not overwrite each other',()=>{
  const local=note('백업에서 복구','r1');
  const result=core.reconcileNotebook(docs(local),docs(first),core.notebookRevisions(docs(first)),randomUUID);
  assert.deepEqual(result.documents[0].notes.map(n=>n.body),[first.body,local.body]);
});

test('large independent edits converge without quadratic duplicate scans',()=>{
  const many=(body,rev)=>docs(...Array.from({length:2000},(_,i)=>note(body,rev,'n'+i)));
  const a=many('local','a'), b=many('remote','b');
  const firstPass=core.reconcileNotebook(a,b,[],randomUUID);
  assert.equal(firstPass.conflicts,2000);
  const retry=core.reconcileNotebook(a,firstPass.documents,[],()=>assert.fail('duplicate'));
  assert.equal(retry.conflicts,0);
  assert.deepEqual(retry.documents,firstPass.documents);
});

function memoryDevice() {
  let meta={epoch:'test',enabled:true,tag:'',base:[]};
  let data=docs(first);
  const store={
    ...core,
    get: async()=>structuredClone(meta),
    readingMemoRecords: async()=>structuredClone(data),
    async commitNotebook(room, expected, next, snapshot){
      if (!meta.enabled || meta.epoch!==expected.epoch || meta.generation!==expected.generation) return false;
      if (snapshot && JSON.stringify(snapshot.before)!==JSON.stringify(data)) return false;
      if (snapshot) data=structuredClone(snapshot.after);
      meta=structuredClone(next);
      return true;
    }
  };
  return {
    get data(){ return data; }, set data(v){ data=v; }, get meta(){ return meta; },
    run: request => runNotebookSync({room:'1502',epoch:'test',store,request,active:()=>true,
      makeId:randomUUID,onMerge:()=>{}})
  };
}

async function server(t) {
  const bucket=mkdtempSync(join(tmpdir(),'notebook-round-'));
  t.after(()=>rmSync(bucket,{force:true,recursive:true}));
  const pepper=randomUUID(), pin='593168';
  const env={BUCKET:new MockR2(bucket),ALLOWED_ORIGINS:'http://localhost',PEPPER:pepper,
    PIN_HASH:createHash('sha256').update(pepper+':'+pin).digest('hex')};
  let token;
  async function call(path,method,data) {
    const pending=[];
    const headers={origin:'http://localhost','content-type':'application/json'};
    if(token) headers.authorization='Bearer '+token;
    const response=await worker.fetch(new Request('http://localhost/api/'+path,
      {method,headers,body:JSON.stringify(data)}),env,{waitUntil:p=>pending.push(p)});
    await Promise.all(pending);
    if(!response.ok) throw Object.assign(new Error('HTTP '+response.status),{status:response.status});
    return response.json();
  }
  token=(await call('login','POST',{pin,device:'test'})).token;
  return Object.assign((path='',body)=>call('memos'+path,body?'PUT':'GET',body),{lose:()=>env.BUCKET.delete('notebook/v1.json')});
}

for (const lost of [false,true]) for (const next of [[],docs(second)]) {
  test('first upload, '+(lost?'lost':'delivered')+' response, intervening '+(next.length?'edit':'deletion'),async t=>{
    const request=await server(t), device=memoryDevice();
    const round=device.run(async (path,body)=>{
      const reply=await request(path,body);
      if (body) {
        device.data=next;
        if (lost) throw new Error('connection dropped after write');
      }
      return reply;
    });
    if(lost) await assert.rejects(round,/connection dropped/);
    else await round;
    assert.deepEqual(device.data,next);
    assert.doesNotMatch(JSON.stringify(device.meta),/초안|수정본/);
    await device.run(request);
    assert.deepEqual((await request()).documents,next);
    assert.deepEqual(device.data,next);
    assert.equal(device.meta.pending,null);
  });
}

test('a failed upload is retried and a later stale write preserves both devices',async t=>{
  const request=await server(t), a=memoryDevice(), b=memoryDevice();
  await assert.rejects(a.run((p,body)=>{
    if (body) throw new Error('offline');
    return request(p);
  }),/offline/);
  assert.deepEqual((await request()).documents,[]);
  await a.run(request);
  await b.run(request);
  a.data=docs(second);
  b.data=docs(note('다른 수정','r3'));
  await assert.rejects(a.run(async (p,body)=>{
    if(body) await b.run(request);
    return request(p,body);
  }),{status:409});
  await a.run(request);
  await b.run(request);
  assert.deepEqual(a.data,b.data);
  assert.deepEqual(a.data[0].notes.map(n=>n.body).sort(),['다른 수정','수정본']);
});

for (const late of [0,1]) test('a server that has lost the notebook has deleted nothing: the memos go up again and no last word is lost, '+(late?'the device behind first':'the device ahead first'),async t=>{
  const request=await server(t), a=memoryDevice(), b=memoryDevice(), order=late?[b,a]:[a,b], round=async()=>{ for (const d of [...order,...order]) assert.equal((await d.run(request)).status,'complete'); };
  await round(); await request.lose(); await round();
  for (const d of [a,b]) assert.deepEqual(d.data,docs(first));
  // (b has not heard of a's last words when the server loses them: what b had stays beside them as a copy)
  a.data=docs(second,note('마지막 말','r3','m')); await a.run(request); await request.lose(); await round();
  for (const d of [a,b]) assert.deepEqual(d.data[0].notes.map(n=>n.body).sort(),['마지막 말','수정본','초안']);
  assert.deepEqual(a.data,b.data);
  // (all deleted by hand is another thing: that goes everywhere)
  a.data=[]; await a.run(request); await b.run(request); assert.deepEqual(b.data,[]);
});

test('invalid responses, changed consent and stale snapshots cannot overwrite local data',async t=>{
  const request=await server(t);
  for (const mutate of [{room:'0608'},{version:5},{documents:null},{unchanged:true},{documents:[{fileId,notes:[]}]}]) {
    const d=memoryDevice();
    await assert.rejects(d.run(async p=>({...await request(p),...mutate})));
    assert.deepEqual(d.data,docs(first));
  }
  for(const disable of [true,false]){
    const d=memoryDevice();
    await d.run(async (path,body)=>{
      assert.equal(body,undefined);
      if(disable) d.meta.enabled=false;
      else d.data=docs(second);
      return request(path);
    });
    assert.deepEqual((await request()).documents,[]);
  }
});

test('the store itself, in a browser: a notebook changed meanwhile is not written over, and a record that is spoilt is not read as none',{skip},async t=>{
  const page=await roomPage(t), got=await page.evaluate(async()=>{
    const db=await import('./store.js'), room='1502', key=db.notebookKey(room), [a,b]=['a','b'].map(c=>c.repeat(24)), record=id=>db.readingMemoKey(room,id);
    const meta={enabled:true,epoch:'check',tag:'old',generation:3,base:[]}, next={...meta,tag:'new',generation:4}, all=()=>db.readingMemoRecords(room,{strict:true});
    await db.put('kv',key,meta); await db.put('kv',record(a),[{rev:'1'}]); await db.put('kv',record(b),[{rev:'2'}]);
    const wrote=await db.commitNotebook(room,meta,next,{before:[a,b].map(fileId=>({fileId,notes:[{rev:'1'}]})),after:[]});   // (b is another since it was read)
    const stale=await db.commitNotebook(room,{...meta,generation:2},next), kept=[(await db.get('kv',key)).tag,(await all()).map(d=>d.notes[0].rev)];
    await db.put('kv',record(b),{broken:true});
    return [wrote,stale,...kept,await all().then(()=>'read',()=>'refused')];
  });
  assert.deepEqual([got,page.wrong],[[false,false,'old',['1','2'],'refused'],[]]);
});
