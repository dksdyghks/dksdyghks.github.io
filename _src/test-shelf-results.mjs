// Exercise the shelf's actual scanner and rendering callbacks without account or network access.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

const paper = i => ({ id:String(i), name:'연구 '+i, text:{pages:['비례원칙과 선거제도']} });
// The shelf's 검색 (app-search.js renderSearch and its scanner pageHits) as shipped; the shelf, its list and texts are played.
async function fixture(dir, files, phone = false) {
  const S = { index:{folders:[]}, q:'' }, document = {};
  let scans = 0, pending, focus;
  const paints = [], waits = [];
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
    patchShelfRows(){},lazyThumbs(){},boxWait:on=>waits.push(on),setAttr(){},setText:(el,s)=>el.textContent=s,paint:(el,h)=>{el.html=h},narrow:()=>phone,sortBtn:()=>'<정렬>',
    markHits:async()=>[],printedOffsets:async()=>new Map(),fetchAllMarks:async()=>false,
    texted:new Set(files.map(f=>f.id)), bundleTexts(){},
    textOf:async f=>{if(f.error) throw Error('unavailable'); return f.text},
    performance:{now:()=>0},setTimeout(){},esc:s=>s,fileRow:(f,h)=>h,shared:{fgUntil:0},
    patchList(list,items,key,html){
      if (list===c._sv?.root.nodes['.text-hits']) paints.push(items.length);
      list.children=items.map(r=>({id:key(r),html:html(r),querySelector:()=>({focus:()=>{focus=key(r)}})}));
    }};
  // (each scan pageHits starts is counted, and awaited by search)
  const track=scan=>(...args)=>{scans++;return pending=scan(...args)};
  const render=(await loadShelf(new URL(dir,import.meta.url),'app-search.js',env,{swapDeclared:true,wrap:{pageHits:track}})).renderSearch;
  return {S,files,$,document,paints,waits,rows:()=>$('.text-hits').children,focus:()=>focus,scans:()=>scans,
    async search(q){S.q=q; render(c); await pending}};
}

