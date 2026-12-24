import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

const NONE=[];   // (no paper under way: test-wip.mjs has them)
for (const dir of ['site/shelf','../1502','../0608']) {
  const path=file=>new URL(dir+'/'+file,import.meta.url);
  const papers=await import(path('papers.js'));
  // The shipped bookmark identity and toggle (app-favs.js), each test with a module of its own: storage always succeeds.
  async function setup(){
    const notes=[];
    const f=await loadPart(new URL(dir,import.meta.url),'app-favs.js',{papers,wipPapers:()=>NONE,wipLoad:async()=>{},recSoon(){},toast:t=>notes.push(t),kciHidden:()=>false,
      store:{updateFavorites:async()=>{}},setTimeout:()=>0,clearTimeout(){}},{expose:['favToggle','favIndex','favMains','favOf']});
    return {...f,notes};
  }
  const a={t:'토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여',y:'2024',a:['이상덕'],kind:'ARTICLE',kci:'ART003071202'};
  const b={...a,a:['조순열'],kci:'ART003071201'};
  const na={...a,kci:'',na:{id:'N1',kind:'ARTICLE'}};
  const doi={...a,kci:'',doi:'https://doi.org/10.1000/ABC'};
  test(dir+' conflicting paper IDs must not remove another bookmark, even with incomplete authors',async()=>{
    for (const [one,two] of [[a,b],[a,{...b,a:[]}],[{...a,a:[]},{...b,a:[]}],[a,{...b,a:a.a}],
      [{...a,doi:doi.doi},{...b,doi:doi.doi}],
      [na,{...na,na:{id:'N2',kind:'ARTICLE'}}],[a,{...na,kind:'THESIS',na:{id:'N3',kind:'THESIS'}}],
      [doi,{...doi,doi:'10.1000/xyz'}]]){
      const f=await setup();
      const k=f.favToggle(one).key;
      assert.equal(f.favOf(two),'');
      const other=f.favToggle(two);
      assert.ok(other.on);assert.notEqual(other.key,k);
      assert.equal(f.favOf(one),k);assert.equal(f.favOf(two),other.key);
      assert.equal(f.favToggle(two).on,false);
      assert.equal(f.favOf(one),k);assert.ok(f.FV.map[k].on);
      assert.equal(f.favOf(two),'');
    }
  });
  test(dir+' compatible IDs and legacy bookmarks still resolve across catalogues',async()=>{
    for(const [one,two] of [[a,{...a,a:[],t:'대체 표기'}],[doi,{...doi,doi:'10.1000/abc'}],
      [a,na],[na,a],[{...a,kci:'',a:[]},a]]){
      const f=await setup();
      const k=f.favToggle(one).key;
      assert.equal(f.favOf(two),k);assert.equal(f.favToggle(two).on,false);
      assert.equal(f.favOf(one),'');
    }
    const f=await setup();
    f.FV.map={'k:ART003071202':{on:true,x:a},'n:N1:ARTICLE':{on:true,x:na}};f.favIndex();
    assert.equal(f.favMains({...a,na:na.na}).length,2);
  });
  test(dir+' a title-only key collision cannot overwrite an existing bookmark',async()=>{
    const f=await setup(), x={...a,kci:''};
    const k=f.favToggle(x).key, kept=f.FV.map[k];
    assert.equal(f.favToggle({...x,kind:'THESIS'}),null);
    assert.equal(f.FV.map[k],kept);assert.equal(f.FV.map[k].x.kind,'ARTICLE');assert.ok(f.FV.map[k].on);
    assert.equal(f.notes.length,1);
  });
  test(dir+' a bookmark in a journal whose name several share is told by its publisher which one it is, one from another device too',async()=>{
    const x={...a,journal:'법학연구',publisher:'가상대학교 법학연구소'}, kv={paperFav:{'k:ART003071202':{at:Date.now(),on:true,x}}}, say=()=>{};
    const {ppJournalOf}=await loadShelf(new URL(dir,import.meta.url),'app-papers-find.js',{papers,pfind:{jkey:s=>s}});
    const f=await loadPart(new URL(dir,import.meta.url),'app-favs.js',{papers,ppJournalOf,wipPapers:()=>NONE,wipLoad:async()=>{},kci:{twice:{}},store:{get:async(_,k)=>kv[k],updateFavorites:async()=>{}},document:{querySelectorAll:()=>NONE,querySelector:say},
      kciq:{dropped:async()=>({}),journals:async()=>[['법학연구','가상대학교 법학연구소',9,'SER1'],['법학연구','다른대학교 법학연구소',8,'SER2']]}});
    await f.favLoad(); f.favMerge({'k:ART003071201':{at:Date.now()+1,on:true,x:{...b,journal:'법학연구',publisher:'다른대학교 법학연구소'}},'k:ART003071203':{at:Date.now(),on:true,x:{...b,kci:'ART003071203',journal:'법학연구',publisher:'법학연구소'}}});
    assert.deepEqual(['ART003071202','ART003071201','ART003071203'].map(k=>f.FV.map['k:'+k].x.sere),['SER1','SER2',undefined]);
  });
  test(dir+' a paper kept under a number KCI has since given up is still known: bookmarked, set aside, on the shelf, to be had at school',async()=>{
    const [old,now,other]=['ART003071299',a.kci,b.kci], x={...a,journal:'경쟁법연구'}, day=Date.now()-86400e3;
    const kv={'kq:index':{moved:{[old]:now}},paperFav:{['k:'+old]:{at:day,on:true,x:{...x,t:x.t+' - 옛 제목 -',kci:old}}},kciHidden:{[old]:{at:day,on:true},[other]:{at:day,on:true}},kciHiddenQ:{}};
    const store={get:async(_,k)=>structuredClone(kv[k]),put:async(_,k,v)=>{kv[k]=v;},updateFavorites:async()=>{},keys:async()=>[]};
    const naming=await import(path('naming.js')), kci=await import(path('kci.js'));
    const kciq=await loadPart(new URL(dir,import.meta.url),['kciq.js','paperonly.js'],{store,naming,terms:{},fetch:async()=>({ok:false})});
    const ui={campus:{[old]:{at:day,x:{...x,kci:'',id:old}},[other]:{at:day,x:{...b,kci:'',id:other}}}}, put=[], said=[];
    const f=await loadShelf(new URL(dir,import.meta.url),['app-favs.js','app-kci.js','app-paper-sheet.js'],{papers,naming,kci,kciq,store,uiGet:(k,d)=>ui[k]??d,uiSet:(k,v)=>{ui[k]=v;},upload:(files,orig)=>put.push(orig),unbidi:s=>s,api:{hasToken:()=>false,getPrefs:async()=>({hidden:kv.kciHidden}),putPrefs:async()=>({})},navigator:{onLine:true},
      wipPapers:()=>NONE,wipLoad:async()=>{},uiMerge(){},toast:t=>said.push(t),recSoon(){},setTimeout:()=>0,clearTimeout(){},isDoc:()=>false,stem:n=>n.replace(/\.pdf$/,''),hasAuthor:n=>n.includes('_'),liveFiles:()=>[{id:'f1',name:'이상덕_다른 이름.pdf',orig:'KCI_FI'+old.slice(3)+'.pdf'}]},
      {expose:['favToggle','campusList','campusOf','campusToggle','shelvePaper']});
    await f.favLoad();
    assert.equal(f.favOf(x),'k:'+old);assert.equal(f.favToggle(x).on,false);assert.equal(f.favOf(x),'');
    await f.kciHiddenReady();
    assert.deepEqual([now,other].map(f.kciHidden),[true,true]);
    f.kciSetHidden([now],false);f.kciMerge({[old]:{at:day,on:true}});   // (brought back: the word under the old number is the older one)
    assert.equal(f.kciHidden(now),false);
    assert.equal(f.matchingFile(f.shelfTitles(),x)?.id,'f1');
    assert.equal(f.matchingFile(f.shelfTitles(),{...x,kci:other}),undefined);
    // (학교에서 받을 논문: the paper is on the list, its own file goes in under either number, and once that is on the shelf it is off the list)
    const row={...x,kci:'',id:now}, kept=f.campusOf(row).x, pdf=n=>new File(['%PDF-1.7'],'KCI_FI'+n.slice(3)+'.pdf');
    assert.deepEqual([await f.shelvePaper(kept,pdf(old)),await f.shelvePaper(kept,pdf(now)),await f.shelvePaper(kept,pdf(other))],[true,true,false]);
    assert.deepEqual([put.length,said.length],[2,1]);
    assert.equal(f.campusToggle(row),false);assert.equal(f.campusOf(row),undefined);assert.equal(f.campusToggle(row),true);
    ui.campus={[old]:{at:day,x:{...row,id:old}},...ui.campus};delete ui.campus[now];
    assert.deepEqual(f.campusList().map(e=>e.id),[other]);assert.deepEqual(Object.keys(ui.campus),[other]);
  });
}
