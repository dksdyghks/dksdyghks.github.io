'use strict';
const ROOT = new URL('./',self.location.href).href,RELEASE = 'log-2ff3f41a05';
async function keep(url,hash){
const r = await fetch(url),sum = hash && await crypto.subtle.digest('SHA-256',await r.clone().arrayBuffer());
if(!r.ok ||(hash && !Array.from(new Uint8Array(sum),(b)=> b.toString(16).padStart(2,'0')).join('').startsWith(hash)))throw new Error(url);
return(await caches.open(RELEASE)).put(url,r);
}
const release = async(r)=>{const html = await r.clone().text();return(r.ok && /<\/html>\s*$/.test(html)&& /<html data-v="(\w+)"/.exec(html)?.[1])|| null;};
self.addEventListener('install',(event)=> event.waitUntil((async()=>{
const page = await fetch(ROOT,{cache: 'no-cache'});
if(await release(page)!== '2ff3f41a05')throw new Error('another release');
await Promise.all(Array.from((await page.clone().text()).matchAll(/(?:src|href)="([^"]+\.(?:js|woff2)(?:\?v=(\w+))?)"/g),([,file,hash])=> keep(new URL(file,ROOT).href,hash)));
await(await caches.open(RELEASE)).put(ROOT,page);
await self.skipWaiting();
})()));
self.addEventListener('activate',(event)=> event.waitUntil(caches.keys().then((names)=>
Promise.all(names.filter((n)=> n.startsWith('log-')&& n !== RELEASE).slice(0,-1).map((n)=> caches.delete(n))))));
const kept =(url,where)=> caches.match(url,where).catch(()=> null),page =()=> kept(ROOT,{cacheName: RELEASE});
const fresh = async(req)=>{
const net = fetch(req);
const whole = await Promise.race([net.then(release).catch(()=> null),new Promise((done)=> setTimeout(done,4000))]);
return(!whole && await page())|| net;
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
