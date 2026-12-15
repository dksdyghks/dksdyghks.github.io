import { test } from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {Reader} = await import(new URL(dir+'/reader.js',import.meta.url));
  const A = await import(new URL(dir+'/analyze.js',import.meta.url));

  function fixture(left,right,{offset=100,confident=true,scheme='header',y=[.95,.05]}={}) {
    const reader=Object.assign(Object.create(Reader.prototype),{A,labels:{offset,confident,scheme},o:{title:'처분'}});
    const parts=[left,right].map((row,n)=>{
      const spans=row.map(textContent=>({firstChild:{},textContent}));
      const tl={}, edges=spans.map((sp,left)=>({sp,left,y:y[n],h:.02}));
      const body={firstChild:{},textContent:row.join(' ')};
      const p={n,tl,bodySz:{tl,edges}};
      return {p,keep:new Set([body,...spans]),body,spans};
    });
    return {parts,reader};
  }
  test(dir+' cross-page selections omit matching folios and keep identical words in the body',()=>{
    for(const [a,b,y] of [
      [['공법연구 101'],['102 공법연구']],
      [['Public Law Review','101'],['102','Public Law Review']],
      [['행정법연구 101'],['102 헌법과재량'],[.05,.05]],
      [['101'],['102']], [['— １０１ —'],['— １０２ —']]
    ]){
      const {reader,parts}=fixture(a,b,{y});
      reader.omitRangeFolios(parts,{});
      for(const q of parts)assert.deepEqual([...q.keep],[q.body]);
    }
  });
  test(dir+' protect legal citations, uncertain numbering, missing pages and explicit title selections',()=>{
    for (const c of ['헌법 제','재판의 전제성','대법원 2024두','410 U.S.','Article','§','Case C-','참고 공법연구','See Public Law Review','선거에 관한 연구']){
      const {reader,parts}=fixture([c+' 101'],[c+' 102']);
      reader.omitRangeFolios(parts,{});
      assert.deepEqual(parts.map(q=>q.keep.size),[2,2],c);
    }
    for(const opts of [{offset:99},{confident:false},{end:true},{gap:true},{stale:true}]) {
      const {reader,parts}=fixture(['공법연구 101'],['102 공법연구'],opts);
      if(opts.gap)parts[1].p.n=2;
      if(opts.stale)parts[0].p.tl={};
      reader.omitRangeFolios(parts,opts.end?{endContainer:parts[1].spans[0].firstChild}:{});
      assert.deepEqual(parts.map(q=>q.keep.size),[2,2]);
    }
  });
  test(dir+' store a wrapped DOI once, without consuming a normal superscript on the following page',()=>{
    const {reader}=fixture([],[]);
    reader.rangeParts=arr=>arr.map((sub,n)=>({p:{n},sub}));
    reader.rectsFor=()=>[[.1,.2,.3,.1]];
    reader.rangeText=sub=>sub;
    const saved=parts=>reader.marksFromRange(parts,'hl','#ffe').map(m=>m.text);
    assert.deepEqual(saved(['참조 10.1234/law-','review.12']),['참조 10.1234/law-','review.12']);
    assert.deepEqual(saved(['판례 참조.','review.12']),['판례 참조.','review.']);
  });
}
