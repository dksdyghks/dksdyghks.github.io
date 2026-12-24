// The lock (app.js showLock) and the windows of the browser's own kind (<dialog>: a memo being written, 근거함, 참고문헌 내보내기).
// They stand above everything on the page: none stays over the lock, and after the PIN each is there again as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf } from './lib-module-harness.mjs';

const noop = () => {}, tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
for (const dir of ['site/shelf/', '../1502/', '../0608/']) test(dir + ' the lock comes down over a window: closed at once, shown again after the PIN with the caret where it was', async () => {
  const wins = [], body = { children: [], appendChild(x) { this.children.push(x); x.remove = () => { this.children = this.children.filter((y) => y !== x); }; } };
  const locked = () => body.children.find((x) => x.className === 'lock-wrap') || null;
  const node = () => { const parts = {}; return { classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, removeAttribute: noop, addEventListener: noop, querySelector: (q) => parts[q] ||= node(), querySelectorAll: () => [] }; };
  const document = { activeElement: null, body, createElement: node, querySelector: (q) => (q === '.lock-wrap' ? locked() : null),
    querySelectorAll: (q) => wins.filter((d) => q === (d.open ? 'dialog[open]' : 'dialog:not([open])')) };
  const opened = (d) => { assert.ok(!d.open && !locked()); d.open = true; document.activeElement = d.first; };
  const win = () => { const field = () => { const f = { blur() { document.activeElement = null; }, focus() { document.activeElement = f; } }; return f; };
    const d = { open: false, first: field(), second: field(), contains: (x) => x === d.first || x === d.second, showModal: () => opened(d), close() { d.open = false; document.activeElement = null; } }; wins.push(d); return d; };
  const app = await loadShelf(new URL(dir, import.meta.url), [], { document, setTimeout: () => 0 }, { appEnv: { api: { setSignedOutHandler: noop, setReachHandler: noop, loadToken: () => new Promise(noop), hasToken: () => true, unlock: async () => {} } }, replace: { loadRest: async () => {}, keepVerifier: async () => {} }, expose: ['showLock'] });
  const pin = async () => { for (const d of '123456') locked().querySelector('.pad').onclick({ target: { closest: () => ({ dataset: { d }, classList: { add: noop, remove: noop } }) } }); await tick(); };
  const memo = win(); memo.showModal(); memo.second.focus();
  app.showLock();
  assert.ok(locked()); assert.equal(memo.open, false);
  await pin();
  assert.equal(locked(), null); assert.equal(memo.open, true); assert.equal(document.activeElement, memo.second);
  // done with while the lock was up (a save that came through): it does not come back; made meanwhile (a paper that opened behind the lock): shown then
  app.showLock(); wins.splice(0); const late = win();
  await pin();
  assert.deepEqual([memo.open, late.open], [false, true]);
  // nothing open: nothing is shown
  late.close(); wins.splice(0); app.showLock(); await pin(); assert.equal(locked(), null);
});

// Back pressed before the PIN is in: on the first lock of a page read again, and on a lock the device was signed out under
for (const dir of ['site/shelf/', '../1502/', '../0608/']) test(dir + ' Back pressed on the first lock: the shelf opens at the place the page stood at', async () => {
  const past = [{ depth: 0 }, { depth: 1 }, { r: 'p', depth: 2 }]; let n = 2, ear, wrap, at; const history = { get state() { return past[n]; }, go(k) { n += k; ear(); } };
  const node = () => { const parts = {}; return { classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, removeAttribute: noop, addEventListener: noop, remove: noop, querySelector: (q) => parts[q] ||= node(), querySelectorAll: () => [] }; };
  const document = { documentElement: { ...node(), dataset: {} }, body: { children: [], appendChild(x) { wrap = x; } }, createElement: node, querySelector: () => null, querySelectorAll: () => [] };
  for (const steps of [[-1], [-1, -1], [-1, 1], []]) {
    n = 2; wrap = null; at = null; ear = noop;
    await loadShelf(new URL(dir, import.meta.url), [], { document, history, setTimeout: () => 0, addEventListener: (t, f) => { if (t === 'popstate') ear = f; } }, { appEnv: { api: { setSignedOutHandler: noop, setReachHandler: noop, setLockedHandler: noop, base: () => 'x', loadToken: async () => {}, hasToken: () => true, unlock: async () => {} }, store: { get: async () => null, put: async () => {}, del: async () => {} } }, replace: { loadRest: async () => {}, keepVerifier: async () => {}, startLibrary: async () => { at = n; } } });
    await tick(); steps.forEach((k) => history.go(k));
    for (const d of '123456') wrap.querySelector('.pad').onclick({ target: { closest: () => ({ dataset: { d }, classList: { add: noop, remove: noop } }) } }); await tick(); await tick();
    assert.equal(at, 2);
  }
});
for (const dir of ['site/shelf/', '../1502/', '../0608/']) test(dir + ' signed out while a paper was open: after signing in again no paper counts as open', async () => {
  const S = { readerId: 'p', reader: { destroy: noop } }, on = new Set(['reading']), node = () => ({ classList: { toggle: noop }, querySelector: node, querySelectorAll: () => [] });
  const document = { body: { classList: { remove: (c) => on.delete(c) } }, querySelector: node, querySelectorAll: () => [] };
  const app = await loadShelf(new URL(dir, import.meta.url), [], { document, setTimeout: () => 0 }, { appEnv: { api: { setSignedOutHandler: noop, setReachHandler: noop, loadToken: () => new Promise(noop) } }, replace: { warmRest: noop }, expose: ['showLogin'] });
  Object.assign(app.S, S); app.showLogin(); assert.deepEqual([app.S.reader, app.S.readerId, on.size], [null, null, 0]);
});
