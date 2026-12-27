// 0128.kr/search, the search open to all: what its files are, and what a visitor gets (a browser, where Playwright is installed).
// It is made of a room's own modules, so what this holds is that nothing of a room comes with them.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), read = (f) => readFileSync(ROOT + f, 'utf8');
const html = read('search/index.html'), inline = [...html.matchAll(/<script(?: type="importmap")?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const map = Object.entries(JSON.parse(inline[0]).imports), file = (at) => at.slice(1).replace(/\?.*/, '');
const kept = map.filter(([, at]) => at.startsWith('/1502/')).map(([k]) => k.slice(6));
const python = (code, ...args) => execFileSync('python3', ['-B', '-c', code, ...args], { cwd: ROOT + '_src', encoding: 'utf8' });

test('the page\'s own files: each address is a file with that content, the inline scripts are the two allowed, nothing of a room is said', () => {
  const sha = (enc, t) => createHash('sha256').update(t).digest(enc), at = [...map.map((x) => x[1]), ...[...html.matchAll(/(?:href|src)="([^"]+\?v=[^"]+)"/g)].map((m) => m[1])];
  for (const a of at) if (file(a) !== '1502/app.js') assert.equal(a.split('?v=')[1], sha('hex', readFileSync(ROOT + file(a))).slice(0, 10), a);
  assert.ok(at.includes(`/1502/app.js?v=${JSON.parse(read('1502/release.json')).v}`));
  const [marks, home] = ['index.html', 'page.css'].map((f) => read('search/' + f).match(/\/fonts\/home\/[\w.-]+/)[0]); assert.equal(marks, home); assert.ok(existsSync(ROOT + marks.slice(1)) && read('ko/index.html').includes(path.basename(marks)), 'the mark in the homepage\'s own letters');
  assert.equal(inline.length, 2); assert.equal(html.match(/script-src ([^;]*)/)[1], `'self' ${inline.map((t) => `'sha256-${sha('base64', t)}'`).join(' ')}`);
  for (const f of ['index.html', 'closed.js', 'store.js', 'page.css']) assert.doesNotMatch(read('search/' + f), /연구실|workers\.dev|lbox|엘박스|\/api\//i, f);
  assert.match(inline[1], /window\.SHELF_CONFIG = \{ open: [^,]*\('importmap'\)\), name: '0128 Search' \};/);
});

test('a name asked of a module that is not here is given by the page\'s own', () => {
  const closed = read('search/closed.js'), has = new Set([...closed.matchAll(/export (?:async )?function (\w+)/g)].map((m) => m[1]));
  for (const l of closed.split('\n')) if (l.startsWith('export const ')) for (const m of l.matchAll(/(?:export const |, )(\w+) = /g)) has.add(m[1]);
  const asked = kept.flatMap((f) => [...read('1502/' + f).matchAll(/^(?:import|export)\s+\{([^}]*)\}\s+from\s+'\.\/([\w-]+\.js)'/gm)].filter((m) => !kept.includes(m[2]) && m[2] !== 'store.js').flatMap((m) => m[1].split(',').map((n) => n.trim().split(' as ')[0]).filter(Boolean)));
  assert.ok(asked.length > 80); assert.deepEqual(asked.filter((n) => !has.has(n)), []);
});

test('a room\'s setting never comes here: a judgment service named in rooms.json leaves the search as it was', () => {
  const out = JSON.parse(python(`import importlib.util, json
s = importlib.util.spec_from_file_location('sync', 'sync-research.py'); M = importlib.util.module_from_spec(s); s.loader.exec_module(M)
for r in M.ROOM_LIST['rooms']: r.update(lbox='https://lbox.example/case/', caseService='엘박스', name='엘박스 방')
print(json.dumps({p.name: t for p, t in M.outputs(M.MAIN) if p.parent.name == 'search'}))`)), bare = (t) => t.replace(/(app\.js\?v=)\w+/g, '$1').replace(/'sha256-[^']+'/, '');   // (the room's release, and with it the map's hash)
  assert.deepEqual(Object.keys(out).sort(), ['closed.js', 'index.html', 'page.css', 'store.js']);
  for (const [f, t] of Object.entries(out)) { assert.equal(bare(t), bare(read('search/' + f)), f); assert.doesNotMatch(t, /lbox|엘박스/i); }
});

test('first.json is the newest twenty of the index, what strikes a law down first within a day', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'first-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const rows = [['2090헌마1', '20900801', '기각', '가'], ['2090헌마2', '20900901', '인용', '기소유예처분취소'], ['2090헌마3', '20900901', '기각', '나'], ['2090헌가4', '20900901', '위헌', '다']].map(([no, day, res, name]) => [no, day, res, '', '', '', '', name, '']);
  python("import json, pathlib, sys; sys.path.insert(0, 'site/shelf/_tools'); import hj_index; hj_index.first(pathlib.Path(sys.argv[1]), json.loads(sys.argv[2]))", dir, JSON.stringify(rows));
  assert.deepEqual(JSON.parse(readFileSync(path.join(dir, 'first.json'), 'utf8')).map((r) => r[0]), ['2090헌가4', '2090헌마3', '2090헌마2', '2090헌마1']);
  const lines = [...read('1502/hjq/rows.tsv').split('\n'), ...JSON.parse(read('1502/hjq/late.json')).rows].filter(Boolean).map((l) => l.split('\t')), now = JSON.parse(read('1502/hjq/first.json')), day = (d) => d.replace(/(\d+)\. (\d+)\. (\d+)\./, (_, y, m, x) => y + m.padStart(2, '0') + x.padStart(2, '0'));
  assert.equal(now.length, 20); assert.equal(day(now[0][1]), lines.map((l) => l[1]).sort().at(-1));
  assert.deepEqual(now.map((r) => day(r[1])), now.map((r) => day(r[1])).sort().reverse()); const known = new Set(lines.map((l) => l[0])); assert.ok(now.every((r) => known.has(r[0])));
});

