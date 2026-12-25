// A found paper's way into the shelf: a file dropped anywhere on the window, the word on coming back from its original, a file known
// again by its first page, a scan put in for a paper, the browser's file window, files opened with 연구실. (Names here are invented.)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadShelf,live} from './lib-module-harness.mjs';
import * as naming from './site/shelf/naming.js';
import * as papers from './site/shelf/papers.js';
import * as biblio from './site/shelf/biblio.js';
const dir=new URL('./site/shelf/',import.meta.url), tick=(ms=0)=>new Promise(r=>setTimeout(r,ms));
const until=async f=>{for(let i=0;i<200;i++){if(await f())return true;await tick(5)}return false};
const listeners=()=>{const L={};return {L,addEventListener(t,f){(L[t]||=[]).push(f)},removeEventListener(){},dispatchEvent(){},fire(t,e={}){const ev={type:t,defaultPrevented:false,preventDefault(){this.defaultPrevented=true},...e};for(const f of L[t]||[])f(ev);return ev}}};
const node=()=>({dataset:{},classList:{add(){},remove(){},replace(){},toggle(){}},style:{},appendChild(){},remove(){},append(){},click(){},addEventListener(){}});
const rec=(title,...authors)=>({name:authors[0]+'_'+title+'.pdf',title,authors,doi:'',line:{journal:'모의법학',society:'모의학회',issue:'제1권 제1호',date:'2020-01'}});
// (an upload's word on names waits a minute: the test does not)
const timer=(f,ms)=>{const t=setTimeout(f,ms);if(ms>5000)t.unref();return t};
const pdf=(name,...words)=>Object.assign(new File(['%PDF-1.7 '+words.join('|')],name,{type:'application/pdf'}),{words});

