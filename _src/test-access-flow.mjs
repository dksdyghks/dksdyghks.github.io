// Public catalogue titles and synthetic provider responses. No requests or sign-in.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf, loadPart, fakeBox } from './lib-module-harness.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
// A paper's sheets as shipped (app-paper-sheet.js) and papers.js's extra; the sheet, the KCI index and the outside
// services are played here.
for(const room of ['../1502','../0608','site/shelf']){
 const dir=new URL(room,import.meta.url);
 const papers=await import(new URL(room+'/papers.js',import.meta.url));
 const naming=await import(new URL(room+'/naming.js',import.meta.url));
 const empty=()=>'', full='https://example.org/paper.pdf', title='선거의 완전성과 선거 행정 오류 대응에 관한 비교법적 연구 -미국과 호주의 사례를 중심으로-';
 const env={favOf:empty,favKey:empty,favXn:()=>({}),favXk:empty,kciJn:empty,kciPub:empty,kciIssue:empty,kciWhen:empty,
   S:{index:{files:[]}},liveFiles:()=>[],kci:{artiIdOf:()=>'',oaiRecord:async()=>null},I:{},store:{get:async()=>null,put:async()=>{}},
   pfind:{kciParse:()=>({rows:[]})},api:{kciSearch:async()=>({})},copyText:empty,rid:()=>'r',uiGet:(k,d)=>d,uiSet:()=>{},uiWhen:()=>{}};
 async function open(row){
   let html='';
   const {box,$}=fakeBox();
   Object.assign(box,{isConnected:true});
   const {kciSheet}=await loadShelf(dir,'app-paper-sheet.js',{...env,papers,$,sheet:s=>{html=s;return box}});
   kciSheet({id:'ART123456789',t:title,ab:'공개 초록',...row});
   return html;
 }
 test(room+' preview, publisher and full text each keep a single stable manual Scholar route',async()=>{
   for(const row of [{},{open:true},{links:[['ScienceON 원문',full]]}]){
     const html=await open(row), top=html.split('공개 초록')[0];
     assert.equal(html.split('scholar.google.com/').length,2);
     // (a paper with no free full text: the box saying so, with 국회도서관·DBpia·KISS, in the Scholar shortcut's place; Scholar stays among the searches)
     assert.equal(top.includes('scholar.google.com/'),false);
     assert.equal(top.includes('무료 원문 없음'),!row.links);
     assert.equal(top.includes(full),!!row.links);
     assert.equal(html.split(full).length,row.links?2:1);
     assert.equal(new URL(html.match(/href="(https:\/\/scholar.google.com[^"]+)/)[1].replaceAll('&amp;','&')).searchParams.get('q'),
       '"선거의 완전성과 선거 행정 오류 대응에 관한 비교법적 연구" "미국과 호주의 사례를 중심으로"');
   }
   assert.ok(decodeURIComponent((await open({t:'기로에 선 공정이용 ― <공정이용의 역설: 시소에 올라탄 거인, 균형의 복원>의 서평을 겸하여 ―'})).replaceAll('&amp;','&')).includes('시소에 올라탄 거인'));
   assert.ok((await open({doi:'DOI: https://doi.org/10.1234/A?tracking=1'})).includes('href="https://doi.org/10.1234/A"'));
   assert.ok(!(await open({doi:'10.1234/A/../b'})).includes('doi.org'));
 });
 test(room+' matched full text is available before slow citation metadata, without replacing the link',async()=>{
   for(const closed of [false,true]){
     let html='',writes=0, resolve;
     const box={isConnected:true,classList:{add(){}},addEventListener(){}};
     const body={insertAdjacentHTML(where,text){assert.equal(where,'beforebegin');writes++;html=text}};
     const {paperSheet}=await loadShelf(dir,'app-paper-sheet.js',{...env,sheet:()=>box,
       $:s=>s==='h2'?{}:s==='.pp-science-full'?html:body,
       papers:{...papers,detail:async p=>p,extra:(p,notify)=>new Promise(done=>{resolve=()=>{notify(full);done({full})}})}});
     paperSheet({title,authors:[],kind:'ARTICLE'},null,{});
     await tick();box.isConnected=!closed;resolve();
     assert.equal(writes,closed?0:1);await tick();
     assert.equal(writes,closed?0:1);
     assert.equal(html.includes(full),!closed);
     assert.ok(!body.innerHTML.includes(full));
   }
 });
 test(room+' article retrieval does not wait for Crossref or perform a duplicate lookup',async()=>{
   const gate=Promise.withResolvers(), calls=[],seen=[];
   // (papers.js as shipped: ScienceON through the server's api, Crossref through fetch, each played here)
   const {extra}=await loadPart(dir,'papers.js',{naming,
     api:{scienceon:async()=>{calls.push('so');return {rows:[{Title:title,FulltextURL:full,DOI:'10.1234/match'}]}}},
     fetch:()=>{calls.push('cr');return gate.promise}});
   const promise=extra({title,authors:[]},url=>seen.push(url));
   await tick();assert.deepEqual(seen,[full]);assert.deepEqual(calls,['so','cr']);
   gate.resolve({ok:true,status:200,json:async()=>({message:{items:[{DOI:'10.1234/other',title:[title],page:'1-31'}]}})});
   const final=await promise;assert.equal(final.full,full);assert.equal(final.pages,'');
 });
}
