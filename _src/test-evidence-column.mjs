// Synthetic pages. A magnified reader can show only one column of a paper.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const js=readFileSync(new URL(dir+'/reader.js',import.meta.url),'utf8');
  const i=js.indexOf('export class Reader {');
  const src=js.slice(i+7,js.indexOf('\n}',i)+2);
  function fixture(){
    const jobs=[];
    const Reader=Function('clamp','matchMedia','innerWidth','setTimeout','clearTimeout','esc','GAP','return '+src)(
      (v,a,b)=>Math.max(a,Math.min(v,b)),()=>({matches:true}),1200,fn=>jobs.push(fn),()=>{},String,14);
    const scroller={scrollLeft:80,scrollTop:125,clientWidth:500,clientHeight:800,scrollWidth:1600,scrollHeight:4000,
      scrollTo({top,left}){this.scrollTop=top;if(left!=null)this.scrollLeft=left},
      getBoundingClientRect(){return {top:30,left:60,height:800}}};
    const m={p:0,id:'a',rects:[[.76,.57,.09,.02]]};
    const rd=Object.assign(Object.create(Reader.prototype),{
      pages:[{cw:1500,ch:2000,top:14}],scroller,scale:2,allMarks:[m],refMarkList:[m],walkList:[m],
      cjAll:[m],pagesEl:{style:{}},root:{querySelectorAll:()=>[]},hits:[{page:0}],
      $:()=>({querySelectorAll:()=>[]}),pageName:()=>'',panelOver:()=>false,
      leave(){},flash(){},hideNote(){},cancelFoot(){},update(){},clearSel(){},cjPaint(){},
      cjFind:()=>m,cjFrom:()=>({page:0,f:.01}),refMarkTargets:()=>({next:0}),findN(){},
      markCur:()=>({getBoundingClientRect:()=>({top:175,left:1120,width:98})})
    });
    return {rd,m,scroller,flush:()=>jobs.splice(0).forEach(fn=>fn())};
  }
  test(dir+' all mark jumps expose the target column at the existing zoom',()=>{
    for(const jump of [
      r=>r.walkGo(0), r=>r.refMarkGo('next'), r=>r.cjGo('#FFF176',1),
      r=>r.panelClick({target:{closest:k=>k==='[data-mark]'?{dataset:{mark:'a'}}:null}})
    ]){
      const {rd,scroller}=fixture();
      jump(rd);
      assert.ok(scroller.scrollLeft<=1190 && scroller.scrollLeft+500>=1325);
      assert.equal(scroller.scrollTop,914);
      assert.equal(rd.scale,2);
      scroller.scrollLeft=975;
      jump(rd);
      assert.equal(scroller.scrollLeft,975);
    }
  });
  test(dir+' fitted pages, oversized lines, plain navigation and the opposite edge',()=>{
    const {rd,m,scroller}=fixture();
    rd.inner=1600;rd.pages[0].ml=-120;rd.pages[0].cw=1900;
    m.rects=[[.88,.57,.02,.02]];
    rd.walkGo(0);
    assert.equal(scroller.scrollLeft,1100);
    rd.scrollToPage(0,.4,false);
    assert.equal(scroller.scrollLeft,1100);
    m.rects=[[.08,.12,.74,.02]];
    rd.walkGo(0);
    assert.ok(scroller.scrollLeft>=0 && scroller.scrollLeft<=32);
    scroller.scrollLeft=0;scroller.scrollWidth=scroller.clientWidth;
    rd.walkGo(0);
    assert.equal(scroller.scrollLeft,0);
  });
  test(dir+' delayed hit correction reveals text without undoing a later manual pan',()=>{
    for(const pan of [false,true]){
      const {rd,scroller,flush}=fixture();
      rd.gotoHit(0);
      if(pan)scroller.scrollLeft=125;
      flush();
      if(pan)assert.equal(scroller.scrollLeft,125);
      else assert.ok(scroller.scrollLeft<=1140 && scroller.scrollLeft+500>=1238);
    }
  });
}
