import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadShelf,loadPart} from './lib-module-harness.mjs';
import * as naming from './site/shelf/naming.js';
import * as biblio from './site/shelf/biblio.js';
import * as papers from './site/shelf/papers.js';
import * as kci from './site/shelf/kci.js';

const dir=new URL('./site/shelf/',import.meta.url);
const title='개정(안)을 통한 국가수사본부의 합리적 역할방안 정립에 관한 논의';
const row={id:'ART002985613',t:title,a:['박호현','이동원'],doi:'10.53066/mlr.2023.22.1.25'};
const joined='박호현·이동원_'+title;
const file={name:'KCI_FI002985613 (1).pdf'};
const read=(authors=null,body='박 호 현 2) 3) 이 동 원')=>({title,authors,ev:{
  page:{title,authors},texts:[title+'\n'+body],printed:{doi:row.doi}
}});
async function setup(rows=[row]) {
  const S={prefs:{}}, calls=[];
  const kciq={
    article:async id=>{calls.push(id);return rows[0]},
    search:async q=>{calls.push(q);return {rows,total:rows.length}}
  };
  const m=await loadShelf(dir,'app-paper-info.js',{naming,biblio,papers,S,LOCAL_KCI:true,kciq,
    kci:{...kci,journals:async()=>[]},research:{mine:async()=>null}});
  return {...m,S,calls,kciq};
}
test('KCI duplicate download names carry the number but no title',async()=>{
  const {confirmOf,calls}=await setup();
  assert.equal(naming.nameParts(file.name).title,'');
  assert.equal((await confirmOf(file,read())).name,joined);
  assert.deepEqual(calls,[row.id]);
});
test('unnamed publisher download needs matching printed authors and one record',async()=>{
  const f={name:'download.pdf'};
  const {confirmOf}=await setup();
  assert.equal((await confirmOf(f,read())).name,joined);
  assert.equal((await confirmOf(f,read(null,'다른 사람'))).name,null);
  assert.equal((await (await setup([row,{...row,id:'ART002985614'}])).confirmOf(f,read())).name,joined);   // (one paper numbered twice)
  assert.equal((await (await setup([row,{...row,id:'ART002985614',a:['이동원']}])).confirmOf(f,read())).name,null);
});
test('a repeated but wrong author, title or DOI must not replace a filename',async()=>{
  const r=read(row.a);
  r.ev.texts.push(title+' / 박호현 · 이동원');
  assert.equal(biblio.confirm(r,{}).name,joined);
  for(const x of [{...row,t:title+'의 반론'},{...row,a:['이동원']},{...row,doi:'10.1234/other'}]){
    const c=await (await setup([x])).confirmOf(file,r);
    assert.equal(c.name,null);
    assert.equal(c.suggest.name,null);
  }
  assert.equal((await (await setup()).confirmOf({name:'김철수_'+title+'.pdf'},r)).name,null);
});
test('failed local index, disabled naming and manual locks never force a new name',async()=>{
  const {confirmOf,kciq,calls,S,nameFree}=await setup();
  kciq.article=kciq.search=async()=>{throw Error('offline')};
  assert.equal((await confirmOf(file,read())).name,null);
  assert.equal(nameFree({...file,nameLock:true}),false);
  assert.equal(nameFree({...file,orig:'original.pdf'}),false);
  S.prefs.autoName=false;
  assert.equal(nameFree(file),false);
  assert.equal((await confirmOf({name:'download.pdf'},read())).name,null);
  assert.deepEqual(calls,[]);
});
test('only a full title and its authors identify a manually picked PDF',async()=>{
  const {titleOn,knownConflict}=await loadShelf(dir,'app-upload.js',{naming,papers},{expose:['titleOn','knownConflict']});
  const record={title,authors:row.a,doi:row.doi};
  assert.equal(knownConflict(record,read(row.a)),false);
  assert.ok(knownConflict({...record,title:title+'의 후속 연구'},read(row.a)));
  assert.ok(knownConflict({...record,doi:'10.1234/other'},read(row.a)));
  assert.ok(knownConflict(record,read(['다른저자'])));
  const pg=s=>({items:[{s}]});
  const prefix='선거관리위원회의 독립성과 정치적 중립성에 관한 비교헌법적 연구의 내용과 시사점';
  const wanted=prefix+' - 미국의 사례';
  assert.equal(titleOn([pg(prefix+' - 호주의 사례 박호현')],wanted,['박호현']),false);
  assert.equal(titleOn([pg(wanted+' 국문초록 박호현')],wanted,['박호현']),false);
  assert.equal(titleOn([pg(wanted+' 김철수')],wanted,['박호현']),false);
  assert.equal(titleOn([pg(wanted),pg('박호현')],wanted,['박호현']),false);
  assert.equal(titleOn([pg(wanted+' 박 호 현')],wanted,['박호현']),true);
});
test('bylines separated by detached footnote numbers keep both authors',async()=>{
  const {authorsOf}=await loadPart(dir,'naming.js',{...await import('./site/shelf/cite.js'),...await import('./site/shelf/hanja.js')}, {expose:['authorsOf']});
  assert.deepEqual(authorsOf('박 호 현 2) 3) 이 동 원'),row.a);
  assert.deepEqual(authorsOf('이 윤 용 신 만 중'),['이윤용','신만중']);
  assert.deepEqual(authorsOf('신 이 철 2 )'),['신이철']);
});
test('a KCI file whose page shows no title is named by its number; one record of a bare title is only offered',async()=>{
  const {confirmOf}=await setup();
  const blank={title:'',authors:null,ev:{page:{title:'',authors:null},texts:['- 103 -'],printed:{}}};
  assert.equal((await confirmOf(file,blank)).name,joined);
  const c=await confirmOf({name:title+'.pdf'},blank);
  assert.equal(c.name,null);
  assert.equal(c.suggest.name,joined);
});
test('a subtitle KCI sets close to the title, and another paper\'s DOI on the same page, are no conflict',async()=>{
  const sub={...row,t:title+'- 비교법적 검토를 중심으로 -'};
  assert.equal((await (await setup([sub])).confirmOf(file,read(row.a))).name,joined);
  const r=read(row.a); r.ev.printed.doi='10.53066/mlr.2023.22.1.1'; r.ev.texts[0]+='\nhttp://dx.doi.org/'+row.doi;
  assert.equal((await (await setup()).confirmOf(file,r)).name,joined);
});
test('a file name that is only the title with underscores gives no author against the page',async()=>{
  const {confirmOf}=await setup();
  assert.equal((await confirmOf({name:title.replace(/ /g,'_').slice(0,24)+'_.pdf'},read(row.a))).name,joined);
});
test('names on the shelf are repaired by KCI number, never one the owner gave',async()=>{
  const files=[{id:'a',name:'KCI_FI002985613.pdf'},{id:'b',name:'Civil Code_'+title+'.pdf',orig:'KCI_FI002985613.pdf'},
    {id:'c',name:'내 자료.pdf',orig:'KCI_FI002985613.pdf',nameLock:true},{id:'d',name:'박호현·이동원_'+title+'.pdf',orig:'KCI_FI002985613.pdf'},
    {id:'e',name:'다른 이름의 글.pdf',orig:'KCI_FI002985613.pdf'}];
  const S={prefs:{}}, sent=[], kv={};
  const env={naming,biblio,papers,S,LOCAL_KCI:true,syncTags:{},isDoc:()=>false,liveFiles:()=>files,renderBg(){},applyPending(){},navigator:{onLine:true},
    kciq:{article:async()=>null,ready:async()=>false},kci:{...kci,journals:async()=>[]},research:{mine:async()=>null},
    api:{ops:async o=>{sent.push(...o);return {index:{files}}}},store:{get:async(_,k)=>kv[k],put:async(_,k,v)=>{kv[k]=v}}};
  const m=await loadShelf(dir,'app-paper-info.js',env,{expose:['numberNames']});
  await m.numberNames();
  assert.deepEqual([sent.length,kv.numberNamed],[0,undefined]);   // the index not reached: asked again later
  env.kciq.article=async()=>row; env.kciq.ready=async()=>true;
  await m.numberNames();
  assert.deepEqual(sent.map(o=>[o.id,o.set.name]),[['a',joined+'.pdf'],['b',joined+'.pdf']]);
  await m.numberNames();
  assert.equal(sent.length,2);
});
test('the last line of an English title is no author',async()=>{
  const {authorsOf,findAuthors}=await loadPart(dir,'naming.js',{...await import('./site/shelf/cite.js'),...await import('./site/shelf/hanja.js')},{expose:['authorsOf','findAuthors']});
  const L=(s,i)=>({s,h:12,y:80+i*18});
  const ls=['클라우드 컴퓨팅 압수·수색의 법적 쟁점과 개선 방안','Legal Issues and Reform of Search and Seizure in','Cloud Computing','권양섭(Kwon Yang Sub)** · 홍태석(Hong Tae Seok)***'].map(L);
  assert.deepEqual([...findAuthors(ls,0,10,800,true)],['권양섭','홍태석']);
  assert.ok(authorsOf('Jane Sample'));
});
test('no underscore is shown: the title, and its author or label apart',async()=>{
  const {displayName,shownName,titleText,authorText}=await loadShelf(dir,['app-ui.js','app-paper-info.js'],{naming,biblio,papers,kci},{expose:['displayName','shownName','titleText','authorText'],swapDeclared:true});
  const at=n=>[authorText({name:n}),titleText({name:n})];
  assert.deepEqual(at('홍길동_가상 계약과 공익.pdf'),['홍길동','가상 계약과 공익']);
  assert.deepEqual(at('Jane Sample_Imagined Duties.pdf'),['Jane Sample','Imagined Duties']);
  assert.deepEqual(at('John Sample 외_An invented article.pdf'),['John Sample 외','An invented article']);
  assert.deepEqual(at('발표문_가상 법제의 쟁점.pdf'),['발표문','가상 법제의 쟁점']);
  assert.deepEqual(at('가상국과_연합의_행정부에_.pdf'),['','가상국과 연합의 행정부에']);
  assert.equal(displayName({name:'KCI_FI000000001.pdf'}),null);
  assert.equal(shownName({name:'홍길동_가상 계약과 공익.pdf'}),'홍길동, 가상 계약과 공익');
});
// The file names a real shelf held on 12-22: a shop's number, an issue's place with its authors, a KCI number the index has not
const page=(...l)=>l.join('\n')+'\nⅠ. 서 론\n'+'이 글은 시험을 위하여 지어낸 본문이다. '.repeat(20);
test('a shop number and 02+authors are no title against the page',()=>{
  assert.deepEqual(naming.nameParts('KBB_SCHOLAR_kyobo_16500000.pdf'),{authors:null,title:''});
  assert.deepEqual({...naming.nameParts('02+박호현+이동원.pdf')},{authors:['박호현','이동원'],title:''});
  assert.deepEqual(naming.nameParts('06+이동원.pdf').authors,['이동원']);
  assert.equal(naming.nameParts('가상국의+선거법+이해.pdf').title,'가상국의 선거법 이해');
});
test('the text of the first page alone tells a paper: its title, then every author',async()=>{
  const store={get:async(s)=>s==='texts'?{pages:[text]}:null,put:async()=>{}};
  let text=page('가상법학 제17권 제1호 (2025. 3.)',title.slice(0,20),title.slice(20)+'*','박 호 현**  이 동 원***');
  const S={prefs:{},info:{},cached:new Set()};
  const kciq={article:async()=>null,search:async()=>({rows:[row,{...row,id:'ART002985699',t:'선거 제도의 이해와 전망에 관하여'}],total:2})};
  const m=await loadShelf(dir,'app-paper-info.js',{naming,biblio,papers,S,LOCAL_KCI:true,kciq,kci:{...kci,journals:async()=>[]},research:{mine:async()=>null},store,texted:new Set(),infoAsked:new Set()},{expose:['rowOfText','rowName']});
  assert.equal((await m.rowOfText([text],null,'x.pdf')).id,row.id);
  assert.equal(await m.rowOfText([page(title,'박 호 현')],null,'x.pdf'),null);      // one author missing
  assert.equal(await m.rowOfText([page('다른 제목의 글','박 호 현  이 동 원')],null,'x.pdf'),null);
  const c=await m.confirmOf({id:'k',name:'KBB_SCHOLAR_kyobo_16500000.pdf'},{title:'',authors:null,ev:{page:{},texts:[text]}});
  assert.equal(c.name,joined);
});
test('a number for a name gives way to what page 1 says; a name with words does not',async()=>{
  const {confirmOf}=await setup([]);
  const r={title:'색인에 없는 산업 보안 연구의 과제',authors:['박호현'],ev:{page:{title:'색인에 없는 산업 보안 연구의 과제',authors:['박호현']},texts:['색인에 없는 산업 보안 연구의 과제\n박호현']}};
  assert.equal((await confirmOf({name:'KBB_SCHOLAR_kyobo_16500000.pdf'},r)).name,'박호현_색인에 없는 산업 보안 연구의 과제');
  assert.equal((await confirmOf({name:'내가 받은 산업 보안 자료.pdf'},r)).name,null);
});
test('a person whose name ends as a subject does is shown apart from a title in words',async()=>{
  const {titleText,authorText}=await loadShelf(dir,['app-ui.js','app-paper-info.js'],{naming,biblio,papers,kci},{expose:['titleText','authorText'],swapDeclared:true});
  assert.deepEqual([authorText({name:'김보학_가상 제도의 완성을 위한 개선 방안.pdf'}),titleText({name:'김보학_가상 제도의 완성을 위한 개선 방안.pdf'})],['김보학','가상 제도의 완성을 위한 개선 방안']);
  assert.equal(authorText({name:'민법학_총칙과 물권의 이해를 위한 강의 노트.pdf'}),'');
  assert.equal(authorText({name:'민법_총칙.pdf'}),'');
});
