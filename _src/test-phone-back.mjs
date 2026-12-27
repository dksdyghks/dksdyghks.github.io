// The phone's back takes away what lies over the screen before it leaves the screen: a menu, a question asked over a paper, the
// left menu, picking, the list of open papers, the reader's panel, a footnote. What is closed otherwise leaves nothing waiting for a back, and with a mouse, or in a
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
  const e = { on, cls, dataset: {}, style: {}, hidden: false, isConnected: true, offsetWidth: 200, offsetHeight: 200, classList: marks(), addEventListener: (t, f) => { on[t] = f; }, setAttribute: noop, removeAttribute: noop, focus: noop, getBoundingClientRect: () => ({ top: 0, bottom: 0 }), contains: () => false,
    querySelector: (q) => { if (!parts.has(q)) parts.set(q, { ...element(), closest: () => e, scrollIntoView: noop }); return parts.get(q); }, querySelectorAll: () => [],
    showModal() { e.open = true; }, close() { if (e.open) { e.open = false; e.onclose?.(); } } };   // (a native window: Esc, a phone's back and the lock close it)
  return e;
}

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const here = new URL(dir, import.meta.url);
  const page = (coarse = true, more = {}) => {
    const wraps = [], S = { readerId: '', view: { kind: 'home' } };
    const document = { activeElement: null, addEventListener: noop, removeEventListener: noop, querySelector: (q) => wraps.find((w) => q.startsWith('.' + w.cls.split(' ')[0])) || null, querySelectorAll: (q) => wraps.filter((w) => q === '.' + w.cls.split(' ')[0]),
      body: { appendChild: (w) => { wraps.push(w); w.remove = () => { if (wraps.includes(w)) wraps.splice(wraps.indexOf(w), 1); }; } } };
    const env = { S, I: {}, document, wraps, stopAsking: noop, window: { CloseWatcher }, matchMedia: (q) => ({ matches: q === '(pointer: coarse)' ? coarse : true, addEventListener: noop }), innerWidth: 1000, innerHeight: 800, requestAnimationFrame: noop, setTimeout: noop, esc: String,
      history: { state: { nav: {}, depth: 0 }, pushState(st) { this.state = st; } }, location: { href: '' }, shared: {}, paintSteps: noop, el: (tag, cls, html) => Object.assign(element(cls), { html }), $: (q, root) => (root ? (q === '.cs-back' && !/cs-back/.test(root.html) ? null : root.querySelector(q)) : q === '.ask' ? document.querySelector(q) : null), ...more };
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

  test(dir + ' a question stands over the sheet or the window it is asked in, which stays; closed by the back it is no answer, 취소 is no, and a second is never put over it', async () => {
    open = [];
    let now = 0; const env = page(true, { Date: { now: () => now } }), { confirmBox, sheet, closeSheet } = await loadPart(here, 'app-ui.js', env), ask = () => confirmBox('메모 버리기', '저장하지 않은 메모를 버립니다.', '버리기', true);
    confirmBox('메모 삭제', '‘한계가 있다고 합니다. 그래서’ 메모를 삭제합니다. 되돌릴 수 있습니다.', '삭제', true); assert.match(env.wraps[0].html, /합니다\. 그래서’ 메모를 삭제합니다\.<br>되돌릴/); env.wraps[0].close();   // (each sentence on its own line, the memo's own words in one piece)
    env.S.readerId = 'a'; sheet('<h2>설정</h2>'); const under = env.wraps[0];
    let said = ask(); const box = env.wraps.at(-1); assert.deepEqual([env.wraps.length, box.open], [2, true]);
    assert.equal(await ask(), null); assert.equal(env.wraps.length, 2);
    box.close(); assert.equal(await said, null); assert.deepEqual(env.wraps, [under]);
    closeSheet(); said = ask(); closeSheet(); env.wraps.at(-1).close(); assert.equal(await said, null);
    for (const [on, answer] of [['.cancel', false], ['.ok', true], ['', null]]) { said = ask(); const b = env.wraps.at(-1); now += 1000; b.closest = () => null; b.onclick({ target: on ? { closest: (q) => q === on || null } : b }); assert.equal(await said, answer, on || 'beside it'); }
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
    // a question, over the folder and over a paper: a step back is its 취소 alone, and what is under it stays; the lock closes it so too
    const ask = () => { said = undefined; ui.confirmBox('메모 삭제', '메모를 삭제합니다.', '삭제', true).then((v) => { said = v; }); }; env.wraps.length = 0; open = [];
    ask(); env.history.back(); await null; assert.deepEqual([said, env.wraps.length, n, env.S.view.folder, env.shared.lastDepth], [null, 0, 1, 'f', 1]);
    env.history.pushState({ r: 'p1', depth: 2 }); env.shared.lastDepth = 2; env.S.readerId = 'p1';
    ask(); env.history.back(); await null; assert.deepEqual([said, closed, n], [null, [], 2]);
    ask(); locked.set(true); env.wraps[0].close(); env.history.back(); unlock(); await null; assert.deepEqual([said, closed, n, env.shared.lastDepth], [null, [], 2, 2]);
    env.history.back(); assert.deepEqual([closed, n], [['p1'], 1]);
    env.S.readerId = 'p1'; const free = ui.backCloses(noop); locked.set(true); back(); free(); unlock(); assert.equal(open.length, 0, 'let go of meanwhile');
  });

  test(dir + ' 메모에 담기 and a memo being written go with the back where there is no CloseWatcher (an iPhone), and ask first; the screens under them stay', async () => {
    for (const over of ['', 'p1']) {
      const past = [{ nav: { kind: 'home' }, depth: 0 }, over ? { r: over, depth: 1 } : { nav: { kind: 'home', folder: 'f' }, depth: 1 }], windows = [], closed = []; let n = 1, ui;
      const env = page(true, { window: {}, shared: { lastDepth: 1 }, VIEWS: [['home']], isSrc: () => false, fileById: () => null, closeRail: noop, render: noop, closeReader: () => { closed.push(1); env.S.readerId = ''; } });
      const all = env.document.querySelectorAll; env.document.querySelectorAll = (q) => (q === 'dialog[open]' ? windows : all(q));
      env.S.readerId = over; env.S.view = { kind: 'home', folder: 'f' }; env.location = { hash: over && '#r=' + over, href: '', pathname: '/', search: '' };
      env.history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 9, st); }, replaceState(st) { past[n] = st; }, go(k) { n += k; ui.onPop({ state: past[n] }); }, back() { this.go(-1); } };
      ui = await loadPart(here, 'app-ui.js', env);
      let asked = 0, sheet = null; const box = (keeps) => ({ querySelector: () => sheet, dispatchEvent(e) { if (e.type === 'cancel' && e.cancelable) asked++; return !keeps; }, close() { windows.pop(); } });
      windows.push(box(true)); env.history.back(); assert.deepEqual([asked, windows.length, n, env.S.view.folder, closed], [1, 1, 1, 'f', []], 'it asks for itself');
      windows[0] = box(false); env.history.back(); assert.deepEqual([windows.length, n, env.S.view.folder, closed], [0, 1, 'f', []]);
      if (over) { windows.push(box(true)); ui.sheet('<h2>관련 자료</h2>'); sheet = env.wraps[0]; env.history.back(); assert.deepEqual([env.wraps.length, windows.length, n], [0, 1, 1], 'a sheet opened in it goes first'); windows.pop(); }
      env.history.back(); assert.equal(n, 0);
    }
  });

  test(dir + ' with no CloseWatcher (an iPhone, an iPad) too: a menu, the left menu and picking go before the screen under them, one at a time; 이전 페이지 leaves the screen at once', async () => {
    const past = [{ nav: { kind: 'home' }, depth: 0 }, { nav: { kind: 'home', folder: 'f' }, depth: 1 }], ended = []; let n = 1, ui;
    const env = page(true, { window: {}, shared: { lastDepth: 1 }, VIEWS: [['home']], isSrc: () => false, closeRail: noop, render: noop }); env.S.view = { kind: 'home', folder: 'f' }; env.location = { hash: '', href: '', pathname: '/', search: '' };
    env.history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 9, st); }, replaceState(st) { past[n] = st; }, go(k) { n += k; ui.onPop({ state: past[n] }); }, back() { this.go(-1); } };
    ui = await loadPart(here, 'app-ui.js', env); const lay = (what) => ui.backCloses(() => ended.push(what)), at = { right: 100, bottom: 10, top: 0, left: 0 };
    lay('picking'); let said = ui.menu(at, [['upload', '파일 올리기']]);
    env.history.back(); assert.equal(await said, null); assert.deepEqual([ended, n, env.S.view.folder], [[], 1, 'f'], 'the menu alone');
    env.history.pushState({ nav: { kind: 'home', folder: 'g' }, depth: 2 }); env.shared.lastDepth = 2; env.S.view = { kind: 'home', folder: 'g' };
    env.history.back(); assert.deepEqual([ended, n, env.S.view.folder], [[], 1, 'f'], 'a screen gone on to since is left first');
    env.history.back(); assert.deepEqual([ended, n], [['picking'], 1]); lay('ended by its own button')();
    env.history.back(); assert.deepEqual([ended, n, env.S.view.folder], [['picking'], 0, null]);
    env.history.go(1); lay('picking'); ui.leaveScreen(); assert.deepEqual([ended.length, n], [1, 0]);
  });

  test(dir + ' a paper that could not be opened leaves no empty place behind: the next Back leaves the folder it was tapped in', async () => {
    for (const doc of [false, true]) {
      const past = [{ nav: { kind: 'home', folder: null }, depth: 0 }, { nav: { kind: 'home', folder: 'f' }, depth: 1 }]; let n = 1, ui;
      const env = page(true, { shared: { lastDepth: 1 }, VIEWS: [['home']], isSrc: () => false, fileById: (id) => ({ id, name: doc ? 'a.hwp' : 'a.pdf' }), closeRail: noop, goTo: noop, render: noop, narrow: () => true, addTab: () => ({}), unbidi: String, hasAuthor: () => false, navigator: { onLine: false }, setTimeout: () => 0, clearTimeout: noop,
        store: { get: async () => null }, api: { serverDown: () => false }, './app-hwp.js': { openHwpFile: async () => { throw new Error('gone'); } } });
      env.document.body.classList = marks(); env.S.cached = new Set(); env.S.tabs = []; env.S.state = { files: {} }; env.S.view = { kind: 'home', folder: 'f' }; env.el = (tag, cls) => ({ ...element(cls), remove: noop, appendChild: noop, replaceChildren: noop });
      env.location = { get hash() { return past[n].r ? '#r=' + past[n].r : ''; }, href: '', pathname: '/', search: '' };
      env.history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 9, st); }, replaceState(st) { past[n] = st; }, go(k) { n += k; ui.onPop({ state: past[n] }); }, back() { this.go(-1); } };
      const told = []; env.paintSteps = () => told.push(env.history.state.r || '');
      ui = await loadPart(here, ['app-ui.js', 'app-reading.js'], env);
      await ui.openFile('p1'); assert.deepEqual([n, past[n].nav.folder, env.S.readerId, env.shared.lastDepth], [1, 'f', null, 1]); assert.deepEqual([told[0], told.at(-1)], ['p1', ''], '이전 and 다음 are told of both');
      // (the page read again on a paper: the place is the shelf's from then on, as far in as it was)
      env.history.pushState({ r: 'p1', depth: 2 }); await ui.openFile('p1', { replace: true }); assert.deepEqual([n, past[n].nav.folder, past[n].depth], [2, 'f', 2]); env.history.back();
      env.history.back(); assert.deepEqual([n, env.S.view.folder], [0, null]);
    }
  });

  test(dir + ' a paper opened from another: back returns to that one, 책장 goes to the shelf, and a sheet over it goes first', async () => {
    const past = [{ nav: { kind: 'home', folder: null }, depth: 0 }]; let n = 0, ui, slow = null, ocr = 0; const hosts = [], beside = [], saved = [];
    class Reader { constructor(host, o) { this.o = o; } async start() { if (slow) await slow; } focusPages() {} place() { return { page: 1, y: 0 }; } localPlace() { return { page: 1, y: 0 }; } setTabs() {} findState() { return this.found || null; } destroy() {} }
    const env = page(true, { window: {}, shared: { lastDepth: 0 }, VIEWS: [['home']], isSrc: () => false, fileById: (id) => ({ id, name: id + '.pdf', ocr }), citeOf: (f) => `홍길동, "${f.id}"`, folderTrashed: () => false, closeRail: noop, goTo: noop, narrow: () => true, render: noop, Reader, setTimeout: () => 0, clearTimeout: noop, navigator: { onLine: false },
      store: { get: async (t) => (t === 'files' ? new Blob(['x']) : null), put: async () => {} }, pdfkit: { openBytes: async () => ({ numPages: 9, destroy: noop }) }, rested: () => false, savePosition: (id, at) => saved.push([id, at.y]), noteGone: noop, hasDrafts: () => false, labnext: noop, noteUp: noop, watchList: () => [], upSay: noop, infoOf: () => null, printedOf: () => null, unbidi: String, hasAuthor: () => false, naming: await import(new URL('naming.js', here)), api: { serverDown: () => false }, compareFile: (...a) => beside.push(a), passageDesk: noop, letSleep: noop });
    Object.assign(env.S, { tabs: [], cached: new Set(), prefs: {}, state: { files: {} }, view: { kind: 'home', folder: null } });
    env.document.body.classList = marks(); env.document.body.insertBefore = noop; const put = env.document.body.appendChild; env.document.body.appendChild = (w) => { if (!hosts.includes(w)) put(w); };
    const one = env.document.querySelector, many = env.document.querySelectorAll, shelf = element();
    env.document.querySelector = (q) => (q === '.reader-host.rh-next' ? hosts.find((h) => h.classList.contains('rh-next')) || null : one(q)); env.document.querySelectorAll = (q) => (q === '.app > :not(.toast)' ? [shelf] : q.startsWith('.reader-host') ? hosts.filter((h) => !q.includes('rh-next') || h.classList.contains('rh-next')) : many(q));
    env.el = (tag, cls, html) => { const e = Object.assign(element(cls), { html }); if (/reader-host/.test(cls)) { e.classList = marks(...cls.split(' ')); hosts.push(e); e.remove = () => { const i = hosts.indexOf(e); if (i >= 0) hosts.splice(i, 1); }; } return e; };
    env.location = { get hash() { return past[n].r ? '#r=' + past[n].r : ''; }, href: '', pathname: '/', search: '' };
    env.history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 9, st); }, replaceState(st) { past[n] = st; }, go(k) { n += k; ui.onPop({ state: past[n] }); }, back() { this.go(-1); } };
    let list = null; const $was = env.$; env.$ = (q, root) => (q === '.content' && !root ? list : $was(q, root));
    ui = await loadPart(here, ['app-ui.js', 'app-reading.js', 'app-shelf.js'], env, { expose: ['closeAllTabs'], replace: { toast: noop } });
    const until = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((ok) => globalThis.setTimeout(ok, 5)); };
    const still = async () => { for (let i = 0; i < 40; i++) await new Promise((ok) => setImmediate(ok)); }, back = async () => { env.history.back(); await still(); return env.S.readerId; }, open = async (id, at) => { await ui.openFile(id, at); assert.equal(env.S.readerId, id); };
    await open('a'); await open('b', { tab: true }); assert.equal(shelf.inert, true, 'Tab and a screen reader stay in the paper'); assert.equal(await back(), 'a'); assert.equal(await back(), null); assert.equal(n, 0); assert.equal(shelf.inert, false);
    await open('a'); await open('b', { tab: true }); await open('c', { tab: true }); env.S.reader.o.onClose(); assert.deepEqual([env.S.readerId, n], [null, 0], '책장');
    await open('a'); await open('b', { tab: true }); ui.switchTab('a'); await still(); await back(); assert.deepEqual([env.S.readerId, n], [null, 0], 'no empty step where the same paper is read again');
    await open('a'); await open('b', { tab: true }); ui.closeTab('a'); assert.equal(await back(), null, 'a tab closed since stays closed'); assert.equal(n, 0);
    await open('a'); await open('b', { tab: true }); ui.closeAllTabs(); assert.deepEqual([env.S.readerId, n], [null, 0]);
    await open('a'); let go; slow = new Promise((ok) => { go = ok; }); const late = ui.openFile('b', { tab: true }); await null; assert.equal(await back(), 'a', 'given up while on its way'); go(); slow = null; await late; assert.deepEqual([env.S.readerId, n], ['a', 1]);
    // (or by the lit tab, however the other was asked for: from this paper, by a tab, from this paper and then by a tab)
    for (const ask of [() => ui.openFile('b', { tab: true }), () => ui.switchTab('b'), () => { ui.openFile('b', { tab: true }); ui.switchTab('c'); }]) {
      env.S.tabs = ['a', 'b', 'c'].map((id) => ({ id })); slow = new Promise((ok) => { go = ok; }); ask(); await null; const { onTab } = env.S.reader.o; onTab('a'); await still(); go(); slow = null; await still();
      assert.deepEqual([env.S.readerId, n, past[n].r, hosts.length], ['a', 1, 'a', 1], String(ask)); onTab('a'); await still(); assert.equal(n, 1, 'with none on its way nothing happens');
    }
    // (a sheet asked for over the paper: an iPhone has no CloseWatcher, so the step back in the history takes it away)
    ui.sheet('<h2>관련 자료</h2>'); assert.equal(env.wraps.length, 1); assert.equal(await back(), 'a'); assert.deepEqual([env.wraps.length, n], [0, 1]);
    // (one gone on to from another gives that back, as its ‹ does)
    ui.sheet('<h2>관련 자료</h2>'); ui.sheet('<button class="cs-back"></button><h2>집회의 자유</h2>'); env.wraps[0].querySelector('.cs-back').click = () => ui.sheet('<h2>관련 자료</h2>');
    await back(); assert.match(env.wraps[0].html, /관련 자료/); await back(); assert.deepEqual([env.wraps.length, env.S.readerId, n], [0, 'a', 1]);
    let asked = 0; ui.sheet('<h2>메모</h2>'); env.wraps[0]._leave = () => { asked++; }; await back(); assert.deepEqual([asked, env.wraps.length, n], [1, 1, 1], 'one that asks first, asks'); ui.closeSheet();
    // (a note, or the panel, over the paper goes before it; 책장 leaves at one press whatever lies over the paper, and a paper on its way is given up before the note)
    const over = (...on) => { const rd = env.S.reader; rd.shutLast = () => !!on.pop(); return on; };
    let on = over('note'); assert.equal(await back(), 'a'); assert.deepEqual([on, n], [[], 1]);
    on = over('note'); slow = new Promise((ok) => { go = ok; }); const later = ui.openFile('b', { tab: true }); await null; assert.equal(await back(), 'a'); assert.deepEqual([on, n], [['note'], 1]); go(); slow = null; await later;
    for (const what of [['panel', 'note'], []]) { if (!env.S.readerId) await open('a'); on = over(...what); if (!what.length) ui.sheet('<h2>관련 자료</h2>'); env.S.reader.o.onClose(); assert.deepEqual([env.S.readerId, n, env.wraps.length, on], [null, 0, 0, []], '책장, ' + what); }
    // (the word looked for in the paper left for one it cites is there again on the way back; not once it was closed)
    await open('a'); env.S.reader.found = { q: '위임입법', i: 4 }; await open('b', { tab: true }); await back(); assert.deepEqual(env.S.reader.o.at.find, { q: '위임입법', i: 4 });
    await open('b', { tab: true }); await back(); assert.ok(!env.S.reader.o.at.find);
    assert.equal(await back(), null);
    // (two papers side by side, and a work the left one cites opened: back, the two again, each where it was; a pair closed before stays closed)
    const pair = env.S.lastPair = { a: { id: 'a', page: 4 }, b: { id: 'c', page: 7, y: 0.2, zoom: 1.5 } };
    await open('a'); env.S.reader.peer = {}; await open('b', { tab: true }); await back(); await until(() => beside.length); assert.deepEqual(beside, [['c', 7, pair.b, pair.a]]);
    await open('b', { tab: true }); await back(); assert.equal(beside.length, 1); assert.equal(await back(), null);
    // (left while two stand side by side: parted first, for in half a screen the place read is another line; and a scroll heard
    // from a paper already closed is no place)
    for (const leave of ['책장', 'closeAllTabs', 'b']) {
      await open('a'); const rd = env.S.reader; let half = true; const place = () => ({ page: 1, y: half ? 0.1 : 0.4 }), parted = () => { rd.endCompare = null; half = false; Object.assign(env.S.tabs.find((t) => t.id === 'a'), { ...place(), at: Date.now() }); saved.push(['a', 0.4]); };
      Object.assign(rd, { place, localPlace: place, endCompare: parted }); saved.length = 0;
      if (leave === '책장') rd.o.onClose(); else if (leave === 'b') await open('b', { tab: true }); else ui.closeAllTabs();
      assert.deepEqual(saved.filter(([id]) => id === 'a').at(-1), ['a', 0.4], leave);
      if (leave !== 'closeAllTabs') assert.equal(env.S.tabs.find((t) => t.id === 'a').y, 0.4, leave);
      if (leave === 'b') { assert.equal(env.S.tabs.reduce((x, y) => (y.at > x.at ? y : x)).id, 'b', 'the one opened is the tab last used'); await back(); await back(); }
      saved.length = 0; rd.dead = true; rd.o.onPosition({ page: 0, y: 0 }); assert.deepEqual(saved, []);
    }
    // (what a sentence copied is footnoted with: the paper's citation as the shelf knows it now; none for a scan, whose words were read by machine)
    await open('a'); const cites = env.S.reader.o.citeOf; assert.equal(cites(), '홍길동, "a"'); ocr = 7; assert.equal(cites(), ''); ocr = 0; await back();
    // (opened at a passage, a mark or a memo: the place kept for it goes with it; read to its end, or at its first page, it has none)
    const kept = (s, at) => { env.S.state.files = { a: s }; return open('a', at).then(async () => { const { from } = env.S.reader.o.at; await back(); return from || null; }); };
    assert.deepEqual(await kept({ page: 130, y: 0.4 }, { page: 101, query: '가상' }), { page: 130, y: 0.4 });
    for (const [s, at] of [[{ page: 0, y: 0 }, { page: 9 }], [{ page: 8, done: true }, { page: 2 }], [{ page: 8, y: 0 }, { page: 2, resume: true }], [undefined, { page: 2 }]]) assert.equal(await kept(s, at), null);
    // (the same paper asked for twice in a row, at another line of it: one place; the line its list was at is kept with the list's place,
    // so that Back goes there after the page was read again too)
    list = Object.assign(element('content'), { scrollTop: 640, getAttribute: () => null, querySelector: () => null });
    await open('a'); assert.equal(past[0].scroll, 640, 'where the list stood'); await open('a', { page: 3 }); await open('a', { page: 5 }); assert.deepEqual([n, env.S.reader.o.at.page], [1, 5]);
    await open('b', { page: 2 }); await open('b', { page: 4 }); assert.equal(n, 2); assert.equal(await back(), 'a'); assert.equal(await back(), null); assert.deepEqual([n, past[0].scroll], [0, 640]);
  });

  test(dir + ' a paper slow to come can be left by 책장 or Escape, says its name and how much has come; what comes later opens nothing', async () => {
    for (const doc of [false, true]) for (const way of ['책장', 'Escape', 'here']) {
      const past = [{ nav: { kind: 'home', folder: null }, depth: 0 }], timers = [], made = [], drawn = []; let n = 0, ui, far, come;
      const file = new Promise((ok) => { come = ok; }), asked = (f) => { far = f; return file; };
      class Reader { constructor() { drawn.push('pdf'); } async start() {} focusPages() {} place() { return { page: 0, y: 0 }; } setTabs() {} destroy() {} }
      const env = page(true, { window: {}, shared: { lastDepth: 0 }, VIEWS: [['home']], isSrc: () => false, fileById: (id) => ({ id, name: '홍길동_느린 논문.' + (doc ? 'hwp' : 'pdf') }), folderTrashed: () => false, closeRail: noop, goTo: noop, narrow: () => true, render: noop, Reader, navigator: { onLine: true },
        setTimeout: (f, ms) => { timers.push([f, ms]); return timers.length; }, clearTimeout: (t) => { if (t) timers[t - 1] = null; }, store: { get: async () => null, put: async () => {} }, savePosition: noop, rested: () => false, noteGone: noop, hasDrafts: () => false, labnext: noop, noteUp: noop, watchList: () => [], upSay: noop, infoOf: () => null, printedOf: () => null, unbidi: String, esc: String, hasAuthor: () => false,
        naming: await import(new URL('naming.js', here)), api: { serverDown: () => false, getMarks: async () => null }, passageDesk: noop, letSleep: noop,
        pdfkit: { openComing: (load, part, f) => asked(f) }, './app-hwp.js': { openHwpFile: (host, f, at) => asked(at.far) } });
      Object.assign(env.S, { tabs: [], cached: new Set(), prefs: {}, state: { files: {} } });
      env.document.body.classList = marks(); env.document.body.insertBefore = noop;
      env.el = (tag, cls, html = '') => { const e = { ...element(cls), html, inside: [], gone: false }; e.append = (...x) => e.inside.push(...x); e.replaceChildren = (...x) => { e.inside = x; }; e.remove = () => { e.gone = true; }; e.focus = () => { e.has = true; }; made.push(e); return e; };
      env.location = { get hash() { return past[n].r ? '#r=' + past[n].r : ''; }, href: '', pathname: '/', search: '' };
      env.history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 9, st); }, replaceState(st) { past[n] = st; }, go(k) { n += k; ui.onPop({ state: past[n] }); }, back() { this.go(-1); } };
      ui = await loadPart(here, ['app-ui.js', 'app-reading.js', 'app-shelf.js'], env, { replace: { toast: noop } });
      const still = async () => { for (let i = 0; i < 40; i++) await new Promise((ok) => setImmediate(ok)); }, cards = () => made.filter((e) => /여는 중/.test(e.html));
      const opening = ui.openFile('p1'); await still();
      if (!doc) { assert.equal(cards().length, 0, 'nothing flashes over one that opens at once'); for (const t of timers.splice(0)) if (t?.[1] === 250) t[0](); }
      const [card] = cards(); assert.match(card.html, /느린 논문/); assert.equal(card.has, true, 'the keys go to it');
      env.shared.fgUntil = 0; far(0.25); if (!doc) assert.ok(env.shared.fgUntil > Date.now(), 'what is fetched ahead waits as long as this one comes');
      assert.equal(card.querySelector('.lbar i').style.width, '25%');
      const quiet = timers.filter((t) => t?.[1] === 8000); quiet.at(-1)[0](); assert.deepEqual([quiet.length, card.querySelector('p').textContent], [1, '연결을 기다리는 중…']); far(0.3); assert.equal(card.querySelector('p').textContent, '여는 중…');
      if (way === '책장') card.querySelector('.rd-back').onclick(); else if (way === 'Escape') card.onkeydown({ key: 'Escape', preventDefault: noop });
      if (way !== 'here') { assert.deepEqual([env.S.readerId, n], [null, 0], way); assert.equal(far(0.5), false, 'the rest is not fetched'); }
      come(doc ? { render: async () => { drawn.push('hwp'); }, destroy: noop } : { numPages: 9, destroy: noop, file: Promise.resolve(new Blob([])) }); await opening.catch(noop); await still();
      assert.deepEqual(drawn, way === 'here' ? [doc ? 'hwp' : 'pdf'] : [], way); assert.equal(env.S.readerId, way === 'here' ? 'p1' : null);
    }
  });

  test(dir + ' the left menu and picking end with the back', async () => {
    open = [];
    const env = page(), { backCloses } = await loadPart(here, 'app-ui.js', env);
    const app = { ...element(), classList: marks('rail-open') }, rail = await loadPart(here, 'app-shell.js', { ...env, backCloses, $: (q) => (q === '.app' ? app : element()), setAttr: noop }, { expose: ['railSync'] });
    rail.railSync(); rail.railSync(); assert.equal(open.length, 1); back(); assert.equal(app.classList.contains('rail-open'), false); rail.railSync(); assert.equal(open.length, 0);
    app.classList.add('rail-open'); rail.railSync(); app.classList.remove('rail-open'); rail.railSync(); assert.equal(open.length, 0, 'closed by a tap beside it');

    const S = { view: { kind: 'home' }, select: { files: new Set(['a']), folders: new Set() }, reader: null }, shell = { ...element(), classList: marks(), getAttribute: () => 'home' }, quiet = Object.fromEntries(['renderTree', 'renderUsage', 'renderHead', 'renderTabsBtn', 'syncFind', 'renderFolder', 'lazyThumbs'].map((k) => [k, noop]));
    const draw = await loadPart(here, 'app-draw.js', { ...env, ...quiet, backCloses, S, isSrc: () => false, lawView: () => false, liveFiles: () => [], shelfFiles: () => [], document: { ...env.document, createElement: () => element(), querySelectorAll: () => [] },
      $: (q) => (q === '.app' ? shell : { ...element(), textContent: '' }) });
    draw.render(); draw.render(); assert.equal(open.length, 1); assert.equal(shell.classList.contains('picking'), true); back();
    assert.equal(S.select, null); assert.equal(shell.classList.contains('picking'), false); assert.equal(open.length, 0);
    S.select = { files: new Set(['a']), folders: new Set() }; draw.render(); S.select = null; draw.render(); assert.equal(open.length, 0, 'ended by its own button');
    // (휴지통으로 or 옮기기 while picking: the question, or the list of folders, goes first)
    S.select = { files: new Set(['a']), folders: new Set() }; draw.render(); env.history.state = { nav: {}, depth: 1, sheet: true }; env.history.back = () => { env.history.state = { nav: {}, depth: 0 }; };
    back(); assert.ok(S.select); assert.equal(env.history.state.depth, 0); back(); assert.equal(S.select, null); assert.equal(open.length, 0);
  });

  test(dir + ' the list of open papers goes with the back, before what it was opened over', async () => {
    open = [];
    const env = page(), { backCloses, closeMenus } = await loadPart(here, 'app-ui.js', env);
    Object.assign(env.S, { tabs: [{ id: 'a', at: 1 }], state: { files: {} } });
    const { tabsPanel } = await loadPart(here, 'app-shelf.js', { ...env, backCloses, fileById: () => null, coverMark: () => '', lazyThumbs: noop }), gone = () => env.wraps.at(-1).classList.contains('out');
    let ended = 0; backCloses(() => { ended++; });   // (picking, or the reader's panel)
    tabsPanel(); back(); assert.ok(gone()); assert.deepEqual([ended, open.length], [0, 1]);
    tabsPanel(); env.wraps.at(-1).on.click({ target: { closest: () => null } }); assert.ok(gone()); assert.equal(open.length, 1, 'closed by a tap beside it');
    tabsPanel(); closeMenus(); assert.equal(open.length, 1, 'closed by the page'); back(); assert.deepEqual([ended, open.length], [1, 0]);
  });

  test(dir + ' the reader\'s panel over the pages goes with the back, the paper stays; beside the pages it asks for nothing', async () => {
    open = [];
    const env = page(), { backCloses } = await loadPart(here, 'app-ui.js', env);
    for (const over of [true, false]) {
      const Reader = await readerWith(here, env), rd = Object.create(Reader.prototype), root = { ...element(), classList: marks(over ? '' : 'wide') };
      Object.assign(rd, { root, o: { backCloses }, $: (q) => root.querySelector(q), tab: 'toc', clearSel: noop, hidePop: noop, cjFit: noop, showTab: noop });
      root.querySelector('.rd-find').hidden = true; root.querySelector('.rd-panel').parentElement = element();
      rd.setPanel(true); assert.equal(open.length, over ? 1 : 0); if (!over) continue;
      back(); assert.ok(root.querySelector('.rd-panel').hidden); assert.equal(root.classList.contains('panel-open'), false); assert.equal(open.length, 0);
      rd.setPanel(true); rd.setPanel(false); rd.setPanel(true); assert.equal(open.length, 1); rd.setPanel(false); assert.equal(open.length, 0);
    }
  });

  test(dir + ' a footnote goes with the back: first to the note it was opened from, then away, the paper staying; docked beside the pages it asks for nothing, docked under them on a phone it goes too', async () => {
    open = [];
    const env = page(), { backCloses } = await loadPart(here, 'app-ui.js', env), Reader = await readerWith(here, env), rd = Object.create(Reader.prototype), root = { ...element(), classList: marks(), clientWidth: 384, clientHeight: 800 }, shown = [];
    Object.assign(rd, { root, o: { backCloses }, $: (q) => root.querySelector(q), noteTrail: [], noteShow(v) { this.noteView = v; shown.push(v.no); this.notePlace(); } });
    const note = root.querySelector('.rd-note'); note.replaceChildren = noop;
    rd.noteShow({ kind: 'footnote', no: 7 }); rd.noteTrail.push({ ref: { kind: 'footnote', no: 7 } }); rd.noteShow({ kind: 'footnote', no: 3 }); assert.equal(open.length, 1);
    back(); assert.deepEqual([shown, note.hidden, open.length], [[7, 3, 7], false, 1]);
    back(); assert.deepEqual([rd.noteView, note.hidden, open.length], [null, true, 0]);
    rd.noteShow({ kind: 'footnote', no: 7 }); rd.hideNote(true); assert.equal(open.length, 0, 'closed by its ✕');
    rd.noteShow({ kind: 'art' }); root.classList.add('legal-side'); rd.notePlace(); assert.equal(open.length, 1, 'on a phone it stands under them, on half the screen');
    root.clientWidth = 820; rd.notePlace(); assert.equal(open.length, 0);
  });

  test(dir + ' two papers side by side are apart again before the back leaves the paper; a note opened over them goes first', async () => {
    for (const watched of [true, false]) {
      open = []; const env = page(), { backCloses } = await loadPart(here, 'app-ui.js', env), Reader = await readerWith(here, env), rd = Object.create(Reader.prototype), root = { ...element(), classList: marks(), clientWidth: 820, clientHeight: 1100 }, step = () => (watched ? back() : rd.shutLast()); let ended = 0;
      Object.assign(rd, { root, o: watched ? { backCloses } : {}, $: (q) => root.querySelector(q), noteTrail: [] }); root.querySelector('.rd-note').replaceChildren = noop;
      const end = () => { rd.endCompare = null; ended++; }; rd.endCompare = end; rd.noteView = { kind: 'art' }; rd.notePlace();
      step(); assert.deepEqual([rd.noteView, ended, rd.endCompare], [null, 0, end]); step(); assert.deepEqual([ended, rd.endCompare, open.length, rd.laid.size], [1, null, 0, 0]); assert.equal(rd.shutLast(), false, 'nothing more: the paper');
    }
  });

  test(dir + ' whatever lies over a paper goes with the back, the last thing first, and the paper last of all; without a CloseWatcher too', async () => {
    for (const watched of [true, false]) {
      open = []; const env = page(), { backCloses } = await loadPart(here, 'app-ui.js', env), Reader = await readerWith(here, env), rd = Object.create(Reader.prototype), root = { ...element(), classList: marks(), clientWidth: 384, clientHeight: 800 };
      Object.assign(rd, { root, o: watched ? { backCloses } : {}, $: (q) => root.querySelector(q), noteTrail: [], allMarks: [{ id: 'm', p: 0, kind: 'hl', color: '#FFE461', rects: [[0, 0, 1, 1]] }], pages: [], walkList: [], tab: 'toc', cjFit: noop, cjPaint: noop, showTab: noop, walkGo: noop, walkBuild: noop, walkNear: () => 0, leave: noop, resetFind: noop, clearSel() { this.sel = null; } });
      const find = root.querySelector('.rd-find'), panel = root.querySelector('.rd-panel'), pop = root.querySelector('.rd-pop'), list = root.querySelector('.rd-find-list'), step = () => (watched ? back() : rd.shutLast()); panel.parentElement = element(); pop.style.setProperty = noop; find.hidden = panel.hidden = true;
      rd.walkStart(); find.hidden = false; rd.scrimFit(); rd.sel = {}; rd.showPop('sel', { left: 0, top: 0, width: 9, height: 9 }); assert.equal(rd.laid.size, 4);
      step(); assert.deepEqual([rd.sel, pop.hidden, list.hidden, rd.walking], [null, true, false, true]); step(); assert.deepEqual([list.hidden, find.hidden], [true, false], 'the list of what was found, then the search');
      step(); assert.deepEqual([find.hidden, rd.walking], [true, true]); step(); assert.deepEqual([rd.walking, rd.laid.size, open.length], [false, 0, 0]);
      assert.equal(rd.shutLast(), false, 'nothing more: the paper');
    }
  });
}
