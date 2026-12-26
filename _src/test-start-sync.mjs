// The shelf is asked for once a start: refresh's answer gives the versions pull asks with, and whatever changes the shelf
// here (an operation, signing in again) has it sent whole again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';

for (const dir of ['site/shelf', '../1502', '../0608']) {
  const at = (n) => new URL(dir + '/' + n, import.meta.url), [app, list] = ['app.js', 'app-list.js'].map((f) => readFileSync(at(f), 'utf8'));
  const part = (a, b, src = app) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i > 0 && j > i, a); return src.slice(i, j); };
  function setup(server, more = {}) {
    const asked = [], laid = [], kv = new Map(), S = { index: { folders: [], files: [] }, state: { files: {} } }, said = [];
    const api = { TIMEOUT: { LONG: 65000 }, isOffline: () => false, async sync(q, ms) {
      asked.push({ ...q, ms }); if (server.down) throw new Error('down'); const lib = server.lib; await server.held;
      return { libTag: lib.tag, stateTag: 's1', ...(q.lib === lib.tag ? {} : { lib }), ...(q.state === 's1' ? {} : { state: { files: { a: { at: 1 } } } }) }; } };
    const nil = () => {}, env = { S, api, store: { get: async (s, k) => kv.get(k), put: async (s, k, v) => { kv.set(k, structuredClone(v)); } }, navigator: { onLine: true }, document: {},
      applyPending: (q) => laid.push(q), noteGone: nil, noteLastN: nil, renderUsage: nil, readerSync: nil, render: nil, renderBg: nil, prefetch: nil, readInbox: nil, renderOffline: nil, liveFiles: () => [], needsOcr: nil, ocrSoon: nil,
      stateDirty: new Set(), mergeState: (st) => Object.assign(S.state.files, st.files), setTimeout: nil, UI: {}, uiPull: nil, toast: (m) => said.push(m), ...more };
    const run = Function(...Object.keys(env), 'let pulling = null, syncOn = true;' + part('const syncTags =', 'let pullT') + part('const pull = async', '// the paper being read went') + part('async function refresh(', 'const liveFiles =')
      + part('let taken = 0', 'let clockSkew', list) + ';return { refresh, pull, syncTags, takeIndex }')(...Object.values(env));
    return { ...run, asked, kv, S, said, laid };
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
  test(dir + ' a list that brought something is read for what came by the inbox, beside the one there was; the first of a new device beside none', async () => {
    const read = [], server = { lib: shelf('1') }, v = setup(server, { readInbox: (had) => read.push(had && [...had]), setTimeout: (f, ms) => { if (ms === 300 || ms === 600) f(); } });
    await v.refresh(true); server.lib = shelf('2'); await v.pull(); await v.pull();
    assert.deepEqual(read, [null, ['1']]);
  });
  test(dir + ' a new device: the shelf is drawn once, with the folder colours chosen elsewhere; a device that knows its shelf waits for no such answer', async () => {
    let come; const drawn = [], v = setup({ lib: shelf('1') }, { uiPull: () => new Promise((ok) => { come = ok; }), render: () => drawn.push('all'), renderBg: () => drawn.push('again') });
    const first = v.refresh(true); for (let i = 0; i < 20; i++) await Promise.resolve();
    assert.deepEqual([v.asked.length, drawn], [1, []]);
    come(); await first; assert.deepEqual(drawn, ['all']);
    await v.refresh(); assert.deepEqual(drawn, ['all', 'again']);
    // (those colours late, or never: the shelf is drawn all the same)
    let late; const w = setup({ lib: shelf('1') }, { uiPull: () => new Promise(() => {}), setTimeout: (f, ms) => { if (ms === 2500) late = f; }, render: () => drawn.push('late') });
    const then = w.refresh(true); for (let i = 0; i < 20; i++) await Promise.resolve(); late(); await then; assert.equal(drawn.at(-1), 'late');
  });
  test(dir + ' an answer made before a change, come after the change\'s own, does not lay the shelf as it was over it', async () => {
    const server = { lib: { rev: 7, folders: [], files: [{ id: 'a' }] } }, v = setup(server), at = (rev, trashed) => ({ rev, folders: [], files: [{ id: 'a', ...(trashed && { trashed }) }] });
    await v.refresh(true); v.kv.set('pendingOps', [{ id: 'a' }]);
    for (const ask of [v.pull, v.refresh]) {
      let answer; server.held = new Promise((ok) => { answer = ok; }); server.lib = at(8); v.syncTags.lib = ''; const p = ask(); await v.takeIndex(at(9, 5)); answer(); await p;
      assert.deepEqual([v.S.index, v.kv.get('index')], [at(9, 5), at(9, 5)]);
    }
    server.held = null; server.lib = at(10); await v.pull(); assert.deepEqual(v.S.index, at(10)); assert.deepEqual(v.laid.at(-1), [{ id: 'a' }]);   // (with what waits here to be sent)
    const w = setup({ lib: at(3) }); w.S.index = at(10); await w.refresh(true); assert.equal(w.S.index.rev, 3);   // (what this device kept is not asked: the server may have been given an earlier copy back)
  });
  test(dir + ' picked here and put in the trash on another device: picked no longer; with none left, picking ends', async () => {
    const v = setup({}, { liveFiles: () => v.S.index.files.filter((f) => !f.trashed), folderById: (id) => v.S.index.folders.find((f) => f.id === id), folderTrashed: (id) => id === 'gone' }), picked = (files, folders = []) => { v.S.select = { files: new Set(files), folders: new Set(folders) }; }, left = () => v.S.select && [[...v.S.select.files], [...v.S.select.folders]];
    const lib = (rev) => ({ rev, folders: [{ id: 'f' }, { id: 'gone' }], files: [{ id: 'a' }, { id: 'b', trashed: 5 }] });
    picked(['a', 'b', 'purged'], ['f', 'gone', 'x']); await v.takeIndex(lib(1)); assert.deepEqual(left(), [['a'], ['f']]);
    picked(['b']); await v.takeIndex(lib(2)); assert.equal(left(), null);
    picked([]); await v.takeIndex(lib(3)); assert.deepEqual(left(), [[], []], 'picking only begun goes on');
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
  test(dir + ' a file put in the trash on another device is said once, a paper and a 한글 file alike; a 한글 file closed with words not saved, again', async () => {
    const said = [], done = [], S = { index: { files: [{ id: 'a', trashed: 5 }, { id: 'b' }] }, readerId: 'a', view: { kind: 'home', folder: null } }, fileById = (id) => S.index.files.find((f) => f.id === id), folderById = (id) => S.index.folders.find((f) => f.id === id);
    const noteGone = Function('S', 'fileById', 'folderById', 'folderTrashed', 'folderGone', 'toast', 'doOps', part('const isGone =', "// the open paper's") + ';return noteGone')(S, fileById, folderById, () => false, (id) => !folderById(id) || !!folderById(id).trashed, (t, ms, b) => said.push([t, b && b.label, b && b.fn]), (ops) => done.push(ops));
    noteGone(); assert.equal(said.length, 0, 'nothing is open');
    S.hwp = { busy: true }; noteGone(); assert.equal(said.length, 0, 'the file before it goes to the trash by 저장 itself');
    S.hwp.busy = false; noteGone(); noteGone(); assert.deepEqual(said.map((x) => x.slice(0, 2)), [['다른 기기에서 휴지통으로 옮긴 파일입니다', '되살리기']]);
    noteGone(false, true); assert.equal(said.length, 2); said[1][2](); assert.deepEqual(done, [[{ op: 'restoreFile', id: 'a' }]]);
    S.readerId = 'b'; noteGone(false, true); assert.equal(said.length, 2, 'its file is on the shelf');
    S.hwp = null; S.reader = {}; S.readerId = 'a'; noteGone(); noteGone(); assert.equal(said.length, 3); assert.equal(said[2][0], said[0][0]);
    // (the shelf brought by a pull says it while a 한글 file is open too)
    let asked = 0; const server = { lib: shelf('1') }, v = setup(server, { noteGone: () => { asked++; } }); v.S.hwp = {}; v.S.readerId = 'a'; await v.pull(); assert.equal(asked, 1);
    // (the folder on the screen, too: only when it came from the server, and not while a paper is read or something is searched)
    said.length = done.length = 0; Object.assign(S, { reader: null, readerId: '', indexKnown: true, q: '' }); S.index.folders = [{ id: 'd', name: '선거', trashed: 5 }, { id: 'e' }]; const at = (folder, q = '') => { S.view.folder = folder; S.q = q; };
    at('e'); noteGone(); at('d'); noteGone(true); at('d', '가상'); noteGone(); assert.equal(said.length, 0);
    at('d'); noteGone(); at('purged'); noteGone(); assert.deepEqual(said.map((x) => x.slice(0, 2)), [['다른 기기에서 휴지통으로 옮긴 폴더입니다', '되살리기'], ['다른 기기에서 휴지통으로 옮긴 폴더입니다', undefined]]);
    said[0][2](); assert.deepEqual(done, [[{ op: 'restoreFolder', id: 'd' }]]);
  });
  test(dir + ' a folder gone to the trash is not drawn as an empty one: the nearest folder still there is, and its place in the history is that one\'s', async () => {
    const drawn = [], folders = { a: null, b: 'a', c: 'b' }, trashed = new Set(), S = { view: {}, index: { files: [] }, indexKnown: true }, node = { classList: { contains: () => false, toggle() {} }, querySelector: () => null, querySelectorAll: () => [] }, history = { state: null, replaceState(s) { this.state = s; } };
    const path = (id) => (id in folders ? [...path(folders[id]), { id }] : []), noop = () => {};
    const { render } = await loadPart(new URL(dir + '/', import.meta.url), 'app-draw.js', { S, history, $: () => node, matchMedia: () => ({ matches: false }), document: { addEventListener: noop, createElement: () => node, querySelectorAll: () => [] }, liveFiles: () => [], isSrc: () => false, lawView: () => false, syncFind: noop, renderTree: noop, renderUsage: noop, renderHead: noop, renderTabsBtn: noop, lazyThumbs: noop,
      navNow: () => ({ ...S.view }), folderPath: path, folderGone: (id) => !(id in folders) || path(id).some((f) => trashed.has(f.id)), renderFolder: (c, folder) => drawn.push(folder) }, { replace: { setAttr: noop, setText: noop } });
    const go = (folder) => { S.view = { kind: 'home', folder }; history.state = { nav: { ...S.view }, depth: 2 }; render(); return [drawn.at(-1), S.view.folder, history.state.nav.folder, history.state.depth]; };
    assert.deepEqual(go('c'), ['c', 'c', 'c', 2]); trashed.add('b'); assert.deepEqual(go('c'), ['a', 'a', 'a', 2]); trashed.add('a'); assert.deepEqual(go('c'), [null, null, null, 2]); assert.deepEqual(go('purged'), [null, null, null, 2]);
    S.indexKnown = false; assert.equal(go('c')[0], 'c', 'the shelf not known yet');
  });
  test(dir + ' 즐겨찾기 and 연구 중 given on another device come while the app stays open: asked for once a minute, with the shelf', async (t) => {
    let now = 1e12, n = 0; t.mock.method(Date, 'now', () => now); const UI = {}, v = setup({ lib: shelf('1') }, { UI, uiPull: () => { n++; UI.pulled = now; } });
    const round = async (ms) => { now += ms; await v.pull(); return n; };
    assert.deepEqual([await round(0), await round(8000), await round(50000), await round(8000), await round(8000)], [1, 1, 1, 2, 2]);
    assert.match(readFileSync(at('app-prefs.js'), 'utf8'), /async function uiPull\(\) \{\n.*hasToken.*\n  UI\.pulled = Date\.now\(\);/);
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
    for (const m of app.matchAll(/import\('\.\/([\w.-]+)'\)/g)) if (!['write.js', 'app-given.js'].includes(m[1])) go(m[1]);   // (app-given: only once the server says that the room is someone else's)
    assert.deepEqual(files.filter((f) => later.test('./' + f)), files.filter((f) => !seen.has(f) && f !== 'write.js'));
  });
}
