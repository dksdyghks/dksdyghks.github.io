import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const index = JSON.parse(read('../1502/prec/2007.json'));
const no = '2007구합47596', court = '서울행정법원', date = '2008-07-08';
const cite = '서울행정법원 2008. 7. 8. 선고 2007구합42058, 2007구합47596(병합) 판결';
const source = 'https://www.law.go.kr/LSW/precInfoP.do?precSeq=142694';
// Public identifying fields only. Exercise the actual filename lookup and
// header parser without requesting the opinion or sending a query.
const header = ['---','법원명: '+court, '선고일자: '+date,
  '사건번호: 2007구합42058, 2007구합47596(병합)', '출처: '+source,'---',''].join('\n');
// courtCase as shipped (laws.js, loaded afresh by each harness): the device's cache and the network are played.
async function harness(dir, doc=header, idx=index) {
  const requests=[];
  const cache={['court:'+no+'@'+court+'@'+date]:{v:5,at:Date.now(),d:null}};
  const ctx={store:{async get(_,k){return cache[k]},async put(_,k,v){cache[k]=v}},
    navigator:{onLine:true},
    fetch:async url=>{requests.push(decodeURIComponent(String(url)));return {ok:true,status:200,json:async()=>idx,text:async()=>doc}}};
  const {courtCase,courtNear}=await loadPart(new URL(dir+'/',import.meta.url),'laws.js',ctx);
  return {query:courtCase,near:courtNear,requests,ctx};
}
for (const dir of ['site/shelf','../1502','../0608']) {
  const laws=await import(new URL(dir+'/laws.js',import.meta.url));
  const cases=await import(new URL(dir+'/cases.js',import.meta.url));
  test(dir+' follow a joined docket to the lead decision, then reopen offline', async()=>{
    const refs=laws.scanCourtCases(cite);
    assert.equal(refs.length,2);
    assert.equal(refs[1].ref,[court,date,no].join(' '));
    assert.ok(cases.linkCases(cite).includes('data-court="'+refs[1].ref+'"'));
    const {query,requests,ctx}=await harness(dir);
    const result=await query(refs[1].ref);
    assert.equal(result.url,source);
    assert.equal(result.no,no);
    assert.match(requests[1],/2007구합42058_2007구합47596_병합\.md$/);
    ctx.navigator.onLine=false;
    assert.deepEqual(await query(refs[1].ref),result);
    assert.equal(requests.length,2);
  });
  test(dir+' a joined docket opens by the numbers at the head, never by the file name alone',async()=>{
    assert.equal(laws.scanCourtCases(cite.replace('(병합)',''))[1].ref,no);
    const other=await harness(dir);
    assert.equal(await other.query('서울고법 '+date+' '+no),null);
    assert.equal(other.requests.length,1);
    const ref=[court,date,no].join(' ');
    for(const [asked,doc] of [[no,header],[court+' '+no,header],[ref,header.replace('(병합)','')]])
      assert.deepEqual((({url,note})=>[url,note])(await (await harness(dir,doc)).query(asked)),[source,undefined],asked);
    assert.equal(await (await harness(dir)).query(court+' 2008-07-09 '+no),null);
    for(const mismatch of [header.replace(no,no+'0'),header.replace(date,'2008-07-09'),header.replace(court,'서울고등법원')])
      assert.equal(await (await harness(dir,mismatch)).query(ref),null);
    assert.equal(await (await harness(dir,header,{...index,[no]:index[no]+';'+index[no].replace('42058','42059')})).query(ref),null);
  });
  test(dir+' a same-number lead judgment elsewhere does not hide an explicitly joined case',async()=>{
    const idx=JSON.parse(read('../1502/prec/2012.json'));
    const n='2012노504', lead='2012노208', c='부산고등법원', day='2013-01-17';
    const ref=c+' '+day+' '+n;
    const doc=['---','법원명: '+c,'선고일자: '+day,'사건번호: '+lead+', '+n+'(병합)','---',''].join('\n');
    const run=await harness(dir,doc,idx);
    const [a,b]=laws.scanCourtCases('부산고법 2013. 1. 17. 선고 2012노208, 2012노504(병합) 판결');
    assert.equal(a.no,lead);
    assert.equal(b.ref,ref);
    assert.equal((await run.query(ref))?.courtName,c);
    assert.match(run.requests[1],/2012노208_2012노504_병합\.md$/);
    const wrongLead=doc.replace(lead,lead+'9');
    assert.equal(await (await harness(dir,wrongLead,idx)).query(c+' '+day+' '+lead),null);
    assert.equal((await (await harness(dir,doc.replace(',','，'),idx)).query(ref))?.courtName,c);
    for(const bad of [wrongLead,doc.replace(n,n+'0'),doc.replace(c,'부산지방법원'),doc.replace(day,'2013-01-16')])
      assert.equal(await (await harness(dir,bad,idx)).query(ref),null);
    for(const q of [c+' '+n,day+' '+n])
      assert.deepEqual((({courtName,note=''})=>[courtName,note])(await (await harness(dir,doc,idx)).query(q)),[c,''],q);
    for(const q of [n,'부산지법 '+day+' '+n,c+' 2013-01-15 '+n,c+' 2013-01-16 '+n])
      assert.equal(await (await harness(dir,doc,idx)).query(q),null);
    const says=async q=>(await run.near(q)).map(g=>[g.say,...g.list.map(x=>[x.court,laws.courtDate(x.date),x.no].join(' '))]);
    assert.deepEqual(await says(n),[['같은 번호의 판결이 여럿입니다.','서울중앙지방법원 2012-05-04 '+n,ref]]);
    assert.deepEqual(await says(c+' 2013-01-16 '+n),[['이 번호의 판결은 선고일이 다릅니다.',ref],   // (that day the court gave another, one figure off)
      ['같은 날 선고된 비슷한 번호의 판결이 있습니다.',c+' 2013-01-16 2012노509']]);
    assert.deepEqual(await says('부산지법 '+day+' '+n),[['같은 번호의 다른 법원 판결이 있습니다.',ref]]);
    assert.deepEqual(await says(c+' '+day+' 2012노9999999'),[]);
    const other=doc.replace(c,'서울중앙지방법원').replace(day,'2012-05-04').replace(lead+', ','').replace('(병합)','');
    const direct=await harness(dir,other,idx);
    assert.equal((await direct.query('서울중앙지법 2012-05-04 '+n))?.courtName,'서울중앙지방법원');
    assert.match(direct.requests[1],/서울중앙지방법원_2012-05-04_2012노504\.md$/);
  });
  const says=async(run,q)=>(await run.near(q)).map(g=>[g.say,...g.list.map(x=>[x.court,laws.courtDate(x.date),x.no].filter(Boolean).join(' '))]);
  test(dir+' a judgment of another day is offered, with those of the cited day whose number is one slip away or whose court is another; none is opened',async()=>{
    const at=(c,day,n)=>`민사|${c}_${day}_${n}`, a='가상고등법원', b='나라고등법원', day='1999-05-06';
    const like=['98나1324','98나134','98나12345','98나1834'], unlike=['98나4321','98나12','98나1243'];
    const run=await harness(dir,'',{'98나1234':at(a,'1999-04-06','98나1234')+';'+at(b,day,'98나1234'),...Object.fromEntries([...like,...unlike.slice(0,2)].map(n=>[n,at(a,day,n)])),[unlike[2]]:at(a,'1999-05-07',unlike[2])});
    assert.equal(await run.query(a+' '+day+' 98나1234'),null);
    assert.equal(run.requests.filter(u=>u.endsWith('.md')).length,0);
    assert.deepEqual(await says(run,a+' '+day+' 98나1234'),[['이 번호의 판결은 선고일이 다릅니다.',a+' 1999-04-06 98나1234'],
      ['같은 날 선고된 비슷한 번호의 판결이 있습니다.',...like.map(n=>[a,day,n].join(' '))],['같은 번호의 다른 법원 판결이 있습니다.',b+' '+day+' 98나1234']]);
  });
  test(dir+' a number of which only a part was judged there opens by its day alone',async()=>{
    const c='가상지방법원', doc=['---','법원명: '+c,'선고일자: 1999-05-06','사건번호: 98고합10, 98고합20-1(병합, 분리), 30(병합)','---',''].join('\n');
    const file='형사|'+c+'_1999-05-06_98고합10_98고합20-1_병합_분리_30_병합', idx={'98고합20':file,'98고합30':file};
    for(const [q,opens] of [['98고합20',false],[c+' 98고합20',false],[c+' 1999-05-06 98고합20',true],[c+' 98고합30',true]])
      assert.equal(!!await (await harness(dir,doc,idx)).query(q),opens,q);
  });
  test(dir+' joined numbers with only a space between them are each their own',async()=>{
    const c='가상지방법원', doc=['---','법원명: '+c,'선고일자: 1999-05-06','사건번호: 98고합10 98고합20(병합)','---',''].join('\n'), file='형사|'+c+'_1999-05-06_98고합10 98고합20_병합';
    for(const n of ['98고합10','98고합20']) assert.equal((await (await harness(dir,doc,{[n]:file})).query(c+' 1999-05-06 '+n)).no,n);
  });
  test(dir+' the higher court\'s judgment kept under a lower court\'s name is offered, and says what it is',async()=>{
    const c='가상고등법원', n='98구30', doc=['---','법원명: '+c,'선고일자: 2005-01-13','사건번호: '+n,'---','## 판례내용','【주 문】','상고를 기각한다.','【이 유】 원심은 옳다.',''].join('\n');
    const run=await harness(dir,doc,{[n]:'세무|'+c+'_2005-01-13_'+n});
    assert.equal(await run.query(c+' 1998-09-09 '+n),null);
    assert.deepEqual(await says(run,c+' 1998-09-09 '+n),[['이 번호의 판결은 선고일을 확인하지 못했습니다.',c+' '+n]]);
    assert.deepEqual((({note,date})=>[note,date])(await run.query(c+' '+n)),['이 글은 이 사건의 상고심 판결입니다.','']);
  });
  test(dir+' public election, retrial and court abbreviations, preserving PDF offsets',()=>{
    const t='대법원 2023. 6. 29. 선고 2023\u200b수흐\n 501 판결';
    const [r]=laws.scanCourtCases(t);
    assert.equal(r.ref,'대법원 2023-06-29 2023수흐501');
    assert.equal(t.slice(r.i,r.i+r.len),'2023\u200b수흐\n 501');
    assert.equal(laws.courtQuery(t).no,r.no);
    assert.equal(laws.scanCourtCases('대법원 1993. 8. 19. 선고 93재수13 판결')[0].ref,'대법원 1993-08-19 93재수13');
    assert.equal(laws.scanCourtCases('수원고법 2021누10084')[0].ref,'수원고등법원 2021누10084');
    assert.deepEqual(laws.scanCourtCases('강제집행법 2021누10084'),[]);
  });
  test(dir+' preserve a cited version only across direct same-law continuations',()=>{
    const versions=t=>laws.scanArticles(t).map(x=>x.old);
    const before='2023. 8. 30. 개정 전';
    const base='구 공직선거법(2023. 8. 30. 개정되기 전의 것) 제93조 제1항';
    assert.deepEqual(versions(base+', 같은 법 제100조 및 동법 제101조'),[before,before,before]);
    assert.deepEqual(versions(base+'. 같은 법 제100조'),[before,undefined]);
    assert.deepEqual(versions(base+', 현행 공직선거법 제100조'),[before,undefined]);
    assert.deepEqual(versions(base.replace('8. 30.', '2. 30.')) ,['구']);
    assert.deepEqual(versions('미국 헌법 제1조, 같은 법 제2조'),[]);
    assert.equal(laws.scanArticles('헌법 제21조\u200b제2항')[0].para,2);
  });
}
