import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const d of ['./site/shelf','../1502','../0608']){
 const {reviewedCitations,indexRows,matchRows}=await import(d+'/evidence.js');
 test(d+' copy only verified references in the selected issue and query',()=>{
  const rows=['공개 출처','공개  출처','미검토','재검토','타 쟁점','검색 밖','ID-123'].map((cite,i)=>({
   cite,issue:i===4?'다른 이름':'비공개 사건명',memo:i===5?'제외':'개인 기록',stage:i===2?0:i===3?2:1,file:'ID-123',identity:'internal',at:i
  }));
  const index=indexRows(rows);
  assert.deepEqual(reviewedCitations(matchRows(index,'비공개 사건명','','개인')),['공개 출처']);
  assert.deepEqual(reviewedCitations(matchRows(index,'비공개 사건명','0','')),[]);
  assert.deepEqual(reviewedCitations([{kind:'메모',cite:'출처 없는 메모',stage:1}]),[]);
 });
}
