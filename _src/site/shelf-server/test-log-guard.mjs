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
const _test = Function(src.replace('export default {', 'const worker = {') + ';return {logImgSweep,logIndexRenew,logExcerpt}')();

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

test('pictures no post or trashed post has held for a month are cleared with their small ones; the rest kept', async () => {
  const t = fresh();
  try {
    const k = (n) => n.repeat(24).slice(0, 24) + '.jpg', [held, cover, trashed, orphan, young] = ['a', 'b', 'c', 'd', 'e'].map(k);
    for (const x of [held, cover, trashed, orphan, young]) { await t.bucket.put('log/img/' + x, 'x'); await t.bucket.put('log/thumb/' + x, 't'); }
    await t.bucket.put('log/posts/p000000001.json', JSON.stringify({ id: 'p000000001', body: `글\n![](img:${held}){w50}\n끝`, cover }));
    await t.bucket.put('log/trash/p000000002.json', JSON.stringify({ id: 'p000000002', body: `![사진](img:${trashed})`, gone: Date.now() }));
    for (const x of [held, cover, trashed, orphan]) t.age('log/img/' + x, 40);
    t.age('log/img/' + young, 3);
    // (a month from the night no post was first seen to hold it, however old it is: a draft elsewhere may hold it still)
    const night = (n) => _test.logImgSweep(t.env, Date.now() + n * 86400e3);
    assert.deepEqual([await night(0), await night(1), await night(29)], [0, 0, 0]); assert.ok(await t.bucket.head('log/img/' + orphan));
    assert.equal(await night(31), 2);
    assert.equal(await t.bucket.head('log/img/' + orphan), null); assert.equal(await t.bucket.head('log/thumb/' + orphan), null);
    for (const x of [held, cover, trashed]) assert.ok(await t.bucket.head('log/img/' + x), x + ' kept');
    // put up again, the month begins anew
    await t.bucket.put('log/img/' + orphan, 'x'); t.age('log/img/' + orphan, 40); await night(-35);
    await t.bucket.put('log/img/' + orphan, 'x'); assert.equal(await night(0), 0); assert.ok(await t.bucket.head('log/img/' + orphan));
    // a post that cannot be read stops the sweep: nothing cleared
    await t.bucket.put('log/posts/p000000003.json', '{broken');
    await assert.rejects(night(90));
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

test('a post the bucket cannot give for a moment is not taken for one that is gone: 삭제, 저장 and 되살리기 say no and lose nothing, and go through when pressed again', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), id = 'words00001', at = 'log/posts/' + id + '.json', bin = 'log/trash/' + id + '.json', json = async (r) => [r.status, await r.json()];
    const put = (over) => t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post(over) }).then(json), del = () => t.call('/log/p/' + id, { method: 'DELETE', headers: auth }), back = () => t.call('/log/trash/' + id + '/restore', { method: 'POST', headers: auth });
    const real = { get: t.bucket.get.bind(t.bucket), put: t.bucket.put.bind(t.bucket) }, once = (what, key) => { t.bucket[what] = async (k, ...a) => { if (k !== key) return real[what](k, ...a); t.bucket[what] = real[what]; throw new Error('try again'); }; };
    const stored = async (key) => { const o = await real.get(key); return o && o.json(); };
    const [, { post: { rev } }] = await put({ body: '하나뿐인 글' }), made = (await stored(at)).made;
    once('get', at); assert.equal((await del()).status, 500);
    assert.equal((await stored(at)).body, '하나뿐인 글', 'not deleted without its copy in the trash');
    once('get', at); const [status, said] = await put({ body: '고친 글', base: rev });
    assert.equal(status, 500); assert.equal(said.gone, undefined, 'not said to have been deleted elsewhere');
    assert.equal((await put({ body: '고친 글', base: rev }))[0], 200); assert.equal((await stored(at)).made, made, 'its place among the posts of its day kept');
    assert.equal((await del()).status, 200); assert.equal((await stored(bin)).body, '고친 글'); assert.equal(await stored(at), null);
    once('get', bin); assert.equal((await back()).status, 500, 'not said to be past its three days');
    // put back, but the list could not be written: the same press again finishes it
    once('put', 'log/index.json'); assert.equal((await back()).status, 500);
    assert.equal((await back()).status, 200); assert.equal(await stored(bin), null);
    assert.deepEqual((await (await t.call('/log')).json()).posts.map((x) => x.id), [id]);
    // another post under that id is still never written over
    await del(); await put({ body: '새로 쓴 글' }); assert.equal((await back()).status, 409); assert.equal((await stored(at)).body, '새로 쓴 글');
  } finally { t.done(); }
});

