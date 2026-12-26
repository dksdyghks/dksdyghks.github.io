// Exercise the shipped comparison and Reader with deterministic pages, DOM and
// canvas calls. No library account, real papers, network, or device required.
import { plainCss } from './plain-css.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { loadPart, loadShelf, READER_PARTS } from './lib-module-harness.mjs';

// The Reader (reader.js) and compareFile (app-reading.js) run as shipped from _src/site/shelf; the rooms are checked to
// carry the same comparison code and styles.
const shelf = new URL('site/shelf',import.meta.url);
const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
const compare = js => js.slice(js.indexOf('async function compareFile('),js.indexOf('// Search the local library'));
const action = compare(read('site/shelf/app-reading.js'));
const tick = () => new Promise(resolve=>setImmediate(resolve));
const col = (body,w) => ({body,W:600,H:840,odd:{l:70,r:w+70},even:{l:60,r:w+60},t:54,b:780});
for(const room of ['0608','1502']){
  test(room+' delivers the same split reader and matched halves',()=>{
    assert.equal(compare(read('../'+room+'/app-reading.js')),action);
    const css=read('../'+room+'/app.css');
    assert.equal(plainCss(css),read('site/shelf/app.css'));
    assert.match(css,/\.rd\.rd-paired \{ right:50%/);
    assert.match(css,/\.rd\.rd-compare \{ left:50%/);
    assert.match(css,/\.rd\.rd-compare \{ top:50%; left:0/);
    assert.doesNotMatch(css,/cmp-viewport/);
  });
}

function target(){
  const ev=new Map(),classes=new Set(),parts=new Map();
  return {
    clientWidth:590,clientHeight:720,scrollTop:0,scrollLeft:0,scrollWidth:590,scrollHeight:9000,
    style:{setProperty(){}},dataset:{},children:[],
    setAttribute(){},removeAttribute(){},focus(){},select(){},contains(){return false},insertAdjacentHTML(at,html){this.inserted=(this.inserted||'')+html},remove(){this.removed=true},appendChild(b){this.children.push(b)},
    append(b){this.appendChild(b)},insertBefore(b){this.children.unshift(b)},
    getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}},
    scrollTo({top}){this.scrollTop=top},
    addEventListener(k,f){if(!ev.has(k))ev.set(k,new Set());ev.get(k).add(f)},
    removeEventListener(k,f){ev.get(k)?.delete(f)},
    emit(k,e={}){for(const f of ev.get(k)||[]) f({preventDefault(){},target:this,type:k,...e})},
    count(k){return (ev.get(k)?.size||0)-(this.settled?.get(k)||0)},
    settle(){this.settled=new Map([...ev].map(([k,v])=>[k,v.size]))},   // (what the modules themselves listen to, once loaded)
    classList:{add:s=>classes.add(s),remove:s=>classes.delete(s),contains:s=>classes.has(s),
      toggle:(s,on)=>on?classes.add(s):classes.delete(s)},
    querySelector(k){
      if(['.rd-cj','.rd-ret','.rd-scrim','.jump-at','.jump-no','.jump-fit'].includes(k))return null;
      if(!parts.has(k))parts.set(k,target());
      return parts.get(k);
    },
    querySelectorAll(k){
      if(!k.endsWith('button'))return [];
      if(!parts.has(k+'[]'))parts.set(k+'[]',Array.from({length:k==='button'?3:2},target));
      return parts.get(k+'[]');
    },
    getContext(){
      const record=this.paint=[];
      return {canvas:this,save(){},restore(){},fillRect(){record.push(this.fillStyle)},drawImage(){record.push('contrast')}};
    }
  };
}
// (what stands in the tools of the paper beside: '3 / 8쪽'; one of its buttons pressed)
const pageOf=ref=>ref.root.querySelector('.rd-tpg').innerHTML.replace(/<[^>]+>/g,'');
const press=(ref,a)=>ref.root.querySelector('.rd-tools').onclick({target:{closest:k=>k===(a==='jump'?'.rd-tpg':'[data-a]')?{dataset:{a}}:null}});
async function setup({remote,texts=null,column=col(11,400),openFile}={}){
  const document=Object.assign(target(),{createElement:target,createDocumentFragment:target,documentElement:target()}),window=target();
  const doc={numPages:8,closed:0,destroy(){this.closed++},async getPage(){
    return {getViewport:({scale})=>({width:600*scale,height:840*scale}),cleanup:()=>true,
      render:()=>({promise:Promise.resolve(),cancel(){}})};
  }};
  const env={document,window,lib:async()=>({AnnotationMode:{ENABLE:1}}),
    ResizeObserver:class {constructor(f){this.fire=f}observe(){}disconnect(){this.done=true}},
    requestAnimationFrame:f=>setTimeout(f,0),localStorage:{getItem:()=>JSON.stringify(column)},
    pageItems:async()=>({page:{},textContent:{}}),linkCases:t=>t,corners:t=>t};
  const {Reader,el}=await loadPart(shelf,['reader.js',...READER_PARTS],env,{expose:['el'],replace:{upright:(_,r)=>r.page}});
  Reader.prototype.snapshot=()=>{};
  const main=Object.assign(Object.create(Reader.prototype),{
    o:{},host:target(),root:target(),scroller:target(),pagesEl:target(),dead:false,fitText:true,paper:true,
    contrast:false,col:col(9.4,465),zoom:1,scale:1,N:8,hideNote(){},setPanel(){},scrimFit(){},
    $:s=>({hidden:true}),update(){},updateInd(){},pages:Array.from({length:8},(_,n)=>({n,w:600,h:840,el:target()}))
  });
  main.layout();main.scrollToPage(3,.42,false);
  const errors=[],kept=[],asked=[],S={reader:main,readerId:'main',tabs:[{id:'main'},{id:'other',page:2,y:.4}],state:{files:{other:{page:2,y:.4}}}};
  const ctx={S,Reader,el,document,citeName:f=>f.name+', 온전한 제목',citeLine:()=>'',citeOf:()=>'',closeSheet(){},I:{close:'×'},esc:x=>x,stem:x=>x,shownName:f=>f.name,fileById:id=>({id,name:id}),
    $:(k,e)=>e.querySelector(k),window,store:{put:async()=>{},get:async k=>k==='files'&&!remote?new Blob(['test']):k==='texts'?texts:null},
    pdfkit:{openBytes:async()=>doc,openComing:async(...a)=>Object.assign(await remote(...a),{file:new Promise(()=>{})})},navigator:{onLine:true},api:{},A:{},toast:(x,ms,act)=>errors.push(act?[x,act]:x),
    rememberTab(){},loadMarks:async id=>{asked.push(id)},rested:()=>false,savePosition:(id,at,n,now,moved)=>moved===0||kept.push([id,at.page,at.y,main.root.classList.contains('rd-paired'),now])};
  const {compareFile:open}=await loadShelf(shelf,'app-reading.js',ctx,openFile?{wrap:{openFile:()=>openFile}}:{});
  window.settle();document.settle();
  return {main,doc,open,errors,document,window,S,kept,asked};
}

test('same type size, paper and contrast for different journal layouts, even after rotation',async()=>{
  const {main,open,errors,doc,window,document,asked}=await setup();
  const before=main.current();
  await open('other');await tick();
  const ref=main.peer;
  assert.deepEqual(errors,[]);assert.ok(ref);assert.equal(ref.current().page,2);
  assert.deepEqual(asked,['other']);   // (its marks as the server has them now)
  assert.equal(ref.passage('문장',2).source.split(' · ')[0],'other, 온전한 제목');   // (copied as it is cited, not as it is shown)
  assert.equal(pageOf(ref),'3 / 8쪽');
  assert.ok(ref.pages[2].canvas.paint.includes('#F9F6EE'));
  assert.ok(main.root.classList.contains('rd-paired'));
  assert.ok(Math.abs(main.current().y-before.y)<.002);
  for(const width of [380,384,410,512,590,683,720,800,960,1280]){
    main.scroller.clientWidth=ref.scroller.clientWidth=width;
    main.refreshFit();ref.ro.fire();
    assert.ok(Math.abs(main.col.body*main.scale-ref.col.body*ref.scale)<.001);
    for(const s of [main,ref])assert.ok(parseFloat(s.pagesEl.style.width)<=width+1);
    assert.equal(ref.current().page,2);
  }
  main.setPaper(false);main.setContrast(true);await tick();
  assert.equal(ref.inkKey(),main.inkKey());
  assert.equal(ref.root.classList.contains('paper'),false);
  assert.ok(ref.pages[2].canvas.paint.includes('contrast'));
  assert.ok(!ref.pages[2].canvas.paint.includes('#F9F6EE'));
  await main.setFitText(false);assert.equal(ref.fitOn(),false);
  await main.setFitText(true);assert.equal(ref.fitOn(),true);
  const close=main.endCompare;close();close();
  assert.equal(main.peer,null);assert.equal(doc.closed,1);
  assert.equal(main.root.classList.contains('rd-paired'),false);assert.ok(ref.ro.done);
  assert.equal(window.count('blur'),0);assert.equal(document.count('visibilitychange'),0);
  assert.equal(main.scale,main.ownFitScale());
});

test('the paper beside shows the page it is scrolled to, and opens there again',async()=>{
  const {main,open,S}=await setup();
  await open('other');await tick();
  const ref=main.peer,first=main.current();
  assert.equal(pageOf(ref),'3 / 8쪽');
  ref.scroller.scrollTop=ref.pages[5].top;ref.scroller.emit('scroll');
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(pageOf(ref),'6 / 8쪽');
  assert.deepEqual(main.current(),first);
  main.endCompare();
  assert.equal(S.lastPair.b.page,5);
});

test('a paper read on beside is kept as the app is put away, within the moment after its last scroll, and sent at once',async()=>{
  const {main,open,document,kept}=await setup();
  await open('other');await tick();
  const ref=main.peer,away=()=>{document.hidden=true;document.emit('visibilitychange');document.hidden=false};
  away();assert.deepEqual(kept.filter(k=>k[0]==='other'),[]);   // (only looked at)
  main.host.children.at(-1).emit('wheel');ref.scroller.scrollTop=ref.pages[5].top;ref.scroller.emit('scroll');away();
  assert.deepEqual(kept.filter(k=>k[0]==='other').map(k=>[k[1],k[4]]),[[5,true]]);   // (waiting, it would hold back the other paper's place too)
  main.endCompare();
});

test('맨 위로 of the paper beside takes that one alone to its top, and back to the line it left',async()=>{
  const {main,open}=await setup();
  await open('other',4,.5);await tick();
  const ref=main.peer,first=main.scroller.scrollTop,left=ref.scroller.scrollTop;
  assert.match(ref.root.querySelector('.rd-body').inserted,/data-a="top" aria-label="맨 위로"/);
  press(ref,'top');
  assert.deepEqual([ref.scroller.scrollTop<left,ref.current().page,main.scroller.scrollTop],[true,0,first]);
  ref.goBack();assert.equal(ref.scroller.scrollTop,left);
});

test('the paper beside shows its printed pages and goes to one typed, or else to the PDF\'s own',async()=>{
  const {main,open}=await setup({texts:{v:2,pages:Array(8).fill('본문'),labels:{offset:86,confident:true}}});
  await open('other',4);await tick();
  const ref=main.peer,type=v=>{press(ref,'jump');const box=ref.root.children.at(-1);box.querySelector('input[type=number]').value=v;box.querySelector('.go').onclick();ref.updateInd()};
  assert.equal(pageOf(ref),'91 / 94쪽');
  type('89');assert.equal(ref.current().page,2);assert.equal(pageOf(ref),'89 / 94쪽');
  type('6');assert.equal(ref.current().page,5);assert.equal(pageOf(ref),'92 / 94쪽');
  type('300');assert.equal(ref.current().page,5);assert.equal(pageOf(ref),'92 / 94쪽');
});

test('reference jumps, continuous scrolling, zoom, pinch recovery and cancellation are isolated',async()=>{
  const {main,open,errors,S,window,document}=await setup();
  await open('other',4);await tick();assert.deepEqual(errors,[]);
  const ref=main.peer,box=ref.root,scroll=ref.scroller,loc=main.scroller.scrollTop;
  assert.equal(ref.current().page,4);
  scroll.scrollTop=ref.pages[1].top;scroll.emit('scroll');
  await new Promise(resolve=>setTimeout(resolve,10));assert.equal(pageOf(ref),'2 / 8쪽');
  press(ref,'zin');assert.equal(ref.zoom,1.2);press(ref,'zout');assert.ok(Math.abs(ref.zoom-1)<1e-9);ref.setZoom(1);
  const touch=(x,side)=>({clientX:x,clientY:140,target:{closest:()=>side}});
  scroll.emit('touchstart',{touches:[touch(0,scroll),touch(80,main.scroller)]});assert.ok(!ref.two);
  scroll.emit('touchstart',{touches:[touch(0,scroll),touch(80,scroll)]});
  scroll.emit('touchmove',{touches:[touch(0,scroll),touch(120,scroll)]});
  assert.ok(ref.two.pinching);window.emit('blur');assert.equal(ref.two,null);
  assert.equal(ref.zoom,1.5);assert.equal(ref.pagesEl.style.transform,'');
  assert.equal(main.zoom,1);assert.equal(main.scroller.scrollTop,loc);
  assert.equal(S.state.files.other.page,2);assert.equal(scroll.count('pointermove'),0);
  assert.equal(document.count('keydown'),0);
  box.querySelector('.cmp-head .ib').onclick();assert.equal(main.endCompare,null);
});

test('unmeasured scans use whole pages and saved paper color without artificial cropping',async()=>{
  const {main,open}=await setup({column:null});main.zoom=1.3;main.refreshFit();
  await open('other');const ref=main.peer;
  assert.equal(ref.fitOn(),false);assert.equal(ref.zoom,1.3);assert.equal(ref.inkKey(),'p');
  assert.equal(ref.pages[2].c0,0);assert.equal(ref.pages[2].c1,0);
  assert.equal(main.scale,main.ownFitScale()*1.3);
  main.endCompare();
});

test('closing a loading PDF or losing the connection leaves one usable reader',async()=>{
  let done;
  const a=await setup({remote:()=>new Promise(resolve=>{done=resolve})});
  const pending=a.open('slow');await tick();a.main.endCompare();done(a.doc);await pending;
  assert.equal(a.doc.closed,1);assert.equal(a.main.endCompare,null);assert.equal(a.errors.length,0);
  const b=await setup({remote:async()=>{throw Error('offline')}});
  await b.open('offline');assert.equal(b.errors.length,1);assert.equal(b.main.endCompare,null);
  assert.ok(!b.main.root.classList.contains('rd-paired'));assert.ok(!b.main.dead);
});

test('a paper beside, on its way from the server, shows how much of it has come until its page stands',async()=>{
  let done,far;
  const {main,doc,open}=await setup({remote:(load,part,say)=>{far=say;return new Promise(ok=>{done=ok})}}),pending=open('slow');await tick();
  const panel=main.host.children.at(-1),wait=panel.querySelector('.cmp-wait'),bar=()=>wait.querySelector('.lbar i').style.width;
  far(.25);assert.equal(bar(),'25%');far(.6);assert.equal(bar(),'60%');assert.ok(!wait.removed);
  done(doc);await pending;await tick();assert.ok(wait.removed);main.endCompare();
});

test('자리 바꾸기: the two papers change places, each at its line and in its size',async()=>{
  const asked=[],{main,open,S,errors}=await setup({openFile:async(id,at)=>{asked.push([id,at]);main.endCompare();S.readerId=id;main.setZoom(at.zoom);main.scrollToPage(0,0,false);return main}});
  await open('other',5,{y:.44,zoom:1.2});await tick();assert.deepEqual(errors,[]);
  main.scrollToPage(3,.42,false);main.setZoom(1.1);
  const left=main.localPlace(),right=main.peer.localPlace(),size=main.zoom;
  const same=(rd,at,zoom)=>{const now=rd.localPlace();assert.equal(now.page,at.page);assert.ok(Math.abs(now.y-at.y)<.01);assert.ok(Math.abs(rd.zoom-zoom)<1e-9)};
  await main.swapCompare();await tick();
  assert.deepEqual(asked,[['other',{id:'other',...right,zoom:1.2,resume:true,replace:true}]]);
  assert.equal(main.peer.o.id,'main');
  same(main,right,1.2);same(main.peer,left,size);
  assert.deepEqual([S.lastPair.a.id,S.lastPair.b.id],['other','main']);
  main.endCompare();assert.equal(main.swapCompare,null);
});

test('자리 바꾸기 after a step to a mark beside: the paper comes over at that mark, not where it was left',async()=>{
  const asked=[],{main,open}=await setup({openFile:async(id,at)=>{asked.push(at)}});
  await open('other',1);await tick();
  const ref=main.peer;
  ref.allMarks=[{id:'m1',p:5,kind:'hl',color:'#FFE461',rects:[[.1,.35,.2,.02]],text:'표시한 문장'}];ref.flash=()=>{};
  ref.wireReferenceMarks();ref.refMarkGo('next');
  const seen=ref.current();assert.equal(seen.page,5);
  await main.swapCompare();
  assert.equal(asked[0].page,5);assert.ok(Math.abs(asked[0].y-seen.y)<1e-9);
  main.endCompare();
});

test('words drawn over in the paper beside cannot be chosen there: 자리 바꾸기 is offered, not after a tap or a scroll',async()=>{
  const {main,open,errors}=await setup();
  await open('other');await tick();
  const s=main.peer.scroller,say=(type,x,wait)=>{
    errors.length=0;const at={isPrimary:true,button:0,pointerId:7,pointerType:type,clientX:10,clientY:10,target:{closest:()=>null}},now=Date.now;
    s.emit('pointerdown',at);Date.now=()=>now()+(wait||0);
    try{s.emit('pointerup',{...at,clientX:10+x})}finally{Date.now=now}
    return errors.map(e=>e[1].label);
  };
  assert.deepEqual(say('mouse',120),['자리 바꾸기']);
  for(const type of ['touch','pen'])assert.deepEqual(say(type,0,700),['자리 바꾸기'],type);
  assert.deepEqual([say('mouse',2),say('touch',0),say('touch',60,700)],[[],[],[]]);
  main.endCompare();
});

test('the tab of the paper beside changes the two about; another paper is opened by itself',async()=>{
  const did=[],S={tabs:[],readerId:'a',reader:{peer:{o:{id:'b'}},swapCompare:()=>did.push('swap')}};
  const {switchTab}=await loadShelf(shelf,'app-shelf.js',{S,openFile:id=>did.push(id)});
  switchTab('a');switchTab('b');switchTab('c');assert.deepEqual(did,['swap','c']);
});

test('Esc in a pair takes back the last thing first: the words chosen, then what stands beside',async()=>{
  const {main,open,document}=await setup();
  await open('other');document.querySelector=()=>null;
  const esc=()=>main.key({key:'Escape',preventDefault(){},target:{closest:()=>null}});
  main.root.isConnected=true;main.root.contains=()=>false;main.peer.root.contains=()=>false;main.host={classList:main.root.classList};
  main.sel={text:'골라 둔 말'};main.popKind='sel';main.clearSel=()=>{main.sel=null};main.hidePop=()=>{main.popKind=''};
  esc();assert.equal(main.sel,null);assert.equal(main.popKind,'');assert.ok(main.endCompare);
  esc();assert.equal(main.endCompare,null);
});

test('a burst of trackpad zoom events lays out the document once per animation frame',async()=>{
  const {main,open}=await setup();
  await open('other');const ref=main.peer;
  const original=ref.layout;let calls=0;
  ref.layout=function(){calls++;original.call(this)};
  for(let n=0;n<16;n++) ref.scroller.emit('wheel',{ctrlKey:true,deltaY:-1,clientX:80,clientY:150});
  await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(calls,1);assert.equal(ref.zoom,1.17);assert.equal(main.zoom,1);
  main.endCompare();
});

test('tiny footnote double tap stays anchored and goes back to fitted zoom',async()=>{
  const {main,document}=await setup(), p=main.pages[3];
  const words=p.tl=target();p.tlScale=main.scale*p.k;p.el.dataset.n=3;
  const small={getBoundingClientRect(){return {height:10}}};
  const hits={closest:q=>q==='.pg'?p.el:q==='.textLayer span'?small:null};
  document.elementsFromPoint=()=>[hits];main.noteSpans=()=>new Set([small]);
  const y=400,at=()=>(main.scroller.scrollTop+y-p.top)/p.ch,initial=at();
  main.dblZoom(150,y);assert.equal(main.zoom,2);assert.ok(Math.abs(initial-at())<.0001);
  assert.equal(p.tl,words);assert.equal(words.style.transform,'scale(2)','the words on the page stretch with it until they are laid again');
  main.dblZoom(150,y);assert.equal(main.zoom,1);assert.ok(Math.abs(initial-at())<.0001);
  assert.equal(words.style.transform,'');
  main.noteSpans=()=>new Set();main.dblZoom(150,y);
  assert.ok(main.zoom<=1.5);
});

test('a zoom measures the screen before it moves the first page, never between two pages',async()=>{
  const {main}=await setup();let moved=false;const late=[];
  for(const p of main.pages){
    Object.assign(p,{canvas:target(),cScale:main.scale,cbox:{x0:0,y0:0,x1:1,y1:1},tl:target(),tlScale:main.scale,spans:[],items:{items:[]}});
    p.el.style=new Proxy(p.el.style,{set(o,k,v){moved=true;o[k]=v;return true}});
  }
  // (a width asked for after a page was moved makes the browser lay every page out there and then)
  Object.defineProperty(main.scroller,'clientWidth',{get(){if(moved)late.push(1);return 590}});
  main.zoom=1.5;main.layout();
  assert.ok(moved);assert.equal(late.length,0);
});

test('repeated pans within one page avoid revisiting all 1,000 page objects',async()=>{
  const {main}=await setup();delete main.update;
  main.N=1000;
  for(let i=8;i<main.N;i++)main.pages.push({el:target(),n:i,w:600,h:840});
  main.layout();main.scrollToPage(4,0,false);main.scroller.clientHeight=480;
  for(const idx of main.inView())Object.assign(main.pages[idx],{canvas:target(),cScale:main.scale});
  let visits=0,updates=0;
  main.pages=new Proxy(main.pages,{get(o,k){if(typeof k==='string'&&/^\d+$/.test(k))visits++;return o[k]}});
  main.restSoon=()=>{};main.pump=()=>{};main.updateInd=()=>{updates++};
  main.update();assert.ok(visits>=1000);visits=0;
  for(let n=0;n<60;n++){main.scroller.scrollTop++;main.update(true)}
  assert.ok(visits<60*40);assert.equal(updates,61);
  main.scrollToPage(57,0,false);visits=0;main.update(true);assert.ok(visits>=1000);
});

test('Pencil contact stops pending picture work in both panes and not the main canvas',async()=>{
  const {main}=await setup(),cancelled=[];
  main.resting=true;main.bgPage={ptask:{cancel:()=>cancelled.push('picture')}};
  // The other pane is a Reader too: stopBackground asks each side to stop its own preview.
  main.peer=Object.assign(Object.create(Object.getPrototypeOf(main)),{resting:true,bgPage:{dtask:{cancel:()=>cancelled.push('detail')}}});
  main.drawing={task:{cancel:()=>cancelled.push('foreground')}};
  main.stopBackground();
  assert.deepEqual(cancelled,['picture','detail']);assert.ok(main.bgCut && main.peer.bgCut);
});

test('large zoom sharpens the viewport at native density within the canvas budget',async()=>{
  const {main,window}=await setup();window.devicePixelRatio=2;
  const s=main.scroller;
  s.clientWidth=1680;s.clientHeight=1350;
  s.getBoundingClientRect=()=>({left:0,right:1680,top:0,bottom:1350,width:1680,height:1350});
  const p=main.pages[0];let renders=0;
  Object.assign(p,{canvas:{dataset:{ratio:1},after(){}},cScale:main.scale,cw:3100,ch:4300,ml:0,c0:0,c1:0,
    pdfPage:{getViewport:v=>v,render(){renders++;return {promise:Promise.resolve()}}}});
  main.inner=3100;main.inView=()=>[0,0];
  p.el.getBoundingClientRect=()=>({left:-200,top:-600,width:3100,height:4300});
  await main.details();
  assert.equal(p.detail.k,2);assert.ok(p.detail.el.width*p.detail.el.height<=12000000);
  assert.ok(p.detail.x0<=200&&p.detail.y0<=600&&p.detail.x1>=1880&&p.detail.y1>=1950);
  await main.details();assert.equal(renders,1);
});

test('a sparse page keeps top and bottom intact and longer footnotes extend the visible area',async()=>{
  const {main}=await setup();
  const pages=main.pages.slice(1,3);
  main.A={textBounds:page=>page.bounds};
  pages.forEach((p,i)=>{
    p.pdfPage={};p.tc={};p.items={bounds:i?{t:57,b:821}:null};
    assert.ok(p.c0>0&&p.c1>0);main.checkCut(p,{});
  });
  assert.equal(pages[0].c0+pages[0].c1,0);
  assert.ok(pages[1].ch-pages[1].c1>821*main.scale);
});
test('rounded device pixels stay within the 12 MP canvas limit',async()=>{
  const {main}=await setup();
  for(const w of [100,473,590,1024,1680,2033,2641,3003,4000])for(const h of [200,945,1800,3212,8319])
    for(const r of [1,1.25,2,2.625,3]){
      const k=main.rasterScale(w,h,r);
      assert.ok(k>0&&k<=r);assert.ok(Math.round(w*k)*Math.round(h*k)<=12e6);
    }
});
test('reopens the pair on the right page and saves final positions and scale without saving excerpts',async()=>{
  const {main,open,S,window}=await setup();
  await open('other',4,{page:4,y:.31,zoom:1.2});await tick();
  assert.equal(main.peer.current().page,4);assert.ok(Math.abs(main.peer.zoom-1.2)<.001);
  main.peer.scrollToPage(6,.36,false);main.scrollToPage(5,.38,false);
  window.emit('pagehide');assert.equal(S.lastPair.b.page,6);
  main.endCompare();
  assert.equal(S.lastPair.a.page,5);assert.equal(S.lastPair.b.id,'other');
  assert.deepEqual(Object.keys(S.lastPair.a).sort(),['id','page','y','zoom']);
  assert.equal(window.count('pagehide'),0);
});
test('reference footnotes preserve a brief detour but resume where sustained reading continued',async()=>{
  const {main,open,S,window}=await setup();
  await open('other',1,{y:.48});await tick();
  const ref=main.peer,initial=ref.scroller.scrollTop,primary=main.current();
  const jump=()=>{ref.jumpFoot({page:3,y:.45});ref.updateInd();ref.jumpT=performance.now()-2000};
  const read=i=>{ref.scroller.scrollTop=ref.pages[i].top;ref.updateInd();assert.equal(ref.current().page,i)};
  jump();read(4);read(5);
  window.emit('pagehide');
  assert.equal(S.lastPair.b.page,1);
  ref.goBack();ref.updateInd();
  assert.ok(Math.abs(ref.scroller.scrollTop-initial)<.01);
  jump();read(4);read(5);
  assert.equal(ref.place().page,1);
  read(6);window.emit('pagehide');
  assert.equal(S.lastPair.b.page,6);
  assert.deepEqual(main.current(),primary);
  main.endCompare();
  const saved=S.lastPair.b;
  assert.equal(saved.page,6);
  await open(saved.id,saved.page,saved);await tick();
  assert.equal(main.peer.current().page,6);
  assert.ok(Math.abs(main.peer.current().y-saved.y)<.001);
  main.endCompare();
});
test('two papers side by side: the first keeps the line of its whole screen, the second its place only once it is read on',async()=>{
  const {main,open,S,kept}=await setup(),tab=S.tabs[1],half=main.scroller.clientHeight/2,line=main.current().y;
  main.scroller.clientHeight=half;
  await open('other');await tick();
  assert.ok(main.current().y<line,'in half the height another line is the one read');
  main.scroller.clientHeight=half*2;main.endCompare();
  assert.deepEqual(kept.map(k=>[k[0],k[3]]),[['main',false]],'kept once the pair is parted');assert.ok(Math.abs(kept[0][2]-line)<.002);
  assert.deepEqual([tab.page,tab.y],[2,.4],'a glance leaves the other paper where it was');
  // (moved by the app itself — its pages laid anew — is not read on; moved by hand is)
  for(const [touch,page] of [[false,2],[true,5]]){
    kept.length=0;await open('other');await tick();const ref=main.peer;
    if(touch)ref.root.emit('pointerdown');
    ref.scroller.scrollTop=ref.pages[5].top;ref.updateInd();const at=ref.place();main.endCompare();
    assert.equal(tab.page,page);
    assert.deepEqual(kept.filter(k=>k[0]==='other').map(k=>k.slice(1,3)),touch?[[at.page,at.y]]:[]);
  }
});
test('page-local footnotes need a unique reference, text and an unambiguous tap',async()=>{
  const {main}=await setup();
  const ref={x:27,y:40,w:5,h:8,no:9},note={no:9,text:'법학연구',y0:618};
  // A page whose text has been read (items) is the only kind that can answer a footnote tap.
  const p={items:{},footData:{refs:[ref],notes:[note]}};
  assert.equal(main.localFoot({footData:p.footData},30,42,2),undefined);
  main.A={footnotes(){}};
  assert.equal(main.localFoot(p,30,42,2),note);
  assert.equal(main.localFoot(p,50,42,2),undefined);
  p.footData.notes.push({...note});assert.equal(main.localFoot(p,30,42,2),undefined);
  p.footData.notes.pop();p.footData.refs.push({...ref,x:38});assert.equal(main.localFoot(p,30,42,2),undefined);
});
test('numeric internal PDF links preserve the reading position, and external, stale and ambiguous links do nothing',async()=>{
  const {main}=await setup();main.$=()=>null;
  const view={height:800,convertToViewportRectangle:a=>a,convertToViewportPoint:(x,y)=>[x,800-y]};
  const a={subtype:'Link',rect:[10,20,18,30],dest:'note'};
  const links=[a],pg={getViewport:()=>view,getAnnotations:async()=>links};
  main.doc={getPage:async()=>pg,getDestination:async()=>[{num:5},{name:'XYZ'},10,200],getPageIndex:async()=>5};
  const p={n:3,pdfPage:pg},go=()=>main.linkedFoot(p,12,25,()=>true);
  const to=await go();assert.deepEqual(to,{page:5,y:.75});
  const before=main.scroller.scrollTop;main.jumpFoot(to);assert.equal(main.current().page,5);main.goBack();
  assert.ok(Math.abs(main.scroller.scrollTop-before)<.01);
  a.url='https://external.invalid';assert.equal(await go(),undefined);
  delete a.url;links.push(a);assert.equal(await go(),undefined);
  links.pop();assert.equal(await main.linkedFoot(p,12,25,()=>false),undefined);
  a.dest=[0,{name:'FitH'},700];assert.deepEqual(await go(),{page:0,y:.125});
  a.dest=[8,{name:'FitH'},700];assert.equal(await go(),undefined);
});
test('new pointer or scrolling cancels a queued footnote before it can redirect the reader',async()=>{
  const {main}=await setup();const p=main.pages[3];
  p.items={W:600,H:840,items:[{s:'1',x:299,y:420,h:7,w:6}]};
  let calls=0;main.localFoot=()=>{calls++};main.linkedFoot=()=>{calls++};
  main.footTap(p,.5,.5,10,10,'touch');assert.ok(main.footRequest);main.cancelFoot();
  main.footTap(p,.5,.5,10,10,'mouse');main.scroller.scrollTop+=70;
  await new Promise(res=>setTimeout(res,370));assert.equal(calls,0);
});

test('reference footnote opens locally, returns to the same position and dismisses on closing the pair',async()=>{
  const {main,open}=await setup();
  await open('other');await tick();
  const other=main.peer,s=other.scroller, left=main.scroller.scrollTop, top=s.scrollTop;
  const p=other.pages[2],node=target();
  node.dataset.n='2';node.getBoundingClientRect=()=>({left:590,top:0,width:600,height:840});
  p.items={W:600,H:840,items:[{s:'3',x:298,y:420,h:8,w:6}]};
  const n=other.$('.rd-note');n.hidden=true;n.replaceChildren=()=>{n.children=[]};
  n.querySelector('[data-act="dock"]').removeAttribute=()=>{};
  other.localFoot=()=>({no:3,text:'비교 문서 각주',y0:708});
  const e={isPrimary:true,pointerId:1,button:0,pointerType:'touch',clientX:890,clientY:420,target:{closest:()=>node}};
  const tap=()=>{s.emit('pointerdown',e);s.emit('pointerup',e);};
  tap();await new Promise(r=>setTimeout(r,380));
  assert.equal(other.noteView?.text,'비교 문서 각주');
  assert.equal(n.querySelector('.note-t').innerHTML,'비교 문서 각주');assert.equal(n.hidden,false);
  assert.equal(n.classList.contains('foot-view'),true);
  assert.equal(main.noteView,undefined);assert.equal(main.scroller.scrollTop,left);assert.equal(s.scrollTop,top);
  other.hideNote(true);other.jumpFoot({page:5,y:.7});assert.ok(other.ret.foot);other.goBack();
  assert.equal(s.scrollTop,top);assert.equal(main.scroller.scrollTop,left);
  tap();s.emit('pointercancel',e);assert.equal(other.footRequest,null);
  tap();s.emit('scroll');assert.equal(other.footRequest,null);
  tap();main.endCompare();assert.equal(other.footRequest,null);
});
test('a captured tap released across the split cannot open a main citation or complete a double tap',async()=>{
  const {main,open}=await setup();
  await open('other');await tick();
  try {
    const own=main.pages[2];
    own.cases=[{no:'2023헌라5',rects:[[.10,.48,.2,.04]]}];
    const opened=[];
    main.hidePop=()=>{};
    main.refPop=c=>opened.push(c.no);
    main.dblZoom=()=>opened.push('zoom');
    // this paper's pane ends at 590: from there on lies the other one, its page of the same number beside
    own.el.getBoundingClientRect=()=>({left:510,top:0,width:780,height:840});
    main.pagesEl.getBoundingClientRect=()=>({top:320-own.top});
    function lift(x){
      main.tapStart={x:x-3,y:420,id:1,t:Date.now()};
      main.completeInput({type:'pointerup',pointerId:1,pointerType:'touch',clientX:x,clientY:420});
    }
    lift(591);
    assert.deepEqual(opened,[]);
    main.lastTap={x:589,y:420,t:Date.now()};
    lift(591);
    assert.deepEqual(opened,[]);
    lift(589);
    assert.deepEqual(opened,['2023헌라5']);
    lift(589);
    assert.deepEqual(opened,['2023헌라5','zoom']);
  } finally { main.endCompare(); }
});

test('rotating a comparison at a footnote preserves the return until three manual page turns',async()=>{
  const {main,open,S,window}=await setup();
  await open('other',1,{y:.48});await tick();
  const ref=main.peer;
  const resize=(w,h)=>{
    for(const pane of [main,ref]){
      pane.scroller.clientWidth=w/2;
      pane.scroller.clientHeight=h-56;
    }
    main.refreshFit();ref.ro.fire();ref.update(true);
  };
  try {
    resize(1180,820);
    const initial=ref.current();
    for(const readOn of [false,true]){
      ref.jumpFoot({page:3,y:.86});ref.updateInd();
      ref.jumpT=performance.now()-2000;
      // The reading line crosses a page boundary while the same footnote stays visible.
      for(let i=0;i<2;i++){
        resize(820,1180);assert.equal(ref.current().page,4);
        resize(1180,820);assert.equal(ref.current().page,3);
      }
      window.emit('pagehide');
      assert.equal(S.lastPair.b.page,initial.page);
      assert.ok(Math.abs(S.lastPair.b.y-initial.y)<.001);
      if(!readOn){
        ref.goBack();ref.updateInd();
        assert.equal(ref.current().page,initial.page);
        assert.ok(Math.abs(ref.current().y-initial.y)<.001);
        continue;
      }
      for(const i of [4,5,6]){
        ref.scroller.scrollTop=ref.pages[i].top;ref.update(true);
        window.emit('pagehide');
        assert.equal(S.lastPair.b.page,i===6?6:initial.page);
      }
    }
  } finally { main.endCompare(); }
});


test('comparison reuses only public citation lookups and closes without dock side effects',async()=>{
  const {main,open}=await setup();
  const decision=()=>{},article=()=>{},courtCase=()=>{};
  Object.assign(main.o,{decision,article,courtCase,onPolish:()=>{},onRelated:()=>{}});
  await open('other');await tick();
  try {
    const ref=main.peer;
    assert.equal(ref.o.decision,decision);
    assert.equal(ref.o.article,article);
    assert.equal(ref.o.courtCase,courtCase);
    assert.equal(ref.o.onPolish,undefined);assert.equal(ref.o.onRelated,undefined);
    // Closing while a case reached from a footnote is visible must re-enable
    // normal single-reader docking, without deleting that citation.
    const old=main.$,dock={hidden:true};
    main.$=q=>q==='.rd-note [data-act="dock"]'?dock:old(q);
    main.noteView={kind:'footnote'};
    main.noteView={kind:'case',no:'2024헌나8'};
    main.endCompare();
    assert.equal(dock.hidden,false);
    assert.equal(main.noteView.no,'2024헌나8');
    assert.equal(main.endCompare,null);
  } finally { main.endCompare?.(); }
});

test('comparison mark navigation walks same-line siblings, excludes light orange and keeps the reading place',async()=>{
  const {main,open,errors}=await setup();
  await open('other',0);await tick();assert.deepEqual(errors,[]);
  const ref=main.peer, root=ref.root, original=main.scroller.scrollTop;
  ref.allMarks=[
    {id:'m1',p:3,kind:'hl',color:'#FFE461',rects:[[.1,.35,.2,.02]],text:'First'},
    {id:'m2',p:3,kind:'ul',color:'#AAAAAA',rects:[[.4,.35,.2,.02]],text:'Second'},
    {id:'m3',p:5,kind:'hl',color:'#FFE461',rects:[[.1,.35,.2,.02]],text:'Third'},
    {id:'m4',p:5,kind:'hl',color:'#FFC78E',rects:[[.1,.4,.2,.02]],text:'Not included'},
    {id:'m5',p:6,kind:'hl',color:'#FFE461',rects:[[.1,.35,.2,.02]],text:'Removed',del:true}
  ];
  const flashed=[];ref.flash=id=>flashed.push(id);
  ref.wireReferenceMarks();ref.refMarkPaint();
  const box=root.querySelector('.cmp-marknav'), prev=box.querySelector('[data-markstep="prev"]'), next=box.querySelector('[data-markstep="next"]'), quote=box.querySelector('[data-markstep="quote"]');
  assert.ok(prev.disabled);assert.ok(!next.disabled);assert.ok(quote.disabled);const first=ref.scroller.scrollTop;
  for(const [i,page] of [[0,3],[1,3],[2,5]]){ref.refMarkGo('next');assert.equal(ref.refMarkTargets().i,i);assert.equal(ref.current().page,page);}
  assert.ok(next.disabled);
  assert.deepEqual(flashed,['m1','m2','m3']);
  ref.refMarkGo('prev');assert.equal(ref.refMarkTargets().i,1);
  assert.equal(quote.textContent,'표시 2/3');
  assert.equal(main.scroller.scrollTop,original);
  assert.equal(ref.retTop(),first);
  main.endCompare();
});

test('split panes keep the reading line and page-relative column across rotation and browser clamping',async()=>{
  const {main,open,window,S}=await setup();
  await open('other');await tick();
  try {
    const ref=main.peer;
    for (const r of [main,ref]) {
      const s=r.scroller;
      Object.defineProperty(s,'scrollWidth',{get:()=>Math.max(s.clientWidth,parseFloat(r.pagesEl.style.width))});
      r.setZoom(r===main?2:3);
      r.scrollToPage(4,.71,false);
      r.restoreColumn(4,.58);
    }
    const before=[main.localPlace(),ref.localPlace()];
    for (const [w,h] of [[390,1090],[590,720]]) {
      for (const r of [main,ref]) Object.assign(r.scroller,{clientWidth:w,clientHeight:h});
      main.refreshPair();
      window.emit('pagehide');
      for (const [i,pos] of [S.lastPair.a,S.lastPair.b].entries()) {
        assert.equal(pos.page,4);
        assert.equal(pos.zoom,2+i);
        assert.ok(Math.abs(pos.y-before[i].y)<.002);
        assert.ok(Math.abs(pos.x-.58)<.002);
      }
    }
    const s=ref.scroller;
    await main.setFitText(false);
    ref.setZoom(3);ref.scrollToPage(4,.71,false);
    ref.restoreColumn(4,.99);
    const x=ref.localPlace().x;
    s.clientWidth=805;
    s.scrollLeft=s.scrollWidth-s.clientWidth;
    ref.refreshFit();
    assert.ok(Math.abs(ref.localPlace().x-x)<.01);
    const left=s.scrollLeft;
    for(const bad of [-.3,2,NaN,undefined]) ref.restoreColumn(4,bad);
    assert.equal(s.scrollLeft,left);
  } finally { main.endCompare(); }
});

test('a tab snapshot preserves the body column through a footnote without changing synced position fields',async()=>{
  const {main}=await setup(), s=main.scroller;
  main.setZoom(2);
  s.scrollWidth=parseFloat(main.pagesEl.style.width);
  main.scrollToPage(2,.58,false);
  main.restoreColumn(2,.6);
  const body=main.localPlace();
  main.leave();main.ret.foot=true;
  main.scrollToPage(6,.4,false);s.scrollLeft=0;
  const saved=main.localPlace();
  assert.equal(saved.page,2);
  assert.ok(Math.abs(body.x-saved.x)<.001 && Math.abs(saved.y-body.y)<.001);
  assert.ok(!('x' in main.place()));
  main.ret=null;s.scrollWidth=s.clientWidth;
  assert.ok(!('x' in main.localPlace()));
});

test('releasing a translated pinch keeps the same PDF point under the fingers after an initial pan',async()=>{
  for(const fit of [true,false]){
    const {main}=await setup();
    if(!fit)await main.setFitText(false);
    const s=main.scroller;
    Object.defineProperty(s,'scrollWidth',{get:()=>Math.max(s.clientWidth,parseFloat(main.pagesEl.style.width))});
    main.scrollToPage(4,.51,false);
    const p=main.pages[4], top=s.scrollTop;
    const center=()=>main.pageLeft(p,s.scrollWidth)+p.cw*.5-s.scrollLeft;
    const x=center(), y=p.top+p.ch*.51-top;
    const touch=(dx,dy,d)=>({preventDefault(){},touches:[-1,1].map(i=>({identifier:i+1,clientX:x+dx+i*d,clientY:y+dy}))});
    main.twoStart(touch(0,0,100));
    main.twoMove(touch(0,50,100));
    assert.equal(s.scrollTop,top-50);
    main.twoMove(touch(30,85,150));
    assert.equal(main.pagesEl.style.transform,'translate(30px, 35px) scale(1.5)');
    main.twoEnd({touches:[]});
    assert.equal(main.zoom,1.5);
    assert.ok(Math.abs(center()-x-30)<1);
    assert.ok(Math.abs(p.top+p.ch*.51-s.scrollTop-y-85)<1);
  }
});
