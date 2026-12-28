// The Log's writing window and its list: Back, 실행 취소, photographs, notes, the parts of the list and 검색 — the code itself,
// from source and from the shipped build, on a page of a few nodes.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const server=Function(read('site/shelf-server/worker.js').replace('export default {','const worker = {')+';return {logExcerpt}')();
const tick=()=>new Promise(r=>setImmediate(r));

// as much of a page as the editor's lines and a post's paragraphs need
class N{
  constructor(name,data=''){const text=name==='#text';Object.assign(this,{nodeName:text?name:name.toUpperCase(),nodeType:text?3:1,data,childNodes:[],parentNode:null,dataset:{},className:'',on:{},style:{}})}
  get tagName(){return this.nodeName}
  get textContent(){return this.nodeType===3?this.data:this.childNodes.map(n=>n.textContent).join('')}
  get children(){const all=()=>this.childNodes.filter(n=>n.nodeType===1);return {*[Symbol.iterator](){for(let i=0;i<all().length;i++)yield all()[i]}}}
  get firstElementChild(){return [...this.children][0]||null}
  get lastChild(){return this.childNodes.at(-1)||null}
  get at(){return this.parentNode?this.parentNode.childNodes.indexOf(this):-1}
  get nextSibling(){return this.parentNode?.childNodes[this.at+1]||null}
  get previousSibling(){return this.parentNode?.childNodes[this.at-1]||null}
  get isConnected(){let n=this;while(n.parentNode)n=n.parentNode;return !!n.page}
  get classList(){const has=()=>this.className.split(' ').filter(Boolean);return {add:(...c)=>{this.className=[...new Set([...has(),...c])].join(' ')},remove:(...c)=>{this.className=has().filter(x=>!c.includes(x)).join(' ')}}}
  put(ref,ns){ns=ns.map(x=>x instanceof N?x:new N('#text',x));while(ns.includes(ref))ref=ref.nextSibling;for(const n of ns){n.remove();this.childNodes.splice(ref?ref.at:this.childNodes.length,0,n);n.parentNode=this}return this}
  append(...ns){return this.put(null,ns)}
  after(...ns){this.parentNode.put(this.nextSibling,ns)}
  before(...ns){this.parentNode.put(this,ns)}
  insertBefore(n,ref){if(ref)ref.before(n);else this.append(n)}
  remove(){if(this.parentNode)this.parentNode.childNodes.splice(this.at,1);this.parentNode=null}
  replaceChildren(...ns){[...this.childNodes].forEach(n=>n.remove());this.append(...ns)}
  contains(n){while(n&&n!==this)n=n.parentNode;return !!n}
  get same(){return JSON.stringify([this.nodeName,this.data,this.className,this.dataset,this.childNodes.map(n=>n.same)])}
  isEqualNode(n){return n.same===this.same}
  cloneNode(){const c=new N(this.nodeName,this.data);c.className=this.className;c.dataset={...this.dataset};return c.append(...this.childNodes.map(n=>n.cloneNode(true)))}
  matches(sel){return sel.split(',').some(s=>{const [t,...c]=s.trim().split('.');return (!t||t===this.nodeName.toLowerCase())&&c.every(x=>this.className.split(' ').includes(x))})}
  all(){return this.childNodes.flatMap(n=>[n,...n.all()])}
  querySelector(q){return (q==='a[href]'?this.all().find(n=>n.nodeName==='A'):/hr\.b-hr/.test(q)?this.childNodes.filter(n=>n.nodeName==='HR').at(-1):null)||null}
  addEventListener(k,f){this.on[k]=f}
  getBoundingClientRect(){return {top:0}}
  focus(){}
}
const el=(name,cls,...kids)=>{const n=new N(name);n.className=cls;return n.append(...kids)};
const line=(t='',k)=>{const d=el('div','',...(t?[t]:[]));if(k)d.dataset.k=k;return d};
const photo=key=>{const f=el('figure','ed-fig');f.dataset.key=key;return f};
const page=(...kids)=>{const p=el('div','',...kids);p.page=true;return p};
const words=ed=>ed.childNodes.map(n=>n.nodeName==='FIGURE'?n.dataset.key+(n.dataset.s||''):(n.dataset.k?n.dataset.k+':':'')+n.textContent);

// a tab's history: entries with a state and an address, a step told to the page as popstate
function tab(search=''){
  const location={pathname:'/log/',search},listen={},E=[{s:null,u:search}],t={location,listen,E,i:0,out:false,
    addEventListener(k,f,o){(listen[k]??=[]).push({f,once:o?.once})},
    slow:null,history:{get state(){return E[t.i].s},
      pushState(s,_,u){E.length=++t.i;E.push({s,u:u??E[t.i-1].u});t.look()},replaceState(s,_,u){E[t.i]={s,u:u??E[t.i].u};t.look()},
      back(){this.go(-1)},go(n){if(t.slow){t.slow.push(n);return}t.i+=n;if(!E[t.i]){t.out=true;return}t.look();for(const l of [...listen.popstate||[]]){if(l.once)listen.popstate.splice(listen.popstate.indexOf(l),1);l.f()}}},
    look(){const u=E[t.i].u;location.search=u.includes('?')?u.slice(u.indexOf('?')):''}};
  return t;
}

