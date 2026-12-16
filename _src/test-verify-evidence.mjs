import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const V=await import(new URL(dir+'/verify.js',import.meta.url));
  const C=await import(new URL(dir+'/cite.js',import.meta.url));
  const line={journal:'행정법연구',issue:'제4권 제5호',date:'2026-06'};
  const header='행정법연구 제4권 제12호 (2026. 7.)';
  const d='10.1234/m.2026.4.12.11';
  test(dir+' verification agrees with the printed citation on a wrapped journal DOI',()=>{
    assert.deepEqual(V.doisOf('DOI: 10.1234/\n'+d),[d]);
    for (const id of ['10.1234/m.\n2026.4.12.11','10.1234/m.2026.4.\n12.11','10.1234/\n2026.4.12.11','１０．１２３４／ｍ．２０２６．４．１２．１１']){
      const text=header+'\nDOI: '+id;
      assert.deepEqual(V.doisOf(text),[C.printedCitation([text]).doi]);
      assert.equal(V.check(line,text).line.issue,'제4권 제12호');
      assert.equal(V.check(line,text).line.date,'2026-07');
      assert.equal(V.check(line,text,'',null,{issue:true,date:true}).line.issue,line.issue);
    }
  });
  test(dir+' a comparative note cannot supply a DOI or corroborate a different issue',()=>{
    for (const no of ['12)','(12)','[12]','［１２］','†']){
      const text=header+'\n'+no+' Smith, Public Law,\nhttps://doi.org/'+d;
      assert.deepEqual(V.doisOf(text),[]);
      assert.deepEqual(V.doisOf(text+'\nDOI: 10.1234/actual'),['10.1234/actual']);
      assert.deepEqual(V.check(line,text).why,[]);
      assert.deepEqual(V.check(line,'제목\n'+no+' 홍길동, '+header+'\nDOI: '+d).suggest,{});
    }
  });
  test(dir+' conflicting DOI year or explicit month cannot corroborate a correction',()=>{
    for(const s of ['10.1234/m.2019.4.12.11',d+'\nDOI: 10.1234/m.2019.4.12.11','10.1234/m.4.12.202608.011']){
      const r=V.check(line,header+'\nDOI: '+s);
      assert.deepEqual(r.why,[]);
      assert.equal(r.line.issue,line.issue);
      assert.equal(r.suggest.issue,'제4권 제12호');
    }
    assert.equal(V.check(line,header+'\nDOI: 10.1234/m.4.12.202607.011').line.issue,'제4권 제12호');
  });
  test(dir+' a judgment date printed after the issue is not the publication month',()=>{
    for (const date of ['2026. 7. 21. 선고 2024두12345 판결','2026년 7월 21일자 2025마123 결정']){
      const r=V.check(line,'행정법연구 제4권 제12호 대법원 '+date+'\nDOI: '+d);
      assert.deepEqual(r.why,[]);
      assert.deepEqual(r.suggest,{});
      assert.deepEqual(V._test.printedIn('행정법연구 제4권 제12호 '+date,'행정법연구'),[]);
    }
  });
}
