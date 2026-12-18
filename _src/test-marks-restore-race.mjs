import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';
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
   const s=appText(new URL(dir+'/app.js',import.meta.url));
   const fn=Function('store','api','toast',s.slice(s.indexOf('async function restoreMarksTo('),s.indexOf('/* ---------- all marks in one file'))+';return restoreMarksTo');
   let count=0,warning='';
   await fn({get:async()=>({...start,pending:true})},{restoreMarks(){count++}},s=>warning=s)({id:'paper'},1,true);
   assert.equal(count,0);
   assert.match(warning,/동기화/);
 });
}
