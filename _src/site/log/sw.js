/* The Log's service worker: its page and the files the page names (code, faces) are kept on this device, so that a visit does not
   wait for the net. The posts, the password and everything else of the server's stand at another address: never seen here, never kept.
   A new release is fetched whole behind the page being read, each file checked against the hash in its name, and is what the next
   opening shows; 새로고침 shows it at once. (To end it: in its place a worker that deletes the 'log-' caches and unregisters itself.) */
'use strict';
const ROOT = new URL('./', self.location.href).href, RELEASE = 'log-__V__';

async function keep(url, hash) {
  const r = await fetch(url), sum = hash && await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer());
  if (!r.ok || (hash && !Array.from(new Uint8Array(sum), (b) => b.toString(16).padStart(2, '0')).join('').startsWith(hash))) throw new Error(url);
  return (await caches.open(RELEASE)).put(url, r);
}

// The release of a whole page of the Log; an error's page, another's or one cut short on its way has none
const release = async (r) => { const html = await r.clone().text(); return (r.ok && /<\/html>\s*$/.test(html) && /<html data-v="(\w+)"/.exec(html)?.[1]) || null; };

self.addEventListener('install', (event) => event.waitUntil((async () => {
  const page = await fetch(ROOT, { cache: 'no-cache' });
  if (await release(page) !== '__V__') throw new Error('another release');   // (one is just being published: the next visit tries again)
  await Promise.all(Array.from((await page.clone().text()).matchAll(/(?:src|href)="([^"]+\.(?:js|woff2)(?:\?v=(\w+))?)"/g), ([, file, hash]) => keep(new URL(file, ROOT).href, hash)));
  await (await caches.open(RELEASE)).put(ROOT, page);
  await self.skipWaiting();
})()));

// The release before stays: a page of it may still be opening.
self.addEventListener('activate', (event) => event.waitUntil(caches.keys().then((names) =>
  Promise.all(names.filter((n) => n.startsWith('log-') && n !== RELEASE).slice(0, -1).map((n) => caches.delete(n))))));

const kept = (url, where) => caches.match(url, where).catch(() => null), page = () => kept(ROOT, { cacheName: RELEASE });
// 새로고침: what is published now; with no whole page of the Log come in four seconds, the copy kept (if there is one).
const fresh = async (req) => {
  const net = fetch(req);
  const whole = await Promise.race([net.then(release).catch(() => null), new Promise((done) => setTimeout(done, 4000))]);
  return (!whole && await page()) || net;
};
self.addEventListener('fetch', (event) => {
  const req = event.request, url = req.url.split(/[?#]/)[0];
  if (req.mode === 'navigate') {
    if (url === ROOT) event.respondWith(req.cache === 'reload' || req.cache === 'no-cache' ? fresh(req) : page().then((r) => r || fetch(req)));
  } else if (url.startsWith(self.location.origin) && /\.(?:js|woff2)$/.test(url)) {
    event.respondWith(kept(req.url).then((file) => file || fetch(req).then((r) => {
      if (r.ok && url.endsWith('.woff2')) { const copy = r.clone(); event.waitUntil(caches.open(RELEASE).then((c) => c.put(req.url, copy))); }   // (a face of rarer letters)
      return r;
    })));
  }
});