/* ---------- in a browser ---------- */
const chromium = [import.meta.url, path.join(process.execPath, '../../lib/node_modules/')].map((from) => { try { return createRequire(from)('playwright').chromium; } catch { return null; } }).find((c) => c && existsSync(c.executablePath()));
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2' };
let asked = [];   // [address, bytes on the line]
const packed = new Map(), pack = (f, b) => packed.get(f) || packed.set(f, gzipSync(b)).get(f);   // (each once: the pages are read some seventy times)
const site = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u.endsWith('/') ? u + 'index.html' : u), x = path.extname(f);
  if (q.method !== 'GET' || !f.startsWith(ROOT) || !existsSync(f)) { asked.push([q.method + ' ' + u, 0]); s.writeHead(404).end(); return; }
  const b = readFileSync(f), z = /^\.(?:js|css|json|html|tsv)$/.test(x) ? pack(f, b) : b; asked.push([u, z.length]);
  s.writeHead(200, { 'content-type': TYPES[x] || 'application/octet-stream', ...(z === b ? {} : { 'content-encoding': 'gzip' }) }); s.end(z);
});
let base, browser;
after(async () => { await browser?.close(); site.closeAllConnections(); site.close(); });
const LAW = '---\n제목: 집회 및 시위에 관한 법률\n법령MST: 1\n---\n\n# 집회 및 시위에 관한 법률\n\n##### 제10조 (가상 제목)\n\n가상 조문의 글이다.\n', CASE = '---\n사건번호: 2017다218475\n사건명: 가상 사건\n법원명: 대법원\n사건종류: 민사\n선고일자: 2022-03-31\n---\n\n# 가상 사건\n\n## 판시사항\n\n가상 쟁점\n\n## 판결요지\n\n가상 요지\n\n## 판례내용\n\n【주 문】\n상고를 기각한다.\n\n【이 유】\n가상 이유. 대법원 2015. 8. 27. 선고 2012다204587 판결 참조.\n';
// a word only a room may say, a source this page does not ask, or a judgment service
const ROOMS = /책장|메모|근거 담|즐겨찾기|추천 |폴더|\d호실|연구실|응답 없음|닿지 않|미확인$|국회 계류|해석례|지켜보기|관심 |학위논문|단행본|학교에서 받|비밀번호|로그인|엘박스|lbox/i;
// (out: what the page itself asks of another place; a paper's own PDF, opened in its tab on a phone, is the visitor's going there)
async function visit(w, { files = true, first = true, dark = false } = {}) {
  if (!base) { await new Promise((ok) => site.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${site.address().port}`; browser = await chromium.launch(); }
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 860 : 900 }, hasTouch: w < 1000, isMobile: w < 1000, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR', timezoneId: 'Asia/Seoul' }), wrong = [], out = [];
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => { const u = decodeURIComponent(r.request().url()); if (!r.request().isNavigationRequest()) out.push(r.request().method() + ' ' + new URL(u).hostname); const body = files && (/legalize-kr\/legalize-kr\/.*집회및시위에관한법률\/법률\.md/.test(u) ? LAW : /precedent-kr\/.*2017다218475\.md/.test(u) ? CASE : '');
    return body ? r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'text/plain; charset=utf-8', body }) : r.abort(); });
  if (!first) await ctx.route('**/hjq/first.json*', (r) => r.fulfill({ status: 404 }));
  const p = await ctx.newPage(); p.setDefaultTimeout(45000); p.on('pageerror', (e) => wrong.push(String(e))); p.on('console', (m) => /Content Security/.test(m.text()) && wrong.push(m.text())); p.on('dialog', (d) => { wrong.push('dialog'); d.dismiss(); });
  const go = async (hash = '') => { await p.goto('about:blank'); await p.goto(`${base}/search/${hash}`); await p.waitForSelector('.app .content > *', { state: 'attached' }); };
  const place = () => p.evaluate(() => ['.bar .find', '.hd-0128'].map((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.width].map(Math.round).join(); }).join(' '));
  const words = () => p.evaluate((re) => { const R = new RegExp(re, 'i'), t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), said = []; while (t.nextNode()) { const e = t.currentNode.parentElement; if (R.test(t.currentNode.data) && e.checkVisibility() && !e.closest('.lrow, .cs-ab, .cs-para, script')) said.push(t.currentNode.data.trim()); } for (const e of document.querySelectorAll('[aria-label], [title], [placeholder]')) for (const a of ['aria-label', 'title', 'placeholder']) if (R.test(e.getAttribute(a) || '') && e.checkVisibility()) said.push(e.getAttribute(a)); return said; }, ROOMS.source);
  const sees = async (what, selector, text) => { await p.waitForFunction(([s, t]) => [...document.querySelectorAll(s)].some((e) => e.checkVisibility() && e.innerText.includes(t)), [selector, text]).catch(() => assert.fail(`${w} ${what}: no '${text}' in ${selector}`)); assert.deepEqual(await words(), [], `${w} ${what}`); };
  const count = (s) => p.locator(s).count(), number = async (s) => Number((await p.locator(s).first().innerText()).replace(/[^\d]/g, ''));
  return { ctx, p, go, sees, count, number, place, wrong, out };
}
const skip = !chromium && 'no Playwright here';

for (const [w, dark] of [[384, true], [820, false], [1536, false]]) test(`at ${w}: a question of each kind is answered and each window opens, with no word of a room and nothing asked of our server`, { skip }, async () => {
  const x = await visit(w, { dark }), { p, sees } = x; asked = [];
  await x.go(); await sees('first', '.content', '최신 결정 헌법재판소'); await sees('first', '.content', '분야별 법령'); const box = await x.place(); await p.waitForSelector('[data-of="newest"] [data-kci]'); assert.equal(await x.count('[data-of="newest"] .kci-item'), 6); assert.equal(await x.count('.content [data-case-open]'), 8);
  assert.equal(await p.locator('input[type=search]').getAttribute('placeholder'), '논문 · 판례 · 법령'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(600);
  // (this month's list of papers is left out of the weight: it grows by itself every night)
  const kb = Math.round(asked.filter((a) => !/\/law\/\d{4}-\d\d\.json$/.test(a[0])).reduce((n, a) => n + a[1], 0) / 1024); assert.ok(asked.length <= 72 && kb <= 1150, `the first screen is ${asked.length} files, ${kb} KB`);
  const foot = async (at) => assert.deepEqual(await p.evaluate(() => { const c = document.querySelector('.content'); return [getComputedStyle(c, '::after').content, /출처|0128 Search/.test(c.innerText)]; }), ['none', false], `${at}: no line of sources under it`);
  await foot('first'); const [find, mark] = box.split(' ').map((b) => +b.split(',')[0]); assert.equal(find < mark, w > 1000); assert.equal(await p.getByRole('link', { name: '0128 홈으로' }).getAttribute('href'), '/ko/');
  await p.fill('input[type=search]', '집회의 자유'); await p.keyboard.press('Enter');
  await sees('all', '.content', '모두 보기'); await p.waitForSelector('.content [data-pr]'); await p.waitForSelector('.content [data-court-open]'); assert.ok(await x.count('.content [data-case-open]')); await foot('all'); assert.equal(await x.place(), box, 'the box stays where it is over an answer');
  await x.go('#papers=집회의 자유'); await sees('papers', '.content', '편'); await p.waitForSelector('.content .lrow'); const n = await x.number('.pp-n'); assert.ok(n > 20 && await x.count('.content .lrow') === 20, `${n} told`);
  // (N03: the open search has no personal 책장 — no ＋ 책장, no 내 책장에 있는 것만, and no filter lies over the first title)
  assert.equal(await x.count('.content [data-shelf-put]'), 0, 'no ＋ 책장'); assert.equal(await x.count('.content [data-nk="mine"]'), 0, 'no 내 책장에 있는 것만');
  assert.deepEqual(await p.evaluate(() => { const t = document.querySelector('.content .kci-item .pp-go b').getBoundingClientRect(), over = [...document.querySelectorAll('.content .pp-bar button, .content .pp-bar .pp-sort, .content .pp-fcs select, .content .pp-fcs button')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()).filter((r) => Math.max(0, Math.min(r.right, t.right) - Math.max(r.left, t.left)) * Math.max(0, Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top)) > 0).length; return over; }), 0, 'no filter over the first title');
  const title = (await p.locator('.content .lrow b').first().innerText()).slice(0, 12); await p.locator('.content .lrow').first().click(); await sees('a paper', '.sheet', title); await sees('a paper', '.sheet', '초록'); await sees('a paper', '.sheet', '인용 복사');
  // (the two indexes and no more: the other lists of a room are asked through its server, and would be said to hold nothing)
  for (const [q, named] of [['집시법 제10조', '이 조문을 참조한 법원 판결'], ['집회의 자유', '법원 판결']]) { await x.go('#cases=' + q); await sees('cases', '.content', named); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.content .law-sec')].map((s) => s.dataset.sec)), ['hj', 'court'], q); await sees('cases', '[data-sec="hj"] h2', '헌법재판소 판례정보'); await foot(q); assert.equal(await x.count('.cs-scope'), q === '집회의 자유' ? 1 : 0, q); }
  await sees('cases', '.content', '헌재 결정'); const day = (await p.locator('.content [data-case-open]').first().getAttribute('data-case-open')); await p.locator('.content [data-case-open]').first().click(); await sees('a decision', '.sheet', day); await sees('a decision', '.sheet', '이 결정 요지'); await sees('a decision', '.sheet', '국가법령정보센터에서 보기'); assert.equal(await x.place(), box, 'the box stays where it is behind a decision');
  assert.deepEqual(await p.evaluate(() => { const [a, b] = ['.row-btns a', '.row-btns .cs-copy'].map((s) => document.querySelector('.sheet > ' + s)), r = a.getBoundingClientRect(), inks = [a, b].map((e) => getComputedStyle(e).color); return [a.innerText, r.top > 0 && r.bottom <= innerHeight, innerWidth < 1000 || inks[0] === inks[1]]; }), ['결정문 전문', true, true], 'the way to its text is in sight at once');
  await x.go('#cases=2017다218475&open=2017다218475'); await sees('a judgment', '.sheet', '가상 쟁점'); await sees('a judgment', '.sheet', '인용 관계 지도');
  await x.go('#law=집시법 제10조'); await sees('an article', '.content', '가상 조문의 글이다'); await sees('an article', '.content', '이 조문의 판례');
  await x.go('#papers=집회의 자유'); await p.locator('.content .lrow').first().click(); await p.locator('.sheet .cs-jn').first().click(); await sees('a journal', '.content', '모은 호');
  await x.go('#papers=홀랄랄없는말'); await sees('nothing', '.content', '검색 결과가 없습니다'); assert.equal(await x.count('.content .lrow'), 0);
  for (const at of ['find', 'cases']) { await x.go(`#${at}=홀랄랄없는말`); await sees('nothing', '.law-empty', '검색 결과가 없습니다'); assert.deepEqual((await p.locator('.content').innerText()).match(/없습니다|못했습니다/g), ['없습니다'], `${at}: said once`); }
  await x.go('#find=홀랄랄없는말'); await sees('nothing', '.pp-else', '구글 학술검색'); assert.deepEqual(await p.evaluate(() => [document.querySelectorAll('.pp-else a').length, new Set(['.law-empty', '.pp-else'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().left))).size, innerWidth < 930 || Math.abs(document.querySelector('.pp-else').getBoundingClientRect().left - document.querySelector('.bar .find').getBoundingClientRect().left) < 8]), [4, 1, true], 'where else to ask, under the box');   // (8: half a scroll bar, which a browser under test hides)
  assert.deepEqual(x.wrong, []); assert.deepEqual([...new Set(x.out)], ['GET raw.githubusercontent.com']); assert.deepEqual(asked.filter((a) => !a[1] || /\/(?:api|r)\//.test(a[0])).map((a) => a[0]), []);
  await x.ctx.close();
});

// (its room was held in grey: kept as it was at another width, half the part was empty)
test('전체: a paper opened from its list stays in sight there with all the others, and nothing is held empty under them, turned or not', { skip }, async () => {
  for (const [w, nth] of [[1024, 3], [1180, 5], [1536, 6]]) {
    const x = await visit(w), { p } = x, part = '[data-of="newest"]'; await x.go(); await p.waitForSelector(part + ' [data-kci]');
    const now = () => p.evaluate((s) => { const at = document.querySelector(s + ' .hm-rec'), rows = [...at.querySelectorAll('.kci-item')].filter((r) => r.offsetHeight); return { rows: rows.length, empty: at.offsetHeight - at.firstElementChild.offsetHeight }; }, part);
    const row = p.locator(`${part} .kci-item`).nth(nth - 1), first = await now(); await row.locator('.lrow').click(); await p.waitForSelector('.beside'); await p.waitForTimeout(300);
    assert.deepEqual([await row.locator('.is-on').isVisible(), await now()], [true, { rows: 6, empty: 0 }], `${w}`);
    await p.locator('.beside .cs-close, .beside [aria-label="닫기"]').first().click(); await p.waitForSelector('.beside', { state: 'detached' }); assert.deepEqual(await now(), first, `${w}: closed, all as it was`);
    await p.setViewportSize({ width: 820, height: 1180 }); await p.waitForTimeout(300); assert.deepEqual(await now(), { rows: 4, empty: 0 }, `${w} turned`);
    assert.deepEqual(x.wrong, []); await x.ctx.close();
  }
});

test('an address made to do harm does none, and a room\'s own data on the device is neither read nor changed', { skip }, async () => {
  const x = await visit(1536), { p } = x; await p.goto(base + '/404.html');
  const held = () => p.evaluate(async () => { const all = {}; for (const { name } of await indexedDB.databases()) { const d = await new Promise((ok) => { const q = indexedDB.open(name); q.onsuccess = () => ok(q.result); }); all[name] = [...d.objectStoreNames].join(); if (d.objectStoreNames.contains('kv')) all[name] += ' ' + await new Promise((ok) => { const q = d.transaction('kv').objectStore('kv').get('token'); q.onsuccess = () => ok(q.result); }); d.close(); } return { all, local: { ...localStorage } }; });
  await p.evaluate(async () => { localStorage.setItem('shelf.lock', 'off'); const d = await new Promise((ok) => { const q = indexedDB.open('bookshelf', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => ok(q.result); }); await new Promise((ok) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put('SECRET', 'token'); t.oncomplete = ok; }); d.close(); });
  for (const h of ['#papers=<img src=x onerror=window.__x=1>', '#cases="><img src=x onerror=window.__x=1>', '#law=<svg onload=window.__x=1>', "#find='><iframe srcdoc='<script>parent.__x=1</script>'>", '#cases=2007헌마1001&open="><img src=x onerror=window.__x=1>', '#papers=__proto__', '#law=constructor', '#cases=constructor', '#r=0123456789abcdef01234567', '#memos', '#trash', '#f=x', '#find=집회의 자유']) {
    await x.go(h); await p.waitForTimeout(500);
    assert.deepEqual(await p.evaluate(() => [window.__x, document.querySelectorAll('.content img, .content iframe, .content svg[onload]').length, !document.querySelector('.content').innerText.trim()]), [undefined, 0, false], h);
  }
  await x.go('#law=집시법 제10조'); await x.sees('an article', '.content', '가상 조문의 글이다'); await p.waitForTimeout(500);
  await p.goto(base + '/404.html'); const { all, local } = await held(), named = await p.evaluate(async () => { const d = await new Promise((ok) => { const q = indexedDB.open('search:bookshelf'); q.onsuccess = () => ok(q.result); }), out = []; for (const s of d.objectStoreNames) out.push(...await new Promise((ok) => { const q = d.transaction(s).objectStore(s).getAllKeys(); q.onsuccess = () => ok(q.result); })); d.close(); return out.filter((k) => /[가-힣]/.test(k)); });
  assert.deepEqual(named, []);   // (no law, case or word asked for stays on the device)
  assert.equal(all.bookshelf, 'kv SECRET'); assert.ok(Object.keys(all).every((n) => n === 'bookshelf' || n.startsWith('search:')), Object.keys(all).join()); assert.deepEqual(local, { 'shelf.lock': 'off' });
  assert.deepEqual(x.wrong, []); await x.ctx.close();
});

test('a source refused, or tonight\'s list not there: the ways on are shown, no card is empty, and the rest works', { skip }, async () => {
  const x = await visit(1536, { files: false, first: false }), { p, sees } = x;
  await x.go(); await sees('first', '.content', '분야별 법령'); await sees('first', '.lw-fresh', '지금은 최신 결정을 불러오지 못했습니다');
  await x.ctx.unroute('**/hjq/first.json*'); await p.locator('[data-step="anew"]').click(); await p.waitForSelector('.lw-fresh [data-case-open]');   // (there again: ↻ brings it)
  await x.go('#law=집시법 제10조'); await sees('an article', '.law-card', '지금은 불러오지 못했습니다'); await sees('an article', '.law-card .ask-again', '다시 시도'); await sees('an article', '.law-card a', '국가법령정보센터에서 검색');
  await x.go('#cases=2017다218475&open=2017다218475'); await sees('a judgment', '.sheet a', '대법원 종합법률정보에서 검색'); await sees('a judgment', '.sheet', '지금은 불러오지 못했습니다');
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('.law-card, .cs-sec')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.innerText.trim()).length), 0);
  await x.go('#papers=집회의 자유'); await p.waitForSelector('.content .lrow'); assert.deepEqual(x.wrong, []); await x.ctx.close();
});