test('a 저장 answered as saved in the same moment as a 삭제 or a 되살리기 from another device is not lost', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), id = 'moment0001', at = 'log/posts/' + id + '.json', bin = 'log/trash/' + id + '.json';
    const save = (over) => t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post(over) }), text = async (key) => { const o = await t.bucket.get(key); return o && (await o.json()).body; };
    const put = t.bucket.put.bind(t.bucket), during = (prefix, over) => { t.bucket.put = async (k, ...a) => { if (k.startsWith(prefix)) { t.bucket.put = put; assert.equal((await save(over)).status, 200); } return put(k, ...a); }; };
    const { post: { rev } } = await (await save({ body: '처음' })).json();
    during('log/trash/', { body: '새로 쓴 열 줄', base: rev });
    assert.equal((await t.call('/log/p/' + id, { method: 'DELETE', headers: auth })).status, 200);
    assert.deepEqual([await text(at), await text(bin)], [null, '새로 쓴 열 줄'], 'the trash holds the last words');
    during('log/posts/', { body: '다시 저장한 말', force: true });
    assert.equal((await t.call('/log/trash/' + id + '/restore', { method: 'POST', headers: auth })).status, 409);
    assert.deepEqual([await text(at), await text(bin)], ['다시 저장한 말', '새로 쓴 열 줄'], 'neither written over');
  } finally { t.done(); }
});

test('영구 삭제 in 휴지통 is answered as done only when the post is gone', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), id = 'forgood001', bin = '/log/trash/' + id, save = (over) => t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post(over) }), del = (p) => t.call(p, { method: 'DELETE', headers: auth }), back = () => t.call(bin + '/restore', { method: 'POST', headers: auth });
    const opens = async () => [(await t.call('/log/p/' + id)).status, (await (await t.call('/log')).json()).posts.length];
    // put back on another device meanwhile: it stands, and this is said
    await save({}); await del('/log/p/' + id); await back();
    assert.equal((await del(bin)).status, 409); assert.deepEqual(await opens(), [200, 1]);
    // an old copy of a post saved again: only the copy goes
    await del('/log/p/' + id); await save({ body: '다시 쓴 글' });
    assert.equal((await del(bin)).status, 200); assert.deepEqual(await opens(), [200, 1]);
    // a 되살리기 that broke off left the post open to readers, in no list: it goes too; asked once more, it is gone still
    await del('/log/p/' + id); const put = t.bucket.put.bind(t.bucket);
    t.bucket.put = async (k, ...a) => { if (k === 'log/index.json') throw new Error('try again'); return put(k, ...a); };
    assert.equal((await back()).status, 500); t.bucket.put = put; assert.deepEqual(await opens(), [200, 0]);
    assert.equal((await del(bin)).status, 200); assert.deepEqual(await opens(), [404, 0]); assert.equal((await del(bin)).status, 200);
  } finally { t.done(); }
});

test('a post too long to keep whole is refused, never kept cut short', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), put = async (id, n) => { const r = await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ body: 'a'.repeat(n) }) }); return [r.status, (await r.json()).post?.body.length]; };
    assert.deepEqual(await put('longest001', 200000), [200, 200000]);
    assert.deepEqual(await put('toolong001', 200001), [413, undefined]); assert.equal(await t.bucket.head('log/posts/toolong001.json'), null);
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

