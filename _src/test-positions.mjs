// node --test _src/test-*.mjs · exercise the shipped reader state without a user account.
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';
const contents=(dir,f)=>readFileSync(new URL(dir+'/'+f,import.meta.url),'utf8').replace(/\?v=\w+/g,'');
const code=dir=>contents(dir,'app-places.js');
const src=code('site/shelf');
for(const r of ['1502','0608'])test(r+' uses the tested reading-position handlers',()=>assert.ok(src===code('../'+r)));

// the reading positions as shipped (app-places.js), each session a fresh load of the app
async function session(db={}, online=true, more={}){
  const S={state:structuredClone(db.saved || {files:{}})}, navigator={onLine:online};
  const writes=[], listeners={}, timers=[], env={
    navigator,S,store:{async put(_,key,v){db.saved=structuredClone(v)}},
    api:{putState:files=>new Promise((resolve,reject)=>writes.push({files,resolve,reject}))},
    window:{addEventListener(e,fn){listeners[e]=fn},...more},...more,document:{hidden:false,addEventListener(e,fn){listeners[e]=fn}},
    whenReaderIdle:(rd,fn)=>rd.drag?rd.lift=fn:fn(),setTimeout(fn,ms){timers.push([ms,fn])},clearTimeout(){}
  };
  const f=await loadShelf(new URL('site/shelf',import.meta.url),'app-places.js',env,{swapDeclared:true});
  f.restorePositions();
  return {S,navigator,document:env.document,writes,listeners,timers,...f,save:p=>f.savePosition('paper',{page:p,y:.35,o:10},50)};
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
  const db={},t=await session(db,false);t.S.readerId='paper';t.S.reader={N:40,movedAt:Date.now(),place:()=>({page:26,y:.4,o:7})};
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
// a paper open on this device, its pages where the reader has them; goes: every page it was taken to by the app
function reading(t,page){
  const goes=[],rd={N:50,looking:false,movedAt:0,at:{page,y:.35,o:10},goes,place(){return this.at},leave(){goes.push('leave')},still(){},scrollToPage(p,y){goes.push(p);this.at={page:p,y,o:null}}};
  t.S.readerId='paper';t.S.reader=rd;return rd;
}
test('a paper only opened, no hand on its pages, writes no place: not as it closes, nor as the device sleeps',async()=>{
  const t=await session({saved:{files:{paper:{page:3,y:.1,at:5}}}}),rd=reading(t,2);
  t.document.hidden=true;t.listeners.visibilitychange();t.savePosition('paper',rd.place(),50,true,rd.movedAt);
  assert.deepEqual([t.S.state.files.paper,t.stateDirty.size],[{page:3,y:.1,at:5},0]);
});
test('read on on another device while the paper stays open here: the pages go there, and a notch turned before the answer came does not take its place back',async()=>{
  const now=Date.now(),there={page:8,y:.3,at:now-1000,done:false};
  for(const notch of [false,true]){
    const t=await session({saved:{files:{paper:{page:2,y:.35,at:now-60000}}}}),rd=reading(t,2),held={...t.S.state.files};
    if(notch)t.savePosition('paper',{page:2,y:.4,o:10},50);
    t.mergeState({files:{paper:there}},held);
    assert.deepEqual(rd.goes,['leave',8]);assert.deepEqual([t.S.state.files.paper.page,t.S.state.files.paper.y],[8,.3]);
    const n=rd.goes.length;t.mergeState({files:{paper:there}});assert.equal(rd.goes.length,n,'told again: nothing moves');
    if(notch)assert.ok(t.S.state.files.paper.at>now&&t.stateDirty.has('paper'),'and the server is told so');
  }
  // its own place come back from the server, and one older than the hand's here, move nothing
  const t=await session(),rd=reading(t,12);t.save(12);t.mergeState({files:{paper:structuredClone(t.S.state.files.paper)}},{});t.mergeState({files:{paper:there}});assert.deepEqual(rd.goes,[]);assert.equal(t.S.state.files.paper.page,12);
  // a passage only looked at stays on the screen
  const v=await session(),at=reading(v,1);at.looking=true;v.mergeState({files:{paper:there}},{});assert.deepEqual([at.goes,v.S.state.files.paper.page],[[],8]);
  // nor is the page taken from under words chosen, or being written
  const box=q=>q.split(',').includes('textarea');
  for(const [sel,writing] of [[{},null],[null,{matches:box}]]){const w=await session(),on=reading(w,1);on.sel=sel;w.document.activeElement=writing;w.mergeState({files:{paper:there}},{});assert.deepEqual([on.goes,w.S.state.files.paper.page],[[],8]);
    on.sel=null;w.document.activeElement={matches:()=>false};w.mergeState({files:{paper:{...there,page:9,at:now}}});assert.deepEqual(on.goes,['leave',9])}
});
test('read on here to another page while a slow answer was on its way: the pages stay, here and on the server, and the other device\u2019s place, if farther on, is the way back',async()=>{
  const now=Date.now(),there={page:8,y:.3,at:now-1000,done:false},open=async()=>{const t=await session({saved:{files:{paper:{page:2,y:.35,at:now-60000}}}}),rd=reading(t,2);rd.back=[];rd.wayBack=p=>rd.back.push(p.page);
    return [t,rd,(page,saved)=>{rd.at={page,y:.2,o:null};rd.movedAt=Date.now();if(saved)t.savePosition('paper',rd.at,50)}]};
  for(const [page,back] of [[18,[]],[4,[8]]]){   // (gone by it already: nothing is offered)
    const [t,rd,turn]=await open();t.save(2);const sent=t.pushState(),v={...there,at:t.S.state.files.paper.at+1};await new Promise(r=>setTimeout(r,5));turn(page,true);
    t.writes[0].resolve({files:{paper:v}});await sent;assert.deepEqual([rd.goes,rd.back,t.S.state.files.paper.page],[[],back,page]);
    t.pushState();await tick();assert.equal(t.writes[1].files.paper.page,page);
  }
  // turned a moment ago, not saved yet: the same; only a little down its page: to the other place
  for(const page of [5,2]){const [t,rd,turn]=await open(),held={...t.S.state.files};turn(page);t.mergeState({files:{paper:there}},held);assert.deepEqual([rd.goes,rd.back],page===2?[['leave',8],[]]:[[],[8]])}
  // another device whose clock runs ahead, or that turned its page last: from under the eyes all the same not
  const [t,rd,turn]=await open(),held={...t.S.state.files};turn(18,true);t.mergeState({files:{paper:{...there,at:now+9000}}},held);assert.deepEqual(rd.goes,[]);t.mergeState({files:{paper:{...there,at:now+9000}}});assert.deepEqual(rd.goes,[],'told again');
  t.save(19);assert.equal(t.S.state.files.paper.page,19);assert.ok(t.S.state.files.paper.at>now+9000);
  // told while a pen is down: where its stroke has carried the pages counts, once it lifts
  for(const page of [5,2]){const [t,rd,turn]=await open(),held={...t.S.state.files};rd.drag={};t.mergeState({files:{paper:there}},held);assert.deepEqual(rd.goes,[]);turn(page);rd.lift();assert.deepEqual([rd.goes,rd.back],page===2?[['leave',8],[]]:[[],[8]])}
  // a way back of the reader's own (from a jump, a footnote looked at) stands, and with it the place read
  {const [t,rd,turn]=await open(),held={...t.S.state.files};turn(4);rd.ret={foot:true};t.mergeState({files:{paper:there}},held);assert.deepEqual([rd.goes,rd.back],[[],[]])}
});
test('a paper at its first page after ten days of rest stays there, whatever place comes for it, and that place is the way back; its page moved by a hand holds against an old place',async()=>{
  const now=Date.now(), old={page:36,y:.4,at:now-11*864e5,done:false}, fresh={page:40,y:.1,at:now-1000,done:false}, open=async(rest,files)=>{const t=await session({saved:{files}}),rd=reading(t,0);rd.back=[];rd.wayBack=p=>rd.back.push(p.page);rd.looking=rd.rested=rest;return [t,rd]};
  let [t,rd]=await open(false,{});t.mergeState({files:{paper:old}},{});assert.deepEqual([rd.goes,rd.back,t.S.state.files.paper.page],[[],[36],36],'its place was only on the other device');
  [t,rd]=await open(true,{paper:old});t.mergeState({files:{paper:fresh}},{paper:old});assert.deepEqual([rd.goes,rd.back,t.S.state.files.paper.page],[[],[40],40],'read on there meanwhile');
  t.document.hidden=true;t.listeners.visibilitychange();assert.equal(t.S.state.files.paper.page,40,'the first page is not written over it');
  [t,rd]=await open(true,{paper:old});t.mergeState({files:{paper:{...fresh,done:true}}},{paper:old});assert.deepEqual([rd.goes,rd.back],[[],[]],'read to its end there');
  [t,rd]=await open(false,{});const held={...t.S.state.files};t.save(3);t.mergeState({files:{paper:old}},held);assert.deepEqual([t.S.state.files.paper.page,rd.goes,rd.back],[3,[],[36]],'moved here before the answer came');
});
test('one paper open in two windows of this device: each stays at its own page, and the one closed last puts no older place over the newer; another device still takes both along',async()=>{
  const open=[], more={BroadcastChannel:class{constructor(){open.push(this)}postMessage(data){for(const c of open)if(c!==this)c.onmessage({data})}}}, now=Date.now(), saved={files:{paper:{page:2,y:.35,at:now-60000}}};
  const a=await session({saved},true,more),b=await session({saved},true,more),ra=reading(a,2),rb=reading(b,2), told=(w,p)=>w.mergeState({files:{paper:structuredClone(p)}});
  ra.movedAt=now-30000;b.save(12);told(a,b.S.state.files.paper);assert.deepEqual([ra.goes,a.S.state.files.paper.page],[[],12]);
  a.savePosition('paper',ra.place(),50,true,ra.movedAt);assert.equal(a.S.state.files.paper.page,12,'closed, moved before the other');
  a.save(3);told(b,a.S.state.files.paper);assert.deepEqual([rb.goes,b.S.state.files.paper.page],[[],3]);
  for(const w of [a,b])told(w,{page:8,y:.3,at:now+9000});assert.deepEqual([ra.goes,rb.goes],[['leave',8],['leave',8]]);
});
test('a place the server did not take is sent again by itself, half a minute later',async()=>{
  const t=await session();t.save(19);const p=t.pushState();await tick();t.timers.length=0;t.writes.shift().reject(Error('busy'));await p;await tick();
  assert.deepEqual(t.timers.map(([ms])=>ms),[30000]);t.timers[0][1]();await tick();assert.equal(t.writes[0]?.files.paper.page,19);
});
test('a paper rested ten days and gone back to by its way back is read today, though its page is the same; only opened, or left open all the while, it is not',async()=>{
  const now=Date.now(),old={page:36,y:.4,at:now-11*864e5,done:false},same={page:36,y:.4},open=()=>session({saved:{files:{paper:old}}});
  let t=await open();t.savePosition('paper',same,50);const read=t.S.state.files.paper;assert.ok(read.at>=now);assert.ok(!t.rested('paper'));
  t.savePosition('paper',same,50);assert.equal(t.S.state.files.paper,read,'said once');
  for(const moved of [0,old.at-5]){t=await open();t.savePosition('paper',same,50,true,moved);assert.deepEqual([t.S.state.files.paper,t.stateDirty.size],[old,0])}
  t=await session();t.savePosition('paper',same,50,true,old.at);const then=t.S.state.files.paper;t.savePosition('paper',same,50,true,old.at);assert.equal(t.S.state.files.paper,then,'its pages last moved then');
});
