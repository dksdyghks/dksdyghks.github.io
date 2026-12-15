import {test} from 'node:test';
import assert from 'node:assert/strict';

for(const dir of ['site/shelf','../1502','../0608']){
  const {scanCases,caseQuery,citesIn,linkCases}=await import(new URL(dir+'/cases.js',import.meta.url));
  const {scanCourtCases,courtQuery}=await import(new URL(dir+'/laws.js',import.meta.url));
  const all=(scan,s)=>scan(s).map(({no,i,len})=>[no,s.slice(i,i+len)]);
  const pageTails=['71면','71쪽','71 면에서','71면참조','71면도','71쪽과','2020년도','71\n면','71-85면','71－85면','71〜85','71, 85면','71·85면','71 p.','71 pp.','71 pages','2020년','2020년부터','2016-04-12','2005.  2.  3.','16권','1호','37조'];
  test(dir+' separates explicit page locators, date and numbered provisions from case links',()=>{
    for(const s of pageTails){
      const cc='헌재 2004헌마554, '+s;
      const court='대법원 2000두7735, '+s;
      assert.deepEqual(all(scanCases,cc),[['2004헌마554','2004헌마554']],cc);
      assert.deepEqual(all(scanCourtCases,court),[['2000두7735','2000두7735']],court);
    }
    for(const [scan,s] of [[scanCases,'헌재 12004헌마554'],[scanCourtCases,'대법원 12000두7735 판결']]) assert.deepEqual(scan(s),[],s);
  });
  test(dir+' genuine consolidated cases and full case identities keep their exact text ranges',()=>{
    for(const [s,expected] of [
      ['2004헌마554·566(병합), 71면',[['2004헌마554','2004헌마554'],['2004헌마566','566']]],
      ['2004헌마554·566, 71면',[['2004헌마554','2004헌마554'],['2004헌마566','566']]],
      ['2004헌마554, 566, 71면',[['2004헌마554','2004헌마554']]],
      ['2001헌가9·10 호주제',[['2001헌가9','2001헌가9'],['2001헌가10','10']]],
      ['2004헌마554·566 집행정지',[['2004헌마554','2004헌마554'],['2004헌마566','566']]],
      ['2004헌마554·566 권한쟁의',[['2004헌마554','2004헌마554'],['2004헌마566','566']]],
      ['2004헌마554·566 면책',[['2004헌마554','2004헌마554'],['2004헌마566','566']]],
      ['92헌마174, 93헌마186',[['92헌마174','92헌마174'],['93헌마186','93헌마186']]],
      ['88헌가1, 2, 3(병합)',[['88헌가1','88헌가1'],['88헌가2','2'],['88헌가3','3']]],
    ]) assert.deepEqual(all(scanCases,s),expected,s);
    const s='수원고법 2022. 1. 14. 선고 2021누1234·5678 판결, 71면';
    assert.deepEqual(all(scanCourtCases,s),[['2021누1234','2021누1234'],['2021누5678','5678']]);
    assert.ok(scanCourtCases(s).every(x=>x.date==='2022-01-14'&&x.court==='수원고등법원'));
    assert.deepEqual(all(scanCourtCases,'대법원 2000두7735,71면'),[['2000두7735','2000두7735']]);
    assert.deepEqual(all(scanCourtCases,'대법원 2000두1,234 판결'),[]);
  });
  test(dir+' quotation with a page number never creates a second clickable case or falsely signals consolidation',()=>{
    const cc='헌재 2004. 10. 21. 2004헌마554, 71면 참조.';
    const court='대법원 2000두7735, 71쪽 참조.';
    assert.equal(citesIn(cc)[0].joined,false);
    assert.equal(citesIn('헌재 2004. 10. 21. 2004헌마554·566(병합), 71면')[0].joined,true);
    assert.equal(citesIn('헌재 2004. 10. 21. 2004헌마554, 566, 71면')[0].joined,false);
    assert.equal(citesIn('헌재 2004. 10. 21. 2004헌마554, 2005헌마1')[0].joined,false);
    assert.equal(citesIn('헌재 2004. 10. 21. 2004헌마554등, 판례집 16-2하, 1')[0].joined,true);
    assert.deepEqual([...linkCases(cc).matchAll(/data-case="([^"]+)"/g)].map(m=>m[1]),['2004헌마554']);
    assert.deepEqual([...linkCases(court).matchAll(/data-court="([^"]+)"/g)].map(m=>m[1]),['대법원 2000두7735']);
    assert.equal(caseQuery('헌재 2004.10.21. 2004헌마554 결정'),'2004헌마554');
    assert.equal(caseQuery('헌법재판소 2004. 10. 21. 2004헌마554 결정'),'2004헌마554');
    assert.equal(caseQuery('헌재 2004헌마554, 71면'),'2004헌마554');
    assert.equal(caseQuery('헌재 2004헌마554, 71면 이하.'),'2004헌마554');
    assert.equal(caseQuery('2004헌마554, 2005헌마1'),null);
    assert.equal(caseQuery('2004헌마554，566(병합)'),'2004헌마554');
    assert.equal(citesIn('헌재 2004.10.21. 2004헌마554·2004헌마566 등, 판례집 16-2하, 1')[0].joined,true);
    assert.equal(caseQuery('2004헌마554, 71면 및 2005헌마1'),null);
    assert.equal(courtQuery('대법원 2000두7735 판결, 71면')?.no,'2000두7735');
  });
}
