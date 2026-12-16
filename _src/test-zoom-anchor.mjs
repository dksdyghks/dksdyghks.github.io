import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']){
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  const A=await import(new URL(dir+'/analyze.js',import.meta.url));
  function fixture(comparison=false) {
    const scroller={scrollLeft:40,clientWidth:420,scrollWidth:1440,scrollTop:420,clientHeight:600,scrollHeight:5500,
      scrollTo({top,left}){this.scrollTop=top;if(left!=null)this.scrollLeft=left}};
    const marks=[.76,.11].map((x,i)=>({p:1,id:'a'+i,text:'헌재 판례 '+i,rects:[[x,.4,.13,.02]]}));
    const r=Object.assign(Object.create(Reader.prototype),{scroller,scale:2,N:3,allMarks:marks,refMarkList:marks,
      pages:[0,1,2].map(n=>({n,cw:1400,ch:1800,top:1800*n})),o:{comparison},labels:{confident:true,offset:100},
      $:()=>null,flash(id){this.shown=id},hideNote(){},update(){},panelOver(){return false}});
    return r;
  }
  test(dir+' a mark in the opposite column is visible in both panes, with independent returns',t=>{
    const prev=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:true});
    t.after(()=>{if(prev)globalThis.matchMedia=prev;else delete globalThis.matchMedia});
    const a=fixture(),b=fixture(true); a.peer=b; b.peer=a;
    const check=(r,x,w)=>{
      const s=r.scroller;
      assert.ok(s.scrollLeft<=x && x+w<=s.scrollLeft+s.clientWidth);
      assert.equal(r.pageName(r.current().page),'102쪽');
      assert.equal(r.scale,2);
    };
    b.refMarkGo('next');check(b,1084,182);
    assert.equal(a.scroller.scrollLeft,40);
    const left=b.scroller.scrollLeft;
    a.panelClick({target:{closest:key=>key==='[data-mark]'?{dataset:{mark:'a0'}}:null}});
    check(a,1084,182);assert.equal(left,b.scroller.scrollLeft);
    b.refMarkGo('next');check(b,174,182);check(a,1084,182);
    for(const r of [a,b]){
      r.goBack();assert.equal(r.scroller.scrollLeft,40);assert.equal(r.scroller.scrollTop,420);
    }
  });
  test(dir+' cropped marks respect page offset, keep fully visible text still and return to source',()=>{
    const r=fixture(true),s=r.scroller;
    r.inner=s.scrollWidth=1100;r.pages[1].ml=-150;
    r.refMarkGo('next');
    assert.ok(s.scrollLeft<=914 && s.scrollLeft+s.clientWidth>=1096);
    r.goBack();
    r.allMarks[0].rects[0][0]=.2;
    r.refMarkGo('next');assert.equal(s.scrollLeft,40);
  });
  test(dir+' a sideways pan keeps visible text quotable and makes an offscreen passage recoverable',()=>{
    const r=fixture(true),s=r.scroller;
    r.refMarkGo('next');
    assert.equal(r.refMarkTargets().i,0);
    s.scrollLeft=740;
    assert.equal(r.refMarkTargets().i,0);
    s.scrollLeft=0;
    assert.deepEqual(r.refMarkTargets(),{i:-1,prev:-1,next:0});
    r.refMarkGo('next');
    assert.equal(r.refMarkTargets().i,0);
    r.refMarkGo('next');
    s.scrollLeft=980;
    assert.deepEqual(r.refMarkTargets(),{i:-1,prev:1,next:2});
    r.refMarkGo('prev');
    assert.equal(r.refMarkTargets().i,1);
  });
  test(dir+' explicit note destinations reveal the named column and FitH retains the current one',async()=>{
    for(const kind of ['XYZ','FitR','FitH']){
      const r=fixture(true);
      const view={height:900,width:700,convertToViewportRectangle:t=>t,convertToViewportPoint:(x,y)=>[x,900-y]};
      const dest=kind==='XYZ'?[1,{name:kind},555,200,null]:kind==='FitR'?[1,{name:kind},555,50,650,200]:[1,{name:kind},200];
      const pg={getViewport:()=>view,getAnnotations:async()=>[{subtype:'Link',rect:[5,5,10,10],dest}]};
      r.doc={getPage:async()=>pg};
      const to=await r.linkedFoot({n:0,pdfPage:pg},7,7,()=>true);
      r.jumpFoot(to);
      if(kind==='FitH')assert.equal(r.scroller.scrollLeft,40);
      else assert.ok(r.scroller.scrollLeft<=1130 && r.scroller.scrollLeft+420>=1130);
      r.goBack();assert.equal(r.scroller.scrollLeft,40);
    }
  });
  test(dir+' local footnote preserves the printed horizontal extent',()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const items=Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',290,140+22*n,14,180));
    items.push(item('12)',471,134,8,15),item('12) 헌재 결정 참조.',290,705,10,160));
    const p={n:0,W:550,H:800,items};
    const note=A.footnotes(p,A.docStats([p])).notes[0];
    assert.deepEqual([note.x0,note.x1,note.text],[290,450,'헌재 결정 참조.']);
  });
}
