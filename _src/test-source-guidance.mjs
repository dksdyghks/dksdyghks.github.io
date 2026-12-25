import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { journalPage } from './site/shelf/journal-pages.js';
import { loadShelf } from './lib-module-harness.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const tick=()=>new Promise(fn=>setImmediate(fn));
const make=(id,j,p,extra={})=>({id,j,p,t:'모의 공개 논문',a:['모의 저자'],...extra});
const id='ART000000001',vol='ART000000002',attach='ART000000003',preview='ART000000004';
const data={pdf:{},jams:{},official:{[id]:['knu','95','1'],[vol]:['cri','13','1']},kpla:{[attach]:'19671640'},kciPreview:{[attach]:'2026-12-14',[preview]:'2026-12-14'}};
for(const room of ['1502','0608','_src/site/shelf']){
 const dir=new URL(room.startsWith('_src')?'./site/shelf/':'../'+room+'/',import.meta.url);
 // The paper sheet's sources (app-paper-sheet.js paperLinks, paperActions, with app-kci.js's kciJn) as shipped, each fixture with its own catalogue.
 async function fixture(catalogue=data,late=false,slots=()=>[]){
   const elems=new Map(),uploads=[],alerts=[];
   let complete;
   const el=()=>({dataset:{},isConnected:true,append(){},remove(){},click(){},replaceChildren(){},writes:0,
     set innerHTML(v){this.html=v;this.writes++;},get innerHTML(){return this.html||'';}});
   const $=s=>{if(!elems.has(s))elems.set(s,el());return elems.get(s);};
   const fetch=()=>late?new Promise(r=>complete=()=>r({ok:true,json:async()=>catalogue})):Promise.resolve({ok:true,json:async()=>catalogue});
   const api={paperPdf:async()=>{throw Error('fixture offline provider');}};
   const ctx={isDoc:()=>false,journalPage,naming:await import(new URL('naming.js',dir)),api,el,$,toast:s=>alerts.push(s),upload:(fs,original)=>uploads.push({names:fs.map(x=>x.name),original}),closeSheet(){},
     document:{querySelectorAll:s=>s.startsWith('.pp-direct')?slots():[],querySelector:()=>null},fetch,papers:{mainTitle:t=>t,norm:s=>s},unbidi:s=>s,
     kci:{artiIdOf:n=>n.match(/KCI_FI(\d{9})/)?.[1]?'ART'+n.match(/KCI_FI(\d{9})/)[1]:''},
     esc:s=>s,safeHref:s=>s};
   const m=await loadShelf(dir,['app-paper-sheet.js','app-kci.js'],ctx,{expose:['paperActions']});
   const {paperLinks,paperActions,paperAccess,paperShortcut,readable,readableMark}=m;
   return {api,paperLinks,paperActions,paperAccess,paperShortcut,readable,readableMark,$,uploads,alerts,complete:()=>complete()};
 }
 test(room+' source feedback reflects verified routes (including late catalogue) and keeps an unchanged link',async()=>{
   const f=await fixture(data,true),x=make(attach,'공법연구','한국공법학회');
   const later=f.paperActions({isConnected:true},x);
   await tick();
   assert.equal(f.$('.cs-probe').textContent,'');   // (the society's own site is on the sheet: a lookup that found nothing adds nothing)
   f.complete();await tick();
   assert.doesNotMatch(f.$('.cs-source-note').textContent,/미리보기/);
   assert.equal(f.$('.cs-probe').textContent,'');
   const d=await fixture();await d.paperLinks();
   const y=make(id,'법학논고','법학연구원',{open:true});
   const update=d.paperActions({isConnected:true},y);await tick();
   assert.equal(d.$('.cs-source-note').textContent,'');assert.equal(d.$('.cs-source-note').hidden,true);
   assert.equal(d.$('.cs-probe').textContent,'');
   const node=d.$('.cs-society'),writes=node.writes;
   update({id:y.id,open:true});assert.equal(node.writes,writes);
   const w=await fixture();await w.paperLinks();   // (KCI's own file of this one is its whole issue)
   w.paperActions({isConnected:true},make('ART002743445','소비자법연구','한국소비자법학회',{fp:'37',open:true}));await tick();
   assert.equal(w.$('.cs-source-note').textContent,'KCI의 PDF는 한 권 전체입니다. 이 논문은 인쇄면 37쪽부터입니다.');
   const p=await fixture();await p.paperLinks();
   p.paperActions({isConnected:true},make(preview,'모의 학술지','모의 학회'));await tick();
   assert.equal(p.$('.cs-source-note').textContent,'');
   assert.match(p.$('.cs-probe').textContent,/조회 실패/);
 });
 test(room+' entire-issue PDF uses ordinary upload, separate paper picker keeps exact article identity',async()=>{
   const f=await fixture(),r=make(vol,'헌법재판연구','헌법재판연구원',{fp:'3',open:true});
   await f.paperLinks();f.paperActions({isConnected:true},r);await tick();
   assert.match(f.$('.cs-source-note').textContent,/한 권 전체.*3쪽/);
   assert.equal(f.$('.cs-select-issue').hidden,false);
   assert.equal(f.$('.cs-select').textContent,'논문 PDF 책장에 넣기');
   const issue=f.$('.cs-put input[data-issue]'),one=f.$('.cs-put input');
   issue.files=[];await issue.onchange();assert.equal(f.uploads.length,0);
   issue.files=[new File(['not pdf'],'권호.zip')];await issue.onchange();assert.equal(f.uploads.length,0);
   issue.files=[new File(['%PDF-1.7'],'제13권 제1호 전체.pdf')];await issue.onchange();
   assert.deepEqual(f.uploads,[{names:['제13권 제1호 전체.pdf'],original:''}]);
   one.files=[new File(['%PDF-1.7'],'KCI_FI000000002.pdf')];await one.onchange();
   assert.deepEqual(f.uploads[1],{names:['모의 저자_모의 공개 논문.pdf'],original:'KCI_FI000000002.pdf'});
   const d=await fixture();await d.paperLinks();d.paperActions({isConnected:true},make(preview,'학술지','학회'));await tick();
   assert.equal(d.$('.cs-select-issue').hidden,true);
   assert.equal(d.$('.cs-select').textContent,'받은 PDF 책장에 넣기');
 });
 test(room+' a list drawn before the catalogue came keeps the PDF of a society that gives its own from a year on',async()=>{
   const slots=[],f=await fixture(data,true,()=>slots);
   for (const [n,y,word] of [[1,'2026','PDF'],[2,'1999','학회에서 검색']]) {
     const html=f.paperShortcut(make('ART00000090'+n,'공법연구','한국공법학회',{y,m:'2',t:'모의 논문 '+n}));
     const at=name=>new RegExp('data-'+name+'="([^"]*)"').exec(html)?.[1];
     slots.push({word,innerHTML:/<span[^>]*>(.*)<\/span>$/.exec(html)[1],dataset:{k:at('k'),opened:'',o:'',article:at('article'),sere:'',verified:'0',journal:at('journal'),pub:at('pub'),searchTitle:at('search-title')}});
   }
   const said=()=>slots.map(x=>x.innerHTML.replace(/<[^>]*>/g,'')); assert.deepEqual(said(),['PDF','학회에서 검색']);
   const p=f.paperLinks(); f.complete(); await p; assert.deepEqual(said(),slots.map(x=>x.word));
 });
 // Every kind of evidence and what the list button, the sheet, 원문 있는 것만 and the marks on other lists make of it.
 test(room+' one answer on free full text: unknown is not "none", a search, page or preview is not a file',async()=>{
   const today=new Date().toISOString().slice(0,10),soc={j:'헌법학연구',p:'한국헌법학회'},seek={j:'민주법학',p:'민주주의법학연구회'},free={j:'공법연구',p:'한국공법학회'},paid={j:'법조',p:'사단법인 법조협회'};
   const N=n=>'ART0000001'+String(n).padStart(2,'0');
   const catalogue={pdf:{[N(20)]:['toji',today]},official:{[N(21)]:['knu','95','1'],[N(22)]:['kulri','1588621','325522']},
     jams:{[N(23)]:['k-cla','INS000000900','SJ0000001781','SER000000003','2','pdf'],[N(24)]:['k-cla','INS000000900','SJ0000001781','SER000000003','2',''],[N(25)]:['acla','INS000000900','SJ0000001781','SER000000003','2','']},
     kci:{[N(30)]:'2026-12-14',[N(31)]:'2026-12-13'},kciPreview:{[N(31)]:'2026-12-14',[N(32)]:'2026-12-14',[N(33)]:'2026-12-14'}};
   const out=back=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-back);return{y:String(d.getFullYear()),m:String(d.getMonth()+1).padStart(2,'0')};};
   const o='10118891';   // (the number only KCI's OAI record, which answers Y or N, leaves on a row)
   const cases=[  // [row, state, list button, what is said of it]
     [{id:N(1),open:true,o},'kci','KCI 원문'],
     [{id:N(2),open:false,o},'notkci','','KCI에 원문 없음'],
     [{id:N(2),open:false,o,...paid},'closed','','무료 원문 없음'],
     // (an original may follow its issue by some months)
     [{id:N(2),open:false,o,...out(5)},'notkci','','아직 원문 없음'],
     [{id:N(2),open:false,o,...paid,...out(0)},'closed','','아직 원문 없음'],
     [{id:N(2),open:false,o,...out(7)},'notkci','','KCI에 원문 없음'],
     [{id:N(2),open:false,o,j:'토지공법연구',p:'한국토지공법학회'},'page','학회에서 검색'],
     [{id:N(2),open:false,o,j:'행정법연구',p:'행정법이론실무학회(行政法理論實務學會)'},'file','PDF'],
     [{id:N(2),open:false,o,j:'토지법학',p:'한국토지법학회'},'page','학회에서 검색'],
     [{id:N(2),open:false,o,j:'선진상사법률연구',p:'법무부'},'page','발행처에서 검색'],
     [{id:N(2),open:false,o,j:'법학논총',p:'전남대학교 법학연구소',sere:'002100'},'file','PDF'],
     [{id:N(2),open:false,o,j:'법학논총',p:'한양대학교 법학연구소',sere:'001798'},'notkci','','KCI에 원문 없음'],
     [{id:N(2),open:false,o,j:'법학연구',p:'경상국립대학교 법학연구소',sere:'SER000000706'},'page','발행처에서 검색'],
     ...[['민사법학','한국민사법학회'],['법경제학연구','한국법경제학회'],['북한법연구','통일과북한법학회'],['부패방지법연구','한국부패방지법학회'],['보호관찰','한국보호관찰학회'],['의정논총','한국의정연구회'],['재정법연구','한국재정법학회'],['사회보장법학','한국사회보장법학회'],['재산법연구','한국재산법학회'],['형사소송 이론과 실무','한국형사소송법학회']].map(([j,p])=>[{id:N(2),open:false,o,j,p},'page','학회에서 검색']),
     [{id:N(2),open:false,o,j:'서강법률논총',p:'법학연구소'},'page','발행처에서 검색'],
     [{id:N(2),open:false,o,j:'법학연구',p:'충북대학교 법학연구소',sere:'SER000011770'},'page','발행처에서 검색'],
     [{id:N(3)},'unknown',''],                      // a month's record with no answer
     [{id:N(4),open:false},'unknown',''],           // the index's 0 for a row no OAI record has reached
     [{id:N(5),open:false,...seek},'unknown',''],
     [{id:N(6),open:false,o,...seek},'notkci','','KCI에 원문 없음'],
     [{id:N(6),open:false,o,j:'법조',p:'사단법인 법조협회'},'closed','','무료 원문 없음'],
     [{id:N(7),open:false,o,...free},'page','학회에서 검색'],
     [{id:N(8),open:true,o,...free},'kci','KCI 원문'],
     [{id:N(20),j:'토지공법연구',p:'한국토지공법학회',open:false,o},'file','PDF'],
     [{id:N(21),j:'법학논고',p:'법학연구원',open:true,o},'file','PDF'],
     [{id:N(22),j:'고려법학',p:'법학연구원',open:false,o},'file','권호 PDF'],
     [{id:N(22),j:'고려법학',p:'법학연구원',open:true,o},'kci','KCI 원문'],
     [{id:N(23),...soc,open:false,o},'file','학회 페이지'],
     [{id:N(24),...soc,open:false,o},'file','PDF'],
     [{id:N(25),j:'미국헌법연구',p:'미국헌법학회',open:false,o},'page','학회 상세'],
     [{id:N(30)},'kci','KCI 원문'],
     [{id:N(31),open:true,o},'notkci','','KCI에 원문 없음'],
     [{id:N(32)},'notkci','','KCI에 원문 없음'],
     [{id:N(33),...soc},'file','PDF'],
     [{id:N(33),j:'미국헌법연구',p:'미국헌법학회'},'page','학회에서 검색'],
     [{id:'',open:false},'unknown','']
   ];
   for (const [row,state,button,none=''] of cases) {
     const f=await fixture(catalogue),x=make(row.id,row.j||'모의 학술지',row.p||'모의 학회',row),say=JSON.stringify(row);
     await f.paperLinks();
     assert.equal(f.paperAccess(x).state,state,say);
     assert.equal((/>([^<>]+)<\/a>/.exec(f.paperShortcut(x))||['',''])[1],button,say);
     if (button) assert.equal(/class="to-(\w+)"/.exec(f.paperShortcut(x))[1],/PDF$/.test(button)?'file':'page',say);   // (a file's mark only on what comes as a file)
     assert.equal((/pp-none">([^<]+)</.exec(f.paperShortcut(x))||['',''])[1],button?'':none,say);
     const read=state==='file'||state==='kci';
     assert.equal(f.readable(f.paperAccess(x)),read,say);
     assert.equal(f.readableMark(x),read?' <em class="pp-open">'+button+'</em>':'',say);
     f.paperActions({isConnected:true},x);await tick();
     // the library links stay, without the claim, for a paper nobody has answered for and beside an article page that names no file
     assert.equal(f.$('.cs-closed').hidden,read || /에서 검색$/.test(button),say);
     assert.equal(f.$('.cs-closed-h').hidden,!none,say);
     if(none)assert.equal(f.$('.cs-closed-h').textContent,none,say);
     assert.equal(f.$('.cs-search-nanet').hidden,!f.$('.cs-closed').hidden,'국회도서관 once: '+say);
   }
 });
 test(room+' a PDF the server finds takes "무료 원문 없음" off the sheet',async()=>{
   const f=await fixture({pdf:{},jams:{}}),x=make(id,'모의 학술지','모의 학회',{open:false,o:'10118891'});
   let answer;f.api.paperPdf=()=>new Promise(r=>answer=r);
   f.paperActions({isConnected:true},x);await tick();
   assert.equal(f.$('.cs-closed').hidden,false);
   answer({host:'www.example.org'});await tick();
   assert.match(f.$('.cs-get-at').innerHTML,/PDF 받기/);
   assert.equal(f.$('.cs-closed').hidden,true);
 });
 test(room+' papers on a case take their marks from the publishers\u2019 catalogue even when it comes last',async()=>{
   const nodes={},node=k=>nodes[k]||={dataset:{},appendChild(){},addEventListener(){},isConnected:true};
   let seen,links,mark='';
   const m=await loadShelf(dir,'app-bills.js',{$:node,el:()=>node('section'),esc:String,setText(){},shelfTitles:()=>new Map(),matchingFile:()=>null,kciIssue:()=>'',kciWhen:()=>'',titleHtml:(t,marks)=>t+marks,
     pfind:{aboutCase(){},caseResults:async()=>({rows:[{t:'모의 논문',a:[],journal:'모의 학술지'}],failed:0})},readableMark:()=>mark,paperLinks:()=>new Promise(r=>links=r),
     IntersectionObserver:class{constructor(f){seen=f;}observe(target){seen([{isIntersecting:true,target}]);}unobserve(){}}},{expose:['aboutSec']});
   m.aboutSec(node('box'),'2020헌마1');await tick();
   const list=node('.cs-about-l');assert.match(list.innerHTML,/모의 논문/);assert.doesNotMatch(list.innerHTML,/pp-open/);
   mark=' <em class="pp-open">PDF</em>';links();await tick();
   assert.match(list.innerHTML,/pp-open/);
 });
}
