import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';
for (const dir of ['site/shelf','../1502','../0608']) {
  const base=new URL(dir+'/',import.meta.url);
  const {widerQuestions}=await import(new URL('pfind.js',base));
  test(dir+' preserve catalogue and index suggestion order with synonyms, pairs and singles', ()=>{
    assert.deepEqual(widerQuestions('선관위 독립성'),{
      nanet:['선거관리위원회 독립성'], singles:['선관위'],idx:['선거관리위원회 독립성','선관위','선거관리위원회']
    });
    assert.deepEqual(widerQuestions('행정법 헌법 선거법'),{
      nanet:['행정법 선거법','행정법 헌법','헌법 선거법'],singles:['행정법','선거법'],
      idx:['행정법 선거법','행정법 헌법','헌법 선거법','행정법','선거법']
    });
    assert.deepEqual(widerQuestions('선거운동 과잉금지').idx,['선거운동 과잉금지원칙','선거운동 과잉금지의 원칙','선거운동 비례원칙','선거운동 비례의 원칙','선거운동 비례성 원칙','선거운동','과잉금지','과잉금지원칙','과잉금지의 원칙','비례원칙','비례의 원칙','비례성 원칙']);
  });
  test(dir+' long excerpts stop expanding once all twelve ordered questions are known', async()=>{
    let expansions=0, keys=0;
    // widerQuestions as shipped (pfind.js), its word keys, synonyms and word splitting counted here
    const {widerQuestions:run}=await loadPart(base,'pfind.js',{papers:await import(new URL('papers.js',base)),naming:await import(new URL('naming.js',base)),
      norm:s=>{keys++;return s.replaceAll(' ','');},terms:{expand:()=>{expansions++;return [];}},
      kciq:{words:q=>q.split(' '),bare:w=>w},generic:()=>false},{swapDeclared:true});
    const words=Array.from({length:40},(_,i)=>'선거법'+String(i).padStart(2,'0'));
    const idx=Array.from({length:12},(_,i)=>words.filter((_,k)=>k!==39-i).join(' '));
    assert.deepEqual(run(words.join(' ')),{idx,nanet:idx.slice(0,3),singles:words.slice(0,2)});
    assert.equal(expansions,0);
    assert.ok(keys<=13);
  });
}
