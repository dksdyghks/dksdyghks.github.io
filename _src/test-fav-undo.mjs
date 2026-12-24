import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

// Run the shipped favorite handlers (app-favs.js, loaded as it is). Only the fold timer, DOM and storage are simulated.
const NONE=[];   // (no paper under way: test-wip.mjs has them)
for (const dir of ['site/shelf','../1502','../0608']) {
  const load=(ctx)=>loadPart(new URL(dir,import.meta.url),'app-favs.js',ctx,{expose:['favSet']});
  async function setup(reduced=false) {
    const rows=new Map(), folds=[];
    let undo, draws=0;
    const sec={
      closest:()=>null,contains:()=>false,querySelectorAll:()=>[...rows.values()],
      set innerHTML(html) {
        this.html=html;draws++;rows.clear();
        for (const [,key] of html.matchAll(/data-fk="([^"]+)"/g)) {
          const row={style:{},offsetHeight:62,classList:{add:c=>{row.gone=c==='gone'}}};
          rows.set(key,row);
        }
      },
      get innerHTML(){return this.html}
    };
    const ctx={
      wipPapers:()=>NONE,wipLoad:async()=>{},recSoon(){},ROOM:dir==='../0608'?'0608':'1502',LOCAL_KCI:dir!=='../0608',window:{addEventListener(){}},
      document:{querySelector:()=>sec,querySelectorAll:()=>[]},
      matchMedia:()=>({matches:reduced}),publicLinks:{},I:{bookmark:'★'},
      papers:{mainTitle:s=>s,norm:s=>s},store:{updateFavorites:async()=>{}},
      toast:(message,ms,action)=>{undo=action.fn},
      setTimeout:(fn,ms)=>{if(ms===230)folds.push(fn)},clearTimeout(){},
      esc:s=>s,shelfTitles:()=>new Map(),matchingFile:()=>null,
      kciHouse:()=>'',kciWhen:()=>'',kciWho:()=>'',kciIssue:()=>'',titleHtml:(t,m)=>t+(m||''),byLine:()=>'',paperShortcut:()=>''
    };
    const {favSet,favSec,FV}=await load(ctx); FV.open=true;
    const keys=['k:ART003012345','k:ART003012346'];
    keys.forEach((key,i)=>favSet(key,true,{since:100-i,t:'논문'+i,a:['저자'],kind:'ARTICLE',kci:key.slice(2)}));
    favSec(sec);
    const remove=i=>{
      const key=keys[i],item=rows.get(key);
      const target={dataset:{fav:key},closest:s=>s==='[data-fav]'?target:s==='.kci-item'?item:null};
      return sec.onclick({target});
    };
    const check=indices=>{
      const expected=indices.map(i=>keys[i]);
      assert.deepEqual(keys.filter(k=>FV.map[k].on),expected);
      const visible=[...rows.keys()].filter(k=>!rows.get(k).gone && rows.get(k).style.height!=='0px');
      assert.deepEqual(visible,expected);
    };
    return {remove,check,undo:()=>undo(),finish:()=>folds.shift()(),draws:()=>draws};
  }
  test(dir+' undo during a bookmark fold restores the visible row in its original place',async()=>{
    const f=await setup(),removed=f.remove(0);
    f.undo();f.finish();await removed;
    f.check([0,1]);
  });
  test(dir+' concurrent folds wait for both animations and honor the last undo',async()=>{
    const f=await setup(),a=f.remove(0),b=f.remove(1);
    f.undo();f.finish();await a;
    assert.equal(f.draws(),1);
    f.finish();await b;
    assert.equal(f.draws(),2);f.check([1]);
  });
  test(dir+' removal and later undo also work with reduced motion',async()=>{
    for(const reduced of [true,false]) {
      const f=await setup(reduced),a=f.remove(1);
      if(!reduced)f.finish();
      await a;f.check([0]);
      f.undo();f.check([0,1]);
    }
  });
  test(dir+' never sends a failed bookmark or revives it after a failed undo',async()=>{
    const writes=[],sent=[],messages=[];
    const ctx={wipPapers:()=>NONE,wipLoad:async()=>{},recSoon(){},
      window:{addEventListener(){}},navigator:{onLine:true},
      api:{hasToken:()=>true,putFavs:async q=>{sent.push(q);return {fav:q}}},
      store:{updateFavorites:()=>new Promise((resolve,reject)=>writes.push({resolve,reject}))},
      papers:{mainTitle:s=>s,norm:s=>s},document:{querySelector:()=>null,querySelectorAll:()=>[]},
      toast:text=>messages.push(text),clearTimeout(){},setTimeout(){}
    };
    const {FV,favSet,favPush}=await load(ctx);
    const k='k:ART003012345', x={kci:k.slice(2),t:'합성 논문'};
    const first=favSet(k,true,x),second=favSet(k,false);
    await favPush();
    assert.equal(sent.length,0);
    writes[0].reject(new Error('quota'));writes[1].reject(new Error('quota'));
    assert.deepEqual(await Promise.all([first,second]),[false,false]);
    await favPush();
    assert.equal(sent.length,0);assert.ok(!FV.q[k] && !FV.map[k]);
    assert.equal(messages.length,1);
    const add=favSet(k,true,x),remove=favSet(k,false);
    writes[2].resolve();writes[3].reject(new Error('quota'));
    await Promise.all([add,remove]);
    assert.equal(FV.map[k].on,true);
    assert.equal(FV.q[k].on,true);
    await favPush();
    assert.equal(sent.length,1);assert.equal(sent[0][k].on,true);
  });
}
