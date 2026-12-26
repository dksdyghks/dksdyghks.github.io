import {brief} from './site/shelf/naming.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readerWith} from './lib-module-harness.mjs';

// the memo window over a stand-in dialog: what is typed in it, saved or thrown away, and what a paper opened again shows
const later=()=>new Promise(r=>setTimeout(r));
async function memoDesk(dir) {
  const kept=new Map(), saved=[], said=[], notes=[], asks={answer:true,n:0}, lock={on:false};
  const localStorage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,String(v)),removeItem:k=>kept.delete(k)};
  const dialog=()=>{
    const on={}, save={disabled:false,textContent:'저장'}, cancel={}, error={hidden:true}, strong={};
    const form={elements:{body:{value:'',focus(){}},topics:{value:''}},querySelector:()=>save,requestSubmit:b=>{assert.equal(b,save);return form.sent=form.onsubmit({preventDefault(){}});}};
    return {form,cancel,open:false,isConnected:false,setAttribute(){},addEventListener:(t,f)=>(on[t]||=[]).push(f),remove(){this.isConnected=false;},
      showModal(){assert.ok(this.isConnected&&!this.open&&!lock.on);this.open=true;},close(){if(this.open)setTimeout(()=>on.close.forEach(f=>f()));this.open=false;},   // (the browser sends the event later)
      esc(){let held=0;on.cancel.forEach(f=>f({preventDefault(){held++;}}));return held;},querySelector:q=>({form,strong,'.rm-error':error,'[data-cancel]':cancel})[q],
      type(body,topics=''){form.elements.body.value=body;form.elements.topics.value=topics;form.oninput();}};
  };
  const memoStore={readingMemoKey:(room,id)=>'reading-memos:'+JSON.stringify([room,id]),MEMO_CATEGORIES:['메모'],memoTopics:t=>t.split(',').map(x=>x.trim()).filter(Boolean),
    get:async()=>notes,changeReadingMemo:async(key,id,item,rev)=>{if(memoStore.full)throw new Error('full');const at=notes.findIndex(m=>m.id===id);
      if(at>=0&&notes[at].rev!==rev)throw new Error('memo-conflict');at<0?notes.push(item):notes.splice(at,1,item);saved.push(item);return notes;}};
  const Reader=await readerWith(new URL(dir+'/',import.meta.url),{el:dialog,brief,memoStore,localStorage,document:{querySelector:q=>q==='.lock-wrap'&&lock.on?{}:null}});
  const confirm=async(...words)=>{asks.n++;asks.words=words;return asks.answer;};
  const open=(id='abc')=>{   // (the paper opened anew: nothing of the page before is left)
    const rd=Object.assign(Object.create(Reader.prototype),{o:{id,title:'Paper',toast:m=>said.push(m),confirm},labels:{},root:{appendChild(d){d.isConnected=true;}},clearSel(){},hidePop(){},refreshMemos(){}});
    return rd;
  };
  return {open,kept,saved,said,notes,asks,memoStore,lock};
}

