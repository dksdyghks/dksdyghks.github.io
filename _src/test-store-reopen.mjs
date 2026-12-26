import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// store.js: a connection the browser has dropped is opened again, once, and the read or write goes through
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) test(dir + ' a dropped connection is opened again and nothing is lost', async () => {
  const data = new Map(), src = readFileSync(new URL(dir + '/store.js', import.meta.url), 'utf8');
  let opened = 0, dead = false, allDead = false;
  const later = (r, result) => { r.result = result; queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r })); return r; };
  globalThis.IDBRequest = class {};
  const db = () => { let gone = false; opened++; return { close() {}, transaction() {
    if (dead) { dead = false; gone = true; }
    if (gone || allDead) throw Object.assign(new Error('closing'), { name: 'InvalidStateError' });
    const t = { objectStore: () => ({ get: (k) => later(new IDBRequest(), data.get(k)), put: (v, k) => { data.set(k, v); }, getKey: (k) => later(new IDBRequest(), data.has(k) ? k : undefined), add: (v, k) => { data.set(k, v); }, openCursor: () => later(new IDBRequest(), null), getAllKeys: () => later(new IDBRequest(), [...data.keys()]), getAll: () => later(new IDBRequest(), [...data.values()]) }) };
    setTimeout(() => t.oncomplete(), 1); return t; } }; };
  globalThis.indexedDB = { open: () => { const r = {}; setTimeout(() => { r.result = db(); r.onsuccess(); }, 0); return r; } };
  const store = await import('data:text/javascript;base64,' + Buffer.from(src.replace(/^import .*$/gm, '') + '\n//' + dir).toString('base64'));
  await store.put('kv', 'a', 1); assert.equal(opened, 1);
  dead = true; await store.put('kv', 'b', 2); assert.equal(opened, 2);
  dead = true; assert.equal(await store.get('kv', 'b'), 2);
  dead = true; assert.deepEqual(await store.entries('kv'), [['a', 1], ['b', 2]]); assert.equal(opened, 4);
  // the marks, the memos, 근거함 and the bookmarks too, each the first thing asked after the drop
  globalThis.IDBKeyRange = { bound: () => null };
  await store.put('kv', store.notebookKey('r'), { enabled: true, epoch: 'e', tag: 't', generation: 1 });
  const note = { id: 'm1', rev: 'v1', p: 0, end: 0, y: 0.5, category: store.MEMO_CATEGORIES[0], body: '메모', quote: '', created: 1, updated: 1 };
  const row = { issue: '쟁점', kind: 'PDF', identity: 'x' };
  for (const [name, use] of Object.entries({
    updateMarks: () => store.updateMarks('paper', () => ({ marks: [{ id: 'k' }] })), changeReadingMemo: () => store.changeReadingMemo(store.readingMemoKey('r', 'paper'), 'm1', note, null),
    readingMemoRecords: () => store.readingMemoRecords('r'), saveMemos: () => store.saveMemos('r', [['paper2', null, note]], [[{ ...row, identity: 'y', rev: '' }, { ...row, identity: 'y', rev: 'v1' }]]), updateFavorites: () => store.updateFavorites({ a: { at: 1, on: true } }, { local: true }),
    commitNotebook: () => store.commitNotebook('r', { epoch: 'e', tag: 't', generation: 1 }, { enabled: true }), changeEvidence: () => store.changeEvidence('r', row),
    filesSize: () => store.filesSize(),
  })) { const n = opened; dead = true; await assert.doesNotReject(use, name); assert.equal(opened, n + 1, name); }
  assert.deepEqual([data.get('paper').marks[0].id, data.get(store.readingMemoKey('r', 'paper'))[0].body, data.get('paperFavQ').a.on], ['k', '메모', true]);
  assert.equal(data.get(store.readingMemoKey('r', 'paper2'))[0].id, 'm1');
  const n = opened; allDead = true; await assert.rejects(store.get('kv', 'a'), /closing/); assert.equal(opened, n + 1);   // (once, not for ever)
});

// WebKit puts a page aside as it is left, and no answer reaches it any more: what it wrote last is on the device all the same,
// and the next page is not kept waiting ("책장을 여는 데 시간이 오래 걸립니다") for a transaction that never ends
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) test(dir + ' what is written as the page is left lands, and holds up no one', async () => {
  const data = new Map([['old', 1], ['gone', 1]]), src = readFileSync(new URL(dir + '/store.js', import.meta.url), 'utf8'); let held = 0;
  globalThis.IDBRequest = class {};
  const db = { transaction() { const does = []; held++; return { objectStore: () => ({ put: (v, k) => { does.push(() => data.set(k, v)); }, delete: (k) => { does.push(() => data.delete(k)); } }), commit() { does.forEach((f) => f()); held--; } }; } };
  globalThis.indexedDB = { open: () => { const r = {}; setTimeout(() => { r.result = db; r.onsuccess(); }, 0); return r; } };
  const store = await import('data:text/javascript;base64,' + Buffer.from(src.replace(/^import .*$/gm, '') + '\n//left' + dir).toString('base64'));
  store.put('kv', 'place', 3); store.del('kv', 'old'); store.delAll('kv', ['gone']); await new Promise((ok) => { setTimeout(ok, 5); });
  assert.deepEqual([...data], [['place', 3]]); assert.equal(held, 0);
});
