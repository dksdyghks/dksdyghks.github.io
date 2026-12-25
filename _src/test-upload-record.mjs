// A paper put on the shelf takes its author, title and line from KCI's record of it: at once, or as soon as the index can be
// reached; what the owner set is left. (Papers and people here are invented.)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadShelf,loadPart,browserDefaults} from './lib-module-harness.mjs';
import {indexWith} from './lib-kci-index.mjs';
import * as naming from './site/shelf/naming.js';
import * as biblio from './site/shelf/biblio.js';
import * as papers from './site/shelf/papers.js';
import * as kci from './site/shelf/kci.js';
import * as verify from './site/shelf/verify.js';
import {printedCitation} from './site/shelf/cite.js';

const dir=new URL('./site/shelf/',import.meta.url);
const until=async f=>{for(let i=0;i<300;i++){if(await f())return true;await new Promise(r=>setTimeout(r,5))}return false};
const T='가상청 수사권한의 합리적 배분에 관한 연구';
const row={id:'ART009000001',t:T+' - 외국의 제도를 중심으로 -',a:['김가온','이나래'],doi:'',journal:'가상법학',publisher:'한국가상법학회',v:'17',i:'1',y:'2025',m:'3',fp:'1',lp:'28'}, REST={title:row.t,authors:'',span:'1-28'};
const NAME='김가온·이나래_'+T+'.pdf', LINE={journal:'가상법학',society:'한국가상법학회',issue:'제17권 제1호',date:'2025-03'};
const FRONT=['가상법학 제17권 제1호 (2025. 3.) 1-28면',T,'- 외국의 제도를 중심으로 -','김 가 온* · 이 나 래**','목 차'].join('\n')+'\n'+'이 글은 시험을 위하여 지어낸 본문이다. '.repeat(20);
const timer=(f,ms)=>{const t=setTimeout(f,ms);if(ms>1000)t.unref();return t};
// what a page was read as: page(title, authors, text)
const said=(title,authors,text=FRONT)=>({title,authors,ev:{page:{title,authors},texts:[text],printed:{}}});
async function shelf({rows=[row],reading=said(T,row.a),files=[],texts={},prefs={},more={}}={}){
  const kciq=indexWith(rows), kv={}, sent=[], S={view:{kind:'home',folder:null},uploads:[],prefs,index:{files},info:{},cached:new Set(),readerId:null};
  const byId=id=>S.index.files.find(f=>f.id===id)||null;
  // the server's part: a locked name or line is not taken from an automatic set
  const ops=async list=>{sent.push(list);for(const o of list){if(o.op==='addFile'){S.index.files.push({...o.file});continue}
    const f=byId(o.id),s=o.set;for(const k in s){if(k==='name'&&f.nameLock&&!s.nameLock)continue;if(k==='paper'&&f.paperLock&&!s.paperLock)continue;if(s[k]===null)delete f[k];else f[k]=s[k]}}
    return {index:S.index,results:list.map(()=>({ok:true}))}};
  const env={setTimeout:timer,S,kciq,LOCAL_KCI:true,I:{up:''},A:{},biblio,papers,verify,printedCitation,texted:new Set(),citedY:{},infoAsked:{},syncTags:{},OCR:{},CAP:1e9,navigator:{onLine:true},document:{hidden:false,querySelector:()=>null,querySelectorAll:()=>[]},
    naming:{...naming,readFirstPages:()=>reading.now||reading,withFileName:r=>r},kci:{...kci,names:async()=>new Set(),journals:async()=>[],record:async()=>null,journalOf:async()=>null},
    fileById:byId,liveFiles:()=>S.index.files.filter(f=>!f.trashed),folderById:()=>null,folderPath:()=>[],folderTrashed:()=>false,isDoc:()=>false,needsOcr:()=>false,research:{mine:async()=>null},
    toast(){},closeSheet(){},openFile(){},renderBg(){},paint(){},patchList(){},renderUploads(){},libSoon(){},takeIndex:async i=>{S.index=i},fgWait:async()=>{},offline:()=>false,noNet:()=>false,ocrSoon(){},rid:()=>String(Math.random()),stem:n=>String(n||'').replace(/\.pdf$/i,''),esc:s=>s,
    morePages:async()=>[],nameFromBand:async(d,p1,p2,r)=>r,getBytes:async()=>new Blob(['x']),
    store:{get:async(s,k)=>s==='kv'?kv[k]:s==='texts'?texts[k]:null,put:async(s,k,v)=>{if(s==='kv')kv[k]=structuredClone(v);if(s==='texts')texts[k]=v},del:async()=>{}},
    pdfkit:{sha256id:async b=>'f'+new TextDecoder().decode(b).length,openBytes:async()=>({numPages:1,destroy(){}}),pageItems:async()=>({page:{items:[]}}),thumbnail:async()=>null,textIndex:async()=>({pages:[FRONT]}),gzipJSON:async x=>x,gunzipJSON:async x=>x,picturePages:async()=>[]},
    api:{ops,serverDown:()=>false,opsTogether(o){return this.ops(o)},uploadFile:async()=>{},putMeta:async()=>{},getMeta:async id=>{if(!texts[id])throw Error('no text');return texts[id]},nlib:async()=>{throw Error('asked a library')}}};
  env.papers={...papers,ask:async()=>{env.asked=(env.asked||0)+1;return null},crossrefDoi:async()=>null};
  Object.assign(env,more);
  const m=await loadShelf(dir,['app-upload.js','app-paper-info.js','kci-match.js'],env,{expose:['upload','libraryInfo','recordRound','checkSheet','offerOf','catalogues'],importsFor:{'app-paper-info.js':{syncOn:true},'app-upload.js':{syncOn:true}}});
  const put=async(name,known,kciOriginal='')=>{const n=S.index.files.length;await m.upload([new File(['%PDF-1.7 '+'x'.repeat(n+1)],name,{type:'application/pdf'})],kciOriginal,known);await until(()=>S.uploads.every(u=>['done','dup','error'].includes(u.status)));assert.equal(S.uploads.at(-1).msg,undefined);return S.index.files.at(-1)};
  return {m,S,kv,sent,kciq,env,put};
}
const brief=f=>[f.name,f.paper||null];