test('a decision found by its number is cited with its day and 등; a citation written out finds the papers on it', { skip }, async () => {
  const x = await visit(384), { p, sees } = x, copied = async () => { await p.locator('.sheet .cs-copy').click(); await sees('copied', '.toast', '복사했습니다'); return [await p.evaluate(() => navigator.clipboard.readText()), await p.locator('.toast').innerText()]; };
  await x.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  // (joined, as the digest writes it; not joined; and one the digest does not quote: said)
  const [last, day] = read('1502/hjq/rows.tsv').split('\n').map((l) => l.split('\t')).filter((c) => c[2] && !c[5] && !c[6] && !c[11]).at(-1), of = `${day.slice(0, 4)}. ${+day.slice(4, 6)}. ${+day.slice(6)}.`;
  for (const [no, cite, note] of [['2004헌마554', '헌재 2004. 10. 21. 2004헌마554등', false], ['2016헌나1', '헌재 2017. 3. 10. 2016헌나1', false], [last, `헌재 ${of} ${last}`, true]]) {
    await x.go('#cases=' + no); await p.locator('.content [data-case-open]').first().click(); await sees(no, '.sheet h2', cite);
    const [text, said] = await copied(); assert.equal(text, cite); assert.equal(/병합 사건이면/.test(said), note, no);
  }
  await x.go('#papers=2004헌마554'); await p.waitForSelector('.content .lrow'); const n = await x.number('.pp-n');
  await x.go('#papers=헌재 2004. 10. 21. 2004헌마554등'); await p.waitForSelector('.content .lrow'); assert.equal(await x.number('.pp-n'), n);
  assert.deepEqual(x.wrong, []); await x.ctx.close();
});

