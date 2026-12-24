import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readerWith } from './lib-module-harness.mjs';
for (const dir of ['site/shelf','../1502','../0608']) {
  const at=new URL(dir,import.meta.url);   // (the shipped Reader, reader.js)
  const [cases,laws]=await Promise.all(['cases','laws'].map(f=>import(at+'/'+f+'.js')));
  const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
  async function fixture() {
    const canvases=[],renders=[],texts=[];
    const document={createElement(){const c={width:0,height:0,remove(){},getContext(){return {fillRect(){}}}};canvases.push(c);return c}};
    const pdfPage={getViewport({scale}){return {width:600*scale,height:800*scale}},
      render(){const g=deferred();const job={...g,cancel(){g.reject(new Error('cancelled'))}};renders.push(job);return job},
      cleanup(){return true}};
    const layer=()=>({style:{setProperty(){}},remove(){},children:[]});
    const pdfjs={AnnotationMode:{ENABLE:1}, TextLayer:class {
      constructor({container}){this.div=container;this.textDivs=[{},{}];this.wait=deferred();texts.push(this)}
      render(){return this.wait.promise}
      cancel(){this.wait.reject(new Error('cancelled'))}
    }};
    const Reader=await readerWith(at,{...cases,...laws,document,lib:async()=>pdfjs,lineSpaces:()=>null,el:layer,pageItems:async()=>({page:{items:[{},{}]},textContent:{items:[{},{}]}}),SNAP_W:220});
    const p={n:0,el:{children:[],classList:{remove(){}},appendChild(x){this.children.push(x)}},pdfPage,cScale:1,canvas:document.createElement('canvas')};
    const rd=Object.assign(Object.create(Reader.prototype),{doc:{},o:{},scale:1,dead:false,fitOn:()=>false,dropDetail(){},casesFor(){this.scans=(this.scans||0)+1},hideCut(){},current(){return {page:0}},pumping:true,bgCut:false,snapshot(){}});
    return {rd,p,texts,renders,canvases,document};
  }
  const ready=async a=>{for(let n=0;n<25&&!a.length;n++)await Promise.resolve();assert.ok(a.length)};
  test(dir+' small pans in a magnified comparison leave a backed neighbour at preview size until needed',async()=>{
    const {rd}=await fixture();
    Object.assign(rd,{peer:{},zoom:2.5,scroller:{scrollTop:2500,clientHeight:1000},pages:[{snap:'a'},{},{snap:'b'}],
      pageAtY:y=>Math.floor(y/2000),approach:12});
    for (const dir of [-1,1]) {
      const p=rd.pages[1+dir], ahead=dir<0?[0,1]:[1,2];
      rd.approach=12*dir;
      assert.deepEqual(rd.paintWindow(),[1,1]);
      rd.approach=270*dir;
      assert.deepEqual(rd.paintWindow(),ahead);
      rd.approach=12*dir;
      rd.drawing=p;
      assert.deepEqual(rd.paintWindow(),ahead);
      rd.drawing=null;
      p.canvas={};
      assert.deepEqual(rd.paintWindow(),ahead);
      p.canvas=p.snap=null;
      assert.deepEqual(rd.paintWindow(),ahead);
      p.snap='ready';
      rd.scroller.scrollTop=2500+dir*350;
      assert.deepEqual(rd.paintWindow(),ahead);
      rd.scroller.scrollTop=2500;
    }
  });
  test(dir+' overscan follows comparison scroll without moving the visible range or competing with a gesture',async()=>{
    const {rd}=await fixture();
    Object.assign(rd,{peer:{},zoom:2.5,scroller:{scrollTop:2500,clientHeight:1000},
      pageAtY:y=>Math.floor(y/2000),approach:80});
    assert.deepEqual(rd.paintWindow(),[1,2]);
    assert.deepEqual(rd.inView(),[1,1]);
    rd.approach=-80;
    assert.deepEqual(rd.paintWindow(),[0,1]);
    for (const flag of ['press','drag','two']) {
      rd[flag]=true;
      assert.deepEqual(rd.paintWindow(),[1,1]);
      rd[flag]=false;
    }
    rd.approach=0;
    assert.deepEqual(rd.paintWindow(),[1,1]);
    rd.approach=80; rd.zoom=1;
    assert.deepEqual(rd.paintWindow(),[1,1]);
    rd.zoom=2.5; rd.peer=null;
    assert.deepEqual(rd.paintWindow(),[1,1]);
  });
  test(dir+' a slow page request cannot block the next destination or attach stale results',async()=>{
    const {rd,p}=await fixture(), gate=deferred(), visits=[];
    Object.assign(p,{pdfPage:null,sized:false,cScale:0});
    Object.assign(rd,{pumping:false,restSoon(){},nextToRender(){return [p,{n:90}][visits.length]},
      doc:{getPage:()=>gate.promise},applySizes(){assert.fail('released page changed the layout')}});
    const draw=rd.draw.bind(rd);
    rd.draw=async page=>{visits.push(page.n);if(page===p)await draw(page)};
    const run=rd.pump();
    rd.release(p,90);
    await new Promise(r=>setImmediate(r));
    const order=visits.slice();
    gate.resolve({getViewport:()=>({width:600,height:800})});
    await run;
    await new Promise(r=>setImmediate(r));
    assert.equal(p.pdfPage,null);
    assert.deepEqual(order,[0,90]);
    assert.equal(p.busy,false);
    assert.equal(p.failed,undefined);
  });
  test(dir+' charge comparison pages against the pixel budget before measurement',async()=>{
    const {rd}=await fixture();
    const keep=(await readerWith(at,{window:{devicePixelRatio:2},MAX_PIXELS:12e6,BUDGET:40e6,KEEP:1})).prototype.keepRange;
    Object.assign(rd,{o:{comparison:true},scroller:{clientWidth:680,clientHeight:980},pages:[{},{sized:true},{}],visBox:()=>({x0:0,y0:0,x1:1700,y1:2300})});
    assert.deepEqual(keep.call(rd,[1,1]),[1,1]);
    rd.visBox=()=>({x0:0,y0:0,x1:620,y1:825});
    assert.deepEqual(keep.call(rd,[1,1]),[0,2]);
  });
  test(dir+' releases detached span references but preserves extracted evidence',async()=>{
    const {rd,p}=await fixture();p.tl={remove(){}};p.spans=Array.from({length:500},()=>({}));p.items={items:['source']};p.tc={items:['source']};
    const {items,tc}=p;rd.release(p,99);
    assert.equal(p.spans,null);assert.equal(p.tl,null);assert.equal(p.items,items);assert.equal(p.tc,tc);
  });
  test(dir+' discards late text layer after leaving a page',async()=>{
    const {rd,p,texts}=await fixture();const first=rd.textLayer(p,1);await ready(texts);
    rd.release(p,99);texts[0].wait.resolve();await first;
    assert.equal(p.el.children.length,0);assert.ok(!p.tl);assert.ok(!rd.scans);
  });
  test(dir+' reopening the same page accepts only the new canvas text layer',async()=>{
    const {rd,p,texts,document}=await fixture();const first=rd.textLayer(p,1);await ready(texts);
    rd.release(p,99);p.cScale=1;p.canvas=document.createElement('canvas');
    const second=rd.textLayer(p,1);for(let n=0;n<25&&texts.length<2;n++)await Promise.resolve();assert.equal(texts.length,2);
    texts[1].wait.resolve();await second;texts[0].wait.resolve();await first;
    assert.equal(p.el.children.length,1);assert.equal(rd.scans,1);assert.ok(p.tl);
  });
  test(dir+' the texts of the paper come while a page read before is far away: its citations are read again once it is back',async()=>{
    const {rd,p,texts,document}=await fixture(), words='제1항의 금지는 동법 제255조로 처벌한다.', bar={hidden:true};
    delete rd.casesFor;
    globalThis.NodeFilter={SHOW_TEXT:4,SHOW_ELEMENT:1};
    Object.assign(document,{createTreeWalker:()=>{let n=0;return {nextNode(){return !n++&&(this.currentNode={nodeType:3,data:words})}}},createRange:()=>({setStart(){},setEnd(){}}),createDocumentFragment:()=>({appendChild(){}})});
    Object.assign(rd,{pages:[{},p],$:()=>bar,rectsFor:()=>[[0,0,.5,.1]],overlay:()=>({appendChild(){}})});
    Object.assign(p,{n:1,cw:600,ch:800});p.el.querySelector=()=>null;
    const read=async()=>{p.cScale=1;p.canvas=document.createElement('canvas');const n=texts.length,run=rd.textLayer(p,1);while(texts.length===n)await Promise.resolve();texts[n].wait.resolve();await run;return rd.caseAt(p,.1,.05)?.law};
    assert.equal(await read(),undefined,'which law is meant stands on the page before');
    rd.release(p,99);rd.setIndex({pages:['공직선거법 제93조 제1항은 금지를 정한다.',words]});
    assert.equal(await read(),'공직선거법');
  });
  test(dir+' crop reflow waits for the replacement canvas text layer',async()=>{
    const {rd,p,texts,document}=await fixture();
    rd.fitOn=()=>true;
    rd.checkCut=()=>{p.cScale=-1;};
    await rd.textLayer(p,1);
    assert.equal(texts.length,0);
    p.canvas=document.createElement('canvas');p.cScale=1;rd.checkCut=()=>{};
    const next=rd.textLayer(p,1);await ready(texts);texts[0].wait.resolve();await next;
    assert.equal(p.el.children.length,1);
  });
  test(dir+' a chosen passage survives a zoom on a page whose running head is cut away',async()=>{
    const {rd,p,texts}=await fixture();
    const words=['법학연구 제1권','비례원칙'];
    const layer=ws=>{   // a text layer of these runs; a run taken out leaves it (hideCut)
      const kids=ws.map(data=>{const sp={remove(){}};sp.firstChild={nodeType:3,data,length:data.length,parentNode:sp,isConnected:true};return sp});
      for(const sp of kids)sp.take=()=>kids.splice(kids.indexOf(sp),1);
      return {kids:kids.slice(),remove(){},contains:n=>kids.some(k=>k.firstChild===n),querySelectorAll:()=>kids,get textContent(){return kids.map(k=>k.firstChild.data).join('')}};
    };
    const old=p.tl=layer(words);old.kids[0].take();p.tlScale=1;
    rd.scale=p.cScale=2;rd.drawSel=()=>false;
    const chosen=old.kids[1].firstChild;rd.sel={a:{node:chosen,offset:0},b:{node:chosen,offset:4}};
    rd.hideCut=q=>{q.tl.kids[0].take()};
    const run=rd.textLayer(p,2);await ready(texts);
    const next=layer(words);Object.defineProperties(texts[0].div,Object.getOwnPropertyDescriptors(next));
    texts[0].wait.resolve();await run;
    assert.equal(rd.sel?.a.node,next.kids[1].firstChild);assert.equal(rd.sel.b.offset,4);
  });
  test(dir+' jumping away during page preparation skips the stale raster',async()=>{
    const {rd,p,canvases}=await fixture();const gate=deferred();
    rd.ensureSize=()=>gate.promise;
    rd.visBox=()=>{throw new Error('stale raster preparation')};
    const count=canvases.length,run=rd.draw(p);rd.release(p,90);gate.resolve();await run;
    assert.equal(canvases.length,count);
  });
  test(dir+' cancelled PDF preview releases the temporary raster immediately',async()=>{
    const {rd,p,renders,canvases}=await fixture();const run=rd.picture(p);await ready(renders);const c=canvases.at(-1);assert.ok(c.width*c.height>0);
    renders[0].cancel();await run;assert.equal(c.width*c.height,0);assert.equal(p.ptask,null);assert.equal(p.busy,false);
  });
  test(dir+' completed preview is available to snapshot before freeing its raster',async()=>{
    const {rd,p,renders,canvases}=await fixture();let copied=0;rd.snapshot=(_,c)=>copied=c.width*c.height;
    const run=rd.picture(p);await ready(renders);renders[0].resolve();await run;
    assert.ok(copied>0);assert.equal(canvases.at(-1).width*canvases.at(-1).height,0);
  });
}
