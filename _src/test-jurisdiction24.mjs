import test from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502','../0608']) {
  const L=await import(new URL(dir+'/laws.js',import.meta.url));
  const C=await import(new URL(dir+'/cases.js',import.meta.url));
  test(dir+' a foreign post-amendment article or explicit Australian federal constitution is not a Korean provision',()=>{
    const foreign = ['일본의 개정 후 형법 제1조','일본의 개정후 형법 제1조','일본의 개정 후의 형법 제1조','독일 개정 후 민법 제1조','호주 연방의 헌법 제51조','호주 연방의 현행 헌법 제51조','호주의 개정 후 헌법 제44조'];
    for(const q of foreign){
      assert.deepEqual(L.scanArticles(q),[],q);
      assert.equal(L.scanArticlesAll(q)[0]?.foreign,true,q);
      assert.doesNotMatch(C.linkCases(q,'paper'),/data-art=/,q);
    }
  });
  test(dir+' Korean current or historical citations and a foreign contrast keep their respective jurisdictions',()=>{
    const domestic = [
      ['개정 후 형법 제1조', [1]], ['일본 사례를 참조하여 개정 후 형법 제1조',[1]], ['호주 연방과 비교한 대한민국 헌법 제21조',[21]],
      ['호주 연방의 헌법 제51조와 대한민국 헌법 제21조',[21]], ['일본의 개정 후 형법 제1조와 대한민국 형법 제2조',[2]],
      ['개정 전 형법 제1조',[1]], ['일본에서 국내 형법 제2조를 인용한다',[2]], ['호주의 연방 헌법 제51조와 우리 헌법 제1조',[1]]
    ];
    for(const [q,arts] of domestic){
      assert.deepEqual(L.scanArticles(q).map(a=>a.art),arts,q);
      assert.match(C.linkCases(q,'paper'),/data-art=/,q);
    }
    assert.equal(L.scanArticles('개정 전 형법 제1조')[0].old,'구');
    assert.equal(L.scanArticles('개정 후 형법 제1조')[0].old,undefined);
  });
}
