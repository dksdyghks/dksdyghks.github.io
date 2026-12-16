// Exercise both service workers against each release's actual HTML and module graph.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
for(const room of ['1502','0608']){
  const html=read(room+'/index.html'),base='https://reader.test/'+room+'/',v=html.match(/data-v="(\w+)"/)[1];
  const release=html.match(/data-reader-v="(\w+)"/)?.[1]||v;
  const prefix=room==='0608'?'shelf0608':'shelf';
  const worker=base+'vendor/pdfjs-4.10.38/pdf.worker.min.js';
  function setup(version,options={}){
    const listeners={},stores=new Map();
    const self={location:new URL(base+'sw.js?v='+version),addEventListener(t,fn){listeners[t]=fn},skipWaiting(){this.ready=true}};
    let offline=false;
    async function fetch(input,init){
      options.requests?.push({url:input.url||input,cache:init?.cache});
      if(offline)throw Error('offline');
      let p=new URL(input.url||input).pathname.slice(1);if(p.endsWith('/'))p+='index.html';
      assert.ok(existsSync(new URL('../'+p,import.meta.url)),p);
      if(p.endsWith('kci-journals.json') || p.endsWith('lawidx.json')) return Object.assign(new Response(read(p)),{p});
      if(p.endsWith('.bcmap') || p.endsWith('.pfb')){
        if(options.badMap && (!options.once || options.requests.length===1))return options.badMap.clone();
        if(options.noMaps)throw Error('optional CMap unavailable');
        const data=readFileSync(new URL('../'+p,import.meta.url));
        return new Response(options.shortMap ? data.subarray(0,10) : data);
      }
      if((input.url||input)===worker && options.failure)return options.failure;
      const headers=new Headers({'Content-Type':p.endsWith('.js')?'text/javascript; charset=utf-8':'text/html'});
      return {ok:true,status:200,headers,p,clone(){return this},text:async()=>html};
    }
    const caches={match:async (url,{cacheName})=>stores.get(cacheName)?.get(url),keys:async()=>[...stores.keys()],has:async name=>stores.has(name),async open(name){
      if(!stores.has(name))stores.set(name,new Map());
      const cache=stores.get(name);return {put:async (u,r)=>cache.set(u.url||u,r),match:async u=>cache.get(u.url||u)};
    }};
    new Function('self','fetch','caches','setTimeout',read(room+'/sw.js'))(self,fetch,caches,()=>{});
    return {
      stores,self,
      async install(){let wait;listeners.install({waitUntil(p){wait=p}});assert.ok(wait);await wait;offline=true},
      async open(url,mode='cors',cache='default'){
        let reply;listeners.fetch({request:{url,method:'GET',mode,cache},respondWith(p){reply=p}});return reply;
      }
    };
  }
  test(room+' symbols survive offline restart without waiting for first use',async()=>{
    const sw=setup(release);
    await sw.install();
    for (const name of ['FoxitSymbol','FoxitDingbats']) {
      const path='vendor/pdfjs-4.10.38/standard_fonts/'+name+'.pfb';
      const result=await sw.open(base+path);
      assert.deepEqual(Buffer.from(await result.clone().arrayBuffer()),readFileSync(new URL('../'+room+'/'+path,import.meta.url)));
    }
  });
  test(room+' update reuses only intact versioned imports and repairs partial ones',async()=>{
    const requests=[], sw=setup(release,{requests});
    const map=JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports;
    const current=new Map(), key=prefix+'-app-'+release;
    sw.stores.set(key,current);
    const names=['pdfkit','kciq','cite','laws'];
    const urls=names.map(n=>new URL(Object.values(map).find(x=>x.startsWith('./'+n+'.js?v=')),base).href);
    for(const [i,url] of urls.entries()) {
      const bytes=read(room+'/'+names[i]+'.js');
      current.set(url,new Response(i===1?bytes.slice(0,100):bytes,{headers:{'content-type':i===2?'text/html':'application/javascript'}}));
    }
    await sw.install();
    assert.deepEqual(urls.map(x=>requests.some(y=>y.url===x)),[false,true,true,false]);
  });
  test(room+' refuses a different page version during install',async()=>{
    if (release !== v) {
      assert.ok(html.includes("getAttribute('data-reader-v') || document.documentElement.getAttribute('data-v')"));
      await assert.rejects(setup(v).install(),/another version/);
    }
    await assert.rejects(setup('wrong').install(),/another version/);
  });
  test(room+' failed PDF upgrade preserves previous shell and retries invalid cached scripts',async()=>{
    for(const status of [503,206,200]){
      const failure=new Response('error',{status,headers:{'content-type':status===200?'text/html':'application/javascript'}});
      const options={failure},sw=setup(release,options);
      sw.stores.set(prefix+'-app-old',new Map([[base,{p:'old'}]]));
      sw.stores.set(prefix+'-vendor',new Map([[worker,failure]]));
      await assert.rejects(sw.install(),/pdf\.worker/);
      assert.ok(!sw.self.ready && !sw.stores.get(prefix+'-app-'+release)?.has(base));
      assert.equal(sw.stores.get(prefix+'-app-old').get(base).p,'old');
      options.failure=null;
      await sw.install();
      assert.ok(sw.self.ready);
      assert.equal((await sw.open(worker+'?v=cache')).p,room+'/vendor/pdfjs-4.10.38/pdf.worker.min.js');
    }
  });
  test(room+' downloaded Korean CID papers have Unicode, UHC and EUC maps on first offline open',async()=>{
    const sw=setup(release);await sw.install();
    for(const name of ['UniKS-UCS2-H','UniKS-UTF16-H','KSCms-UHC-H','KSC-EUC-H','Adobe-Korea1-UCS2',
        'KSCms-UHC-V','KSC-EUC-V','UniKS-UTF16-V','UniKS-UCS2-V','KSCpc-EUC-H','KSCms-UHC-HW-H','KSC-Johab-H','Adobe-Japan1-UCS2','UniJIS-UCS2-H','UniJIS-UTF16-H','90ms-RKSJ-H']){
      const path='vendor/pdfjs-4.10.38/cmaps/'+name+'.bcmap';
      const response=await sw.open(base+path);
      assert.deepEqual(Buffer.from(await response.clone().arrayBuffer()),readFileSync(new URL('../'+room+'/'+path,import.meta.url)));
    }
    for(const options of [{noMaps:true},{shortMap:true}]){
      const partial=setup(release,options);await partial.install();
      assert.ok(partial.self.ready && (await partial.open(base,'navigate')).ok);
      assert.ok(![...partial.stores.get(prefix+'-vendor').keys()].some(key=>key.endsWith('.bcmap')));
    }
  });
  test(room+' corrupt Korean maps cannot persist across reconnect or poison the next PDF',async()=>{
    const path='vendor/pdfjs-4.10.38/cmaps/KSC-EUC-H.bcmap',url=base+path;
    const bytes=readFileSync(new URL('../'+room+'/'+path,import.meta.url));
    const damaged=Buffer.from(bytes);damaged[damaged.length-1]^=1;
    for(const badMap of [new Response(damaged),new Response('error'),new Response(bytes,{status:206})]){
      const options={badMap,requests:[]},sw=setup(release,options);
      assert.equal((await sw.open(url)).ok,false);
      const bank=sw.stores.get(prefix+'-vendor');
      assert.ok(!bank.has(url));
      // A bad entry left by an older worker must not win over the repaired file.
      bank.set(url,badMap);options.badMap=null;
      const recovered=await sw.open(url+'?source=pdf');
      assert.equal(options.requests.at(-1).cache,'reload');
      assert.deepEqual(Buffer.from(await recovered.arrayBuffer()),bytes);
      assert.deepEqual(Buffer.from(await (await sw.open(url)).clone().arrayBuffer()),bytes);
      assert.equal(options.requests.length,badMap.status===200?3:2);
    }
    const requests=[],transient=setup(release,{badMap:new Response(damaged),once:true,requests});
    assert.deepEqual(Buffer.from(await (await transient.open(url)).arrayBuffer()),bytes);
    assert.equal(requests.length,2);
    const sw=setup(release,{badMap:new Response(damaged)});await sw.install();
    assert.ok(sw.self.ready && !sw.stores.get(prefix+'-vendor').has(url));
  });
  test(room+' offline room navigation skips the network only with a current cached shell',async()=>{
    const requests=[],sw=setup(release,{requests});sw.self.navigator={onLine:false};
    assert.ok((await sw.open(base,'navigate')).ok);
    assert.equal(requests.length,1);
    await sw.install();requests.length=0;
    for(const path of ['','index.html?ref=bookmark']){
      assert.equal((await sw.open(base+path,'navigate')).p,room+'/index.html');
    }
    assert.equal(requests.length,0);
    for(const cache of ['reload','no-cache'])await sw.open(base,'navigate',cache);
    await sw.open(base+'research.json');
    sw.self.navigator.onLine=true;await sw.open(base,'navigate');
    assert.equal(requests.length,4);
  });
  test(room+' offline name lookups use the exact installed copy and respect explicit refresh',async()=>{
    const requests=[],sw=setup(release,{requests});sw.self.navigator={onLine:false};
    const law='https://reader.test/1502/lawidx.json', journal=base+'kci-journals.json';
    await sw.install();requests.length=0;
    for(const url of [law,journal]) assert.equal((await sw.open(url)).p,new URL(url).pathname.slice(1));
    assert.equal(requests.length,0);
    for(const url of [law,journal]) {
      await sw.open(url+'?other');
      for(const cache of ['no-cache','reload','no-store']) await sw.open(url,'cors',cache);
    }
    await sw.open('https://reader.test/1502/rulesidx.json','cors','no-cache');
    assert.equal(requests.length,9);
    sw.self.navigator.onLine=true;await sw.open(law);await sw.open(journal);
    assert.equal(requests.length,11);
    sw.self.navigator.onLine=false;
    sw.stores.get(prefix+'-app-'+release).delete(journal);
    await sw.open(journal);
    assert.equal(requests.length,12);
  });
  test(room+' extra maps do not cost an additional download in data saving mode',async()=>{
    const requests=[],sw=setup(release,{requests});sw.self.navigator={connection:{saveData:true}};
    await sw.install();
    const maps=requests.filter(x=>x.url.endsWith('.bcmap'));
    assert.equal(maps.length,5);
    assert.ok(!requests.some(x=>x.url.endsWith('.pfb')));
    assert.ok(maps.some(x=>x.url.endsWith('/Adobe-Korea1-UCS2.bcmap')));
  });
  test(room+' a network-only retry from a bookmarked URL cannot mistake cached HTML for connectivity',async()=>{
    const sw=setup(release);await sw.install();
    for(const path of ['','index.html']){
      const url=base+path+'?ref=bookmark#papers';
      assert.equal(await sw.open(url,'cors','reload'),undefined);
      assert.equal((await sw.open(url,'navigate','reload')).p,room+'/index.html');
    }
  });
  test(room+' offline restart covers every stamped module, PDF engine and split cache version',async()=>{
    const sw=setup(release);await sw.install();
    assert.equal((await sw.open(base,'navigate')).p,room+'/index.html');
    const visited=new Set();
    const map=JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)?.[1]||'{}').imports||{};
    async function visit(url){
      if(visited.has(url))return;visited.add(url);
      const p=new URL(url).pathname.slice(1);
      assert.equal((await sw.open(url))?.p,p,url);
      const js=read(p);
      for(const [,spec] of js.matchAll(/['"](\.\/[\w-]+\.js\?v=[a-z0-9]+)['"]/gi)){
        // Clients lacking import maps also need these exact cache keys.
        if(map[spec])assert.equal((await sw.open(new URL(spec,url).href))?.p,room+'/'+spec.slice(2).split('?')[0]);
        await visit(new URL(map[spec]||spec,url).href);
      }
    }
    const css=html.match(/href="(app\.css\?v=[a-z0-9]+)"/)[1];
    assert.equal(css,'app.css?v='+v);
    assert.equal((await sw.open(base+css)).p,room+'/app.css');
    await visit(base+'app.js?v='+v);
    if(room==='1502'){
      for(const file of ['kci-view.css','kci-view.js'])assert.equal((await sw.open(base+file+'?v='+v))?.p,room+'/'+file);
      await visit(base+'kci-view.js?v='+v);
      const insights='./kci-insights.js?v='+v;
      assert.equal((await sw.open(new URL(insights,base).href))?.p,'1502/kci-insights.js');
      assert.ok(visited.has(new URL(map[insights]||insights,base).href));
    } else assert.doesNotMatch(html,/kci-view|kci-insights/);
    const shared = html.match(/data-shared-v="(\w+)"/)?.[1] || v;
    const writer = map['./annot.js?v='+shared] || './annot.js?v='+shared;
    assert.ok(visited.has(new URL(writer,base).href));
    assert.doesNotMatch(html, /rel="modulepreload" href="annot\.js/);
    assert.ok(visited.has(base+'reader.js?v='+release));assert.ok(visited.size>10);
    for(const lib of ['pdf.min.js','pdf.worker.min.js'])assert.ok((await sw.open(base+'vendor/pdfjs-4.10.38/'+lib))?.ok);
    assert.equal((await sw.open(base+'reader.js?v=missing')).ok,false);
  });
}
