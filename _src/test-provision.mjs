import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';

for (const room of ['1502','0608','_src/site/shelf']) {
  const path = new URL('../'+room+'/kciq.js',import.meta.url);
  // (kciq.js as shipped, loaded afresh by each open: its store and the network are played)
  async function open(network={}, saved=new Map()) {
    const store={get:async(_,k)=>structuredClone(saved.get(k)), put:async(_,k,v)=>saved.set(k,structuredClone(v)), keys:async()=>[]};
    const requests=[];
    const fetch=async u=>{
      if (network.offline) throw Error('offline');
      const name=u.pathname.split('/').pop();
      assert.match(name,/^[a-z0-9]+\.json$/);
      requests.push(name);
      const body=JSON.parse(readFileSync(new URL('../1502/kciq/fast/'+name,import.meta.url),'utf8'));
      if (network.stale && name==='v.json') {body.v='old';network.stale=false;}
      return {ok:true,json:async()=>body};
    };
    const {search,article,doiArticle,provision}=await loadPart(new URL('./',path),'kciq.js',{store,fetch,navigator:{onLine:!network.offline}},{expose:['provision']});
    return {requests,search,article,doiArticle,provision};
  }
  test(room+' match citations in a single field and preserve article, paragraph, item and branch boundaries',async()=>{
    const saved=new Map(), {search,requests,provision}=await open({},saved);
    const has=async (q,id)=>assert.ok((await search(q)).rows.some(r=>r.id===id),q);
    const absent=async(q,id)=>assert.ok(!(await search(q)).rows.some(r=>r.id===id),q);
    for(const q of ['헌법 제37조 제2항','헌법제37조제2항','「헌법」 제 ３７ 조 제 ２ 항','헌법 37조 2항'])await has(q,'ART003408839');
    const r=await search('헌법 제37조 제2항',{facets:true});
    assert.equal(r.rows.find(row=>row.id==='ART003408839').at,'abstract');
    assert.equal(r.jFacet.reduce((sum,[,n])=>sum+n,0),r.total);
    assert.equal((await search('헌법 제37조 제2항',{y1:1900})).total,0);
    await absent('헌법 제37조 제1항','ART003408839');
    await has('헌법 제16조','ART003070740');
    await has('공직선거법 제60조 제1항 제2호','ART003173729');
    await has('공직선거법 제59조 제4호','ART003344590');
    await has('공직선거법 제251조','ART003172265');
    await has('공직선거법 제82조의8','ART003344904');
    for (const q of ['공직선거법 제82조','공직선거법 제82조의80']) await absent(q,'ART003344904');
    await has('헌법 제110조 제1항','ART002984723');
    for (const q of ['군사법원법 제110조','헌법 제2조 제2항','헌법 제11조']) await absent(q,'ART002984723');
    await absent('행정절차법 제34조','ART003136540');
    assert.equal(provision('형법 제1조')('군형법 제1조'),false);
    assert.equal(provision('헌법 제1조')('헌법 제10조'),false);
    assert.equal(provision('헌법 제1조')('헌법 제1조의2'),false);
    assert.equal(provision('헌법 제1조')('헌법 제1조의 위상'),true);
    assert.equal(provision('헌법 제37조 제2항과 기본권'),null);
    assert.equal(new Set(requests).size,requests.length);
    assert.deepEqual(await (await open({offline:true},saved)).search('헌법 제37조 제2항',{facets:true}),r);
  });
  test(room+' one automatic retry after reindex without mixing generations',async()=>{
    for(const read of [s=>s.search('헌법'),s=>s.search('헌법 제37조 제2항'),s=>s.article('ART003408839'),s=>s.doiArticle('10.14443/kimlaw.2026.38.2.11')]){
      const s=await open({stale:true});
      assert.deepEqual(await read(s),await read(await open()));
      assert.equal(s.requests.filter(x=>x==='v.json').length,2);
    }
  });
}
