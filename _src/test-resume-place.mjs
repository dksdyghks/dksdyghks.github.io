import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browserDefaults, loadShelf } from './lib-module-harness.mjs';

// 이어 읽기 on the shelf (app-shelf.js), over the places as they are written (app-places.js savePosition) and named (app-marks.js pageLabel)
async function shelf(dir, files = [{ id: 'a', name: '가상헌_선거구 획정.pdf', pages: 42 }, { id: 'b', name: '비교법.pdf', pages: 30 }]) {
  const a = { id: 'a', page: 17, y: .12, zoom: 1.2, x: .61 }, b = { id: 'b', page: 6, y: .4, zoom: 1.5 };
  const S = { index: { files: [] }, state: { files: {} }, lastPair: { a, b }, tabs: [{ id: 'a' }], select: null, cached: new Set(['a']) }, opened = [];
  const { readingLine, readOn, hideResume, addTab, savePosition } = await loadShelf(new URL(dir, import.meta.url), ['app-shelf.js', 'app-marks.js', 'app-places.js'], {
    S, liveFiles: () => files, fileById: (id) => files.find((f) => f.id === id), titleText: (f) => f.name.replace(/^.*_|\.pdf$/g, ''), esc: (x) => x, I: { close: '<svg></svg>', pair: '<svg></svg>' }, render: () => {}, store: { async put() {} }, setTimeout() {}, clearTimeout() {}, pushState() {},
    openFile: async (...args) => { opened.push(args); return S.reader = {}; }, compareFile: async (...args) => opened.push(args) }, { expose: ['readingLine'], swapDeclared: true });
  return { S, files, opened, a, b, readOn, hideResume, addTab, savePosition, line: () => readingLine(), words: () => readingLine().replace(/<\/(small|b)>/g, ' ').replace(/<[^>]*>/g, '') };
}
for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' 이어 읽기 names the paper last read and its page, and one press opens it there; the two last side by side open again both',async()=>{
    const t=await shelf(dir);
    t.savePosition('a',{page:26,y:.93,o:100},42);
    assert.match(t.words(),/^이어 읽기 선거구 획정 127쪽/); assert.match(t.line(),/data-t="readon"[^]*data-t="readpair" aria-label="나란히: 선거구 획정 · 비교법"/); assert.doesNotMatch(t.line(),/ far"/);
    await t.readOn(); await t.readOn(true);
    assert.deepEqual(t.opened,[['a',{page:26,y:.93,resume:true}],['a',{page:17,y:.12,zoom:1.2,x:.61,resume:true}],['b',6,t.b,t.a]]);
    await new Promise((r)=>setTimeout(r,5)); t.savePosition('b',{page:3,y:.5},30); assert.match(t.words(),/비교법 4쪽/,'the one read since'); assert.match(t.line(),/hd-read far"/,'its file is not on this device');
    t.savePosition('b',{page:29,y:.8},30); assert.match(t.words(),/선거구 획정/,'one read through is not read on');
    t.S.select={}; assert.equal(t.line().match(/ disabled/g).length,3);
  });
  test(dir+' 이어 읽기 is hidden while no paper is open; its × hides it for this reading, and the first paper opened again brings it back',async()=>{
    const t=await shelf(dir);
    t.savePosition('a',{page:26,y:.9},42);
    assert.match(t.line(),/data-t="readon"[^]*<button type="button" class="hd-readx" data-t="readoff" aria-label="이어 읽기 숨기기" title="이어 읽기 숨기기"><svg><\/svg><\/button>/);
    t.S.tabs=[]; assert.equal(t.line(),'','every window closed: no pill');
    t.S.tabs=[{id:'a'}]; assert.match(t.line(),/data-t="readon"/,'a paper open: the pill shows');
    t.hideResume(); assert.equal(t.line(),'','× folded it away');
    t.addTab('b'); assert.equal(t.line(),'','still folded while a paper stays open');
    t.S.tabs=[]; assert.equal(t.line(),''); t.addTab('a'); assert.match(t.line(),/data-t="readon"/,'opened again after all were closed: the pill returns');
  });
  test(dir+' 이어 읽기 without a pair on the shelf has no sign of two; with neither left there is no line',async()=>{
    const t=await shelf(dir); t.files.shift(); assert.equal(t.line(),'');
    await t.readOn(); await t.readOn(true); assert.deepEqual(t.opened,[]);
    t.savePosition('b',{page:7,y:.5},30); assert.doesNotMatch(t.line(),/readpair/); assert.match(t.words(),/비교법 8쪽/);
    const only=await shelf(dir); assert.match(only.words(),/선거구 획정 18쪽/,'only the pair is known: its first paper');
  });
  test(dir+' without the internet, or a server that answers, the shelf is told so, and says it; back again, not',async()=>{
    const src=readFileSync(new URL(dir+'/app.js',import.meta.url),'utf8'), net={onLine:true}, said=new Set(), line={hidden:true,classList:{toggle:(k,on)=>on?said.add(k):said.delete(k)}}; let down=false;
    const draw=Function('$','navigator','api',/function renderOffline\(\) \{[^]*?\n\}/.exec(src)[0]+';return renderOffline')(()=>line,net,{serverDown:()=>down}), seen=()=>{ draw(); return [line.hidden,said.has('no-net'),line.textContent.split(' · ')[0]]; };
    assert.deepEqual(seen().slice(0,2),[true,false]); net.onLine=false; assert.deepEqual(seen(),[false,true,'오프라인']);
    net.onLine=true; down=true; assert.deepEqual(seen(),[false,true,'서버에 닿지 않습니다']); down=false; assert.deepEqual(seen().slice(0,2),[true,false]);
  });
}

