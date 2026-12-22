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
    const t = { objectStore: () => ({ get: (k) => later(new IDBRequest(), data.get(k)), put: (v, k) => { data.set(k, v); }, getAllKeys: () => later(new IDBRequest(), [...data.keys()]), getAll: () => later(new IDBRequest(), [...data.values()]) }) };
    setTimeout(() => t.oncomplete(), 1); return t; } }; };
  globalThis.indexedDB = { open: () => { const r = {}; setTimeout(() => { r.result = db(); r.onsuccess(); }, 0); return r; } };
  const store = await import('data:text/javascript;base64,' + Buffer.from(src.replace(/^import .*$/gm, '') + '\n//' + dir).toString('base64'));
  await store.put('kv', 'a', 1); assert.equal(opened, 1);
  dead = true; await store.put('kv', 'b', 2); assert.equal(opened, 2);
  dead = true; assert.equal(await store.get('kv', 'b'), 2);
  dead = true; assert.deepEqual(await store.entries('kv'), [['a', 1], ['b', 2]]); assert.equal(opened, 4);
  allDead = true; await assert.rejects(store.get('kv', 'a'), /closing/); assert.equal(opened, 5);   // (once, not for ever)
});
