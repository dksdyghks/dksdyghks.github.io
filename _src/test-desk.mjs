// The touches of a computer on the shelf (app-desk.js), on the shipped picking, trash, move, view and rename code: Ctrl and Shift
// with a click, the keys, a right click where nothing stands, papers carried with the mouse — and all that must not answer.
import { brief } from './site/shelf/naming.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadShelf, live } from './lib-module-harness.mjs';

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
// One shelf: folders a, b, c… in the cells of `at` ('.' = an empty one), papers 1, 2, 3… in rows under them. The page is played (where
// each stands, the focus and its ring, the ways an event goes); what is picked, asked, sent and said is the app's own.
async function shelf(room, { at = 'ab.c/d..e/fghijk', papers = 3, platform = 'Win32' } = {}) {
  const ears = [], said = [], asked = [], sent = [], opened = [], menus = [], notes = {}; let rows = [], under = null, over = null, byKey = false, frame = null, yes = true, cut = false, marks = false, words = '';
  const ear = (where) => ({ addEventListener: (type, fn, o) => ears.push({ where, type, fn, first: o === true || !!(o && o.capture), once: !!(o && o.once) }),
    removeEventListener: (type, fn) => { const i = ears.findIndex((x) => x.where === where && x.type === type && x.fn === fn); if (i >= 0) ears.splice(i, 1); } });
  const node = (marks, parent = null, more = {}) => {
    const has = new Set(), n = { parent, parentElement: parent, dataset: {}, style: {}, scrollTop: 0, offsetWidth: 90, offsetHeight: 34, has,
      classList: { add: (...c) => c.forEach((x) => has.add(x)), remove: (...c) => c.forEach((x) => has.delete(x)), toggle() {}, contains: (c) => has.has(c) },
      is: (sel) => (sel.startsWith('.content > ') ? marks.includes('shown') : sel.includes('data-folder') ? marks.includes('goal') && (sel.includes('.row') || !marks.includes('.row')) : sel.split(/,\s*/).some((s) => marks.includes(s))),
      closest: (sel) => { for (let m = n; m; m = m.parent) if (m.is(sel)) return m; return null; },
      matches: (sel) => sel === ':focus-visible' && doc.activeElement === n && doc.ring,
      focus: () => { const was = doc.activeElement; if (was !== n) fire('focusout', was, {}, body); doc.activeElement = n; doc.ring = byKey; fire('focusin', n); },
      getBoundingClientRect: () => { const top = 100 + n.offsetTop + (n.parent.offsetTop || 0) - content.scrollTop, left = 236 + n.offsetLeft + n.parent.offsetLeft; return { top, left, bottom: top + n.offsetHeight, right: left + n.offsetWidth }; },
      querySelector: () => null, append() {}, remove: () => { n.gone = true; }, ...ear(marks[0]), ...more };
    return n;
  };
  const body = node(['body']), app = node(['.app'], body), content = node(['.content'], app, { getBoundingClientRect: () => ({ top: 100, bottom: 700, left: 236, right: 1536 }) });
  const tree = node(['.tree'], app, { getBoundingClientRect: () => ({ top: 300, bottom: 660, left: 0, right: 235 }) }), grid = node(['.fgrid'], content, { offsetTop: 40, offsetLeft: 20 }), lines = at.split('/');
  const list = node(['.list'], content, { offsetTop: 84 + lines.length * 200, offsetLeft: 20 }), folders = [], cells = {}, all = new Map();
  const row = (id, kind, box, x, y, w, h) => { const r = node(['shown', '.row', ...(kind === 'fid' ? ['goal'] : [])], box, { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h }); r.dataset[kind] = id; r.meta = node(['.meta'], r); r.more = node(['.more', 'button'], r); r.ck = node(['.ck', '[data-ck]', 'button'], r); all.set(id, r); };
  lines.forEach((l, n) => [...l].forEach((c, i) => { if (c === '.') return; folders.push({ id: c, name: '폴더 ' + c, parent: null, trashed: null }); cells[c] = [n, i]; row(c, 'fid', grid, i * 156, 18 + n * 200, 148, 170); }));
  const files = Array.from({ length: papers }, (_, i) => ({ id: String(i + 1), name: `논문 ${i + 1}.pdf`, folder: null, trashed: null, added: 9 - i }));
  files.forEach((f, i) => row(f.id, 'file', list, 0, i * 80, 1200, 80));
  const doc = { ...ear('document'), activeElement: body, body, ring: false, createElement: () => node(['made']), querySelectorAll: (s) => (s.startsWith('.content > ') ? rows : s.includes('.carried') ? [app, ...rows].filter((x) => x.has.has('carrying') || x.has.has('carried')) : []), querySelector: () => null, elementFromPoint: () => under };
  // an event goes down to where it happened and up again, unless it is stopped
  function fire(type, target, props = {}, seen) {
    const e = { type, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...props }, was = doc.activeElement;
    if (seen) doc.activeElement = seen;
    for (const [where, first] of [['window', true], ['document', true], ['.content', false], ['document', false], ['window', false]]) {
      if (e.stopped) break;
      if (where === '.content') { if (!target.closest('.content')) continue; if (type === 'click') { m.onContentClick(e); continue; } if (type === 'contextmenu') { if (!target.closest('.row')) e.done = m.shelfMenu(e); continue; } }
      for (const x of ears.filter((x) => x.where === where && x.type === type && x.first === first)) { if (x.once) ears.splice(ears.indexOf(x), 1); x.fn(e); }
    }
    if (seen) doc.activeElement = was;
    return e;
  }
  const draw = () => {
    const f = m.S.view.folder ?? null; rows = [...m.childFolders(f).map((x) => all.get(x.id)), ...m.S.index.files.filter((x) => !x.trashed && (x.folder ?? null) === f).map((x) => all.get(x.id))].filter(Boolean);
    if (doc.activeElement !== body && !rows.some((r) => r === doc.activeElement.parent)) doc.activeElement = body;
  };
  const S0 = { lockShown: live(false) }, shown = [], wrap = node(['.menu-wrap'], body);
  const act = (ops, index) => { for (const o of ops) { const F = index.folders.find((x) => x.id === o.id), f = index.files.find((x) => x.id === o.id); if (o.op === 'trashFolder') F.trashed = 5; else if (o.op === 'restoreFolder') F.trashed = null; else if (o.op === 'trashFile') f.trashed = 5; else if (o.op === 'restoreFile') f.trashed = null; else if (o.op === 'updateFile') Object.assign(f, o.set); else if (o.op === 'renameFolder') F.name = o.name; else if (o.op === 'orderFolders') { index.order = { top: { ids: o.ids, at: o.at, ...(o.cells ? { cells: o.cells } : {}) } }; } else if (o.op === 'addFolder') index.folders.push(o.folder); } return index; };
  const kv = new Map(), copy = (x) => JSON.parse(JSON.stringify(x ?? null));
  const m = await loadShelf(new URL(room, import.meta.url), ['app-desk.js', 'app-list.js', 'app-answer-clicks.js', 'app-shelf.js', 'app-move.js', 'app-folders.js', 'app-paper-info.js'], { naming: await import(new URL('naming.js', new URL(room, import.meta.url))), match: await import(new URL('kci-match.js', new URL(room, import.meta.url))),
    ...ear('window'), document: doc, navigator: { platform, onLine: true }, matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame: (f) => { frame = f; }, ...S0,
    $: (sel, r) => (r ? (sel === '.meta' ? r.meta : null) : sel === '.content' ? content : sel === '.app' ? app : sel === '.tree' ? tree : sel.startsWith('.sheet-wrap') ? over : sel.startsWith('.menu-wrap') ? wrap : sel.startsWith('.content .row[data-fid=') ? { scrollIntoView: () => shown.push(/="(.*)"/.exec(sel)[1]) } : null), $$: () => [],
    api: { isOffline: () => cut, ops: async (ops) => { if (cut) throw new TypeError('Failed to fetch'); sent.push(copy(ops)); return { index: act(ops, copy(m.S.index)), results: ops.map(() => ({ ok: true })) }; } }, store: { get: async (s, k) => copy(kv.get(k)), put: async (s, k, v) => { kv.set(k, copy(v)); } },
    render: () => draw(), renderBg: () => draw(), toast: (t, ms, a) => said.push([t, a]), confirmBox: async (t, words) => { asked.push(words); return yes; }, promptBox: async (t, label, value) => { asked.push([t, value]); return yes === true ? '새 이름' : null; },
    openFile: (id) => opened.push(id), nav() {}, noteScroll() {}, scrollBackTo() {}, uploadBox: () => opened.push('upload'), newDoc: () => opened.push('newdoc'), labnext: (fn) => opened.push('labnext:' + fn), uiGet: (k, d) => notes[k] ?? d, uiSet: (k, v) => { notes[k] = v; }, mfOn: () => marks, markFilter: 'all', narrow: () => false, lit: (b, p) => p, getSelection: () => ({ removeAllRanges() { words = ''; } }),
    menu: (rect, items) => new Promise((r) => { menus.push({ rect, items, words: items.map((x) => x[1] || x[0]).join(' | '), choose: r }); }), menuAt: (e) => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }), closeMenus: () => menus.at(-1).choose(null), titleText: (f) => f.name.replace(/\.pdf$/, ''), stem: (t) => t.replace(/\.pdf$/, ''), brief, shownName: (f) => f.name.replace(/\.pdf$/, ''), rid: (k) => k + '_new', MI: {}, wipFile: () => false, wipFolder: () => false,
  }, { expose: ['pickAll', 'step'] });
  Object.assign(m.S, { index: { updated: 1, folders, files, order: { top: { ids: folders.map((f) => f.id), at: 1, cells } } }, indexKnown: true, view: { kind: 'home', folder: null }, q: '', select: null }); draw(); m.paperDrag(content);
  const el = (x) => all.get(x), where = (x) => (typeof x === 'string' ? el(x).meta : x), P = { pointerType: 'mouse', pointerId: 1, isPrimary: true, button: 0, buttons: 1, clientX: 500, clientY: 400, detail: 1 };
  const t = { ...m, S: m.S, shown, kept: kv, said, asked, sent, opened, menus, doc, body, content, tree, app, el, node, fire, lock: S0.lockShown,
    sel: () => (m.S.select ? [...m.S.select.folders, ...m.S.select.files].sort().join('') : ''), at: () => { const r = doc.activeElement.closest('.row'); return r ? (r.dataset.fid || r.dataset.file) + (doc.ring ? '*' : '') : ''; },
    set over(x) { over = x; }, set under(x) { under = x; }, set yes(x) { yes = x; }, set cut(x) { cut = x; }, set marks(x) { marks = x; }, get words() { return words; }, set words(x) { words = x; }, tick: () => { const f = frame; frame = null; if (f) f(); },
    // a key goes down where the focus is (the ring shows with it, as in the browsers) and up again
    key: (k, o = {}) => { byKey = true; doc.ring = doc.activeElement !== body; const e = fire('keydown', o.target || doc.activeElement, { key: k, code: '', ...o }); if (!o.down) fire('keyup', doc.activeElement, { key: k }); return e; },
    down: (x, o = {}) => { byKey = false; doc.ring = false; const n = where(x), e = fire('pointerdown', n, { ...P, ...o }); if (n.closest('.row')) n.closest('.row').meta.focus(); return e; },
    move: (x, y, o = {}) => fire('pointermove', content, { ...P, clientX: x, clientY: y, ...o }),
    up: (x, o = {}) => { fire('pointerup', where(x), { ...P, buttons: 0, ...o }); return fire('click', where(x), { ...P, buttons: 0, ...o }); },
    click: (x, o = {}) => { t.down(x, o); return t.up(x, o); }, keys: (s) => s.split(' ').map((k) => { t.key(k); return t.at(); }).join(' ') };
  return t;
}
const CTRL = { ctrlKey: true }, CMD = { metaKey: true }, SHIFT = { shiftKey: true }, D = 'ArrowDown', U = 'ArrowUp', L = 'ArrowLeft', R = 'ArrowRight';

