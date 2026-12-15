// Comparison quotation is read-only, attributed to that document, and
// deliberately uses PDF-relative pagination when the printed number is unknown.
import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']){
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  const fixture=labels=>{
    const nodes=new Map(),classes=new Set();
    const mark={p:1,kind:'hl',text:'저장 문장 <원문>',rects:[[.1,.3,.6,.025]]};
    const n={classList:{add:(...args)=>args.forEach(c=>classes.add(c))},querySelector:k=>{
      if(!nodes.has(k))nodes.set(k,{});
      return nodes.get(k);
    }};
    const rd=Object.assign(Object.create(Reader.prototype),{
      pages:[{},{}],o:{title:'다른 논문',sourceLine:()=> '학술지 4권 (권호 확인 필요)'},
      labels,allMarks:[mark],root:{clientWidth:500,clientHeight:800}, $:()=>n,
      hideNote(){this.noteView=null;},notePlace(){this.placed=true;},cancelFoot(){},
      copy(s){this.copied=s;}
    });
    return {rd,n,mark,nodes,classes};
  };
  test(dir+' reference marks preview and copy the same bound citation without editing',()=>{
    for(const [labels,where] of [
      [{offset:100,confident:true},'102쪽'],[{offset:100,confident:false},'PDF 2쪽'],
      [{offset:-3,confident:true},'PDF 2쪽'],[{offset:1.2,confident:true},'PDF 2쪽']
    ]){
      const {rd,n,mark,nodes,classes}=fixture(labels),before=JSON.stringify(rd.allMarks);
      assert.equal(rd.referenceMark(mark),true);
      assert.equal(rd.noteView.kind,'mark');assert.equal(rd.placed,true);assert.ok(classes.has('foot-view'));
      assert.equal(rd.copied,undefined);assert.equal(nodes.get('.note-h b').textContent,'저장된 표시 · '+where);
      const source='다른 논문 · 학술지 4권 (권호 확인 필요) · '+where;
      assert.equal(nodes.get('.note-t').textContent,'저장 문장 <원문>\n\n'+source);
      // The quote shown and copied stay the same if labels arrive asynchronously.
      rd.labels={offset:1234,confident:true};
      n.onclick({target:{closest:()=>({dataset:{act:'copy'}})}});
      assert.equal(rd.copied,'저장 문장 <원문>\n— '+source);
      assert.equal(JSON.stringify(rd.allMarks),before);
    }
  });
  test(dir+' comparison does not infer missing quotation text or non-existent pages',()=>{
    const {rd,mark}=fixture({});
    for (const m of [null,{...mark,p:20},{...mark,p:1.1},{...mark,del:true},{...mark,text:'   '},{...mark,text:42}]){
      assert.equal(rd.referenceMark(m),false);
      assert.equal(rd.copied,undefined);assert.equal(rd.noteView,undefined);
    }
  });
}
