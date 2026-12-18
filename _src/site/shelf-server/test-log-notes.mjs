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

test('쪽지 is closed on the server (12.18, the owner): a note is not taken, nothing is stored, and no one is told whether one waits', async () => {
  const t = fresh();
  try {
    const r = await t.send('쪽지');
    assert.equal(r.status, 410);
    assert.equal(await t.bucket.get('log/notes.json'), null);
    assert.equal(await t.bucket.get('log/notes-rate.json'), null);
    assert.equal(await t.bucket.get('log/note-ip.json'), null);
    for (const method of ['GET', 'HEAD']) assert.equal((await t.call('/log/unread', { method })).status, 410);
  } finally { t.done(); }
});

test('the notes already kept stay the owner\'s: listed behind the Log\'s password, and deleted there', async () => {
  const t = fresh();
  try {
    await t.bucket.put('log/notes.json', JSON.stringify({ notes: [{ id: 'k3m9x2a7q1', body: '안녕하세요', date: '2026-12-01', read: false }] }));
    assert.equal((await t.call('/log/notes')).status, 401);
    const auth = await t.owner();
    const list = await (await t.call('/log/notes', { headers: auth })).json();
    assert.deepEqual(list.notes.map((n) => n.id), ['k3m9x2a7q1']);
    assert.equal((await t.call('/log/notes/k3m9x2a7q1', { method: 'DELETE', headers: auth })).status, 200);
    assert.deepEqual((await (await t.call('/log/notes', { headers: auth })).json()).notes, []);
  } finally { t.done(); }
});

test('쪽지 is gone from the pages (12.18, the owner): neither the homepage nor the Log asks for unread notes or offers a way to send one', () => {
  const home = fs.readFileSync(new URL('../script.js', import.meta.url), 'utf8');
  const log = fs.readFileSync(new URL('../log/log.js', import.meta.url), 'utf8');
  const html = fs.readFileSync(new URL('../log/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /\/api\/log\/unread/);
  assert.doesNotMatch(log, /fetch\(API \+ '\/log\/unread'/);
  assert.doesNotMatch(log, /id="note-send"|id="notes"/);
  assert.doesNotMatch(html, /id="note-bar"/);
});
