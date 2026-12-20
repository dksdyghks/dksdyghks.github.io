import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';

for (const room of ['1502','0608','_src/site/shelf']) {
  const path=new URL('../'+room+'/kciq.js',import.meta.url);
  // (kciq.js as shipped; its store and the network are played)
  const p=await import(new URL('pfind.js',path));
  const requests=[];
  const fetch=async url=>{
    const file=url.pathname.split('/').pop();
    assert.match(file,/^[a-z0-9]+\.json$/);
    requests.push(file);
    return {ok:true,json:async()=>JSON.parse(readFileSync(new URL('../1502/kciq/fast/'+file,import.meta.url)))};
  };
  const store={get:async()=>null,keys:async()=>[],put:async()=>{}};
  const {paperFilter,search}=await loadPart(new URL('./',path),'kciq.js',{store,fetch,navigator:{onLine:true}});
  test(room+' precise phrase, field boundaries and negative terms',()=>{
    const f=paperFilter('“기본권 제한” -형법');
    assert.equal(f.remote,'기본권 제한');
    assert.equal(f.match({t:'기본권제한에 관한 연구'}),0);
    assert.equal(f.match({t:'기본권의 제한'}),-1);
    assert.equal(f.match({t:'기본권',journal:'제한'}),-1);
    assert.equal(f.match({t:'기본권 제한',ab:'형법'}),-1);
    assert.equal(f.match({t:'연구',ab:'기본권 제한'}),1);
    assert.equal(paperFilter('"public law"').match({t:'public lawmaking'}),-1);
    assert.equal(paperFilter('A-B case -사례를 중심으로-'),null);
    assert.equal(paperFilter('2024헌나8 탄핵').match({t:'2024헌나80 탄핵'}),-1);
    assert.equal(paperFilter('헌법 제37조 제2항 과잉금지').match({t:'헌법 제37조 제1항 과잉금지'}),-1);
  });
  test(room+' constraints survive journal filtering and repeated searches of recent public law papers',async()=>{
    const q='헌법 제37조 제2항 과잉금지';
    const r=await search(q,{facets:true,size:500});
    assert.ok(r.rows.some(x=>x.id==='ART003408839'));
    assert.equal(r.jFacet.reduce((a,[,n])=>a+n,0),r.total);
    const n=requests.length;
    assert.equal((await search(q,{journal:r.jFacet[0][0]})).total,r.jFacet[0][1]);
    assert.equal(requests.length,n);
    const included=await search('공직선거법 AND 선거운동',{size:500});
    assert.ok(included.rows.some(x=>x.id==='ART003344590'));
    const excluded=await search('"선거운동" -공직선거법',{size:500});
    const key=x=>x.id||x.t+'|'+x.y+'|'+x.journal;   // (a paper of KCI's yearly list has no id)
    assert.ok(!excluded.rows.some(x=>included.rows.some(y=>key(x)===key(y))));
  });
  test(room+' unified feed does not widen constrained questions or reuse unrestricted answers',()=>{
    const f=p.feed('행정 -형법','ARTICLE');
    assert.notEqual(f,p.feed('행정 형법','ARTICLE'));
    assert.notEqual(p.feed('“행정 법학”','ARTICLE'),p.feed('행정 법학','ARTICLE'));
    const v=p.view(f,'rel','',[]);
    f.pool.add(p.partOf.idx({t:'행정질서',a:['김연구'],id:'ART001'}),1);
    f.pool.add(p.partOf.idx({t:'행정형법',a:['박연구'],id:'ART002'}),2);
    assert.deepEqual(f.pool.recs.map(x=>v.keep(x)),[true,false]);
    assert.equal(v.relax(),false);
    assert.equal(v.person(),'');
    const score=p.scorer('선거관리위원회의 독립성');
    assert.ok(score({t:'선거관리위원회의 독립성',y:'2010'})>score({t:'선거관리위원회의 독립성과 절차',y:'2026'}));
  });
  test(room+' a duplicated DOI cannot lend its full text to a different author',()=>{
    const pool=p.feed('동명이문헌','ARTICLE').pool;
    const row={t:'공법상 쟁점의 검토',doi:'10.1234/example'};
    for(const a of [['김가나','이나다'],['이나다','김가나'],['정연구']])
      pool.add(p.partOf.idx({...row,a}),1);
    assert.equal(pool.recs.length,2);
  });
}
