// 로그 (12.18): a post changed on another device is not written over without the owner saying so, and pictures no post
// holds any more are cleared away (only those put up more than a month ago). Through the mock runtime, a throwaway password.
import assert from 'node:assert/strict';
import test from 'node:test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MockR2 } from './mock.mjs';
import worker from './worker.js';
const src = fs.readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
const _test = Function(src.replace('export default {', 'const worker = {') + ';return {logImgSweep}')();

const ORIGIN = 'https://0128.kr', SALT = 'test-salt', PASS = 'test-pass-1';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
function fresh() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'log-guard-'));
  const bucket = new MockR2(dir);
  const env = { BUCKET: bucket, ALLOWED_ORIGINS: ORIGIN, PEPPER: 'test-pepper', PIN_HASH: sha('test-pepper:123456'), LOG_SALT: SALT, LOG_PASS_HASH: sha(SALT + ':log:' + PASS) };
  const call = async (p, opt = {}) => {
    const pending = [];
    const r = await worker.fetch(new Request('https://api.test/api' + p, { ...opt, headers: { origin: ORIGIN, ...(opt.headers || {}) } }), env, { waitUntil: (w) => pending.push(w) });
    await Promise.allSettled(pending);
    return r;
  };
  const owner = async () => ({ authorization: 'Bearer ' + (await (await call('/log/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PASS }) })).json()).token, 'content-type': 'application/json' });
  const age = (key, days) => {   // (the mock keeps an object's time beside it)
    const f = path.join(dir, encodeURIComponent(key)) + '.meta.json', m = JSON.parse(fs.readFileSync(f, 'utf8'));
    m.uploaded = Date.now() - days * 86400e3; fs.writeFileSync(f, JSON.stringify(m));
  };
  return { dir, bucket, env, call, owner, age, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const post = (over) => JSON.stringify({ date: '2026-12-18', title: '제목', cat: '', body: '본문', private: false, ...over });

test('a save over a post changed elsewhere is refused (409 conflict) unless forced; a save from the current rev goes through', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), id = 'abcde12345';
    const a = await (await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({}) })).json();
    assert.ok(a.post.rev, 'the save answers with its rev');
    const got = await (await t.call('/log/p/' + id)).json();
    assert.equal(got.post.rev, a.post.rev, 'a reader gets the same rev');
    assert.equal(got.post.edited, undefined); assert.equal(got.post.made, undefined);
    // device B saves from that rev
    const b = await (await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ body: 'B', base: a.post.rev }) })).json();
    assert.notEqual(b.post.rev, a.post.rev);
    // device A, still at the first rev, is told
    const c = await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ body: 'A', base: a.post.rev }) });
    assert.equal(c.status, 409); assert.equal((await c.json()).error, 'conflict');
    assert.equal((await (await t.call('/log/p/' + id)).json()).post.body, 'B', 'nothing written over');
    // forced, it is written
    const d = await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ body: 'A', base: a.post.rev, force: true }) });
    assert.equal(d.status, 200);
    assert.equal((await (await t.call('/log/p/' + id)).json()).post.body, 'A');
    // a post deleted elsewhere: told so (gone), not made again
    await t.call('/log/p/' + id, { method: 'DELETE', headers: auth });
    const e = await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ base: (await d.json()).post.rev }) });
    assert.equal(e.status, 409); assert.equal((await e.json()).gone, true);
    // a save without a rev (a new post, an older page) is as before
    assert.equal((await t.call('/log/p/zzzzz12345', { method: 'PUT', headers: auth, body: post({}) })).status, 200);
  } finally { t.done(); }
});

test('pictures no post or trashed post holds, put up more than a month ago, are cleared with their small ones; the rest kept', async () => {
  const t = fresh();
  try {
    const k = (n) => n.repeat(24).slice(0, 24) + '.jpg', [held, cover, trashed, orphan, young] = ['a', 'b', 'c', 'd', 'e'].map(k);
    for (const x of [held, cover, trashed, orphan, young]) { await t.bucket.put('log/img/' + x, 'x'); await t.bucket.put('log/thumb/' + x, 't'); }
    await t.bucket.put('log/posts/p000000001.json', JSON.stringify({ id: 'p000000001', body: `글\n![](img:${held}){w50}\n끝`, cover }));
    await t.bucket.put('log/trash/p000000002.json', JSON.stringify({ id: 'p000000002', body: `![사진](img:${trashed})`, gone: Date.now() }));
    for (const x of [held, cover, trashed, orphan]) t.age('log/img/' + x, 40);
    t.age('log/img/' + young, 3);
    assert.equal(await _test.logImgSweep(t.env), 1);
    assert.equal(await t.bucket.head('log/img/' + orphan), null); assert.equal(await t.bucket.head('log/thumb/' + orphan), null);
    for (const x of [held, cover, trashed, young]) assert.ok(await t.bucket.head('log/img/' + x), x + ' kept');
    // a post that cannot be read stops the sweep: nothing cleared
    await t.bucket.put('log/img/' + orphan, 'x'); t.age('log/img/' + orphan, 40);
    await t.bucket.put('log/posts/p000000003.json', '{broken');
    await assert.rejects(_test.logImgSweep(t.env));
    assert.ok(await t.bucket.head('log/img/' + orphan));
  } finally { t.done(); }
});

