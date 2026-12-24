import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { loadPart, loadShelf } from './lib-module-harness.mjs';
const no='2021누10084';
const seoul='서울고등법원', busan='부산고등법원', suwon='수원고등법원';
const record=JSON.parse(readFileSync(new URL('../1502/prec/2021.json',import.meta.url),'utf8'))[no];
// courtCase as shipped (laws.js): its lookups — the 법제처 API (drf), the mirror's front matter, the device's cache, the
// public index (fetch) — are played here
async function lookup(path, {idx=record, cache={}, rows=[], detail={}, online=true, header, day}={}) {
  const requests=[];
  const env={store:{async get(_,key){return cache[key]},async put(_,key,val){cache[key]=val}},api:{},
    navigator:{onLine:online},drfReady:()=>true,
    drf:async(type,params)=>type==='search'?{PrecSearch:{prec:rows}}:{PrecService:detail[params.ID]},
    PREC:'https://example.invalid/',front:()=>({head:{'법원명':header,'선고일자':day},body:''}),
    fetch:async url=>{requests.push(String(url));return {ok:true,status:200,json:async()=>({[no]:idx}),text:async()=>''}}};
  return {query:(await loadPart(new URL(path,import.meta.url),'laws.js',env,{swapDeclared:true})).courtCase,requests};
}
for(const path of ['site/shelf','../1502','../0608']){
  const read=file=>readFileSync(new URL(path+'/'+file,import.meta.url),'utf8');
  const app=read('app-reading.js');
  const part=(src,a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
  const {Reader}=await import(new URL(path+'/reader.js',import.meta.url));
  const laws=await import(new URL(path+'/laws.js',import.meta.url));
  const cases=await import(new URL(path+'/cases.js',import.meta.url));
  // courtCard as shipped (app-bills.js); what it draws for a miss (courtMissHtml, courtDayLine, COURT_NONE) is caught here
  const courtCardWith=async(courtCase,miss)=>(await loadShelf(new URL(path,import.meta.url),'app-bills.js',
    {laws:{...laws,courtCase},precq:{nowOf:async()=>''},esc:s=>s,courtMissHtml:miss,courtDayLine:()=>{},COURT_NONE:'none',lawErr:e=>{throw e}},{swapDeclared:true})).courtCard;
  const {citedCase}=await loadShelf(new URL(path,import.meta.url),'app-law-screens.js',{laws,cases});
  test(path+' search cards never substitute a lower court for an explicit Supreme Court query',async()=>{
    // Two courts share this number (부산고등법원, 수원고등법원): a bare number names neither, so no card may pick one.
    const {query}=await lookup(path);
    const single=(await lookup(path,{idx:record.split(';').find(s=>s.includes(busan))})).query;
    const card=await courtCardWith(query,ref=>'missing '+ref);
    const box={};
    await card(box,laws.courtQuery(no),()=>true);
    assert.equal(box.innerHTML,'missing '+no);
    // … and when only one court has it, the bare number opens that judgment.
    const lone=await courtCardWith(single,ref=>'missing '+ref);
    await lone(box,laws.courtQuery(no),()=>true);
    assert.ok(box.innerHTML.includes('data-court-open="'+no+'"'));
    assert.ok(box.innerHTML.includes(busan));
    await card(box,laws.courtQuery('대법원 '+no),()=>true);
    assert.equal(box.innerHTML,'missing 대법원 '+no);
    await card(box,laws.courtQuery('수원고법 '+no),()=>true);
    assert.ok(box.innerHTML.includes('data-court-open="'+suwon+' '+no+'"'));
  });
  test(path+' reader and related-material links preserve explicit courts and bare numbers',()=>{
    const rd=Object.create(Reader.prototype);   // (the shipped Reader's refPop)
    rd.noteShow=v=>{rd.view=v};
    // (관련 자료's button, from inside relatedSheet in app-reading.js; citedCase is the shipped one)
    const openRelated=Function('citedCase','laws','cases','rd','S','esc','closeSheet','innerWidth','innerHeight',
      'return q=>{const ref={firstChild:{}};'+part(app,'const cite = citedCase(q), cc =','const map = await (marks')+
      'ref.firstChild.onclick()}')(citedCase,laws,cases,rd,{reader:rd},s=>s,()=>{},800,600);
    for(const [input,expected] of [['대법원 2021. 3. 1. 선고 '+no+' 판결','대법원 2021-03-01 '+no],
      ['수원고등법원 '+no+' 판결',suwon+' '+no],[no+' 판결',no]]) {
      const [hit]=laws.scanCourtCases(input);
      rd.refPop({...hit,kind:'court'},0,0);
      assert.deepEqual(rd.view,{kind:'court',no:expected});
      rd.view=null;
      openRelated(input);
      assert.deepEqual(rd.view,{kind:'court',no:expected});
    }
    openRelated('수원고법 '+no);
    assert.equal(rd.view.no,suwon+' '+no);
  });
  test(path+' a mixed passage never promotes one of several decisions to the sole shortcut',()=>{
    const cite=citedCase;
    const a='수원고법 '+no+' 판결', b='부산고법 '+no+' 판결', c='헌재 2020헌마1 결정';
    for(const q of [a+', '+b,b+', '+a,a+', '+c,c+', '+b,c+', 헌재 2020헌마2 결정, '+a,a+', '+no+' 판결']){
      assert.equal(cite(q),null,q);
    }
    assert.deepEqual(cite(a+', '+suwon+' '+no+' 판결'),{court:{no,court:suwon}});
    assert.deepEqual(cite(c+', '+c),{cno:'2020헌마1'});
    assert.equal(cases.caseQuery('헌재 2004헌마554·566(병합)'),'2004헌마554');
  });
  test(path+' named courts reject a lone wrong court and conflicting document headers', async()=>{
    const one=record.split(';').find(s=>s.includes(busan));assert.ok(one);
    const {query,requests}=await lookup(path,{idx:one});
    assert.equal(await query('서울고법 '+no),null);
    assert.equal(requests.length,1);
    assert.equal((await query('부산고법 '+no)).courtName,busan);
    assert.equal(await (await lookup(path,{header:seoul})).query('수원고법 '+no),null);
  });
  test(path+' explicit Supreme Court and bare numbers do not share a pending answer or a cache',async()=>{
    const {query}=await lookup(path,{idx:record.split(';').find(s=>s.includes(busan))});
    const [bare,supreme]=await Promise.all([query(no),query('대법원 '+no)]);
    assert.equal(bare.courtName,busan);assert.equal(supreme,null);
    // With two courts under the number, the bare number is ambiguous and answers with neither.
    const both=(await lookup(path)).query;
    assert.deepEqual(await Promise.all([both(no),both('대법원 '+no)]),[null,null]);
    const cache={['court:'+no]:{v:4,d:{no,courtName:'대법원'}}};
    assert.equal((await (await lookup(path,{cache,online:false})).query('대법원 '+no)).courtName,'대법원');
  });
  test(path+' stale mismatched court is ignored online and offline',async()=>{
    const cache={['court:'+no+'@'+busan]:{v:4,d:{no,courtName:seoul}}};
    await assert.rejects((await lookup(path,{cache,online:false})).query('부산고법 '+no),/offline/);
    assert.equal((await (await lookup(path,{cache})).query('부산고법 '+no)).courtName,busan);
    assert.equal((await (await lookup(path,{cache,online:false})).query('부산고법 '+no)).courtName,busan);
  });
  test(path+' API fallback checks court and number on both list and detail',async()=>{
    const rows=[seoul,busan].map((법원명,i)=>({사건번호:no,법원명,판례일련번호:i+1}));
    const detail={1:rows[0],2:rows[1]};
    const run=async()=>await (await lookup(path,{idx:'',rows,detail})).query('부산고법 '+no);
    assert.equal((await run()).courtName,busan);
    detail[2]=rows[0];assert.equal(await run(),null);
    detail[2]={...rows[1],사건번호:'2016누1234'};assert.equal(await run(),null);
    rows.pop();assert.equal(await run(),null);
  });

  test(path+' exact public identity: dated 수원고등법원 citation cannot silently substitute another decision',async()=>{
    const exact='수원고법 2022. 1. 14. 선고 '+no+' 판결';
    const day='2022-01-14';
    const wrong='수원고법 2022. 1. 15. 선고 '+no+' 판결';
    assert.deepEqual(laws.courtQuery(exact),{court:suwon,no,date:day});
    assert.deepEqual(laws.scanCourtCases(exact)[0].date,day);
    assert.equal(laws.scanCourtCases(exact)[0].ref,suwon+' '+day+' '+no);
    assert.equal(laws.scanCourtCases('특허법원 2023. 4. 20. 선고 2022허3229 판결')[0].ref,'특허법원 2023-04-20 2022허3229');
    assert.equal((await (await lookup(path,{day,header:suwon})).query(exact)).courtName,suwon);
    assert.equal(await (await lookup(path,{day,header:suwon})).query(wrong),null);
    assert.equal(await (await lookup(path,{day:'2022-01-15',header:suwon})).query(exact),null);
    assert.equal(await (await lookup(path,{day,header:busan})).query(exact),null);
    assert.equal(await (await lookup(path,{day,header:suwon})).query('부산고법 2022. 1. 14. 선고 '+no+' 판결'),null);
    const missing=await lookup(path,{day,header:suwon}); const box={};
    const card=await courtCardWith(missing.query,(_ref,_no,why)=>why);
    await card(box,laws.courtQuery(wrong),()=>true);
    assert.match(box.innerHTML,/선고일과 일치하는 판례를 확인하지 못했습니다/);
  });
  test(path+' dated cache and DRF list/detail both respect explicit day',async()=>{
    const day='2022-01-14', ref=suwon+' '+day+' '+no;
    const cache={['court:'+no+'@'+suwon]:{v:5,d:{no,courtName:suwon,date:day}}};
    assert.equal((await (await lookup(path,{cache,online:false})).query(ref)).date,day);
    await assert.rejects((await lookup(path,{cache,online:false})).query(suwon+' 2022-01-15 '+no),/offline/);
    const rows=['20220113','20220114'].map((선고일자,i)=>({사건번호:no,법원명:suwon,선고일자,판례일련번호:i+1}));
    const detail={1:rows[0],2:rows[1]};
    const run=async()=>await (await lookup(path,{idx:'',rows,detail})).query(ref);
    assert.equal((await run()).date,'2022. 1. 14.');   // (the 14th's record, as courtCase writes its date)
    detail[2]=rows[0];assert.equal(await run(),null);
    detail[2]=rows[1];rows.push({...rows[1]});assert.equal(await run(),null);
  });
}
