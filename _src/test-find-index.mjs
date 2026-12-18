// Synthetic PDF scans. No document content, network access or storage required.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import { readerWith } from './lib-module-harness.mjs';
for (const dir of ['site/shelf','../1502','../0608']){
  // the shipped Reader (reader.js); PDF.js's page text (pdfkit's pageItems) is played by each fixture
  let pageItems;
  const Reader=await readerWith(new URL(dir,import.meta.url),{pageItems:(...a)=>pageItems(...a)});
  function fixture(){
    let release, reads=0;
    const blocked=new Promise(resolve=>{release=resolve});
    pageItems=async (_,i)=>{
      reads++;
      if(!i) await blocked;
      return {page:{text:'pdf'+i},textContent:{}};
    };
    const bar={textContent:'',hidden:true};
    const r=Object.assign(Object.create(Reader.prototype),{N:20,pages:Array.from({length:20},()=>({})),A:{pageText:p=>p.text},$:()=>bar,findRequest:{}});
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
