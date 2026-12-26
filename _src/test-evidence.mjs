// Test the shipped source-capture handlers and the local notebook. No live data.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

const noop=()=>{};
// a shipped sheet (app-bills.js: courtSheet, caseSheet, billSheet; app-law-screens.js: articleCard), its collaborators played by env
async function handler(room,name,env) {
  const parts=await loadShelf(new URL(room,import.meta.url),['app-bills.js','app-law-screens.js'],env,{swapDeclared:true});
  assert.equal(typeof parts[name],'function',name);
  return parts[name];
}

for (const room of ['site/shelf','../1502','../0608']) {
  const path=f=>new URL(room+'/'+f,import.meta.url);
  const {entry,sourceURL}=await import(path('evidence.js')), {datedArt}=await import(path('laws.js'));
  const {seal,unseal,isSealed,validateRows}=await import(path('evidence-backup.js'));
  const {EVIDENCE_TEXT}=await import(path('store.js'));
  const review={...entry({kind:'판결',title:'검토 판결',cite:'시험 법원 2026가1'},' 행정  조사 '),
    stage:1,at:10,rev:'private-token',memo:'내부 검토 전용'};
  test(room+' a source is kept under a tidy issue name, and only a known site is linked',()=>{
    assert.equal(review.issue,'행정 조사');
    assert.throws(()=>entry({kind:'판결',cite:'  '},'쟁점'));
    assert.equal(entry(review,' ').issue,'쟁점 없음');
    assert.equal(sourceURL('javascript:alert(1)'),'');
    assert.equal(sourceURL('https://www.law.go.kr.example.org/a'),'');
    assert.equal(sourceURL('https://user@www.law.go.kr/a'),'');
    assert.ok(sourceURL('https://www.law.go.kr/법령/헌법'));
  });

  test(room+' working judicial and bill capture uses existing citations, no case text or summary',async()=>{
    const controls={}, $=k=>controls[k]??={};
    const box={isConnected:true,classList:{add:noop},addEventListener:noop,closest:()=>null};
    const captured=[];
    const env={getSelection:()=>null,sheetRec:()=>box,sheet:()=>box,sheetLinks:noop,chainBack:noop,esc:String,$,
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
    b.dataset={}; await line({total:0,missing:0,at:1,rows:[]}); assert.match(b.innerHTML,/>계류 중인 개정안 없음</); assert.deepEqual([b.dataset.lq,b.disabled],[undefined,true],'nothing behind it: not a button');
  });

  test(room+' a bill pressed in the article\'s box of the reader opens on its own sheet, the paper left where it is',async()=>{
    const got=[], list={}, status={}, fold={open:true,isConnected:true,lastElementChild:list,querySelector:()=>status,addEventListener(t,f){this[t]=f}}, x={no:'99',gist:'가상법 제3조를 고침',name:'개정안'}, law={full:'가상법'};
    const {ReaderCite}=await loadPart(new URL(room,import.meta.url),'reader-cite.js',{el:()=>fold,esc:String,bills:{byAssembly:()=>true,pending:async()=>({rows:[x]}),touching:()=>[x],byText:()=>'',dateText:()=>'',likms:()=>'http://x'}});
    ReaderCite.prototype.articleBills.call({o:{onBill:(...a)=>got.push(a)},notePlace(){}},{appendChild(){}},law,{art:3});
    await fold.toggle(); assert.match(list.innerHTML,/<button [^>]*data-bill="0">가상법 제3조를 고침</); assert.doesNotMatch(list.innerHTML,/href/);
    list.onclick({target:{closest:()=>({dataset:{bill:'0'}})}}); assert.deepEqual(got,[[x,law]]);
  });

  test(room+' words chosen in a judge\'s own opinion are kept with whose they are; those of the Court, or none, as they are',async()=>{
    const nodes={}, kept=[], reasons={}, at=n=>({n,parentNode:reasons,textContent:'',matches:q=>q==='.cs-para',closest:q=>(q==='.cs-para'?at_[n]:null),compareDocumentPosition:o=>(o.n>n?4:2)}), at_=[], heads=[{name:'1. 판단',short:'판단'},null,{name:'2. 대법관 홍길동의 반대의견',short:'반대의견'},null];
    for(let i=0;i<4;i++) at_.push(at(i)); at_.forEach(x=>{x.parentElement=reasons;});
    let chosen=null; const box={isConnected:true,classList:{add:noop},addEventListener:noop,closest:()=>null,contains:()=>true,querySelectorAll:()=>at_}, $=k=>(k==='.law-whole'?null:nodes[k]??={});
    const env={sheetRec:()=>box,sheet:()=>box,sheetLinks:noop,chainBack:noop,esc:String,$,linkByl:noop,copyText:noop,appendShelfCites:noop,aboutSec:noop,showEvidence:(x,from)=>kept.push([x.opinion||'',!!from]),
      partsOf:(b,all)=>{ assert.equal(all,true,'also in a part the reader has closed'); return at_.flatMap((el,i)=>heads[i]?[{el,...heads[i]}]:[]); },
      getSelection:()=>chosen==null?null:{rangeCount:1,getRangeAt:()=>({startContainer:{parentElement:at_[chosen]}}),toString:()=>'고른 문장'},
      laws:{courtQuery:no=>({no}),courtCase:async()=>({date:'2090. 1. 2.'}),courtCite:()=>'가상법원 1',lawGoKr:{case:()=>'/c'}},cases:{judgmentView:noop,wireCase:noop},ccnews:{known:()=>null,recent:()=>false,find:async()=>null}};
    (await handler(room,'courtSheet',env))('1',[]); await new Promise(r=>setImmediate(r));
    for(chosen of [3,1,null]) nodes['.ev-add'].onclick();
    assert.deepEqual(kept,[['대법관 홍길동의 반대의견',true],['',true],['',true]]);
  });
  test(room+' a passage taken along stands apart from 내 말, which is left empty; kept, it goes before what was written; Ctrl+Enter keeps it',async()=>{
    const kept=[], keep=async(source,words,key)=>{ const els=new Map(), node=()=>({value:'',classList:{add:noop},addEventListener:noop,focus:noop}), at=q=>{ if(!els.has(q)) els.set(q,node()); return els.get(q); };
      const dialog={...node(),setAttribute:noop,removeAttribute:noop,showModal(){this.open=true;},close(){this.open=false;},dispatchEvent:noop,querySelector:at};
      const {openEvidence}=await loadPart(new URL(room+'/',import.meta.url),'evidence.js',{document:{createElement:()=>dialog,querySelector:()=>null,body:{append:noop}},NONE:'쟁점 없음',matchMedia:()=>({matches:true})});
      await openEvidence({room:'1502',live:()=>true,toast:noop,confirm:noop,source:{kind:'헌재결정',cite:'헌재 2099. 1. 1. 2099헌가1',...source},store:{evidenceRows:async()=>[],saveEvidence:async(_,[row])=>{ kept.push(row.memo); return [row]; }}});
      const html=dialog.innerHTML, sent=[]; at('[name=memo]').value=words; at('form').requestSubmit=()=>sent.push(at('form').onsubmit({preventDefault:noop}));
      dialog.onkeydown({key:'Enter',[key]:true,preventDefault:noop,stopPropagation:noop}); await Promise.all(sent); return [html,/<textarea name="memo"[^>]*>([^<]*)</.exec(html)[1]]; };
    let [html,mine]=await keep({quote:'가상의 대목'},'내 생각','ctrlKey'); assert.equal(mine,''); assert.match(html,/<span>대목<\/span><blockquote>가상의 대목<\/blockquote>/);
    [html,mine]=await keep({quote:'다른 대목',opinion:'재판관 가온의 반대의견'},'','metaKey'); assert.equal(mine,''); assert.match(html,/<span>재판관 가온의 반대의견<\/span><blockquote>다른 대목</);
    [html]=await keep({},'말만','ctrlKey'); assert.doesNotMatch(html,/blockquote/); await keep({},'줄바꿈','shiftKey');
    assert.deepEqual(kept,['“가상의 대목”\n\n내 생각','[재판관 가온의 반대의견] “다른 대목”','말만']);
  });
  test(room+' a judgment not come yet is named by its court, day and number, and not said to be a 판결 or a 결정',async()=>{
    let head=''; const {dateText}=await import(path('laws.js')), $=()=>({}), box={isConnected:true,classList:{add:noop},addEventListener:noop,closest:()=>null}, env={sheetRec:(r,html)=>{ head=/<h2>([^<]*)/.exec(html)[1]; return box; },sheetLinks:noop,chainBack:noop,esc:String,$,linkByl:noop,copyText:noop,appendShelfCites:noop,aboutSec:noop,
      laws:{courtQuery:()=>({no:'2090도1',court:'대법원',date:'2090-08-25'}),courtCase:()=>new Promise(noop),dateText},ccnews:{known:()=>null,recent:()=>false,find:async()=>null}};
    (await handler(room,'courtSheet',env))('대법원 2090-08-25 2090도1',[]); assert.equal(head,'대법원 2090. 8. 25. 2090도1');
  });

  test(room+' a judgment whose day is not known says so as its citation is copied',async()=>{
    const nodes={}, $=k=>nodes[k]??={}, said=[], open=async date=>{ const env={sheetRec:()=>box,sheet:()=>box,sheetLinks:noop,chainBack:noop,esc:String,$,linkByl:noop,copyText:(...a)=>said.push(a),appendShelfCites:noop,aboutSec:noop,
      laws:{courtQuery:no=>({no}),courtCase:async()=>({date}),courtCite:()=>'가상법원 1'},cases:{judgmentView:noop,wireCase:noop},ccnews:{known:()=>null,recent:()=>false,find:async()=>null}}, box={isConnected:true,classList:{add:noop},addEventListener:noop,closest:()=>null};
      (await handler(room,'courtSheet',env))('1',[]); await new Promise(r=>setImmediate(r)); nodes['.cs-copy'].onclick(); };
    await open(''); await open('2026. 1. 2.'); assert.deepEqual(said,[['가상법원 1','선고일 없음'],['가상법원 1','']]);
  });

  test(room+' statute capture keeps the selected paragraph and version, without copying its full text',async()=>{
    let captured; const copied=[];
    const nodes={}, $=sel=>nodes[sel]??={};
    const law={full:'시험법',arts:[{art:3,text:'조문 전문'}],rev:'2026-01-02'};
    const laws={lawText:async()=>law,findArt:()=>law.arts[0],artLabel:()=>'제3조',
      paras:()=>['첫째 항','둘째 항'],oldLaw:()=>null,comingDay:()=>'2026. 1. 2.',lawGoKr:{article:()=>'/law',law:()=>'/law'},dateText:()=> '2026. 1. 2.',datedArt};
    const env={laws,copyText:x=>copied.push(x),cases:{linkCases:String},esc:String,$,renamedNote:()=>'',linkByl:noop,
      watchBtn:noop,watchOf:noop,histSec:async()=>{},pendingNote:()=>'',showEvidence:x=>captured=x};
    const box={classList:{contains:()=>true}};
    await (await handler(room,'articleCard',env))(box,{law:'시험법',art:3,para:2},()=>true);
    nodes['.ev-add'].onclick();
    assert.equal(captured.cite,'시험법 제3조 제2항 (2026. 1. 2. 시행)');
    // (copied, the law in force is as one cites it; one still to come says so)
    nodes['.lc-copy'].onclick(); law.ahead=true;
    await (await handler(room,'articleCard',env))(box,{law:'시험법',art:3,para:2},()=>true); nodes['.lc-copy'].onclick();
    assert.deepEqual(copied.map(x=>x.split('\n')[0]),['시험법 제3조 제2항','시험법 제3조 제2항 (2026. 1. 2. 시행 예정)']);
    assert.doesNotMatch(captured.cite,/조문 전문|둘째 항/);
  });

  test(room+' 메모에 담기 opens where its first word goes: the issue under a keyboard, 담기 under a finger, or with an issue known',async()=>{
    const at=async(fine,issue)=>{
      let on=''; const nodes={}, dialog={isConnected:true,append(){},showModal(){},addEventListener(){},querySelector:s=>nodes[s]??={focus:()=>{on=s;},value:s==='[name=issue]'?/name="issue"[^>]* value="([^"]*)"/.exec(dialog.innerHTML)[1]:'',classList:{add(){}}},setAttribute(){}};
      const {openEvidence}=await loadPart(new URL(room+'/',import.meta.url),'evidence.js',{NONE:'쟁점 없음',EVIDENCE_TEXT,document:{querySelector:()=>null,createElement:()=>dialog,body:{append(){}}},matchMedia:()=>({matches:fine})});
      await openEvidence({room:'9999',store:{evidenceRows:async()=>[]},toast:noop,live:()=>true,source:{kind:'판결',cite:'시험 법원 2090가1',issue},confirm:noop}); return on;
    };
    assert.deepEqual([await at(true,''),await at(false,''),await at(true,'가상 쟁점')],['[name=issue]','[type=submit]','[type=submit]']);
  });
  test(room+' 메모에 담기: what is typed on while it is being kept stays in the window, and goes over the same row, under the issue it has then',async()=>{
    const nodes={}, said=[], rows=[], dialog={isConnected:true,append:noop,showModal(){this.open=true;},close(){this.open=false;},dispatchEvent:noop,addEventListener:noop,setAttribute:noop,removeAttribute:noop,querySelector:s=>nodes[s]??={focus:noop,value:'',classList:{add:noop}}};
    const {openEvidence}=await loadPart(new URL(room+'/',import.meta.url),'evidence.js',{NONE:'쟁점 없음',EVIDENCE_TEXT,document:{querySelector:()=>null,createElement:()=>dialog,body:{append:noop}},matchMedia:()=>({matches:true})});
    const saveEvidence=async(_,[row],gone)=>{ const at=r=>rows.findIndex(x=>x.issue===r.issue); for(const r of [...gone,row]) assert.equal(rows[at(r)]?.rev||'',r.rev);
      for(const r of gone) rows.splice(at(r),1); const saved={...row,rev:'v'+(rows.n=(rows.n||0)+1)}; rows.splice(at(row)<0?rows.length:at(row),1,saved); return [saved]; };
    await openEvidence({room:'9999',store:{evidenceRows:async()=>[],saveEvidence},toast:m=>said.push(m),live:()=>true,source:{kind:'판결',cite:'시험 법원 2090가1'},confirm:noop});
    const press=()=>nodes.form.onsubmit({preventDefault:noop}), kept=()=>rows.map(r=>[r.issue,r.memo]), words=dialog.querySelector('[name=memo]'), issue=dialog.querySelector('[name=issue]');
    words.value='첫 문장'; let sent=press(); words.value='첫 문장과 보충'; await sent; assert.deepEqual([dialog.open,said,kept()],[true,[],[['쟁점 없음','첫 문장']]]);
    sent=press(); issue.value='비례 원칙'; await sent; assert.deepEqual([dialog.open,kept()],[true,[['쟁점 없음','첫 문장과 보충']]]);
    await press(); assert.deepEqual([dialog.open,said,kept()],[false,['메모 ‘비례 원칙’에 담았습니다'],[['비례 원칙','첫 문장과 보충']]]);
  });
  test(room+' encrypted backup is randomized, authenticated, room-bound and schema checked',async()=>{
    const password='fixture-only';
    const part=rows=>({format:'0128-reading-memos',version:1,room,documents:[],evidence:rows});
    const a=await seal(room,[part([review])],password), b=await seal(room,[part([review])],password);
    const bytes=Buffer.from(await a.arrayBuffer());
    assert.ok(!bytes.includes(Buffer.from(review.memo)));
    assert.ok(!bytes.equals(Buffer.from(await b.arrayBuffer())));
    assert.deepEqual([await isSealed(a),await isSealed(new Blob(['{}']))],[true,false]);
    assert.deepEqual(await unseal(a,password),{room,parts:[JSON.parse(JSON.stringify(part([review])))]});
    await assert.rejects(unseal(a,'invalid'));
    bytes[bytes.length-1]^=1;
    await assert.rejects(unseal(new Blob([bytes]),password));
    assert.equal(validateRows([review])[0].rev,undefined);
    assert.throws(()=>validateRows([review,review]));
    assert.throws(()=>validateRows([{...review,stage:7}]));
    // the longest text, a memo of no source and a copy come back whole; a text too long is refused, not cut
    const kinds=[{...review,memo:'가'.repeat(EVIDENCE_TEXT)},{...review,kind:'메모',cite:'출처 없는 메모',identity:'m1'},{...review,identity:review.identity+' 사본 1'}];
    assert.deepEqual(validateRows(kinds).map(r=>[r.kind,r.identity,r.memo]),kinds.map(r=>[r.kind,r.identity,r.memo]));
    assert.throws(()=>validateRows([{...review,memo:'가'.repeat(EVIDENCE_TEXT+1)}]));
  });
}