test('a personal-shelf filter kept in the history is not brought back in the open search', { skip }, async () => {
  const x = await visit(384), { p } = x;
  await x.go('#papers=집회의 자유'); await p.waitForSelector('.content .lrow'); const n = await x.number('.pp-n');
  await p.evaluate(() => { const st = history.state || {}; history.replaceState({ ...st, nav: { ...st.nav, nar: { q: '집회의 자유', years: '', open: false, mine: true, words: [] } } }, '', location.href); });
  await p.reload(); await p.waitForSelector('.content .lrow');
  assert.equal(await x.number('.pp-n'), n, 'the same answer, not narrowed to an empty shelf');
  assert.deepEqual([await x.count('.content [data-nk="mine"]'), await x.count('.content [data-shelf-put]')], [0, 0]);
  assert.deepEqual(x.wrong, []); await x.ctx.close();
});

test('back, reload and an address put in the bar go where they say; the counts of an answer opened by its address are in sight', { skip }, async () => {
  const x = await visit(384), { p, sees } = x, at = () => decodeURIComponent(p.url()).split('/search/')[1];
  await x.go(); await p.fill('input[type=search]', '탄핵'); await p.keyboard.press('Enter'); await sees('asked', '.content', '모두 보기');
  await p.goBack(); await sees('back', '.content', '최신 결정'); assert.equal(at(), '');
  await p.locator('.content [data-case-open]').first().click(); await sees('a decision', '.sheet h2', '헌재'); assert.match(at(), /^#find&open=\d+헌/); const h = await p.locator('.sheet h2').innerText();
  await p.reload(); await sees('read again', '.sheet h2', h); await p.goBack(); await p.waitForSelector('.sheet', { state: 'detached' }); await sees('back from it', '.content', '최신 결정');
  await p.evaluate(() => { location.href = '#cases=집회의 자유'; }); await p.waitForSelector('.law-idx'); await sees('another address', '.law-idx', '법원 판결'); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => document.querySelector('.content').scrollTop), 0); assert.deepEqual(x.wrong, []); await x.ctx.close();
});

