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
  const backup = { format: '0128-reading-memos', version: 1, room: 'r', documents: [{ fileId: 'paper2', notes: [note] }] }, row = { issue: '쟁점', kind: 'PDF', identity: 'x' };
  for (const [name, use] of Object.entries({
    updateMarks: () => store.updateMarks('paper', () => ({ marks: [{ id: 'k' }] })), changeReadingMemo: () => store.changeReadingMemo(store.readingMemoKey('r', 'paper'), 'm1', note, null),
    readingMemoRecords: () => store.readingMemoRecords('r'), importMemoBackup: () => store.importMemoBackup(backup, 'r'), updateFavorites: () => store.updateFavorites({ a: { at: 1, on: true } }, { local: true }),
    commitNotebook: () => store.commitNotebook('r', { epoch: 'e', tag: 't', generation: 1 }, { enabled: true }), changeEvidence: () => store.changeEvidence('r', row),
    restoreEvidence: () => store.restoreEvidence('r', [{ ...row, identity: 'y' }]), filesSize: () => store.filesSize(),
  })) { const n = opened; dead = true; await assert.doesNotReject(use, name); assert.equal(opened, n + 1, name); }
  assert.deepEqual([data.get('paper').marks[0].id, data.get(store.readingMemoKey('r', 'paper'))[0].body, data.get('paperFavQ').a.on], ['k', '메모', true]);
  const n = opened; allDead = true; await assert.rejects(store.get('kv', 'a'), /closing/); assert.equal(opened, n + 1);   // (once, not for ever)
});
