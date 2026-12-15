import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const A=await import(new URL(dir+'/analyze.js',import.meta.url));
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  function reader() {
    const pop={classList:{add(){}}};
    const rd=Object.assign(Object.create(Reader.prototype),{
      A,labels:{offset:99,confident:true},o:{title:'법학연구'},
      $:()=>pop,showPop(){},clearSel(){},hidePop(){},
      scroller:{getBoundingClientRect:()=>({top:0,bottom:400})},
      rangeParts:range=>range.map((sub,n)=>({p:{n},sub})),rangeText:sub=>sub,
      copy(s){this.output=s;}
    });
    rd.o.onRelated=p=>{rd.related=p;};
    rd.act=(lines,act)=>{
      const range=Object.assign(lines,{getBoundingClientRect:()=>({width:10,height:12,top:80,bottom:92})});
      rd.sel={range};rd.selPop();
      pop.onclick({target:{closest:()=>({dataset:{act}})}});
    };
    return rd;
  }
  test(dir+' legal references survive copy, quote and related passages',()=>{
    const rd=reader();
    for(const line of [
      '(헌재 2004헌마554) 참조','(대법원 2019두123) 결정','(제1조의2)','공직선거법 제12조의2)에 의하면',
      '(제12조제2항제1호의2) 등','2004헌마554) 참조','(Art.12) ECHR','(비교 (Art.12) 및 제2조의3)',
      'https://doi.org/10.1234/test.123','doi:10.1234/law.12 Article','(10.1234/law.12)',
      '세율:15 이하','법률(제123) 등','https://example.org/statute.12'
    ]) {
      rd.act([line],'copy');assert.equal(rd.output,line);
      rd.act([line],'quote');assert.equal(rd.output,line+'\n— 법학연구 · 100쪽');
      rd.act([line],'related');assert.equal(rd.related.text,line);
    }
  });
  test(dir+' page-wrapped identifiers retain hyphens and ordinary copy cleanup still works',()=>{
    const rd=reader();
    rd.act(['10.1234/law-','review.12'],'quote');
    assert.equal(rd.output,'10.1234/law-review.12\n— 법학연구 · 100–101쪽');
    assert.equal(rd.rangeCopy(['self-','executing']),'self-executing');
    assert.equal(rd.rangeCopy(['constitu-','tion']),'constitution');
    assert.equal(rd.rangeCopy(['없다.12) 이러한 이론12)은']),'없다. 이러한 이론은');
    assert.equal(rd.rangeCopy(['constitution.12 The rule']),'constitution. The rule');
    assert.equal(rd.rangeCopy(['(제1조의2)이다.3 이러한']),'(제1조의2)이다. 이러한');
  });
}
