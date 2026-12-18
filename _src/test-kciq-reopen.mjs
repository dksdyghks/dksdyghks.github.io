import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' KCI search reopens offline using only the stored bundles', async()=>{
    const base=new URL('../1502/kciq.js',import.meta.url);
    // (the sources' kciq.js asks for its bundles beside it, where only the rooms have them: read from 1502's)
    const home=new URL(dir+'/',import.meta.url), here=u=>dir==='site/shelf'?new URL(u.href.replace(new URL('kciq/',home).href,new URL('kciq/',base).href)):u;
    const saved=new Map(), network={onLine:true}, attempted=[];
    const store={get:async(_,k)=>structuredClone(saved.get(k)), put:async(_,k,v)=>saved.set(k,structuredClone(v)), keys:async()=>[]};
    const fetch=async u=>{
      u=here(u);
      if(!network.onLine){attempted.push(u.pathname);throw Error('offline');}
      assert.ok(u.href.startsWith(new URL('kciq/fast/',base).href));
      return {ok:true,json:async()=>JSON.parse(readFileSync(u,'utf8'))};
    };
    // Recreate the module each time (kciq.js as shipped, loaded afresh). No promises or decoded shards survive.
    const open=async()=>(await loadPart(home,'kciq.js',{store,fetch,navigator:network})).search;
    const query='근우주';
    const first=await (await open())(query);
    assert.ok(first.rows.length);
    network.onLine=false;
    assert.deepEqual(await (await open())(query),first);
    for(const pattern of [/:p\d+$/, /:fields$/, /:m\/\d+\.tsv$/]){
      const lost=[...saved.keys()].find(k=>pattern.test(k));
      assert.ok(lost);
      saved.delete(lost);
      network.onLine=false;
      const retry=await open();
      await assert.rejects(retry(query),{code:'offline'});
      assert.ok(attempted.every(path=>path.endsWith('/fast/v.json')));
      network.onLine=true;
      assert.deepEqual(await retry(query),first);
    }
  });
}
