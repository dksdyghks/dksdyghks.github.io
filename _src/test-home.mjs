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
  function hero({connection={},hidden=false,matches=true}={}){
    const images=[],classes=[],events={},target={};
    const document={readyState:'complete',hidden,querySelectorAll:()=>[target],
      addEventListener(k,cb){events[k]=cb},removeEventListener(k){delete events[k]}};
    const wide={matches,addEventListener:document.addEventListener,removeEventListener:document.removeEventListener};
    const CSS={supports:()=>true},matchMedia=()=>wide;
    class IntersectionObserver{constructor(cb){events.seen=value=>cb([{target,isIntersecting:value,boundingClientRect:{width:1024}}])}observe(){}disconnect(){}}
    run('sharpenHero',{document,root:{classList:{add:c=>classes.push(c)}},setTimeout:f=>f(),navigator:{connection},CSS,
      window:{CSS,matchMedia,IntersectionObserver},matchMedia,IntersectionObserver,
      Image:class{constructor(){images.push(this)}},getComputedStyle:()=>({getPropertyValue:k=>k.endsWith('xa')?'one.avif':'two.jpg'})});
    return {document,images,classes,events,wide};
  }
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
    const view={querySelector:()=>box},document={visibilityState:'visible',getElementById:()=>box,body:{appendChild(){}},addEventListener:on,
      createElement:()=>({getContext:()=>ctx,style:{},setAttribute(){}})};
    run('snow',{window,document,root:{getAttribute(){}},views:{en:view,ko:{...view,hidden:true}},fitq:{after:f=>on('fitted',f)},
      matchMedia,requestAnimationFrame:frame,cancelAnimationFrame(){raf=null}});
    raf(100);assert.equal(reads,5);
    for(let i=1;i<=100;i++){window.scrollY=i*8;callbacks.scroll?.();raf(100+i*50)}
    assert.equal(reads,5);assert.equal(redraws,101);
    callbacks.fitted();raf(5200);assert.equal(reads,10);
    motion.matches=true;callbacks.change();assert.equal(raf,null);
    motion.matches=false;callbacks.change();assert.ok(raf);
    document.visibilityState='hidden';callbacks.visibilitychange();assert.equal(raf,null);
  });
}
