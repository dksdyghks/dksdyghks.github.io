// 이전 페이지 · 다음 페이지 · 새로고침 at the left of every head: a button is on only where it leads somewhere within the app, and
// 새로고침 asks again — in 검색 the question (nothing kept is shown as the new answer, the one on screen stays until it has come),
// elsewhere what the other devices have put.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

const noop = () => {}, tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  const here = new URL(dir, import.meta.url), SRC = ['all', 'papers', 'cases', 'law'];
  async function room(more = {}) {
    const did = [], head = {}, buttons = Object.fromEntries(['back', 'next', 'anew'].map((k) => [k, { dataset: { step: k }, disabled: false, set: new Set(), classList: { contains: (c) => buttons[k].set.has(c), add: (c) => buttons[k].set.add(c), remove: (c) => buttons[k].set.delete(c) } }]));
    const content = { _staged: false, querySelector: () => null, getAttribute: () => null }, source = (name) => ({ anew: () => { did.push(name); } });
    const env = { S: { view: { kind: 'papers' } }, SRC: [], names: {}, narrow: () => false, setAttr() {}, lawQ: () => '', boxFor() {}, headFor: (h) => Object.assign(head, h), I: { back: '<svg></svg>' }, $: () => content, isSrc: (k) => SRC.includes(k), noNet: () => false, unreached: (can) => '인터넷에 연결되면 ' + can,
      cases: source('cases'), laws: source('laws'), ccnews: source('ccnews'), precq: source('precq'), hjq: source('hjq'), fresh: source('fresh'), pfind: source('pfind'), kciq: { anew: async () => { did.push('kciq'); } }, kciAnew: () => did.push('kci'), linksAnew: () => did.push('links'),
      renderLaw: (c, again) => { assert.equal(c, content); assert.equal(again, true); did.push('law'); }, renderPapers: (c) => { assert.equal(c, content); did.push('papers'); }, toast: (t) => did.push(t),
      leaveScreen: () => did.push('‹'), history: { go: (n) => did.push('› ' + n) }, addEventListener: () => {}, setTimeout, Date,
      document: { querySelectorAll: (q) => (/data-src/.test(q) ? [] : [buttons[/data-step="(\w+)"/.exec(q)[1]]]) }, ...more };
    const part = await loadPart(here, 'app-steps.js', env); part.srcHead();
    return { ...part, env, did, head, buttons, content, press: (k) => part.onStep({ target: { closest: () => buttons[k] } }) };
  }

  test(dir + ' each of the three has a name, always in one order, and leads nowhere before the first place is known; a press beside them does nothing', async () => {
    const r = await room(), html = r.stepsHtml();
    assert.deepEqual([...html.matchAll(/data-step="(\w+)" aria-label="([^"]+)" title="([^"]+)"( disabled)?>/g)].map((m) => m.slice(1, 5)), [['back', '이전 페이지', '이전 페이지', ' disabled'], ['next', '다음 페이지', '다음 페이지', ' disabled'], ['anew', '새로고침', '새로고침', undefined]]);
    r.onStep({ target: { closest: () => null } }); assert.deepEqual(r.did, []);
    r.press('back'); r.press('next'); assert.deepEqual(r.did, ['‹', '› 1']);
  });

  // the app's own history, walked as the reader does: menus, folders and questions through nav (app-ui.js), the buttons as they then stand
  async function walk(past = [{ nav: { kind: 'home' }, depth: 0, key: 'a' }], more = {}, parts = []) {
    let n = past.length - 1, m; const ears = [], on = { back: { disabled: true, dataset: { step: 'back' } }, next: { disabled: true, dataset: { step: 'next' } } }, S = { view: { kind: 'home', folder: null }, readerId: '', tabs: [], indexKnown: true }, shared = { lastDepth: past[n]?.depth || 0 }, files = ['p1', 'p2'], bin = new Set();   // (bin: in the trash)
    const history = { get state() { return past[n]; }, pushState(st) { past.splice(++n, 99, st); }, replaceState(st) { past[n] = st; }, go(k) { if (past[n + k]) { n += k; m.onPop({ state: past[n] }); for (const f of ears) f(); } }, back() { this.go(-1); }, forward() { this.go(1); } };
    m = await loadShelf(here, ['app-steps.js', 'app-ui.js', ...parts], { S, shared, history, location: { pathname: '/', search: '', hash: '', href: '/' }, VIEWS: [['home'], ['memos']], isSrc: (k) => SRC.includes(k), SRC: [], names: {}, I: {}, $: () => null, render: noop, closeRail: noop, stopAsking: noop, lockShown: false, fileById: (id) => (files.includes(id) ? { id, trashed: bin.has(id) } : null), liveFiles: () => files.filter((id) => !bin.has(id)).map((id) => ({ id })), folderGone: (id) => bin.has(id), beside: () => null, backCloses: noop,
      openFile: async (id) => { S.readerId = id; }, closeReader: () => { S.readerId = ''; }, requestAnimationFrame: noop, setTimeout: (f) => f(), addEventListener: (k, f) => { if (k === 'popstate') ears.push(f); }, document: { body: { children: [], insertAdjacentHTML: noop }, querySelector: () => null, querySelectorAll: (q) => (/data-step/.test(q) ? [on[/data-step="(\w+)"/.exec(q)[1]]] : []), addEventListener: noop }, ...more });
    const now = () => [!on.back.disabled, !on.next.disabled];
    return { m, S, shared, history, bin, on, now, past, at: () => n, go: (k) => { history.go(k); return [S.view.kind + (S.view.folder || '') + (S.pq || ''), ...now()]; },
      to: (kind, more = {}) => { S.view = { kind, folder: more.folder || null }; S.pq = more.pq || ''; m.nav('push'); return now(); }, put: (st) => { if (st.r) S.readerId = st.r; history.pushState({ nav: past[n].nav, depth: past[n].depth + 1, key: Math.random(), ...st }); shared.lastDepth = past[n].depth; m.paintSteps(); return now(); } };
  }
  test(dir + ' 이전 and 다음 walk over all the menus — 책장, a folder, 검색 and its question, 메모 — and stop where the app was entered', async () => {
    const w = await walk(); w.m.paintSteps(); assert.deepEqual(w.now(), [false, false]);
    assert.deepEqual([w.to('home', { folder: 'f' }), w.to('papers'), w.to('papers', { pq: '비례' }), w.to('memos'), w.to('home')], Array(5).fill([true, false]));
    assert.deepEqual([-1, -1, -1, -1, -1].map(w.go), [['memos', true, true], ['papers비례', true, true], ['papers', true, true], ['homef', true, true], ['home', false, true]]);
    assert.deepEqual([1, 1].map(w.go), [['homef', true, true], ['papers', true, true]]);
    assert.deepEqual(w.to('home'), [true, false], 'another menu: what was ahead of the old one is gone'); assert.deepEqual([w.go(-1), w.go(1)], [['papers', true, true], ['home', true, false]]);
  });
  test(dir + ' 다음 leads to a paper just closed and to a decision that can be opened again; not to a question of its moment, nor to a paper in the trash since', async () => {
    const w = await walk(); w.to('papers', { pq: '비례' });
    assert.deepEqual(w.put({ sheet: true, rec: { kind: 'case', no: '2090헌바1' } }), [true, false]); w.m.paintSteps(w.history.back()); assert.deepEqual(w.now(), [true, true]);
    w.put({ sheet: true }); w.history.back(); assert.deepEqual(w.now(), [true, false]);
    w.put({ nav: undefined, r: 'p1' }); w.history.back(); assert.deepEqual([w.S.readerId, ...w.now()], ['', true, true]);
    w.bin.add('p1'); w.m.paintSteps(); assert.deepEqual(w.now(), [true, false]);
    w.history.forward(); assert.deepEqual([w.S.readerId, w.at(), ...w.now()], ['', 1, true, false], 'the browser’s own Forward goes past it too');
  });
  test(dir + ' a folder in the trash is no stop: 이전 and 다음 go on to the place past it, and are off where there is none; the first place is never passed over, beyond it is no app', async () => {
    const w = await walk(); w.to('home', { folder: 'f' }); w.to('home', { folder: 'g' }); w.to('memos'); w.bin.add('f').add('g');
    assert.deepEqual([w.go(-1), w.at()], [['home', false, true], 0], 'one press'); w.m.onStep({ target: { closest: () => w.on.next } }); assert.deepEqual([w.S.view.kind, w.at(), ...w.now()], ['memos', 3, true, false]);
    const v = await walk(); v.to('home', { folder: 'f' }); assert.deepEqual(v.go(-1), ['home', false, true]); v.bin.add('f'); v.m.paintSteps(); assert.deepEqual(v.now(), [false, false]);
    const x = await walk([{ nav: { kind: 'home', folder: 'f' }, depth: 0, key: 'a' }]); x.S.view.folder = 'f'; x.to('memos'); x.bin.add('f'); assert.deepEqual([x.go(-1)[0], x.at()], ['homef', 0]);
    // (a shelf not known yet has no folder: that is not the trash)
    const y = await walk(); y.to('home', { folder: 'f' }); y.to('memos'); y.bin.add('f'); y.S.indexKnown = false; assert.equal(y.go(-1)[0], 'homef');
  });
  test(dir + ' the page as it is drawn: a menu pressed, then 이전 and 다음 in its head, go there, back and there again', async () => {
    const quiet = () => {}, nodes = {}, node = () => ({ classList: { add: quiet, remove: quiet, toggle: quiet, contains: () => false }, addEventListener: quiet, setAttribute: quiet, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], scrollTop: 0 });
    const w = await walk(undefined, { $: (q) => (/^\.(ask|sheet-wrap|lock-wrap)/.test(q) ? null : nodes[q] ||= node()), noteScroll: quiet, headOn: quiet, namesOn: quiet, floatOn: quiet, renderUploads: quiet, takeDrops: quiet, folderDrag: quiet, paperDrag: quiet, fileKinds: () => '', finePointer: () => false, setAttr: quiet, bulk: { init: quiet }, draftAway: quiet, theBox: () => null, MutationObserver: class { observe() {} }, setTimeout: (f, ms) => { if (!ms) f(); } }, ['app-shell.js']);
    w.m.renderShell();
    const menu = (view) => { nodes['.views'].onclick({ target: { closest: (q) => (q === '[data-view]' ? { dataset: { view } } : null) } }); return [w.S.view.kind, ...w.now()]; };
    const press = (k) => { nodes['.hd-steps'].onclick({ target: { closest: () => w.on[k] } }); return [w.S.view.kind, ...w.now()]; };
    assert.deepEqual([menu('memos'), menu('find')], [['memos', true, false], ['all', true, false]]);
    assert.deepEqual([press('back'), press('back'), press('next')], [['memos', true, true], ['home', false, true], ['memos', true, true]]);
    menu('find'); for (const kind of ['papers', 'cases', 'law']) { w.to(kind, { pq: '비례' }); assert.equal(menu('find')[0], 'all', '검색 pressed over ' + kind); assert.equal(press('back')[0].slice(0, kind.length), kind, 'and 이전 comes back to it'); }
  });
  test(dir + ' the page read again in the middle of it: 이전 goes on, what is ahead is not known; an address opened in this window takes the next place', async () => {
    const w = await walk([{ nav: { kind: 'home' }, depth: 0, key: 'a' }, { nav: { kind: 'home', folder: 'f' }, depth: 1, key: 'b' }, { nav: { kind: 'memos' }, depth: 2, key: 'c' }]); w.m.paintSteps(); assert.deepEqual(w.now(), [true, false]);
    assert.deepEqual([w.go(-1), w.go(-1), w.go(1)], [['homef', true, true], ['home', false, true], ['homef', true, true]]);
    w.past.splice(2, 9, null); w.history.go(1); w.m.paintSteps(); assert.deepEqual(w.now(), [true, true], 'its place is not put yet: nothing is told');
    const x = await walk([{ nav: { kind: 'home' }, depth: 0, key: 'a' }]); x.m.paintSteps(); x.history.pushState(null); x.m.paintSteps(); x.shared.lastDepth++; x.S.view = { kind: 'memos', folder: null }; x.m.nav(); assert.deepEqual(x.now(), [true, false]); assert.deepEqual([x.go(-1), x.go(1)], [['home', false, true], ['memos', true, false]]);
  });
  test(dir + ' 새로고침 throws away what was kept of every source, asks again, and turns until the answer has come', async () => {
    const r = await room();
    r.content._staged = true; r.press('anew'); r.press('anew'); await tick(5);
    assert.deepEqual(r.did, ['pfind', 'cases', 'laws', 'ccnews', 'precq', 'hjq', 'fresh', 'kci', 'links', 'kciq', 'papers'], 'once, though pressed twice');
    await tick(800); assert.equal(r.buttons.anew.set.has('is-on'), true);
    r.content._staged = false; await tick(200); assert.equal(r.buttons.anew.set.has('is-on'), false);
    r.did.length = 0; r.env.S.view.kind = 'cases'; r.press('anew'); await tick(5); assert.equal(r.did.at(-1), 'law');
  });
  test(dir + ' over the list a decision is read in its place: the same question by Enter, or the tab that is on, comes back to the list; another question is asked', async () => {
    let on = { _page: true }, box; const r = await room({ boxFor: (o) => { box = o; }, beside: () => on, closeSheet: () => { on = null; r.did.push('list'); }, askLaw: (v) => r.did.push('ask ' + v), askPapers: noop, worded: () => false, lawQ: () => '가상의 물음' });
    r.env.S.view.kind = 'cases'; r.srcHead();
    const tab = () => r.head.press({ target: { closest: (q) => (q === '[data-src]' ? { dataset: { src: 'cases' } } : null) } });
    box.ask('가상의 물음 '); on = { _page: true }; tab(); assert.deepEqual(r.did, ['list', 'list']);
    tab(); assert.equal(r.did.length, 2, 'nothing over it: nothing to do'); box.ask('가상의 물음'); on = { _page: true }; box.ask('다른 물음'); box.typing('가상의 물음'); assert.deepEqual(r.did.slice(2), ['ask 가상의 물음', 'ask 다른 물음', 'ask 가상의 물음']);
  });
  test(dir + ' without a network it says so and keeps the answer', async () => {
    const r = await room({ noNet: () => true }); r.press('anew'); await tick(5);
    assert.deepEqual(r.did, ['인터넷에 연결되면 새로고침할 수 있습니다']); assert.equal(r.buttons.anew.set.size, 0);
  });
  test(dir + ' in 책장 and 메모 새로고침 asks what the other devices have put, once though pressed twice, and turns until it is there; said is only that it could not', async () => {
    let come, shelf = true, marks = true, memos = 0; const asks = ['uiPull', 'syncNotebook', 'syncEvidenceNow'], r = await room({ ...Object.fromEntries(asks.map((k) => [k, async () => { r.did.push(k); }])),
      pull: () => { r.did.push('pull'); return new Promise((ok) => { come = () => ok(shelf); }); }, fetchAllMarks: async (now) => { r.did.push('marks ' + now); return marks; }, atticLoad: async (now) => { r.did.push('attic ' + now); } }), all = ['pull', 'marks true', ...asks];
    const on = () => r.buttons.anew.set.has('is-on'), told = async () => { r.did.length = 0; r.press('anew'); await tick(); come(); await tick(5); return r.did.filter((x) => !all.includes(x)); };
    r.content._reload = () => { memos++; };
    r.env.S.view.kind = 'home'; r.press('anew'); r.press('anew'); await tick(5); assert.deepEqual(r.did, all); await tick(800); assert.equal(on(), true); come(); await tick(200); assert.equal(on(), false); assert.deepEqual(r.did, all, 'nothing is said');
    r.env.S.view.kind = 'trash'; assert.deepEqual(await told(), ['attic true']); await tick(800);
    r.env.S.view.kind = 'memos'; assert.deepEqual([await told(), memos], [[], 1], 'the memos are read anew'); await tick(800);
    shelf = null; marks = null; r.env.S.view.kind = 'home'; assert.deepEqual(await told(), ['인터넷에 연결되면 새로고침할 수 있습니다'], 'once, whatever did not come'); await tick(800); assert.equal(on(), false);
    // (still on its way when 검색 is opened: there the button is pressed for the question)
    r.press('anew'); await tick(); r.env.S.view.kind = 'cases'; await tick(800); assert.equal(on(), false); r.did.length = 0; r.press('anew'); await tick(5); assert.ok(r.did.includes('law'), String(r.did)); come(); await tick(800);
  });
  test(dir + ' the memos’ round asked for again and again leaves one next round waiting, not one for each', async () => {
    const config = globalThis.SHELF_CONFIG, waits = new Map(); let id = 0, rounds = 0; globalThis.SHELF_CONFIG = { api: 'https://shelf.example', room: '1502' };
    try {
      const api = { base: () => 'https://shelf.example', hasToken: () => true, setSignedOutHandler: noop, setReachHandler: noop, loadToken: () => new Promise(noop) }, store = { notebookKey: () => 'n', get: async (s, k) => (k === 'n' ? { enabled: true, epoch: 'e' } : null), put: async () => {}, del: async () => {} };
      const m = await loadPart(here, ['app.js'], { api, store, navigator: { onLine: true }, BroadcastChannel: class {}, runNotebookSync: async () => { rounds++; return { status: 'complete' }; }, setTimeout: (f, ms) => { waits.set(++id, ms); return id; }, clearTimeout: (t) => waits.delete(t),
        document: { hidden: false, documentElement: { dataset: {}, classList: { toggle: noop } }, querySelector: (q) => (q === '.app' ? {} : null), querySelectorAll: () => [] } }, { expose: ['notebookInit'] });
      waits.clear(); await m.notebookInit(); for (let i = 0; i < 5; i++) await m.syncNotebook();
      assert.deepEqual([rounds, [...waits.values()]], [5, [120000]]);
    } finally { globalThis.SHELF_CONFIG = config; }
  });
}
