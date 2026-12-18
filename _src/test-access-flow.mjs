// Public catalogue titles and synthetic provider responses. No requests or sign-in.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
for(const room of ['../1502','../0608','site/shelf']){
 const read=f=>readFileSync(new URL(room+'/'+f,import.meta.url),'utf8');
 const app=appText(new URL(room+'/app.js',import.meta.url)),papers=await import(new URL(room+'/papers.js',import.meta.url));
 const part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)+1));
 const empty=()=>'', full='https://example.org/paper.pdf', title='선거의 완전성과 선거 행정 오류 대응에 관한 비교법적 연구 -미국과 호주의 사례를 중심으로-';
 const env={esc:String,safeHref:String,kwHtml:empty,wirePaperCases:empty,favOf:empty,favKey:empty,matchingFile:empty,shelfTitles:empty,paperCaseText:String};
 function open(row){
   let html='';
   const ctx={...env,papers,kciJn:empty,kciPub:empty,favXk:empty,kciIssue:empty,kciPg:empty,kciWhen:empty,
     kciAvailable:x=>!!x.open,paperArt:x=>x.id,paperActions:empty,supplementKci:async()=>null,
     $:()=>({}),sheet:s=>{html=s;return {classList:{add(){}},addEventListener(){}}}};
   Function(...Object.keys(ctx),part('function paperSources(','function kwHtml(')+part('function kciSheet(','function paperGo(')+';return kciSheet')(...Object.values(ctx))({id:'ART123456789',t:title,ab:'공개 초록',...row});
   return html;
 }
 test(room+' preview, publisher and full text each keep a single stable manual Scholar route',()=>{
   for(const row of [{},{open:true},{links:[['ScienceON 원문',full]]}]){
     const html=open(row), top=html.split('공개 초록')[0];
     assert.equal(html.split('scholar.google.com/').length,2);
     assert.equal(top.includes('scholar.google.com/'),!row.open&&!row.links);
     assert.equal(top.includes(full),!!row.links);
     assert.equal(html.split(full).length,row.links?2:1);
     assert.equal(new URL(html.match(/href="(https:\/\/scholar.google.com[^"]+)/)[1]).searchParams.get('q'),
       '"선거의 완전성과 선거 행정 오류 대응에 관한 비교법적 연구" "미국과 호주의 사례를 중심으로"');
   }
   assert.ok(decodeURIComponent(open({t:'기로에 선 공정이용 ― <공정이용의 역설: 시소에 올라탄 거인, 균형의 복원>의 서평을 겸하여 ―'})).includes('시소에 올라탄 거인'));
   assert.ok(open({doi:'DOI: https://doi.org/10.1234/A?tracking=1'}).includes('href="https://doi.org/10.1234/A"'));
   assert.ok(!open({doi:'10.1234/A/../b'}).includes('doi.org'));
 });
 test(room+' matched full text is available before slow citation metadata, without replacing the link',async()=>{
   for(const closed of [false,true]){
     let html='',writes=0, resolve;
     const box={isConnected:true,classList:{add(){}},addEventListener(){}};
     const body={insertAdjacentHTML(where,text){assert.equal(where,'beforebegin');writes++;html=text}};
     const ctx={...env,sheet:()=>box,societyButton:()=>'<button>학회 검색</button>',
       $:s=>s==='h2'?{}:s==='.pp-science-full'?html:body,
       papers:{...papers,detail:async p=>p,extra:(p,notify)=>new Promise(done=>{resolve=()=>{notify(full);done({full})}})}};
     Function(...Object.keys(ctx),part('function paperSheet(','function researcherSheet(')+';return paperSheet')(...Object.values(ctx))(
       {title,authors:[],kind:'ARTICLE'},null,{});
     await tick();box.isConnected=!closed;resolve();
     assert.equal(writes,closed?0:1);await tick();
     assert.equal(writes,closed?0:1);
     assert.equal(html.includes(full),!closed);
     assert.ok(!body.innerHTML.includes(full));
   }
 });
 test(room+' article retrieval does not wait for Crossref or perform a duplicate lookup',async()=>{
   const gate=Promise.withResolvers(), calls=[],seen=[];
   const code=partOfPapers();
   function partOfPapers(){const src=read('papers.js');return src.slice(src.indexOf('function printedPages('),src.indexOf('export async function extra('))+src.slice(src.indexOf('export async function extra(')).split('\n}')[0].replace('export ','')+'\n}';}
   const extra=Function('scienceon','crossref','doiKey',code+';return extra')(
     async()=>{calls.push('so');return {full,doi:'10.1234/match'}},()=>{calls.push('cr');return gate.promise},papers.doiKey);
   const promise=extra({},url=>seen.push(url));
   await tick();assert.deepEqual(seen,[full]);assert.deepEqual(calls,['so','cr']);
   gate.resolve({doi:'10.1234/other',pages:'1-31'});
   const final=await promise;assert.equal(final.full,full);assert.equal(final.pages,'');
 });
}