// app-upload.js with a PDF reader that reads the words the test wrote into the file
async function shelf({fine=true,picker,kv={},folders={}}={}){
  const window=Object.assign(listeners(),picker?{showOpenFilePicker:picker}:{}), sheets={}, toasts=[], ops=[], opened=[], locked=live(false);
  const document={body:node(),querySelector:s=>sheets[s]||null,querySelectorAll:()=>[]};
  const S={view:{kind:'home',folder:null},uploads:[],prefs:{},index:{files:[]},info:{},cached:new Set(),readerId:null};
  const env={setTimeout:timer,window,document,S,I:{up:''},A:{},naming,papers,laws:{keepsOwn:()=>false},biblio,liveFiles:()=>S.index.files,stem:n=>n.replace(/\.pdf$/,''),esc:s=>s,el:node,$:s=>s==='.app'?node():s==='.sheet-wrap .drop-zone'?null:null,matchMedia:()=>({matches:fine}),
    lockShown:locked,isDoc:x=>/\.hwpx?$/i.test(x.name||''),toast:(m,ms,act)=>toasts.push({m,act}),closeSheet(){},openFile:id=>opened.push(id),CAP:1e9,rid:()=>String(Math.random()),
    fileById:id=>S.index.files.find(f=>f.id===id)||null,folderById:id=>folders[id]||null,INTO:'[data-fid]',shelfBare:()=>!sheets['.sheet-wrap .paper-sheet'],folderPath:()=>[],folderTrashed:()=>false,readings:new Map(),upNew:new Set(),upCheck(){},confirmLater:async()=>{},libSoon(){},takeIndex:async i=>{S.index=i},renderBg(){},paint(){},notePaper(){},stampPaper(){},paperOf:()=>null,
    store:{get:async(_,k)=>kv[k],put:async(_,k,v)=>{kv[k]=v}},morePages:async()=>[],nameFromBand:async(d,p1,p2,r)=>r,confirmOf:async()=>null,
    kci:{names:async()=>new Set()},offline:()=>false,noNet:()=>false,
    pdfkit:{sha256id:async b=>'id'+new TextDecoder().decode(b).length+new TextDecoder().decode(b).slice(-6),openBytes:async b=>({numPages:1,destroy(){},words:new TextDecoder().decode(b).slice(9).split('|').filter(Boolean)}),
      pageItems:async d=>({page:{items:d.words.map(s=>({s}))}}),thumbnail:async()=>null,textIndex:async()=>({pages:[]}),gzipJSON:async()=>'',picturePages:async()=>[]},
    api:{uploadFile:async()=>{},putMeta:async()=>{},opsTogether(o){return this.ops(o)},ops:async o=>{ops.push(...o);for(const x of o){if(x.op==='addFile')S.index.files.push({...x.file});else Object.assign(S.index.files.find(f=>f.id===x.id)||{},x.set)}return {index:S.index,results:o.map(()=>({ok:true}))}}}};
  const m=await loadShelf(dir,['app-upload.js','kci-match.js'],env,{replace:{renderUploads(){}},expose:['receive','upload'],importsFor:{}});
  const drop=(files,over={})=>({dataTransfer:{types:['Files'],files,items:[],...over}});
  return {...m,window,document,sheets,toasts,ops,opened,S,kv,locked,drop,byOrig:n=>S.index.files.find(f=>f.orig===n)};
}
test('a file let go anywhere on the window is taken in, never opened in place of the app',async()=>{
  const m=await shelf();m.takeDrops();m.takeDrops();
  assert.equal(m.window.L.drop.length,1);   // (one listener, however often the shell is drawn)
  assert.equal(m.window.fire('dragover',m.drop([])).defaultPrevented,true);
  assert.equal(m.window.fire('drop',m.drop([pdf('a.pdf','모의 글')])).defaultPrevented,true);
  assert.ok(await until(()=>m.byOrig('a.pdf')));
  // words, or a link, dragged about: the page's own business
  assert.equal(m.window.fire('dragover',{dataTransfer:{types:['text/plain']}}).defaultPrevented,false);
  // a picture of the page itself, dragged, is no file from outside
  m.window.fire('dragstart');assert.equal(m.window.fire('dragover',m.drop([])).defaultPrevented,false);
  m.window.fire('dragend');assert.equal(m.window.fire('dragover',m.drop([])).defaultPrevented,true);
});
test('a file let go over a folder goes into that folder, over the path’s 책장 out of the one shown, and anywhere else into the one shown',async()=>{
  const folders={f1:{id:'f1',name:'선거법'},f2:{id:'f2',name:'헌법재판'}},m=await shelf({folders}),lit=[];m.takeDrops();m.S.view.folder='f2';
  const over=dataset=>{const n={dataset,classList:{add:c=>lit.push('+'+c),remove:c=>lit.push('-'+c)}};return {closest:q=>q.startsWith('input')?null:n}},none={closest:()=>null};
  for(const [target,folder] of [[over({fid:'f1'}),'f1'],[over({folder:''}),null],[none,'f2']]){
    const name=Math.random()+'.pdf';m.window.fire('dragover',{...m.drop([]),target});
    m.window.fire('drop',{...m.drop([pdf(name,'모의 글')]),target});
    assert.ok(await until(()=>m.S.uploads.some(u=>u.name===name)));assert.equal(m.S.uploads.find(u=>u.name===name).folder,folder);
  }
  assert.deepEqual(lit,['+into','-into','+into','-into']);   // (lit while it is held there, and not after)
  // on a paper's own sheet the shelf behind it takes nothing
  const put=[];m.sheets['.sheet-wrap .paper-sheet']={_put:f=>put.push(f.name)};m.window.fire('drop',{...m.drop([pdf('one.pdf','모의 글')]),target:over({fid:'f1'})});
  assert.ok(await until(()=>put.length));assert.deepEqual(put,['one.pdf']);
});
test('leaving while a file is on its way: the browser asks; with nothing on its way, or the file on the shelf, it does not',async()=>{
  const m=await shelf(), asks=()=>m.window.fire('beforeunload').defaultPrevented;m.takeDrops();
  assert.equal(asks(),false);
  for(const [status,want] of [['wait',true],['read',true],['up',true],['index',false],['done',false],['dup',false],['error',false]]){m.S.uploads=[{status:'done'},{status}];assert.equal(asks(),want,status)}
});
test('behind the lock nothing is taken in, and the lock is not left for the file',async()=>{
  const m=await shelf();m.takeDrops();m.locked.set(true);
  const over=m.window.fire('dragover',m.drop([])),let_go=m.window.fire('drop',m.drop([pdf('b.pdf','모의 글')]));
  assert.deepEqual([over.defaultPrevented,over.dataTransfer.dropEffect,let_go.defaultPrevented],[true,'none',true]);
  await tick(20);assert.equal(m.S.uploads.length,0);
});
test('on a paper’s sheet one file is that paper’s; several go to the shelf',async()=>{
  const m=await shelf(),put=[];m.sheets['.sheet-wrap .paper-sheet']={_put:f=>put.push(f.name),_name:'모의 글'};
  m.receive([pdf('one.pdf','가')]);assert.deepEqual(put,['one.pdf']);assert.equal(m.S.uploads.length,0);
  m.receive([pdf('two.pdf','나'),pdf('three.pdf','다')]);assert.deepEqual([put.length,m.S.uploads.length],[1,2]);
});
test('a file under any name is known by its first page as the paper whose original was gone after',async()=>{
  const m=await shelf(),want=rec('가상 위원회의 독립성에 관한 연구','한가람','서누리');
  await m.seek(want);await m.seek(want);await m.seek({...want,line:null});
  assert.equal(m.kv.sought.length,1);
  await m.upload([pdf('99_1.pdf','모의법학 제1권','가상 위원회의 독립성에 관한 연구','한가람 · 서누리')]);
  assert.ok(await until(()=>m.byOrig('99_1.pdf')?.nameLock));
  assert.equal(m.byOrig('99_1.pdf').name,want.name);assert.deepEqual(m.byOrig('99_1.pdf').paper,want.line);
  // another paper, and the same title by another hand, keep their own names
  await m.upload([pdf('x.pdf','가상 위원회의 독립성에 관한 연구','다른이')]);await m.upload([pdf('y.pdf','전혀 다른 글','한가람 · 서누리')]);
  assert.ok(await until(()=>m.S.uploads.every(u=>u.status==='done')));
  for(const n of ['x.pdf','y.pdf']) assert.ok(!m.byOrig(n).nameLock,n);
});
test('what was gone after is forgotten after two weeks',async()=>{
  const old={...rec('가상 제도의 한계와 과제','한가람'),at:Date.now()-15*864e5},m=await shelf({kv:{sought:[old]}});
  await m.upload([pdf('old.pdf','가상 제도의 한계와 과제','한가람')]);assert.ok(await until(()=>m.S.uploads[0].status==='done'));
  assert.ok(!m.byOrig('old.pdf').nameLock);
});
test('a scan has no words: put in for a paper it takes the owner’s word, dropped alone it does not',async()=>{
  const want=rec('가상 재판의 구조','한가람'),m=await shelf();
  await m.upload([pdf('scan.pdf')],'',want);await m.upload([pdf('alone.pdf','- 1 -')]);
  assert.ok(await until(()=>m.S.uploads.every(u=>u.status==='done')));
  assert.equal(m.byOrig('scan.pdf').name,want.name);assert.ok(!m.byOrig('alone.pdf').nameLock);
  // one that has words and says another title is not
  await m.upload([pdf('other.pdf','전혀 다른 제목을 가진 모의 논문의 첫 쪽입니다 그리고 본문')],'',want);
  assert.ok(await until(()=>m.S.uploads.every(u=>u.status==='done')));assert.ok(!m.byOrig('other.pdf').nameLock);
});
test('the browser’s file window opens at the download folder; where there is none, the plain chooser',async()=>{
  let asked=null;const file=pdf('z.pdf'),m=await shelf({picker:async o=>{asked=o;return [{getFile:async()=>file}]}});
  assert.equal(await m.pickPdf(),file);assert.equal(asked.startIn,'downloads');
  const no=await shelf({picker:async()=>{throw Object.assign(new Error('x'),{name:'AbortError'})}});assert.equal(await no.pickPdf(),null);
  let pressed=0;const input={click(){pressed++}};
  const shut=await shelf({picker:async()=>{throw Object.assign(new Error('x'),{name:'SecurityError'})}});assert.equal(await shut.pickPdf(input),null);
  const touch=await shelf({fine:false,picker:async()=>assert.fail('a phone has its own chooser')});assert.equal(await touch.pickPdf(input),null);
  assert.equal(pressed,2);
});
test('a file opened with 연구실 is put in and read; one there already is only read',async()=>{
  const m=await shelf();let give;m.window.launchQueue={setConsumer:f=>give=f};
  const h=f=>({kind:'file',getFile:async()=>f});
  m.takeOpened();assert.ok(give);
  await give({files:[h(pdf('open.pdf','모의 글 하나'))]});assert.ok(await until(()=>m.opened.length===1));
  await give({files:[h(pdf('open.pdf','모의 글 하나'))]});assert.ok(await until(()=>m.opened.length===2));
  assert.equal(m.opened[0],m.opened[1]);assert.equal(m.S.index.files.length,1);
  await give({files:[h(pdf('p.pdf','모의 글 둘')),h(pdf('q.pdf','모의 글 셋'))]});assert.ok(await until(()=>m.S.index.files.length===3));
  assert.equal(m.opened.length,2);await give({files:[]});
});

