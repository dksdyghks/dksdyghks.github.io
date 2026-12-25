// 연구실 (0128.kr/lab/): the page of all rooms is made from _src/rooms.json, the Korean menu leads to it, and its owner makes, changes
// and closes rooms there. The owner's side is tried in a browser (where Playwright is installed) on the real server over a made-up
// bucket, all of it inside this process: no request leaves the machine.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MockR2 } from './site/shelf-server/mock.mjs';
import worker from './site/shelf-server/worker.js';

const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), read = (p) => readFileSync(at(p), 'utf8');
const links = (html) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, a, t]) => [/href="([^"]*)"/.exec(a)[1], t.replace(/<[^>]+>/g, '')]);

test('lab/ is what its source and rooms.json make (else: python3 -B _src/site/make_lab.py)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lab-'));
  try {
    execFileSync('python3', ['-B', '-c', 'import sys, pathlib; sys.path.insert(0, sys.argv[1]); import make_lab; make_lab.build(pathlib.Path(sys.argv[2]))', at('_src/site'), dir]);
    for (const f of ['index.html', 'own.js', 'own.css']) assert.equal(read('lab/' + f), readFileSync(join(dir, 'lab', f), 'utf8'), f);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the page has one line for each room of rooms.json, in its order, and each leads to a room that is there', () => {
  const { rooms } = JSON.parse(read('_src/rooms.json')), html = read('lab/index.html');
  const lines = links(html.slice(html.indexOf('<ol>'), html.indexOf('</ol>')));
  assert.deepEqual(lines, rooms.map((r) => ['/' + r.dir + '/', Number(r.room) + '호']));
  for (const [href] of lines) assert.ok(existsSync(at(href + 'index.html')), href);
});

