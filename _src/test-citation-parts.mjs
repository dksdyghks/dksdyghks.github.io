import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['./site/shelf','../1502','../0608']){
  const l=await import(dir+'/laws.js'), {linkCases}=await import(dir+'/cases.js');
  test(dir+' court and valid day remain attached to the docket',()=>{
    for(const d of ['2024년 2월 29일','2024. 2. 29.','2024-02-29']){
      const s='서울행정법원 '+d+' 선고 ２０２２구합１１１ 판결';
      const [c]=l.scanCourtCases(s);
      assert.equal(c.ref,'서울행정법원 2024-02-29 2022구합111');
      assert.deepEqual(l.courtQuery(c.ref),l.courtQuery(s));
      assert.equal(s.slice(c.i,c.i+c.len),'２０２２구합１１１');
    }
    for(const d of ['2024년 2월 30일','2020년 3월 2일','2024. 13. 4.','2024/02/31']){
      assert.deepEqual(l.scanCourtCases('대법원 '+d+' 선고 2022두111 판결'),[]);
    }
  });
  test(dir+' historical item survives nested links and exact extraction',()=>{
    const s='구 공직선거법 제93조 제1항 제2호';
    const [r]=l.scanArticles(s);
    assert.equal(r.old,'구');assert.equal(r.item,2);
    assert.match(linkCases(s),/제2호" data-old="구"/);
    const a={text:'① 가\n1. 첫째\n2. 둘째\n가. 세부\n3. 셋째\n③ 다\n2. 다른 호'};
    assert.deepEqual(l.citationPart(a,r),{pick:1,text:'2. 둘째\n가. 세부'});
    for(const para of [2,0])assert.equal(l.citationPart(a,{...r,para}),null);
    assert.equal(l.citationPart(a,{...r,para:3}).pick,2);
    for(const bad of [s+'의2',s+' 가목','민법 제0조','형법 제2조 제0항','민법 제3조 제0호'])assert.deepEqual(l.scanArticles(bad),[]);
  });
}
