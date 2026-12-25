import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import { journalPage } from './site/shelf/journal-pages.js';
import { loadShelf } from './lib-module-harness.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const data=JSON.parse(read('../1502/kci/sources.json'));
const entries=['03','06'].flatMap(m=>JSON.parse(read('../1502/kci/law/2026-'+m+'.json'))).filter(x=>x.j==='헌법학연구'&&data.jams[x.id]);
const tick=()=>new Promise(r=>setImmediate(r));
// A gathered row as it stands before KCI has said whether it opens the paper. The nightly gathering learns that answer sooner or
// later, and what it learns must not decide these tests (nor hold up the night's index).
const unanswered=({open,...x})=>x;
for(const room of ['0608','1502']){
 const dir=new URL('../'+room+'/',import.meta.url), src=read('../'+room+'/app-paper-sheet.js');
 const papers=await import(new URL('papers.js',dir)), kci=await import(new URL('kci.js',dir));
 // The paper sheet's sources and shelf matching (app-paper-sheet.js, with app-kci.js's kciJn) as shipped, each fixture with
 // its own catalogue, clock and shelf.
 async function fixture(catalogue=data,files=[],more={}){
   const elements={},slots=[],uploads=[],alerts=[],saved=[],api={paperPdf:async()=>null};
   let now=Date.now();
   class TestDate extends Date { static now(){return now;} }
   const el=()=>({dataset:{},isConnected:true,append(){},replaceChildren(){}});
   const $=s=>elements[s]??=el();
   const ctx={isDoc:()=>false,journalPage,naming:await import(new URL('naming.js',dir)),Date:TestDate,api,el,$,liveFiles:()=>files,toast:s=>alerts.push(s),upload:(fs,original)=>{uploads.push(...fs);uploads.original=original},closeSheet(){},saveFile:(blob,name)=>saved.push(name),
     document:{querySelectorAll:()=>slots},
     fetch:async()=>({ok:true,json:async()=>catalogue}),papers:{mainTitle:t=>t,tidyTitle:papers.tidyTitle,norm:s=>s,catalogueDoi:papers.catalogueDoi},unbidi:s=>s,
     kci,
     esc:s=>s,safeHref:s=>s,stem:s=>s.split('.')[0],hasAuthor:s=>s.includes('_'),setTimeout:()=>0,...more};
   const m=await loadShelf(dir,['app-paper-sheet.js','app-kci.js'],ctx,{expose:['paperActions','paperFileError']});
   const methods=Object.fromEntries(['publisherRoute','paperAccess','paperLinks','paperShortcut','paperActions','paperFileError','matchingFile','shelfTitles'].map(k=>[k,m[k]]));
   return {...methods,slots,api,uploads,saved,alerts,$,advance:ms=>{now+=ms}};
 }
 test(room+' a paper without a KCI number gets its own file once the list of them is there, and keeps it when KCI numbers it',async()=>{
   let list=null, wake;const early={earlyPaper:({t})=>list?.[t],load:f=>{wake=f},told:()=>!!list};
   const {paperAccess:access,paperShortcut:action,paperLinks,slots}=await fixture({...data,official:{}},[],{early});
   const pac=(t,extra)=>({t,a:['홍길동'],y:'2025',v:'11',i:'1',fp:'3',journal:'미디어와 인격권',publisher:'언론중재위원회',free:true,...extra});
   const rows=[pac('초상권의 범위'),pac('성명권의 범위',{fp:'43'}),{...pac('Imagined Opinion'),journal:'The Asian Journal for Public Opinion Research',publisher:'아시아여론연구소'},pac('음성권의 범위',{id:'ART000000099'})];
   await paperLinks();
   for(const x of rows){assert.notEqual(access(x).state,'file');const html=action(x),k=/data-k="([^"]*)"/.exec(html)[1],at=n=>(new RegExp(` data-${n}="([^"]*)"`).exec(html) || [])[1] || '';
     slots.push({dataset:{k,article:x.id || '',journal:at('journal') || x.journal,pub:at('pub') || x.publisher,y:x.y,i:x.i,verified:'0',opened:''},innerHTML:html});}
   list={'초상권의 범위':{record:['pac','8001','1']},'성명권의 범위':{record:['pac','1100','2']},'Imagined Opinion':{record:['ks','202400000000001','1']},'음성권의 범위':{record:['pac','8002','1']}};
   wake();
   for(const [n,url,word] of [[0,/_sub&sub_idx=8001"/,'>PDF<'],[1,/magazine&idx=1100&field=pdf_nm"/,'>권호 PDF<'],[2,/JAKO202400000000001\.pdf"/,'>PDF<'],[3,/_sub&sub_idx=8002"/,'>PDF<']]){
     assert.match(slots[n].innerHTML,url);assert.ok(slots[n].innerHTML.includes(word));assert.equal(access(rows[n]).state,'file');
   }
   const paper=access(rows[2]).route;assert.equal(paper.label,'AJPOR PDF · KoreaScience');
   assert.deepEqual([paper.site.label,paper.site.url],['AJPOR 논문 페이지 · KoreaScience','https://koreascience.kr/article/JAKO202400000000001.do']);
   // a journal with nowhere to go before the list came keeps its row's place; two of one title each get their own
   slots.length=0;list=null;const byName={earlyPaper:({t,a})=>list?.[t+a[0]],load:f=>{wake=f},told:()=>!!list}, f2=await fixture({...data,official:{}},[],{early:byName});
   const snu=(t,a)=>({t,a:[a],y:'1972',v:'13',i:'1',journal:'서울대학교 법학',publisher:'법학연구소',free:true}), pair=[snu('판례회고','홍길동'),snu('판례회고','성춘향')];
   for(const x of pair){const html=f2.paperShortcut(x);assert.match(html,/><\/span>$/);f2.slots.push({dataset:{k:/data-k="([^"]*)"/.exec(html)[1],article:'',journal:x.journal,pub:x.publisher,verified:'0',opened:''},innerHTML:''});}
   list={'판례회고홍길동':{record:['snu','4001','1/a']},'판례회고성춘향':{record:['snu','4002','1/b']}};wake();
   assert.deepEqual(f2.slots.map(s=>/10371\/(\d+)\/1\/[ab]\.pdf/.exec(s.innerHTML)?.[1]),['4001','4002']);
   // its sheet does not say there is no PDF while that list is still on its way, and takes the button when it comes
   list=null;let came;const slow={...early,load:()=>new Promise(r=>{came=r})}, f3=await fixture({...data,official:{}},[],{early:slow}), one=snu('사무관리','홍길동');
   f3.paperActions({isConnected:true},one);await tick();assert.doesNotMatch(f3.$('.cs-probe').textContent || '',/찾지 못/);assert.doesNotMatch(f3.$('.cs-society').innerHTML || '',/bitstream/);
   list={'사무관리':{record:['snu','4003','1/c']}};came();await tick();assert.match(f3.$('.cs-society').innerHTML,/10371\/4003\/1\/c\.pdf/);
   f3.paperActions({isConnected:true},snu('다른 글','홍길동'));await tick();assert.match(f3.$('.cs-probe').textContent,/찾지 못/);
   // KCI's own original, where it has one, comes first; a number alone is no word of this list's (that is sources.json's)
   assert.equal(access({...rows[3],open:true}).state,'kci');
   assert.notEqual(access({...rows[3],free:false}).state,'file');
 });
 test(room+' official routes keep search, HWP, PDF and unconfirmed sources distinct',async()=>{
   const {publisherRoute:route,paperLinks,paperShortcut:action}=await fixture();
   assert.ok(src.includes((room==='0608'?'../1502/':'./')+'kci/sources.json'));
   await paperLinks();
   assert.ok(entries.length>=23);
   assert.equal(new Set(entries.map(x=>route(x).url)).size,entries.length);
   for(const x of entries) {
     // The society's article page still advertises its original attachment.
     // Each of these papers has an independently verified individual PDF.
     assert.equal(route(x).type,'pdf');
     assert.equal(route(x).url,'https://k-cla.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI'+x.id.slice(3));
     const noIssue={...x,i:''};
     assert.equal(route(noIssue).type,'article');
     assert.equal(route(noIssue).format,data.jams[x.id][5]);
     assert.doesNotMatch(action(noIssue),/poDownload/);
   }
   const a=entries.find(x=>x.id==='ART003360103'),b=entries.find(x=>x.id==='ART003326842');
   assert.match(route(a).url,/KCI_FI003360103$/);
   assert.match(route({...a,i:'3'}).url,/SJ0000001807.*submCnt=1$/);
   assert.notEqual(route({...a,t:'같은 호의 다른 논문'}).type,'pdf');
   assert.match(action(a),/학회 PDF/);assert.match(action(b),/KCI_FI003326842/);
   assert.match(action({...b,i:''}),/학회 HWP/);
   assert.match(action(a,{id:'file'}),/data-open="file"/);
   const q={...a,id:'ART003394729',j:'세계헌법연구',p:'세계헌법학회한국학회'};
   assert.equal(route(q,{jams:{}}).type,'search');
   assert.match(action({...q,j:'공법연구',p:'한국공법학회'}),/www\.kpla\.or\.kr\/article-search/);
   assert.equal(route({...a,p:'다른 학회'}),undefined);
   assert.equal(route({...q,j:'형사법연구',p:'한국형사법학회'}).url.split('/')[2],'kcla.jams.or.kr');
   assert.equal(route(q,{jams:{[q.id]:['kaiacl','../','1','x','2']}}).type,'search');
   assert.doesNotMatch(action(q),/학회 PDF/);
   const d={pdf:{[a.id]:['toji','2026-12-13']}},p={...a,j:'토지공법연구'};
   assert.equal(route(p,d,Date.parse('2026-12-14')).type,'pdf');
   assert.equal(route(p,d,Date.parse('2027-03-14')),undefined);
   assert.equal(route({...p,j:'미상'},d),undefined);
 });
 test(room+' public papers match the publisher, issue and file, also after the list loads',async()=>{
   const {publisherRoute:route,paperAccess:access,paperLinks,paperShortcut:action,paperActions,$,slots}=await fixture({...data,kci:{}});
   const ids=new Map();
   const files=new URL('../1502/kci/law/',import.meta.url);
   for(const name of readdirSync(files).filter(n=>/^\d{4}-\d{2}\.json$/.test(n))){
     for(const r of JSON.parse(read('../1502/kci/law/'+name))) ids.set(r.id,r);
   }
   const visible=unanswered(ids.get('ART003399609')),issue=unanswered(ids.get('ART003348308'));
   const slot=x=>({dataset:{article:x.id,journal:x.j,pub:x.p,opened:x.open?'1':''},innerHTML:''});
   slots.push(slot(visible),slot(issue),slot({...issue,open:true}));
   assert.doesNotMatch(action(visible),/download_pdf/);
   await paperLinks();
   assert.match(slots[0].innerHTML,/pid=lj-95-0-1"/);
   assert.match(slots[1].innerHTML,/권호 PDF/);
   assert.match(slots[2].innerHTML,/KCI 원문/);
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
   // 인하대 법학연구: KCI lists it as 법학연구 · 법학연구소, the same as other journals.
   // Only the verified record links it, never the society entry for 한국법학회's 법학연구.
   const inha={...visible,sere:'SER000012159',id:'ART000000034',j:'법학연구',p:'법학연구소'};
   const inhaRoute=route(inha,{official:{[inha.id]:['inha','192500','187056']}});
   assert.equal(inhaRoute.type,'pdf');assert.equal(inhaRoute.url,'https://ils.inha.ac.kr/bbs/ils/3464/187056/download.do');
   assert.equal(route(inha,{official:{}}).type,'search');   // (no file known: the institute's own list)
   for(const bad of [['inha','192500','12'],['inha','192500','1/x'],['knu','192500','187056']])
     assert.notEqual(route(inha,{official:{[inha.id]:bad}})?.type,'pdf');
   assert.equal(route({...inha,p:'법학연구원'},{official:{[inha.id]:['inha','192500','187056']}}),undefined);
   assert.equal(route({...inha,sere:'001866'},{official:{[inha.id]:['inha','192500','187056']}}),undefined);
   const gnu={...inha,sere:'SER000000706',id:'ART000000031'};
   assert.equal(route(gnu,{official:{[gnu.id]:['gnu','6013608','17ead746a58eea194410aece0031eabd']}}).url,
     'https://www.gnu.ac.kr/common/nttFileDownload.do?fileKey=17ead746a58eea194410aece0031eabd');
   for(const bad of [['gnu','6013608','17EAD746'],['gnu','6013608','17ead746a58eea194410aece0031eabd&x'],['gnu','x','17ead746a58eea194410aece0031eabd']])
     assert.notEqual(route(gnu,{official:{[gnu.id]:bad}})?.type,'pdf');
   assert.equal(route({...gnu,p:'한국법학회'},{official:{[gnu.id]:['gnu','6013608','17ead746a58eea194410aece0031eabd']}}),undefined);
   // KoreaScience: only for the two societies it serves, by the number of its article page.
   const medical={...visible,id:'ART000000036',j:'의료법학',p:'대한의료법학회'};
   assert.equal(route(medical,{official:{[medical.id]:['ks','202100000000001','1']}}).url,'https://koreascience.kr/article/JAKO202100000000001.pdf');
   assert.equal(route({...medical,j:'항공우주정책 ·법학회지',p:'한국항공우주정책⋅법학회'},{official:{[medical.id]:['ks','202100000000001','1']}}).type,'pdf');
   // (no file known there: the society's own, by the paper's KCI number)
   const own='https://lawmed.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI000000036';
   assert.equal(route(medical,{official:{}}).url,own);
   assert.match(route(medical,{official:{[medical.id]:['ks','202100000000001','1']}}).site.url,/^https:\/\/lawmed\.jams\.or\.kr\/co\/com\//);   // (its search beside the file)
   for(const bad of [['ks','2021','1'],['ks','20210000000000x','1'],['ks','202100000000001','2'],['ks','202100000000001/..','1']])
     assert.equal(route(medical,{official:{[medical.id]:bad}}).url,own);
   assert.notEqual(route({...medical,p:'다른 기관'},{official:{[medical.id]:['ks','202100000000001','1']}})?.type,'pdf');
   assert.notEqual(route({...medical,j:'법제'},{official:{[medical.id]:['ks','202100000000001','1']}})?.type,'pdf');
   // 비교법연구: the PDF of the whole issue, from either folder of the college's site.
   const comparative={...visible,id:'ART000000037',j:'비교법연구',p:'비교법문화연구소'}, hex='0123456789ABCDEF0123456789ABCDEF.pdf';
   const moved=route(comparative,{official:{[comparative.id]:['dongguk','197396',hex]}});
   assert.equal(moved.type,'issue');
   assert.equal(decodeURIComponent(moved.url),'https://law.dongguk.edu/cmmn/fileDown.do?filename=비교법연구.pdf&filepath=/law/files/article/research3/197396/&filerealname='+hex);
   assert.match(route(comparative,{official:{[comparative.id]:['dongguk','17132','3529426314_3bdG8qFS_EBB984.pdf']}}).url,/filepath=\/old_files\/law\/data\/file\/law5_4_1\/&filerealname=3529426314_3bdG8qFS_EBB984\.pdf$/);
   assert.equal(route(comparative,{official:{}}).type,'search');   // (an issue not on the list: the publisher's own page)
   for(const bad of [['dongguk','197396','../'+hex],['dongguk','197396',hex+'&x=1'],['dongguk','1/2',hex],['dongguk','197396','목차.pdf'],['dongguk','197396',1]])
     assert.equal(route(comparative,{official:{[comparative.id]:bad}}).type,'search');
   assert.notEqual(route({...comparative,p:'다른 기관'},{official:{[comparative.id]:['dongguk','197396',hex]}})?.type,'issue');
   const build={...visible,id:'ART000000039',j:'건설법연구',p:'사단법인 건설법학회'},hash='0123456789abcdef0123456789abcdef';
   assert.equal(route(build,{official:{[build.id]:['cudla',hash,'1']}}).url,`https://www.cudla.or.kr/_files/ugd/62d69d_${hash}.pdf`);
   for(const bad of [['cudla',hash+'/..','1'],['cudla',hash,'2']]) assert.notEqual(route(build,{official:{[build.id]:bad}})?.type,'pdf');
   // The societies whose papers have a page of their own beside the file: the file first, that page next to it, else the society's search.
   for(const [j,p,host,good,url,bads] of [
     ['서울국제법연구','서울국제법연구원','sila',['sila','4139','1'],'https://sila.or.kr/article/publications/4/4139/',[['sila','4139','2'],['sila','4139/..','1'],['sila','41390000','1']]],
     ['연세법학','연세법학회','yla',['ysl','1234567','1'],'https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=3100&pubKey=30285&detailKEYN=1234567',[['ysl','123','1'],['ysl','1234567','2']]]]){
     const x={...visible,id:'ART000000038',j,p}, file=route(x,{official:{[x.id]:good}});
     assert.equal(file.type,'pdf');assert.equal(file.url,'https://'+host+'.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI000000038');
     assert.equal(file.site.type,'article');assert.equal(file.site.format,j==='연세법학'?'pdf':undefined);assert.equal(file.site.url,url);
     for(const bad of bads)assert.equal(route(x,{official:{[x.id]:bad}}).site.type,'search');
     assert.equal(route({...x,p:'다른 기관'},{official:{[x.id]:good}}),undefined);
     assert.notEqual(route({...x,j:'가상법학'},{official:{[x.id]:good}})?.type,'article');
   }
   // The papers' own pages at a publisher whose files are not known: pages, never offered as a PDF nor counted as a readable file,
   // each only for its own journal and publisher.
   for(const [j,p,good,url,bads] of [
     ['인권과 정의','대한변호사협회',['kba','1234','1'],/^https:\/\/www\.koreanbar\.or\.kr\/pages\/board\/view\.asp\?page=1&types=11&seq=1234$/,[['kba','1234','3'],['kba','1234&x=1','1']]],
     ['인권과 정의','대한변호사협회',['kba','1234','2'],/^https:\/\/www\.koreanbar\.or\.kr\/pages\/board\/view\.asp\?page=1&types=11&seq=1234$/,[['kbaf','1234','3']]]]){
     const x={...visible,id:'ART000000040',j,p}, r=route(x,{official:{[x.id]:good}});
     assert.equal(r.type,'article');assert.equal(r.format,undefined);assert.match(r.url,url);
     for(const bad of bads)assert.equal(route(x,{official:{[x.id]:bad}}).type,'search');
     assert.notEqual(route({...x,p:'다른 기관'},{official:{[x.id]:good}})?.type,'article');
     assert.notEqual(route({...x,j:'가상법학'},{official:{[x.id]:good}})?.type,'article');
   }
   // Files the universities give paper by paper open ahead of KCI's page; an issue's file and a post never claim to be the paper's PDF.
   for(const [j,p,good,type,url,bads] of [
     ['성균관법학','법학연구원',['skkuf','3301','02'],'pdf','https://sls.skku.edu/_res/sls/etc/3301_02.pdf',[['skkuf','3301','../1'],['skkuf','33011','02']]],
     ['성균관법학','법학연구소',['skku','12345','54321'],'pdf','https://sls.skku.edu/sls/research_glocal_pub.do?mode=download&articleNo=12345&attachNo=54321',[['skku','12345','5&x']]],
     ['성균관법학','법학연구원',['skkui','12345','54321'],'issue','https://sls.skku.edu/sls/research_glocal_pub.do?mode=download&articleNo=12345&attachNo=54321',[['skkui','1','54321']]],
     ['일감부동산법학','법학연구소',['konkuk','123','33'],'pdf','http://ils.konkuk.ac.kr/board_common/file_download.asp?Board_Key=33&File_Key=123&flag=4',[['konkuk','123','34']]],
     ['법과정책','법과정책연구원',['jeju','123','1'],'article','https://lawins.jejunu.ac.kr/bbs/board.php?bo_table=policy_4&wr_id=123&bo_id=policy',[['jeju','123','2']]],
     ['국제법무','법과정책연구원',['jeju','123','1'],'article','https://lawins.jejunu.ac.kr/bbs/board.php?bo_table=policy_4&wr_id=123&bo_id=law',[['jeju','1/2','1']]],
     ['경제규제와 법','법학연구소',['celpu','12','1'],'article','https://celpu.snu.ac.kr/bbs/board.php?bo_table=journal&wr_id=12',[['celpu','12','2']]],
     ['법과정책연구','한국법정책학회',['kalp','1124','1'],'article','https://kalp.or.kr/bbs/board.php?bo_table=article1&wr_id=1124',[['kalp','1124','2'],['kalp','123456','1']]]]){
     const x={...visible,id:'ART000000041',j,p}, r=route(x,{official:{[x.id]:good}});
     assert.equal(r.type,type,j);assert.equal(r.url,url);assert.equal(!!r.directFirst,type==='pdf' && good[0]!=='konkuk');
     if(good[0]==='konkuk')assert.deepEqual([true,false].map(open=>access({...x,open,o:'1'},{official:{[x.id]:good}}).target.type),['kci','pdf']);   // (its address was seen not to open: KCI first, where it has the paper)
     for(const bad of bads)assert.equal(route(x,{official:{[x.id]:bad}}).type,'search',j);
     assert.notEqual(route({...x,j:'가상법학'},{official:{[x.id]:good}})?.type,type);
   }
   // These societies give each paper on a page of its own, its PDF behind the button there: one press from the file, so it counts as one.
   for(const [j,p,good,url,from,bads] of [
     ['민사법학','한국민사법학회',['kacl','1234567','1'],'https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=3710&pubKey=31426&detailKEYN=1234567',false,[['kacl','12345','1'],['kela','1234567','1'],['kacl','1234567','2']]],
     ['한국의료법학회지','한국의료법학회',['kaml','1234567','1'],'https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=1130&pubKey=30811&detailKEYN=1234567',false,[['kaml','1234567','2'],['ysl','1234567','1']]],
     ['환경법연구','한국환경법학회',['kela','1234567','1'],'https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=3331&pubKey=26993&detailKEYN=1234567',false,[['kacl','1234567','1']]],
     ['교육법학연구','대한교육법학회',['ksel','123456','1'],'https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=3023&pubKey=2124&detailKEYN=123456',false,[['ksel','12345','1'],['kfl','123456','1']]],
     ['상사법연구','한국상사법학회',['korcla','1234567','1'],'https://journal.kstudy.com/service-journal/view.asp?PdfOK=True&langType=KOR&clientKey=3040&pubKey=3095&detailKEYN=1234567',false,[['korcla','123','1'],['ysl','1234567','1']]],
     ['의정논총','한국의정연구회',['kpri','488344','1'],'http://kpri.co.kr/html/sub2_04.html?pageNm=article&journal=1&code=488344',false,[['kpri','4883/4','1'],['kassl','488344','1'],['kpri','488344','2']]],
     ['사회법연구','한국사회법학회',['kassl','491169','1'],'http://www.kassl.or.kr/html/sub3_01.html?pageNm=article&journal=1&code=491169',false,[]],
     ['보호관찰','한국보호관찰학회',['kapps','488304','1'],'http://www.kapps.kr/sub_html/sub_paper_search1.html?pageNm=article&journal=1&code=488304',false,[]],
     ['토지공법연구','한국토지공법학회',['toji','4383','1'],'http://toji.or.kr/bbs/board.php?bo_table=menu03_02&wr_id=4383',false,[['toji','43/83','1'],['toji','4383','2'],['pac','4383','1']]],
     ['산업재산권','한국지식재산학회',['kipla','491362','1'],'http://kipla.or.kr/sub/sub0301.html?pageNm=article&journal=1&code=491362',false,[['kolex','491362','1']]],
     ['입법학연구','한국입법학회',['kolex','54483','1'],'http://www.kolex.or.kr/html/sub0301.html?pageNm=article&journal=2&code=54483',false,[['kolex','54483&x=1','1']]],
     ['토지공법연구','한국토지공법학회',['dbps','13059993','1'],'https://www.dbpia.co.kr/Society/articleDetail/NODE13059993?pubId=14976&selPid=&isView=N',true,[['dbps','1305999','1']]],
     ['사회보장법연구','서울대 사회보장법연구회',['dbps','13059993','1'],'https://www.dbpia.co.kr/Society/articleDetail/NODE13059993?pubId=14336&selPid=&isView=N',true,[]],
     ['국제사법연구','한국국제사법학회',['dbps','12345679','1'],'https://www.dbpia.co.kr/Society/articleDetail/NODE12345679?pubId=11691&selPid=&isView=N',true,[]],
     ['저스티스','한국법학원',['dbps','01234567','1'],'https://www.dbpia.co.kr/Society/articleDetail/NODE01234567?pubId=10434&selPid=&isView=N',true,[['dbps','1234567','1'],['dbps','1234/678','1']]],
     ['공법연구','한국공법학회',['dbps','12345678','1'],'https://www.dbpia.co.kr/Society/articleDetail/NODE12345678?pubId=14999&selPid=&isView=N',true,[['dbps','123456789','1']]]]){
     const x={...visible,id:'ART000000045',j,p,y:'2002',open:false,o:'1'}, at={official:{[x.id]:good}}, r=route(x,at);
     assert.deepEqual([r.type,r.format,r.free,!!r.from,r.url],['article','pdf',true,from,url],j);
     assert.equal(access(x,at).state,'file',j);
     for(const bad of bads)assert.notEqual(route(x,{official:{[x.id]:bad}})?.type,'article',j);
     assert.notEqual(route({...x,p:'다른 기관'},at)?.type,'article');assert.notEqual(route({...x,j:'가상법학'},at)?.type,'article');
     // a link that has to say where it is followed from gives the address of this site and nothing of the paper; the others say nothing
     slots.length=0;data.official[x.id]=good;await paperLinks();const link=action(x);delete data.official[x.id];assert.match(link,from?/rel="noopener" referrerpolicy="origin"/:/rel="noopener noreferrer"/,j);assert.equal(/referrerpolicy/.test(link),from);
     assert.match(link,/>학회 페이지</);
   }
   // (DBpia's society pages carry 인하대학교's 법학연구 alone of the journals of that name)
   const inhaAt={official:{ART000000045:['dbps','12345678','1']}}, law={...visible,id:'ART000000045',j:'법학연구',p:'법학연구소',open:false,o:'1'};
   assert.match(route({...law,sere:'SER000012159'},inhaAt).url,/NODE12345678\?pubId=12366/);assert.equal(route({...law,sere:'SER000011770'},inhaAt),undefined);
   // The boards gone through in the owner's browser: the file itself, the issue it is in, or the post that alone hands it out.
   for(const [j,p,good,type,format,url,bads] of [
     ['선진상사법률연구','법무부',['mojlaw','497656','1'],'pdf',,'https://www.moj.go.kr/bbs/moj/166/497656/download.do',[['mojlaw','497656','3'],['mojlaw','4976/6','1'],['sglaw','497656','1']]],
     ['선진상사법률연구','법무부',['mojlaw','497656','2'],'issue',,'https://www.moj.go.kr/bbs/moj/166/497656/download.do',[]],
     ['선진상사법률연구','법무부',['mojlaw','561537','0'],'article','hwp','https://www.moj.go.kr/bbs/moj/166/561537/artclView.do',[]],
     ['인권법평론','공익인권법센터',['jnu','797166','1'],'pdf',,'https://lawschool.jnu.ac.kr/bbs/lawschool/1401/797166/download.do',[['jnu','797166','2'],['jnu','7971/66','1'],['pac','797166','1']]],
     ['미디어와 인격권','언론중재위원회',['pac','8623','1'],'pdf',,'https://www.pac.or.kr/_common/new_download_file.asp?menu=magazine_sub&sub_idx=8623',[['pac','8623&x=1','1'],['pac','8623','3'],['jnu','8623','1']]],
     ['한국심리학회지:법','한국법심리학회',['accesson','60581','17-3-221'],'pdf',,'https://accesson.kr/kjfp/assets/pdf/60581/journal-17-3-221.pdf',[['accesson','60581','1'],['accesson','60581','17-3-221/1'],['accesson','60581','17-3-221-12'],['ks','60581','17-3-221']]],
     ['통일과 법률','법무부',['unilaw','3528','36444-6'],'pdf',,'https://www.unilaw.go.kr/cmm/fms/FileDown.do?atchFileId=META_000000000036444&fileSn=6&mblSe=W',[['unilaw','3528','36444'],['unilaw','3528','36444-6&x=1'],['mojlaw','3528','36444-6']]],
     ['미디어와 인격권','언론중재위원회',['pac','1162','2'],'issue',,'https://www.pac.or.kr/_common/new_download_file.asp?menu=magazine&idx=1162&field=pdf_nm',[]],
     ['The Asian Journal for Public Opinion Research','아시아여론연구소',['ks','202400000000001','1'],'pdf',,'https://koreascience.kr/article/JAKO202400000000001.pdf',[['ks','2024','1'],['ks','202400000000001','2']]],
     ['인권과 정의','대한변호사협회',['kbaf','12880','1'],'pdf',,'https://www.koreanbar.or.kr/pages/common/fileDown.asp?types=1&seq=12880',[['kbaf','12880&x=1','1'],['kbaf','12880','3'],['kbaf','0128','1']]],
     ['인권과 정의','대한변호사협회',['kbaf','5578','2'],'article','hwp','https://www.koreanbar.or.kr/pages/common/fileDown.asp?types=1&seq=5578',[]],
     ['서강법률논총','법학연구소',['sglaw','176035','1'],'pdf',,'https://lawinst.sogang.ac.kr/bbs/lawinst/4177/176035/download.do',[['sogang','176035','1']]],
     ['Journal of East Asia and International Law','(사) 이준국제법연구원',['yiil','2026-19-2','08'],'pdf',,'http://journal.yiil.org/home/pdf/publications/2026_19_2_pdf/jeail_v19n2_08.pdf',[['yiil','2026-19-2','8'],['yiil','2026/19-2','08']]],
     ['법경제학연구','한국법경제학회',['klea','326','1'],'article','pdf','http://klea.ne.kr/papers/paper/?uid=326&mod=document',[['klea','326','3']]],
     ['법경제학연구','한국법경제학회',['klea','196','2'],'article','pdf','http://klea.ne.kr/news/notice/?uid=196&mod=document',[]],
     ['서울대학교 법학','법학연구소',['snu','123456','1/1.%20%EA%B0%80%EC%83%81'],'pdf',,'https://s-space.snu.ac.kr/bitstream/10371/123456/1/1.%20%EA%B0%80%EC%83%81.pdf',[]],
     ['법학연구','충북대학교 법학연구소',['cbnu','847','1'],'article','pdf','https://lawinstitute.cbnu.ac.kr/bbs/board.php?bo_table=0301&wr_id=847',[]],
     ['과학기술과 법','법학연구소',['cbnu','456','1'],'article','pdf','https://lawinstitute.cbnu.ac.kr/bbs/board.php?bo_table=0302&wr_id=456',[['cbnu','45678','1']]],
     ['의생명과학과법','법학연구소',['wkulaw','KCI_ORTE002424761','pdf'],'pdf',,'https://wkulaw.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_ORTE002424761',[['wkulaw','KCI_FI002018242','hwp'],['wkulaw','FI0003857372','pdf']]],
     ['의생명과학과법','법학연구소',['wkulaw','FI0003857372','hwp'],'article','hwp','https://wkulaw.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=FI0003857372',[]],
     ['法學\uF941文集','법학연구원',['caulaw','768','1'],'article','pdf','http://lawresearch.cau.ac.kr/bbs/board.php?bo_table=lawbooks&wr_id=768',[]]]){
     const x={...visible,id:'ART000000046',j,p,open:false,o:'1',sere:j==='법학연구'?'SER000011770':undefined}, at={official:{[x.id]:good}}, r=route(x,at);
     assert.deepEqual([r.type,r.format,r.url],[type,format,url],j);assert.equal(access(x,at).state,'file',j);
     for(const bad of bads)assert.equal(route(x,{official:{[x.id]:bad}})?.type,'search',j);
     assert.notEqual(route({...x,j:'가상법학'},at)?.url,url);if(j==='법학연구')assert.equal(route({...x,sere:'001866'},at),undefined);
   }
   // Beside the file: the issue's post, the paper's own page, or for one KoreaScience has too its page there, another site to go to.
   {
     const beside=(j,p,rec)=>{const x={...visible,id:'ART000000046',j,p,open:false,o:'1'},s=route(x,{official:{[x.id]:rec}}).site;return [s.type,s.label,s.url];}, psy=['한국심리학회지:법','한국법심리학회'];
     assert.deepEqual(beside(...psy,['accesson','60581','17-3-221']),['article','한국법심리학회 논문 페이지','https://accesson.kr/kjfp/v.17/3/221/60581']);
     assert.deepEqual(beside(...psy,['accesson','13409','12-1-1-202100000000001']),['article','한국심리학회지:법 논문 페이지 · KoreaScience','https://koreascience.kr/article/JAKO202100000000001.do']);
     assert.deepEqual(beside('Journal of Korean Law','아시아태평양법연구소',['snu','85000','1/2.Imagined']),['article','Journal of Korean Law 논문 페이지 · S-Space','https://s-space.snu.ac.kr/handle/10371/85000']);
     for(const bad of [['snu','85000','1'],['snu','85000/2','1/a'],['snu','85000','1/a b'],['pac','85000','1/a']])assert.equal(route({...visible,id:'ART000000046',j:'서울대학교 법학',p:'법학연구소',open:false,o:'1'},{official:{ART000000046:bad}}),undefined);
     assert.match(beside('통일과 법률','법무부',['unilaw','3528','36444-6']).join(),/^article,통일과 법률 해당 호,.*nttId=3528&/);
   }
   // 이화여자대학교 opens the text in a reader to be installed first: its page is a page, the sheet says so, and no list counts it as an original.
   for(const [j,p] of [['법학논집','법학연구소'],['이화젠더법학','젠더법학연구소']]){
     const x={...visible,id:'ART000000048',j,p,open:false,o:'1'}, at={official:{[x.id]:['ewha','205939','1']}}, r=route(x,at);
     assert.deepEqual([r.type,r.label,r.url],['article','이화여자대학교 논문 페이지','https://dcollection.ewha.ac.kr/srch/srchDetail/000000205939']);
     assert.ok(!r.free && !r.format);assert.equal(access(x,at).state,'page');
     data.official[x.id]=at.official[x.id];await paperLinks();const link=action(x);paperActions({isConnected:true},x);await tick();delete data.official[x.id];
     assert.doesNotMatch(link,/PDF/);assert.equal($('.cs-source-note').textContent,r.label+'의 원문은 전용 뷰어(ezPDF)를 설치해야 열립니다.');   // (its button may stand far off: the sentence names it)
     assert.equal(access({...x,open:true},at).target.type,'kci');
     for(const bad of [['ewha','205939','2'],['ewha','2059/9','1'],['pac','205939','1']])assert.equal(route(x,{official:{[x.id]:bad}}),undefined);
     assert.equal(route({...x,p:'다른 기관'},at),undefined);
   }
   // (국제거래와 법 is one of the numbered JAMS journals)
   assert.match(route({...visible,id:'ART003366713',j:'국제거래와 법',p:'법학연구소',open:false,o:'1'},{}).url,/^https:\/\/dongalaw\.jams\.or\.kr\/.*KCI_FI003366713$/);
   // The societies that give their papers through 교보 스콜라 or OAK: the paper's PDF, with the society's own page beside it on the sheet.
   for(const [j,p,good,url,site,bads] of [
     ['형사정책','한국형사정책학회',['kyobo','4010070433082','16453548'],/^https:\/\/scholar\.kyobobook\.co\.kr\/file\/view\?.*schlrCmdtcode=4010070433082&artlNum=16453548&mmbrId=external/,'www.kcriminology.org',[['kyobop','4010070433082','1']]],
     ['가족법연구','한국가족법학회',['kyobo','4010070433082','16453548'],/artlNum=16453548/,'ksfl.or.kr',[['kyobo','4010070433082','1/2']]],
     ['해사법연구','한국해사법학회',['kyobo','4010070433082','16453548'],/artlNum=16453548/,'scholar.kyobobook.co.kr',[]],
     ['부동산연구','한국부동산연구원',['kyobo','4010070433082','16453548'],/artlNum=16453548/,'kreri.jams.or.kr',[]],
     ['KHU 글로벌기업법무리뷰','법학연구소',['kyobo','4010070433082','16453548'],/artlNum=16453548/,'scholar.kyobobook.co.kr',[]],
     ['국가법연구','사단법인 한국국가법학회',['kyobo','4010072964193','16706415'],/schlrCmdtcode=4010072964193&artlNum=16706415/,'nplak.org',[['kyobo','4010072964193','1/2']]],
     ['부패방지법연구','한국부패방지법학회',['kyobo','4010026887758','10449464'],/schlrCmdtcode=4010026887758&artlNum=10449464/,'www.kacla.or.kr',[]],
     ['디지털금융법연구','사)디지털금융법포럼',['dflf','36','1'],/^https:\/\/www\.dflf\.or\.kr\/chtml\/board\.php\?.*com_board_basic=file_download&com_board_id=9&com_board_idx=36&com_board_file_seq=0$/,'www.dflf.or.kr',[['dflf','36','0'],['dflf','36&x=1','1'],['dflf','036','1']]],
     ['북한법연구','통일과북한법학회',['kyobo','4010027819954','10543615'],/schlrCmdtcode=4010027819954&artlNum=10543615/,'www.nkls.or.kr',[['kyobo','4010027819954','10543615&x=1']]],
     ['Journal of East Asia and International Law','(사)이준국제법연구원',['oak','27246','1'],/^https:\/\/oak\.go\.kr\/central\/journallist\/articlepdf\.do\?article_seq=27246$/,'journal.yiil.org',[['oak','27246','2'],['oak','1&x=2','1']]]]){
     const x={...visible,id:'ART000000042',j,p,open:false,o:'1'}, at={official:{[x.id]:good}}, r=route(x,at);
     assert.equal(r.type,'pdf',j);assert.match(r.url,url);assert.equal(new URL(r.site.url).hostname,site);assert.equal(r.site.free,true);
     for(const bad of bads)assert.equal(route(x,{official:{[x.id]:bad}}).type,'search',j);
     assert.notEqual(route({...x,p:'다른 기관'},at)?.type,'pdf');assert.notEqual(route({...x,j:'가상법학'},at)?.type,'pdf');
   }
   for(const [j,p] of [['민사소송','한국민사소송법학회'],['형사소송 이론과 실무','한국형사소송법학회']]){
     const x={...visible,id:'ART000000042',j,p,open:false,o:'1'}, r=route(x,{official:{[x.id]:['kyobo','4010028241961','10586053']}});
     assert.equal(r.type,'pdf',j);assert.match(r.url,/schlrCmdtcode=4010028241961&artlNum=10586053/);assert.equal(route(x,{}).type,'search',j);
   }
   {
     const x={...visible,id:'ART000000042',j:'스포츠엔터테인먼트와 법',p:'한국스포츠엔터테인먼트법학회',open:false,o:'1'}, r=route(x,{official:{[x.id]:['kyobo','4050073213623','16731385']}});
     assert.deepEqual([r.type,r.label],['pdf','스포츠엔터테인먼트와 법 PDF · 교보 스콜라']);assert.match(r.url,/schlrCmdtcode=4050073213623&artlNum=16731385/);assert.notEqual(route(x,{})?.type,'pdf');
   }
   // 계간 저작권: the commission's own reader opens on the paper with one press, and the button says that it is read there.
   {
     const x={...visible,id:'ART000000047',j:'계간 저작권',p:'한국저작권위원회',open:false,o:'1'}, part='02a7cea6-7c5e-46a4-b343-cb45a164e51b', at={official:{[x.id]:['kcopy','90637',part]}}, r=route(x,at);
     assert.deepEqual([r.type,r.free,r.url],['article',true,`https://library.copyright.or.kr/library/api/media?pmediaId=90637&pmediaUuid=${part}&accessType=VIEW`]);
     assert.equal(access(x,at).state,'file');assert.match(route(x,{official:{[x.id]:['kcopy','90637',part+'-90637']}}).url,/51b-90637&accessType=VIEW$/);
     for(const bad of [['kcopy','90637',part+'&x=1'],['kcopy','90637',part+'-90638'],['kcopy','9/7',part],['kyobo','90637',part]])assert.equal(route(x,{official:{[x.id]:bad}}).type,'search');
     slots.length=0;data.official[x.id]=at.official[x.id];await paperLinks();const link=action(x);delete data.official[x.id];
     assert.match(link,/class="to-page".*aria-label="한국저작권위원회 원문 보기: [^"]+">원문 보기</);
   }
   assert.equal(route({...visible,id:'ART000000043',j:'행정법학',p:'한국행정법학회'},{official:{ART000000043:['kyobo','4010070433082','16453548']}}).type,'pdf');
   // Where a database sells the journal the paper's page there is a page: named after the database, and never called free nor counted as readable.
   for(const [j,p,good,name] of [['국제법평론','국제법평론회',['kyobop','4010070433082','1'],'교보 스콜라'],['보험법연구','(사)한국보험법학회',['kyobop','4010070433082','1'],'교보 스콜라'],
     ['정보법학','한국정보법학회',['kyobop','4010070433082','1'],'교보 스콜라'],['건설법무','사단법인 한국건설법무학회',['kosc','415172','1'],'Korea Scholar']]){
     const x={...visible,id:'ART000000044',j,p,open:false,o:'1'}, r=route(x,{official:{[x.id]:good}});
     assert.equal(r.type,'article',j);assert.ok(!r.free && !r.format && r.service===name);
     assert.notEqual(route({...x,j:'해사법연구',p:'한국해사법학회'},{official:{[x.id]:good}})?.type,'article');
   }
   const myongji={...visible,id:'ART000000035',j:'명지법학',p:'법학연구소'};
   assert.equal(route(myongji,{official:{[myongji.id]:['kyobo','4010070433082','16453548']}}).url,
     'https://scholar.kyobobook.co.kr/file/view?downOrView=pdf&schlrCmdtcode=4010070433082&artlNum=16453548&mmbrId=external&termlDvsnCode=P');
   for(const bad of [['kyobo','5010070433082','16453548'],['kyobo','4010070433082','12'],['kyobo','4010070433082','1/2']])
     assert.notEqual(route(myongji,{official:{[myongji.id]:bad}}).type,'pdf');
   // 명지법학: a paper not to be had alone opens as its issue's file, said to be the whole issue (one is HWP), with the issue's post beside it.
   {
     const x={...myongji,open:false,o:'1'}, at=rec=>({official:{[x.id]:rec}}), post='https://col.mju.ac.kr/bbs/col/263/234567/artclView.do';
     const whole=route(x,at(['mju','234567','179850'])), hwp=route(x,at(['mjuh','234567','119100']));
     assert.deepEqual([whole.type,whole.label,whole.url,whole.site.url],['issue','명지법학 해당 호 전체 PDF','https://col.mju.ac.kr/bbs/col/263/179850/download.do',post]);
     assert.deepEqual([hwp.type,hwp.format,hwp.service,hwp.whole,hwp.label,hwp.site.url],['article','hwp','권호 HWP',true,'명지법학 해당 호 전체 HWP',post]);   // (a button of a list says so too)
     assert.equal(access(x,at(['mju','234567','179850'])).state,'file');
     for(const bad of [['mju','234567','1/2'],['mju','2345','179850'],['mjuh','234567&x','119100']])assert.equal(route(x,at(bad)).type,'search');
     assert.notEqual(route({...x,j:'가상법학'},at(['mju','234567','179850']))?.type,'issue');
     // (KCI's own original stays first)
     assert.equal(access({...x,open:true},at(['mju','234567','179850'])).target.type,'kci');
   }
   assert.notEqual(route({...myongji,j:'고려법학'},{official:{[myongji.id]:['kyobo','4010070433082','16453548']}})?.type,'pdf');
   assert.equal(route({...inha,j:'법학논총'},{official:{[inha.id]:['inha','192500','187056']}}),undefined);
   const korea={...inha,id:'ART000000032',j:'고려법학',p:'법학연구원'},kr=route(korea,{official:{[korea.id]:['kulri','1588621','325522']}});
   assert.equal(kr.type,'issue');
   assert.equal(kr.url,'https://kulri.korea.ac.kr/kulri/materials/KoreaPaper.do?mode=download&articleNo=1588621&attachNo=325522');
   for(const bad of [['kulri','12','325522'],['kulri','1588621','3/2'],['kulri','1588621&x','325522']])
     assert.notEqual(route(korea,{official:{[korea.id]:bad}})?.type,'issue');
   assert.notEqual(route({...korea,j:'법학연구'},{official:{[korea.id]:['kulri','1588621','325522']}})?.type,'issue');
   const pdf=new Set();
   for(const [id,[host,,part]] of Object.entries(data.official)){
     const x=ids.get(id);
     if(!x) continue; // the rolling catalogue can age out an older paper
     const given=route(unanswered(x)),out=['sila','ysl'].includes(host)?given.site:given,url=new URL(out.url);
     if(out!==given)assert.match(given.url,/^https:\/\/(?:sila|yla)\.jams\.or\.kr\/.*KCI_FI\d{9}$/);   // (the society's file first, that page beside it)
     assert.ok(['www.knulaw.org','www.kicj.re.kr','kicj.re.kr','www.moleg.go.kr','ri.ccourt.go.kr','ils.inha.ac.kr','scholar.kyobobook.co.kr','www.gnu.ac.kr','kulri.korea.ac.kr','koreascience.kr','law.dongguk.edu','sila.or.kr','www.cudla.or.kr','journal.kstudy.com','www.dbpia.co.kr','library.copyright.or.kr','www.kolex.or.kr','www.koreanbar.or.kr','oak.go.kr','db.koreascholar.com','sls.skku.edu','ils.konkuk.ac.kr','lawins.jejunu.ac.kr','celpu.snu.ac.kr','kalp.or.kr','www.moj.go.kr','lawinst.sogang.ac.kr','lawinstitute.cbnu.ac.kr','kpri.co.kr','www.kassl.or.kr','www.kapps.kr','kipla.or.kr','www.dflf.or.kr','col.mju.ac.kr','ilaw.gnu.ac.kr','journal.yiil.org','klea.ne.kr','lawresearch.cau.ac.kr','wkulaw.jams.or.kr','lawschool.jnu.ac.kr','www.pac.or.kr','toji.or.kr','accesson.kr','www.unilaw.go.kr','dcollection.ewha.ac.kr','s-space.snu.ac.kr'].includes(url.host));
     const issue=['cri','kulri','dongguk','skkui','mju'].includes(host) || (['mojlaw','pac'].includes(host) && part==='2'), page=(host==='mojlaw' && part==='0') || (host==='wkulaw' && part==='hwp') || (host==='kbaf' && part==='2') || host==='mjuh';
     assert.equal(out.type,issue?'issue':page?'article':['sila','ysl','kolex','kba','korcla','kosc','kyobop','jeju','celpu','kalp','kacl','kaml','kela','ksel','kfl','dbps','cbnu','klea','caulaw','kpri','kassl','kapps','kipla','kcopy','toji','ewha'].includes(host)?'article':'pdf');
     // (toji: one post, with one file, for a lecture and the discussion of it)
     if(!issue && !['celpu','klea','toji'].includes(host) && !(host==='mojlaw' && page) && host!=='mjuh' && !(host==='kba' && part==='2')){assert.ok(!pdf.has(out.url));pdf.add(out.url);}
     if(['celpu','klea'].includes(host) || (host==='mojlaw' && page) || (host==='kba' && part==='2'))assert.match(out.label,/ (?:해당 호|권호 페이지)$/);   // (the page of a whole issue is not called the paper's)
   }
   assert.ok(pdf.size>=141);
   paperActions({isConnected:true},issue);await tick();
   assert.match($('.cs-source-note').textContent,/인쇄면 3쪽/);
   assert.doesNotMatch($('.cs-probe').textContent,/찾지 못/);
 });
 test(room+' KCI wins over a volume, alternate-pagination PDF and search, offline and after a late response',async()=>{
   const {paperLinks,paperShortcut:action,paperActions,$,slots,uploads,alerts}=await fixture();
   const nr=['04','08'].flatMap(m=>JSON.parse(read('../1502/kci/law/2026-'+m+'.json'))).filter(x=>x.j==='입법과 정책'&&data.kci[x.id]).map(unanswered);
   assert.ok(nr.length>=30);
   const x=nr.find(r=>r.id==='ART003372164');
   const slot={innerHTML:'',dataset:{article:x.id,journal:x.j,pub:x.p}};
   slots.push(slot);
   assert.doesNotMatch(action(x),/KCI (원문|확인)|없음/);   // (nobody has answered yet: nothing is said)
   paperActions({isConnected:true},x);
   await paperLinks();await tick();
   assert.match(slot.innerHTML,/ART003372164#:~:text=KCI/);
   assert.match($('.cs-kci').innerHTML,/>KCI 원문</);
   assert.doesNotMatch($('.cs-source-note').textContent,/원문 내려받기/);
   assert.doesNotMatch($('.cs-probe').textContent,/찾지 못/);
   for (const row of nr) {
     assert.ok(action(row).includes('artiId='+row.id+'#'));
     assert.match(action(row),/>KCI 원문</);
   }
   for(const id of Object.keys(data.kci)){
     assert.match(id,/^ART\d{9}$/);
     assert.match(action({kci:id}),/>KCI 원문</);
   }
   assert.match(action({...x,id:'ART000000009',open:true}),/>KCI 원문</);
   assert.doesNotMatch(action({...x,id:'ART000000009'}),/KCI (원문|확인)|없음/);
   assert.doesNotMatch(action({...x,id:'ART000000009&bad=1'}),/bad=1/);
   assert.match(action(x,{id:'on-device'}),/data-open="on-device"/);
   const input=$('.cs-put input');
   input.files=[new File(['%PDF-1.7'],'kci_fi003372165.pdf')];await input.onchange();
   assert.equal(uploads.length,0);assert.match(alerts.at(-1),/KCI 번호/);
   input.files=[new File(['%PDF-1.7'],'KCI_FI003372164 (1).pdf')];await input.onchange();
   assert.equal(uploads.length,1);assert.equal(uploads[0].type,'application/pdf');
   assert.equal(uploads.original,'KCI_FI003372164.pdf');
   const issue={id:'ART003348308',j:'헌법재판연구',p:'헌법재판연구원',fp:'3'};
   const a=await fixture();await a.paperLinks();
   assert.match(a.paperShortcut(issue),/>KCI 원문</);
   a.paperActions({isConnected:true},issue);await tick();
   assert.match(a.$('.cs-society').innerHTML,/제13권 제1호 전체 PDF/);
   const direct={id:'ART003345480',j:'법제',p:'법제처'};
   assert.match(a.paperShortcut(direct),/>KCI 원문</);
   assert.match(a.publisherRoute(direct).url,/list_key=134315/);
   const late=await fixture({pdf:{},jams:{}}),updated=late.paperActions({isConnected:true},x);
   await tick();
   updated({id:'ART000000009',open:true});assert.doesNotMatch(late.paperShortcut(x),/KCI (원문|확인)|없음/);
   updated({id:x.id,open:true});assert.match(late.paperShortcut(x),/KCI 원문/);
 });
 test(room+' exact publisher PDF shortcut replaces the KCI catalogue hop but preserves every KCI fallback',async()=>{
   const catalogue={...data,official:{...data.official},kci:{...data.kci},kciPreview:{...data.kciPreview}};
   const f=await fixture(catalogue);
   const rows=new Map(readdirSync(new URL('../1502/kci/law/',import.meta.url))
     .filter(n=>/^\d{4}-\d{2}\.json$/.test(n))
     .flatMap(n=>JSON.parse(read('../1502/kci/law/'+n))).map(x=>[x.id,x]));
   const x=unanswered(rows.get('ART003399671')); // exact print pagination (303-328)
   const before=f.paperShortcut(x);
   assert.doesNotMatch(before,/<a /);   // (a society's search is no button of its own)
   const box={isConnected:true};
   const onDetail=f.paperActions(box,{...x,open:true});
   assert.match(f.$('.cs-kci').innerHTML,/class="btn primary small"/);
   const slot={dataset:{article:x.id,journal:x.j,pub:x.p,opened:'1',searchTitle:x.t},innerHTML:''};
   f.slots.push(slot);
   await f.paperLinks();await tick();
   const official=f.publisherRoute(x);
   assert.equal(official.directFirst,true);
   assert.match(f.paperShortcut(x),/pid=lj-95-0-303/);
   assert.match(f.paperShortcut(x),/직접 내려받기/);
   assert.match(slot.innerHTML,/pid=lj-95-0-303/);
   assert.match(f.$('.cs-kci').innerHTML,/class="btn ghost small"/);
   assert.match(f.$('.cs-kci').innerHTML,/>KCI 원문</);
   assert.match(f.$('.cs-society').innerHTML,/class="btn primary small"/);
   assert.match(f.$('.cs-society').innerHTML,/법학논고 PDF/);
   onDetail({id:x.id,open:true});await tick();
   assert.match(f.$('.cs-kci').innerHTML,/class="btn ghost small"/);
   assert.match(f.$('.cs-society').innerHTML,/class="btn primary small"/);
   // Every checked paper-by-paper university file is used directly; all remaining sources keep
   // KCI priority if open (a whole issue, re-numbered copy, attachment).
   let n=0;
   for(const [id,record] of Object.entries(catalogue.official)){
     const r=rows.get(id);if(!r)continue;
     const action=f.paperShortcut({...r,open:true});
     if(record[0]==='knu'){assert.match(action,/download_pdf/);n++;}
     else if(['skku','skkuf'].includes(record[0]))assert.match(action,/직접 내려받기/);
     else if(['kacl','kela','dbps','mojlaw','sglaw','cbnu','kpri','kassl','kapps','kipla','kolex','korcla','ysl','yiil','klea','caulaw','wkulaw'].includes(record[0]))assert.match(action,/학회 (?:페이지|HWP)|권호 PDF|PDF|KCI 원문/);   // (put in only where KCI has none: its word, once given, goes before the row's)
     else assert.match(action,/KCI 원문/);
   }
   assert.ok(n>0);
   const alternate=rows.get('ART003345480');
   assert.equal(f.publisherRoute(alternate).citationVariant,true);
   const archive={...x,j:'토지공법연구',p:'다른 기관'};
   catalogue.pdf={...catalogue.pdf,[x.id]:['toji','2026-12-14']};
   const d=f.publisherRoute(archive,catalogue,Date.parse('2026-12-15'));
   assert.equal(d.directFirst,true);assert.equal(d.type,'pdf');
   assert.equal(f.publisherRoute(archive,catalogue,Date.parse('2027-02-01')),undefined);
   // Simulate a normal one-hour refresh withdrawing the direct link; it must
   // neither remain visible nor quietly point to an unrelated article.
   const slot2={dataset:{article:x.id,journal:x.j,pub:x.p,opened:'',searchTitle:x.t},innerHTML:slot.innerHTML};
   const slot3={dataset:{article:x.id,journal:x.j,pub:x.p,opened:''},innerHTML:slot.innerHTML}; // old DOM without title
   f.slots.push(slot2,slot3);
   assert.match(f.paperShortcut(x),/data-search-title=/);
   delete catalogue.official[x.id]; delete catalogue.kci[x.id];
   delete catalogue.pdf[x.id]; f.advance(3600001);
   await f.paperLinks();
   assert.match(slot.innerHTML,/KCI 원문/); // known open even after direct file was withdrawn
   // The session may still know this ID after the detail response; use a
   // second fixture without a detail response to test the withdrawn route.
   const independentCatalog={...data,official:{...data.official},kci:{},kciPreview:{}};
   const g=await fixture(independentCatalog);await g.paperLinks();
   assert.match(g.paperShortcut(x),/data-search-title=/);
   g.slots.push(slot2,slot3);
   delete independentCatalog.official[x.id]; g.advance(3600001);
   await g.paperLinks();
   assert.doesNotMatch(slot2.innerHTML,/<a /);assert.doesNotMatch(slot2.innerHTML,/download_pdf/);
   assert.equal(slot3.innerHTML,'');
 });
 test(room+' KCI file numbers survive renaming and cannot match a different or ambiguous paper',async()=>{
   const x={id:'ART003372164',t:'논문',a:['연구자']};
   const saved={name:'수정한 제목.pdf',orig:'KCI_FI003372164.pdf',id:'one'};
   const other={name:'연구자_논문.pdf',orig:'KCI_FI003372165.pdf',id:'two'};
   const files=[saved,other], {matchingFile,shelfTitles}=await fixture(data,files);
   assert.equal(matchingFile(shelfTitles(),x),saved);
   assert.equal(matchingFile(shelfTitles(),{...x,id:'ART003372166'}),undefined);
   files.push({...saved,id:'three'});
   assert.equal(matchingFile(shelfTitles(),x),undefined);
 });
 test(room+' KPLA PDF posts are distinct from both KCI and a generic society search',async()=>{
   const {paperShortcut,paperLinks,publisherRoute}=await fixture();
   const x={id:'ART003058831',j:'공법연구',p:'한국공법학회',t:'공법'};
   assert.match(paperShortcut(x),/data-find-title/);
   await paperLinks();
   assert.match(paperShortcut(x),/bmode=view&idx=19671640/);
   assert.match(paperShortcut(x),/학회 페이지/);
   assert.match(paperShortcut({...x,open:true}),/학회 페이지/);
   const released=await fixture({...data,kciPreview:{}});await released.paperLinks();
   assert.match(released.paperShortcut({...x,open:true}),/KCI 원문/);
   assert.equal(publisherRoute({...x,p:'다른 학회'}),undefined);
   assert.equal(publisherRoute(x,{kpla:{[x.id]:'1&next=example'}}).type,'search');
 });
 test(room+' a society that posts every paper free is offered as its full text, not as no full text',async()=>{
   const f=await fixture();
   for (const [j,p] of [['연세법학','연세법학회'],['입법학연구','한국입법학회']])
     assert.equal(f.publisherRoute({j,p,t:'가상의 연구',open:false}).free,true);
   const x={id:'ART000000036',j:'공법연구',p:'한국공법학회',t:'가상의 연구',open:false};
   assert.match(f.paperShortcut(x),/>학회에서 검색</);
   f.paperActions({isConnected:true},x);await f.paperLinks();await tick();
   assert.match(f.$('.cs-society').innerHTML,/www\.kpla\.or\.kr\/article-search/);
   assert.match(f.$('.cs-society').innerHTML,/title="제목 복사 · 한국공법학회 원문 공개 사이트" data-title-copy>학회에서 검색</);
   assert.match(f.$('.cs-society').innerHTML,/class="btn primary small"/);
   // (a same-named journal of another publisher is not sent there)
   assert.doesNotMatch(f.paperShortcut({...x,p:'다른학회'}),/학회에서 검색/);
   // (a journal not seen free there gets no button)
   assert.doesNotMatch(f.paperShortcut({id:'ART003394729',j:'민주법학',p:'민주주의법학연구회',t:'민주주의와 헌법재판'}),/<a /);
 });
 test(room+' the JAMS journals the owner opened give each paper by its KCI number, and their site beside it on the sheet',async()=>{
   const f=await fixture(),x={id:'ART000000036',t:'가상의 연구',open:false,o:'oai:1'};
   for (const [j,p,host,sere] of [['공법학연구','한국비교공법학회','kcpla'],['기업법연구','한국기업법학회','kbla'],['노동법학','한국노동법학회','ksll'],['동아법학','법학연구소','dongalaw'],
     ['강원법학','비교법학연구소','cls'],['행정법연구','행정법이론실무학회(行政法理論實務學會)','kalpa'],['법학연구','한국법학회','koreanlaw','001305'],['법학연구','법학연구원','ils','002101'],
     ['법학연구','충남대학교 법학연구소','cnulawi','SER000011700'],['법학논총','법학연구소','cnuils','002100'],['헌법학연구','한국헌법학회','k-cla'],
     ['한양법학','한양법학회','hylaw'],['국제법학회논총','대한국제법학회','ksil'],['법이론실무연구','사단법인 한국법이론실무학회','kltp'],['세계헌법연구','세계헌법학회한국학회','kaiacl'],['법과사회','법과사회이론학회','klsa'],
     ['부동산경영','한국부동산경영학회','krebs'],['집합건물법학','한국집합건물법학회','kabl'],['노동법포럼','노동법이론실무학회','sltp'],['환경법과 정책','비교법학연구소','cls'],['언론과 법','(사)한국언론법학회','klep'],
     ['법학논총','조선대학교 법학연구원','chosunlaw','SER000000827'],
     ['법학연구','법학연구소','chonbuklawreview','SER000002238'],['법학논총','법학연구소','legalins','SER000014369'],['의정연구','한국의회발전연구회','kjls'],['서울국제법연구','서울국제법연구원','sila'],
     ['영남법학','법학연구소','yulaw'],['연세법학','연세법학회','yla'],['경찰법연구','한국경찰법학회','kapol'],['항공우주정책 ·법학회지','한국항공우주정책⋅법학회','kasl'],['항공우주정책 ·법학회지','한국항공우주정책 법학회','kasl'],
     ['국제경제법연구','(사)한국국제경제법학회','ksiel'],['조세논총','한국조세법학회','kstl'],['의료법학','대한의료법학회','lawmed']]) {
     const row={...x,j,p,sere},way=f.publisherRoute(row);
     assert.equal(way?.url,'https://'+host+'.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI000000036',j+p);
     assert.match(f.paperShortcut(row),/poDownload[^>]*>PDF</);
     // (KCI's own original first, where it has one)
     assert.match(f.paperShortcut({...row,open:true}),/KCI 원문/);
     for (const other of [{id:''},{p:'다른학회'}]) assert.doesNotMatch(f.paperShortcut({...row,...other}),/poDownload/);
   }
   for (const [j,p,sere] of [['토지공법연구','한국토지공법학회'],['법학논총','법학연구소','001798'],['법학연구','법학연구소','SER000011770'],['법학연구','한국법학회'],['중앙법학','중앙법학회']])
     assert.doesNotMatch(f.paperShortcut({...x,j,p,sere}),/poDownload/);
   // (six journals from the year their files begin)
   for (const [j,p,host,from] of [['미국헌법연구','미국헌법학회','acla',2006],['비교사법','한국비교사법학회','kacpl',2026],['공법연구','한국공법학회','kpla',2004],
     ['토지법학','한국토지법학회','korlandlaw',2025],['법사학연구','한국법사학회','legalhistory',2020],['비교형사법연구','한국비교형사법학회','kaccl',2022]]) {
     assert.match(f.paperShortcut({...x,j,p,y:String(from)}),new RegExp('https://'+host+'\\.jams\\.or\\.kr/co/download/popup/poDownload'),j);
     for (const y of [String(from-1),'']) assert.doesNotMatch(f.paperShortcut({...x,j,p,y}),/poDownload/,j+y);
   }
   // (a paper with a post of its own at the 공법학회 keeps that beside the file, and has it alone before the files begin)
   const posted={...x,j:'공법연구',p:'한국공법학회',y:'2024'},at={kpla:{[x.id]:'14533452'}};
   assert.match(f.publisherRoute(posted,at).url,/^https:\/\/kpla\.jams\.or\.kr\//);
   assert.equal(f.publisherRoute(posted,at).site.url,'https://www.kpla.or.kr/publication/?bmode=view&idx=14533452');
   assert.equal(f.publisherRoute({...posted,y:'2003'},at).url,'https://www.kpla.or.kr/publication/?bmode=view&idx=14533452');
   const row={...x,j:'공법학연구',p:'한국비교공법학회'};
   f.paperActions({isConnected:true},row);await f.paperLinks();await tick();
   const shown=f.$('.cs-society').innerHTML;
   assert.match(shown,/<a class="btn primary small" href="https:\/\/kcpla\.jams[^>]*>학회 PDF<\/a><a class="btn ghost small"[^>]*data-title-copy>학회에서 검색</);
 });
 test(room+' what KCI answered stays on the row when the catalogue comes late',async()=>{
   const f=await fixture(),{paperShortcut,paperLinks,slots}=f;
   // (as the browser keeps the row: its data-* names and what is in it)
   const slot=x=>{const [,tag,innerHTML]=/^<span ([^>]*)>([\s\S]*)<\/span>$/.exec(paperShortcut(x));
     return {dataset:Object.fromEntries([...tag.matchAll(/data-([\w-]+)="([^"]*)"/g)].map(m=>[m[1].replace(/-(\w)/g,(_,c)=>c.toUpperCase()),m[2]])),innerHTML};};
   const x={id:'ART000000037',t:'가상의 연구',a:[],open:false,o:'oai:1'};
   slots.push(slot({...x,j:'가상법학',p:'가상법학회'}),slot({...x,j:'법조',p:'사단법인 법조협회'}),slot({...x,o:'',j:'가상법학',p:'가상법학회'}));
   const was=slots.map(s=>s.innerHTML);
   assert.match(was[0],/KCI에 원문 없음/);assert.match(was[1],/무료 원문 없음/);assert.equal(was[2],'');
   await paperLinks();
   assert.deepEqual(slots.map(s=>s.innerHTML),was);
 });
 test(room+' a paper KCI lists as not open among issues that are is offered on KCI\'s own page, and is not said to be missing',async()=>{
   const x={id:'ART000000037',t:'가상의 연구',a:[],open:false,o:'1',j:'가상법학',p:'가상법학회',y:'2021',m:'03'};
   const {paperAccess:access,paperShortcut,paperLinks}=await fixture({...data,kciDoubt:[37]});
   assert.equal(access(x).none,'KCI에 원문 없음');await paperLinks();
   const a=access(x);assert.deepEqual([a.state,a.none,a.target.label],['page','','KCI에서 보기']);
   assert.match(a.target.url,/artiId=ART000000037$/);assert.match(paperShortcut(x),/>KCI에서 보기</);
   assert.equal(access({...x,id:'ART000000038'}).none,'KCI에 원문 없음');
   assert.equal(access({...x,open:true}).state,'kci');
 });
 test(room+' KCI previews use the society even when a stale search or favorite says open',async()=>{
   const x={id:'ART003360103',j:'헌법학연구',p:'한국헌법학회',t:'국민투표법',open:true};
   const y={...x,id:'ART003326822',t:'자유와 권리'};
   const z={...x,id:'ART003394729',t:'민주주의와 헌법재판'};
   const sample={...data,kciPreview:{[x.id]:'2026-12-14',[y.id]:'2026-12-14',[z.id]:'2026-12-14'},
      kci:{[x.id]:'2026-12-14',[y.id]:'2026-12-13'}};
   const f=await fixture(sample);
   const slot={dataset:{article:z.id,journal:z.j,pub:z.p,opened:'1',searchTitle:z.t},innerHTML:''};
   f.slots.push(slot);
   const update=f.paperActions({isConnected:true},x);
   await f.paperLinks();await tick();
   assert.match(slot.innerHTML,/학회에서 검색/);assert.match(slot.innerHTML,/data-find-title="민주주의와 헌법재판"/);
   update({id:x.id,open:true});
   assert.match(f.paperShortcut(x),/>학회 페이지</);
   assert.match(f.paperShortcut({...y,id:'favorite',kci:y.id}),/>학회 HWP</);
   assert.match(f.paperShortcut(z),/>학회에서 검색</);
   assert.match(f.$('.cs-kci').innerHTML,/>KCI 논문 정보</);
   assert.doesNotMatch(f.$('.cs-kci').innerHTML,/공개 원문/);
   assert.match(f.$('.cs-society').innerHTML,/k-cla\.jams\.or\.kr/);
   assert.doesNotMatch(f.$('.cs-source-note').textContent,/미리보기/);
   f.paperActions({isConnected:true},y);await tick();
   assert.match(f.$('.cs-source-note').textContent,/HWP/);
   assert.doesNotMatch(f.$('.cs-probe').textContent,/찾지 못/);
   const newFull=await fixture({...sample,kci:{[x.id]:'2026-12-15'}});
   await newFull.paperLinks();
   assert.match(newFull.paperShortcut({...x,open:false}),/>KCI 원문</);
   const unknown={...x,open:false,id:'ART000000008'};
   f.paperActions({isConnected:true},unknown);await tick();
   assert.match(f.$('.cs-kci').innerHTML,/>KCI 논문 정보</);
   assert.doesNotMatch(f.$('.cs-kci').innerHTML,/#:~:text/);
 });

 test(room+' a delayed DOI opens the publisher from the first sheet without overriding another source',async()=>{
   const id='ART003058840',doi='10.38176/PublicLaw.2024.2.52.3.287',url='https://doi.org/'+doi;
   async function open(row={},result={id,doi},closed=false){
     const x={id,j:'공법연구',p:'한국공법학회',t:'자료',nanet:'https://example.org/library',...row};
     const links={insertAdjacentHTML(where,text){this.innerHTML+=text}};
     const box={isConnected:true,classList:{add(){}},addEventListener(){}};
     const probes=[],ctx={isDoc:()=>false,journalPage,papers,naming:await import(new URL('naming.js',dir)),uiGet:(k,d)=>d,uiSet(){},uiWhen(){},
       sheet(html){links.innerHTML=html.match(/class="cs-links">([\s\S]*?)<\/div>/)[1];return box},
       $:s=>s.includes('.cs-links')?links:{},wirePaperCases(){},matchingFile(){},shelfTitles(){},
       paperActions:()=>r=>{if(r.doi&&!x.doi){probes.push(r.doi);x.doi=r.doi}},
       favXk:x=>x,favKey:()=>null,favOf:()=>null,kwHtml:()=>'',paperCaseText:String,
       kciIssue:()=>'',kciWhen:()=>'',kciPg:()=>'',esc:String,paperArt:x=>x.id,safeHref:String,fileKinds:()=>'',
       supplementKci:async()=>result
     };
     // (kciSheet as shipped; its own collaborators in app-paper-sheet.js — paperActions, supplementKci… — are played)
     (await loadShelf(dir,['app-paper-sheet.js','app-kci.js'],ctx,{swapDeclared:true})).kciSheet(x);
     if(closed)box.isConnected=false;
     await tick();
     assert.match(links.innerHTML,/example\.org\/library/);
     return {x,probes,html:links.innerHTML};
   }
   const labelled=await open({},{id,doi:'DOI: '+url+'?ref=detail#pdf'});
   assert.deepEqual(labelled.probes,[doi]);
   assert.ok(labelled.html.includes('href="'+url+'"'));
   assert.doesNotMatch(labelled.html,/ref=detail/);
   const hit=await open();
   assert.deepEqual(hit.probes,[doi]);
   assert.ok(hit.html.includes('href="'+url+'"'));
   assert.match(hit.html,/구독일 수 있음/);
   const existing=await open({doi},{id,doi:'10.1234/different'});
   assert.equal(existing.x.doi,doi);assert.deepEqual(existing.probes,[]);
   for(const r of [hit,existing]){
     assert.equal(r.html.split(url).length,2);
   }
   for(const miss of [await open({},undefined,true),await open({},{id:'ART003058841',doi}),await open({},{id,doi:'unrelated'})]){
     assert.equal(miss.x.doi,undefined);assert.deepEqual(miss.probes,[]);
     assert.doesNotMatch(miss.html,/doi\.org/);
   }
 });

 test(room+' a publisher PDF probe and shelf save use the same complete citation',async()=>{
   const {paperActions,api,$,uploads}=await fixture();
   const calls=[];
   api.paperPdf=async req=>{
     calls.push(req);
     return req.probe?{host:'www.koreanbar.or.kr'}:{blob:new Blob(['%PDF-1.7 test'])};
   };
   const x={id:'ART003310162',j:'인권과 정의',y:'2026',i:'536',fp:'355',lp:'372',t:'외교공관지역의 불가침성과 관할권 면제의 한계'};
   paperActions({isConnected:true},x);
   await tick();
   const at=$('.cs-get-at');
   const b={dataset:{pdf:'shelf'}};
   await at.onclick({target:{closest:()=>b}});
   assert.equal(calls.length,2);
   assert.equal(uploads.length,1);
   assert.deepEqual(calls[0],{...calls[1],probe:true});
   const {art,fullTitle,i,fp,lp}=calls[1];
   assert.deepEqual([art,fullTitle,i,fp,lp],[x.id,x.t,x.i,x.fp,x.lp]);
 });
 test(room+' initial full text lookup sends the identifier without external query parameters',async()=>{
   const {paperActions,api}=await fixture();
   const calls=[];
   api.paperPdf=async req=>{calls.push(req.doi);return null};
   for(const doi of ['https://doi.org/10.1234/Case(1)?ref=demo#page','10.1234/a/../b']){
     paperActions({isConnected:true},{...entries[0],doi});await tick();
   }
   assert.deepEqual(calls,['10.1234/Case(1)','']);
 });
 test(room+' late DOI restarts the lookup, and an earlier miss cannot overwrite success',async()=>{
   const {paperActions,api,$,uploads,saved}=await fixture();let resolve;
   const pdf=new Blob(['%PDF-1.7 test']);
   api.paperPdf=({doi,probe})=>!doi?new Promise(r=>resolve=r):Promise.resolve(probe?{host:'example.org'}:{blob:pdf});
   const update=paperActions({isConnected:true},{...entries[0],id:'ART000000080',doi:''});
   update({doi:'10.1234/example',open:true});await tick();
   resolve(null);await tick();
   const at=$('.cs-get-at');
   assert.match(at.innerHTML,/PDF 받기/);
   assert.match($('.cs-kci').innerHTML,/>KCI 원문</);
   for(const v of ['save','shelf']){
     const b={dataset:{pdf:v}};await at.onclick({target:{closest:()=>b}});
     assert.equal(b.disabled,false);assert.equal(saved.length,1);
     assert.equal(uploads.length,v==='save'?0:1);
   }
   assert.equal(uploads[0].type,'application/pdf');assert.equal(saved[0],uploads[0].name);assert.ok(saved[0].includes(entries[0].t.split(' ')[0]),saved[0]);
 });
 test(room+' paper import keeps both authors and distinguishes another coauthor',async()=>{
   const {paperActions,$,uploads,matchingFile}=await fixture();
   const x={...entries[0],id:'ART003372164',t:'논문',a:['박호현','이동원']};
   paperActions({isConnected:true},x);
   const input=$('.cs-put input');
   input.files=[new File(['%PDF-1.7'],'KCI_FI003372164 (1).pdf')];await input.onchange();
   assert.equal(uploads[0].name,'박호현·이동원_논문.pdf');
   const shelf=new Map([[x.t,{name:uploads[0].name}]]);
   assert.ok(matchingFile(shelf,x));
   assert.ok(!matchingFile(shelf,{...x,a:['박호현','김철수']}));
 });
 test(room+' bad and mismatched PDFs stay out of the shelf; one picked goes in, its sheet closed by then or not',async()=>{
   const {paperActions,$,alerts,uploads,matchingFile}=await fixture();
   const box={isConnected:true},x=entries[0];
   paperActions(box,x);const inp=$('.cs-put input');
   async function pick(name,text){inp.files=[new File([text],name)];await inp.onchange();}
   await pick('article.pdf','<html>not a pdf</html>');
   await pick('KCI_FI000000001.pdf','%PDF-1.7');
   assert.equal(alerts.length,2);assert.equal(uploads.length,0);
   await pick('article.pdf','%PDF-1.7');assert.equal(uploads.length,1);
   assert.equal(uploads[0].name,'article.pdf');
   box.isConnected=false;await pick('article.pdf','%PDF-1.7');assert.equal(uploads.length,2);
   await pick('KCI_FI000000001.pdf','%PDF-1.7');assert.deepEqual([alerts.length,uploads.length],[3,2]);
   const m=new Map([[x.t,{name:'다른저자_논문.pdf'}]]);assert.ok(!matchingFile(m,x));
   m.set(x.t,{name:x.a[0]+'_논문.pdf'});assert.ok(matchingFile(m,x));
   m.duplicates=new Set([x.t]);assert.ok(!matchingFile(m,x));
 });
}
for (const path of ['site/log','../log'])test(path+' index rows and the lead tile preserve metadata, real covers and search excerpts',()=>{
 const src=read(path+'/log.js');
 // N3: each post is a numbered row (row) and the newest is a large tile (leadTile); both live between catKey and monthSheet
 const ties=src.split('\n').filter(l=>/^const (DAY|tie) ?=/.test(l)).join('\n');   // (the real helpers that keep a date on one line)
 assert.equal(ties.split('\n').length,2);
 const block=ties+'\n'+src.slice(src.indexOf('function catKey('),src.indexOf('function monthSheet('));
 const make=Function('esc','showDate','foundText','phrases','excerptLine','ICON','cardImg','ARROW','owner','token','matches','deep',block+';return {row,leadTile}');
 const {row,leadTile}=make(String,String,String,String,(x,terms)=>'<span class="ex">'+(terms?terms.join()+' '+x.excerpt:'본문')+'</span>',{lock:'lock'},()=>'<img>','>',false,null,
  (x,terms)=>terms.every(w=>(x.title+x.excerpt).includes(w)),{at:new Map([['example','더 뒤의 줄']])});
 const post={id:'example',cat:'강의',date:'2026-03-01',title:'제목',excerpt:'본문'};
 const line=row({...post,private:true},1,null,2,false);
 for(const text of [post.title,post.date,post.cat,'비공개','?p=example','>02<'])assert.ok(line.includes(text),text);
 assert.match(line,/본문/);assert.match(row(post,1,['검색어'],2,false),/검색어/);
 // dense rows (목록) show no excerpt unless something is being found
 assert.doesNotMatch(row(post,1,null,2,true),/class="ex"/);assert.match(row(post,1,['검색어'],2,true),/검색어/);
 // found further on than the words the list holds: the line it stands in; found in those: they stay
 assert.match(row(post,1,['검색어'],2,true),/class="ex">검색어 더 뒤의 줄</);assert.match(row(post,1,['본문'],2,true),/class="ex">본문 본문</);
 // a real cover adds the picture; with none, no broken image
 assert.match(row({...post,cover:'c'},1,null,2,false),/class="pic"><img>/);assert.doesNotMatch(row(post,1,null,2,false),/<img>/);
 assert.doesNotMatch(row({...post,private:false},1,null,2,false),/비공개/);
 // the lead tile: picture when there is one, else its first short sentence as a quotation, else its number
 assert.match(leadTile({...post,cover:'c'},null,3),/class="pic"><img>/);
 const q=leadTile({...post,excerpt:'첫 문장은 이렇게 끝난다. 그 다음 내용'},null,3);assert.match(q,/class="lq">첫 문장은 이렇게 끝난다\.</);
 assert.match(leadTile({...post,excerpt:''},null,3),/class="lz"[^>]*>03</);
 assert.ok(leadTile({...post,private:true},null,3).includes('비공개'));
});
