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
  test(dir+' each half of the pair as a footnote where its own journal and page are sure',async()=>{
    const refs=await import(new URL(dir+'/refs.js',import.meta.url)), {a,b}=setup(), cite='홍길동, "공법", 『공법연구』 제1호, 2020';
    for(const x of [a,b]){x.rd.refs=refs;x.rd.o.citeOf=()=>cite;}
    b.rd.referenceMark(b.mark);b.click('pair');
    assert.equal(b.rd.copied,'[본문] "제1설"\n'+cite+', 102면.\n\n[비교] <반론>\n— 비교법 · 비교법 출처 · PDF 2쪽');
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
  test(dir+' a mark in the comparison can be chosen first, with a fresh preview and one copy',async()=>{
    const {a,b}=setup();a.rd.hidePop();
    await b.rd.referenceFoot(b.page,.2,.31,120,279,'touch');
    assert.doesNotMatch(b.note.innerHTML,/두 근거/);
    a.rd.markPop(a.mark,5,7);
    assert.match(b.note.innerHTML,/두 근거 함께 복사/);
    assert.equal(b.rd.copied,undefined);
    b.click('pair');
    assert.equal(b.rd.copied,b.nodes.get('.note-t').textContent);
    assert.match(b.rd.copied,/제1설[^]*<반론>/);
    const other={...a.mark,id:'other',text:'제2설'};
    a.rd.allMarks.push(other);a.rd.markPop(other,7,9);
    b.click('pair');assert.match(b.rd.copied,/제2설/);assert.doesNotMatch(b.rd.copied,/제1설/);
  });
  test(dir+' reverse order never reopens a stale, moved or closed quote or a colour palette',()=>{
    for(const change of [
      (a,b)=>b.rd.hideNote(),(a,b)=>b.rd.pairKey=Symbol(),(a,b)=>b.rd.peer=null,
      (a,b)=>b.note.hidden=true,(a,b)=>b.rd.dead=true,(a,b)=>b.rd.allMarks=[],
      (a,b)=>b.mark.del=true,(a,b)=>b.rd.scroller.scrollTop+=60,(a,b)=>b.rd.scale+=0.5,
      (a,b)=>b.rd.scroller.scrollLeft+=50,(a,b)=>b.mark.p=0,(a,b)=>b.mark.text='바뀐 문장',
      (a,b)=>b.rd.two=true,(a,b)=>b.rd.drag={},(a,b)=>b.rd.press={}
    ]){
      const {a,b}=setup();a.rd.hidePop();b.rd.referenceMark(b.mark);
      change(a,b);a.rd.markPop(a.mark,5,7);
      assert.doesNotMatch(b.note.innerHTML,/두 근거/);
    }
    const {a,b}=setup();a.rd.hidePop();b.rd.referenceMark(b.mark);
    a.rd.markPop(a.mark,5,7,true);assert.doesNotMatch(b.note.innerHTML,/두 근거/);
  });
  test(dir+' deleted or replaced annotations cannot be copied by an old single-source action',()=>{
    for (const change of [b=>b.rd.allMarks=[], b=>b.mark.del=true, b=>b.mark.text='바뀜', b=>b.mark.p=0, b=>b.rd.hideNote()]){
      const {b}=setup();b.rd.referenceMark(b.mark);change(b);b.click('copy');
      assert.equal(b.rd.copied,undefined);
    }
  });
  test(dir+' do not pair an old main selection after the page, scale, text or position changed',()=>{
    for (const change of [a=>a.mark.text='바뀜',a=>a.mark.p=0,a=>a.rd.scroller.scrollLeft+=55,
      a=>a.rd.scroller.scrollTop+=70,a=>a.rd.scale=1.5]){
      const {a,b}=setup();change(a);b.rd.referenceMark(b.mark);
      assert.doesNotMatch(b.note.innerHTML,/두 근거/);
    }
  });
  test(dir+' once previewed, checking nearby text does not change the quotation',()=>{
    const {a,b}=setup();b.rd.referenceMark(b.mark);
    const shown=b.nodes.get('.note-t').textContent;
    a.rd.scroller.scrollLeft+=38;b.rd.scroller.scrollTop+=240;
    b.click('pair');assert.equal(b.rd.copied,shown);
  });
  test(dir+' numeric legal passages open after a missed footnote; actual notes, links and gesture cancellation win',async t=>{
    const run=async(kind,text='제12조')=>{
      const {a,b}=setup();
      a.mark.text='다수의견';a.rd.markPop(a.mark,5,7);
      b.mark.text=text;
      b.page.items.items=[{s:text,x:105,y:281,w:80,h:12}];
      b.page.pdfPage={getViewport:()=>({convertToViewportRectangle:r=>r}), getAnnotations:async()=>kind==='link'?[{subtype:'Link',rect:[110,278,130,282],dest:[0,{name:'Fit'}]}]:[]};
      b.rd.N=2;
      b.rd.A={lineBreaks:()=>()=>false,footnotes:()=>kind==='foot'?{notes:[{no:3,y0:700,text:'각주'}],refs:[{no:3,x:119,y:279,w:6,h:8}]}:{notes:[],refs:[]}};
      b.rd.noteShow=v=>b.rd.noteView=v;
      b.rd.jumpFoot=v=>b.rd.noteView={kind:'link',v};
      if(kind==='overlap') b.rd.byPage.set(1,[b.mark,{...b.mark}]);
      await b.rd.referenceFoot(b.page,.2,.31,120,279,'touch');
      if(kind==='cancel')b.rd.cancelFoot();
      if(kind==='scroll')b.rd.scroller.scrollTop+=120;
      if(kind==='closed')b.rd.dead=true;
      if(kind==='deleted')b.rd.allMarks=[];
      if(kind==='newer')b.rd.footRequest={};
      return b;
    };
    const saved=globalThis.document;
    globalThis.document={hidden:false,addEventListener(){}};
    try {
      const cases=[['art','제12조'],['constitutional','2020헌마123'],['administrative','2024두12345'],['cancel'],['scroll'],['overlap'],['closed'],['deleted'],['newer'],['foot','3'],['link','2']];
      const results=await Promise.all(cases.map(args=>run(...args)));
      await new Promise(r=>setTimeout(r,390));
      for (const [i,[kind,text]] of cases.entries()) {
        const b=results[i];
        if(i<3){
          assert.equal(b.rd.noteView?.kind,'mark',kind);
          b.click('pair');assert.equal(b.rd.copied,'[본문] 다수의견\n— 공법 · 공법 출처 · 102쪽\n\n[비교] '+text+'\n— 비교법 · 비교법 출처 · PDF 2쪽');
        } else assert.equal(b.rd.noteView?.kind,kind==='foot'?'footnote':kind==='link'?'link':undefined,kind);
      }
    } finally {if(saved===undefined)delete globalThis.document;else globalThis.document=saved}
  });
  test(dir+' a failed or late text layer cannot lose a saved passage or substitute another',async()=>{
    const saved=globalThis.document;
    globalThis.document={hidden:false,addEventListener(){}};
    try {
      for (const mode of ['original','cancel','moved','replaced','changed','other','overlap','link','lateLink']) {
        const {b}=setup();b.mark.text='헌법 제12조 제1항';
        const p=b.page;delete p.items;
        let finish,fail,resolveLink,startLink;
        const annotationStarted=new Promise(ok=>startLink=ok);
        p.footItems=new Promise((ok,no)=>{finish=ok;fail=no});
        if (mode==='link'||mode==='lateLink') {
          b.rd.N=2;
          p.pdfPage={getViewport:()=>({width:600,height:900,convertToViewportRectangle:r=>r}),
            getAnnotations:()=>new Promise(r=>{resolveLink=r;startLink()})};
          b.rd.jumpFoot=to=>b.jumped=to.page;
        }
        const task=b.rd.referenceFoot(p,.2,.31,120,279,'touch');
        if (mode==='cancel') b.rd.cancelFoot();
        if (mode==='moved') b.rd.scroller.scrollLeft++;
        if (mode==='other') b.rd.footRequest={};
        if (mode==='changed') b.mark.text='바뀐 원문';
        if (mode==='overlap') b.rd.byPage.set(1,[b.mark,{...b.mark}]);
        if (mode==='replaced') {
          const m={...b.mark,text:'대체된 문장'};
          b.rd.byPage.set(1,[m]);b.rd.allMarks=b.rd.refMarkList=[m];
        }
        if (mode==='changed'||mode==='replaced') finish({page:{items:[]}});
        else fail(new Error('text unavailable'));
        if (p.pdfPage) {
          await Promise.race([annotationStarted,task]);
          assert.ok(resolveLink);
          if (mode==='lateLink') b.rd.cancelFoot();
          resolveLink([{subtype:'Link',rect:[110,278,130,282],dest:[0,{name:'Fit'}]}]);
        }
        await task;
        assert.equal(p.footItems,null);
        if (mode==='original') {
          b.click('pair');assert.match(b.rd.copied,/헌법 제12조 제1항/);
          assert.equal(p.items,undefined);
        } else assert.equal(b.rd.noteView,undefined,mode);
        assert.equal(b.jumped,mode==='link'?0:undefined,mode);
      }
    } finally { if(saved===undefined) delete globalThis.document; else globalThis.document=saved; }
  });
}
