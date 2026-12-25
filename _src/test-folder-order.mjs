// 순서 바꾸기 (app.js childFolders, app-list.js's queue, bulksave.js): a level is by name until the owner puts it in order; what
// came to it since goes after, by name; the order waits offline and is sent once; a server that does not know it loses nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, loadShelf, loadModule } from './lib-module-harness.mjs';

for (const room of ['./site/shelf/', '../1502/', '../0608/', '../0224/']) {
  const { pour } = await loadModule(new URL(room + 'arrange.js', import.meta.url));
  const setup = async (server, slow = 0, Date = globalThis.Date, more = {}) => {   // (slow: how many turns the store takes for each word)
    const wait = async () => { for (let i = 0; i < slow; i++) await new Promise((r) => setImmediate(r)); };
    const kv = new Map(), sent = [], said = [], navigator = { onLine: false };
    const folders = () => [['a', '나'], ['b', '가'], ['c', '다'], ['d', '라', 'a']].map(([id, name, parent = null]) => ({ id, name, parent, trashed: null }));
    const copy = (x) => JSON.parse(JSON.stringify(x));
    const m = await loadShelf(new URL(room, import.meta.url), 'app-list.js', { navigator,
      api: { ops: async (ops) => { sent.push(copy(ops)); return server(ops, folders()); } },
      store: { get: async (s, k) => { await wait(); return copy(kv.get(k) ?? null); }, put: async (s, k, v) => { const c = copy(v); await wait(); kv.set(k, c); } }, Date,
      render() {}, renderBg() {}, slide: (draw) => draw(), toast: (t, ms, act) => said.push([t, act]), pour, ...more }, { expose: ['orderFolders', 'reorder'] });
    m.S.index = { folders: folders(), files: [] };
    const level = (id = null) => m.childFolders(id).map((f) => f.id).join('');
    const settle = async () => { await m.flushOps(); await new Promise((r) => setTimeout(r, 5)); };
    return { ...m, kv, sent, said, navigator, folders, level, settle };
  };
  const knows = (ops, folders) => ({ index: { updated: Date.now(), folders, files: [], order: Object.fromEntries(ops.filter((o) => o.op === 'orderFolders').map((o) => [o.parent || 'top', { ids: o.ids, at: Date.now(), ...(o.cells ? { cells: o.cells } : {}) }])) }, results: ops.map(() => ({ ok: true })) });
  const older = (ops, folders) => ({ index: { updated: Date.now(), folders, files: [] }, results: ops.map((o) => (o.op === 'orderFolders' ? { ok: false, error: 'bad_op' } : { ok: true })) });

  test(room + ' by name, then the owner\'s order, what is not in it after by name', async () => {
    const { S, level } = await setup(knows);
    assert.equal(level(), 'bac');
    S.index.order = { top: { ids: ['c', 'gone', 'd', 'b'], at: 1 } };
    assert.equal(level(), 'cba');
    S.index.folders.push({ id: 'e', name: '각', parent: null });
    assert.equal(level(), 'cbea'); assert.equal(level('a'), 'd');
    S.index.folders[0].trashed = 5; assert.equal(level(), 'cbe');
    S.index.order.top.ids = []; assert.equal(level(), 'bec');
  });
  test(room + ' given offline: shown, kept, sent once when the internet is back; 되돌리기 gives back the order before', async () => {
    const { orderFolders, level, kv, sent, said, navigator, settle } = await setup(knows);
    await orderFolders(null, ['c', 'a', 'b']); await orderFolders('a', ['d']); await orderFolders(null, ['a', 'c', 'b']);
    assert.equal(level(), 'acb'); assert.equal(sent.length, 0);
    assert.deepEqual(kv.get('pendingOps').map((o) => [o.parent, o.ids.join('')]), [['a', 'd'], [null, 'acb']]);
    await said.at(-1)[1].fn();
    assert.equal(level(), 'cab'); assert.equal(said.at(-1)[0], '되돌렸습니다');
    navigator.onLine = true; await settle();
    assert.equal(sent.length, 1); assert.ok(sent[0].every((o) => o.at && o.sent >= o.at));
    assert.deepEqual(kv.get('pendingOps'), []); assert.equal(level(), 'cab');
  });
  test(room + ' a server that does not know the order yet: it stays here, through other changes, and is not sent in a loop', async () => {
    const { orderFolders, doOps, level, kv, sent, navigator, settle } = await setup(older);
    navigator.onLine = true;
    await orderFolders(null, ['c', 'a', 'b']); await settle();
    assert.ok(sent.length <= 2); assert.equal(level(), 'cab'); assert.equal(kv.get('pendingOps').length, 1);
    await doOps([{ op: 'renameFolder', id: 'a', name: '하' }]);
    assert.equal(level(), 'cab'); assert.deepEqual(kv.get('index').order.top.ids, ['c', 'a', 'b']);
  });
  test(room + ' an order given later on another device is not covered by one still waiting here', async () => {
    const { S, applyPending, level } = await setup(knows);
    S.index.order = { top: { ids: ['c', 'b', 'a'], at: 200 } };
    applyPending([{ op: 'orderFolders', parent: null, ids: ['a', 'b', 'c'], at: 100 }]); assert.equal(level(), 'cba');
    applyPending([{ op: 'orderFolders', parent: null, ids: ['a', 'b', 'c'], at: 300 }]); assert.equal(level(), 'abc');
  });
  test(room + ' laid out freely: read by line, column, then a folder without a cell; what is not a cell is none', async () => {
    const { S, level } = await setup(knows);
    S.index.order = { top: { ids: ['b', 'a', 'c'], at: 1, cells: { a: [1, 0], c: [0, 3], gone: [0, 0] } } };
    assert.equal(level(), 'cab');
    S.index.folders.push({ id: 'e', name: '각', parent: null }); assert.equal(level(), 'cabe');   // (loose: by the order, then by name)
    S.index.order.top.cells = { a: [1, 0], c: [0, 3], e: [0, 1], b: 'x' }; assert.equal(level(), 'ecab');
    S.index.order.top.cells = { a: [0, 1], b: [0, 1], c: [0, 0] }; assert.equal(level(), 'cbae');   // (one cell for two: by the order)
  });
  test(room + ' the cells go with the order: shown, kept offline, sent once, undone together', async () => {
    const { S, orderFolders, reorder, level, kv, sent, said, navigator, settle } = await setup(knows);
    const at = () => S.index.order.top.cells, one = { c: [0, 0], a: [1, 0], b: [1, 2] };
    await orderFolders(null, ['c', 'a', 'b'], one); assert.equal(level(), 'cab'); assert.deepEqual(at(), one);
    assert.deepEqual(kv.get('pendingOps').map((o) => o.cells), [one]); assert.deepEqual(kv.get('index').order.top.cells, one);
    assert.equal(said.at(-1)[0], '순서를 바꿨습니다'); assert.equal(said.at(-1)[1].label, '되돌리기');
    await reorder(null, ['b', 'c', 'a']); assert.equal(level(), 'bca'); assert.deepEqual(at(), { b: [0, 0], c: [1, 0], a: [1, 2] });   // (a new sequence, the same shape)
    await said.at(-1)[1].fn(); assert.equal(level(), 'cab'); assert.deepEqual(at(), one); assert.deepEqual(said.at(-1), ['되돌렸습니다', undefined]);
    await orderFolders(null, []); assert.equal(level(), 'bac'); assert.equal('cells' in S.index.order.top, false);   // (이름순: neither)
    await said.at(-1)[1].fn(); assert.equal(level(), 'cab'); assert.deepEqual(at(), one);
    navigator.onLine = true; await settle();
    assert.equal(sent.length, 1); assert.deepEqual(sent[0].map((o) => [o.ids.join(''), o.cells]), [['cab', one]]); assert.deepEqual(at(), one); assert.deepEqual(kv.get('pendingOps'), []);
  });
  test(room + ' undone to what it was before: a plain order, or by name', async () => {
    const { S, orderFolders, reorder, level, said } = await setup(knows);
    await orderFolders(null, ['a', 'b', 'c'], { a: [0, 0], b: [1, 0], c: [1, 1] }); await said.at(-1)[1].fn();
    assert.equal(level(), 'bac'); assert.deepEqual(S.index.order.top.ids, []); assert.equal('cells' in S.index.order.top, false);
    await reorder(null, ['c', 'b', 'a']); assert.equal('cells' in S.index.order.top, false);   // (no cells: a plain order, as ever)
    await orderFolders(null, ['a', 'b', 'c'], { a: [0, 1], b: [1, 0], c: [1, 1] }); await said.at(-1)[1].fn();
    assert.equal(level(), 'cba'); assert.equal('cells' in S.index.order.top, false);
  });
  test(room + ' an arrangement waiting here and a newer one from another device: the newer, whole', async () => {
    const { S, applyPending, level } = await setup(knows);
    const theirs = { a: [0, 2], b: [1, 0], c: [2, 0] }, ours = { c: [0, 0], b: [0, 5], a: [1, 0] };
    S.index.order = { top: { ids: ['a', 'b', 'c'], at: 200, cells: theirs } };
    applyPending([{ op: 'orderFolders', parent: null, ids: ['c', 'b', 'a'], cells: ours, at: 100 }]); assert.equal(level(), 'abc'); assert.deepEqual(S.index.order.top.cells, theirs);
    applyPending([{ op: 'orderFolders', parent: null, ids: ['c', 'b', 'a'], cells: ours, at: 300 }]); assert.equal(level(), 'cba'); assert.deepEqual(S.index.order.top.cells, ours);
    applyPending([{ op: 'orderFolders', parent: null, ids: ['b', 'a', 'c'], at: 400 }]); assert.equal(level(), 'bac'); assert.equal('cells' in S.index.order.top, false);
  });
  test(room + ' 되돌리기 pressed at any moment while the change before it is on its way: undone here and at the server', async () => {
    const tick = async (n) => { while (n--) await new Promise((r) => setImmediate(r)); }, bad = [];
    for (let k = 0; k < 40; k++) {
      let at = 100, order = {};   // (the server's: whichever was given later)
      const { orderFolders, level, kv, sent, said, navigator } = await setup(async (ops, folders) => { await tick(8); for (const o of ops) if (o.at >= (order[o.parent || 'top']?.at ?? 0)) order = { ...order, [o.parent || 'top']: { ids: o.ids, at: o.at } }; return { index: { updated: Date.now(), folders, files: [], order }, results: ops.map(() => ({ ok: true })) }; }, 2, { now: () => ++at });
      navigator.onLine = true;
      orderFolders(null, ['c', 'a', 'b']); await tick(k); said.at(-1)[1].fn(); await tick(60);
      if (level() !== 'bac' || order.top.ids.length || kv.get('pendingOps').length || sent.length > 3) bad.push([k, level(), order.top.ids.join(''), kv.get('pendingOps').length, sent.length].join(' '));
    }
    assert.deepEqual(bad, []);
  });
  test(room + ' the sheet answers only what was done in it: untouched it says nothing, whatever another device gave meanwhile', async () => {
    let order = [];
    const quiet = { addEventListener() {}, setAttribute() {}, focus() {}, scrollIntoView() {}, classList: { add() {}, toggle() {} }, style: {} };
    const open = async () => {
      const by = {}, wrap = {}, at = (sel) => (by[sel] ||= { ...quiet });
      const li = (id) => ({ ...quiet, dataset: { id }, querySelectorAll: () => [] });
      const list = at('.ord'); Object.assign(list, { children: ['a', 'b', 'c'].map(li), parentElement: quiet, append(x) { this.children = [...this.children.filter((y) => y !== x), x]; } });
      const { orderSheet } = await loadPart(new URL(room, import.meta.url), ['app-order.js'], { I: {}, folderIcon: () => '', esc: String, folderById: () => null, folderOrder: () => order, childFolders: () => ['a', 'b', 'c'].map((id) => ({ id, name: id })),
        $: (sel, from) => (sel === 'span' ? { textContent: from.dataset.id } : at(sel)), sheet: () => ({ ...quiet, closest: () => wrap }), closeSheet: () => wrap._closed() });
      return { said: orderSheet({ id: 'a' }), press: (sel) => at(sel).onclick(), list };
    };
    let s = await open(); order = ['c', 'a', 'b']; s.press('.ok'); assert.equal(await s.said, null);
    s = await open(); s.press('[data-name]'); s.press('.ok'); assert.deepEqual(await s.said, []);
    s = await open(); s.press('[data-name]'); s.press('.cancel'); assert.equal(await s.said, null);
    s = await open(); s.list.children.reverse(); s.press('.ok'); assert.deepEqual(await s.said, ['c', 'b', 'a']);
    order = []; s = await open(); s.press('[data-name]'); s.press('.ok'); assert.equal(await s.said, null);
  });
  test(room + ' 모두 내려받기 goes in the shelf\'s order, and folders of one name keep their own names in it', async () => {
    const bulk = await loadPart(new URL(room, import.meta.url), ['bulksave.js', 'zipkit.js'], { document: { querySelector: () => null, documentElement: { style: { getPropertyValue: () => '' } } } });
    const folders = [{ id: 'x', name: '같음', created: 1 }, { id: 'y', name: '같음', created: 2 }, { id: 'z', name: '가', created: 3 }];
    const files = folders.map((d) => ({ id: 'p' + d.id, name: d.id + '.pdf', folder: d.id }));
    let order = ['x', 'y', 'z'];
    const byId = (id) => folders.find((d) => d.id === id);
    bulk.init({ S: { index: { folders, files } }, liveFiles: () => files, folderById: byId, childFolders: (id) => (id === null ? order.map(byId) : []), inSubtree: () => false });
    const one = bulk.collect({}).items.map((i) => i.path); order = ['y', 'z', 'x'];
    const two = bulk.collect({}).items.map((i) => i.path);
    assert.deepEqual(two.map((p) => p.slice(-5)), ['y.pdf', 'z.pdf', 'x.pdf']); assert.deepEqual(one.slice().sort(), two.slice().sort());
  });
  test(room + ' a new folder whose first answer was lost and was said twice is made, once, and nothing is called a failure', async () => {
    const s = await setup((ops, folders) => ({ index: { updated: Date.now(), files: [], folders: [...folders, ops[0].folder] }, results: [{ ok: false, error: 'bad_folder' }] })); s.navigator.onLine = true;
    await s.doOps([{ op: 'addFolder', folder: { id: 'n', name: '새 폴더', parent: null } }], '만들었습니다'); assert.deepEqual(s.said.map((x) => x[0]), ['만들었습니다']);
  });
  test(room + ' changes the server did not take are sent again by themselves', async () => {
    const waits = []; let down = true; const s = await setup((ops, folders) => { if (down) throw new Error('busy'); return knows(ops, folders); }, 0, globalThis.Date, { AGAIN: 30000, setTimeout: (fn, ms) => { waits.push([ms, fn]); return 1; }, clearTimeout() {} });
    s.kv.set('pendingOps', [{ op: 'renameFolder', id: 'a', name: '다른 이름' }]); s.navigator.onLine = true; await s.flushOps(); assert.equal(waits.at(-1)[0], 30000); down = false; await waits.at(-1)[1](); assert.equal(s.sent.length, 2);
  });
}
