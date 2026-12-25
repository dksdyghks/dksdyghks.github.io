import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browserDefaults, loadShelf } from './lib-module-harness.mjs';

// 이어 읽기 on the shelf (app-shelf.js), over the places as they are written (app-places.js savePosition) and named (app-marks.js pageLabel)
async function shelf(dir, files = [{ id: 'a', name: '가상헌_선거구 획정.pdf', pages: 42 }, { id: 'b', name: '비교법.pdf', pages: 30 }]) {
  const a = { id: 'a', page: 17, y: .12, zoom: 1.2, x: .61 }, b = { id: 'b', page: 6, y: .4, zoom: 1.5 };
  const S = { index: { files: [] }, state: { files: {} }, lastPair: { a, b }, select: null, cached: new Set(['a']) }, opened = [];
  const { readingLine, readOn, savePosition } = await loadShelf(new URL(dir, import.meta.url), ['app-shelf.js', 'app-marks.js', 'app-places.js'], {
    S, liveFiles: () => files, fileById: (id) => files.find((f) => f.id === id), titleText: (f) => f.name.replace(/^.*_|\.pdf$/g, ''), esc: (x) => x, I: {}, store: { async put() {} }, setTimeout() {}, clearTimeout() {}, pushState() {},
    openFile: async (...args) => { opened.push(args); return S.reader = {}; }, compareFile: async (...args) => opened.push(args) }, { expose: ['readingLine'], swapDeclared: true });
  return { S, files, opened, a, b, readOn, savePosition, line: () => readingLine(), words: () => readingLine().replace(/<\/(small|b)>/g, ' ').replace(/<[^>]*>/g, '') };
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
    t.S.select={}; assert.equal(t.line().match(/ disabled/g).length,2);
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