// A paper not read for ten days opens at its first page, with the place it was left at to go back to (app-reading.js); a page
// named by what was pressed is opened as named.
for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' a paper left for ten days opens at its first page; one read since, or a page asked for, does not',async()=>{
    const day=864e5, files={}, S={state:{files},index:{files:[]},readerId:null,reader:null,tabs:[],cached:new Set(),prefs:{}}, asked=[], noop=()=>{};
    class Reader { constructor(host,o){asked.push(o.at);} async start(){ throw Error('enough'); } destroy(){} }
    const { document } = browserDefaults(); document.body.appendChild=noop;
    const { openFile,rested } = await loadShelf(new URL(dir,import.meta.url),['app-reading.js','app-places.js'],{ S,Reader,document,shared:{},
      fileById:id=>({id,name:id+'.pdf'}),isDoc:()=>false,tabInfo:()=>[],addTab:()=>({page:21,y:.5}),noteScroll:noop,noteGone:noop,toast:noop,passageDesk:noop,shownName:f=>f.name,leaveBeside:noop,closeRail:noop,
      el:()=>({style:{},classList:{remove(){}},remove(){}}),history:{pushState:noop,replaceState:noop},navigator:{onLine:false},store:{get:async k=>k==='files'?new Blob(['x']):null},
      pdfkit:{openBytes:async()=>({numPages:50,destroy:noop})},api:{serverDown:()=>false},setTimeout:()=>0,clearTimeout:noop,window:{addEventListener:noop} },{ expose:['rested'] });
    const open=async(days,at,more)=>{ files.a={page:36,y:.4,at:Date.now()-days*day,...more}; S.readerId=null; asked.length=0; await openFile('a',at); return asked[0]; };
    const left={page:36,y:.4};
    assert.deepEqual(await open(9.9),left,'read nine days ago');
    assert.deepEqual(await open(10.1),{from:left,rest:true});
    assert.deepEqual(await open(10.1,{tab:true}),{from:left,rest:true},'its tab, kept open since');
    assert.equal((await open(1,{tab:true})).page,21);
    assert.deepEqual([(await open(30,{page:12})).page,(await open(30,{page:12})).from,(await open(30,{page:12,resume:true})).from],[12,left,null],'a page asked for');
    assert.deepEqual(await open(30,undefined,{done:true}),{from:null,rest:true}); assert.deepEqual(await open(30,undefined,{page:0}),{from:null,rest:true});
    delete files.a; assert.equal(rested('a'),false,'never opened');
  });
}

