// Test the published inline scripts (after minification) without fetching any images.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
for(const lang of ['en','ko']){
  const html=readFileSync(new URL(lang==='en'?'../index.html':'../ko/index.html',import.meta.url),'utf8');
  const run=(name,env)=>{
    const a=html.indexOf('(function '+name+'()'),b=html.indexOf('\n})();',a);
    assert.ok(a>0&&b>a);
    new Function(...Object.keys(env),html.slice(a,b+6))(...Object.values(env));
  };
  test(lang+' keeps the business card, default suit and printable layout without an extra button',()=>{
    assert.ok(html.includes('img/share-card-'+lang+'.jpg'));
    assert.equal((html.match(/class="photo"[^>]*aria-pressed="false"/g)||[]).length,2);
    assert.doesNotMatch(html,/id="en-welcome"|Jibong Lim|window\.print\(/i);
    assert.ok(html.includes('@media print'));
    for(const [,attrs,code] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
      if(!/json|module/.test(attrs))new Function(code);
    }
  });
  test(lang+' title measurement keeps real wraps, skip ranges and nonbreaking spaces with fewer layout reads',()=>{
    const start=html.indexOf('function lines(el, skip)'),end=html.indexOf('function lonely(',start);
    assert.ok(start>0&&end>start);
    const document={createTreeWalker(nodes){let i=0;return {nextNode(){return nodes[i++]}}}};
    const nodes=[{data:'선거관리위원회의 독립성과 정치적 중립성에 관한 연구',start:0},
      {data:'제외',start:0},{data:' A comparative\u00a0study of electoral systems',start:27}];
    nodes[2].start=nodes[0].data.length;
    const run=(width,single)=>{
      let reads=0;
      const rng={
        setStart(node,i){this.a=node.start+i},setEnd(node,i){this.b=node.start+i},
        getClientRects(){
          reads++;
          const first=Math.floor(this.a/width),last=Math.floor((this.b-1)/width);
          const rect={top:first*24,height:18};
          return (first===last&&(!single||this.b-this.a===1))?[rect]:[rect,{top:last*24,height:18}];
        }
      };
      const lines=new Function('document','NodeFilter','rng',html.slice(start,end)+';return lines')(document,{SHOW_TEXT:4},rng);
      const result=lines(nodes,{contains:n=>n===nodes[1]});
      return {result,reads};
    };
    for(const width of [8,13,20,23,35,40,80]){
      const fast=run(width,false),reference=run(width,true);
      assert.deepEqual(fast.result,reference.result);
      assert.doesNotMatch(fast.result.join(' '),/제외/);
      assert.ok(fast.reads<nodes[0].data.length+nodes[2].data.length);
      if(width===80)assert.equal(fast.reads,2);
    }
  });
  test(lang+' depth follows the hero edge without an extra measurement or touching the hidden page',()=>{
    const start=html.indexOf('var lastY = window.scrollY'),end=html.indexOf('function visibleView()',start);
    assert.ok(start>0&&end>start);
    const changes=[],window={scrollY:0};
    let bottom=120,reads=0;
    const hero={getBoundingClientRect(){reads++;return {bottom}}};
    const fab={getBoundingClientRect:()=>({top:50,left:30,height:48}),classList:{toggle(){}}};
    const view={querySelector:k=>({'.hero':hero,'.fabs':fab})[k],classList:{toggle(k,v){changes.push([k,v])}}};
    const update=Function('window','views','spies',html.slice(start,end)+';return update')(window,{view,other:{hidden:true}},[]);
    update();bottom=-1;window.scrollY=121;update();bottom=10;window.scrollY=110;update();
    assert.deepEqual(changes,[['nav-stuck',false],['nav-stuck',true],['nav-stuck',false]]);
    assert.equal(reads,3);
  });
  test(lang+' embedded English May 31 title keeps the full final phrase at tablet widths',()=>{
    const titles=[...html.matchAll(/<h3 class="ttl">([^]*?)<\/h3>/g)].map(m=>m[1]);
    const folded=titles.filter(t=>t.includes('title-tail'));
    assert.equal(folded.length,1);
    const title=folded[0],plain=title.replace(/<[^>]+>/g,'');
    assert.equal(plain,'Comparative Study on Independence and Authority Control of Election Management Bodies');
    assert.ok(title.endsWith('<span class="title-tail">of <span class="nm">Election Management</span> Bodies</span>'));
    assert.match(html,/@media screen and \(min-width: 761px\) \{\s*#view-en \.pubs \.ttl \.title-tail \{ white-space: nowrap; \}/);
    // Word edges, in em, measured in the homepage's Yohan Serif EN 600.
    const ends=[5.770,8.527,9.919,16.661,18.592,23.174,26.819,27.958,31.919,38.055,41.327];
    const metrics={0:0}, words=plain.split(' ');let at=0;
    for(const [k,word] of words.entries()){at+=word.length;metrics[at]=ends[k];metrics[++at]=ends[k]+.224}
    const segment=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
    const core=segment('var FN =','function undo(')+segment('var ART =','function dots(');
    const tail={textContent:plain.slice(56),classList:{contains:x=>x==='title-tail'}};
    const nodes=[plain.slice(0,56),'of ','Election Management',' Bodies'].map((data,i)=>({
      data,at:[0,56,59,78][i],parentElement:{whiteSpace:i?'nowrap':'normal',closest:q=>q==='.nm'&&i===2}
    }));
    let fs=17;
    const x=i=>(metrics[i]-.005*i)*fs;
    const rng={setStart(n,i){this.a=n.at+i},setEnd(n,i){this.b=n.at+i},
      getClientRects(){assert.ok(Number.isFinite(x(this.a)+x(this.b)));return [{left:x(this.a),right:x(this.b)}]}};
    const doc={createTreeWalker(){let i=0;return {nextNode:()=>nodes[i++]}}};
    const style=e=>({display:'block',whiteSpace:e.whiteSpace,paddingLeft:'0',paddingRight:'0'});
    const el={style:{},lastElementChild:tail,parentElement:{},querySelectorAll:()=>[],closest:()=>true,
      getAttribute:()=>'',setAttribute(){},getBoundingClientRect:()=>({right:x(plain.length)})};
    const plan=Function('PHONE','rng','NodeFilter','document','getComputedStyle',core+';return plan')({matches:false},rng,{SHOW_TEXT:4},doc,style);
    for(const width of [761,768,810,820,834,1024,1080,1112,1180,1194,1210,1280,1366,1376]){
      fs=width<1024?17:18;
      const wrap=width<1024?Math.min(1000,width):width<1280?Math.min(1120,width):Math.min(1200,width-160);
      el.clientWidth=wrap-40-(width<1024?160:width<1200?404:436);
      const r=plan(el,style(el),12,true,false,1);
      assert.deepEqual(r.cuts.map(c=>c.g),x(plain.length)<=el.clientWidth+.5?[]:[55],String(width));
    }
  });
  function hero({connection={},hidden=false,matches=true,width=1024,height=510}={}){
    const images=[],classes=[],events={},target={offsetHeight:height};
    const document={readyState:'complete',hidden,querySelectorAll:()=>[target],
      addEventListener(k,cb){events[k]=cb},removeEventListener(k){delete events[k]}};
    const wide={matches,addEventListener:document.addEventListener,removeEventListener:document.removeEventListener};
    const CSS={supports:()=>true},matchMedia=()=>wide;
    class IntersectionObserver{constructor(cb){events.seen=value=>cb([{target,isIntersecting:value,boundingClientRect:{width:1024}}])}observe(){}disconnect(){}}
    const viewport={CSS,matchMedia,IntersectionObserver,devicePixelRatio:2,innerWidth:width,addEventListener:document.addEventListener,removeEventListener:document.removeEventListener};
    run('sharpenHero',{document,root:{classList:{add:c=>classes.push(c)}},setTimeout:f=>f(),navigator:{connection},CSS,
      window:viewport,matchMedia,IntersectionObserver,
      Image:class{constructor(){images.push(this)}},getComputedStyle:()=>({getPropertyValue:k=>k.endsWith('xa')?'one.avif':'two.jpg'})});
    return {document,images,classes,events,wide,viewport};
  }
  test(lang+' portrait tablets keep the first background unless more physical pixels are needed',()=>{
    for(const width of [768,820,834,912]){
      const h=hero({width});h.events.seen(true);assert.equal(h.images.length,0);
      h.viewport.innerWidth=1180;h.events.resize();assert.equal(h.images.length,1);assert.equal(h.events.resize,undefined);
    }
    const tall=hero({width:820,height:720});tall.events.seen(true);assert.equal(tall.images.length,1);
  });
  test(lang+' data saver and slow networks skip the secondary background',()=>{
    for(const connection of [{saveData:true},{effectiveType:'slow-2g'},{effectiveType:'2g'}]){
      const h=hero({connection});h.events.seen?.(true);assert.equal(h.images.length,0);
    }
  });
  test(lang+' high resolution loads once, only on a visible wide screen, including after rotation',async()=>{
    const h=hero({hidden:true,matches:false});
    h.events.seen(true);h.wide.matches=true;h.events.change();assert.equal(h.images.length,0);
    h.events.seen(false);h.document.hidden=false;h.events.visibilitychange();assert.equal(h.images.length,0);
    h.events.seen(true);h.events.seen(true);assert.equal(h.images.length,1);
    assert.equal(h.images[0].src,'one.avif');assert.equal(h.images[0].fetchPriority,'low');
    h.images[0].onerror();assert.equal(h.images[1].src,'two.jpg');h.images[1].onload();
    await new Promise(r=>setImmediate(r));assert.deepEqual(h.classes,['hero-x']);
  });
  test(lang+' snow reuses geometry on scroll, refreshes it on layout changes and pauses when requested',()=>{
    let reads=0,raf,redraws=0;
    const callbacks={},on=(k,cb)=>callbacks[k]=cb;
    const motion={matches:false,addEventListener:on},matchMedia=q=>q.includes('motion')?motion:{matches:false};
    const frame=fn=>{raf=fn;return 1},window={addEventListener:on,matchMedia,innerWidth:900,innerHeight:500,scrollY:0,requestAnimationFrame:frame};
    const box={getBoundingClientRect(){reads++;return {top:0,bottom:250,left:0,right:15}}};
    const ctx={createRadialGradient:()=>({addColorStop(){}}),fillRect(){},setTransform(){},clearRect(){redraws++},drawImage(){}};
    const view={querySelector:s=>s==='.flurry'?null:box},document={visibilityState:'visible',querySelectorAll:()=>[],getElementById:()=>box,body:{appendChild(){}},addEventListener:on,
      createElement:()=>({getContext:()=>ctx,style:{},setAttribute(){}})};
    run('snow',{window,document,root:{getAttribute(){}},visibleView:()=>view,views:{en:view,ko:{...view,hidden:true}},fitq:{after:f=>on('fitted',f)},
      matchMedia,requestAnimationFrame:frame,cancelAnimationFrame(){raf=null}});
    // One geometry pass measures the four night bands: #intro, #en-intro and each language's footer.
    raf(100);assert.equal(reads,4);
    for(let i=1;i<=100;i++){window.scrollY=i*8;callbacks.scroll?.();raf(100+i*50)}
    assert.equal(reads,4);assert.equal(redraws,101);
    callbacks.fitted();raf(5200);assert.equal(reads,8);
    motion.matches=true;callbacks.change();assert.equal(raf,null);
    motion.matches=false;callbacks.change();assert.ok(raf);
    document.visibilityState='hidden';callbacks.visibilitychange();assert.equal(raf,null);
  });
}

test('each language switch matches its direct URL, title, share images and descriptions',()=>{
  const pages={en:readFileSync(new URL('../index.html',import.meta.url),'utf8'),ko:readFileSync(new URL('../ko/index.html',import.meta.url),'utf8')};
  const fields=page=>Array.from(page.matchAll(/<(meta|link) (?:property|name|rel)="([^"]+)" (content|href)="([^"]*)" data-other-lang="([^"]*)">/g),
    ([,tag,key,field,current,alternate])=>({tagName:tag.toUpperCase(),key,field,[field]:current,'data-other-lang':alternate,
      getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v}}));
  const values=tags=>Object.fromEntries(tags.map(t=>[t.key,t[t.field]]));
  for(const [lang,html] of Object.entries(pages)){
    const tags=fields(html),root={lang},views={en:{dataset:{}},ko:{dataset:{}}},document={querySelectorAll:()=>tags};
    const i=html.indexOf('function setLang('),j=html.indexOf('var io =',i);
    assert.ok(i>0&&j>i);
    const change=Function('root','views','document',html.slice(i,j)+';return setLang;')(root,views,document);
    for(const target of [lang,'ko','ko','en','ko','en']){
      change(target,false);assert.equal(root.lang,target);assert.equal(views[target].hidden,false);
      const data=values(tags);assert.equal(tags.length,13);
      assert.deepEqual(data,values(fields(pages[target])));
      assert.equal(data.canonical,'https://0128.kr/'+(target==='ko'?'ko/':''));
      assert.equal(data['og:url'],data.canonical);
      assert.ok(data['og:image'].includes('share-card-'+target+'.jpg'));
      assert.equal(data['twitter:image'],data['og:image']);
    }
  }
});
