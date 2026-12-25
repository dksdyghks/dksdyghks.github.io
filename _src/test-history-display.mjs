import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

for (const room of ['../1502','../0608','./site/shelf']) {
  const laws={dateText:s=>s, histText:t=>String(t||'')};
  // histList as shipped (app-law-history.js, with app.js's own esc)
  const {histList}=await loadShelf(new URL(room,import.meta.url),'app-law-history.js',{laws},{expose:['histList']});
  const entry=(text,d,eff,extra={})=>({text,d,eff,title:'조문 제목',...extra});
  test(room+' a deleted or uncertain history is never presented as the operative statute',()=>{
    const h={done:false,list:[entry('', '2026-06-01','2026-10-01',{gone:true}),entry('이전 내용','2024-01-01','2024-03-01'),entry('시행일 불명','2022-01-01','')]};
    const html=histList(h,'법률',{title:'조문 제목',text:'지금 표시된 별도 내용'});
    assert.doesNotMatch(html,/hs-now/);assert.doesNotMatch(html,/>현행</);
    assert.match(html,/공포일 20260601/);assert.match(html,/조문이 빠짐/);assert.match(html,/시행일 미확인/);
  });
  test(room+' the line of an article never changed since its record begins, or since it was made, reads as one sentence',async()=>{
    const line=async how=>{
      const nodes={}, $=s=>nodes[s]??={addEventListener(){},querySelectorAll:()=>[]};
      const {histSec}=await loadShelf(new URL(room,import.meta.url),'app-law-history.js',{$,cases:{linkCases:t=>t},laws:{...laws,lawGoKr:{article:()=>''},diffWords:()=>'',artHistory:async()=>({done:true,list:[entry('그대로인 조문','2005-08-04','2005-08-04',how)]})}},{expose:['histSec']});
      await histSec({isConnected:true},{full:'가상법'},{art:1,title:'조문 제목',text:'그대로인 조문'},()=>true); return $('.hs-n').textContent;
    };
    assert.deepEqual([await line({how:'start'}),await line({how:'new'}),await line({how:'whole',kind:'전부개정'}),await line({})],['20050804부터 개정 없음','20050804 신설 뒤 개정 없음','20050804 전부개정 뒤 개정 없음','1번 개정 · 20050804부터']);
  });
  test(room+' an exact displayed text match is labelled as identity, not a legal-effect inference',()=>{
    const h={list:[entry('다른 문장','2025-01-01','2025-01-01'),entry('정확히 같은 문장','2024-01-01','2024-01-02'),entry('정확히 같은 문장','2023-01-01','2023-02-01',{title:'다른 제목'})]};
    const html=histList(h,'법률',{title:'조문 제목',text:'정확히 같은 문장'});
    assert.equal((html.match(/표시 본문과 같음/g)||[]).length,1);
    assert.match(html,/공포일 시행/);
    assert.doesNotMatch(html,/>현행</);
  });
}
