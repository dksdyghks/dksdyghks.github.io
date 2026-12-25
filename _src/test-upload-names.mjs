import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadShelf,loadPart} from './lib-module-harness.mjs';
test('a file chooser names PDF and 한글 files, but on an iPad, which would grey out every 한글 file, offers all',async()=>{
  // (Apple's browser has gesture events, and a Mac has no touch: by that, not by the name — an iPad calls itself a Macintosh)
  const kinds=async(maxTouchPoints,apple)=>(await loadShelf(new URL('site/shelf',import.meta.url),['app-upload.js','app-settings.js'],{navigator:{userAgent:'',maxTouchPoints},...(apple?{GestureEvent:class{}}:{})})).fileKinds();
  for(const [touch,apple] of [[0,false],[5,false],[0,true]]) assert.deepEqual((await kinds(touch,apple)).split(','),['application/pdf','.pdf','.hwp','.hwpx']);
  assert.equal(await kinds(5,true),'*/*');
});
import {indexWith} from './lib-kci-index.mjs';
import * as naming from './site/shelf/naming.js';
import * as biblio from './site/shelf/biblio.js';
import * as papers from './site/shelf/papers.js';
import * as kci from './site/shelf/kci.js';
import {printedCitation} from './site/shelf/cite.js';

const dir=new URL('./site/shelf/',import.meta.url);
const title='개정(안)을 통한 국가수사본부의 합리적 역할방안 정립에 관한 논의';
const row={id:'ART002985613',t:title,a:['박호현','이동원'],doi:'10.53066/mlr.2023.22.1.25'};
const joined='박호현·이동원_'+title;
const file={name:'KCI_FI002985613 (1).pdf'};
const read=(authors=null,body='박 호 현 2) 3) 이 동 원')=>({title,authors,ev:{
  page:{title,authors},texts:[title+'\n'+body],printed:{doi:row.doi}
}});
async function setup(rows=[row]) {
  const S={prefs:{},info:{}}, kciq=indexWith(rows);
  const m=await loadShelf(dir,['app-paper-info.js','kci-match.js'],{naming,biblio,papers,printedCitation,S,LOCAL_KCI:true,kciq,
    kci:{...kci,journals:async()=>[]},research:{mine:async()=>null}});
  return {...m,S,calls:kciq.asked,kciq};
}
test('KCI duplicate download names carry the number but no title',async()=>{
  const {confirmOf,calls}=await setup();
  assert.equal(naming.nameParts(file.name).title,'');
  assert.equal((await confirmOf(file,read())).name,joined);
  assert.deepEqual(calls,[row.id]);
});
test('unnamed publisher download needs matching printed authors and one record',async()=>{
  const f={name:'download.pdf'}, noDoi=(authors,body)=>{const r=read(authors,body);r.ev.printed={};return r};
  assert.equal((await (await setup()).confirmOf(f,read())).name,joined);
  assert.equal((await (await setup()).confirmOf(f,noDoi())).name,joined);
  assert.equal((await (await setup()).confirmOf(f,noDoi(null,'박 다 솜'))).name,null);
  assert.equal((await (await setup([row,{...row,id:'ART002985614'}])).confirmOf(f,noDoi())).name,joined);   // (one paper numbered twice)
  assert.equal((await (await setup([row,{...row,id:'ART002985614',a:['이동원']}])).confirmOf(f,noDoi())).name,null);
});
test('KCI\'s number holds against a page misread; only another paper\'s title and authors there undo it',async()=>{
  const r=read(row.a);
  r.ev.texts[0]+='\n'+'이 글은 시험을 위하여 지어낸 본문이다. '.repeat(8);
  r.ev.texts.push(title+' / 박호현 · 이동원');
  assert.equal(biblio.confirm(r,{}).name,joined);
  // one author less, another DOI, a longer title in the record: the page bears the paper out all the same
  assert.equal((await (await setup([{...row,a:['이동원']}])).confirmOf(file,r)).name,'이동원_'+title);
  assert.equal((await (await setup([{...row,doi:'10.1234/other'}])).confirmOf(file,r)).name,joined);
  // neither the title nor an author of that number's record: nothing is written, nothing offered
  const c=await (await setup([{...row,t:'가상 조세제도의 개선 방안',a:['박다솜']}])).confirmOf(file,r);
  assert.deepEqual([c.name,c.suggest.name],[null,null]);
  // a file named for someone else, its page and its record of one mind
  assert.equal((await (await setup()).confirmOf({name:'김철수_'+title+'.pdf'},r)).name,joined);
  assert.equal((await (await setup([])).confirmOf({name:'김철수_'+title+'.pdf'},r)).name,null);
});
test('failed local index, disabled naming and manual locks never force a new name',async()=>{
  const {confirmOf,kciq,S,nameFree}=await setup();
  kciq.off();
  assert.equal((await confirmOf(file,read())).name,null);
  assert.equal(nameFree({...file,nameLock:true}),false);
  assert.equal(nameFree({...file,orig:'original.pdf'}),false);
  const on=await setup();
  on.S.prefs.autoName=false;
  assert.equal(on.nameFree(file),false);
  assert.equal((await on.confirmOf({name:'download.pdf'},read())).name,null);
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
test('a KCI file whose page shows no title is named by its number; one record of a short bare title is only offered',async()=>{
  const {confirmOf}=await setup([row,{...row,id:'ART002985615',t:'가상 계약의 이행 문제',doi:''}]);
  const blank={title:'',authors:null,ev:{page:{title:'',authors:null},texts:['- 103 -'],printed:{}}};
  assert.equal((await confirmOf(file,blank)).name,joined);
  assert.equal((await confirmOf({name:title+'.pdf'},blank)).name,joined);
  const c=await confirmOf({name:'가상 계약의 이행 문제.pdf'},blank);
  assert.equal(c.name,null);
  assert.equal(c.suggest.name,'박호현·이동원_가상 계약의 이행 문제');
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
  const text=page('가상법학 제17권 제1호 (2025. 3.)',title.slice(0,20),title.slice(20)+'*','박 호 현**  이 동 원***');
  const {confirmOf}=await setup([{...row,doi:''},{...row,id:'ART002985699',t:'선거 제도의 이해와 전망에 관하여'}]);
  const c=await confirmOf({name:'KBB_SCHOLAR_kyobo_16500000.pdf'},{title:title.slice(0,20),authors:null,ev:{page:{title:title.slice(0,20)},texts:[text]}});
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
  // a name from abroad, as Korean writes it; an institution's or a subject's words are none
  const at=n=>[authorText({name:n}),titleText({name:n})];
  assert.deepEqual(at('토마스 가온하르트 외_가벌성의 근거.pdf'),['토마스 가온하르트 외','가벌성의 근거']);
  assert.deepEqual(at('토마스 가온하르트·이나래_가벌성의 근거.pdf'),['토마스 가온하르트·이나래','가벌성의 근거']);
  assert.deepEqual(at('안나-베티나 가온_가상 제도의 새로운 이해와 전망.pdf'),['안나-베티나 가온','가상 제도의 새로운 이해와 전망']);
  for(const n of ['가상 세계_총칙.pdf','행정 소송_가상 제도의 새로운 이해와 전망.pdf','가상대학교 법학연구소_가상 제도의 새로운 이해와 전망.pdf'])assert.equal(authorText({name:n}),'',n);
  assert.deepEqual(naming.nameParts('토마스 가온하르트 외_가벌성의 근거.pdf').title,'가벌성의 근거');
  assert.equal(naming.nameParts('프리드리히 가온하르트_총칙.pdf').authors,null);   // (one alone may be a subject)
});
test('authors from abroad beside a Korean one, in either script, stand apart from the title',async()=>{
  const {titleText,authorText}=await loadShelf(dir,['app-ui.js','app-paper-info.js'],{naming,biblio,papers,kci},{expose:['titleText','authorText'],swapDeclared:true});
  const at=n=>[authorText({name:n}),titleText({name:n})];
  assert.deepEqual(at('홍길동·Dietrich Beispiel_가벌성의 근거.pdf'),['홍길동·Dietrich Beispiel','가벌성의 근거']);
  assert.deepEqual(at('어트가온 수흐가온타르·바자르가온 자르갈가온이항_가상국 제도의 이해.pdf'),['어트가온 수흐가온타르·바자르가온 자르갈가온이항','가상국 제도의 이해']);
  for(const n of ['민법·Civil Code_총칙.pdf','2024·AI_정리.pdf'])assert.equal(authorText({name:n}),'',n);
});
// a page: each line with its size and place, as pdf.js gives them
const sheetOf=(...L)=>({W:595,H:842,items:L.flatMap(([s,h,y])=>({s,x:80,y,w:s.length*h*0.9,h}))});
const BODY=Array.from({length:14},(_,i)=>['이 글은 시험을 위하여 지어낸 본문이며 아무 뜻이 없는 문장이 이어진다',10,420+i*16]);
test('a line that something must follow, told from the nouns that only sound so',()=>{
  for(const s of ['취소를 구하는 자가 만족을 얻는','가상 재산 평가의','헌법상의','가상 규정의*','제도 개선을 위한','가상 판결과','필요성과','법적','현실적','합리적인','국회와','위원회의','가상 조합의','중요한','가상법 및'])assert.ok(naming.runsOn(s),s);
  for(const s of ['묵시적 합의','가상국의 법치주의','미필적 고의','이혼협의','국무회의','계약의 효과','수사 결과','기관의 역할','전속관할','기본권의 제한','심판 권한','입법 목적','이중국적','과징금 부과','가상 마을','피상속인','변화',''])assert.ok(!naming.runsOn(s),s);
});
test('a title\'s last word alone on its line is the title\'s, not its author',()=>{
  const read=(...L)=>naming.readFirstPages(sheetOf(...L,...BODY),null);
  let r=read(['가상 계약이 취소되고 배당금의 양도가 이루어진 경우',16,120],['취소를 구하는 자가 만족을 얻는',16,144],['방법',16,168],['김 가 온*',11,215],['목 차',11,300]);
  assert.deepEqual([r.title,r.authors&&[...r.authors]],['가상 계약이 취소되고 배당금의 양도가 이루어진 경우 취소를 구하는 자가 만족을 얻는 방법',['김가온']]);
  r=read(['가상 재산의 평가에 관한 법리의',16,144],['변화',16,168],['이 나 래**',11,215],['목 차',11,300]);
  assert.deepEqual([r.title,[...r.authors]],['가상 재산의 평가에 관한 법리의 변화',['이나래']]);
  // (a name in the title's own size, with no other under it, is still the author)
  r=read(['가상 재산의 평가에 관한 법리',16,144],['김가온',16,172],['목 차',11,300]);
  assert.deepEqual([r.title,[...r.authors]],['가상 재산의 평가에 관한 법리',['김가온']]);
});
test('hanja is read with the initial sound at the start of a word within a longer one too, and nowhere else',()=>{
  const read=(s)=>s.split(' ').map(naming.hangulize).join(' ');
  assert.equal(read('憲法理論 委任立法 違憲立法審査 政治理念 法律留保 行政類型 法律類推 公務員年金 國際聯合 不當利得 公序良俗 헌법理論 理論 法學論叢'),
    '헌법이론 위임입법 위헌입법심사 정치이념 법률유보 행정유형 법률유추 공무원연금 국제연합 부당이득 공서양속 헌법이론 이론 법학논총');
  assert.equal(read('獨立法人 國立法人 處理事務 代理論 成立證明 權利得喪 合理性 法律關係 權利 事例硏究 比率 規律 分裂 百分率'),
    '독립법인 국립법인 처리사무 대리론 성립증명 권리득상 합리성 법률관계 권리 사례연구 비율 규율 분열 백분율');
});
test('a title printed in hanja does not take the place of the same one in Hangul in the file\'s name',()=>{
  const read=(title,page)=>({title,authors:['이검토'],name:'이검토_'+title,ev:{texts:[page]}});
  const named=(title,page,file)=>naming.withFileName(read(title,page),file).name;
  // (難民立國論: a word the list of readings does not know)
  assert.equal(named('난민립국론과 립헌주의','難民立國論과 立憲主義\n李檢討','이검토_난민입국론과 입헌주의.pdf'),'이검토_난민입국론과 입헌주의');
  assert.equal(named('난민립국론과 립헌주의','難民立國論과 立憲主義\n李檢討','다른 이름.pdf'),'이검토_난민립국론과 립헌주의');
  assert.equal(named('기준률의 한계','기준률의 한계\n이검토','이검토_기준율의 한계.pdf'),'이검토_기준률의 한계');   // (printed in Hangul: the page's own)
});
