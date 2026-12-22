// Test the published inline script (after minification) without a network or a browser.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
const pages={en:readFileSync(new URL('../index.html',import.meta.url),'utf8'),ko:readFileSync(new URL('../ko/index.html',import.meta.url),'utf8')};
for(const [lang,html] of Object.entries(pages)){
  const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>0&&j>i,a);return html.slice(i,j)};
  test(lang+' keeps its share card and printable layout, and every inline script parses',()=>{
    assert.ok(html.includes('img/share-card-'+lang+'.jpg'));
    assert.doesNotMatch(html,/window\.print\(/i);
    assert.ok(html.includes('@media print'));
    for(const [,attrs,code] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
      if(!/json|module/.test(attrs))new Function(code);
    }
  });
  test(lang+' title measurement keeps real wraps and skips text read aloud only, with one layout read a word',()=>{
    const parent=hidden=>({closest:s=>s==='.vh'&&hidden?{}:null});
    const nodes=[['선거관리위원회의 독립성과 정치적 중립성에 관한 연구',false],['제외',true],[' A comparative\u00a0study of electoral systems',false]]
      .map(([data,hidden],i,all)=>({data,parentNode:parent(hidden),at:i===2?all[0][0].length:0}));
    for(const width of [8,13,20,35,80]){
      let reads=0;
      const rng={setStart(n,i){this.a=n.at+i},setEnd(n,i){this.b=n.at+i},
        getClientRects(){reads++;const l=Math.floor((this.b-1)/width);return [{top:l*24,bottom:l*24+18,height:18,width:9,right:(this.b-1)%width}]}};
      const document={createTreeWalker(){let i=0;return {nextNode:()=>nodes[i++]}}};
      const measure=Function('document','NodeFilter','rng','getComputedStyle',part('function measure(el)','function lone(')+';return measure')(document,{SHOW_TEXT:4},rng,()=>({}));
      const words=[nodes[0],nodes[2]].flatMap(n=>[...n.data.matchAll(/\S+/g)].map(m=>Math.floor((n.at+m.index+m[0].length-1)/width)));
      const want=[];for(const l of words){if(want.at(-1)?.l===l)want.at(-1).n++;else want.push({l,n:1})}
      assert.deepEqual(measure({}).map(x=>x.n),want.map(x=>x.n));
      assert.equal(reads,words.length);
    }
  });
  test(lang+' menu bar turns solid past the hero edge without measuring the page while it scrolls',()=>{
    const flips=[],on=new Set(),window={pageYOffset:0,innerHeight:800};
    const nav={classList:{contains:c=>on.has(c),toggle(c,v){flips.push([c,v]);v?on.add(c):on.delete(c)}},getBoundingClientRect(){throw Error('measured')}};
    const v={querySelector:s=>s==='.nav'?nav:null};
    const sync=Function('window','view','drift','depth','all',part('var marks = [], spied','function mark(v)')+'function mark(){} var ticking;'+part('function sync(all_)',"window.addEventListener('scroll'")+';return sync')(window,()=>v,()=>{},()=>{},()=>[]);
    for(const y of [0,56,57,400,20])window.pageYOffset=y,sync();
    assert.deepEqual(flips,[['sm',true],['sm',false]]);
  });
  test(lang+' cover stays still when less motion is asked for',()=>{
    const el={style:{},getAttribute:k=>k==='data-p'?'.1':''},state={calm:true};
    const drift=Function('calm','all','window',part('var drifting =','var sticky =')+';return drift')(()=>state.calm,()=>[el],{pageYOffset:100});
    drift();assert.equal(el.style.transform,undefined);
    state.calm=false;drift();assert.equal(el.style.transform,'translate3d(0,10.0px,0)');
  });
  test(lang+' data saver leaves the other language’s type unfetched',()=>{
    for(const saveData of [true,false]){
      const loads=[],nodes=[{nodeValue:'글',parentElement:{}}];
      const document={fonts:{forEach(){},load(k,s){loads.push(s);return Promise.resolve()}},createTreeWalker(){let i=0;return {nextNode:()=>nodes[i++]}}};
      const warm=Function('document','navigator','views','root','NodeFilter','getComputedStyle',part('function warm()','function later()')+';return warm')
        (document,{connection:{saveData}},{ko:{},en:{}},{lang},{SHOW_TEXT:4},()=>({fontStyle:'normal',fontWeight:'400',fontFamily:'x'}));
      warm();assert.deepEqual(loads,saveData?[]:['글']);
    }
  });
}
const fields=page=>Array.from(page.matchAll(/<(meta|link) (?:property|name|rel)="([^"]+)" (content|href)="([^"]*)" data-other-lang="([^"]*)">/g),
  ([,tag,key,field,current,alternate])=>({tagName:tag.toUpperCase(),key,field,[field]:current,'data-other-lang':alternate,
    getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v}}));
test('each language switch matches its direct URL, title, share images and descriptions',()=>{
  const values=tags=>Object.fromEntries(tags.map(t=>[t.key,t[t.field]]));
  const titleOf=(page,l)=>new RegExp('id="view-'+l+'"[^>]*data-title="([^"]*)"').exec(page)[1];
  for(const [lang,html] of Object.entries(pages)){
    const tags=fields(html),root={lang},document={};
    assert.ok(tags.length>=13);
    assert.equal(tags.length,(html.slice(0,html.indexOf('</head>')).match(/<(?:meta|link)[^>]*data-other-lang="/g)||[]).length);
    const views=Object.fromEntries(['en','ko'].map(l=>[l,{getAttribute:()=>titleOf(html,l)}]));
    const i=html.indexOf('function setLang('),j=html.indexOf('// Switching language keeps',i),k=j>0?j:html.indexOf('var BLOCKS',i);
    const change=Function('root','views','document','all','onSite',html.slice(i,k)+';return setLang;')(root,views,document,()=>tags,true);
    for(const target of [lang,'ko','ko','en','ko','en']){
      change(target,false);assert.equal(root.lang,target);assert.equal(views[target].hidden,false);
      const data=values(tags);
      assert.deepEqual(data,values(fields(pages[target])));
      assert.equal(document.title,/<title[^>]*>([^<]*)/.exec(pages[target])[1]);
      assert.equal(data.canonical,'https://0128.kr/'+(target==='ko'?'ko/':''));
      assert.equal(data['og:url'],data.canonical);
      assert.ok(data['og:image'].includes('share-card-'+target+'.jpg'));
      assert.equal(data['twitter:image'],data['og:image']);
    }
  }
});
