import assert from 'node:assert/strict';
import {test} from 'node:test';

for (const dir of ['../1502','../0608','site/shelf']) {
  const A=await import(new URL(dir+'/analyze.js',import.meta.url));
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  function volume(header,footer=()=>'') {
    const pages=Array.from({length:8},(_,n)=>({n,W:600,H:800,items:[
      {s:header(n),x:40,y:50,h:10,w:150},{s:'본문',x:40,y:200,h:13,w:120},
      {s:footer(n),x:40,y:750,h:10,w:150}
    ]}));
    const labels=A.pageLabels(pages);
    const scan=A.indexCollector(pages);
    for(const p of pages)scan.add(p);
    assert.deepEqual(scan.finish().labels,labels);
    return Object.assign(Object.create(Reader.prototype),{labels,o:{title:'검토'},copy(s){this.output=s}});
  }
  test(dir+' do not cite a case, reporter, chapter or note as a journal folio',()=>{
    for(const name of ['대법원 2023수흐','2023수','대법원 2023 재수','註','판례','前揭論文','Footnote','Chapter','주해','주석','각주']) {
      const a=volume(n=>name+' '+(501+n));
      a.copyQuote('문장',7);
      assert.equal(a.output,'문장\n— 검토 · PDF 8쪽',name);
    }
    for (const name of ['U.S.','U. S.','S. Ct.','F.3d','F. Supp. 2d']) {
      assert.equal(volume(n=>(501+n)+' '+name+' 123').labels.confident,false,name);
      assert.equal(volume(n=>'123 '+name+' '+(501+n)).labels.confident,false,name);
    }
  });
  test(dir+' no inferred offset after a restart under the same running title',()=>{
    for (const head of [n=>'헌법학연구 '+(n<7?101+n:1),n=>(n<6?101+n:n-5)+' 공법연구',n=>n%2?'판례평석 '+(n<7?101+n:1):(101+n)+' 행정법연구']){
      const a=volume(head);
      assert.equal(a.passage('인용',7).source,'검토 · PDF 8쪽');
    }
  });
  test(dir+' preserve a valid page sequence next to unrelated marginal numbers in the other paper',()=>{
    const a=volume(n=>'대법원 2023수흐 '+(501+n),n=>'헌법학연구 '+(101+n));
    const b=volume(n=>n<7?'제도와 법 '+(601+n):'제도와 법 1');
    const c=volume(n=>n%2?'행정법연구 '+(101+n):(101+n)+' 판례평석',n=>'Footnote '+(201+n));
    for(const doc of [a,b,c,a,b]){
      doc.copyQuote('근거',6,7);
      assert.equal(doc.output,'근거\n— 검토 · '+(doc===b?'PDF 7–8쪽':'107–108쪽'));
    }
  });
}
