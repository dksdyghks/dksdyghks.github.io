// A real reader's lens on a simulated Retina canvas. No iPad hardware.
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const js = readFileSync(new URL(dir + '/reader.js', import.meta.url),'utf8');
  const start = js.indexOf('export class Reader {');
  const code = js.slice(start+7,js.indexOf('\n}',start)+2);
  function fixture(){
    let frame=0, lost=false;
    const queue=new Map(), drawn=[], classes=new Set();
    const box=(left=0,top=0,width=600,height=800)=>({
      getBoundingClientRect:()=>({left,top,width,height,right:left+width,bottom:top+height})
    });
    const env={window:{devicePixelRatio:2},getComputedStyle:()=>({backgroundColor:'#eee',paddingTop:'0px'}),
      clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),
      requestAnimationFrame:fn=>{queue.set(frame,fn);return frame++},cancelAnimationFrame:n=>queue.delete(n)};
    const Reader=Function(...Object.keys(env),'return '+code)(...Object.values(env));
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
  test(dir+' coalesces lens frames including frame zero and cancels on release',()=>{
    const {r,queue,tick,drawn}=fixture();
    r.loupeFollow(200,300);r.loupeFollow(220,300);
    assert.equal(queue.size,1);
    r.loupeOff();assert.equal(queue.size,0);
    r.loupeFollow(300,300);tick();assert.equal(drawn.length,1);
  });
  test(dir+' magnifies the visible sharp detail only while the entire lens fits',()=>{
    const {r,page,drawn,tick}=fixture();
    r.loupeFollow(300,300);tick();
    assert.equal(drawn[0].c,page.detail.el);
    const [x,y,w,h]=drawn[0].args;
    assert.equal(x+w/2,400);assert.equal(y+h/2,200);
    r.loupeFollow(120,300);tick();assert.equal(drawn[1].c,page.canvas);
    page.detail.scale=1;r.loupeFollow(300,300);tick();assert.equal(drawn[2].c,page.canvas);
  });
  test(dir+' a lost, detached or empty canvas never strands the lens or cancels selection',()=>{
    for(const kind of ['lost','detached','empty','missing']){
      const {r,classes,page,tick,lose}=fixture(), drag=r.drag, sel=r.sel, c=page.canvas;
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
}
