/* 1502: the app moved to https://shelf-1502.pages.dev/1502/. This worker takes the old one's windows there, and what is shared to an app installed here. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      const u = new URL(c.url);
      // (files the old worker has just put by at this address: the page of the folder takes them along)
      c.navigate((u.search === '?shared=1' ? '/1502/' : 'https://shelf-1502.pages.dev/1502/') + (u.pathname.startsWith('/1502/') ? u.pathname.slice(6) : '').replace(/^index[.]html$/, '') + u.search + u.hash).catch(() => {});
    }
  })());
});
// (307: the form as it is, with its files)
self.addEventListener('fetch', (event) => {
  const u = new URL(event.request.url);
  if (event.request.method === 'POST' && u.pathname === '/1502/share') event.respondWith(Response.redirect('https://shelf-1502.pages.dev/1502/share' + u.search, 307));
});
