import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f,import.meta.url),'utf8');
for(const room of ['1502','0608']) {
  const root='https://local.test/'+room+'/';
  const html=read(room+'/index.html'), peer=read((room==='1502'?'0608':'1502')+'/index.html');
  const ver=html.match(/data-reader-v="(\w+)"/)[1];
  const prefix=room==='1502'?'shelf-app-':'shelf0608-app-';
  const page=(s=html,status=200)=>new Response(s,{status,headers:{'Content-Type':'text/html'}});
  const previous=root+'part.js?v=a12233bbcc';
  function simulate(fetch,client=true) {
    const listeners={}, delays=[], calls=[];
    const self={location:new URL(root+'sw.js?v='+ver),navigator:{onLine:true},
      addEventListener(t,fn){ listeners[t]=fn; },
      clients:{async claim(){},async matchAll(){return [{url:client?root+'#papers':'https://local.test/log/'}];}}};
    const slots=new Map([
      ['other-app-older',new Map()],
      [prefix+'older',new Map([[root,page()]])],
      [prefix+'old',new Map([[root,page()],[previous,new Response('module')],[root+'research.json',new Response('old')]])],
      [prefix+'partial',new Map()],
      [prefix+ver,new Map([[root,page()]])],
    ]);
    const caches={
      async match(k,{cacheName}){return slots.get(cacheName)?.get(k)?.clone();},
      async keys(){return [...slots.keys()]},async has(n){return slots.has(n);},async delete(n){return slots.delete(n);},
      async open(n){return {match:async k=>slots.get(n)?.get(k)?.clone()}}
    };
    const clock=(fn,ms)=>{delays.push(ms);setTimeout(fn,ms<2000?15:60);};
    Function('self','fetch','caches','setTimeout','clearTimeout',read(room+'/sw.js'))(
      self,async req=>{calls.push(req.url||req);return fetch(req);},caches,clock,()=>{});
    return {slots,delays,calls,
      open(url=root,cache='default',mode='navigate'){
        let reply;
        listeners.fetch({request:{url,method:'GET',cache,mode},respondWith(p){reply=p;}});
        return reply;
      },
      activate(){let p;listeners.activate({waitUntil(w){p=w;}});return p;},
      install(){let p;listeners.install({waitUntil(w){p=w;}});return p;}
    };
  }
  for (const [label,bad] of [['maintenance',()=>page('<html>temporary outage</html>')],
    ['partial status',()=>page(html,206)],['mixed entry',()=>page(html.replaceAll('app.js?v=','app.js?v=wrong'))],['cut off',()=>page(html.slice(0,-10))],['wrong room',()=>page(peer)]]) {
    test(room+' recovers a real launch page from '+label,async()=>{
      const sw=simulate(bad);
      for(const path of ['','index.html?bookmark=1']) {
        const r=await sw.open(root+path);
        assert.equal(r.status,200);
        assert.equal((await r.text())===html,true);
      }
      assert.equal(sw.calls.length,2);
      await assert.rejects(sw.install());
    });
  }
  test(room+' accepts a complete new page and leaves data, refresh and non-root navigation alone',async()=>{
    const next=html.replaceAll(ver,'aabb1122');
    const sw=simulate(()=>page(next));
    assert.equal(await (await sw.open()).text(),next);
    const maintenance=simulate(()=>page('other'));
    assert.equal(await (await maintenance.open(root+'other')).text(),'other');
    assert.equal(await (await maintenance.open(root+'research.json','default','cors')).text(),'other');
    assert.equal(maintenance.open(root,'reload','cors'),undefined);
  });
  for(const [label,stall] of [['no headers',()=>new Promise(()=>{})],['no body',()=>({status:200,ok:true,clone(){return this;},text:()=>new Promise(()=>{})})]]) {
    test(room+' bounded fallback on '+label,async()=>{
      const sw=simulate(stall);
      const result=await sw.open();
      assert.ok(sw.delays.includes(1250));
      assert.equal((await result.text())===html,true);
      assert.equal(sw.calls.length,1);
    });
  }
  test(room+' a slow response still works with an evicted local copy or explicit reload',async()=>{
    for(const mode of ['default','reload']){
      const next=html.replaceAll(ver,'888888');
      const sw=simulate(()=>new Promise(resolve=>setTimeout(()=>resolve(page(next)),30)));
      if(mode==='default')sw.slots.clear();
      assert.equal((await (await sw.open(root,mode)).text())===next,true);
    }
  });
  test(room+' keeps only the last complete build for open tabs and serves exact old module URLs before network',async()=>{
    const sw=simulate(()=>{throw Error('offline');});
    await sw.activate();
    assert.deepEqual([...sw.slots.keys()],['other-app-older',prefix+'old',prefix+ver]);
    assert.equal(await (await sw.open(previous,'default','cors')).text(),'module');
    assert.equal(sw.calls.length,0);
    assert.equal((await sw.open(previous+'1','default','cors')).ok,false);
    assert.equal((await sw.open(root+'research.json','default','cors')).ok,false);
    const closed=simulate(()=>page(),false);
    await closed.activate();
    assert.deepEqual([...closed.slots.keys()],['other-app-older',prefix+ver]);
  });
}