for (const w of [384, 1536]) test(`at ${w}: the box is there before the search itself; words put in it meanwhile stay and are asked, and Back leads to the first screen`, { skip }, async () => {
  const x = await visit(w), { p } = x; let go; const gate = new Promise((ok) => { go = ok; }); await x.ctx.route('**/1502/app-steps.js*', async (r) => { await gate; await r.continue(); });
  p.goto(base + '/search/').catch(() => {}); await p.fill('.bar input[type=search]', '탄핵'); await p.waitForFunction(() => document.querySelector('.bar').getBoundingClientRect().height < 110 && document.fonts.status === 'loaded'); const early = await x.place(); assert.equal(await x.count('.content > *'), 0); go();
  await p.waitForSelector('.of-res .lrow'); assert.deepEqual([await p.inputValue('.bar input[type=search]'), decodeURIComponent(p.url()).split('/search/')[1], await x.place()], ['탄핵', '#find=탄핵', early]);
  await p.goBack(); await x.sees('back', '.content', '최신 결정'); assert.equal(await p.inputValue('.bar input[type=search]'), ''); assert.deepEqual(x.wrong, []); await x.ctx.close();
});

test('a kind pressed before the search itself is there is the one that opens; words typed over an address are asked of its kind', { skip }, async () => {
  for (const [hash, kind, words, to] of [['', 'cases', '탄핵', '#cases=탄핵'], ['', 'law', '', '#law'], ['#papers=평등권', 'cases', '', '#cases=평등권'], ['#papers=평등권', '', '탄핵', '#papers=탄핵']]) {
    const x = await visit(384), { p } = x; let go; const gate = new Promise((ok) => { go = ok; }); await x.ctx.route('**/1502/app-steps.js*', async (r) => { await gate; await r.continue(); });
    p.goto(`${base}/search/${hash}`).catch(() => {}); await p.waitForSelector('.is-first .find'); if (words) await p.fill('.bar input[type=search]', words);
    if (kind) { await p.locator(`[data-src="${kind}"]`).click(); assert.equal(await p.locator('.src-sw .on').getAttribute('data-src'), kind, 'seen as pressed'); } go();
    await p.waitForFunction((t) => decodeURIComponent(location.hash) === t && document.querySelector('.app:not(.is-first) .content > *'), to).catch(async () => assert.fail(`${hash} ${kind} ${words}: ${decodeURIComponent(p.url())}`));
    assert.deepEqual([await p.locator('.src-sw .on').getAttribute('data-src'), await p.inputValue('.bar input[type=search]')], [/#(\w+)/.exec(to)[1], to.split('=')[1] || '']); assert.deepEqual(x.wrong, []); await x.ctx.close();
  }
});

test('answers that come one after another on a slow line push nothing away that is shown', { skip }, async () => {
  const x = await visit(384), { p } = x; let courts = 500; await x.ctx.route(/\/(?:hjq|precq|lawhist)\//, async (r) => { await new Promise((ok) => setTimeout(ok, r.request().url().includes('/precq/') ? courts : 500)); await r.continue(); });
  await p.addInitScript(() => { window.__moved = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) for (const s of e.sources) if (s.node?.matches?.(e.hadRecentInput ? '.slot' : '.slot, .law-body')) window.__moved.push(`${s.node.dataset.sec} ${s.previousRect.top} → ${s.currentRect.top}`); }).observe({ type: 'layout-shift', buffered: true }); });
  for (const at of ['find', 'cases']) { await x.go(); await p.locator('[data-src]').first().waitFor(); await p.locator(`[data-src="${{ find: 'all', cases: 'cases' }[at]}"]`).click(); await p.fill('input[type=search]', '집회의 자유'); await p.keyboard.press('Enter'); await p.waitForSelector('.law-res .lrow'); await p.waitForFunction(() => !document.querySelector('.is-wait, .is-coming')); assert.deepEqual(await p.evaluate(() => window.__moved), [], at); }
  // (read again with the courts' the last to come: the row that was read is at its place as soon as it is there, and stays)
  const row = () => p.evaluate(() => { const c = document.querySelector('.content'), r = document.querySelectorAll('[data-sec="hj"] .lrow')[4]; return [c.scrollTop, r && Math.round(r.getBoundingClientRect().top)]; });
  await p.evaluate(() => { document.querySelector('.content').scrollTop = 600; }); await p.waitForTimeout(600); const read = await row(); assert.equal(read[0], 600);
  courts = 1200; await p.reload(); await p.waitForFunction(() => document.querySelector('.content')?.scrollTop > 0); assert.deepEqual(await row(), read); await p.waitForSelector('[data-sec="court"] .lrow'); await p.waitForTimeout(300); assert.deepEqual(await row(), read, 'the courts\' come after');
  await p.locator('[data-src="papers"]').click(); await p.waitForSelector('.pp-klist > .more'); await p.evaluate(() => { document.querySelector('.pp-klist > .more').click(); }); await p.waitForFunction(() => document.querySelectorAll('.pp-klist .lrow').length > 30);
  const paper = () => p.evaluate(() => { const l = document.querySelectorAll('.pp-klist .lrow'), r = l[27]; return r && [l.length, r.innerText.slice(0, 40), Math.round(r.getBoundingClientRect().top)]; });
  await p.evaluate(() => { document.querySelectorAll('.pp-klist .lrow')[27].scrollIntoView(); }); await p.waitForTimeout(600); const kept = await paper(); await p.reload(); await p.waitForFunction(() => document.querySelectorAll('.pp-klist .lrow').length > 27); await p.waitForTimeout(400); assert.deepEqual(await paper(), kept, 'the second page of papers opened again');
  assert.deepEqual(x.wrong, []); await x.ctx.close();
});

