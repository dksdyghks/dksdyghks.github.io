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
}
