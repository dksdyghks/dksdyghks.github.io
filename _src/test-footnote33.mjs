import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const dir of ['site/shelf','../1502','../0608']){
  const A=await import(new URL(dir+'/analyze.js',import.meta.url));
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  function read(a,b,indent=16){
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const items=Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',50,140+22*n,14,180));
    items.push(item('12)',231,134,8,15),item('13)',231,156,8,15));
    items.push(item('12) '+a,50,600,10,160),item(b,50+indent,615,10,160),item('13) 행정절차법 참조.',50,630,10,160));
    const page={n:0,W:550,H:800,items},stats=A.docStats([page]);
    const rd=Object.assign(Object.create(Reader.prototype),{A,stats});
    const at=y=>rd.localFoot({items:page},235,y,2)?.text;
    return [at(132),at(154),A.footnotes(page,stats).notes.map(n=>n.no)];
  }
  test(dir+' date wrapping must not shadow real notes with the same number',()=>{
    for(const [head,tail] of [
      ['대법원 2024. 3.','13. 선고 2021두1234 판결.'],
      ['헌법재판소 2024.','3. 13. 2023헌마123 결정.'],
      ['대법원 2024. 3.','12. 자 2024마1234 결정.'],
      ['헌재 2024. 3.','13. 2023헌마123 결정.'],
      ['헌법재판소 2024. 3.','17. 선고 2023헌바123 결정.']
    ])assert.deepEqual(read(head,tail),[head+' '+tail,'행정절차법 참조.',[12,13]]);
  });
  test(dir+' a number that begins a line of a note is no note: a date parted after its year, a note named under raised numbers',()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const notes=(raised,...lines)=>{
      const items=Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',50,140+22*n,14,180));
      items.push(item('8)',231,134,8,10),item('9)',231,156,8,10));
      lines.forEach(([no,text],k)=>{ if(no)items.push(raised?item(no+')',50,597+15*k,6,9):item(no+') ',50,600+15*k,10,14)); items.push(item(text,66,600+15*k,10,160)); });
      const page={n:0,W:550,H:800,items};return A.footnotes(page,A.docStats([page]));
    };
    const same=(raised,a,b)=>{const {notes:ns,refs}=notes(raised,[8,a],[0,b],[9,'행정절차법 참조.']);return [ns.map(n=>n.no+' '+n.text),refs.map(r=>r.no)];};
    for(const raised of [true,false])for(const [a,b] of [['가상일보 2025.','8. 29.자. 기사 참조.'],['부산지방법원 2021.','9. 30. 선고 2021고단187 판결.'],['누리집(검색일: 2026.','8. 7.).']])
      assert.deepEqual(same(raised,a,b),[['8 '+a+' '+b,'9 행정절차법 참조.'],[8,9]],b);
    assert.deepEqual(same(true,'홍길동, 앞의 책(주','8), 165쪽.')[1],[8,9]);
  });
  test(dir+' two marks side by side each have their note',async()=>{
    const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url)),item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const items=[...Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',50,140+22*n,14,180)),item('8)',231,134,8,10),item('9)',241,134,8,10),item('8) 첫째 글.',50,600,10,160),item('9) 둘째 글.',50,615,10,160)];
    const page={n:0,W:550,H:800,items},rd=Object.assign(Object.create(Reader.prototype),{A,stats:A.docStats([page])}),at=x=>rd.localFoot({n:0,items:page},x,131,6)?.no;
    assert.deepEqual([at(234),at(246)],[8,9]);
    // (both in one piece of text: its first half and its second)
    items.splice(14,2,item('8)9)',231,134,8,20)); rd.stats=A.docStats([page]);
    assert.deepEqual([at(234),at(247)],[8,9]);
  });
  test(dir+' a list quoted in a note is not the notes: the raised numbers are',()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'}), foot=[['8)','행정조사기본법의 원칙은 다음과 같다.'],[0,'1. 조사는 필요한 범위에서 한다.'],[0,'2. 조사는 법령에 따라 한다.'],[0,'3. 조사는 겹치지 않게 한다.'],['9)','홍길동, 앞의 책, 3면.']];
    const items=[...Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',50,140+22*n,14,180)),item('8)',231,134,8,10),item('9)',231,156,8,10),...foot.flatMap(([no,text],k)=>[...(no?[item(no,50,597+15*k,6,9)]:[]),item(text,66,600+15*k,10,160)])];
    const page={n:0,W:550,H:800,items},{notes,refs}=A.footnotes(page,A.docStats([page]));
    assert.deepEqual([notes.map(n=>n.no),refs.map(r=>r.no)],[[8,9],[8,9]]);
    assert.match(notes[0].text,/3\. 조사는 겹치지 않게 한다\.$/);
  });
  test(dir+' retain ambiguity for duplicate notes and independent numbers',()=>{
    for(const [head,tail,indent] of [
      ['대법원 2024. 3.','13) 다른 결정.'],
      ['대법원 2024. 3.','13. 선고에 대한 견해.'],
      ['대법원 2024. 3.','13. 2021년 2월 쟁점'],
      ['대법원 2024. 3.','13. 2020년도 1월 판례집'],
      ['대법원 2024.','13. 1. 선고 2021두1234 판결.'],['대법원 2024. 3.','13. 다른 결정.'],
      ['대법원 2024. 3.','13. 선고 2021두1234 판결.',0],['공법연구 제3호.','13. 선고 2021두1234 판결.']
    ]) assert.deepEqual(read(head,tail,indent).slice(0,2),[undefined,undefined]);
  });
  test(dir+' the last note of a page is shown with its rest from the foot of the next page, and nothing that is not its rest',async()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const page=(n,no,notes)=>({n,W:550,H:800,items:[...Array.from({length:14},(_,k)=>item('기본권의 보장과 행정입법',50,140+22*k,14,180)),
      item(no+')',231,134,8,15),...notes.map(([s,x],k)=>item(s,x,600+15*k,10,300))]});
    const read=async(end,next,no=2,h=10)=>{
      const pages=[page(0,1,[['1) 그 결정이 기준을 바꾼 논거를',50],[end,66]]),page(1,no,next)];
      if(h!==10)for(const it of pages[1].items)if(it.h===10)it.h=h;
      const rd=Object.assign(Object.create(Reader.prototype),{A,stats:A.docStats(pages),lineEnds:()=>({}),pages:pages.map((items,n)=>({n,items}))});
      const p=rd.pages[0];return rd.wholeNote(p,rd.localFoot(p,235,132,2));
    };
    const cut='1) 그 결정이 기준을 바꾼 논거를 충분히 대지'.slice(3), rest=['않았다고 지적한다.',66];
    assert.equal(await read('충분히 대지',[rest,['2) 행정절차법 참조.',50]]),cut+' 않았다고 지적한다.');
    assert.equal(await read('충분히 대지',[rest,['3) 행정절차법 참조.',50]],3),cut,'the next number does not follow on');
    assert.equal(await read('충분히 대지',[['2) 행정절차법 참조.',50]]),cut);
    assert.equal(await read('비판한다.',[['자료: 통계청',66],['2) 행정절차법 참조.',50]]),'그 결정이 기준을 바꾼 논거를 비판한다.','a whole note, and a line that is not its own');
    // no new note there: its rest all the same, of one line or more
    assert.equal(await read('충분히 대지',[rest]),cut+' 않았다고 지적한다.');
    assert.equal(await read('충분히 대지',[['않았다고 하면서 그 이유를',66],['여럿 든다.',66]]),cut+' 않았다고 하면서 그 이유를 여럿 든다.');
    // but a line set in otherwise, in another size, or a table's source is no rest; nor is anything when the note is whole
    for(const [line,x,h] of [['헌법은 그 전문에서 이를 규정하고 있다.',80],['헌법은 그 전문에서 이를 규정하고 있다.',66,11],['※ 무응답은 제외하였다.',66],['주: 괄호 안은 비율이다.',66],['<표 3> 처리 현황',66],['자료: 가상통계청, 33면.',66],['출처: 가상연구원, 3면.',66]])
      assert.equal(await read('충분히 대지',[[line,x]],2,h),cut,line);
    // a citation often ends without a full stop: what stands at the foot of the next page is a table's source or a quoted passage
    for(const end of ['홍길동, 헌법학원론, 2014, 45면','이가상, 헌법학강의, 412면 이하 참조','헌재 2009. 9. 24. 2008헌가25 결정','김시험, 앞의 책'])
      for(const line of ['출처: 가상통계청, 가상통계연보, 33면.','헌법은 그 전문에서 이를 규정하고 있다.'])for(const [x,more] of [[50,1],[66,0]])
        assert.equal(await read(end,[[line,x],...(more?[['2) 행정절차법 참조.',50]]:[])]),'그 결정이 기준을 바꾼 논거를 '+end);
    // but right over the next note, at the lines' own distance, it is the rest; further from it, a passage or a source
    const over=(gap)=>[['그러나 이에 대하여는 반대하는 견해도 있다.',66],...(gap?[['',50]]:[]),['2) 행정절차법 참조.',50]];
    assert.equal(await read('두루 살펴 비판한다.',over(0)),'그 결정이 기준을 바꾼 논거를 두루 살펴 비판한다. 그러나 이에 대하여는 반대하는 견해도 있다.');
    assert.equal(await read('두루 살펴 비판한다.',over(1)),'그 결정이 기준을 바꾼 논거를 두루 살펴 비판한다.');
    // a date or a page of a citation broken over the lines, and a paragraph number: no notes of their own
    for(const line of ['23. 선고 2014두1234 판결.','3. 선고 2014두1234 판결.','(339).','§ 31 Rn. 12.'])
      assert.equal(await read('충분히 대지',[rest.with(0,'않은 대법원 2008. 12.'),[line,66],['2) 행정절차법 참조.',50]]),cut+' 않은 대법원 2008. 12. '+line,line);
    assert.equal(await read('충분히 대지',[['자료: 가상통계청, 가상통계연보, 33면.',66],['2) 행정절차법 참조.',50]]),cut);
  });
  test(dir+' a note in the left column goes on at the foot of the right one, and from there on the next page',async()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const rows=(x)=>Array.from({length:30},(_,i)=>item('단의 본문 '+i+'번째 줄',x,90+16*i,10,222));
    const at=(x,ls)=>ls.map((s,k)=>item(s,x,640+12*k,8,222));
    const page=(n,l,r)=>({n,W:595,H:842,items:[...rows(56),...rows(315),...at(56,l),...at(315,r)]});
    const read=async(l,r,next)=>{
      const pages=[page(0,l,r),page(1,next,[])];pages[0].items.push(item('7)',250,86,5,8));
      const rd=Object.assign(Object.create(Reader.prototype),{A,stats:A.docStats(pages),lineEnds:()=>({}),pages:pages.map((items,n)=>({n,items}))});
      const p=rd.pages[0];p.footData=A.footnotes(p.items,rd.stats);return rd.wholeNote(p,p.footData.notes.find(n=>n.no===7));
    };
    const cut=['7) 왼쪽 단에서 시작한 각주가','여기서 끝나지 않고'];
    assert.equal(await read(cut,['오른쪽 단으로 간다.'],[]),'왼쪽 단에서 시작한 각주가 여기서 끝나지 않고 오른쪽 단으로 간다.');
    assert.equal(await read(cut,['오른쪽 단을 지나'],['다음 쪽에서 끝난다.']),'왼쪽 단에서 시작한 각주가 여기서 끝나지 않고 오른쪽 단을 지나 다음 쪽에서 끝난다.');
    assert.equal(await read(cut,[],['다음 쪽의 다른 글이다.']),'왼쪽 단에서 시작한 각주가 여기서 끝나지 않고','nothing in the column between: not looked for further on');
  });
  test(dir+' the number of a note stands a little away from its words, and a last line may be a number alone',()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const items=Array.from({length:14},(_,n)=>item('기본권의 보장과 행정입법',50,140+22*n,14,180));
    items.push(item('112)',231,134,8,18),item('113)',231,156,8,18));
    items.push(item('112)',50,701,5,14),item('위의 글, 18면.',68,704,8,60),item('113)',50,713,5,14),item('헌재 2014. 10. 30. 2012헌마190등, 판례집 26-2상, 668,',68,716,8,280),item('676',50,728,8,14),item('- 112 -',240,780,8,30));
    const page={n:0,W:550,H:800,items};
    assert.deepEqual(A.footnotes(page,A.docStats([page])).notes.map(n=>[n.no,n.text]),[[112,'위의 글, 18면.'],[113,'헌재 2014. 10. 30. 2012헌마190등, 판례집 26-2상, 668, 676']]);
  });
  test(dir+' the size of the text where the notes have more letters than it',()=>{
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const page=(n,up)=>({n,W:550,H:800,items:[...Array.from({length:up},(_,k)=>item('기본권의 보장과 행정입법의 한계에 관한 글',50,100+18*k,10,300)),...Array.from({length:44-up},(_,k)=>item('각주의 글이 본문보다 많은 논문이 있다',50,110+18*up+11*k,8,300))]});
    assert.equal(A.docStats([12,14,11,13].map((up,n)=>page(n,up))).bodySize,10);
    assert.equal(A.docStats([2,2,1,2].map((up,n)=>page(n,up))).bodySize,8,'a line or two set large says nothing');
  });
}