// app-paper-sheet.js: the link pressed, the app left, and come back to
async function sheetSide(){
  let clock=1e12;class Clock extends Date{static now(){return clock}}
  const window=listeners(),document=Object.assign(listeners(),{hidden:false,sheets:{},querySelector(s){return this.sheets[s]||null},querySelectorAll:()=>[]});
  const toasts=[],sought=[],uploads=[],locked=live(false),S={index:{files:[]},info:{}};let mine=null;
  const env={window,document,Date:Clock,S,naming,papers,lockShown:locked,isDoc:x=>/\.hwpx?$/i.test(x.name||''),toast:(m,ms,act)=>toasts.push({m,act}),seek:r=>sought.push(r),pickPdf:async()=>env.file,upload:(f,original,known,how)=>uploads.push({f:f.map(x=>x.name),original,known,how}),
    unbidi:s=>s,esc:s=>s,safeHref:s=>s,el:node,$:()=>null,fetch:async()=>({ok:false}),api:{},liveFiles:()=>[],kci:{artiIdOf:n=>n.match(/KCI_FI(\d{9})/)?'ART'+n.match(/KCI_FI(\d{9})/)[1]:''},kciJn:x=>x.j,kciPub:x=>x.p,kciIssue:()=>'제1권 제1호',journalPage:()=>null};
  const m=await loadShelf(dir,'app-paper-sheet.js',env,{expose:['shelvePaper'],replace:{matchingFile:()=>mine,shelfTitles:()=>[],publisherRoute:()=>({type:'article',url:'https://example.invalid/NODE09990001'})}});
  const x={id:'ART000000001',t:'가상 위원회의 독립성에 관한 연구',a:['한가람','서누리'],j:'모의법학',p:'모의학회',y:'2020',m:'1',open:true};
  const press=()=>{const k=/data-k="([^"]+)"/.exec(m.paperShortcut(x))[1];document.fire('click',{target:{closest:()=>({closest:()=>({dataset:{k}})})}})};
  const away=ms=>{window.fire('blur');clock+=ms;window.fire('focus')};
  return {m,x,env,press,away,window,document,toasts,sought,uploads,locked,own:v=>mine=v,later:ms=>clock+=ms};
}
const said=100;   // (the word waits for the lock to come first)
test('back from a paper’s original, one word offers to take the file in; a glance, or the paper already here, none',async()=>{
  const s=await sheetSide();
  s.away(9000);await tick(said);assert.equal(s.toasts.length,0);      // (no link was pressed)
  s.press();assert.equal(s.sought[0].line.journal,'모의법학');assert.equal(s.sought[0].line.date,'2020-01');
  assert.match(s.sought[0].url,/NODE09990001/);                      // (the address pressed: a scan brought back bears its number)
  s.away(1000);await tick(said);assert.equal(s.toasts.length,0);
  s.away(9000);await tick(said);assert.equal(s.toasts.length,1);assert.equal(s.toasts[0].act.label,'넣기');
  s.away(9000);await tick(said);assert.equal(s.toasts.length,1);      // (once for each going)
  // (one file chosen: of the paper pressed last; several: each finds its own paper by its text)
  s.env.file=[pdf('download (3).pdf','x')];await s.toasts[0].act.fn();assert.deepEqual([s.uploads[0].f,s.uploads[0].known.title],[['download (3).pdf'],'가상 위원회의 독립성에 관한 연구']);
  s.env.file=[pdf('a.pdf','x'),pdf('b.pdf','y')];await s.toasts[0].act.fn();assert.deepEqual([s.uploads[1].f,s.uploads[1].known],[['a.pdf','b.pdf'],null]);
  assert.ok(s.uploads.every(u=>u.how.tell),'the shelf’s panel may be out of sight: a toast says how it went');
  s.env.file=null;await s.toasts[0].act.fn();assert.equal(s.uploads.length,2);
  s.press();s.own({id:'f'});s.away(9000);await tick(said);assert.equal(s.toasts.length,1);
  s.own(null);s.press();s.away(2*36e5);await tick(said);assert.equal(s.toasts.length,1);
});
test('its sheet still open takes the lead itself; another sheet is not talked over; the lock comes first',async()=>{
  const s=await sheetSide(),box={_key:'ART000000001',n:0,_back(){this.n++}};
  s.document.sheets['.sheet-wrap .paper-sheet']=box;s.press();s.away(9000);await tick(said);assert.deepEqual([box.n,s.toasts.length],[1,0]);
  box._key='ART000000002';s.press();s.away(9000);await tick(said);assert.deepEqual([box.n,s.toasts.length],[1,0]);
  delete s.document.sheets['.sheet-wrap .paper-sheet'];
  s.press();s.locked.set(true);s.away(90000);await tick(said);assert.equal(s.toasts.length,0);
  s.locked.set(false);s.window.fire('unlocked');await tick(said);assert.equal(s.toasts.length,1);
});
test('a file given for a paper: its record goes with it; a file that says another KCI number, or is neither PDF nor 한글, is refused',async()=>{
  const {m,x,uploads,toasts}=await sheetSide();
  assert.equal(await m.shelvePaper(x,pdf('무엇.pdf')),true);assert.deepEqual([uploads[0].f,uploads[0].original,uploads[0].known.name],[['무엇.pdf'],'','한가람·서누리_가상 위원회의 독립성에 관한 연구.pdf']);
  await m.shelvePaper(x,pdf('KCI_FI000000001 (2).pdf'));assert.deepEqual([uploads[1].f[0],uploads[1].original],[uploads[1].known.name,'KCI_FI000000001.pdf']);
  await m.shelvePaper(x,new File(['PK'],'원문.hwpx'));assert.deepEqual(uploads[2].f,['한가람·서누리_가상 위원회의 독립성에 관한 연구.hwpx']);
  assert.equal(await m.shelvePaper(x,pdf('KCI_FI000000002.pdf')),false);assert.match(toasts.at(-1).m,/KCI 번호/);
  assert.equal(await m.shelvePaper(x,new File(['PK'],'표.xlsx')),false);assert.match(toasts.at(-1).m,/PDF나 한글/);
  assert.equal(uploads.length,3);assert.ok(uploads.every(u=>u.how.tell));
});
