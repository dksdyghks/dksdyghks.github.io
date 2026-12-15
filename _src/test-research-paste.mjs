import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502','../0608']) {
  const mod=name=>import(new URL(dir+'/'+name+'.js',import.meta.url));
  const C=await mod('cases'), L=await mod('laws'), A=await mod('analyze'), D=await mod('cite');
  test(dir+' paste a complete numbered note for a single case or provision without editing',()=>{
    assert.deepEqual(L.articleQuery('１２） 「행정소송법」 제２３조 제２항 참조.'), L.articleQuery('행정소송법 제23조 제2항'));
    assert.deepEqual(L.articleQuery('[12] 공직선거법 제８２조의２ ⑩ 제１호.'),L.articleQuery('공직선거법 제82조의2 제10항 제1호'));
    assert.deepEqual(L.courtQuery('(12) 수원고법 ２０２２．１．１４． 선고 ２０２１누１００８４ 판결 참조.'),{no:'2021누10084',court:'수원고등법원',date:'2022-01-14'});
    assert.equal(C.caseQuery('[12] 헌재 ２００４．１０．２１． 2004헌마554 결정 참조.'),'2004헌마554');
    assert.equal(C.caseQuery('［１２］ 헌재 ２００４．１０．２１． 2004헌마554 결정 참조.'),'2004헌마554');
    assert.deepEqual(C.citesIn('헌재 ２００４．１３．３４． ２００４헌마５５４'),[]);
    assert.equal(C.caseQuery('헌재 ２００４．１３．３４． ２００４헌마５５４'),null);
    assert.equal(C.caseQuery('헌재 2004헌마554, 71 p.'),'2004헌마554');
    assert.equal(C.caseQuery('12) 헌재 2004헌마554, 2005헌마1 참조.'),null);
    assert.equal(L.articleQuery('12) 헌법 제37조, 제38조 참조.'),null);
    assert.equal(L.courtQuery('12) 2021누10084 및 2020두123 참조.'),null);
  });
  test(dir+' refuse ambiguous cases and impossible decision dates, without dropping date constraints',()=>{
    for(const s of ['대법원 ２０２０두０ 판결','수원고법 ２０２２．１３．５１． 선고 ２０２１누１００８４ 판결','수원고법 2022. 2. 29. 선고 2021누10084 판결']){
      assert.deepEqual(L.scanCourtCases(s),[]);assert.equal(L.courtQuery(s),null);
    }
    assert.equal(L.courtQuery('수원고법 2024. 2. 29. 선고 2021누10084 판결').date,'2024-02-29');
    assert.deepEqual(C.scanCases('헌재 ２００４헌마１，２３４ 결정'),[]);
    assert.equal(C.caseQuery('헌재 ２００４헌마１，２３４ 결정'),null);
    assert.equal(C.scanCases('헌재 ２００４헌마１，２３４（병합）').length,2);
    assert.equal(C.scanCases('헌재 ２００４헌마１，２３４면')[0].no,'2004헌마1');
  });
  test(dir+' keep a sub-article before a page locator and preserve the old law note in its original place',()=>{
    const raw='공직선거법 제８２조의２， ７１면';
    assert.equal(L.scanArticles(raw)[0].sub,2);
    assert.equal(L.scanArticles('공직선거법 제82조의1234').length,0);
    const old='구 공직선거법（２０２３． ８． ３０． 개정되기 전의 것） 제９３조 제１항';
    const html=C.linkCases(old,'judgment',null,'2024. 7. 11.');
    assert.equal(html.replace(/<[^>]*>/g,''),old);
    assert.equal((html.match(/data-old="2023. 8. 30. 개정 전"/g)||[]).length,2);
    assert.ok(html.includes('</span>（２０２３． ８． ３０． 개정되기 전의 것） <span'));
  });
  test(dir+' a wrapped DOI is neither a publication date nor the DOI of a cited work',()=>{
    const header='법학연구 제4권 제12호\n';
    for(const s of ['10.1234/\n2025.04.12.001','10.1234/law.2025.04.\n12.001','10.1234/m-\nlegal.2025.04.12.001']){
      const text='DOI: '+s, doi=s.replace('\n','');
      const pub=D.printedCitation([header+text]);
      assert.equal(pub.doi,doi);assert.equal(pub.date,null);
      assert.deepEqual(D.doisIn(text),[doi]);
      assert.equal(A.cleanCopy(text),'DOI: '+doi);
    }
    const text=header+'12) Smith, Voting Rights,\nhttps://doi.org/10.1234/other\nDOI:10.1234/actual';
    assert.equal(D.printedCitation([text]).doi,'10.1234/actual');
    assert.deepEqual(D.doisIn(text),['10.1234/actual']);
  });
}
