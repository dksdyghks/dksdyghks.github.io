import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const room of ['../1502','../0608','./site/shelf']) {
  const src=appText(new URL(room+'/app.js',import.meta.url));
  const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const laws={dateText:s=>s, histText:t=>String(t||'')};
  const histList=Function('laws','esc',part('const todayDash =','// why a search')+part('function histHead(','function histBody(')+part('function histList(','function histSec(')+';return histList')(laws,esc);
  const entry=(text,d,eff,extra={})=>({text,d,eff,title:'조문 제목',...extra});
  test(room+' a deleted or uncertain history is never presented as the operative statute',()=>{
    const h={done:false,list:[entry('', '2026-06-01','2026-10-01',{gone:true}),entry('이전 내용','2024-01-01','2024-03-01'),entry('시행일 불명','2022-01-01','')]};
    const html=histList(h,'법률',{title:'조문 제목',text:'지금 표시된 별도 내용'});
    assert.doesNotMatch(html,/hs-now/);assert.doesNotMatch(html,/>현행</);
    assert.match(html,/공포일 20260601/);assert.match(html,/조문이 빠짐/);assert.match(html,/시행일 미확인/);
  });
  test(room+' an exact displayed text match is labelled as identity, not a legal-effect inference',()=>{
    const h={list:[entry('다른 문장','2025-01-01','2025-01-01'),entry('정확히 같은 문장','2024-01-01','2024-01-02'),entry('정확히 같은 문장','2023-01-01','2023-02-01',{title:'다른 제목'})]};
    const html=histList(h,'법률',{title:'조문 제목',text:'정확히 같은 문장'});
    assert.equal((html.match(/표시 본문과 같음/g)||[]).length,1);
    assert.match(html,/공포일 시행/);
    assert.doesNotMatch(html,/>현행</);
  });
}