test('예약: a public post dated ahead is the owner\'s alone until its day; then everyone\'s', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), kst = (d) => new Date(Date.now() + 9 * 3600e3 + d * 86400e3).toISOString().slice(0, 10);
    await t.call('/log/p/later00001', { method: 'PUT', headers: auth, body: post({ date: kst(3), title: '예약 글' }) });
    await t.call('/log/p/today00001', { method: 'PUT', headers: auth, body: post({ date: kst(0), title: '오늘 글' }) });
    const reader = await (await t.call('/log')).json();
    assert.deepEqual(reader.posts.map((x) => x.id), ['today00001']);
    assert.equal(reader.shareCards, true);
    assert.equal((await t.call('/log/p/later00001')).status, 404);
    const own = await (await t.call('/log', { headers: auth })).json();
    assert.deepEqual(own.posts.map((x) => [x.id, !!x.ahead]), [['later00001', true], ['today00001', false]]);
    assert.equal((await t.call('/log/p/later00001', { headers: auth })).status, 200);
    const sh = await t.call('/log/share/later00001', { redirect: 'manual' });
    assert.equal(sh.status, 302); assert.equal(sh.headers.get('location'), 'https://0128.kr/log/');
  } finally { t.done(); }
});

test('공유 카드: a public post\'s share page carries its title, words and picture, escaped, and sends a person on to it', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), cover = 'f'.repeat(24) + '.jpg';
    await t.call('/log/p/share00001', { method: 'PUT', headers: auth, body: post({ title: '<제목> & "따옴표"', body: '첫 문단입니다.\n![](img:' + cover + ')', cover }) });
    const r = await t.call('/log/share/share00001');
    assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/html/);
    const h = await r.text();
    assert.match(h, /og:title" content="&lt;제목&gt; &amp; &quot;따옴표&quot;"/);
    assert.match(h, /og:description" content="첫 문단입니다\."/);
    assert.match(h, new RegExp('og:image" content="https://bookshelf\\.yhahn0128\\.workers\\.dev/api/log/img/' + cover));
    assert.match(h, /og:url" content="https:\/\/0128\.kr\/log\/\?p=share00001"/);
    assert.doesNotMatch(h, /<제목>/);
    await t.call('/log/p/priv000001', { method: 'PUT', headers: auth, body: post({ private: true }) });
    assert.equal((await t.call('/log/share/priv000001', { redirect: 'manual' })).status, 302);
    assert.equal((await t.call('/log/share/nothere001', { redirect: 'manual' })).status, 302);
  } finally { t.done(); }
});

test('비공개: a reader gets a private post\'s date, title and category, locked, and none of its words or pictures; the owner all of it', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), cover = 'e'.repeat(24) + '.jpg', kst = new Date(Date.now() + 9 * 3600e3 + 3 * 86400e3).toISOString().slice(0, 10);
    await t.call('/log/p/priv000001', { method: 'PUT', headers: auth, body: post({ private: true, title: '잠근 글', cat: '일상', body: '속말이다.\n![](img:' + cover + ')\n![](img:' + 'd'.repeat(24) + '.jpg)', cover }) });
    await t.call('/log/p/priv000002', { method: 'PUT', headers: auth, body: post({ private: true, title: '날짜 전', date: kst }) });
    const want = { id: 'priv000001', date: '2026-12-18', title: '잠근 글', cat: '일상', cover: '', excerpt: '', private: true, locked: true };
    const list = await (await t.call('/log')).json();
    assert.deepEqual(list.posts, [want]);
    const one = await t.call('/log/p/priv000001');
    assert.equal(one.status, 403); assert.deepEqual(await one.json(), { error: 'locked', post: want });
    assert.equal((await t.call('/log/p/priv000002')).status, 404, 'one not yet due is not told of');
    assert.equal((await t.call('/log/p/priv000001', { headers: { authorization: 'Bearer ' + 'x'.repeat(40) } })).status, 403);
    const own = (await (await t.call('/log', { headers: auth })).json()).posts.find((x) => x.id === 'priv000001');
    assert.equal(own.excerpt, '속말이다.'); assert.equal(own.cover, cover); assert.equal(own.locked, undefined);
    assert.match((await (await t.call('/log/p/priv000001', { headers: auth })).json()).post.body, /속말/);
  } finally { t.done(); }
});