test('a KCI download misread on every side is named and dated by its record, in the request that adds it',async()=>{
  for (const r of [said('가상청 수사권한의',['대법관']),said('',null,'- 1 -'),said(T,['김가온','이나래','박다솜'])]) {
    const {put,sent,kv,env}=await shelf({reading:r}), f=await put('KCI_FI009000001.pdf');
    assert.deepEqual(brief(f),[NAME,LINE]);
    assert.deepEqual(sent[0].map(o=>o.op),['addFile','updateFile']);
    assert.deepEqual([kv.confirmQ,env.asked,!!f.nameLock],[undefined,undefined,false]);
  }
});
test('the libraries are asked for a title as it is written, not as a download\'s name joins it',async()=>{
  const {m,env}=await shelf(), asked=[]; env.papers.ask=async(k,q)=>{asked.push(q.searchTerm);return null}; env.api.nlib=async(k,q)=>{asked.push(q.kwd);return null};
  for(const [name,read] of [['김가온_가상청_수사권한의_합리적_배분.pdf',null],['_가상청_수사권한의_합리적_배분.pdf',null],['a.pdf',{title:{value:'가상청 수사권한의 합리적 배분'},authors:{}}]]){
    asked.length=0; await m.catalogues({name},null,read); assert.deepEqual(asked,Array(2).fill('가상청 수사권한의 합리적 배분'),name);
  }
});
test('a file under any other name is known by its title and authors',async()=>{
  const {put}=await shelf(), f=await put('download (3).pdf');
  assert.deepEqual([...brief(f),f.orig],[NAME,LINE,'download (3).pdf']);
});
test('a judgment put in from the court\u2019s news keeps its citation as its name: nothing read in it, then or later, takes it for a paper',async()=>{
  const name='대법원 2026. 3. 12. 선고 2025다900001, 2025다900002(병합) 판결.pdf', {m,S,sent,kv,env}=await shelf({reading:said(T,row.a)}), told=[];
  const put=()=>m.upload([new File(['%PDF-1.7 judgment'],name,{type:'application/pdf'})],'',null,{given:true,tell:true,done:x=>told.push(x)});
  await put(); await until(()=>told.length===1);
  const f=S.index.files[0];
  assert.deepEqual([...brief(f),f.nameLock,f.paperLock],[name,null,true,true]);
  assert.deepEqual(sent[0].map(o=>o.op),['addFile','updateFile']);   // (in the request that adds it)
  await m.libraryInfo();
  assert.deepEqual([...brief(S.index.files[0]),kv.confirmQ,env.asked],[name,null,undefined,undefined]);
  await put(); await until(()=>told.length===2);   // (there already)
  assert.deepEqual([told,S.index.files.length],[[true,true],1]);
  env.api.uploadFile=async()=>{throw Error('offline')};
  await m.upload([new File(['%PDF-1.7 another judgment'],name,{type:'application/pdf'})],'',null,{given:true,done:x=>told.push(x)}); await until(()=>told.length===3);
  assert.equal(told[2],false);
});
test('a paper the index does not hold keeps to what its page proves',async()=>{
  const {put,kv}=await shelf({rows:[],reading:said('색인에 없는 글의 제목을 지어 본다',['박다솜'],'색인에 없는 글의 제목을 지어 본다\n박 다 솜')}), f=await put('내 자료.pdf');
  assert.deepEqual(brief(f),['내 자료.pdf',null]);
  assert.ok(kv.confirmQ[f.id]);   // (the libraries are asked next)
});
test('the index out of reach while a paper goes up: its record is laid on it as soon as it answers',async()=>{
  const rows=[], half=said('가상청 수사권한의',null), {put,m,S,kv,kciq,env}=await shelf({rows,reading:half});
  const on=kciq.ready; kciq.ready=async()=>{throw Error('offline')};
  const f=await put('download.pdf');
  assert.deepEqual([f.name,!!kv.confirmQ[f.id]],['download.pdf',true]);
  kciq.ready=on; rows.push(row);
  m.readings.set(f.id,half);
  await m.libraryInfo();
  assert.deepEqual(brief(S.index.files[0]),[NAME,LINE]);
  assert.deepEqual([Object.keys(kv.confirmQ),env.asked],[[],undefined]);
});
test('names off: the name stays, the line is still written',async()=>{
  const {put}=await shelf({prefs:{autoName:false}}), f=await put('download.pdf');
  assert.deepEqual(brief(f),['download.pdf',LINE]);
});
test('a file chosen on a paper\'s sheet: that paper\'s record, kept as the owner\'s; another paper is named as what it is',async()=>{
  const sheetRec={name:'김가온·이나래_'+T+'.pdf',title:row.t,authors:row.a,doi:'',line:{journal:'가상법학',society:'',issue:'제17권 제1호',date:'2025'}};
  let {put}=await shelf({reading:said('가상청 수사권한의',['대법관'])}), f=await put('받은 파일.pdf',sheetRec);
  assert.deepEqual([...brief(f),!!f.nameLock,!!f.paperLock],[NAME,LINE,true,true]);
  ({put}=await shelf()); f=await put('받은 파일.pdf',{...sheetRec,name:'박다솜_다른 글.pdf',title:'가상 조세제도의 개선 방안',authors:['박다솜']});
  assert.deepEqual([...brief(f),!!f.nameLock],[NAME,LINE,false]);
});
test('the shelf put right once: no author, someone else\'s, a line with holes, an offer the record settles; locks are left',async()=>{
  const files=[{id:'a',name:'KCI_FI009000001.pdf'},{id:'b',name:'Civil Code_'+T+'.pdf',orig:'KCI_FI009000001.pdf'},{id:'c',name:'내 자료.pdf',orig:'x.pdf',nameLock:true,paper:{journal:'내가 적은 곳',society:'',issue:'',date:'2020'},paperLock:true},
    {id:'d',name:NAME,orig:'download.pdf',paper:{journal:'가상법학',society:'',issue:'제17권 제1호',date:'2025'}},{id:'e',name:NAME,orig:'download.pdf',paper:LINE,suggest:{paper:{...LINE,issue:'제3권 제2호'},why:['issue:본문 인쇄만'],at:1}},
    {id:'f',name:NAME,orig:'download.pdf',paper:LINE},{id:'g',name:'download.pdf'},{id:'h',name:'발표문_'+T+'.pdf'}];
  const texts=Object.fromEntries(files.map(f=>[f.id,{pages:[FRONT]}])), {m,S,sent,kciq}=await shelf({files,texts});
  await m.recordRound();
  const at=id=>S.index.files.find(f=>f.id===id);
  for (const id of ['a','b','d','e','f','g']) assert.deepEqual([...brief(at(id)),at(id).suggest,at(id).title],[NAME,LINE,undefined,row.t],id);
  assert.deepEqual(brief(at('c')),['내 자료.pdf',{journal:'내가 적은 곳',society:'',issue:'',date:'2020'}]);
  assert.equal(at('h').name,'발표문_'+T+'.pdf');
  assert.deepEqual(sent.map(l=>l.map(o=>o.id).sort()),[['a','b','d','e','g'],['f']]);
  const n=kciq.asked.length; await m.recordRound();
  assert.deepEqual([sent.length,kciq.asked.length],[2,n]);   // (not asked again for a month)
});
test('an index out of reach leaves the shelf as it is, to be asked again',async()=>{
  const {m,sent,kv,kciq}=await shelf({files:[{id:'a',name:'KCI_FI009000001.pdf'}],texts:{a:{pages:[FRONT]}}});
  kciq.article=async()=>{throw Error('offline')};
  await m.recordRound();
  assert.deepEqual([sent.length,kv.recorded1],[0,undefined]);
});
test('a line its own text refutes is not written, whatever the record',async()=>{
  const {m,S,env}=await shelf({files:[{id:'a',name:'download.pdf'}],texts:{a:{pages:[FRONT]}}});
  env.citedY.a=[2029,2029];
  await m.recordRound();
  assert.deepEqual(brief(S.index.files[0]),[NAME,null]);
});

