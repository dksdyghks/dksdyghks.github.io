/* r: the app moved to https://shelf-1502.pages.dev/r/. This worker takes the old one's windows there, and what is shared to an app installed here. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      const u = new URL(c.url);
      // (files the old worker has just put by at this address: the page of the folder takes them along)
      c.navigate((u.search === '?shared=1' ? '/r/' : 'https://shelf-1502.pages.dev/r/') + (u.pathname.startsWith('/r/') ? u.pathname.slice(3) : '').replace(/^index[.]html$/, '') + u.search + u.hash).catch(() => {});
    }
  })());
});
// (307: the form as it is, with its files)
self.addEventListener('fetch', (event) => {
  const u = new URL(event.request.url);
  if (event.request.method === 'POST' && u.pathname === '/r/share') event.respondWith(Response.redirect('https://shelf-1502.pages.dev/r/share' + u.search, 307));
});