for (const dir of ['site/shelf','../1502','../0608']) {
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  const proto=Reader.prototype;
  const read=name=>readFileSync(new URL(dir+'/'+name,import.meta.url));
  test(dir+' keeps personal notes separate by research room and document',()=>{
    const previous=globalThis.SHELF_CONFIG;
    try{
      globalThis.SHELF_CONFIG={room:'1502'};
      const rd=Object.assign(Object.create(proto),{o:{id:'abc'}});
      const first=rd.memoKey();
      rd.o.id='abcd'; assert.notEqual(rd.memoKey(),first);
      rd.o.id='abc'; globalThis.SHELF_CONFIG.room='0608'; assert.notEqual(rd.memoKey(),first);
      rd.o.comparison=true; assert.equal(rd.memoKey(),null);
    }finally{globalThis.SHELF_CONFIG=previous;}
  });
  test(dir+' records a visible page location or selected text without changing PDF marks',()=>{
    const rd=Object.assign(Object.create(proto),{
      current:()=>({page:3,y:.42}),marksFromRange:()=>[{p:3,rects:[[.1,.4,.5,.03]]},{p:4,rects:[[.05,.1,.4,.03]]}],
      rangeCopy:()=> ' One selected passage ',o:{},allMarks:[]
    });
    assert.deepEqual(rd.memoAnchor(),{p:3,end:3,y:.42,quote:''});
    assert.deepEqual(rd.memoAnchor({}),{p:3,end:4,y:.4,rect:[.1,.4,.5,.03],quote:'One selected passage'});
    assert.deepEqual(rd.allMarks,[]);
    rd.rangeCopy=()=> 'x'.repeat(6001);assert.equal(rd.memoAnchor({}),null);
  });
  test(dir+' copied research notes distinguish author commentary, source text and pagination',()=>{
    const rd=Object.assign(Object.create(proto),{o:{title:'Paper',sourceLine:()=> 'Author · Journal'},labels:{offset:100,confident:true}});
    const m={category:'비판·반론',topics:['비례원칙','선거'],body:'My argument',quote:'Source passage',p:1,end:2};
    assert.equal(rd.memoText(m),'쟁점: 비례원칙, 선거\n내 말: My argument\n대목: Source passage\n출처: Paper · Author · Journal · 102–103쪽');
    rd.labels.confident=false;
    assert.match(rd.memoText(m),/PDF 2–3쪽/);
    assert.doesNotMatch(rd.memoText({...m,quote:''}),/대목:/);
    assert.doesNotMatch(rd.memoText({...m,body:''}),/내 말:/);
  });
  test(dir+' the list of a paper’s memos: a passage whole, one way to copy them all, and of the sync only what is wrong',()=>{
    const was=globalThis.SHELF_CONFIG; globalThis.SHELF_CONFIG={room:'1502'};
    try{
      const box={}, quote='긴 대목. '.repeat(200).trim(), m={id:'n',p:0,end:0,y:.2,created:1,body:'',topics:[],quote,conflict:true};
      const drawn=info=>{Object.assign(Object.create(proto),{$:()=>box,o:{id:'abc',notebookInfo:()=>info},memos:[m],memoReady:true,labels:{offset:350,confident:true}}).renderMemos();return box.innerHTML;};
      const html=drawn(''); assert.ok(html.includes('>'+quote+'<')); assert.match(html,/351쪽<\/button>/); assert.match(html,/다른 기기에서 고친 사본/);
      assert.deepEqual([...html.matchAll(/data-memo="(\w+)"/g)].map(x=>x[1]),['new','go','edit','copy','delete','copyall']);
      assert.match(html,/data-notebook-status><\/p>/); assert.match(drawn('동기화 꺼짐'),/data-notebook-status>동기화 꺼짐<\/p>/);
      assert.match(read('app.css').toString(),/:is\(\.rm-head p,\.rm-local\):empty \{ display:none; \}/);
    }finally{globalThis.SHELF_CONFIG=was;}
  });
  test(dir+' a memo being written stays on this device, with its sentence, until it is saved or thrown away',async()=>{
    const was=globalThis.SHELF_CONFIG; globalThis.SHELF_CONFIG={room:'1502'};
    try{
      const at=(p,quote)=>({p,end:p,y:.4,rect:[.1,.4,.5,.03],quote}), D=await memoDesk(dir);
      const typed=async(rd,a,...words)=>{await rd.editMemo(a);rd.memoDialog.type(...words);return rd.memoDialog;};
      await typed(D.open(),at(2,'한 문장'),'심사강도를 비교할 것','비례원칙');
      // the page read again, or gone back from: the paper opened again has the window as it was, on the same sentence
      let rd=D.open(); await rd.memoBack();
      let d=rd.memoDialog; assert.ok(d?.open);
      assert.deepEqual([d.form.elements.body.value,d.form.elements.topics.value],['심사강도를 비교할 것','비례원칙']);
      // closed by the browser itself (the phone's back pressed once more): it stands again at once; by the lock: not over it
      d.close(); assert.equal(d.open,false); await later(); assert.ok(d.open&&rd.memoDialog===d);
      D.lock.on=true; d.close(); await later(); assert.equal(d.open,false); D.lock.on=false;
      // the paper opened again: another sentence has none of the words, another paper neither, the same sentence has them
      rd=D.open(); await rd.editMemo(at(5,'다른 문장')); assert.equal(rd.memoDialog.form.elements.body.value,''); rd.memoDialog.cancel.onclick(); await later(); assert.equal(rd.memoDialog,null);
      const other=D.open('abcd'); await other.memoBack(); assert.equal(other.memoDialog,undefined);
      await rd.editMemo(at(2,'한 문장')); assert.equal(rd.memoDialog.form.elements.body.value,'심사강도를 비교할 것');
      // not saved: kept; saved: gone from here, and the short notice
      D.memoStore.full=true; await rd.memoDialog.form.requestSubmit(rd.memoDialog.form.querySelector()); assert.equal(D.kept.size,1);
      D.memoStore.full=false; await rd.memoDialog.form.requestSubmit(rd.memoDialog.form.querySelector());
      assert.deepEqual([D.saved.length,D.saved[0].quote,D.saved[0].body,D.kept.size,D.said.at(-1)],[1,'한 문장','심사강도를 비교할 것',0,'저장했습니다']);
      // thrown away only when that is the answer; typed back to what it was: nothing to keep
      d=await typed(D.open(),at(0,''),'버릴 말'); D.asks.answer=false; d.cancel.onclick(); await later(); assert.ok(d.open); assert.equal(D.kept.size,1);
      assert.equal(d.esc(),1); await later(); assert.deepEqual([d.open,D.asks.n,D.asks.words],[true,2,['메모 버리기','‘버릴 말’ 메모를 저장하지 않고 버립니다. 되돌릴 수 없습니다.','버리기']]);
      D.asks.answer=true; d.cancel.onclick(); await later(); assert.deepEqual([d.open,d.isConnected,D.kept.size],[false,false,0]);
      d=await typed(D.open(),D.notes[0],'고치는 말','비례원칙'); assert.equal(D.kept.size,1); d.type('심사강도를 비교할 것','비례원칙'); assert.equal(D.kept.size,0);
      const n=D.asks.n; d.cancel.onclick(); await later(); assert.deepEqual([D.asks.n,d.open],[n,false]);
      // a memo changed elsewhere meanwhile is not written over by the words given back: they go on as a copy
      await typed(D.open(),D.notes[0],'내가 고친 말'); D.notes[0]={...D.notes[0],body:'다른 기기의 말',rev:'x'};
      rd=D.open(); await rd.editMemo(D.notes[0]); d=rd.memoDialog; assert.equal(d.form.elements.body.value,'내가 고친 말');
      await d.form.requestSubmit(d.form.querySelector()); assert.equal(D.kept.size,1); await d.form.requestSubmit(d.form.querySelector());
      assert.deepEqual([D.notes.map(m=>m.body),D.kept.size],[['다른 기기의 말','내가 고친 말'],0]);
    }finally{globalThis.SHELF_CONFIG=was;}
  });
  test(dir+' a memo\'s window and the lock: a save that comes through under it ends the window, a paper opening behind it shows none yet',async()=>{
    const was=globalThis.SHELF_CONFIG; globalThis.SHELF_CONFIG={room:'1502'};
    try{
      const D=await memoDesk(dir), at={p:1,end:1,y:0,quote:''}; let rd=D.open(); await rd.editMemo(at); let d=rd.memoDialog; d.type('쓴 말');
      const sent=d.form.requestSubmit(d.form.querySelector()); D.lock.on=true; d.close(); await sent; await later();
      assert.deepEqual([D.saved.length,d.isConnected,rd.memoDialog],[1,false,null]);
      D.lock.on=false; rd=D.open(); await rd.editMemo(at); rd.memoDialog.type('남은 말');
      D.lock.on=true; rd=D.open(); await rd.memoBack(); d=rd.memoDialog;
      assert.deepEqual([d.open,d.isConnected,d.form.elements.body.value],[false,true,'남은 말']);   // (the lock shows it as it goes: test-lock-windows)
    }finally{globalThis.SHELF_CONFIG=was;}
  });
  test(dir+' what is typed on while a memo is being saved is not lost and not said to be saved: the window stays, over the version just saved',async()=>{
    const was=globalThis.SHELF_CONFIG; globalThis.SHELF_CONFIG={room:'1502'};
    try{
      const at={p:1,end:1,y:0,quote:''}, bodies=D=>D.notes.map(m=>m.body), drafts=D=>[...D.kept.values()].flatMap(v=>Object.values(JSON.parse(v)).map(x=>x.body));
      const begin=async()=>{const D=await memoDesk(dir), rd=D.open(); await rd.editMemo(at); rd.memoDialog.type('첫 문장'); return {D,rd,d:rd.memoDialog,press:()=>rd.memoDialog.form.requestSubmit(rd.memoDialog.form.querySelector())};};
      let {D,rd,d,press}=await begin(), sent=press(); d.type('첫 문장과 보충','헌법');
      press(); d.cancel.onclick(); await sent; await later();   // (pressed again, or 취소, on its way: nothing twice, nothing thrown away)
      assert.deepEqual([d.open,bodies(D),drafts(D),D.said,D.asks.n],[true,['첫 문장'],['첫 문장과 보충'],[],0]);
      assert.deepEqual([d.form.querySelector().disabled,d.querySelector('strong').textContent],[false,'메모 고치기']);
      await press(); assert.deepEqual([bodies(D),D.notes[0].topics,D.kept.size,D.said,rd.memoDialog],[['첫 문장과 보충'],['헌법'],0,['저장했습니다'],null]);
      // not saved after all: 취소 throws away only what was typed on
      ({D,rd,d,press}=await begin()); sent=press(); d.type('첫 문장, 버릴 말'); await sent; d.cancel.onclick(); await later();
      assert.match(D.asks.words[1],/저장해 둔 메모는 그대로/); assert.deepEqual([bodies(D),D.kept.size,rd.memoDialog],[['첫 문장'],0,null]);
      // the paper closed on its way: its window comes back with them, over the same memo
      ({D,rd,d,press}=await begin()); sent=press(); d.type('첫 문장과 보충'); rd.dead=true; await sent;
      rd=D.open(); await rd.memoBack(); assert.equal(rd.memoDialog.form.elements.body.value,'첫 문장과 보충');
      await rd.memoDialog.form.requestSubmit(rd.memoDialog.form.querySelector()); assert.deepEqual([bodies(D),D.kept.size],[['첫 문장과 보충'],0]);
      // locked on its way: the window is left for the lock to show again
      ({D,rd,d,press}=await begin()); sent=press(); d.type('첫 문장과 보충'); D.lock.on=true; d.close(); await sent; await later(); assert.deepEqual([d.isConnected,drafts(D)],[true,['첫 문장과 보충']]);
      // a copy, saved because the memo had changed elsewhere: what is typed on goes on that copy
      ({D,rd,d,press}=await begin()); await press(); await rd.editMemo(D.notes[0]); rd.memoDialog.type('내 말'); D.notes[0]={...D.notes[0],body:'다른 기기의 말',rev:'x'};
      await press(); sent=press(); d=rd.memoDialog; d.type('내 말, 이어서'); await sent; assert.equal(d.form.querySelector().textContent,'저장');
      await press(); assert.deepEqual([bodies(D),D.kept.size,rd.memoDialog],[['다른 기기의 말','내 말, 이어서'],0,null]);
    }finally{globalThis.SHELF_CONFIG=was;}
  });
  test(dir+' the words of a memo being written stay at a sign-out, as the memos do',async()=>{
    const {localKeys}=await import(new URL(dir+'/store.js',import.meta.url)), was=globalThis.SHELF_CONFIG; globalThis.SHELF_CONFIG={room:'1502'};
    try{
      const D=await memoDesk(dir), rd=D.open(); await rd.editMemo({p:1,end:1,y:0,quote:''}); rd.memoDialog.type('남을 말');
      const keys=[...D.kept.keys()]; assert.equal(keys.length,1);
      assert.deepEqual(localKeys({length:1,key:()=>keys[0]}),[]);
      assert.match(read('app.js').toString(),/KEPT_AT_SIGNOUT = \/\^\(\?:reading-memos\|/);
    }finally{globalThis.SHELF_CONFIG=was;}
  });
  test(dir+' Ctrl+Enter saves a memo; not while a syllable is being put together, and Enter alone is a new line',async()=>{
    const was=globalThis.SHELF_CONFIG; globalThis.SHELF_CONFIG={room:'1502'};
    try{
      const D=await memoDesk(dir), rd=D.open(); await rd.editMemo({p:1,end:1,y:0,quote:''});
      const {form}=rd.memoDialog, key=e=>{let held=0;form.onkeydown({key:'Enter',preventDefault(){held++;},...e});return held;};
      rd.memoDialog.type('쓴 말');
      assert.equal(key({}),0); assert.equal(key({ctrlKey:true,isComposing:true}),0); assert.equal(form.sent,undefined);
      assert.equal(key({ctrlKey:true}),1); await form.sent; assert.equal(D.saved[0].body,'쓴 말');
      await rd.editMemo(D.notes[0]); rd.memoDialog.type('고친 말');
      const f=rd.memoDialog.form; f.onkeydown({key:'Enter',metaKey:true,preventDefault(){}}); await f.sent; assert.equal(D.notes[0].body,'고친 말');
    }finally{globalThis.SHELF_CONFIG=was;}
  });
  if(dir!=='site/shelf')test(dir+' new reader, note storage and stylesheet use fresh shell versions',()=>{
    const html=read('index.html').toString(), raw=html.match(/type="importmap">([^<]+)<\/script>/)[1];
    const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,10);
    const reader=digest(read('reader.js')), imports=JSON.parse(raw).imports;
    assert.equal(imports['./reader.js'],'./reader.js?v='+reader);
    assert.equal(imports['./store.js'],'./store.js?v='+digest(read('store.js')));
    assert.ok(html.includes('app.css?v='+digest(read('app.css'))));
    assert.equal(imports['./reader-panel.js'],'./reader-panel.js?v='+digest(read('reader-panel.js')));   // (the reader's notes panel)
    assert.match(read('reader-panel.js').toString(),/changeReadingMemo/);
  });
}
