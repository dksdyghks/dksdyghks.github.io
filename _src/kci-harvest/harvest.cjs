// per-journal KCI artiInfo harvest through the live 1502 server: odjour/<sere>.json = {total, at:{offset:[rows]}}
const L=require('./lib.cjs');const fs=require('fs');
const S=(process.env.OUT||'./odjour').replace(/\/?$/,'/');
let list=JSON.parse(fs.readFileSync(process.env.QUEUE||S+'_queue.json'));if(process.env.REV)list=list.reverse();
const F=['ARTI_ID','VOL_ISSE_ID','SERE_ID','ARTI_KOR_TITL','ARTI_FOLA_TITL','ARTI_ENG_TITL','FIRS_PG','FINI_PG','KOR_KEYW','ORTE_YN','KCI_THEMEID_TMPL','STUD_FIEL_CD','DOI','ARTI_DIV_CD','INSI_ID'];
const sleep=(ms)=>new Promise(z=>setTimeout(z,ms));
(async()=>{let s=await L.open(1536,730);
const ask=async(sere,off,cnt)=>{try{return await s.p.evaluate(async({sere,pg,F,cnt})=>{const im=JSON.parse(document.querySelector('script[type=importmap]').textContent).imports;const api=await import(im['./api.js']);
  const u=api.base()+'/api/data/B552540/KCIOpenApi/artiInfo/openApiM310List?'+new URLSearchParams({pageNo:String(pg),recordCnt:String(cnt),sereId:sere});
  let tx='';const t0=performance.now();try{const r=await fetch(u,{headers:api.authHeader(),signal:AbortSignal.timeout(75000)});tx=await r.text();if(!r.ok)return {err:'http'+r.status,ms:performance.now()-t0};}catch(e){return {err:String(e.name),ms:performance.now()-t0};}
  if(/LIMITED_NUMBER|SERVICE_KEY_IS/.test(tx))return {err:'quota',fatal:1};
  if(!/<resultCode>\s*00\s*</.test(tx))return {err:'code '+tx.slice(0,160)};
  const un=(x)=>x.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').trim();
  const rows=[...tx.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>Object.fromEntries(F.map(k=>[k,un((new RegExp('<'+k+'>([\\s\\S]*?)</'+k+'>').exec(m[1])||[0,''])[1].replace(/<!\[CDATA\[|\]\]>/g,''))])));
  return {total:+((/<totalCount>\s*(\d+)/.exec(tx)||[])[1]||0),rows,ms:performance.now()-t0};},{sere,pg:off/cnt+1,F,cnt});}
  catch(e){try{await L.close(s);}catch(_){}s=await L.open(1536,730);return {err:'page'};}};
for(const sere of list){const f=S+sere+'.json';if(process.env.REV&&fs.existsSync(f)){console.log('REV met the other at',sere);break;}let d=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{total:null};
  if(d.pages&&!d.at){d.at={};for(const[k,v]of Object.entries(d.pages))d.at[(k-1)*100]=v;delete d.pages;}
  d.at=d.at||{};delete d.failed;if(d.tail!=null&&!process.env.TAIL)continue;const save=()=>fs.writeFileSync(f,JSON.stringify(d));
  let cnt=100,miss=0;
  d.miss=[];const covered=(o)=>d.miss.includes(o)||Object.entries(d.at).some(([k,v])=>v.length&&o>=+k&&o<+k+v.length);
  while(true){
    if(d.total==null){const r=await ask(sere,0,100);if(r.err){if(r.fatal){console.log('QUOTA');process.exit(3);}cnt=20;const r2=await ask(sere,0,20);if(r2.err){console.log(sere,'no first page');break;}d.total=r2.total;d.at[0]=r2.rows;}else{d.total=r.total;d.at[0]=r.rows;}save();continue;}
    let off=-1;for(let o=0;o<d.total;o+=20)if(!covered(o)){off=o;break;}
    if(off<0)break;
    if(cnt===100&&off%100){if(!process.env.TAIL)break;cnt=20;}
    let r=await ask(sere,off,cnt);
    if(r.err&&r.fatal){console.log('QUOTA');process.exit(3);}
    if(r.err&&cnt===100&&!process.env.TAIL){d.tail=off;save();console.log(sere,off,'tail left for the sweep');break;}
    if(r.err&&cnt===100){cnt=20;console.log(sere,off,'→ pieces');continue;}
    if(r.err){for(let k=0;k<2&&r.err;k++){await sleep(8000);r=await ask(sere,off,cnt);}}
    if(r.err){miss++;d.miss.push(off);console.log(sere,off,'MISSED',r.err);save();if(miss>=3)break;continue;}
    d.total=r.total;d.at[off]=r.rows;save();console.log(new Date().toISOString().slice(11,19),sere,off,'/',d.total,r.rows.length,Math.round(r.ms));
    if(!r.rows.length)break;}
}
await L.close(s);console.log('DONE');})();
