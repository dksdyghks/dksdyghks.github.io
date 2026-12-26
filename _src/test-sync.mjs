// Run with node --test _src/test-sync.mjs. No real browser, account or server.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf, live } from './lib-module-harness.mjs';

function moduleParts(dir) {
  // (app.js's marks part: taking another device's marks in, and the marks of this device first, then the server)
  const src = readFileSync(new URL(dir+'/app-marks.js',import.meta.url),'utf8');
  const section = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
  return section('function whenReaderIdle','/* ---------- marks: this device first')+
    section('function mergeMarks(a, b)',"/* ---------- every paper's marks kept");
}
const code = moduleParts('site/shelf');
for (const room of ['0608','1502']) {
  test(room+' uses current sync functions and resolves versioned modules',()=>{
    assert.ok(moduleParts('../'+room)===code);
    const read=n=>readFileSync(new URL('../'+room+'/'+n,import.meta.url),'utf8');
    const html=read('index.html'), app=read('app.js');
    const v=html.match(/data-v="(\w+)"/)[1];
    const map=JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)?.[1]||'{}').imports||{};
    // app.js is addressed by the release ID; every module it imports is addressed through the import map
    // by the first ten hex digits of the SHA-256 of the file actually published (so a changed file is a new address).
    const digest=n=>createHash('sha256').update(read(n)).digest('hex').slice(0,10);
    assert.ok(html.includes('href="app.js?v='+v+'"'));
    for(const mod of ['reader','store']){
      const spec='./'+mod+'.js';
      assert.ok(app.includes("'"+spec+"'"),spec);
      const target=map[spec];
      assert.equal(target,'./'+mod+'.js?v='+digest(mod+'.js'));
      // (preloaded: store, which the lock screen needs; the reader comes once the PIN is typed)
      assert.equal(html.includes('href="'+target.slice(2)+'"'),mod==='store',target);
    }
    // No import-map target may point at a file whose content has since changed.
    for(const [spec,target] of Object.entries(map)){
      const [,name,hash]=target.match(/^\.\/([\w.-]+)\?v=(\w+)$/);
      assert.equal(hash,name==='app.js'?v:digest(name),spec+' → '+target);   // (app.js: the entry, by the release ID — its parts import it)
    }
    assert.ok(app.includes("'./cases.js'") && map['./cases.js']==='./cases.js?v='+digest('cases.js'));
    assert.ok(html.includes('src="app.js?v='+v+'"'));
  });
}

