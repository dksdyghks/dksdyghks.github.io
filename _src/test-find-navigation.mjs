import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const url=new URL(dir+'/reader.js',import.meta.url);
  const src=readFileSync(url,'utf8'),{Reader}=await import(url);
  const wired=Function('imeWhole','IME_PAUSE',src.slice(src.indexOf("const fin = this.$('.rd-find input')"),src.indexOf("this.$('.rd-tools').onclick"))),{imeWhole,IME_PAUSE}=await import(new URL(dir+'/naming.js',import.meta.url));
  function fixture(t) {
    const timers=new Map(),listeners={},elements={}, jumps=[];
    let seq=0,reads=0;
    t.mock.method(globalThis,'setTimeout',fn=>{timers.set(++seq,fn);return seq});
    t.mock.method(globalThis,'clearTimeout',id=>timers.delete(id));
    const $=k=>elements[k]??={addEventListener:(name,fn)=>listeners[name]=fn,setAttribute(){},removeAttribute(){}};
    const r=Object.assign(Object.create(Reader.prototype),{
      $,pages:[],root:{querySelectorAll:()=>[]},current:()=>({page:0}),
      pageTexts:async()=>{reads++;return ['법치주의','헌법 제1조, 헌법 제2조','judicial review']},
      gotoHit(i){this.hitI=i;jumps.push(this.hits[i].word)}
    });
    wired.call(r,imeWhole,IME_PAUSE);
    const input=(value,isComposing=false)=>{$('.rd-find input').value=value;listeners.input({isComposing})};
    const key=(key,extra={})=>listeners.keydown({key,preventDefault(){},stopPropagation(){},...extra});
    async function flush(){for(const [id,fn] of [...timers])if(timers.delete(id))await fn();await Promise.resolve()}
    return {r,$,key,input,flush,jumps,listeners,reads:()=>reads};
  }
  test(dir+' closing a pending search or hiding the field prevents a delayed jump',async t=>{
    const {r,$,key,input,flush,jumps,reads}=fixture(t);
    input('헌법');key('Escape');await flush();
    assert.equal(reads(),0);
    $('.rd-find').hidden=false;input('review');$('.rd-find').hidden=true;await flush();
    assert.equal(reads(),0);assert.deepEqual(jumps,[]);
    $('.rd-find').hidden=false;input('review');r.dead=true;await flush();
    assert.equal(reads(),0);
  });
  test(dir+' Korean composition commits once and Enter navigation survives debounce',async t=>{
    const {r,key,input,flush,jumps,listeners,reads}=fixture(t);
    input('ㅎ',true);key('Enter',{isComposing:true});key('Enter',{keyCode:229});await flush();
    assert.equal(reads(),0);
    input('헌법',true);listeners.compositionend({});await flush();
    assert.equal(reads(),1);assert.deepEqual(jumps,['헌법']);
    input('헌법');key('Enter');await Promise.resolve();key('Enter');await flush();
    assert.equal(reads(),2);assert.equal(r.hitI,1);
    key('Enter',{shiftKey:true});assert.equal(r.hitI,0);
  });
  test(dir+' a word left with its last syllable open is searched, a half-made one is not, and closing it keeps the place',async t=>{
    const {r,key,input,flush,jumps,listeners,reads}=fixture(t);
    input('헌ㅂ',true);await flush();assert.equal(reads(),0);
    input('헌법',true);await flush();assert.deepEqual([reads(),jumps],[1,['헌법']]);
    r.hitI=1;input('헌법',true);listeners.compositionend({type:'compositionend'});await flush();
    assert.deepEqual([reads(),r.hitI,r.hits.length],[1,1,2]);
  });
  test(dir+' one pending scan never scrolls under a finger or Pencil and keeps every hit',async t=>{
    const {r,$,key,input,jumps}=fixture(t);
    for(const active of ['drag','press','two']){
      let done,started=0;
      r.pageTexts=()=>new Promise(resolve=>{started++;done=resolve});
      input('review');key('Enter');key('Enter');
      assert.equal(started,1);
      r[active]={};
      done(['review','REVIEW']);await Promise.resolve();
      assert.equal(r.hits.length,2);assert.equal($('.rd-find-list').hidden,true);
      assert.deepEqual(jumps,[]);
      r[active]=null;
      key('Enter',{shiftKey:active==='press'});
      assert.equal(jumps.pop(),active==='press'?'REVIEW':'review');
    }
  });
  test(dir+' late scans never replace newer hits, including identical queries or retry',async t=>{
    const {r,$,input,jumps}=fixture(t);
    let done;
    r.pageTexts=()=>new Promise(resolve=>{done=resolve});
    const first=r.find('review');
    input('헌법');input('review');
    r.pageTexts=async()=>['judicial REVIEW'];
    await r.find('review');
    done(['review']);await first;
    assert.deepEqual(jumps,['REVIEW']);
    r.pageTexts=async()=>{throw Error('unavailable')};
    await r.find('헌법');
    assert.equal($('.rd-find-n').textContent,'검색 실패');
    assert.deepEqual(r.hits,[]);
    r.pageTexts=async()=>['헌법'];
    await r.find('헌법');assert.deepEqual(jumps,['REVIEW','헌법']);
  });
}
