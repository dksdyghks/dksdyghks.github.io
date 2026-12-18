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
