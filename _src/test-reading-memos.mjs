import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

for (const dir of ['site/shelf','../1502','../0608']) {
  const {Reader}=await import(new URL(dir+'/reader.js',import.meta.url));
  const proto=Reader.prototype;
  const read=name=>readFileSync(new URL(dir+'/'+name,import.meta.url));
  test(dir+' keeps personal notes separate by research room and document',()=>{
    const previous=globalThis.SHELF_CONFIG;
    try{
      globalThis.SHELF_CONFIG={room:'1502'};
      const rd=Object.assign(Object.create(proto),{o:{id:'abc'}});
      const first=rd.memoKey();
      rd.o.id='abcd'; assert.notEqual(rd.memoKey(),first);
      rd.o.id='abc'; globalThis.SHELF_CONFIG.room='0608'; assert.notEqual(rd.memoKey(),first);
      rd.o.comparison=true; assert.equal(rd.memoKey(),null);
    }finally{globalThis.SHELF_CONFIG=previous;}
  });
  test(dir+' records a visible page location or selected text without changing PDF marks',()=>{
    const rd=Object.assign(Object.create(proto),{
      current:()=>({page:3,y:.42}),marksFromRange:()=>[{p:3,rects:[[.1,.4,.5,.03]]},{p:4,rects:[[.05,.1,.4,.03]]}],
      rangeCopy:()=> ' One selected passage ',o:{},allMarks:[]
    });
    assert.deepEqual(rd.memoAnchor(),{p:3,end:3,y:.42,quote:''});
    assert.deepEqual(rd.memoAnchor({}),{p:3,end:4,y:.4,rect:[.1,.4,.5,.03],quote:'One selected passage'});
    assert.deepEqual(rd.allMarks,[]);
    rd.rangeCopy=()=> 'x'.repeat(6001);assert.equal(rd.memoAnchor({}),null);
  });
  test(dir+' copied research notes distinguish author commentary, source text and pagination',()=>{
    const rd=Object.assign(Object.create(proto),{o:{title:'Paper',sourceLine:()=> 'Author · Journal'},labels:{offset:100,confident:true}});
    const m={category:'비판·반론',body:'My argument',quote:'Source passage',p:1,end:2};
    assert.equal(rd.memoText(m),'[비판·반론]\n내 메모: My argument\n원문: Source passage\n출처: Paper · Author · Journal · 102–103쪽');
    rd.labels.confident=false;
    assert.match(rd.memoText(m),/PDF 2–3쪽/);
    assert.doesNotMatch(rd.memoText({...m,quote:''}),/원문:/);
  });
  if(dir!=='site/shelf')test(dir+' new reader, note storage and stylesheet use fresh shell versions',()=>{
    const html=read('index.html').toString(), raw=html.match(/type="importmap">([^<]+)<\/script>/)[1];
    const digest=s=>createHash('sha256').update(s).digest('hex').slice(0,10);
    const app=html.match(/data-v="([^"]+)"/)[1], entry=html.match(/data-entry-v="([^"]+)"/)[1];
    const reader=digest(read('reader.js')), imports=JSON.parse(raw).imports;
    assert.equal(imports['./reader.js?v='+entry],'./reader.js?v='+reader);
    assert.equal(imports['./store.js?v='+entry],'./store.js?v='+digest(read('store.js')));
    assert.ok(html.includes('app.css?v='+app));
    assert.ok(html.includes('&modules='+digest(app+raw)));
    assert.match(read('reader.js').toString(),/changeReadingMemo/);
  });
}
