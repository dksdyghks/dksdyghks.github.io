import {test} from 'node:test';
import assert from 'node:assert/strict';
for(const path of ['./site/shelf','../1502','../0608']){
 const s=await import(path+'/store.js');
 test(path+' never replace corrupt records with imported versions',()=>{
   const m={id:'x',rev:'a',body:'local'};
   for(const saved of [null,{},[null],[m,m],[{id:'a'}]]) {
     const copy=structuredClone(saved);
     assert.throws(()=>s.mergeMemoBackup(saved,[m],()=>''),/memo-storage-damaged/);
     assert.deepEqual(saved,copy);
   }
   assert.equal(s.mergeMemoBackup(undefined,[m],()=>'').added,1);
 });
}
