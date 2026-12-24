import test from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {caseQuery, citesIn, linkCases} = await import(new URL(dir+'/cases.js',import.meta.url));
  const lead='헌법재판소 2004. 10. 21. 선고 2004헌마554';
  const book={vs:'16-2',h:'하',p:1};
  test(dir+' joined decision retains the first reporter page after a comma and a second docket',()=>{
    for (const pair of [', 566(병합)',', 2004헌마566(병합)', '·2004헌마566 등']) {
      for (const vol of ['16-2하','16-2(하)']) {
        const t=lead+pair+' 전원재판부 결정, 판례집 '+vol+', 1, 50';
        assert.deepEqual(citesIn(t),[{no:'2004헌마554',date:'2004. 10. 21.',day:'20041021',joined:true,nos:['2004헌마566'],book}], t);
        assert.equal(caseQuery(t),'2004헌마554',t);
        assert.equal(linkCases(t).replace(/<[^>]*>/g,''),t);
      }
    }
    const source=lead+'， ５６６（병합）， 판례집 １６－２하， １';
    assert.deepEqual(citesIn(source)[0].book,book);
  });
  test(dir+' an unrelated reference cannot supply the reporter page of the lead decision',()=>{
    for(const suffix of [', 2004헌마566',' 또는 2004헌마566','; 2004헌마566',', 99면',', 566(병합), 2004헌마555']){
      const t=lead+suffix+', 판례집 16-2하, 1';
      assert.equal(citesIn(t)[0].book,null,t);
    }
    assert.equal(caseQuery(lead+', 2004헌마566 전원재판부 결정, 판례집 16-2하, 1'),null);
  });
  test(dir+' do not learn or resolve a citation whose filing year postdates its decision',()=>{
    for(const text of ['헌재 2004. 10. 21. 2005헌마1',lead+', 2005헌마1(병합)','헌재 1989. 3. 1. 90헌가1']){
      assert.equal(caseQuery(text),null);
      assert.deepEqual(citesIn(text+', 판례집 16-2하, 1'),[]);
    }
    assert.equal(caseQuery('헌재 2004. 10. 28. 99헌바91 결정'),'99헌바91');
  });
  test(dir+' panels, disposition labels and three-way joinders keep the original citation',()=>{
    for(const suffix of [' 지정재판부 결정',' 제 1 지정 재판부 결정',' 결정 (위헌)',' 결정(헌법불합치)',
      ', 566, 888 ( 병합 ) 전원재판부 결정',', 2004헌마566, 2004헌마888(병합) 결정']){
      const t=lead+suffix+', 판례집 16 - 2 ( 하 ), 1';
      const c=citesIn(t)[0];
      assert.deepEqual(c.book,book,t);
      assert.equal(c.joined,suffix.startsWith(','),t);
      assert.equal(caseQuery(t),'2004헌마554',t);
    }
    for(const extra of ['00헌마1','989헌마9','199헌가1','99헌마0','2099헌마9','0']){
      const t=lead+', '+extra+'(병합), 판례집 16-2하, 1';
      assert.equal(caseQuery(t),null,t);
      assert.ok(!citesIn(t)[0]?.book,t);
    }
  });
}
