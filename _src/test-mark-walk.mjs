import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {Reader,HL}=await import(new URL(dir+'/reader.js',import.meta.url));
  const mark=(p,color=HL[0])=>({p,kind:'hl',color,id:'mk'+p,rects:[[.3,.2,.15,.02]],t:100});
  function fixture() {
    const elements={},moves=[],writes=[];
    const r=Object.assign(Object.create(Reader.prototype),{
      $:key=>elements[key]??={hidden:true},root:{classList:{remove(){},add(){}}},pages:[],
      o:{onMarks:ms=>writes.push(ms.length),confirm:async()=>true},allMarks:[mark(0),mark(12),mark(30)],undoStack:[],
      leave(){},clearSel(){},hidePop(){},cjBuild(){},cjFit(){},cjPaint(){},paintUndo(){},flash(){},
      scrollToPage(p){moves.push(p)},pageName:p=>p+1,current:()=>({page:12,y:.1}),
    });
    r.walkStart();
    return {r,moves,writes};
  }
  test(dir+' the tools make room for the colour dots while the paper has a highlight, and take it back',()=>{
    const {r}=fixture(),on=new Set();
    delete r.cjBuild;
    const box=r.$('.rd-cj'),pal={innerHTML:''};
    Object.assign(r.$('.rd-tools'),{classList:{toggle:(c,x)=>x?on.add(c):on.delete(c)}});
    Object.assign(r.$('.rd-tools [data-cjpal]'),{querySelector:()=>pal,setAttribute(){}});
    r.cjBuild(); assert.deepEqual([box.hidden,on.has('cj-on')],[false,true]);
    r.allMarks=[]; r.cjBuild(); assert.deepEqual([box.hidden,on.has('cj-on')],[true,false]);
  });
  test(dir+' review includes the bottom of a visible page when the resume line is on the next one',()=>{
    const {r,moves}=fixture();
    delete r.current;
    r.N=2;
    r.pages=[{top:0,ch:1000},{top:1010,ch:1000}];
    r.scroller={scrollTop:860,clientHeight:750};
    r.allMarks=[{...mark(0),rects:[[.1,.91,.15,.02]]},mark(1)];
    assert.equal(r.current().page,1);
    r.walkStart();
    assert.equal(moves.at(-1),0);
  });
  test(dir+' an incoming annotation update preserves the current passage and skips removed highlights',()=>{
    const {r,moves,writes}=fixture();
    r.setRemoteMarks([mark(0),mark(2),mark(12),{id:'mk30',del:true,t:105},mark(25)]);
    assert.deepEqual(moves,[12]);
    assert.equal(r.walkList[r.walkI].id,'mk12');
    r.walkGo(r.walkI+1);
    assert.deepEqual(moves,[12,25]);
    r.setRemoteMarks([mark(25,HL[5])]); // light orange is not part of the review
    assert.equal(r.walking,false);
    assert.equal(r.$('.rd-walk').hidden,true);
    assert.deepEqual(writes,[]);
  });
  test(dir+' deleting the active passage stops in place and restarting after undo finds it again',async()=>{
    const {r,moves,writes}=fixture();
    await r.deleteMark('mk12');
    assert.equal(r.walking,false);
    assert.deepEqual(moves,[12]);
    r.undo();
    assert.equal(r.walking,false);
    r.walkStart();
    assert.equal(r.walkList[r.walkI].id,'mk12');
    assert.equal(r.walkList.length,3);
    assert.deepEqual(moves,[12,12]);
    assert.equal(writes.length,2);
  });
  test(dir+' removing the active passage remotely does not skip the next one on restart',()=>{
    const {r,moves,writes}=fixture();
    r.setRemoteMarks([mark(0),mark(12,HL[5]),mark(15),mark(30)]);
    assert.equal(r.walking,false);
    assert.deepEqual(moves,[12]);
    r.walkStart();
    assert.deepEqual(moves,[12,15]);
    assert.deepEqual(writes,[]);
  });
  test(dir+' filtering highlights preserves the active passage or advances in reading order on its line',()=>{
    const r = Object.create(Reader.prototype);
    const mark = (id, x, y, c) => ({ id, kind: 'hl', p: 0, text: id, color: HL[c], rects: [[x, y, .15, .02]] });
    const left = mark('법리', .1, .3, 0), middle = mark('반론', .45, .3, 1), right = mark('재반론', .75, .299, 0);
    const below = mark('보충의견', .1, .8, 1);
    Object.assign(r, { allMarks: [right, middle, left, below], $: () => ({}) });
    const near = (cur, color) => {
      r.walkColor = color == null ? null : 'hl' + HL[color];
      r.walkBuild();
      return r.walkList[r.walkNear(cur)];
    };
    assert.equal(near(middle, null), middle);
    assert.equal(near(right, null), right);
    assert.equal(near(middle, 0), right);
    assert.equal(near(left, 1), middle);
    assert.equal(near(right, 1), below);
    assert.equal(near(below, 0), right);
  });
}
