import {readFileSync} from 'node:fs';
// Public journal titles and publishers, with synthetic registration answers.
import test from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']){
  const load=key=>import(new URL(dir+'/pfind.js?grade='+key,import.meta.url));
  const row=(n,fields={})=>({id:'ART'+(300000000+n),t:'가상 논문 '+n,a:['김연구'],journal:'법학연구',publisher:'법학연구원',y:'2026',...fields});
  test(dir+' journal grades do not cross publishers, years or missing metadata',async()=>{
    const p=await load('namesakes'), pool=p.newPool();
    pool.add(p.partOf.kci(row(1,{grade:'KCI 등재후보'})),0);
    for(const [i,fields] of [{},{publisher:'한국법학회'},{y:'2025'},{publisher:''},{y:''}].entries()){
      pool.add(p.partOf.idx(row(i+2,fields)),i+1);
    }
    assert.deepEqual(pool.recs.map(p.gradeOf),['KCI 등재후보','KCI 등재후보','','','','']);
    pool.add(p.partOf.kci(row(3,{publisher:'한국법학회',grade:'등재'})),6);
    assert.deepEqual(pool.recs.map(p.gradeOf),['KCI 등재후보','KCI 등재후보','KCI 등재','','','']);
    assert.equal(p.gradeOf({grade:'등재'}),'KCI 등재');
    assert.equal(p.gradeOf({grade:'미등재'}),'');
  });
  test(dir+' contradictory grades stop inference but keep exact article answers',async()=>{
    const p=await load('conflict'),pool=p.newPool();
    for(const [i,grade] of ['등재','KCI 등재','등재후보','등재'].entries()){
      pool.add(p.partOf.kci(row(i,{grade})),i);
      assert.equal(p.gradeOf(row(9)),i<2?'KCI 등재':'');
    }
    assert.deepEqual(pool.recs.map(p.gradeOf),['KCI 등재','KCI 등재','KCI 등재후보','KCI 등재']);
  });
}

// A second paper can change a journal's inferred grade without touching the
// first paper's metadata. Repaint only if the displayed grade changed.
for(const dir of ['site/shelf','../1502','../0608']){
  test(dir+' late conflicting evidence removes an already displayed inferred grade',async()=>{
    const p=await import(new URL(dir+'/pfind.js?grade=late',import.meta.url));
    // (pieces of the 논문 검색 results' closure inside renderPapers, app-papers-find.js: not reachable from outside it)
    const src=readFileSync(new URL(dir+'/app-papers-find.js',import.meta.url),'utf8');
    const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
    const render=Function('pfind','list','v','ppRow','shelfTitles','jOf','kind',
      part('  const drawn = new Map();','  const onScreen =')+
      part('  let lastG = null, late = null','  const countText =')+
      part('  const repaint = () => {','  // papers that came after')+
      'return {rowsHtml,repaint};');
    const pool=p.newPool(), row=(i,grade)=>({id:'ART'+(300000000+i),t:'수록 논문 '+i,a:['연구자'],journal:'법학논총',publisher:'법학회',y:'2026',grade});
    const node={};
    let paints=0;
    const ui=render(p,{querySelector:()=>node},{g:()=>0,label:()=>''},r=>{paints++;return p.gradeOf(r)},()=>null,null,'ARTICLE');
    pool.add(p.partOf.kci(row(1,'등재')),0);
    pool.add(p.partOf.idx(row(2)),1);
    node.outerHTML=ui.rowsHtml([pool.recs[1]]);
    assert.equal(node.outerHTML,'KCI 등재');
    ui.repaint();assert.equal(paints,1);
    pool.add(p.partOf.kci(row(3,'등재후보')),2);
    ui.repaint();assert.equal(node.outerHTML,'');
    ui.repaint();assert.equal(paints,2);
  });
}
