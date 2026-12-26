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
const listeners=()=>{const L={};return {L,posted:[],postMessage(m){this.posted.push(m)},addEventListener(t,f){(L[t]||=[]).push(f)},removeEventListener(){},dispatchEvent(){},fire(t,e={}){const ev={type:t,defaultPrevented:false,preventDefault(){this.defaultPrevented=true},...e};for(const f of L[t]||[])f(ev);return ev}}};
const node=()=>({dataset:{},classList:{add(){},remove(){},replace(){},toggle(){}},style:{},appendChild(){},remove(){},append(){},click(){},addEventListener(){}});
const rec=(title,...authors)=>({name:authors[0]+'_'+title+'.pdf',title,authors,doi:'',line:{journal:'모의법학',society:'모의학회',issue:'제1권 제1호',date:'2020-01'}});
// (an upload's word on names waits a minute: the test does not)
const timer=(f,ms)=>{const t=setTimeout(f,ms);if(ms>5000)t.unref();return t};
const pdf=(name,...words)=>Object.assign(new File(['%PDF-1.7 '+words.join('|')],name,{type:'application/pdf'}),{words});

// app-upload.js with a PDF reader that reads the words the test wrote into the file
async function shelf({fine=true,picker,kv={},folders={}}={}){
  const window=Object.assign(listeners(),picker?{showOpenFilePicker:picker}:{}), sheets={}, toasts=[], ops=[], opened=[], locked=live(false);
  const document=Object.assign(listeners(),{body:node(),over:{},querySelector(s){return sheets[s]||Object.entries(this.over).find(([k])=>s.includes(k))?.[1]||null},querySelectorAll:()=>[]}), went=[], bytes={};
  const S={view:{kind:'home',folder:null},uploads:[],prefs:{},index:{files:[]},info:{},cached:new Set(),readerId:null};
  const words=b=>new TextDecoder().decode(b), idOf=async b=>'id'+words(b).length+words(b).slice(-6);
  const env={'./hwpfile.js':{openHwp:async b=>words(b)},'./app-hwp.js':{hwpWords:t=>({pages:[t]}),putHwp:async(b,name)=>S.index.files.push({id:await idOf(b),name,orig:name})},setTimeout:timer,window,document,S,I:{up:''},A:{},naming,papers,laws:{keepsOwn:()=>false},biblio,liveFiles:()=>S.index.files,stem:n=>n.replace(/\.pdf$/,''),esc:s=>s,el:node,$:s=>s==='.app'?node():s==='.sheet-wrap .drop-zone'?null:null,matchMedia:()=>({matches:fine}),
    lockShown:locked,isDoc:x=>/\.hwpx?$/i.test(x.name||''),toast:(m,ms,act)=>toasts.push({m,act}),closeSheet(){},hideToast(){},leaveSheet(){},navHash:n=>'#'+n.q,shared:{lastDepth:2},history:{pushState:(st,_,to)=>went.push([st.nav?.q||'',st.depth,to])},openFile:id=>opened.push(id),
    shelfTitles:()=>S.index.files,matchingFile:(all,x)=>all.find(f=>f.name.includes(x.t)),nameFree:f=>!f.nameLock,textOf:async()=>null,navigator:{onLine:true},getBytes:async f=>bytes[f.id],CAP:1e9,rid:()=>String(Math.random()),
    fileById:id=>S.index.files.find(f=>f.id===id)||null,folderById:id=>folders[id]||null,INTO:'[data-fid]',shelfBare:()=>!sheets['.sheet-wrap .paper-sheet'],folderPath:()=>[],folderTrashed:()=>false,readings:new Map(),upNew:new Set(),upCheck(){},confirmLater:async()=>{},libSoon(){},takeIndex:async i=>{S.index=i},renderBg(){},paint(){},notePaper(){},stampPaper(){},paperOf:()=>null,
    store:{get:async(_,k)=>kv[k],put:async(_,k,v)=>{kv[k]=v}},morePages:async()=>[],nameFromBand:async(d,p1,p2,r)=>r,confirmOf:async()=>null,
    kci:{names:async()=>new Set()},offline:()=>false,noNet:()=>false,
    pdfkit:{sha256id:idOf,openBytes:async b=>{if(words(b).endsWith('CUT'))throw Error('cut');return {numPages:1,destroy(){},words:words(b).slice(9).split('|').filter(Boolean)}},
      pageItems:async d=>({page:{items:d.words.map(s=>({s}))}}),thumbnail:async()=>null,textIndex:async()=>({pages:[]}),gzipJSON:async()=>'',picturePages:async()=>[]},
    api:{uploadFile:async()=>{},putMeta:async()=>{},opsTogether(o){return this.ops(o)},ops:async o=>{ops.push(...o);for(const x of o){if(x.op==='addFile')S.index.files.push({...x.file});else Object.assign(S.index.files.find(f=>f.id===x.id)||{},x.set)}return {index:S.index,results:o.map(()=>({ok:true}))}}}};
  const m=await loadShelf(dir,['app-upload.js','kci-match.js'],env,{replace:{renderUploads(){}},expose:['receive','upload'],importsFor:{}});
  const drop=(files,over={})=>({dataTransfer:{types:['Files'],files,items:[],...over}});
  return {...m,window,document,sheets,toasts,ops,opened,went,bytes,S,kv,locked,drop,byOrig:n=>S.index.files.find(f=>f.orig===n)};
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
// pressed `min` minutes ago
const sought=(...l)=>({kv:{sought:l.map(([r,min,more])=>({...r,at:Date.now()-min*6e4,...more}))}}), A1=rec('가상 위원회의 독립성에 관한 연구','한가람'), B1=rec('가상 제도의 한계와 과제','서누리');
const first=(r,n='')=>pdf(n||'download.pdf',r.title,r.authors.join(' · '),'모의 논문의 첫 쪽에 이어지는 본문의 글'), idle=m=>until(()=>m.S.uploads.length&&m.S.uploads.every(u=>u.status==='done'||u.status==='dup'));
test('a paper pressed within the hour that comes in, one file by any way, is opened; two, one pressed long ago, or another paper, only shelved',async()=>{
  let m=await shelf(sought([A1,30],[B1,3]));m.receive([first(A1)]);assert.ok(await until(()=>m.opened.length));   // (the one pressed first comes last: each is known by its own record)
  assert.deepEqual([m.opened,m.byOrig('download.pdf').name],[[m.byOrig('download.pdf').id],A1.name]);assert.equal(m.toasts.length,0);
  m.receive([first(B1,'b.pdf')]);assert.ok(await until(()=>m.opened.length===2));assert.equal(m.byOrig('b.pdf').name,B1.name);
  m=await shelf(sought([A1,3],[B1,3]));m.receive([first(A1),first(B1,'b.pdf')]);assert.ok(await idle(m));assert.deepEqual([m.opened,m.byOrig('b.pdf').name],[[],B1.name]);
  m=await shelf(sought([A1,61]));m.receive([first(A1)]);assert.ok(await idle(m));assert.deepEqual([m.opened,m.byOrig('download.pdf').name],[[],A1.name]);
  m=await shelf(sought([A1,3]));m.receive([first(B1)]);assert.ok(await idle(m));assert.deepEqual(m.opened,[]);
});
test('the paper pressed is on the shelf already: that one is opened, no second copy',async()=>{
  const m=await shelf(sought([A1,3]));m.receive([first(A1)]);assert.ok(await until(()=>m.opened.length===1));
  m.S.uploads=[];m.receive([first(A1,'again.pdf')]);assert.ok(await until(()=>m.opened.length===2));assert.deepEqual([m.opened[1],m.S.index.files.length],[m.opened[0],1]);
});
test('a scan has no words to tell it from the paper pressed: it is shown, under its own name',async()=>{
  const m=await shelf(sought([A1,3]));m.receive([pdf('scan.pdf')]);assert.ok(await until(()=>m.opened.length));assert.ok(!m.byOrig('scan.pdf').nameLock);assert.equal(m.byOrig('scan.pdf').name,'scan.pdf');
});
test('a paper whose journal keeps it as a 한글 file opens as well; one that only names it in its notes does not',async()=>{
  const hwp=(name,text)=>new File([text],name);
  let m=await shelf(sought([A1,3]));m.receive([hwp('본문.hwp','모의법학 제1권\n가상 위원회의 독립성에 관한 연구\n한가람')]);assert.ok(await until(()=>m.opened.length));assert.deepEqual(m.opened,[m.byOrig('본문.hwp').id]);
  m=await shelf(sought([A1,3]));m.receive([hwp('딴 글.hwp','가상 제도의 한계와 과제\n'+'이어지는 본문. '.repeat(400)+'한가람, 「가상 위원회의 독립성에 관한 연구」')]);assert.ok(await idle(m));assert.deepEqual(m.opened,[]);
});
test('locked meanwhile, it opens after the PIN; over a memo being written it is only told of',async()=>{
  let m=await shelf(sought([A1,3]));const up=m.upload([first(A1)]);m.locked.set(true);await up;assert.ok(await idle(m));await tick(30);assert.equal(m.opened.length,0);
  m.locked.set(false);m.window.fire('unlocked');assert.ok(await until(()=>m.opened.length===1));
  m=await shelf(sought([A1,3]));m.document.activeElement={matches:()=>true};m.receive([first(A1)]);assert.ok(await until(()=>m.toasts.length));
  assert.deepEqual([m.opened.length,m.toasts[0].m,m.toasts[0].act.label],[0,'책장에 넣었습니다','열기']);m.toasts[0].act.fn();assert.ok(await until(()=>m.opened.length===1));
});
test('the room begun anew since the press: the results it was pressed in lie under the paper, for Back',async()=>{
  const place={nav:{q:'모의 검색'},scroll:900}, before={at:performance.timeOrigin-6e4,place};
  let m=await shelf(sought([A1,1,before]));m.receive([first(A1)]);assert.ok(await until(()=>m.opened.length));assert.deepEqual(m.went,[['모의 검색',3,'#모의 검색'],['',4,undefined]]);
  // (in the page it was pressed on they are there already; and a paper being read is what Back returns to)
  m=await shelf(sought([A1,0,{place}]));m.receive([first(A1)]);assert.ok(await until(()=>m.opened.length));assert.deepEqual(m.went,[]);
  m=await shelf(sought([A1,1,before]));m.S.readerId='x';m.receive([first(A1)]);assert.ok(await until(()=>m.opened.length));assert.deepEqual(m.went,[]);
});
// a file the server's inbox brought (the iPad's shortcut): on the shelf already, unread
const sent=(m,id,file,ago=0)=>{m.bytes[id]=file;m.S.index.files.push({id,name:'공유로 넣은 PDF.pdf',orig:null,folder:null,added:Date.now()-ago*6e4,pending:true})};
test('a PDF sent by the iPad’s shortcut is read and named on the shelf; the one pressed opens, another one says so',async()=>{
  let m=await shelf({...sought([A1,3])});sent(m,'s1',first(A1));await m.readInbox(null);await until(()=>m.opened.length);
  assert.deepEqual([m.S.index.files[0].name,m.S.index.files[0].pending,m.S.index.files[0].paper,m.opened,m.toasts.length],[A1.name,false,A1.line,['s1'],0]);
  m=await shelf({...sought([A1,3])});sent(m,'s2',first(B1));await m.readInbox(null);
  assert.deepEqual([m.S.index.files[0].pending,m.opened,m.toasts.map(t=>[t.m,t.act.label])],[false,[],[['누른 논문과 다른 파일 같습니다','열기']]]);
  // (nothing pressed: read without a word; two together: none opened)
  m=await shelf();sent(m,'s3',first(A1));await m.readInbox(null);assert.deepEqual([m.S.index.files[0].pending,m.opened,m.toasts],[false,[],[]]);
  m=await shelf({...sought([A1,3],[B1,3])});sent(m,'s4',first(A1));sent(m,'s5',first(B1));await m.readInbox(null);
  assert.deepEqual([m.S.index.files.map(f=>f.name),m.opened,m.toasts.map(t=>t.m)],[[A1.name,B1.name],[],['책장에 넣었습니다']]);
  // (read by another device of the room before this one: it comes with its name)
  m=await shelf({...sought([A1,3])});m.S.index.files.push({id:'s6',name:A1.name});await m.readInbox(new Set(['s6']));assert.deepEqual(m.opened,[]);await m.readInbox(new Set());assert.ok(await until(()=>m.opened.length));assert.deepEqual(m.opened,['s6']);
});
test('a press is answered once: neither a list that comes late nor another window opens the paper again; pressed again, it opens again',async()=>{
  const m=await shelf(sought([A1,3]));m.receive([first(A1)]);assert.ok(await until(()=>m.opened.length));const [f]=m.S.index.files;
  await m.readInbox(new Set());await tick(30);assert.equal(m.opened.length,1);
  const w=await shelf({kv:m.kv});w.S.index.files.push({...f});await w.readInbox(new Set());await tick(30);assert.deepEqual(w.opened,[]);
  await w.seek(A1);await m.readInbox(new Set());assert.ok(await until(()=>m.opened.length===2));
});
test('a paper pressed in another window of the room, since this one last looked, opens here as well when it is let go here',async()=>{
  const m=await shelf();m.receive([first(B1)]);assert.ok(await idle(m));m.kv.sought=[{...A1,at:Date.now()}];
  m.receive([first(A1,'a.pdf')]);assert.ok(await until(()=>m.opened.length));assert.equal(m.byOrig('a.pdf').name,A1.name);
});
test('words written in a sheet, a key shown only once, words chosen or a mark being drawn in the paper read: only told of; 열기 asks before what was written goes',async()=>{
  const told=async over=>{const m=await shelf(sought([A1,3]));over(m);m.receive([first(A1)]);assert.ok(await until(()=>m.toasts.length));assert.deepEqual([m.opened,m.toasts[0].act.label],[[],'열기']);return m};
  for(const rd of [{sel:{}},{drag:{}},{press:{}},{peer:{sel:{}}}]) await told(m=>{m.S.reader=rd});
  await told(m=>{m.document.over['.key']={}});
  const wrap={isConnected:true,asked:0,async _leave(){this.asked++}}, m=await told(m=>{m.document.over['[type=text]']={};m.document.over['.sheet-wrap']=wrap}), go=()=>m.toasts[0].act.fn();
  await go();assert.deepEqual([wrap.asked,m.opened.length],[1,0],'취소: it stays');
  wrap._leave=async()=>{wrap.isConnected=false};await go();assert.equal(m.opened.length,1);
});
test('a PDF cut short on its way by the shortcut is said to be one that cannot be opened, not put in',async()=>{
  const m=await shelf({...sought([A1,3])});sent(m,'s7',pdf('x.pdf','CUT'));await m.readInbox(null);
  assert.deepEqual([m.S.index.files[0].pending,m.opened,m.toasts.map(t=>[t.m,t.act])],[false,[],[['열 수 없는 PDF입니다',undefined]]]);
});
test('a PDF that came as the room was put away is read, and opens, on coming back',async()=>{
  const m=await shelf({...sought([A1,3])});sent(m,'s8',first(A1));m.document.hidden=true;await m.readInbox(null);assert.equal(m.S.index.files[0].pending,true);
  m.document.hidden=false;m.document.fire('visibilitychange');assert.ok(await until(()=>m.opened.length));assert.deepEqual([m.opened,m.S.index.files[0].pending],[['s8'],false]);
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
  m.takeOpened();assert.ok(give);m.takeOpened();assert.deepEqual(m.window.posted,[{lab:'here'}]);   // (the PC’s Chrome extension may bring files from now on)
  await give({files:[h(pdf('open.pdf','모의 글 하나'))]});assert.ok(await until(()=>m.opened.length===1));
  await give({files:[h(pdf('open.pdf','모의 글 하나'))]});assert.ok(await until(()=>m.opened.length===2));
  assert.equal(m.opened[0],m.opened[1]);assert.equal(m.S.index.files.length,1);
  await give({files:[h(pdf('p.pdf','모의 글 둘')),h(pdf('q.pdf','모의 글 셋'))]});assert.ok(await until(()=>m.S.index.files.length===3));
  assert.equal(m.opened.length,2);await give({files:[]});
});

// app-paper-sheet.js: the link pressed, the app left, and come back to
async function sheetSide(route='article'){
  let clock=1e12;class Clock extends Date{static now(){return clock}}
  const window=listeners(),document=Object.assign(listeners(),{hidden:false,sheets:{},querySelector(s){return s.split(', ').map(k=>this.sheets[k]).find(Boolean)||null},querySelectorAll:()=>[]});
  const toasts=[],sought=[],uploads=[],locked=live(false),S={index:{files:[]},info:{}};let mine=null;
  const env={window,document,Date:Clock,S,naming,papers,lockShown:locked,isDoc:x=>/\.hwpx?$/i.test(x.name||''),toast:(m,ms,act)=>toasts.push({m,act}),seek:r=>sought.push(r),soughtAll:async()=>sought,pickPdf:async()=>env.file,pull:async()=>env.pulled?.(),comingIn:()=>!!env.coming,navNow:()=>({q:'모의 검색'}),history:{state:{pages:3}},upload:(f,original,known,how)=>uploads.push({f:f.map(x=>x.name),original,known,how}),
    unbidi:s=>s,esc:s=>s,safeHref:s=>s,el:node,$:q=>q==='.content'?env.list||null:q==='.main > .beside'?env.panel||null:q==='.sheet'?env.box:null,steady:fn=>fn(),fetch:async()=>({ok:false}),api:{},liveFiles:()=>[],kci:{artiIdOf:n=>n.match(/KCI_FI(\d{9})/)?'ART'+n.match(/KCI_FI(\d{9})/)[1]:''},kciJn:x=>x.j,kciPub:x=>x.p,kciIssue:()=>'제1권 제1호',journalPage:()=>null};
  const m=await loadShelf(dir,'app-paper-sheet.js',env,{expose:['shelvePaper'],replace:{matchingFile:()=>mine,shelfTitles:()=>[],publisherRoute:()=>({type:route,url:'https://example.invalid/NODE09990001'})}});
  const x={id:'ART000000001',t:'가상 위원회의 독립성에 관한 연구',a:['한가람','서누리'],j:'모의법학',p:'모의학회',y:'2020',m:'1',open:route!=='pdf'};
  const press=()=>{const k=/data-k="([^"]+)"/.exec(m.paperShortcut(x))[1];document.fire('click',{target:{closest:()=>({href:'https://example.invalid/NODE09990001',closest:()=>({dataset:{k}})})}})};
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
test('back from the address of a file, however soon: the shelf’s list is asked before the owner is, and a paper there or on its way asks nothing',async()=>{
  const s=await sheetSide('pdf');let asked=0;s.env.pulled=()=>{asked++};
  s.env.list={scrollTop:4000,querySelectorAll:()=>Array(29)};s.press();assert.deepEqual(s.sought[0].place,{nav:{q:'모의 검색'},scroll:4000,pages:3,rows:29});
  // (a paper read beside the list sets it otherwise: the place kept is that of the list alone, and the panel is left as it was)
  let there=true;s.env.box={scrollTop:60};s.env.panel={classList:{toggle:(c,on)=>{there=on;s.env.box.scrollTop=0}}};s.env.list={get scrollTop(){return there?738:500},querySelectorAll:()=>Array(20)};
  s.press();assert.deepEqual([s.sought[1].place.scroll,there,s.env.box.scrollTop],[500,true,60]);s.env.panel=s.env.box=null;
  s.away(1000);await tick(said);assert.deepEqual([asked,s.toasts.map(t=>t.act.label)],[1,['넣기']]);
  s.env.pulled=()=>s.own({id:'f'});s.press();s.away(9000);await tick(said);assert.equal(s.toasts.length,1);
  s.own(null);s.env.pulled=()=>{s.env.coming=true};s.press();s.away(9000);await tick(said);assert.equal(s.toasts.length,1);
});
// the PC's Chrome extension (_src/chrome), played: what it says, by the window's own messages
const lab=(s,data,over)=>{s.window.fire('message',{source:s.window,origin:'https://example.invalid',data,...over});return tick(said)};
test('the extension is told of the original pressed, and the PDF it brings is put in and opened; a page of another origin brings nothing',async()=>{
  const s=await sheetSide(),url='https://example.invalid/NODE09990001';s.press();const name=s.sought[0].name;
  assert.deepEqual(s.window.posted,[{lab:'gone',url,name,at:1e12}]);
  const file={name:'download.pdf'};
  await lab(s,{lab:'file',file,name},{origin:'https://elsewhere.invalid'});await lab(s,{lab:'file',file,name},{source:{}});await lab(s,null);assert.equal(s.uploads.length,0);
  await lab(s,{lab:'file',file,name});await lab(s,{lab:'file',file,name:''});
  assert.deepEqual(s.uploads.map(u=>[u.f,u.known,u.how]),[[['download.pdf'],s.sought[0],{pressed:true,open:true}],[['download.pdf'],null,{pressed:true,open:true}]]);
  s.sought[0].issue=true;await lab(s,{lab:'file',file,name});assert.equal(s.uploads[2].known,null);   // (a whole issue is not the one paper)
});
test('with the extension, back from the original asks nothing, but where only some other file came',async()=>{
  const s=await sheetSide();s.press();await lab(s,{lab:'helped'});s.away(9000);await tick(said);s.away(9000);await tick(said);assert.equal(s.toasts.length,0);
  await lab(s,{lab:'other'});assert.deepEqual(s.toasts.map(t=>t.act.label),['넣기']);
  s.press();await lab(s,{lab:'helped'});s.away(500);s.locked.set(true);await lab(s,{lab:'other'});assert.equal(s.toasts.length,1);
  s.locked.set(false);s.window.fire('unlocked');await tick(said);assert.equal(s.toasts.length,2);
  s.document.sheets['.reader-host']={};s.press();s.away(9000);await tick(said);assert.equal(s.toasts.length,2);   // (reading: not asked)
  s.press();await lab(s,{lab:'helped'});await lab(s,{lab:'other'});assert.equal(s.toasts.length,3);   // (but where another file of the page pressed was taken and opened, and the paper itself came after it)
});
test('the PDF shown by Chrome, or not to be read: said once the lock is open, with the way to the setting',async()=>{
  const s=await sheetSide();s.press();await lab(s,{lab:'helped'});s.locked.set(true);s.away(9000);await lab(s,{lab:'shown'});assert.equal(s.toasts.length,0);
  s.locked.set(false);s.window.fire('unlocked');await tick(said);assert.equal(s.toasts.length,1);
  s.away(9000);await tick(said);assert.equal(s.toasts[1].act.label,'넣기');   // (saved from Chrome's own screen: asked, as without the extension)
  for(const [of,says] of [['shown',/‘PDF 다운로드’.*원문을 다시 누르면/],['unread',/‘파일 URL에 대한 액세스 허용’.*원문을 누르면/]]){
    s.press();await lab(s,{lab:'helped'});await lab(s,{lab:of});const {m,act}=s.toasts.at(-1),n=s.toasts.length;assert.match(m,says);assert.equal(act.label,'크롬 설정');
    act.fn();assert.deepEqual(s.window.posted.at(-1),{lab:'settings',of});s.away(9000);await tick(said);assert.equal(s.toasts.length,n);   // (back from the setting: nothing was saved, nothing is asked)
  }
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
