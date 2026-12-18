import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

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
  const S = {state:{files:{}},lastPair:{a,b}};
  const opened = [], files = [{id:'a',name:'선거구 획정',pages:42},{id:'b',name:'비교법',pages:30}];
  const env = { S, el, liveFiles:()=>files, stem:s=>s, allMarks:async()=>new Map(),
    store:{async put(){}}, setTimeout(){}, clearTimeout(){}, pushState(){},
    openFile:async(...args)=>{ opened.push(args); return S.reader={}; },
    compareFile:async(...args)=>opened.push(args) };
  const { readingWidget,savePosition } = await loadShelf(new URL(dir, import.meta.url), ['app-shelf.js','app-marks.js','app-places.js'], env,
    { expose: ['readingWidget'], swapDeclared: true });
  function show(id, page, y) {
    savePosition(id, {page,y,o:100}, files.find(f=>f.id===id).pages);
    const container = el('details'); container.open = true;
    readingWidget(container, true);
    return container.children[1].children;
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
    assert.deepEqual(opened, [['a'],['a',{page:17,y:.12,zoom:1.2,resume:true}],['b',6,{id:'b',page:6,y:.4,zoom:1.5},{id:'a',page:17,y:.12,zoom:1.2}]]);
  });
  test(dir+' distinguishes a later line on the same reference page without duplicating tiny fit changes',async()=>{
    const { show, opened, files } = await shelf(dir);
    assert.equal(show('b',6,.401).length,1);
    const [recent,pair] = show('b',6,.85);
    await recent.onclick();
    await pair.children[1].onclick();
    assert.deepEqual(opened, [['b'],['b',{page:6,y:.4,zoom:1.5,resume:true}]]);
    assert.equal(show('b',29,.8).length,1);
    files.shift();
    assert.equal(show('b',7,.5).length,1);
  });
}
