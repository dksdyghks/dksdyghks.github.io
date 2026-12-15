import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502','../0608']) {
  const {printedCitation,doisIn}=await import(new URL(dir+'/cite.js',import.meta.url));
  const head='법학연구 제12권 제1호 (2025. 1.)\n';
  test(dir+' keep balanced DOI suffixes and reject notes in first-page metadata',()=>{
    for(const [line,want] of [
      ['ＤＯＩ：１０．１２３４／abcd.２０２５.1.2.003','10.1234/abcd.2025.1.2.003'],
      ['(https://doi.org/10.1234/ab(2025)).','10.1234/ab(2025)'],
      ['[https://doi.org/10.1234/Abc]','10.1234/Abc'],
      ['https://doi.org/10.1234/id?src=view#p1','10.1234/id'],
      ['https://doi.org/10.1234/\nlaw.2025.12.1.001','10.1234/law.2025.12.1.001'],
      ['https://doi.org/10.1234/\nIntroduction',null],
      ['DOI:10.1234/id(2025',null],
      ['DOI:10.1234/.',null]
    ]) {
      assert.deepEqual(doisIn(line),want?[want]:[],line);
      assert.equal(printedCitation([head+line]).doi,want,line);
    }
    for (const n of ['12)','12 )','１２）','[12]','（１２）','(12)','†']){
      const text=head+n+' Smith 10.1234/other\nDOI:10.1234/actual';
      assert.deepEqual(doisIn(text),['10.1234/actual']);
      assert.equal(printedCitation([text]).doi,'10.1234/actual');
    }
  });
}
