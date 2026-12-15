import {test} from 'node:test';
import assert from 'node:assert/strict';
for (const room of ['1502','0608']) {
  const {pageItems}=await import('../'+room+'/pdfkit.js');
  function fixture(s) {
    let count=0;
    const page={
      getViewport:()=>({width:500,height:800,transform:[1,0,0,1,0,0]}),
      async getTextContent(){
        count++;
        const str=typeof s==='function' ? s(count) : s;
        return {items:str?[{str,width:15,fontName:'F',transform:[10,0,0,10,0,50]}]:[]};
      }
    };
    return {page,reads:()=>count,getPage:async()=>page};
  }
  test(room+' first-page layout and selection share extraction, never geometry or another paper',async()=>{
    const a=fixture('헌법'),b=fixture('행정법');
    const [x,y,z]=await Promise.all([pageItems(a,0),pageItems(a,0,a.page),pageItems(b,0)]);
    assert.equal(a.reads(),1);
    x.page.items[0].s='mark';
    assert.equal(y.page.items[0].s,'헌법');
    assert.equal(z.page.items[0].s,'행정법');
    assert.equal((await pageItems(a,0)).page.items[0].s,'헌법');
    assert.equal(a.reads(),1);
  });
  test(room+' failed, empty, oversized and later pages do not stay cached',async()=>{
    const a=fixture(i=>{if(i===1)throw Error('temporary');return i===2?'':'정상'});
    await assert.rejects(pageItems(a,0),/temporary/);
    assert.deepEqual((await pageItems(a,0)).page.items,[]);
    assert.equal((await pageItems(a,0)).page.items[0].s,'정상');
    for(const [n,s] of [[0,'a'.repeat(24001)],[8,'late']]){
      const d=fixture(s);
      await Promise.all([pageItems(d,n),pageItems(d,n)]);
      await pageItems(d,n);
      assert.equal(d.reads(),2);
    }
  });
}