for (const room of ['./site/shelf/', '../1502/', '../0608/']) {
  test(room + ' the arrows, Home and End go from one to the next as they lie on the screen, over the gaps and into the papers', async () => {
    const s = await shelf(room);
    assert.equal(s.keys([D, R, R, R].join(' ')), 'a* b* c* c*');   // (nothing had the focus: the first; the end of a line: stays)
    assert.equal(s.keys([D, D, U, U].join(' ')), 'e* i* e* c*');   // (the nearest below; back by the same column)
    assert.equal(s.keys([D, L, L, D, D, R, D, U, U].join(' ')), 'e* d* d* f* 1* 1* 2* 1* f*');   // (through the papers' rows, wide as the list, and back by the column it came down)
    assert.equal(s.keys(['Home', 'End', D, U, U, U].join(' ')), 'a* 3* 3* 2* 1* i*');   // (set out from a paper: the tile over its middle)
    s.key('End');
    s.key(D, SHIFT); s.key(U, CTRL); s.key('Home', { altKey: true }); assert.equal(s.at(), '3*');
    assert.equal(s.key(U).defaultPrevented, true); s.key('Home'); assert.equal(s.key(L).defaultPrevented, false);   // (nowhere to go: left to the page)
  });
  test(room + ' the one with the ring is brought wholly into sight, above the foot and below the tools', async () => {
    const s = await shelf(room), seen = (k) => { s.key(k); const b = s.doc.activeElement.closest('.row').getBoundingClientRect(); return b.top >= 100 && b.bottom <= 700; };
    assert.deepEqual([R, D, D, D, D, D, 'End', U, U, U, U, U].map(seen), Array(12).fill(true)); assert.equal(s.content.scrollTop, 0);
  });
  test(room + ' the keys go on from where they were: a folder gone back from, one that was put away', async () => {
    const s = await shelf(room); s.keys([D, R, R].join(' '));
    s.S.view = { kind: 'home', folder: 'c' }; s.render?.(); s.doc.activeElement = s.body; s.S.view = { kind: 'home', folder: null };
    assert.equal(s.keys(D), 'c*');
    s.key('Delete'); await wait(5); assert.equal(s.at(), ''); assert.equal(s.keys(D), 'd*');   // (its neighbour)
    s.doc.activeElement = s.body; s.content.scrollTop = 440; assert.equal(s.keys(D), 'f*');   // (out of sight now: the first that is in sight)
  });
  test(room + ' Ctrl+A picks all that is shown and never lets go; held down, once; ⌘ on a Mac', async () => {
    const s = await shelf(room), all = 'abcdefghijk123'.split('').sort().join('');
    assert.equal(s.key('a', CTRL).defaultPrevented, true); assert.equal(s.sel(), all); s.key('a', CTRL); assert.equal(s.sel(), all);
    s.S.select = null; assert.equal(s.key('a', { ...CTRL, repeat: true }).defaultPrevented, true); assert.equal(s.sel(), '');
    s.key('ㅁ', { ...CTRL, code: 'KeyA' }); assert.equal(s.sel(), all); s.S.select = null;
    for (const o of [{}, SHIFT, { ...CTRL, ...SHIFT }, CMD]) { assert.equal(s.key('a', o).defaultPrevented, false); assert.equal(s.sel(), ''); }
    const mac = await shelf(room, { platform: 'MacIntel' }); mac.key('a', CTRL); assert.equal(mac.sel(), ''); mac.key('a', CMD); assert.equal(mac.sel(), all);
    const none = await shelf(room, { at: '', papers: 0 }); none.key('a', CTRL); assert.equal(none.S.select, null);
  });
  test(room + ' Ctrl+click picks one or lets it go; Shift+click goes from the last picked, and aims the same stretch anew', async () => {
    const s = await shelf(room);
    s.click('b', CTRL); assert.deepEqual([s.sel(), s.at(), s.S.view.folder, s.opened], ['b', 'b', null, []]);
    s.click('2', CTRL); s.click('2', CTRL); assert.equal(s.sel(), 'b'); s.click('b', CTRL); assert.equal(s.S.select, null);
    s.click('c', SHIFT); assert.equal(s.sel(), 'c'); s.click('f', SHIFT); assert.equal(s.sel(), 'cdef'); s.click('d', SHIFT); assert.equal(s.sel(), 'cd'); s.click('a', SHIFT); assert.equal(s.sel(), 'abc');
    s.click('1', CTRL); s.click('3', SHIFT); assert.equal(s.sel(), '123abc'); s.click('2', SHIFT); assert.equal(s.sel(), '12abc');   // (what was picked before stays)
    s.click('1'); assert.equal(s.sel(), '2abc');   // (a plain click while picking, as before)
    s.click('k', SHIFT); assert.equal(s.sel(), '2abcdefghijk');   // (1 was let go: from the one picked by hand before it)
    // a key let go a moment before the button, or pressed a moment after it
    s.S.select = null; s.down('d', CTRL); s.up('d'); assert.equal(s.sel(), 'd'); s.down('e'); s.up('e', CTRL); assert.equal(s.sel(), 'de'); assert.equal(s.S.view.folder, null);
    // everything picked: Shift+click has nowhere to go from
    s.key('a', CTRL); s.click('e', SHIFT); assert.equal(s.sel().length, 14);
  });
  test(room + ' held, or chosen in its menu, while others are picked: picked with them; one picked already stays so', async () => {
    const s = await shelf(room, { papers: 5 }); s.startSelect({ file: '3' }); s.click('1'); s.click('b'); assert.equal(s.sel(), '13b');
    s.startSelect({ file: '2' }); assert.equal(s.sel(), '123b'); s.startSelect({ folder: 'a' }); s.startSelect({ file: '1' }); assert.equal(s.sel(), '123ab');
    s.click('5', SHIFT); assert.equal(s.sel(), '12345ab');   // (from the one held last)
  });
  test(room + ' what 책장 검색 found is picked as the shelf is: Ctrl+click, Shift+click, and 전체 선택 takes what was found, not the folder under it', async () => {
    const s = await shelf(room, { papers: 5 }); s.S.q = '선거';
    s.click('2', CTRL); s.click('4', SHIFT); assert.deepEqual([s.sel(), s.opened], ['234', []]); s.click('3', CTRL); assert.equal(s.sel(), '24');
    s.doc.querySelectorAll = () => [s.el('b'), s.el('1'), s.el('5'), s.el('1')];
    s.toolDo('selall'); assert.equal(s.sel(), '1245b'); s.S.select = null; s.toolDo('selall'); assert.equal(s.sel(), '15b'); s.toolDo('selall'); assert.equal(s.S.select, null);
    s.S.select = null; for (const [k, o] of [['Delete'], ['a', CTRL]]) assert.equal(s.key(k, o).defaultPrevented, false); assert.deepEqual([s.asked.length, s.S.select], [0, null]);
    // (the keys go with the picking, once one is picked; the arrows scroll the page there)
    s.click('2', CTRL); assert.equal(s.key(D).defaultPrevented, false); assert.equal(s.key('a', CTRL).defaultPrevented, true); assert.equal(s.sel(), '125b');
    s.S.select = null; s.click('2', CTRL); s.click('4', CTRL); s.key('Delete'); await wait(5); assert.deepEqual([s.sent.at(-1).map((o) => o.id).sort(), s.S.select], [['2', '4'], null]);
  });
  test(room + ' the order chosen for the shelf is kept on this device, with what else was chosen there', async () => {   // (read at the next start: test-lock-boot)
    const s = await shelf(room); s.S.prefs = { paper: 'cream' };
    const p = s.toolDo('sort', s.app); await wait(); s.menus.at(-1).choose('name'); await p; assert.equal(s.S.sort, 'name'); assert.deepEqual(s.kept.get('prefs'), { paper: 'cream', sort: 'name' });
  });
  test(room + ' words marked by a sweep over the shelf are let go of by a press of the mouse on a row: it is the row that is carried', async () => {
    const s = await shelf(room);
    for (const [x, o, left] of [['b', {}, ''], ['1', {}, ''], [s.content, {}, '전체'], ['b', { pointerType: 'touch' }, '전체']]) { s.words = '전체'; s.down(x, o); s.fire('pointerup', s.content); assert.equal(s.words, left); }
  });
  test(room + ' no such click: a finger, a pen, Enter, ⋯, another screen; a Mac\'s Ctrl+click is its right click', async () => {
    const s = await shelf(room);
    for (const pointerType of ['touch', 'pen']) { s.click('1', { ...CTRL, pointerType }); assert.equal(s.S.select, null); } assert.deepEqual(s.opened, ['1', '1']);
    s.fire('click', s.el('2').meta, { ...CTRL, detail: 0 }); assert.equal(s.opened.length, 3);
    s.down(s.el('3').more, CTRL); assert.equal(s.pickClick({ ...CTRL, detail: 1, target: s.el('3').more }), false);
    s.S.view = { kind: 'trash' }; assert.equal(s.pickClick({ ...CTRL, detail: 1, target: s.el('3').meta }), false); s.S.view = { kind: 'home', folder: null };
    const mac = await shelf(room, { platform: 'MacIntel' }); mac.click('1', CTRL); assert.deepEqual([mac.S.select, mac.opened], [null, []]); mac.click('1', CMD); assert.equal(mac.sel(), '1');
    s.click('1', CMD); assert.deepEqual([s.S.select, s.opened.length], [null, 4]);   // (the key of Windows is not one of these)
  });
  test(room + ' Delete: what is picked, or the one with the ring, by the path of the menu, once however long it is held', async () => {
    const s = await shelf(room); s.S.index.files[2].folder = 'e'; s.keys(D);
    s.key('Delete', { down: true }); s.key('Delete', { repeat: true, down: true }); s.key('Delete', { repeat: true }); await wait(5);
    assert.deepEqual([s.sent.length, s.sent[0][0].op, s.sent[0][0].id, s.said.at(-1)[0]], [1, 'trashFolder', 'a', '휴지통으로 옮겼습니다']);
    await s.said.at(-1)[1].fn(); assert.deepEqual([s.sent.at(-1)[0].op, s.said.at(-1)[0]], ['restoreFolder', '되돌렸습니다']);
    // what is picked, wherever the ring is; asked first, whatever it is
    s.click('b', CTRL); s.click('1', CTRL); s.keys(D); s.key('Delete'); await wait(5); assert.deepEqual(s.sent.at(-1).map((o) => o.id).sort(), ['1', 'b']); assert.deepEqual([s.S.select, s.asked.length, s.asked.at(-1)], [null, 2, '파일 1개와 폴더 1개를 휴지통으로 옮깁니다. 7일 안에 되살릴 수 있습니다.']);
    s.yes = false; s.click('e', CTRL); s.key('Delete'); await wait(5); assert.equal(s.asked.at(-1), '‘폴더 e’ 폴더와 안의 파일 1개를 휴지통으로 옮깁니다. 7일 안에 되살릴 수 있습니다.'); assert.deepEqual([s.sel(), s.sent.length], ['e', 3]);   // (no: nothing gone, still picked)
    s.S.select = null; for (const x of 'fghij') s.click(x, CTRL); s.yes = true; s.key('Delete'); s.key('Delete'); await wait(5); assert.deepEqual([s.asked.length, s.sent.at(-1).length], [4, 5]);   // (asked once)
  });
  test(room + ' Enter right after Delete, as one answers a question: what goes is not opened, anything else is', async () => {
    const s = await shelf(room), eaten = (k, x) => !!s.key(k, { target: s.el(x).meta }).stopped; s.keys(D);
    s.key('Delete'); assert.deepEqual([eaten('Enter', 'a'), eaten(' ', 'a'), eaten('Enter', 'b'), eaten('Enter', '1')], [true, true, false, false]); await wait(5); assert.deepEqual([s.sent.length, eaten('Enter', 'b')], [1, false]);
    s.click('b', CTRL); s.click('1', CTRL); s.key('Delete'); assert.deepEqual([eaten('Enter', 'b'), eaten('Enter', '1'), eaten('Enter', '2')], [true, true, false]); await wait(5); assert.equal(s.sent.length, 2);
  });
  test(room + ' Delete with the server out of reach: all as it was, what is picked stays so — for Esc, and for Delete once it answers', async () => {
    const s = await shelf(room); s.click('b', CTRL); s.click('1', CTRL); s.cut = true; s.key('Delete'); await wait(5);
    assert.deepEqual([s.sent.length, s.sel(), s.said.length], [0, '1b', 1]);
    s.cut = false; s.key('Delete'); await wait(5); assert.deepEqual([s.sent.at(-1).map((o) => o.id).sort(), s.S.select], [['1', 'b'], null]);
  });
  test(room + ' Delete and F2: a press of the mouse is no choice, till the ring shows it', async () => {
    const s = await shelf(room); s.down('1'); s.fire('pointerup', s.content); assert.equal(s.at(), '1');
    s.key('Delete'); await wait(5); assert.equal(s.sent.length, 0); assert.equal(s.at(), '1*'); s.key('Delete'); await wait(5); assert.equal(s.sent.length, 1);   // (the key made it show: the next one counts)
    s.click('2', CTRL); s.click('3', CTRL); s.key('F2'); await wait(5); assert.equal(s.asked.length, 1);   // (two picked, no ring: which?)
  });
  test(room + ' F2: the box of the menu, for the one with the ring or the only one picked', async () => {
    const s = await shelf(room); s.keys([D, R].join(' ')); s.key('F2'); await wait(5);
    assert.deepEqual([s.asked[0], s.sent[0][0].op, s.sent[0][0].id, s.sent[0][0].name], [['폴더 이름 바꾸기', '폴더 b'], 'renameFolder', 'b', '새 이름']);
    s.click('2', CTRL); s.doc.activeElement = s.body; s.key('F2'); await wait(5); assert.deepEqual([s.asked[1], s.sent[1][0].id], [['이름 바꾸기', '논문 2'], '2']);
    s.key('F2', { repeat: true }); s.key('F2', CTRL); await wait(5); assert.equal(s.asked.length, 2);
  });
  test(room + ' none of the keys where they are not the shelf\'s: a field, a word being put together, a window, a menu, the reader, the lock, other screens', async () => {
    const s = await shelf(room); s.keys(D); s.click('b', CTRL); s.keys(D); const was = s.at(), field = s.node(['input'], s.content), KEYS = [['a', CTRL], [D], ['Home'], ['End'], ['F2'], ['Delete']];
    const quiet = async (why, o = {}) => { for (const [k, mod = {}] of KEYS) assert.equal(s.key(k, { ...mod, ...o }).defaultPrevented, !!o.defaultPrevented, why + ' ' + k); await wait(5); assert.deepEqual([s.sel(), s.at(), s.sent.length, s.asked.length], ['b', was, 0, 0], why); };
    await quiet('a field', { target: field }); await quiet('composing', { isComposing: true }); await quiet('229', { keyCode: 229 }); await quiet('answered already', { defaultPrevented: true });
    s.over = {}; await quiet('something over it'); s.over = null; s.S.readerId = '1'; await quiet('the reader'); s.S.readerId = null; s.lock.set(true); await quiet('the lock'); s.lock.set(false);
    s.S.q = '선거'; const had = s.S.select; s.S.select = null; for (const [k, o] of KEYS) assert.equal(s.key(k, o).defaultPrevented, false, 'a search ' + k); s.S.select = had; s.S.q = ''; for (const kind of ['trash', 'memos', 'evidence', 'law', 'papers']) { s.S.view = { kind }; await quiet(kind); }
    s.S.view = { kind: 'home', folder: null }; for (const k of [D, 'Home']) assert.equal(s.key(k, { target: s.node(['button'], s.tree) }).defaultPrevented, false);   // (the tree scrolls by them)
    for (const how of [(b) => s.down(b), () => s.key('Tab')]) { const b = s.node(['button'], s.app); how(b); b.focus(); assert.equal(s.at(), ''); assert.equal(s.key(D).defaultPrevented, true); assert.ok(s.at()); }   // (any other button, pressed, or given the focus back by a window: 책장, 새 폴더, 설정)
  });
  test(room + ' a right click where nothing stands: new, upload, by name if there is an order, the other view; each by the app\'s own way', async () => {
    const s = await shelf(room), right = (n = s.content, o = {}) => { s.fire('pointerdown', n, { pointerType: 'mouse', button: 2, buttons: 2, pointerId: 1, ...o }); return s.fire('contextmenu', n, { clientX: 400, clientY: 300 }); };
    const go = async (k) => { const e = right(); assert.equal(e.defaultPrevented, true); s.menus.at(-1).choose(k); await e.done; await wait(5); };
    await go(null); assert.equal(s.menus[0].words, '새 폴더 | 파일 올리기 | 새 문서 | - | 이름순으로 정렬 | 목록으로 보기'); assert.deepEqual(s.menus[0].rect, { left: 400, right: 400, top: 300, bottom: 300 });
    await go('order'); assert.deepEqual([s.sent[0][0].op, s.sent[0][0].ids, s.said[0][0]], ['orderFolders', [], '순서를 바꿨습니다']); await go(null); assert.equal(s.menus.at(-1).words, '새 폴더 | 파일 올리기 | 새 문서 | - | 목록으로 보기');
    await s.said[0][1].fn(); await wait(5); assert.equal(s.childFolders(null).map((f) => f.id).join(''), 'abcdefghijk'); assert.deepEqual(s.S.index.order.top.cells.c, [0, 3]);
    await go('as-list'); await go('as-icon'); assert.equal(s.menus.at(-1).words.split(' | ').pop(), '아이콘으로 보기'); await go('upload'); await go('newdoc'); assert.deepEqual(s.opened, ['upload', 'newdoc']);
    await go('newfolder'); assert.deepEqual([s.asked.at(-1)[0], s.sent.at(-1)[0].op, s.sent.at(-1)[0].folder.name, s.sent.at(-1)[0].folder.parent], ['새 폴더', 'addFolder', '새 이름', null]);
    assert.deepEqual(s.shown, [s.sent.at(-1)[0].folder.id], 'made where it cannot be seen, it is scrolled to');
    s.click('b', CTRL); await go(null); assert.equal(s.sel(), 'b'); s.S.select = null;   // (what is picked stays)
    s.marks = true; await go(null); assert.equal(s.menus.at(-1).words, '새 폴더 | 파일 올리기 | 새 문서'); s.marks = false;   // (only the papers with a mark: no folder is there to be put in order or seen another way)
    const n = s.menus.length, not = (e) => { assert.equal(e.defaultPrevented, false); assert.equal(s.menus.length, n); };
    not(right(s.node(['button'], s.content))); not(right(s.node(['summary'], s.content))); not(right(s.content, { pointerType: 'touch' })); not(right(s.content, { pointerType: 'pen' })); s.key('ContextMenu'); not(s.fire('contextmenu', s.content, {}));
    s.over = {}; not(right()); s.over = null; s.S.q = '선거'; not(right()); s.S.q = ''; s.S.view = { kind: 'trash' }; not(right());
    const bare = await shelf(room, { at: '', papers: 2 }); bare.fire('pointerdown', bare.content, { pointerType: 'mouse' }); bare.fire('contextmenu', bare.content, {}); assert.equal(bare.menus[0].words, '새 폴더 | 파일 올리기 | 새 문서');
  });
  test(room + ' papers carried: the one pressed or all that are picked, to where something would move; anywhere else, nothing', async () => {
    const s = await shelf(room), goal = (folder) => { const n = s.node(['goal'], s.tree); n.dataset.folder = folder; return n; }, lit = (n) => n.has.has('into');
    s.down('1'); s.move(504, 404); assert.equal(s.app.has.has('carrying'), false); s.up('1'); assert.deepEqual(s.opened, ['1']);   // (not far enough: a click)
    s.down('1'); s.under = s.el('b'); s.move(520, 380); assert.deepEqual([s.app.has.has('carrying'), s.el('1').has.has('carried'), lit(s.el('b'))], [true, true, true]);
    s.up(s.app); await wait(5); assert.deepEqual([s.sent[0].map((o) => [o.op, o.id, o.set.folder]), s.said[0][0], s.opened.length, lit(s.el('b')), s.app.has.has('carrying'), s.S.view.folder], [[['updateFile', '1', 'b']], '‘폴더 b’ 폴더로 옮겼습니다', 1, false, false, null]);
    await s.said[0][1].fn(); assert.equal(s.S.index.files[0].folder, null);
    // picked ones go together, the folders among them stay; over the folder they are all in already nothing is lit
    for (const x of ['1', '3', 'd']) s.click(x, CTRL); s.down('3'); const top = goal(''); s.under = top; s.move(520, 380); assert.equal(lit(top), false); s.under = goal('e'); s.tick(); s.up(s.app); await wait(5);
    assert.deepEqual([s.sent.at(-1).map((o) => o.id + o.set.folder).sort(), s.S.select, s.said.at(-1)[0]], [['1e', '3e'], null, '2개를 ‘폴더 e’ 폴더로 옮겼습니다']); await s.said.at(-1)[1].fn();
    s.S.view = { kind: 'home', folder: 'e' }; s.S.index.files[1].folder = 'e'; s.pickAll(true); s.S.select = null; s.down('2'); s.under = goal(''); s.move(520, 380); s.up(s.app); await wait(5); assert.equal(s.said.at(-1)[0], '책장 맨 위로 옮겼습니다');   // (the path)
    // nowhere, Esc, another window: nothing has happened
    s.S.view = { kind: 'home', folder: null }; const n = s.sent.length, nothing = async (why) => { await wait(60); assert.deepEqual([s.sent.length, s.opened.length, s.sel(), s.app.has.has('carrying'), s.S.view.folder], [n, 1, '1', false, null], why); };
    s.click('1', CTRL); s.down('1'); s.under = s.el('2'); s.move(520, 380); s.up('1'); await nothing('over a paper');
    s.down('1'); s.under = s.el('b'); s.move(520, 380); const e = s.key('Escape'); assert.deepEqual([e.defaultPrevented, e.stopped, lit(s.el('b'))], [true, true, false]); s.move(560, 380); s.up('1'); await nothing('Esc');
    s.down('1'); s.move(520, 380); s.fire('blur', s.body); s.up('1'); await nothing('another window'); s.down('1'); s.move(520, 380); s.move(520, 390, { buttons: 0 }); await nothing('let go out of hearing');
    s.down('1'); s.move(520, 380); assert.equal(s.fire('contextmenu', s.content, {}).stopped, true); s.over = {}; s.tick(); s.over = null; s.up('1'); await nothing('something came over it');
  });
  test(room + ' papers carried: near the head or the foot of the list and of the tree it scrolls, but not at the edge it was taken up at till that is left', async () => {
    const s = await shelf(room), { content, tree } = s, go = (x, y) => { s.move(x, y); const a = [content.scrollTop, tree.scrollTop]; s.tick(); return [content.scrollTop - a[0], tree.scrollTop - a[1]].map(Math.sign).join(); };
    content.scrollTop = 300; s.down('1', { clientX: 500, clientY: 690 }); assert.equal(go(520, 688), '0,0'); assert.equal(go(520, 695), '0,0');   // (pressed at the foot)
    assert.deepEqual([go(520, 400), go(520, 690), go(520, 120), go(520, 60), go(520, 30)], ['0,0', '1,0', '-1,0', '-1,0', '0,0']);   // (then the foot, the head, a little over it; farther up: to the path)
    assert.deepEqual([go(100, 320), go(100, 650), go(100, 450)], ['0,-1', '0,1', '0,0']); s.up(s.app);
  });
  test(room + ' nothing is carried by a finger, a pen, another button, with Ctrl or Shift, from ⋯, from an answer of a search; no folder is', async () => {
    const s = await shelf(room), no = (why) => { s.move(560, 300); assert.equal(s.app.has.has('carrying'), false, why); s.fire('pointerup', s.content, { pointerId: 1 }); };
    for (const o of [{ pointerType: 'touch' }, { pointerType: 'pen' }, { button: 2 }, CTRL, SHIFT, CMD]) { s.down('1', o); no(JSON.stringify(o)); } s.down(s.el('1').more); no('⋯'); s.down('b'); no('a folder'); s.S.q = '선거'; s.down('1'); no('a search');
  });
  test(room + ' papers carried: also by the tick on the cover, which picks when it is only pressed', async () => {
    const s = await shelf(room); s.down(s.el('1').ck); s.move(560, 300); assert.equal(s.app.has.has('carrying'), true); s.under = s.el('b'); s.move(330, 260); s.up(s.app); await wait();
    assert.deepEqual([s.S.index.files.find((f) => f.id === '1').folder, s.sel(), s.opened], ['b', '', []]);
    s.click(s.el('2').ck); assert.deepEqual([s.sel(), s.opened], ['2', []]);
  });
  test(room + ' clicked twice fast: the second click is not for what stands there once a button has gone or a folder has opened', async () => {
    const ears = []; await loadShelf(new URL(room, import.meta.url), 'app-ui.js', { addEventListener: (type, fn, o) => { if (type === 'click' && o === true) ears.push(fn); } });
    const at = (...is) => ({ dataset: is[2] || {}, matches: (s) => is.length === 1 && s.includes(is[0]), closest(s) { return s.split(/,\s*/).some((x) => is.includes(x)) ? this : null; } });   // (what the pointer is on, from the outside in; for a row, whose it is)
    const click = (target, detail) => { const e = { target, detail, preventDefault() { e.eaten = true; }, stopPropagation() {} }; ears.forEach((f) => f(e)); return !!e.eaten; }, twice = (a, b) => [click(a, 1), click(b, 2)].map(Number).join('');
    const [toast, menu, sheet] = ['.toast', '.menu-wrap', '.sheet-wrap'].map((x) => at(x, 'button')), [veil, beside] = ['.menu-wrap', '.sheet-wrap'].map((x) => at(x)), words = at('.sheet-wrap', 'p'), [a, b] = ['a', 'b'].map((fid) => at('.row', 'div', { fid })), paper = at('.row', 'div', { file: '1' }), dots = [{ fid: 'a' }, { file: '1' }].map((x) => at('.row', 'button', x)), none = at('.list', 'div');
    for (const [from, to, why] of [[toast, a, 'a toast over a folder'], [menu, a, 'a menu over a folder'], [sheet, paper, 'a window over a paper'], [menu, beside, 'a menu, beside the window it opened'], [menu, sheet, 'a menu, on a button of that window'], [sheet, beside, 'a window, beside the one it opened'], ...dots.map((x) => [x, veil, '⋯, beside the menu']), [a, b, 'a folder, one in it'], [a, paper, 'a folder, a paper in it'], [a, none, 'an empty folder'], [paper, none, 'a paper, the page it opened'], [none, veil, 'a button of the bar, beside its menu'], [none, beside, 'an answer of a search, beside its window']]) assert.equal(twice(from, to), '01', why);
    for (const [from, to, why] of [[sheet, sheet, '＋ pressed fast, ‹ from one window to the next'], [sheet, words, 'words of the same window'], [a, a, 'a folder picked and let go'], [paper, paper, 'a paper picked and let go'], [veil, a, 'beside a menu, then a folder'], [none, a, 'nothing, then a folder']]) assert.equal(twice(from, to), '00', why);
    assert.deepEqual([click(toast, 1), click(a, 2), click(a, 1)], [false, true, false]);
  });
  test(room + ' words swept out of a window\'s field and let go beside it do not close it; a press beside it does', async () => {
    const ears = {}; await loadShelf(new URL(room, import.meta.url), 'app-ui.js', { addEventListener: (type, fn, o) => { if (o === true) (ears[type] ||= []).push(fn); } });
    const at = (sel) => ({ closest: () => null, matches: (s) => s.split(/,\s*/).includes(sel) }), field = at('input');
    // (let go over something else than was pressed, a browser gives the click to what holds both: the window's own veil)
    const heard = (press, click) => { let on = true; for (const f of ears.pointerdown || []) f({ target: press }); for (const f of ears.click) f({ target: click, detail: 1, preventDefault() {}, stopPropagation() { on = false; } }); return on; };
    for (const veil of [at('.sheet-wrap'), at('.rd-jump')]) assert.deepEqual([heard(field, veil), heard(veil, veil), heard(field, field)], [false, true, true]);
  });
  test(room + ' files dragged in from outside are taken after a drag of the page\'s own that was not let begin, or whose end was not heard', async () => {
    const ears = {}, node = { append() {}, appendChild() {}, remove() {}, classList: { add() {}, remove() {}, toggle() {} } };
    const { takeDrops } = await loadShelf(new URL(room, import.meta.url), 'app-upload.js', { window: { addEventListener: (type, fn) => (ears[type] ||= []).push(fn), removeEventListener() {} }, lockShown: false, el: () => node, document: { body: node, querySelector: () => null, addEventListener() {} }, $: () => node, I: {}, INTO: '', shelfBare: () => false, laws: { keepsOwn: () => false } }); takeDrops();
    const fire = (type, o = {}) => { const e = { defaultPrevented: false, preventDefault() { e.defaultPrevented = true; }, ...o }; (ears[type] || []).forEach((f) => f(e)); return e; }, taken = () => fire('dragenter', { dataTransfer: { types: ['Files'] } }).defaultPrevented;
    assert.equal(taken(), true); fire('dragstart'); assert.equal(taken(), false); fire('dragend'); assert.equal(taken(), true);
    fire('dragstart', { defaultPrevented: true }); assert.equal(taken(), true);   // (words pulled in the 한글 editor, which lets no drag begin)
    fire('dragstart'); fire('pointermove'); assert.equal(taken(), true);   // (its source drawn anew meanwhile)
  });
}
for (const room of ['./site/shelf/', '../1502/', '../0608/']) {
  test(room + ' 문서: even before any 원고 the add menu offers 새 원고, and it opens the writing pane', async () => {
    const s = await shelf(room); s.S.view = { kind: 'docs' };
    const p = s.toolDo('add', s.app); await wait(5); assert.equal(s.menus.at(-1).words, '새 문서 | 새 원고 | 파일 올리기');
    s.menus.at(-1).choose('newdraft'); await p; await wait(5); assert.equal(s.opened.at(-1), 'labnext:writing');
    await s.toolDo('newdraft'); assert.equal(s.opened.at(-1), 'labnext:writing');
  });
}
