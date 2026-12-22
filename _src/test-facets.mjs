import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502','../0608']) {
  const path=name=>new URL(dir+'/'+name+'.js', import.meta.url);
  const p=await import(path('pfind'));
  test(dir+' filter totals combine publishers within one answer, never across repeated sorts',()=>{
    const f=p.feed('헌법 중복발행기관','ARTICLE');
    const orig=[['법학논총',14],['법학논총',8],['법학연구',3],['법학연구',4],['법학연구',2],['공법연구',2]];
    for(const sort of ['rel','new','cited']){
      const v=p.view(f,sort,'',[]);
      for(const s of v.srcs)if(s.base==='idx')s.jf=orig;
      const facets=p.journalsOf(f,()=>false);
      assert.deepEqual(facets,[{name:'법학논총',n:22},{name:'법학연구',n:9},{name:'공법연구',n:2}]);
    }
  });
  test(dir+' selected journal total counts disjoint publisher partitions once, alongside overlapping API totals',()=>{
    const f=p.feed('법학연구','ARTICLE');
    const journals=[['법학연구','법학연구소',52],['법학연구','법학연구원',39],['법학연구','한국법학회',32],['헌법학연구','한국헌법학회',81]];
    const v=p.view(f,'cited','법학연구',[...journals,...journals]);
    assert.equal(v.srcs.filter(s=>s.base==='idx' && s.opts.journal).length,3);
    for(const s of v.srcs){
      const j=journals.find(([name,pub])=>s.opts.journal===name+'\u0001'+pub);
      Object.assign(s,{page:1,state:'ok',total:j?j[2]:750});
    }
    assert.equal(v.count().n,123);
    // (KCI's gate knows no journal: its one title question is never counted as this journal's)
    assert.ok(!v.srcs.some(s=>s.base==='kci'&&s.opts.journal));
  });
}
