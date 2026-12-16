// Local synthetic reader. Advance the grace period without depending on machine speed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for (const dir of ['site/shelf','../1502','../0608']) {
  const text=readFileSync(new URL(dir+'/reader.js',import.meta.url),'utf8');
  const i=text.indexOf('export class Reader {');
  const source=text.slice(i+7,text.indexOf('\n}',i)+2);
  const tick=()=>new Promise(r=>setImmediate(r));
  function setup() {
    const timers=new Map(),events=[];
    const Reader=Function('setTimeout','clearTimeout','return '+source)(
      (fn,delay)=>{timers.set(fn,delay);return fn},key=>timers.delete(key));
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
    const {r,p,events,finish,go,timers}=setup();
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
  test(dir+' do not interrupt a quick paint, an active gesture, a return pan or prefetch alone',async()=>{
    for (const mode of ['fast','press','two','drag','return','ready','dead']) {
      const {r,p,visible,events,finish,go,timers}=setup();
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
    const {r,p}=setup();
    let attempts=0;
    r.doc={getPage(n){attempts++;assert.equal(n,2);return attempts===1?Promise.reject(new Error('offline')):Promise.resolve(n)}};
    const a=r.paintPage(p),b=r.paintPage(p);
    assert.equal(a,b);
    await assert.rejects(a,/offline/);
    assert.equal(await r.paintPage(p),2);
    assert.equal(attempts,2);
  });
}