// The marks' sync as shipped (app-marks.js, each setup loading its own): the device's store, the server, the clock and the
// lock screen (app.js's lockShown) are played.
async function setup() {
  const S={reader:null,readerId:'book'}, records=new Map(), timers=new Map(), notices=[], waits=[];
  let serial=Promise.resolve(), next=0;
  const store={
    updateMarks(id,change){
      return serial=serial.then(()=>{
        const result=change(structuredClone(records.get(id)));
        if(result)records.set(id,structuredClone(result));
        return result;
      });
    },
    async get(_,id){await serial;return structuredClone(records.get(id));},
    async keys(){return [...records.keys()];},
    async entries(){await serial;return structuredClone([...records]);}
  };
  const env={
    api:{putMarks:async(_,marks)=>({marks,tag:'ok'}),hasToken:()=>true}, store, S, navigator:{onLine:true},
    setTimeout(fn,ms){timers.set(++next,fn);waits.push(ms);return next;}, clearTimeout(id){timers.delete(id);},
    AGAIN:30000, toast:t=>notices.push(t)
  };
  const lockShown=live(false);
  const m=await loadShelf(new URL('site/shelf',import.meta.url),'app-marks.js',{...env,lockShown},{expose:['loadMarks'],importsFor:{'app-marks.js':{syncOn:true}}});
  const f={loadMarks:m.loadMarks,saveMarks:m.saveMarks,takeMarks:m.takeMarks,pushMarks:m.pushMarks,syncMarksAll:m.syncMarksAll,fetchAllMarks:m.fetchAllMarks,lock(v){lockShown.set(v)}};
  return {...f, ...env, notices, waits, rec:()=>records.get('book'), run(){const todo=[...timers.values()];timers.clear();for(const fn of todo)fn();}};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const mark=(id,t=1)=>({id,t,p:0});
test('failed upload and offline edits stay pending until the server confirms',async()=>{
  const v=await setup();
  v.navigator.onLine=false;
  await v.saveMarks('book',[mark('a')]); await v.syncMarksAll(); assert.ok(v.rec().pending);
  v.navigator.onLine=true;v.api.putMarks=async()=>{throw Error('busy');};
  await v.pushMarks('book');assert.ok(v.rec().pending);
  // A failed or unacknowledged upload goes again by itself, half a minute later, whatever is on the screen; not after a sign-out.
  assert.equal(v.waits.at(-1),30000);const n=v.waits.length;
  v.api.putMarks=async()=>({marks:[]});
  v.api.hasToken=()=>false; await v.pushMarks('book');assert.equal(v.waits.length,n);
  v.api.hasToken=()=>true; v.S.readerId='other'; await v.pushMarks('book');assert.ok(v.rec().pending);assert.equal(v.waits.at(-1),30000);
  v.api.putMarks=async(_,marks)=>({marks});v.run();await tick();assert.equal(v.rec().pending,false);assert.deepEqual(v.notices,[]);
});
test('a slow acknowledgment cannot clear new marks or resurrect a deletion',async()=>{
  const v=await setup();let finish;
  v.api.putMarks=(_,marks)=>new Promise(resolve=>{finish=()=>resolve({marks});});
  await v.saveMarks('book',[mark('a')]); const first=v.pushMarks('book');
  assert.equal(v.pushMarks('book'),first);
  await tick();
  const del={id:'a',del:true,t:Date.now()};
  await v.saveMarks('book',[del,mark('b')]); finish();await first;
  assert.ok(v.rec().pending);assert.deepEqual(v.rec().marks,[del,mark('b')]);
  v.api.putMarks=async(_,marks)=>({marks});v.run();await tick();
  assert.equal(v.rec().pending,false);assert.deepEqual(v.rec().marks,[del,mark('b')]);
});
test('remote changes are stored during a stroke and painted on idle only',async()=>{
  const v=await setup();const r=v.S.reader={drag:{},allMarks:[mark('a')],setRemoteMarks(list){this.allMarks=list;}};
  await Promise.all([v.saveMarks('book',r.allMarks),v.takeMarks('book',[mark('c')],'new')]);
  assert.equal(v.rec().marks.length,2);assert.equal(r.allMarks.length,1);
  r.allMarks.push(mark('b'));r.drag=null;v.run();assert.equal(r.allMarks.length,3);
});
test('marks made elsewhere are drawn in the paper beside, as in the paper read; not in one closed since',async()=>{
  const v=await setup(),paper=id=>({o:{id},allMarks:[mark('a')],setRemoteMarks(list){this.allMarks=list;}}),beside=paper('book');
  v.S.readerId='other';v.S.reader=Object.assign(paper('other'),{peer:beside});
  await v.takeMarks('book',[mark('c')],'new');assert.deepEqual([beside.allMarks.length,v.S.reader.allMarks.length],[2,1]);
  beside.drag={};await v.takeMarks('book',[mark('d')],'newer');assert.equal(beside.allMarks.length,2);
  v.S.reader.peer=null;beside.drag=null;v.run();assert.equal(beside.allMarks.length,2);
});
test('a remote pull arriving between upload and ack is preserved',async()=>{
  const v=await setup();let finish;
  v.api.putMarks=(_,marks)=>new Promise(resolve=>{finish=()=>resolve({marks});});
  await v.saveMarks('book',[mark('a')]);const first=v.pushMarks('book');await tick();
  await v.takeMarks('book',[mark('c')],'new');finish();await first;
  assert.equal(v.rec().marks.length,2);
});
test('server batch cap does not silently drop the last mark',async()=>{
  const v=await setup(),sent=[],cache=[];
  v.api.putMarks=async(_,marks)=>{sent.push(marks.length);cache.push(...marks);return {marks:cache};};
  await v.saveMarks('book',Array.from({length:20001},(_,i)=>mark(String(i))));
  await v.pushMarks('book');assert.deepEqual(sent,[20000,1]);assert.equal(v.rec().marks.length,20001);assert.equal(v.rec().pending,false);
});
test('the marks of a long paper go up in parts the server takes: 4 MiB in a request, whatever the letters',async()=>{
  for(const text of ['가','a','\u0001']){
    const v=await setup(),cache=[];let parts=0;
    v.api.putMarks=async(_,marks)=>{if(Buffer.byteLength(JSON.stringify({marks}))>4*1024*1024)throw Error('too_large');parts++;cache.push(...marks);return {marks:cache};};
    await v.saveMarks('book',Array.from({length:1400},(_,i)=>({...mark(String(i)),text:text.repeat(1200)})));
    await v.pushMarks('book');assert.deepEqual([cache.length,v.rec().pending],[1400,false]);
    // a paper as papers are, and one whose last mark is gone: one request
    parts=0;await v.saveMarks('other',Array.from({length:600},(_,i)=>({...mark(String(i)),text:text.repeat(60)})));await v.pushMarks('other');assert.equal(parts,1);
    await v.saveMarks('none',[]);await v.pushMarks('none');assert.equal(parts,2);
  }
});
test('two versions of one mark with one time: every device shows the same one, the deletion if one is; also when the server answers with the other',async()=>{
  const at=Date.now()+60e3, blue={...mark('a',at),color:'#ABD3FF'}, pink={...mark('a',at),color:'#FFB3CC'}, gone={id:'a',del:true,t:at};
  const meet=async(mine,theirs)=>{
    const v=await setup();v.api.putMarks=async()=>({marks:[theirs],tag:'s'});
    await v.saveMarks('book',[mine]);await v.pushMarks('book');assert.equal(v.rec().pending,false);
    const w=await setup();w.S.reader={allMarks:[mine],setRemoteMarks(list){this.allMarks=list;}};
    await w.saveMarks('book',[mine]);await w.takeMarks('book',[theirs],'s');
    assert.deepEqual(v.rec().marks,w.rec().marks);assert.deepEqual(w.S.reader.allMarks,w.rec().marks);return v.rec().marks[0];
  };
  assert.deepEqual([await meet(blue,gone),await meet(gone,blue)],[gone,gone]);
  assert.deepEqual(await meet(blue,pink),await meet(pink,blue));
});
test('a deletion made long ago waits like any change until the server has it, and is not forgotten here',async()=>{
  const v=await setup(),gone={id:'a',del:true,t:Date.now()-365*86400e3};
  v.api.putMarks=async()=>({marks:[]});await v.saveMarks('book',[gone]);await v.pushMarks('book');assert.ok(v.rec().pending);
  v.api.putMarks=async(_,marks)=>({marks});await v.pushMarks('book');assert.equal(v.rec().pending,false);
  await v.takeMarks('book',[mark('a')],'old');assert.deepEqual(v.rec().marks,[gone]);
});
test("a new device takes every paper's marks forty in an answer; an older server, or one left out, is asked one by one",async()=>{
  const ids=Array.from({length:45},(_,i)=>'p'+i);
  for(const old of [false,true]){
    const v=await setup(),asked=[],alone=[];
    Object.assign(v.S,{readerId:'p7',index:{files:ids.map(id=>({id}))}});
    await v.store.updateMarks('p0',()=>({marks:[],tag:'t'}));                      // (already here)
    await v.store.updateMarks('p1',()=>({marks:[mark('mine',9)],tag:'',pending:true}));   // (an edit not sent yet)
    const doc=id=>({marks:[mark('m'+id)],tag:'t'});
    Object.assign(v.api,{marksTags:async()=>Object.fromEntries([...ids,'gone'].map(id=>[id,'t'])),
      marksOf:async list=>{asked.push(list.length);return old?{}:Object.fromEntries(list.filter(id=>id!=='p9').map(id=>[id,doc(id)]));},
      getMarks:async id=>{alone.push(id);return doc(id);}});
    assert.equal(await v.fetchAllMarks(true),true);
    assert.deepEqual(asked,[40,4]);
    assert.deepEqual(alone,old?ids.filter(id=>id!=='p0'&&id!=='p7'):['p9']);
    const has=await v.store.keys();
    assert.deepEqual(has.sort(),ids.filter(id=>id!=='p7').sort());
    const p1=await v.store.get('marks','p1');
    assert.deepEqual([p1.marks.map(m=>m.id).sort(),p1.pending],[['mine','mp1'],true]);
  }
});
test("marks whose shared answer fails still come one by one, and what came before a failure is kept",async()=>{
  const ids=['a','b','c'],v=await setup();
  Object.assign(v.S,{index:{files:ids.map(id=>({id}))}});
  Object.assign(v.api,{marksTags:async()=>Object.fromEntries(ids.map(id=>[id,'t'])),marksOf:async()=>{throw new Error('500')},
    getMarks:async id=>{if(id==='c')throw new Error('500');return {marks:[mark('m'+id)],tag:'t'};}});
  assert.equal(await v.fetchAllMarks(true),true);
  assert.deepEqual((await v.store.keys()).filter(id=>ids.includes(id)).sort(),['a','b']);
  // (nothing new and nothing lost, or no answer: told apart, for 새로고침)
  const w=await setup();w.S.index={files:[]};w.api.marksTags=async()=>({});assert.equal(await w.fetchAllMarks(true),false);w.api.marksTags=async()=>{throw new Error('500')};assert.equal(await w.fetchAllMarks(true),null);
});