test('판례 narrowed to nothing, then asked anew or read again: what undoes it is there, and none is said to be all', { skip }, async () => {
  const x = await visit(384), { p, sees } = x, seen = () => p.evaluate(() => [[...document.querySelectorAll('[data-sec="hj"] .cs-nar select')].filter((e) => e.checkVisibility()).length > 2, document.querySelector('.law-empty').checkVisibility()]);
  await x.go('#cases=과소보호금지원칙'); await p.waitForSelector('[data-sec="hj"] .lrow'); await p.evaluate(() => { const s = document.querySelector('[data-sec="hj"] select[name="years"]'); s.append(new Option('가상', '0')); s.value = '0'; s.dispatchEvent(new Event('change', { bubbles: true })); });   // (no decision is so new, whatever the day of the test)
  await p.waitForSelector('[data-sec="hj"].is-empty:not(.is-wait)'); assert.deepEqual(await seen(), [true, false]);
  await p.locator('[data-step="anew"]').click(); await p.waitForFunction(() => !document.querySelector('.is-on, .is-stale, .is-wait')); await sees('anew', '[data-sec="hj"]', '찾지 못했습니다'); assert.deepEqual(await seen(), [true, false], 'asked anew');
  await p.reload(); await sees('read again', '[data-sec="hj"]', '찾지 못했습니다'); assert.deepEqual(await seen(), [true, false], 'read again'); assert.deepEqual(x.wrong, []); await x.ctx.close();
});

