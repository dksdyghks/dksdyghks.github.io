// The shelf is asked for once a start: refresh's answer gives the versions pull asks with, and whatever changes the shelf
// here (an operation, signing in again) has it sent whole again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const at = (n) => new URL(dir + '/' + n, import.meta.url), app = readFileSync(at('app.js'), 'utf8');
  const part = (a, b) => { const i = app.indexOf(a), j = app.indexOf(b, i); assert.ok(i > 0 && j > i, a); return app.slice(i, j); };
  function setup(server) {
    const asked = [], kv = new Map(), S = { index: { folders: [], files: [] }, state: { files: {} } }, said = [];
    const api = { TIMEOUT: { LONG: 65000 }, isOffline: () => false, async sync(q, ms) {
      asked.push({ ...q, ms }); if (server.down) throw new Error('down');
      return { libTag: server.lib.tag, stateTag: 's1', ...(q.lib === server.lib.tag ? {} : { lib: server.lib }), ...(q.state === 's1' ? {} : { state: { files: { a: { at: 1 } } } }) }; } };
    const nil = () => {}, env = { S, api, store: { get: async (s, k) => kv.get(k), put: async (s, k, v) => { kv.set(k, structuredClone(v)); } }, navigator: { onLine: true }, document: {},
      applyPending: nil, noteGone: nil, noteLastN: nil, renderUsage: nil, readerSync: nil, render: nil, renderBg: nil, prefetch: nil, preparePending: nil, renderOffline: nil, liveFiles: () => [], needsOcr: nil, ocrSoon: nil,
      stateDirty: new Set(), setTimeout: nil, toast: (m) => said.push(m) };
    const run = Function(...Object.keys(env), 'let pulling = false, syncOn = true;' + part('const syncTags =', 'let pullT') + part('async function pull()', '// the paper being read went') + part('async function refresh(', 'const liveFiles =')
      + ';return { refresh, pull, syncTags }')(...Object.values(env));
    return { ...run, asked, kv, S, said };
  }
  const shelf = (tag) => ({ tag, folders: [], files: [{ id: tag }] });

  test(dir + ' the first pull after a start is told only what changed since', async () => {
    const server = { lib: shelf('1') }, v = setup(server);
    await v.refresh(true);
    assert.deepEqual([v.S.index, v.kv.get('index'), v.S.state.files.a.at, v.S.indexKnown, v.S.indexSrc], [server.lib, server.lib, 1, true, 'server']);
    await v.pull();
    assert.deepEqual(v.asked.map((q) => [q.lib, q.state]), [['', ''], ['1', 's1']]);
    assert.equal(v.asked[0].ms, 65000);   // (the whole shelf on a slow line: not the loop's short wait)
    server.lib = shelf('2');
    await v.refresh();   // (back online)
    assert.deepEqual([v.asked[2].lib, v.S.index, v.kv.get('index')], ['1', server.lib, server.lib]);
    v.syncTags.lib = '';   // (an operation here took the shelf from its own answer)
    await v.refresh();
    assert.equal(v.asked[3].lib, '');
  });
  test(dir + ' signed in again on the same page the shelf comes whole; one that did not come is asked for again', async () => {
    const server = { lib: shelf('1') }, v = setup(server);
    await v.refresh(true); v.S.index = { folders: [], files: [] };
    await v.refresh(true);
    assert.deepEqual(v.S.index, server.lib);
    const w = setup(server); server.down = true;
    await w.refresh(true);
    assert.deepEqual([w.S.indexKnown, w.syncTags.lib, w.said.length], [true, '', 1]);
    server.down = false; await w.pull();
    assert.deepEqual([w.asked[1].lib, w.S.index], ['', server.lib]);
  });
  test(dir + ' a room with no shelf yet opens empty', async () => {
    const v = setup({ lib: { tag: '' } });   // (the server has none: its answer names none)
    await v.refresh(true);
    assert.deepEqual([v.S.index, v.S.indexKnown, v.syncTags.lib], [{ folders: [], files: [] }, true, '']);
  });
  test(dir + ' the PIN screen fetches ahead only what the shelf runs', () => {
    const files = readdirSync(at('.')).filter((f) => f.endsWith('.js') && f !== 'sw.js' && f !== 'config.js'), later = new RegExp(/^const LATER = \/(.*)\/;$/m.exec(app)[1]);
    const text = (f) => readFileSync(at(f), 'utf8'), seen = new Set();
    const go = (f) => { if (seen.has(f)) return; seen.add(f); for (const m of text(f).matchAll(/^(?:import|export)\b[^;]*?from '\.\/([\w.-]+)'/gm)) go(m[1]); };
    go('app.js'); if (files.includes('kci-view.js')) go('kci-view.js');   // (1502's page loads it itself)
    for (const m of app.matchAll(/import\('\.\/([\w.-]+)'\)/g)) if (m[1] !== 'write.js') go(m[1]);
    assert.deepEqual(files.filter((f) => later.test('./' + f)), files.filter((f) => !seen.has(f) && f !== 'write.js'));
  });
}
