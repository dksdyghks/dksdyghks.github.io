// 근거함을 연구실 서버에도: 기기마다 같은 행이 되도록 맞추고(지운 것은 지운 대로, 두 곳에서 고친 것은 둘 다 남게),
// 이 기기에서 그사이 바뀐 행은 덮어쓰지 않는다. 저장은 store.js 그대로, 기기마다 제 IndexedDB(아래의 모의)로.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.IDBRequest = class {};
globalThis.IDBKeyRange = { bound: (lo, hi) => ({ lo, hi }) };
// one browser's database: one transaction after another, each kept whole or not at all (full: no room left)
function database() {
  const me = { kv: new Map(), full: false };
  let last = Promise.resolve();
  const transaction = () => {
    const asked = [];
    let view, dead = false;
    const ask = (act) => { const r = new IDBRequest(); asked.push([r, act]); return r; };
    const t = { abort: () => { dead = true; }, objectStore: () => ({
      get: (k) => ask(() => structuredClone(view.get(k))), getKey: (k) => ask(() => (view.has(k) ? k : undefined)),
      getAll: ({ lo, hi }) => ask(() => [...view].filter(([k]) => k >= lo && k <= hi).map(([, v]) => structuredClone(v))),
      put: (v, k) => ask(() => { if (me.full) t.abort(); else view.set(k, structuredClone(v)); }), add: (v, k) => ask(() => { view.set(k, structuredClone(v)); }), delete: (k) => ask(() => { view.delete(k); }) }) };
    last = last.then(async () => {
      view = new Map(me.kv);
      await null;
      while (asked.length && !dead) { const [r, act] = asked.shift(); r.result = act(); if (!dead) r.onsuccess?.({ target: r }); await null; }
      if (dead) t.onabort(); else { me.kv = view; t.oncomplete(); }
    });
    return t;
  };
  me.open = () => { const r = {}; setTimeout(() => { r.result = { transaction, close() {} }; r.onsuccess(); }); return r; };
  return me;
}

