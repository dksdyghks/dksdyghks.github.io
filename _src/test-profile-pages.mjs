// Exercise the real profile sheet with a deferred response and a synthetic author.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setImmediate as settle} from 'node:timers/promises';
import { appText } from './lib-app-source.mjs';

async function profile(source,initial) {
  const requests=[], buttons=[], visible=[], keys=[], opened=[];
  let click;
  const list={
    parentElement:{querySelector:()=>buttons[0]},
    appendChild(){},
    insertAdjacentHTML(position,html){
      if(!html.includes('pp-wmore'))return;
      const b={remove(){const i=buttons.indexOf(b);if(i!==-1)buttons.splice(i,1)}};
      buttons.push(b);
    }
  };
  const env={
    sheet:()=>({isConnected:true,classList:{add(){}},addEventListener(k,fn){if(k==='click')click=fn}}),
    $:s=>s==='.pp-works'?list:{}, esc:String, liveFiles:()=>[], el:()=>({remove(){}}), setText(){}, openPaper:x=>opened.push(x.t),
    patchList(_,rows,key){visible.splice(0,visible.length,...rows.map(x=>x.t));keys.splice(0,keys.length,...rows.map(key))},
    papers:{norm:String,researcher:async()=>({id:'A1',years:[],people:[],journals:[],keywords:[]})},
    pfind:{researcherWorks:(name,id,{page})=>new Promise((resolve,reject)=>requests.push({
      page, fail:()=>reject(new Error('offline')),
      done:(titles=['연구'+page],isNamesake)=>resolve({more:page<3,isNamesake,groups:titles.length?[{
        key:'article',label:'학술논문',rows:titles.map(t=>({t,y:'2026',journal:'공법연구'}))
      }]:[]})
    }))}
  };
  Function(...Object.keys(env),source+';return researcherSheet')(...Object.values(env))('김연구','A1');
  await settle();
  requests[0].done(initial); await settle();
  function tap(){
    assert.equal(buttons.length,1);
    if(!buttons[0].disabled)click({target:{closest:s=>s.includes('.pp-wmore')?buttons[0]:null}});
  }
  const select=rw=>click({target:{closest:s=>s==='[data-rw]'?{dataset:{rw}}:null}});
  return {tap,requests,buttons,visible,keys,select,opened,list,pages:()=>requests.map(x=>x.page)};
}

for(const dir of ['site/shelf','../1502','../0608']){
  const js=appText(new URL(dir+'/app.js',import.meta.url));
  const source=js.slice(js.indexOf('function researcherSheet('),js.indexOf('function yearBars('));
  test(dir+' repeated taps during a pending profile request cannot skip page three',async()=>{
    const {tap,requests,pages,buttons,visible}=await profile(source);
    tap(); tap();
    assert.deepEqual(pages(),[1,2]);
    requests[1].done(); await settle();
    tap(); assert.deepEqual(pages(),[1,2,3]);
    requests[2].done(); await settle();
    assert.deepEqual(visible,['연구1','연구2','연구3']);
    assert.equal(buttons.length,0);
  });
  test(dir+' failed profile pagination preserves existing rows and retries the same page',async()=>{
    const {tap,requests,pages,buttons,visible}=await profile(source);
    tap(); requests[1].fail(); await settle();
    assert.deepEqual(visible,['연구1']);
    assert.equal(buttons.length,1);
    assert.match(buttons[0].textContent,/다시 시도/);
    tap(); assert.deepEqual(pages(),[1,2,2]);
    requests[2].done(); await settle();
    assert.deepEqual(visible,['연구1','연구2']);
    assert.equal(buttons.length,1);
  });
  test(dir+' an empty first page clears its notice when a later page has works',async()=>{
    const {tap,requests,list,visible}=await profile(source,[]);
    tap(); requests[1].done(); await settle();
    assert.deepEqual(visible,['연구2']);
    assert.doesNotMatch(list.innerHTML,/찾지 못했/);
  });
  test(dir+' later namesake evidence removes the old row without changing another paper’s tap target',async()=>{
    const {tap,requests,keys,select,opened,visible}=await profile(source,['동명이인','연구1']);
    const [removed,kept]=keys;
    tap(); requests[1].done(['연구2'],x=>x.t==='동명이인'); await settle();
    assert.deepEqual(visible,['연구1','연구2']);
    assert.equal(keys[0],kept);
    select(removed); select(kept); select(keys[1]);
    assert.deepEqual(opened,['연구1','연구2']);
  });
}
