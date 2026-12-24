'use strict';
const ROOT = new URL('./',self.location.href).href,RELEASE = 'log-16e90e9693';
async function keep(url,hash){
const r = await fetch(url),sum = hash && await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer());
if(!r.ok ||(hash && !Array.from(new Uint8Array(sum),(b)=> b.toString(16).padStart(2,'0')).join('').startsWith(hash)))throw new Error(url);
return(await caches.open(RELEASE)).put(url,r);
}
self.addEventListener('install',(event)=> event.waitUntil((async()=>{
const page = await fetch(ROOT,{cache: 'no-cache'}),html = await page.clone().text();
if(!html.includes('data-v="16e90e9693"'))throw new Error('another release');
await Promise.all(Array.from(html.matchAll(/(?:src|href)="([^"]+\.(?:js|woff2)(?:\?v=(\w+))?)"/g),([,file,hash])=> keep(new URL(file,ROOT).href,hash)));
await(await caches.open(RELEASE)).put(ROOT,page);
await self.skipWaiting();
})()));
self.addEventListener('activate',(event)=> event.waitUntil(caches.keys().then((names)=>
Promise.all(names.filter((n)=> n.startsWith('log-')&& n !== RELEASE).slice(0,-1).map((n)=> caches.delete(n))))));
const kept =(url,where)=> caches.match(url,where).catch(()=> null),page =()=> kept(ROOT,{cacheName: RELEASE});
const fresh =(req)=>{
const net = fetch(req).catch(page),late = new Promise((done)=> setTimeout(done,4000)).then(page);
return Promise.race([net,late.then((r)=> r || net)]);
};
self.addEventListener('fetch',(event)=>{
const req = event.request,url = req.url.split(/[?#]/)[0];
if(req.mode === 'navigate'){
if(url === ROOT)event.respondWith(req.cache === 'reload' || req.cache === 'no-cache' ? fresh(req): page().then((r)=> r || fetch(req)));
}else if(url.startsWith(self.location.origin)&& /\.(?:js|woff2)$/.test(url)){
event.respondWith(kept(req.url).then((file)=> file || fetch(req).then((r)=>{
if(r.ok && url.endsWith('.woff2')){const copy = r.clone();event.waitUntil(caches.open(RELEASE).then((c)=> c.put(req.url,copy)));}
return r;
})));
}
});
