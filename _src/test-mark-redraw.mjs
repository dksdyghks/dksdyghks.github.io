import {test} from 'node:test';
import assert from 'node:assert/strict';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  const mark=(p,id)=>({p,id,t:1,kind:'hl',color:'#FFE461',rects:[[.1,.15,.3,.02]],text:id});
  test(dir+' redraws only edited layers, including empty ones after undo and page moves',async()=>{
    const touched=[];
    const rd=Object.assign(Object.create(Reader.prototype),{
      pages:Array.from({length:1200},(_,n)=>({n,layer:{},el:{querySelector(){
        touched.push(n);return rd.pages[n].layer;
      }}})),allMarks:[mark(3,'a'),mark(17,'b')],o:{confirm:async()=>true},undoStack:[],walking:false,
      $:s=>s==='.rd-panel'?{hidden:true}:null,current:()=>({page:17}),
      drawMarks(p,ms){p.layer.ids=ms.map(m=>m.id)}
    });
    rd.allMarks.push(mark(undefined,'missing-page'));
    rd.drawAllMarks();touched.length=0;
    await rd.deleteMark('missing-page');
    assert.deepEqual(touched,[]);
    rd.addMarks([mark(43,'c'),mark(44,'d')]);
    assert.deepEqual(touched.sort((a,b)=>a-b),[43,44]);
    touched.length=0;rd.undo();
    assert.deepEqual(rd.pages[43].layer.ids,[]);assert.deepEqual(rd.pages[44].layer.ids,[]);
    rd.setMark('b',{p:55});
    assert.deepEqual(rd.pages[17].layer.ids,[]);assert.deepEqual(rd.pages[55].layer.ids,['b']);
    rd.undo();await rd.erase('page');
    assert.deepEqual(rd.pages[17].layer.ids,[]);rd.undo();
    assert.deepEqual(rd.pages[17].layer.ids,['b']);
    await rd.deleteMark('b');assert.deepEqual(rd.pages[17].layer.ids,[]);
    assert.ok(!touched.includes(3));
    rd.pages[3].layer={};rd.setRemoteMarks([mark(3,'a'),mark(25,'z')]);
    assert.deepEqual(rd.pages[3].layer.ids,['a']);assert.deepEqual(rd.pages[25].layer.ids,['z']);
    await rd.erase('all');assert.deepEqual(rd.pages[3].layer.ids,[]);
    assert.deepEqual(rd.pages[25].layer.ids,[]);assert.equal(rd.byPage.size,0);
  });
}
