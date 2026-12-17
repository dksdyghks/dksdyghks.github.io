// 로그의 쪽지: whether a note waits unread (GET /api/log/unread) and what a sender is told when a note is not taken.
// Through the mock runtime, with a throwaway password (never the real one).
import assert from 'node:assert/strict';
import test from 'node:test';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MockR2 } from './mock.mjs';
import worker from './worker.js';

const ORIGIN = 'https://0128.kr', SALT = 'test-salt', PASS = 'test-pass-1';
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
function fresh() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'log-notes-'));
  const bucket = new MockR2(dir);
  const env = { BUCKET: bucket, ALLOWED_ORIGINS: ORIGIN + ',https://www.0128.kr', PEPPER: 'test-pepper', PIN_HASH: sha('test-pepper:123456'), LOG_SALT: SALT, LOG_PASS_HASH: sha(SALT + ':log:' + PASS), LOG_NOTE_PER_HOUR: '3' };
  const call = async (p, opt = {}) => {
    const pending = [];
    const r = await worker.fetch(new Request('https://api.test/api' + p, { ...opt, headers: { origin: ORIGIN, ...(opt.headers || {}) } }), env, { waitUntil: (w) => pending.push(w) });
    await Promise.allSettled(pending);
    return r;
  };
  const send = (body, ip = '203.0.113.7') => call('/log/note', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify({ body }) });
  const owner = async () => ({ authorization: 'Bearer ' + (await (await call('/log/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: PASS }) })).json()).token });
  const unread = async (opt) => { const r = await call('/log/unread', opt); return { r, text: await r.text() }; };
  return { dir, bucket, env, call, send, owner, unread, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const YES = '{"unread":true}', NO = '{"unread":false}';

test('unread: public, exactly one of two bodies, never cached, CORS as the other public reads', async () => {
  const t = fresh();
  try {
    let { r, text } = await t.unread();
    assert.equal(r.status, 200); assert.equal(text, NO);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
    assert.match(r.headers.get('content-type'), /^application\/json/);
    assert.equal((await t.send('첫 쪽지')).status, 201);
    ({ r, text } = await t.unread()); assert.equal(r.status, 200); assert.equal(text, YES);
    assert.equal((await t.send('둘째 쪽지')).status, 201);
    assert.equal((await t.unread()).text, YES, 'two unread notes read exactly as one does');
    const list = await call(t, '/log', 'GET'); assert.equal(list.notes, undefined, 'a reader\'s list still says nothing of the notes');
    assert.equal((await t.unread({ headers: { origin: 'https://evil.example' } })).r.headers.get('access-control-allow-origin'), ORIGIN, 'another origin is not echoed');
    assert.equal((await t.unread({ method: 'HEAD' })).r.status, 200);
    for (const m of ['POST', 'PUT', 'DELETE']) assert.equal((await t.call('/log/unread', { method: m })).status, 405);
  } finally { t.done(); }
});
async function call(t, p, method, headers) { return (await t.call(p, { method, headers })).json(); }

test('unread: it reads the box\'s label only, not the notes; a failure reads as false', async () => {
  const t = fresh();
  try {
    await t.send('쪽지');
    const got = []; const get = t.bucket.get.bind(t.bucket), head = t.bucket.head.bind(t.bucket);
    t.bucket.get = (k, o) => { got.push(k); return get(k, o); };
    assert.equal((await t.unread()).text, YES);
    assert.deepEqual(got, [], 'no object is read: the answer comes from the label');
    t.bucket.get = get;
    t.bucket.head = async () => { throw new Error('storage down'); };
    const { r, text } = await t.unread(); assert.equal(r.status, 200); assert.equal(text, NO);
    t.bucket.head = head;
  } finally { t.done(); }
});

test('unread: gone once the owner has read or deleted every note; the same answer with or without the owner\'s key', async () => {
  const t = fresh();
  try {
    await t.send('하나'); await t.send('둘');
    const auth = await t.owner();
    const { notes, unread } = await call(t, '/log/notes', 'GET', auth);
    assert.equal(unread, 2); assert.equal(notes.length, 2);
    assert.equal((await t.unread({ headers: auth })).text, YES, 'no count for the owner here either');
    assert.equal((await t.call('/log/notes/' + notes[0].id + '/read', { method: 'POST', headers: auth })).status, 200);
    assert.equal((await t.unread()).text, YES, 'one still unread');
    assert.equal((await t.call('/log/notes/' + notes[1].id, { method: 'DELETE', headers: auth })).status, 200);
    assert.equal((await t.unread()).text, NO, 'the unread one deleted, the other read');
    await t.send('셋');
    assert.equal((await t.unread()).text, YES);
    const again = await call(t, '/log/notes', 'GET', auth);
    await t.call('/log/notes/' + again.notes[0].id + '/read', { method: 'POST', headers: auth });
    assert.equal((await t.unread()).text, NO);
    assert.equal((await t.call('/log/notes?read=1', { method: 'DELETE', headers: auth })).status, 200);
    assert.equal((await t.unread()).text, NO, 'an emptied box');
  } finally { t.done(); }
});

test('unread: a box written before the label existed is read once and labelled then; later questions read the label only', async () => {
  const t = fresh();
  try {
    const note = (read) => ({ id: 'abcdefghij', date: '2026-12-01', body: '예전 쪽지', name: '', reply: '', read });
    const raw = JSON.stringify({ notes: [note(false)] });
    await t.bucket.put('log/notes.json', raw, { customMetadata: { n: '1' } });
    assert.equal((await t.unread()).text, YES);
    assert.equal((await t.bucket.head('log/notes.json')).customMetadata.u, '1', 'labelled by the first question');
    assert.equal(await (await t.bucket.get('log/notes.json')).text(), raw, 'its notes kept byte for byte');
    const got = []; const get = t.bucket.get.bind(t.bucket);
    t.bucket.get = (k, o) => { got.push(k); return get(k, o); };
    assert.equal((await t.unread()).text, YES); assert.deepEqual(got, [], 'the second question reads no notes');
    t.bucket.get = get;
    await t.bucket.put('log/notes.json', JSON.stringify({ notes: [note(true)] }), { customMetadata: { n: '1' } });
    assert.equal((await t.unread()).text, NO);
    assert.equal((await t.bucket.head('log/notes.json')).customMetadata.u, '0');
    await t.send('새 쪽지');
    assert.equal((await t.bucket.head('log/notes.json')).customMetadata.u, '1');
    // a box that cannot be read: false, and left exactly as it is
    await t.bucket.put('log/notes.json', '{"notes":[', { customMetadata: { n: '1' } });
    assert.equal((await t.unread()).text, NO);
    assert.equal(await (await t.bucket.get('log/notes.json')).text(), '{"notes":[');
    assert.equal((await t.bucket.head('log/notes.json')).customMetadata.u, undefined);
  } finally { t.done(); }
});

test('unread: the homepage\'s own request (its address, a plain GET, credentials omitted) is answered for both of the site\'s origins', async () => {
  const src = fs.readFileSync(new URL('../script.js', import.meta.url), 'utf8');
  const m = /'https:\/\/bookshelf\.yhahn0128\.workers\.dev(\/api\/log\/unread)'/.exec(src);
  assert.ok(m, 'the homepage asks /api/log/unread on the worker');
  assert.match(src, /fetch\(URL_, \{ cache: 'no-store', credentials: 'omit', mode: 'cors'/, 'a simple request: no headers of its own, so no preflight');
  const t = fresh();
  try {
    await t.send('쪽지');
    for (const origin of ['https://0128.kr', 'https://www.0128.kr']) {
      const r = await t.call(m[1].slice(4), { headers: { origin } });
      assert.equal(r.status, 200); assert.equal(await r.text(), YES);
      assert.equal(r.headers.get('access-control-allow-origin'), origin);
      assert.equal(r.headers.get('vary'), 'origin');
      assert.equal(r.headers.get('cache-control'), 'no-store');
      for (const h of ['etag', 'last-modified', 'x-count', 'access-control-allow-credentials', 'set-cookie']) assert.equal(r.headers.get(h), null, h);
    }
    const pre = await t.call('/log/unread', { method: 'OPTIONS', headers: { origin: 'https://0128.kr', 'access-control-request-method': 'GET' } });
    assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), 'https://0128.kr');
    // the same headers for yes and no: only the one word differs
    const yes = await t.unread(), names = [...yes.r.headers.keys()].sort();
    const auth = await t.owner();
    for (const n of (await call(t, '/log/notes', 'GET', auth)).notes) await t.call('/log/notes/' + n.id, { method: 'DELETE', headers: auth });
    const no = await t.unread(); assert.equal(no.text, NO);
    assert.deepEqual([...no.r.headers.keys()].sort(), names);
  } finally { t.done(); }
});

test('a note not taken: the same answer for the sender\'s hour, everyone\'s day and a full box', async () => {
  const t = fresh();
  try {
    const seen = async (r) => ({ status: r.status, body: await r.text() });
    for (let i = 0; i < 3; i++) assert.equal((await t.send('쪽지 ' + i)).status, 201);
    const hour = await seen(await t.send('넷째'));   // (LOG_NOTE_PER_HOUR: 3)
    assert.equal(hour.status, 429); assert.deepEqual(JSON.parse(hour.body), { error: 'too_many', retry: 'hour' });
    // everyone's day: the count as the worker keeps it, set to its limit
    const rate = JSON.parse(await (await t.bucket.get('log/notes-rate.json')).text());
    await t.bucket.put('log/notes-rate.json', JSON.stringify({ ...rate, total: 200 }));
    const day = await seen(await t.send('다른 사람', '203.0.113.99'));
    assert.deepEqual(day, hour);
    await t.bucket.put('log/notes-rate.json', JSON.stringify({ ...rate, total: 3 }));
    // a full box (its size rides on the object)
    const box = JSON.parse(await (await t.bucket.get('log/notes.json')).text());
    const many = Array.from({ length: 500 }, (_, i) => ({ id: String(i).padStart(10, 'a'), date: '2026-12-01', body: 'x', name: '', reply: '', read: true }));
    await t.bucket.put('log/notes.json', JSON.stringify({ notes: many }), { customMetadata: { n: '500', u: '0' } });
    const full = await seen(await t.send('가득', '203.0.113.50'));
    assert.deepEqual(full, hour, 'a full box cannot be told from the hourly limit');
    assert.equal(JSON.parse(await (await t.bucket.get('log/notes.json')).text()).notes.length, 500, 'nothing is pushed out');
    assert.equal(JSON.parse(await (await t.bucket.get('log/notes-rate.json')).text()).total, 3, 'a refused send is not counted');
    assert.equal((await t.unread()).text, NO, 'a full box of read notes: still only yes or no');
    // (the box filling between the first look and the write: refused the same way, and the send given back)
    await t.bucket.put('log/notes.json', JSON.stringify({ notes: many }), { customMetadata: { n: '499', u: '0' } });
    const late = await seen(await t.send('늦게', '203.0.113.51'));
    assert.deepEqual(late, hour);
    assert.equal(JSON.parse(await (await t.bucket.get('log/notes-rate.json')).text()).total, 3);
    await t.bucket.put('log/notes.json', JSON.stringify(box), { customMetadata: { n: String(box.notes.length), u: '1' } });
    // the owner still sees the box's size and limit, as before
    const auth = await t.owner(), d = await call(t, '/log/notes', 'GET', auth);
    assert.equal(d.max, 500); assert.equal(d.unread, 3);
  } finally { t.done(); }
});

test('sending still keeps what it kept: a honeypot is told all went well and nothing is stored', async () => {
  const t = fresh();
  try {
    const r = await t.call('/log/note', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body: '광고', website: 'http://spam.example' }) });
    assert.equal(r.status, 201);
    assert.equal(await t.bucket.head('log/notes.json'), null);
    assert.equal((await t.unread()).text, NO);
    assert.equal((await t.call('/log/note', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body: 'x', name: '가'.repeat(41) }) })).status, 400, 'a name over 40 letters is refused');
    assert.equal((await t.call('/log/note', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body: 'x', reply: 'a'.repeat(121) }) })).status, 400, 'a reply over 120 letters is refused');
  } finally { t.done(); }
});
