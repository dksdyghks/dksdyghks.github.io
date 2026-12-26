// 잠금 화면은 필요한 것만: app.js 가 처음부터 불러오는 모듈은 셋뿐이고, 나머지는 비밀번호를 넣는 동안 받아 책장 전에 들인다.
// 여는 순서: 책장은 잠금 아래에서 그려 두고, 비밀번호는 이 기기의 확인값이 먼저 보고, 서버에는 그 뒤에 묻는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

const DEFERRED = ['pdfkit', 'A', 'Reader', 'gradeSVG', 'penDraw', 'readOrder', 'isMark', 'migratePrefs', 'naming', 'cases', 'laws', 'papers',
  'research', 'biblio', 'bills', 'kci', 'moleg', 'rules', 'precq', 'hjq', 'kciq', 'pfind', 'ccnews', 'verify', 'bulk', 'write'];
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const app = readFileSync(new URL(dir + '/app.js', import.meta.url), 'utf8');
  test(dir + ' the lock screen needs only notebook-sync, api and store', () => {
    const statics = [...app.matchAll(/^import .* from '\.\/([\w-]+)\.js(?:\?v=\w+)?';$/gm)].map((m) => m[1]);
    assert.deepEqual(statics, ['notebook-sync', 'api', 'store']);
    // what runs before the shelf (start, first PIN, sign-in, lock) uses none of the modules that come later
    const gate = app.slice(app.indexOf('/* ================= start ================= */'), app.indexOf('/* ================= library ================= */'));
    assert.ok(gate.length > 5000);
    const used = DEFERRED.filter((n) => new RegExp('(?<![\\w.$\'"])' + n + '(?:\\.|\\()').test(gate));
    assert.deepEqual(used, []);
    // top-level code never reads them while the module is evaluated
    for (const line of app.split('\n').map((l) => l.replace(/\s\/\/ .*$/, '')).filter((l) => /^(?:const|let|var) /.test(l) && !/=>|function/.test(l))) {
      assert.ok(!DEFERRED.some((n) => new RegExp('[=(,\\s]' + n + '\\.').test(line)), line.slice(0, 80));
    }
  });
  test(dir + ' 다듬기 (write.js) is fetched only while it is turned on, and its drafts are left as they are', () => {
    assert.match(app, /^const WRITE_ON = false;$/m);
    assert.match(app, /WRITE_ON \? import\('\.\/write\.js(?:\?v=\w+)?'\).* : null,$/m);
    assert.equal(app.match(/import\('\.\/write\.js/g).length, 1);
    assert.doesNotMatch(app.slice(app.indexOf('function loadRest()'), app.indexOf('/* ================= start')), /write:draft|shelf:write/);
  });
}

const noop = () => {};
const until = async (ok, what) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(ok(), what); };
const quiet = () => new Proxy({}, { get: (t, k) => (k === 'then' ? undefined : noop) });   // (a module of the shelf that does nothing)
// one element: its classes, whether it is inert, and the parts of it that are asked for by class
function node(cls = '') {
  const has = new Set(cls.split(' ')), parts = {};
  return { className: cls, innerHTML: '', inert: false, dataset: {}, style: {}, setAttribute: noop, removeAttribute: noop,
    classList: { add: (c) => has.add(c), remove: (c) => has.delete(c), contains: (c) => has.has(c), toggle: noop },
    matches(q) { return this.className.split(' ').includes(q.slice(1)); }, querySelectorAll: () => [],
    querySelector(q) { return parts[q] ||= Object.assign(node(), { textContent: new RegExp(`class="${q.slice(1)}"[^>]*>([^<]*)`).exec(this.innerHTML)?.[1] || '' }); } };
}
// The app started on a device that is signed in and locks, with its real app.js and api.js: a page of a few elements, the
// device's store in memory, a shelf of one drawing, and a server that answers as the test says (at first: not at all)
async function start(dir, { kv = {}, localStorage = new Map(), server = () => new Promise(noop), online = true, modules, open = false, files = [], config: room = { api: 'https://shelf.example', room: '1502' }, first = open ? '.app' : '.lock-wrap', refuse } = {}) {
  const db = { files: new Map(), kv: new Map(Object.entries({ token: 't', index: { folders: [], files: [] }, ...kv })) }, asked = [], page = [], drawn = [];
  const put = (x) => { x.remove = () => { if (page.includes(x)) page.splice(page.indexOf(x), 1); }; return x; };
  const find = (q) => q.startsWith('.lock-gate ') ? find('.lock-wrap')?.querySelector(q.slice(11)) : page.find((x) => x.matches(q)) || (/^\.(pad|gate-)/.test(q) && page.find((x) => x.matches('.login'))?.querySelector(q)) || null;
  const document = { createElement: () => node(), documentElement: node(), head: { appendChild: noop }, querySelector: find, querySelectorAll: () => [],
    body: { classList: node().classList, get children() { return page; }, appendChild: (x) => page.push(put(x)), set innerHTML(html) { page.splice(0, page.length, Object.assign(put(node('login')), { innerHTML: html })); } } };
  const store = { persist: noop, localDay: () => '2026-12-26', notebookKey: () => 'notebook', keys: async (s) => [...(db[s]?.keys() || [])], entries: async (s, by) => [...(db[s] || [])].filter(([k]) => k.startsWith(by)), del: async (s, k) => { db[s]?.delete(k); },
    get: async (s, k) => structuredClone(db[s]?.get(k)), put: async (s, k, v) => { if (refuse) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); (db[s] ||= new Map()).set(k, structuredClone(v)); } };
  const parts = Object.fromEntries([...readFileSync(new URL('app.js', dir), 'utf8').matchAll(/import\('(\.\/[\w.-]+)'\)/g)].map((m) => [m[1], quiet()]));
  const env = { document, store, localStorage: { getItem: (k) => localStorage.get(k) ?? null, setItem: (k, v) => localStorage.set(k, v), removeItem: noop }, navigator: { onLine: online }, history: { replaceState: noop }, BroadcastChannel: class {}, setTimeout: (f, ms) => setTimeout(ms <= 500 ? f : noop, Math.min(ms || 0, 20)),
    fetch: async (url, o) => { const path = new URL(url).pathname.replace('/api', ''); asked.push(path); return server(path, o.body && JSON.parse(o.body)); }, ...parts,
    './app-prefs.js': { UI: {}, uiLoad: noop, uiPull: noop, watchSoon: noop }, './app-places.js': { stateDirty: new Set(), restorePositions: noop, pushState: noop }, './app-ui.js': { nav: noop, navNow: () => ({}), rid: () => 'r' },
    './app-shell.js': { renderShell() { page.filter((x) => !x.matches('.lock-wrap')).forEach((x) => x.remove()); page.unshift(put(node('app'))); } },
    './app-draw.js': { render() { if (find('.app')) drawn.push(1); }, renderBg: noop }, ...modules };
  const config = globalThis.SHELF_CONFIG; globalThis.SHELF_CONFIG = room;
  let app; try { app = await loadPart(dir, ['app.js', 'api.js', ...files], env); } finally { globalThis.SHELF_CONFIG = config; }
  if (first) await until(() => find(first), 'the first screen');
  const lock = () => find('.lock-wrap');
  return { app, db, asked, drawn, find, lock, put: (x) => page.push(put(x)), on: () => page.map((x) => [x.className, x.inert]), said: () => lock()?.querySelector('.gate-s').textContent,
    async type(pin) { const pad = (lock() || find('.login')).querySelector('.pad'); for (const d of pin) await pad.onclick({ target: { closest: () => ({ dataset: { d }, classList: { add() {}, remove() {} } }) } }); } };
}
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
const digest = async (pin) => { const salt = new Uint8Array(16).fill(7), k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return { salt: [...salt], it: 1000, h: Buffer.from(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000 }, k, 256)).toString('hex'), miss: 0 }; };
for (const at of ['site/shelf/', '../1502/', '../0608/']) {
  const dir = new URL(at, import.meta.url);
  test(at + ' the page read again in the middle of a search of the shelf: the folder with its search, as the history has it', async () => {
    const index = { folders: [{ id: 'f', name: '공법' }], files: [] }, history = { state: { nav: { kind: 'home', folder: 'f', q: '선거' }, depth: 2 }, replaceState: noop }, location = { hash: '#f=f', href: 'https://example.invalid/', origin: 'https://example.invalid', pathname: '/', search: '' };
    const v = await start(dir, { kv: { index, prefs: { lockAfter: 'off' } }, open: true, modules: { history, location } });
    await until(() => v.app.S.q, 'the search'); assert.deepEqual([v.app.S.view.folder, v.app.S.q], ['f', '선거']);
  });
  test(at + ' the address of a paper: at the start the shelf is put under it; in this very window it is one place on from the screen left, and no second one', async () => {
    const id = 'a'.repeat(24), did = [], ears = {}, location = { hash: '#r=' + id, href: 'https://example.invalid/', origin: 'https://example.invalid', pathname: '/', search: '' }, history = { state: null, replaceState: (s) => { history.state = s; } };
    await start(dir, { kv: { index: { folders: [], files: [{ id, name: '가.pdf' }] }, prefs: { lockAfter: 'off' } }, open: true, server: async () => json({}), modules: { history, location, window: { addEventListener: (k, f) => { ears[k] = f; } },
      './app-reading.js': { openFile: (x, o) => did.push(['open', x === id, o.replace]) }, './app-ui.js': { nav: () => { did.push(['nav']); history.state = { nav: {}, depth: 0 }; }, navNow: () => ({}), rid: () => 'r', sameNav: () => true, onPop: noop } } });
    await until(() => did.length > 1); assert.deepEqual(did.splice(0), [['nav'], ['open', true, false]]);
    history.state = null; ears.popstate({ state: null }); assert.deepEqual([did, history.state], [[['open', true, true]], { depth: 1 }]);
  });
  test(at + ' the shelf asked for now, as 새로고침 does: once though asked twice, and no answer is told from an answer', async () => {
    let down = false; const v = await start(dir, { kv: { prefs: { lockAfter: 'off' } }, open: true, server: async () => { if (down) throw new TypeError('Failed to fetch'); return json({}); } });
    await until(() => v.app.syncOn, 'the shelf is in'); await until(() => !v.app.pulling); v.asked.length = 0;
    assert.deepEqual(await Promise.all([v.app.pull(), v.app.pull()]), [true, true]); assert.equal(v.asked.filter((p) => p === v.asked[0]).length, 1);
    down = true; assert.equal(await v.app.pull(), null);
  });
  test(at + ' the shelf starts in the order last chosen on this device; none chosen: the newest first', async () => {
    for (const [prefs, order] of [[{ lockAfter: 'off', sort: 'name' }, 'name'], [{ lockAfter: 'off' }, 'added']]) { const v = await start(dir, { kv: { prefs }, open: true }); assert.equal(v.app.S.sort, order); }
  });
  test(at + ' the page read again with a sheet open: the sheet is there again in its own place, and one that cannot be made again leaves no empty step', async () => {
    const nav = { kind: 'cases', cq: '비례' }, rec = { kind: 'case', no: '2090헌바1', scroll: 300 }, run = async (state, can) => {
      const did = [], history = { state: { nav, depth: 3, ...state }, replaceState: (s) => { history.state = s; }, go: (k) => did.push(['go', k]) };
      await start(dir, { kv: { prefs: { lockAfter: 'off' } }, open: true, modules: { history, location: { hash: '#cases=비례', href: 'https://example.invalid/', origin: 'https://example.invalid', pathname: '/', search: '' },
        './app-law-screens.js': { caseLike: () => false, unhash: (x) => x }, './app-ui.js': { nav: () => did.push(['nav', history.state]), navNow: () => nav, rid: () => 'r', sameNav: (a, b) => a === b, reopenSheet: (r) => { did.push(['sheet', r.no]); return can; } } } });
      await until(() => did.length, 'opened'); return did; };
    assert.deepEqual(await run({ sheet: true, rec, chain: 1 }, true), [['sheet', '2090헌바1']]); assert.deepEqual(await run({ sheet: true, rec: null }), [['go', -1]]);
    assert.deepEqual(await run({}), [['nav', { nav, depth: 3 }]]);
    // (what was chosen in the heads of its list stays with the question, and not with another)
    const only = { court: { years: '5' } }; assert.deepEqual([await run({ only }), await run({ only, nav: { kind: 'cases', cq: '다른 물음' } })], [[['nav', { nav, depth: 3, only }]], [['nav', null]]]);
  });
  test(at + ' the shelf is drawn under the lock, out of reach, and the server is asked nothing before the PIN', async () => {
    const v = await start(dir, { kv: { lockv: await digest('471902') } });
    await until(() => v.drawn.length, 'drawn while the lock stands');
    assert.deepEqual(v.on(), [['app', true], ['lock-wrap', false]]);
    assert.deepEqual(v.asked, []);
    await v.type('471902');
    await until(() => !v.lock(), 'open with the device\'s own digest: the server has not answered');
    assert.deepEqual(v.on(), [['app', false]]);
    await until(() => v.asked.length); assert.deepEqual(v.asked, ['/unlock'], 'the PIN goes first; the shelf is asked for after it');
  });
  const card = (v) => [v.find('.gate-s')?.textContent, /<button[^>]*gate-retry">([^<]*)</.exec(v.find('.login')?.innerHTML || '')?.[1]];
  const lost = () => { const p = Promise.reject(new TypeError('Failed to fetch dynamically imported module')); p.catch(noop); return p; };
  test(at + ' a part of the app that does not come, after the lock or the sign-in, or config.js: said, with the page read again as the way on', async () => {
    const reloads = [], modules = { './app-move.js': lost(), window: { __shelfFresh: () => reloads.push(1), addEventListener: noop } }, failed = ['문제가 생겼습니다', '다시 불러오기'];
    const v = await start(dir, { kv: { lockv: await digest('471902') }, modules }); await v.type('471902');
    await until(() => card(v)[1], 'after the lock'); assert.deepEqual(card(v), failed);
    const w = await start(dir, { kv: { token: null }, first: '.login', modules, server: () => json({ token: 'u' }) }); await w.type('471902');
    await until(() => card(w)[1], 'after the sign-in'); assert.deepEqual(card(w), failed, 'not that the sign-in failed: it did not');
    w.find('.gate-retry').onclick(); assert.equal(reloads.length, 1);
    const c = await start(dir, { config: null, first: '.gate-retry' }); assert.deepEqual(card(c), failed);
  });
  test(at + ' the PIN is in and a part of the app hangs: once nothing more comes a way on, and the shelf still opens when the part comes', async () => {
    let come; const waits = [], v = await start(dir, { kv: { lockv: await digest('471902') }, modules: { './app-move.js': new Promise((r) => { come = r; }), window: { __shelfQuiet: (f) => waits.push(f), addEventListener: noop } } });
    await new Promise((r) => setTimeout(r, 30)); assert.equal(waits.length, 0, 'not while the PIN is asked');
    await v.type('471902'); await until(() => waits.length === 1 && !v.lock()); waits[0]();
    assert.deepEqual(card(v), ['책장을 여는 데 시간이 오래 걸립니다. 새 버전을 다시 받아 열어 보세요.', '다시 불러오기']);
    come(quiet()); await until(() => v.find('.app')); assert.deepEqual(v.on(), [['app', false]]);
  });
  test(at + ' the first screen: a way on only once nothing of the app has come for 12 s; a part lost is asked for once by itself, then offered', async () => {
    const own = [...readFileSync(new URL('index.html', dir), 'utf8').matchAll(/<script>([^]*?)<\/script>/g)].find((x) => /__shelfFresh/.test(x[1]))[1];
    const page = (kept = new Map()) => {
      const waits = [], ears = {}, parts = [], asked = [], card = [], p = {}, window = { addEventListener: (k, f) => { ears[k] = f; } };
      class ErrorEvent { target = null; }
      Function('window', 'document', 'navigator', 'location', 'performance', 'sessionStorage', 'setTimeout', 'fetch', 'ErrorEvent', own)(window, { documentElement: { getAttribute: () => 'v1' }, createElement: () => ({ focus: noop }), querySelector: (q) => (q === '.gate-s' ? p : q === '.gate-card' ? { appendChild: (b) => card.push(b) } : { textContent: '{"imports":{}}' }) }, {}, { protocol: 'https:', href: 'https://example.invalid/', reload: noop },
        { getEntriesByType: () => parts }, { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }, (f, ms) => waits.push([ms, f]), async (u) => { asked.push(u); return { ok: false }; }, ErrorEvent);
      return { waits, parts, asked, card, kept, up: () => window.__shelfUp(), lose: () => ears.error(new ErrorEvent()), after: (ms) => { const i = waits.findIndex((x) => x[0] === ms); waits.splice(i, 1)[0][1](); } };
    };
    const slow = page(); slow.parts.push({ name: 'a' }); slow.after(12000); assert.deepEqual([slow.card.length, slow.waits.length], [0, 1], 'one more part came: waited for');
    slow.after(12000); assert.equal(slow.card.length, 1);
    const lost = page(); lost.lose(); assert.deepEqual([lost.asked.length, lost.card.length], [1, 0]); lost.lose(); assert.equal(lost.asked.length, 1);
    const twice = page(lost.kept); twice.lose(); twice.after(1500); assert.deepEqual([twice.asked.length, twice.card.length], [0, 1]);
    const fine = page(lost.kept); fine.up(); assert.equal(fine.kept.size, 0);
  });
  test(at + ' this device keeps nothing (its storage is full): the sign-in says so, and can be tried again', async () => {
    const v = await start(dir, { kv: { token: null }, first: '.login', refuse: true, server: () => json({ token: 'u' }) });
    for (let n = 0; n < 2; n++) { await v.type('471902'); await until(() => /저장 공간을 확인/.test(v.find('.gate-s').textContent)); v.find('.gate-s').textContent = ''; }
    assert.equal(v.asked.filter((p) => p === '/login').length, 2);
  });
  test(at + ' the first picture of the next start is the PIN screen\'s own, and a shelf\'s frame only where the lock is off', async () => {
    const first = [...readFileSync(new URL('index.html', dir), 'utf8').matchAll(/<script>([^]*?)<\/script>/g)].find((x) => /boot-first/.test(x[1]))[1];
    const picture = (kept) => { const on = []; Function('localStorage', 'document', 'window', first)({ getItem: (k) => kept.get(k) ?? null }, { createElement: () => node(), documentElement: { classList: { add: (c) => on.push(c) }, appendChild: noop } }, { addEventListener: noop }); return on; };
    const kept = new Map(); assert.deepEqual(picture(kept), ['boot-first']);
    await start(dir, { localStorage: kept }); assert.deepEqual(picture(kept), ['boot-first']);
    await start(dir, { localStorage: kept, kv: { prefs: { lockAfter: 'off' } }, open: true }); assert.deepEqual(picture(kept), []);
  });
  test(at + ' the first frame has the head that the app then draws — ≡, the box, a place at its end — so nothing moves; alike in every room but for its name', async () => {
    const body = (d) => /<body><div[^]*<\/body>/.exec(readFileSync(new URL('index.html', d), 'utf8'))[0], page = [], doc = { body: { children: [], insertAdjacentHTML: (w, h) => page.push(h) } }, stop = () => { throw new Error('drawn'); };
    const { renderShell } = await loadPart(dir, 'app-shell.js', { document: doc, esc: String, I: {}, VIEWS: [], stepsHtml: () => '', fileKinds: () => '', finePointer: () => false, $: stop });
    assert.throws(renderShell, /drawn/);
    const bar = (h) => { const x = h.slice(h.indexOf('class="bar"')); return ['menu-btn', 'find', 'hd-acts'].map((c) => [c, x.search(new RegExp(`class="(?:[^"]* )?${c}(?: [^"]*)?"`))]).sort((p, q) => p[1] - q[1]).map(([c, k]) => k > 0 && c); };
    assert.deepEqual(bar(body(dir)), ['menu-btn', 'find', 'hd-acts']); assert.deepEqual(bar(body(dir)), bar(page[0]));
    const same = (h) => h.replace(/\d+호/g, '호'); for (const x of ['site/shelf/', '../0224/']) assert.equal(same(body(dir)), same(body(new URL(x, import.meta.url))));
  });
  test(at + ' a wrong PIN opens nothing: refused by the server, or by the digest alone with no answer; nor does any PIN over a digest that is broken or was dropped', async () => {
    const lockv = await digest('471902');
    const v = await start(dir, { kv: { lockv }, server: () => json({ error: 'pin', left: 4 }, 401) });
    await v.type('111111'); await until(() => /4번 남음/.test(v.said()));
    for (const [kv, word] of [[{ lockv }, /다릅니다/], [{ lockv: { salt: 'x' } }, /연결되어야/], [{ lockvGone: 1 }, /연결되어야/]]) {
      const w = await start(dir, { kv, online: false, server: () => { throw new TypeError('offline'); } });
      await w.type('111111'); await until(() => word.test(w.said())); assert.deepEqual(w.on(), [['app', true], ['lock-wrap', false]]);
    }
  });
  test(at + ' a PIN changed elsewhere: the old one is refused, the lock is back, and it opens this device no more', async () => {
    let inside = false, went = 0; const v = await start(dir, { kv: { lockv: await digest('471902') }, modules: { './app-upload.js': { takeShared: noop, takeOpened: noop, goOnUploads: () => { went++; } } }, server: (p, b) => { inside ||= b?.pin === '830164'; return inside ? json({ ok: true }) : p === '/unlock' ? json({ error: 'pin', left: 9 }, 401) : json({ error: 'app_locked' }, 423); } });
    await v.type('471902'); await until(() => v.lock() && v.find('.app')?.inert && v.asked.includes('/sync'), 'locked again');
    await new Promise((r) => setTimeout(r, 30)); assert.equal(v.said(), '비밀번호를 다시 넣어 주세요', 'and says why, also after the 12 hours the server allows without a PIN');
    await v.type('471902'); await until(() => /9번 남음/.test(v.said())); assert.ok(v.lock());
    const before = went; await v.type('830164'); await until(() => !v.lock()); assert.ok(went > before, 'the files that waited go up');
  });
  test(at + ' the line gone or back while the lock stands is seen by the shelf under it', async () => {
    const on = {}, navigator = { onLine: true }, band = node('offline'), v = await start(dir, { kv: { lockv: await digest('471902'), prefs: { lockAfter: '0' } }, server: () => json({ ok: true }), modules: { navigator, window: { addEventListener: (k, f) => { (on[k] ||= []).push(f); }, dispatchEvent: noop } } });
    await v.type('471902'); await until(() => on.offline && v.find('.app')); v.put(band); on.pagehide[0](); await until(() => v.lock(), 'locked again');
    for (const line of [false, true]) { navigator.onLine = line; for (const f of on[line ? 'online' : 'offline']) f(); assert.equal(band.hidden, line); }
  });
  test(at + ' the digest that took the PIN is left as it is when the server agrees; a device without one is given it', async () => {
    const lockv = await digest('471902'), server = () => json({ ok: true });
    const v = await start(dir, { kv: { lockv }, server }); await v.type('471902'); await until(() => v.asked.length > 1); await new Promise((r) => setTimeout(r, 200)); assert.deepEqual(v.db.kv.get('lockv'), lockv);
    const w = await start(dir, { server }); await w.type('471902'); await until(() => w.db.kv.get('lockv')?.h);
  });
  test(at + ' signed out from elsewhere while the lock stands: the sign-in stays (no shelf is drawn over it) and works', async () => {
    let come, in_ = false; const v = await start(dir, { modules: { './analyze.js': new Promise((r) => { come = r; }) }, server: (p) => { in_ ||= p === '/login'; return in_ ? json({ token: 'u' }) : json({ error: 'auth' }, 401); } });
    await v.type('471902'); await until(() => v.find('.login') && !v.lock());
    come({}); await new Promise((r) => setTimeout(r, 60)); assert.equal(v.find('.app'), null); assert.equal(v.drawn.length, 0);
    await v.type('471902'); await until(() => v.find('.app'), 'signed in again');
  });
  test(at + ' signed out from elsewhere while a paper is opening, or open: it ends behind the sign-in, and opens again after it', async () => {
    const id = 'a'.repeat(24), readers = []; let in_ = false, reading;
    class Reader { constructor(host) { this.host = host; readers.push(this); } start() { return new Promise((r) => { this.drawn = r; }); } focusPages() {} place() { return { page: 0, y: 0 }; } destroy() { this.gone = true; } }
    const v = await start(dir, { files: ['app-reading.js'], kv: { lockv: await digest('471902'), index: { folders: [], files: [{ id, name: '가.pdf' }] } },
      server: (p) => { in_ ||= p === '/login'; return p === '/unlock' ? json({ ok: true }) : in_ ? json(p === '/login' ? { token: 'u' } : {}) : json({ error: 'auth' }, 401); },
      modules: { './app-reading.js': new Promise((r) => { reading = r; }), './reader.js': { Reader, migratePrefs: noop }, './pdfkit.js': { warm: noop, openBytes: async () => ({ numPages: 3, destroy: noop }) }, location: { href: 'https://home.invalid/', hash: '#r=' + id, pathname: '/', search: '' },
        isDoc: () => false, passageDesk: noop, addTab: () => ({}), tabInfo: () => [], noteScroll: noop, paintSteps: noop, shownName: (f) => f.name, savePosition: noop, rested: () => false, letSleep: noop, closeRail: noop, upSay: noop, watchList: () => [], paperLinks: noop, labnext: noop, hasDrafts: () => false, nav: noop, toast: noop, history: { pushState: noop, replaceState: noop } } });
    v.db.files.set(id, new Blob(['x'])); reading(v.app);
    await v.type('471902'); await until(() => v.find('.login'), 'signed out'); await until(() => readers.length || v.find('.login'));
    await new Promise((r) => setTimeout(r, 30)); readers[0]?.drawn(); await new Promise((r) => setTimeout(r, 30));
    assert.equal(v.app.S.reader, null); assert.deepEqual(v.on(), [['login', false]], 'only the sign-in');
    const before = readers.length; await v.type('471902'); await until(() => readers.length > before, 'the paper is opened again'); readers.at(-1).drawn();
    await until(() => v.app.S.reader === readers.at(-1)); assert.ok(v.on().some(([c]) => /reader-host/.test(c)));
    in_ = false; await v.app.me().catch(noop); await until(() => v.find('.login')); assert.deepEqual([v.app.S.reader, v.app.S.readerId, readers.at(-1).gone], [null, null, true]);
  });
  test(at + ' what another window kept while this one stood at its lock is known after the PIN, and nothing of it is written over', async () => {
    let state; const S = () => v.app.S, asked = [];
    const v = await start(dir, { kv: { lockv: await digest('471902'), state: { files: { p: { page: 3, at: 1 } } }, tabs: [{ id: 'p' }] }, online: false, server: () => { throw new TypeError('offline'); },
      modules: { './app-prefs.js': { UI: {}, uiLoad: async () => { asked.push('ui'); }, uiPull: noop, watchSoon: noop }, './app-favs.js': { favLoad: async () => { asked.push('fav'); } } } });
    await until(() => v.drawn.length); asked.length = 0;
    v.db.kv.set('state', state = { files: { p: { page: 7, at: 2 } }, pending: ['p'] }); v.db.kv.set('tabs', [{ id: 'p' }, { id: 'q' }]); v.db.kv.set('index', { folders: [], files: [{ id: 'q', name: '나.pdf' }] }); v.db.files.set('q', new Blob(['x']));
    await v.type('471902'); await until(() => asked.length === 2, 'the choices and the bookmarks are read again');
    assert.deepEqual([S().state, S().tabs.length, S().index.files[0].id, S().cached.has('q')], [state, 2, 'q', true]);
  });
  test(at + ' 한글 documents not saved that this device would not read are not taken for none: read again, with what was written meanwhile', async () => {
    const v = await start(dir, { kv: { 'hwp:draft:a': { bytes: 1, at: 5, name: '첫 글' }, prefs: { lockAfter: 'off' } }, open: true }), S = v.app.S, names = () => [...S.written].map(([k, d]) => [k, d.name]);
    v.db.kv[Symbol.iterator] = () => { throw new Error('unreadable'); };
    await v.app.loadWritten(); assert.equal(S.written.lost, true); S.written.set('new-1', { name: '둘째 글' });
    delete v.db.kv[Symbol.iterator]; await v.app.loadWritten(); assert.deepEqual([names(), S.written.lost], [[['a', '첫 글'], ['new-1', '둘째 글']], undefined]);
  });
  test(at + ' what a screen asks of the server by itself waits for the PIN on its way there, as every other question does', async () => {
    let come, inside = false; const asked = [], store = { get: async (s, k) => (k === 'token' ? 't' : null), put: async () => {} }, navigator = { onLine: true };
    const fetch = async (url, o) => { asked.push([new URL(url).pathname, o.headers.authorization]); return inside ? json({ items: [], ui: {} }) : json({ error: 'app_locked' }, 423); };
    const config = globalThis.SHELF_CONFIG; globalThis.SHELF_CONFIG = { api: 'https://shelf.example', room: '1502' };
    try {
      const api = await loadPart(dir, 'api.js', { store, fetch }), env = { api, store, fetch, navigator, papers: {}, cases: {}, laws: {}, FV: { q: {} } }; await api.loadToken();
      const part = async (file, expose, more = {}) => (await loadPart(dir, file, env, { expose, ...more }))[expose[0]];
      const { uiPush, uiSet } = await loadPart(dir, 'app-prefs.js', { ...env, setTimeout: () => 0, clearTimeout: noop }, { expose: ['uiPush'] }); uiSet('zz', 1);
      const room = (await loadShelf(dir, [], env, { appEnv: { api: { ...api, setSignedOutHandler: noop, setReachHandler: noop, loadToken: () => new Promise(noop) } }, expose: ['roomRequest'], replace: { notebookAllowed: () => true } })).roomRequest;
      const ask = [[await part(['ccnews.js', 'court.js'], ['fetchJson']), 'recent', {}], [await part('adjud.js', ['fetchJson']), 'recent', {}], [await part('nars.js', ['ask']), {}], [await part('laws.js', ['ucGet']), '/ccourt/unconst'], [await part('app-settings.js', ['diagLast'])], [room('evidence')], [uiPush]];
      api.after(new Promise((r) => { come = r; }));
      const all = Promise.all(ask.map(([f, ...a]) => f(...a))); all.catch(noop);
      await new Promise((r) => setTimeout(r, 30)); assert.deepEqual(asked, []);
      inside = true; come(); await all;
      assert.deepEqual(asked.map(([p]) => p).sort(), ['/api/acrc/recent', '/api/ccourt/recent', '/api/ccourt/unconst', '/api/diag/last', '/api/evidence', '/api/nars/reports', '/api/prefs']);
      assert.ok(asked.every(([, by]) => by === 'Bearer t'));
    } finally { globalThis.SHELF_CONFIG = config; }
  });
}

/* ---------- the door of a 연구실: an invitation, a 기기 추가 링크, and what the server says its owner did with it ---------- */
for (const at of ['site/shelf/', '../0608/', '../r/']) {
  const dir = new URL(at, import.meta.url), own = { name: '가상 판결집', home: 'https://home.invalid/', case: 'https://home.invalid/{no}' };
  const R = { api: 'https://shelf.example/r/hqzkwmpt', room: 'hqzkwmpt', no: '0305', name: '연구실 305호', firstPin: true, server: 'https://shelf.example' };
  // (a page at an address: where it went, and what its address became)
  const door = async (hash, server, { kv = { token: null }, config = R, first = '.gate-card', keep = new Map(), state = null, ...more } = {}) => {
    const went = [], notes = [], sent = [], location = { href: 'https://0128.invalid/r/?0305' + hash, origin: 'https://0128.invalid', pathname: '/r/', search: '?0305', hash, assign: (to) => went.push(to), replace: (to) => went.push(to), reload: () => went.push('reload') };
    const history = { state, replaceState: (s, _, to) => { const u = new URL(to, location.href); Object.assign(location, { href: u.href, search: u.search, hash: u.hash }); } };
    const v = await start(dir, { kv, localStorage: keep, first, config: { ...config, met: (id) => notes.push(['met', id]), leave: (d) => notes.push(['leave', d]) }, server: async (path, body) => { if (body) sent.push([path, body]); return server(path, body); }, ...more, modules: { location, history, window: { addEventListener: noop }, ...more.modules } });
    return Object.assign(v, { went, notes, sent, location, text: () => v.find('.login').innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() });
  };
  const words = (d, status) => () => json(d, status);
  test(at + ' no PIN yet: its first PIN is set with the invitation alone, whose code is out of the address before anything looks at it', async () => {
    const free = (path, b) => (path.endsWith('/room') ? json({ pin: false }) : b?.pin ? json({ token: 't', own: false }) : json({ error: 'bad_pin' }, 400));
    const bare = await door('', free); await until(() => /초대 링크로/.test(bare.text()), 'said'); assert.doesNotMatch(bare.text(), /비밀번호 정하기/);
    const v = await door('#i=AbC-9_x', free); await until(() => /비밀번호 정하기/.test(v.text()), 'asked'); assert.equal(v.location.hash, '');
    await v.type('264801'); await until(() => /한 번 더/.test(v.find('.login').innerHTML) || v.find('.gate-s').textContent); await v.type('264801'); await until(() => v.sent.length > 1, 'sent');
    assert.deepEqual(v.sent.map(([path, b]) => [path.replace(/^.*\//, '/'), b.code, b.pin]), [['/setup', 'AbC-9_x', undefined], ['/setup', 'AbC-9_x', '264801']]);
    const dead = await door('#i=AbC-9_x', (path) => (path.endsWith('/room') ? json({ pin: false }) : json({ error: 'invite' }, 403))); await until(() => /쓸 수 없는 초대 링크입니다/.test(dead.text()), 'said as it is opened, before any digit');
    const used = await door('#i=AbC-9_x', (path, b) => (path.endsWith('/room') ? json({ pin: false }) : b?.pin ? json({ error: 'invite' }, 403) : json({ error: 'bad_pin' }, 400))); await until(() => /비밀번호 정하기/.test(used.text()));
    await used.type('264801'); await new Promise((r) => setTimeout(r, 30)); await used.type('264801'); await until(() => /쓸 수 없는 초대 링크입니다/.test(used.text()), 'said');
  });
  test(at + ' the former person at a room that kept its number: told that its user has changed', async () => {
    const v = await door('', words({ pin: false }), { state: { given: true } }); await until(() => /초대 링크로/.test(v.text())); assert.match(v.text(), /사용자가 바뀐 연구실입니다\. 초대 링크로 열어 주세요\./);
  });
  if (at === '../r/') test(at + ' the note of a number that has since gone on to another room: dropped, and the number asked again, the invitation kept', async () => {
    const v = await door('#i=abc', words({ pin: true, no: '0412' }), { first: '' }); await until(() => v.went.length, 'on its way');
    assert.deepEqual([v.notes, v.went, v.location.hash], [[['met', '']], ['reload'], '#i=abc']);
    const known = await door('#i=abc', words({ pin: true, no: '0412' }), { kv: { token: 't', lockv: await digest('264801') }, first: '.lock-wrap' }); await until(() => known.went.length, 'and where this device is signed in to the other one');
    assert.deepEqual([known.notes, known.went, known.location.hash], [[['met', '']], ['reload'], '#i=abc']);
    const same = await door('', words({ pin: true, no: '0305' }), { first: '.pad' }); assert.deepEqual([same.notes, same.went], [[], []]);
  });
  test(at + ' 기기 추가 링크: its code goes with the PIN; one no longer good is left out and the PIN asked for as ever', async () => {
    const v = await door('#d=Link_1', (path, b) => (path.endsWith('/room') ? json({ pin: true }) : b?.link ? json({ error: 'link' }, 403) : json({ token: 't' })), { first: '.pad' });
    assert.equal(v.location.hash, ''); await v.type('264801'); await until(() => v.sent.length > 1, 'twice');
    assert.deepEqual(v.sent.slice(0, 2).map(([, b]) => b.link), ['Link_1', undefined]);
  });
  test(at + ' the owner\'s own 연구실: the server says so at the sign-in, the device remembers it for a start with no line, and forgets it when it is no longer his', async () => {
    const keep = new Map(), v = await door('', (path) => (path.endsWith('/room') ? json({ pin: true }) : json({ token: 't', own: true, judgments: own })), { first: '.pad', keep });
    const at0 = v.app.CONFIG; assert.equal(at0.judgments ?? null, null, 'nothing is said before the sign-in');
    await v.type('264801'); await until(() => v.app.CONFIG.judgments, 'told'); assert.deepEqual(v.app.CONFIG.judgments, own);
    const off = await door('', () => Promise.reject(new TypeError('no line')), { kv: { token: 't', lockv: await digest('264801') }, first: '.lock-wrap', keep, online: false }); assert.deepEqual(off.app.CONFIG.judgments, own);
    const no = await door('', (path) => json(path.endsWith('/room') ? { pin: true } : { token: 't', own: false }), { first: '.pad', keep }); await no.type('264801'); await until(() => keep.get('shelf:own') === 'null' || !keep.get('shelf:own'), 'forgotten'); assert.equal(no.app.CONFIG.judgments, null);
  });
  test(at + ' the day\'s share of searches used up: said once a day, whatever part asked; another refusal is not that', async () => {
    let word = 'rate'; const said = [], v = await door('', (path) => (path.endsWith('/me') ? json({ error: word }, 429) : json({ pin: true })), { kv: { token: 't', prefs: { lockAfter: 'off' } }, first: '.app', modules: { './app-ui.js': { navNow: () => ({}), navHash: () => '#', rid: () => 'r', toast: (t) => said.push(t) } } });
    await until(() => v.drawn.length, 'the shelf'); for (word of ['rate', 'busy', 'busy']) await v.app.me().catch(noop);
    assert.deepEqual(said.filter((t) => /검색할 수 있는/.test(t)), ['오늘 검색할 수 있는 양을 다 썼습니다.']);
  });
  test(at + ' closed by its owner: said, and the sign-in and all that is kept here stay', async () => {
    const kv = { token: 't', lockv: await digest('264801'), index: { folders: [], files: [{ id: 'a' }] } }, v = await door('', words({ error: 'closed' }, 403), { kv, first: '.gate-retry' });
    assert.deepEqual([/닫힌 연구실입니다\./.test(v.text()), v.notes, v.went, v.db.kv.get('token'), v.db.kv.get('index').files.length], [true, [], [], 't', 1]);
    v.find('.gate-retry').onclick(); assert.deepEqual(v.went, ['reload']);
  });
  test(at + ' a sign-in that ended, an error of the server and no answer are none of these: the lock stands as ever', async () => {
    for (const server of [words({ error: 'internal' }, 500), words({ error: 'given' }, 500), () => Promise.reject(new TypeError('no line')), words({ error: 'closed' }, 401), () => new Response('<html>', { status: 404 })]) {
      const v = await door('', server, { kv: { token: 't', lockv: await digest('264801') }, first: '.lock-wrap' }); await until(() => v.asked.length); await new Promise((r) => setTimeout(r, 20));
      assert.deepEqual([!!v.lock(), v.notes, v.went, v.db.kv.get('token')], [true, [], [], 't']);
    }
  });
  test(at + ' given to someone else: only that word starts the leaving of what is here', async () => {
    const until_ = Date.now() + 1e9, told = [];
    await door('', words({ error: 'given', until: until_ }, 401), { kv: { token: 't', lockv: await digest('264801') }, first: '.lock-wrap', modules: { './app-given.js': { given: (u) => told.push(u) } } });
    await until(() => told.length, 'told'); assert.deepEqual(told, [until_]);
  });
  test(at + ' an id the server does not know deletes nothing: the number is asked again', async () => {
    const v = await door('', words({ error: 'unknown' }, 404), { kv: { token: 't', lockv: await digest('264801') }, first: '.lock-wrap' }); await until(() => v.went.length, 'on its way');
    assert.deepEqual([v.notes, v.db.kv.get('token')], [[['met', '']], 't']);
    const { no, server, ...folder } = R, f = await door('', words({ error: 'unknown' }, 404), { config: { ...folder, room: '0608' }, kv: { token: 't', lockv: await digest('264801') }, first: '.lock-wrap' }); await until(() => f.went.length); assert.deepEqual([f.notes, f.went], [[], ['/r/?0608']]);
  });
  const stranger = { ...R, api: '', room: '' };
  test(at + ' a number not met on this device: the server says which room it is, or that there is none; no answer is no "none"', async () => {
    const v = await door('#i=abc', words({ id: 'hqzkwmpt', pin: false }), { config: stranger, first: '.login' }); await until(() => v.went.length, 'met');
    assert.deepEqual([v.asked, v.notes, v.location.hash], [['/lab/no/0305'], [['met', 'hqzkwmpt']], '#i=abc'], 'the code goes on with it');
    const f = await door('', words({ id: '0608', at: '/0608/', pin: true }), { config: { ...stranger, no: '0608' }, first: '.login' }); await until(() => f.went.length); assert.deepEqual([f.went, f.notes], [['/0608/'], []]);
    const none = await door('', words({ error: 'unknown' }, 404), { config: stranger, first: '.login' }); await until(() => /없는 연구실입니다\./.test(none.text()), 'said'); none.find('.gate-retry').onclick(); assert.deepEqual(none.went, ['/ko/']);
    for (const server of [words({ error: 'internal' }, 500), () => Promise.reject(new TypeError('no line')), words({ error: 'not_found' }, 404)]) { const x = await door('', server, { config: stranger, first: '.login' }); await until(() => /다시 불러오기/.test(x.find('.login').innerHTML), 'a way on'); assert.doesNotMatch(x.text(), /없는/); }
  });
}
