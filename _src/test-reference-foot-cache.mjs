// A slow comparison pane must neither extract a page four times nor let an old tap open a note.
// Real reader methods, controlled PDF text promises; this is not an iPad hardware test.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

function fixture(room) {
  const src = readFileSync(new URL(room+'/reader.js', import.meta.url), 'utf8');
  const start = src.indexOf('export class Reader {');
  assert.ok(start >= 0);
  const cls = src.slice(start+'export '.length, src.indexOf('\n}',start)+2);
  let loads = [], opened = [];
  const pageItems = (doc,n,pdfPage) => new Promise((resolve,reject)=>loads.push({ doc,n,pdfPage,resolve,reject }));
  const document = { hidden:false };
  const Reader = Function('pageItems','document','return '+cls)(pageItems, document);
  const p = { n:0 }, r = Object.assign(Object.create(Reader.prototype),{
    doc:{}, pages:[p], scroller:{scrollTop:0,scrollLeft:0}, scale:1,
    footTap(...a){ opened.push(a); }
  });
  const data = { page:{items:[]}, textContent:{items:[]}, pdfPage:{getAnnotations(){}} };
  const tap=n=>r.referenceFoot(p,n,n,100,100,'touch');
  return { p,r,loads,opened,document,data,tap };
}

for (const room of ['site/shelf','../1502','../0608']) {
  test(room+' shares a slow page read and opens only the latest tap',async()=>{
    const f=fixture(room), {p,tap,loads,opened,data}=f;
    const taps=[0,1,2,3].map(tap);
    assert.equal(loads.length,1);
    loads[0].resolve(data); await Promise.all(taps);
    assert.deepEqual(opened,[[p,3,3,100,100,'touch']]);
    // The page proxy is required for PDF annotations; textContent for cropping / text layers.
    assert.equal(p.pdfPage,data.pdfPage);
    assert.equal(p.items,data.page);
    assert.equal(p.tc,data.textContent);
    assert.equal(p.footItems,null);
    await tap(4); assert.equal(loads.length,1);
    assert.equal(opened.length,2);
  });
  test(room+' preserves handles populated by a render during the read',async()=>{
    const {p,tap,loads,opened,data}=fixture(room);
    const pending=tap(0);
    const existing={}; p.pdfPage=existing; p.items={}; p.tc={};
    const items=p.items, tc=p.tc;
    loads[0].resolve(data); await pending;
    assert.equal(p.pdfPage,existing); assert.equal(p.items,items); assert.equal(p.tc,tc);
    assert.equal(opened.length,1); assert.equal(p.footItems,null);
  });
  test(room+' clears rejected requests so the next tap retries once',async()=>{
    const {p,tap,loads,opened,data}=fixture(room);
    const a=tap(0), b=tap(1); assert.equal(loads.length,1);
    loads[0].reject(new Error('text unavailable')); await Promise.all([a,b]);
    assert.equal(p.footItems,null); assert.equal(p.items,undefined); assert.equal(opened.length,0);
    const c=tap(2); assert.equal(loads.length,2); loads[1].resolve(data); await c;
    assert.equal(opened.length,1); assert.equal(p.pdfPage,data.pdfPage);
  });
  test(room+' prevents late page results after pan, zoom, pinch, hide, cancel, replacement, destroy',async()=>{
    const invalidations = [
      ({r})=>r.scroller.scrollTop++,
      ({r})=>r.scroller.scrollLeft++,
      ({r})=>r.scale++,
      ({r})=>r.two={},
      ({document})=>document.hidden=true,
      ({r})=>r.cancelFoot(),
      ({r})=>r.pages[0]={n:0},
      ({r})=>r.dead=true,
    ];
    for(const invalidate of invalidations) {
      const f=fixture(room), {p,tap,loads,opened,data}=f, a=tap(0), b=tap(1);
      assert.equal(loads.length,1);
      invalidate(f); loads[0].resolve(data); await Promise.all([a,b]);
      assert.equal(opened.length,0); assert.equal(p.footItems,null);
      assert.equal(p.items,undefined); assert.equal(p.pdfPage,undefined);
    }
  });
}
