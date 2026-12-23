// A paper put on the shelf takes its author, title and line from KCI's record of it: at once, or as soon as the index can be
// reached; what the owner set is left. (Papers and people here are invented.)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadShelf} from './lib-module-harness.mjs';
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
const row={id:'ART009000001',t:T+' - 외국의 제도를 중심으로 -',a:['김가온','이나래'],doi:'',journal:'가상법학',publisher:'한국가상법학회',v:'17',i:'1',y:'2025',m:'3'};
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
    toast(){},closeSheet(){},openFile(){},renderBg(){},paint(){},patchList(){},renderUploads(){},libSoon(){},applyPending(){},fgWait:async()=>{},offline:()=>false,noNet:()=>false,ocrSoon(){},rid:()=>String(Math.random()),stem:n=>String(n||'').replace(/\.pdf$/i,''),esc:s=>s,
    morePages:async()=>[],nameFromBand:async(d,p1,p2,r)=>r,getBytes:async()=>new Blob(['x']),
    store:{get:async(s,k)=>s==='kv'?kv[k]:s==='texts'?texts[k]:null,put:async(s,k,v)=>{if(s==='kv')kv[k]=structuredClone(v);if(s==='texts')texts[k]=v},del:async()=>{}},
    pdfkit:{sha256id:async b=>'f'+new TextDecoder().decode(b).length,openBytes:async()=>({numPages:1,destroy(){}}),pageItems:async()=>({page:{items:[]}}),thumbnail:async()=>null,textIndex:async()=>({pages:[FRONT]}),gzipJSON:async x=>x,gunzipJSON:async x=>x,picturePages:async()=>[]},
    api:{ops,uploadFile:async()=>{},putMeta:async()=>{},getMeta:async id=>{if(!texts[id])throw Error('no text');return texts[id]},nlib:async()=>{throw Error('asked a library')}}};
  env.papers={...papers,ask:async()=>{env.asked=(env.asked||0)+1;return null},crossrefDoi:async()=>null};
  Object.assign(env,more);
  const m=await loadShelf(dir,['app-upload.js','app-paper-info.js','kci-match.js'],env,{expose:['upload','libraryInfo','recordRound','checkSheet','offerOf'],importsFor:{'app-paper-info.js':{syncOn:true}}});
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
  for (const id of ['a','b','d','e','f','g']) assert.deepEqual([...brief(at(id)),at(id).suggest],[NAME,LINE,undefined],id);
  assert.deepEqual(brief(at('c')),['내 자료.pdf',{journal:'내가 적은 곳',society:'',issue:'',date:'2020'}]);
  assert.equal(at('h').name,'발표문_'+T+'.pdf');
  assert.deepEqual(sent.flat().map(o=>o.id).sort(),['a','b','d','e','g']);
  const n=kciq.asked.length; await m.recordRound();
  assert.deepEqual([sent.length,kciq.asked.length],[1,n]);   // (not asked again for a month)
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