test('검색: the whole of every post is sought, and of a private one, one not yet due, one shut or thrown away since, nobody but the owner is told anything', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), kst = new Date(Date.now() + 9 * 3600e3 + 3 * 86400e3).toISOString().slice(0, 10), pic = 'a'.repeat(24) + '.jpg';
    const put = async (id, over) => assert.equal((await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ title: id, ...over }) })).status, 200);
    const ask = async (q, headers = {}) => { const r = await t.call('/log/search?q=' + encodeURIComponent(q), { headers }); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store'); return (await r.json()).hits; };
    const ids = async (q, headers) => (await ask(q, headers)).map((x) => x.id).sort();
    const open = '가나다라 '.repeat(60) + '\n## 1. 가운데 소제목\n앞말이 길게 이어지는 줄이라 잘리고, 바로 여기에 깊은 곳의 **숨은** {{red|낱말}}이 들어 있다. 뒷말.\n![바다 사진](img:' + pic + ')';
    await put('seen000001', { cat: '에세이', body: open });
    await put('lock000001', { private: true, body: '첫 줄.\n잠근 숨은 낱말' }); await put('later00001', { date: kst, body: '때 이른 숨은 낱말' });
    // a reader: past the first 140 letters, whatever the spacing, a caption and a title too; every word asked for; no marks
    const [hit, ...more] = await ask('숨은 낱말');
    assert.deepEqual(more, []); assert.equal(hit.id, 'seen000001'); assert.match(hit.line, /깊은 곳의 숨은 낱말이 들어 있다/); assert.ok(hit.line.length <= 170); assert.doesNotMatch(hit.line, /[*{}]/);
    for (const q of ['깊은곳의', '깊 은 곳', '바다 사진', '에세이 낱말', 'SEEN0', '가운데 소제목']) assert.deepEqual(await ids(q), ['seen000001'], q);
    for (const q of ['숨은 없는말', pic.slice(0, 20), 'red', '##', '', '   ', '잠근', '때 이른', 'lock000001']) assert.deepEqual(await ids(q), [], q);
    // a key that is wrong, or was given back, is a reader's
    const off = await t.owner(); await t.call('/log/session', { method: 'DELETE', headers: off });
    for (const h of [{ authorization: 'Bearer ' + 'x'.repeat(40) }, off]) assert.deepEqual(await ids('숨은 낱말', h), ['seen000001']);
    assert.deepEqual(await ids('숨은 낱말', auth), ['later00001', 'lock000001', 'seen000001']);
    // the posts are read once; one that changes is read again, and what it said before is told to nobody
    const get = t.bucket.get.bind(t.bucket); let reads = 0; t.bucket.get = (k, ...a) => { if (k.startsWith('log/posts/')) reads++; return get(k, ...a); };
    await ask('낱말'); await ask('숨은'); assert.equal(reads, 0);
    await put('seen000001', { private: true, body: open }); reads = 0; assert.deepEqual(await ids('숨은 낱말'), []); assert.equal(reads, 1);
    await put('seen000001', { body: '새로 쓴 글' }); assert.deepEqual(await ids('숨은 낱말'), []); assert.deepEqual(await ids('새로 쓴'), ['seen000001']);
    await t.call('/log/p/seen000001', { method: 'DELETE', headers: auth }); assert.deepEqual(await ids('새로 쓴'), []);
    // a post that cannot be read hides none of the others
    await put('seen000002', { body: '멀쩡한 글' }); await t.bucket.put('log/posts/brok000001.json', '{broken'); assert.deepEqual(await ids('멀쩡한'), ['seen000002']);
  } finally { t.done(); }
});

test('a 검색 that breaks off half-way leaves the next one only what it had not read', async () => {
  const t = fresh();
  try {
    for (let i = 0; i < 25; i++) await t.bucket.put(`log/posts/half0000${10 + i}.json`, JSON.stringify({ id: 'half0000' + (10 + i), date: '2026-12-01', title: '글 ' + i, body: '긴 글의 낱말' }));
    const get = t.bucket.get.bind(t.bucket); let read = [], off = true;
    t.bucket.get = async (k, ...a) => { if (!k.startsWith('log/posts/')) return get(k, ...a); if (off && k.endsWith('30.json')) throw new Error('stopped'); read.push(k); return get(k, ...a); };
    const ask = () => t.call('/log/search?q=' + encodeURIComponent('낱말'));
    assert.equal((await ask()).status, 500); assert.equal(read.length, 24);
    off = false; read = []; assert.equal((await (await ask()).json()).hits.length, 25); assert.deepEqual(read, ['log/posts/half000030.json']);
  } finally { t.done(); }
});

