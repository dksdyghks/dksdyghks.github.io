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
    const r=Object.assign(Object.create(Reader.prototype),{o:{},N:20,pages:Array.from({length:20},()=>({})),A:{pageText:p=>p.text},$:()=>bar,findRequest:{}});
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
  // The size of the text is learnt past the title, the contents and the abstract; the page numbers still from the first page on
  test(dir+' the size of the text is read from the pages after the front matter',async()=>{
    for(const [N,sizes] of [[27,[2,3,4,5,6,7,8,9]],[9,[1,2,3,4,5,6,7,8]],[4,[0,1,2,3]]]){
      const asked=[];let sampled,named;
      pageItems=async(_,n)=>{asked.push(n);return {page:{n}}};
      const r=Object.assign(Object.create(Reader.prototype),{N,pages:[],labels:{},o:{},A:{docStats:p=>{sampled=p.map(x=>x.n);return {}},pageLabels:p=>{named=p.map(x=>x.n);return null}}});
      await r.sampleStats();
      assert.deepEqual(sampled,sizes);assert.deepEqual(named,Array.from({length:Math.min(N,14)},(_,n)=>n));
      assert.equal(asked.length,new Set(asked).size,'no page read twice');
    }
  });
}
