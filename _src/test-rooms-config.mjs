// 방별 설정은 _src/rooms.json 한 곳(호수마다 폴더가 없는 새 연구실은 모두 /r/ 하나이고, 어느 방인지는 주소가 말한다): 각 방의 config.js 는 거기서 만들어지고(sync-research.py), app.js 는 방 번호 대신 그 설정을 읽는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { loadShelf } from './lib-module-harness.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const rooms = JSON.parse(read('./rooms.json'));
const digest = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);

// a page's storage, as the browser has it (one origin: every room's keys side by side)
function page(configJs, { data = new Map(), address = '/', answer = () => new Promise(() => {}) } = {}) {
  class Storage {
    getItem(k) { return data.has(String(k)) ? data.get(String(k)) : null; }
    setItem(k, v) { data.set(String(k), String(v)); }
    removeItem(k) { data.delete(String(k)); }
    key(i) { return [...data.keys()][i] ?? null; }
    clear() { data.clear(); }
    get length() { return data.size; }
  }
  const opened = [];
  class IDBFactory { open(name) { opened.push(name); return {}; } deleteDatabase(name) { opened.push('-' + name); return { set onsuccess(f) { queueMicrotask(f); } }; } }
  const ctx = { Storage, IDBFactory, Proxy, Reflect, Object };
  const url = new URL(address, 'https://0128.kr'), head = {}, asked = [], went = [], emptied = [];
  ctx.window = ctx;
  ctx.localStorage = new Storage();
  ctx.location = { origin: url.origin, search: url.search, hash: url.hash, replace: (to) => went.push(to) };
  ctx.history = { state: null, replaceState: (s, t, to) => { const at = new URL(to, url); ctx.location.search = at.search; ctx.location.hash = at.hash; } };
  ctx.document = { title: '', documentElement: { style: { setProperty: (k, v) => { head[k] = v; }, removeProperty: (k) => { delete head[k]; } } }, querySelector: (q) => ({ setAttribute: (k, v) => { head[q] = v; } }) };
  ctx.Image = class { set src(u) { ctx.plate = this; this.at = u; } };
  ctx.caches = { delete: async (n) => { emptied.push(n); return true; } };
  ctx.indexedDB = new IDBFactory();
  ctx.fetch = async (u) => { asked.push(u); const [status, d] = await answer(u); return { ok: status === 200, status, json: async () => { if (d === undefined) throw new SyntaxError('no words'); return d; } }; };
  vm.createContext(ctx);
  vm.runInContext(configJs, ctx);
  return { ctx, data, opened, idb: new IDBFactory(), head, asked, went, emptied };
}

for (const r of rooms.rooms) {
  test(r.dir + ': config.js is made from rooms.json and its address follows its content', () => {
    const js = read('../' + r.dir + '/config.js');
    const { ctx, data, opened, idb } = page(js);
    const c = ctx.window.SHELF_CONFIG;
    assert.equal(c.api, r.api);
    assert.equal(c.room, r.room);
    assert.equal(c.name, r.name);
    assert.equal(!!c.firstPin, !!r.firstPin);
    assert.equal(!!c.kci, !!r.kci);
    assert.match(read('../' + r.dir + '/index.html'), new RegExp('<script src="config\\.js\\?v=' + digest(js) + '"></script>'));
    // the keys this room's data was saved under before (r0608: in 608호, none in 1502호) are the ones it reads now
    ctx.window.localStorage.setItem('shelf.src', 'law');
    ctx.window.localStorage.setItem('shelf.lastN', '3');
    idb.open('shelf', 3);
    const pre = r.storage || '';
    assert.deepEqual([...data.keys()].sort(), [pre + 'shelf.lastN', pre + 'shelf.src']);
    assert.deepEqual(opened, [pre + 'shelf']);
    assert.equal(ctx.window.localStorage.getItem('shelf.src'), 'law');
  });
}

