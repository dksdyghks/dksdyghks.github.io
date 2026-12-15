import test from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {courtQuery,scanCourtCases}=await import(new URL(dir+'/laws.js',import.meta.url));
  const {linkCases}=await import(new URL(dir+'/cases.js',import.meta.url));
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
