import {test} from 'node:test';
import assert from 'node:assert/strict';

for(const dir of ['site/shelf','../1502','../0608']){
  const {articleQuery,scanArticles,scanArticlesAll,articleScope}=await import(new URL(dir+'/laws.js',import.meta.url));
  const spans=s=>scanArticles(s).map(a=>[a.art,a.sub,a.para,s.slice(a.i,a.i+a.len)]);
  test(dir+' pasted legal references keep article, sub-article, paragraph and item',()=>{
    const pairs=[
      ['헌법 제３７조②','헌법 제37조 제2항'],
      ['「행정소송법」 제２３조 제２항','행정소송법 제23조 제2항'],
      ['공직선거법 제８２조의２ ⑩ 제１호','공직선거법 제82조의2 제10항 제1호'],
    ];
    for(const [pasted,canonical] of pairs){
      assert.ok(articleQuery(canonical));
      assert.deepEqual(articleQuery(pasted),articleQuery(canonical));
    }
    for(const q of ['헌법 제３７조②７７면','헌법 제37조\n②','헌법 제３７조②，제２항'])assert.equal(articleQuery(q),null);
  });
  test(dir+' scanned paragraphs preserve exact original text and same-law lists',()=>{
    assert.deepEqual(spans('🗂 ⑩ ｢공직선거법｣ 제８２조의２ ②， 제３항 및 제９３조 １항.'),[
      [82,2,2,'｢공직선거법｣ 제８２조의２ ②'],[82,2,3,'제３항'],[93,0,1,'제９３조 １항']
    ]);
    assert.deepEqual(spans('행정소송법 제23조 2항'),[[23,0,2,'행정소송법 제23조 2항']]);
    for(const tail of ['②７７면','\n② 원고는','\n2항',' 12) 참조',' 2항목',' ２ 항공기']){
      assert.deepEqual(spans('헌법 제３７조'+tail),[[37,0,0,'헌법 제３７조']]);
    }
  });
  test(dir+' citation width does not turn foreign or historical law into current domestic law',()=>{
    const q='일본 헌법 제３７조②';
    assert.deepEqual(scanArticles(q),[]);
    assert.ok(scanArticlesAll(q)[0]?.foreign);
    assert.ok(scanArticles('１９７２년 헌법 제３７조')[0]?.oldcon);
    const scope=articleScope('행정소송법 제２３조');
    assert.equal(scanArticles('같은 법 제２４조',scope)[0]?.law,'행정소송법');
  });
}