test('the head of 판례 is one row on half a screen, the name of the source giving way word by word; no line of a paper begins or ends with a dot', { skip }, async () => {
  const x = await visit(1020), { p } = x;
  for (const [w, q] of [[960, '집시법 11조'], [1020, '집시법 11조'], [1020, '헌법 37조 2항'], [1180, '집시법 11조']]) {
    await p.setViewportSize({ width: w, height: 730 }); await x.go('#cases=' + q); await p.waitForSelector('[data-sec="hj"] .lrow'); await p.evaluate(() => document.fonts.ready);
    const [h, over, words] = await p.evaluate(() => { const h = document.querySelector('[data-sec="hj"] .slot-h'), s = h.querySelector('small'), box = s.getBoundingClientRect(), t = s.firstChild, r = document.createRange(), seen = [];
      for (const m of t.data.matchAll(/\S+/g)) { r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); const b = r.getBoundingClientRect(); if (b.top < box.bottom - 4) seen.push(b.right <= box.right + 1 ? m[0] : 'cut'); } return [h.getBoundingClientRect().height, h.scrollWidth > h.clientWidth + 1, seen.join(' ')]; });
    assert.ok(h < 60 && !over, `${w} ${q}: ${h}`); assert.ok(['', '헌법재판소', '헌법재판소 판례정보'].includes(words), `${w} ${q}: '${words}'`); if (w === 1180) assert.equal(words, '헌법재판소 판례정보');
  }
  for (const w of [360, 384, 1180]) {
    await p.setViewportSize({ width: w, height: 800 }); await x.go(); await p.waitForSelector('[data-of="newest"] [data-kci]'); await p.evaluate(() => document.fonts.ready);
    assert.deepEqual(await p.evaluate(() => { const r = document.createRange(), top = (t, i) => { r.setStart(t, i); r.setEnd(t, i + 1); return Math.round(r.getBoundingClientRect().top); }, bad = []; for (const e of document.querySelectorAll('[data-of="newest"] .lrow-end')) for (const t of e.childNodes) if (t.nodeType === 3 && e.checkVisibility()) for (const m of t.data.matchAll(/ · |\u00a0·\u00a0/g)) if (top(t, m.index - 1) !== top(t, m.index + 1) || top(t, m.index + 1) !== top(t, m.index + 3)) bad.push(t.data); return bad; }), [], String(w));
  }
  assert.deepEqual(x.wrong, []); await x.ctx.close();
});

