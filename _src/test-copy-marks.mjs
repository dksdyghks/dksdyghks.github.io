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
  test(dir+' related passages and quotes cite only pages containing selected text',()=>{
    const rd=reader({offset:-1,confident:true});
    const pop={classList:{add(){}}};
    Object.assign(rd,{
      $:()=>pop,showPop(){},clearSel(){},hidePop(){},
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
        rd.sel={range:{lines,getBoundingClientRect:()=>({width:10,height:12,top:80,bottom:92})}};
        rd.selPop();
        pop.onclick({target:{closest:()=>({dataset:{act}})}});
      }
      if(!where){assert.equal(rd.output,null);assert.equal(rd.related,null);continue;}
      assert.equal(rd.related.source,'판결 비교 · '+where);
      assert.equal(rd.output,rd.related.text+'\n— '+rd.related.source);
    }
  });
}
