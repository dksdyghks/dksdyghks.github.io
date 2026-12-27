import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import test from 'node:test';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const origin='https://0128.kr';
const menu=new Map([['papers','논문 검색'],['cases','판례 검색'],['law','법령 검색']]);
for(const room of ['1502']){
 const mf=room+'/manifest.webmanifest',html=read(room+'/index.html');
 const url=new URL(html.match(/<link rel="manifest" href="([^"]+)"/)[1],origin+'/'+room+'/');
 const data=JSON.parse(read(mf));
 // (the opening route is a few lines inside startLibrary, app.js; navNow and navHash are app-ui.js's)
 const js=read(room+'/app.js'), ui=read(room+'/app-ui.js');
 const code=js.slice(js.indexOf('const h = /^#(find|law|cases|papers)'),js.indexOf('else if (f && folderById'));
 const nav=ui.slice(ui.indexOf('const narrowedTo ='),ui.indexOf('const sameNav ='));
 const enter=Function('history','location','caseLike','render','const OPEN=false;const S={view:{kind:"home"},pq:"old",cq:"old",lq:"old"};const unhash=decodeURIComponent;'+nav+code+';return [S.view.kind,navHash(navNow())]');
 const stateOf=Function('history','location','caseLike','render','const OPEN=false;const S={view:{kind:"home"}};const unhash=decodeURIComponent;'+code+';return [S.pq,S.pk,S.pj,S.ks,S.nar]');
 const stateInOpen=Function('history','location','caseLike','render','const OPEN=true;const S={view:{kind:"home"}};const unhash=decodeURIComponent;'+code+';return [S.pq,S.pk,S.pj,S.ks,S.nar]');
 test(room+' shortcuts stay in their room and route to a fresh subject search',()=>{
   const path=origin+'/'+room+'/';
   assert.equal(url.href,path+'manifest.webmanifest');
   for(const k of ['scope','start_url','id'])assert.equal(new URL(data[k],url).href,path);
   assert.deepEqual(data.shortcuts.map(x=>x.name),[...menu.values()]);
   for(const shortcut of data.shortcuts){
     const link=new URL(shortcut.url,url);
     const kind=link.hash.slice(1);
     assert.equal(link.href,path+'#'+kind);
     assert.equal(menu.get(kind),shortcut.name);
     let renders=0;
     assert.deepEqual(enter({state:null},link,q=>{assert.equal(q,'');return false},()=>renders++),[kind,'#'+kind]);
     assert.equal(renders,1);
   }
   // read again, the same question keeps its order, kind and journal; another question's are not taken over
   const again=(nav,hash)=>stateOf({state:{nav}},{hash},()=>false,()=>{});
   const nav={kind:'papers',pq:'비례원칙',pk:'THESIS',pj:'공법연구',ks:'cited',nar:{q:'비례원칙',years:'5',open:true}};
   assert.deepEqual(again(nav,'#papers=비례원칙'),['비례원칙','THESIS','공법연구','cited',nav.nar]);
   assert.deepEqual(again(nav,'#papers=손실보상'),['손실보상',undefined,undefined,undefined,undefined]);
   // (0128.kr/search — OPEN: no personal 책장, so a '내 책장에 있는 것만' filter kept in the history of the address is not brought back)
   const openAgain=(n,hash)=>stateInOpen({state:{nav:n}},{hash},()=>false,()=>{}), mine={q:'비례원칙',years:'5',open:true,mine:true};
   assert.deepEqual(openAgain({...nav,nar:mine},'#papers=비례원칙'),['비례원칙','THESIS','공법연구','cited',{...mine,mine:false}]);
   // an installed app takes a new icon only when its address changes
   for(const icon of data.icons){const [,name,v]=/^([\w-]+\.png)\?v=(\w+)$/.exec(icon.src);
     assert.equal(v,createHash('sha256').update(readFileSync(new URL('../'+room+'/'+name,import.meta.url))).digest('hex').slice(0,10),name);}
   assert.deepEqual(data.shortcuts,JSON.parse(read('_src/site/shelf/manifest.webmanifest')).shortcuts);
 });
}
