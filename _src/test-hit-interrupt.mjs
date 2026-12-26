import {test} from 'node:test';
import assert from 'node:assert/strict';
import { readerWith } from './lib-module-harness.mjs';

// Keep the delayed search correction under a deterministic clock, including
// the case where a contact has already ended by the time the layer is ready.
for (const dir of ['site/shelf','../1502','../0608']) {
  async function setup(){
    const tasks=new Map(); let id=0;
    const document={addEventListener(){}},window={addEventListener(){}};
    const env={document,window,innerWidth:800,NEAR:1,ResizeObserver:class {observe(){}},
      setTimeout(fn,ms){tasks.set(++id,{fn,ms});return id},clearTimeout:k=>tasks.delete(k)};
    const Reader=await readerWith(new URL(dir,import.meta.url),env);   // (the shipped Reader, reader.js)
    const scroller={scrollTop:40,scrollLeft:0,addEventListener(){},scrollTo({top}){this.scrollTop=top},
      getBoundingClientRect:()=>({top:0,height:100})};
    const r=Object.assign(Object.create(Reader.prototype),{
      scroller,pages:[{top:0,ch:1000}],scale:1,hits:[{page:0},{page:0}],
      root:{classList:{contains:()=>false},querySelectorAll:()=>[]},$:()=>({hidden:true,setAttribute(){},querySelectorAll:()=>[]}),
      pageAtY:()=>0,readingAt:()=>({page:0,f:.07}),retFit(){},
      drawn:false,   // (the words of the page: laid only as the delayed look comes)
      scrollToPage(){scroller.scrollTop=100},markCur(p,i){return this.drawn?{getBoundingClientRect:()=>({top:70+i*20-(scroller.scrollTop-100),bottom:190+i*20})}:null},
      caretAt(){},clearSel(){},hidePop(){},loupeOff(){},stopBackground(){},watchContact(){}
    });
    r.wire();r.gotoHit(0);
    const flush=()=>{r.drawn=true;for(const [k,t] of tasks)if(t.ms===150){tasks.delete(k);t.fn()}};
    return {r,scroller,flush,document};
  }
  test(dir+' only the last search jump recenters, and returning dismisses the queued correction',async()=>{
    const {r,scroller,flush}=await setup();
    r.retWalk=2;r.gotoHit(1);flush();
    assert.equal(scroller.scrollTop,155);
    assert.equal(r.retWalk,0);
    r.drawn=false;r.gotoHit(0);r.goBack();flush();
    assert.equal(scroller.scrollTop,40);
  });
  test(dir+' search cannot move text under a Pencil, a finger or a pinch',async()=>{
    for(const kind of ['pen','touch','tap','pinch']){
      const {r,scroller,flush}=await setup();
      if(kind==='pinch'){
        r.twoStart({touches:[{clientX:10,clientY:20},{clientX:60,clientY:20}],preventDefault(){}});
        assert.ok(r.two);r.twoEnd({touches:[]});
      }else{
        r.down({pointerType:kind==='tap'?'touch':kind,pointerId:1,isPrimary:true,clientX:5,clientY:8,
          target:{closest:s=>s==='.textLayer'},preventDefault(){}});
        assert.ok(r.press||r.drag);
        if(kind==='tap')r.endPress();
      }
      flush();assert.equal(scroller.scrollTop,100,kind);
    }
  });
  test(dir+' a manual pan, zoom or app switch supersedes the delayed alignment',async()=>{
    for(const act of ['pan','horizontal','zoom','hidden','blur']){
      const {r,scroller,flush,document}=await setup();
      if(act==='pan')scroller.scrollTop+=70;
      if(act==='horizontal')scroller.scrollLeft+=40;
      if(act==='zoom')r.scale=1.3;
      if(act==='hidden'){document.hidden=true;r.onReaderHidden();document.hidden=false}
      if(act==='blur')r.onBlur();
      const y=scroller.scrollTop;flush();assert.equal(scroller.scrollTop,y,act);
    }
  });
  // One press, one move: to the word where its page's words are laid, to its line where only the page's text is known. The
  // page itself comes first only where neither can be told in time; a word in sight then stays where it is.
  test(dir+' a hit is reached in one move',async()=>{
    const jobs=[]; let read;
    const Reader=await readerWith(new URL(dir,import.meta.url),{...await import(new URL(dir+'/naming.js',import.meta.url)),innerWidth:800,setTimeout:(fn)=>jobs.push(fn),clearTimeout(){},
      pageItems:()=>new Promise((ok,no)=>{read=(page)=>page?ok({page}):no(new Error('offline'))})});
    const page={W:600,H:1000,items:[{s:'앞의 글',x:60,y:310,w:80,h:10},{s:'기본권의 제한',x:60,y:710,w:120,h:10}]};
    const setup=(more={})=>{
      jobs.length=0;let at=0;const moves=[];
      const scroller={get scrollTop(){return at},set scrollTop(v){at=v;moves.push(v)},scrollLeft:0,scrollTo({top}){this.scrollTop=top},
        clientWidth:600,scrollWidth:600,clientHeight:800,scrollHeight:9000,getBoundingClientRect:()=>({top:0,left:0,height:800})};
      const box=(top)=>({getBoundingClientRect:()=>({top:top-at,bottom:top-at+10,left:60,width:30,height:10})});
      const p={n:3,top:3000,ch:1000,sized:true,el:box(3000),...more};
      const r=Object.assign(Object.create(Reader.prototype),{scroller,scale:1,stats:{},findQ:'제한',hits:[{page:3,snip:'기본권의',word:'제한',after:''}],pages:[{},{},{},p],
        A:{pageTextParts:(q)=>q.items.map((x,k)=>[k,0,x.s.length])},root:{classList:{contains:()=>false},querySelectorAll:()=>[]},$:()=>({hidden:true}),leave(){},cancelFoot(){},atHit(i){this.hitI=i},
        drawn:null,markCur(){return this.drawn&&box(this.drawn)}});
      return {r,moves,run:async(n=1)=>{for(;n--;){await 0;await 0;jobs.splice(0).forEach(f=>f())}}};
    };
    const word=3700, there=word-800*.35;
    let t=setup();t.r.drawn=word;t.r.gotoHit(0);assert.deepEqual([t.moves,jobs.length],[[there],0],'its words laid');
    t=setup();t.r.gotoHit(0);assert.deepEqual(t.moves,[],'nothing known yet');
    read(page);await t.run();assert.deepEqual(t.moves,[there],'its text read');
    t.r.drawn=word+3;await t.run(3);assert.deepEqual([t.moves,jobs.length],[[there],0],'the words laid a hair lower: in sight, left there');
    t=setup({items:page});t.r.gotoHit(0);assert.deepEqual(t.moves,[there],'its text known already');
    t.r.drawn=word+900;await t.run(2);assert.equal(t.moves.length,2,'out of sight after all: brought in');
    t=setup();t.r.gotoHit(0);await t.run(9);assert.equal(t.moves.length,0);await t.run();assert.equal(t.moves.length,1,'too slow: its page');
    t.r.drawn=word+250;await t.run();assert.equal(t.moves.length,2,'and the word, below the screen there');
    for(const more of [{sized:false},{items:{W:600,H:1000,items:[]}}]){t=setup(more);t.r.gotoHit(0);assert.equal(t.moves.length,1,'nothing to tell the line by: its page at once');}
  });
}