test('a page read as nothing: every line of its text is tried as the title before the file keeps its own name',async()=>{
  const {put}=await shelf({reading:said('',null,FRONT)}), f=await put('download.pdf');
  assert.deepEqual(brief(f),[NAME,LINE]);
});
test('a name the owner gave is left, and what a certain record says instead is offered, once',async()=>{
  const files=[{id:'a',name:'내 제목으로 부르는 글.pdf',orig:'KCI_FI009000001.pdf',paper:LINE},{id:'b',name:'김가온_'+T+'(수업용 발췌).pdf',orig:'KCI_FI009000001.pdf',paper:LINE,suggest:{name:'다른 이름',why:['name:첫 쪽만'],at:1}},
    {id:'c',name:NAME,orig:'x.pdf',paper:LINE,suggest:{name:'다른 이름',why:['name:첫 쪽만'],at:1}}];
  const {m,S,kv,sent}=await shelf({files,texts:Object.fromEntries(files.map(f=>[f.id,{pages:[FRONT]}]))});
  files[0].suggest={paper:{...LINE,issue:'제3권 제2호'},why:['issue:본문 인쇄만'],at:1};
  await m.recordRound();
  const at=id=>S.index.files.find(f=>f.id===id);
  assert.equal(at('a').name,'내 제목으로 부르는 글.pdf');
  assert.deepEqual([at('a').suggest.name,at('a').suggest.paper,at('a').suggest.why],[NAME.slice(0,-4),undefined,['name:KCI 일치']]);
  assert.equal(at('b').name,'김가온_'+T+'(수업용 발췌).pdf');   // (their own words with it: neither written over nor asked about)
  assert.deepEqual(brief(at('c')).concat(at('c').suggest),[NAME,LINE,undefined]);
  const n=sent.length; for(const k in kv.recorded1)kv.recorded1[k]=0; await m.recordRound();
  assert.equal(sent.length,n);   // (asked again a month later: the same offer, nothing sent)
});
test('another journal\'s line stays, and the paper\'s own is offered whole',async()=>{
  const other={journal:'다른학보',society:'다른학회',issue:'제3권 제2호',date:'2019-02'};
  const {m,S}=await shelf({files:[{id:'a',name:'download.pdf',paper:other}],texts:{a:{pages:[FRONT]}}});
  await m.recordRound();
  const f=S.index.files[0];
  if (f.paper.journal==='다른학보') assert.deepEqual(m.offerOf(f).whole,LINE); else assert.deepEqual(f.paper,LINE);
  assert.equal(f.name,NAME);
});
test('an index that does not come back is not asked for the whole shelf, nor marked as asked; the rest goes on ten minutes later',async()=>{
  const files=Array.from({length:30},(_,i)=>({id:'f'+i,name:`KCI_FI00900000${i%10}.pdf`})), waits=[];
  const {m,sent,kv,kciq}=await shelf({files,more:{setTimeout:(f,ms)=>{waits.push(ms);return timer(f,ms)}}});
  let asked=0; kciq.article=async()=>{asked++;throw Error('offline')};
  await m.recordRound();
  assert.deepEqual([sent.length,kv.recorded1,asked],[0,undefined,2]);
  assert.ok(waits.includes(600000));
  const on=indexWith([row]); kciq.article=on.article; asked=0;
  await m.recordRound();
  assert.ok(Object.keys(kv.recorded1).length>=20);
});
test('a refused write marks nothing as done',async()=>{
  const {m,S,kv,env}=await shelf({files:[{id:'a',name:'KCI_FI009000001.pdf'}],texts:{a:{pages:[FRONT]}}}), ops=env.api.ops;
  env.api.ops=async()=>{throw Error('offline')};
  await m.recordRound().catch(()=>{});
  assert.deepEqual([kv.recorded1,S.info.a],[undefined,undefined]);
  env.api.ops=ops; await m.recordRound();
  assert.deepEqual(brief(S.index.files[0]),[NAME,LINE]);
});
test('a scan not read yet is told by the name it came with',async()=>{
  const {m,S}=await shelf({files:[{id:'a',name:'KCI_FI009000001.pdf'},{id:'b',name:'김가온_'+T+'.pdf'}],more:{needsOcr:()=>true}});
  await m.recordRound();
  assert.deepEqual(S.index.files.map(brief).map(x=>x[1]),[LINE,LINE]);
  assert.equal(S.index.files[0].name,NAME);
});
test('a line the text just read refutes is taken back at the upload itself',async()=>{
  const old={...row,y:'2015',m:'3',v:'7'}, notes='\n1) 박다솜, “뒤에 나온 글”, 『가상법학』, 2023, 3면\n2) 이나래, “또 다른 글”, 『가상법학』, 2024, 5면';
  const page=FRONT.split('\n').slice(1).join('\n'), {S,put,env}=await shelf({rows:[old],reading:said(T,row.a,page)}); env.pdfkit.textIndex=async()=>({pages:[page]});
  let f=await put('download.pdf');
  assert.deepEqual([f.name,f.paper?.date],[NAME,'2015-03']);
  env.pdfkit.textIndex=async()=>({pages:[page,notes]});
  f=await put('download (1).pdf');
  assert.deepEqual([...brief(f),S.info[f.id]],[NAME,null,null]);
});
test('정보 확인 left open while something is written: what it shows is not mixed with what is there now',async()=>{
  const taps={}, sheets=[], says=[], box=()=>({addEventListener(){}, q:{}});
  const more={sheet:html=>{sheets.push(html);const b=box();return b},closeSheet(){},$:(sel,b)=>(b.q[sel]||(b.q[sel]={},taps[sel]=b.q[sel],b.q[sel])),toast:t=>says.push(t),shownName:f=>f.name,paperLineText:()=>'',
    doOps:async ops=>{sent2.push(ops)}}, sent2=[];
  const sg={name:NAME.slice(0,-4),why:['name:KCI 일치'],at:1};
  const {m,S}=await shelf({files:[{id:'a',name:'내 제목으로 부르는 글.pdf',orig:'x.pdf',paper:LINE,suggest:sg}],more});
  m.checkSheet('a'); assert.equal(sheets.length,1);
  Object.assign(S.index.files[0],{paper:{...LINE,issue:'제18권 제2호'}});   // (another device's correction arrives)
  await taps['.ok'].onclick();
  assert.deepEqual([sent2.length,sheets.length],[0,2]);   // (nothing written; the sheet is shown again as things are now)
  await taps['.ok'].onclick();
  assert.deepEqual([sent2.length,sent2[0][0].set.name,sent2[0][0].set.nameLock],[1,NAME,true]);
});
test('a name with nobody for its author, written by an earlier reading, gives way to the record; the owner’s own stays',async()=>{
  const wrong='대법관_가상청 수사권한의.pdf', texts={a:{pages:[FRONT]}};
  let {m,S}=await shelf({files:[{id:'a',name:wrong,orig:'download.pdf',paper:LINE}],texts});
  await m.recordRound(); assert.equal(S.index.files[0].name,NAME);
  ({m,S}=await shelf({files:[{id:'a',name:wrong,orig:'download.pdf',nameLock:true,paper:LINE}],texts}));
  await m.recordRound(); assert.equal(S.index.files[0].name,wrong);
});

