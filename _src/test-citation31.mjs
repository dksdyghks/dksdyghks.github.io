import test from 'node:test';
import assert from 'node:assert/strict';

// Synthetic citation strings. Verify parsing and click targets, not applicability.
for (const dir of ['site/shelf','../1502','../0608']) {
  const L = await import(new URL(dir+'/laws.js',import.meta.url));
  const C = await import(new URL(dir+'/cases.js',import.meta.url));
  test(dir+' express jurisdiction outranks an era, republic number or a present-day qualifier',()=>{
    for (const example of ['프랑스 제5공화국 헌법','프랑스의 제５공화국헌법','중화인민공화국 헌법',
      '북한 사회주의헌법','조선민주주의인민공화국 사회주의헌법','일본의 현행 행정절차법',
      '일본 현행헌법','일본의 舊 헌법','미국의 현행 헌법','「일본국헌법」','「미국 헌법」']) {
      const s=example+' 제1조, 같은 법 제2조';
      assert.deepEqual(L.scanArticles(s),[],example);
      assert.equal(L.scanArticlesAll(s).filter(a=>a.foreign).length,2,example);
      assert.doesNotMatch(C.linkCases(s,'paper'),/data-art=|옛 헌법/,example);
      assert.deepEqual(L.scanArticles('동법 제3조',L.articleScope(s)),[],example);
    }
    assert.deepEqual(L.scanArticles('미국의 현행 헌법 전문과 제1조'),[]);
  });
  test(dir+' distinguish Korean references and a domestic title containing a jurisdiction',()=>{
    const mixed='일본의 현행 행정절차법 제1조, 우리 행정절차법 제2조';
    const [a]=L.scanArticles(mixed);
    assert.equal(mixed.slice(a.i,a.i+a.len),'행정절차법 제2조');
    assert.equal(L.scanArticles(mixed).length,1);
    assert.equal(L.scanArticles('「북한이탈주민의 보호 및 정착지원에 관한 법률」 제1조').length,1);
    assert.equal(L.scanArticles('한국의 현행 헌법 제1조')[0].law,'헌법');
    assert.match(L.scanArticles('제5공화국 헌법 제1조')[0].oldcon,/1980/);
  });
  test(dir+' old-law qualifiers survive typesetting and are never inferred from the end of a noun',()=>{
    for (const mark of ['舊 ','舊','구(舊) ','구   \n']) {
      const t=mark+'공직선거법 제93조, 같은 법 제100조';
      assert.deepEqual(L.scanArticles(t).map(a=>a.old),['구','구'],mark);
      assert.match(C.linkCases(t,'paper'),/data-old="구"/);
      assert.doesNotMatch(C.linkCases(mark+'헌법 제1조','paper'),/data-art=/);
      assert.deepEqual(L.scanArticles(mark+'헌법 전문과 제1조'),[]);
    }
    assert.equal(L.scanArticles('선행연구  공직선거법 제93조')[0].old,undefined);
  });
  test(dir+' read version notes in Korean or numeric print while rejecting impossible dates',()=>{
    const old = date=>L.scanArticles('공직선거법('+date+' 개정되기 전의 것) 제93조')[0].old;
    for(const d of ['2023. 8. 30.','2023년 8월 30일','２０２３년 ８월 ３０일','2023-08-30'])
      assert.equal(old(d),'2023. 8. 30. 개정 전');
    assert.equal(old('2023년 2월 29일'),'구');
    assert.equal(old('2023-02-31'),'구');
    assert.equal(old('2023년 8월'),'구');
    assert.equal(old('2023. 8. 30. 개정되어 2024년 1월 1일 시행되기 전의 것'),'2024. 1. 1. 시행 전');
  });
}
