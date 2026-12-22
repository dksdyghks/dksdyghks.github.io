// 근거함을 연구실 서버에도: 기기마다 같은 행이 되도록 맞추고(지운 것은 지운 대로, 두 곳에서 고친 것은 나중 것으로),
// 이 기기에서 그사이 바뀐 행은 덮어쓰지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// store.js keeps a row under this key; evidence.js writes the rows it brings under the same one
const storeJs = readFileSync(new URL('site/shelf/store.js', import.meta.url), 'utf8');
test('evidence.js and store.js name a row by the same key', () => {
  assert.match(storeJs, /const evidencePrefix = room => 'evidence:v1:' \+ JSON\.stringify\(\[room\]\)\.slice\(0,-1\) \+ ',';/);
  assert.match(storeJs, /const evidenceKey = \(room,row\) => evidencePrefix\(room\) \+ JSON\.stringify\(\[row\.issue,row\.kind,row\.identity\]\);/);
});

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const ev = await import(new URL(dir + '/evidence.js', import.meta.url));
  const room = '1502';
  const key = (row) => 'evidence:v1:' + JSON.stringify([room]).slice(0, -1) + ',' + JSON.stringify([row.issue, row.kind, row.identity]);
  // one device: its IndexedDB 'kv' (only what syncEvidence and the 근거함 use)
  function device(server) {
    const kv = new Map();
    let rev = 0;
    const store = {
      get: async (s, k) => kv.get(k), put: async (s, k, v) => { kv.set(k, structuredClone(v)); }, swap: async (s, k, rev, v, more = []) => { if ((kv.get(k)?.rev || '') !== rev) return false; for (const [a, b] of [[k, v], ...more]) b ? kv.set(a, structuredClone(b)) : kv.delete(a); return true; },
      del: async (s, k) => { kv.delete(k); },
      evidenceRows: async (r) => [...kv].filter(([k]) => k.startsWith('evidence:v1:')).map(([, v]) => structuredClone(v)),
    };
    const save = (row) => { const r = { ...row, rev: 'r' + ++rev + Math.random().toString(36).slice(2, 6), at: server.clock++ }; kv.set(key(r), r); return r; };
    const sync = (o = {}) => ev.syncEvidence({ room, store, active: () => true, request: (path, body) => server.request(path, body, o) });
    return { kv, save, sync, rows: () => [...kv].filter(([k]) => k.startsWith('evidence:v1:')).map(([, v]) => v), drop: (row) => kv.delete(key(row)) };
  }
  function server() {
    let doc = { tag: '', rows: [] }, n = 0;
    const s = { clock: 1, puts: 0, sent: [],
      async request(path, body, o) {
        if (o.before) await o.before(body);
        if (!body) return structuredClone({ format: '0128-evidence', version: 1, room, tag: doc.tag, rows: doc.rows });
        if (body.tag !== doc.tag) throw Object.assign(new Error('stale'), { status: 409 });
        s.puts++; s.sent.push(body.rows);
        doc = { tag: 't' + ++n, rows: structuredClone(body.rows) };
        return { format: '0128-evidence', version: 1, room, tag: doc.tag };
      } };
    return s;
  }
  const row = (issue, id, memo = '') => ({ issue, kind: '판례', title: id, cite: '대법원 ' + id, identity: id, url: '', file: '', page: 0, stage: 0, memo });

  test(dir + ' rows go to the server and to another device; a deletion goes both ways', async () => {
    const srv = server(), a = device(srv), b = device(srv);
    const x = a.save({ ...row('쟁점', '2016두1', '메모'), local: 'only here' }), y = a.save(row('쟁점', '2017두2'));
    assert.equal(await a.sync(), 'complete');
    assert.equal(srv.puts, 1);
    assert.deepEqual(srv.sent[0].map((r) => Object.keys(r).includes('local')), [false, false]);   // (the row's own fields only)
    assert.equal(await b.sync(), 'complete');
    assert.deepEqual(b.rows().map((r) => r.rev).sort(), [x.rev, y.rev].sort());
    assert.equal(srv.puts, 1);                       // (nothing new from b)
    a.drop(x);
    assert.equal(await a.sync(), 'complete');
    assert.equal(await b.sync(), 'complete');
    assert.deepEqual(b.rows().map((r) => r.identity), ['2017두2']);
    b.drop(y);
    await b.sync(); await a.sync();
    assert.deepEqual(a.rows(), []);
    assert.equal(await a.sync(), 'complete');        // (and stays so)
    assert.deepEqual(a.rows(), []);
  });

  test(dir + ' a row changed on two devices keeps the later change on both', async () => {
    const srv = server(), a = device(srv), b = device(srv);
    const x = a.save(row('쟁점', '2016두1'));
    await a.sync(); await b.sync();
    a.save({ ...x, memo: '먼저 고침' });
    b.save({ ...x, memo: '나중에 고침' });
    await a.sync(); await b.sync(); await a.sync();
    assert.deepEqual([a.rows()[0].memo, b.rows()[0].memo], ['나중에 고침', '나중에 고침']);
    assert.equal(a.rows()[0].rev, b.rows()[0].rev);
  });

  test(dir + ' a row changed here while a round reads the server is not overwritten', async () => {
    const srv = server(), a = device(srv), b = device(srv);
    const x = a.save(row('쟁점', '2016두1', '처음'));
    await a.sync(); await b.sync();
    b.save({ ...x, memo: '다른 기기' }); await b.sync();
    let mine;
    assert.equal(await a.sync({ before: async (body) => { if (!body && !mine) mine = a.save({ ...x, memo: '이 기기에서 방금' }); } }), 'retry');
    assert.equal(a.rows()[0].memo, '이 기기에서 방금');
    assert.equal(await a.sync(), 'complete');
    assert.equal(a.rows()[0].memo, '이 기기에서 방금');   // (the later change)
    await b.sync();
    assert.equal(b.rows()[0].memo, '이 기기에서 방금');
  });

  test(dir + ' a round stops without writing when it is no longer wanted, and a stale write is refused', async () => {
    const srv = server(), a = device(srv), b = device(srv);
    a.save(row('쟁점', '2016두1'));
    assert.equal(await ev.syncEvidence({ room, store: { get: async () => null, evidenceRows: async () => a.rows() }, active: () => false, request: () => assert.fail() }), 'stopped');
    b.save(row('쟁점', '2018두3'));
    await assert.rejects(a.sync({ before: async (body) => { if (body) await b.sync(); } }), (e) => e.status === 409);
    assert.equal(await a.sync(), 'complete');
    assert.deepEqual(a.rows().map((r) => r.identity).sort(), ['2016두1', '2018두3']);
  });
}
