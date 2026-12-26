import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';
import { device } from './lib-kciq.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' KCI search reopens offline using only the stored files', async()=>{
    const {network,saved,requests,env}=device();
    // Recreate the module each time (kciq.js as shipped, loaded afresh). No promises or decoded shards survive.
    const open=async()=>(await loadPart(new URL(dir+'/',import.meta.url),'kciq.js',env)).search;
    const query='근우주';
    const first=await (await open())(query);
    assert.ok(first.rows.length);
    network.onLine=false;
    assert.deepEqual(await (await open())(query),first);
    for(const pattern of [/^kq:p\//, /^kq:fz?\.bin/, /^kq:m\//]){
      const lost=[...saved.keys()].find(k=>pattern.test(k));
      assert.ok(lost);
      saved.delete(lost);
      network.onLine=false;
      const retry=await open(), asked=requests.length;
      await assert.rejects(retry(query),{code:'offline'});
      assert.equal(requests.length,asked);
      network.onLine=true;
      assert.deepEqual(await retry(query),first);
    }
  });
}
