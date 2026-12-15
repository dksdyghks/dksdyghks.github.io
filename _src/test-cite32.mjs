import assert from 'node:assert/strict';
import {test} from 'node:test';
for(const dir of ['../1502','../0608','site/shelf']){
  const {printedCitation:read}=await import(new URL(dir+'/cite.js',import.meta.url));
  const head='헌법학연구 제30권 제1호';
  const cited='김연구, 『공법연구』 제29권 제3호 2019. 2. pp. 8–29';
  const printed={fp:'83',lp:'115'};
  test(dir+' numbered references cannot supply the publication, date or pages',()=>{
    for(const marker of ['1)','１）','[1]','(12)','[ 3 ]']) {
      const note=marker+' '+cited;
      assert.equal(read([note]).found,false,note);
      const c=read([head+'\n'+marker+' 2020. 4. 7. pp. 51–64']);
      assert.equal(c.found,true);
      assert.equal(c.pages,null);
      assert.equal(c.date,null);
      const d=read([head+' 2024. 3.\n'+note]);
      assert.equal(d.pages,null);
      assert.equal(d.date.d,'');
    }
  });
  test(dir+' conflicting issues are not evidence for a missing page span',()=>{
    const c=read([head+' 2024. 3.','헌법학연구 제30권 제2호 pp. 75–95']);
    assert.equal(c.no,'1');
    assert.equal(c.pages,null);
    const x=read([head+' 2024. 3.\n행정법연구 제19호 pp. 51–62']);
    assert.equal(x.pages,null);
    const ok=read([head+' 2024. 3.',head+' pp. 83-115']);
    assert.deepEqual(ok.pages,printed);
  });
  test(dir+' a year, serial DOI tail or document counter is not a pinpoint page',()=>{
    for(const page of ['대법원 판례집 2023','2025 연구보고서','- 2 -']) {
      const c=read([head+' 2024. 3. pp. 83–115\n- 1 -',page]);
      assert.deepEqual(c.pages,printed);
    }
    assert.equal(read([head,'대법원 판례집 2023']).pages,null);
    assert.equal(read([head+'\nDOI:10.1234/abc.2024.30.1.7']).pages,null);
    assert.deepEqual(read([head+'\nDOI:10.1234/abc.2024.30.1.7\n- 83 -']).pages,{fp:'83',lp:''});
  });
  test(dir+' keep print templates, split headers and dates; reject impossible ranges',()=>{
    for(const rows of ['2024년 3월 31일 발행, pp.083~115','2024. 3.\n83∼115면.','2024. 3.\npp. 83–115','2024. 3. 31. 83~115면.']) {
      assert.deepEqual(read([head+'\n'+rows]).pages,printed);
    }
    assert.equal(read([head+' 2024. 3.\n12–41면']).date.d,'');
    for(const pages of ['pp. 0–25','pp. 91–33','pp. 15–123456']) assert.equal(read([head+' '+pages]).pages,null);
    assert.equal(read([head+'\n헌법 제6조 제1항에 따라 40~95면 참조']).pages,null);
  });
  test(dir+' page two must identify the same journal before implying a first page',()=>{
    const page=head+' 2024. 3.';
    for(const line of ['대법원 2023수흐 502','판례 502','註 502','502 U.S. 123','[12] 통설 502','Footnote 502','헌법학연구 제30권 제2호 102']) {
      assert.equal(read([page,line]).pages,null,line);
    }
    for(const line of ['헌법학연구 102','102 | 헌법학연구']) {
      assert.deepEqual(read([page,line]).pages,{fp:'101',lp:''});
    }
  });
}
