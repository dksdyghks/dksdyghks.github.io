// Exercise the actual marks panel without opening any files or writing to the clipboard.
import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {Reader,LIGHT_HL}=await import(new URL(dir+'/reader.js',import.meta.url));
  function reader(labels,sourceLine) {
    return Object.assign(Object.create(Reader.prototype),{
      labels,o:{title:'판결 비교',sourceLine},
      allMarks:[
        {p:2,kind:'ul',text:'검토',rects:[[.6,.2,.2,.02]]},
        {p:1,kind:'hl',text:'삭제됨',del:true},
        {p:0,kind:'hl',text:'서문'},
        {p:2,kind:'hl',text:'논거',rects:[[.1,.2,.2,.02]]},
        {p:1,kind:'hl',text:'가볍게',color:LIGHT_HL}
      ],
      copy(s){this.output=s}
    });
  }
  const copyAll=rd=>rd.panelClick({target:{closest:k=>k==='[data-copyall]'}});
  test(dir+' copied marks keep uncertain pagination PDF-relative and cite the source once',()=>{
    let calls=0;
    const rd=reader({offset:99,confident:false},()=>{calls++;return '학술지 (권호 확인 필요)'});
    copyAll(rd);
    assert.equal(calls,1);
    assert.equal(rd.output,'판결 비교 · 학술지 (권호 확인 필요)\n\nPDF 1쪽  서문\nPDF 3쪽  논거\nPDF 3쪽  검토');
    rd.copyQuote('검토',0,2);
    assert.equal(rd.output,'검토\n— 판결 비교 · 학술지 (권호 확인 필요) · PDF 1–3쪽');
  });
  test(dir+' copied marks and quotes agree on covers, printed pages and missing metadata',()=>{
    for (const [offset,first,last] of [[-1,'PDF 1쪽','2쪽'],[0,'1쪽','3쪽'],[213,'214쪽','216쪽']]){
      const rd=reader({offset,confident:true},offset===0?()=> '':undefined);
      copyAll(rd);
      assert.equal(rd.output,`판결 비교\n\n${first}  서문\n${last}  논거\n${last}  검토`);
      rd.copyQuote('서문',0);
      assert.equal(rd.output,`서문\n— 판결 비교 · ${first}`);
      rd.copyQuote('검토',2);
      assert.equal(rd.output,`검토\n— 판결 비교 · ${last}`);
    }
  });
  // (the footnote is the one the memos' 한글 file writes: labnext.js memoFile, refs.footnote over the memo's own citation)
  test(dir+' a sentence copied carries the footnote where the journal is known and the printed page sure; the plain line elsewhere',async()=>{
    const load=n=>import(new URL(dir+'/'+n,import.meta.url)), refs=await load('refs.js'), {fileCite}=await load('naming.js');
    const quote=(line,{off=64,confident=true,from=0,to=from,more={}}={})=>{
      const rd=reader({offset:off,confident},()=>line);
      Object.assign(rd,{refs,...more}); rd.o.citeOf=()=>line&&fileCite('홍길동_거부처분의 "재량"',line)+', 65-90면';
      rd.copyQuote(' 고른 “문장” ',from,to); return rd.output;
    };
    const line='공법연구 제63호 · 한국공법학회 · 2020. 11.', memo=page=>'"고른 ‘문장’"\n'+refs.footnote(fileCite('홍길동_거부처분의 "재량"',line)+', '+page+'면','PDF');
    assert.equal(quote(line),'"고른 ‘문장’"\n홍길동, "거부처분의 ‘재량’", 『공법연구』 제63호, 한국공법학회, 2020, 65면.');
    assert.equal(quote(line),memo('65')); assert.equal(quote(line,{from:3,to:4}),memo('68-69'));
    const plain=/^고른 “문장”\n— 판결 비교 · /;
    for(const [said,how] of [[line,{confident:false}],[line,{off:-1}],['공법연구 (권호 확인 필요)',{}],['공법연구 제63호 · 한국공법학회',{}],['',{}],[line,{more:{refs:undefined}}]]){
      const out=quote(said,how); assert.match(out,plain); assert.match(out,how.confident===false||how.off===-1?/ · PDF 1쪽$/:/ · 65쪽$/);
    }
  });
  test(dir+' the number of a note is no word of the sentence quoted or copied, a space before it or not; a memo keeps what stands there',async()=>{
    const A=await import(new URL(dir+'/analyze.js',import.meta.url)), item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const items=[...Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',50,140+22*n,14,180)),item('판결이 나왔다. ',50,470,14,90),item('5) ',142,464,8,10),item('여기에서 신뢰보호',156,470,14,110),
      item('6)',268,464,8,10),item('는 제2조 1) 및 2)의 문제다.',280,470,14,160),item('5) 첫째 글.',50,600,10,160),item('6) 둘째 글.',50,615,10,160)];
    const spans=items.map(it=>{const sp={tagName:'SPAN'};sp.firstChild={nodeType:3,data:it.s,parentNode:sp};return sp;}), had=[globalThis.document,globalThis.NodeFilter];
    const p={n:0,items:{n:0,W:550,H:800,items},tl:{},spans}, line=spans.slice(14,19).map(x=>x.firstChild), range={commonAncestorContainer:p.tl,intersectsNode:n=>line.includes(n),startContainer:line[0],startOffset:0,endContainer:line[4],endOffset:line[4].data.length};
    const rd=Object.assign(reader({offset:-1,confident:true}),{A,stats:A.docStats([p.items]),lineEnds:()=>({inWord:()=>false}),rangeParts:()=>[{p,sub:range,keep:null}],$:()=>pop,showPop(){},clearSel(){},hidePop(){},tintNodes:[{getBoundingClientRect:()=>({width:10,height:12,top:80,bottom:92})}],scroller:{getBoundingClientRect:()=>({top:0,bottom:400})},copy(t){this.output=t;}}), pop={classList:{add(){}}};
    globalThis.NodeFilter={SHOW_TEXT:4,SHOW_ELEMENT:1};
    globalThis.document={createTreeWalker:()=>{let i=0;return {nextNode:()=>spans[i++]?.firstChild};}};
    try {
      const press=act=>{rd.sel={range};rd.selPop();pop.onclick({target:{closest:()=>({dataset:{act}})}});return rd.output.split('\n')[0];};
      for(const act of ['quote','copy'])assert.equal(press(act),'판결이 나왔다. 여기에서 신뢰보호는 제2조 1) 및 2)의 문제다.',act);
      assert.match(rd.rangeCopy(range),/나왔다\. 5\) 여기에서/);
    } finally { [globalThis.document,globalThis.NodeFilter]=had; }
  });
  test(dir+' the bar, and the word that a memo was kept, stand by the words chosen, on two pages too',async()=>{
    // (the range between two pages takes in the whole of both)
    const box=(top,bottom,left,right)=>({getBoundingClientRect:()=>({top,bottom,left,right})}), rd=reader({}); let at=null;
    Object.assign(rd,{sel:{range:box(-1100,1170,0,820)},tintNodes:[box(54,78,299,405),box(758,782,91,300)],$:()=>({classList:{add(){}}}),scroller:box(52,1180,0,820),showPop:(kind,rect)=>{at=rect;}});
    rd.selPop();assert.deepEqual(at,{left:91,right:405,top:54,bottom:782});
    let low=null;Object.assign(rd,{pages:[{el:box(0,900,0,820),ch:900}],slipShut(){},hidePop(){},clearSel(){},slipDraw(){},remember(){},slipFit(){low=this.slip.low;},slipClear(){},o:{passages:{keep:async()=>({id:'m',words:'',most:9})}}});
    rd.scroller.scrollTop=0;rd.$=()=>({value:'',setSelectionRange(){},focus(){},textContent:''});const had=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:true});
    try{await rd.keepMemo({quote:'의미가 있다. 학설은',p:0,y:.1});}finally{globalThis.matchMedia=had;}
    assert.equal(low,782);
  });
  test(dir+' related passages and quotes cite only pages containing selected text',()=>{
    const rd=reader({offset:-1,confident:true});
    const pop={classList:{add(){}}};
    Object.assign(rd,{
      $:()=>pop,showPop(){},clearSel(){},hidePop(){},tintNodes:[{getBoundingClientRect:()=>({width:10,height:12,top:80,bottom:92})}],
      scroller:{getBoundingClientRect:()=>({top:0,bottom:400})},
      rangeParts:range=>range.lines.map((sub,n)=>({p:{n},sub})),rangeText:sub=>sub
    });
    rd.o.onRelated=p=>{rd.related=p;};
    for(const [lines,where] of [
      [[' \uE000','판결'],'1쪽'],[['표지','\uE000'],'PDF 1쪽'],
      [['','검토','결론'],'1–2쪽'],[[' ','\uE000'],null]
    ]){
      rd.output=rd.related=null;
      for(const act of ['quote','related']){
        rd.sel={range:{lines}};
        rd.selPop();
        pop.onclick({target:{closest:()=>({dataset:{act}})}});
      }
      if(!where){assert.equal(rd.output,null);assert.equal(rd.related,null);continue;}
      assert.equal(rd.related.source,'판결 비교 · '+where);
      assert.equal(rd.output,rd.related.text+'\n— '+rd.related.source);
    }
  });
}
