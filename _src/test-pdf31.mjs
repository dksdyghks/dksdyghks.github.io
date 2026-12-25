import {test} from 'node:test';
import assert from 'node:assert/strict';

function paper(title, n=81, fail=-1) {
  const reads=[], releases=[];
  return {numPages:n, reads, releases, async getPage(i) {
    reads.push(i);
    return {
      getViewport:()=>({width:600,height:830,transform:[1,0,0,1,0,0]}),
      async getTextContent(){
        if(i===fail)throw Error('failed extraction');
        return {items:i===7?[]:Array.from({length:35},(_,j)=>({
          str:j===34 ? String(i+90) : j===0 ? '제'+i+'장  '+title : j===33?'1) 헌법 제37조 제2항 참조.':title+'에 대한 관점 '+i+' '+j+'.',
          width:j===34?14:245,fontName:'body',transform:[10,0,0,j===0?15:j>32?8:10,j===34?300:55,j===34?810:65+j*19]}))};
      },
      cleanup(){releases.push(i)}
    };
  }};
}
for (const room of ['1502','0608']) {
  const kit=await import('../'+room+'/pdfkit.js');
  const A=await import('../'+room+'/analyze.js');
  test(room+' two long documents preserve page order, text, footnotes, printed folios and headings',async()=>{
    const p=paper('기본권 심사'),q=paper('행정처분',40);
    const progress=[];
    const [x,y]=await Promise.all([kit.textIndex(p,A,f=>progress.push(f)),kit.textIndex(q,A)]);
    for (const [doc,result,title] of [[p,x,'기본권 심사'],[q,y,'행정처분']]){
      const ref=await kit.textIndex(paper(title,doc.numPages),{...A,indexCollector:null});
      assert.deepEqual(result,ref);
      assert.equal(result.labels.offset,90);
      assert.ok(result.outline.length>1);
      assert.equal(result.pages[6],'');
      assert.ok(result.pages.at(-1).includes(title));
      assert.equal(doc.reads.length,doc.numPages);
      assert.equal(new Set(doc.reads).size,doc.numPages);
      assert.deepEqual(doc.releases,doc.reads);
      assert.deepEqual(doc.reads.slice(0,14),A.statsIndices(doc.numPages).map(i=>i+1));
    }
    assert.equal(progress.at(-1),1);
    assert.ok(progress.every((f,i)=>!i || progress[i-1]<f));
  });
  test(room+' reading goes no further while the one it is read for asks it to wait: a page being scrolled comes first',async()=>{
    for(const n of [81,20]){
      let go;const p=paper('갑',n),reading=kit.textIndex(p,A,()=>new Promise(ok=>{go=ok}));
      await new Promise(ok=>setTimeout(ok,60));assert.equal(p.reads.length,5);
      go();await new Promise(ok=>setTimeout(ok,60));assert.equal(p.reads.length,10);
      const t=setInterval(()=>go(),1);assert.equal((await reading).pages.length,n);clearInterval(t);
    }
  });
  test(room+' release sample and stop on cancellation or failed extraction',async()=>{
    const p=paper('갑'),q=paper('을',81,1);
    const c=new AbortController();
    await assert.rejects(kit.textIndex(p,A,f=>{if(f===15/81)c.abort()},c.signal),{name:'AbortError'});
    assert.equal(p.reads.length,15);
    assert.deepEqual(p.releases,p.reads);
    await assert.rejects(kit.textIndex(q,A),/failed extraction/);
    assert.deepEqual(q.releases,q.reads);
  });
}
