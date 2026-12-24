// Test the shipped source-capture handlers and the local notebook. No live data.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import { loadShelf } from './lib-module-harness.mjs';

const noop=()=>{};
// a shipped sheet (app-bills.js: courtSheet, caseSheet, billSheet; app-law-screens.js: articleCard), its collaborators played by env
async function handler(room,name,env) {
  const parts=await loadShelf(new URL(room,import.meta.url),['app-bills.js','app-law-screens.js'],env,{swapDeclared:true});
  assert.equal(typeof parts[name],'function',name);
  return parts[name];
}

for (const room of ['site/shelf','../1502','../0608']) {
  const path=f=>new URL(room+'/'+f,import.meta.url);
  const {entry,indexRows,matchRows,sourceURL}=await import(path('evidence.js'));
  const {seal,unseal}=await import(path('evidence-backup.js'));
  const {EVIDENCE_TEXT}=await import(path('store.js'));
  const review={...entry({kind:'판결',title:'검토 판결',cite:'시험 법원 2026가1'},' 행정  조사 '),
    stage:1,at:10,rev:'private-token',memo:'내부 검토 전용'};
  const rows=[review,{...review,stage:2,cite:'재검토 대상',at:30},
    {...review,stage:0,cite:'미확인',at:20},{...review,issue:'다른 쟁점',cite:'다른 자료',at:12}];

  test(room+' filters by Korean search, topic and reviewer status without exposing private text',()=>{
    const index=indexRows([...rows]);
    assert.equal(review.issue,'행정 조사');
    assert.deepEqual(matchRows(index,'행정 조사','1','행정조사 내부'),[review]);
    assert.equal(matchRows(index,'','2','').length,1);
    assert.equal(matchRows(index,'','0','확인'.normalize('NFD')).length,1);
    assert.throws(()=>entry({kind:'판결',cite:'  '},'쟁점'));
    assert.throws(()=>entry(review,' '));
    assert.equal(sourceURL('javascript:alert(1)'),'');
    assert.equal(sourceURL('https://www.law.go.kr.example.org/a'),'');
    assert.equal(sourceURL('https://user@www.law.go.kr/a'),'');
    assert.ok(sourceURL('https://www.law.go.kr/법령/헌법'));
  });

  test(room+' a large notebook keeps the latest results first and finds the oldest entry',()=>{
    const all=Array.from({length:5000},(_,i)=>({...review,at:i,cite:'사건 '+i,memo:i?'':'첫 자료'}));
    const index=indexRows(all);
    assert.equal(matchRows(index,'','','')[0].at,4999);
    assert.equal(matchRows(index,'','1','첫자료')[0].at,0);
  });

  test(room+' working judicial and bill capture uses existing citations, no case text or summary',async()=>{
    const controls={}, $=k=>controls[k]??={};
    const box={isConnected:true,classList:{add:noop},addEventListener:noop};
    const captured=[];
    const env={sheetRec:()=>box,sheet:()=>box,sheetLinks:noop,chainBack:noop,esc:String,$,
      linkByl:noop,copyText:noop,appendShelfCites:noop,aboutSec:noop,showEvidence:x=>captured.push(x),
      laws:{courtQuery:no=>({no}),courtCase:async()=>({name:'사건명',reason:'private'}),
        courtCite:()=>'법원 1',lawGoKr:{case:()=>'/c',decision:()=>'/d'}},
      cases:{judgmentView:noop,wireCase:noop,decision:async()=>({}),caseView:noop,headingOf:noop,cite:()=>'헌재',
        citeCopy:()=>({text:'헌재 2'})},
      hjq:{decision:async()=>null},
      ccnews:{known:()=>null,recent:()=>false,find:async()=>null},
      bills:{byText:noop,stepText:noop,dateText:noop,likms:()=>'/bill',cite:()=>'의안 3',one:async()=>({summary:''})}};
    for(const [fn,input] of [['courtSheet','1'],['caseSheet','2'],['billSheet',{name:'개정안'}]]) {
      (await handler(room,fn,env))(input,fn==='billSheet'?{full:'법률'}:[]);
      await new Promise(resolve=>setImmediate(resolve));
      controls['.ev-add'].onclick();
    }
    assert.deepEqual(captured.map(x=>x.cite),['법원 1','헌재 2','의안 3']);
    assert.ok(!JSON.stringify(captured).includes('private'));
  });

  test(room+' the bills under an article: none that names it is not said to be none, and leads to the law\'s own',async()=>{
    const nodes={'.bill-line':{attrs:{},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},dataset:{}},'.bill-sec':{hidden:true}}, at={isConnected:true}, $=q=>nodes[q];
    const line=async d=>{ const {billLine}=await loadShelf(new URL(room,import.meta.url),['app-bills.js'],{$,esc:String,bills:{byAssembly:()=>true,artKey:n=>String(n),dateText:()=>'2026. 1. 2.',pending:async()=>d,touching:()=>[]}},{expose:['billLine']}); billLine(at,{full:'가상법'},{art:3},()=>true); await new Promise(r=>setImmediate(r)); return nodes['.bill-line']; };
    const b=await line({total:63,missing:0,at:1,rows:[]}); assert.match(b.innerHTML,/가상법 계류 법안 <b>63건<\/b>/); assert.equal(b.dataset.lq,'가상법');
    b.onclick(); assert.equal(nodes['.bill-sec'].hidden,true);
    b.dataset={}; await line({total:0,missing:0,at:1,rows:[]}); assert.match(b.innerHTML,/개정안 없음/); assert.equal(b.dataset.lq,undefined);
  });

  test(room+' a judgment whose day is not known says so as its citation is copied',async()=>{
    const nodes={}, $=k=>nodes[k]??={}, said=[], open=async date=>{ const env={sheetRec:()=>box,sheet:()=>box,sheetLinks:noop,chainBack:noop,esc:String,$,linkByl:noop,copyText:(...a)=>said.push(a),appendShelfCites:noop,aboutSec:noop,
      laws:{courtQuery:no=>({no}),courtCase:async()=>({date}),courtCite:()=>'가상법원 1'},cases:{judgmentView:noop,wireCase:noop},ccnews:{known:()=>null,recent:()=>false,find:async()=>null}}, box={isConnected:true,classList:{add:noop},addEventListener:noop};
      (await handler(room,'courtSheet',env))('1',[]); await new Promise(r=>setImmediate(r)); nodes['.cs-copy'].onclick(); };
    await open(''); await open('2026. 1. 2.'); assert.deepEqual(said,[['가상법원 1','선고일 없음'],['가상법원 1','']]);
  });

  test(room+' statute capture keeps the selected paragraph and version, without copying its full text',async()=>{
    let captured;
    const nodes={}, $=sel=>nodes[sel]??={};
    const law={full:'시험법',arts:[{art:3,text:'조문 전문'}],rev:'2026-01-02'};
    const laws={lawText:async()=>law,findArt:()=>law.arts[0],artLabel:()=>'제3조',
      paras:()=>['첫째 항','둘째 항'],oldLaw:()=>null,lawGoKr:{article:()=>'/law'},dateText:()=> '2026. 1. 2.'};
    const env={laws,cases:{linkCases:String},esc:String,$,renamedNote:()=>'',linkByl:noop,
      watchBtn:noop,watchOf:noop,histSec:async()=>{},pendingNote:()=>'',showEvidence:x=>captured=x};
    const box={classList:{contains:()=>true}};
    await (await handler(room,'articleCard',env))(box,{law:'시험법',art:3,para:2},()=>true);
    nodes['.ev-add'].onclick();
    assert.match(captured.cite,/제3조 제2항 .*판본 시행일 2026/);
    assert.doesNotMatch(captured.cite,/조문 전문|둘째 항/);
  });

  test(room+' encrypted backup is randomized, authenticated, room-bound and schema checked',async()=>{
    const password='fixture-only';
    const a=await seal(room,[review],password), b=await seal(room,[review],password);
    const bytes=Buffer.from(await a.arrayBuffer());
    assert.ok(!bytes.includes(Buffer.from(review.memo)));
    assert.ok(!bytes.equals(Buffer.from(await b.arrayBuffer())));
    const [saved]=await unseal(room,a,password);
    assert.equal(saved.memo,review.memo);
    assert.equal(saved.rev,undefined);
    await assert.rejects(unseal('other-room',a,password));
    await assert.rejects(unseal(room,a,'invalid'));
    bytes[bytes.length-1]^=1;
    await assert.rejects(unseal(room,new Blob([bytes]),password));
    await assert.rejects(seal(room,[review,review],password));
    await assert.rejects(seal(room,[{...review,stage:7}],password));
    // the longest text, a memo of no source and a copy come back whole; a text too long is refused, not cut
    const kinds=[{...review,memo:'가'.repeat(EVIDENCE_TEXT)},{...review,kind:'메모',cite:'출처 없는 메모',identity:'m1'},{...review,identity:review.identity+' 사본 1'}];
    assert.deepEqual((await unseal(room,await seal(room,kinds,password),password)).map(r=>[r.kind,r.identity,r.memo]),kinds.map(r=>[r.kind,r.identity,r.memo]));
    await assert.rejects(seal(room,[{...review,memo:'가'.repeat(EVIDENCE_TEXT+1)}],password));
  });
}

for (const room of ['site/shelf','../1502','../0608']) {
  const {memoSearch}=await import('./'+room+'/store.js');
  test(room+' memo snapshot indexes text on demand and preserves ties across sorts',()=>{
    let reads=0;
    const row=(title,topic,body)=>({title,note:{
      updated:1,p:1,y:0,topics:[topic],category:'핵심',quote:'영장 주의',
      get body(){reads++;return body;}
    }});
    const a=row('하','법학','행정 조사'), b=row('가','헌법','헌법 제12조');
    const items=[a,b], search=memoSearch(items);
    assert.deepEqual(search({sort:'paper'}),[b,a]);
    assert.deepEqual(search({topic:'헌법'}),[b]);
    assert.equal(reads,0);
    assert.deepEqual(search({query:'행정조사 영장주의'}),[a]);
    assert.deepEqual(search({query:'제１２조'}),[b]);
    assert.deepEqual(search({query:'영장주의'}),[a,b]);
    assert.equal(reads,2);
    assert.deepEqual(items,[a,b]);
    assert.deepEqual(memoSearch([b])({query:'행정'}),[]);
  });
}
