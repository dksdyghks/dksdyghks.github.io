import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const dir of ['site/shelf','../1502','../0608']) {
  const {widerQuestions}=await import(new URL(dir+'/pfind.js',import.meta.url));
  test(dir+' the library is asked a question it holds nothing on in three other ways at most', ()=>{
    assert.deepEqual(widerQuestions('선관위 독립성'),['선거관리위원회 독립성']);
    assert.deepEqual(widerQuestions('행정법 헌법 선거법'),['행정법 선거법','행정법 헌법','헌법 선거법']);
    assert.deepEqual(widerQuestions('선거운동 과잉금지'),['선거운동 과잉금지원칙','선거운동 과잉금지의 원칙','선거운동 비례원칙']);
    assert.deepEqual(widerQuestions('가명처리 문제'),['가명처리']);
    assert.deepEqual(widerQuestions('가명처리'),[]);
    const words=Array.from({length:40},(_,i)=>'선거법'+String(i).padStart(2,'0'));   // (a passage pasted)
    assert.deepEqual(widerQuestions(words.join(' ')),[39,38,37].map(drop=>words.filter((_,k)=>k!==drop).join(' ')));
  });
}
