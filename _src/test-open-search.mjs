// 0128.kr/search: a page that sends one on to shelf-1502.pages.dev/search/ — the search alone, open to all, now lives in
// the 비공개 저장소 shelf-1502 (like the rooms). What followed the address (query and hash) goes with the reader; without a
// script the page still offers the way there. (The search app's own tests live with it, in shelf-1502.)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), read = (f) => readFileSync(ROOT + f, 'utf8');
const TARGET = 'https://shelf-1502.pages.dev/search/';
const html = read('search/index.html');

test('search/ is one page sending one on to shelf-1502.pages.dev/search/, keeping what followed the address', () => {
  assert.ok(html.includes(`location.replace('${TARGET}' + location.search + location.hash)`));
  assert.match(html, /<link rel="canonical" href="https:\/\/shelf-1502\.pages\.dev\/search\/">/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /<noscript><meta http-equiv="refresh" content="0; url=https:\/\/shelf-1502\.pages\.dev\/search\/"><\/noscript>/);
  assert.ok(html.includes(`document.getElementById('go').href = '${TARGET}' + location.search + location.hash`));
  assert.doesNotMatch(html, /importmap|\/1502\/|closed\.js|page\.css|store\.js/);
  // no other file is served beside it: the old copy of the search is gone
  assert.deepEqual(readdirSync(path.join(ROOT, 'search')), ['index.html']);
});

/* ---------- in a browser ---------- */
const chromium = [import.meta.url, path.join(process.execPath, '../../lib/node_modules/')].map((from) => { try { return createRequire(from)('playwright').chromium; } catch { return null; } }).find((c) => c && existsSync(c.executablePath()));
const skip = !chromium && 'no Playwright here';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
let browser, site;
after(async () => { await browser?.close(); site?.closeAllConnections(); site?.close(); });

test('in a browser the query and the hash go along to shelf-1502.pages.dev/search/; a link works without a script', { skip }, async () => {
  site = http.createServer((q, s) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u.endsWith('/') ? u + 'index.html' : u), x = path.extname(f);
    if (q.method !== 'GET' || !f.startsWith(ROOT) || !existsSync(f)) { s.writeHead(404).end(); return; }
    s.writeHead(200, { 'content-type': TYPES[x] || 'application/octet-stream' }).end(readFileSync(f));
  });
  await new Promise((ok) => site.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${site.address().port}`;
  browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.route('https://shelf-1502.pages.dev/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>shelf-1502 search</title>' }));
  const p = await ctx.newPage();
  await p.goto(`${base}/search/?q=${encodeURIComponent('임지봉')}#find=${encodeURIComponent('집회의 자유')}`);
  await p.waitForURL('https://shelf-1502.pages.dev/search/**');
  const u = new URL(p.url());
  assert.equal(u.href.startsWith(TARGET), true, p.url());
  assert.equal(u.searchParams.get('q'), '임지봉');
  assert.equal(decodeURIComponent(u.hash), '#find=집회의 자유');
  await ctx.close();
  // with no script the <noscript> refresh still leads there
  const plain = await browser.newContext({ javaScriptEnabled: false });
  await plain.route('https://shelf-1502.pages.dev/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>shelf-1502 search</title>' }));
  const q = await plain.newPage();
  await q.goto(`${base}/search/?q=${encodeURIComponent('임지봉')}`);
  await q.waitForURL(TARGET);
  await plain.close();
});
