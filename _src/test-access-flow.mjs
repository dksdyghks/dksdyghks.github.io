// Public catalogue titles and synthetic provider responses. No requests or sign-in.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { journalPage } from './site/shelf/journal-pages.js';
import { loadShelf, loadPart, fakeBox } from './lib-module-harness.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
// A paper's sheets as shipped (app-paper-sheet.js) and papers.js's extra; the sheet, the KCI index and the outside
// services are played here.
for(const room of ['../1502','../0608','site/shelf']){
 const dir=new URL(room,import.meta.url);
 const papers=await import(new URL(room+'/papers.js',import.meta.url));
 const naming=await import(new URL(room+'/naming.js',import.meta.url));
 const empty=()=>'', full='https://example.org/paper.pdf', title='선거의 완전성과 선거 행정 오류 대응에 관한 비교법적 연구 -미국과 호주의 사례를 중심으로-';
 const env={journalPage,naming,fileKinds:empty,favOf:empty,favKey:empty,favXn:()=>({}),favXk:empty,kciJn:empty,kciPub:empty,kciIssue:empty,kciHouse:empty,kciWhen:empty,
   S:{index:{files:[]}},liveFiles:()=>[],kci:{artiIdOf:()=>'',oaiRecord:async()=>null},I:{},store:{get:async()=>null,put:async()=>{}},
   pfind:{kciParse:()=>({rows:[]})},api:{kciSearch:async()=>({})},copyText:empty,titleHtml:t=>t,rid:()=>'r',uiGet:(k,d)=>d,uiSet:()=>{},uiWhen:()=>{}};
 async function open(row){
   let html='';
   const {box,$}=fakeBox();
   Object.assign(box,{isConnected:true});
   const {kciSheet}=await loadShelf(dir,'app-paper-sheet.js',{...env,papers,$,sheet:s=>{html=s;return box}});
   kciSheet({id:'ART123456789',t:title,ab:'공개 초록',...row});
   return html;
 }
 test(room+' preview, publisher and full text each keep a single stable manual Scholar route',async()=>{
   for(const row of [{},{open:true}]){
     const html=await open(row), top=html.split('공개 초록')[0];
     assert.equal(html.split('scholar.google.com/').length,2);
     // (a paper with no free full text: the box saying so, with 국회도서관·DBpia·KISS; Scholar stays among the searches)
     assert.equal(top.includes('scholar.google.com/'),false);
     assert.equal(top.includes('cs-closed-h'),true);
     assert.equal(new URL(html.match(/href="(https:\/\/scholar.google.com[^"]+)/)[1].replaceAll('&amp;','&')).searchParams.get('q'),
       '"선거의 완전성과 선거 행정 오류 대응에 관한 비교법적 연구" "미국과 호주의 사례를 중심으로"');
   }
   assert.ok(decodeURIComponent((await open({t:'기로에 선 공정이용 ― <공정이용의 역설: 시소에 올라탄 거인, 균형의 복원>의 서평을 겸하여 ―'})).replaceAll('&amp;','&')).includes('시소에 올라탄 거인'));
   assert.ok((await open({doi:'DOI: https://doi.org/10.1234/A?tracking=1'})).includes('href="https://doi.org/10.1234/A"'));
   assert.ok(!(await open({doi:'10.1234/A/../b'})).includes('doi.org'));
 });
 test(room+' the keywords come after every way to the paper, also when they are learned late',async()=>{
   const html=await open({kw:['가상어']}); assert.ok(html.indexOf('다른 원문 경로')<html.indexOf('가상어')&&html.indexOf('다른 원문 경로')>0);
   const put=[],{box,$}=fakeBox(); Object.assign(box,{isConnected:true}); $('.cs-src').insertAdjacentHTML=(where,x)=>put.push([where,x.includes('늦은어')]);
   const {kciSheet}=await loadShelf(dir,'app-paper-sheet.js',{...env,papers,$,sheet:()=>box},{replace:{supplementKci:async()=>({kw:['늦은어']})}});
   kciSheet({id:'ART123456789',t:title,ab:'공개 초록'}); await tick(); await tick(); assert.deepEqual(put,[['afterend',true]]);
 });
 test(room+' where the authors are stands with their names, over the abstract, and the count of citations opens what KCI has of the paper',async()=>{
   const html=await open({a:['홍길동'],affs:['가상대학교'],c:8}), top=html.split('공개 초록')[0];
   assert.match(top,/홍길동<\/button><\/div>\s*<div class="cs-aff">가상대학교<\/div>/);
   assert.match(top,/<a href="https:\/\/www\.kci\.go\.kr\/[^"]*ART123456789" target="_blank" rel="noopener">피인용 8<\/a><\/p>/);
   assert.doesNotMatch(await open({}),/피인용/);
   assert.match((await open({a:['홍길동']})).split('공개 초록')[0],/<div class="cs-aff"><\/div>/);   // (still asked of KCI: its line is kept, so what stands under it does not move)
 });
 test(room+' citation metadata comes from one Crossref lookup and never claims full text',async()=>{
   const calls=[];
   const {extra}=await loadPart(dir,'papers.js',{naming,api:{},
     fetch:async()=>{calls.push('cr');return {ok:true,status:200,json:async()=>({message:{items:[{DOI:'10.1234/match',title:[title],page:'1-31'}]}})}}});
   const final=await extra({title,authors:[]});
   assert.deepEqual(calls,['cr']);
   assert.equal(final&&final.full||'', '');
 });
}
