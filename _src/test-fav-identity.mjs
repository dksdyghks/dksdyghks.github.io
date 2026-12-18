import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

for (const dir of ['site/shelf','../1502','../0608']) {
  const path=file=>new URL(dir+'/'+file,import.meta.url);
  const app=appText(path('app.js'));
  const papers=await import(path('papers.js'));
  const part=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)+1));
  // Only the identity and toggle logic. Keep all changes in an isolated map.
  function setup(){
    return Function('papers',part('const FV =','async function favLoad()')+`
      const notes=[],toast=t=>notes.push(t),kciHidden=()=>false;
      function favSet(k,on,x){FV.map[k]={on,x};favIndex();}
    `+part('function favToggle(x)','const favTitle =')+
    'return {FV,notes,favOf,favToggle,favIndex,favMains,favKey};')(papers);
  }
  const a={t:'토론문 『공정거래사건 집행 관련 쟁점과 개선방안』에 대하여',y:'2024',a:['이상덕'],kind:'ARTICLE',kci:'ART003071202'};
  const b={...a,a:['조순열'],kci:'ART003071201'};
  const na={...a,kci:'',na:{id:'N1',kind:'ARTICLE'}};
  const doi={...a,kci:'',doi:'https://doi.org/10.1000/ABC'};
  test(dir+' conflicting paper IDs must not remove another bookmark, even with incomplete authors',()=>{
    for (const [one,two] of [[a,b],[a,{...b,a:[]}],[{...a,a:[]},{...b,a:[]}],[a,{...b,a:a.a}],
      [{...a,doi:doi.doi},{...b,doi:doi.doi}],
      [na,{...na,na:{id:'N2',kind:'ARTICLE'}}],[a,{...na,kind:'THESIS',na:{id:'N3',kind:'THESIS'}}],
      [doi,{...doi,doi:'10.1000/xyz'}]]){
      const f=setup();
      const k=f.favToggle(one).key;
      assert.equal(f.favOf(two),'');
      const other=f.favToggle(two);
      assert.ok(other.on);assert.notEqual(other.key,k);
      assert.equal(f.favOf(one),k);assert.equal(f.favOf(two),other.key);
      assert.equal(f.favToggle(two).on,false);
      assert.equal(f.favOf(one),k);assert.ok(f.FV.map[k].on);
      assert.equal(f.favOf(two),'');
    }
  });
  test(dir+' compatible IDs and legacy bookmarks still resolve across catalogues',()=>{
    for(const [one,two] of [[a,{...a,a:[],t:'대체 표기'}],[doi,{...doi,doi:'10.1000/abc'}],
      [a,na],[na,a],[{...a,kci:'',a:[]},a]]){
      const f=setup();
      const k=f.favToggle(one).key;
      assert.equal(f.favOf(two),k);assert.equal(f.favToggle(two).on,false);
      assert.equal(f.favOf(one),'');
    }
    const f=setup();
    f.FV.map={'k:ART003071202':{on:true,x:a},'n:N1:ARTICLE':{on:true,x:na}};f.favIndex();
    assert.equal(f.favMains({...a,na:na.na}).length,2);
  });
  test(dir+' a title-only key collision cannot overwrite an existing bookmark',()=>{
    const f=setup(), x={...a,kci:''};
    const k=f.favToggle(x).key;
    assert.equal(f.favToggle({...x,kind:'THESIS'}),null);
    assert.equal(f.FV.map[k].x,x);assert.ok(f.FV.map[k].on);
    assert.equal(f.notes.length,1);
  });
}
