import test from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {kciSame,confirm,nanetOf,nlOf}=await import(new URL(dir+'/biblio.js',import.meta.url));
  const main='사적재생절차에서 다수결원리의 법제화';
  const article=main+' - 일본 조기사업재생법과 한국 기업구조조정촉진법의 비교와 과제 -';
  const discussion='「'+article+'」에 대하여';
  const who='김연구';
  const read=title=>({title,authors:[who],ev:{page:{title,authors:[who]}}});
  const context=title=>({
    kci:{title,authorOk:{[who]:true}},
    nanet:[{title,authorList:[{name:who}],journal:{title:'공법연구'}}],
    nl:[{titleInfo:title,typeName:'논문',authorInfo:who,pubYearInfo:'202606'}],
    crDoi:{title,authors:[{name:who}]}
  });
  test(dir+' distinguish the published paper and response even after clipping a shared subtitle',()=>{
    // ART003400989 and ART003400995. Same byline below is synthetic.
    for(const [left,right] of [[article,discussion],[discussion,article],[main,discussion],[discussion,main]]){
      assert.equal(kciSame(left,{title:right}),false);
      const x=confirm(read(left),context(right));
      assert.deepEqual(x.matched,[]);
      assert.equal(x.title.sure,false);
      assert.equal(x.authors.sure,false);
      assert.equal(x.suggest.line,null);
    }
  });
  test(dir+' do not corroborate one part, jurisdiction or docket with another',()=>{
    for(const [a,b] of [['제1부','제2부'],['제Ⅰ부','제Ⅱ부'],['독일','일본'],['2024두12345','2024두12346']]){
      const left=main+' - '+a+' -', right=main+' : '+b, c=context(right);
      assert.equal(kciSame(left,{title:main+'-'+b}),false);
      assert.equal(kciSame(left,c.kci),false);
      assert.deepEqual(nanetOf(c.nanet,left,who),[]);
      assert.deepEqual(nlOf(c.nl,left,who),[]);
      assert.deepEqual(confirm(read(left),c).matched,[]);
    }
  });
  test(dir+' a missing subtitle, typography and parallel English titles remain compatible',()=>{
    const left=main+' - 제1부 -';
    for(const right of [left,main,main+' : 제1부',main+'-제1부',main+' - 제1부 = Part One',main+'- 제１부 -']){
      assert.equal(kciSame(left,{title:right}),true,right);
      assert.equal(kciSame(left,{titleEn:right}),true,right);
    }
    assert.equal(kciSame(article,{title:article}),true);
    assert.equal(kciSame(discussion,{title:discussion}),true);
    assert.deepEqual(confirm(read(left),context(left)).matched,['nanet','nl','crossref','kci']);
  });
}

for (const dir of ['site/shelf','../1502','../0608']) {
  const {kciSame}=await import(new URL(dir+'/biblio.js',import.meta.url));
  test(dir+' keep a title clipped at its second separator or before a quoted phrase',()=>{
    const base='행정법의 법리와 공공정책의 연구';
    assert.equal(kciSame(base,{title:base+' - ‘행정’에 대한 논평으로부터 -'}),true);
    const joined=base+' : 지방자치의 과제';
    assert.equal(kciSame(joined,{title:joined+' - 2024두12345 판결 -'}),true);
  });
}
