// Local synthetic reader. Advance the grace period without depending on machine speed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readerWith } from './lib-module-harness.mjs';
for (const dir of ['site/shelf','../1502','../0608']) {
  const tick=()=>new Promise(r=>setImmediate(r));
  async function setup() {
    const timers=new Map(),events=[];
    const Reader=await readerWith(new URL(dir,import.meta.url),{   // (the shipped Reader, reader.js)
      setTimeout:(fn,delay)=>{timers.set(fn,delay);return fn},clearTimeout:key=>timers.delete(key)});
    let finish;
    const waiting=new Promise(resolve=>{finish=resolve});
    const p={n:1,cScale:0,canvas:{saved:true},tl:{saved:true}}, visible={n:2,cScale:0};
    const r=Object.assign(Object.create(Reader.prototype),{
      scale:1,range:[1,1],inView(){return this.range},restSoon(){},
      nextToRender(){return !p.busy&&!events.length?p:visible.cScale?null:visible},
      async draw(page) {
        events.push(page.n);
        if(page===p) {
          p.renderScale=1; p.task={cancel(){events.push('cancel')}};
          await waiting;
        } else visible.cScale=1;
      }
    });
    const go=()=>{for(const [fn,t] of timers)if(t<1000){timers.delete(fn);fn()}};
    return {r,p,visible,events,finish,go,timers};
  }
  test(dir+' a retained slow neighbour yields to the screen without erasing selected text',async()=>{
    const {r,p,events,finish,go,timers}=await setup();
    const end=r.pump();
    r.range=[2,2]; await r.pump(); await r.pump();
    assert.deepEqual(events,[1]);
    go(); await tick();
    const order=events.slice();
    finish();await end;
    assert.deepEqual(order,[1,'cancel',2]);
    assert.equal(p.paintGeneration,1);
    assert.ok(p.canvas.saved && p.tl.saved);
    assert.ok(!p.busy && !p.failed);
    assert.equal(timers.size,0);
  });
  test(dir+' while a paper opens, the words over a page are laid once every page on the screen has its picture',async()=>{
    const {r,p,timers}=await setup(),laid=[],second={h:9,ch:9,top:0};
    Object.assign(r,{pages:[Object.assign(p,{h:9,ch:9,top:0,cScale:1}),second],inView:()=>[0,1],scroller:{scrollTop:0,clientHeight:99},textLayer:async q=>{laid.push(q.n)}});
    p.tl=null;const shown=r.firstPaint();
    r.textLayerSoon(p,1);const again=()=>{for(const [fn,t] of [...timers])if(t<100){timers.delete(fn);fn()}};
    again();assert.deepEqual(laid,[]);
    second.canvas={};r.painted();assert.equal(await shown,true);
    again();assert.deepEqual(laid,[1]);
  });
  test(dir+' do not interrupt a quick paint, an active gesture, a return pan or prefetch alone',async()=>{
    for (const mode of ['fast','press','two','drag','return','ready','dead']) {
      const {r,p,visible,events,finish,go,timers}=await setup();
      const end=r.pump();r.range=[2,2];await r.pump();
      if(mode==='fast'){finish();await end}
      else if(mode==='return') r.range=[1,2];
      else if(mode==='ready')visible.cScale=1;
      else r[mode]=true;
      go();finish();await end;
      assert.ok(!events.includes('cancel'),mode);
      assert.equal(p.paintGeneration,undefined);
      assert.equal(timers.size,0);
    }
  });
  test(dir+' a pending page is shared and a rejected read is retryable',async()=>{
    const {r,p}=await setup();
    let attempts=0;
    r.doc={getPage(n){attempts++;assert.equal(n,2);return attempts===1?Promise.reject(new Error('offline')):Promise.resolve(n)}};
    const a=r.paintPage(p),b=r.paintPage(p);
    assert.equal(a,b);
    await assert.rejects(a,/offline/);
    assert.equal(await r.paintPage(p),2);
    assert.equal(attempts,2);
  });
}
