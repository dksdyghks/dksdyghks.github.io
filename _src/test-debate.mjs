import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitReply, warnings, changes} from '../ai/compare.js';
test('editor marks token changes and preserves both drafts exactly',()=>{
 for(const [a,b] of [['대한민국은 민주공화국이다.','대한민국은 민주 공화국이다.'],['A & B <x>\n 2', 'B «中文» 3'],['',''],['내용',''],['abc','abc'],['단어를'.repeat(40),'a']]){
  const d=changes(a,b);
  assert.equal(d.filter(([t])=>t!=='ins').map(t=>t[1]).join(''),a);
  assert.equal(d.filter(([t])=>t!=='del').map(t=>t[1]).join(''),b);
 }
});
test('a partial reply cannot be silently accepted as a final manuscript',()=>{
 assert.deepEqual(splitReply('설명\n<<<수정문>>>\n본문\n다음 문단'),{note:'설명',draft:'본문\n다음 문단'});
 for(const a of ['설명','설명\n<<<수정문>>>\n','<<<수정문>>>\nabc\n<<<수정문>>>\nabc'])assert.equal(splitReply(a).draft,'');
 assert.equal(warnings('제2조 “가” 할 수 있다.','제3조 “나” 하여야 한다.').length,4);
 assert.deepEqual(warnings('문단 하나','문단 하나'),[]);
});
