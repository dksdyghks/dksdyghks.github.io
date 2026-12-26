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

import {sections, review, combine, comparePart, size, maximum} from '../ai/manuscript.js';
test('long manuscripts preserve every character across sections, including footnotes, separators and surrogate pairs',()=>{
 const legal='“제13조 제2항”은 다음과 같다.[10] ¹² 📖\n\n  ';
 for(const limit of [4000,8000]){
  for(const source of ['편집', '가'.repeat(4001),'한'.repeat(8000),'😀'.repeat(8001), '가'.repeat(15999),'ㄱ'.repeat(maximum), '   '+legal.repeat(2200), '글'+' '.repeat(90000)+'끝\n', '\n\n'+'가'.repeat(6000)+'\n\n  '+'나'.repeat(4001)+'\t']){
   const a=sections(source,limit);
   assert.equal(a.map(p=>p.prefix+p.source+p.suffix).join(''),source);
   assert.ok(a.every(p=>p.source.trim()&&size(p.source)<=limit&&size(p.before)<=500&&size(p.after)<=500&&!/[\ud800-\udfff]/u.test(p.source)));
   for(const total of [4,6]){
    const replies=a.flatMap(p=>Array.from({length:total},()=>({text:'의견\n<<<수정문>>>\n'+p.source})));
    assert.equal(combine(review(a,replies,total)),source);
   }
  }
 }
 assert.deepEqual(sections(' \n\t'),[]);
 assert.equal(sections('가'.repeat(8001))[1].source.length,4000);
 assert.equal(sections('가'.repeat(5000)+'\n\n'+'나'.repeat(5000))[0].source.length,5000);
 assert.equal(sections('가'.repeat(5000)+'. '+'나'.repeat(5000))[0].source.length,5001);
});
test('missing final section retains original, per-section review is reversible',()=>{
 const parts=sections('  '+'가'.repeat(5000)+'\n\n  '+'나'.repeat(5000)+'\n');
 const checked=review(parts,[{},{},{},{text:'검토\n<<<수정문>>>\n수정함'},{},{},{},{text:'실패'}],4);
 assert.ok(!checked[1].valid);
 assert.equal(combine(checked),'  수정함\n\n  '+'나'.repeat(5000)+'\n');
 checked[0].keep=true;
 assert.equal(combine(checked),'  '+'가'.repeat(5000)+'\n\n  '+'나'.repeat(5000)+'\n');
 const a='제1조\n법 제2조\n같은 단락',b='제1조\n법 제3조\n같은 단락';
 const diff=comparePart(a,b);
 assert.equal(diff.filter(([t])=>t!=='ins').map(t=>t[1]).join(''),a);
 assert.equal(diff.filter(([t])=>t!=='del').map(t=>t[1]).join(''),b);
});
