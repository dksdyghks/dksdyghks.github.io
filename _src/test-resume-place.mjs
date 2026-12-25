import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browserDefaults, loadShelf } from './lib-module-harness.mjs';

// Exercise the normal, one-paper position writer and the independent pair snapshot, as shipped: readingWidget
// (app-shelf.js), pageLabel (app-marks.js) and savePosition (app-places.js).
async function shelf(dir) {
  function el(tag, cls, html) {
    return { tag, cls, html, children: [], isConnected: true,
      get childElementCount() { return this.children.length; },
      append(...items) { this.children.push(...items); },
      prepend(...items) { this.children.unshift(...items); },
      replaceChildren(...items) { this.children = items; } };
  }
  const a = {id:'a',page:17,y:.12,zoom:1.2}, b = {id:'b',page:6,y:.4,zoom:1.5};
  const S = {index:{files:[]},state:{files:{}},lastPair:{a,b}};
  const opened = [], files = [{id:'a',name:'선거구 획정',pages:42},{id:'b',name:'비교법',pages:30}];
  const env = { S, el, render(){}, $:()=>({}), liveFiles:()=>files, stem:s=>s,
    store:{async put(){}}, setTimeout(){}, clearTimeout(){}, pushState(){},
    openFile:async(...args)=>{ opened.push(args); return S.reader={}; },
    compareFile:async(...args)=>opened.push(args) };
  const { readingWidget,openResume,savePosition } = await loadShelf(new URL(dir, import.meta.url), ['app-shelf.js','app-marks.js','app-places.js'], env,
    { expose: ['readingWidget'], swapDeclared: true });
  openResume();
  function show(id, page, y) {
    savePosition(id, {page,y,o:100}, files.find(f=>f.id===id).pages);
    const links = el('div'); readingWidget(links, true);
    return links.children;
  }
  return { show, opened, files };
}

for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' keeps a later solo reading place alongside the original comparison',async()=>{
    const { show, opened } = await shelf(dir);
    const [recent,pair] = show('a',26,.93);
    assert.equal(recent.children[0].textContent,'최근 논문 · 127쪽 (PDF 27쪽)');
    await recent.onclick();
    await pair.children[2].onclick();
    assert.deepEqual(opened, [['a',{page:26,y:.93,resume:true}],['a',{page:17,y:.12,zoom:1.2,resume:true}],['b',6,{id:'b',page:6,y:.4,zoom:1.5},{id:'a',page:17,y:.12,zoom:1.2}]]);
  });
  test(dir+' distinguishes a later line on the same reference page without duplicating tiny fit changes',async()=>{
    const { show, opened, files } = await shelf(dir);
    assert.equal(show('b',6,.401).length,1);
    const [recent,pair] = show('b',6,.85);
    await recent.onclick();
    await pair.children[1].onclick();
    assert.deepEqual(opened, [['b',{page:6,y:.85,resume:true}],['b',{page:6,y:.4,zoom:1.5,resume:true}]]);
    assert.equal(show('b',29,.8).length,1);
    files.shift();
    assert.equal(show('b',7,.5).length,1);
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
