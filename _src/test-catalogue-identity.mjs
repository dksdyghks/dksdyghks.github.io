// Local provider fixtures only. A DOI is an identity, not the resolver's query.
import assert from 'node:assert/strict';
import test from 'node:test';
for(const room of ['site/shelf','../1502','../0608']){
  const {newPool,partOf,kciParse} = await import(new URL(room+'/pfind.js',import.meta.url));
  const {doiKey,catalogueName} = await import(new URL(room+'/papers.js',import.meta.url));
  const t='행정법상 행정심판과 재판',a=['김연구'],id='ART900000001',doi='10.1234/Case(2).';
  const idx=partOf.idx({id,t,a,y:'2026',doi,fp:'1',lp:'25'});
  const kciOf=value=>partOf.kci(kciParse('<MetaData><record><articleInfo article-id="'+id+'"><article-title>'+t+'</article-title><doi>'+value+'</doi></articleInfo></record></MetaData>').rows[0]);
  test(room+' provider order does not split a DOI or leak resolver parameters into citations',()=>{
    for(const value of ['https://doi.org/'+doi+'?src=lib#p','http://dx.doi.org/10.1234%2FCase(2).','DOI：'+doi]){
      assert.equal(catalogueName(value),doi);
      for(const pair of [[idx,kciOf(value)],[kciOf(value),idx]]){
        const pool=newPool();
        pair.forEach((p,i)=>pool.add({...p},i));
        assert.equal(pool.recs.length,1);
        assert.equal(doiKey(pool.recs[0].doi),doi.toLowerCase());
      }
    }
    const escaped='10.1234/A%23B%3Fc%2520', url='https://doi.org/'+escaped+'?x=1';
    const xml='<MetaData><record><articleInfo><article-title>'+t+'</article-title><doi>'+url+'</doi></articleInfo></record></MetaData>';
    assert.equal(kciParse(xml).rows[0].doi,decodeURIComponent(escaped));
  });
  test(room+' a paper of the index without a number keeps its publisher where the journal shares its name',()=>{
    const pub=journal=>partOf.idx({t,a,y:'2001',journal,publisher:'가상연구소'}).publisher;
    assert.deepEqual(['Journal of Korean Law','법학연구','가상법학'].map(pub),['가상연구소','가상연구소','']);
  });
  test(room+' two KCI IDs with the same DOI stay two articles',()=>{
    const other={...idx,kci:'ART900000002'};
    const pool=newPool();
    [idx,other].forEach((p,i)=>pool.add({...p},i));
    assert.equal(pool.recs.length,2);
  });
}
