import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicCard} from './site/shelf-server/public-card.mjs';
const id='abcde12345', post={id,title:'공법 & "검토"',excerpt:'자료 <script>bad()</script>',private:false};
const get=(entry,record,method='GET')=>publicCard(method,id,entry,record);
test('safe per-post metadata is present without running JavaScript, with the business card fallback',async()=>{
 const r=await get(post,post),t=await r.text();
 assert.equal(r.status,200); assert.equal(r.headers.get('cache-control'),'no-store');
 assert.match(t,/og:title.*공법 &amp; &quot;검토&quot;/);assert.match(t,/share-card-ko.jpg/);
 assert.match(t,/0128.kr\/log\/\?p=abcde12345/);assert.doesNotMatch(t,/<script>/i);
 const other={...post,cover:'a'.repeat(24)+'.jpg'};
 assert.ok((await (await get(other,other)).text()).includes(other.cover));
 assert.equal(await (await get(post,post,'HEAD')).text(),'');
});
test('private, missing, mismatched and removed objects cannot generate a card',async()=>{
 const hidden={...post,private:true};
 for(const [index,data] of [[null,post],[post,null],[hidden,post],[post,hidden],[post,{...post,id:'abcdefghij'}],[{...post,title:'older'},post]]) {
   const r=await get(index,data,'GET');
   assert.equal(r.status,404);assert.doesNotMatch(await r.text(),/공법/);
 }
});
