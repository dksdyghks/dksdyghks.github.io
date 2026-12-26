// Real room modules, with deferred PDF.js responses and a local clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roomPage, skip } from './lib-room-page.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const { Reader } = await import('./' + dir + '/reader.js');
  const reader = props => Object.assign(Object.create(Reader.prototype), props);

  test(dir + ' releases a cancelled raster without waiting for PDF.js or touching its replacement', async () => {
    for (const slot of ['task', 'dtask', 'ptask', 'coverTask']) {
      const r = reader({}), owner = {}, canvas = {width:3200,height:3200};
      const pending = Promise.withResolvers();
      let count = 0;
      const result = r.waitForRaster(owner,slot,canvas,{promise:pending.promise,cancel(){count++;}});
      const prior = owner[slot];
      prior.cancel();
      assert.equal(canvas.width * canvas.height, 0);
      const next = Promise.withResolvers();
      const active = r.waitForRaster(owner,slot,{},next);
      const job = owner[slot];
      assert.equal(await result, false);
      prior.cancel();
      pending.resolve();
      assert.equal(count, 1);
      assert.equal(owner[slot], job);
      next.resolve();
      assert.equal(await active, true);
      assert.equal(owner[slot], null);
    }
  });

  test(dir + ' suspending a thumbnail frees its slot without duplicating a pending page read', async () => {
    const pending = Promise.withResolvers(), p = {n:88};
    let reads = 0;
    const r = reader({resting:true,pumping:true,doc:{getPage(){reads++;return pending.promise;}}});
    const preview = r.picture(p);
    assert.equal(p.busy,true);
    r.stopBackground();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(p.busy,false);
    assert.equal(r.bgPage,null);
    const retry = r.paintPage(p), page = {};
    pending.resolve(page);
    assert.equal(await retry,page);
    await preview;
    assert.equal(reads,1);
    assert.equal(p.pdfPage,undefined);
  });

  test(dir + ' evicting a distant page frees geometry and pixels but keeps the search index and marks', () => {
    const canvas = {width:300,height:500,remove(){}}, items = {};
    const p = {n:90,items,tc:{},twoC:{items},footData:{},hitList:[],spans:[],canvas,
      el:{classList:{remove(){}},querySelector(){return null;}}};
    const r = reader({N:360,texts:['sample'],allMarks:[{p:90}]});
    r.release(p,1);
    assert.equal(canvas.width*canvas.height,0);
    for (const k of ['items','tc','twoC','footData','hitList','spans','canvas']) assert.equal(p[k],null,k);
    assert.deepEqual(r.texts,['sample']);
    assert.deepEqual(r.allMarks,[{p:90}]);
  });

  test(dir + ' even a throwing cancel releases the backing store', async () => {
    const r = reader({}), page = {}, canvas = {width:1024,height:2048};
    const pending = Promise.withResolvers();
    const done = r.waitForRaster(page,'task',canvas,{
      promise:pending.promise, cancel(){throw Error('cancel failed');}
    });
    assert.throws(()=>page.task.cancel(),/cancel failed/);
    assert.equal(await done,false);
    assert.equal(canvas.width * canvas.height,0);
    pending.reject(new Error('late rejection'));
    assert.equal(page.task,null);
  });

  test(dir + ' a timed out page request cannot replace the retried page or resize its text', async t => {
    const slow = Promise.withResolvers();
    let expire, now = 0;
    globalThis.document = {hidden:false}; t.after(()=>{delete globalThis.document;});
    t.mock.method(performance,'now',()=>now);
    t.mock.method(globalThis,'setTimeout',fn=>{expire=fn;return 1;});
    t.mock.method(globalThis,'clearTimeout',()=>{});
    const page = {n:96,sized:false,cScale:0};
    const edits = [];
    const r = reader({
      scale:1,doc:{getPage:()=>slow.promise},painted(){},
      applySizes(entries){edits.push(...entries);},
      async draw(p){await this.ensureSize(p);}
    });
    const first = r.render(page);
    now = 25000; expire();
    await first;
    assert.equal(page.failed,1);
    assert.equal(page.busy,false);
    const retry = {getViewport:()=>({width:800,height:600})};
    r.doc.getPage=async()=>retry;
    await r.render(page);
    slow.resolve({getViewport:()=>({width:100,height:200})});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(page.pdfPage,retry);
    assert.deepEqual(edits,[[page,800,600]]);
  });

  test(dir + ' limits measurement, shares pending reads and skips a bad page without losing the rest', async () => {
    const reads = [];
    const pages = Array.from({length:360},(_,n)=>({n,sized:n===0}));
    const r = reader({
      pages, N:pages.length,
      doc:{async getPage(n){
        reads.push(n);
        if(n===5) throw Error('missing page');
        return {getViewport:()=>({width:600,height:800})};
      }},
      applySizes(entries){for(const [p] of entries) p.sized=true;}
    });
    await Promise.all([r.sizeAll(r.widthSample()),r.ensureSize(pages[1])]);
    assert.equal(reads.length,19);
    assert.equal(pages[4].sized,false);
    assert.equal(pages[19].sized,true);
    assert.equal(pages[20].sized,false);
    await r.ensureSize(pages[351]);
    assert.equal(pages[351].sized,true);
    assert.equal(reads.at(-1),352);
  });

  test(dir + ' closing while measuring never attaches late page objects', async () => {
    const delayed = Promise.withResolvers(), pages = [{n:0},{n:1}];
    const r = reader({pages,N:2,doc:{getPage:()=>delayed.promise},
      applySizes(){assert.fail('layout after close');}});
    const run = r.sizeAll();
    r.dead = true;
    delayed.resolve({getViewport(){assert.fail('viewport after close');}});
    await run;
    assert.equal(pages[1].pdfPage,undefined);
  });

  test(dir + ' visible text survives while discarded sharp crops free pixels even on a held page', () => {
    const pixels = {width:3000,height:3500,remove(){this.removed=true;}};
    const page = {n:0,canvas:{},tl:{},detail:{el:pixels}};
    const r = reader({pages:[page,{n:1}],scale:1,retFit(){},inView:()=>[1,1],
      keepRange:()=>[0,1],held:()=>new Set([0]),current:()=>({page:1}),pump(){},updateInd(){}});
    const text = page.tl, base = page.canvas;
    r.update();
    assert.equal(page.detail,null);
    assert.equal(pixels.width*pixels.height,0);
    assert.ok(pixels.removed);
    assert.equal(page.tl,text);
    assert.equal(page.canvas,base);
  });

  test(dir + ' tall scans use a bounded preview and release it before JPEG encoding completes', t => {
    let callback, size;
    const raster = {getContext:()=>({drawImage(){}}),toBlob(fn){size=[this.width,this.height];callback=fn;}};
    const previous = Object.getOwnPropertyDescriptor(globalThis,'document');
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>raster}});
    t.after(()=>previous ? Object.defineProperty(globalThis,'document',previous) : delete globalThis.document);
    const r=reader({N:360}), p={n:130};
    r.snapshot(p,{width:600,height:60000});
    assert.deepEqual(size,[21,2080]);
    assert.equal(raster.width*raster.height,0);
    r.dead=true;
    callback({});
    assert.equal(p.snapping,false);
    assert.equal(p.snap,undefined);
    assert.equal(r.previewScale({width:600,height:800}),520/600);
  });
}

for (const width of [390, 1080]) test(`a paper of 360 pages in a browser at ${width} px: far jumps, search, zoom and a second paper beside it keep few pages, and closing lets all of it go`, { skip }, async (t) => {
  const p = await roomPage(t, { width }), rounds = await p.evaluate(`(${readFileSync(new URL('qa-long-reader.js', import.meta.url), 'utf8')})({ rounds: 2, jumps: 8 })`);
  assert.deepEqual([rounds.map((r) => r.afterClose), p.wrong], [[0, 0], []]);
});
