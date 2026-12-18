import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';

const read = file=>readFileSync(new URL(file,import.meta.url),'utf8');
function setup(dir,room='1502') {
  const src=appText(new URL(dir+'/app.js',import.meta.url));
  const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
  const code=part('const favList =','// a bookmarked paper opens')+
      part('const kciIssue =','function kciRow(')+part('const societySites =','function societyButton(')+
      part('function savedKciId(','function paperRow(');
  const FAV_SHOW=5, FV={all:false,map:{}}, files=[];
  const sec={contains:()=>false,closest:()=>null,querySelectorAll:()=>[],_h:'',hidden:false};
  const document={querySelector:()=>sec,querySelectorAll:()=>[]};
  const ctx={ROOM:room,LOCAL_KCI:room==='1502',FV,FAV_SHOW,document,esc:s=>s,safeHref:s=>s,favBtn:()=>'',liveFiles:()=>files,
    kci:{artiIdOf:x=>x?.match(/ART\d{9}/)?.[0]},papers:{norm:s=>s,mainTitle:s=>s},stem:s=>s.split('.')[0],hasAuthor:()=>false,
    fetch:()=>assert.fail('no network request for bookmarks')};
  const tools=Function(...Object.keys(ctx),code.replaceAll('import.meta.url',"'https://example.invalid/'")+
    ';return {favSec,paint:favHomePaint,load:catalogue=>{publicLinks=catalogue;refreshShortcuts()}}')(...Object.values(ctx));
  function add(i,extra={}) {
    const k='x'+i;
    FV.map[k]={at:100-i,on:true,x:{kci:'ART'+(123456780+i),t:'논문'+i,a:[],kind:'ARTICLE',...extra}};
    return FV.map[k].x;
  }
  const tap=selector=>sec.onclick({target:{closest:s=>s===selector?{}:null}});
  const ids=()=>[...sec.innerHTML.matchAll(/data-fk="(x\d+)"/g)].map(m=>m[1]);
  return {add,sec,FV,files,ids,toggle:()=>tap('.ki-check'),more:()=>tap('.pp-favall'),show:()=>tools.favSec(sec),...tools};
}
for(const dir of ['site/shelf','../1502']){
  test(dir+' full-text filter reaches beyond five without changing saved order or unfiltered expansion',async()=>{
    const f=setup(dir);
    for(let i=0;i<12;i++)f.add(i,{open:i>=5});
    const snapshot=JSON.stringify(f.FV);
    f.show();assert.deepEqual(f.ids(),['x0','x1','x2','x3','x4']);
    await f.toggle();
    assert.deepEqual(f.ids(),['x5','x6','x7','x8','x9']);
    assert.match(f.sec.innerHTML,/모두 보기 · 7편/);
    await f.more();assert.equal(f.ids().length,7);assert.equal(f.FV.all,false);
    f.FV.map.x6.on=false;f.paint();assert.equal(f.ids().length,6);
    f.FV.map.x6.on=true;f.paint();assert.equal(f.ids().length,7);
    await f.toggle();assert.deepEqual(f.ids(),['x0','x1','x2','x3','x4']);
    assert.equal(JSON.stringify(f.FV),snapshot);
  });
  test(dir+' late full text and local files appear without counting search, preview, or unidentified attachment',async()=>{
    const f=setup(dir), paper={journal:'헌법학연구',publisher:'한국헌법학회'};
    for(let i=0;i<5;i++)f.add(i,paper);
    const a=f.add(5,paper),b=f.add(6,paper),c=f.add(7,paper),d=f.add(8),e=f.add(9);
    f.add(10,{kci:'',t:'제목 일치'});
    f.show();await f.toggle();assert.deepEqual(f.ids(),[]);
    assert.match(f.sec.innerHTML,/aria-pressed="true"/);
    const rec=format=>['k-cla','INS000000900','SJ0000001781','SER000000003','2',format];
    f.load({jams:{[a.kci]:rec('pdf'),[b.kci]:rec('hwp'),[c.kci]:rec('')},
      kciPreview:{[d.kci]:'2026-12-14'},kci:{[d.kci]:'2026-12-13',[e.kci]:'2026-12-14'}});
    assert.deepEqual(f.ids(),['x5','x6','x9']);
    f.files.push({name:'제목 일치.pdf',id:'local'});f.paint();
    assert.deepEqual(f.ids(),['x5','x6','x9','x10']);assert.match(f.sec.innerHTML,/data-open="local"/);
    f.files.push({name:'제목 일치.pdf',id:'other'});f.paint();
    assert.deepEqual(f.ids(),['x5','x6','x9']);
  });
}
test('shared template keeps the personal control out of 0608',()=>{
  const f=setup('site/shelf','0608');f.add(0);f.show();
  assert.doesNotMatch(f.sec.innerHTML,/ki-check|원문 모아보기/);
});
