// The phone's back takes away what lies over the screen before it leaves the screen: a menu, a question asked over a paper, the
// left menu, picking, the list of open papers, the reader's panel. What is closed otherwise leaves nothing waiting for a back, and with a mouse, or in a
// browser that has no such request, none is asked for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, readerWith, live } from './lib-module-harness.mjs';

const noop = () => {};
let open = [];   // the close watchers waiting, the last one first in turn
class CloseWatcher { constructor() { open.push(this); } destroy() { open = open.filter((x) => x !== this); } }
const back = () => { const w = open.pop(); w.onclose(); };
function marks(...names) { const s = new Set(names); return { add: (...c) => c.forEach((x) => s.add(x)), remove: (...c) => c.forEach((x) => s.delete(x)), contains: (c) => s.has(c), toggle: (c, on = !s.has(c)) => (on ? s.add(c) : s.delete(c)) }; }
function element(cls = '') {
  const parts = new Map(), on = {};
  const e = { on, cls, dataset: {}, style: {}, hidden: false, isConnected: true, offsetWidth: 200, offsetHeight: 200, classList: marks(), addEventListener: (t, f) => { on[t] = f; }, setAttribute: noop, focus: noop, contains: () => false,
    querySelector: (q) => { if (!parts.has(q)) parts.set(q, { ...element(), closest: () => e }); return parts.get(q); }, querySelectorAll: () => [] };
  return e;
}

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const here = new URL(dir, import.meta.url);
  const page = (coarse = true, more = {}) => {
    const wraps = [], S = { readerId: '', view: { kind: 'home' } };
    const document = { activeElement: null, addEventListener: noop, removeEventListener: noop, querySelector: (q) => wraps.find((w) => q.startsWith('.' + w.cls.split(' ')[0])) || null, querySelectorAll: (q) => wraps.filter((w) => q === '.' + w.cls.split(' ')[0]),
      body: { appendChild: (w) => { wraps.push(w); w.remove = () => { if (wraps.includes(w)) wraps.splice(wraps.indexOf(w), 1); }; } } };
    const env = { S, I: {}, document, wraps, window: { CloseWatcher }, matchMedia: (q) => ({ matches: q === '(pointer: coarse)' ? coarse : true, addEventListener: noop }), innerWidth: 1000, innerHeight: 800, requestAnimationFrame: noop, setTimeout: noop, esc: String,
      history: { state: { nav: {}, depth: 0 }, pushState(st) { this.state = st; } }, location: { href: '' }, shared: {}, paintSteps: noop, stepOver: noop, el: (tag, cls) => element(cls), $: (q, root) => (root ? root.querySelector(q) : null), ...more };
    return env;
  };
  const press = (w, k) => w.on.click({ target: { closest: (q) => (q === '[data-k]' ? { dataset: { k } } : null) } });

  test(dir + ' a menu goes with the back, and leaves nothing waiting once one of its rows is chosen', async () => {
    open = [];
    const env = page(), { menu } = await loadPart(here, 'app-ui.js', env), at = { right: 100, bottom: 10, top: 0, left: 0 };
    let said = menu(at, [['upload', '파일 올리기']]);
    assert.equal(open.length, 1); back(); assert.equal(await said, null);
    said = menu(at, [['upload', '파일 올리기']]);
    press(env.wraps.at(-1), 'upload'); assert.equal(await said, 'upload'); assert.equal(open.length, 0);
    for (const quiet of [page(false), page(true, { window: {} })]) { const { menu: m } = await loadPart(here, 'app-ui.js', quiet); m(at, [['upload', '파일 올리기']]); assert.equal(open.length, 0); }
  });

  test(dir + ' a question asked over a paper is answered no by the back; over the shelf it has its own place in the history', async () => {
    open = [];
    const env = page(), { confirmBox, closeSheet } = await loadPart(here, 'app-ui.js', env);
    env.S.readerId = 'a'; let said = confirmBox('메모 삭제', '이 메모를 삭제할까요?', '삭제', true);
    assert.equal(open.length, 1); back(); assert.equal(await said, false); assert.equal(env.wraps.length, 0);
    said = confirmBox('메모 삭제', '이 메모를 삭제할까요?', '삭제', true); closeSheet(); assert.equal(await said, false); assert.equal(open.length, 0);
    env.S.readerId = ''; confirmBox('메모 삭제', '이 메모를 삭제할까요?', '삭제', true); assert.equal(open.length, 0); assert.ok(env.history.state.sheet);
  });

  test(dir + ' a question asked in a native window (a memo being written) stands in it, for on the page it would lie beneath; else on the page', async () => {
    const env = page(false), { confirmBox } = await loadPart(here, 'app-ui.js', env), find = env.document.querySelector, within = [];
    let win = { appendChild: (w) => { within.push(w); } };
    env.document.querySelector = (q) => (q === 'dialog[open]' ? win : find(q)); env.S.readerId = 'a';
    const said = confirmBox('메모 버리기', '저장하지 않은 메모를 버릴까요?', '버리기', true);
    assert.deepEqual([within.length, env.wraps.length], [1, 0]);
    within[0].querySelector('.sheet').querySelector('.ok').onclick(); assert.equal(await said, true);
    win = null; confirmBox('메모 삭제', '이 메모를 삭제할까요?', '삭제', true); assert.deepEqual([within.length, env.wraps.length], [1, 1]);
  });

  test(dir + ' pressed on the lock it changes nothing under it: after the PIN the paper and the question stand as they were, and Back works as ever', async () => {
    const ears = {}, locked = live(false), closed = [], unlock = () => { locked.set(false); (ears.unlocked || []).splice(0).forEach((f) => { f(); if (!f.once) ears.unlocked.push(f); }); };
    const env = page(true, { lockShown: locked, shared: {}, VIEWS: [['home']], isSrc: () => false, fileById: () => null, closeRail: noop, render: noop, closeReader: () => { closed.push(env.S.readerId); env.S.readerId = ''; },
      addEventListener: (t, f, o) => { f.once = !!o?.once; (ears[t] ||= []).push(f); }, removeEventListener: (t, f) => { ears[t] = (ears[t] || []).filter((x) => x !== f); } });
    const past = [{ nav: { kind: 'home' }, depth: 0 }, { nav: { kind: 'home', folder: 'f' }, depth: 1 }, { nav: { kind: 'home', folder: 'g' }, depth: 2 }]; let n = 1, ui; env.S.view = { kind: 'home', folder: 'f' }; env.shared.lastDepth = 1;
    env.location = { get hash() { return past[n].r ? '#r=' + past[n].r : ''; }, href: '', pathname: '/', search: '' };
    env.history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 9, st); }, replaceState(st) { past[n] = st; }, go(k) { if (past[n + k]) { n += k; ui.onPop({ state: past[n] }); } }, back() { this.go(-1); } };
    ui = await loadPart(here, 'app-ui.js', env); let said;
    // (Forward pressed too, as far as it was or past it: back to where the screen stands, and the next Back counts)
    for (const steps of [[-1, 1], [1], [-1, 1, 1]]) { locked.set(true); steps.forEach((k) => env.history.go(k)); unlock(); assert.deepEqual([n, env.S.view.folder, env.shared.lastDepth], [1, 'f', 1]); env.history.back(); assert.deepEqual([n, env.S.view.folder], [0, null]); env.history.go(1); assert.equal(env.S.view.folder, 'f'); } ui.promptBox('이름 바꾸기', '이름', '집회의 자유', '바꾸기').then((v) => { said = v; });
    const box = env.wraps[0]; box.click = () => box.on.click({ target: { ...element(), closest: () => true } }); assert.equal(n, 2);
    locked.set(true); env.history.back(); env.history.back(); assert.equal(n, 0); unlock(); await null; assert.deepEqual([env.wraps, said, n, env.shared.lastDepth], [[box], undefined, 2, 2]);
    env.history.back(); await null; assert.deepEqual([said, n, env.S.view.folder], [null, 1, 'f']);
    // a paper, and a question asked over it (it has no place in the history: a close request of its own)
    env.history.pushState({ r: 'p1', depth: 2 }); env.shared.lastDepth = 2; env.S.readerId = 'p1'; env.wraps.length = 0; open = []; let yes; ui.confirmBox('메모 삭제', '이 메모를 삭제할까요?', '삭제', true).then((v) => { yes = v; });
    locked.set(true); back(); await null; assert.deepEqual([env.wraps.length, yes, open.length], [1, undefined, 0]); env.history.back(); assert.deepEqual([closed, n], [[], 1]);
    unlock(); assert.deepEqual([closed, n, open.length, env.shared.lastDepth], [[], 2, 1, 2]); back(); await null; assert.deepEqual([env.wraps.length, yes], [0, false]); env.history.back(); assert.deepEqual([closed, n], [['p1'], 1]);
    ui.confirmBox('메모 삭제', '이 메모를 삭제할까요?', '삭제', true); env.S.readerId = 'p1'; const free = ui.backCloses(noop); locked.set(true); back(); free(); unlock(); assert.equal(open.length, 0, 'let go of meanwhile');
  });

  test(dir + ' a paper that could not be opened leaves no empty place behind: the next Back leaves the folder it was tapped in', async () => {
    for (const doc of [false, true]) {
      const past = [{ nav: { kind: 'home', folder: null }, depth: 0 }, { nav: { kind: 'home', folder: 'f' }, depth: 1 }]; let n = 1, ui;
      const env = page(true, { shared: { lastDepth: 1 }, VIEWS: [['home']], isSrc: () => false, fileById: (id) => ({ id, name: doc ? 'a.hwp' : 'a.pdf' }), closeRail: noop, render: noop, narrow: () => true, addTab: () => ({}), navigator: { onLine: false }, setTimeout: () => 0, clearTimeout: noop,
        store: { get: async () => null }, api: { serverDown: () => false }, './app-hwp.js': { openHwpFile: async () => { throw new Error('gone'); } } });
      env.document.body.classList = marks(); env.S.cached = new Set(); env.S.view = { kind: 'home', folder: 'f' }; env.el = (tag, cls) => ({ ...element(cls), remove: noop, appendChild: noop });
      env.location = { get hash() { return past[n].r ? '#r=' + past[n].r : ''; }, href: '', pathname: '/', search: '' };
      env.history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 9, st); }, replaceState(st) { past[n] = st; }, go(k) { n += k; ui.onPop({ state: past[n] }); }, back() { this.go(-1); } };
      ui = await loadPart(here, ['app-ui.js', 'app-reading.js'], env);
      await ui.openFile('p1'); assert.deepEqual([n, past[n].nav.folder, env.S.readerId, env.shared.lastDepth], [1, 'f', null, 1]);
      // (the page read again on a paper: the place is the shelf's from then on, as far in as it was)
      env.history.pushState({ r: 'p1', depth: 2 }); await ui.openFile('p1', { replace: true }); assert.deepEqual([n, past[n].nav.folder, past[n].depth], [2, 'f', 2]); env.history.back();
      env.history.back(); assert.deepEqual([n, env.S.view.folder], [0, null]);
    }
  });

  test(dir + ' the left menu and picking end with the back', async () => {
    open = [];
    const env = page(), { backCloses } = await loadPart(here, 'app-ui.js', env);
    const app = { ...element(), classList: marks('rail-open') }, rail = await loadPart(here, 'app-shell.js', { ...env, backCloses, $: (q) => (q === '.app' ? app : element()), setAttr: noop }, { expose: ['railSync'] });
    rail.railSync(); rail.railSync(); assert.equal(open.length, 1); back(); assert.equal(app.classList.contains('rail-open'), false); rail.railSync(); assert.equal(open.length, 0);
    app.classList.add('rail-open'); rail.railSync(); app.classList.remove('rail-open'); rail.railSync(); assert.equal(open.length, 0, 'closed by a tap beside it');

    const S = { view: { kind: 'home' }, select: { files: new Set(['a']), folders: new Set() }, reader: null }, content = { ...element(), classList: marks() }, quiet = Object.fromEntries(['noteSrc', 'renderTree', 'renderUsage', 'renderCrumbs', 'renderTools', 'renderTabsBtn', 'syncFind', 'renderFolder', 'lazyThumbs'].map((k) => [k, noop]));
    const draw = await loadPart(here, 'app-draw.js', { ...env, ...quiet, backCloses, S, isSrc: () => false, lawView: () => false, liveFiles: () => [], document: { ...env.document, createElement: () => element(), querySelectorAll: () => [] },
      $: (q) => (q === '.content' ? content : q === '.app' ? { ...element(), getAttribute: () => 'home' } : { ...element(), textContent: '' }) });
    draw.render(); draw.render(); assert.equal(open.length, 1); back();
    assert.equal(S.select, null); assert.equal(content.classList.contains('picking'), false); assert.equal(open.length, 0);
    S.select = { files: new Set(['a']), folders: new Set() }; draw.render(); S.select = null; draw.render(); assert.equal(open.length, 0, 'ended by its own button');
    // (휴지통으로 or 옮기기 while picking: the question, or the list of folders, goes first)
    S.select = { files: new Set(['a']), folders: new Set() }; draw.render(); env.history.state = { nav: {}, depth: 1, sheet: true }; env.history.back = () => { env.history.state = { nav: {}, depth: 0 }; };
    back(); assert.ok(S.select); assert.equal(env.history.state.depth, 0); back(); assert.equal(S.select, null); assert.equal(open.length, 0);
  });

  test(dir + ' the list of open papers goes with the back, before what it was opened over', async () => {
    open = [];
    const env = page(), { backCloses, closeMenus } = await loadPart(here, 'app-ui.js', env);
    Object.assign(env.S, { tabs: [{ id: 'a', at: 1 }], state: { files: {} } });
    const { tabsSheet } = await loadPart(here, 'app-shelf.js', { ...env, backCloses, fileById: () => null, coverMark: () => '', lazyThumbs: noop }), gone = () => env.wraps.at(-1).classList.contains('out');
    let ended = 0; backCloses(() => { ended++; });   // (picking, or the reader's panel)
    tabsSheet(); back(); assert.ok(gone()); assert.deepEqual([ended, open.length], [0, 1]);
    tabsSheet(); env.wraps.at(-1).on.click({ target: { closest: () => null } }); assert.ok(gone()); assert.equal(open.length, 1, 'closed by a tap beside it');
    tabsSheet(); closeMenus(); assert.equal(open.length, 1, 'closed by the page'); back(); assert.deepEqual([ended, open.length], [1, 0]);
  });

  test(dir + ' the reader\'s panel over the pages goes with the back, the paper stays; beside the pages it asks for nothing', async () => {
    open = [];
    const env = page(), { backCloses } = await loadPart(here, 'app-ui.js', env);
    for (const over of [true, false]) {
      const Reader = await readerWith(here, { ...env, matchMedia: () => ({ matches: over, addEventListener: noop }) }), rd = Object.create(Reader.prototype), root = { ...element(), classList: marks() };
      Object.assign(rd, { root, o: { backCloses }, $: (q) => root.querySelector(q), tab: 'toc', clearSel: noop, hidePop: noop, showTab: noop });
      root.querySelector('.rd-find').hidden = true;
      rd.setPanel(true); assert.equal(open.length, over ? 1 : 0); if (!over) continue;
      back(); assert.ok(root.querySelector('.rd-panel').hidden); assert.equal(root.classList.contains('panel-open'), false); assert.equal(open.length, 0);
      rd.setPanel(true); rd.setPanel(false); rd.setPanel(true); assert.equal(open.length, 1); rd.setPanel(false); assert.equal(open.length, 0);
    }
  });
}
