import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { appText } from './lib-app-source.mjs';
for(const dir of ['site/shelf','../1502','../0608']){
 const file=f=>readFileSync(new URL(dir+'/'+f+'.js',import.meta.url),'utf8');
 const src=file('kci').replace(/^import .*$/gm,'').replace(/^export /gm,'').replaceAll('import.meta.url',JSON.stringify(import.meta.url));
 const id='ART003172291',o='10679989',doi='10.17248/knulaw..88.202501.302';
 const reply=(token=o,art=id)=>'<OAI-PMH><GetRecord><record><header><identifier>oai:kci.go.kr:ARTI/'+token+'</identifier></header><metadata><articleInfo article-id="'+art+'"><abstract lang="original">연구</abstract><doi>http://dx.doi.org/'+doi+'</doi></articleInfo></metadata></record></GetRecord></OAI-PMH>';
 function setup(api={},fetch=async()=>({ok:true,json:async()=>[]})){
   const saved=new Map(),store={get:async(_,key)=>saved.get(key),put:async(_,key,v)=>saved.set(key,v)};
   const k=Function('api','store','fetch',src+';return {journalOf,record,artiIdOf,oaiRecord}')(api,store,fetch);
   return {k,saved};
 }
 test(dir+' saved PDF matches its KCI article after a lowercase rename without a title match',()=>{
   const {k}=setup();
   const app=appText(new URL(dir+'/app.js',import.meta.url));
   const helpers='const paperArt=x=>x.id;'+app.slice(app.indexOf('function savedKciId('),app.indexOf('function paperRow('));
   const f={id:'local',name:'수업용.pdf',orig:'kci_fi003172291 (1).pdf'};
   const m=Function('kci','liveFiles','stem','hasAuthor','papers',helpers+';return x=>matchingFile(shelfTitles(),x)')(k,()=>[f],n=>n.split('.')[0],()=>false,{norm:t=>t,mainTitle:t=>t});
   assert.equal(m({id,t:'온라인 플랫폼 사업자의 지배력 남용행위와 경쟁법적 대응'}),f);
   assert.equal(m({id:'ART003172292',t:'수업용'}),undefined);
   assert.equal(k.artiIdOf('kci_fi0031722910.pdf'),'');
 });
 test(dir+' OAI failure including earlier cached null is retried; valid DOI survives offline',async()=>{
   let calls=0;
   const {k,saved}=setup({kciOai:async()=>{if(!calls++) throw Error('offline');return reply()}});
   saved.set('kci-rec:'+o,{v:1,at:Date.now(),d:null});
   assert.equal(await k.oaiRecord(o),null);
   assert.equal((await k.oaiRecord(o))?.doi,doi);
   assert.equal((await k.oaiRecord(o))?.id,id);
   assert.equal(calls,2);
 });
 test(dir+' wrong OAI and catalogue records cannot become the selected PDF metadata',async()=>{
   let calls=0;
   const {k}=setup({kciOai:async()=>calls++?reply():reply('10679988','ART003172292'),
    publicDataText:async()=>'<resultCode>00</resultCode><item><ARTI_ID>ART003172292</ARTI_ID><ARTI_KOR_TITL>다른 글</ARTI_KOR_TITL></item>'});
   assert.equal(await k.oaiRecord(o),null);
   assert.equal((await k.oaiRecord(o))?.doi,doi);
   assert.equal(await k.record(id),null);
 });
 test(dir+' journal list recovers on the next lookup and keeps a successful result',async()=>{
   let n=0;
   const {k}=setup({},async()=>({ok:n++>0,json:async()=>[{k:'법학논고',s:'SER000000001'}]}));
   assert.equal(await k.journalOf('법학논고'),null);
   assert.equal((await k.journalOf('법학논고'))?.s,'SER000000001');
   await k.journalOf('법학논고');
   assert.equal(n,2);
 });
}
