// Opening the Log: what stands on the device after one visit, what the next one shows, and what is never kept.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { ORIGIN, bytes, file, saved, worker } from './lib-sw-harness.mjs';

const at = (p) => fileURLToPath(new URL('../' + p, import.meta.url)), page = file('log/index.html').toString(), v = /data-v="(\w+)"/.exec(page)[1];
const visit = (o) => worker('log', { version: v, ...o }), go = (w, url = w.root, cache) => w.open(url, { mode: 'navigate', cache });
const words = async (r) => (await bytes(await r)).toString();

// (a file of the release before may stand beside them: a page of it, kept by a browser for ten minutes, still asks for it)
test('log/ is what its source makes (else: python3 -B _src/site/make_log.py)', () => {
  const dir = mkdtempSync(tmpdir() + '/log-');
  try {
    symlinkSync(at('fonts'), dir + '/fonts');
    execFileSync('python3', ['-B', '-c', 'import sys, pathlib; sys.path.insert(0, sys.argv[1]); import make_log; make_log.build(pathlib.Path(sys.argv[2]))', at('_src/site'), dir]);
    for (const f of readdirSync(dir + '/log')) assert.ok(file('log/' + f).equals(readFileSync(dir + '/log/' + f)), f);
  } finally { rmSync(dir, { recursive: true }); }
});
test('the first picture waits for no other file: the styles stand in the page, the wordmark\'s four faces within them', () => {
  assert.deepEqual([...page.matchAll(/<link rel="stylesheet"|<script(?! type="module")[^>]* src=/g)], []);
  for (const f of ['Yohan Serif Display', 'Yohan Serif Mark', 'Log Name', 'Log Display']) assert.match(page, new RegExp(`font-family: ?"${f}"[^}]*url\\(data:font/woff2;base64,`), f);
  const faces = [...page.matchAll(/url\((\/fonts\/[^)]+)\)/g)].map((m) => m[1]);
  assert.ok(faces.length > 100); for (const f of faces) assert.ok(file(f.slice(1)).length, f);
});
test('after one visit the Log opens from the device, a link to a post too, with every file and face it names', async () => {
  const w = visit(); await w.install(); await w.activate(); w.offline();
  assert.equal(await words(go(w)), page); assert.equal(await words(go(w, w.root + '?p=abc1234567')), page);
  const named = [...page.matchAll(/(?:src|href)="([^"]+\.(?:js|woff2)[^"]*)"/g)].map((m) => new URL(m[1], w.root));
  assert.equal(named.length, 9);
  for (const u of named) assert.ok((await bytes(await w.open(u.href))).equals(file(u.pathname.slice(1))), u.href);
});
test('a face of rarer letters is kept once a visit has asked for it', async () => {
  const w = visit(), face = ORIGIN + '/fonts/noto-serif-kr/600-7.19352485.woff2'; await w.install();
  await w.open(face); await w.settle(); w.offline();
  assert.ok((await bytes(await w.open(face))).equals(file('fonts/noto-serif-kr/600-7.19352485.woff2')));
});
test('nothing of the server is answered for or kept: posts, pictures, the password, 쪽지; nor the pages beside the Log', async () => {
  const w = visit(), api = 'https://bookshelf.yhahn0128.workers.dev/api/log'; await w.install();
  for (const u of [api, api + '/p/abc1234567', api + '/img/' + 'a'.repeat(24) + '.jpg/t', api + '/session', api + '/notes', ORIGIN + '/log/favicon-32.png']) assert.equal(w.open(u), undefined, u);
  for (const u of [ORIGIN + '/', ORIGIN + '/ko/', ORIGIN + '/1502/']) assert.equal(go(w, u), undefined, u);
  const kept = [...w.stores.values()].flatMap((c) => [...c.m.keys()]);
  assert.ok(kept.every((u) => u === w.root || /^https:\/\/reader\.test\/(?:log\/\w+\.js\?v=\w{10}|fonts\/[\w/.-]+\.woff2)$/.test(u)), kept.join('\n'));
});
test('a release that is not whole changes nothing; a whole one takes the place, the one before it stays, other apps are left alone', async () => {
  const old = (t) => saved([[ORIGIN + '/log/', new Response(t)]]);
  const stores = new Map([['log-1', old('첫 판')], ['log-2', old('지난 판')], ['shelf-app-1', old('연구실')]]), was = [...stores.keys()];
  const page2 = () => new Response(page.replace(v, 'another'));
  await assert.rejects(visit({ stores, serve: (u) => (u === ORIGIN + '/log/' ? page2() : null) }).install(), /another release/);   // (the page of another release at the edge)
  await assert.rejects(visit({ stores, serve: (u) => (u.includes('/log.js') ? new Response('지난 코드') : null) }).install(), /log\.js/);   // (the code of another release under this one's name)
  await assert.rejects(visit({ stores, serve: (u) => (u.includes('/references.js') ? new Response('', { status: 503 }) : null) }).install(), /references\.js/);
  for (const k of was) assert.ok(stores.has(k));
  assert.equal(await stores.get('log-' + v)?.match(ORIGIN + '/log/'), undefined);
  const w = visit({ stores }); await w.install(); await w.activate();
  assert.deepEqual([...stores.keys()].sort(), ['log-2', 'log-' + v, 'shelf-app-1'].sort());
  assert.equal(await words(go(w)), page);
});
const next = page.replace(v, 'another');
test('새로고침 shows what is published now, and the copy kept where there is no net', async () => {
  let now = null; const w = visit({ serve: (u) => (now && u === ORIGIN + '/log/' ? new Response(now) : null) }); await w.install();
  now = next; assert.equal(await words(go(w)), page); assert.equal(await words(go(w, w.root, 'no-cache')), next);
  w.offline(); assert.equal(await words(go(w, w.root, 'no-cache')), page);
});
test('새로고침 answered with an error, another\'s page or one cut short: the copy kept; with none kept, that answer; and such a page is never kept', async () => {
  const cut = page.slice(0, page.length / 2), broken = () => { let n = 0; return new ReadableStream({ pull(c) { if (n++) c.error(new TypeError('cut')); else c.enqueue(new TextEncoder().encode(cut)); } }); };
  let now = null; const serve = (u) => (now && u === ORIGIN + '/log/' ? now() : null), w = visit({ serve }); await w.install();
  for (const f of [() => new Response('점검 중', { status: 503 }), () => new Response(null, { status: 500 }), () => new Response('<html><body>와이파이에 로그인하세요</body></html>'), () => new Response(cut), () => new Response(broken())]) {
    now = f; for (const how of ['no-cache', 'reload']) assert.equal(await words(go(w, w.root, how)).catch(String), page);
  }
  for (const f of [() => new Response(page, { status: 503 }), () => new Response(cut), () => new Response(broken())]) { now = f; await assert.rejects(visit({ serve }).install()); }
  now = () => new Response('점검 중', { status: 503 }); const r = await go(visit({ serve }), w.root, 'no-cache'); assert.equal(r.status, 503); assert.equal(await words(r), '점검 중');
});
test('새로고침 on a line that hangs: the copy kept, after a few seconds; with none kept, the answer whenever it comes', async () => {
  const hang = () => new Promise(() => {}), slow = () => new Promise((r) => setTimeout(r, 120, new Response(next)));
  const first = visit(); await first.install();
  const at = (o) => visit({ clock: 50, ...o });
  assert.equal(await words(go(at({ stores: first.stores, serve: hang }), first.root, 'no-cache')), page);
  assert.equal(await words(go(at({ serve: slow }), first.root, 'no-cache')), next);
});
