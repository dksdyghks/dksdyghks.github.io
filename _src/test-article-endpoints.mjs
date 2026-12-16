// Endpoint text taken from public law histories, with synthetic contrast cases.
import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']){
  const {scanArticles}=await import(new URL(dir+'/laws.js',import.meta.url));
  const {linkCases}=await import(new URL(dir+'/cases.js',import.meta.url));
  const refs=s=>scanArticles(s).map(a=>[a.art,a.sub,a.para]);
  const links=s=>[...linkCases(s,'paper').matchAll(/data-art="([^"]+)"/g)].map(m=>m[1]);
  test(dir+' ranges and alternatives only link the printed endpoints',()=>{
    for(const [text,expected] of [
      ['「공직선거법」 제219조부터 제229조까지',['공직선거법 제219조','공직선거법 제229조']],
      ['「공직선거법」 제273조제2항부터 제4항까지',['공직선거법 제273조 제2항','공직선거법 제273조 제4항']],
      ['「대한민국헌법」 제46조제1항 또는 제3항',['헌법 제46조 제1항','헌법 제46조 제3항']],
      ['형법 제129조 내지 제132조',['형법 제129조','형법 제132조']],
      ['「민법」 제88조제1항 또는 제93조',['민법 제88조 제1항','민법 제93조']],
    ]) assert.deepEqual(links(text),expected,text);
    const q='📝 공직선거법 제８２조의２ 제１항부터\n제３항까지, 제９３조 및 제９４조';
    assert.deepEqual(refs(q),[[82,2,1],[82,2,3],[93,0,0],[94,0,0]]);
    assert.deepEqual(scanArticles(q).map(a=>q.slice(a.i,a.i+a.len)),['공직선거법 제８２조의２ 제１항','제３항','제９３조','제９４조']);
    assert.deepEqual(refs('민법 제1조 제1항 제1호부터 제3호까지 및 제2항'),[[1,0,1],[1,0,2]]);
  });
  test(dir+' no range endpoint takes another law or silently loses an old version',()=>{
    const q='구 형법 제1조부터 같은 법 제3조까지, 같은 법 제5조 및 현행 형법 제7조';
    assert.deepEqual(scanArticles(q).map(a=>[a.art,a.old]),[[1,'구'],[3,'구'],[5,'구'],[7,undefined]]);
    const old='구 공직선거법(2023. 8. 30. 개정되기 전의 것) 제90조부터 제94조까지';
    assert.deepEqual(scanArticles(old).map(a=>a.old),['2023. 8. 30. 개정 전','2023. 8. 30. 개정 전']);
    assert.deepEqual(links('일본 민법 제1조부터 제3조까지 및 같은 법 제4조와 대한민국 민법 제2조'),['민법 제2조']);
    assert.deepEqual(links('형법 제1조 또는 민법 제2조'),['형법 제1조','민법 제2조']);
  });
  test(dir+' reject prose and a new numbered list after a provision',()=>{
    for (const end of ['또는 제3조직','또는 제2항목','및 제2항공대','또는\n② 원고','및\n② 원고','또는 ②77면'])
      assert.deepEqual(refs('헌법 제37조 제1항 '+end),[[37,0,1]],end);
  });
}
