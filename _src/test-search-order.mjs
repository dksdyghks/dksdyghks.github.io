// Synthetic search responses only. No calls to any data provider.
import test from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502','../0608']) {
  const {newPool,partOf} = await import(new URL(dir+'/pfind.js',import.meta.url));
  const t='행정법상 재량통제의 한계', author='김연구', journal='법학연구', publisher='가대학교 법학연구소';
  const id='ART900000001', other='ART900000002', y='2026', doi='10.1234/example';
  const page='https://example.invalid/abstract', full='https://example.invalid/article.pdf';
  const idx = fields => partOf.idx({id,t,a:[author],journal,publisher,y,fp:'11',lp:'35',...fields});
  const so = fields => partOf.so({Title:t,Author:author,JournalName:journal,Publisher:publisher,
    Pubyear:y,PageInfo:'11-35',CN:'S1',FulltextURL:full,...fields});
  const merge = (...parts) => {
    const pool = newPool();
    parts.forEach((p,i)=>pool.add({...p},i));
    return pool.recs;
  };
  test(dir+' delayed full text supplements a ScienceON landing page in either order',()=>{
    const first=so({ContentURL:page,FulltextURL:''}), last=so();
    for(const order of [[first,last],[last,first]]) {
      const rows=merge(idx(),...order);
      assert.equal(rows.length,1);
      assert.deepEqual(rows[0].so,{cn:'S1',full,page});
    }
    assert.equal(first.so.full,'');
    assert.equal(last.so.page,'');
    assert.equal(merge(so(),so({CN:'S2'})).length,2);
  });
  test(dir+' avoid assigning foreign full text to a namesake journal or different issue',()=>{
    for(const [a,b] of [
      [idx(),so({Publisher:'나대학교 법학연구소'})],
      [idx(),so({PageInfo:'11-56'})],
      [idx({doi}),so({DOI:doi,Pubyear:'2020'})],
      [idx({doi}),so({DOI:doi,Title:'선거관리위원회와 권력분립',Author:'이연구'})],
      [idx({doi}),so({DOI:doi,Publisher:'나대학교 법학연구소'})],
      [idx({doi}),so({DOI:doi,PageInfo:'99-112'})],
      [idx({t:t+' - 미국 제도를 중심으로 -'}),so({Title:t+' - 미국 제도에 대한 비판 -'})]
    ]) {
      for(const order of [[a,b],[b,a]]) {
        const rows=merge(...order);
        assert.equal(rows.length,2);
        assert.equal(rows.find(r=>r.kci===id).so,undefined);
        assert.equal(rows.find(r=>!r.kci).so.full,full);
      }
    }
    for(const Publisher of ['가대 법학연구소','가 대학교 법학 연구소','GA Law Institute']) {
      assert.equal(merge(idx(),so({Publisher})).length,1);
    }
  });
  test(dir+' later source goes to the matching year or stays separate if ambiguous',()=>{
    const a=idx(), b=idx({id:other,y:'2025'});
    for(const first of [[a,b],[b,a]]) {
      const hits=merge(...first,so({Pubyear:'2025'}));
      assert.equal(hits.length,2);
      assert.equal(hits.find(r=>r.so).kci,other);
    }
    for(const [second,source] of [
      [idx({id:other,a:['이연구']}),so({Author:'',Abstract:'다른 원문의 초록'})],
      [idx({id:other,fp:'51',lp:'75'}),so({PageInfo:'',Abstract:'다른 원문의 초록'})]
    ]) for(const first of [[a,second],[second,a]]) {
      for (const order of [[...first,source],[source,...first],[first[0],source,first[1]]]) {
        const hits=merge(...order,source);
        assert.equal(hits.length,3);
        assert.ok(hits.filter(r=>r.kci).every(r=>!r.so && !r.ab));
        assert.equal(hits.find(r=>!r.kci).so.full,full);
      }
    }
  });
}
