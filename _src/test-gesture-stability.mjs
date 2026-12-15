// Mixed-size PDF and a delayed PDF.js response. Exercise both room builds' real
// geometry, scheduler and gesture completion paths, without iPad hardware.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const source = readFileSync(new URL(dir + '/reader.js', import.meta.url), 'utf8');
  const i = source.indexOf('export class Reader {');
  const cls = source.slice(i+7, source.indexOf('\n}',i)+2);
  function fixture(width = 750) {
    const jobs = new Set();
    const env = { GAP:14, FIT_GUTTER:10, FIT_PX:24, upright:()=>({}),
      clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
      setTimeout(fn){ jobs.add(fn); return fn; }, clearTimeout(fn){ jobs.delete(fn); } };
    const Reader = Function(...Object.keys(env),'return '+cls)(...Object.values(env));
    let release;
    const wait = new Promise(resolve=>{release=()=>resolve({getViewport:()=>({width,height:800})});});
    const el = ()=>({style:{setProperty(){}},classList:{toggle(){}}});
    const pages = [0,1].map(n=>({n,el:el(),w:600,h:800,sized:!n,cScale:n?0:1}));
    const rd = Object.assign(Object.create(Reader.prototype),{
      N:2, root:el(), pagesEl:el(), o:{}, pages, doc:{getPage:()=>wait}, zoom:1,
      scroller:{clientWidth:620,scrollTop:214,scrollWidth:620,clientHeight:510},
      inView:()=>[0,0], keepRange:()=>[0,1], update(){}, loupeOff(){this.lp=false}
    });
    rd.layout();
    let layouts=0;
    rd.layout=()=>{ layouts++; Reader.prototype.layout.call(rd); };
    return {rd, p:pages[1], release, layouts:()=>layouts,
      flush(){ for (const fn of [...jobs]) { jobs.delete(fn); fn(); } }};
  }
  for (const kind of ['press','drag','two']) test(dir+' holds page geometry during '+kind,async()=>{
    const {rd,p,release,layouts,flush}=fixture();
    const task=rd.sizeAll();
    rd[kind]={}; rd.lp=kind==='press';
    release(); await task;
    assert.equal(rd.pages[0].cw,600);
    assert.equal(layouts(),0);
    assert.equal(rd.nextToRender(),null);
    if (kind==='press') { rd.endPress(); assert.equal(rd.lp,false); }
    if (kind==='two') rd.twoEnd({touches:[]});
    if (kind==='drag') { rd.drag=null; rd.resumeFit(); }
    flush();
    assert.equal(layouts(),1);
    assert.equal(p.w,750);
    rd.pages[0].cScale=rd.scale; // visible page painted first
    assert.equal(rd.nextToRender(),p);
    assert.equal((rd.scroller.scrollTop-rd.pages[0].top)/rd.pages[0].ch,0.25);
  });
  test(dir+' on-demand draw and background measurements merge with rotation after the next stroke',async()=>{
    const {rd,p,release,layouts,flush}=fixture();
    const task=rd.sizeAll(), draw=rd.draw(p);
    rd.drag={}; rd.scroller.clientWidth=550; rd.refreshFit();
    release(); await Promise.all([task,draw]);
    assert.equal(layouts(),0);
    assert.equal(rd.nextToRender(),null);
    rd.drag=null; rd.resumeFit(); rd.drag={}; flush();
    assert.equal(layouts(),0);
    rd.drag=null; rd.resumeFit(); flush();
    assert.equal(layouts(),1);
    assert.equal(rd.lastW,550);
    assert.equal(p.cw,530);
    rd.pages[0].cScale=rd.scale; // visible page painted first
    assert.equal(rd.nextToRender(),p);
  });
  test(dir+' hidden tab keeps delayed page sizes until visible and ignores a closed reader',async()=>{
    for (const closing of [false,true]) {
      const {rd,p,release,layouts,flush}=fixture();
      rd.press={}; release(); await rd.sizeAll();
      rd.scroller.clientWidth=0; rd.endPress(); flush();
      assert.equal(layouts(),0);
      assert.equal(rd.fitPending,true);
      rd.dead=closing; rd.scroller.clientWidth=620; rd.refreshFit();
      assert.equal(layouts(),closing ? 0 : 1);
      assert.equal(p.w,closing ? 600 : 750);
    }
  });
  test(dir+' changed sizes without a gesture apply immediately',async()=>{
    const {rd,p,release,layouts}=fixture();
    release(); await rd.ensureSize(p); await rd.sizeAll();
    assert.equal(layouts(),1); assert.equal(p.w,750);
    assert.equal(rd.pages[0].cw,480);
    assert.equal((rd.scroller.scrollTop-rd.pages[0].top)/rd.pages[0].ch,0.25);
  });
  test(dir+' same size is paintable immediately, including while marking',async()=>{
    const {rd,p,release,layouts}=fixture(600);
    rd.drag={}; release(); await rd.sizeAll();
    assert.equal(p.sized,true); assert.equal(layouts(),0);
    rd.pages[0].cScale=rd.scale; // visible page painted first
    assert.equal(rd.nextToRender(),p);
  });
  test(dir+' newly found footnote expands the crop after the loupe closes',()=>{
    const {rd,p,layouts,flush}=fixture();
    rd.fitText=true; rd.col={t:50,b:720,body:10,W:600,H:800,odd:{l:50,r:550},even:{l:50,r:550}};
    rd.A={textBounds:()=>({t:70,b:780})};
    rd.press={}; rd.lp=true;
    Object.assign(p,{items:{},tc:{},pdfPage:{}});
    rd.checkCut(p,{});
    assert.equal(layouts(),0);
    rd.endPress(); flush();
    assert.equal(layouts(),1);
    assert.equal(p.c1,Math.floor((800-786)*rd.scale));
  });
}
