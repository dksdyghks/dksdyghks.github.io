// Which paper of KCI's index a PDF is, and what its record says of it (kci-match.js). Every paper and person here is invented.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPart} from './lib-module-harness.mjs';
import {indexWith} from './lib-kci-index.mjs';
import * as naming from './site/shelf/naming.js';
import * as biblio from './site/shelf/biblio.js';
import * as papers from './site/shelf/papers.js';
import * as kci from './site/shelf/kci.js';
import {printedCitation} from './site/shelf/cite.js';

const dir=new URL('./site/shelf/',import.meta.url);
const T='가상청 수사권한의 합리적 배분에 관한 연구', B={journal:'가상법학',publisher:'한국가상법학회',v:'17',i:'1',y:'2025',m:'3'};
const row={id:'ART009000001',t:T+' - 외국의 제도를 중심으로 -',a:['김가온','이나래'],doi:'10.12345/gb.2025.17.1.1',fp:'1',lp:'28',...B};
const load=(rows,asked)=>{const kciq=indexWith(rows,asked);return loadPart(dir,'kci-match.js',{naming,biblio,papers,printedCitation,kci:{...kci,names:async()=>new Set()},kciq}).then(m=>Object.assign(Object.create(null),{m,kciq,tell:m.tell}))};
const BODY='\n목 차\nⅠ. 서 론\n'+'이 글은 시험을 위하여 지어낸 본문이다. '.repeat(20);
const page=(...l)=>l.join('\n')+BODY;
const read=(title,authors,texts,doi='')=>({title,authors,ev:{page:{title,authors},texts:[].concat(texts),printed:{doi}}});
// (deep: every line of the page asked about, as for a paper of the shelf that has no author in its name) → its number, or null
const told=async(rows,pages)=>{const {tell}=await load(rows);const r=await tell({pages:[].concat(pages),fileName:'download.pdf',deep:true});return r&&r.row?r.row.id:null};

