// Synthetic pointer events; run the real Reader methods without browser or private data.
import fs from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const method=(src,name,next)=>src.slice(src.indexOf('  '+name+'() {'),src.indexOf('  '+next+'(',src.indexOf('  '+name+'() {')));
function target() {
  const handlers=new Map(),cls=new Set();
  return {handlers,style:{setProperty(){},removeProperty(){}},classList:{add:x=>cls.add(x),remove:x=>cls.delete(x),contains:x=>cls.has(x),toggle:(x,v)=>{v?cls.add(x):cls.delete(x);}},isConnected:true,dataset:{},scrollLeft:0,
   addEventListener(k,f){(handlers.get(k)||handlers.set(k,[]).get(k)).push(f)},
   emit(k,data){for(const f of handlers.get(k)||[])f({type:k,target:this,preventDefault(){},...data});},
   getBoundingClientRect(){return {left:0,right:100,top:0,bottom:30}}, querySelectorAll(){return []}};
}
for(const room of ['site/shelf','../1502','../0608']) {
  const src=fs.readFileSync(new URL(room+'/reader.js',import.meta.url),'utf8');
  test(room+': color mark navigation remains available after capture is lost',()=>{
    const box=target(),el=target(),calls=[];
    Object.assign(el,{dataset:{c:'#ffec91'},clientHeight:30,firstElementChild:{offsetHeight:10},closest:s=>s==='.cj-dot'?el:null,setPointerCapture(){},hasPointerCapture(){return false}});
    const Reader=Function('return class Reader {'+method(src,'cjWire','cjMore')+'}')();
    const r=Object.assign(new Reader,{$:()=>box,cjGo:(...a)=>calls.push(a)});
    r.cjWire();
    const emit=(type,id,x,y)=>box.emit(type,{target:el,pointerType:'touch',isPrimary:true,pointerId:id,clientX:x,clientY:y,button:0});
    emit('pointerdown',1,0,0); emit('pointermove',1,0,20);
    assert.ok(el.classList.contains('pull'));
    emit('lostpointercapture',1,0,20);
    assert.ok(!el.classList.contains('pull'),'capture loss cleans up immediately');
    emit('pointerdown',2,0,0);emit('pointerup',2,0,0);
    assert.deepEqual(calls,[['#ffec91',1]],'next genuine tap works; interrupted pull must not navigate');
    assert.ok(!el.classList.contains('pull'));
    emit('pointerdown',3,0,0); emit('pointermove',3,0,20);
    r.cancelColorDrag(); // app hide or row rebuilding
    emit('pointerup',3,0,20);
    assert.equal(calls.length,1);
    emit('pointerdown',4,0,0); emit('pointerup',4,0,0);
    assert.equal(calls.length,2);
  });
  test(room+': tab reorder becomes available after capture is lost',()=>{
    const box=target(),strip=target(),a=target(),b=target(),calls=[];
    for(const [n,el] of [a,b].entries())Object.assign(el,{dataset:{doc:'ab'[n]},offsetLeft:n*100,offsetWidth:90,closest:s=>s==='.rd-tabs button[data-doc]'?el:null,setPointerCapture(){},hasPointerCapture(){return false}});
    strip.querySelectorAll=()=>[a,b];box.querySelector=()=>strip;
    const Reader=Function('setTimeout','clearTimeout','navigator','getComputedStyle','clamp','matchMedia','return class Reader {'+method(src,'wireTabDrag','moveTabs')+'}')((f,m)=>f(),()=>{},{},()=>({columnGap:4}),(v,l,h)=>Math.min(h,Math.max(l,v)),()=>({matches:true}));
    const r=Object.assign(new Reader,{$:()=>box,tabs:[{id:'a'},{id:'b'}],moveTabs:ids=>calls.push(ids)});
    r.wireTabDrag();
    const emit=(type,id,x,el)=>box.emit(type,{target:el,pointerType:'mouse',isPrimary:true,pointerId:id,clientX:x,clientY:0,button:0});
    emit('pointerdown',1,0,a);emit('pointermove',1,15,a);
    assert.ok(a.classList.contains('lift'));
    emit('lostpointercapture',1,15,a);
    const cleaned=!a.classList.contains('lift');
    assert.ok(cleaned,'capture loss cleans up immediately');
    emit('pointerdown',2,0,a);emit('pointermove',2,190,a);emit('pointerup',2,190,a);
    assert.deepEqual(calls,[['b','a']],'next genuine drag works, interrupted drag must not move tab');
    assert.ok(cleaned);
    emit('pointerdown',3,0,a);emit('pointermove',3,15,a);
    r.cancelTabDrag(); // app hide or tab rebuild
    emit('pointerup',3,190,a);
    assert.equal(calls.length,1);
    assert.ok(!a.classList.contains('lift'));
  });
}

