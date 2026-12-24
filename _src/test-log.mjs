// Run the actual editor, storage and navigation handlers from source and the shipped build.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
function storage(){
  const store=new Map();
  return {getItem:k=>store.get(k)??null,removeItem:k=>store.delete(k),setItem(k,v){if(this.full)throw Error('quota');store.set(k,v)},key:i=>[...store.keys()][i]??null,get length(){return store.size}};
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
for (const path of ['site/log','../log']) {
  const js=readFileSync(new URL(path+'/log.js',import.meta.url),'utf8');
  function section(a,b){const i=js.indexOf(a),j=js.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return js.slice(i,j)}
  const run=(env,body,ret)=>new Function(...Object.keys(env),body+'\nreturn {'+ret+'}')(...Object.values(env));
  test(path+' Korean search preserves visible spaces, field boundaries, Unicode and HTML escaping',()=>{
    const f=run({esc:s=>s.replaceAll('<','&lt;')},section('const DAY =','function inlinePlain')+section('const norm =','const ymLabel ='),'matches,foundText,excerptLine,searchWords');
    const words=f.searchWords('선거관리위원회'.normalize('NFD'));
    assert.ok(f.matches({title:'선거 관리 위원회'},words));
    assert.equal(f.foundText('헌재 2024. 8. 29. 선고',['2024']),'헌재 <span class="nw"><mark>2024</mark>. 8. 29.</span> 선고');
    assert.equal(f.foundText('(2024. 8. 29.',['(2024']),'<mark>(2024</mark>. 8. 29.');
    assert.ok(f.matches({title:'선거관리위원회'},f.searchWords('선거 관리 위원회')));
    assert.ok(!f.matches({title:'선거',cat:'관리위원회'},words));
    assert.ok(!f.matches({title:'law review'},['lawreview']));
    assert.equal(f.foundText('<선거 관리 위원회  선거관리위원회',words),'&lt;<mark>선거 관리 위원회</mark>  <mark>선거관리위원회</mark>');
    assert.match(f.excerptLine({excerpt:'가 '.repeat(30)+'선거 관리 위원회 연구'},words,false),/….*<mark>선거 관리 위원회<\/mark>/);
  });
  test(path+' public refresh keeps of a private post only its heading, locked, and leaves the last valid cache on malformed replies',async()=>{
    const localStorage=storage(),dropped=[],posts=[{id:'ok'},{id:'private',private:true,date:'2026-12-01',title:'제목',cat:'일상',excerpt:'속말',cover:'c.jpg',pics:['속말'],n:2},{id:'later',private:true,date:'2999-01-01',title:'나중'}];
    let reply={owner:false,posts};
    const f=run({localStorage,call:async()=>reply,plainPost:p=>p,API:'',forget:id=>dropped.push(id),relock(){}},
     section('const today9','async function call')+'let token=null,loaded=false,posts=[],owner=false,noteUnread=0;'+section('let listAt =','function keptPost'),'loadList,read:()=>posts');
    const want=[posts[0],{id:'private',date:'2026-12-01',title:'제목',cat:'일상',cover:'',excerpt:'',private:true,locked:true}];
    await f.loadList(false);assert.deepEqual(f.read(),want);assert.deepEqual(dropped,['private']);
    assert.deepEqual(JSON.parse(localStorage.getItem('log:list')),want);assert.ok(!localStorage.getItem('log:list').includes('속말'));
    reply={owner:false};await assert.rejects(f.loadList(false));
    assert.deepEqual(f.read(),want);assert.deepEqual(JSON.parse(localStorage.getItem('log:list')),f.read());
  });
  test(path+' photographs one after another are one pile, for the post and for its card alike',()=>{
    const {render}=run({esc:s=>s,ICON:{},isGif:()=>false,imgUrl:k=>k,smallUrl:k=>k+'/t',imgAttrs:a=>'src="'+a.src+'"',bodyImg:k=>({src:k})},section('const IMG_LINE','function plainEx'),'render');
    const w=readFileSync(new URL('site/shelf-server/worker.js',import.meta.url),'utf8'),pile=new Function(w.slice(w.indexOf('function logPile'),w.indexOf('const logEntry ='))+'return logPile')();
    const K=n=>String(n).repeat(24)+'.jpg',im=(n,s='')=>'![사진'+n+'](img:'+K(n)+')'+s;
    const piles=b=>render(b,true).split('<div class="tray">').slice(1).map(t=>(t.match(/class="sl"/g)||[]).length);
    for(const [body,want,card] of [
      [im(1)+'\n\n'+im(2,'{large}')+'\n'+im(3),[3],{pics:[K(1),K(2),K(3)],n:3}],
      ['글\n'+im(1)+'\n글\n'+im(2),[],{}],
      [im(1,'{pair}')+'\n'+im(2,'{pair}')+'\n'+im(3,'{small}')+'\n'+im(4,'{medium}'),[],{}],
      [im(1)+'\n---\n'+im(2)+'\n'+im(3)+'\n글\n'+im(4)+'\n'+im(5)+'\n'+im(6)+'\n'+im(7),[2,4],{pics:[K(2),K(3)],n:7}],
    ]){assert.deepEqual(piles(body),want,body);assert.deepEqual(pile(body),card,body);}
    assert.deepEqual([...render(im(1)+'\n'+im(2).replace('사진2','')+'\n'+im(3),true).matchAll(/<div class="sl"(?: data-c="([^"]*)")?/g)].map(m=>m[1]),['사진1',undefined,'사진3']);   // (its words with each, for paper)
  });
  const drafts=section('const DRAFT_TTL','const TP_SZ');
  test(path+' lecture, review and essay styles use explicit categories and the preview shares their rules',()=>{
    const {postStyle,contentsLayout}=run({},section('function postStyle','function sectionIds'),'postStyle,contentsLayout');
    for(const cat of ['강의','헌법 강의','강의 노트','Lecture Notes'])assert.equal(postStyle(cat),'lecture');
    for(const cat of ['서평','책 리뷰','Book review','서평'.normalize('NFD')])assert.equal(postStyle(cat),'review');
    for(const cat of ['에세이','수필','산문'])assert.equal(postStyle(cat),'essay');
    for(const cat of ['강의 준비 일기','연구노트','영화 리뷰','',null])assert.equal(postStyle(cat),'standard');
    assert.equal(contentsLayout('lecture',1).show,false);
    assert.equal(contentsLayout('lecture',2).show,true);
    assert.equal(contentsLayout('lecture',6).open,true);
    assert.equal(contentsLayout('lecture',7).open,false);
    assert.equal(contentsLayout('review',2).show,false);
    assert.equal(contentsLayout('essay',3).open,false);
    assert.match(js,/view\.dataset\.format\s*=\s*postStyle\(/);
    assert.ok(js.includes('data-format="${postStyle(post.cat)}"'));
  });
  test(path+' contents add no number of their own where most headings carry one',()=>{
    const {ownNumbers}=run({},section('const OWN_NO','function sectionIds'),'ownNumbers');
    for(const own of [['1. 서론','2. 본론','10. 결론'],['Ⅰ. 서론','Ⅱ. 본론','맺음말'],['제1장 서론','제2장 본론','제3장 결론'],['가. 처음','나. 중간'],['1.1 배경','1.2 쟁점'],['(1) 하나','(2) 둘'],['① 하나','② 둘'],['I. Facts','II. Law'],['一. 序論','二. 本論'],['第一章 序論','第二章 本論'],['가. 처음'.normalize('NFD'),'나. 중간'.normalize('NFD')]])
      assert.equal(ownNumbers(own),true,own[0]);
    for(const plain of [['서론','본론','결론'],['1. 서론','본론','결론'],['1. 서론','본론'],['2024. 5. 30. 결정','2024년의 판결'],['3일 동안','10년 뒤'],['제34조의 해석은 왜'].concat('기본권','국가'),['다음 글','가장 큰 일'],['Climate law','A right to know'],['1.5도 목표','2.5배'],[]])
      assert.equal(ownNumbers(plain),false,plain[0]);
    assert.equal((js.match(/ownNumbers\(/g)||[]).length,3);
  });
  test(path+' a date and a dash never part at the end of a line, and an address is left whole',()=>{
    const f=run({},section('const esc =','const imgUrl')+section('const BOLD','const isRule')+section('const URL_IN','function inline('),'inlinePlain');
    assert.equal(f.inlinePlain('헌재 2024. 8. 29. 선고'),'헌재 <span class="nw">2024. 8. 29.</span> 선고');
    assert.equal(f.inlinePlain('보호의무 — 헌재'),'보호의무\u00a0— 헌재');
    assert.equal(f.inlinePlain('12024. 8. 29. 2024.8.29.'),'12024. 8. 29. 2024.8.29.');
    const a=f.inlinePlain('https://a.kr/b/c?d=1&e=2 끝');
    assert.match(a,/href="https:\/\/a\.kr\/b\/c\?d=1&amp;e=2"/);
    assert.equal(a.replace(/<[^>]*>/g,''),'https://a.kr/b/c?d=1&amp;e=2 끝');
  });
  const sectionCode=section('function sectionIds','function drawPost');
  test(path+' heading links tolerate new chapters, spacing, Korean normalization and duplicate labels',()=>{
    const {sectionIds}=run({},sectionCode,'sectionIds');
    const ids=(...titles)=>sectionIds(titles.map(textContent=>({textContent})));
    const [a,b,c]=ids('서론','심사 기준','심사 기준');
    assert.notEqual(b,c);assert.notEqual(a,b);
    assert.deepEqual(ids('강의 안내','서론','심사   기준'.normalize('NFD'),'심사 기준').slice(1),[a,b,c]);
    assert.match(b,/^part-[a-z0-9]+$/);
  });
  test(path+' section copies preserve the post URL and never expose private or stale content',async()=>{
    const copied=[],heading={matches:()=>true},navigator={clipboard:{writeText:async s=>copied.push(s)}};
    const env={navigator,shownId:'abc1234567',app:{querySelectorAll:()=>[{},heading]},
      document:{getElementById:id=>id==='part-abc'?heading:null},toast(){}};
    const f=run(env,sectionCode+section('function copySection','let vw'),'sectionTarget,copySection');
    assert.equal(f.sectionTarget('#s2'),heading);
    assert.equal(f.sectionTarget('#part-abc'),heading);
    assert.equal(f.sectionTarget('#part-abc?x'),null);
    await f.copySection({id:'abc1234567',private:true},'part-abc');
    await f.copySection({id:'old'},'part-abc');
    await f.copySection({id:'abc1234567'},'part-other');
    assert.equal(copied.length,0);
    await f.copySection({id:'abc1234567'},'part-abc');
    assert.deepEqual(copied,['https://0128.kr/log/?p=abc1234567#part-abc']);
  });
  test(path+' late image alignment stops on manual input and old section listeners expire',()=>{
    const events={};let count=0,stop;
    const h={isConnected:true,matches:()=>true,focus(){},scrollIntoView(){count++}};
    const body={addEventListener(k,f){events[k]=f},removeEventListener(k){delete events[k]}};
    const env={app:{querySelector:()=>body},document:{getElementById:()=>h},location:{hash:'#part-abc'},
      shownId:'abc',reading:null,setTimeout(fn){stop=fn},clearTimeout(){},...body};
    const f=run(env,sectionCode+section('function toSection','function wireReadOn'),'toSection');
    assert.ok(f.toSection());events.load();assert.equal(count,2);
    events.touchstart();assert.deepEqual(Object.keys(events),[]);
    f.toSection();stop();assert.deepEqual(Object.keys(events),[]);
  });
  test(path+' private draft migration preserves last good copy on quota failure',()=>{
    const window={sessionStorage:storage(),localStorage:storage()};
    const d=run({window},drafts,'draftRead,draftWrite,draftDrop');
    const saved=Date.now(),first={saved,body:'first',private:false},second={saved,body:'second',private:true};
    assert.ok(d.draftWrite('',first));window.sessionStorage.full=true;
    assert.equal(d.draftWrite('',second),false);assert.deepEqual(d.draftRead(''),first);
    window.sessionStorage.full=false;assert.ok(d.draftWrite('',second));
    assert.equal(window.localStorage.getItem('log:draft:new'),null);assert.deepEqual(d.draftRead(''),second);
    d.draftDrop('');assert.equal(d.draftRead(''),null);
  });
  function cache(){
    const request=deferred(),sessionStorage=storage(),window={};
    const f=run({window,call:()=>request.promise,sessionStorage},
      "let token='owner',owner=true,ownerExp=0,posts=[],noteUnread=0,listSequence=0;"+
      section('function setToken','async function call')+section('const seen =','const saveData'),
      'setToken,keepPost,keptPost,fetchPost,dropPost,expire(){ownerExp=1}');
    return {...f,request,sessionStorage};
  }
  test(path+' prefetch cannot overwrite a fresh save or restore a deleted article',async()=>{
    for(const removing of [false,true]){
      const f=cache(),id='papertest1',pending=f.fetchPost(id);
      assert.equal(pending,f.fetchPost(id));const updated={id,title:'new'};
      if(removing)f.dropPost(id);else f.keepPost(updated);
      f.request.resolve({post:{id,title:'old'}});
      if(removing){await assert.rejects(pending,{obsolete:true});assert.equal(f.keptPost(id),null)}
      else {assert.deepEqual(await pending,updated);assert.deepEqual(f.keptPost(id),updated)}
    }
  });
  test(path+' private post cannot leak through a late response or an expired session',async()=>{
    const f=cache(),id='papertest2',post={id,private:true},pending=f.fetchPost(id);
    f.setToken(null);f.request.resolve({post});await assert.rejects(pending,{obsolete:true});assert.equal(f.keptPost(id),null);
    f.setToken('new');f.keepPost(post);assert.equal(f.sessionStorage.getItem('log:p:'+id),null);
    f.expire();assert.equal(f.keptPost(id),null);assert.throws(()=>f.keepPost(post),{status:404});
  });
  test(path+' each writing window keeps its own draft; what waits is offered, whichever slot, and told from what another tab has open',async()=>{
    const window={sessionStorage:storage(),localStorage:storage()},held=new Set();
    const navigator={locks:{request(name,f){held.add(name);const p=f();p.then(()=>held.delete(name));return p},query:async()=>({held:[...held].map(name=>({name}))})}};
    const {open,draftRead,draftWrite,draftSlots}=run({window,navigator,posts:[{id:'upalready1'}],cat:'',today:()=>'2026-12-23'},drafts+
      section('async function editor(','let sent = false')+'return {did,waits,free}}','open:editor,draftRead,draftWrite,draftSlots');
    const now=Date.now(),words=(title,later=0)=>({date:'2026-12-23',title,body:'본문',saved:now+later}),post={id:'abcdefghij',date:'2026-12-01',title:'올린 글',body:'처음'};
    const names=w=>w.waits.map(x=>x[1].title+(x[2]?' (open)':'')),shut=async(...ws)=>{ws.forEach(w=>w.free());await 0;await 0};
    const a=await open(null);assert.ok(draftWrite(a.did,words('첫 창')));
    const b=await open(null);assert.notEqual(b.did,a.did);assert.deepEqual(names(b),['첫 창 (open)']);
    assert.ok(draftWrite(b.did,words('둘째 창',1)));assert.equal(draftRead(a.did).title,'첫 창');assert.equal(draftSlots('').length,2);
    await shut(a);const c=await open(null);assert.deepEqual(names(c),['둘째 창 (open)','첫 창']);assert.equal(c.waits[1][0],a.did);await shut(b,c);
    // the newest first; among them one an older page kept, in the one slot of then, and a note from 1502 whose tab is gone
    draftWrite('',words('옛 초안',5));draftWrite('research-'+'0a'.repeat(16),words('옮긴 노트',-9));
    const d=await open(null);assert.deepEqual(names(d),['옛 초안','둘째 창','첫 창','옮긴 노트']);await shut(d);
    // one gone between the look and the reading: the window opens with the rest
    const L=window.localStorage,get=L.getItem;let n=0;L.getItem=k=>k.endsWith(a.did)&&n++?null:get(k);
    const e=await open(null);assert.deepEqual(names(e),['옛 초안','둘째 창','옮긴 노트']);await shut(e);L.getItem=get;assert.equal(draftRead(a.did),null);
    // a post's own, never a new one's; one that says what the post says already is let go
    const f=await open(post);assert.deepEqual(f.waits,[]);assert.ok(f.did.startsWith('abcdefghij~'));draftWrite(f.did,{...words('고친 제목'),date:post.date});await shut(f);
    const g=await open(post);assert.deepEqual(names(g),['고친 제목']);await shut(g);draftWrite(f.did,{...words(post.title),date:post.date,body:post.body});
    held.add('log:draft:'+f.did);assert.deepEqual((await open(post)).waits,[]);assert.equal(draftSlots(post.id).length,1);held.clear();   // (nor taken from a tab that has it open)
    const h=await open(post);assert.deepEqual(h.waits,[]);assert.deepEqual(draftSlots(post.id),[]);assert.equal(draftSlots('').length,3);
    // a new post sent once, the answer lost: offered still while it is not up; once it is, its words wait at that post's 수정
    draftWrite('new~sent1',{...words('보낸 글',9),id:'notupyet01'});draftWrite('new~sent2',{...words('올라간 글',8),id:'upalready1'});held.add('log:draft:new~sent2');
    assert.deepEqual(names(await open(null)).slice(0,2),['보낸 글','올라간 글 (open)']);held.clear();assert.deepEqual(names(await open(null)).slice(0,2),['보낸 글','옛 초안']);
    const [k,...more]=draftSlots('upalready1');assert.deepEqual([draftRead(k).title,draftRead(k).rev,more,draftRead('new~sent2')],['올라간 글','-',[],null]);   // (a save no post has had: it goes over nothing unasked)
  });
  function editor(over='',waits=[],shownId=''){
    const sent=[],window={sessionStorage:storage(),localStorage:storage()}, fields={},
      state={body:'original',closed:0,errors:0,asked:[],waits},$=key=>fields[key]??={};
    state.rows=waits.map(()=>{const b={addEventListener(_,f){b.press=f}};return {b,querySelectorAll:()=>[b],remove(){this.gone=true}}});
    $('f-title').value='제목';$('f-date').value='2026-12-01';$('f-cat').value='강의';$('f-priv').checked=false;
    $('f-save').addEventListener=(_,f)=>state.save=f;
    const status={classList:{remove(){}},textContent:''};
    const call=(url,{body,timeout}={})=>{const d=deferred();sent.push({url,body,timeout,...d});return d.promise};
    const code=js.slice(js.lastIndexOf("$('f-save').addEventListener",js.indexOf('async function save()'))).split(/if\s*\(incoming\)/)[0];
    const env={window,$,call,state,status,ask:async(t,x)=>{state.asked.push(x);return false},relogin:async()=>false,fail(){state.errors++},go(){},toast(){},keepPost(){},placeEntry(){},plainPost(p){return p},keepListO(){},loadList:async()=>false,shownId,params:()=>({p:shownId}),drawPost(p){state.under=p},refreshVisibleList(){state.under='list'},
      syncChips(){},growT(){},caretIn(){},dirty(){},fill(b){state.body=b}};
    const f=run(env,drafts+`
      let did='',free=()=>{},done=false,saveT=0,saving=false,rev='',force=false,lost=null,isNew=true,sent=false;${over};const kstToday=()=>'2026-12-18';
      let researchKey='';const id='abcdefghij',post=null,ups=new Set(),ed={querySelector:()=>null,focus(){}},base={};
      const s={close(){state.closed++},el:{dataset:{dirty:'1'},querySelectorAll:()=>state.rows,querySelector:()=>null}},text=()=>state.body,curCover=()=>'',worth=()=>true,waits=state.waits,undos=[],redos=[];let coverKey,stretch;
      ${section('const snap =','const status =')}
      const keep=()=>draftWrite(did,snap());
      ${section('const cards =','const closeAsk =')}
    `+code,'draftRead,draftSlots');
    return {...f,sent,state,$,status};
  }
  test(path+' continued editing during save stays recoverable and retries use the same id',async()=>{
    const {state,sent,$,status,draftRead,draftSlots}=editor();
    const p=state.save();assert.equal(status.textContent,'올리는 중');state.body='more';await state.save();
    assert.equal(sent.length,1);assert.equal(sent[0].body.body,'original');
    sent[0].resolve({post:{},entry:{}});await p;
    assert.equal(state.closed,0);assert.equal($('f-save').disabled,false);
    const [slot,...rest]=draftSlots('abcdefghij');assert.equal(draftRead(slot).body,'more');assert.deepEqual(rest,[]);assert.deepEqual(draftSlots(''),[]);
    const q=state.save();assert.equal(sent[1].url,sent[0].url);assert.equal(sent[1].body.body,'more');
    sent[1].resolve({post:{},entry:{}});await q;
    assert.equal(state.closed,1);assert.deepEqual(draftSlots('abcdefghij'),[]);assert.equal(state.errors,0);
  });
  test(path+' a post saved while one types on stands on the page under the window too, whether it is saved again or not',async()=>{
    for(const [shown,under] of [['','list'],['abcdefghij',{rev:'r1'}],['anotherone',undefined]]){
      const {state,sent}=editor('',[],shown),p=state.save();state.body='more';sent[0].resolve({post:{rev:'r1'},entry:{}});await p;
      assert.equal(state.closed,0);assert.deepEqual(state.under,under);
    }
  });
  test(path+' failed save retains the latest body and re-enables saving',async()=>{
    const {state,sent,$,draftRead}=editor();
    const p=state.save();state.body='new';sent[0].reject(Error('offline'));await p;
    assert.equal(state.closed,0);assert.equal(state.errors,1);assert.equal($('f-save').disabled,false);
    assert.equal(draftRead('').body,'new');assert.equal(draftRead('').id,'abcdefghij');assert.ok(sent[0].timeout>0);   // (taken up later it is the same post, not a second one)
    assert.equal($('f-err').textContent,'답이 없어요. 다시 눌러 주세요');
  });
  test(path+' a save whose answer was lost goes on from itself when pressed again; another device\'s change is still asked about',async()=>{
    const clash=Object.assign(Error('conflict'),{status:409,data:{error:'conflict'}}),turn=()=>new Promise(r=>setImmediate(r));
    for(const [ours,failure] of [[true,Error('cut')],[true,Object.assign(Error('later'),{status:503})],[false,Error('cut')]]){
      const {state,sent,$,status}=editor("rev='r1';isNew=false");
      const p=state.save();assert.equal(status.textContent,'저장 중');assert.equal(sent[0].body.base,'r1');sent[0].reject(failure);await p;
      state.body='more';const q=state.save();sent[1].reject(clash);await turn();
      assert.equal(sent[2].body,undefined);assert.match(sent[2].url,/\/log\/p\/abcdefghij$/);   // (what stands there is looked at)
      const {base:_,...first}=sent[0].body;sent[2].resolve({post:{...first,body:ours?first.body:'다른 기기의 글',rev:'r2'}});await turn();
      if(ours){
        assert.deepEqual(state.asked,[]);assert.equal(sent[3].body.base,'r2');assert.equal(sent[3].body.body,'more');assert.equal(sent[3].body.force,undefined);
        sent[3].resolve({post:{rev:'r3'},entry:{}});await q;assert.equal(state.closed,1);
      }else{await q;assert.equal(sent.length,3);assert.equal(state.asked.length,1);assert.match(state.asked[0],/다른 기기에서/);assert.equal(state.closed,0)}
    }
  });
  test(path+' a new post sent before without an answer is looked at before it goes again: never over what was written on in it elsewhere',async()=>{
    const turn=()=>new Promise(r=>setImmediate(r)),no=status=>Object.assign(Error('no'),{status,data:{error:'conflict'}}),first={date:'2026-12-01',title:'제목 ',cat:'강의',body:'original',private:false,cover:''};
    for(const [there,base] of [[null,undefined],['original','r1'],['original 컴퓨터에서 이어 쓴 문장','-']]){
      const {state,sent}=editor('lost='+JSON.stringify(first)),up={post:{...first,title:'제목',body:there,rev:'r1'}};
      state.body='original more';const p=state.save();assert.deepEqual([sent[0].body,sent[0].url.slice(-17)],[undefined,'/log/p/abcdefghij']);
      if(there)sent[0].resolve(up);else sent[0].reject(no(404));await turn();assert.deepEqual([sent[1].body.base,sent[1].body.body],[base,'original more']);
      if(base==='-'){sent[1].reject(no(409));await turn();sent[2].resolve(up);await p;assert.match(state.asked[0],/다른 기기에서/);assert.equal(state.closed,0)}
      else{sent[1].resolve({post:{rev:'r2'},entry:{}});await p;assert.deepEqual([state.asked,state.closed],[[],1])}
    }
    const {state,sent,$}=editor('lost='+JSON.stringify(first)),p=state.save();sent[0].reject(Error('cut'));await p;
    assert.deepEqual([sent.length,$('f-err').textContent],[1,'답이 없어요. 다시 눌러 주세요']);                // (not to be looked at now: nothing is sent)
  });
  test(path+' once a post has been sent from a window, no other waiting draft goes out as that post',async()=>{
    const other={date:'2026-12-02',title:'다른 초안',cat:'',body:'다른 글',private:false,cover:'',saved:1};
    for(const how of ['on its way','no answer','written on meanwhile']){
      const {state,sent,$}=editor('',[['new~other',other]]),p=state.save(),[row]=state.rows,press=()=>row.gone||row.b.press();
      if(how==='on its way')press();assert.equal(state.body,'original');
      if(how==='written on meanwhile'){state.body='original more';sent[0].resolve({post:{rev:'r1'},entry:{}})}else sent[0].reject(Error('cut'));
      await p;press();$('f-save').disabled=false;const q=state.save();while(!sent[1].body){sent[1].resolve({post:null});sent.splice(1,1);await new Promise(r=>setImmediate(r))}
      assert.deepEqual([sent[1].url===sent[0].url,sent[1].body.title,sent[1].body.body.startsWith('original')],[true,'제목',true],how);sent[1].resolve({post:{rev:'r2'},entry:{}});await q;assert.equal(state.closed,1);
    }
  });
  test(path+' reading position follows an edited article, stops on manual scroll and skips private pages',()=>{
    const listeners={},sessionStorage=storage(),children=['one','the target','three'].map((textContent,n)=>({
      textContent,top:100*n,getBoundingClientRect(){return {top:this.top,height:100}}
    })),body={children,isConnected:true,addEventListener(k,v){listeners[k]=v},removeEventListener(k){delete listeners[k]}};
    let button,scrolls=[],raf;
    const env={sessionStorage,shownId:'test',bar:{offsetHeight:48},window:{scrollBy(x,y){scrolls.push(y)}},
      app:{querySelector:k=>k==='.a-body'?body:{appendChild(b){button=b}}},document:{createElement:()=>({remove(){}})},
      addEventListener(k,v){listeners[k]=v},removeEventListener(k){delete listeners[k]},requestAnimationFrame(f){raf=f;return 1},cancelAnimationFrame(){raf=null}};
    const f=run(env,section('function spotKey','function saveSpot'),'spotAt,setupReading');
    const saved={...f.spotAt(body,140),fraction:0.5};assert.equal(saved.index,1);assert.ok(!JSON.stringify(saved).includes('the target'));
    sessionStorage.setItem('log:spot:test',JSON.stringify(saved));children.unshift({textContent:'new'});children[2].top=200;
    f.setupReading({id:'test',private:true});assert.equal(button,undefined);
    f.setupReading({id:'test'});button.onclick();assert.deepEqual(scrolls,[180]);
    children[2].top=300;listeners.load();raf();assert.deepEqual(scrolls,[180,280]);
    listeners.wheel();assert.equal(listeners.load,undefined);
  });
}
