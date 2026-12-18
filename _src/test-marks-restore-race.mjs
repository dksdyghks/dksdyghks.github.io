import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';
for(const dir of ['./site/shelf','../1502','../0608']){
 const {mergeRestoredMarks}=await import(dir+'/store.js');
 const m=(id,t,del=false)=>({id,t,del});
 const start={marks:[m('a',1),m('b',1)],revision:1};
 const response={marks:[m('a',9,true),m('b',9)],updated:9};
 test(dir+' keep edits, additions and deletions made during restore',()=>{
   const changed={marks:[m('a',2),m('b',3,true),m('c',4)],revision:2,pending:true};
   const saved=mergeRestoredMarks(start,changed,response);
   assert.deepEqual(saved.marks,[m('a',10),m('b',10,true),m('c',4)]);
   assert.equal(saved.pending,true);
   assert.equal(saved.revision,3);
   assert.equal(mergeRestoredMarks(start,saved,response),undefined);
   assert.deepEqual(mergeRestoredMarks(start,start,response).marks,response.marks);
   assert.equal(mergeRestoredMarks(start,undefined,response),undefined);
   assert.equal(mergeRestoredMarks(start,start,{...response,marks:[null]}),undefined);
 });
 test(dir+' pending annotations prevent the restore request itself',async()=>{
   let count=0,warning='';
   // restoreMarksTo as shipped (app-marks.js)
   const {restoreMarksTo:fn}=await loadShelf(new URL(dir,import.meta.url),'app-marks.js',
     {store:{get:async()=>({...start,pending:true})},api:{restoreMarks(){count++}},toast:s=>warning=s},{expose:['restoreMarksTo']});
   await fn({id:'paper'},1,true);
   assert.equal(count,0);
   assert.match(warning,/동기화/);
 });
}