test('words cut to length keep whole letters: the line 검색 finds, the list\'s first words, the share card', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), whole = (s) => { assert.ok(s.isWellFormed(), JSON.stringify(s.slice(0, 3) + '…' + s.slice(-3))); return s; }, id = 'emoji00001';
    const body = '가'.repeat(20) + '😀' + '나'.repeat(29) + '찾는말' + '다'.repeat(65) + '😀' + '라'.repeat(18) + '😀' + '마'.repeat(49) + '😀 끝.';   // (one at each cut: 30 before the word, 120, 140, and 170 on)
    await t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ body }) });
    const { line } = (await (await t.call('/log/search?q=' + encodeURIComponent('찾는말'))).json()).hits[0]; assert.ok(whole(line).startsWith('나'.repeat(29) + '찾는말'));
    assert.equal(whole((await (await t.call('/log')).json()).posts[0].excerpt).length, 139);
    const card = /og:description" content="([^"]*)"/.exec(await (await t.call('/log/share/' + id)).text())[1]; assert.doesNotMatch(card, /\ufffd/); assert.equal(card.length, 119);
  } finally { t.done(); }
});

test('the first words of a post, in the list and on its share card, are its sentences: no 소제목, rule, picture or mark', async () => {
  const t = fresh();
  try {
    const auth = await t.owner(), body = '## 1. 들어가며\n---\n![바다](img:' + 'b'.repeat(24) + '.jpg)\n> **첫** 문장이다.\n##둘째\n{{lg|큰}} 말. 2 ** 3 ** 4';
    assert.equal(_test.logExcerpt(body), '첫 문장이다. ##둘째 큰 말. 2 ** 3 ** 4');
    assert.equal(_test.logExcerpt('## 소제목뿐'), '');
    await t.call('/log/p/share00002', { method: 'PUT', headers: auth, body: post({ body }) });
    assert.equal((await (await t.call('/log')).json()).posts[0].excerpt, '첫 문장이다. ##둘째 큰 말. 2 ** 3 ** 4');
    assert.match(await (await t.call('/log/share/share00002')).text(), /og:description" content="첫 문장이다\. /);
  } finally { t.done(); }
});

test('a list made the old way is made anew once from its posts by the hourly run; a save before that does not pass it off as new', async () => {
  const t = fresh(), net = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('offline'); };   // (the hourly run's other work asks outside)
    const auth = await t.owner(), put = (id, over) => t.call('/log/p/' + id, { method: 'PUT', headers: auth, body: post({ title: id, body: '## 소제목\n첫 문장.', ...over }) });
    const kept = async () => JSON.parse(await (await t.bucket.get('log/index.json')).text()), firsts = async () => Object.fromEntries((await kept()).posts.map((x) => [x.id, x.excerpt]));
    await put('older00001'); await put('older00002', { private: true }); assert.equal((await kept()).v, 2);
    const old = { posts: [...(await kept()).posts.map((x) => ({ ...x, excerpt: '## 소제목 첫 문장.' })), { id: 'gone000001', date: '2026-01-01', title: '못 읽는 글', excerpt: '그대로' }] };
    await t.bucket.put('log/index.json', JSON.stringify(old)); await t.bucket.put('log/posts/gone000001.json', 'null');
    await put('newer00001'); assert.equal((await kept()).v, 1); assert.equal((await firsts()).older00001, '## 소제목 첫 문장.');
    // changed while it was at work: the change stands, and the next hour goes on
    const get = t.bucket.get.bind(t.bucket); let once = true;
    t.bucket.get = async (k, ...a) => { const o = await get(k, ...a); if (once && k === 'log/posts/older00002.json') { once = false; await put('newer00002'); } return o; };
    await _test.logIndexRenew(t.env); assert.equal((await kept()).v, 1); assert.ok('newer00002' in await firsts());
    await worker.scheduled({ scheduledTime: Date.UTC(2026, 11, 23, 1) }, t.env, { waitUntil() {} });
    assert.deepEqual(await firsts(), { newer00002: '첫 문장.', newer00001: '첫 문장.', older00001: '첫 문장.', older00002: '첫 문장.', gone000001: '그대로' });
    const made = await kept(); assert.equal(made.v, 2); assert.equal(made.posts.find((x) => x.id === 'older00002').private, true); assert.equal(made.posts.length, 5);
    let puts = 0; const write = t.bucket.put.bind(t.bucket); t.bucket.put = (k, ...a) => { if (k === 'log/index.json') puts++; return write(k, ...a); };
    await _test.logIndexRenew(t.env); assert.equal(puts, 0);
  } finally { globalThis.fetch = net; t.done(); }
});

test('KCI is told of as a 검색', () => { assert.match(src, /'KCI 논문은 제목이나 KCI 번호로만 검색할 수 있습니다\.'/); });