test('a post list that cannot be read stops a change with nothing lost; a broken one is made anew from the posts', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), ids = ['aaaaa00001', 'aaaaa00002', 'aaaaa00003'], put = (id) => t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ title: id }) });
    for (const id of ids) assert.equal((await put(id)).status, 200);
    const list = async () => { const r = await t.call('/log', { headers: auth }); return r.status === 200 ? (await r.json()).posts.map((p) => p.id).sort() : r.status; };
    // the read breaks off midway
    const get = t.bucket.get.bind(t.bucket); let off = true;
    t.bucket.get = async (k, ...a) => { const o = await get(k, ...a); if (off && k === 'log/index.json' && o) { const fail = async () => { throw new Error('cut'); }; o.text = fail; o.json = fail; } return o; };
    assert.equal(await list(), 503);
    assert.equal((await put('aaaaa00004')).status, 503);
    assert.equal((await t.call('/log/p/' + ids[0], { method: 'DELETE', headers: auth })).status, 503);
    off = false;
    assert.deepEqual(await list(), ids);
    assert.equal((await t.call('/log/p/' + ids[0])).status, 200);
    // the list itself is broken, and one post with it
    await t.bucket.put('log/index.json', '{"posts":[{"id":"aaa');
    await t.bucket.put('log/posts/zzzzz00009.json', '{broken');
    assert.deepEqual(await list(), ids);
    assert.equal((await put('aaaaa00004')).status, 200);
    assert.deepEqual(await list(), [...ids, 'aaaaa00004']);
    assert.equal(JSON.parse(await (await get('log/index.json')).text()).posts.length, 4);
    // the kept notes: the same
    await t.bucket.put('log/notes.json', '{broken');
    assert.equal((await t.call('/log/notes', { headers: auth })).status, 503);
  } finally { t.done(); }
});

test('the password asked for a private post brings the post with the key; a wrong one, or another post, brings nothing', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), id = 'priva12345', h = { 'content-type': 'application/json' };
    await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ title: '비공개', body: '속말', private: true }) });
    const ask = (body) => t.call('/log/session', { method: 'POST', headers: h, body: JSON.stringify(body) });
    const ok = await (await ask({ password: PASS, p: id })).json();
    assert.equal(ok.post.body, '속말'); assert.equal(ok.post.made, undefined); assert.equal(ok.post.edited, undefined);
    const same = await (await t.call('/log/p/' + id, { headers: { authorization: 'Bearer ' + ok.token } })).json();
    assert.deepEqual(ok.post, same.post, 'the very post a later read gives');
    const bad = await ask({ password: 'not it', p: id });
    assert.equal(bad.status, 401); assert.doesNotMatch(await bad.text(), /속말|비공개/);
    for (const p of ['nosuch1234', '../index', 7, null]) { const d = await (await ask({ password: PASS, p })).json(); assert.ok(d.token); assert.equal(d.post, undefined); }
  } finally { t.done(); }
});

test('the password is checked with few waits on the bucket, and tries made at once are still all counted', async () => {
  const t = fresh();
  try {
    let now = 0, most = 0, steps = 0;
    const real = t.env.BUCKET, slow = (f) => async (...a) => { if (!now++) steps++; most = Math.max(most, now); try { await new Promise((r) => setTimeout(r, 15)); return await f(...a); } finally { now--; } };
    t.env.BUCKET = new Proxy(real, { get: (o, k) => (typeof o[k] === 'function' ? slow(o[k].bind(o)) : o[k]) });
    await t.owner();
    assert.ok(steps <= 4, `${steps} waits in a row (written, counted, the session made; then what lapsed is cleared)`);
    // sixty wrong ones at once: no more than eight are looked at, and the lock holds for the right one too
    t.env.BUCKET = real;
    const ask = (password) => t.call('/log/session', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.9.0.1' }, body: JSON.stringify({ password }) });
    const rs = await Promise.all(Array.from({ length: 60 }, (_, i) => ask('wrong' + i)));
    assert.ok(rs.filter((r) => r.status === 401).length <= 7, 'at most seven are answered'); assert.ok(rs.every((r) => r.status === 401 || r.status === 429));
    assert.equal((await ask(PASS)).status, 429, 'the right one waits while locked');
    const left = await real.list({ prefix: 'auth/tryall/' });
    assert.ok(left.objects.length <= 8, `a try refused for its address counts for nobody else (${left.objects.length} kept)`);
  } finally { t.done(); }
});
