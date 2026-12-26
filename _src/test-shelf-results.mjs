// Exercise the shelf's actual scanner and rendering callbacks without account or network access.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

const paper = i => ({ id:String(i), name:'연구 '+i, text:{pages:['비례원칙과 선거제도']} });
// The shelf's 검색 (app-search.js renderSearch and its scanner pageHits) as shipped; the shelf, its list and texts are played.
async function fixture(dir, files, phone = false, more = {}) {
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
    naming:{HAS_HAN:/[一-龥]/,hangulize:s=>s,soft:s=>s,brief:s=>s},sorted:a=>a,liveFiles:()=>files,
    infoOf:f=>f.paper,folderPath:id=>S.index.folders.filter(f=>f.id===id),patchShelfRows(list,folders,found){list.children=[...folders,...found].map(f=>({name:f.name,querySelector:()=>({focus:()=>{focus=f.name}})}))},lazyThumbs(){},boxWait:on=>waits.push(on),setAttr(){},setText:(el,s)=>el.textContent=s,paint:(el,h)=>{el.html=h},narrow:()=>phone,sortBtn:()=>'<정렬>',
    markHits:async()=>[],printedOf:(_,o)=>o,printedOffsets:async()=>new Map(),fetchAllMarks:async()=>false,
    texted:new Set(files.map(f=>f.id)), bundleTexts(){},
    textOf:async f=>{if(f.error) throw Error('unavailable'); return f.text},
    performance:{now:()=>0},setTimeout(){},esc:s=>s,fileRow:(f,h)=>h,shared:{fgUntil:0},
    patchList(list,items,key,html){
      if (list===c._sv?.root.nodes['.text-hits']) paints.push(items.length);
      list.children=items.map(r=>({id:key(r),html:html(r),querySelector:()=>({focus:()=>{focus=key(r)}})}));
    },...more};
  // (each scan pageHits starts is counted, and awaited by search)
  const track=scan=>(...args)=>{scans++;return pending=scan(...args)};
  const m=await loadShelf(new URL(dir,import.meta.url),'app-search.js',env,{swapDeclared:true,wrap:{pageHits:track}}), render=m.renderSearch;
  return {m,S,files,$,document,paints,waits,names:()=>$('.name-hits').children.map(x=>x.name),rows:()=>$('.text-hits').children,focus:()=>focus,scans:()=>scans,
    async search(q){S.q=q; render(c); await pending}};
}