test('KCI\'s number in the file\'s name tells the paper, whatever the page was misread as',async()=>{
  const {tell}=await load([row]), file='KCI_FI009000001 (1).pdf', text=page('가상법학 제17권 제1호 (2025. 3.) 1-28면','가상청 수사권한의* 합리적 배분에','관한 연구','－외국의 제도를 중심으로－','대법관 김 가 온**','이 나 래***');
  for (const r of [read('가상청 수사권한의',['대법관'],text),read(T,['김가온','박다솜','이나래'],text),read(T,row.a,text,'10.12345/GB.2025..17.1.1'),read('',null,'- 1 -')])
    assert.deepEqual([(await tell({fileName:file,read:r})).row.id,(await tell({fileName:file,read:r})).by],[row.id,'number']);
  // neither its title nor any of its authors on the page, and another's there: not that paper
  const other=page('가상 조세제도의 개선 방안','박 다 솜*');
  assert.deepEqual(await tell({fileName:file,read:read('가상 조세제도의 개선 방안',['박다솜'],other)}),{conflict:true});
});
test('the DOI a page prints, or its title with every author beside it, tells the paper',async()=>{
  const plain=page('가상법학 제17권 제1호','가상청 수사권한의','합리적 배분에 관한 연구*','- 외국의 제도를 중심으로 -','김 가 온** · 이 나 래***');
  assert.equal(await told([row],plain),row.id);
  assert.equal(await told([row],page('가상법학',T,'김 가 온')),null);                    // one author missing, no word of the other
  assert.equal(await told([row],page(T,'박 다 솜')),null);
  const {tell}=await load([row]);
  assert.equal((await tell({fileName:'a.pdf',read:read('',null,page('https://doi.org/'+row.doi,T),row.doi)})).by,'doi');
  assert.equal(await tell({fileName:'a.pdf',read:read('다른 글의 제목',['박다솜'],page('다른 글의 제목','박 다 솜',row.doi),row.doi)}),null);   // (a DOI it only cites)
});
test('hanja, names set apart, names in other scripts and a footnote\'s star are no difference',async()=>{
  const r2={...row,id:'ART009000002',t:'가상행정의 법적 통제에 관한 고찰',a:['김대인'],doi:''}, r3={...row,id:'ART009000003',t:'가상 플랫폼 규제의 비교법적 검토',a:['Jane Sample','박다솜'],doi:''};
  assert.equal(await told([r2],page('假想行政의 法的 統制에 관한 考察','金 大 仁*')),r2.id);
  assert.equal(await told([r3],page('가상 플랫폼 규제의* 비교법적 검토','JANE  SAMPLE1) · 박 다 솜2)')),r3.id);
  assert.equal(await told([{...r2,a:['김 대 인']}],page('가상행정의 법적 통제에 관한 고찰','김 대 인')),r2.id);
});
test('one of a series is not the other: Ⅰ and Ⅱ, the years, 상 and 하',async()=>{
  const s=(n,t)=>({...row,id:'ART00900001'+n,t,a:['김가온'],doi:''});
  const one=s(1,'가상 판례의 동향과 과제(Ⅰ)'), two=s(2,'가상 판례의 동향과 과제(Ⅱ)');
  assert.equal(await told([one,two],page('가상 판례의 동향과 과제(II)','김 가 온')),two.id);
  assert.equal(await told([one],page('가상 판례의 동향과 과제(II)','김 가 온')),null);
  const y=s(3,'2023년 가상법 판례의 회고');
  assert.equal(await told([y],page('2023년 가상법 판례의 회고','김 가 온')),y.id);
  assert.equal(await told([y],page('2024년 가상법 판례의 회고','김 가 온')),null);
  assert.equal(await told([s(4,'가상 제도의 이해와 전망(하)')],page('가상 제도의 이해와 전망(상)','김 가 온')),null);
  // (the heading of the text is no number of the title)
  assert.equal(await told([s(5,'가상 수사절차의 이해와 전망')],'가상 수사절차의 이해와 전망\n김 가 온\nⅠ. 서론\n'+BODY),'ART009000015');
  assert.equal(await told([s(5,'가상 수사절차의 이해와 전망')],'김 가 온\n가상 수사절차의 이해와 전망\nⅠ. 서론\n'+BODY),'ART009000015');
});
test('a page that cites, discusses or extends a title is not that paper',async()=>{
  const r={...row,t:'가상 재산권 보장의 한계와 과제',a:['김가온'],doi:''}, no=(...l)=>told([r],page(...l)).then(x=>assert.equal(x,null,l.join(' / ')));
  await no('가상 재산권 보장의 한계와 과제에 대한 토론','김 가 온');
  await no('가상 재산권 보장의 한계와 과제의 재검토','김 가 온');
  await no('외국에서의','가상 재산권 보장의 한계와 과제','김 가 온');
  await no('가상 제도의 새로운 이해','박 다 솜','1) 김가온, “가상 재산권 보장의 한계와 과제”, 가상법학 제3권, 12면');
  await no('토 론 문','가상 재산권 보장의 한계와 과제','김 가 온');
  await no('가상 재산권 보장의 한계와 과제','- 독일 연방의 판례와 비교하여 -','박 다 솜');
  assert.equal(await told([r],page('가상 재산권 보장의 한계와 과제','김 가 온')),r.id);
  // a subtitle that is another paper's of the same author
  const sub={...r,t:'가상 재산권 보장의 한계와 과제 - 독일 연방헌법을 소재로 -'};
  assert.equal(await told([sub],page('가상 재산권 보장의 한계와 과제','- 일본 하급심의 동향 분석 -','김 가 온')),null);
  assert.equal(await told([sub],page('가상 재산권 보장의 한계와 과제','- 독일 연방헌법을 소재로 -','김 가 온')),sub.id);
});
test('a paper registered twice: the record of the issue it prints; else its name alone, and no line',async()=>{
  const again={...row,id:'ART009000009',journal:'가상행정논총',publisher:'가상행정학회',v:'4',i:'2',doi:''}, one={...row,doi:''};
  const {tell,m}=await load([one,again]), p=(head)=>[page(head,T,'- 외국의 제도를 중심으로 -','김 가 온 · 이 나 래')];
  const a=await tell({fileName:'a.pdf',pages:p('가상행정논총 제4권 제2호')});
  assert.deepEqual([a.row.id,!!a.unsure],[again.id,false]);
  const b=await tell({fileName:'a.pdf',pages:p('')}), rec=await m.recordOf(b,{pages:p('')});
  assert.deepEqual([b.unsure,rec.name,rec.line],[true,'김가온·이나래_'+T,null]);
});
test('by its title alone: written for a long one with nothing against it, offered for a short one',async()=>{
  const short={...row,t:'가상 계약의 이행 문제',doi:''}, {tell}=await load([row,short]);
  assert.equal((await tell({fileName:T+'.pdf',pages:['- 103 -']})).by,'title');
  assert.equal((await tell({fileName:'가상 계약의 이행 문제.pdf',pages:['- 103 -']})).offer.id,short.id);
  assert.equal(await tell({fileName:'박다솜_'+T+'.pdf',pages:['- 103 -']}),null);          // (the file names someone else)
  assert.equal(await tell({fileName:'발표문_'+T+'.pdf',pages:['- 103 -']}),null);
  assert.equal(await tell({fileName:'a.pdf',name:'발표문_'+T+'.pdf',pages:[page(T,'김 가 온 · 이 나 래')]}),null);   // (called a talk since)
  assert.equal((await tell({fileName:'김가온·이나래_'+T+'.pdf',pages:['- 103 -']})).by,'title');
});
test('its main title and its authors as a file\'s name takes them',async()=>{
  const {m}=await load([]);
  assert.equal(m.rowMain('가상제도의 개선 방안- 판례를 중심으로'),'가상제도의 개선 방안');
  assert.equal(m.rowMain('직장-가정갈등이 가상 근로에 미치는 영향: 사례를 중심으로'),'직장-가정갈등이 가상 근로에 미치는 영향');
  for (const [t,main=t] of [['인공지능(Artificial Intelligence:AI)시스템의 가상 규율'],['[ISO 12345:2018 번역] 가상 소비자 후기: 원칙과 요건','[ISO 12345:2018 번역] 가상 소비자 후기'],['「가상절차의 법제화 - 비교와 과제 -」에 대하여'],['『가상 헌법의 탄생: 한국 헌정사』'],['가상조직(organisation : DAO)의 수용 방안 - 비교 -','가상조직(organisation : DAO)의 수용 방안'],['「가상정비법｣상 인가의 성질 - 조합의 경우 -','「가상정비법｣상 인가의 성질']]) assert.equal(m.rowMain(t),main);
  assert.deepEqual(m.authorsOf({a:['정 선 균']}),['정선균']);
  assert.deepEqual(m.authorsOf({a:['김가온, 이나래']}),['김가온','이나래']);
  assert.equal(m.authorsOf({a:['？가？']}),null);
  assert.equal(m.nameOf(['김가온','이나래','박다솜'],'가상: 제도/연구'),'김가온 외_가상 제도 연구');
  assert.equal(m.numberOf('KCI_FI009000001 (2).pdf'),'ART009000001');
  assert.equal(m.numberOf('ART009000001.pdf'),'ART009000001');
  assert.equal(m.numberOf('download.pdf'),'');
});
test('the line is the record\'s, its month learnt from the page or from the other papers of the issue',async()=>{
  const mate={...row,id:'ART009000020',t:'다른 글',m:'3'}, bare={...row,m:''};
  let {m}=await load([bare,mate]);
  assert.deepEqual(await m.lineOf(bare),{journal:'가상법학',society:'한국가상법학회',issue:'제17권 제1호',date:'2025-03'});
  ({m}=await load([bare]));
  assert.equal((await m.lineOf(bare)).date,'2025');
  assert.equal((await m.lineOf(bare,null,['가상법학 제17권 제1호 (2025. 4)'])).date,'2025-04');
  // the paper's own printing of the same numbers is kept, another's is not
  assert.equal((await m.lineOf(row,{issue:'제17집 제1호 (통권 제41호)'})).issue,'제17집 제1호 (통권 제41호)');
  assert.equal((await m.lineOf(row,{issue:'제16집 제1호'})).issue,'제17권 제1호');
  // an institute that names no one is no society — unless the journal's university is known
  assert.equal((await m.lineOf({...row,publisher:'법학연구소'})).society,'');
  assert.equal((await m.lineOf({...row,journal:'동아법학',publisher:'법학연구소'})).society,'동아대학교 법학연구소');
  // (the society of the record itself, where a journal has changed hands; the one known where the record names none)
  assert.equal((await m.lineOf({...row,journal:'비교사법',publisher:'한국사법학회'})).society,'한국사법학회');
  assert.equal((await m.lineOf({...row,journal:'법조',publisher:'사단법인 법조협회'})).society,'법조협회');
  assert.equal((await m.lineOf({...row,journal:'행정법연구',publisher:''})).society,'행정법이론실무학회');
  assert.deepEqual(await Promise.all(['1966','1967'].map(async y=>(await m.lineOf({...row,journal:'서울대학교 법학',publisher:'법학연구소',y,m:''})).society)),['','서울대학교 법학연구소']);   // (volumes older than the institute's name)
  assert.equal(await m.lineOf({...row,y:''}),null);
});
test('a name is corrected only where the record knows better',async()=>{
  const {m}=await load([row]), rec=await m.recordOf({row,by:'text'}), want='김가온·이나래_'+T;
  assert.equal(rec.name,want);
  const now=(n,free=false)=>m.betterName(n+'.pdf',rec,free);
  assert.equal(now('KCI_FI009000001'),want);
  assert.equal(now('Civil Code_'+T),want);                  // (a phrase of the English title)
  assert.equal(now('박다솜_'+T),want);                       // (this very title given to someone else)
  assert.equal(now('김가온_가상청 수사권한의 합리적'),want);     // (broken off)
  assert.equal(now(want),''); assert.equal(now('김가온_'+T),'');
  assert.equal(now('내 연구 자료'),''); assert.equal(now('발표문_'+T),'');
  assert.equal(now('내 연구 자료',true),want);
});
test('words of the owner\'s own in a name are kept; a file\'s or a database\'s are none',async()=>{
  const {m}=await load([row]), rec=await m.recordOf({row,by:'text'});
  for(const n of ['김가온_'+T+'(수업용 발췌)','김가온·이나래_수사권 배분 요약본'])assert.deepEqual([m.ownWords(n+'.pdf',rec),m.betterName(n+'.pdf',rec,true)],[true,''],n);
  for(const n of ['김가온_'+T+' 최종본(1)','김가온_'+T,'가상법학 제17권 제1호 '+T,'김가온_가상청 수사권한의 합리적','download'])assert.equal(m.ownWords(n+'.pdf',rec),false,n);
  assert.ok(m.namedAs('김가온·이나래_'+T+'.pdf',rec)&&m.namedAs('김가온_'+T+'.pdf',rec));
  assert.ok(!m.namedAs('박다솜_'+T+'.pdf',rec)&&!m.namedAs('김가온_다른 글.pdf',rec)&&!m.namedAs(T+'.pdf',rec));
});
test('a line is filled from the same issue\'s record, replaced by it only when it is another\'s',async()=>{
  const {m}=await load([]), rec={journal:'가상법학',society:'한국가상법학회',issue:'제17권 제1호',date:'2025-03'}, b=m.betterLine;
  assert.deepEqual(b(null,rec),rec);
  assert.deepEqual(b({journal:'가상법학',society:'',issue:'제17권 제1호 (통권 제41호)',date:'2025'},rec),{...rec,issue:'제17권 제1호 (통권 제41호)'});
  assert.equal(b({...rec,date:'2025-03-31'},rec),null);
  assert.deepEqual(b({journal:'다른법학',society:'',issue:'제3권 제1호',date:'2011'},rec),rec);
  assert.equal(b({journal:'다른법학',society:'',issue:'제3권 제1호',date:'2011'},rec,true),null);   // (told by its title alone)
  assert.deepEqual(b({journal:'가상법학',society:'법학연구소',issue:'제17권 제1호',date:'2025-03'},rec),rec);
  assert.equal(b(rec,null),null);
});
test('an index out of reach tells nothing, and says so by failing',async()=>{
  const {tell,kciq}=await load([row]); kciq.off();
  await assert.rejects(tell({fileName:'KCI_FI009000001.pdf',pages:['']}));
});
test('a title printed with its letters apart is asked for as words, and one author in the year printed is a way too',async()=>{
  const apart=t=>[...t.replace(/\s/g,'')].join(' '), {m,kciq}=await load([row]);
  let w=await m.tell({fileName:'download.pdf',pages:[['가상법학 제17권 제1호 (2025. 3.)',apart(T),'김 가 온* · 이 나 래**','목 차'].join('\n')+'\n'+'이 글은 시험을 위하여 지어낸 본문이다. '.repeat(20)],deep:true});
  assert.equal(w&&w.row&&w.row.id,row.id);
  assert.ok(kciq.asked.some(q=>/가상청수사권한의합리적배분에관한연구/.test(JSON.stringify(q))),JSON.stringify(kciq.asked));
  // (its numbers apart as well — and another year's of the series is still another)
  const yearly=y=>({...row,id:'ART00900'+y,t:`가상국 ${y}년 제3자 보호법의 개정 동향`,y:String(y+1)}), two=await load([yearly(2021),yearly(2022)]);
  w=await two.m.tell({fileName:'download.pdf',pages:[[apart(yearly(2022).t),'김 가 온* · 이 나 래**','목 차'].join('\n')+'\n'+'이 글은 시험을 위하여 지어낸 본문이다. '.repeat(20)],deep:true});
  assert.equal(w&&w.row&&w.row.id,'ART009002022');
});
test('a number in brackets after the whole of a title is another part of it, whatever sign stands between',async()=>{
  for (const [t,after] of [['가상청 수사권한의 배분에 관한 소고 － 새 논의와 관련하여 －','(Ⅱ)*'],['가상청의 수사는 재판에 준하는 처분인가?','(2)'],['가상청 수사권한의 배분 연구- 외국 제도를 중심으로 -',' (하)']]) {
    const one={...row,id:'ART009000077',t}, {m}=await load([one]), page=x=>['가상법학 제17권 제1호 (2025. 3.)',x,'김 가 온 · 이 나 래','목 차'].join('\n')+'\n'+'이 글은 시험을 위하여 지어낸 본문이다. '.repeat(20);
    let w=await m.tell({fileName:'download.pdf',pages:[page(t+after)],deep:true}); assert.equal(w&&w.row||null,null,t+after);
    w=await m.tell({fileName:'download.pdf',pages:[page(t)],deep:true}); assert.equal(w&&w.row&&w.row.id,one.id,t);
  }
});
test('the whole title for a citation: as the search writes it, none where the name says all of it',async()=>{
  const {m}=await load([row]), of=(t,name=m.nameOf(row.a,m.rowMain(t))+'.pdf')=>m.restOf({...row,t},name).title;
  assert.equal(of(row.t),row.t);
  assert.equal(of(T),''); assert.equal(of(T+'*'),'');
  assert.equal(of('“가상 유대이론”의 재검토 ― 가상청 2020년 결정을 중심으로 ―*'),'“가상 유대이론”의 재검토 ― 가상청 2020년 결정을 중심으로 ―');
  assert.equal(of('가상 “유대이론”의 재검토'),'');   // (a name can hold “ ”, not " ")
  assert.equal(of('가상 "유대이론"의 재검토'),'가상 "유대이론"의 재검토');
  assert.equal(of(T+' - '+'가'.repeat(300)+' -'),'');   // (more than a title)
});
test('what a record adds to a file for its citation: the authors its name leaves out, the pages it is printed on, and no guess',async()=>{
  const {m}=await load([row]), of=(r,name=m.nameOf(m.authorsOf(r)||[],m.rowMain(r.t)))=>{const x=m.restOf({...row,...r},name+'.pdf');return [x.authors,x.span]};
  assert.deepEqual(of({t:T,a:row.a,fp:'1',lp:'28'}),['','1-28']);
  assert.deepEqual(of({t:T,a:['김가온','이나래','박다솜'],fp:'7',lp:'7'}),['김가온·이나래·박다솜','7']);
  assert.deepEqual(of({t:T,a:row.a,fp:'1',lp:'28'},'김가온_'+T),['김가온·이나래','1-28']);
  for (const [fp,lp] of [['',''],[undefined,undefined],['30','2'],['부록','']]) assert.equal(of({t:T,a:row.a,fp,lp})[1],'',fp+'~'+lp);
  assert.equal(of({t:T,a:['김？온'],fp:'3',lp:''},'김가온_'+T)[0],'');
});
test('a paper in order is found among the papers of its journal and year; what is not surely its record gives nothing',async()=>{
  const {m,kciq}=await load([row,{...row,id:'ART009000002',t:'가상 조세제도의 개선 방안 - 다른 글 -',a:['박다솜']},{...row,id:'ART009000003',y:'2024',v:'16'},{...row,id:'ART009000004',publisher:'다른가상학회',t:T+' - 다른 학회의 글 -'}]);
  const name='김가온·이나래_'+T+'.pdf', line={journal:'가상법학',society:'한국가상법학회',issue:'제17권 제1호',date:'2025-03'};
  assert.deepEqual(await m.restAt(name,line),{title:row.t,authors:'',span:'1-28'});
  assert.deepEqual(await m.restAt('김가온_'+T+'.pdf',{...line,issue:'',date:'2025'}),{title:row.t,authors:'김가온·이나래',span:'1-28'});
  assert.deepEqual(kciq.asked,['가상법학\u0001한국가상법학회','가상법학\u0001한국가상법학회']);   // (no question by words)
  for (const [n,l] of [['박다솜_'+T+'.pdf',line],[name,{...line,issue:'제3권 제2호'}],[name,{...line,date:'2023'}],[name,{...line,journal:'다른학보'}],[name,{...line,date:''}],['김가온_가상청 수사권한.pdf',line]]) assert.equal(await m.restAt(n,l),null,n+JSON.stringify(l));
  // (two papers of one name in one issue, told apart by their subtitles alone: neither; one paper entered twice: what both say)
  const twice=more=>load([row,{...row,id:'ART009000009',...more}]).then(x=>x.m.restAt(name,line));
  assert.equal(await twice({t:T+' - 우리 제도를 중심으로 -'}),null);
  assert.deepEqual([await twice({}),await twice({lp:'30'})],[{title:row.t,authors:'',span:'1-28'},{title:row.t,authors:'',span:''}]);
  // (a line written while the journal's society was another, or by its table)
  const {m:n}=await load([{...row,journal:'비교사법',publisher:'한국사법학회'}]);
  for (const society of ['한국사법학회','한국비교사법학회']) assert.equal((await n.restAt(name,{...line,journal:'비교사법',society}))?.span,'1-28',society);
});
test('a serial of one title is told by its issue; an issue of two numbers printed by the first of them is that issue',async()=>{
  const got=async(v,i,at='가상법학 제17권 제1호')=>{const [journal,...no]=at.split(' '), {m}=await load([{...row,journal,v,i}]), pages=[page(at+' (2025. 3.) 1-28면',T,'－외국의 제도를 중심으로－','김 가 온*','이 나 래**')];
    const o={pages,fileName:'download.pdf',deep:true,read:{...read(T,row.a,pages),journal,issue:no.join(' '),date:'2025-03'}};
    const r=await m.recordOf(await m.tell(o),o);return !!(r.sure&&r.line);};
  assert.deepEqual([await got('17','1'),await got('17','1-2'),await got('17','2')],[true,true,false]);
  assert.ok(await got('34','42','공법연구 제34집 제4호'));   // (KCI keeps its 제4호 제2권 as 42)
});
test('a record without its subtitle takes the one printed below that very title; the file keeps its main title',async()=>{
  const {m}=await load([{...row,t:T}]), subtitle='- 외국의 제도를 중심으로 -', full=T+' '+subtitle, pages=[page(T,'- 외국의 제도를 중심으로 -','김 가 온*','이 나 래**')];
  const got=async(more)=>{const at={pages,fileName:'download.pdf',deep:true,read:{...read(T,row.a,pages),title:T,...more}}, r=await m.recordOf(await m.tell(at),at);return [r.name,m.restOf(r.row,r.name).title];};
  assert.deepEqual(await got({subtitle}),['김가온·이나래_'+T,full]);
  assert.deepEqual(await got({subtitle,title:T.replace(' 배분','배분')}),['김가온·이나래_'+T,full]);   // (a space lost in reading the title)
  assert.deepEqual(await got({}),['김가온·이나래_'+T,'']);
  assert.deepEqual(await got({subtitle,title:'가상청의 다른 글'}),['김가온·이나래_'+T,'']);
  const pg={W:595,H:842,items:[['가상법학 제17권 제1호 (2025. 3.) 1면∼28면',9,45],[T,18,126],['- 외국의 제도를 중심으로 -',14,154],['김 가 온*',12,190],['목 차',11,240],
    ...Array.from({length:15},(_,i)=>['여기에는 판례와 입법의 변화를 다룬 본문이 이어진다',10,300+i*17])].map(([s,h,y])=>({s,h,x:65,y,w:s.length*h*.85}))};
  assert.equal(naming.readFirstPages(pg,null).subtitle,subtitle);
});
