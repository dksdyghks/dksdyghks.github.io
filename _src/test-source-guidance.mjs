import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const tick=()=>new Promise(fn=>setImmediate(fn));
const make=(id,j,p,extra={})=>({id,j,p,t:'모의 공개 논문',a:['모의 저자'],...extra});
const id='ART000000001',vol='ART000000002',attach='ART000000003',preview='ART000000004';
const data={pdf:{},jams:{},official:{[id]:['knu','95','1'],[vol]:['cri','13','1']},kpla:{[attach]:'19671640'},kciPreview:{[attach]:'2026-12-14',[preview]:'2026-12-14'}};
for(const room of ['1502','0608','_src/site/shelf']){
 const src=appText(new URL(room.startsWith('_src')?'./site/shelf/app.js':'../'+room+'/app.js',import.meta.url));
 const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
 function fixture(catalogue=data,late=false){
   const elems=new Map(),uploads=[],alerts=[];
   let complete;
   const el=()=>({dataset:{},isConnected:true,append(){},remove(){},click(){},replaceChildren(){},writes:0,
     set innerHTML(v){this.html=v;this.writes++;},get innerHTML(){return this.html||'';}});
   const $=s=>{if(!elems.has(s))elems.set(s,el());return elems.get(s);};
   const fetch=()=>late?new Promise(r=>complete=()=>r({ok:true,json:async()=>catalogue})):Promise.resolve({ok:true,json:async()=>catalogue});
   const ctx={api:{paperPdf:async()=>{throw Error('fixture offline provider');}},el,$,toast:s=>alerts.push(s),upload:(fs,original)=>uploads.push({names:fs.map(x=>x.name),original}),closeSheet(){},
     document:{querySelectorAll:()=>[],querySelector:()=>null},fetch,papers:{mainTitle:t=>t,norm:s=>s},unbidi:s=>s,
     kci:{artiIdOf:n=>n.match(/KCI_FI(\d{9})/)?.[1]?'ART'+n.match(/KCI_FI(\d{9})/)[1]:''},
     esc:s=>s,safeHref:s=>s};
   const code=part('const kciJn =','function kciRow(')+part('const societySites =','function paperSources(');
   const methods=Function(...Object.keys(ctx),code.replaceAll('import.meta.url',"'https://0128.kr/app.js'")+
     ';return {paperLinks,paperActions}')(...Object.values(ctx));
   return {...methods,$,uploads,alerts,complete:()=>complete()};
 }
 test(room+' source feedback reflects verified routes (including late catalogue) and keeps an unchanged link',async()=>{
   const f=fixture(data,true),x=make(attach,'공법연구','한국공법학회');
   const later=f.paperActions({isConnected:true},x);
   await tick();
   assert.match(f.$('.cs-probe').textContent,/조회 실패/);
   f.complete();await tick();
   assert.match(f.$('.cs-source-note').textContent,/미리보기.*전문이 아닙니다/);
   assert.match(f.$('.cs-source-note').textContent,/첨부 PDF/);
   assert.equal(f.$('.cs-probe').textContent,'');
   const d=fixture();await d.paperLinks();
   const y=make(id,'법학논고','법학연구원',{open:true});
   const update=d.paperActions({isConnected:true},y);await tick();
   assert.match(d.$('.cs-source-note').textContent,/발행처 PDF가 열리지 않으면 KCI 원문/);
   assert.equal(d.$('.cs-probe').textContent,'');
   const node=d.$('.cs-society'),writes=node.writes;
   update({id:y.id,open:true});assert.equal(node.writes,writes);
   const p=fixture();await p.paperLinks();
   p.paperActions({isConnected:true},make(preview,'모의 학술지','모의 학회'));await tick();
   assert.match(p.$('.cs-source-note').textContent,/미리보기.*전문이 아닙니다/);
   assert.match(p.$('.cs-probe').textContent,/조회 실패/);
 });
 test(room+' entire-issue PDF uses ordinary upload, separate paper picker keeps exact article identity',async()=>{
   const f=fixture(),r=make(vol,'헌법재판연구','헌법재판연구원',{fp:'3',open:true});
   await f.paperLinks();f.paperActions({isConnected:true},r);await tick();
   assert.match(f.$('.cs-source-note').textContent,/한 권 전체.*3쪽/);
   assert.equal(f.$('.cs-select-issue').hidden,false);
   assert.equal(f.$('.cs-select').textContent,'논문 PDF 책장에 넣기');
   const issue=f.$('.cs-put input[data-issue]'),one=f.$('.cs-put input');
   issue.files=[];await issue.onchange();assert.equal(f.uploads.length,0);
   issue.files=[new File(['not pdf'],'권호.zip')];await issue.onchange();assert.equal(f.uploads.length,0);
   issue.files=[new File(['%PDF-1.7'],'제13권 제1호 전체.pdf')];await issue.onchange();
   assert.deepEqual(f.uploads,[{names:['제13권 제1호 전체.pdf'],original:undefined}]);
   one.files=[new File(['%PDF-1.7'],'KCI_FI000000002.pdf')];await one.onchange();
   assert.deepEqual(f.uploads[1],{names:['모의 저자_모의 공개 논문.pdf'],original:'KCI_FI000000002.pdf'});
   const d=fixture();await d.paperLinks();d.paperActions({isConnected:true},make(preview,'학술지','학회'));await tick();
   assert.equal(d.$('.cs-select-issue').hidden,true);
   assert.equal(d.$('.cs-select').textContent,'받은 PDF 책장에 넣기');
 });
}
