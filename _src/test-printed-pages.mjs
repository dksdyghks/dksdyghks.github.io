import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {pageLabels,journalLabels}=await import(new URL(dir+'/analyze.js',import.meta.url));
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  function reader(title, header, footer=()=> '') {
    const pages=Array.from({length:8},(_,n)=>({
      n, W:600, H:800, items:[{s:header(n),x:40,y:50,h:10},
        {s:'본문',x:40,y:200,h:13},{s:footer(n),x:40,y:740,h:10}]
    }));
    return Object.assign(Object.create(Reader.prototype),{
      labels:pageLabels(pages),o:{title},copy(s){this.copied=s;}
    });
  }
  test(dir+' consecutive provisions, dockets and notes are not printed pages',()=>{
    for (const label of [
      n=>'헌법 제'+(11+n)+'조', n=>'제 '+(11+n)+' 조 적용요건',
      n=>'대법원 2022두'+(1240+n), n=>'기록번호 '+(12340+n),
      n=>(41+n)+') 판결 참조', n=>'앞의 논문, '+(130+n)+'면 참조.',
      n=>'Article '+(41+n), n=>'§ '+(41+n)+' Scope', n=>'Section '+(41+n),
      n=>'['+(41+n)+'] The court held', n=>'¶ '+(41+n), n=>'제'+(41+n)+'항',
      n=>'대법원 2022두 '+(1240+n), n=>'헌법재판소 2024헌마 '+(41+n),
      n=>'각주 '+(41+n), n=>(41+n)+' 면을 볼 것', n=>'See Smith, supra note '+(41+n)
    ]) {
      const rd=reader('사례',()=>'',label);
      rd.copyQuote('인용',1);
      assert.equal(rd.copied,'인용\n— 사례 · PDF 2쪽',label(1));
    }
  });
  test(dir+' an offprint numbered from 1 is cited by the pages of the journal its first page names',()=>{
    const from1=n=>'- '+(1+n)+' -',cited=(first,label=from1,n=8)=>{ const rd=reader('사례',()=>'',label); rd.labels=journalLabels(rd.labels,n,first); rd.copyQuote('인용',1); return rd.copied.split(' · ')[1]; };
    for (const first of ['가상법학 제17권 제1호, 241~248면','가상대학교 법학연구소 『가상법학』 제17권 제1호\n2031년 3월, 241-248쪽','2031. 3. 31. pp. 241∼248','가상법학 제17권 제1호(2031. 3.), 241∼247면']) assert.equal(cited(first),'242쪽',first);
    assert.equal(cited('가상법학 제17권 제1호, 241~248면',()=>''),'242쪽','no numbers of its own');
    for (const first of ['','가상법학 제17권 제1호, 1~8면','가상법학 제17권 제1호, 241~290면','2031년 가상법의 흐름 2003~2010','투고일 2031. 3. 15~22','논문접수일 2031년 3월 15~22일',
      '가상의 제목\n'+'본문의 문장이다. '.repeat(60)+'\n\n1) 김가온, 「다른 논문」, 가상법학 제5권, 2021, 33-40면.']) assert.equal(cited(first),'2쪽',first);
    assert.equal(cited('가상법학 제17권 제1호, 241~248면',n=>'- '+(101+n)+' -'),'102쪽','numbered as in the journal: by that');
  });
  test(dir+' two papers retain independent printed and PDF locators in alternating quotations',()=>{
    const other=reader('을',n=>'Article '+(41+n));
    for (const label of [
      n=>'2025 | 공법연구 | '+(101+n), n=>'권리구제 '+(101+n), n=>'【'+(101+n)+'】', n=>'['+(101+n)+']',
      n=>(101+n)+' 2025년 5월 공법연구', n=>'— '+(101+n)+' —', n=>'제'+(101+n)+'쪽', n=>'Page '+(101+n)+' of 200',
      n=>'－'+String(101+n).replace(/\d/g,d=>String.fromCharCode(65296+Number(d)))+'－',
      n=>'법학연구 제15권 제3호 | '+(101+n), n=>(101+n)+' 공법연구 제53권 제2호',
      n=>'Article '+(41+n)+'   '+(101+n), n=>'사건번호 2022두'+(1200+n)+' | '+(101+n)
    ]) {
      const rd=reader('갑',label,n=>(41+n)+') 판결 참조');
      rd.copyQuote('가',1,2);
      other.copyQuote('나',1,2);
      assert.equal(rd.copied,'가\n— 갑 · 102–103쪽',label(1));
      assert.equal(other.copied,'나\n— 을 · PDF 2–3쪽');
      assert.equal(rd.passage('다',5).source,'갑 · 106쪽');
    }
  });
  test(dir+' a numbering restart invalidates a single global offset, but a missing cover label does not',()=>{
    for(const n0 of [6,7]) {
      const rd=reader('합본',n=>String(n<n0?101+n:n-n0+1));
      assert.equal(rd.passage('인용',7).source,'합본 · PDF 8쪽');
    }
    const split=reader('합본',n=>'법학연구 | '+(n===7?1:101+n));
    assert.equal(split.passage('인용',7).source,'합본 · PDF 8쪽');
    const rd=reader('표지',n=>n?String(n):'');
    assert.equal(rd.passage('인용',0).source,'표지 · PDF 1쪽');
    assert.equal(rd.passage('인용',1).source,'표지 · 1쪽');
  });
}
