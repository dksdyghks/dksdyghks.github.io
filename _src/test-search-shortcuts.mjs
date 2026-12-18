import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import { appText } from './lib-app-source.mjs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const origin='https://0128.kr';
const menu=new Map([['papers','논문 찾기'],['cases','판례 찾기'],['law','법령 찾기']]);
for(const room of ['1502','0608']){
 const mf=room+'/manifest.webmanifest',html=read(room+'/index.html');
 const url=new URL(html.match(/<link rel="manifest" href="([^"]+)"/)[1],origin+'/'+room+'/');
 const data=JSON.parse(read(mf));
 const js=appText(new URL('../'+room+'/app.js',import.meta.url));
 const code=js.slice(js.indexOf('const h = /^#(law|cases|papers)'),js.indexOf('else if (f && folderById'));
 const nav=js.slice(js.indexOf('const navNow ='),js.indexOf('const sameNav ='));
 const enter=Function('location','caseLike','render','const S={view:{kind:"home"},pq:"old",cq:"old",lq:"old"};const unhash=decodeURIComponent;'+nav+code+';return [S.view.kind,navHash(navNow())]');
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
     assert.deepEqual(enter(link,q=>{assert.equal(q,'');return false},()=>renders++),[kind,'#'+kind]);
     assert.equal(renders,1);
   }
   assert.deepEqual(data.shortcuts,JSON.parse(read('_src/site/shelf/manifest.webmanifest')).shortcuts);
 });
}
