import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const index = JSON.parse(read('../1502/prec/2007.json'));
const no = '2007구합47596', court = '서울행정법원', date = '2008-07-08';
const cite = '서울행정법원 2008. 7. 8. 선고 2007구합42058, 2007구합47596(병합) 판결';
const source = 'https://www.law.go.kr/LSW/precInfoP.do?precSeq=142694';
// Public identifying fields only. Exercise the actual filename lookup and
// header parser without requesting the opinion or sending a query.
const header = ['---','법원명: '+court, '선고일자: '+date,
  '사건번호: 2007구합42058, 2007구합47596(병합)', '출처: '+source,'---',''].join('\n');
function harness(raw, doc=header, idx=index) {
  const slice=(a,b)=>raw.slice(raw.indexOf(a),raw.indexOf(b,raw.indexOf(a)+1));
  const script=(slice('export function courtQuery(', '// the 국가법령정보센터')
    +slice('const front = (md)', 'const mdLine =')
    +slice('const courtAsking =','export const courtCite =')).replaceAll('export ','').replaceAll('import.meta.url',"'https://example.invalid/'");
  const requests=[];
  const cache={['court:'+no+'@'+court+'@'+date]:{v:5,at:Date.now(),d:null}};
  const ctx={store:{async get(_,k){return cache[k]},async put(_,k,v){cache[k]=v}},
    navigator:{onLine:true},enbanced:d=>d,fail:s=>new Error(s),ymd:x=>x,drfReady:()=>false,
    PREC:'https://example.invalid/',mdLine:x=>x,
    fetch:async url=>{requests.push(decodeURIComponent(String(url)));return {ok:true,status:200,json:async()=>idx,text:async()=>doc}}};
  return {query:Function(...Object.keys(ctx),script+';return courtCase')(...Object.values(ctx)),requests,ctx};
}
for (const dir of ['site/shelf','../1502','../0608']) {
  const raw=read(dir+'/laws.js');
  const laws=await import(new URL(dir+'/laws.js',import.meta.url));
  const cases=await import(new URL(dir+'/cases.js',import.meta.url));
  test(dir+' follow a joined docket to the lead decision, then reopen offline', async()=>{
    const refs=laws.scanCourtCases(cite);
    assert.equal(refs.length,2);
    assert.equal(refs[1].ref,[court,date,no].join(' '));
    assert.ok(cases.linkCases(cite).includes('data-court="'+refs[1].ref+'"'));
    const {query,requests,ctx}=harness(raw);
    const result=await query(refs[1].ref);
    assert.equal(result.url,source);
    assert.equal(result.no,no);
    assert.match(requests[1],/2007구합42058_2007구합47596_병합\.md$/);
    ctx.navigator.onLine=false;
    assert.deepEqual(await query(refs[1].ref),result);
    assert.equal(requests.length,2);
  });
  test(dir+' never infer a joined opinion from punctuation or a filename alone',async()=>{
    assert.equal(laws.scanCourtCases(cite.replace('(병합)',''))[1].ref,no);
    for(const ref of [no,court+' '+no,'서울고법 '+date+' '+no,court+' 2008-07-09 '+no]){
      const {query,requests}=harness(raw);
      assert.equal(await query(ref),null);
      assert.equal(requests.length,1);
    }
    const ref=[court,date,no].join(' ');
    for(const mismatch of [header.replace(no,no+'0'),header.replace(date,'2008-07-09'),header.replace(court,'서울고등법원'),header.replace('(병합)','')])
      assert.equal(await harness(raw,mismatch).query(ref),null);
    assert.equal(await harness(raw,header,{...index,duplicate:index['2007구합42058']}).query(ref),null);
  });
  test(dir+' a same-number lead judgment elsewhere does not hide an explicitly joined case',async()=>{
    const idx=JSON.parse(read('../1502/prec/2012.json'));
    const n='2012노504', lead='2012노208', c='부산고등법원', day='2013-01-17';
    const ref=c+' '+day+' '+n;
    const doc=['---','법원명: '+c,'선고일자: '+day,'사건번호: '+lead+', '+n+'(병합)','---',''].join('\n');
    const run=harness(raw,doc,idx);
    const [a,b]=laws.scanCourtCases('부산고법 2013. 1. 17. 선고 2012노208, 2012노504(병합) 판결');
    assert.equal(a.no,lead);
    assert.equal(b.ref,ref);
    assert.equal((await run.query(ref))?.courtName,c);
    assert.match(run.requests[1],/2012노208_2012노504_병합\.md$/);
    const wrongLead=doc.replace(lead,lead+'9');
    assert.equal(await harness(raw,wrongLead,idx).query(c+' '+day+' '+lead),null);
    assert.equal((await harness(raw,doc.replace(',','，'),idx).query(ref))?.courtName,c);
    for(const bad of [wrongLead,doc.replace(n,n+'0'),doc.replace('(병합)',''),doc.replace(c,'부산지방법원'),doc.replace(day,'2013-01-16')])
      assert.equal(await harness(raw,bad,idx).query(ref),null);
    for(const q of [c+' '+n,c+' 2013-01-16 '+n,day+' '+n,'부산지법 '+day+' '+n])
      assert.equal(await harness(raw,doc,idx).query(q),null);
    const other=doc.replace(c,'서울중앙지방법원').replace(day,'2012-05-04').replace(lead+', ','').replace('(병합)','');
    const direct=harness(raw,other,idx);
    assert.equal((await direct.query('서울중앙지법 2012-05-04 '+n))?.courtName,'서울중앙지방법원');
    assert.match(direct.requests[1],/서울중앙지방법원_2012-05-04_2012노504\.md$/);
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
