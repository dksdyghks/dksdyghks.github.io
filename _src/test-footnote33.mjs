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
    const read=async(end,next,no=2,x=50)=>{
      const pages=[page(0,1,[['1) 그 결정이 기준을 바꾼 논거를',50],[end,66]]),page(1,no,next)];
      const rd=Object.assign(Object.create(Reader.prototype),{A,stats:A.docStats(pages),lineEnds:()=>({}),pages:pages.map((items,n)=>({n,items}))});
      const p=rd.pages[0];return rd.wholeNote(p,rd.localFoot(p,235,132,2));
    };
    const cut='1) 그 결정이 기준을 바꾼 논거를 충분히 대지'.slice(3);
    assert.equal(await read('충분히 대지',[['않았다고 지적한다.',50],['2) 행정절차법 참조.',50]]),cut+' 않았다고 지적한다.');
    assert.equal(await read('충분히 대지',[['않았다고 지적한다.',50],['3) 행정절차법 참조.',50]],3),cut,'the next number does not follow on');
    assert.equal(await read('충분히 대지',[['2) 행정절차법 참조.',50]]),cut);
    assert.equal(await read('비판한다.',[['자료: 통계청',50],['2) 행정절차법 참조.',50]]),'그 결정이 기준을 바꾼 논거를 비판한다.','a whole note, and a line that is not its own');
    // a citation often ends without a full stop: what stands at the foot of the next page is a table's source or a quoted passage
    for(const end of ['홍길동, 헌법학원론, 2014, 45면','이가상, 헌법학강의, 412면 이하 참조','헌재 2009. 9. 24. 2008헌가25 결정','김시험, 앞의 책'])
      for(const line of ['출처: 가상통계청, 가상통계연보, 33면.','헌법은 그 전문에서 이를 규정하고 있다.'])
        assert.equal(await read(end,[[line,50],['2) 행정절차법 참조.',50]]),'그 결정이 기준을 바꾼 논거를 '+end);
    assert.equal(await read('충분히 대지',[['자료: 가상통계청, 가상통계연보, 33면.',50],['2) 행정절차법 참조.',50]]),cut);
  });
}
