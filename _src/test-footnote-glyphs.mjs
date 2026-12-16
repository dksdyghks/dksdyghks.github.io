// PDF.js can leave the digits full-width and split the bracket into its own run.
// Exercise the reader's actual tap gate, not just the layout parser.
import {test} from 'node:test';
import assert from 'node:assert/strict';

const rooms = await Promise.all(['site/shelf','../1502','../0608'].map(async dir=>{
  const A = await import(new URL(dir+'/analyze.js',import.meta.url));
  const {Reader} = await import(new URL(dir+'/reader.js',import.meta.url));
  return {dir,A,Reader};
}));
for(const {dir,A,Reader} of rooms) {
  function fixture(ref, no=12, repeat=false) {
    const item=(s,x,y,h,w)=>({s,x,y,h,w,f:'Test'});
    const items=Array.from({length:14},(_,n)=>item('법률유보와 기본권',50,140+22*n,14,126));
    ref.forEach((s,i)=>items.push(item(s,176+10*i,134,8,9)));
    if(repeat)items.push(item('12)',176,156,8,9));
    items.push(item(no+') 헌재 결정 참조.',50,605,10,160));
    const page={n:0,W:550,H:800,items}, p={n:0,items:page}, opened=[];
    const rd=Object.assign(Object.create(Reader.prototype),{
      A,stats:A.docStats([page]),scroller:{scrollTop:0,scrollLeft:0},scale:2,pages:[p],
      hideNote(){},noteShow(v){opened.push([v.no,v.text]);}
    });
    return {rd,opened,tap:(x=180,type='touch')=>rd.footTap(p,x/550,131/800,x,131,type)};
  }
  test(dir+' opens a raised number or a separately rendered bracket only for the same footnote',async t=>{
    const before=globalThis.document;
    globalThis.document={hidden:false};
    t.after(()=>{if(before===undefined) delete globalThis.document;else globalThis.document=before;});
    const queued=[];
    t.mock.method(globalThis,'setTimeout',fn=>queued.push(fn));
    for(const [ref,x] of [[['12)'],180],[['１２）'],180],[['[１２]'],180],[['¹²)'],180],
      [['¹²⁾'],180],[['12','）'],192],[['［','12','］'],177]]){
      const f=fixture(ref);
      assert.ok(f.tap(x),String(ref));
      await queued.shift()();
      assert.deepEqual(f.opened,[[12,'헌재 결정 참조.']]);
    }
    for(const f of [fixture(['²'],2),fixture(['１２）'],12,true),fixture(['１３）'])]){
      f.tap();
      await queued.shift()?.();
      assert.deepEqual(f.opened,[]);
    }
    const pan=fixture(['１２）']);
    pan.tap();pan.rd.scroller.scrollTop+=50;
    await queued.shift()();
    assert.deepEqual(pan.opened,[]);
    assert.equal(fixture(['）']).tap(),undefined);
    assert.equal(fixture(['１２）']).tap(180,'pen'),undefined);
  });
}
