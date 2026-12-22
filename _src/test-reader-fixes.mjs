import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const url=new URL(dir+'/reader.js',import.meta.url);
  const {Reader}=await import(url);
  const reader=(extra={})=>Object.assign(Object.create(Reader.prototype),{current:()=>({page:7,y:.4,o:200}),...extra});

  test(dir+' a chosen jump saves where the reading went on, a footnote glance keeps the place left',()=>{
    const r=reader({ret:{page:0,t:0,rp:0,rf:.3}});
    assert.deepEqual(r.place(),{page:7,y:.4,o:200});
    r.ret.foot=true;
    assert.deepEqual(r.place(),{page:0,y:.3,o:200});
    r.ret=null;
    assert.deepEqual(r.place(),{page:7,y:.4,o:200});
  });

  test(dir+' ctrl+wheel: a mouse notch is one 10 % step, a trackpad follows its deltas, a frame moves at most a quarter',t=>{
    let frame=null;
    const had=globalThis.requestAnimationFrame;globalThis.requestAnimationFrame=fn=>{frame=fn;return 1};t.after(()=>{globalThis.requestAnimationFrame=had});
    const zoom=(events)=>{
      const on={},zooms=[];
      const r=reader({scroller:{addEventListener:(n,fn)=>{on[n]=fn}},zoomBy:f=>zooms.push(f)});
      r.wireZoom();
      for(const e of events) on.wheel({ctrlKey:true,clientX:1,clientY:1,preventDefault(){},...e});
      frame();
      return zooms[0];
    };
    assert.equal(zoom([{deltaY:-100}]),1.1);
    assert.equal(zoom([{deltaY:-120}]),1.1);
    assert.equal(zoom([{deltaY:-3,deltaMode:1}]),1.1);
    assert.ok(Math.abs(zoom([{deltaY:100}])-1/1.1)<1e-9);
    assert.ok(Math.abs(zoom([{deltaY:-4}])-Math.exp(.04))<1e-9);
    assert.equal(zoom(Array(10).fill({deltaY:-100})),1.25);
    assert.equal(zoom(Array(10).fill({deltaY:100})),.8);
  });

  test(dir+' reading keys with nothing focused turn the pages, but never a field\'s keys or a hidden reader\'s',t=>{
    const s={clientHeight:800,scrollTop:1000,scrollHeight:9000,by:[],scrollBy(o){this.by.push(o.top)}};
    let vis='visible';
    const had=globalThis.getComputedStyle;globalThis.getComputedStyle=()=>({visibility:vis});t.after(()=>{globalThis.getComputedStyle=had});
    const r=reader({scroller:s,root:{}});
    assert.ok(r.navKey({key:'PageDown'}));assert.ok(r.navKey({key:' ',shiftKey:true}));
    assert.ok(r.navKey({key:'Home'}));assert.ok(!r.navKey({key:'a'}));
    assert.deepEqual(s.by,[700,-700,-1000]);
    vis='hidden';assert.ok(!r.navKey({key:'PageDown'}));
  });

  const upload=readFileSync(new URL(dir+'/app-upload.js',import.meta.url),'utf8');
  test(dir+' a file that is not a PDF or cannot be opened offers 닫기, not a 다시 that can only fail again',()=>{
    assert.match(upload,/msg: 'PDF 파일이 아닙니다', bad: true/);
    assert.match(upload,/'열 수 없는 PDF입니다', bad: true/);
    assert.match(upload,/u\.bad \? `<button[^`]*data-up-drop[^`]*>닫기<\/button>`/);
  });
  const memos=readFileSync(new URL(dir+'/app-memos.js',import.meta.url),'utf8');
  test(dir+' memo cards and 근거 citations name the printed page once the numbering is known',()=>{
    const src=memos.slice(memos.indexOf('function memoPage('),memos.indexOf('function memoSource('));
    const marks=readFileSync(new URL(dir+'/app-marks.js',import.meta.url),'utf8');
    const off=marks.slice(marks.indexOf('function printedOf('),marks.indexOf('function pageLabel('));
    const memoPage=Function('S','fileById',off+src+';return memoPage')({state:{files:{a:{o:200},b:{},c:{o:-3},d:{o:7}}}},id=>id==='d'?{po:300}:undefined);
    assert.equal(memoPage({note:{p:0,end:0},fileId:'d'}),'301쪽');   // (the owner's 인쇄 쪽수 first)
    assert.equal(memoPage({note:{p:0,end:0},fileId:'a'}),'201쪽');
    assert.equal(memoPage({note:{p:3,end:4},fileId:'a'}),'204–205쪽');
    assert.equal(memoPage({note:{p:3,end:3},fileId:'b'}),'PDF 4쪽');
    assert.equal(memoPage({note:{p:3,end:3},fileId:'b'},new Map([['b',10]])),'14쪽');
    assert.equal(memoPage({note:{p:0,end:0},fileId:'c'}),'PDF 1쪽');
    assert.doesNotMatch(memos,/memoPage\((m|note)\)/);
  });
}