for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' the names found: on a phone 정렬 stands at their heading, from a small tablet up it is in the head',async()=>{
    for (const phone of [true,false]) {
      const h=await fixture(dir,[],phone); await h.search('선거'); const at=h.$('.name-h').html;
      assert.equal(at,'<h2 class="sec-h">이름</h2>'+(phone?'<정렬>':''));
    }
  });
  test(dir+' cached matches publish the first hit immediately and coalesce same-frame progress',async()=>{
    const h=await fixture(dir,Array.from({length:1200},(_,i)=>paper(i+1)));
    await h.search('비례원칙');
    assert.deepEqual(h.paints,[0,1,80]);
    assert.match(h.$('.text-more').textContent,/80 \/ 1200/);
    assert.deepEqual([h.waits[0],h.waits.at(-1)],[true,false],'the glass beats until every paper is read');
    assert.equal(h.scans(),1);
  });
  test(dir+' expanded results stay accessible on redraw, stop at the last row and reset for a new query',async()=>{
    const h=await fixture(dir,Array.from({length:161},(_,i)=>paper(i+1)));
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
    assert.equal(h.$('.text-none').textContent,'본문 검색 결과가 없습니다');
  });
  test(dir+' missing text is distinct from no match and a new search recovers',async()=>{
    const h=await fixture(dir,[{...paper(1),error:true},{...paper(2),text:null},{...paper(3),text:{pages:[]}}]);
    await h.search('비례원칙');
    assert.match(h.$('.text-n').textContent,/3편 미확인/);
    assert.doesNotMatch(h.$('.text-none').textContent,/검색 결과가 없/);
    h.files[0].error=false;
    await h.search('법치주의');
    assert.match(h.$('.text-n').textContent,/2편 미확인/);
    assert.match(h.$('.text-none').textContent,/확인한 본문/);
    await h.search('비례원칙');
    assert.equal(h.rows().length,1); assert.equal(h.$('.text-none').hidden,true);
    assert.match(h.$('.text-n').textContent,/1개 파일 · 2편 미확인/);
  });
  // (the 2nd and 3rd place of a page, one the shelf passes over between them: 제10조 is not 제1조)
  test(dir+' a passage pressed opens the paper at that very passage, not at the page\'s first',async()=>{
    const pages=['머리말','헌법 제10조의 첫 곳. 헌법 제1조의 둘째 곳과 비례원칙 하나, 비례 원칙 둘, 셋째 비례원칙. 다시 헌법 제1','비례원칙 끝'];
    const h=await fixture(dir,[{...paper(1),text:{pages}}]), {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
    const land=async(q,page,nth)=>{
      const parts={}, r=Object.assign(Object.create(Reader.prototype),{pages:[],root:{classList:{contains:()=>false},querySelectorAll:()=>[]},$:(k)=>parts[k]??={setAttribute(){},removeAttribute(){},insertAdjacentHTML(){}},current:()=>({page:0}),pageTexts:async()=>pages,pageName:String,gotoHit(i){this.hitI=i}});
      await r.find(q,page,false,nth); const x=r.hits[r.hitI]; return [x.page,(x.snip+x.word+x.after).replace(/\s+/g,' ')];
    };
    for (const [q,n] of [['비례원칙',3],['헌법 제1',2]]) {
      await h.search(q); const html=h.rows()[0].html, snips=[...html.matchAll(/data-page="(\d+)" data-q="([^"]*)"(?: data-nth="(\d+)")?><em>[^<]*<\/em>…([^<]*)<mark>([^<]*)<\/mark>([^<]*)…/g)];
      assert.equal(snips.length,n,q);
      const seen=new Set();
      for (const [,page,words,nth,a,w,b] of snips) { const [at,said]=await land(words,Number(page),Number(nth)); assert.equal(at,Number(page)); assert.ok(said.includes((a.slice(-12)+w+b.slice(0,12)).replace(/\s+/g,' ')),a+w+b+' ≠ '+said); seen.add(page+said); }
      assert.equal(seen.size,n,'each its own place');
    }
    // the page as the reader reads it now has the columns the other way round from the texts kept: the same place all the same
    const {ReaderFind}=await import(new URL(dir+'/reader-find.js',import.meta.url));
    const old=['왼쪽 단의 비례원칙은 엄격하다. 앞의 글 참조.','오른쪽 각주의 비례원칙은 느슨하다. 앞의 글 참조.','오른쪽 단의 비례원칙은 다르다. 앞의 글 참조.'], now=[old[0],old[2],old[1]];
    const ring=(kept,drawn,q,i)=>{
      const places=(T,key)=>{const out=[]; for(let a=T.indexOf(key);a>=0;a=T.indexOf(key,a+1)) out.push({a,b:a+key.length-1,page:0,snip:T.slice(Math.max(0,a-28),a),after:T.slice(a+key.length,a+key.length+40)}); return Object.assign(out,{T})};
      const hitList=places(drawn,q); let at=null;
      const boxes=hitList.map((x,n)=>({dataset:{h:n},classList:{toggle(_,on){if(on)at=drawn.slice(0,x.a).split('.').at(-1).trim()}}}));
      ReaderFind.prototype.markCur.call({hits:places(kept,q)},{n:0,hitList,el:{querySelectorAll:()=>boxes}},i); return at;
    };
    assert.deepEqual([0,1,2].map(i=>ring(old.join(' '),now.join(' '),'비례원칙',i)),['왼쪽 단의','오른쪽 각주의','오른쪽 단의']);
    assert.deepEqual([0,1,2].map(i=>ring('앞의 글. 앞의 글. 앞의 글.','앞의 글. 앞의 글. 앞의 글.','앞의 글',i)).length,3);
    // (a page of which no such place is known any more: its first, as before)
    assert.equal((await land('비례원칙',1,9))[0],1);
  });
}
