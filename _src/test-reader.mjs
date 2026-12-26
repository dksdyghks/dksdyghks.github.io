// node --test _src/test-reader.mjs
// Run real reader event handlers against virtual time and a one-line PDF fixture.
// This checks event ordering, not iOS hardware, rendering performance or PDF.js.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readerWith, READER_PARTS } from './lib-module-harness.mjs';
import { roomPage, skip } from './lib-room-page.mjs';

// The Reader runs as shipped from _src/site/shelf (reader.js, loaded whole); the rooms are checked to ship the same class.
const shelf = new URL('site/shelf', import.meta.url);
function source(path) {
  const js = readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\.js\?v=[a-z0-9]+/g, '.js');
  const start = js.indexOf('export class Reader {');
  assert.ok(start >= 0);
  return js.slice(start + 'export '.length, js.indexOf('\n}', start) + 2);
}
const reader = source('site/shelf/reader.js');
const whole = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
for (const room of ['1502','0608']) {
  test(room + ' ships the current reader class', () => {
    assert.ok(source('../' + room + '/reader.js') === reader);
    // (and the parts of it kept in files of their own, whole)
    for (const part of READER_PARTS) assert.ok(whole('../' + room + '/' + part) === whole('site/shelf/' + part), part);
  });
}

function target() {
  const listeners = new Map();
  return {
    isConnected: true,
    addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t,new Set()); listeners.get(t).add(fn); },
    removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
    emit(type, data = {}) {
      const e = { type, target:this, preventDefault() {}, ...data };
      for (const fn of [...(listeners.get(type) || [])]) fn(e);
    },
    closest(s) { return s === '.textLayer' ? this : null; },
    getBoundingClientRect: () => ({ left:0, top:0, width:100, height:100, right:100, bottom:100 }),
    dataset:{}, style:{setProperty(){}, getPropertyValue(){return '12px';}},
    appendChild(x){ x.parentNode = this; x.isConnected = true; return x; },
    remove(){ this.parentNode = null; this.isConnected = false; },
    classList: { remove() {} }
  };
}

async function fixture(frameMs=16) {
  const document = target(), window = target(), s = target(), span = target();
  const saved = [], timers = new Map(), captures = new Set();
  let now = 0, seq = 0;
  function delay(fn, ms) { timers.set(++seq, {fn, at:now + ms}); return seq; }
  function advance(ms) {
    const until = now + ms;
    while (true) {
      const task = [...timers].sort((a,b) => a[1].at-b[1].at)[0];
      if (!task || task[1].at > until) break;
      const [id,{fn,at}] = task;
      timers.delete(id); now = at; fn();
    }
    now = until;
  }
  const cancel = id => timers.delete(id);
  const env = {
    document, window, navigator:{}, el:target, NEAR:1, clamp:(v,lo,hi)=>Math.min(hi,Math.max(lo,v)), Date:{now:()=>now}, performance:{now:()=>now},
    ResizeObserver:class { observe() {} disconnect() {} }, setTimeout:delay, clearTimeout:cancel,
    requestAnimationFrame:fn=>delay(fn,frameMs), cancelAnimationFrame:cancel
  };
  const Reader = await readerWith(shelf, env);
  const overlay = target(), page = target();
  page.querySelector = () => overlay;
  s.contains = el => el === s || el === span;
  s.setPointerCapture = id => captures.add(id);
  s.hasPointerCapture = id => captures.has(id);
  s.releasePointerCapture = id => captures.delete(id);
  const point = offset => ({node:span,offset});
  const r = Object.assign(Object.create(Reader.prototype), {
    root:{classList:{add(){},remove(){},contains:()=>false}}, scroller:s, pagesEl:target(), N:1, pages:[{el:page,ch:100,n:0,top:0}], lastMark:'hl', lp:{el:target(),on:false},
    caretAt:point, wordAt:c=>({a:c,b:point(c.offset+2)}), before:(a,b)=>a.offset<b.offset,
    rangeBetween:(a,b)=>({a,b}), hidePop(){}, selPop(){}, tap(){}, loupePaint(){},
    loupeAt(){ this.lp.on=true; },
    marksFromRange:({a,b})=>[{p:0,rects:[[a.offset/100,.44,(b.offset-a.offset)/100,.12]],end:b.offset}],
    addMarks:items=>saved.push(...items.map(m=>m.end))
  });
  span.parentNode = page;
  r.wire();
  function pointer(type,x,pointerType='pen',pointerId=1,el=span) {
    const e = { clientX:x,clientY:50,pointerId,pointerType,isPrimary:true,target:el };
    document.emit('pointer'+type,e);
    if (s.contains(el)) s.emit('pointer'+type,e);
  }
  function idle() {
    assert.ok(!r.drag && !r.press && !r.lp.on && !r.asRaf);
    assert.equal(captures.size,0);
    assert.equal(r.previewNodes?.length || 0,0);
  }
  r.$ = () => ({});
  return {r, document,window,s,span,saved,advance,pointer,idle,captures};
}

test('Pencil commits the lift even before the first move or the next frame',async()=>{
  const {pointer,advance,saved,idle} = await fixture();
  pointer('down',5); pointer('up',50);
  pointer('down',5); pointer('move',20); pointer('move',30); pointer('move',52); pointer('up',65);
  pointer('down',5); pointer('move',20); pointer('move',74); pointer('up',74);
  pointer('down',5); pointer('up',5);
  advance(800); idle(); assert.deepEqual(saved,[50,65,74]);
});

test('lost capture flushes queued endpoint once, unrelated palm does not interrupt',async()=>{
  const {r,s,pointer,advance,saved,idle,captures} = await fixture();
  pointer('down',5); pointer('move',20); pointer('move',35);
  pointer('down',11,'touch',2); pointer('cancel',11,'touch',2);
  assert.equal(r.drag.pid,1);
  captures.clear(); s.emit('lostpointercapture',{pointerId:1});
  advance(1); pointer('up',35); advance(500); idle(); assert.deepEqual(saved,[35]);
});

test('a lift outside the scroller still ends a drag when capture failed',async()=>{
  const {s,pointer,advance,saved,idle} = await fixture();
  s.setPointerCapture = () => { throw Error('capture unavailable'); };
  pointer('down',5); pointer('move',20); pointer('up',48,'pen',1,target());
  advance(500); idle(); assert.deepEqual(saved,[48]);
});

test('finger lift during the loupe delay cannot start a ghost selection',async()=>{
  const {r,document,pointer,advance,idle} = await fixture();
  pointer('down',20,'touch'); advance(365); assert.ok(r.lp.on);
  document.emit('touchend',{touches:[]}); advance(800); idle(); assert.ok(!r.sel);
});

test('handle identity survives movement and touchend on a detached target ends the loupe',async()=>{
  const {r,s,span,pointer,advance,idle} = await fixture();
  pointer('down',10,'touch');
  s.emit('touchstart',{target:span,touches:[{}],changedTouches:[{}]});
  advance(430); assert.ok(r.lp.on);
  const handle = r.handles.b;
  pointer('move',21,'touch'); pointer('move',41,'touch');
  assert.equal(r.handles.b,handle);
  span.isConnected = false; span.emit('touchend',{touches:[]});
  assert.ok(!r.lp.on);
  advance(500); idle();
});

test('mouse, finger and handle commit their final selection boundary',async()=>{
  for (const kind of ['mouse','touch']) {
    const {r,pointer,advance,idle} = await fixture();
    pointer('down',10,kind); if (kind === 'touch') advance(430);
    pointer('move',25,kind); pointer('move',35,kind); pointer('up',50,kind);
    idle(); assert.equal(r.sel.b.offset,50);
    const handle = r.handles.b;
    handle.closest = q => q === '.sel-h' ? handle : null;
    r.down({pointerId:2,pointerType:kind,isPrimary:true,target:handle,clientX:50,clientY:6,preventDefault(){}});
    pointer('move',62,kind,2); pointer('up',77,kind,2);
    idle(); assert.equal(r.sel.b.offset,77); assert.equal(r.handles.b,handle);
    r.clearSel(); assert.equal(handle.isConnected,false);
  }
});

for (const event of ['pointercancel','touchcancel','visibilitychange','blur','pagehide']) {
  test(event + ' cancels without ink, hides loupe and allows the next stroke',async()=>{
    for (const kind of ['pen','touch']) {
      const {r,pointer,document,window,advance,idle,saved} = await fixture();
      pointer('down',5,kind); if (kind === 'touch') advance(430);
      pointer('move',25,kind); pointer('move',36,kind);
      if (event === 'pointercancel') pointer('cancel',36,kind);
      else if (event === 'touchcancel') document.emit(event,{touches:[]});
      else if (event === 'visibilitychange') { document.hidden = true; document.emit(event); document.hidden = false; }
      else window.emit(event);
      idle(); pointer('down',10); pointer('up',66); advance(700); idle(); assert.deepEqual(saved,[66]);
    }
  });
}

test('discarded inner rectangles and page clipping preserve separate rows',async()=>{
  const {r} = await fixture();
  const box = (left,top,right,bottom) => ({left,top,right,bottom,width:right-left,height:bottom-top});
  assert.deepEqual(r.rectsFor(null,r.pages[0],[box(4,22,10,26),box(-1,20,32,31),box(12,49,110,67)]),
    [[0,.2,.32,.11],[.12,.49,.88,.18]]);
});