// f.title, f.authors, f.span: the whole title, the authors and the pages its record gives, beside a name that holds the main title alone
test('whichever way a paper comes in, its record\'s whole title is kept with its line — and goes with it',async()=>{
  const chosen={name:NAME,title:row.t,authors:row.a,doi:'',line:{journal:'가상법학',society:'',issue:'제17권 제1호',date:'2025'}}, bare=said('',null,'- 1 -');
  for (const [name,known,reading] of [['KCI_FI009000001.pdf'],['download (3).pdf'],['받은 파일.pdf',chosen],['받은 파일.pdf',chosen,bare]]) {
    const {put}=await shelf(reading?{reading}:{}), f=await put(name,known); assert.deepEqual([f.name,f.title,f.authors,f.span],[NAME,row.t,'',reading?'':'1-28'],name);
  }
  let {put}=await shelf({rows:[{...row,t:T}]}); assert.equal((await put('download.pdf')).title,'');   // (the name says all of it)
  ({put}=await shelf({rows:[],reading:said('색인에 없는 글의 제목을 지어 본다',['박다솜'],'색인에 없는 글의 제목을 지어 본다\n박 다 솜')})); assert.equal('title' in await put('내 자료.pdf'),false);
  // its own text refutes the line: neither is this paper's
  const page=FRONT.split('\n').slice(1).join('\n'), late='\n1) 박다솜, “뒤에 나온 글”, 『가상법학』, 2023, 3면\n2) 이나래, “또 다른 글”, 『가상법학』, 2024, 5면', old=await shelf({rows:[{...row,y:'2015',m:'3',v:'7'}],reading:said(T,row.a,page)});
  old.env.pdfkit.textIndex=async()=>({pages:[page,late]});
  const f=await old.put('download.pdf'); assert.deepEqual([f.paper,'title' in f],[undefined,false]);
});
test('the papers already there: the whole title and the pages of each are found in its own journal and year, and nothing else of it is touched',async()=>{
  const files=[{id:'a',name:NAME,paper:LINE},{id:'b',name:NAME,paper:LINE,nameLock:true,paperLock:true},{id:'c',name:NAME,paper:{...LINE,issue:'제3권 제2호'}},{id:'d',name:NAME,paper:{...LINE,journal:'다른학보',society:''}},
    {id:'e',name:'박다솜_'+T+'.pdf',paper:LINE},{id:'f',name:'김가온_다른 글의 제목.pdf',paper:LINE},{id:'g',name:'내 자료.pdf',paper:LINE},{id:'h',name:NAME,paper:LINE,...REST,span:''},{id:'i',name:NAME},{id:'j',name:NAME,paper:LINE,title:row.t},{id:'k',name:'김가온_'+T+'.pdf',paper:LINE,title:row.t}];
  const {m,sent,kciq}=await shelf({files:structuredClone(files)});
  await m.recordRound();
  assert.deepEqual(sent.map(l=>l.map(o=>[o.id,o.set])),[[['i',{paper:LINE,...REST}]],[['a',REST],['b',REST],['j',REST],['k',{...REST,authors:'김가온·이나래'}]]]);   // (i: no line yet, the record's own round gives it both; j, k: from when only the title was kept)
  const n=kciq.asked.length; await m.recordRound(); assert.equal(kciq.asked.length,n);   // (what was not found is not asked for again)
});
test('three authors or more: the name has the first, the file all of them',async()=>{
  const a=['김가온','이나래','박다솜'], {put}=await shelf({rows:[{...row,a}],reading:said('',null,'- 1 -')}), f=await put('KCI_FI009000001.pdf');
  assert.equal(f.name,'김가온 외_'+T+'.pdf');
  const old=await shelf({rows:[{...row,a}],files:[{id:'a',name:f.name,paper:LINE,title:row.t}]}); await old.m.recordRound();
  assert.deepEqual(old.sent[0][0].set,{...REST,authors:a.join('·')});
});
const many=n=>Array.from({length:n},(_,i)=>({id:'f'+i,name:NAME,paper:LINE})), titled=S=>S.index.files.filter(f=>f.title===row.t).length;
test('the whole titles come forty at a start, and never while a paper is read',async()=>{
  const {m,S,kciq}=await shelf({files:many(50)});
  S.reader={}; await m.recordRound(); assert.deepEqual([titled(S),kciq.asked.length],[0,0]);
  S.reader=null; await m.recordRound(); assert.equal(titled(S),40);
  await m.recordRound(); assert.equal(titled(S),40);
  const next=await shelf({files:S.index.files}); await next.m.recordRound(); assert.equal(titled(next.S),50);
});
test('while a paper is read the older ones wait, and one just put in does not; back on the shelf, all of it is made up for',async()=>{
  let again=null; const start=async()=>{const s=await shelf({files:[{id:'a',name:'download.pdf',text:true},{id:'b',name:NAME,text:true},{id:'c',name:NAME,text:true,paper:LINE,title:row.t}],texts:{a:{pages:[FRONT]},b:{pages:[FRONT]},c:{pages:[FRONT]}},more:{setTimeout:(f,ms)=>ms===15000?(again=f,0):timer(f,ms)}});s.S.cached.add('a').add('b');s.S.reader={};return s};
  const has=s=>s.S.index.files.slice(0,2).map(f=>[f.name,!!f.paper]), s=await start(), fresh=await start();
  fresh.kv.confirmQ={a:{at:Date.now()}};await fresh.m.libraryInfo();assert.deepEqual(has(fresh),[[NAME,true],[NAME,false]]);
  for(const round of ['recordRound','libraryInfo']){again=null;await s.m[round]();assert.ok(again,round);assert.deepEqual([s.kciq.asked.length,has(s),s.kv.verify1],[0,[['download.pdf',false],[NAME,false]],undefined],round)}
  let f=again;again=null;f();assert.ok(again);assert.equal(s.kciq.asked.length,0);   // (looked at again every 15 s, and nothing more)
  f=again;s.S.reader=null;f();assert.ok(await until(()=>s.S.index.files.every(x=>x.paper)));assert.deepEqual(has(s),[[NAME,true],[NAME,true]]);
  assert.ok(await until(()=>s.kv.verify1?.c));   // (c: its line set against what it prints)
});
test('a server that does not keep the title yet, and an index file that cannot be had: asked again the next day, the others at once',async()=>{
  const {m,S,kv,env}=await shelf({files:many(2)}), ops=env.api.ops; let n=0;
  env.api.ops=async list=>{n+=list.length;return ops(list.map(o=>({...o,set:{}})))};
  await m.recordRound(); await m.recordRound(); assert.deepEqual([n,titled(S)],[2,0]);
  env.api.ops=ops; for(const k in kv.titled1)kv.titled1[k]-=864e5; await m.recordRound(); assert.equal(titled(S),2);
  const one=await shelf({files:[{id:'x',name:NAME,paper:LINE},...many(2)]}), search=one.kciq.search; let first=true;
  one.kciq.search=async(...a)=>{if(first){first=false;throw Error('unavailable')}return search(...a)};
  await one.m.recordRound(); assert.deepEqual(one.S.index.files.map(f=>f.title),[undefined,row.t,row.t]);
  one.kciq.search=search; for(const k in one.kv.titled1)one.kv.titled1[k]-=864e5; await one.m.recordRound(); assert.equal(titled(one.S),3);
});
// the panel of the files going up, drawn: its rows as they stand at the end
const panel=()=>{const box={hidden:true,getBoundingClientRect:()=>({height:10})}, p={rows:[],box}, {document}=browserDefaults();document.documentElement.style={getPropertyValue:()=>'',setProperty(){},removeProperty(){}};box._up={top:{parentNode:box},ul:{parentNode:box}};
  p.more={$:s=>s==='.uploads'?box:null,shownName:f=>f.name,patchList:(ul,items,key,html)=>{p.rows=items.map(html)},document};return p};
