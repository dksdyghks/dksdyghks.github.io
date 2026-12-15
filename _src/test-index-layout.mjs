import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const room of ['1502','0608']) {
  const kit=await import('../'+room+'/pdfkit.js');
  const A=await import('../'+room+'/analyze.js');
  const paper={numPages:26,async getPage(n){
    return {getViewport:()=>({width:600,height:840,transform:[1,0,0,1,0,0]}),
      getTextContent:async()=>({items:n===6 ? [] : Array.from({length:38},(_,i)=>({
        str:i===37?String(n+21):i===1?'제'+n+'장  연구의 개요':i===35?'1) 법률 제1조 제1항 참조.':'권력분립과 기본권 보장에 관한 연구 '+n+' '+i,
        width:i===37?12:243,fontName:'body',transform:[10,0,0,i===1?15:i>=35?8:10,i===37?290:50,i===37?824:45+i*19]}))}),
      cleanup(){}};
  }};
  test(room+' search text shares outline layout, including blank pages and fallback on a partial pass',async()=>{
    const old=await kit.textIndex(paper,{...A,outline:(ps,st)=>A.outline(ps,st)});
    let repeated=0;
    const combined=await kit.textIndex(paper,{...A,pageText(p,st){repeated++;return A.pageText(p,st);}});
    assert.deepEqual(combined,old);
    assert.ok(old.chars>5000);
    assert.equal(old.pages[5],'');
    assert.equal(repeated,0);
    const partial=await kit.textIndex(paper,{...A,outline(ps,st,onText){onText(0,A.pageText(ps[0],st));throw Error('interrupted');}});
    assert.deepEqual(partial.pages,old.pages);
  });
  test(room+' release the thumbnail canvas and PDF page if rendering fails',async()=>{
    const original=globalThis.document;
    const canvas={getContext:()=>({fillRect(){}})};
    let released=0;
    globalThis.document={createElement:()=>canvas};
    try {
      const doc={numPages:1,getPage:async()=>({getViewport:()=>({width:600,height:800}),render:()=>({promise:Promise.reject(Error('render failed'))}),cleanup(){released++;}})};
      await assert.rejects(kit.thumbnail(doc),/render failed/);
      assert.equal(released,1); assert.equal(canvas.width,0); assert.equal(canvas.height,0);
    } finally { if(original===undefined)delete globalThis.document;else globalThis.document=original; }
  });
}
