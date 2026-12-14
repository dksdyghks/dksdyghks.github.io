// node --test _src/test-reader.mjs
// Run real reader event handlers against virtual time and a one-line PDF fixture.
// This checks event ordering, not iOS hardware, rendering performance or PDF.js.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

function source(path) {
  const js = readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\.js\?v=[a-z0-9]+/g, '.js');
  const start = js.indexOf('export class Reader {');
  assert.ok(start >= 0);
  return js.slice(start + 'export '.length, js.indexOf('\n}', start) + 2);
}
const reader = source('site/shelf/reader.js');
for (const room of ['1502','0608']) {
  test(room + ' ships the current reader class', () => assert.ok(source('../' + room + '/reader.js') === reader));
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

function fixture() {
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
    document, window, navigator:{}, el:target, NEAR:1, Date:{now:()=>now}, performance:{now:()=>now},
    ResizeObserver:class { observe() {} disconnect() {} }, setTimeout:delay, clearTimeout:cancel,
    requestAnimationFrame:fn=>delay(fn,16), cancelAnimationFrame:cancel
  };
  const Reader = Function(...Object.keys(env), 'let stuck=0; return ' + reader)(...Object.values(env));
  const overlay = target(), page = target();
  page.querySelector = () => overlay;
  s.contains = el => el === s || el === span;
  s.setPointerCapture = id => captures.add(id);
  s.hasPointerCapture = id => captures.has(id);
  s.releasePointerCapture = id => captures.delete(id);
  const point = offset => ({node:span,offset});
  const r = Object.assign(Object.create(Reader.prototype), {
    scroller:s, pages:[{el:page,ch:100,n:0}], lastMark:'hl', lp:{el:target(),on:false},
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

test('Pencil commits the lift even before the first move or the next frame', () => {
  const {pointer,advance,saved,idle} = fixture();
  pointer('down',5); pointer('up',50);
  pointer('down',5); pointer('move',20); pointer('move',30); pointer('move',52); pointer('up',65);
  pointer('down',5); pointer('move',20); pointer('move',74); pointer('up',74);
  pointer('down',5); pointer('up',5);
  advance(800); idle(); assert.deepEqual(saved,[50,65,74]);
});

test('lost capture flushes queued endpoint once, unrelated palm does not interrupt', () => {
  const {r,s,pointer,advance,saved,idle,captures} = fixture();
  pointer('down',5); pointer('move',20); pointer('move',35);
  pointer('down',11,'touch',2); pointer('cancel',11,'touch',2);
  assert.equal(r.drag.pid,1);
  captures.clear(); s.emit('lostpointercapture',{pointerId:1});
  advance(1); pointer('up',35); advance(500); idle(); assert.deepEqual(saved,[35]);
});

test('a lift outside the scroller still ends a drag when capture failed', () => {
  const {s,pointer,advance,saved,idle} = fixture();
  s.setPointerCapture = () => { throw Error('capture unavailable'); };
  pointer('down',5); pointer('move',20); pointer('up',48,'pen',1,target());
  advance(500); idle(); assert.deepEqual(saved,[48]);
});

test('finger lift during the loupe delay cannot start a ghost selection', () => {
  const {r,document,pointer,advance,idle} = fixture();
  pointer('down',20,'touch'); advance(365); assert.ok(r.lp.on);
  document.emit('touchend',{touches:[]}); advance(800); idle(); assert.ok(!r.sel);
});

test('handle identity survives movement and touchend on a detached target ends the loupe', () => {
  const {r,s,span,pointer,advance,idle} = fixture();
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

test('mouse, finger and handle commit their final selection boundary', () => {
  for (const kind of ['mouse','touch']) {
    const {r,pointer,advance,idle} = fixture();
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
  test(event + ' cancels without ink, hides loupe and allows the next stroke', () => {
    for (const kind of ['pen','touch']) {
      const {r,pointer,document,window,advance,idle,saved} = fixture();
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

test('discarded inner rectangles and page clipping preserve separate rows', () => {
  const {r} = fixture();
  const box = (left,top,right,bottom) => ({left,top,right,bottom,width:right-left,height:bottom-top});
  assert.deepEqual(r.rectsFor(null,r.pages[0],[box(4,22,10,26),box(-1,20,32,31),box(12,49,110,67)]),
    [[0,.2,.32,.11],[.12,.49,.88,.18]]);
});

test('touch-only lift preserves queued stroke before another contact and ignores hover', () => {
  const {pointer,document,advance,idle,saved} = fixture();
  pointer('down',8); pointer('move',24); pointer('move',39);
  document.emit('touchend',{touches:[]});
  pointer('move',99);
  pointer('down',12); pointer('move',44);
  advance(420); pointer('up',67); idle();
  assert.deepEqual(saved,[39,67]);
});

test('deferred release cannot repaint a loupe or lose a real lift sample', () => {
  const {r,pointer,document,advance,idle} = fixture();
  pointer('down',10,'touch'); advance(470);
  pointer('move',22,'touch'); pointer('move',38,'touch');
  document.emit('touchend',{touches:[]});
  advance(17); assert.ok(!r.lp.on);
  pointer('up',46,'touch'); advance(600); idle();
  assert.equal(r.sel.b.offset,46);
});

test('touch-only release completes with no subsequent pointer event', () => {
  const {pointer,document,advance,idle,saved} = fixture();
  pointer('down',5); pointer('move',15); pointer('move',27);
  document.emit('touchend',{touches:[]});
  advance(500); idle(); assert.deepEqual(saved,[27]);
});

function reviewed(ask, law='공직선거법') {
  const create = () => Object.assign(target(), {
    setAttribute(){}, replaceChildren(...children){this.children=children;}, append(){}
  });
  const env = {
    el:create, artLabel:({art})=>'제'+art+'조', casesMod:{byLawAll:ask,byHolding:ask},
    esc:s=>String(s).replace(/</g,'&lt;'), unreached:()=>'', navigator:{onLine:true},
    requestAnimationFrame:fn=>fn()
  };
  const Reader = Function(...Object.keys(env),'return '+reader)(...Object.values(env));
  const p=create(), f=create(), body=create(), opened=[];
  f.querySelector=()=>p;body.querySelector=()=>f;
  const r=Object.assign(Object.create(Reader.prototype),{noteView:{},notePlace(){},o:{onHolding:(...args)=>opened.push(args)}});
  const wire=()=>r.wireReviewed(body,law,37,2);
  wire();
  const [rows,status,more]=p.children;
  return {r,body,opened,rows,status,more,wire,open(){f.open=true;f.emit('toggle');}};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('decisions are lazy, paged once and restored on back',async()=>{
  const pages=[];
  const v=reviewed(async(l,a,p,n)=>{pages.push(n);return {total:2,rows:[{no:String(n)+'헌바1'}]};});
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
  const v=reviewed(async(l,a,p,n)=>{if(++calls===2)throw Error();return {total:2,rows:[{no:'n'+n}]};});
  v.open(); await tick();v.more.emit('click');await tick();
  assert.match(v.rows.innerHTML,/n1/);assert.equal(v.more.textContent,'다시 시도');
  v.more.emit('click');await tick();assert.match(v.rows.innerHTML,/n1.*n2/);
});
test('digest opens the exact heading for the cited paragraph',async()=>{
  const v=reviewed(async(ref,n)=>({total:1,rows:[{seq:'45',title:'<판례>',q:ref}]}),'헌법');
  v.open();await tick();assert.match(v.rows.innerHTML,/&lt;판례/);
  v.rows.emit('click',{target:{closest:()=>({dataset:{digest:'0'}})}});
  assert.deepEqual(v.opened,[['45','<판례>','헌법 제37조 제2항']]);
});
test('a late API result cannot open an old note over the current one', async()=>{
  const v=reviewed(async()=>({total:1,rows:[{no:'old'}]}));
  v.open(); v.r.noteView={}; await tick(); assert.ok(!v.rows.innerHTML);
});
test('prefetch only distinct case references, not surrounding text or active gestures',async()=>{
  const {r}=fixture(),asked=[];
  r.pages[0].cases=[{kind:'court',ref:'대법원 1',ctx:'secret'},{kind:'court',ref:'대법원 1'},
    {kind:'art',law:'test'},{kind:'case',no:'A'},{kind:'case',no:'B'},{kind:'case',no:'C'}];
  r.current=()=>({page:0});r.o={decision:(...a)=>asked.push(a),courtCase:(...a)=>asked.push(a)};
  r.drag={};r.warmCases();await tick();assert.deepEqual(asked,[]);
  r.drag=null;r.warmCases();r.warmCases();await tick();
  assert.deepEqual(asked,[['대법원 1'],['A'],['B']]);
});

test('Pencil ends with a palm still down and no last pointerup',()=>{
  const {r,pointer,document,advance,idle,saved}=fixture();
  pointer('down',7);pointer('move',19);pointer('move',39);
  document.emit('touchend',{touches:[{touchType:'stylus'}],changedTouches:[{touchType:'direct'}]});
  assert.ok(r.drag);
  document.emit('touchend',{touches:[{touchType:'direct'}],changedTouches:[{touchType:'stylus'}]});
  advance(100);idle();assert.deepEqual(saved,[39]);
});

test('single-page selections do not traverse the whole document',()=>{
  const {r}=fixture();
  const pages=Array.from({length:900},(_,n)=>({n,tl:{}}));
  r.pages=pages;
  let queried=[];
  const node={nodeType:3,parentElement:{closest:()=>({dataset:{n:'321'}})}};
  r.rangeParts({startContainer:node,endContainer:node,intersectsNode:tl=>{queried.push(tl);return false;}});
  assert.equal(queried.length,1);assert.equal(queried[0],pages[321].tl);
});