test('the same paper on the shelf in another file: the panel says so and leads to it, and nothing is held back',async()=>{
  const at={id:'x',name:NAME,pages:1,paper:LINE,title:row.t};
  for (const [there,name,known,twin] of [[at,'download.pdf',null,true],[at,'KCI_FI009000001.pdf',null,true],[{...at,title:undefined},'download.pdf',null,true],[{id:'x',name:'스캔.pdf',pages:1,suggest:{name:NAME.slice(0,-4)}},'download.pdf',null,true],
    [{...at,pages:2},'download.pdf',null,false],[{...at,title:T+' - 다른 부제 -'},'download.pdf',null,false],[{...at,trashed:1},'download.pdf',null,false],[{...at,name:'김가온_'+T+'.pdf'},'download.pdf',null,false],[{...at,name:T+'.pdf'},'download.pdf',null,false]]) {
    const p=panel(), {put,S}=await shelf({files:[{...there}],more:p.more}), f=await put(name,known), say=JSON.stringify([there.name,there.pages,there.title,name]);
    assert.equal(S.index.files.length,2,say); assert.equal(f.name,NAME);
    assert.equal(/<span class="s">완료 · 같은 제목 있음<\/span>.*data-up-open="x">기존 파일 열기/.test(p.rows[0]),twin,say+p.rows[0]);
    if(!twin)assert.match(p.rows[0],new RegExp(`<span class="s">완료</span>.*data-up-open="${f.id}">열기`));
  }
  // a title read with no author says nothing; names off: what was read is compared all the same
  const X='색인에 없는 글의 제목을 지어 본다', alone={title:X,authors:null,ev:{page:{title:X},cover:{title:X},abstract:{title:X},texts:[X,X+'\n본문\n- 2 -'],printed:{}}};
  let p=panel(), s=await shelf({rows:[],reading:alone,files:[{id:'x',name:X+'.pdf',pages:1}],more:p.more});
  assert.equal((await s.put('1234567.pdf')).name,X+'.pdf'); assert.match(p.rows[0],/>완료</);
  p=panel(); s=await shelf({files:[{...at}],prefs:{autoName:false},more:p.more}); const f=await s.put('download.pdf'); assert.deepEqual([f.name,/같은 제목 있음/.test(p.rows[0])],['download.pdf',true]);
  // two copies let go together, neither of them named yet: the one done last is told
  p=panel(); s=await shelf({rows:[],reading:said(X,['박다솜'],X+'\n박 다 솜'),more:p.more});
  await s.m.upload([0,1].map(i=>new File(['%PDF-1.7 '+'x'.repeat(i)],i+'.pdf',{type:'application/pdf'}))); await until(()=>s.S.uploads.every(u=>u.status==='done'));
  assert.deepEqual([s.S.index.files.map(f=>f.suggest),p.rows.filter(r=>r.includes('같은 제목 있음')).length],[[undefined,undefined],1]);
});
test('more than thirty let go at once: the finished ones are only counted, but one that is there already in another file is still told',async()=>{
  const p=panel(), s=await shelf({reading:said('',null,'- 1 -'),files:[{id:'x',name:NAME,pages:1,paper:LINE,title:row.t}],more:p.more});
  await s.m.upload(Array.from({length:31},(_,i)=>new File(['%PDF-1.7 '+'x'.repeat(i)],i?`가상의 글 ${i}.pdf`:'KCI_FI009000001.pdf',{type:'application/pdf'}))); await until(()=>s.S.uploads.every(u=>u.status==='done'));
  assert.equal(s.S.uploads.length,31); assert.equal(p.rows.length,1); assert.match(p.rows[0],/같은 제목 있음.*data-up-open="x">/);
});
test('a PDF shared from another app waits in the inbox until it is in: one whose upload failed is taken in at the next start, one that is no PDF is not',async()=>{
  const box=new Map(), at=n=>'https://example.invalid/inbox/'+n, put=(n,text)=>box.set(at(n),new Response(text,{headers:{'content-type':'application/pdf','x-name':encodeURIComponent(n+'.pdf')}}));
  const caches={has:async()=>true,open:async()=>({keys:async()=>[...box.keys()].map(url=>({url})),match:async r=>box.get(r.url).clone(),delete:async r=>box.delete(r.url)})}, win={...browserDefaults().window,caches};
  const {m,S,env}=await shelf({rows:[],more:{window:win,caches,history:{replaceState(){}}}}), up=env.api.uploadFile, end=()=>until(()=>S.uploads.every(u=>['done','dup','error'].includes(u.status))), n=()=>S.index.files.length;
  const start=async()=>{S.uploads=[];await m.takeShared();await end();await new Promise(r=>setTimeout(r,0))};
  put('가상의 글','%PDF-1.7 shared');put('그림','no pdf');
  env.api.uploadFile=async()=>{throw Error('lost')};await start();assert.deepEqual([[...box.keys()],n(),S.uploads.map(u=>u.status)],[[at('가상의 글')],0,['error','error']]);
  await m.takeShared();assert.equal(S.uploads.length,2,'on the same page it is not taken a second time');
  env.api.uploadFile=async()=>{throw Object.assign(Error('x'),{code:'too_large'})};await start();assert.equal(box.size,0);
  put('가상의 글','%PDF-1.7 shared');env.api.uploadFile=up;await start();assert.deepEqual([box.size,n()],[0,1]);
  put('다시','%PDF-1.7 shared');await start();assert.deepEqual([box.size,n(),S.uploads[0].status],[0,1,'dup'],'there already');
});
test('one file let go twice at once goes up once, and keeps its first name; one that failed can be let go again',async()=>{
  const {m,S,env}=await shelf({rows:[]}), up=env.api.uploadFile, file=n=>new File(['%PDF-1.7 the same'],n,{type:'application/pdf'}), end=()=>until(()=>S.uploads.every(u=>['done','dup','error'].includes(u.status)));let n=0;
  env.api.uploadFile=async()=>{n++;await new Promise(r=>setTimeout(r,20))};
  await m.upload([file('논문.pdf'),file('논문 (1).pdf')]);await end();
  assert.deepEqual([n,S.uploads.map(u=>[u.status,u.msg]),S.index.files.map(f=>f.name)],[1,[['done',undefined],['dup','이미 있습니다']],['논문.pdf']]);
  S.uploads=[];S.index.files=[];env.api.uploadFile=async()=>{throw Error('lost')};await m.upload([file('논문.pdf')]);await end();
  env.api.uploadFile=up;await m.upload([file('논문.pdf')]);await end();assert.deepEqual(S.uploads.map(u=>u.status),['error','done']);
});
test('a PDF the engine could not be had for is no broken file: its row offers 다시, and 다시 puts it up',async()=>{
  const p=panel(), press=(sel,data)=>p.box.onclick({target:{closest:s=>s===sel?{dataset:data}:null}});let net=false;
  const {m,S,env}=await shelf({more:{...p.more,offline:e=>e?.code==='offline',noNet:()=>!net}}), open=env.pdfkit.openBytes, end=()=>until(()=>S.uploads.every(u=>['done','error'].includes(u.status)));
  const file=n=>new File(['%PDF-1.7 '+n],n+'.pdf',{type:'application/pdf'});
  env.pdfkit.openBytes=async()=>{throw Object.assign(new Error('pdf engine'),{code:'offline',engine:true})};
  await m.upload([file('download')]);await end();
  assert.match(p.rows[0],/인터넷 연결이 끊겼습니다<\/span><button class="btn small" data-retry="/);assert.equal(S.index.files.length,0);
  net=true;env.pdfkit.openBytes=open;press('[data-retry]',{retry:S.uploads[0].key});await end();
  assert.equal(S.uploads[0].status,'done');assert.equal(S.index.files[0].name,NAME);
  // the file itself at fault: 다시 could only fail the same way
  for(const [name,word] of [['InvalidPDFException','열 수 없는 PDF입니다'],['PasswordException','암호가 걸린 PDF는 올릴 수 없습니다']]){
    env.pdfkit.openBytes=async()=>{throw Object.assign(new Error('x'),{name})};await m.upload([file(name)]);await end();
    assert.match(p.rows.at(-1),new RegExp(word+'</span><button class="btn small ghost" data-up-drop="'));
  }
});

// a file's sending, held until it is let go: { env's uploadFile in its place, go(ok) }
const held=env=>{const h={sent:0};env.api.uploadFile=()=>{h.sent++;return new Promise((ok,no)=>{h.go=(e)=>e?no(e):ok()})};return h};
const row1=S=>S.uploads.at(-1), aPdf=(n,kb=0)=>new File(['%PDF-1.7 '+n,new Uint8Array(kb*1000)],n+'.pdf',{type:'application/pdf'});
test('a file is on its way while its names, its picture and its pages are read, and is on the shelf only when it is all there',async()=>{
  const {m,S,env,sent}=await shelf(), h=held(env), did=[];let read;
  const named=new Promise(ok=>{read=()=>ok(new Set())}); let asked=0;env.kci.names=()=>{asked++;return named}; env.pdfkit.thumbnail=async()=>{did.push('picture');return new Blob(['p'])};
  env.pdfkit.textIndex=async()=>{did.push('texts');return {pages:[FRONT]}}; env.api.putMeta=async(id,kind,b)=>{did.push(kind);if(kind==='text')did.push(b.paper)};
  await m.upload([aPdf('download')]);
  assert.ok(await until(()=>asked)); assert.deepEqual([h.sent,row1(S).status,did.includes('picture'),did.includes('texts')],[1,'up',true,false]);
  read(); assert.ok(await until(()=>did.includes('texts')));
  await new Promise(r=>setTimeout(r,20)); assert.deepEqual([sent.length,S.index.files.length,did.includes('text')],[0,0,false],'named and read, but not all there: nowhere yet');
  h.go(); assert.ok(await until(()=>row1(S).status==='done'));
  assert.deepEqual(sent.map(l=>l.map(o=>o.op)),[['addFile','updateFile'],['updateFile']]); assert.deepEqual([...brief(S.index.files[0]),S.index.files[0].thumb],[NAME,LINE,true]);
  assert.deepEqual(did.slice(-2),['text',LINE],'its texts are sent with the line it has');
});
test('the paper chosen on its sheet is put in with one word to the library: row, name, line and locks',async()=>{
  const {put,sent}=await shelf(), f=await put('받은 파일.pdf',{name:NAME,title:row.t,authors:row.a,doi:'',line:LINE});
  assert.deepEqual([sent.length,sent[0].map(o=>o.op),f.nameLock,f.paperLock],[2,['addFile','updateFile'],true,true]);
});
test('a sending that breaks off leaves nothing on the shelf, lets go of the open file, and goes up whole the second time',async()=>{
  const p=panel(), {m,S,env,sent}=await shelf({more:p.more}), h=held(env), press=u=>p.box.onclick({target:{closest:s=>s==='[data-retry]'?{dataset:{retry:u.key}}:null}});let open=0;
  env.pdfkit.openBytes=async()=>{open++;return {numPages:1,destroy(){open--}}};
  await m.upload([aPdf('download')]); assert.ok(await until(()=>h.go)); h.go(Error('lost'));
  assert.ok(await until(()=>row1(S).status==='error')); assert.deepEqual([sent.length,S.index.files.length,S.cached.size,open],[0,0,0,0]);
  h.go=null; press(row1(S)); assert.ok(await until(()=>h.go)); h.go(); assert.ok(await until(()=>row1(S).status==='done')); assert.deepEqual([h.sent,brief(S.index.files[0]),open],[2,[NAME,LINE],0]);
});
test('what is no PDF, locked, there already or too much for the shelf is never sent',async()=>{
  const {m,S,env,put}=await shelf({rows:[]}); await put('있던 글.pdf'); const h=held(env), end=()=>until(()=>['error','dup'].includes(row1(S).status));
  const there=()=>new File(['%PDF-1.7 x'],'a.pdf'), say=[];
  for(const [file,set] of [[new File(['no pdf'],'a.pdf')],[there()],[aPdf('locked'),()=>{env.pdfkit.openBytes=async()=>{throw Object.assign(Error('x'),{name:'PasswordException'})}}],[aPdf('too much for it'),()=>{S.index.files.push({id:'big',size:1e9})}]]){set?.();await m.upload([file]);assert.ok(await end());say.push(row1(S).msg)}
  assert.deepEqual([say,h.sent],[['PDF 파일이 아닙니다','이미 있습니다','암호가 걸린 PDF는 올릴 수 없습니다','자리가 없습니다'],0]);
});
test('two papers whose author line is only drawn, put in at once: the engine reading them is stopped by the last, not under the other',async()=>{
  const waits=[], did=[], pg={getViewport:()=>({width:1,height:1}),cleanup(){}}, doc={getPage:async()=>pg};
  const {nameFromBand}=await loadPart(dir,'app-ocr.js',{matchMedia:()=>({matches:false}),naming:{authorBand:()=>({}),withBand:p=>p,withFileName:r=>r,readFirstPages:()=>({name:NAME,title:T})},
    './ocr.js':{readPage:()=>new Promise(ok=>waits.push(ok)),stop:()=>did.push('stopped')}});
  const read=()=>nameFromBand(doc,{},null,{title:T},'a.pdf').then(r=>did.push(r.name)), a=read(), b=read(); await until(()=>waits.length===2);
  waits[0]({lines:[]}); await a; assert.deepEqual(did,[NAME]); waits[1]({lines:[]}); await b; assert.deepEqual(did,[NAME,'stopped',NAME]);
});
test('four small files go up at once, big ones two; the others wait their turn, in the order they were given',async()=>{
  for(const [kb,at] of [[[1,1,1,1,1],4],[[5000,5000,1],2],[[5000,1,1,1],3]]){
    const {m,S,env}=await shelf({rows:[]}), go=[];let most=0;env.api.uploadFile=()=>new Promise(ok=>{go.push(ok)});
    await m.upload(kb.map((k,i)=>aPdf('n'.repeat(i+1),k)));
    await until(()=>go.length===at); await new Promise(r=>setTimeout(r,20)); assert.deepEqual(S.uploads.map(u=>u.status),kb.map((_,i)=>i<at?'up':'wait'));
    while(!S.uploads.every(u=>u.status==='done')){most=Math.max(most,S.uploads.filter(u=>!['wait','done'].includes(u.status)).length);go.shift()?.();await new Promise(r=>setTimeout(r,2))}
    assert.ok(most<=4); assert.equal(S.index.files.length,kb.length);
  }
});

test('words and a picture that did not reach the server are sent again by themselves: soon after, once there is a line, or at the next start; for a paper given away nothing is sent',async()=>{
  const waits=[], {m,S,env,put,sent}=await shelf({more:{offline:e=>e?.code==='offline',setTimeout:(f,ms)=>ms===5000||ms===30000?(waits.push([ms,f]),0):timer(f,ms)}}), real=env.api.putMeta, lost=async()=>{throw Object.assign(Error('offline'),{code:'offline',status:0})};let got=[];
  env.pdfkit.thumbnail=async()=>new Blob(['p']); env.api.putMeta=lost;
  const f=await put('download.pdf'); assert.deepEqual([!!f.text,!!f.thumb,waits.map(w=>w[0])],[false,false,[5000]]);
  await waits.pop()[1](); assert.deepEqual([!!S.index.files[0].text,waits.map(w=>w[0])],[false,[30000]]);
  env.api.serverDown=()=>true; await waits.pop()[1](); assert.deepEqual(waits.map(w=>w[0]),[30000],'no line: later');
  env.api.serverDown=()=>false; env.api.putMeta=async(id,kind,b)=>{got.push([kind,b.paper])}; await waits.pop()[1]();
  const now=S.index.files[0]; assert.deepEqual([now.text,now.thumb,...brief(now)],[true,true,NAME,LINE]); assert.deepEqual(got,[['text',LINE],['thumb',undefined]]);
  const n=sent.length; await m.mendTexts(); assert.equal(sent.length,n);
  // what cannot be read is tried once; in the trash or waiting for its first reading (공유): not touched
  S.index.files.push({id:'bad',name:'a.pdf',thumb:true},{id:'gone',name:'b.pdf',trashed:1},{id:'new',name:'c.pdf',pending:true}); for(const i of ['bad','gone','new'])S.cached.add(i);
  let tries=0; env.pdfkit.textIndex=async()=>{tries++;throw Error('broken')}; await m.mendTexts(); await m.mendTexts(); assert.deepEqual([tries,sent.length,waits.length],[1,n,0]);
});
test('the panel goes on counting where the reading of the pages stands when the file is in',async()=>{
  const p=panel(), {m,S,env}=await shelf({more:p.more}), h=held(env); let end;
  env.pdfkit.textIndex=(d,a,on)=>{on(.6);return new Promise(ok=>{end=()=>{on(.8);ok({pages:[FRONT]})}})};
  await m.upload([aPdf('download')]); assert.ok(await until(()=>end&&h.go)); h.go();
  assert.ok(await until(()=>row1(S).status==='index')); assert.match(p.rows[0],/본문 색인 중 60%/); end(); assert.ok(await until(()=>row1(S).status==='done'));
});

test('on a phone a word stands above the upload panel, with the menus at the foot and with the net off',async()=>{
  const css=(await (await import('node:fs/promises')).readFile(new URL('app.css',dir),'utf8')).replace(/\/\*[\s\S]*?\*\//g,'');
  const H=300,at={'--safe-b':0,'--tab-h':72,'--off-h':54,'--up-room':H+18}, off='.app:has(.offline:not([hidden])) ';
  // (how far from the foot a rule puts what it names: the last one written for it)
  const foot=sel=>{const r=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m=>m[1].split(',').some(x=>x.trim()===sel)&&/\bbottom:/.test(m[2])).pop();
    return Function('return '+/\bbottom: calc(\([^;]+\))/.exec(r[2])[1].replace(/var\((--[\w-]+)(?:, 0px)?\)/g,(_,k)=>at[k]).replace(/px/g,''))()};
  for(const net of ['',off])assert.ok(foot(net+'.toast.over-up')>=foot(net+'.uploads')+H,(net?'net off: ':'')+foot(net+'.toast.over-up')+' under '+(foot(net+'.uploads')+H));
});
// a PDF whose pages say what is given (the n-th: at[n], else its own filling)
const pdfOf=(pages,at={})=>({pdfkit:{sha256id:async b=>'f'+new TextDecoder().decode(b).length,openBytes:async()=>({numPages:pages,destroy(){}}),thumbnail:async()=>null,textIndex:async()=>({pages:[]}),gzipJSON:async x=>x,gunzipJSON:async x=>x,picturePages:async()=>[],
  pageItems:async(d,n)=>({page:{items:(at[n]??(at.scan?'':'이 쪽은 시험을 위하여 지어낸 본문으로 채워져 있다.')).split('\n').map(s=>({s}))}})}});
const pressed={name:'김가온·이나래_'+T+'.pdf',title:row.t,authors:row.a,doi:'',fp:69,lp:96,issue:true,line:LINE};
test('a whole issue brought back for one of its papers is named as the issue and opens at the paper',async()=>{
  const whole={0:'가상법학\n제17권 제1호',1:'목 차\n'+T+' 김가온·이나래 69',3:'목 차\n'+T+'\n김가온·이나래',74:T+'\n- 외국의 제도를 중심으로 -\n김가온* · 이나래**\nⅠ. 서론',76:'김가온·이나래 '+T}, places=[], more=o=>({...o,savePosition:(id,p)=>places.push(p.page)});
  for (const [n,at,known,name,place] of [[143,whole,pressed,'가상법학 제17권 제1호 전체.pdf',74],[143,{...whole,74:'',52:whole[74],1:'가상법학 제17권 제1호 '+whole[1]},pressed,'가상법학 제17권 제1호 전체.pdf',52],[143,{scan:true},pressed,'가상법학 제17권 제1호 전체.pdf',68],
    [28,{0:FRONT},pressed,NAME,null],[60,{0:FRONT},{...pressed,fp:1,lp:60},NAME,null]]) {
    places.length=0;
    const {m,S}=await shelf({rows:[],reading:said('',null,''),more:more(pdfOf(n,at))});
    await m.upload([new File(['%PDF-1.7 a'],'KU_2025_17_1.pdf',{type:'application/pdf'})],'',known); await until(()=>S.uploads.every(u=>u.status==='done'));
    const f=S.index.files[0];
    assert.deepEqual([f.name,places[0]??null],[name,place]);
    assert.deepEqual([f.paper||null,S.uploads[0]?.msg||''],place?[null,'권호 전체 · 누른 논문은 69쪽부터']:[LINE,'']);
  }
  { // (its sending broken off, and 다시: named so still, and opened there)
    const p=panel(), {m,S,env}=await shelf({rows:[],reading:said('',null,''),more:{...more(pdfOf(143,whole)),...p.more}}), h=held(env); places.length=0;
    await m.upload([new File(['%PDF-1.7 a'],'KU_2025_17_1.pdf',{type:'application/pdf'})],'',pressed); assert.ok(await until(()=>h.go)); h.go(Error('lost')); assert.ok(await until(()=>row1(S).status==='error')); assert.deepEqual([S.index.files.length,places.length],[0,0]);
    h.go=null; p.box.onclick({target:{closest:s=>s==='[data-retry]'?{dataset:{retry:row1(S).key}}:null}}); assert.ok(await until(()=>h.go)); h.go(); assert.ok(await until(()=>row1(S).status==='done')); assert.deepEqual([S.index.files[0].name,places],['가상법학 제17권 제1호 전체.pdf',[74]]);
  }
  // (several files, one of them the issue; the same file put in by + is left as it was before)
  for (const pressedToo of [true,false]) {
    const {m,S,kv}=await shelf({rows:[],reading:said('',null,''),more:more(pdfOf(143,whole))}); kv.sought=[{...pressed,at:Date.now()}];
    await m.upload([new File(['%PDF-1.7 a'],'KU_2025_17_1.pdf',{type:'application/pdf'})],'',null,{pressed:pressedToo}); await until(()=>S.uploads.every(u=>u.status==='done'));
    assert.equal(S.index.files[0].name,pressedToo?'가상법학 제17권 제1호 전체.pdf':'KU_2025_17_1.pdf');
  }
});
test('files brought back together find their own papers by their text; one that is none of those pressed is said to be another',async()=>{
  const other='가상 조세제도의 개선 방안에 관한 소고', B={...pressed,name:'박다솜_'+other+'.pdf',title:other,authors:['박다솜'],issue:false,line:{...LINE,issue:'제17권 제2호'}}, A={...pressed,issue:false}, word='누른 논문과 다른 파일 같습니다';
  const back=async(text,known,sought)=>{
    const {m,S,kv}=await shelf({rows:[],reading:said('',null,''),more:pdfOf(20,{0:text})}); kv.sought=sought.map(r=>({...r,at:Date.now()}));
    await m.upload([new File(['%PDF-1.7 a'],'KBB_SCHOLAR_null.pdf',{type:'application/pdf'})],'',known,{pressed:true}); await until(()=>S.uploads.every(u=>u.status==='done'));
    return [S.index.files[0].name,S.uploads[0]?.msg||''];
  };
  assert.deepEqual(await back(other+'\n박다솜\n이 글은 지어낸 본문이다.',null,[A,B]),[B.name,'']);
  assert.deepEqual(await back(other+'\n박다솜\n이 글은 지어낸 본문이다.',A,[A,B]),[B.name,'']);    // (one file, of the paper pressed before)
  assert.deepEqual(await back('전혀 다른 글의 제목\n최바다\n이 글은 지어낸 본문이다.',A,[A,B]),['KBB_SCHOLAR_null.pdf',word]);
  assert.deepEqual(await back('전혀 다른 글의 제목\n최바다\n이 글은 지어낸 본문이다.',null,[A,B]),['KBB_SCHOLAR_null.pdf',word]);
  assert.deepEqual(await back('假想廳 搜査權限\n이 글은 지어낸 본문이다.\n'+T.replace('연구','硏究'),A,[A]),['KBB_SCHOLAR_null.pdf','']);   // (its title there, in hanja: not said)
});
