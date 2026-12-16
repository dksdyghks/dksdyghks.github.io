import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {feed,view,partOf} = await import(new URL(dir+'/pfind.js',import.meta.url));
  function fixture(q, sort='rel') {
    const f=feed(q,'ARTICLE'), v=view(f,sort,'',[]), asked=[];
    for(const s of v.srcs) s.state='ok';
    f.pull=s=>{ asked.push(s); s.state='busy'; };
    const add=(t,id,related=true)=>{
      const p=partOf.idx({t,id:'ART'+id,journal:'공법연구',a:['연구자'],y:2026});
      f.pool.add({...p,relax:related},f.seq++);
      return f.pool.recs.find(r=>r.kci===p.kci);
    };
    return {v,asked,add};
  }
  test(dir+' related terms wait only for the local index, stay separate and yield to exact returns',()=>{
    const {v,asked,add}=fixture('선관위');
    v.srcs.find(s=>s.base==='nanet').state='busy';
    const idx=v.srcs.find(s=>s.base==='idx');
    idx.state='busy';
    assert.equal(v.relax(),false);
    idx.state='ok';
    assert.equal(v.relax(),true);
    assert.deepEqual(asked.map(s=>[s.base,s.opts.rq]),[['idx','선거관리위원회']]);
    const t='선거관리위원회의 구성', r=add(t,1);
    assert.ok(v.keep(r));
    assert.equal(v.lv(r),1);
    assert.equal(add(t,1,false),r);
    assert.equal(v.lv(r),0);
    assert.equal(v.relax(),false);
  });
  test(dir+' preserve middle-dot title matches without turning a synonym into an exact term',()=>{
    const {v,asked,add}=fixture('처분사유 추가변경');
    assert.ok(v.relax());
    assert.ok(asked.some(s=>/추가[ ·]변경/.test(s.opts.rq)));
    for (const [i,t] of ['처분사유 추가·변경의 허용기준','취소소송에 있어서 처분사유의 추가·변경'].entries()) {
      const hit=add(t,i+1);
      assert.ok(v.keep(hit));
      assert.equal(v.lv(hit),0);
    }
    assert.equal(v.keep(add('공소장변경의 한계',3)),false);
    const other=fixture('비례원칙');
    assert.ok(other.v.relax());
    const r=other.add('비례의 원칙',4);
    assert.ok(other.v.keep(r));
    assert.equal(other.v.lv(r),1);
  });
  test(dir+' a first-page network error cannot hide local matches or transfer them to a journal as exact hits',()=>{
    const {v,add}=fixture('중앙선관위');
    for(const s of v.srcs) {
      if(s.base==='idx') { s.more=false; s.page=1; }
      else { s.state='err'; s.err=Error('offline'); }
    }
    assert.ok(v.relax());
    const r=add('중앙선거관리위원회의 권한',1);
    assert.deepEqual(v.avail(),[r]);
    assert.equal(v.count().exact,0);
    assert.equal(v.count().sim,1);
    assert.equal(view(v.f,'new','',[]).keep(r),false);
    assert.equal(view(v.f,'rel','공법연구',[]).keep(r),false);
    const lib=v.srcs.find(s=>s.base==='nanet');
    assert.equal(v.live(lib),true);
    lib.state='busy';
    assert.deepEqual(v.avail(),[]);
  });
  test(dir+' whole issues instead of fragments, without removing specific related work',()=>{
    for (const [q,t,unrelated] of [
      ['법률상 이익','경업자소송의 원고적격','법률상 신고의무'],
      ['신뢰 보호 원칙','행정상 신뢰보호','소비자 보호의 원칙'],
      ['재량권 일탈 남용','재량권 행사의 한계','권리 남용'],
      ['선거운동의 자유','선거일 선거운동 규제','직업의 자유'],
      ['비례의원칙','과잉금지원칙 검토','명확성 원칙']
    ]) {
      const {v,asked,add}=fixture(q);
      assert.ok(v.relax(),q);
      assert.ok(asked.length>0 && asked.every(s=>s.base==='idx'&&s.opts.relax));
      const r=add(t,1);
      assert.ok(v.keep(r),q);
      assert.equal(v.lv(r),1);
      assert.equal(v.keep(add(unrelated,2)),false,q);
    }
  });
  test(dir+' never broaden article numbers, dockets, DOI links or explicit queries',()=>{
    for (const q of ['헌법 제37조','대법원 2018두12345 판결','헌재 2004헌마554','doi: 10.1234/abcd.123','"과잉금지원칙"','법률상 이익 -취소']) {
      const {v,asked}=fixture(q);
      assert.equal(v.relax(),false,q);
      assert.equal(asked.length,0);
    }
  });
  test(dir+' no extra work for ten direct hits or a failed index',()=>{
    const {v,asked,add}=fixture('원고적격','new');
    const idx=v.srcs.find(s=>s.base==='idx');
    idx.state='err';
    assert.equal(v.relax(),false);
    idx.state='ok';
    for(let i=0;i<10;i++) add('원고적격 연구 제'+i+'편',i,false);
    assert.equal(v.relax(),false);
    assert.equal(asked.length,0);
  });
}
