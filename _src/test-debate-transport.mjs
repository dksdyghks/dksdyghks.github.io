import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collect} from '../ai/transport.js';

const delay=async()=>{};
const noop=()=>{};
const answer={who:'Claude',text:'완료됨'};
const signal=()=>new AbortController().signal;
test('a lost POST receipt and two lost polls only cost one provider submission',async()=>{
 const calls=[],events=[];
 const send=async (url,body)=>{
  calls.push([url,body.id]);
  if(calls.length<4)throw new TypeError('offline');
  if(calls.length===4)return {pending:true,received:510};
  return answer;
 };
 const j={};
 assert.equal(await collect(j,{},send,signal(),(...args)=>events.push(args),delay),answer);
 assert.deepEqual(calls.map(a=>a[0]),['/start','/result','/result','/result','/result']);
 assert.equal(new Set(calls.map(a=>a[1])).size,1);
 assert.equal(j.pending,undefined);
 assert.deepEqual(events.at(-1),[510,false]);
});
test('after extended outage manual result check reuses the same id',async()=>{
 const j={};let start=0;
 const offline=async url=>{if(url==='/start'){start++;return {pending:true};}throw new TypeError('offline');};
 await assert.rejects(collect(j,{},offline,signal(),noop,delay),/결과 다시 확인/);
 const id=j.pending;
 assert.match(id,/^[a-f0-9]{32}$/);
 const recovery=async (url,data)=>{assert.equal(url,'/result');assert.equal(data.id,id);return answer;};
 assert.equal(await collect(j,{},recovery,signal(),noop,delay),answer);assert.equal(start,1);
});
test('provider stop, refusal, stale session and 40-call guard do not lead to resubmission',async()=>{
 for(const status of [401,429,502,404]){
  let count=0;const j={};
  const err=Object.assign(new Error('stop'),{status});
  const send=async url=>{if(url==='/start'){count++;if(status!==429)return {pending:true};}throw err;};
  await assert.rejects(collect(j,{},send,signal(),noop,delay),/stop/);
  assert.equal(count,1);assert.equal(j.pending,undefined);
 }
});
test('stop explicitly cancels the local task',async()=>{
 const c=new AbortController(),urls=[],j={};
 const send=async(url)=>{urls.push(url);return {pending:true};};
 await assert.rejects(collect(j,{},send,c.signal,noop,async()=>c.abort()),{name:'AbortError'});
 assert.deepEqual(urls,['/start','/result','/cancel']);assert.equal(j.pending,undefined);
});
