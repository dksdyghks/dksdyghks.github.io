// 0128.kr's room folders no longer serve the app (it is at shelf-1502.pages.dev now, 비공개 저장소 shelf-1502): the entry page
// sends one on there first thing — with whatever followed the address (?0417, #i=…, #docs …) — and the service worker that stays
// in the folder only lets go: it unregisters itself and takes its open windows to the new address too. (The app's own service
// worker — saving the release and serving it offline — is tried in shelf-1502.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const file = (p) => readFileSync(new URL('../' + p, import.meta.url)).toString();
const SITE = 'https://shelf-1502.pages.dev';

for (const room of ['1502', '0608', 'r']) {
  test(room + ': the page sends one on to shelf-1502.pages.dev first thing, keeping the search and the hash', () => {
    const html = file(room + '/index.html');
    const tag = `<script>location.replace('${SITE}/${room}/' + location.search + location.hash);</script>\n`;
    assert.ok(html.includes('<meta charset="utf-8">\n' + tag), 'the tag stands right after the charset, before anything else is asked for');
    assert.equal(html.split(tag).length, 2, 'one such tag');
  });

  test(room + ': the old service worker lets go and takes its open windows to shelf-1502.pages.dev, with the search and the hash', async () => {
    const ears = {}, wins = [`https://0128.kr/${room}/`, `https://0128.kr/${room}/index.html?0606#i=abc`, `https://0128.kr/${room}/?0417#docs`].map((url) => ({
      url, went: null, navigate(to) { this.went = to; return Promise.resolve(); } }));
    let waited = false, gone = false;
    const self = {
      addEventListener: (name, fn) => { (ears[name] ||= []).push(fn); }, skipWaiting: () => { waited = true; },
      registration: { unregister: async () => { gone = true; return true; } }, clients: { matchAll: async () => wins },
    };
    new Function('self', file(room + '/sw.js'))(self);
    assert.ok(ears.install && ears.install.length === 1 && ears.activate && ears.activate.length === 1, 'install and activate');
    ears.install[0]();
    assert.equal(waited, true);
    assert.equal(gone, false);
    const done = []; ears.activate[0]({ waitUntil: (p) => done.push(p) });
    await Promise.all(done);
    assert.equal(gone, true);
    assert.deepEqual(wins.map((w) => w.went), [
      `${SITE}/${room}/`,
      `${SITE}/${room}/?0606#i=abc`,
      `${SITE}/${room}/?0417#docs`,
    ]);
  });
}
