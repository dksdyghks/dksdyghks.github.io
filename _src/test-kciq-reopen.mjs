import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' KCI search reopens offline using only the stored bundles', async()=>{
    const base=new URL('../1502/kciq.js',import.meta.url);
    const url=dir==='site/shelf'?base:new URL(dir+'/kciq.js',import.meta.url);
    const code=readFileSync(new URL(dir+'/kciq.js',import.meta.url),'utf8')
      .replace(/^import .*$/gm,'').replace(/^export /gm,'').replaceAll('import.meta.url',JSON.stringify(url.href));
    const saved=new Map(), network={onLine:true}, attempted=[];
    const store={get:async(_,k)=>structuredClone(saved.get(k)), put:async(_,k,v)=>saved.set(k,structuredClone(v)), keys:async()=>[]};
    const fetch=async u=>{
      if(!network.onLine){attempted.push(u.pathname);throw Error('offline');}
      assert.ok(u.href.startsWith(new URL('kciq/fast/',base).href));
      return {ok:true,json:async()=>JSON.parse(readFileSync(u,'utf8'))};
    };
    // Recreate the module each time. No promises or decoded shards survive.
    const open=()=>Function('store','navigator','fetch',code+';return search')(store,network,fetch);
    const query='근우주';
    const first=await open()(query);
    assert.ok(first.rows.length);
    network.onLine=false;
    assert.deepEqual(await open()(query),first);
    for(const pattern of [/:p\d+$/, /:fields$/, /:m\/\d+\.tsv$/]){
      const lost=[...saved.keys()].find(k=>pattern.test(k));
      assert.ok(lost);
      saved.delete(lost);
      network.onLine=false;
      const retry=open();
      await assert.rejects(retry(query),{code:'offline'});
      assert.ok(attempted.every(path=>path.endsWith('/fast/v.json')));
      network.onLine=true;
      assert.deepEqual(await retry(query),first);
    }
  });
}
