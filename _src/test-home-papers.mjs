// Run the language controller from the supplied static HTML, without a network or browser storage.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const dir=new URL('../', import.meta.url), origin='https://0128.kr';
const pages=Object.fromEntries(['ko','en'].map(l=>[l,readFileSync(new URL(l==='ko'?'ko/index.html':'index.html',dir),'utf8')]));
const paths={ko:'/ko/',en:'/'};
let restored=0,direct=0,crossLang=0,missing=0;
for(const [start,html] of Object.entries(pages)){
 const part=(a,b)=>{const begin=html.indexOf(a),end=html.indexOf(b,begin);assert.ok(begin>=0&&end>begin,a);return html.slice(begin,end)};
 const init=part('var KO_PATH =','var io =');
 const switcher=part('var BLOCKS =','buttons.forEach(function (b)');
 const landing=part('setLang(initialLang(), false);','var ticking = false, still = 0;');
 const pubIds=[...html.matchAll(/<li class="pub" id="([^"]+)"><span class="when"><a href="#([^"]+)" title="[^"]+" aria-label="[^"]+">([^<>]+)<\/a>/g)].map(m=>{assert.equal(m[1],m[2]);return m[1]});
 assert.ok(pubIds.length && new Set(pubIds).size===pubIds.length);
 const lists={ko:pubIds.filter(x=>!x.startsWith("en-")),en:pubIds.filter(x=>x.startsWith("en-"))};
 assert.deepEqual(lists.ko.map(k=>'en-'+k),lists.en);
 function controller(url,{inset=0,reverse=false}={}){
   const location=new URL(origin+url),root={lang:start,style:{}},nodes={},views={},log={};
   const history={replaceState(state,title,url){location.href=url}};
   const window={history,scrollY:440,addEventListener(){},scrollTo(x,y){log.scroll=y}};
   const document={getElementById:id=>nodes[id],querySelectorAll:()=>[],activeElement:null};
   for(const lang of ['ko','en']){
    const l=[...lists[lang]];if(reverse&&lang!==start)l.reverse();
    const card={id:lang==='ko'?'papers':'en-papers',owner:lang};
    const els=l.map((id,i)=>nodes[id]={id,owner:lang,closest:()=>card,getBoundingClientRect:()=>({top:54+inset+120*(i-log.index)}),scrollIntoView(){log.landed=id}});
    views[lang]={dataset:{},classList:{contains:()=>true},querySelector(k){assert.equal(k,'.nav');return {offsetHeight:49,getBoundingClientRect:()=>({bottom:49+inset})}},querySelectorAll:()=>els,contains:t=>t?.owner===lang};
   }
   const env={window,root,history,location,document,views,onSite:true,localStorage:{setItem(){}},fitq:{hash(){},shown(t,y){log.switched=t.id;log.at=y}},spies:[],io:null,showNow(){},update(){},revealInView(){},requestAnimationFrame:f=>f()};
   const sw=Function(...Object.keys(env),init+switcher+landing+';return switchTo;')(...Object.values(env));
   return {log,root,location,sw};
 }
 for (const [i,id] of lists[start].entries()){
   const other=start==='ko'?'en':'ko', twin=lists[other][i];
   const branch=paths[start]+'#'+id;
   const x=controller(branch);
   assert.equal(x.log.landed,id);assert.equal(x.root.lang,start);direct++;
   const c=controller(paths[start]+'?lang='+other+'#'+id);
   assert.equal(c.log.landed,twin);assert.equal(c.root.lang,other);assert.equal(c.location.pathname+ c.location.hash,paths[other]+'#'+twin);crossLang++;
   for(const inset of [0,24])for(const reverse of [false,true]){
     const current=controller(branch,{inset,reverse});current.log.index=i;
     current.sw(other);
     assert.equal(current.log.switched,twin);assert.equal(current.log.at,54+inset);
     assert.equal(current.location.pathname+current.location.hash,paths[other]+'#'+twin);
     restored++;
   }
 }
 for (const bad of ['paper-missing','paper-%E0%A4%A','en-paper-000','en-paper-warrants-missing']){
   const c=controller(paths[start]+'#'+bad);assert.equal(c.log.landed,undefined);missing++;
 }
}
console.log({direct,crossLang,restored,missing});
