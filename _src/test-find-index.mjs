// Synthetic PDF scans. No document content, network access or storage required.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readerConstants} from './lib-reader-harness.mjs';
for (const dir of ['site/shelf','../1502','../0608']){
  const src=readFileSync(new URL(dir+'/reader.js',import.meta.url),'utf8');
  function fixture(){
    let release, reads=0;
    const blocked=new Promise(resolve=>{release=resolve});
    const pageItems=async (_,i)=>{
      reads++;
      if(!i) await blocked;
      return {page:{text:'pdf'+i},textContent:{}};
    };
    const method=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
    const code=method('  async pageTexts(', '  resetFind(')+method('  setIndex(index)', '  async sampleStats(');
    const reader=Function('pageItems',readerConstants(src)+'return class { '+code+' }')(pageItems);
    const bar={textContent:'',hidden:true};
    const r=Object.assign(new reader(),{N:20,pages:Array.from({length:20},()=>({})),A:{pageText:p=>p.text},$:()=>bar,findRequest:{}});
    return {r,release,bar,reads:()=>reads};
  }
  test(dir+' index received during PDF extraction wins immediately and on later searches',async()=>{
    const {r,release,reads}=fixture();
    const pending=r.pageTexts(r.findRequest);
    const pages=Array.from({length:r.N},(_,i)=>'OCR '+i);
    r.setIndex({pages});
    release();
    assert.equal(await pending,pages);
    assert.equal(await r.pageTexts(r.findRequest),pages);
    assert.equal(reads(),1);
  });
  test(dir+' a cancelled search cannot keep scanning, overwrite progress or cache partial text',async()=>{
    for(const closed of [true,false]){
      const {r,release,bar,reads}=fixture();
      const pending=r.pageTexts(r.findRequest);
      r.findRequest=closed?null:{};
      bar.textContent='다른 검색';
      release();
      await pending;
      assert.equal(reads(),1);
      assert.equal(bar.textContent,'다른 검색');
      assert.ok(!r.texts);
      r.findRequest={};
      const texts=await r.pageTexts(r.findRequest);
      assert.equal(texts.length,r.N);
      assert.equal(texts.at(-1),'pdf19');
      assert.equal(await r.pageTexts(r.findRequest),texts);
    }
  });
}