test('pages turned on while the next paper is on its way are kept, in the place and in the tab; the next one stays the tab last used, a paper no hand moved keeps its place, and one read on on another device opens there though that is heard only now',async()=>{
  const day=Date.now()-864e5, S={state:{files:{a:{page:2,y:.1,at:day},b:{page:6,y:.1,at:day}}},index:{files:[]},readerId:null,reader:null,tabs:[],cached:new Set(),prefs:{}}, noop=()=>{}; let ready;
  class Reader { constructor(host,o){this.o=o;this.N=50;this.movedAt=0;this.at={page:o.at.page||0,y:0};} start(){return ready;} place(){return this.gone?{page:0,y:0}:this.at;} localPlace(){return this.place();} focusPages(){} findState(){return null;} destroy(){this.gone=true;} still(){} setTabs(){} scrollToPage(page,y){this.at={page,y};} }
  Reader.prototype.leave=noop;
  const { document } = browserDefaults(); document.body.appendChild=noop;
  const { openFile, closeTab, mergeState, savePosition } = await loadShelf(new URL('site/shelf',import.meta.url),['app-reading.js','app-shelf.js','app-places.js'],{ S,Reader,document,shared:{},
    fileById:id=>({id,name:id+'.pdf'}),isDoc:()=>false,noteScroll:noop,noteGone:noop,toast:noop,passageDesk:noop,shownName:f=>f.name,leaveBeside:noop,closeRail:noop,paintSteps:noop,hasDrafts:()=>false,labnext:noop,
    el:()=>({style:{},classList:{add(){},remove(){}},remove(){}}),history:{pushState:noop,replaceState:noop},navigator:{onLine:false},store:{get:async k=>k==='files'?new Blob(['x']):null,put:async()=>{}},
    pdfkit:{openBytes:async()=>({numPages:50,destroy:noop})},api:{serverDown:()=>false},whenReaderIdle:(rd,fn)=>fn(),setTimeout:()=>0,clearTimeout:noop,window:{addEventListener:noop} },{ swapDeclared:true });
  const a=await openFile('a',{tab:true}); a.at={page:3,y:.2}; a.movedAt=Date.now();
  let drawn; ready=new Promise(ok=>{drawn=ok;}); const next=openFile('b',{tab:true,replace:true});
  await new Promise(ok=>setTimeout(ok,20)); a.at={page:14,y:.6}; a.movedAt=Date.now();   // (still on the screen)
  drawn(); const b=await next, tab=id=>S.tabs.find(t=>t.id===id);
  assert.deepEqual([S.readerId,S.state.files.a.page,tab('a').page,tab('a').y],['b',14,14,.6]); assert.ok(tab('b').at>tab('a').at);
  assert.equal((await openFile('a',{tab:true,replace:true})).o.at.page,14); assert.deepEqual(S.state.files.b,{page:6,y:.1,at:day}); assert.ok(b.gone);
  // its tab or 이어 읽기 pressed, and read on on another device since: that place comes while the paper is on its way
  let left=0; Reader.prototype.leave=()=>left++;
  for(const [at,page,ms] of [[{tab:true},20,0],[{tab:true},21,20],[{page:6,y:.1,resume:true},22,0],[{page:6,y:.1,resume:true},23,20],[{},24,0]]){   // ({}: opened there at once, with no way back to offer)
    if(S.readerId==='b')await openFile('a',{tab:true}); ready=new Promise(ok=>{drawn=ok;}); const again=openFile('b',{...at,replace:true}); if(ms)await new Promise(ok=>setTimeout(ok,ms));
    mergeState({files:{b:{page,y:.3,at:Date.now()+page*1000,done:false}}}); drawn(); const rd=await again; assert.deepEqual([rd.at.page,S.state.files.b.page,left],[page,page,at.page==null&&!at.tab?0:1]); left=0;
  }
  // its tab closed while it is on its way: not put back among the tabs
  await openFile('a',{tab:true}); ready=new Promise(ok=>{drawn=ok;}); const last=openFile('b',{tab:true,replace:true}); await new Promise(ok=>setTimeout(ok,20)); closeTab('b'); drawn(); await last;
  assert.deepEqual([S.readerId,S.tabs.map(t=>t.id)],['b',['a']]);
  // the two side by side changed about, the right one still rolling: its own last place is no other device's
  await openFile('a',{tab:true}); S.reader.endCompare=()=>savePosition('b',{page:31,y:.2},50,true,Date.now()+99e3);
  assert.equal((await openFile('b',{page:30,y:.2,resume:true,replace:true})).at.page,30); assert.deepEqual([S.state.files.b.page,left],[31,0]);
});

test('나란히 with two papers open puts the other beside at once; with three, or one beside already, the list opens',async()=>{
  const S={state:{files:{}},index:{files:[]},readerId:null,reader:null,tabs:[{id:'a'},{id:'b'}],cached:new Set(),prefs:{}}, did=[], noop=()=>{}; let tool;
  class Reader { constructor(host,o){tool=o;this.o=o;Reader.last=this;} async start(){ throw Error('enough'); } destroy(){} }
  const { document } = browserDefaults(); document.body.appendChild=noop;
  const { openFile } = await loadShelf(new URL('site/shelf',import.meta.url),['app-reading.js'],{ S,Reader,document,shared:{},
    fileById:id=>({id,name:id+'.pdf'}),isDoc:()=>false,tabInfo:()=>[],addTab:()=>({}),noteScroll:noop,noteGone:noop,toast:noop,passageDesk:noop,shownName:f=>f.name,leaveBeside:noop,closeRail:noop,rested:()=>false,
    tabsPanel:()=>did.push('list'),el:()=>({style:{},classList:{remove(){}},remove(){}}),history:{pushState:noop,replaceState:noop},navigator:{onLine:false},store:{get:async k=>k==='files'?new Blob(['x']):null},
    pdfkit:{openBytes:async()=>({numPages:50,destroy:noop})},api:{serverDown:()=>false},setTimeout:()=>0,clearTimeout:noop,window:{addEventListener:noop} },{ wrap:{compareFile:()=>id=>did.push(id)} });
  await openFile('a',{});
  const press=(at)=>{did.length=0;tool.onTabList(at);return did[0];}, button={};
  assert.equal(press(button),'b'); assert.equal(press(),'list','a phone\'s count of open papers');
  Reader.last.endCompare=noop; assert.equal(press(button),'list'); Reader.last.endCompare=null;
  S.tabs.push({id:'c'}); assert.equal(press(button),'list');
});
