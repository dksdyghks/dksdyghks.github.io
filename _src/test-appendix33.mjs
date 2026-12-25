import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']){
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  const {pageLabels,indexCollector}=await import(new URL(dir+'/analyze.js',import.meta.url));
  function quote(head,first,foot=()=>'',at=50,end=750){
    const pages=Array.from({length:10},(_,n)=>({n,W:600,H:800,items:[
      {s:head(n),x:45,y:at,h:10,w:150},{s:'본문',x:45,y:240,h:12,w:90},{s:foot(n),x:65,y:end,h:10,w:150}
    ]}));
    const labels=pageLabels(pages), idx=indexCollector(pages);
    for(const page of pages) idx.add(page);
    assert.deepEqual(idx.finish().labels,labels);
    const rd=Object.assign(Object.create(Reader.prototype),{labels,o:{title:'판례평석',sourceLine:()=>'행정법연구'},copy(s){this.copied=s;}});
    rd.copyQuote('재량권',first,first+1);
    return rd.copied;
  }
  const start='재량권\n— 판례평석 · 행정법연구 · ';
  test(dir+' no invented high journal pages across explicit covers or a second publication',()=>{
    for(const title of ['부록 ','Appendix ','행정판례연구 ']){
      assert.equal(quote(n=>n<8?'행정법연구 '+(101+n):title+(n-7),7),start+'PDF 8–9쪽');
    }
    for(const title of ['ⅰ','표지','Cover']){
      assert.equal(quote(n=>n?'행정법연구 '+(100+n):title,0),start+'PDF 1–2쪽');
    }
  });
  test(dir+' a small page set on a larger sheet: its number is read where its own head or foot is, and no other number for it',()=>{
    const text=n=>'인용한 글 '+(n%3)+'면 참조.';
    assert.equal(quote(n=>n?'행정법연구 '+(100+n):'제목',1,text,180,640),start+'101–102쪽');
    assert.equal(quote(()=>'제목',1,n=>'- '+(101+n)+' -',180,640),start+'102–103쪽');
    for(const head of [n=>'제 '+(11+n)+' 조',n=>'각주 '+(41+n),n=>n<8?'행정법연구 '+(101+n):'부록 '+(n-7)]) assert.equal(quote(head,1,text,180,640),start+'PDF 2–3쪽');
  });
  test(dir+' distinguish running folios from chapter numbers on the same page',()=>{
    assert.equal(quote(n=>n<8?'행정법연구 '+(101+n):'부록 '+(n-7),7,n=>String(101+n)),start+'108–109쪽');
    assert.equal(quote(n=>n?String(n):'ⅰ',1),start+'1–2쪽');
    assert.equal(quote(n=>n?String(100+n):'Ⅰ',1),start+'101–102쪽');
  });
}
