// 0128.kr's room folders no longer serve the app (it is at shelf-1502.pages.dev now, 비공개 저장소 shelf-1502): the entry page
// sends one on there first thing — with whatever followed the address (?0417, #i=…, #docs …) — and the service worker that stays
// in the folder takes its open windows there, and the files still shared to an app installed at the old address. (The app's own
// service worker — saving the release and serving it offline — is tried in shelf-1502.)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const file = (p) => readFileSync(new URL('../' + p, import.meta.url)).toString();
const SITE = 'https://shelf-1502.pages.dev';

for (const room of ['1502', 'r']) {
  const html = file(room + '/index.html'), tag = /<meta charset="utf-8">\n<script>(.*?)<\/script>\n<meta name="viewport"/s.exec(html);
  // the page's first script, with what a browser has (box: what an earlier worker has put by, name → words; notes: its localStorage)
  const open = async ({ search = '', hash = '', standalone = false, box = {}, notes = new Map() } = {}) => {
    const got = { went: [], workers: [], sent: null };
    const element = () => ({ append(x) { this.in = x; }, submit() { got.sent = { to: this.action, how: [this.method, this.enctype], name: this.in.name, files: this.in.files, from: got.referrer }; } });
    const document = { createElement: element, head: { append: (m) => { got.referrer = m.content; } }, documentElement: { append() {} } };
    const location = { origin: 'https://0128.kr', search, hash, replace: (to) => got.went.push(to) };
    const caches = { open: async (name) => (assert.equal(name, 'shelf-inbox:https://0128.kr/1502/'), { keys: async () => Object.keys(box).map((url) => ({ url })), match: async ({ url }) => new Response(box[url], { headers: { 'content-type': 'application/pdf', 'x-name': encodeURIComponent(url) } }) }) };
    const localStorage = { getItem: (k) => notes.get(k) ?? null, setItem: (k, v) => { if (notes.full) throw new Error('QuotaExceededError'); notes.set(k, v); } };
    class DataTransfer { files = []; items = { add: (f) => this.files.push(f) }; }
    const window = { caches, stop() {} }, navigator = { serviceWorker: { register: async (at) => { got.workers.push(at); } } };
    new Function('window', 'location', 'document', 'caches', 'navigator', 'matchMedia', 'DataTransfer', 'localStorage', tag[1])(window, location, document, caches, navigator, () => ({ matches: standalone }), DataTransfer, localStorage);
    await new Promise((r) => setTimeout(r, 20));
    return got;
  };
  test(room + ': the page sends one on to shelf-1502.pages.dev first thing, keeping the search and the hash', async () => {
    assert.ok(tag, 'the tag stands right after the charset, before anything else is asked for');
    assert.equal(html.split("location.replace('https:").length, 2, 'one such tag');
    assert.deepEqual((await open()).went, [`${SITE}/${room}/`]);
    assert.deepEqual((await open({ search: '?0417', hash: '#docs' })).went, [`${SITE}/${room}/?0417#docs`]);
    assert.deepEqual([(await open()).workers, (await open({ standalone: true })).workers], [[], ['sw.js']], 'the worker is there for an installed app');
  });

  const worker = (urls = []) => {
    const ears = {}, wins = urls.map((url) => ({ url, went: null, navigate(to) { this.went = to; return Promise.resolve(); } })), got = { ears, wins, waited: false };
    const self = { addEventListener: (name, fn) => { (ears[name] ||= []).push(fn); }, skipWaiting: () => { got.waited = true; }, clients: { matchAll: async () => wins } };
    new Function('self', file(room + '/sw.js'))(self);
    got.asked = async (method, url) => { let said = null; for (const fn of ears.fetch) fn({ request: { method, url }, respondWith: (r) => { said = r; } }); return said && await said; };
    return got;
  };
  test(room + ': the service worker takes its open windows to shelf-1502.pages.dev, with the search and the hash', async () => {
    const w = worker([`https://0128.kr/${room}/`, `https://0128.kr/${room}/index.html?0606#i=abc`, `https://0128.kr/${room}/?0417#docs`, `https://0128.kr/${room}/?shared=1`]);
    w.ears.install[0](); assert.equal(w.waited, true);
    const done = []; w.ears.activate[0]({ waitUntil: (p) => done.push(p) });
    await Promise.all(done);
    assert.deepEqual(w.wins.map((x) => x.went), [`${SITE}/${room}/`, `${SITE}/${room}/?0606#i=abc`, `${SITE}/${room}/?0417#docs`, `/${room}/?shared=1`]);
  });
  test(room + ': a file shared to an app installed here goes on to the new address, the form as it is', async () => {
    const w = worker(), r = await w.asked('POST', `https://0128.kr/${room}/share?0305=abcdefgh`);
    assert.deepEqual([r.status, r.headers.get('location')], [307, `${SITE}/${room}/share?0305=abcdefgh`]);
    for (const [method, url] of [['GET', `/${room}/`], ['GET', `/${room}/share`], ['POST', `/${room}/other`]]) assert.equal(await w.asked(method, 'https://0128.kr' + url), null, method + ' ' + url);
  });
  if (room === '1502') test('1502: files a worker of before the move has put by here go on when the installed app is opened, once each, and stay here as well', async () => {
    const box = { '가상.pdf': '%PDF-1.7 하나', '둘.pdf': '%PDF-1.4 둘' }, notes = new Map(), app = () => open({ standalone: true, box, notes });
    // (the new address's own worker takes the form: the first opening only goes there, which puts it in its place)
    let got = await app();
    assert.deepEqual([got.went, got.sent], [[`${SITE}/1502/`], null]);
    got = await app();
    assert.deepEqual([got.went, got.sent.to, got.sent.how, got.sent.name, got.sent.from], [[], `${SITE}/1502/share`, ['post', 'multipart/form-data'], 'pdf', 'no-referrer']);
    assert.deepEqual(await Promise.all(got.sent.files.map(async (f) => [f.name, f.type, await f.text()])), [['가상.pdf', 'application/pdf', '%PDF-1.7 하나'], ['둘.pdf', 'application/pdf', '%PDF-1.4 둘']]);
    got = await app();
    assert.deepEqual([got.went, got.sent], [[`${SITE}/1502/`], null], 'not a second time');
    box['셋.pdf'] = '%PDF-1.4 셋';
    got = await open({ search: '?shared=1', box, notes });
    assert.deepEqual([got.went, got.sent.files.map((f) => f.name)], [[], ['셋.pdf']]);
    assert.equal(Object.keys(box).length, 3);
  });
  if (room === '1502') test('1502: a file shared here before one has been to the new address is said not to have come; no page is kept from going on', async () => {
    const box = { '가상.pdf': '%PDF-1.7 하나' }, notes = new Map();
    assert.deepEqual((await open({ search: '?shared=1', box, notes })).went, [`${SITE}/1502/?shared=1#unshared=1`]);
    assert.deepEqual((await open({ standalone: true, box, notes })).sent.files.map((f) => f.name), ['가상.pdf'], 'and goes the next time');
    assert.deepEqual((await open({ search: '?shared=1' })).went, [`${SITE}/1502/?shared=1`], 'nothing put by');
    assert.deepEqual((await open({ box })).went, [`${SITE}/1502/`], 'no app here');
    assert.deepEqual((await open({ standalone: true, box, notes: Object.assign(new Map(), { full: true }) })).went, [`${SITE}/1502/`], 'nowhere to note it');
    assert.deepEqual((await open({ standalone: true, box, notes: new Map([['shelf:carried', '{']]) })).went, [`${SITE}/1502/`], 'a note that cannot be read');
  });
}
