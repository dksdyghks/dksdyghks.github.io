// Reproduce a modules-only release on a slow connection with two complete
// launch documents, one legacy cache, and an interrupted install. No server.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {test} from 'node:test';

const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex').slice(0,10);
const delay=ms=>new Promise(r=>setTimeout(r,ms));

for(const room of ['1502','0608']){
  const root='https://reader.test/'+room+'/';
  const current=read(room+'/index.html').toString();
  const version=current.match(/data-reader-v="(\w+)"/)[1];
  const token=current.match(/&modules=([a-f0-9]{10})'/)[1];
  const shared=current.match(/data-shared-v="(\w+)"/)[1];
  const imports=html=>Object.values(JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports).map(x=>new URL(x,root).href);
  const target=imports(current).find(u=>u.includes('/laws.js?v='));
  const newLaw=read(room+'/laws.js'),oldLaw=Buffer.from('export const syntheticLaw = "previous release";\n');
  const oldHash=hash(oldLaw), priorToken=token==='a012345678'?'b012345678':'a012345678';
  const prior=current.replaceAll(target.split('v=')[1],oldHash).replaceAll(token,priorToken);
  const previousTarget=imports(prior).find(u=>u.includes('/laws.js?v='));
  const legacyAlias=root+'laws.js?v='+shared;
  const prefix=room==='0608'?'shelf0608-app-':'shelf-app-';
  const peer=(room==='0608'?'shelf-app-':'shelf0608-app-')+'sentinel';
  const init=()=>new Map([[peer,new Map([['sentinel',new Response('peer')]])]]);
  const script=read(room+'/sw.js').toString();

  function worker(stores,old,{interrupted=false,stale=false,wrongPage=false}={}){
    const handlers={},requests=[];
    const currentPage=old?prior:current;
    const mapped=imports(currentPage);
    // Old generations used the reader version as their entire cache name.
    const url=root+'sw.js?v='+version+(old?'':'&modules='+token);
    const self={location:new URL(url),navigator:{connection:{saveData:true}},skipWaiting(){self.ready=true;},addEventListener(t,f){handlers[t]=f;},clients:{async claim(){},async matchAll(){return [{url:root+'#papers'}]}}};
    const caches={async keys(){return [...stores.keys()]},async delete(k){return stores.delete(k)},async has(k){return stores.has(k)},async match(k,{cacheName}){return stores.get(cacheName)?.get(k)?.clone()},async open(k){
      if(!stores.has(k))stores.set(k,new Map());
      return {async put(u,r){stores.get(k).set(u,r.clone())},async match(u){return stores.get(k).get(u)?.clone()}};
    }};
    let offline=false;
    async function fetch(input){
      const u=input.url||input;requests.push(u);if(offline)throw Error('offline');
      if(u===root)return new Response(wrongPage?prior:currentPage,{headers:{'content-type':'text/html'}});
      const p=new URL(u).pathname.slice(1);
      if(interrupted&&p===room+'/app.css'){await delay(50);throw Error('network cut');}
      if(/\.(bcmap|pfb)$/.test(p))return new Response('optional map not needed',{status:404});
      if(/(kci-journals|lawidx)\.json$/.test(p))return new Response(read(p));
      const body=p===room+'/laws.js'?(old || stale&&u===target?oldLaw:newLaw):mapped.includes(u)?read(p):Buffer.from('synthetic '+p);
      return new Response(body,{headers:{'content-type':p.endsWith('.js')?'text/javascript':'text/plain'}});
    }
    const timer=(fn,ms)=>setTimeout(fn,ms<2000?5:100);
    Function('self','fetch','caches','setTimeout',script)(self,fetch,caches,timer);
    return {requests,self,offline(){offline=true;self.navigator.onLine=false;},
      async install(){let waiting;handlers.install({waitUntil(p){waiting=p;}});await waiting;},
      async activate(){let waiting;handlers.activate({waitUntil(p){waiting=p;}});await waiting;},
      async open(u,mode='cors'){let response;handlers.fetch({request:{url:u,method:'GET',mode,cache:'default'},respondWith(p){response=p;}});return response;}};
  }
  async function previous(){
    const stores=init(),active=worker(stores,true);
    await active.install();await active.activate();active.offline();
    return {stores,active};
  }
  const bodyHash=async r=>hash(Buffer.from(await (await r).arrayBuffer()));
  test(room+' failed module-only release does not change old HTML or legacy module aliases',async()=>{
    const {stores,active}=await previous();
    const installing=worker(stores,false,{interrupted:true});
    await assert.rejects(installing.install(),/network cut/);await delay(20);
    assert.equal(await (await active.open(root,'navigate')).text(),prior);
    assert.equal(await bodyHash(active.open(legacyAlias)),oldHash);
    assert.equal(await bodyHash(active.open(previousTarget)),oldHash);
    assert.ok(stores.has(peer));assert.ok(!installing.self.ready);
  });
  test(room+' stale network script cannot be stored under a new content-derived address',async()=>{
    const {stores,active}=await previous();
    const installing=worker(stores,false,{stale:true});
    await assert.rejects(installing.install(),/content mismatch/);
    assert.ok(!installing.self.ready);
    assert.equal(await (await active.open(root,'navigate')).text(),prior);
    assert.equal(await bodyHash(active.open(legacyAlias)),oldHash);
  });
  test(room+' same reader version with older module list cannot be published by a new worker',async()=>{
    const {stores}=await previous();
    const installing=worker(stores,false,{wrongPage:true});
    await assert.rejects(installing.install(),/page of another module version/);
    assert.ok(!installing.self.ready);
  });
  test(room+' fetches storage and evidence once per module and retains offline aliases',async()=>{
    const installing=worker(init(),false);
    await installing.install();await installing.activate();installing.offline();
    assert.ok(!installing.requests.some(u=>u.includes('/manuscript')));
    assert.ok(!imports(current).some(u=>u.includes('/manuscript')));
    const map=JSON.parse(current.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports;
    const storage=Object.entries(map).filter(([key])=>key.startsWith('./store.js?'));
    assert.ok(storage.length>=3);
    assert.equal(new Set(storage.map(([,target])=>target)).size,1);
    for(const [key] of storage) assert.equal(await bodyHash(installing.open(new URL(key,root).href)),hash(read(room+'/store.js')));
    for(const name of ['store','evidence','evidence-backup']){
      const file=name+'.js';
      const exact=imports(current).find(u=>u.startsWith(root+file+'?v='));
      const alias=root+file+'?v='+shared;
      assert.deepEqual(installing.requests.filter(u=>u.startsWith(root+file+'?v=')),[exact]);
      for(const key of [alias,exact])assert.equal(await bodyHash(installing.open(key)),hash(read(room+'/'+file)));
    }
  });
  test(room+' complete update reuses intact addressed JS, keeps the older exact address and peer cache',async()=>{
    const {stores}=await previous();
    const installing=worker(stores,false);
    await installing.install();await installing.activate();installing.offline();
    assert.equal(await (await installing.open(root,'navigate')).text(),current);
    assert.equal(await bodyHash(installing.open(target)),hash(newLaw));
    assert.equal(await bodyHash(installing.open(previousTarget)),oldHash);
    assert.ok(stores.has(peer)&&stores.has(prefix+version)&&stores.has(prefix+version+'-'+token));
    // The content-addressed unchanged reader.js is cached in the previous release.
    assert.ok(!installing.requests.includes(root+'reader.js?v='+version));
    // A group-versioned URL still has its separate fetch path.
    assert.ok(installing.requests.includes(legacyAlias));
  });
}
