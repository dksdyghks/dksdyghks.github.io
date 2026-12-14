import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Keep the delayed search correction under a deterministic clock, including
// the case where a contact has already ended by the time the layer is ready.
for (const dir of ['site/shelf','../1502','../0608']) {
  const js=readFileSync(new URL(dir+'/reader.js',import.meta.url),'utf8');
  const start=js.indexOf('export class Reader');
  const code=js.slice(start+7,js.indexOf('\n}',start)+2);
  function setup(){
    const tasks=new Map(); let id=0;
    const document={addEventListener(){}},window={addEventListener(){}};
    const env={document,window,innerWidth:800,NEAR:1,ResizeObserver:class {observe(){}},
      setTimeout(fn,ms){tasks.set(++id,{fn,ms});return id},clearTimeout:k=>tasks.delete(k)};
    const Reader=Function(...Object.keys(env),code+';return Reader')(...Object.values(env));
    const scroller={scrollTop:40,scrollLeft:0,addEventListener(){},scrollTo({top}){this.scrollTop=top},
      getBoundingClientRect:()=>({top:0,height:100})};
    const r=Object.assign(Object.create(Reader.prototype),{
      scroller,pages:[{top:0,ch:1000}],scale:1,hits:[{page:0},{page:0}],
      root:{querySelectorAll:()=>[]},$:()=>({setAttribute(){},querySelectorAll:()=>[]}),
      pageAtY:()=>0,readingAt:()=>({page:0,f:.07}),retFit(){},
      scrollToPage(){scroller.scrollTop=100},markCur(p,i){return {getBoundingClientRect:()=>({top:70+i*20})}},
      caretAt(){},clearSel(){},hidePop(){},loupeOff(){},stopBackground(){},watchContact(){}
    });
    r.wire();r.gotoHit(0);
    const flush=()=>{for(const [k,t] of tasks)if(t.ms===300){tasks.delete(k);t.fn()}};
    return {r,scroller,flush,document};
  }
  test(dir+' only the last search jump recenters, and returning dismisses the queued correction',()=>{
    const {r,scroller,flush}=setup();
    r.retWalk=2;r.gotoHit(1);flush();
    assert.equal(scroller.scrollTop,155);
    assert.equal(r.retWalk,0);
    r.gotoHit(0);r.goBack();flush();
    assert.equal(scroller.scrollTop,40);
  });
  test(dir+' search cannot move text under a Pencil, a finger or a pinch',()=>{
    for(const kind of ['pen','touch','tap','pinch']){
      const {r,scroller,flush}=setup();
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
  test(dir+' a manual pan, zoom or app switch supersedes the delayed alignment',()=>{
    for(const act of ['pan','horizontal','zoom','hidden','blur']){
      const {r,scroller,flush,document}=setup();
      if(act==='pan')scroller.scrollTop+=70;
      if(act==='horizontal')scroller.scrollLeft+=40;
      if(act==='zoom')r.scale=1.3;
      if(act==='hidden'){document.hidden=true;r.onReaderHidden();document.hidden=false}
      if(act==='blur')r.onBlur();
      const y=scroller.scrollTop;flush();assert.equal(scroller.scrollTop,y,act);
    }
  });
}
