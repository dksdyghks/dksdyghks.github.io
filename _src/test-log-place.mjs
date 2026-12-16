import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../log/log.js',import.meta.url),'utf8');
const block=src.slice(src.indexOf('function spotKey'),src.indexOf('let reading ='))+
 src.slice(src.indexOf('function readerPlace'),src.indexOf('function saveSpot'));
const run=(options={})=>{
 const {privatePage=false,viewer=false,open=false}=options;
 let y=150;
 const body=(labels,height=100)=>({children:labels.map((textContent,i)=>({textContent,getBoundingClientRect:()=>({top:i*height-y,height})})),isConnected:true,getBoundingClientRect:()=>({top:-y,bottom:labels.length*height-y})});
 const reading=privatePage ? null : {id:'A',body:body(['서론','쟁점','헌법','법률','헌법','이론','결론'])};
 const calls=[];
 const env={reading,shownId:'A',history:{state:{viewer}},vw:open,bar:{offsetHeight:48},app:{querySelectorAll:()=>[]},innerHeight:780,posts:[{id:'A'},{id:'P',private:true}],window:{get scrollY(){return y},scrollTo(_,n){calls.push(n);y=n}}};
 const f=Function(...Object.keys(env),block+';return {readerPlace,restoreReader}')(...Object.values(env));
 return {...f,reading,calls,body};
};
test('Repeated paragraphs require unique neighbouring blocks',()=>{
 const x=run(),saved=x.readerPlace(null);
 assert.equal(saved.index,2);
 assert.doesNotMatch(JSON.stringify(saved),/헌법|쟁점|법률/);
 x.reading.body=x.body(['서론','헌법','이론','쟁점','헌법','법률','결론']);
 x.restoreReader(saved,150);assert.deepEqual(x.calls,[350]);
 x.reading.body=x.body(['쟁점','헌법','법률','쟁점','헌법','법률']);
 x.restoreReader(saved,150);assert.deepEqual(x.calls,[350,150]);
});
test('Never share an article anchor with a different entry',()=>{
 const x=run(),saved=x.readerPlace(null);
 x.reading.body=x.body(['서론','헌법','이론','쟁점','헌법','법률','결론']);
 x.restoreReader({...saved,post:'B'},118);assert.deepEqual(x.calls,[118]);
});
test('No private or gallery position, no stale body',()=>{
 const x=run(),saved=x.readerPlace(null);
 for(const c of [{privatePage:true},{viewer:true},{open:true}]){
  const t=run(c);assert.equal(t.readerPlace(null),null);
  t.restoreReader(saved,92);assert.deepEqual(t.calls,[92]);
 }
 const privateLink={matches:()=>true,dataset:{id:'P'},getBoundingClientRect:()=>({top:90,height:64})};
 assert.equal(x.readerPlace(privateLink).id,undefined);
 x.reading.body.isConnected=false;assert.equal(x.readerPlace(null),null);
});
test('No late scroll after the user takes control',async()=>{
 const x=run(),saved=x.readerPlace(null);
 x.restoreReader(saved,141);
 await new Promise(r=>setTimeout(r,30));assert.deepEqual(x.calls,[150]);
});