for (const dir of ['site/shelf','../1502','../0608']) {
  const src=fs.readFileSync(new URL(dir+'/reader.js',import.meta.url),'utf8');
  const body=src.slice(src.indexOf('export class Reader {')+'export '.length,src.indexOf('\n}',src.indexOf('export class Reader {'))+2);
  function snapshotFixture(N) {
    let visible=0, id=0, deferred=[];
    const urls=new Set(), created={n:0}, revoked={n:0};
    const URL={createObjectURL(){const u='blob:'+ ++id;urls.add(u);created.n++;return u},revokeObjectURL(u){assert.ok(urls.delete(u));revoked.n++}};
    const document={createElement(){return {width:0,height:0,getContext(){return {drawImage(){}}},toBlob(cb){deferred.push(()=>cb({size:32768}))}}}};
    const constants=src.slice(src.indexOf('const SNAP_W ='),src.indexOf('const FIT_GUTTER ='));
    const Reader=Function('document','URL',constants+'\nreturn '+body)(document,URL);
    const pages=Array.from({length:N},(_,n)=>({n,el:{style:{}},snap:null}));
    const r=Object.create(Reader.prototype);
    Object.assign(r,{N,pages,scale:1,retFit(){},inView(){return [visible,visible]},current(){return {page:visible}},keepRange(){return [visible,visible]},held(){return new Set()},pump(){},updateInd(){}});
    const visit=(n)=>{visible=n;r.update();};
    const make=(n,box=null)=>r.snapshot(pages[n],{width:1000,height:1400},box);
    const flush=()=>{for(const f of deferred.splice(0))f()};
    return {r,pages,urls,created,revoked,visit,make,flush};
  }
  test(dir+' long traversal retains only nearby thumbnails and the end-cover source',()=>{
    const f=snapshotFixture(360);
    let peak=0;
    for(let n=0;n<360;n++){
      f.visit(n); f.make(n,n===1?{x0:0,y0:0,x1:.5,y1:.5}:null);f.flush();peak=Math.max(peak,f.urls.size);
    }
    assert.ok(peak<=26,'sequential reading peak '+peak);
    assert.equal(f.urls.size,26);assert.equal(f.created.n,360);assert.equal(f.revoked.n,334);
    assert.ok(f.pages[0].snap);assert.equal(f.pages[1].snap,null);
    assert.equal(f.pages[1].el.style.backgroundSize,'');assert.equal(f.pages[1].el.style.backgroundPosition,'');
    f.visit(2);f.make(2);f.flush();assert.ok(f.pages[2].snap);
    assert.ok(!f.pages[359].snap);assert.equal(f.urls.size,2);
  });
  test(dir+' stale JPEG callbacks after a jump cannot refill the discarded cache',()=>{
    const f=snapshotFixture(360);
    f.visit(30);f.make(30);f.make(0);
    f.visit(300);f.make(300);f.flush();
    assert.equal(f.urls.size,2);assert.ok(f.pages[0].snap); assert.ok(f.pages[300].snap);assert.equal(f.pages[30].snap,null);
  });
  test(dir+' nearby prefetch and short-paper thumbnails remain available',()=>{
    const f=snapshotFixture(360); f.visit(180);
    for(let n=156;n<=204;n++)f.make(n);
    f.make(0); f.flush();assert.equal(f.urls.size,50);
    f.visit(181);assert.equal(f.urls.size,49);assert.ok(f.pages[157].snap);
    const short=snapshotFixture(80);
    for(let n=0;n<80;n++){short.visit(n);short.make(n);short.flush();}
    assert.equal(short.urls.size,80);assert.equal(short.revoked.n,0);
  });
  test(dir+' late Korean IME composition on the hidden find field is resumed on reopening',()=>{
    const handlers={}, field={value:'헌법',addEventListener:(type,fn)=>handlers[type]=fn};
    const chunk=src.slice(src.indexOf('    const queueFind = (e) => {'),src.indexOf("    this.$('.rd-tools').onclick"));
    const reader={resetFind(){this.findPaused=false},$(){return {hidden:true}}};
    let timers=0;
    Function('fin','setTimeout',chunk).call(reader,field,()=>{timers++});
    handlers.compositionend({isComposing:false});
    assert.equal(reader.findPaused,true);assert.equal(timers,0);
  });
  // Actual pageTexts and setPanel: suspend the first PDF page, open contents, then release it.
  test(dir+' opening contents cancels pending body search but retains a completed query',async()=>{
    let finish,reads=0;
    const pending=new Promise(resolve=>finish=resolve);
    const pageItems=async (_,i)=>{reads++;if(!i)await pending;return {page:{text:'sample'+i},textContent:{}}};
    const Reader=Function('pageItems','return '+body)(pageItems);
    const r=Object.create(Reader.prototype), input={value:'평등'};
    const search={hidden:false,querySelector:()=>input},fld={hidden:true,textContent:''},panel={hidden:true};
    Object.assign(r,{N:360,pages:Array.from({length:360},()=>({})),A:{pageText:p=>p.text},findQ:'평등',findRequest:{},root:{classList:{toggle(){}},querySelectorAll:()=>[]},$:(sel)=>sel==='.rd-find'?search:sel==='.rd-panel'?panel:fld,scrimFit(){},showTab(){},findN(){}});
    const scan=r.pageTexts(r.findRequest);
    r.setPanel(true);finish();await scan;
    assert.equal(reads,1);assert.equal(r.findRequest,null);assert.equal(r.findPaused,true);assert.equal(input.value,'평등');
    assert.ok(search.hidden);assert.ok(!panel.hidden);
    r.find= q=>{assert.equal(q,'평등');reads++};
    input.focus=()=>{};input.select=()=>{};
    r.action('search');assert.equal(reads,2);assert.equal(r.findPaused,false);
    r.findQ='평등';r.hits=[{page:20}];r.setPanel(true);
    assert.deepEqual(r.hits,[{page:20}]);assert.equal(r.findQ,'평등');
  });
}
