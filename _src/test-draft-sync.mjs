// 내 원고 between the devices of a room (drafts.js syncDrafts) against the room's own server code (worker.js, /api/drafts):
// a change goes to the others, a deletion too, and what two devices wrote at once is kept on both, the second as a 충돌 사본.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { MockR2 } from './site/shelf-server/mock.mjs';
import worker from './site/shelf-server/worker.js';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const D = await import(new URL(dir + '/drafts.js', import.meta.url)), room = '1502';
  async function setup(t) {
    const tmp = mkdtempSync(join(tmpdir(), 'draft-sync-'));
    t.after(() => rmSync(tmp, { recursive: true, force: true }));
    const env = { BUCKET: new MockR2(tmp), ALLOWED_ORIGINS: 'http://localhost', PEPPER: 'p', PIN_HASH: createHash('sha256').update('p:739164').digest('hex') };
    const call = async (path, method, body, token) => {
      const r = await worker.fetch(new Request('http://localhost' + path, { method, headers: { origin: 'http://localhost', 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) }), env, { waitUntil() {} });
      if (!r.ok) throw Object.assign(new Error('drafts request'), { status: r.status });
      return r.json();
    };
    const { token } = await call('/api/login', 'POST', { pin: '739164', device: 'test' });
    const ask = (path, body) => call('/api/drafts' + path, body ? 'PUT' : 'GET', body, token);
    const device = () => {
      const kv = new Map(), sent = [];
      const store = { get: async (s, k) => structuredClone(kv.get(k)), put: async (s, k, v) => { kv.set(k, structuredClone(v)); }, entries: async (s, p = '') => [...kv].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, structuredClone(v)]),
        swap: async (s, k, rev, v, more = []) => { if ((kv.get(k)?.rev || '') !== rev) return false; for (const [a, b] of [[k, v], ...more]) b ? kv.set(a, structuredClone(b)) : kv.delete(a); return true; } };
      const d = { kv, store, sent, request: ask, active: () => true, pane: () => null };
      d.sync = () => D.syncDrafts({ room, store, request: async (p, b) => { if (b) sent.push(b); return d.request(p, b); }, active: () => d.active(), pane: () => d.pane() });
      d.save = (x) => D.write(store, room, x);
      d.all = async () => (await D.readAll(store, room)).map((x) => [x.title, x.blocks.map((b) => b.text).join('|')]).sort((x, y) => (x[0] < y[0] ? -1 : 1));
      d.one = async (title) => (await D.readAll(store, room)).find((x) => x.title === title);
      d.left = () => D.unsentDrafts(store, room);
      return d;
    };
    return { ask, device };
  }
  const draft = (title, text) => { const d = D.create(title); d.blocks[1].text = text; return d; };
  const edit = (d, text) => ({ ...d, blocks: [d.blocks[0], { ...d.blocks[1], text }] });

  test(dir + ' drafts already on a device go up at its first round, come to the next one, and settle', async (t) => {
    const { device } = await setup(t), a = device(), b = device();
    await a.save(draft('초고', '하나')); await a.save(draft('둘째', '둘'));
    assert.equal(await a.left(), 2);
    assert.deepEqual(await a.sync(), { status: 'complete', copies: 0 });
    assert.equal(await a.left(), 0);
    await b.sync();
    assert.deepEqual(await b.all(), await a.all());
    assert.equal((await b.all()).length, 2);
    const mine = await b.one('초고');
    await b.save(edit(mine, '고침')); assert.equal(await b.left(), 1);
    await b.sync(); await a.sync();
    assert.equal((await a.one('초고')).blocks[1].text, '고침');
    const n = a.sent.length + b.sent.length;
    await a.sync(); await b.sync();
    assert.equal(a.sent.length + b.sent.length, n, 'a settled round writes nothing');
  });

  test(dir + ' whether anything is written here: not with no draft or an empty one, yes with one on this device, one the server alone had after a round, words kept late or a record this app cannot read; no more once it is deleted', async (t) => {
    const { device } = await setup(t), a = device(), b = device(), is = (d) => D.written(d.store, room);
    await a.save(D.create()); assert.equal(await is(a), false);
    await a.save(draft('', '한 줄')); assert.equal(await is(a), true);
    assert.equal(await is(b), false); await a.sync(); await b.sync(); assert.equal(await is(b), true, 'brought by the round');
    for (const d of await D.readAll(b.store, room)) await D.remove(b.store, room, d);
    assert.equal(await is(b), false); await b.sync(); await a.sync(); assert.equal(await is(a), false, 'deleted everywhere');
    b.kv.set(D.keyOf(room, 'later'), { v: 99, id: 'later' }); assert.equal(await is(b), true);
    const kept = new Map(); globalThis.localStorage = { get length() { return kept.size; }, key: (i) => [...kept.keys()][i], getItem: (k) => kept.get(k), setItem: (k, v) => kept.set(k, v) };
    try { D.stash(room, draft('', '마지막 말'), ['']); assert.equal(await is(a), true); } finally { delete globalThis.localStorage; }
  });

  test(dir + ' whether anything is written here is asked before the round with the server, not held up by it, and again after it', async () => {
    const app = readFileSync(new URL(dir + '/app.js', import.meta.url), 'utf8'), did = []; let answer;
    const code = app.slice(app.indexOf('async function syncDraftsNow('), app.indexOf('async function draftsLeft(')).replace("import('./drafts.js')", 'load()');
    const run = Function('did', 'load', `let draftsRun=null,draftsNone=0,draftsSaved=false; const ROOM='1502',store={},api={hasToken:()=>true},document={},navigator={},draftsRequest=0,notebookAllowed=()=>true,toast=()=>{},queueDrafts=()=>{},noteDrafts=()=>did.push('asked'); ${code};return syncDraftsNow`)(did, async () => ({ syncDrafts: () => { did.push('round'); return new Promise((ok) => { answer = ok; }); } }));
    const done = run(); await new Promise(setImmediate); assert.deepEqual(did, ['asked', 'round']);
    answer({ status: 'complete', copies: 0 }); await done; assert.deepEqual(did, ['asked', 'round', 'asked']);
  });

  test(dir + ' both sides changed: both are kept on both devices, the second as a 충돌 사본, once', async (t) => {
    const { device } = await setup(t), a = device(), b = device();
    await a.save(draft('초고', '처음')); await a.sync(); await b.sync();
    await a.save(edit(await a.one('초고'), '갑이 쓴 말')); await b.save(edit(await b.one('초고'), '을이 쓴 말'));
    await a.sync();
    assert.deepEqual(await b.sync(), { status: 'complete', copies: 1 });
    await a.sync(); await b.sync();
    assert.deepEqual(await a.all(), [['초고', '|갑이 쓴 말'], ['초고 (충돌 사본)', '|을이 쓴 말']]);
    assert.deepEqual(await b.all(), await a.all());
    assert.equal(await b.left(), 0);
    // the same words on both sides are no conflict
    await a.save(edit(await a.one('초고'), '같은 말')); await b.save(edit(await b.one('초고'), '같은 말'));
    await a.sync(); assert.equal((await b.sync()).copies, 0);
    assert.equal((await b.all()).length, 2);
  });

  test(dir + ' a deletion goes across and stays; words written since on another device are not lost', async (t) => {
    const { device } = await setup(t), a = device(), b = device(), away = device();
    await a.save(draft('지울 글', 'ㄱ')); await a.save(draft('고칠 글', 'ㄴ'));
    for (const d of [a, b, away]) await d.sync();
    await D.remove(a.store, room, await a.one('지울 글')); await D.remove(a.store, room, await a.one('고칠 글'));
    assert.equal(await a.left(), 2, 'a deletion not sent yet is a change not sent');
    await b.save(edit(await b.one('고칠 글'), 'ㄴ 이어 씀'));
    await a.sync(); await b.sync(); await a.sync();
    assert.deepEqual(await b.all(), [['고칠 글 (충돌 사본)', '|ㄴ 이어 씀']]);
    assert.deepEqual(await a.all(), await b.all());
    await away.sync();   // (long away, with both drafts: neither comes back)
    assert.deepEqual(await away.all(), await b.all());
    await a.sync(); assert.equal((await a.all()).length, 1);
    // changed on the server before the deletion here is sent: the newer words come back
    const c = await a.one('고칠 글 (충돌 사본)');
    await D.remove(a.store, room, c); await b.save(edit(await b.one(c.title), '더 씀')); await b.sync(); await a.sync();
    assert.deepEqual(await a.all(), [['고칠 글 (충돌 사본)', '|더 씀']]);
  });

  test(dir + ' an answer that never came, a server without the route, and one gone in the middle lose and double nothing', async (t) => {
    const { ask, device } = await setup(t), a = device(), b = device();
    await a.save(draft('초고', '하나'));
    a.request = async () => { throw Object.assign(new Error('old server'), { status: 404 }); };
    await assert.rejects(a.sync(), (e) => e.status === 404);
    assert.equal(await a.left(), 1); assert.equal((await a.all()).length, 1);
    a.request = async (p, body) => { const r = await ask(p, body); if (body) throw new Error('lost'); return r; };
    await assert.rejects(a.sync());
    a.request = ask;
    await a.save(edit(await a.one('초고'), '둘'));   // (written on, after a sending whose answer was lost)
    assert.deepEqual(await a.sync(), { status: 'complete', copies: 0 });
    await b.sync();
    assert.deepEqual(await b.all(), [['초고', '|둘']]);
    // deleted, the answer lost again
    await D.remove(a.store, room, await a.one('초고'));
    a.request = async (p, body) => { const r = await ask(p, body); if (body) throw new Error('lost'); return r; };
    await assert.rejects(a.sync());
    a.request = ask; await a.sync(); await b.sync();
    assert.deepEqual([await a.all(), await b.all(), await a.left()], [[], [], 0]);
    b.active = () => false; await b.save(draft('나중', ''));
    assert.equal((await b.sync()).status, 'stopped');
  });

  test(dir + ' two sendings gone wrong, one after its arrival and one before: no 충돌 사본 of the reader\'s own words', async (t) => {
    const { ask, device } = await setup(t), a = device(), b = device();
    await a.save(draft('초고', '하나')); await a.sync(); await b.sync();
    const after = async (p, body) => { const r = await ask(p, body); if (body) throw new Error('lost'); return r; };
    const before = async (p, body) => { if (body) throw new Error('lost'); return ask(p, body); };
    await a.save(edit(await a.one('초고'), '둘')); a.request = after; await assert.rejects(a.sync());
    for (const text of ['셋', '넷']) { await a.save(edit(await a.one('초고'), text)); a.request = before; await assert.rejects(a.sync()); }
    a.request = ask; assert.deepEqual(await a.sync(), { status: 'complete', copies: 0 });
    // one given up here that arrives late, after the next list was read
    let late; await a.save(edit(await a.one('초고'), '다섯'));
    a.request = async (p, body) => { if (body) { late = [p, body]; throw new Error('timeout'); } return ask(p, body); };
    await assert.rejects(a.sync());
    await a.save(edit(await a.one('초고'), '여섯'));
    a.request = async (p, body) => { if (body && late) { const l = late; late = null; await ask(...l); } return ask(p, body); };
    assert.equal((await a.sync()).status, 'retry');
    assert.deepEqual(await a.sync(), { status: 'complete', copies: 0 });
    await b.sync();
    assert.deepEqual(await b.all(), [['초고', '|여섯']]); assert.deepEqual(await a.all(), await b.all());
  });

  test(dir + ' the words of a page that went away: put in their draft, a copy only when it changed elsewhere since', async (t) => {
    const { device } = await setup(t), a = device(), ls = new Map(), was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { get length() { return ls.size; }, key: (i) => [...ls.keys()][i] ?? null, getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v), removeItem: (k) => ls.delete(k) } });
    t.after(() => { if (was) Object.defineProperty(globalThis, 'localStorage', was); else delete globalThis.localStorage; });
    const put = () => D.recover(a.store, room), one = draft('초고', '하나');
    D.stash(room, one, ['', '']); await Promise.all([put(), put()]);   // (never saved before)
    assert.deepEqual(await a.all(), [['초고', '|하나']]); assert.equal(ls.size, 0);
    let now = await a.one('초고');
    D.stash(room, edit(now, '하나 둘'), [now.rev, '']); await put();
    assert.deepEqual(await a.all(), [['초고', '|하나 둘']]);
    // saved after all as the page went, or an earlier saving was: no copy
    now = await a.one('초고'); await D.write(a.store, room, edit(now, '셋'), 5, 'coming');
    D.stash(room, edit(now, '셋'), [now.rev, '']); await put();
    D.stash(room, edit(now, '셋 넷'), [now.rev, 'coming']); await put();
    assert.deepEqual(await a.all(), [['초고', '|셋 넷']]);
    // changed by another window or device since; left while a pane is still saving it; another room's is not this one's
    now = await a.one('초고'); await a.save(edit(now, '다른 말'));
    D.stash(room, edit(now, '여기 말'), [now.rev, '']); D.stash('0608', one, ['']);
    await D.recover(a.store, room, () => true); assert.equal(ls.size, 2);
    assert.equal(await a.left(), 2, 'a sign-out counts them too');
    assert.deepEqual(await a.all(), [['초고', '|다른 말'], ['초고 (충돌 사본)', '|여기 말']]);
    // two windows of one browser closed at once on the same draft: the words of both
    const D2 = await import(new URL(dir + '/drafts.js?2', import.meta.url)); now = await a.one('초고');
    D.stash(room, edit(now, '첫 창'), [now.rev]); D2.stash(room, edit(now, '둘째 창'), [now.rev]);
    await put();
    assert.deepEqual((await a.all()).map((x) => x[1]).sort(), ['|둘째 창', '|여기 말', '|첫 창']);
    // it could not be put in the store (full): it stays put by, and a sign-out counts it
    const { swap } = a.store, left = await a.left();
    D.stash(room, draft('못 넣은 글', '말'), ['']); D.stash(room, edit(await a.one('초고'), '다시'), []); a.store.swap = async () => { throw new Error('full'); };
    assert.equal(await a.left(), left + 1, 'a draft not sent yet is counted once'); a.store.swap = swap;
    await put(); assert.equal((await a.one('못 넣은 글')).blocks[1].text, '말');
    assert.deepEqual([...ls.keys()].map((k) => k.startsWith('shelf.') && k.includes('0608')), [true]);   // (shelf.…: cleared at a sign-out)
  });

  test(dir + ' the first round of an empty device is known as such until all are here', async (t) => {
    const { ask, device } = await setup(t), a = device(), b = device();
    for (const x of ['하나', '둘', '셋']) await a.save(draft(x, x));
    await a.sync(); assert.equal(await D.arriving(a.store, room), false);
    let n = 0;
    b.request = async (p, body) => { if (p && ++n > 1) throw new Error('cut'); return ask(p, body); };
    await assert.rejects(b.sync());
    assert.equal((await b.all()).length, 1); assert.equal(await D.arriving(b.store, room), true);
    b.request = ask; await b.sync();
    assert.equal((await b.all()).length, 3); assert.equal(await D.arriving(b.store, room), false);
  });

  test(dir + ' a sign-out while a round was under way leaves only what was last agreed on: the next sign-in deletes nothing', async (t) => {
    const { ask, device } = await setup(t), a = device();
    await a.save(draft('초고', '하나')); await a.save(draft('둘째', '둘')); await a.sync();
    await a.save(edit(await a.one('초고'), '하나 둘'));
    const all = await a.all();
    // the drafts are wiped, the answer comes after it, and what the round knew is written again
    a.request = async (p, body) => { const r = await ask(p, body); if (body) { a.kv.clear(); a.active = () => false; } return r; };
    await a.sync();
    a.request = ask; a.active = () => true;
    assert.equal(await a.left(), 0, 'nothing here waits to be sent');
    await a.sync(); await a.sync();
    assert.deepEqual(await a.all(), all);
    assert.ok((await ask('')).drafts.every((d) => !d.gone));
    // a deletion asked for still goes, and leaves nothing behind here
    await D.remove(a.store, room, await a.one('둘째')); assert.equal(await a.left(), 1);
    await a.sync(); assert.equal(await a.left(), 0);
    assert.equal((await ask('')).drafts.filter((d) => d.gone).length, 1);
    await a.save(draft('안 보낸 글', '')); await D.remove(a.store, room, await a.one('안 보낸 글'));
    assert.equal(await a.left(), 0); await a.sync();
    assert.ok([...a.kv.keys()].every((k) => k === D.syncKey(room) || k.startsWith(D.prefix(room))));
  });

  test(dir + ' written elsewhere between the list and the write: refused, and settled at the next round', async (t) => {
    const { ask, device } = await setup(t), a = device(), b = device();
    await a.save(draft('초고', '처음')); await a.sync(); await b.sync();
    await a.save(edit(await a.one('초고'), '갑')); await b.save(edit(await b.one('초고'), '을'));
    a.request = async (p, body) => { if (body) { a.request = ask; await b.sync(); } return ask(p, body); };
    assert.equal((await a.sync()).status, 'retry');
    assert.deepEqual(await a.sync(), { status: 'complete', copies: 1 });
    assert.deepEqual(await a.all(), [['초고', '|을'], ['초고 (충돌 사본)', '|갑']]);
  });

  test(dir + ' the pane: a draft being typed in is not touched; changed while the round runs, it is kept too', async (t) => {
    const { ask, device } = await setup(t), a = device(), b = device(), told = [];
    await a.save(draft('초고', '처음')); await a.sync(); await b.sync();
    await a.save(edit(await a.one('초고'), '갑')); await a.sync();
    let hold = true;
    b.pane = () => ({ hold: () => hold, took: async (id, copy) => { told.push([id, copy?.title]); }, done() {} });
    assert.equal((await b.sync()).status, 'retry');
    assert.equal((await b.one('초고')).blocks[1].text, '처음');
    hold = false;
    b.request = async (p, body) => { const r = await ask(p, body); if (p && !body) { b.request = ask; await b.save(edit(await b.one('초고'), '을')); } return r; };
    assert.equal((await b.sync()).status, 'retry');
    assert.equal((await b.one('초고')).blocks[1].text, '을');
    await b.sync();
    assert.deepEqual(told.map((x) => x[1]), ['초고 (충돌 사본)']);
    assert.equal((await b.all()).length, 2);
  });

  test(dir + ' a record this app cannot read, here or there, is left alone; one refused as too large stops no other', async (t) => {
    const { ask, device } = await setup(t), a = device();
    a.kv.set(D.keyOf(room, 'odd'), { v: 9, id: 'odd', rev: 'x' });
    await a.save(draft('큰 글', '크다')); await a.save(draft('작은 글', '작다'));
    const failed = [];
    a.pane = () => ({ hold: () => false, took: async () => {}, done: (base, f) => failed.push(...f.values()) });
    a.request = async (p, body) => { if (body?.draft?.title === '큰 글') throw Object.assign(new Error('large'), { status: 413 }); return ask(p, body); };
    assert.equal((await a.sync()).status, 'complete');
    assert.deepEqual(failed, [413]);
    assert.equal(await a.left(), 2);
    assert.deepEqual(a.kv.get(D.keyOf(room, 'odd')), { v: 9, id: 'odd', rev: 'x' });
    assert.equal((await ask('')).drafts.length, 1);
    await assert.rejects(D.syncDrafts({ room: '0608', store: a.store, request: ask, active: () => true, pane: () => null }), /drafts-response/);
  });

  test(dir + ' a deleted draft brought back from a backup is a draft again, under its own title', async (t) => {
    const { device } = await setup(t), a = device(), b = device();
    await a.save(draft('초고', '하나')); await a.sync(); await b.sync();
    const old = await a.one('초고');
    await D.remove(a.store, room, old); await a.sync();
    await a.save({ ...old, rev: '' }); await a.sync(); await b.sync();
    assert.deepEqual(await b.all(), [['초고', '|하나']]);
    assert.deepEqual(await a.all(), await b.all());
    assert.equal(await a.left(), 0);
  });
}
