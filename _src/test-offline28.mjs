// Unavailable name directories must not strand an offline reader during an update.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
for (const room of ['1502','0608']) {
  const root = 'https://reader.test/' + room + '/';
  const html = read(room + '/index.html');
  const version = html.match(/data-reader-v="(\w+)"/)[1];
  const prefix = room === '0608' ? 'shelf0608-app-' : 'shelf-app-';
  const other = room === '0608' ? 'shelf-app-' : 'shelf0608-app-';
  const journal = root + 'kci-journals.json', law = 'https://reader.test/1502/lawidx.json';
  const directories = [journal, law];
  const copies = () => new Map(directories.map(url => [url,new Response(read(new URL(url).pathname.slice(1)))]));
  async function install(bad, previous, stalled=false) {
    const listeners = {}, store = new Map([[other+'old',copies()]]);
    if (previous) store.set(prefix+previous,copies());
    const self = { location:new URL(root+'sw.js?v='+version), addEventListener(t,f){ listeners[t]=f; },
      skipWaiting(){ self.ready=true; }, clients:{ async claim(){} } };
    const caches = {
      async keys(){ return [...store.keys()]; },
      async delete(k){ return store.delete(k); },
      async has(k){ return store.has(k); },
      async match(url,{cacheName}){ return store.get(cacheName)?.get(url)?.clone(); },
      async open(k){
        if(!store.has(k))store.set(k,new Map());
        const bucket = store.get(k);
        return { async put(url,r){ bucket.set(url,r); },async match(url){ return bucket.get(url)?.clone(); } };
      }
    };
    let offline=false;
    async function fetch(url) {
      if (offline) throw Error('offline');
      if (url===root) return new Response(html);
      if (directories.includes(url)) return bad(url);
      if (url.endsWith('.bcmap')) throw Error('optional map');
      return new Response('stub',{headers:{'Content-Type':'text/javascript'}});
    }
    const clock=(fn,ms)=>{if (stalled && ms<=1500) queueMicrotask(fn);};
    Function('self','fetch','caches','setTimeout',read(room+'/sw.js'))(self,fetch,caches,clock);
    for (const evt of ['install','activate']) {
      let wait;
      listeners[evt]({ waitUntil(p){ wait=p; } });
      await wait;
    }
    assert.equal(self.ready,true);
    assert.ok(store.has(other+'old'));
    offline=true;
    self.navigator={onLine:false};
    return async url=>{
      let answer;
      listeners.fetch({request:{url,method:'GET',mode:url===root?'navigate':'cors',cache:'default'},respondWith(p){answer=p;}});
      return (await answer).clone();
    };
  }
  for (const [why,fail] of [
    ['HTML',()=>new Response('<html>temporary error</html>')],
    ['truncated',()=>new Response('[{"k":')],
    ['wrong schema',url=>Response.json(url===journal?[{error:true}]:{error:'busy'})],
    ['missing',()=>new Response('gone',{status:404})],
    ['stalled',()=>new Promise(()=>{})],
    ['offline',()=>{throw Error('offline');}],
    ['partial',()=>new Response('[]',{status:206})],
  ]) test(room+' keeps its own name directories through '+why,async()=>{
    const open=await install(fail,why==='HTML'?version:'old',why==='stalled');
    assert.equal(await (await open(root)).text(),html);
    for(const url of directories)assert.equal(await (await open(url)).text()===read(new URL(url).pathname.slice(1)),true,url);
  });
  test(room+' fresh install stays available without either directory and never borrows from its peer',async()=>{
    const open=await install(()=>new Response('not json'));
    assert.equal((await open(root)).ok,true);
    for(const url of directories)assert.equal((await open(url)).ok,false);
  });
  test(room+' uses new valid directory in preference to a backup',async()=>{
    const valid=url=>url===journal?[{k:'학술지',s:'SER01'}]:{'법전':['법전','법률']};
    const open=await install(url=>Response.json(valid(url)),'old');
    for(const url of directories)assert.deepEqual(await (await open(url)).json(),valid(url));
  });
}
