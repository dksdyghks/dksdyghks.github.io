import test from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {courtQuery,scanCourtCases}=await import(new URL(dir+'/laws.js',import.meta.url));
  const {linkCases,scanCases}=await import(new URL(dir+'/cases.js',import.meta.url));
  test(dir+' joined numbers without a space are two, a number with its thousands marked off is none',()=>{
    const found=t=>scanCourtCases(t).map(x=>x.ref);
    assert.deepEqual(found('대법원 1981. 5. 6. 선고 80다901,902 판결'),['대법원 1981-05-06 80다901','대법원 1981-05-06 80다902']);
    for(const t of ['대법원 1981. 5. 6. 선고 80다902,901 판결','대법원 1961. 5. 6. 선고 61다2,345 판결','대법원 1981. 5. 6. 선고 80다901,902원']) assert.deepEqual(found(t),[],t);
    assert.deepEqual(found('대법원 1981. 5. 6. 선고 80다901,902면'),['대법원 1981-05-06 80다901']);
  });
  test(dir+' a bench of a high court is named one way however it is written',()=>{
    for(const t of ['광주고법(전주) 2012. 3. 4. 선고 2011나5 판결','광주고등법원 전주재판부 2012. 3. 4. 선고 2011나5 판결','광주고등법원 2012. 3. 4. 선고 (전주)2011나5 판결','광주고등법원(전주) 2012. 3. 4. 선고 2011나5 판결'])
      assert.deepEqual(scanCourtCases(t).map(x=>x.ref),['광주고등법원(전주) 2012-03-04 2011나5'],t);
    assert.deepEqual(courtQuery('광주고등법원(전주) 2012-03-04 2011나5'),{no:'2011나5',court:'광주고등법원(전주)',date:'2012-03-04'});
    assert.equal(courtQuery('서울회생법원 2020회합1').court,'서울회생법원');
    assert.equal(courtQuery('제7군사령부보통군사법원 2019-01-02 2018고1').court,'제7군사령부보통군사법원');
  });
  test(dir+' the court and the day go with every number tried together, parted or joined',()=>{
    assert.deepEqual(scanCourtCases('가상지방법원 2019. 1. 2. 선고 2018고합1(분리), 2018고합20(병합, 분리), 2018고합30(병합) 판결').map(x=>x.ref),[1,20,30].map(n=>'가상지방법원 2019-01-02 2018고합'+n));
  });
  // (HWP's PDFs: a line's letters first, then its figures)
  test(dir+' a citation whose figures the print keeps apart from its letters is read whole, or not at all',()=>{
    const t='12) 대법원 선고 두 판결2019. 1. 10. 2018 101 .\n13) 부산지법 선고 구합 판결2014. 1. 3. , 2013 22 .\n14) 선고 헌바 전원재판부 결정2005. 1. 27. 2004 33 .';
    assert.deepEqual(scanCourtCases(t).map(x=>[x.ref,t.slice(x.i,x.i+x.len)]),[['대법원 2019-01-10 2018두101','선고 두 판결2019. 1. 10. 2018 101'],['부산지방법원 2014-01-03 2013구합22','선고 구합 판결2014. 1. 3. , 2013 22']]);
    assert.deepEqual(scanCases(t).map(x=>x.no),['2004헌바33']);
    for(const s of ['대법원 선고 두 판결2019. 1. 10. 2019. 2. 11. 2018 101','대법원 선고 두 판결2019. 1. 10. 2020 101','대상 판결 3. 다. 2018 101','대법원 선고 두 , 두 판결2019. 1. 10. 2018 101 2018 102']) assert.deepEqual([...scanCourtCases(s),...scanCases(s)],[],s);
  });
  test(dir+' mixed-width court footnotes retain the court, date, complete number and original clickable span',()=>{
    const expected={court:'수원고등법원',date:'2022-01-14',no:'2021누10084'};
    for(const [prefix,docket,suffix] of [
      ['수원고법 2022. 1. 14. 선고 ','2021누10084',' 판결, 71 p.'],
      ['수원고법 ２０２２．１．１４． 선고 ','２０２１누１００８４',' 판결，７１면．'],
      ['수원고법 2022. 1. 14. 선고 ','2021누100８4',' 판결'],
      ['수원고법 ２０２２－０１－１４ 선고 ','2021누10084',' 판결.'],
      ['수원고법 ２０２２․ １․ １４․선고','2021 누 10084',' 판결'],
    ]){
      const q=prefix+docket+suffix, text='📖 12) '+q;
      assert.deepEqual(courtQuery(q),expected,q);
      const hits=scanCourtCases(text);
      assert.equal(hits.length,1,q);
      const [{i,len,ref,...id}]=hits;
      assert.deepEqual(id,expected,q);
      assert.equal(ref,'수원고등법원 2022-01-14 2021누10084');
      assert.equal(text.slice(i,i+len),docket);
      assert.ok(linkCases(text).includes('data-court="'+ref+'">'+docket+'</span>'));
    }
  });
  test(dir+' fullwidth punctuation cannot manufacture court links from page numbers or grouped digits',()=>{
    for (const t of ['대법원 ２０００두１，２３４ 판결','대법원 １2000두7735 판결','대법원 2020두1234567８ 판결']) {
      assert.deepEqual(scanCourtCases(t),[],t);
      assert.equal(courtQuery(t),null,t);
    }
    for(const text of ['２０２１년 １２','３７조２','２０２４헌마１２３'])assert.equal(courtQuery(text),null,text);
    const s='대법원 ２００９두２３６１７， ２３６２４ 판결，７１면';
    assert.deepEqual(scanCourtCases(s).map(x=>[x.no,s.slice(x.i,x.i+x.len)]),[['2009두23617','２００９두２３６１７'],['2009두23624','２３６２４']]);
    assert.deepEqual(scanCourtCases('대법원 ２０００두７７３５，７１면').map(x=>x.no),['2000두7735']);
  });
}