test('touch-only lift preserves queued stroke before another contact and ignores hover',async()=>{
  const {pointer,document,advance,idle,saved} = await fixture();
  pointer('down',8); pointer('move',24); pointer('move',39);
  document.emit('touchend',{touches:[]});
  pointer('move',99);
  pointer('down',12); pointer('move',44);
  advance(420); pointer('up',67); idle();
  assert.deepEqual(saved,[39,67]);
});

test('deferred release cannot repaint a loupe or lose a real lift sample',async()=>{
  const {r,pointer,document,advance,idle} = await fixture();
  pointer('down',10,'touch'); advance(470);
  pointer('move',22,'touch'); pointer('move',38,'touch');
  document.emit('touchend',{touches:[]});
  advance(17); assert.ok(!r.lp.on);
  pointer('up',46,'touch'); advance(600); idle();
  assert.equal(r.sel.b.offset,46);
});

test('touch-only release completes with no subsequent pointer event',async()=>{
  const {pointer,document,advance,idle,saved} = await fixture();
  pointer('down',5); pointer('move',15); pointer('move',27);
  document.emit('touchend',{touches:[]});
  advance(500); idle(); assert.deepEqual(saved,[27]);
});

test('a decision of joined cases and one on an old article are said so in the list of an article',async()=>{
  const v=await reviewed(async()=>({total:3,rows:[{no:'2013헌바1',joined:true,result:'합헌'},{no:'2010헌바2',was:'2007. 5. 11. 전부개정 전 제3조',oldName:'가상법'},{no:'2001헌바3',result:'위헌',oldName:'옛가상법'}]}));
  v.open(); await tick();
  assert.deepEqual(v.rows.innerHTML.split('<br>').map(x=>x.replace(/<[^>]*>/g,'').trim()),['2013헌바1등 합헌','2010헌바2  · 2007. 5. 11. 전부개정 전 제3조','2001헌바3 위헌 · 구 옛가상법']);
  assert.deepEqual(v.rows.innerHTML.match(/ct-hot">[^<]*/g),['ct-hot">위헌'],'only a law struck down is red');
  assert.match(v.rows.innerHTML,/data-case="2013헌바1"/);
});
async function reviewed(ask) {
  const create = () => Object.assign(target(), {
    setAttribute(){}, replaceChildren(...children){this.children=children;}, append(){}
  });
  const env = {
    el:create, artLabel:({art})=>'제'+art+'조', hjq:{byArticle:ask}, struck:r=>r==='위헌',
    esc:s=>String(s).replace(/</g,'&lt;'), unreached:()=>'', navigator:{onLine:true},
    requestAnimationFrame:fn=>fn()
  };
  const Reader = await readerWith(shelf, env);
  const p=create(), f=create(), body=create();
  f.querySelector=()=>p;body.querySelector=()=>f;
  const r=Object.assign(Object.create(Reader.prototype),{noteView:{},notePlace(){},o:{}});
  const wire=()=>r.wireReviewed(body,'공직선거법',37,2);
  wire();
  const [rows,status,more]=p.children;
  return {r,body,rows,status,more,wire,open(){f.open=true;f.emit('toggle');}};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('the box of a decision cited learns the 등 the court names late: its title and what is copied',async()=>{
  const d={no:'2090헌바1'}, say=(x)=>'헌재 '+x.no+(x.joined?'등':''); let heard;
  const Reader=await readerWith(shelf,{cite:say,citeCopy:(x)=>({text:say(x)}),caseView:()=>'',wireCase:(b,x,o)=>{heard=()=>o.onBook(x);}});
  const v={no:d.no}, head={}, r=Object.assign(Object.create(Reader.prototype),{noteView:v,notePlace(){},reasoningPanel(){},o:{decision:async()=>d}});
  await r.caseFill(v,head,{}); assert.equal(head.textContent,'헌재 2090헌바1');
  d.joined=true; heard(); assert.deepEqual([head.textContent,v.copy()],['헌재 2090헌바1등','헌재 2090헌바1등']);
});
test('decisions are lazy, paged once and restored on back',async()=>{
  const pages=[];
  const v=await reviewed(async(a,n)=>{pages.push(n);return {total:2,rows:[{no:String(n)+'헌바1'}]};});
  assert.deepEqual(pages,[]);
  v.open(); v.open(); await tick(); assert.equal(v.more.hidden,false);
  v.more.emit('click'); v.more.emit('click'); await tick();
  assert.deepEqual(pages,[1,2]); assert.equal(v.more.hidden,true);
  assert.match(v.rows.innerHTML,/1헌바1.*2헌바1/);
  v.body.scrollTop=77;
  v.rows.emit('click'); v.body.scrollTop=0; v.wire();
  assert.equal(v.body.scrollTop,77);
});
test('failure on page two leaves page one and retry intact',async()=>{
  let calls=0;
  const v=await reviewed(async(a,n)=>{if(++calls===2)throw Error();return {total:2,rows:[{no:'n'+n}]};});
  v.open(); await tick();v.more.emit('click');await tick();
  assert.match(v.rows.innerHTML,/n1/);assert.equal(v.more.textContent,'다시 시도');
  v.more.emit('click');await tick();assert.match(v.rows.innerHTML,/n1.*n2/);
});
test('a late API result cannot open an old note over the current one', async()=>{
  const v=await reviewed(async()=>({total:1,rows:[{no:'old'}]}));
  v.open(); v.r.noteView={}; await tick(); assert.ok(!v.rows.innerHTML);
});
test('prefetch only distinct case references, not surrounding text or active gestures',async()=>{
  const {r}=await fixture(),asked=[];
  r.pages[0].cases=[{kind:'court',ref:'대법원 1',ctx:'secret'},{kind:'court',ref:'대법원 1'},
    {kind:'art',law:'test'},{kind:'case',no:'A'},{kind:'case',no:'B'},{kind:'case',no:'C'}];
  r.current=()=>({page:0});r.o={decision:(...a)=>asked.push(a),courtCase:(...a)=>asked.push(a)};
  r.drag={};r.warmCases();await tick();assert.deepEqual(asked,[]);
  r.drag=null;r.warmCases();r.warmCases();await tick();
  assert.deepEqual(asked,[['대법원 1'],['A'],['B']]);
});

test('Pencil ends with a palm still down and no last pointerup',async()=>{
  const {r,pointer,document,advance,idle,saved}=await fixture();
  pointer('down',7);pointer('move',19);pointer('move',39);
  document.emit('touchend',{touches:[{touchType:'stylus'}],changedTouches:[{touchType:'direct'}]});
  assert.ok(r.drag);
  document.emit('touchend',{touches:[{touchType:'direct'}],changedTouches:[{touchType:'stylus'}]});
  advance(100);idle();assert.deepEqual(saved,[39]);
});

test('a finger lifting beside a pen that comes as pointer events only does not end its stroke, whether or not the browser names the touch',async()=>{
  for(const touchType of ['direct',undefined])for(const type of ['touchend','touchcancel']){
    const {pointer,document,advance,idle,saved}=await fixture();
    pointer('down',7);pointer('move',39);pointer('down',90,'touch',2);
    document.emit(type,{touches:[],changedTouches:[{identifier:4,clientX:90,clientY:50,touchType}]});advance(400);
    pointer('move',80);pointer('up',88);advance(500);idle();assert.deepEqual(saved,[88]);
  }
});

test('single-page selections do not traverse the whole document',async()=>{
  const {r}=await fixture();
  const pages=Array.from({length:900},(_,n)=>({n,tl:{}}));
  r.pages=pages;
  let queried=[];
  const node={nodeType:3,parentElement:{closest:()=>({dataset:{n:'321'}})}};
  r.rangeParts({startContainer:node,endContainer:node,intersectsNode:tl=>{queried.push(tl);return false;}});
  assert.equal(queried.length,1);assert.equal(queried[0],pages[321].tl);
});

test('hover after a missed Pencil lift keeps the last contact, then accepts a finger',async()=>{
  const {r,pointer,s,saved,advance,idle}=await fixture();
  pointer('down',8); pointer('move',22); pointer('move',34);
  s.emit('pointermove',{pointerType:'pen',pointerId:1,clientX:95,clientY:50,buttons:0,pressure:0});
  advance(80);idle();assert.deepEqual(saved,[34]);
  pointer('down',15,'touch',2);advance(430);assert.ok(r.lp.on);
  pointer('up',30,'touch',2);idle();
});

test('a finger releases its loupe when an unrelated contact stays outside the page',async()=>{
  const {r,s,span,pointer,document,advance,idle}=await fixture();
  const finger={identifier:7,touchType:'direct',clientX:14,clientY:50},other={identifier:8,touchType:'direct'};
  pointer('down',14,'touch');
  s.emit('touchstart',{target:span,touches:[finger],changedTouches:[finger]});
  advance(440);pointer('move',27,'touch');assert.ok(r.lp.on);
  document.emit('touchend',{touches:[other],changedTouches:[{...finger,clientX:45}]});
  assert.ok(!r.lp.on);advance(45);idle();assert.equal(r.sel.b.offset,45);
});

test('stylus lift followed by palm cancellation preserves a stroke exactly once',async()=>{
  const {s,span,document,pointer,advance,idle,saved}=await fixture();
  const pen={identifier:5,touchType:'stylus',clientX:8,clientY:50},palm={identifier:9,touchType:'direct'};
  pointer('down',8);s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
  pointer('move',21);pointer('move',29);
  document.emit('touchend',{touches:[palm],changedTouches:[{...pen,clientX:48}]});
  document.emit('touchcancel',{touches:[],changedTouches:[palm]});
  advance(410);idle();assert.deepEqual(saved,[48]);
});

test('a late release from the previous text span cannot finish the next Pencil stroke',async()=>{
  const {s,span,pointer,advance,idle,saved}=await fixture();
  const a={identifier:1,touchType:'stylus'},b={identifier:2,touchType:'stylus'};
  pointer('down',6);s.emit('touchstart',{target:span,touches:[a],changedTouches:[a]});
  pointer('up',21);
  pointer('down',12,'pen',2);s.emit('touchstart',{target:s,touches:[b],changedTouches:[b]});
  pointer('move',35,'pen',2);
  span.isConnected=false;span.emit('touchend',{touches:[],changedTouches:[a]});
  advance(60);pointer('up',55,'pen',2);idle();assert.deepEqual(saved,[21,55]);
});

test('a release inside the reader that never bubbles still saves the final position',async()=>{
  const {document,pointer,span,advance,idle,saved}=await fixture();
  pointer('down',7);pointer('move',22);
  document.emit('pointerup',{target:span,pointerType:'pen',pointerId:1,clientX:39,clientY:50});
  advance(350);idle();assert.deepEqual(saved,[39]);
});

test('a long press reuses measured letters through movement and scroll, but not a new layer',async()=>{
  const {r,span,pointer,document,advance,idle}=await fixture();
  delete r.caretAt;
  const page=r.pages[0];
  let scans=0,letters=0,dx=0,i=0;
  const txt={nodeType:3,length:20,parentNode:span,isConnected:false};
  span.firstChild=txt;span.textContent='법'.repeat(20);
  const box=()=>({left:dx,right:dx+100,width:100,height:16,top:42,bottom:58});
  span.getBoundingClientRect=()=>{scans++;return box()};
  document.createRange=()=>({setStart(n,at){i=at},setEnd(){},getBoundingClientRect(){letters++;return {left:dx+i*5,right:dx+(i+1)*5}}});
  const layer=()=>({getBoundingClientRect:box,querySelectorAll:()=>[span]});
  page.tl=layer();r.wordAt=c=>({a:c,b:{node:txt,offset:c.offset+1}});r.drawSel=()=>true;
  pointer('down',10,'touch');advance(450);
  pointer('move',40,'touch');const measured=letters;
  dx=5;pointer('move',45,'touch');advance(20);
  assert.equal(r.sel.b.offset,8);assert.equal(scans,1);assert.equal(letters,measured);
  page.tl=layer();pointer('move',65,'touch');advance(20);assert.equal(scans,2);assert.equal(r.sel.b.offset,12);
  pointer('up',65,'touch');idle();
});

test('600 rapid Pencil contacts with delayed events, palm rejections and reused pointer IDs',async()=>{
  const {r,s,span,document,pointer,advance,idle,saved}=await fixture(),expected=[];
  for(let i=0;i<600;i++){
    const end=40+i%55, pen={identifier:i%7,touchType:'stylus',clientX:7,clientY:50};
    const palm={identifier:10,touchType:'direct',clientX:20,clientY:56};
    pointer('down',7);
    s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
    pointer('move',18);pointer('move',24);pointer('move',end-1);
    if(i%6===0){pointer('cancel',end);advance(1);continue;}
    if(i%6===1){
      s.emit('pointermove',{pointerId:1,pointerType:'pen',buttons:0,pressure:0,clientX:98,clientY:50});
      expected.push(end-1);
    }else{
      const last={...pen,clientX:end};
      if(i%6===2)pointer('up',end);
      if(i%6===3)document.emit('touchend',{touches:[palm],changedTouches:[pen]});
      document.emit('touchend',{touches:i%6===4?[palm]:[],changedTouches:[last]});
      if(i%6===3)pointer('up',end);
      if(i%6===4)document.emit('touchcancel',{touches:[],changedTouches:[palm]});
      expected.push(end);
    }
    advance(i%11);
  }
  advance(500);idle();assert.deepEqual(saved,expected);assert.equal(r.stuckCount,0);
});

test('a delayed touchend with a recycled identifier cannot finish a new drag',async()=>{
  const {s,span,pointer,advance,idle,saved}=await fixture();
  const stylus={identifier:0,touchType:'stylus',clientX:6,clientY:50};
  pointer('down',6);s.emit('touchstart',{target:span,touches:[stylus],changedTouches:[stylus]});
  pointer('up',30);pointer('down',6);
  s.emit('touchstart',{target:s,touches:[stylus],changedTouches:[stylus]});
  pointer('move',40);
  span.isConnected=false;span.emit('touchend',{touches:[],changedTouches:[{...stylus,clientX:30}]});
  advance(450);pointer('up',55);idle();assert.deepEqual(saved,[30,55]);
});

test('a sole finger after a completely missed Pencil release starts selecting on that very contact',async()=>{
  const {r,s,span,pointer,saved,advance,idle}=await fixture();
  const pen={identifier:7,touchType:'stylus',clientX:5,clientY:50};
  const finger={identifier:9,touchType:'direct',clientX:44,clientY:50};
  pointer('down',5);s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
  pointer('move',18);pointer('move',32);
  // No hover, no pointerup, no touchend and no lostpointercapture.
  pointer('down',44,'touch',2);
  s.emit('touchstart',{target:span,touches:[finger],changedTouches:[finger]});
  advance(440);assert.deepEqual(saved,[32]);assert.ok(r.lp.on);assert.equal(r.drag.touchId,9);
  pointer('up',54,'touch',2);idle();assert.equal(r.sel.b.offset,54);
});

test('a verified live stylus continues marking when the palm lands on the same text',async()=>{
  const {r,s,span,pointer,saved,advance,idle}=await fixture();
  const pen={identifier:7,touchType:'stylus',clientX:5,clientY:50};
  const palm={identifier:11,touchType:'direct',clientX:44,clientY:50};
  pointer('down',5);s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
  pointer('move',18);pointer('down',44,'touch',2);
  s.emit('touchstart',{target:span,touches:[palm,pen],changedTouches:[palm]});
  advance(480);assert.equal(r.drag?.mode,'mark');assert.deepEqual(saved,[]);assert.ok(!r.lp.on);
  pointer('up',56);idle();assert.deepEqual(saved,[56]);
});

test('a new primary Pencil stroke keeps the prior missing lift separate, even with reused pointer IDs',async()=>{
  const {pointer,saved,advance,idle}=await fixture();
  pointer('down',5);pointer('move',20);pointer('move',32);
  pointer('down',48);pointer('move',66);pointer('up',77);
  advance(500);idle();assert.deepEqual(saved,[32,77]);
});

test('a lost mouse release does not drag a selection after the button is released',async()=>{
  const {pointer,r,s,advance,idle}=await fixture();
  pointer('down',7,'mouse');pointer('move',20,'mouse');pointer('move',33,'mouse');
  s.emit('pointermove',{pointerType:'mouse',pointerId:1,clientX:84,clientY:50,buttons:0,pressure:0});
  advance(55);idle();assert.equal(r.sel.b.offset,33);
});

test('lifting a palm from the same text cannot remove the detached stylus release listener',async()=>{
  const {s,span,pointer,saved,advance,idle}=await fixture();
  const pen={identifier:4,touchType:'stylus',clientX:8,clientY:50};
  const palm={identifier:6,touchType:'direct',clientX:11,clientY:50};
  pointer('down',8);s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
  pointer('move',22);pointer('down',11,'touch',2);
  s.emit('touchstart',{target:span,touches:[pen,palm],changedTouches:[palm]});
  span.emit('touchend',{touches:[pen],changedTouches:[palm]});
  span.isConnected=false;
  span.emit('touchend',{touches:[],changedTouches:[{...pen,clientX:45}]});
  advance(55);idle();assert.deepEqual(saved,[45]);
});
test('a recycled touch ID cannot let a delayed pen lift end the current finger selection',async()=>{
  const {r,s,span,document,pointer,saved,advance,idle}=await fixture();
  const pen={identifier:1,touchType:'stylus',clientX:5,clientY:50},finger={identifier:1,touchType:'direct',clientX:43,clientY:50};
  pointer('down',5);s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
  pointer('move',22);pointer('up',26);
  pointer('down',43,'touch',3);s.emit('touchstart',{target:span,touches:[finger],changedTouches:[finger]});
  advance(445);assert.ok(r.lp.on);
  document.emit('touchend',{touches:[finger],changedTouches:[{...pen,clientX:26}]});
  advance(50);assert.ok(r.lp.on);
  pointer('up',55,'touch',3);idle();assert.equal(r.sel.b.offset,55);assert.deepEqual(saved,[26]);
});

test('switching papers before the touch fallback timer fires saves a confirmed Pencil stroke exactly once',async()=>{
  for(const ms of [0,12,31,33]){
    const {r,document,s,span,pointer,advance,saved,idle}=await fixture();
    r.root=target();
    const pen={identifier:9,touchType:'stylus',clientX:8,clientY:50};
    pointer('down',8);s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
    pointer('move',21);pointer('move',40);
    document.emit('touchend',{touches:[],changedTouches:[{...pen,clientX:49}]});
    advance(ms);r.destroy();advance(500);
    assert.deepEqual(saved,[49]);idle();
  }
});

test('closing mid-gesture cancels the loupe, capture and pending preview without committing a partial stroke',async()=>{
  for(const kind of ['pen','touch']){
    const {r,pointer,saved,advance,idle}=await fixture();
    r.root=target();pointer('down',10,kind);if(kind==='touch')advance(440);
    pointer('move',26,kind);pointer('move',37,kind);
    r.destroy();advance(500);idle();
    pointer('up',55,kind);assert.deepEqual(saved,[]);idle();
  }
});

test('a late pointer cancellation after a matching stylus touchend preserves the completed range',async()=>{
  const {s,span,pointer,saved,advance,document,idle}=await fixture();
  const pen={identifier:2,touchType:'stylus',clientX:5,clientY:50};
  pointer('down',5);s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
  pointer('move',20);pointer('move',32);
  document.emit('touchend',{touches:[],changedTouches:[{...pen,clientX:42}]});
  pointer('cancel',0);advance(200);idle();assert.deepEqual(saved,[42]);
});

test('an invalidated PDF range cannot leave reader listeners active when switching documents',async()=>{
  const {r,document,pointer,advance,idle}=await fixture();
  let notices=0;r.root=target();r.o={toast(){notices++}};
  pointer('down',8);pointer('move',29);
  document.emit('touchend',{touches:[]});
  r.marksFromRange=()=>{throw Error('detached range')};
  r.destroy();advance(80);idle();
  assert.ok(r.dead);assert.equal(r.root.isConnected,false);assert.equal(notices,1);
  r.destroy();assert.equal(notices,1);
});

// A citation detour should not rerun the search or reset either opinion column.
async function referenceFixture(){
  const {r}=await fixture(),pane={scrollTop:252,scrollLeft:4};
  const body={scrollTop:180,querySelector:()=>null,querySelectorAll:q=>q.startsWith('.op-pair')?[pane]:[],
    getBoundingClientRect:()=>({top:50})};
  const button={setAttribute(k,v){this[k]=v}};
  const classes=new Set();
  const n={classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k),contains:k=>classes.has(k)},childNodes:[button,body],querySelector:q=>q==='.note-t'?body:button,
    onclick:()=>42,replaceChildren(...nodes){this.childNodes=nodes}};
  const initial=r.noteView={kind:'court',no:'A',copy:'판결 A'};
  let docked=false,offset=260,calls=0,focused=false;
  const link={isConnected:true,getBoundingClientRect:()=>({top:offset-body.scrollTop}),focus(opts){focused=opts.preventScroll}};
  r.o={};r.noteTrail=[];r.$=()=>n;r.root={classList:{contains:()=>docked,remove(){docked=false}}};
  r.notePlace=()=>{n.hidden=false};
  r.noteShow=next=>{calls++;r.noteView=next;n.childNodes=[];n.onclick=null;body.scrollTop=0;pane.scrollTop=0;pane.scrollLeft=0};
  return {r,body,pane,n,button,link,initial,calls:()=>calls,focused:()=>focused,resize(){docked=true;offset+=76}};
}
test('cited judgment back restores the query, reading point, dock and opinion scroll without a second fetch',async()=>{
  const t=await referenceFixture(),{r,n,link,initial,body,button,pane}=t;
  body.query='비례 원칙';body.open=true;
  r.noteForward({kind:'case',no:'B'},link);assert.equal(r.noteView.no,'B');
  t.resize();r.noteBack();
  assert.equal(r.noteView,initial);assert.equal(r.noteView.copy,'판결 A');
  assert.equal(t.calls(),1);assert.equal(n.onclick(),42);
  assert.equal(n.childNodes[1],body);assert.equal(body.query,'비례 원칙');assert.ok(body.open);
  assert.equal(body.scrollTop,256);assert.equal(pane.scrollTop,252);assert.equal(pane.scrollLeft,4);
  assert.equal(button['aria-pressed'],'true');assert.ok(t.focused());
  r.hideNote(true);assert.equal(n.onclick,null);assert.equal(n.childNodes.length,0);assert.equal(r.noteView,null);
});
test('a pending decision is refetched instead of restoring an incomplete view',async()=>{
  const t=await referenceFixture();t.r.noteView.pending=true;
  t.r.noteForward({kind:'court',no:'B'},t.link);t.r.noteBack();
  assert.equal(t.calls(),2);assert.equal(t.r.noteView.no,'A');assert.notEqual(t.r.noteView,t.initial);
});
test('only the three latest citation views retain DOM nodes and closing clears the entire trail',async()=>{
  const {r,link}=await referenceFixture();
  for(let i=0;i<12;i++)r.noteForward({kind:'case',no:String(i)},link);
  assert.equal(r.noteTrail.filter(x=>x.frame).length,3);
  assert.equal(r.noteTrail[0].ref.no,'A');r.hideNote(true);assert.deepEqual(r.noteTrail,[]);
});
test('delayed releases on a reused contact ID cannot steal a fresh Pencil stroke',async()=>{
  const {r,s,document,span,pointer,advance,saved,idle}=await fixture();
  const e={target:span,pointerId:1,pointerType:'pen',isPrimary:true,clientX:6,clientY:50,timeStamp:200};
  s.emit('pointerdown',e);
  pointer('move',22);
  const next=r.drag;
  for(const t of ['pointermove','pointerup','pointercancel','lostpointercapture']){
    for(const el of [document,s]) el.emit(t,{...e,timeStamp:180,clientX:95,buttons:0,pressure:0});
  }
  document.emit('touchend',{touches:[],timeStamp:190});
  document.emit('pointercancel',{...e,pointerType:'touch',timeStamp:210});
  advance(450);
  assert.ok(next && next===r.drag);assert.deepEqual(saved,[]);
  pointer('up',52);advance(600);idle();assert.deepEqual(saved,[52]);
});
test('a replaced text layer at a deferred release cleans up the loupe and does not block the next stroke',async()=>{
  const {r,document,pointer,advance,saved,idle}=await fixture();
  const marks=r.marksFromRange;let notices=0;
  r.o={toast(){notices++}};
  pointer('down',6);pointer('move',21);pointer('move',55);
  document.emit('touchend',{touches:[]});
  r.marksFromRange=()=>{throw Error('page redrawn')};
  advance(350);idle();assert.equal(notices,1);
  r.marksFromRange=marks;
  pointer('down',8);pointer('up',44);idle();assert.deepEqual(saved,[44]);
});
test('dense two-column PDF hit testing matches exhaustive text-layer order at 1,200 positions',async()=>{
  const {r,s,document}=await fixture();delete r.caretAt;
  document.elementsFromPoint=()=>{throw Error('every element under the point asked for')};
  const page=r.pages[0];
  page.el.getBoundingClientRect=s.getBoundingClientRect=()=>({left:-20,top:-30,width:680,height:1200});
  const spans=Array.from({length:1440},(_,i)=>{
    const left=(i%12)*24+(i>=720?320:0),top=(Math.floor(i/12)%60)*18,height=i%7?13:20;
    const box={left,right:left+21,width:21,top,bottom:top+height,height};
    return {firstChild:{nodeType:3,length:1,i},textContent:'법',box,getBoundingClientRect:()=>box};
  });
  page.tl={querySelectorAll:()=>spans,getBoundingClientRect:()=>({left:0,top:0,width:620,height:1100})};
  let pos;document.createRange=()=>({setStart(n){pos=n.i},setEnd(){},getBoundingClientRect(){return spans[pos].box}});
  const capture={};
  for(let k=0;k<1200;k++){
    const x=(k*83)%650-20,y=(k*137)%1150-30,line=k%3===0;
    let idx=-1,bd=Infinity;
    for(const {firstChild:{i},box:b} of spans){
      const dy=Math.max(0,Math.abs(y-(b.top+b.bottom)/2)-b.height*.35);
      const dx=Math.max(0,x-b.right,b.left-x);
      const d=(line&&dy>0?1e6:0)+dy*4+dx;
      if(d<bd){bd=d;idx=i}
    }
    assert.equal(r.caretAt(x,y,{line,capture,near:200}).node.i,idx);
  }
});
test('a missing release pauses the magnifier without losing a deliberate held selection',async()=>{
  const {r,advance,pointer,idle}=await fixture();
  pointer('down',12,'touch');advance(470);
  pointer('move',33,'touch');advance(1700);
  pointer('move',42,'touch');advance(1700);
  assert.ok(r.lp.on);
  advance(1500);assert.ok(!r.lp.on);assert.ok(!r.asRaf);assert.equal(r.sel.b.offset,42);
  pointer('move',63,'touch');advance(32);assert.ok(r.lp.on);
  pointer('up',66,'touch');advance(3100);idle();assert.equal(r.sel.b.offset,66);
});
test('60 Hz and 120 Hz edge scrolling agree, stop if no lift arrives, and resume without a jump',async()=>{
  async function travel(hz){
    const {r,s,span,advance,pointer,idle,saved}=await fixture(1000/hz);
    s.scrollTop=0;
    const move=x=>s.emit('pointermove',{pointerId:1,pointerType:'pen',clientX:x,clientY:97,target:span});
    pointer('down',6);move(36);advance(400);assert.equal(s.scrollTop,0);
    advance(1750);const halfway=s.scrollTop;assert.ok(halfway>400);
    advance(1200);const paused=s.scrollTop;advance(2000);assert.equal(s.scrollTop,paused);
    assert.equal(saved.length,0);assert.ok(!r.asRaf);
    move(57);advance(380);assert.equal(s.scrollTop,paused);
    advance(310);assert.ok(s.scrollTop>paused);
    pointer('up',61);advance(5000);idle();assert.deepEqual(saved,[61]);
    return halfway;
  }
  const a=await travel(60),b=await travel(120);
  assert.ok(Math.abs(a-b)/a<.03,JSON.stringify([a,b]));
});
test('an invalidated range on pointerup cannot keep a preview or block a later Pencil release',async()=>{
  const {r,pointer,advance,idle,saved}=await fixture();
  let n=0;const marks=r.marksFromRange;r.o={toast(){n++}};
  pointer('down',8);pointer('move',36);
  r.marksFromRange=()=>{throw Error('invalid range')};
  pointer('up',46);advance(4000);idle();assert.equal(n,1);
  r.marksFromRange=marks;
  pointer('down',9);pointer('up',70);idle();assert.deepEqual(saved,[70]);
});

test('losing implicit capture during the finger hold clears the loupe before it selects a word',async()=>{
  const {r,s,pointer,advance,idle,saved}=await fixture();
  pointer('down',13,'touch');advance(380);assert.ok(r.lp.on);
  s.emit('lostpointercapture',{pointerId:1,pointerType:'touch'});
  advance(100);idle();assert.equal(r.sel??null,null);
  pointer('down',5);pointer('up',40);idle();assert.deepEqual(saved,[40]);
});

test('a cancelled finger hold cannot clear a newer contact with the same pointer number',async()=>{
  const {r,s,pointer,advance,idle}=await fixture();
  pointer('down',13,'touch');advance(380);s.emit('lostpointercapture',{pointerId:1});
  pointer('down',20,'touch');advance(450);assert.ok(r.lp.on);assert.equal(r.drag.x,20);
  pointer('up',44,'touch');idle();
});

test('replacing the word layer between the lens and the selection does not strand the lens',async()=>{
  const {r,pointer,advance,idle,saved}=await fixture();
  pointer('down',13,'touch');advance(380);assert.ok(r.lp.on);
  r.wordAt=()=>{throw Error('detached text')};
  advance(100);idle();
  pointer('down',5);pointer('up',31);idle();assert.deepEqual(saved,[31]);
});

test('invalidating an in-flight highlight stops its frame and permits the next stroke',async()=>{
 for(const immediate of [true,false]){
  const {r,pointer,advance,idle,saved}=await fixture(8);
  const move=r.move;
  pointer('down',5);if(!immediate)pointer('move',15);
  r.move=()=>{throw Error('stale range')};pointer('move',30);
  advance(18);idle();assert.deepEqual(saved,[]);
  r.move=move;pointer('down',40);pointer('up',71);advance(50);idle();assert.deepEqual(saved,[71]);
 }
});

test('capture loss retargeted to the document releases a detached hold or drag',async()=>{
  for(const [type,ms] of [['touch',360],['touch',470],['pen',0]]){
    const {r,document,span,pointer,captures,saved,advance,idle}=await fixture();
    pointer('down',10,type);advance(ms);
    if(type==='touch')assert.ok(r.lp.on);
    if(r.drag){pointer('move',21,type);pointer('move',33,type);}
    if(type==='touch')span.isConnected=false;
    captures.clear();
    document.emit('lostpointercapture',{pointerId:1,pointerType:type});
    advance(40);idle();
    if(type==='touch')assert.ok(!r.sel); // The detached word cannot remain selected.
    span.isConnected=true;pointer('down',40);pointer('up',63);advance(500);
    idle();assert.deepEqual(saved,type==='pen'?[33,63]:[63]);
  }
});

test('document capture loss cannot finish a new or recaptured Pencil stroke',async()=>{
  const {r,document,pointer,captures,advance,idle,saved}=await fixture();
  const lost=()=>document.emit('lostpointercapture',{pointerId:1,pointerType:'pen'});
  pointer('down',7);pointer('move',28);lost();advance(10);
  assert.ok(r.drag);assert.deepEqual(saved,[]);
  captures.clear();lost();pointer('up',39);pointer('down',51);pointer('move',60);
  captures.clear();advance(10);assert.ok(r.drag);
  pointer('up',78);advance(500);idle();assert.deepEqual(saved,[39,78]);
});

test('a stroke crossing the comparison divider keeps its last letter in the active PDF',async()=>{
  const {r,document,span,pointer,advance,idle,saved}=await fixture();delete r.caretAt;
  const page=r.pages[0];   // (its scroller ends at 100: past it lies the other paper)
  const box=()=>({left:0,right:100,width:100,top:42,bottom:58,height:16});
  span.firstChild={nodeType:3,length:20,parentNode:span,isConnected:false};
  span.textContent='글'.repeat(20);span.getBoundingClientRect=box;
  page.tl={getBoundingClientRect:box,querySelectorAll:()=>[span]};
  let index;
  document.createRange=()=>({setStart(n,i){index=i},setEnd(){},getBoundingClientRect(){return {left:index*5,right:(index+1)*5}}});
  pointer('down',10);pointer('move',45);pointer('move',120);pointer('up',140);
  advance(100);idle();assert.deepEqual(saved,[9]);
});

for(const [x,y] of [[161,98],[83,161]])test('holding the Pencil over the adjacent paper at '+x+','+y+' cannot scroll the original',async()=>{
  const {r,s,span,pointer,advance,idle}=await fixture();
  r.peer={};s.scrollTop=0;
  pointer('down',10);pointer('move',34);
  s.emit('pointermove',{pointerId:1,pointerType:'pen',clientX:x,clientY:y,target:span});
  advance(1200);assert.equal(s.scrollTop,0);assert.ok(!r.asRaf);
  s.emit('pointermove',{pointerId:1,pointerType:'pen',clientX:72,clientY:98,target:span});
  advance(900);assert.ok(s.scrollTop>0);
  pointer('up',72);idle();
});

test('a confirmed stylus with an unpaired touch ID cannot block fingers after losing capture and all release events',async()=>{
  for(const mode of ['lost','retained','stillDown','unknown','mismatched']){
    const {r,s,span,pointer,captures,saved,advance,idle}=await fixture();
    const pen={identifier:8,touchType:'stylus',clientX:30,clientY:50};
    const finger={identifier:13,touchType:'direct',clientX:52,clientY:50};
    pointer('down',6);
    if(mode!=='unknown')s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
    assert.equal(r.drag.touchId,undefined);
    pointer('move',32);pointer('move',42);advance(3200);
    if(mode!=='retained')captures.clear();
    pointer('down',mode==='mismatched'?85:52,'touch',2);
    s.emit('touchstart',{target:span,touches:mode==='stillDown'?[pen,finger]:[finger],changedTouches:[finger]});
    advance(440);
    if(mode==='retained'){
      // The Pencil still holds its capture: the new contact is a palm and the stroke goes on.
      assert.deepEqual(saved,[]);assert.equal(r.drag.mode,'mark');assert.ok(!r.lp.on);
      pointer('up',77);assert.deepEqual(saved,[77]);
    } else {
      // Capture that was held and is now gone means the Pencil's lift was missed (abcfdfef, 12.17): the stroke is
      // kept once, at its last point, and the finger selects — whatever the touch list says about the stylus.
      assert.deepEqual(saved,[42]);assert.ok(r.lp.on);assert.equal(r.drag.mode,'touchsel');assert.equal(r.drag.pointerType,'touch');
      if(mode==='lost')assert.equal(r.drag.touchId,13);
      pointer('up',77);assert.deepEqual(saved,[42]);   // (a late release of the Pencil adds nothing)
      const at=mode==='mismatched'?99:66;
      pointer('up',at,'touch',2);assert.equal(r.sel.b.offset,at);assert.deepEqual(saved,[42]);
    }
    idle();
  }
});

async function splitInput(){
  const f=await fixture(),peer=target();
  f.r.peer={root:{contains:node=>node===peer}};
  f.peerDown=(pointerType,extra={})=>f.document.emit('pointerdown',{
    target:peer,pointerType,pointerId:2,clientX:161,clientY:50,isPrimary:true,button:0,timeStamp:500,...extra
  });
  return f;
}

test('a new primary touch on the comparison page prevents a ghost lens and leaves an existing selection intact',async()=>{
  for(const delay of [140,320,460]){
    const {r,s,span,pointer,advance,captures,peerDown,idle}=await splitInput();
    const t={touchType:'direct',identifier:7,clientX:12,clientY:50};
    pointer('down',12,'touch');s.emit('touchstart',{target:span,touches:[t],changedTouches:[t]});
    advance(delay);captures.clear();
    const selected=r.sel;
    peerDown('touch');advance(550);idle();
    assert.equal(r.sel,selected);assert.equal(!!r.sel,delay>420);
    pointer('down',33,'touch',3);advance(460);assert.ok(r.lp.on);
    pointer('up',63,'touch',3);idle();
  }
});

test('a fresh comparison Pencil contact resolves the queued main endpoint only once, including a recycled ID',async()=>{
  for(const pointerId of [1,2])for(const lifted of [false,true]){
    const {document,pointer,advance,captures,peerDown,saved,idle}=await splitInput();
    pointer('down',6);pointer('move',19);pointer('move',43);
    if(lifted)document.emit('touchend',{touches:[],changedTouches:[{touchType:'stylus',identifier:7,clientX:51,clientY:50}]});
    captures.clear();peerDown('pen',{pointerId});
    assert.deepEqual(saved,[lifted?51:43]);
    advance(600);idle();assert.equal(saved.length,1);
    peerDown('pen');assert.equal(saved.length,1);
  }
});

test('comparison input cannot interrupt live capture, palm rejection, a second finger or an unrelated contact',async()=>{
  for(const type of ['touch','pen']){
    const {r,s,pointer,advance,captures,peerDown,saved,idle}=await splitInput();
    pointer('down',8,type);advance(460);pointer('move',26,type);
    const drag=r.drag;drag.started=300;
    peerDown(type);assert.equal(r.drag,drag);
    captures.clear();
    peerDown(type==='touch'?'pen':'touch');
    for(const extra of [{isPrimary:false},{button:2},{timeStamp:250},{target:target()}])peerDown(type,extra);
    assert.equal(r.drag,drag);assert.deepEqual(saved,[]);
    pointer('up',45,type);idle();
    assert.deepEqual(saved,type==='pen'?[45]:[]);
    const two=r.two={pinching:true};
    peerDown('touch');assert.equal(r.two,two);
  }
});

async function resizedGesture() {
  const f=await fixture(), {r,s}=f, widths=[];
  let checks=0;
  Object.assign(r,{scale:1,lastW:590,keepPlace:fn=>fn(),update(){},relayout:()=>widths.push(s.clientWidth)});
  const fit=r.refreshFit.bind(r);
  r.refreshFit=()=>{checks++;fit();};
  s.clientWidth=410;
  return {...f,widths,checks:()=>checks};
}
test('a missing lift parks resize work until the next Pencil stroke finishes',async()=>{
  const {r,s,pointer,advance,saved,idle,widths,checks}=await resizedGesture();
  pointer('down',5); pointer('move',37); r.refreshFit();
  advance(3350);
  assert.equal(checks(),1); assert.ok(r.drag); assert.deepEqual(saved,[]);
  s.clientWidth=438; r.refreshFit();
  pointer('down',45); pointer('move',80); advance(120);
  assert.deepEqual(widths,[]); assert.deepEqual(saved,[37]);
  pointer('up',88); advance(20); idle();
  assert.deepEqual(widths,[438]);assert.deepEqual(saved,[37,88]);
});
test('resizing during a pen stroke waits for its touchend and ignores the palm',async()=>{
  const {r,s,span,document,pointer,advance,saved,idle,widths}=await resizedGesture();
  pointer('down',5);pointer('move',24);
  const pen={target:span,touchType:'stylus',identifier:42,clientX:5,clientY:50};
  s.emit('touchstart',{target:span,touches:[pen],changedTouches:[pen]});
  r.refreshFit();
  document.emit('touchend',{touches:[pen],changedTouches:[{touchType:'direct',identifier:5}]});
  advance(3500);assert.deepEqual(widths,[]);assert.ok(r.drag);assert.deepEqual(saved,[]);
  document.emit('touchend',{touches:[],changedTouches:[{...pen,clientX:68}]});
  advance(55);idle();assert.deepEqual(widths,[410]);assert.deepEqual(saved,[68]);
});
test('a pending fit resumes once on cancel, hold release, lost pinch or app suspension',async()=>{
  for (const kind of ['cancel','hold','pinch','suspend']){
    const {r,document,pointer,advance,saved,idle,widths}=await resizedGesture();
    if (kind==='cancel') {pointer('down',8);pointer('move',44);}
    else if (kind==='hold') {pointer('down',10,'touch');advance(330);assert.ok(r.lp.on);}
    else r.two={pinching:false};
    r.refreshFit();
    if (kind==='cancel') pointer('cancel',0);
    else if (kind==='hold') document.emit('touchend',{touches:[]});
    else if (kind==='pinch') r.twoEnd({touches:[]});
    else {document.hidden=true;document.emit('visibilitychange');}
    advance(20);idle();assert.deepEqual(widths,[410],kind);assert.deepEqual(saved,[]);
  }
});

for (const previous of ['pen','touch']) test('a new sole contact of the opposite type on the reference pane recovers a missed '+previous+' lift',async()=>{
  for(const variant of ['released','captured','both','anonymous','unpaired','outside','earlier','multiple']){
    const {r,document,s,span,pointer,captures,advance,saved,idle}=await fixture(),peer=target();
    r.peer={root:{contains:n=>n===peer}};
    pointer('down',7,previous);
    const pen=previous==='pen',prev={touchType:pen?'stylus':'direct',identifier:2,clientX:7,clientY:50};
    if (variant!=='unpaired') s.emit('touchstart',{target:span,changedTouches:[prev],touches:[prev]});
    if (!pen) advance(450);
    pointer('move',27,previous);pointer('move',43,previous);
    const active=r.drag;active.started=202;
    if (variant!=='captured') captures.clear();
    const incoming={touchType:variant==='anonymous'?undefined:pen?'direct':'stylus',identifier:3,clientX:144,clientY:70};
    const touches=variant==='both'?[prev,incoming]:variant==='multiple'?[incoming,{...incoming,identifier:5}]:[incoming];
    document.emit('touchstart',{target:variant==='outside'?target():peer, timeStamp:variant==='earlier'?100:300,changedTouches:[incoming],touches});
    if(variant==='released'){
      advance(100);idle();assert.deepEqual(saved,pen?[43]:[]);
      if(!pen)assert.ok(r.sel);
      pointer('down',55);pointer('up',78);advance(300);idle();assert.deepEqual(saved,pen?[43,78]:[78]);
    }else{
      assert.equal(r.drag,active,variant);assert.deepEqual(saved,[]);
      pointer('up',60,previous);advance(500);idle();assert.deepEqual(saved,pen?[60]:[]);
    }
  }
});

test('a third contact never replaces an original pinch finger or blocks the next Pencil stroke',async()=>{
  for (const kind of ['replace','cancel','palmOff','anonymous','detached','normal']){
    const {r,s,span,pointer,advance,idle,saved}=await fixture(),zoom=[];
    Object.assign(r,{zoom:1,pagesEl:target(),zoomBy:k=>zoom.push(k)});
    const point=(x,id)=>({target:span,clientX:x,clientY:40,touchType:'direct',
      identifier:kind==='anonymous'||kind==='normal'?undefined:id});
    const a=point(10,0),b=point(90,1),v=point(130,1),p=point(480,3);
    const emit=(type,touches,changedTouches)=>s.emit(type,{touches,changedTouches});
    emit('touchstart',[a,b],[a,b]);
    emit('touchmove',[v,a],[v]);
    if (kind==='normal') emit('touchend',[a],[v]);
    else {
      emit('touchstart',[p,v,a],[p]);
      if (kind==='palmOff'){
        emit('touchend',[v,a],[p]);
        assert.ok(r.two);assert.deepEqual(zoom,[]);
        emit('touchmove',[a,point(150,1)],[point(150,1)]);
        emit('touchend',[a],[point(150,1)]);
      } else {
        if (kind==='detached'){
          span.isConnected=false;span.emit('touchend',{touches:[a,p],changedTouches:[v]});span.isConnected=true;
        } else emit(kind==='cancel'?'touchcancel':'touchend',[a,p],[v]);
        emit('touchmove',[p,point(11,0)],[point(11,0)]);
      }
    }
    assert.ok(!r.two,kind);assert.equal(r.pagesEl.style.transform,'');
    emit('touchend',[],[a,p]);
    assert.deepEqual(zoom,[kind==='palmOff'?1.75:1.5],kind);
    pointer('down',8);pointer('up',65);advance(50);idle();assert.deepEqual(saved,[65]);
  }
});

test('refitting a legal passage keeps the second occurrence and a cross-page endpoint, never changed wording',async()=>{
  for (const variant of ['identical','different','fewer','wrongOffset','shifted']) {
    const {r}=await fixture();
    const layer=words=>{
      const spans=words.map(data=>{
        const parentNode={};
        parentNode.firstChild={nodeType:3,data,length:data.length,parentNode,isConnected:true};
        return parentNode;
      });
      return {textContent:words.join(''),contains:n=>spans.some(s=>s.firstChild===n),querySelectorAll:()=>spans,
        point:(i,offset)=>({node:spans[i].firstChild,offset})};
    };
    const words=['판결요지','비례원칙','주문','비례원칙'];
    const old=layer(words), last=layer(['취소한다']);
    const next=layer(variant==='different'?['결정요지',...words.slice(1)]:variant==='fewer'?words.slice(0,3)
      :variant==='shifted'?[words[0],words[1],words[2]+'비','례원칙']:words);
    const a=old.point(3,variant==='wrongOffset'?7:1), b=last.point(0,3), word={a,b:old.point(3,4)};
    r.sel={a,b,word};
    const moved=r.moveSelection(old,next);
    if (variant!=='identical') { assert.equal(moved,false); assert.equal(r.sel,null); continue; }
    assert.ok(moved); assert.equal(r.sel.a.node,next.point(3).node); assert.equal(r.sel.a.offset,1);
    assert.equal(r.sel.word.b.node,next.point(3).node); assert.equal(r.sel.b.node,last.point(0).node);
    const final=layer(['취소한다']);assert.ok(r.moveSelection(last,final));
    assert.equal(r.sel.b.node,final.point(0).node); assert.equal(r.sel.b.offset,3);
    assert.equal(r.moveSelection(old,next),false); assert.ok(r.sel);
  }
});


test('footnote trail preserves source and text even after the oldest cached view is evicted',async()=>{
  for(const depth of [1,5]){
    const {r,n,link,initial,body}=await referenceFixture();
    Object.assign(initial,{kind:'footnote',no:7,text:'헌재 2024헌나8 결정',page:3,y:.74,copy:'헌재 2024헌나8 결정'});
    // Mimic a source button rather than the legal dock in this view.
    const get=n.querySelector;n.querySelector=q=>r.noteView.kind==='footnote'&&q.includes('dock')?null:get(q);
    for(let i=0;i<depth;i++)r.noteForward({kind:'court',no:'A'+i},link);
    for(let i=0;i<depth;i++)r.noteBack();
    assert.equal(r.noteView.kind,'footnote');assert.equal(r.noteView.no,7);
    assert.equal(r.noteView.text,initial.text);assert.equal(r.noteView.page,3);assert.equal(r.noteView.y,.74);
    if(depth===1)assert.ok(n.classList.contains('foot-view'));
  }
});

test('a resting palm taken for a pinch goes back as it was, and the Pencil stroke beside it is kept',async()=>{
  for (const order of ['pen first','cancel first','app put away']){
    const {r,document,s,span,pointer,advance,idle,saved}=await fixture(),zoom=[];
    Object.assign(r,{zoom:1,zoomBy:k=>zoom.push(k)});
    const palm=(x,id)=>({target:span,clientX:x,clientY:70,touchType:'direct',identifier:id});
    const emit=(type,touches,changedTouches)=>{for(const n of [document,s])n.emit(type,{target:span,touches,changedTouches})};
    emit('touchstart',[palm(60,0),palm(90,1)],[palm(60,0),palm(90,1)]);
    const drift=[palm(58,0),palm(92,1)];
    emit('touchmove',drift,drift);
    assert.ok(r.two.pinching);assert.match(r.pagesEl.style.transform,/scale/);
    if (order==='app put away'){document.hidden=true;document.emit('visibilitychange');document.hidden=false;}
    if (order==='cancel first') emit('touchcancel',[],drift);
    pointer('down',8);
    if (order==='pen first') emit('touchcancel',[],drift);
    pointer('move',40);pointer('up',65);advance(400);idle();
    assert.ok(!r.two);assert.equal(r.pagesEl.style.transform,'',order);
    assert.deepEqual(zoom,[],order);assert.deepEqual(saved,[65],order);
  }
});

test('the first page is on the screen before its worker is asked for the outline and the other pages\' words, and before a memo left unsaved comes back over it',async()=>{
  const {r,s,document}=await fixture(),asked=[];let show;
  document.createDocumentFragment=target;s.focus=()=>{};
  Object.assign(r,{o:{},pages:[],N:3,allMarks:[],doc:{getPage:async()=>({getViewport:()=>({width:600,height:800})})},
    firstPaint:()=>new Promise(done=>{show=done}),sampleStats(){asked.push('stats')},loadOutline(){asked.push('outline')},memoBack(){asked.push('memo')}});
  for (const k of ['buildEnd','layout','drawAllMarks','markCount','scrollToPage','restoreColumn','update','sizeAll']) r[k]=()=>{};
  const started=r.start();await tick();
  assert.ok(show);assert.deepEqual(asked,[]);
  show();await started;assert.deepEqual(asked,['stats','outline','memo']);
});

test("the marks at a paper's end take a Tab only while they are in view, so that from the first page it does not leap over the paper",async()=>{
  const seen=[];
  class IntersectionObserver { constructor(fn){this.fn=fn;seen.push(this);} observe(el){this.el=el;} disconnect(){this.off=true;} }
  const Reader=await readerWith(shelf,{window:{IntersectionObserver},IntersectionObserver}),marks=[{},{},{}],said=[];
  const r=Object.assign(Object.create(Reader.prototype),{scroller:{},endCover(){said.push('cover')},
    endEl:{classList:{add:name=>said.push(name)},querySelectorAll:q=>q==='[data-star]'?marks:[]}});
  r.watchEnd();
  const [near,end]=seen,tabs=(...on)=>{end.fn(on.map(isIntersecting=>({isIntersecting})));return marks.map(m=>m.tabIndex)};
  assert.deepEqual(tabs(false),[-1,-1,-1]);
  near.fn([{isIntersecting:true}]);assert.deepEqual([said.splice(0),near.off,end.off],[['cover'],true,undefined]);
  assert.deepEqual(tabs(true),[0,0,0]);assert.deepEqual(said,['shown']);
  assert.deepEqual(tabs(true,false),[-1,-1,-1]);assert.deepEqual(tabs(false,true),[0,0,0]);
});

test('the time an app spends put away does not count against a page being drawn',async()=>{
  for (const away of [true,false]){
    const {r,document,advance}=await fixture(),page={n:0};let finish;
    Object.assign(r,{scale:1,painted(){},draw:()=>new Promise(done=>{finish=done})});
    const drawn=r.render(page);advance(9000);
    if (away){
      document.hidden=true;document.emit('visibilitychange');advance(70000);
      document.hidden=false;document.emit('visibilitychange');
    }
    advance(15000);await tick();
    assert.equal(page.failed,undefined);assert.equal(page.busy,true);
    if (away) finish(); else advance(1100);   // (on the screen all along, 25 s is a failure as before)
    await drawn;assert.equal(page.failed,away?undefined:1);assert.equal(page.busy,false);
  }
});

test('only consecutive, completed contacts count for double-tap zoom',async()=>{
  for(const stop of ['none','other','blur','pagehide','cancel','touchcancel','duplicate','pinch']){
    const {r,document,window,s,pointer,advance}=await fixture();
    let zooms=0;
    delete r.tap;
    r.pages[0].el.getBoundingClientRect=()=>({left:0,top:200,width:100,height:100});   // (a tap beside the page)
    r.dblZoom=()=>zooms++;
    const down=()=>pointer('down',36,'touch'), up=()=>pointer('up',36,'touch');
    down();up();advance(30);
    if(stop==='duplicate') up();
    else {
      if(stop==='other') pointer('cancel',36,'touch',44);
      if(stop==='blur'||stop==='pagehide') window.emit(stop);
      if(stop==='cancel'){down();pointer('cancel',36,'touch')}
      if(stop==='touchcancel'){down();document.emit('touchcancel',{touches:[],changedTouches:[]});up()}
      if(stop==='pinch'){
        down();
        s.emit('touchstart',{changedTouches:[],touches:[{clientX:36,clientY:50},{clientX:75,clientY:50}]});
        s.emit('touchend',{changedTouches:[],touches:[]});
      }
      advance(45);down();up();
    }
    assert.equal(zooms,stop==='none'||stop==='other'?1:0,stop);
  }
});

test('two taps of a finger zoom without choosing the word under them, a double click of the mouse chooses it',async()=>{
  for(const type of ['touch','mouse']){
    const {r,s,pointer,advance}=await fixture();
    delete r.tap;Object.assign(r,{drawSel:()=>true,caseAt(){},markAt(){},footTap(){}});
    let zooms=0,pops=0;r.dblZoom=()=>zooms++;r.selPop=()=>pops++;
    for(let i=0;i<2;i++){pointer('down',36,type);pointer('up',36,type);advance(60);}
    s.emit('dblclick',{clientX:36,clientY:50});   // (the browser sends it after either)
    assert.deepEqual([zooms,!!r.sel,pops],type==='touch'?[1,false,0]:[0,true,1],type);
  }
});

test('a double click of the mouse on a cited title chooses the word and opens no paper; one click opens it',async()=>{
  for(const clicks of [2,1]){
    const {r,s,pointer,advance}=await fixture(),went=[];
    delete r.tap;Object.assign(r,{drawSel:()=>true,selPop(){},markAt(){},footTap(){},caseAt:()=>({kind:'cited',cited:{title:'가상의 논문'}})});
    r.o={onCited:c=>{went.push(c.title);}};
    for(let i=0;i<clicks;i++){pointer('down',36,'mouse');pointer('up',36,'mouse');advance(60);}
    if(clicks===2)s.emit('dblclick',{clientX:36,clientY:50});
    advance(500);await new Promise(ok=>setImmediate(ok));
    assert.deepEqual([went.length,!!r.sel],clicks===2?[0,true]:[1,false]);
  }
});

test('a sole Pencil on the comparison paper interrupts a released pending finger before it can create a ghost selection',async()=>{
  for(const delay of [140,320]) for(const kind of ['released','both','captured','unknown','outside','earlier','unpaired']){
    const {r,document,s,span,pointer,captures,advance,saved,idle}=await fixture(),peer=target();
    r.peer={root:{contains:n=>n===peer}};
    pointer('down',7,'touch');
    const prev={touchType:'direct',identifier:2,clientX:7,clientY:50};
    if(kind!=='unpaired')s.emit('touchstart',{target:span,changedTouches:[prev],touches:[prev]});
    r.press.started=100;
    advance(delay);
    if(kind!=='captured') captures.clear(); else captures.add(r.press.pid);
    const incoming={touchType:kind==='unknown'?undefined:'stylus',identifier:3,clientX:144,clientY:70};
    const node=kind==='outside'?target():peer,timeStamp=kind==='earlier'?60:delay+110;
    document.emit('pointerdown',{target:node,pointerType:'pen',pointerId:2,clientX:144,clientY:70,isPrimary:true,button:0,timeStamp});
    document.emit('touchstart',{target:node,timeStamp,changedTouches:[incoming],touches:kind==='both'?[prev,incoming]:[incoming]});
    if(kind==='released'){
      advance(500);idle();assert.ok(!r.sel);
      pointer('down',25,'pen',3);pointer('up',58,'pen',3);idle();assert.deepEqual(saved,[58]);
    }else{
      assert.ok(r.press,kind);
      advance(500);assert.ok(r.sel,kind);assert.ok(r.lp.on,kind);
      pointer('up',43,'touch');idle();assert.deepEqual(saved,[]);
    }
  }
});

/* ---------- the same reader in a real browser: PDF.js, its text layer and the layout are the engine's own (the pointers are made up) ---------- */
async function reading(t, width) {
  const p = await roomPage(t, { width });
  await p.evaluate(async () => {
    const { PDFDocument } = await import('./vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'), pdf = await PDFDocument.create();
    for (let i = 0; i < 2; i++) { const pg = pdf.addPage([600, 800]); pg.drawText('Constitutional law and judicial review', { x: 70, y: 610, size: 22 }); pg.drawText('A second line for comparison', { x: 70, y: 550, size: 22 }); }
    const { openBytes } = await import('./pdfkit.js'), { Reader } = await import('./reader.js'), doc = await openBytes(await pdf.save());
    window.changes = [];
    window.reader = new Reader(document.body, { doc, title: 'QA', id: 'fixture', prefs: { fitText: false }, onMarks: (list) => changes.push(list) });
    await reader.start();
    window.sample = (type, device, offset) => {   // (a pointer at the nth letter of the first line)
      const span = reader.pages[0].el.querySelector('.textLayer span'), range = document.createRange(), down = type === 'pointerdown' || type === 'pointermove';
      range.setStart(span.firstChild, offset); range.setEnd(span.firstChild, offset + 1); const r = range.getBoundingClientRect();
      span.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: device, pointerId: device === 'pen' ? 11 : 7, isPrimary: true, buttons: down ? 1 : 0, pressure: down ? .5 : 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    };
  });
  // (the first page's words laid at the size it has now: only then do they stay under the finger)
  const line = p.locator('.pg').first().locator('.textLayer span').first(), ready = () => p.waitForFunction(() => { const g = reader.pages[0]; return !reader.fitPending && !!g.tl && g.tlScale === reader.scale * (g.k || 1); });
  await ready(); assert.match(await line.textContent(), /Constitutional/);
  return Object.assign(p, { line, ready, lens: () => p.locator('.rd-loupe.on').count(), held: () => p.waitForFunction(() => reader.drag?.mode === 'touchsel' && reader.lp?.shown), is: async (what) => assert.ok(await p.evaluate(what), what) });
}
const still = "!reader.drag && !reader.lp.on && reader.asRaf == null", settled = '!reader.drag && !reader.fitPending && reader.lastW === reader.scroller.clientWidth';

for (const width of [390, 1080]) test(`in a browser at ${width} px: the lens comes back after its canvas is lost, a turn of the screen waits for the finger, the pen marks what it passes, and closing leaves nothing`, { skip }, async (t) => {
  const p = await reading(t, width);
  await p.evaluate("sample('pointerdown', 'touch', 5)"); await p.held(); assert.equal(await p.lens(), 1);
  await p.evaluate("reader.lp.cv.dispatchEvent(new Event('contextlost'))"); assert.equal(await p.lens(), 0); await p.is("reader.drag.mode === 'touchsel' && !!reader.sel");
  await p.evaluate("sample('pointermove', 'touch', 17)"); await p.waitForSelector('.rd-loupe.on');
  await p.setViewportSize({ width: 820, height: width }); await p.waitForFunction('reader.fitPending');
  await p.evaluate("sample('pointercancel', 'touch', 17)"); await p.waitForFunction(settled); assert.equal(await p.lens(), 0); await p.is('changes.length === 0 && reader.asRaf == null'); await p.ready();
  await p.evaluate("sample('pointerdown', 'pen', 0); sample('pointermove', 'pen', 9); sample('pointermove', 'pen', 13); sample('pointerup', 'pen', 18)");
  const marks = await p.evaluate('changes'); assert.deepEqual([marks.length, marks[0].length, marks[0][0].kind, marks[0][0].p], [1, 1, 'hl', 0]); assert.match(marks[0][0].text, /law/);
  await p.is(still); await p.waitForSelector('.mk.hl');
  await p.evaluate('(async () => { reader.destroy(); await reader.doc.destroy(); })()'); await p.is("reader.lp.cv.width === 0 && reader.lp.cv.height === 0 && !document.querySelector('.rd-loupe')"); assert.deepEqual(p.wrong, []);
});

for (const width of [390, 1080]) test(`in a browser at ${width} px: a palm, a capture lost without a word, a scroll at the edge, the app put away and a turn of the screen neither lose a stroke nor strand the lens`, { skip }, async (t) => {
  const p = await reading(t, width);
  // a pen that is known by its PointerEvents alone (events made up cannot own a capture: its three calls are played)
  await p.evaluate(() => {
    const s = reader.scroller, held = window.held = new Set(), palm = (type, touchType) => document.dispatchEvent(Object.assign(new Event(type), { touches: [], changedTouches: [{ identifier: 18, touchType }] }));
    s.setPointerCapture = (id) => held.add(id); s.hasPointerCapture = (id) => held.has(id); s.releasePointerCapture = (id) => held.delete(id);
    sample('pointerdown', 'pen', 2); sample('pointermove', 'pen', 8); sample('pointerdown', 'touch', 3); palm('touchcancel', 'direct'); palm('touchend', 'direct'); palm('touchend');   // (Chrome does not say what touched)
  });
  await p.waitForTimeout(350); await p.is("reader.drag?.pointerType === 'pen' && !reader.drag.lifted && changes.length === 0");   // (longer than the wait for a missing lift)
  await p.evaluate("sample('pointercancel', 'pen', 8); sample('pointerdown', 'pen', 16); sample('pointermove', 'pen', 21); sample('pointermove', 'pen', 27); held.delete(11); sample('pointerdown', 'touch', 4)");
  await p.is("reader.press?.pointerType === 'touch' && !reader.drag && changes.length === 1"); await p.held();
  await p.evaluate(() => { const r = reader.scroller.getBoundingClientRect(); window.from = reader.scroller.scrollTop; reader.scroller.dispatchEvent(new PointerEvent('pointermove', { pointerId: 7, pointerType: 'touch', buttons: 1, clientX: r.left + r.width / 2, clientY: r.bottom - 3 })); });
  await p.waitForFunction('reader.scroller.scrollTop > from && reader.asRaf != null');
  await p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); window.from = reader.scroller.scrollTop;
  });
  await p.waitForTimeout(90); await p.is('reader.scroller.scrollTop === from && ' + still);
  await p.evaluate("sample('pointerdown', 'touch', 4)"); await p.held(); await p.evaluate('held.clear()');
  await p.setViewportSize({ width: 820, height: width }); await p.waitForFunction(settled); await p.is(still + ' && changes.length === 1');
  await p.ready(); await p.line.scrollIntoViewIfNeeded(); await p.ready();
  await p.evaluate("sample('pointerdown', 'pen', 28); sample('pointermove', 'pen', 32); sample('pointerup', 'pen', 37)");
  await p.is(still + " && changes.length === 2 && changes.at(-1).at(-1).text.includes('revie')"); assert.deepEqual(p.wrong, []);
});