// (a room put on a home screen has its own folder, worker and manifest: this page has none that could reach them)
test('the page is drawn from itself alone, installs nothing, and stays out of the search engines', () => {
  const html = read('lab/index.html');
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /rel="(?:stylesheet|manifest)"|\bsrc=|url\((?!["']?data:)|<!--/);
  assert.doesNotMatch(read('sitemap.xml'), /\/lab\//);
});

for (const page of ['index.html', 'ko/index.html']) test(page + ': 연구실 stands at the left of LOG in the Korean menu only', () => {
  const [ko, en] = [/<nav class="links" aria-label="목차">.*?<\/nav>/s, /<nav class="links" aria-label="Contents">.*?<\/nav>/s].map((re) => links(re.exec(read(page))[0]));
  assert.deepEqual(ko.slice(-2), [['/lab/', '연구실'], ['/log/', 'LOG']]);
  assert.ok(en.every(([href]) => href.startsWith('#')));
});

// A phone's menu row, by its measures at 384px (left, width): where it comes to rest as each section is read
const ROW = [['학력', 0, 48], ['경력', 50, 48], ['연구논문', 100, 72], ['연구과제', 174, 72], ['발표·토론', 248, 74], ['수상', 324, 48], ['연구실', 375, 60, 1], ['LOG', 437, 53, 1]];
for (const file of ['_src/site/script.js', 'index.html', 'ko/index.html']) test(file + ': with the last section 연구실 and LOG stand whole on a phone; every other section keeps the middle', () => {
  const src = read(file), mark = /function mark\(v\) \{[\s\S]*?\n *ends\(links\);\n *\}/.exec(src)[0];
  const rest = (row, on) => {
    const as = row.map(([, offsetLeft, offsetWidth, away]) => ({ offsetLeft, offsetWidth, classList: { contains: (c) => c === 'nav-ext' && !!away } }));
    as.forEach((a, i) => { a.nextElementSibling = as[i + 1] || null; });
    const [, left, width] = row.at(-1), links = { clientWidth: 243, scrollWidth: left + width - 1, scrollLeft: 0, scrollTo(o) { this.scrollLeft = o.left; } };
    links.querySelector = (s) => (s === '.ind' ? { style: {} } : as[row.findIndex(([w]) => w === on)]);
    Function('seen', 'ends', 'matchMedia', mark + '\nreturn mark;')(() => true, () => {}, () => ({ matches: false }))({ querySelector: () => links });
    return [links.scrollLeft, links.scrollWidth - links.clientWidth];
  };
  assert.deepEqual(rest(ROW, '수상'), [246, 246]);
  for (const [word, x] of [['학력', 0], ['연구논문', 14.5], ['연구과제', 88.5], ['발표·토론', 163.5]]) assert.equal(rest(ROW, word)[0], x);
  assert.deepEqual(rest(ROW.slice(0, 6), '연구논문')[0], 14.5);   // (a menu without the two, as the English one)
});

const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (...hex) => { const [a, b] = hex.map((h) => lum([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)))).sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };

test('연구실 and LOG are legible on the menu bar once it has shrunk (its grey: about #E7E7E6), in all three places', () => {
  for (const file of ['_src/site/style.css', 'index.html', 'ko/index.html']) {
    const gold = /\.links a\.nav-ext, \.stk \.nav:not\(\.sm\) \.links a\.nav-ext \{ color: (#[0-9A-F]{6}); \}/.exec(read(file))[1];
    assert.ok(contrast(gold, '#E7E7E6') >= 4.5, file);
  }
});

test('lab/: the way back can be called by what is seen, the ring is seen, and a focused room does not stop under the bar', () => {
  const [, name, seen] = /<a class="home" href="\/ko\/" aria-label="([^"]*)">(.*?)<\/a>/.exec(read('lab/index.html')), css = read('_src/site/lab/lab.css');
  for (const word of seen.replace(/<[^>]+>/g, ' ').match(/[0-9가-힣]+/g)) assert.ok(name.includes(word), word);
  assert.ok(contrast(/:focus-visible \{ outline: 2px solid (#[0-9A-F]{6})/.exec(css)[1], '#FAF8F4') >= 3);
  assert.match(css, /html \{[^}]*scroll-padding-top: calc\(92px/);
});

test('the owner\'s side has the pad and the colours of the 연구실', () => {
  const pad = (f) => /function wirePad\([\s\S]*?\n\}\n/.exec(read(f))[0], colours = (f) => Object.fromEntries([...read(f).matchAll(/(--n-[\w-]+): ?([^;]+);/g)].map((m) => [m[1], m[2].replace(/\s/g, '')]).reverse());   // (the first said: :root's)
  assert.equal(pad('_src/site/lab/own.js'), pad('_src/site/shelf/app.js'));
  const app = colours('_src/site/shelf/app.css'); app['--n-acc'] ||= app['--n-pri'];
  for (const [name, value] of Object.entries(colours('_src/site/lab/own.css'))) assert.equal(value, app[name], name);
});

/* ---------- in a browser ---------- */
const chromium = [import.meta.url, join(process.execPath, '../../lib/node_modules/')].map((from) => { try { return createRequire(from)('playwright').chromium; } catch { return null; } }).find((c) => c && existsSync(c.executablePath()));
const PIN = '739164', API = JSON.parse(read('_src/rooms.json')).rooms[0].api, HOME = 'https://0128.kr', GB = 1024 ** 3;
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2' };
let browser; after(() => browser?.close());

// a server with a bucket of its own; ask: what a page or a person asks it; cut: what of it is lost on the way
async function lab(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lab-')), sha = (s) => createHash('sha256').update(s).digest('hex'), bucket = new MockR2(dir), late = [];
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { BUCKET: bucket, ALLOWED_ORIGINS: HOME, PEPPER: 'p', PIN_HASH: sha('p:' + PIN) }, w = { bucket, asked: [], cut: () => '' };
  w.send = async (req) => { const res = await worker.fetch(req, env, { waitUntil: (p) => late.push(p) }), body = Buffer.from(await res.arrayBuffer()); await Promise.allSettled(late.splice(0)); return { status: res.status, headers: Object.fromEntries(res.headers), body }; };
  w.ask = async (method, path, body, key = '') => JSON.parse((await w.send(new Request(API + path, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: body && JSON.stringify(body) }))).body);
  w.own = async (method, path, body) => w.ask(method, '/api/lab/rooms' + path, body, (w.key ||= (await w.ask('POST', '/api/lab/open', { pin: PIN })).key));
  w.room = async (no) => { const { id, link } = await w.own('POST', '', { no }); const { token } = await w.ask('POST', `/r/${id}/api/setup`, { pin: '482957', device: '기기', code: link.split('#i=')[1] }); return { id, token }; };
  w.space = (of) => bucket.put('lab/space.json', JSON.stringify({ of: Object.fromEntries(Object.entries(of).map(([id, own]) => [id, { own, all: own, at: 1 }])) }));
  w.numbers = async () => (await w.own('GET', '')).rooms.map((x) => x.no);
  return w;
}
async function visit(t, w, owner, server = true) {
  browser ||= await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'] });
  const c = await browser.newContext({ viewport: { width: 390, height: 840 }, locale: 'ko-KR', serviceWorkers: 'block' }), p = await c.newPage(); t.after(() => c.close());
  p.setDefaultTimeout(8000);
  if (owner) await c.addInitScript(() => sessionStorage.setItem('lab:tools', '1'));
  await c.route('**/*', async (r) => {
    const q = r.request(), u = new URL(q.url()), f = at(u.pathname.slice(1) + (u.pathname.endsWith('/') ? 'index.html' : ''));
    if (u.protocol === 'data:') return r.continue();
    w.asked.push(`${q.method()} ${u.pathname}`);
    if (u.origin === HOME) return r.fulfill(existsSync(f) ? { body: readFileSync(f), contentType: TYPES[extname(f)] } : { status: 404, body: '' });
    const cut = w.cut(q.method(), u.pathname);
    if (u.origin !== API || !server || cut === 'before') return r.abort();
    const res = await w.send(new Request(q.url(), { method: q.method(), headers: await q.allHeaders(), body: q.postDataBuffer() || undefined }));
    return cut ? r.abort() : r.fulfill(w.says && u.pathname === '/api/lab' ? { ...res, body: w.says } : res);
  });
  await p.goto(HOME + '/lab/');
  p.lines = () => p.$$eval('main:last-of-type li b', (all) => all.map((b) => b.textContent));
  p.links = () => p.$$eval('ol a', (all) => all.map((a) => a.getAttribute('href')));
  p.type = async (digits) => { for (const d of digits) await p.keyboard.press(d); };
  p.enter = async () => { await p.waitForSelector('dialog.gate'); await p.type(PIN); await p.waitForSelector('.ours li'); };
  p.menu = async (no, word) => { await p.getByRole('button', { name: no + '호 메뉴', exact: true }).click(); if (word) await p.getByRole('menuitem', { name: word }).click(); return p.$$eval('[role=menuitem]', (all) => all.map((b) => b.textContent)); };
  p.link = async () => { await p.waitForSelector('.step.on .copy:enabled'); return p.locator('.step.on input').inputValue(); };
  return p;
}
const web = (name, go) => test(name, { skip: !chromium && 'no browser here' }, go);

web('a visitor sees the rooms as they are now: a new number in the place of the one given up, a new room below, a closed one gone', async (t) => {
  const w = await lab(t), was = await w.own('POST', '/0224/user', { pin: PIN, no: '412', empty: true });
  await w.ask('POST', `/r/${was.id}/api/setup`, { pin: '482957', device: '기기', code: was.link.split('#i=')[1] });
  await w.room('0305'); const shut = await w.room('0711'); await w.own('POST', `/${shut.id}/close`);
  const p = await visit(t, w);
  await p.waitForFunction(() => document.querySelectorAll('li').length === 4);
  assert.deepEqual([await p.lines(), await p.links()], [['1502', '608', '412', '305'], ['/1502/', '/0608/', '/r/?0412', '/r/?0305']]);
  assert.deepEqual([...new Set(w.asked)].sort(), ['GET /api/lab', 'GET /lab/']);
  await p.goto('about:blank'); w.cut = () => 'before'; await p.goto(HOME + '/lab/', { waitUntil: 'commit' });   // (next time: at once, whether or not the server answers)
  await p.waitForSelector('ol'); assert.deepEqual(await p.lines(), ['1502', '608', '412', '305']);
  await w.own('POST', '/0608/close'); w.cut = () => ''; await p.reload(); await p.waitForFunction(() => document.querySelectorAll('li').length === 3); assert.deepEqual(await p.lines(), ['1502', '412', '305']);
});
web('a visitor keeps the page\'s own lines when the server does not answer, or not as expected', async (t) => {
  for (const says of ['', 'x', '{}', '{"rooms":["0608","0305"]}', '{"rooms":[{"no":"0305","at":"https://example.org/"}]}', null]) {
    const w = await lab(t); w.says = says; const p = await visit(t, w, false, says !== null);
    await p.waitForTimeout(150); assert.deepEqual(await p.lines(), ['1502', '608', '224'], String(says));
  }
});

web('the owner enters with 1502\'s PIN and sees how full each room is; 1502 has no menu; nothing of 1502 is made on the device', async (t) => {
  const w = await lab(t), { id } = await w.room('0305'); await w.space({ 1502: 2 * GB, [id]: 1.5 * GB });
  const p = await visit(t, w, true); await p.waitForSelector('dialog.gate'); assert.equal(await p.locator('li:visible').count(), 0);
  await p.type('111111'); await p.waitForSelector('.say.err'); assert.match(await p.textContent('.say'), /^비밀번호가 다릅니다 · \d번 남음$/);
  await p.enter();
  assert.deepEqual(await p.$$eval('.ours ol li:not(.new)', (all) => all.map((l) => [l.textContent, !!l.querySelector('.more')])), [['1502호2GB / 5GB · 내 연구실', false], ['608호0MB / 5GB · 내 연구실', true], ['224호0MB / 5GB · 내 연구실', true], ['305호1.5GB / 5GB', true]]);
  assert.deepEqual(await p.evaluate(async () => (await indexedDB.databases()).map((d) => d.name)), []);
  // the key lives in the page alone, and ends
  await w.bucket.delete((await w.bucket.list({ prefix: 'auth/lab/' })).objects.map((o) => o.key));
  await p.menu(305, '기기 추가 링크'); await p.waitForSelector('dialog.gate'); assert.equal(await p.textContent('.gate .say'), '오래 열어 두어 다시 잠갔습니다');
  await p.keyboard.press('Escape'); await p.waitForSelector('dialog.gate', { state: 'detached' }); assert.equal(await p.evaluate(() => sessionStorage.getItem('lab:tools')), null);
  assert.deepEqual(await p.lines(), ['1502', '608', '224', '305']);
});

web('a device signed in to 1502 says so with the PIN, so that a stranger\'s wrong tries do not hold it up; its store stays as it was', async (t) => {
  const w = await lab(t), { token } = await w.ask('POST', '/api/login', { pin: PIN, device: '기기' }), p = await visit(t, w);
  const store = (value) => p.evaluate((v) => new Promise((done) => { const q = indexedDB.open('bookshelf', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const kv = q.result.transaction('kv', 'readwrite').objectStore('kv'), g = v ? kv.put(v, 'token') : kv.get('token'); g.onsuccess = () => { q.result.close(); done(g.result); }; }; }), value);
  await store(token); await p.evaluate(() => sessionStorage.setItem('lab:tools', '1')); await p.reload();
  const [asked] = await Promise.all([p.waitForRequest(/\/api\/lab\/open$/), p.enter()]);
  assert.equal(await asked.headerValue('authorization'), 'Bearer ' + token); assert.equal(await store(), token);
});

web('224호 becomes the owner\'s 412호: asked first, with the PIN, never at the first touch; its icons are of its number; and it can be taken back', async (t) => {
  const w = await lab(t); await w.room('0305'); const p = await visit(t, w, true); await p.enter();
  assert.deepEqual(await p.menu(224), ['기기 추가 링크', '호수·사용자 바꾸기', '연구실 닫기']);
  await p.getByRole('menuitem', { name: '바꾸기' }).click(); const ok = p.getByRole('button', { name: '비우고 바꾸기' }), pad = p.locator('.pin .pad');
  await ok.click(); assert.ok(!(await pad.isVisible()));   // (within its first second)
  await p.waitForTimeout(1000);
  for (const [no, says] of [['60', '숫자 3~4자리로 적어 주세요'], ['305', '이미 있는 호수입니다'], ['1502', '이미 있는 호수입니다']]) { await p.fill('[name=no]', no); await ok.click(); assert.equal(await p.textContent('form .say'), says); }
  await p.getByText('내가 쓰는 연구실').click(); const size = () => p.locator('dialog').boundingBox(), first = await size();
  await p.click('[name=no]'); await p.type('412'); await ok.click(); await pad.waitFor();   // (typed over the old number, wherever the field was touched)
  assert.equal(await p.textContent('.pin h2'), '224호 → 412호 · 내 연구실');
  await p.type('000000'); await p.waitForSelector('.pin .say.err'); assert.deepEqual(await w.numbers(), ['0608', '0224', '0305']);
  await p.type(PIN); assert.match(await p.link(), /^https:\/\/0128\.kr\/r\/\?0412#i=[\w-]+$/); assert.deepEqual(await p.$$eval('.step.on .main', (all) => all.map((b) => b.textContent)), ['열기']); assert.deepEqual(await size(), first);
  const now = await w.own('GET', ''), row = now.rooms.find((x) => x.no === '0412'); assert.deepEqual([row.own, row.state, now.left[0].no], [true, 'invited', '0224']);
  const icon = async (name) => (await w.bucket.get(`lab/icon/${row.id}/${name}`)).arrayBuffer().then(Buffer.from);
  for (const [name, side] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512], ['apple-touch-icon.png', 180], ['favicon-32.png', 32]]) assert.equal((await icon(name)).readUInt32BE(16), side);
  await p.getByRole('button', { name: '닫기', exact: true }).click(); await p.waitForFunction(() => document.querySelector('.ours').textContent.includes('비운 연구실'));
  await p.menu(224, '되돌리기'); await p.waitForTimeout(1050); await p.getByRole('button', { name: '되돌리기' }).click();
  await p.waitForSelector('.ours section', { state: 'detached' }); assert.deepEqual((await w.numbers()).sort(), ['0224', '0305', '0608']);
});

web('바꾸기 on a page grown old: a room someone has entered meanwhile is not emptied with "nobody has"; said, and asked anew', async (t) => {
  const w = await lab(t), { id, link } = await w.own('POST', '', { no: '0305' }), p = await visit(t, w, true); await p.enter();
  await p.menu(305, '바꾸기'); assert.match(await p.textContent('form .why'), /아무도 들어오지 않은/);
  await w.ask('POST', `/r/${id}/api/setup`, { pin: '482957', device: '기기', code: link.split('#i=')[1] });
  await p.click('[name=no]'); await p.type('412'); await p.keyboard.press('Enter'); assert.equal(await p.textContent('.pin h2'), '305호 → 412호 · 새 사용자'); await p.type(PIN);
  await p.waitForSelector('.toast'); assert.equal(await p.textContent('.toast'), '그사이 사용자가 들어온 연구실입니다'); assert.equal(await p.locator('dialog').count(), 0);
  assert.deepEqual(await w.numbers(), ['0608', '0224', '0305']); await p.waitForFunction(() => !document.querySelector('.ours').textContent.includes('초대 중'));
  await p.menu(305, '바꾸기'); assert.match(await p.textContent('form .why'), /305호를 비우고/);
});

web('a new link says that the one before is dead, and the way in stands ready from the start; a room given up says when there is no way back', async (t) => {
  const w = await lab(t); await w.own('POST', '', { no: '0305', own: true }); const next = await w.own('POST', '/0224/user', { pin: PIN, no: '0412', empty: true });
  const p = await visit(t, w, true); await p.enter(); const gone = () => p.textContent('.ours section li p').then((s) => s.replace(/\s/g, ' '));
  assert.equal(await gone(), '0MB · 30일 뒤 삭제');
  await p.menu(305, '새 초대 링크'); const go = await p.locator('.step.on .go').isVisible(); await p.link();
  assert.match(await p.textContent('.why'), /앞에 만든 링크는 이제 쓸 수 없습니다\.$/); assert.deepEqual([go, await p.$$eval('.step.on .main', (all) => all.map((b) => b.textContent))], [true, ['열기']]);
  await p.keyboard.press('Escape'); await w.ask('POST', `/r/${next.id}/api/setup`, { pin: '482957', device: '기기', code: next.link.split('#i=')[1] });
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForFunction(() => document.querySelector('.ours section').textContent.includes('없음'));
  assert.equal(await gone(), '0MB · 30일 뒤 삭제 · 되돌릴 수 없음'); assert.deepEqual(await p.menu(224), ['지금 삭제']);
  // a new room: the window keeps its size from the number to the link
  await p.keyboard.press('Escape'); await p.getByRole('button', { name: '새 연구실 만들기' }).click(); const size = () => p.locator('dialog').boundingBox(), first = await size();
  await p.fill('[name=no]', '711'); await p.keyboard.press('Enter'); await p.link(); assert.deepEqual(await size(), first);
});

web('a room\'s picture drawn here is the one its number had', async (t) => {
  const p = await visit(t, await lab(t), true); await p.waitForSelector('dialog.gate');
  const far = await p.evaluate(async () => {
    const { plates } = await import(performance.getEntriesByType('resource').map((x) => x.name).find((n) => n.includes('own.js'))), all = await plates('0608'), out = {};
    const dots = async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    for (const name of Object.keys(all)) { const [a, b] = await Promise.all([dots('data:image/png;base64,' + all[name]), dots('/0608/' + name)]); out[name] = a.length === b.length ? a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length : 255; }
    return out;
  });
  for (const [name, d] of Object.entries(far)) assert.ok(d < (name === 'favicon-32.png' ? 8 : 2), `${name}: ${d}`);
});

web('새 연구실 만들기: when the answer is lost the list tells; a room that was made gets a link, one that was not is made at the next press', async (t) => {
  const w = await lab(t), p = await visit(t, w, true); await p.enter();
  const make = async (no) => { await p.getByRole('button', { name: '새 연구실 만들기' }).click(); await p.fill('[name=no]', no); await p.keyboard.press('Enter'); };
  const lose = (how, more = 0) => { let post = 1, list = more; w.cut = (m, path) => (path !== '/api/lab/rooms' ? '' : m === 'POST' ? (post-- > 0 ? how : '') : post < 1 && list-- > 0 ? 'before' : ''); };
  lose('after'); await make('305'); const link = await p.link(); assert.match(link, /\?0305#i=/); assert.ok(!(await p.locator('.step.on .go').isVisible()));
  const { id } = await w.ask('GET', '/api/lab/no/0305'); assert.ok((await w.ask('POST', `/r/${id}/api/setup`, { pin: '482957', device: '기기', code: link.split('#i=')[1] })).token);
  // (made, and the list not to be had either; then: not made)
  for (const [no, how, then] of [['711', 'after', ['0608', '0224', '0305', '0711']], ['831', 'before', ['0608', '0224', '0305', '0711']]]) {
    await p.keyboard.press('Escape'); lose(how, how === 'after' ? 1 : 0); await make(no);
    await p.waitForSelector('form .say.err'); assert.match(await p.textContent('form .say'), /^서버에 닿지 않습니다/); assert.deepEqual(await w.numbers(), then);
    await p.keyboard.press('Enter'); assert.match(await p.link(), new RegExp(`\\?0${no}#i=`));
  }
  assert.deepEqual(await w.numbers(), ['0608', '0224', '0305', '0711', '0831']);
});

web('닫기, 다시 열기 and 삭제: a closed room says so, and an invitation nobody took goes with the PIN', async (t) => {
  const w = await lab(t); await w.room('0305'); await w.own('POST', '', { no: '0831' }); const p = await visit(t, w, true); await p.enter();
  await p.menu(305, '닫기'); await p.waitForTimeout(1050); await p.getByRole('button', { name: '닫기' }).click();
  await p.waitForSelector('.shut'); assert.match(await p.textContent('.shut'), /^305호.*닫힘$/); assert.deepEqual(await p.menu(305), ['다시 열기', '호수·사용자 바꾸기']);
  await p.getByRole('menuitem', { name: '다시 열기' }).click(); await p.waitForSelector('.shut', { state: 'detached' });
  assert.deepEqual(await p.menu(831), ['새 초대 링크', '호수·사용자 바꾸기', '삭제']); await p.getByRole('menuitem', { name: '삭제' }).click();
  await p.waitForSelector('.pad'); assert.match(await p.textContent('dialog[open]'), /831호와 그 초대 링크를 삭제합니다\..*비밀번호 6자리를 넣으면 삭제합니다/); await p.type('000000'); await p.waitForSelector('.say.err'); assert.equal((await w.numbers()).length, 4); await p.type(PIN);
  await p.waitForFunction(() => !document.querySelector('.ours').textContent.includes('831')); assert.deepEqual(await w.numbers(), ['0608', '0224', '0305']);
});
