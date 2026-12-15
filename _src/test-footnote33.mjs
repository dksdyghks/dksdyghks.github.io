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
    return [at(132),at(154),A.flow([page],stats).pages[0].blocks.filter(b=>b.t==='note').map(b=>b.no)];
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
}
