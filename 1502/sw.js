/* 1502: the app moved to https://shelf-1502.pages.dev/1502/. This worker unregisters the old one and takes its windows to the new address. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      const u = new URL(c.url);
      c.navigate('https://shelf-1502.pages.dev/1502/' + (u.pathname.startsWith('/1502/') ? u.pathname.slice(6) : '').replace(/^index[.]html$/, '') + u.search + u.hash).catch(() => {});
    }
  })());
});
