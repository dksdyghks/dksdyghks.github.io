import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']){
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  function fixture(title,text,confident) {
    const nodes=new Map(), notices=[];
    const element=()=>({classList:{add(){},remove(){}},querySelector(k){
      if(!nodes.has(k)) nodes.set(k,{});return nodes.get(k);
    }});
    const pop=element(),note=element();
    const mark={id:'same',p:1,kind:'hl',text,rects:[[.1,.3,.5,.03]]};
    const page={n:1,items:{W:600,H:900,items:[]}};
    const rd=Object.assign(Object.create(Reader.prototype),{
      pages:[{},page],labels:{offset:100,confident},root:{clientWidth:500,clientHeight:800},
      o:{title,sourceLine:()=>title+' 출처',toast:t=>notices.push(t)},
      allMarks:[mark],byPage:new Map([[1,[mark]]]),refMarkList:[mark],
      scroller:{scrollLeft:1,scrollTop:55},scale:1,refMarkPaint(){},
      $:k=>k==='.rd-pop'?pop:note,hideNote(){this.noteView=null;},notePlace(){},
      showPop(kind){this.popKind=kind;pop.hidden=false},copy(t){this.copied=t;}
    });
    return {rd,mark,page,note,nodes,notices,click:act=>note.onclick({target:{closest:()=>({dataset:{act}})}})};
  }
  function setup() {
    const a=fixture('공법','제1설',true), b=fixture('비교법','<반론>',false);
    a.rd.peer=b.rd;b.rd.peer=a.rd;
    a.rd.markPop(a.mark,5,7);
    return {a,b};
  }
  test(dir+' two explicit taps, one preview and one local copy with independent pagination',async()=>{
    const {a,b}=setup();
    await b.rd.referenceFoot(b.page,.2,.31,120,279,'touch');
    assert.equal(b.rd.refMarkAnchor.i,0);
    const expected='[본문] 제1설\n— 공법 · 공법 출처 · 102쪽\n\n[비교] <반론>\n— 비교법 · 비교법 출처 · PDF 2쪽';
    assert.equal(b.nodes.get('.note-t').textContent,expected);
    assert.match(b.note.innerHTML,/두 근거 함께 복사/);
    assert.equal(b.rd.copied,undefined);
    b.rd.labels={offset:77,confident:true};
    b.click('pair');assert.equal(b.rd.copied,expected);
    b.click('copy');assert.equal(b.rd.copied,expected.split('[비교] ')[1]);
    assert.equal(a.rd.scroller.scrollTop,55);assert.equal(b.rd.scroller.scrollTop,55);
  });
  test(dir+' changed, closed, deleted or swapped evidence cannot be copied as a pair',()=>{
    for(const change of [
      (a,b)=>a.rd.hidePop(),(a,b)=>a.rd.openMark={...a.mark},(a,b)=>a.rd.allMarks=[],
      (a,b)=>a.rd.peer=null,(a,b)=>b.rd.peer=null,(a,b)=>a.rd.dead=true,
      (a,b)=>b.mark.del=true,(a,b)=>b.mark.p=0,(a,b)=>a.mark.text='다른 문장'
    ]){
      const {a,b}=setup();b.rd.referenceMark(b.mark);change(a,b);b.click('pair');
      assert.equal(b.rd.copied,undefined);assert.equal(b.notices.length,1);
    }
    const {a,b}=setup();a.rd.hidePop();b.rd.referenceMark(b.mark);
    assert.doesNotMatch(b.note.innerHTML,/두 근거/);
  });
  test(dir+' a new comparison requires an explicit new choice and shows missing bibliography',()=>{
    const {a}=setup(), c=fixture('새 논문','다른 논거',false);
    a.rd.peer=c.rd;c.rd.peer=a.rd;
    c.rd.referenceMark(c.mark);assert.doesNotMatch(c.note.innerHTML,/두 근거/);
    a.rd.o.sourceLine=()=>'';
    a.rd.markPop(a.mark,4,6);c.rd.referenceMark(c.mark);c.click('pair');
    assert.match(c.rd.copied,/공법 · 서지 미확인 · 102쪽/);
  });
  test(dir+' footnote, ambiguous passage, ordinary page and excluded mark keep their previous behaviour',async()=>{
    const {b}=setup(), tap=()=>b.rd.referenceFoot(b.page,.2,.31,120,279,'touch');
    b.page.items.items=[{s:'3',x:118,y:280,w:5,h:7}];await tap();
    assert.ok(b.rd.footRequest);b.rd.cancelFoot();b.page.items.items=[];
    b.rd.byPage.set(1,[b.mark,{...b.mark}]);await tap();
    b.rd.byPage.set(1,[]);await tap();
    b.rd.byPage.set(1,[{...b.mark}]);await tap();
    assert.equal(b.rd.noteView,undefined);
  });
}
