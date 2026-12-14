import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Run the shipped favorite handlers. Only the fold timer, DOM and storage are simulated.
for (const dir of ['site/shelf','../1502','../0608']) {
  const app=readFileSync(new URL(dir+'/app.js',import.meta.url),'utf8');
  const code=app.slice(app.indexOf('const FV ='),app.indexOf('// a bookmarked paper opens'));
  function setup(reduced=false) {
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
      ROOM:dir==='../0608'?'0608':'1502',window:{addEventListener(){}},
      document:{querySelector:()=>sec,querySelectorAll:()=>[]},
      matchMedia:()=>({matches:reduced}),publicLinks:{},I:{bookmark:'★'},
      papers:{mainTitle:s=>s,norm:s=>s},store:{put:async()=>{}},
      toast:(message,ms,action)=>{undo=action.fn},
      setTimeout:(fn,ms)=>{if(ms===230)folds.push(fn)},clearTimeout(){},
      esc:s=>s,shelfTitles:()=>new Map(),matchingFile:()=>null,
      kciWhen:()=>'',kciWho:()=>'',kciIssue:()=>'',paperShortcut:()=>''
    };
    const {favSet,favSec,FV}=Function(...Object.keys(ctx),code+';return {favSet,favSec,FV}')(...Object.values(ctx));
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
    const f=setup(),removed=f.remove(0);
    f.undo();f.finish();await removed;
    f.check([0,1]);
  });
  test(dir+' concurrent folds wait for both animations and honor the last undo',async()=>{
    const f=setup(),a=f.remove(0),b=f.remove(1);
    f.undo();f.finish();await a;
    assert.equal(f.draws(),1);
    f.finish();await b;
    assert.equal(f.draws(),2);f.check([1]);
  });
  test(dir+' removal and later undo also work with reduced motion',async()=>{
    for(const reduced of [true,false]) {
      const f=setup(reduced),a=f.remove(1);
      if(!reduced)f.finish();
      await a;f.check([0]);
      f.undo();f.check([0,1]);
    }
  });
}
