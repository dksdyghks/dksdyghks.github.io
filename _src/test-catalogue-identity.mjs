// Local provider fixtures only. A DOI is an identity, not the resolver's query.
import assert from 'node:assert/strict';
import test from 'node:test';
for(const room of ['site/shelf','../1502','../0608']){
  const {newPool,partOf,kciParse} = await import(new URL(room+'/pfind.js',import.meta.url));
  const {doiKey,catalogueName} = await import(new URL(room+'/papers.js',import.meta.url));
  const t='행정법상 행정심판과 재판',a=['김연구'],id='ART900000001',doi='10.1234/Case(2).';
  const idx=partOf.idx({id,t,a,y:'2026',doi,fp:'1',lp:'25'});
  const link='https://example.invalid/a.pdf';
  const so=(DOI,add={})=>partOf.so({Title:t,Author:a[0],Pubyear:'2026',FulltextURL:link,DOI,...add});
  const check=(one,two,merge)=>{
    for(const pair of [[one,two],[two,one]]){
      const pool=newPool();
      pair.forEach((p,i)=>pool.add({...p},i));
      assert.equal(pool.recs.length,merge?1:2);
      const row=pool.recs.find(r=>r.kci===id);
      assert.equal(row.so?.full,merge?link:undefined);
      if(merge) assert.equal(doiKey(row.doi),doi.toLowerCase());
    }
  };
  test(room+' provider order does not split a DOI or leak resolver parameters into citations',()=>{
    for(const value of ['https://doi.org/'+doi+'?src=lib#p','http://dx.doi.org/10.1234%2FCase(2).','DOI：'+doi]){
      assert.equal(catalogueName(value),doi);
      check(idx,so(value),true);
      const xml='<MetaData><record><articleInfo article-id="'+id+'"><article-title>'+t+'</article-title><doi>'+value+'</doi></articleInfo></record></MetaData>';
      check(partOf.kci(kciParse(xml).rows[0]),so(doi),true);
    }
    const escaped='10.1234/A%23B%3Fc%2520';
    const pool=newPool(), url='https://doi.org/'+escaped+'?x=1';
    pool.add(so(url),0);
    pool.add({...idx,doi:escaped},1);
    assert.equal(pool.recs.length,1);
    assert.equal(pool.recs[0].doi.split('/').map(encodeURIComponent).join('/'),escaped);
    const xml='<MetaData><record><articleInfo><article-title>'+t+'</article-title><doi>'+url+'</doi></articleInfo></record></MetaData>';
    assert.equal(kciParse(xml).rows[0].doi,decodeURIComponent(escaped));
  });
  test(room+' a later second KCI ID with the same DOI also separates the ambiguous PDF',()=>{
    const other={...idx,kci:'ART900000002'}, pdf=so('https://doi.org/'+doi+'?src=lib');
    for(const pair of [[idx,other,pdf],[idx,pdf,other],[pdf,idx,other]]){
      const pool=newPool();
      pair.forEach((p,i)=>pool.add({...p},i));
      assert.equal(pool.recs.length,3);
      assert.ok(pool.recs.every(r=>!r.kci || !r.so));
      assert.equal(pool.recs.find(r=>!r.kci).so.full,link);
    }
  });
  test(room+' conflicting fields and composite DOI never borrow the full text',()=>{
    for(const other of ['10.1234/Case(2)',doi+';10.1234/other','https://doi.org/'+doi+'?src=x;10.1234/other',
      'https://doi.org/'+doi+'%23appendix','https://doi.org.invalid/'+doi]){
      check(idx,so(other),false);
    }
    const url='https://doi.org/'+doi+'?src=lib';
    check(idx,so(url,{PageInfo:'30-39'}),false);
    check(idx,so(url,{Author:'이연구'}),false);
    check(idx,{...idx,kci:'ART900000002',doi:url},false);
  });
}
