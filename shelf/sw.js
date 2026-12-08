/* 연구실 1502호 moved to /1502/. This worker unregisters the old one and takes its windows to the new address. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) {
      const u = new URL(c.url);
      c.navigate('/1502/' + (u.pathname.startsWith('/shelf/') ? u.pathname.slice(7) : '').replace(/^index[.]html$/, '') + u.search + u.hash).catch(() => {});
    }
  })());
});
