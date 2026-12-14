import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const data=JSON.parse(read('../1502/kci/sources.json'));
const entries=['03','06'].flatMap(m=>JSON.parse(read('../1502/kci/law/2026-'+m+'.json'))).filter(x=>x.j==='헌법학연구');
const tick=()=>new Promise(r=>setImmediate(r));
for(const room of ['0608','1502']){
 const src=read('../'+room+'/app.js');
 const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
 function fixture(){
   const elements={},uploads=[],alerts=[],links=[],api={paperPdf:async()=>null};
   const el=()=>({isConnected:true,append(){},remove(){},click(){links.push(this)},replaceChildren(){}});
   const $=s=>elements[s]??=el();
   const ctx={api,el,$,toast:s=>alerts.push(s),upload:fs=>uploads.push(...fs),closeSheet(){},
     document:{querySelectorAll:()=>[],body:{appendChild(){}}},
     fetch:async()=>({ok:true,json:async()=>data}),papers:{mainTitle:t=>t,norm:s=>s},unbidi:s=>s,
     kci:{artiIdOf:s=>s.replace(/^KCI_FI(\d{9})\.pdf$/,'ART$1').match(/^ART\d{9}$/)?.[0]||''},
     esc:s=>s,safeHref:s=>s,stem:s=>s.split('.')[0],hasAuthor:s=>s.includes('_'),setTimeout:()=>0};
   const code=slice('const kciJn =','function kciRow(')+slice('const societySites =','function paperSources(')+slice('function matchingFile(','function shelfTitles(');
   const methods=Function(...Object.keys(ctx),code.replaceAll('import.meta.url',"'https://0128.kr/"+room+"/app.js'")+
     ';return {publisherRoute,paperLinks,paperShortcut,paperActions,paperFileError,matchingFile}')(...Object.values(ctx));
   return {...methods,api,uploads,links,alerts,$};
 }
 test(room+' official routes keep search, HWP, PDF and unconfirmed sources distinct',async()=>{
   const {publisherRoute:route,paperLinks,paperShortcut:action}=fixture();
   assert.ok(src.includes((room==='0608'?'../1502/':'./')+'kci/sources.json'));
   await paperLinks();
   assert.equal(entries.length,23);
   assert.equal(new Set(entries.map(x=>route(x).url)).size,23);
   for(const x of entries)assert.equal(route(x).type,'article');
   const a=entries.find(x=>x.id==='ART003360103'),b=entries.find(x=>x.id==='ART003326842');
   assert.match(route(a).url,/SJ0000001807.*submCnt=1$/);
   assert.match(action(a),/학회 PDF/);assert.match(action(b),/HWP/);
   assert.match(action(a,{id:'file'}),/data-open="file"/);
   const q={...a,id:'ART003394729'};
   assert.equal(route(q,{jams:{}}).type,'search');
   assert.match(action({...q,j:'공법연구',p:'한국공법학회'}),/www\.kpla\.or\.kr\/article-search/);
   assert.equal(route({...a,p:'다른 학회'}),undefined);
   assert.equal(route({...q,j:'형사법연구',p:'한국형사법학회'}).url.split('/')[2],'kcla.jams.or.kr');
   assert.equal(route(q,{jams:{[q.id]:['k-cla','../','1','x','2']}}).type,'search');
   assert.doesNotMatch(action(q),/학회 PDF/);
   const d={pdf:{[a.id]:['toji','2026-12-13']}},p={...a,j:'토지공법연구'};
   assert.equal(route(p,d,Date.parse('2026-12-14')).type,'pdf');
   assert.equal(route(p,d,Date.parse('2027-03-14')),undefined);
   assert.equal(route({...p,j:'미상'},d),undefined);
 });
 test(room+' late DOI restarts the lookup, and an earlier miss cannot overwrite success',async()=>{
   const {paperActions,api,$,uploads,links}=fixture();let resolve;
   const pdf=new Blob(['%PDF-1.7 test']);
   api.paperPdf=({doi,probe})=>!doi?new Promise(r=>resolve=r):Promise.resolve(probe?{host:'example.org'}:{blob:pdf});
   const update=paperActions({isConnected:true},{...entries[0],doi:''});
   update({doi:'10.1234/example',open:true});await tick();
   resolve(null);await tick();
   const at=$('.cs-get-at');
   assert.match(at.innerHTML,/PDF 받기/);
   assert.match($('.cs-kci').innerHTML,/공개 원문/);
   for(const v of ['save','shelf']){
     const b={dataset:{pdf:v}};await at.onclick({target:{closest:()=>b}});
     assert.equal(b.disabled,false);assert.equal(links.length,1);
     assert.equal(uploads.length,v==='save'?0:1);
   }
   assert.equal(uploads[0].type,'application/pdf');URL.revokeObjectURL(links[0].href);
 });
 test(room+' bad, mismatched and stale PDFs stay out of the shelf',async()=>{
   const {paperActions,$,alerts,uploads,matchingFile}=fixture();
   const box={isConnected:true},x=entries[0];
   paperActions(box,x);const inp=$('.cs-put input');
   async function pick(name,text){inp.files=[new File([text],name)];await inp.onchange();}
   await pick('article.pdf','<html>not a pdf</html>');
   await pick('KCI_FI000000001.pdf','%PDF-1.7');
   assert.equal(alerts.length,2);assert.equal(uploads.length,0);
   await pick('article.pdf','%PDF-1.7');assert.equal(uploads.length,1);
   box.isConnected=false;await pick('article.pdf','%PDF-1.7');assert.equal(uploads.length,1);
   const m=new Map([[x.t,{name:'다른저자_논문.pdf'}]]);assert.ok(!matchingFile(m,x));
   m.set(x.t,{name:x.a[0]+'_논문.pdf'});assert.ok(matchingFile(m,x));
   m.duplicates=new Set([x.t]);assert.ok(!matchingFile(m,x));
 });
}
for (const path of ['site/log','../log'])test(path+' title-led entries preserve metadata, real covers and search excerpts',()=>{
 const src=read(path+'/log.js');
 const block=src.slice(src.indexOf('function caption('),src.indexOf('const SK ='));
 const card=Function('esc','showDate','foundText','phrases','excerptLine','ICON','cardImg',block+';return card')(String,String,String,String,()=>'<span class="ex">본문</span>',{lock:'lock'},()=>'<img>');
 const post={id:'example',cat:'강의',date:'2026-03-01',title:'제목'};
 assert.match(card(post,0),/본문/);assert.doesNotMatch(card(post,0),/bookplate/);
 const line=card({...post,private:true},1,null,true);
 for(const text of [post.title,post.date,post.cat,'비공개','?p=example'])assert.ok(line.includes(text));
 assert.doesNotMatch(line,/본문/);assert.match(card(post,1,['본문']),/본문/);
 assert.match(card({...post,cover:'img'},1),/<img>/);
});
