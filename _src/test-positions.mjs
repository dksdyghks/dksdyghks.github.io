// node --test _src/test-*.mjs · exercise the shipped reader state without a user account.
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';
const contents=(dir,f)=>readFileSync(new URL(dir+'/'+f,import.meta.url),'utf8').replace(/\?v=\w+/g,'');
const part=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const code=dir=>part(contents(dir,'app.js'),'function mergeState(st)','const liveFiles =')+contents(dir,'app-places.js');
const src=code('site/shelf');
for(const r of ['1502','0608'])test(r+' uses the tested reading-position handlers',()=>assert.ok(src===code('../'+r)));

// the reading positions as shipped: mergeState (app.js) and app-places.js, each session a fresh load of the app
async function session(db={}, online=true){
  const S={state:structuredClone(db.saved || {files:{}})}, navigator={onLine:online};
  const writes=[], listeners={}, env={
    navigator,S,store:{async put(_,key,v){db.saved=structuredClone(v)}},
    api:{putState:files=>new Promise((resolve,reject)=>writes.push({files,resolve,reject}))},
    window:{addEventListener(e,fn){listeners[e]=fn}},document:{hidden:false,addEventListener(e,fn){listeners[e]=fn}},
    toast(){},setTimeout(){},clearTimeout(){}
  };
  const f=await loadShelf(new URL('site/shelf',import.meta.url),'app-places.js',env,{swapDeclared:true});
  f.restorePositions();
  return {S,navigator,document:env.document,writes,listeners,...f,save:p=>f.savePosition('paper',{page:p,y:.35,o:10},50)};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('a slow acknowledgement cannot discard a newer page',async()=>{
  const t=await session();t.save(4);const first=t.pushState();await tick();
  t.save(12);t.writes[0].resolve({files:t.writes[0].files});await first;
  const next=t.pushState();await tick();assert.equal(t.writes[1]?.files.paper.page,12);
  t.writes[1].resolve({files:t.writes[1].files});await next;
  await t.pushState();assert.equal(t.writes.length,2);
});
test('offline page and print offset survive a restart and upload once',async()=>{
  const db={},a=await session(db,false);a.save(17);await a.pushState();assert.equal(a.writes.length,0);
  const b=await session(db),sent=b.pushState();b.pushState();await tick();
  assert.equal(b.writes.length,1);assert.equal(b.writes[0].files.paper.page,17);assert.equal(b.writes[0].files.paper.o,10);
  b.writes[0].resolve({files:b.writes[0].files});await sent;
  const c=await session(db);c.pushState();await tick();assert.equal(c.writes.length,0);
});
test('missing acknowledgement or failed request retains pending changes',async()=>{
  const t=await session();t.save(19);
  for(const kind of ['error','missing','ok']){
    const p=t.pushState();await tick();const w=t.writes.shift();assert.equal(w?.files.paper.page,19);
    if(kind==='error')w.reject(Error('offline'));else w.resolve({files:kind==='missing'?{}:w.files});
    await p;
  }
  t.pushState();await tick();assert.equal(t.writes.length,0);
});
test('backgrounding saves the current place before a delayed scroll callback',async()=>{
  const db={},t=await session(db,false);t.S.readerId='paper';t.S.reader={N:40,place:()=>({page:26,y:.4,o:7})};
  t.document.hidden=true;t.listeners.visibilitychange?.();
  assert.equal(db.saved?.files?.paper?.page,26);assert.equal(db.saved.files.paper.o,7);
});
test('a paper left open does not put its old place over what another device read since',async()=>{
  const now=Date.now(), there=at=>({page:8,y:.3,at}), t=await session({saved:{files:{paper:there(now-1000)}}});
  t.S.readerId='paper';t.document.hidden=true;
  const rd=t.S.reader={N:40,posT:1,movedAt:now-60000,place:()=>({page:1,y:.2,o:null})};
  t.listeners.visibilitychange();t.savePosition('paper',rd.place(),40,true,rd.movedAt);   // (asleep; closed)
  assert.equal(t.S.state.files.paper.page,8);assert.equal(t.stateDirty.size,0);
  rd.movedAt=now;t.listeners.visibilitychange();assert.equal(t.S.state.files.paper.page,1);   // (read on here since)
});
test('a device whose clock runs ahead does not hold the place: what is read here after it is kept, sent and taken',async()=>{
  const ahead=Date.now()+3*864e5, t=await session({saved:{files:{paper:{page:2,y:.3,at:ahead}}}});
  t.save(7);t.save(8);const sent=t.pushState();await tick();
  const p=t.writes[0].files.paper;assert.equal(p.page,8);assert.ok(p.at>ahead,'later than the place it follows');
  t.writes[0].resolve({files:t.writes[0].files});await sent;assert.equal(t.S.state.files.paper.page,8);assert.equal(t.stateDirty.size,0);
  t.savePosition('paper',{page:9,y:.1},50,true,Date.now());assert.equal(t.S.state.files.paper.page,9,'closed after a last move: the place here is this device\u2019s own, not another\u2019s newer one');
});
