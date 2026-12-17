// A delayed PDF.js page must not hold up a jump to a different page.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {readerConstants} from './lib-reader-harness.mjs';
for (const dir of ['site/shelf','../1502','../0608']) {
  const src=readFileSync(new URL(dir+'/reader.js',import.meta.url),'utf8');
  const i=src.indexOf('export class Reader {');
  const cls=src.slice(i+7,src.indexOf('\n}',i)+2);
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  function fixture(comparison) {
    const gate=Promise.withResolvers(), painted=[], sizes=[];
    const document={createElement(){return {dataset:{},style:{},remove(){},getContext(){return {fillRect(){}}}}}};
    const page=n=>({
      getViewport:()=>({width:n?600:720,height:800}),
      render(){painted.push(n);return {promise:Promise.resolve()}},
      cleanup(){return true}
    });
    const Reader=Function('document','window','lib',readerConstants(src)+'return '+cls)(document,{devicePixelRatio:2},async()=>({AnnotationMode:{ENABLE:1}}));
    const pages=Array.from({length:360},(_,n)=>({n,top:n*800,ch:800,cw:600,sized:n!==0,
      el:{classList:{remove(){},add(){}},insertBefore(){}}}));
    const rd=Object.assign(Object.create(Reader.prototype),{
      scale:1,o:{comparison},pages,scroller:{scrollTop:0,clientHeight:640},which:0,retFit(){},updateInd(){},
      current(){return {page:this.which}},inView(){return [this.which,this.which]},keepRange:a=>a,
      doc:{getPage:n=>n===1?gate.promise:Promise.resolve(page(n-1))},
      visBox:()=>({x0:0,x1:600,y0:0,y1:800}),applySizes(entries){for(const [p] of entries){p.sized=true;sizes.push(p.n)}},
      snapshot(){},textLayerSoon(){},restSoon(){},painted(){}
    });
    return {rd,gate,page,painted,sizes};
  }
  for(const comparison of [false,true]) test(dir+' jump before page preparation completes, comparison='+comparison,async()=>{
    const {rd,gate,page,painted,sizes}=fixture(comparison);
    rd.update(); await flush();
    assert.equal(rd.drawing.n,0);
    rd.which=359; rd.update(); await flush();
    const early=[...painted];
    gate.resolve(page(0)); await flush();
    assert.deepEqual(early,[359]);
    assert.deepEqual(painted,[359]);
    assert.deepEqual(sizes,[]);
    assert.equal(rd.pages[0].busy,false);
    assert.equal(rd.pages[0].failed,undefined);
    rd.which=0;rd.update();await flush();
    assert.deepEqual(painted,[359,0]);
    assert.deepEqual(sizes,[0]);
  });
  test(dir+' held selection retains the source page during preparation',async()=>{
    const {rd,gate,page,painted}=fixture(false);
    rd.update(); await flush();
    rd.held=()=>new Set([0]);rd.which=359;rd.update();await flush();
    assert.equal(rd.pages[0].busy,true);
    gate.resolve(page(0));await flush();
    assert.deepEqual(painted,[0,359]);
  });
}
