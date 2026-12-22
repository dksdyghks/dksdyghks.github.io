// Run the language controller from the supplied static HTML, without a network or browser storage: a link to one paper and
// a switch of language both stay on that paper.
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const pages=Object.fromEntries(['ko','en'].map(l=>[l,readFileSync(new URL(l==='ko'?'../ko/index.html':'../index.html',import.meta.url),'utf8')]));
const paths={ko:'/ko/',en:'/'};
for(const [start,html] of Object.entries(pages)){
  const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>0&&j>i,a);return html.slice(i,j)};
  const ids=[...html.matchAll(/<li class="pub" id="([^"]+)">/g)].map(m=>m[1]);
  const lists={ko:ids.filter(x=>!x.startsWith('en-')),en:ids.filter(x=>x.startsWith('en-'))}, other=start==='ko'?'en':'ko';
  const code=part('var KO_PATH =','all(\'.lang-btn\').forEach');
  function controller(url,index=0,inset=0){
    const location=new URL('https://0128.kr'+url),nodes={},views={},log={y:9000};
    const history={replaceState(s,t,u){location.href=u}};
    for(const lang of ['ko','en']){
      const card={getAttribute:()=>lang==='ko'?'papers':'en-papers'};
      // (the two views stand at different heights, as a translation makes them)
      const els=lists[lang].map((id,i)=>nodes[id]={id,closest:()=>card,classList:{add(){}},page:(lang===start?9000+120*(i-index):7000+150*i)+(lang===start?54+inset:0),
        getBoundingClientRect(){return {top:this.page-log.y,width:9,height:9}}});
      views[lang]={hidden:lang!==start,querySelectorAll:s=>/pub|card|hero/.test(s)?els:[],querySelector:()=>null,contains:()=>false,getAttribute:()=>'t',classList:{add(){}}};
    }
    const window={history,innerHeight:900,get pageYOffset(){return log.y},scrollTo(x,y){log.y=y}};
    const document={getElementById:id=>nodes[id]||null,activeElement:null};
    const env={window,root:{lang:start,style:{},classList:{add(){},remove(){}}},history,location,document,views,onSite:true,localStorage:{setItem(){}},
      all:(s,v)=>s==='.card'||s==='.ix'||/^head/.test(s)?[]:v.querySelectorAll(s),view:()=>views.ko.hidden?views.en:views.ko,layout(){},resync(){},raf:f=>f()};
    const {initialLang,switchTo}=Function(...Object.keys(env),code+';return {initialLang,switchTo}')(...Object.values(env));
    return {log,location,views,nodes,initialLang,switchTo};
  }
  test(start+' links to a paper open in its own language, unless the address asks for the other',()=>{
    assert.ok(ids.length&&new Set(ids).size===ids.length);
    assert.deepEqual(lists.ko.map(k=>'en-'+k),lists.en);
    for(const id of lists[start])assert.equal(controller(paths[start]+'#'+id).initialLang(),start);
    for(const id of lists[start])assert.equal(controller(paths[start]+'?lang='+other+'#'+id).initialLang(),other);
    assert.equal(controller('/#'+lists.ko[0]).initialLang(),'ko');   // (an old Korean section link at the root)
    for(const bad of ['paper-missing','en-paper-missing'])assert.equal(controller(paths[start]+'#'+bad).initialLang(),start);
  });
  test(start+' language switch keeps the same paper at the same height, and in the address',()=>{
    for(const [i,id] of lists[start].entries())for(const inset of [0,24]){
      const c=controller(paths[start]+'#'+id,i,inset),twin=lists[other][i];
      c.switchTo(other);
      assert.equal(c.views[other].hidden,false);
      assert.equal(c.nodes[twin].page-c.log.y,54+inset);
      assert.equal(c.location.pathname+c.location.hash,paths[other]+'#'+twin);
    }
  });
}
