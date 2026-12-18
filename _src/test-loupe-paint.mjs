// A real reader's lens on a simulated Retina canvas. No iPad hardware.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const { Reader } = await import('./'+dir+'/reader.js');
  const { drawLoupeMarks } = await import('./'+dir+'/reader-loupe.js');
  function fixture(t){
    let frame=0, lost=false;
    const queue=new Map(), drawn=[], classes=new Set();
    const box=(left=0,top=0,width=600,height=800)=>({
      getBoundingClientRect:()=>({left,top,width,height,right:left+width,bottom:top+height})
    });
    const env={window:{devicePixelRatio:2},getComputedStyle:()=>({backgroundColor:'#eee',paddingTop:'0px'}),
      requestAnimationFrame:fn=>{queue.set(frame,fn);return frame++},cancelAnimationFrame:n=>queue.delete(n)};
    for (const [key,value] of Object.entries(env)) {
      const previous = Object.getOwnPropertyDescriptor(globalThis,key);
      Object.defineProperty(globalThis,key,{configurable:true,value});
      t.after(()=>previous ? Object.defineProperty(globalThis,key,previous) : delete globalThis[key]);
    }
    const ctx={isContextLost:()=>lost,setTransform(){},fillRect(){},save(){},beginPath(){},rect(){},clip(){},restore(){},
      drawImage(c,...args){if(c.fail)throw new DOMException('discarded','InvalidStateError');drawn.push({c,args})}};
    const page={el:box(),n:0,canvas:{...box(),width:600,height:800},
      detail:{scale:2,el:{...box(100,200,400,300),width:800,height:600}}};
    const el={style:{},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),toggle(){}}};
    const r=Object.assign(Object.create(Reader.prototype),{root:{...box(),clientWidth:600},pagesEl:box(),scale:2,
      N:1,pages:[page],pageAtY:()=>0,$:()=>null,lp:{el,cv:{},ctx,on:false},drag:{mode:'touchsel',pid:3},sel:{text:'헌법'}});
    function tick(){for(const [k,fn] of [...queue]){queue.delete(k);fn()}}
    return {r,queue,drawn,classes,page,tick,lose:v=>lost=v};
  }
  test(dir+' coalesces lens frames including frame zero and cancels on release',t=>{
    const {r,queue,tick,drawn}=fixture(t);
    r.loupeFollow(200,300);r.loupeFollow(220,300);
    assert.equal(queue.size,1);
    r.loupeOff();assert.equal(queue.size,0);
    r.loupeFollow(300,300);tick();assert.equal(drawn.length,1);
  });
  test(dir+' magnifies the visible sharp detail only while the entire lens fits',t=>{
    const {r,page,drawn,tick}=fixture(t);
    r.loupeFollow(300,300);tick();
    assert.equal(drawn[0].c,page.detail.el);
    const [x,y,w,h]=drawn[0].args;
    assert.equal(x+w/2,400);assert.equal(y+h/2,200);
    r.loupeFollow(120,300);tick();assert.equal(drawn[1].c,page.canvas);
    page.detail.scale=1;r.loupeFollow(300,300);tick();assert.equal(drawn[2].c,page.canvas);
  });
  test(dir+' a lost, detached or empty canvas never strands the lens or cancels selection',t=>{
    for(const kind of ['lost','detached','empty','missing']){
      const {r,classes,page,tick,lose}=fixture(t), drag=r.drag, sel=r.sel, c=page.canvas;
      page.detail=null;r.loupeFollow(300,300);tick();assert.ok(classes.has('on'));
      if(kind==='detached')c.fail=true;
      if(kind==='lost')lose(true);
      if(kind==='empty')c.height=0;
      if(kind==='missing')page.canvas=null;
      r.loupeFollow(320,300);tick();
      assert.ok(!classes.has('on'));assert.equal(r.drag,drag);assert.equal(r.sel,sel);
      c.fail=false;c.height=800;page.canvas=c;lose(false);
      r.loupeFollow(340,300);tick();assert.ok(classes.has('on'));
      r.loupeOff();assert.ok(!classes.has('on'));
    }
  });
  test(dir+' recovers the page underneath a recycled high-resolution crop in the same frame', t => {
    const {r, page, drawn, tick, classes} = fixture(t);
    page.detail.el.fail = true;
    r.loupeFollow(300,300);
    tick();
    assert.equal(drawn.length,1);
    assert.equal(drawn[0].c,page.canvas);
    assert.ok(classes.has('on'));
    assert.deepEqual(drawn[0].args.slice(0,4),drawn[0].args.slice(4));
  });

  test(dir+' a stale magnifier callback cannot erase the next pending frame', t => {
    const {r, queue, drawn, tick} = fixture(t);
    r.loupeFollow(300,300);
    const stale = queue.get(0);
    r.loupeOff();
    r.loupeFollow(250,300);
    stale();
    assert.equal(drawn.length,0);
    assert.equal(r.lp.raf,1);
    tick();
    assert.equal(drawn.length,1);
  });

  test(dir+' cancelled frame zero cannot start a second edge loop or scroll the next selection', t => {
    const {r, queue} = fixture(t);
    Object.assign(r.drag,{ moved:true, pointerType:'mouse', lastY:799 });
    r.scroller = { scrollTop:0, getBoundingClientRect:()=>({top:0,bottom:800}) };
    r.autoScroll();
    const old = queue.get(0);
    r.autoScroll();
    assert.equal(queue.size,1);
    r.stopDragFrames();
    assert.equal(queue.size,0);
    r.drag = {...r.drag, pid:50};
    r.autoScroll();
    old();
    assert.equal(r.asRaf,1);
    assert.equal(queue.size,1);
    assert.equal(r.scroller.scrollTop,0);
    r.stopDragFrames();
    assert.equal(queue.size,0);
  });

  test(dir+' one coat per color across bands, then underline and live selection', () => {
    const page = {left:0,top:0,width:1000,height:1000};
    const view = {left:200,top:360,right:350,bottom:440};
    const marks = [
      {kind:'hl',color:'yellow',rects:[[.2,.3,.2,.2],[.203,.405,.1,.02],[.2,.12,.1,.2]]},
      {kind:'hl',color:'yellow',rects:[[.25,.4,.2,.035]]},
      {kind:'hl',color:'pink',rects:[[.18,.38,.05,.02]]},
      {kind:'ul',color:'red',rects:[[.22,.36,.08,.03]]},
    ];
    let boxes = 0;
    const paints = [];
    const ctx = {beginPath(){boxes=0;},rect(){boxes++;},
      fill(){paints.push([this.fillStyle,this.globalAlpha,boxes]);},
      fillRect(){paints.push([this.fillStyle,this.globalAlpha,1]);}};
    drawLoupeMarks(ctx,page,view,marks,[[.26,.37,.18,.05]]);
    assert.deepEqual(paints,[['yellow',.45,3],['pink',.45,1],['red',1,1],['#2F6FEB',.26,1]]);
    paints.length=0;
    drawLoupeMarks(ctx,page,view,marks.slice(2),[]);
    assert.deepEqual(paints,[['pink',.45,1],['red',1,1]]);
  });

  test(dir+' repeated frames skip unrelated rows and keep page-relative hits after zoom', () => {
    let reads = 0, boxes = 0;
    const far = {get 0(){reads++;return .25;},1:.01,2:.05,3:.02};
    const list = [{kind:'hl',color:'yellow',rects:[...Array(2000).fill(far),[.25,.61,.1,.02]]}];
    const ctx = {beginPath(){},rect(){boxes++;},fill(){}};
    for (const size of [100,200,600]) {
      const page = {left:0,top:0,width:size,height:size};
      const view = {left:.2*size,right:.4*size,top:.6*size,bottom:.64*size};
      drawLoupeMarks(ctx,page,view,list,[]);
    }
    assert.equal(boxes,3);
    assert.equal(reads,0);
  });

  test(dir+' overlay errors restore the clip and remove stale pixels without clearing selection', t => {
    const {r,tick,classes} = fixture(t);
    const original = r.sel;
    r.loupeFollow(300,300);
    tick();
    let depth = 0;
    r.byPage = new Map([[0,[{kind:'hl',color:'yellow',rects:[[.4,.35,.3,.1]]}]]]);
    Object.assign(r.lp.ctx,{save(){depth++;}, restore(){depth--;}, fill(){throw Error('paint failed');}});
    r.loupeFollow(300,300);
    assert.throws(tick,/paint failed/);
    assert.equal(depth,0);
    assert.ok(!classes.has('on'));
    assert.equal(r.sel,original);
  });
}

for (const room of ['1502','0608']) {
  test(room+' serves the same magnifier as the tested source module',()=>{
    const read = p => readFileSync(new URL(p,import.meta.url),'utf8');
    const path = '../'+room+'/';
    const source = read('site/shelf/reader-loupe.js');
    assert.equal(read(path+'reader-loupe.js'),source);
    const html = read(path+'index.html');
    const spec = read(path+'reader-select.js').match(/from '(\.\/reader-loupe\.js)'/)[1];   // (the part of the reader that draws it)
    const map = JSON.parse(html.match(/type="importmap">([^<]+)<\/script>/)[1]);
    const hash = createHash('sha256').update(source).digest('hex').slice(0,10);
    assert.equal(map.imports[spec],'./reader-loupe.js?v='+hash);
    assert.ok(!html.includes('href="reader-loupe.js?v='+hash+'"'));   // (comes with the reader, once the PIN is typed)
    assert.equal(JSON.parse(read(path+'release.json')).files['reader-loupe.js?v='+hash],hash);   // (saved for offline use)
  });
}
