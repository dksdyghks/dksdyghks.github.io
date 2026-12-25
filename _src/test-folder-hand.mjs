// A folder in the hand (app-folders.js) and the shelf under it: the shelf gone, or the tile drawn anew, while it is held; how many
// columns there are, asked without touching what stands in the grid; a tile drawn anew stays in its cell (app-draw.js patchList).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart, loadShelf, live } from './lib-module-harness.mjs';

const marks = (...has) => { const s = new Set(has); return { add: (...c) => c.forEach((x) => s.add(x)), remove: (...c) => c.forEach((x) => s.delete(x)), contains: (c) => s.has(c), toggle() {} }; };
// folders a, b, c… in the cells of `at` ('.' = an empty one) on a grid of C columns, 156 px each and 200 px a row; the finger or the
// mouse on them, the frames and the sizes are played, all that is kept is noted
async function hand(room, at = 'ab/c.d', C = 6) {
  const ears = [], kept = [], menus = [], asked = [], lock = live(false), S = { view: { kind: 'home', folder: null }, q: '', select: null, readerId: null }; let frame = null, resized = null, drawn = 0, wide = C, under = null;
  const ear = (f) => (type, fn) => ears.push({ f, type, fn }), cells = {}, box = (l, t, w, h) => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h });
  const el = (tag, cls = '') => ({ tag, className: cls, classList: marks(cls), style: {}, hidden: false, append() {}, remove() { const k = grid.around.indexOf(this); if (k >= 0) grid.around.splice(k, 1); } });
  const grid = { classList: marks('fgrid'), style: {}, hidden: false, children: [], around: [], append() {}, before(n) { this.around.push(n); }, nextElementSibling: { getAnimations: () => [], animate() {}, getBoundingClientRect: () => box(0, 700, 900, 80) }, getBoundingClientRect: () => box(0, 100 - c.scrollTop, 936, 600) };
  const tile = (id) => { const n = { dataset: { fid: id }, style: {}, classList: marks('row', 'folder'), isConnected: true, parentElement: grid, offsetWidth: 148, offsetHeight: 170, getAnimations: () => [], animate() {}, firstElementChild: { offsetLeft: 20, offsetTop: 2, offsetWidth: 108, offsetHeight: 93 },
    cell: () => (n.style.gridArea || '1 / 1').split(' / ').map((x) => x - 1), get offsetLeft() { return n.cell()[1] * 156; }, get offsetTop() { return 18 + n.cell()[0] * 200; }, getBoundingClientRect: () => box(n.offsetLeft, 100 + n.offsetTop - c.scrollTop, 148, 170), closest: (s) => (s === '.row[data-fid]' ? n : null) }; return n; };
  at.split('/').forEach((l, r) => [...l].forEach((x, k) => { if (x !== '.') { grid.children.push(tile(x)); cells[x] = [r, k]; } }));
  const c = { scrollTop: 0, _lib: { grid }, addEventListener: ear('content'), getBoundingClientRect: () => box(0, 48, 940, 652), querySelector: () => ({ getBoundingClientRect: () => box(0, 56, 940, 44) }) };   // (seen from 100 on: under the list's first line)
  const m = await loadShelf(new URL(room, import.meta.url), ['app-folders.js', 'arrange.js'], { S, lockShown: lock, el, $: () => ({ classList: marks() }), document: { elementFromPoint: () => under }, moveTo: (files, folders, to) => kept.push(`${folders} to ${to}`), folderCells: () => cells, addEventListener: ear('window'), removeEventListener() {}, navigator: {}, innerHeight: 800,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), requestAnimationFrame: (f) => { frame = f; }, ResizeObserver: class { constructor(f) { resized = f; } observe() {} },
    getComputedStyle: (n) => { asked.push([n === grid ? 'grid' : 'beside', grid.children.map((x) => x.style.gridArea || '-').join(' ')]); return { gridTemplateColumns: Array(wide).fill('148px').join(' '), gridTemplateRows: '170px', columnGap: '8px', rowGap: '30px' }; },
    slide: (draw) => draw(), render: () => { drawn++; }, orderFolders: (p, ids, cells2, draw) => { kept.push(ids.join('')); draw(); }, reorder: () => kept.push('rows'), folderMenu: (id) => menus.push(id) });
  m.folderDrag(c);
  const fire = (f, type, o = {}) => { for (const x of ears.filter((x) => x.f === f && x.type === type)) x.fn({ type, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse', preventDefault() {}, stopPropagation() {}, ...o }); };
  const t = { ...m, S, lock, kept, menus, grid, asked, c, el: (id) => grid.children.find((x) => x.dataset.fid === id), cells: () => grid.children.map((x) => x.style.gridArea).join(' '), set wide(x) { wide = x; }, set under(x) { under = x; }, get drawn() { return drawn; }, resize: () => resized(), tick: () => { const f = frame; frame = null; f?.(); },
    down: (id, o = {}) => { const n = t.el(id), b = n.getBoundingClientRect(), e = { clientX: b.left + 74, clientY: b.top + 50, target: n, ...o }; t.at = e; fire('window', 'pointerdown', e); fire('content', 'pointerdown', e); },
    move: (dx, dy, o = {}) => { t.at = { ...t.at, clientX: t.at.clientX + dx, clientY: t.at.clientY + dy }; fire('window', 'pointermove', { ...t.at, ...o }); }, up: (o = {}) => fire('window', 'pointerup', { ...t.at, ...o }),
    anew: (id) => { const k = grid.children.findIndex((x) => x.dataset.fid === id), n = tile(id); grid.children[k].isConnected = false; n.style.gridArea = grid.children[k].style.gridArea; grid.children[k] = n; } };
  m.spread(grid, null);
  return t;
}

// a finger, or the mouse, on the rows of papers p, q, r (app-shell.js and app-list.js as shipped), told as a browser tells it
async function rows(room) {
  const ears = [], did = [], ear = (f) => (type, fn, o) => ears.push({ f, type, fn, once: !!o?.once }), quiet = () => {}, nodes = {}, S = { view: { kind: 'home', folder: null }, q: '', select: null, prefs: {}, index: { files: [], folders: [] } };
  const node = () => ({ dataset: {}, style: {}, classList: marks(), addEventListener() {}, setAttribute() {}, closest: () => null }), row = (id) => { const n = { dataset: { file: id }, closest: (q) => (/^\.row(,|$|\[data-file\])/.test(q) ? n : null) }; return n; }, on = { p: row('p'), q: row('q'), r: row('r') };
  const m = await loadShelf(new URL(room, import.meta.url), ['app-shell.js', 'app-list.js', 'app-answer-clicks.js', 'app-folders.js'], { S, $: (q) => (nodes[q] ||= { ...node(), addEventListener: q === '.content' ? ear('content') : quiet }), addEventListener: ear('window'), removeEventListener: (type, fn) => { const k = ears.findIndex((x) => x.type === type && x.fn === fn); if (k >= 0) ears.splice(k, 1); },
    navigator: {}, MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} }, setAttr() {}, takeDrops() {}, fileKinds: () => '', renderUploads: () => did.push('uploads'), paperDrag() {}, bulk: { init() {} }, menuAt: () => null, headOn() {}, namesOn() {}, onRecent: () => false, finePointer: () => false, pickClick: () => false, render() {}, openFile: (id) => did.push('open ' + id) }, { replace: { fileMenu: () => did.push('menu') } });
  m.renderShell();
  assert.deepEqual(did.splice(0), ['uploads'], 'a page drawn anew (signed in again) shows what was going up');
  const fire = (type, id, o = {}) => { let stopped = false; const e = { type, target: on[id], pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch', detail: 1, movementY: 0, clientX: 9, clientY: 9, preventDefault() {}, stopPropagation() { stopped = true; }, ...o }; for (const f of ['window', 'content']) for (const x of ears.filter((x) => x.f === f && x.type === type)) { if (stopped) return; if (x.once) ears.splice(ears.indexOf(x), 1); x.fn(e); } };
  return { did, fire, wait: (ms) => new Promise((r) => setTimeout(r, ms)), sel: () => [...(S.select?.files || [])].sort().join(''), tap: (id) => { fire('pointerdown', id); fire('pointerup', id); fire('click', id); } };
}

for (const room of ['./site/shelf/', '../1502/', '../0608/', '../0224/']) {
  test(room + ' a folder carried to another cell is kept there; let go where it was, nothing is', async () => {
    const s = await hand(room); s.down('a'); s.move(4, 0); assert.equal(s.held(), false); s.move(10, 0); assert.equal(s.held(), true); s.move(300, 0); s.up(); assert.deepEqual([s.kept, s.held()], [['bacd'], false]);
    s.down('c'); s.move(20, 0); s.move(-20, 0); s.up(); assert.equal(s.kept.length, 1);
  });
  test(room + ' the shelf gone from under the hand — another screen, the lock, the reader, another level, signed out: given up, nothing kept', async () => {
    const away = { 'another screen': (s) => { s.S.view = { kind: 'memos' }; }, 'the lock': (s) => s.lock.set(true), 'the reader': (s) => { s.S.readerId = '1'; }, 'another level': (s) => { s.S.view = { kind: 'home', folder: 'b' }; }, 'taken away': (s) => { for (const x of s.grid.children) x.isConnected = false; s.grid.nextElementSibling = null; } };
    for (const [why, go] of Object.entries(away)) for (const then of ['up', 'move', 'tick', 'resize']) for (const pointerType of ['mouse', 'touch']) {
      const s = await hand(room), o = { pointerType }; s.down('a', o); if (pointerType === 'touch') await new Promise((r) => setTimeout(r, 360)); s.move(300, 0, o); assert.equal(s.held(), true, why); go(s);
      if (then === 'move') s.move(0, 200, o); else if (then !== 'up') s[then]();   // (a move heard before the next frame)
      if (then !== 'up') assert.equal(s.held(), false, `${why} ${then}`);
      s.up(o); assert.deepEqual([s.kept, s.menus, s.held()], [[], [], false], `${why} ${then} ${pointerType}`);
    }
  });
  test(room + ' let go over the path, or over 책장 in the head, a folder goes there; over the folder it is in already, and given up, it stays', async () => {
    const part = (folder) => { const n = { dataset: { folder }, classList: marks(), closest: () => n }; return n; }, s = await hand(room); s.S.view.folder = 'x'; s.spread(s.grid, 'x');
    const carry = (to) => { s.down('a'); s.move(300, 0); s.under = to; s.move(0, -100); }, over = part('law'), top = part(''), own = part('x');
    carry(over); assert.equal(over.classList.contains('into'), true); s.tick(); assert.equal(s.c.scrollTop, 0, 'the shelf stands while one is aimed at'); s.up(); assert.deepEqual(s.kept, ['a to law']); assert.equal(over.classList.contains('into'), false);
    carry(top); s.up(); assert.equal(s.kept[1], 'a to null');
    carry(own); assert.equal(own.classList.contains('into'), false); s.under = null; s.up(); assert.doesNotMatch(s.kept.slice(2).join(), / to /);
    const n = s.kept.length; carry(over); s.S.view.kind = 'memos'; s.up(); assert.equal(s.kept.length, n);
  });
  test(room + ' a finger resting on a paper picks it, however long it stays, and opens no menu over it; the next tap counts at once', async () => {
    const s = await rows(room), now = () => [s.sel(), s.did.join()];
    s.fire('pointerdown', 'p'); await s.wait(400); s.fire('contextmenu', 'p'); s.fire('pointerup', 'p'); assert.deepEqual(now(), ['p', '']);   // (Android: it asks for a menu, and makes no click)
    s.fire('pointerdown', 'q'); await s.wait(600); s.fire('contextmenu', 'q'); await s.wait(900); s.fire('pointerup', 'q'); s.fire('click', 'q'); assert.deepEqual(now(), ['pq', '']);
    await s.wait(100); s.tap('r'); s.tap('p'); assert.deepEqual(now(), ['qr', '']);
    s.fire('pointerdown', 'p'); await s.wait(600); s.fire('pointercancel', 'p'); s.tap('r'); assert.deepEqual(now(), ['pq', '']);   // (rested, then scrolled)
    s.fire('pointerdown', 'q', { pointerType: 'mouse', button: 2 }); s.fire('contextmenu', 'q', { pointerType: 'mouse' }); assert.deepEqual(now(), ['pq', 'menu']);
  });
  test(room + ' pulled by its tick a folder goes as by the picture; ⋯ takes none up', async () => {
    const s = await hand(room), on = (cls) => ({ target: { closest: (x) => (x === '.row[data-fid]' ? s.el('a') : x.split(/,\s*/).includes(cls) ? {} : null) } });
    s.down('a', on('.more')); s.move(300, 0); assert.equal(s.held(), false); s.up(); s.down('a', on('.ck')); s.move(300, 0); s.up(); assert.deepEqual(s.kept, ['bacd']);
  });
  test(room + ' the wheel turned under a folder that is held still: it stays under the hand, and is let go where it is seen', async () => {
    const s = await hand(room); s.down('a'); s.move(468, 0); const seen = () => s.el('a').offsetTop - s.c.scrollTop + +s.el('a').style.transform.match(/,(-?[\d.]+)px/)[1], y = seen();
    s.c.scrollTop = 200; s.tick(); assert.equal(seen(), y); assert.equal(s.el('a').style.gridArea, '2 / 4'); s.up(); assert.deepEqual(s.kept, ['bcda']);
  });
  test(room + ' near the head, below the tools, or the foot the shelf scrolls; not at the edge a folder was taken up at till that is left or gone into farther', async () => {
    const s = await hand(room), go = (y) => { s.move(0, y - s.at.clientY); const was = s.c.scrollTop; s.tick(); return Math.sign(s.c.scrollTop - was); }, up = (from) => { s.c.scrollTop = 300; s.down('a', { clientX: 74, clientY: from }); s.move(20, 0); s.tick(); };
    up(400); assert.deepEqual([400, 160, 150, 110, 60, 400, 640, 650, 699].map(go), [0, 0, -1, -1, -1, 0, 0, 1, 1]); s.up();
    up(130); assert.deepEqual([130, 128, 140, 118, 130, 400, 130].map(go), [0, 0, 0, -1, -1, 0, -1]); s.up(); up(680); assert.deepEqual([680, 670, 690].map(go), [0, 0, 1]); s.up();
  });
  test(room + ' a tile drawn anew between the press and the lift is not taken up; the next press takes the new one', async () => {
    for (const pointerType of ['mouse', 'touch']) {
      const s = await hand(room), o = { pointerType }, was = s.cells(); s.down('a', o); s.anew('a'); if (pointerType === 'touch') await new Promise((r) => setTimeout(r, 360));
      s.move(300, 0, o); assert.equal(s.held(), false); s.up(o); assert.deepEqual([s.kept, s.cells()], [[], was]);
      s.down('a', o); if (pointerType === 'touch') await new Promise((r) => setTimeout(r, 360)); s.move(10, 0, o); s.move(290, 0, o); s.up(o); assert.deepEqual(s.kept, ['bacd']);
    }
  });
  test(room + ' how many columns: an empty grid beside it is asked, its own cells stay, and not again till the width changes', async () => {
    const s = await hand(room); assert.equal(s.cells(), '1 / 1 1 / 2 2 / 1 2 / 3'); assert.equal(s.asked.length, 1);
    for (let i = 0; i < 5; i++) s.spread(s.grid, null); assert.equal(s.asked.length, 1);
    s.wide = 2; s.resize(); assert.equal(s.cells(), '1 / 1 1 / 2 2 / 1 2 / 2'); assert.equal(s.asked.length, 2);
    assert.deepEqual(s.asked, [['beside', '- - - -'], ['beside', '1 / 1 1 / 2 2 / 1 2 / 3']]); assert.equal(s.grid.around.length, 0);
    s.wide = 0; s.resize(); s.wide = 6; s.resize(); assert.equal(s.cells(), '1 / 1 1 / 2 2 / 1 2 / 3');   // (not on the page for a while)
  });
  test(room + ' a tile drawn anew stands in its cell at once: the grid is never a row shorter while the list is being drawn', async () => {
    const seen = [], node = (html) => ({ _html: '', dataset: {}, style: {}, html, contains: () => true, classList: marks(), focus() { seen.push(list.map((x) => x.style.gridArea || '-').join(' ')); }, querySelector() { return this; }, replaceWith(n) { list[list.indexOf(this)] = n; }, get nextSibling() { return list[list.indexOf(this) + 1] || null; } });
    const list = []; list.insertBefore = (n, at) => { list.splice(at ? list.indexOf(at) : list.length, 0, n); }; Object.defineProperties(list, { children: { get: () => [...list] }, firstChild: { get: () => list[0] || null } });
    const doc = { activeElement: null, createElement: () => ({}), body: {}, documentElement: { style: { getPropertyValue: () => '' }, dataset: {}, classList: marks() } };
    const { patchList } = await loadPart(new URL(room, import.meta.url), 'app-draw.js', { document: doc }, { expose: ['patchList'], replace: { nodeOf: node, focusKey: () => '.meta' } });
    const draw = (names) => patchList(list, names, (x) => x[0], (x) => x);
    draw(['a', 'b', 'c']); list.forEach((n, i) => { n.style.gridArea = `${i + 1} / 1`; }); draw(['a', 'b new', 'c new']);
    assert.deepEqual(seen, ['1 / 1 2 / 1 3 / 1', '1 / 1 2 / 1 3 / 1']); assert.deepEqual(list.map((n) => n.html), ['a', 'b new', 'c new']);
  });
  test(room + ' the browser keeps no place by a tile, nor by any part of the shelf while one is carried and lands', () => {
    const [css, js] = ['app.css', 'app-shelf.js'].map((f) => readFileSync(new URL(room + f, import.meta.url), 'utf8')), m = css.match(/^\.fgrid > \*, \.content:has\(\.dragging, \.landing\) > :is\(([^)]+)\) \{ overflow-anchor: none; \}$/m);
    const parts = js.match(/c\.innerHTML = '([^']*fgrid[^']*)'/)[1].match(/class="[^"]+"/g).map((x) => '.' + x.slice(7, -1));   // (libFrame's own)
    assert.ok(m); assert.deepEqual(m[1].split(', ').sort(), parts.sort());
  });
}
