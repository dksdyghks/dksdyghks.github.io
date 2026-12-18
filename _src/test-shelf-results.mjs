// Exercise the shelf's actual scanner and rendering callbacks without account or network access.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appText } from './lib-app-source.mjs';

const paper = i => ({ id:String(i), name:'연구 '+i, text:{pages:['비례원칙과 선거제도']} });
function fixture(src, files) {
  const S = { index:{folders:[]}, q:'' }, document = {};
  let scans = 0, pending, focus;
  const paints = [];
  const c = {children:[], appendChild(x){this.children.push(x); x.parentNode=this; x.isConnected=true},
    replaceChildren(x){this.children.forEach(old=>old.remove()); this.appendChild(x)}};
  const el = () => ({nodes:{},classList:{add(){}},remove(){
    c.children=c.children.filter(x=>x!==this); this.isConnected=false; this.parentNode=null;
  }});
  const $ = (s,root=c._sv.root) => {
    assert.ok(root.innerHTML.includes(s.slice(1)),s);
    return root.nodes[s]??={hidden:true,textContent:''};
  };
  const env = {S,document,el,$,cases:{caseQuery:()=>null},laws:{courtQuery:()=>null,articleQuery:()=>null},
    naming:{HAS_HAN:/[一-龥]/,hangulize:s=>s,soft:s=>s},sorted:a=>a,liveFiles:()=>files,
    patchShelfRows(){},lazyThumbs(){},setAttr(){},setText:(el,s)=>el.textContent=s,
    markHits:async()=>[],printedOffsets:async()=>new Map(),fetchAllMarks:async()=>false,
    articleFinder:()=>null, texted:new Set(files.map(f=>f.id)), bundleTexts(){},
    textOf:async f=>{if(f.error) throw Error('unavailable'); return f.text},
    performance:{now:()=>0},setTimeout(){},esc:s=>s,fileRow:(f,h)=>h,
    patchList(list,items,key,html){
      if (list===c._sv?.root.nodes['.text-hits']) paints.push(items.length);
      list.children=items.map(r=>({id:key(r),html:html(r),querySelector:()=>({focus:()=>{focus=key(r)}})}));
    },
    track:promise=>{scans++;pending=promise}};
  const code = src.slice(src.indexOf('function findForm'),src.indexOf('/* An article asked'))
    +src.slice(src.indexOf('async function pageHits'),src.indexOf('/* A new device\'s page texts'));
  const render = Function(...Object.keys(env),'let bundling=null;const shared={fgUntil:0};\n'+code+
    '\nconst scan=pageHits;pageHits=(...args)=>track(scan(...args));return renderSearch;')(...Object.values(env));
  return {files,$,document,paints,rows:()=>$('.text-hits').children,focus:()=>focus,scans:()=>scans,
    async search(q){S.q=q; render(c); await pending}};
}

for (const dir of ['site/shelf','../1502','../0608']) {
  const src=appText(new URL(dir+'/app.js',import.meta.url));
  test(dir+' cached matches publish the first hit immediately and coalesce same-frame progress',async()=>{
    const h=fixture(src,Array.from({length:1200},(_,i)=>paper(i+1)));
    await h.search('비례원칙');
    assert.deepEqual(h.paints,[0,1,80]);
    assert.match(h.$('.text-more').textContent,/80 \/ 1200/);
    assert.equal(h.scans(),1);
  });
  test(dir+' expanded results stay accessible on redraw, stop at the last row and reset for a new query',async()=>{
    const h=fixture(src,Array.from({length:161},(_,i)=>paper(i+1)));
    await h.search('비례원칙');
    const more=h.$('.text-more');
    assert.equal(h.rows().length,80); assert.equal(more.hidden,false);
    h.document.activeElement=more; more.onclick();
    assert.equal(h.focus(),'81'); assert.equal(h.rows().length,160);
    await h.search('비례 원칙');
    assert.equal(h.scans(),1); assert.equal(h.rows().length,160);
    h.files.push(paper(162)); await h.search('비례원칙');
    assert.equal(h.rows().length,160);
    h.$('.text-more').onclick();
    assert.equal(h.rows().length,162); assert.equal(h.$('.text-more').hidden,true);
    assert.match(h.rows().at(-1).html,/data-open="162" data-page="0" data-q="비례원칙"/);
    assert.equal(h.scans(),2);
    await h.search('선거제도'); more.onclick();
    assert.equal(h.rows().length,80); assert.match(h.$('.text-more').textContent,/80 \/ 162/);
    await h.search('법치주의'); assert.equal(h.$('.text-more').hidden,true);
    assert.equal(h.$('.text-none').textContent,'본문에서 찾지 못했습니다');
  });
  test(dir+' missing text is distinct from no match and a new search recovers',async()=>{
    const h=fixture(src,[{...paper(1),error:true},{...paper(2),text:null},{...paper(3),text:{pages:[]}}]);
    await h.search('비례원칙');
    assert.match(h.$('.text-n').textContent,/3편 미확인/);
    assert.doesNotMatch(h.$('.text-none').textContent,/찾지 못/);
    h.files[0].error=false;
    await h.search('법치주의');
    assert.match(h.$('.text-n').textContent,/2편 미확인/);
    assert.match(h.$('.text-none').textContent,/확인한 본문/);
    await h.search('비례원칙');
    assert.equal(h.rows().length,1); assert.equal(h.$('.text-none').hidden,true);
    assert.match(h.$('.text-n').textContent,/1개 파일 · 2편 미확인/);
  });
}
