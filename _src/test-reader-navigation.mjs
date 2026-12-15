// The actual reader with synthetic page geometry, tab controls and a deterministic clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const js=readFileSync(new URL(dir+'/reader.js',import.meta.url),'utf8');
  const start=js.indexOf('export class Reader');
  const code=js.slice(start+7,js.indexOf('\n}',start)+2);
  function setup(reduce=false) {
    const timers=new Map(), handlers={}, moves=[], paints=[];
    let id=0;
    const env={
      clamp:(v,a,b)=>Math.max(a,Math.min(b,v)), GAP:12, navigator:{},
      setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id}, clearTimeout:k=>timers.delete(k),
      matchMedia:()=>({matches:reduce}),getComputedStyle:()=>({columnGap:4})
    };
    const Reader=Function(...Object.keys(env),code+';return Reader')(...Object.values(env));
    const scroller={scrollLeft:615,scrollTop:400,scrollWidth:2000,scrollHeight:3600,clientWidth:600,clientHeight:500,
      scrollTo({left,top}){if(left!=null)this.scrollLeft=left;this.scrollTop=top}};
    const button={hidden:true,querySelector:()=>({})}, note={classList:{remove(){}},replaceChildren(){}};
    const root={classList:{contains:()=>false,remove(){}}};
    const r=Object.assign(Object.create(Reader.prototype),{
      N:3,scale:2,pages:[0,1,2].map(n=>({n,top:1200*n,ch:1200})),scroller,root,
      pageName:p=>(p+1)+'쪽',o:{onTabMove:ids=>moves.push(ids)},tabs:['a','b','c'].map(id=>({id})),
      $:s=>s==='.rd-ret'?button:s==='.rd-title'?box:s==='.rd-note'?note:null
    });
    let buttons;
    const strip={scrollLeft:0,classList:{add(){},remove(){}},querySelectorAll:()=>buttons,
      getBoundingClientRect:()=>({left:0,right:310})};
    const box={addEventListener:(k,fn)=>handlers[k]=fn,querySelector:()=>strip,querySelectorAll:()=>buttons};
    function paint(){
      buttons=r.tabs.map(({id},i)=>({
        dataset:{doc:id},style:{},offsetLeft:i*100,offsetWidth:96,
        getBoundingClientRect:()=>({left:100*i}),classList:{add(){},remove(){}},
        closest(s){return s==='.rd-tabs button[data-doc]'?this:null},setPointerCapture(){},
        animate(){paints.push(id)}
      }));
    }
    r.renderTabs=()=>{r.cancelTabDrag?.();paint()};paint();r.wireTabDrag();
    const emit=(type,target,x)=>handlers[type]({target,pointerType:'mouse',pointerId:11,button:0,isPrimary:true,clientX:x,clientY:0,preventDefault(){}});
    function drag(){const target=buttons[0];emit('pointerdown',target,5);emit('pointermove',target,280);emit('pointerup',target,280)}
    function flush(){for(const [k,{fn}] of [...timers].sort((a,b)=>a[1].ms-b[1].ms))if(timers.delete(k))fn()}
    return {r,scroller,button,moves,paints,drag,emit,flush};
  }
  test(dir+' returning through multiple references restores both axes in only the source pane',()=>{
    for(const comparison of [true,false]){
      const {r,scroller:s}=setup();r.o.comparison=comparison;
      const other=setup().r;r.peer=other;other.scroller.scrollLeft=410;
      r.jumpFoot({page:1,y:.6});s.scrollLeft=40;
      r.jumpFoot({page:2,y:.4});s.scrollLeft=100;
      r.goBack();
      assert.deepEqual([s.scrollLeft,s.scrollTop],[615,400]);
      assert.equal(other.scroller.scrollLeft,410);assert.equal(r.ret,null);
    }
  });
  test(dir+' single-page horizontal pan can expose the return control without vertical movement',()=>{
    const {r,scroller:s,button}=setup();
    r.leave();r.ret.foot=true;
    s.scrollLeft+=2;r.retFit();assert.ok(button.hidden);
    s.scrollLeft=100;r.retFit();assert.equal(button.hidden,false);
    r.goBack();assert.equal(s.scrollLeft,615);assert.ok(button.hidden);
  });
  test(dir+' rotation and changed zoom restore the stored column, bounded by page edges',()=>{
    for(const [width,view,x] of [[2200,400,806.5],[1400,600,340.5],[600,600,0],[720,710,0]]){
      const {r,scroller:s}=setup();r.leave();
      s.scrollWidth=width;s.clientWidth=view;s.scrollLeft=7;s.scrollTop=2300;r.pages[0].ch=900;
      r.goBack();assert.ok(Math.abs(s.scrollLeft-x)<.001);assert.equal(s.scrollTop,300);
    }
    const {r,scroller:s}=setup();s.scrollLeft=1560;r.leave();s.scrollLeft=20;r.goBack();
    assert.equal(s.scrollLeft,1400);
  });
  test(dir+' a return clears temporary citation state while a docked law stays open',()=>{
    for (const pinned of [false,true]) {
      const {r}=setup();r.leave();r.root.classList.contains=()=>pinned;
      r.noteView={kind:pinned?'art':'mark'};r.refMarkAnchor={i:1};r.flashTimer=110;
      r.goBack();assert.equal(!!r.noteView,pinned);assert.ok(!r.refMarkAnchor);assert.ok(!r.flashTimer);
    }
  });
  test(dir+' a completed drop is committed once, even before a tab switch or reader close',()=>{
    for (const reduce of [false,true]){
      const {r,drag,moves,flush,paints}=setup(reduce);
      drag();assert.deepEqual(moves,[['b','c','a']]);r.dead=true;flush();
      assert.equal(moves.length,1);if(reduce)assert.equal(paints.length,0);
    }
  });
  test(dir+' a subsequent open, close or fresh order wins over the old drop animation',()=>{
    for (const newer of ['bcad','ca','acb']) {
      const {r,drag,moves,flush}=setup();
      drag();r.setTabs([...newer].map(id=>({id})));
      const count=moves.length;flush();
      assert.equal(r.tabs.map(t=>t.id).join(''),newer);assert.equal(moves.length,count);
    }
  });
  test(dir+' a second reorder starts from the visible order, and a new close tap is not swallowed',()=>{
    const {r,drag,moves,flush,emit}=setup();
    drag();drag();emit('pointerdown',{closest:()=>null},50);
    assert.equal(r.tabDragged,false);flush();
    assert.deepEqual(moves,[['b','c','a'],['c','a','b']]);
  });
}
