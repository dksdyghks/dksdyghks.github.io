import {test} from 'node:test';
import assert from 'node:assert/strict';

for(const dir of ['site/shelf','../1502','../0608']){
  const {articleQuery,settledAsk,scanArticles,scanArticlesAll,articleScope}=await import(new URL(dir+'/laws.js',import.meta.url));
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
  test(dir+' an article is known while it is being typed, and in short; a year or a bare name is not one',()=>{
    for(const [typed,whole] of [['공직선거법 제5','공직선거법 제5조'],['공직선거법 58','공직선거법 제58조'],['헌법 37','헌법 제37조'],['헌법 제37조 제2','헌법 제37조 제2항'],
      ['공직선거법 제58조의2 제1','공직선거법 제58조의2 제1항'],['공직선거법 제58조 제2항 제3','공직선거법 제58조 제2항 제3호'],['국가공무원법 제65','국가공무원법 제65조']]) {
      assert.ok(articleQuery(whole),whole); assert.deepEqual(articleQuery(typed),articleQuery(whole),typed);
    }
    for(const q of ['민법 2024','형법 1000','헌법 제37조 2','비례의 원칙','2021헌마619','공직선거법','선거법 개정 58']) assert.equal(articleQuery(q),null,q);
    // (the word a number is still to follow is left out of what is asked; the box keeps what was typed)
    for(const [q,out] of [['공직선거법 제','공직선거법'],['공직선거법 제58조의','공직선거법 제58조'],['헌법 제37조 제','헌법 제37조'],['헌법 제37조 제2항 제','헌법 제37조 제2항'],
      ['면제','면제'],['행정절차법 제정','행정절차법 제정'],['선거의 자유','선거의 자유'],['조의','조의'],['북한법제','북한법제'],['사법공조의','사법공조의'],['공직선거법 제58조제2항제','공직선거법 제58조제2항']]) assert.equal(settledAsk(q),out,q);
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