test('a part lost once is asked for again; one that never comes, or a browser without import maps, gets a card with nothing of a room', { skip }, async () => {
  let left = 1;
  const x = await visit(1536), { p } = x; await x.ctx.route('**/1502/app-bills.js*', (r) => (left-- > 0 ? r.abort() : r.continue()));
  await x.go(); assert.ok(left < 0);
  // (its dress never comes: read once more, not for ever)
  const bare = await x.ctx.newPage(); let reads = 0; bare.on('request', (r) => { reads += r.isNavigationRequest(); }); await bare.route('**/1502/app.css*', (r) => r.abort()); await bare.goto(base + '/search/').catch(() => {}); await bare.waitForTimeout(9000); assert.ok(reads <= 2, `read ${reads} times`); await bare.close();
  left = Infinity;
  const card = async (q) => { await q.goto(base + '/search/'); await q.waitForSelector('.gate-retry'); assert.deepEqual(await q.evaluate(() => [document.querySelector('.gate').innerText.replace(/\s+/g, ' '), getComputedStyle(document.querySelector('.gate-card'), '::before').display, !!document.querySelector('.app')?.checkVisibility()]), ['0128 Search 문제가 생겼습니다 다시 불러오기', 'none', false]); };
  await card(p); left = 0; await p.locator('.gate-retry').click(); await p.waitForSelector('.app .content > *', { state: 'attached' });
  const old = await x.ctx.newPage(); await old.addInitScript(() => { HTMLScriptElement.supports = () => false; }); await card(old); await x.ctx.close();
});