for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' the names found stand under their heading alone: 정렬 is in the head, on a phone too',async()=>{
    for (const phone of [true,false]) {
      const h=await fixture(dir,[],phone); await h.search('선거'); const at=h.$('.name-h').html;
      assert.equal(at,'<h2 class="sec-h">이름</h2>');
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
    assert.equal(h.$('.find-none').hidden,false); assert.equal(h.$('.text-h').hidden,true);
  });
  test(dir+' missing text is distinct from no match and a new search recovers',async()=>{
    const h=await fixture(dir,[{...paper(1),error:true},{...paper(2),text:null},{...paper(3),text:{pages:[]}}]);
    await h.search('비례원칙');
    assert.equal(h.$('.none-said').textContent,'책장에 ‘비례원칙’ 검색 결과가 없습니다. 본문 3개는 확인하지 못했습니다.');
    h.files[0].error=false;
    await h.search('법치주의');
    assert.match(h.$('.none-said').textContent,/본문 2개는/);
    await h.search('비례원칙');
    assert.equal(h.rows().length,1); assert.equal(h.$('.find-none').hidden,true);
    assert.equal(h.$('.text-n').textContent,'파일 1개 · 2개 미확인');
    await h.search('연구 2'); assert.equal(h.$('.text-n').textContent,'2개 미확인','never 없음 while a text is not read');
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

/* ---------- 이름: every word asked, in any order, wherever the shelf knows the paper by it ---------- */
const kept=(name,journal,issue,date,o={})=>({id:name,name:name+'.pdf',folder:null,paper:{journal,society:'',issue,date},...o});
const SHELF=()=>[
  kept('강예시_권한쟁의심판의 적법요건','공법연구','제51집 제3호','2023-02',{title:'권한쟁의심판의 적법요건 – 국가기관 상호간을 중심으로 –'}),
  kept('남예시_행정절차와 의견청취','행정법연구','제63호','2020-11'),
  kept('도예시·류예시_표현의 자유와 사전검열','헌법학연구','제28권 제4호','2022-12',{authors:'도예시·류예시·백예시'}),
  kept('문예시_憲法裁判所의 權限爭議審判','公法硏究','제12집','1998',{folder:'f1'}),
  kept('류예시_수사·기소의 분리','형사법연구','제35권 제1호','2023-03'),
  {id:'raw',name:'스캔 자료 1.pdf',folder:'f1'},
];
const FOLDERS=[{id:'f1',name:'헌법재판'},{id:'f2',name:'버린 폴더 권한쟁의',trashed:5}];
const [KANG,NAM,DO,MUN,RYU,RAW]=['강예시_권한쟁의심판의 적법요건','남예시_행정절차와 의견청취','도예시·류예시_표현의 자유와 사전검열','문예시_憲法裁判所의 權限爭議審判','류예시_수사·기소의 분리','스캔 자료 1'];
// question → what is found, in order
const ASKED=[
  ['권한쟁의',[KANG,MUN]], ['적법요건',[KANG]], ['적법 요건',[KANG]], ['권한쟁의심판의 적법요건',[KANG]], ['권한쟁의심판 강예시',[KANG]],
  ['적법요건 권한쟁의',[KANG]], ['강예시 2023',[KANG]], ['2023 권한쟁의',[KANG]], ['국가기관 상호간',[KANG]], ['공법연구',[KANG,MUN]],
  ['공법연구 권한쟁의',[KANG,MUN]], ['행정법연구 제63호',[NAM]], ['강예시, “권한쟁의심판의 적법요건”',[KANG]], ['류예시 검열',[DO]], ['류예시',[DO,RYU]],
  ['헌법재판소',[MUN]], ['憲法裁判所',[MUN]], ['수사 기소',[RYU]], ['헌법재판',['헌법재판',MUN,RAW]], ['스캔 헌법재판',[RAW]], ['강예시 의견청취',[]], ['표현의 자유 2021',[]], ['백예시 표현',[DO]],
];
for (const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' 이름 finds a paper by any of its words, in its name, whole title, journal line, year or folder, and loses nothing it found',async()=>{
    const naming=await import(new URL(dir+'/naming.js',import.meta.url)), h=await fixture(dir,SHELF(),false,{naming}); h.S.index.folders=FOLDERS;
    for (const [q,found] of ASKED) {
      await h.search(q); assert.deepEqual(h.names().map(n=>n.replace(/\.pdf$/,'')),found,q);
      const whole=h.m.findKey(q);   // (a name that has the question whole, spaces aside, is always among them)
      for (const f of h.files) { const n=h.m.findForm(f.name); if (n.flat.includes(h.m.keyFor(whole,n))) assert.ok(h.names().includes(f.name),q+' / '+f.name); }
      assert.match(h.$('.name-h').html,found.length?new RegExp('이름 <span class="sec-n">'+found.length+'개<'):/이름<\/h2>/);
    }
    // the same letters asked as other words: nothing is read again, the names are
    await h.search('강예시2023'); const n=h.scans(); assert.deepEqual(h.names(),[]); await h.search('강예시 2023'); assert.equal(h.names().length,1); assert.equal(h.scans(),n);
  });
  test(dir+' 이름: first the names with the question as typed, then with all its words, then the papers known by them otherwise',async()=>{
    const h=await fixture(dir,[kept('강예시_가상의 글','선거 제도 연구','','2020'),kept('남예시_제도와 선거','가상논총','','2020'),kept('도예시_선거 제도','가상논총','','2020')]);
    await h.search('선거 제도'); assert.deepEqual(h.names().map(n=>n.slice(0,3)),['도예시','남예시','강예시']);
  });
  test(dir+' 이름 shows ten and the rest at 더 보기, and keeps to that while the question stands',async()=>{
    const h=await fixture(dir,Array.from({length:12},(_,i)=>({...paper(i+1),text:null}))), more=h.$; await h.search('연구');
    assert.equal(h.names().length,10); assert.equal(more('.name-more').textContent,'더 보기 · 10 / 12개'); assert.equal(more('.name-more').hidden,false);
    h.document.activeElement=more('.name-more'); more('.name-more').onclick();
    assert.equal(h.names().length,12); assert.equal(more('.name-more').hidden,true); assert.equal(h.focus(),'연구 11');
    await h.search('연 구'); assert.equal(h.names().length,12); await h.search('연구 1'); assert.equal(h.names().length,4); await h.search('연구'); assert.equal(h.names().length,10);
  });
  test(dir+' nothing found, by name, in the texts or among the marks, is said once, with the way to 논문 검색; no heading stands over nothing',async()=>{
    let marks=[]; const h=await fixture(dir,[paper(1)],false,{markHits:async()=>marks,pageLabel:(id,p)=>p+1+'쪽',paperGo:q=>went.push(q)}), went=[], seen=()=>['.name-h','.text-h','.find-none'].map(s=>!h.$(s).hidden);
    await h.search('비례원칙'); assert.deepEqual(seen(),[false,true,false]);
    await h.search('없는 말'); assert.deepEqual(seen(),[false,false,true]); h.$('.to-papers').onclick(); assert.deepEqual(went,['없는 말']);
    await h.search('연구 1'); assert.deepEqual(seen(),[true,true,false]); assert.equal(h.$('.text-n').textContent,'없음');
    marks=[{f:h.files[0],snips:[{m:{id:'x',p:0,color:'#fff'},a:'',w:'밑줄',b:''}]}]; await h.search('밑줄'); await new Promise(r=>setImmediate(r)); assert.deepEqual(seen(),[false,true,false]);
    marks=[]; await h.search('갸'); assert.match(h.$('.none-said').textContent,/‘갸’.*두 글자부터 검색합니다/,'one letter: the texts are not asked');
  });
  test(dir+' 내 표시 has the memos too: each by its page, opened at its place',async()=>{
    const f=paper(1), room='9', readCards=(await import(new URL(dir+'/memos.js',import.meta.url))).readCards;
    const note=(o)=>({id:'n'+o.p,p:o.p,end:o.p,y:.25,quote:'인용한 글',topics:[],...o});
    const store={entries:async()=>[['1',{marks:[{id:'m1',p:0,kind:'hl',color:'#FFE461',text:'의회유보의 뜻'}]}]],evidenceRows:async()=>[],
      readingMemoRecords:async(r)=>(assert.equal(r,room),[{fileId:'1',notes:[note({p:3,body:'의회 유보와 견줄 것'}),note({p:5,body:'다른 말'})]},{fileId:'2',notes:[note({p:1,body:'의회유보'})]}])};
    const env={store,ROOM:room,readCards,isMark:()=>true,readOrder:()=>0,liveFiles:()=>[f],naming:{HAS_HAN:/[一-龥]/,hangulize:s=>s,soft:s=>s}}, load=()=>loadShelf(new URL(dir,import.meta.url),['app-marks.js','app-search.js'],env), m=await load();
    const hits=await m.markHits('의회유보'); assert.deepEqual(hits.map(h=>[h.f.id,h.snips.map(s=>[s.memo,s.m.p,s.w])]),[['1',[[false,0,'의회유보'],[true,3,'의회 유보']]]]);
    store.entries=async()=>{throw new Error('unread')}; assert.deepEqual((await (await load()).markHits('의회유보')).map(h=>h.snips.map(s=>s.memo)),[[true]],'marks that cannot be read keep no memo out');
    const h=await fixture(dir,[f],false,{markHits:async()=>hits,pageLabel:(id,p)=>p+1+'쪽'}); await h.search('의회유보'); await new Promise(r=>setImmediate(r));
    const html=h.$('.mark-list').children[0].html; assert.match(html,/data-page="0" data-mark="m1"><em>1쪽</); assert.match(html,/data-page="3" data-y="0.25"><em>4쪽 메모<\/em>…?<mark>의회 유보</);
  });
}
