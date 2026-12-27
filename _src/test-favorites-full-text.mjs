import { journalPage } from './site/shelf/journal-pages.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';
import * as naming from './site/shelf/naming.js';

// 즐겨찾기 on 논문's first screen as shipped: app-favs.js with the KCI and paper-sheet parts it draws with (app-kci.js,
// app-paper-sheet.js), linked as in the browser. The screen's section, the shelf's files and the catalogue are played here.
async function setup(dir,room='1502',more={}) {
  const files=[];
  let catalogue=null;
  const sec={contains:()=>false,closest:()=>null,querySelectorAll:()=>[],_h:'',hidden:false};
  const document={querySelector:()=>sec,querySelectorAll:()=>[]};
  const ctx={early:{earlyPaper(){},load(){},told(){}},recSoon(){},isDoc:()=>false,journalPage,naming,ROOM:room,LOCAL_KCI:room==='1502',document,I:{bookmark:'★'},esc:s=>s,safeHref:s=>s,liveFiles:()=>files,S:{index:{files}},
    kci:{artiIdOf:x=>x?.match(/ART\d{9}/)?.[0]},papers:{norm:s=>s,mainTitle:s=>s,titleParts:t=>({main:t,sub:'',sign:''})},stem:s=>s.split('.')[0],hasAuthor:()=>false,
    // (the only request: the public catalogue of full texts, when the test hands it over)
    fetch:async(url)=>{assert.ok(catalogue,'no network request for bookmarks');assert.match(String(url),/kci\/sources\.json$/);return {ok:true,json:async()=>catalogue};},...more};
  const parts=await loadPart(new URL(dir,import.meta.url),['app-favs.js','app-kci.js','app-paper-sheet.js'],ctx);
  const FV=parts.FV; FV.open.p=true;   // (chosen beside 추천: app-search-home.js)
  const tools={favSec:parts.favSec,paint:parts.favHomePaint,load:async c=>{catalogue={pdf:{},...c};await parts.paperLinks();}};
  function add(i,extra={}) {
    const k='x'+i;
    FV.map[k]={at:100-i,on:true,x:{kci:'ART'+(123456780+i),t:'논문'+i,a:[],kind:'ARTICLE',...extra}};
    return FV.map[k].x;
  }
  const tap=selector=>sec.onclick({target:{closest:s=>s===selector?{}:null}});
  const ids=()=>[...sec.innerHTML.matchAll(/data-fk="(x\d+)"/g)].map(m=>m[1]);
  return {add,sec,FV,files,ids,toggle:()=>tap('.pp-only'),more:()=>tap('.pp-favall'),show:()=>tools.favSec(sec),...tools};
}
test('즐겨찾기 is drawn only while it is chosen, and its name is told how many there are',async()=>{
  const f=await setup('site/shelf'),told=[];f.sec._told=n=>told.push(n);f.add(1);f.add(2);f.FV.open.p=false;f.show();
  assert.equal(f.sec.innerHTML,'');assert.ok(f.sec.hidden);assert.equal(told.at(-1),2);
  f.FV.open.p=true;f.paint();assert.deepEqual(f.ids(),['x1','x2']);assert.ok(!f.sec.hidden);
  f.FV.map.x1.on=false;f.paint();assert.deepEqual(f.ids(),['x2']);assert.equal(told.at(-1),1);
});
for(const dir of ['site/shelf','../1502']){
  test(dir+' full-text filter reaches beyond five without changing saved order or unfiltered expansion',async()=>{
    const f=await setup(dir);
    for(let i=0;i<12;i++)f.add(i,{open:i>=5});
    f.show();const snapshot=JSON.stringify(f.FV);assert.deepEqual(f.ids(),['x0','x1','x2','x3','x4']);
    await f.toggle();
    assert.deepEqual(f.ids(),['x5','x6','x7','x8','x9']);
    assert.match(f.sec.innerHTML,/모두 보기 · 7편/);
    await f.more();assert.equal(f.ids().length,7);assert.equal(f.FV.all.p,undefined);
    f.FV.map.x6.on=false;f.paint();assert.equal(f.ids().length,6);
    f.FV.map.x6.on=true;f.paint();assert.equal(f.ids().length,7);
    await f.toggle();assert.deepEqual(f.ids(),['x0','x1','x2','x3','x4']);
    assert.equal(JSON.stringify(f.FV),snapshot);
  });
  test(dir+' late full text appears without counting search, preview, or unidentified attachment',async()=>{
    const f=await setup(dir), paper={journal:'미국헌법연구',publisher:'미국헌법학회'};
    for(let i=0;i<5;i++)f.add(i,paper);
    const a=f.add(5,paper),b=f.add(6,paper),c=f.add(7,paper),d=f.add(8),e=f.add(9);
    f.add(10,{kci:'',t:'제목 일치'});
    f.add(11,{journal:'공법연구',publisher:'한국공법학회'});   // (a society's site of free papers is still a search)
    f.show();await f.toggle();assert.deepEqual(f.ids(),[]);
    assert.match(f.sec.innerHTML,/aria-pressed="true"/);
    const rec=format=>['acla','INS000000900','SJ0000001781','SER000000003','2',format];
    await f.load({jams:{[a.kci]:rec('pdf'),[b.kci]:rec('hwp'),[c.kci]:rec('')},
      kciPreview:{[d.kci]:'2026-12-14'},kci:{[d.kci]:'2026-12-13',[e.kci]:'2026-12-14'}});
    assert.deepEqual(f.ids(),['x5','x6','x9']);
    f.files.push({name:'제목 일치.pdf',id:'local'});f.paint();
    assert.deepEqual(f.ids(),['x5','x6','x9']);
  });
}
test('a bookmarked paper KCI never numbered opens at its own file too, once the list of such papers is there',async()=>{
  let list=null,wake;const early={earlyPaper:({t})=>list?.[t],load:f=>{wake=f},told:()=>!!list};
  const f=await setup('site/shelf','1502',{early}), old={kci:'',y:'1972',journal:'서울대학교 법학',publisher:'법학연구소'};
  f.add(1,{...old,t:'옛 논문'});f.add(2,{...old,t:'다른 논문'});f.show();assert.doesNotMatch(f.sec.innerHTML,/s-space/);
  list={'옛 논문':{record:['snu','4001','1/a']}};wake();f.sec._h='';f.paint();
  assert.equal(f.sec.innerHTML.match(/10371\/4001\/1\/a\.pdf/g).length,1);await f.toggle();assert.deepEqual(f.ids(),['x1']);
});
test('a paper that has come to stand on the shelf leaves the list and its count; its bookmark is kept',async()=>{
  const f=await setup('site/shelf'),told=[];f.sec._told=n=>told.push(n);f.add(1);f.add(2,{kci:'',t:'제목 일치'});f.show();
  assert.deepEqual(f.ids(),['x1','x2']);assert.equal(told.at(-1),2);
  f.files.push({name:'제목 일치.pdf',id:'local'});f.paint();
  assert.deepEqual(f.ids(),['x1']);assert.equal(told.at(-1),1);assert.equal(f.FV.map.x2.on,true);
  f.files.length=0;f.paint();assert.deepEqual(f.ids(),['x1','x2']);assert.equal(told.at(-1),2);
});
test('shared template keeps the personal control out of another room',async()=>{
  const f=await setup('site/shelf','0305');f.add(0);f.show();
  assert.doesNotMatch(f.sec.innerHTML,/pp-only|원문 있는 것만/);
});