test('the main room is the source copy, and the app asks the settings, not the room number', () => {
  const main = rooms.rooms.find((r) => r.room === rooms.main);
  assert.equal(read('./site/shelf/config.js'), read('../' + main.dir + '/config.js'));
  for (const dir of ['./site/shelf', ...rooms.rooms.map((r) => '../' + r.dir)]) {
    const app = read(dir + '/app.js');
    assert.doesNotMatch(app, /ROOM\s*===?\s*['"]\d+['"]/, dir);
    assert.match(app, /const CONFIG = globalThis\.SHELF_CONFIG \|\| \{\};[^]*const LOCAL_KCI = !!CONFIG\.kci;/, dir);
  }
});

/* ---------- /r/: one app for every 연구실 made later. The number is a label; the room is the id the server gave it ---------- */
const ANY = read('../r/config.js'), API = rooms.any.api, ID = 'hqzkwmpt', met = (more = {}) => new Map(Object.entries({ 'room:0305': ID, ...more }));
const settled = () => new Promise((ok) => setTimeout(ok, 5));

test('/r/ the number in the address is the room: three digits or four, whatever a messenger adds behind it, and none goes to the list', () => {
  for (const [address, no, name] of [['/r/?0305', '0305', '연구실 305호'], ['/r/?305', '0305', '연구실 305호'], ['/r/?1203', '1203', '연구실 1203호'], ['/r/?0305&utm_source=talk', '0305', '연구실 305호'], ['/r/?0305=', '0305', '연구실 305호']]) {
    const { ctx, went } = page(ANY, { address: address + '#i=abc' }), c = ctx.SHELF_CONFIG;
    assert.deepEqual([c.no, c.name, c.api, c.room, went], [no, name, '', '', []], address);
    assert.equal(ctx.location.search + ctx.location.hash, '?' + no + '#i=abc', address);
  }
  for (const address of ['/r/', '/r/?', '/r/?12', '/r/?12345', '/r/?shared=1', '/r/?fbclid=0305']) assert.deepEqual(page(ANY, { address }).went, ['/ko/'], address);
  const main = page(ANY, { address: '/r/?1502' }); assert.deepEqual([main.went, main.ctx.SHELF_CONFIG.no], [['/1502/'], '']);   // (it has a folder of its own, and is no room of the list)
});
test('/r/ a room met on this device: its own address of the server, its own storage, and its name and icon in the head before the first drawing', () => {
  const { ctx, data, opened, idb, head, asked } = page(ANY, { address: '/r/?0305', data: met() }), at = API + '/r/' + ID;
  assert.deepEqual([ctx.SHELF_CONFIG.api, ctx.SHELF_CONFIG.room, ctx.document.title, asked], [at, ID, '연구실 305호', []]);
  assert.deepEqual(head, { 'meta[name=apple-mobile-web-app-title]': '연구실 305호', 'link[rel=manifest]': at + '/app.webmanifest', 'link[rel=apple-touch-icon]': at + '/apple-touch-icon.png', 'link[rel=icon]': at + '/favicon-32.png', '--room-icon': `url("${at}/icon-192.png")` });
  assert.equal(ctx.plate.at, at + '/icon-192.png'); ctx.plate.onerror(); assert.equal(head['--room-icon'], undefined, 'a picture that does not come leaves the app\'s own');
  ctx.localStorage.setItem('shelf.src', 'law'); idb.open('bookshelf', 3);
  assert.deepEqual([[...data.keys()], opened], [['room:0305', `r${ID}:shelf.src`], [`r${ID}:bookshelf`]]);
  // (another person under the same number is another id: nothing of the one before is seen)
  data.set('room:0305', 'bbbbbbbb'); assert.equal(page(ANY, { address: '/r/?0305', data }).ctx.localStorage.getItem('shelf.src'), null);
  for (const bad of ['0608', '../x', 'ABCDEFGH', 'abcdefghi']) assert.equal(page(ANY, { address: '/r/?0305', data: new Map([['room:0305', bad]]) }).ctx.SHELF_CONFIG.api, '', bad);
});
test('/r/ every place the number stands follows it: the name, the page\'s own address, the inbox by the id, the names of backups', async () => {
  const was = globalThis.SHELF_CONFIG;
  try {
    for (const [address, dir, want] of [['/r/?0305', 'r', { name: '연구실 305호', NO: '0305', url: 'https://0128.kr/r/?0305', inbox: 'shelf-inbox:https://0128.kr/r/' + ID }], ['/0608/', '0608', { name: '연구실 608호', NO: '0608', url: 'https://0128.kr/0608/', inbox: 'shelf-inbox:https://0128.kr/0608/' }]]) {
      globalThis.SHELF_CONFIG = page(read(`../${dir}/config.js`), { address, data: met() }).ctx.SHELF_CONFIG;
      const app = await loadShelf(new URL(`../${dir}/`, import.meta.url), [], { location: new URL(address + '#cases=비례', 'https://0128.kr') }, { expose: ['APP_NAME', 'homeUrl', 'INBOX', 'NO'] });
      assert.deepEqual({ name: app.APP_NAME, NO: app.NO, url: app.homeUrl(), inbox: app.INBOX() }, want);
    }
  } finally { globalThis.SHELF_CONFIG = was; }
  assert.match(read('../r/app-memo-files.js'), /`메모-\$\{NO\}-/); assert.match(read('../r/app-settings.js'), /writeText\(homeUrl\(\)\)/);
  // no number stands in the page that all of them share
  assert.doesNotMatch(read('../r/index.html'), /\d{3,4}호/);
});
test('/r/ holds no copy of the data or of the PDF engine: both are read from 1502\'s folder', () => {
  assert.deepEqual(readdirSync(new URL('../r/', import.meta.url), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name), []);
  assert.match(read('../r/pdfkit.js'), /'\.\.\/1502\/vendor\//); assert.doesNotMatch(read('../r/sw.js'), /VENDOR_CORE/);   // (0128.kr 의 worker 는 이제 해제만 한다: 엔진을 여기 두지 않는다)
});

test('a number typed after 0128.kr/ goes to its 연구실 with the invitation behind it; any other missing address stays the page it is', () => {
  const script = /<script>([^]*?)<\/script>/.exec(read('../404.html'))[1];
  const from = (pathname, hash = '') => { const went = []; vm.runInNewContext(script, { location: { pathname, hash, replace: (to) => went.push(to) } }); return went; };
  assert.deepEqual([from('/305'), from('/0305/', '#i=x'), from('/1203')], [['/r/?305'], ['/r/?0305#i=x'], ['/r/?1203']]);
  for (const p of ['/12', '/12345', '/305/x', '/log/305', '/3o5']) assert.deepEqual(from(p), [], p);
});

/* ---------- a room given to someone else: its copies here go only on the server's own word, 'given' ---------- */
const DAY = 86400000, mine = { 'r0608:shelf.src': 'law', 'r0608:shelf:own': '{}' }, others = { 'shelf.src': 'x', 'log:s': '1' };
const next = async (day, answer, more = {}) => {   // (the next room opened on the device after 0608 wrote down that it may go)
  const p = page(ANY, { address: '/r/?0305', data: met({ ...mine, ...others, 'left:0608': String(day), ...more }), answer: async () => { if (answer === 'cut') throw new TypeError('no line'); return answer; } }); await settled(); return p;
};
const here = (p) => ({ copies: [...p.data.keys()].filter((k) => k.startsWith('r0608:')).length, note: p.data.get('left:0608') ?? null, bases: p.opened, inbox: p.emptied });
test('given to someone else, and nothing left to keep: the next room opened here asks the server once more, and that room\'s copies are gone — and no other\'s', async () => {
  const p = await next(0, [401, { error: 'given', until: Date.now() + 30 * DAY }]);
  assert.deepEqual(p.asked, [API + '/r/0608/api/room']);
  assert.deepEqual(here(p), { copies: 0, note: null, bases: ['-r0608:bookshelf'], inbox: ['shelf-inbox:https://0128.kr/0608/'] });
  for (const k of Object.keys(others)) assert.equal(p.data.get(k), others[k], k);
  const q = await next(0, [401, { error: 'given', until: 1 }], { ['r' + 'x'.repeat(8) + ':a']: '1', ['left:' + 'x'.repeat(8)]: '0' }); assert.ok(q.emptied.includes('shelf-inbox:https://0128.kr/r/xxxxxxxx'));
});
test('no other word, and no answer, deletes anything: a sign-in that ended, an error, a page of someone\'s own in between, closed, not found', async () => {
  for (const answer of ['cut', [401, { error: 'auth' }], [500, { error: 'internal' }], [500, { error: 'given' }], [401, undefined], [403, { error: 'closed' }], [404, { error: 'unknown' }]]) assert.deepEqual(here(await next(0, answer)), { copies: 2, note: '0', bases: [], inbox: [] }, JSON.stringify(answer));
  assert.deepEqual(here(await next(0, [200, { pin: true }])), { copies: 2, note: null, bases: [], inbox: [] }, '되돌리기: it is that person\'s again');
});
test('what may still come back or was not sent stays until the server\'s day for it, and goes then', async () => {
  const until = Date.now() + 30 * DAY;
  const p = await next(until, [401, { error: 'given', until }]); assert.deepEqual([p.asked, here(p).copies], [[], 2]);
  const q = await next(Date.now() - DAY, [401, { error: 'given', until }]); assert.deepEqual(here(q), { copies: 2, note: String(until), bases: [], inbox: [] });
  assert.equal(here(await next(Date.now() - DAY, [401, { error: 'given', until: Date.now() - DAY }])).copies, 0);
  assert.deepEqual((await next(0, [401, { error: 'given', until: 1 }], { ['left:' + ID]: '0' })).asked, [API + '/r/0608/api/room'], 'the room that is open is never swept under itself');
});
test('a room writes down that it may go, and a number no longer met; 1502 has no such way at all, and /search/ neither', () => {
  const p = page(read('../0608/config.js'), { address: '/0608/' }); p.ctx.SHELF_CONFIG.leave(0); assert.deepEqual([...p.data], [['left:0608', '0']]);
  const q = page(ANY, { address: '/r/?0305', data: met() }); q.ctx.SHELF_CONFIG.leave(5); assert.deepEqual([...q.data], [['left:' + ID, '5']]);
  const m = page(ANY, { address: '/r/?0305' }); m.ctx.SHELF_CONFIG.met(ID); assert.deepEqual([...m.data], [['room:0305', ID]]);
  for (const f of ['../1502/config.js', '../search/index.html']) assert.doesNotMatch(read(f), /'left:'/, f);
});
test('a room put on a home screen or a computer takes the kinds of file the source says, under its own name and at its own address', () => {
  const app = (text) => { const { id, name, short_name, start_url, scope, ...rest } = JSON.parse(text.replace(/\?v=\w+/g, '')); return [{ id, name, short_name, start_url, scope }, rest]; };
  const [, want] = app(read('./site/shelf/manifest.webmanifest'));
  assert.ok(want.file_handlers.length && want.share_target.params.files[0].accept.includes('.hwpx'));
  for (const r of rooms.rooms) {
    const [own, rest] = app(read(`../${r.dir}/manifest.webmanifest`)), name = `연구실 ${+r.room}호`, at = r.dir === rooms.main ? './' : `/${r.dir}/`;
    assert.deepEqual(rest, want, r.dir);
    assert.deepEqual(own, { id: at, name, short_name: name, start_url: at, scope: at });
  }
});
