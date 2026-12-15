import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  function scene(t,reduce=false){
    t.mock.timers.enable({apis:['setTimeout']});
    const saved=globalThis.matchMedia;
    globalThis.matchMedia=()=>({matches:reduce});
    t.after(()=>{if(saved) globalThis.matchMedia=saved;else delete globalThis.matchMedia});
    return ()=>{
      const allMarks=['a','b','c'].map((id,i)=>({id,p:0,kind:'hl',color:'#FF0',rects:[[.1,.1+i*.1,.4,.03]]}));
      const boxes=allMarks.flatMap(m=>Array.from({length:5},()=>({
        dataset:{id:m.id},style:{boxShadow:''},classList:{add(){this.on=true},remove(){this.on=false}}
      })));
      const el={querySelectorAll(s){return boxes.filter(x=>s==='.mk[data-id]'||s.includes('"'+x.dataset.id+'"'))}};
      const rd=Object.assign(Object.create(Reader.prototype),{root:el,pages:[{el}],allMarks,undoStack:[],paintUndo(){},o:{}});
      const active=()=>boxes.filter(x=>x.classList.on||x.style.boxShadow).map(x=>x.dataset.id).join('');
      return {rd,active,boxes};
    };
  }
  test(dir+' rapid jumps keep only the latest destination per reader',t=>{
    const make=scene(t),left=make(),right=make(),tick=n=>t.mock.timers.tick(n);
    left.rd.flash('a');right.rd.flash('a');tick(200);
    left.rd.flash('b');tick(200);left.rd.flash('c');tick(360);
    assert.equal(left.active(),'ccccc');assert.equal(right.active(),'aaaaa');
    left.rd.flash('b');assert.equal(left.active(),'');tick(350);
    assert.equal(left.active(),'bbbbb');tick(1300);
    assert.equal(left.active()+right.active(),'');
    left.rd.flash('a');left.rd.clearFlash();tick(500);assert.equal(left.active(),'');
  });
  test(dir+' reduced motion has an immediate, temporary static cue',t=>{
    const {rd,active,boxes}=scene(t,true)();
    rd.flash('b');assert.equal(active(),'b');assert.ok(boxes[5].style.boxShadow);
    rd.flash('c');assert.equal(active(),'c');t.mock.timers.tick(2000);assert.equal(active(),'');
  });
  test(dir+' mixed duplicate and new strokes announce after repaint',t=>{
    const {rd,active}=scene(t,true)();
    rd.changed=()=>assert.equal(active(),'');
    rd.addMarks([{...rd.allMarks[0],id:'copy'},{...rd.allMarks[0],id:'new',rects:[[.1,.8,.4,.03]]}]);
    assert.equal(active(),'a');assert.equal(rd.allMarks.length,4);
    rd.clearFlash();assert.equal(active(),'');
  });
  test(dir+' a single action reporting two duplicate marks retains both destinations',t=>{
    const {rd,active}=scene(t)();
    rd.addMarks(rd.allMarks.slice(0,2).map(m=>({...m,id:m.id+'2'})));
    t.mock.timers.tick(350);assert.equal(active(),'aaaaabbbbb');assert.equal(rd.allMarks.length,3);
    t.mock.timers.tick(1300);assert.equal(active(),'');
  });
}
