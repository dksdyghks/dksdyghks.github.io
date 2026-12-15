import test from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502','../0608']) {
  const L = await import(new URL(dir+'/laws.js',import.meta.url));
  const C = await import(new URL(dir+'/cases.js',import.meta.url));
  test(dir+' an explicit constitution does not change country in a continuation',()=>{
    for (const name of ['호주 헌법','호주의 현행 헌법','「호주 헌법」','호주헌법','인도 헌법','이란 헌법','중화민국 헌법',
      '소련 헌법','독일 연방공화국 헌법','북한의 현행 사회주의 헌법','일본 개정 전 형법','독일의 개정 형법']) {
      const q=name+' 제44조, 같은 법 제45조';
      assert.deepEqual(L.scanArticles(q),[],q);
      assert.equal(L.scanArticlesAll(q).filter(a=>a.foreign).length,2,q);
      assert.doesNotMatch(C.linkCases(q,'paper'),/data-art=|옛 헌법/,q);
    }
    assert.deepEqual(L.scanArticles('호주 헌법 전문과 제1조'),[]);
    for (const q of ['헌법이란 헌법 제1조','인도 민법 제1조','호주 민법 제1조','호주 헌법 제44조와 대한민국 헌법 제1조','우리나라의 헌법 제1조'])
      assert.deepEqual(L.scanArticles(q).map(a=>a.art),[1],q);
  });
  test(dir+' pre-amendment text stays historical only in an explicit same-law range',()=>{
    for(const label of ['구','개정 전','개정\n전의','전부개정 전','폐지 전']) {
      const q=label+' 「형법」 제1조 내지 같은 법 제3조, 현행 형법 제4조';
      assert.deepEqual(L.scanArticles(q).map(a=>a.old),['구','구',undefined],q);
      assert.equal(C.linkCases(q,'paper').match(/data-old="구"/g)?.length,2);
    }
    for (const q of ['개정 전 형법 제1조. 같은 법 제2조','개정 전 형법 제1조 내지 민법 제2조'])
      assert.deepEqual(L.scanArticles(q).map(a=>a.old),['구',undefined],q);
    assert.equal(L.scanArticles('개정 후 형법 제1조')[0].old,undefined);
    assert.deepEqual(L.scanArticles('개정 전 헌법 전문과 제1조'),[]);
    assert.equal(L.scanArticles('구 형법(2020. 1. 1. 개정 전) 제1조, 개정 전 형법 제3조')[1].old,'구');
  });
}
