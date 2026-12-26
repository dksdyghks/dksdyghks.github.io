import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502','../0608']) {
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  function pane(comparison,top=2400) {
    const scroller={clientHeight:800,clientWidth:620,scrollHeight:12000,scrollWidth:620,scrollLeft:0,scrollTop:top,
      scrollTo({top,left}) {this.scrollTop=top;if(left!=null)this.scrollLeft=left;}};
    const pages=Array.from({length:10},(_,n)=>({n,top:12+1212*n,ch:1200}));
    return Object.assign(Object.create(Reader.prototype),{N:pages.length,scale:1,pages,scroller,o:{comparison},$:()=>null});
  }
  test(dir+' return to the original line in either pane after two notes and a reflow',()=>{
    for (const comparison of [true,false]) for (const factor of [.75,1,3]) {
      const r=pane(comparison), peer=pane(!comparison,1400);
      r.peer=peer;peer.peer=r;
      const ref=r.readingAt(),other=peer.readingAt();
      r.jumpFoot({page:5,y:.5});r.jumpFoot({page:8,y:.6});
      for(const p of r.pages){p.ch*=factor;p.top=12+(p.ch+12)*p.n;}
      const s=r.scroller;s.clientHeight=500;s.scrollWidth=1820;
      r.goBack();
      const back=r.readingAt();
      assert.equal(back.page,ref.page);
      assert.ok(Math.abs(back.f-ref.f)<1e-6);
      assert.equal(s.scrollLeft,600);
      assert.deepEqual(peer.readingAt(),other);
    }
  });
  test(dir+' a heading gone to is the one the page is said to be in, the scroller having rounded its place off',()=>{
    const r=pane(false);globalThis.matchMedia??=()=>({matches:true});
    r.outline=[{title:'Ⅱ',page:2,yf:.2},{title:'Ⅲ',page:5,yf:.4137}];
    r.scroller.scrollTo=function({top}){this.scrollTop=Math.floor(top);};
    r.scrollToPage(5,.4137,false);const {page,f}=r.readingAt();assert.equal(r.tocAt(page,f),1);
    r.scroller.scrollTop-=20;assert.equal(r.tocAt(page,r.readingAt().f),0);
  });
  test(dir+' late size updates preserve the current footnote line, even after a pan',()=>{
    const r=pane(true);
    r.jumpFoot({page:5,y:.5});
    r.scroller.scrollTop+=90;
    const at=r.readingAt();
    r.relayout=()=>{
      r.pages[5].ch*=2;
      for(const p of r.pages.slice(6))p.top+=1200;
    };
    r.applySizes([[r.pages[5],600,1600]]);
    assert.deepEqual(r.readingAt(),at);
    r.goBack();
    assert.equal(r.scroller.scrollTop,2400);
  });
  test(dir+' a detour from the top stays at the top even after zoom',()=>{
    const r=pane(false,0);
    r.jumpFoot({page:5,y:.4});r.pages[0].ch*=3;r.goBack();
    assert.equal(r.scroller.scrollTop,0);
  });
  test(dir+' a note opened long after a jump leads back to the line read then, which is the place kept; the older way back comes after it',()=>{
    const r=pane(false), first=r.readingAt();
    r.leave();r.scrollToPage(6,.1,false);r.scroller.scrollTop+=900;   // (a search hit, and read on from there)
    const line=r.readingAt();
    r.jumpFoot({page:9,y:.2});r.jumpFoot({page:8,y:.2});
    assert.deepEqual([r.place().page,r.place().y],[line.page,line.f]);
    r.goBack();
    assert.deepEqual(r.readingAt(),line);assert.equal(r.place().page,line.page);
    r.goBack();
    assert.deepEqual(r.readingAt(),first);assert.equal(r.ret,null);
  });
  test(dir+' read on by hand from a note, then another note: back to the line read then, the older place after it',()=>{
    const r=pane(false), first=r.readingAt();
    r.jumpFoot({page:5,y:.4});r.scroller.scrollTop+=1212;r.retWalk=1;
    const line=r.readingAt();
    r.jumpFoot({page:8,y:.2});assert.equal(r.place().page,line.page);
    r.goBack();assert.deepEqual(r.readingAt(),line);assert.equal(r.place().page,line.page);
    r.goBack();assert.deepEqual(r.readingAt(),first);
  });
  test(dir+' a jump chosen from a note is where the reading goes on',()=>{
    const r=pane(false), line=r.readingAt();
    r.jumpFoot({page:5,y:.4});r.leave();r.scrollToPage(8,.1,false);
    assert.equal(r.place().page,8);
    r.goBack();assert.deepEqual(r.readingAt().page,line.page);
  });
}