let n = 0;
for (const dir of ['site/shelf', '../1502', '../0608']) {
  const ev = await import(new URL(dir + '/evidence.js', import.meta.url));
  const memos = await import(new URL(dir + '/memos.js', import.meta.url));
  const storeJs = readFileSync(new URL(dir + '/store.js', import.meta.url), 'utf8');
  const room = '1502';
  async function device(server) {
    const db = database(), store = await import('data:text/javascript;base64,' + Buffer.from(storeJs + '\n//' + ++n).toString('base64'));
    globalThis.indexedDB = db;
    await store.get('kv', 'open');
    return { db, store, rows: () => store.evidenceRows(room), drop: (r) => store.saveEvidence(room, [], [r]), save: async (r) => (await store.saveEvidence(room, [r]))[0], all: (put, gone) => store.saveEvidence(room, put, gone),
      sync: (o = {}) => ev.syncEvidence({ room, store, active: () => true, request: (path, body) => server.request(path, body, o) }) };
  }
  function server() {
    let doc = { tag: '', rows: [] }, n = 0;
    const s = { puts: 0, sent: [], lose: () => { doc = { tag: '', rows: [] }; },
      async request(path, body, o) {
        if (o.before) await o.before(body);
        if (!body) return structuredClone({ format: '0128-evidence', version: 1, room, tag: doc.tag, since: doc.since, rows: doc.rows });
        if (body.tag !== doc.tag) throw Object.assign(new Error('stale'), { status: 409 });
        s.puts++; s.sent.push(body.rows);
        doc = { tag: 't' + ++n, since: doc.since || 's' + n, rows: structuredClone(body.rows) };
        if (o.lost) throw new Error('no answer');
        return { format: '0128-evidence', version: 1, room, tag: doc.tag, since: doc.since };
      } };
    return s;
  }
  const row = (issue, id, memo = '') => ({ issue, kind: '판례', title: id, cite: '대법원 ' + id, identity: id, url: '', file: '', page: 0, stage: 0, memo });

  const words = async (d) => (await d.rows()).map((r) => [r.issue, r.identity, r.memo].join('|')).sort();
  const settle = async (...ds) => { for (let i = 0; i < 3; i++) for (const d of ds) assert.equal(await d.sync(), 'complete'); };

  test(dir + ' rows go to the server and to another device; a deletion goes both ways', async () => {
    const srv = server(), a = await device(srv), b = await device(srv);
    const x = await a.save({ ...row('쟁점', '2016두1', '메모'), local: 'only here' }), y = await a.save(row('쟁점', '2017두2'));
    assert.equal(await a.sync(), 'complete');
    assert.equal(srv.puts, 1);
    assert.deepEqual(srv.sent[0].map((r) => Object.keys(r).includes('local')), [false, false]);   // (the row's own fields only)
    assert.equal(await b.sync(), 'complete');
    assert.deepEqual((await b.rows()).map((r) => r.rev).sort(), [x.rev, y.rev].sort());
    assert.equal(srv.puts, 1);                       // (nothing new from b)
    await a.drop(x);
    assert.equal(await a.sync(), 'complete');
    assert.equal(await b.sync(), 'complete');
    assert.deepEqual((await b.rows()).map((r) => r.identity), ['2017두2']);
    await b.drop(y);
    await settle(b, a);                              // (and stays so)
    assert.deepEqual(await a.rows(), []);
  });

  test(dir + ' a server that has lost the rows has deleted none: they go up again, whichever device is first, and no last word is lost', async () => {
    for (const late of [0, 1]) {
      const srv = server(), a = await device(srv), b = await device(srv), order = late ? [b, a] : [a, b];
      const x = await a.save(row('쟁점', '2016두1', '처음')); await a.save(row('쟁점', '2017두2', '그대로'));
      await settle(a, b); srv.lose();
      await settle(...order); for (const d of order) assert.deepEqual(await words(d), ['쟁점|2016두1|처음', '쟁점|2017두2|그대로']);
      // (b has not heard of a's last words when the server loses them: what b had stays beside them as a copy)
      await a.save({ ...x, memo: '이어 쓴 말' }); await a.save(row('쟁점', '2018두3', '마지막 말')); await a.sync(); srv.lose();
      await settle(...order); for (const d of order) assert.deepEqual((await words(d)).map((w) => w.replace(/ 사본 1/, '')).sort(), ['쟁점|2016두1|이어 쓴 말', '쟁점|2016두1|처음', '쟁점|2017두2|그대로', '쟁점|2018두3|마지막 말']);
      // (all deleted by hand is another thing: that goes everywhere)
      for (const r of await b.rows()) await b.drop(r);
      await settle(b, a); assert.deepEqual(await a.rows(), []);
    }
  });

  test(dir + ' a row changed on two devices: both texts stay on both, and no round adds another', async () => {
    const srv = server(), a = await device(srv), b = await device(srv), c = await device(srv);
    const x = await a.save(row('쟁점', '2016두1'));
    await settle(a, b, c);
    await a.save({ ...x, memo: '전화에서' }); await b.save({ ...x, memo: 'PC에서' }); await c.save({ ...x, memo: 'iPad에서' });
    await settle(a, b, c);
    const both = ['쟁점|2016두1 사본 1|PC에서', '쟁점|2016두1 사본 2|iPad에서', '쟁점|2016두1|전화에서'];
    for (const d of [a, b, c]) assert.deepEqual(await words(d), both);
    const puts = srv.puts;
    await settle(a, b, c); assert.equal(srv.puts, puts);
    // a copy changed on two devices is copied beside the same row
    const copy = (await a.rows()).find((r) => r.memo === 'PC에서');
    await a.save({ ...copy, memo: '하나' }); await b.save({ ...copy, memo: '둘' });
    await settle(a, b, c);
    assert.deepEqual(await words(c), ['쟁점|2016두1 사본 1|하나', '쟁점|2016두1 사본 2|iPad에서', '쟁점|2016두1 사본 3|둘', '쟁점|2016두1|전화에서']);
  });

  test(dir + ' the same words on two devices are one row, with the later 검토 상태', async () => {
    const srv = server(), a = await device(srv), b = await device(srv), x = await a.save(row('쟁점', '2016두1', '처음'));
    await settle(a, b);
    await a.save({ ...x, memo: '같은 말', stage: 1 }); await new Promise((ok) => setTimeout(ok, 3)); await b.save({ ...x, memo: '같은 말', stage: 2 });
    await settle(a, b);
    for (const d of [a, b]) assert.deepEqual((await d.rows()).map((r) => [r.identity, r.stage]), [['2016두1', 2]]);
  });

  test(dir + ' what only one device changed is kept in the one row: its words, its 검토 상태, words beside none', async () => {
    const srv = server(), a = await device(srv), b = await device(srv), all = async (d) => (await d.rows()).map((r) => [r.identity, r.memo, r.stage].join('|')).sort();
    const x = await a.save(row('쟁점', '2016두1', '처음 글')), y = await a.save(row('쟁점', '2017두2', '처음 글'));
    await a.save(row('쟁점', '2018두3', '쓴 글')); await b.save(row('쟁점', '2018두3'));
    await settle(b, a);
    await a.save({ ...x, memo: '처음 글, 이어 쓴 글' }); await a.save({ ...y, stage: 1 });
    await b.save({ ...x, stage: 1 }); await b.save({ ...y, memo: '처음 글, 이어 쓴 글' });
    await settle(a, b);
    const now = ['2016두1|처음 글, 이어 쓴 글|1', '2017두2|처음 글, 이어 쓴 글|1', '2018두3|쓴 글|0'];
    for (const d of [a, b]) assert.deepEqual(await all(d), now);
    // words taken away on one device, others written on the other: the written ones; taken away where the other changed no word: gone
    const [p, q] = (await a.rows()).sort((m, n) => m.identity.localeCompare(n.identity));
    await a.save({ ...p, memo: '' }); await a.save({ ...q, memo: '' });
    await b.save({ ...p, memo: '다시 쓴 글' }); await b.save({ ...q, stage: 2 });
    await settle(a, b);
    for (const d of [a, b]) assert.deepEqual(await all(d), ['2016두1|다시 쓴 글|1', '2017두2||2', '2018두3|쓴 글|0']);
    const puts = srv.puts;
    await settle(a, b); assert.equal(srv.puts, puts);
  });

  test(dir + ' one memo under two issues brought back from a backup is copied as one', async () => {
    const srv = server(), a = await device(srv), b = await device(srv), two = (memo) => ['가', '나'].map((issue) => row(issue, '2016두1', memo));
    await a.all(two('지금 글')); await a.sync();
    const snap = { docs: [], rows: await b.rows() }, id = () => 'x', back = memos.incoming(snap, { docs: [], rows: two('백업의 글').map((r) => ({ ...r, at: 5 })) }, id);
    const { notes, rows } = memos.apply(snap, back, { rev: 'back', at: 9, makeId: id }); assert.equal(await b.store.saveMemos(room, notes, rows), true);
    await settle(b, a);
    for (const d of [a, b]) assert.deepEqual(await words(d), ['가|2016두1 사본 1|백업의 글', '가|2016두1|지금 글', '나|2016두1 사본 1|백업의 글', '나|2016두1|지금 글']);
  });

  test(dir + ' one memo under two issues is written in one save and stays one memo, its copy too', async () => {
    const srv = server(), a = await device(srv), b = await device(srv), two = (memo) => ['가', '나'].map((issue) => row(issue, '2016두1', memo));
    const mine = await a.all(two('처음'));
    assert.equal(new Set(mine.map((r) => r.rev + r.at)).size, 1);
    await settle(a, b);
    // all or none: one of them changed elsewhere, or no room left
    await a.save({ ...mine[1], memo: '한 줄만' });
    await assert.rejects(a.all(mine.map((r) => ({ ...r, memo: '둘 다' }))), /다른 창에서 바뀐/);
    assert.deepEqual(await words(a), ['가|2016두1|처음', '나|2016두1|한 줄만']);
    await assert.rejects(a.all([row('다', '2016두1'), row('가', '2016두1')]), /이미 담긴/);
    a.db.full = true;
    await assert.rejects(a.all((await a.rows()).map((r) => ({ ...r, memo: '둘 다' }))), /저장 공간/);
    a.db.full = false;
    assert.deepEqual(await words(a), ['가|2016두1|처음', '나|2016두1|한 줄만']);
    // moved from one issue to another on one device, its words changed on the other
    await a.all((await a.rows()).map((r) => ({ ...r, memo: '함께' }))); await settle(a, b);
    const [ga, na] = (await a.rows()).sort((p, q) => p.issue.localeCompare(q.issue)), theirs = await b.rows();
    await a.all([{ ...ga, memo: '옮긴 뒤' }, { ...na, issue: '다', memo: '옮긴 뒤', rev: '' }], [na]);
    await b.all(theirs.map((r) => ({ ...r, memo: 'PC에서' })));
    await settle(a, b);
    const all = ['가|2016두1 사본 1|PC에서', '가|2016두1|옮긴 뒤', '나|2016두1 사본 1|PC에서', '다|2016두1|옮긴 뒤'];
    assert.deepEqual(await words(a), all); assert.deepEqual(await words(b), all);
  });

  test(dir + ' a write whose answer never came is no other device: the words written since are no copy, a deletion stays', async () => {
    const srv = server(), a = await device(srv), b = await device(srv);
    let x = await a.save(row('쟁점', '2016두1', '처음'));
    const y = await a.save(row('쟁점', '2017두2', '지울 것'));
    await assert.rejects(a.sync({ lost: true }), /no answer/);
    await a.save({ ...x, memo: '이어 쓴 말' }); await a.drop(y);
    await settle(a, b);
    for (const d of [a, b]) assert.deepEqual(await words(d), ['쟁점|2016두1|이어 쓴 말']);
    // the same after two texts were kept: the copy is made once
    [x] = await a.rows();
    await b.save({ ...x, memo: 'PC에서' }); await b.sync();
    await a.save({ ...x, memo: '전화에서' });
    await assert.rejects(a.sync({ before: (body) => { if (body) throw new Error('offline'); } }), /offline/);
    const copy = (await a.rows()).find((r) => r.memo === '전화에서'), first = (await a.rows()).find((r) => r.memo === 'PC에서');
    await a.save({ ...first, memo: 'PC에서, 고침' }); await a.save({ ...copy, memo: '전화에서, 고침' });
    await assert.rejects(a.sync({ lost: true }), /no answer/);
    await settle(a, b);
    for (const d of [a, b]) assert.deepEqual(await words(d), ['쟁점|2016두1 사본 1|전화에서, 고침', '쟁점|2016두1|PC에서, 고침']);
  });

  test(dir + ' a device without room keeps its rows as they were', async () => {
    const srv = server(), a = await device(srv), b = await device(srv), x = await a.save(row('쟁점', '2016두1'));
    await settle(a, b);
    await a.save({ ...x, memo: '전화에서' }); await a.sync(); await b.save({ ...x, memo: 'PC에서' });
    b.db.full = true;
    await assert.rejects(b.sync()); assert.deepEqual(await words(b), ['쟁점|2016두1|PC에서']);
    b.db.full = false;
    await settle(b, a); assert.deepEqual(await words(a), ['쟁점|2016두1 사본 1|PC에서', '쟁점|2016두1|전화에서']);
  });

  test(dir + ' a row changed here while a round reads the server is not overwritten', async () => {
    const srv = server(), a = await device(srv), b = await device(srv);
    const x = await a.save(row('쟁점', '2016두1', '처음'));
    await a.sync(); await b.sync();
    await b.save({ ...x, memo: '다른 기기' }); await b.sync();
    let mine;
    assert.equal(await a.sync({ before: async (body) => { if (!body && !mine) mine = await a.save({ ...x, memo: '이 기기에서 방금' }); } }), 'retry');
    assert.deepEqual(await words(a), ['쟁점|2016두1|이 기기에서 방금']);
    await settle(a, b);
    for (const d of [a, b]) assert.deepEqual(await words(d), ['쟁점|2016두1 사본 1|이 기기에서 방금', '쟁점|2016두1|다른 기기']);
  });

  test(dir + ' a round that cannot read what both sides had last changes nothing, here or on the server', async () => {
    const srv = server(), a = await device(srv), key = ev.evidenceSyncKey(room);
    await a.save(row('쟁점', '2016두1')); await a.save(row('쟁점', '2018두3')); await a.sync();
    const [x, y] = await a.rows(), blind = (k) => ev.syncEvidence({ room, store: { ...a.store, get: async (s, name) => (name === k ? Promise.reject(new Error('unread')) : a.store.get(s, name)) }, active: () => true, request: (path, body) => srv.request(path, body, {}) });
    await a.drop(x);
    await assert.rejects(blind(key)); assert.deepEqual((await a.rows()).map((r) => r.identity), [y.identity], 'what was deleted here does not come back');
    await a.sync();
    await a.drop(y); await a.store.put('kv', key + ':new', 1);   // (이 기기 초기화: gone here alone)
    await assert.rejects(blind(key + ':new')); assert.equal(srv.sent.at(-1).length, 1, 'and stays on the server');
  });

  test(dir + ' a round stops without writing when it is no longer wanted, and a stale write is refused', async () => {
    const srv = server(), a = await device(srv), b = await device(srv);
    await a.save(row('쟁점', '2016두1'));
    assert.equal(await ev.syncEvidence({ room, store: { get: async () => null, evidenceRows: async () => a.rows() }, active: () => false, request: () => assert.fail() }), 'stopped');
    await b.save(row('쟁점', '2018두3'));
    await assert.rejects(a.sync({ before: async (body) => { if (body) await b.sync(); } }), (e) => e.status === 409);
    assert.equal(await a.sync(), 'complete');
    assert.deepEqual((await a.rows()).map((r) => r.identity).sort(), ['2016두1', '2018두3']);
  });
}
