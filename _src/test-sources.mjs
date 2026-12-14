import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const data=JSON.parse(read('../1502/kci/sources.json'));
const entries=['03','06'].flatMap(m=>JSON.parse(read('../1502/kci/law/2026-'+m+'.json'))).filter(x=>x.j==='헌법학연구');
const tick=()=>new Promise(r=>setImmediate(r));
for(const room of ['0608','1502']){
 const src=read('../'+room+'/app.js');
 const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
 function fixture(){
   const elements={},slots=[],uploads=[],alerts=[],links=[],api={paperPdf:async()=>null};
   const el=()=>({isConnected:true,append(){},remove(){},click(){links.push(this)},replaceChildren(){}});
   const $=s=>elements[s]??=el();
   const ctx={api,el,$,toast:s=>alerts.push(s),upload:fs=>uploads.push(...fs),closeSheet(){},
     document:{querySelectorAll:()=>slots,body:{appendChild(){}}},
     fetch:async()=>({ok:true,json:async()=>data}),papers:{mainTitle:t=>t,norm:s=>s},unbidi:s=>s,
     kci:{artiIdOf:s=>s.replace(/^KCI_FI(\d{9})\.pdf$/,'ART$1').match(/^ART\d{9}$/)?.[0]||''},
     esc:s=>s,safeHref:s=>s,stem:s=>s.split('.')[0],hasAuthor:s=>s.includes('_'),setTimeout:()=>0};
   const code=slice('const kciJn =','function kciRow(')+slice('const societySites =','function paperSources(')+slice('function matchingFile(','function shelfTitles(');
   const methods=Function(...Object.keys(ctx),code.replaceAll('import.meta.url',"'https://0128.kr/"+room+"/app.js'")+
     ';return {publisherRoute,paperLinks,paperShortcut,paperActions,paperFileError,matchingFile}')(...Object.values(ctx));
   return {...methods,slots,api,uploads,links,alerts,$};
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
 test(room+' public papers match the publisher, issue and file, also after the list loads',async()=>{
   const {publisherRoute:route,paperLinks,paperShortcut:action,paperActions,$,slots}=fixture();
   const ids=new Map();
   const files=new URL('../1502/kci/law/',import.meta.url);
   for(const name of readdirSync(files).filter(n=>/^\d{4}-\d{2}\.json$/.test(n))){
     for(const r of JSON.parse(read('../1502/kci/law/'+name))) ids.set(r.id,r);
   }
   const visible=ids.get('ART003399609'),issue=ids.get('ART003348308');
   const slot=x=>({dataset:{article:x.id,journal:x.j,pub:x.p,opened:x.open?'1':''},innerHTML:''});
   slots.push(slot(visible),slot(issue),slot({...issue,open:true}));
   assert.doesNotMatch(action(visible),/download_pdf/);
   await paperLinks();
   assert.match(slots[0].innerHTML,/pid=lj-95-0-1"/);
   assert.match(slots[1].innerHTML,/권호 PDF/);
   assert.equal(slots[2].innerHTML,'');
   assert.match(action({...issue,open:true}),/kci\.go\.kr/);
   assert.match(action({...visible,kci:visible.id,id:'merged',journal:visible.j,publisher:visible.p}),/>PDF</);
   assert.match(action({...visible,open:true}),/download_pdf/);
   assert.match(action(visible,{id:'saved'}),/data-open="saved"/);
   assert.equal(route({...visible,p:'다른 기관'}),undefined);
   assert.equal(route({...visible,j:'형사정책연구',p:''}).type,'search');
   for(const bad of ['2&key=3','03','../1','1?x','1#f',[],0,null]){
     assert.equal(route(visible,{official:{[visible.id]:['knu','95',bad]}}).type,'search');
   }
   assert.match(route(ids.get('ART003172291')).url,/lj-88-0-303$/);
   assert.match(route(ids.get('ART003394506')).url,/bid=0003&list_no=18885&seq=1$/);
   assert.match(route(ids.get('ART003345480')).url,/bid=mpblegpst&list_key=134315&seq=1$/);
   const pdf=new Set();
   for(const [id,[host]] of Object.entries(data.official)){
     const x=ids.get(id);
     if(!x) continue; // the rolling catalogue can age out an older paper
     const out=route(x),url=new URL(out.url);
     assert.ok(['www.knulaw.org','www.kicj.re.kr','kicj.re.kr','www.moleg.go.kr','ri.ccourt.go.kr'].includes(url.host));
     assert.equal(out.type,host==='cri'?'issue':'pdf');
     if(host!=='cri'){assert.ok(!pdf.has(out.url));pdf.add(out.url);}
   }
   assert.ok(pdf.size>=141);
   paperActions({isConnected:true},issue);await tick();
   assert.match($('.cs-source-note').textContent,/인쇄면 3쪽/);
   assert.doesNotMatch($('.cs-probe').textContent,/찾지 못/);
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