for(const dir of ['site/log','../log']){
  const js=read(dir+'/log.js'),refs=read(dir+'/references.js'),html=read(dir+'/index.html'),css=/<style>([^]*)<\/style>/.exec(html)?.[1]??read(dir+'/log.css');
  const cut=(src,a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return src.slice(i,j)},section=(a,b)=>cut(js,a,b);
  const run=(env,body,ret)=>new Function(...Object.keys(env),body+'\nreturn {'+ret+'}')(...Object.values(env));
  const it=(name,f)=>test(dir+' '+name,f);

  it('Back closes the window on top as its 닫기 does and the page under it stays; with none open it goes back as ever',()=>{
    const t=tab(),sheets=[],asked=[],routed=[],open=(name,shuts)=>{const s={back(){asked.push(name);if(shuts)sheets.splice(sheets.indexOf(s),1)}};sheets.push(s);return s};
    const document={querySelectorAll:()=>[...sheets]};
    t.history.pushState({i:1},'','?p=one');t.history.pushState({i:2},'','?p=two');
    run({document,window:t,history:t.history,params:()=>({}),shutFind(){},viewerAgain:()=>false,saveSpot(){},route(){routed.push(t.location.search)}},
      'let hereAt=2,vw=null,shownId="",returning=false;'+section('const topSheet =','let watcher =')+section('let stayAt =','(async'),'');
    open('editor',false);t.history.back();
    assert.deepEqual([asked,routed,t.i,t.location.search],[['editor'],[],2,'?p=two']);
    t.history.back();assert.deepEqual([asked.length,t.i],[2,2]);                                  // (not closed: asked again)
    open('password',true);t.history.go(-2);assert.deepEqual([asked.at(-1),sheets.length,t.i],['password',1,2]);
    sheets.length=0;t.history.back();assert.deepEqual([asked.length,routed,t.i],[3,['?p=one'],1]);
  });
  it('on Android the browser hands Back to the window on top, whatever is asked first, and the history is not touched',()=>{
    const sheets=[],made=[],window={CloseWatcher:true},CloseWatcher=class{constructor(){made.push(this)}destroy(){this.gone=true}};
    const f=run({window,CloseWatcher,document:{querySelectorAll:()=>[...sheets]}},section('const topSheet =','function sheet('),'watchBack');
    const asked=[],stays={back(){asked.push('stays')}},shuts={back(){asked.push('shuts');sheets.pop();f.watchBack()}};
    sheets.push(stays);f.watchBack();f.watchBack();assert.equal(made.length,1);
    sheets.push(shuts);f.watchBack();const back=()=>made.at(-1).onclose();
    back();assert.deepEqual([asked,made.length],[['shuts'],2]);
    back();back();assert.deepEqual([asked,made.length],[['shuts','stays','stays'],4]);            // (kept open: heard again)
    sheets.length=0;f.watchBack();assert.ok(made.at(-1).gone);
    window.CloseWatcher=undefined;sheets.push(stays);f.watchBack();assert.equal(made.length,4);
  });
  it('leaving the Log is asked about only while there are words not saved, and they are kept first',()=>{
    let worth=true,kept=0,left=0;const e={preventDefault(){left++}};
    let photo=false;const {leave,over}=run({worth:()=>worth,snap:()=>({}),keep(){kept++},notUp:()=>photo},'let done=false;'+section('const leave =','let coverKey ='),'leave,over(){done=true}');
    leave(e);assert.deepEqual([kept,left],[1,1]);worth=false;leave(e);assert.equal(left,1);photo=true;leave(e);assert.equal(left,2);   // (a photograph going up, alone)
    worth=true;over();leave(e);assert.equal(left,2);
    assert.match(js,/window\.addEventListener\('beforeunload',\s*leave\)/);assert.match(js,/window\.removeEventListener\('beforeunload',\s*leave\)/);
  });

  it('a passage from 1502 is told received once the window is open, not when it could not be; a mute list of locks holds nothing up',async()=>{
    const key='research-'+'0a'.repeat(16),bring=async opens=>{
      const told=[],said=[],kept={};let ch;
      const window={BroadcastChannel:true},BroadcastChannel=class{constructor(){ch=this}postMessage(m){told.push(m);if(m==='ready')this.onmessage({data:{text:'옮긴 말',source:'가상 논문, 3면'}})}close(){told.push('closed')}};
      await run({window,BroadcastChannel,location:{hash:'#'+key,pathname:'/log/',search:''},history:{replaceState(){}},document:{documentElement:{classList:{add(){}}}},sessionStorage:{setItem(k,v){kept[k]=v}},
        askPass:async()=>true,today:()=>'2026-12-23',toast:m=>said.push(m),editor:async(_,k,d)=>{await tick();assert.equal(told.length,1);if(!opens)throw Error('no');told.push(k+' '+d.body.split('\n')[0]+' '+d.private)}},
        section('async function researchImport(','async function editor('),'researchImport').researchImport();
      return {told,said};
    };
    assert.deepEqual(await bring(true),{told:['ready',key+' > 옮긴 말 true','received','closed'],said:[]});
    const no=await bring(false);assert.deepEqual(no.told,['ready','closed']);assert.equal(no.said.length,1);
    const held=query=>run({navigator:{locks:{query}},setTimeout:g=>setImmediate(g)},section('async function draftsHeld(','function draftSweep('),'draftsHeld').draftsHeld();
    assert.deepEqual([...await held(async()=>({held:[{name:'a'}]}))],['a']);assert.equal((await held(()=>new Promise(()=>{}))).size,0);
  });

  it('D04 #new=private asks the owner password, strips the fragment, then opens a new composer private from the start; a cancelled or other visitor stays on public /log/',async()=>{
    const entry=cut(js,'let entering = false','async function editor(');
    const open=async(yes,hash='#new=private')=>{const got={own:[],step:{},store:{},editor:[],said:[]};
      const f=run({location:{hash,pathname:'/log/',search:''},history:{replaceState:(s,a,u)=>{got.replaced=u}},askPass:async(w)=>{got.ask=w;return yes},
        document:{documentElement:{classList:{add:(c)=>got.own.push(c)}},querySelector:()=>null},sessionStorage:{setItem:(k,v)=>{got.store[k]=v}},editor:async(...a)=>{got.editor.push(a)},toast:m=>got.said.push(m)},
        entry,'privateEntry');
      got.result=await f.privateEntry();return got;};
    const a=await open(true);
    assert.deepEqual([a.result,a.replaced,a.ask,a.own,a.store['log:tools'],a.editor], [true,'/log/','글쓰기',['own'],'1',[[null,'',null,true]]]);
    const b=await open(false);
    assert.deepEqual([b.result,b.replaced,b.ask,b.own,b.editor], [false,'/log/','글쓰기',[],[]]);assert.equal(b.store['log:tools'],undefined);   // (취소: nothing opened, no author tools)
    const c=await open(true,'#part-xyz');
    assert.deepEqual([c.result,c.replaced,c.ask,c.editor], [false,undefined,undefined,[]]);   // (any other fragment: not this way in)
    assert.match(js,/window\.addEventListener\('hashchange',\s*privateEntry\)/);assert.match(js,/researchImport\(\);\s*privateEntry\(\);/);
  });

  it('D04 switching an already private writing to public asks once more and 취소 puts 비공개 back; a 1502 note keeps its own question at 올리기',async()=>{
    const i=js.indexOf("$('f-priv').addEventListener('change'");assert.ok(i>=0);
    const m=/document\.addEventListener\('visibilitychange',\s*vis\);/.exec(js.slice(i));assert.ok(m);
    const src=js.slice(i,i+m.index);
    const toggle=async(rk,checked,yes)=>{const priv={checked,asked:[],dirty:0,checkpoint:0,addEventListener(t,f){this.fn=f}};
      run({$:(id)=>id==='f-priv'?priv:{},ask:async(...a)=>{priv.asked.push(a);return yes},dirty(){priv.dirty++},checkpoint(){priv.checkpoint++}},
        `let researchKey=${JSON.stringify(rk)},done=false;\n`+src,'');
      await priv.fn();return priv;};
    let t=await toggle('',false,true);
    assert.deepEqual([t.checked,t.dirty,t.checkpoint,t.asked.length], [false,1,1,1]);
    assert.deepEqual(t.asked[0].slice(0,3), ['공개로 바꾸기','비공개로 쓰던 글을 누구나 볼 수 있게 공개로 바꿔요.','공개로 바꾸기']);
    t=await toggle('',false,false);
    assert.deepEqual([t.checked,t.dirty,t.checkpoint,t.asked.length], [true,0,0,1]);   // (취소: 비공개로 돌아가고 공개로 남는 것은 없다)
    t=await toggle('research-'+'0a'.repeat(16),false,false);
    assert.deepEqual([t.checked,t.dirty,t.checkpoint,t.asked.length], [false,1,1,0]);   // (1502 노트는 올리기에서 따로 묻는다)
    t=await toggle('',true,false);
    assert.deepEqual([t.checked,t.dirty,t.checkpoint,t.asked.length], [true,1,1,0]);   // (비공개로 두는 것은 묻지 않는다)
    assert.match(js,/researchKey && !\$\('f-priv'\)\.checked &&\s*\(!await ask\('연구노트 공개'/);   // (the note's own question at 올리기 remains)
  });

  it('D07 closing the writing window lets go of both visualViewport listeners at once; height still follows while open',()=>{
    const i=js.search(/const vv = window\.visualViewport;\s*if\s*\(vv && matchMedia/);assert.ok(i>=0);
    const j=js.indexOf("$('f-save').addEventListener",i);assert.ok(j>i);
    const vvCode=js.slice(i,j);
    const setup=()=>{const live={resize:new Set(),scroll:new Set()};
      const vv={height:612,offsetTop:40,addEventListener(t,f){live[t].add(f)},removeEventListener(t,f){live[t].delete(f)}};
      const sheet={el:{isConnected:true,style:{}}};
      const f=run({window:{visualViewport:vv},matchMedia:()=>({matches:true}),s:sheet,live,sheet},'let stopFit=()=>{};'+vvCode,
        'stop:()=>stopFit(),fit:()=>[...live.resize][0](),sizes:()=>[live.resize.size,live.scroll.size],style:()=>[sheet.el.style.height,sheet.el.style.top]');
      return {f,live,sheet};};
    const a=setup();assert.deepEqual([a.f.sizes(),a.f.style()],[[1,1],['612px','40px']]);
    a.f.fit();assert.deepEqual(a.f.sizes(),[1,1]);   // (while open, the fit keeps the window on the keyboard's view)
    a.f.stop();assert.deepEqual(a.f.sizes(),[0,0]);   // (closed: both let go at once, same fit reference)
    const b=setup();b.sheet.el.isConnected=false;b.f.fit();assert.deepEqual(b.f.sizes(),[0,0]);   // (a late event after the sheet has gone lets go too)
    assert.match(js,/s\.onclose\s*=\s*\(\)\s*=>\s*\{\s*stopFit\(\);/);
    assert.match(js,/stopFit\s*=\s*\(\)\s*=>\s*\{\s*vv\.removeEventListener\('resize',\s*fit\);\s*vv\.removeEventListener\('scroll',\s*fit\);\s*\};/);
  });

  it('D13 the header’s LOG and the foot’s 0128. keep their visible words in the accessible name',()=>{
    const barLabel=post=>{const home={attrs:{},href:'',setAttribute(k,v){this.attrs[k]=v},querySelector:()=>home.span,span:{textContent:''}};
      const f=run({bar:{classList:{toggle(){},remove(){}}},home,document:{getElementById:()=>({textContent:''})},onScroll(){},releaseCards(){}},section('function setBar(','function spotKey('),'setBar');
      f.setBar(post);
      return {text:home.span.textContent,aria:home.attrs['aria-label'],href:home.href};};
    const post=barLabel({title:'제목'}),list=barLabel(null);
    assert.deepEqual([post.text,post.aria,post.href],['LOG','LOG · 목록으로','./']);
    assert.deepEqual([list.text,list.aria,list.href],['안요환','안요환 홈으로','/ko/']);
    assert.ok(post.aria.includes(post.text)&&list.aria.includes(list.text));
    assert.match(html,/<a class="foot-home" href="\/ko\/" aria-label="0128\. 안요환 홈으로">0128<i>\.<\/i><\/a>/);
  });

  function offered(waits,typed='',full,notUp,yes=true){   // (a writing window beside drafts that wait, with words typed in it or none)
    const at={'f-title':{value:typed}},kept={},asked=[],gone=[],freed=[],$=id=>at[id]??={focus(){}};let n=0;
    const rows=waits.map(w=>{const bs=[{},...(w[2]?[]:[{}])].map(b=>Object.assign(b,{addEventListener(_,f){b.press=f},focus(){}}));return {bs,querySelectorAll:()=>bs,remove(){this.gone=true},get isConnected(){return !this.gone},querySelector:()=>bs[0]}});
    const all=new Set(),more=waits[2]?{parentNode:{classList:all},addEventListener(_,f){more.press=f},remove(){more.gone=true}}:null;all.add=Set.prototype.add;
    const el={dataset:typed?{dirty:'1'}:{},querySelectorAll:()=>rows,querySelector:q=>q==='.dr-more'?more:rows.find(r=>!r.gone)?.bs[0]},no=()=>{},said=[];
    const f=run({$,s:{el},post:null,isNew:true,waits,ask:async(t,x)=>{asked.push(x);return yes},named:t=>`‘${t}’ `,draftName:d=>d.title,draftRead:k=>!gone.includes(k),worth:d=>!!d.title,draftSlot:()=>'new~'+ ++n,draftHold:k=>()=>freed.push(k),draftDrop:k=>gone.push(k),save(k,t){if(!full)kept[k]=t.title;return !full},
      ed:{focus(){},querySelectorAll:q=>q==='.ed-fig:not([data-key])'&&notUp?[1]:[]},caretIn:no,toast:m=>said.push(m),text:no,curCover:no,syncChips:no,growT:no,dirty:no,fill:no},"let done=false,did='new~0',id='fresh',sent=false,lost=null,free=draftHold(did),rev='',researchKey='',coverKey='',stretch='t';const undos=[1,2],redos=[3],keep=()=>save(did,snap());"+
      section('const snap =','const status =')+section('const cards =','const closeAsk ='),'undos,redos,now:()=>[did,researchKey],post:()=>[id,sent&&!!lost],take,snap');
    return {rows,more,all,kept,gone,freed,asked,said,at,title:()=>at['f-title'].value,...f};
  }
  it('every draft waiting has its row: one thrown away is that one alone, one taken up lets no word go and is where 실행 취소 ends',async()=>{
    const d=title=>({title,body:'본문',saved:1}),note='research-'+'0a'.repeat(16),w=offered([['new~a',d('하나')],['new~b',d('둘')],[note,d('셋')]],'막 쓴 말'),[a,b,c]=w.rows;
    const kept=offered([['new~a',d('하나')]],'',false,false,false);await kept.rows[0].bs[1].press();assert.deepEqual([kept.gone,kept.asked,!!kept.rows[0].gone],[[],['‘하나’ 초안을 버려요. 되돌릴 수 없어요.'],false]);   // (취소: it waits on)
    await a.bs[1].press();assert.deepEqual(w.gone,['new~a']);assert.equal(w.title(),'막 쓴 말');
    c.bs[0].press();
    assert.deepEqual(w.kept,{'new~0':'막 쓴 말','new~1':'셋'});assert.deepEqual(w.freed,['new~0']);assert.deepEqual(w.gone,['new~a',note]);
    assert.deepEqual([w.title(),w.undos.length,w.redos.length,...w.now()],['셋',0,0,'new~1',note]);          // (a note from 1502 is asked about before it is made public)
    assert.equal(w.snap().note,note);const n=offered([['new~c',{...d('셋'),note}],['new~d',d('넷')]]);n.rows[0].bs[0].press();assert.deepEqual(n.now(),['new~0',note]);   // (nor forgotten when it waits again)
    const q=offered([['new~a',d('하나')]],'막 쓴 말');q.at['f-save']={disabled:true};q.rows[0].bs[0].press();assert.deepEqual([q.title(),q.gone,q.said],['막 쓴 말',[],['저장 중입니다. 잠시만 기다려 주세요.']]);
    const z=offered([['new~a',d('하나')]]);z.rows[0].bs[0].press();assert.deepEqual([z.kept,z.freed,z.gone],[{'new~0':'하나'},[],['new~a']]);
    const o=offered([['new~a',d('하나'),true]]);o.rows[0].bs[0].press();assert.deepEqual([o.kept,o.gone,o.rows[0].bs.length],[{'new~0':'하나'},[],1]);   // (open in another tab: a copy, that one's left alone)
    const f=offered([['new~a',d('하나')]],'막 쓴 말',true);f.rows[0].bs[0].press();assert.deepEqual([f.title(),f.gone],['막 쓴 말',[]]);   // (no room to keep what was typed: nothing is changed)
    const {draftName}=run({firstWords:x=>x||''},section('const draftName =','const keysIn ='),'draftName');
    assert.deepEqual([{title:' 제목 ',body:'본문'},{body:'첫 문장.'},{}].map(draftName),['제목','첫 문장.','제목 미정']);
    const shown=waits=>Function('waits','esc','draftName','mdLabel','return `'+section('${waits.map(','<div class="row2')+'`')(waits,x=>x,x=>x.title,()=>'12월 22일').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
    assert.deepEqual([[],[['',d('하나')]],[['',d('하나')],['',d('둘'),true]]].map(shown),['','쓰던 글이 있어요 · 12월 22일 이어 쓰기 버리기','하나 · 12월 22일 이어 쓰기 버리기 둘 · 12월 22일 · 다른 탭 이어 쓰기']);
  });
  it('more than two drafts: the rest wait under one button that says how many, and goes when there are none behind it',async()=>{
    const d=title=>({title,body:'본문',saved:1}),w=offered(['하나','둘','셋','넷'].map((t,i)=>['new~'+'abcd'[i],d(t)]));
    await w.rows[0].bs[1].press();assert.equal(w.more.textContent,'초안 1개 더 보기');assert.ok(!w.more.gone);
    await w.rows[1].bs[1].press();assert.ok(w.more.gone);
    const o=offered(['하나','둘','셋'].map((t,i)=>['new~'+'abc'[i],d(t)]));o.more.press();assert.deepEqual([o.all.has('all'),o.more.gone],[true,true]);
    const t=offered(['하나','둘','셋'].map((t,i)=>['new~'+'abc'[i],d(t)]));t.rows[1].bs[0].press();assert.deepEqual([t.more.gone,t.rows.every(r=>r.gone),t.title()],[true,true,'둘']);
  });
  it('a draft sent once without an answer goes on as that same post, never as a second one; a copy of one another window has is its own',async()=>{
    const d={title:'보낸 글',id:'sentonce01'},up=(row,gone)=>{const w=offered([row]);if(gone)w.gone.push(row[0]);w.rows[0].bs[0].press();return w.post()};
    assert.deepEqual([up(['new~a',d]),up(['new~a',d,true]),up(['new~a',d],true),up(['new~a',{title:'처음'}])],[['sentonce01',true],['fresh',false],['fresh',false],['fresh',false]]);
    const w=offered([]);w.take(['',d]);assert.deepEqual(w.post(),['sentonce01',true]);                       // (a note from 1502, asked about before the window opened)
  });
  it('the question before something is lost: its yes takes no press in the first moment, wherever it falls; a second question is never put over it',async()=>{
    let at=0,shut=0,s;const btn=()=>({on:{},addEventListener(t,f){this.on[t]=f},focus(){}}),x=btn(),y=btn();
    const f=run({Date:{now:()=>at},esc:x=>x,sheet:()=>s={el:{setAttribute(){},addEventListener(){},querySelectorAll:()=>[x,y]},close(){shut++;s.onclose()}}},section('let asking = false','const askGone'),'ask');
    let no=f.ask('영구 삭제','…','영구 삭제');assert.equal(await f.ask('또','',''),false);at=200;y.on.click();assert.equal(shut,0);x.on.click();assert.equal(await no,false);
    const yes=f.ask('영구 삭제','…','영구 삭제');at+=700;y.on.click();assert.equal(await yes,true);
  });
  it('a photograph not up yet is in no draft: that is said before the window is closed or another draft taken up',async()=>{
    const no=offered([['new~a',{title:'하나'}]],'막 쓴 말',false,true,false);await no.rows[0].bs[0].press();assert.deepEqual([no.title(),no.asked],['막 쓴 말',['아직 올라가지 않은 사진 1장이 사라져요. 되돌릴 수 없어요.']]);
    const yes=offered([['new~a',{title:'하나'}]],'막 쓴 말',false,true);await yes.rows[0].bs[0].press();assert.equal(yes.title(),'하나');
    const closing=async(notUp,secret,done=false,words=true,room=true)=>{const asked=[];let shut=0;await run({s:{el:{dataset:{dirty:'1'}},close(){shut++}},saving:false,done,snap:()=>({private:secret}),worth:()=>words,keep:()=>words&&room,ask:async(t,x)=>!asked.push(x),notUp:()=>+notUp},section('const closeAsk =','const vis ='),'closeAsk').closeAsk();assert.equal(shut,asked.length?0:1);return asked[0]};
    assert.deepEqual([await closing(true),await closing(false),await closing(false,true)],['아직 올라가지 않은 사진 1장이 사라져요. 되돌릴 수 없어요.','쓰던 내용은 이 기기에 초안으로 남아요.','쓰던 내용은 초안으로 남아요. 비공개 초안은 이 탭을 닫으면 사라져요.']);
    assert.deepEqual([await closing(true,false,false,false),await closing(false,false,false,false),await closing(true,false,false,true,false)],['아직 올라가지 않은 사진 1장이 사라져요. 되돌릴 수 없어요.',undefined,'임시저장에 실패했어요. 닫으면 쓰던 내용이 사라지고, 되돌릴 수 없어요.']);   // (a photograph alone; nothing at all; no room for the words)
    assert.equal(await closing(true,false,true),undefined);                                                // (closed or saved already, pressed again as it fades: nothing to ask)
  });
  it('수정 opens the post as it stands now, come with the key, not as this page has kept it',async()=>{
    const press=async(kept,ok=true)=>{const did=[];let f;run({post:{id:'a',rev:'r1',body:'어제'},askPass:async(_,id)=>{did.push('asked '+id);return ok},keptPost:()=>kept,drawPost:p=>did.push('drawn '+p.body),editor:p=>did.push('editor '+p.body),
      document:{getElementById:()=>({addEventListener(_,g){f=g},focus(){did.push('focus')}})}},section("document.getElementById('edit').addEventListener('click'","document.getElementById('del')"),'');await f();return did};
    assert.deepEqual(await press({id:'a',rev:'r2',body:'오늘'}),['asked a','drawn 오늘','focus','editor 오늘']);assert.deepEqual(await press({id:'a',rev:'r1',body:'어제'}),['asked a','editor 어제']);
    assert.deepEqual(await press(null),['asked a','editor 어제']);assert.deepEqual(await press(null,false),['asked a']);
  });
  it('a post put in the trash leaves the words waiting for it on this device: brought back, it has them; 영구 삭제 of the post lets them go',async()=>{
    const press=async (how,sure=true)=>{let f;const held=['p~a','p~b'],env={askGone:async()=>sure,post:{id:'p'},posts:[],askPass:async()=>true,askDelete:async()=>how,ownCall:async()=>{if(!sure)throw Error('nothing goes before the yes')},dropPost(){},draftSlots:()=>[...held],draftDrop:k=>held.splice(held.indexOf(k),1),keepListO(){},toast(){},go(){},fail(e){throw e},
      document:{getElementById:()=>({addEventListener(_,g){f=g}})}};run(env,section("document.getElementById('del').addEventListener('click'",'function focusTitle(').replace(/\}\s*(\/\/.*\s*)*$/,''),'');await f();return held};
    assert.deepEqual(await press('trash'),['p~a','p~b']);assert.deepEqual(await press('purge'),[]);assert.deepEqual(await press('purge',false),['p~a','p~b']);
  });
  it('영구 삭제 in 휴지통 leaves the words waiting for the post, which may stand again; one put back elsewhere is said to stand, and 휴지통 and the list are read again',async()=>{
    const go=async (refused,sure=true)=>{
      const node=()=>({on:{},addEventListener(k,f){this.on[k]=f},classList:{add(){}},querySelectorAll:()=>[]}),del=node(),li={...node(),dataset:{id:'p'},querySelector:q=>q==='[data-d]'?del:node()},body={...node(),querySelectorAll:()=>[li]};
      const asked=[],said=[],held=['p~a'],env={sheet:()=>({el:{querySelector:q=>q==='.bin-body'?body:q==='.bin-art'?{firstChild:node()}:node()},close(){}}),basket:()=>'',ICON:{},esc:x=>x,tie:x=>x,goneOn:()=>'',leftPill:()=>'',askGone:async x=>{if(!sure)said.push(x.title);return sure},params:()=>({}),
        ownCall:async(_,path,o)=>{asked.push((o?.method||'GET')+' '+path);if(refused&&o)throw {status:409};return {posts:[{id:'p',title:'글',until:1}]}},
        draftSlots:()=>[...held],draftDrop:k=>held.splice(held.indexOf(k),1),loadList:async()=>{asked.push('list');return true},refreshVisibleList(){asked.push('drawn')},toast:t=>said.push(t),fail(e){throw e},setTimeout:f=>f()};
      await run(env,section('async function trashSheet(','const toBlob ='),'trashSheet').trashSheet();await tick();await del.on.click();await tick();return {asked,said,held}};
    assert.deepEqual(await go(false,false),{asked:['GET /log/trash'],said:['글'],held:['p~a']});   // (취소: it stays there)
    assert.deepEqual(await go(false),{asked:['GET /log/trash','DELETE /log/trash/p','GET /log/trash'],said:['영구 삭제했어요'],held:['p~a']});
    const r=await go(true);assert.deepEqual([r.said,r.held],[['같은 글이 이미 목록에 있어요'],['p~a']]);assert.deepEqual([...r.asked].sort(),['DELETE /log/trash/p','GET /log/trash','GET /log/trash','drawn','list']);
  });
  it('a 저장 refused for its length or its date says so, not that a photograph is too big or to try again later',()=>{
    const {fail}=run({toast(){}},section('async function fail(','let tt = 0;'),'fail'),said=e=>{const where={};fail(e,where);return where.textContent};
    assert.equal(said({status:413}),'글이 너무 길어요');
    assert.equal(said({status:400,data:{error:'bad_date'}}),'날짜를 골라 주세요');   // (0202년, a year typed half-way)
  });
  it('two quick presses in one place are one: what has come under the finger since the first does not take the second',()=>{
    let f,took;run({addEventListener(k,g,capture){assert.equal(k+capture,'clicktrue');f=g}},section('let pressed =','home.addEventListener('),'');
    const on=name=>({closest(){return name==='text'?null:this}}),press=(target,t,x=100,detail=1)=>{took=true;const stop=()=>{took=false};f({target,timeStamp:t,clientX:x,clientY:50,detail,preventDefault:stop,stopImmediatePropagation:stop});return took};
    const [write,scrim,row,next]=['글쓰기','text','버리기','버리기'].map(on);
    assert.deepEqual([press(write,0),press(scrim,120),press(scrim,300),press(scrim,900)],[true,false,false,true]);      // (the box stays open; pressed on purpose later, it shuts)
    assert.deepEqual([press(row,2000),press(next,2150),press(next,3000)],[true,false,true]);
    assert.deepEqual([press(row,5000),press(row,5100),press(row,5200)],[true,true,true]);                             // (앞으로 pressed on and on)
    assert.deepEqual([press(row,7000),press(next,7100,200),press(write,7150,0,0)],[true,true,true]);                    // (another place; a key's)
    const label={closest(){return this}};assert.deepEqual([press({closest:()=>label},9000),press({closest:()=>label},9000)],[true,true]);   // (비공개: the label's press, then its box's)
  });
  function writing(...kids){
    const ed=page(...kids),keys={},s={el:page()},clock={t:1e6},document={activeElement:ed,addEventListener:(k,f)=>{keys[k]=f}},at={r:null};
    const f=run({ed,s,document,Date:{now:()=>clock.t},getSelection:()=>({rangeCount:0}),topSheet:()=>s.el,topAt:()=>null,posAt:()=>null,kind:n=>n.nodeType!==1?'':n.nodeName==='FIGURE'?'img':n.dataset.k||'',
      view:{hidden:true},syncCovers(){},sizeClose(){},dirty(){},syncFmt(){},inSight(){}},'let lastR=null,coverKey="";'+section('const undos =','const selLines ='),'mark,typed(){left=JSON.stringify(spots())},cover:k=>coverKey=k,covered:()=>coverKey');
    const press=(key,o={})=>{let own=false;keys.keydown({ctrlKey:true,key,code:'',preventDefault(){own=true},...o});return own};
    const menu=(target,inputType='historyUndo')=>{let own=false;s.el.on.beforeinput({inputType,target,preventDefault(){own=true}});return own};
    return {ed,clock,document,press,menu,...f};
  }
  it('실행 취소 takes back the last act, whichever it was, and 다시 실행 does it again',()=>{
    const w=writing(line('첫 줄'),line('둘째 줄')),[a]=w.ed.childNodes;
    w.mark();a.dataset.k='h';w.clock.t+=5000;w.mark();w.ed.childNodes[1].childNodes[0].data='붉은 줄';
    assert.ok(w.press('z'));assert.deepEqual(words(w.ed),['h:첫 줄','둘째 줄']);
    assert.ok(w.press('ㅋ',{code:'KeyZ'}));assert.deepEqual(words(w.ed),['첫 줄','둘째 줄']);     // (Hangul on the keys)
    w.press('z');w.press('y');assert.deepEqual(words(w.ed),['h:첫 줄','둘째 줄']);
    w.press('Z',{shiftKey:true});assert.deepEqual(words(w.ed),['h:첫 줄','붉은 줄']);
    w.press('y');assert.deepEqual(words(w.ed),['h:첫 줄','붉은 줄']);
  });
  it('a photograph taken out comes back the very same one, in its place, with its size and as the cover it was',()=>{
    const f=photo('a.jpg'),w=writing(line('위'),f,line('아래'));f.dataset.s='large';w.cover('a.jpg');
    w.mark();f.remove();w.cover('');
    w.mark();w.ed.childNodes[1].dataset.k='q';
    w.press('z');w.press('z');
    assert.deepEqual(words(w.ed),['위','a.jpglarge','아래']);assert.equal(w.ed.childNodes[1],f);assert.equal(w.covered(),'a.jpg');
    w.mark();f.dataset.s='small';w.press('z');assert.equal(f.dataset.s,'large');
  });
  it('letters typed on end are one step, a pause or a deletion begins the next, and one that changed nothing is passed over',()=>{
    const w=writing(line('')),d=w.ed.childNodes[0].append(''),t=d.childNodes[0],now=()=>w.ed.childNodes[0].textContent;
    const type=(s,k='t',ms=200)=>{w.clock.t+=ms;w.mark(k);w.ed.childNodes[0].childNodes[0].data=s;w.typed()};
    type('가');type('가나');type('가나다');type('가나다라','t',3000);type('가나다','d');type('가나','d');w.clock.t+=5000;w.mark();
    const back=[];for(let i=0;i<4;i++){w.press('z');back.push(now())}
    assert.deepEqual(back,['가나다라','가나다','','']);
    // (Hangul on an iPad: no composition, a letter taken out and its next form put in at once — typing, not deletion; a deletion stands)
    const p=writing(line('')),q=p.ed.childNodes[0].append('').childNodes[0];const put=(s,k='t',ms=150)=>{p.clock.t+=ms;p.mark(k);q.data=s;p.typed()};
    put('ㄱ');for(const [x,y] of [['','가'],['','간'],['가','가나'],['가','가난']]){put(x,'d');put(y,'t',8)}
    put('가','d',400);put('가다','t',400);const steps=[];for(let i=0;i<4;i++){p.press('z');steps.push(p.ed.textContent)}
    assert.deepEqual(steps,['가','가난','','']);
  });
  it('실행 취소 in the title stays the title\'s, and one meant for it never reaches the body, nor the other way round',()=>{
    const w=writing(line('본문')),title={matches:()=>true};
    w.mark();w.ed.childNodes[0].dataset.k='h';
    w.document.activeElement=title;assert.equal(w.press('z'),false);assert.equal(w.menu(title),false);assert.ok(w.menu(w.ed));
    assert.deepEqual(words(w.ed),['h:본문']);
    w.document.activeElement=w.ed;assert.ok(w.menu(title));assert.deepEqual(words(w.ed),['본문']);   // (the browser would have changed the title)
    assert.ok(w.menu(w.ed,'historyRedo'));assert.deepEqual(words(w.ed),['h:본문']);
  });
  it('every act in the body is set down before it is done',()=>{
    for(const [a,b] of [['function fmtBlock(','function addRule('],['function addRule(','function bold('],['function bold(','Object.values(fb)'],['function sizeRow(','const outside ='],['async function putPhotos(','async function upOne('],["ed.addEventListener('paste'","ed.addEventListener('dragstart'"]])
      assert.match(section(a,b),/\bmark\(\)/,a);
    assert.match(js,/ed\.addEventListener\('compositionstart',\s*\(e\)\s*=>\s*\{\s*if\s*\(e\.target === ed\)\s*mark\('t'\)/);assert.match(js,/'\.ed-x'\)\.addEventListener\('click',\s*\(\)\s*=>\s*\{\s*mark\(\)/);
    assert.match(js,/mark\(\);\s*coverKey\s*=\s*f\.dataset\.key/);
  });
  it('a photograph\'s × says so and offers it back: the very same one, where it was, once, whatever was typed meanwhile',async()=>{
    let sure=true;const taken=async(...kids)=>{
      const f=photo('a.jpg'),x=new N('button'),ed=page(...kids.map(k=>k===photo?f:k)),marks=[],said=[],view={hidden:true};f.querySelector=q=>q==='.ed-cap'?{value:''}:x;
      run({ask:async()=>sure,named:()=>'',f,ed,line,view,$:()=>({click(){view.hidden=true}}),mark(){marks.push(words(ed))},dirty(){},toast:(...a)=>said.push(a)},'let done=false;'+section("f.querySelector('.ed-x').addEventListener('click'",'return f;'),'');
      await x.on.click();return {ed,f,marks,said,view,back:said[0]?.[2]};
    };
    sure=false;const no=await taken(line('위'),photo,line());assert.deepEqual([words(no.ed),no.marks,no.said],[['위','a.jpg',''],[],[]]);sure=true;   // (취소: untouched)
    const w=await taken(line('위'),photo,line(),line('아래'));assert.deepEqual(words(w.ed),['위','아래']);assert.deepEqual(w.marks,[['위','a.jpg','','아래']]);assert.deepEqual(w.said[0].slice(0,2),['사진을 뺐어요','되돌리기']);
    w.ed.childNodes[1].childNodes[0].data='아래 더 씀';w.back();assert.deepEqual(words(w.ed),['위','a.jpg','','아래 더 씀']);assert.equal(w.ed.childNodes[1],w.f);
    w.back();assert.equal(w.ed.childNodes.length,4);assert.equal(w.marks.length,2);
    const z=await taken(line('위'),photo,line());z.view.hidden=false;z.back();assert.deepEqual([words(z.ed),z.view.hidden],[['위','a.jpg',''],true]);   // (pressed in the preview: back to the words, where it is seen)
  });

  it('되돌리기 goes with the window it is for',()=>{
    let shown=true;run({document:{querySelector:q=>q==='.toast button'?{parentNode:{classList:{remove(){shown=false}}}}:null}},section("document.querySelector('.toast button')","window.removeEventListener('pagehide'"),'');
    assert.equal(shown,false);assert.match(js,/done = true;\s*free\(\);[^\n]*\s*document\.querySelector\('\.toast button'\)/);
  });

  function putting(...kids){
    const ed=page(...kids),said=[],carets=[],marks=[],sent=[];
    const fig=()=>{const f=photo('');f.querySelector=()=>({});return f};
    const f=run({ed,fig,line,upTrack:p=>p,toast:m=>said.push(m),getSelection:()=>({rangeCount:0}),blockAt:n=>n,shrink:async x=>x,note:{},URL:{createObjectURL:()=>''},mark(){marks.push(1)},kind:n=>n.dataset.k||'',
      dirty(){},onSel(){},caretIn:(n,end)=>carets.push([n,end]),asLine:n=>n,upOne:async(f,x)=>{sent.push(x.name);f.dataset.key=x.name},upFailed(){}},section('async function putPhotos(','async function upOne('),'putPhotos');
    return {ed,said,carets,marks,sent,...f};
  }
  it('photographs go in one under another and the next words go under them all',async()=>{
    const w=putting(line('첫 문단.'));await w.putPhotos([{name:'a.jpg',type:'image/jpeg'},{name:'b.jpg',type:'image/jpeg'}]);
    assert.deepEqual(words(w.ed),['첫 문단.','a.jpg','b.jpg','']);assert.equal(w.carets.length,1);assert.equal(w.carets[0][0],w.ed.lastChild);assert.equal(w.carets[0][1],false);assert.equal(w.marks.length,2);
  });
  it('a phone\'s photograph without a type goes in by its name, and a file left out is told of',async()=>{
    const w=putting(line());await w.putPhotos([{name:'IMG_1.HEIC',type:''},{name:'글.hwp',type:''},{name:'c.png',type:'image/png'}]);
    assert.deepEqual(w.sent,['IMG_1.HEIC','c.png']);assert.deepEqual(w.said,['열 수 없는 파일이 있어요']);
    const x=putting(line());await x.putPhotos([{name:'글.pdf',type:'application/pdf'}]);assert.deepEqual([x.sent,x.said.length,words(x.ed)],[[],1,['']]);
  });
  it('미리보기 opens at the words in sight, and 쓰기 is back where one was writing, the caret too where no keyboard comes up for it',()=>{
    const {moved}=run({},section('function moved(','async function editor('),'moved'),was=[['가',10],['같은말',60],['나',110],['같은말',160],['다',210]];
    assert.deepEqual([[['머리',0],['가',400],['같은말',450],['같은말',560],['다',600]],[['다',600]],[]].map(now=>moved(was,now,150)),[400,390,0]);   // (the like ones by their order; one not there, the next)
    const go=(stuck,fine)=>{
      let press;const view={hidden:true},shb={scrollTop:900},ed={parentElement:{},querySelectorAll:()=>[{dataset:{key:'k.jpg'},querySelector:()=>({src:'blob:here'})}]},no=()=>{},did=[],f={addEventListener(_,g){press=g}},stood=()=>did.push(shb.scrollTop);
      run({$:id=>id==='f-prev'?f:{},view,shb,ed,moved,ups:new Set(),fb:{},sample:{},sampleBox:{replaceChildren:no},bar:{getBoundingClientRect:()=>({bottom:150}),classList:{contains:c=>c==='stuck'&&stuck}},wordsAt:box=>box===ed?was:[['같은말',9],['같은말',560]],
        showSample(){shb.scrollTop=0},previewFormat:no,render:()=>'<img src="at/k.jpg/t" srcset="at/k.jpg/t 1080w, at/k.jpg 1800w">',imgUrl:k=>'at/'+k,smallUrl:k=>'at/'+k+'/t',firstWords:no,text:no,curCover:no,fitTitles:no,fadeIn:no,trays:no,syncFmt:no,tpToggle:no,sizeClose:no,toast:no,matchMedia:q=>({matches:q==='(pointer: fine)'&&fine}),restore:()=>did.push('caret')},section('let wroteAt =','const tEl ='),'');
      press();stood();assert.equal(view.innerHTML,'<img src="blob:here" srcset="blob:here 1080w, blob:here 1800w">');shb.scrollTop=33;press();stood();return did;   // (a picture just put in, from this device)
    };
    assert.deepEqual([go(true,true),go(true,false),go(false,true)],[[400,'caret',900],[400,900],[0,'caret',900]]);   // (the title still in sight: from its top)
  });

  it('Back and Esc close what is innermost first: the size row, 글자, 미리보기, then the window',()=>{
    const s={},did=[],open={size:true},tp={hidden:false},view={hidden:false};
    run({s,tp,view,sizeClose:()=>{const was=open.size;open.size=false;if(was)did.push('size');return was},tpToggle(on){tp.hidden=!on;did.push('글자')},fb:{t:{focus(){}}},$:id=>({click(){assert.equal(id,'f-prev');view.hidden=true;did.push('미리보기')}}),closeAsk:()=>did.push('window')},section('s.onesc =',"$('f-photo').addEventListener('click'"),'');
    for(let i=0;i<4;i++)s.onesc();assert.deepEqual(did,['size','글자','미리보기','window']);
  });

  it('앞으로 and 뒤로 take a photograph past what stands beside it, words or a picture, empty lines not counted',()=>{
    const f=photo('a.jpg'),ed=page(line('하나'),f,line(),line('둘'),photo('b.jpg')),marks=[],any=()=>Object.assign(new N('b'),{setAttribute(){}});
    const mv=['previousSibling','nextSibling'].map(to=>{const b=new N('button');b.dataset.to=to;return b}),[up,down]=mv;
    const row=Object.assign(any(),{querySelectorAll:q=>q==='[data-to]'?mv:[],querySelector:any});f.querySelector=any;
    run({document:{createElement:()=>row},PIC_SZ:[],ICON:{},ed,line,mark(){marks.push(1)},fixed:n=>n.nodeName==='FIGURE'||n.dataset.k==='hr',syncCovers(){},dirty(){},shb:{scrollTop:0}},
      'let szOpen=null;function sizeClose(){}'+section('function sizeRow(','const outside ='),'sizeRow').sizeRow(f);
    const go=b=>b.on.click({stopPropagation(){}});
    assert.deepEqual([up.disabled,down.disabled],[false,false]);
    go(down);assert.deepEqual(words(ed),['하나','','둘','a.jpg','b.jpg']);
    go(down);assert.deepEqual(words(ed),['하나','','둘','b.jpg','a.jpg','']);assert.equal(down.disabled,true);
    go(up);go(up);go(up);assert.deepEqual(words(ed),['a.jpg','하나','','둘','b.jpg','']);assert.equal(up.disabled,true);assert.equal(marks.length,5);
  });

  it('Back from a part of the list leads to all of it, however often the part was changed; what is given up is one step taken back, once',()=>{
    const list=(search='')=>{
      const t=tab(search),findbox={hidden:true},focus=[],drawn=[];
      const f=run({history:t.history,location:t.location,addEventListener:t.addEventListener,window:Object.assign(t,{scrollY:0}),document:{querySelector:q=>({focus(){focus.push(q)}})},findbox,app:{classList:{add(){}}},
        topSheet(){},closeTop(){},viewerAgain(){},saveSpot(){},shutFind(){},listPage(){drawn.push(t.location.search)},route(){drawn.push(t.location.search)}},
        'let hereAt=0,sayList="",findY=0,vw=null,shownId="",returning=false;'+section('function params()','const norm =')+section('function back()','function readOn(')+section('let stayAt =','(async'),'narrow,params,back');
      return {t,findbox,focus,drawn,...f};
    };
    const l=list();l.narrow({c:'연구노트'});assert.equal(l.t.i,1);assert.equal(l.params().c,'연구노트');
    l.narrow({c:'일상'});l.narrow({m:'2026-12'});l.narrow({q:'환경'});
    assert.equal(l.t.E.length,2);assert.deepEqual([l.params().c,l.params().m,l.params().q],['일상','2026-12','환경']);assert.equal(l.drawn.length,4);
    l.t.history.back();assert.deepEqual([l.t.i,l.t.location.search,l.t.out],[0,'',false]);
    // given up by its own button: the same step back, the focus where it belongs, no second whole list left behind
    l.narrow({c:'일상'});l.narrow({c:''},'.tab');assert.deepEqual([l.t.i,l.t.location.search,l.focus],[0,'',['.tab']]);
    // a word deleted to type another keeps the step while the search is open
    l.findbox.hidden=false;l.narrow({q:'환경'});l.narrow({q:''});assert.deepEqual([l.t.i,l.t.location.search],[1,'']);l.narrow({q:'헌법'});assert.equal(l.t.E.length,2);
    l.findbox.hidden=true;l.narrow({q:''},'#find');assert.deepEqual([l.t.i,l.focus.at(-1)],[0,'#find']);
    // pressed twice before the step back is taken: one step, never out of the Log; all of it asked for where it is shown: no step
    const w=list();w.narrow({c:'일상'});w.t.slow=[];w.narrow({c:''});w.narrow({c:''});w.narrow({c:'에세이'});assert.deepEqual(w.t.slow,[-1]);
    w.t.slow=null;w.t.history.back();assert.deepEqual([w.t.i,w.t.location.search,w.t.out],[0,'',false]);w.narrow({m:''});assert.equal(w.t.i,0);w.narrow({c:'에세이'});assert.equal(w.t.i,1);
    w.t.E[1].s.d=1;w.t.slow=[];w.back();w.back();assert.deepEqual(w.t.slow,[-1]);
    // come to by its address: nothing before it to go back to
    const d=list('?c=%EC%9D%BC%EC%83%81');d.narrow({c:'에세이'});d.narrow({c:''});assert.deepEqual([d.t.i,d.t.E.length,d.t.out,d.t.location.search],[0,1,false,'']);
  });
  it('while words are being found the wordmark gives its place to what was found; a month alone keeps it',()=>{
    const none=()=>'',app={},shown=f=>{run({app,params:()=>({c:'',q:'',m:'',...f}),posts:[{id:'a',cat:'일상',title:'겨울 바다',date:'2026-12-21'}],searchWords:q=>q?[q]:[],hits:(x,t)=>!t[0]||x.title.includes(t[0]),seek(){},document:{},
      publishMeta(){},setBar(){},syncFind(){},history:{},STEP:{album:12},row:x=>x.title,leadTile:x=>x.title,mast:()=>'[LOG]',ymLabel:none,esc:x=>x,catKey:none,ICON:{},deep:{}},
      'let cat="",view="album",reading,shownId,loaded=true,owner=false;'+section('function listPage(','const selected')+'}','listPage').listPage();return [app.innerHTML.includes('[LOG]'),app.innerHTML.includes('class="wrap found"'),app.innerHTML.includes('겨울 바다')]};
    assert.deepEqual(['바다','없는 말'].map(q=>shown({q})),[[false,true,true],[false,true,false]]);
    assert.deepEqual([shown({}),shown({m:'2026-12'}),shown({q:'바다',m:'2026-12'})],[[true,false,true],[true,false,true],[false,true,true]]);
  });
  it('the contents stand beside a post from 1000 pixels on, open, and go back above it, as they were, on a narrower screen',()=>{
    let turn;const rail=el('aside','a-rail'),body=el('div','a-body'),toc=el('details','log-toc');toc.open=false;page(rail,toc,body);
    const mq={addEventListener:(_,f)=>{turn=f}},asked=w=>run({matchMedia:q=>{const m=/min-width:\s*(\d+)px/.exec(q);mq.matches=w>=+m[1];return mq},app:{querySelector:q=>({'.log-toc':toc,'.a-rail':rail,'.a-body':body})[q]}},section('const railMq','function markPart('),'placeToc').placeToc();
    asked(999);assert.deepEqual([toc.nextSibling===body,toc.open],[true,false]);
    asked(1000);assert.deepEqual([toc.parentNode===rail,toc.open],[true,true]);
    mq.matches=false;turn();assert.deepEqual([toc.nextSibling===body,toc.open],[true,false]);
  });
  it('검색 asks the server for words further on once the typing stands still; a late answer, another key or a locked post shows nothing',async()=>{
    const asked=[],timers=[];let drawn=0;
    const call=u=>{let ok,no;const pr=new Promise((a,b)=>{ok=a;no=b});asked.push({u,ok,no});return pr};
    const f=run({call,setTimeout:g=>timers.push(g),clearTimeout(){timers.length=0},params:()=>({}),refreshVisibleList(){drawn++},matches:(x,t)=>x.title.includes(t[0])},
      'let posts=[1],token=null;'+section('let deep =','const ymLabel ='),'seek,hits,deep:()=>deep,list(p){posts=p},key(k){token=k}');
    const type=async q=>{f.seek(q);const run=timers.splice(0);for(const g of run)g();await tick()},far=id=>f.hits({id,title:''},['숨은']);
    f.seek('숨');f.seek('숨은');assert.equal(timers.length,1);assert.equal(asked.length,0);assert.ok(f.deep().wait);
    timers.shift()();assert.equal(asked[0].u,'/log/search?q='+encodeURIComponent('숨은'));assert.ok(!far('a'));assert.ok(f.hits({id:'z',title:'숨은 뜻'},['숨은']));
    asked[0].ok({hits:[{id:'a',line:'깊이 숨은 말'},{id:'b',line:'x'}]});await tick();
    assert.ok(far('a'));assert.equal(drawn,1);assert.ok(!f.deep().wait);assert.ok(!f.hits({id:'b',title:'',locked:true},['숨은']));
    f.seek('숨은');assert.equal(timers.length,0);
    f.list([2]);f.seek('숨은');assert.ok(far('a'));assert.equal(timers.length,1);assert.ok(!f.deep().wait);   // (another list: asked again behind what was found, or not found, no grey rows)
    f.list([3]);f.seek('숨은');assert.ok(!f.deep().wait);f.seek('말');f.list([4]);f.seek('말');assert.ok(f.deep().wait);f.seek('숨은');timers.shift()();asked.at(-1).ok({hits:[{id:'a',line:'x'}]});await tick();drawn=1;f.list([5]);f.seek('숨은');
    f.key('k');f.seek('숨은');assert.ok(!far('a'));                                          // (another key: nothing of the last one's is kept)
    timers.shift();await type('숨은 말');await type('숨은 뜻');asked.at(-2).ok({hits:[{id:'a',line:'x'}]});await tick();assert.ok(!far('a'));assert.equal(drawn,1);
    asked.at(-1).no(Error('cut'));await tick();assert.ok(f.deep().no);assert.equal(drawn,2);f.list([6]);f.seek('숨은 뜻');assert.ok(f.deep().wait);f.seek('');assert.equal(timers.length,0);assert.ok(!f.deep().wait);   // (one that could not be asked is waited for anew)
    assert.match(section('function row(','function leadTile('),/deep\.at\.get\(x\.id\)/);
  });
  it('검색 seeks a word whose last syllable the keyboard still holds open, once the typing rests, never a half one',()=>{
    const qin={value:''},set=[];const {queueFind}=run({qin,applyFind(){},clearTimeout(){set.length=0},setTimeout:(_,ms)=>set.push(ms)},'let qT=0;'+section('function queueFind(',"qin.addEventListener('compositionstart'"),'queueFind');
    const type=(v,isComposing=true)=>{qin.value=v;queueFind({isComposing});return set[0]};
    assert.deepEqual([type('환'),type('환ㄱ'),type('환겨'),type('환경'),type('환경',false),type('ㅎ',false)],[500,undefined,500,500,80,80]);
  });
  it('the preview\'s first words are the ones the server gives the list, without 소제목, rules, pictures or marks',()=>{
    const {firstWords:sample}=run({esc:x=>x},section('const IMG_LINE','function phrases('),'firstWords');
    for(const [body,want] of [['## 1. 처음의 이야기\n환경법의 해석을 다시 생각한다.','환경법의 해석을 다시 생각한다.'],
      ['> 옮긴 말\n---\n**굵은** 글과 {{red|붉은}} 글\n\n![바다](img:'+'a'.repeat(24)+'.jpg)\n## 각주\n[1] 주석.','옮긴 말 굵은 글과 붉은 글 [1] 주석.'],['## 제목만',''],['가나다 '.repeat(60),'가나다 '.repeat(60).slice(0,140)],['가'.repeat(139)+'😀','가'.repeat(139)]]){
      assert.equal(server.logExcerpt(body),want);assert.equal(sample(body),want);}
    assert.match(js,/sampleText\s*=\s*firstWords\(body\)/);
  });
  it('a post dated ahead says 예약 to the owner, known by the list or by the key, and offers no address',()=>{
    const f=run({today:()=>'2026-12-18'},'let owner=false,token=null;'+section('const ahead =','const lockMark ='),'ahead,own(o,k){owner=o;token=k}'),later={date:'2999-01-01'};
    assert.ok(!f.ahead(later));f.own(false,'k');assert.ok(f.ahead(later));f.own(true,null);assert.ok(f.ahead(later));assert.ok(!f.ahead({...later,private:true}));assert.ok(!f.ahead({date:'2020-01-01'}));
    const draw=section('function drawPost(','function copySection(');
    assert.match(draw,/\$\{ahead\(post\)\s*\?\s*'<span class="ahd">예약<\/span>'\s*:\s*post\.private\s*\?/);assert.match(draw,/if\s*\(!ahead\(post\)\)\s*row\.append\(copy\)/);
  });
  it('notes written one to a line, or pasted from Word after a divider, are each a note',()=>{
    const code=refs.slice(refs.indexOf('const MARK ='),refs.search(/^if\s*\(app\)/m)),br=()=>el('br',''),p=(...kids)=>el('p','',...kids),h=t=>el('h2','b-h',t),hr=()=>el('hr','b-hr');
    const read=(...kids)=>{const body=page(...kids);body.dataset.format='standard';let got=new Map();
      run({seen:new WeakSet(),document:{createElement:n=>new N(n)},annotate(_,notes){got=notes},breakLawLinks(){}},code,'formatSources').formatSources(body);
      return [...got].map(([n,x])=>n+(x?' '+x.p.childNodes.map(k=>k.nodeName==='BR'?'/':k.textContent).join(''):' ?'))};
    const text=()=>p('첫 문장이다.[1] 둘째 문장이다.[2]');
    for(const name of ['각주','미주','주'])assert.deepEqual(read(text(),h(name),p('[1] 형법 제13조.',br(),'[2] 형법 제14조.',br(),'이어지는 둘째 줄.')),['1 [1] 형법 제13조.','2 [2] 형법 제14조./이어지는 둘째 줄.'],name);
    assert.deepEqual(read(text(),h('주의'),p('[1] 하나.',br(),'[2] 둘.')),[]);
    assert.deepEqual(read(text(),hr(),p('[1] 하나.'),p('[2] 둘.')),['1 [1] 하나.','2 [2] 둘.']);
    assert.deepEqual(read(p('첫 문장이다.[1]'),hr(),p('[1] 하나.'),p('[2] 둘.')),[]);             // (2 is used nowhere above: a list, not notes)
    assert.deepEqual(read(text(),hr(),p('[1] 하나.'),p('[2] 둘.'),p('맺는 말이다.')),[]);
    assert.deepEqual(read(text(),p('[1] 하나.'),p('[2] 둘.')),[]);
    assert.deepEqual(read(text(),h('각주'),p('[1] 하나.',br(),'[1] 또 하나.')),['1 ?']);
  });
  it('the style sheet: the empty screen under the words is the body\'s, notes are wide enough for a finger, no row fades, the phone\'s tools are one row',()=>{
    const c=css.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\s+/g,'').replace(/;\}/g,'}');
    assert.match(c,/\.write\.in\.ed,\.write\.in\.ed:focus\{min-height:80vh;padding:4px034vh;/);assert.doesNotMatch(c,/\.write\.sh-body\{[^}]*34vh/);assert.match(c,/\.write\.preview\{padding-bottom:34vh\}/);
    assert.match(c,/@media\(pointer:coarse\)\{\.ref-jump\{position:relative\}\.ref-jump::after\{content:"";position:absolute;inset:-10px-6px\}\}/);
    assert.doesNotMatch(c,/\.idx\.hov[^{}]*\{opacity:0?\.5\}/);
    assert.match(c,/@media\(max-width:699px\)\{\.write\.tools\{flex-wrap:nowrap;/);
    assert.match(c,/\.drafts:not\(:empty\)\{max-height:260px;margin-bottom:16px;overflow-y:auto\}/);assert.match(js,/<div class="drafts">\$\{waits\.map\(/);
    assert.match(js,/waits\[2\]\s*\?\s*`<button class="btn sm dr-more" type="button">초안 \$\{waits\.length\s*-\s*2\}개 더 보기<\/button>`/);assert.match(c,/@media\(max-width:699px\)\{\.drafts:not\(\.all\)>\.draft:nth-child\(n\+3\)\{display:none\}/);
    for(const w of ['사진 넣기','소제목','인용','구분선','굵게'])assert.ok(js.includes('}<span>'+w+'</span></button>'),w);
  });
  it('the owner\'s word is 검색',()=>{
    assert.doesNotMatch(js+css+html,/찾기|찾는 글/);assert.equal(html.split('로그에서 검색').length,4);assert.doesNotMatch(js,/140자만/);
  });
}
