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
  const c = { scrollTop: 0, _lib: { grid }, addEventListener: ear('content'), getBoundingClientRect: () => box(0, 100, 940, 600) };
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

// the memos' cards on the same hand: a (80 px high), b (300), c (80), d (80), 10 apart, let go in their places or over an issue
async function deck(room, more = {}) {
  const ears = [], did = [], tall = { a: 80, b: 300, c: 80, d: 80 }, ear = (f) => (type, fn) => ears.push({ f, type, fn }), S = { view: { kind: 'memos' }, readerId: null }; let under = null, frame = null;
  const c = { scrollTop: 0, _lib: null, addEventListener: ear('content'), getBoundingClientRect: () => ({ top: 0, bottom: 700, left: 0, right: 900 }) };
  const box = { classList: marks('mm-sheet'), style: {}, children: [], getBoundingClientRect: () => ({ left: 0, top: 100 - c.scrollTop, bottom: 90 - c.scrollTop + box.children.reduce((y, x) => y + x.offsetHeight + 10, 0) }) }, topOf = (n) => box.children.slice(0, box.children.indexOf(n)).reduce((y, x) => y + x.offsetHeight + 10, 0);
  const shift = (n, list, after) => { box.children = box.children.filter((x) => !list.includes(x)); box.children.splice(box.children.indexOf(n) + after, 0, ...list); };
  for (const id of 'abcd') { const n = { dataset: { id }, style: {}, classList: marks('mm-c'), isConnected: true, parentElement: box, offsetHeight: tall[id], offsetLeft: 0, get offsetTop() { return topOf(n); }, getAnimations: () => [], animate: () => ({}), before: (...l) => shift(n, l, 0), after: (...l) => shift(n, l, 1), getBoundingClientRect: () => ({ left: 0, top: 100 + n.offsetTop - c.scrollTop + +(/,(-?[\d.]+)px/.exec(n.style.transform)?.[1] || 0), bottom: 0 }), closest: () => null }; box.children.push(n); }
  const m = await loadShelf(new URL(room, import.meta.url), ['app-folders.js', 'arrange.js'], { S, lockShown: live(false), el: () => ({}), $: () => ({ classList: marks(), offsetHeight: 60 }), document: { elementFromPoint: () => under }, addEventListener: ear('window'), removeEventListener() {}, navigator: {}, innerHeight: 700, matchMedia: () => ({ matches: false, addEventListener() {} }), requestAnimationFrame: (f) => { frame = f; }, ResizeObserver: class { observe() {} }, render: () => did.push('drawn') });
  m.folderDrag(c); m.cardsIn((n) => ({ b: n, ...more, put: (to) => { did.push(to ? n.dataset.id + ' to ' + to.name : names()); return n; }, back: () => { did.push('back'); return n; } }));
  const names = () => box.children.map((x) => x.dataset.id).join(''), at = {}, fire = (type, o) => { for (const f of ['window', 'content']) for (const x of ears.filter((x) => x.f === f && x.type === type)) x.fn({ type, pointerId: 1, isPrimary: true, button: 0, preventDefault() {}, stopPropagation() {}, ...at, ...o }); };
  return { ...m, did, names, c, S, box, eaten: () => ears.some((x) => x.type === 'click'), end: () => box.getBoundingClientRect().bottom, tick: () => frame?.(), over: (x) => { under = x; }, down: (id, dy = 20, pointerType = 'mouse') => { const n = box.children.find((x) => x.dataset.id === id); Object.assign(at, { pointerType, target: n, clientX: 50, clientY: n.getBoundingClientRect().top + dy }); fire('pointerdown'); }, move: (dy) => { at.clientY += dy; fire('pointermove'); }, up: () => fire('pointerup'), key: () => fire('keydown', { key: 'Escape' }) };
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
  test(room + ' a memo in the hand goes round the others once its edge is over their middle, tall or low, and stands still while the hand does; let go where it was, or given up, nothing is kept', async () => {
    const s = await deck(room); s.down('a'); s.move(100); assert.equal(s.names(), 'abcd'); s.move(70); assert.equal(s.names(), 'bacd');   // (its foot at 250, the middle of the tall one: 240)
    for (let i = 0; i < 6; i++) { s.move(i % 2 ? 1 : -1); assert.equal(s.names(), 'bacd'); } s.move(-40); assert.equal(s.names(), 'abcd'); s.move(400); assert.equal(s.names(), 'bcda'); s.up(); assert.deepEqual(s.did, ['bcda']);
    s.down('c'); s.move(40); s.move(-40); s.up(); assert.equal(s.did[1], 'back'); s.down('a'); s.move(-200); s.key(); assert.equal(s.did[2], 'back'); assert.equal(s.held(), false);
    s.down('b'); s.move(30); s.S.view = { kind: 'home', folder: null }; s.tick(); assert.deepEqual([s.held(), s.did.slice(3)], [false, ['back', 'drawn']]);
  });
  test(room + ' a finger takes a memo up after resting on it half a second, and before that scrolls; let go over an issue the memo goes there; where there is no order nothing makes way', async () => {
    const s = await deck(room, { aims: '.mm-r' }), issue = { name: '가', classList: marks(), closest: (q) => (q === '.mm-r' ? issue : null) }, rest = (ms) => new Promise((r) => setTimeout(r, ms));
    s.down('a', 20, 'touch'); s.move(30); await rest(520); assert.equal(s.held(), false); s.up(); assert.deepEqual(s.did, []);
    s.down('a', 20, 'touch'); await rest(430); assert.equal(s.held(), false); s.move(30); await rest(90); assert.equal(s.held(), false); s.up(); assert.deepEqual([s.did, s.eaten()], [[], false]);   // (rested on while it was read, then the list pulled)
    s.down('a', 20, 'touch'); await rest(520); assert.equal(s.held(), true); s.up(); assert.deepEqual([s.held(), s.did, s.eaten(), s.box.children.some((x) => x.classList.contains('held')), s.box.classList.contains('dragging')], [false, [], false, false, false]);   // (let go unmoved: the press opens it)
    s.down('a', 20, 'touch'); await rest(520); assert.equal(s.held(), true); s.move(170); assert.equal(s.names(), 'bacd'); s.over(issue); s.move(5); assert.ok(issue.classList.contains('into')); s.up(); assert.deepEqual(s.did, ['a to 가']); assert.ok(!issue.classList.contains('into'));
    const still = await deck(room, { still: true, aims: '.mm-r' }); still.down('a'); still.move(400); assert.equal(still.names(), 'abcd'); still.up(); assert.deepEqual(still.did, ['back']);
  });
  test(room + ' the list goes on by itself under a memo at its edge, over the bar of a phone and as far as the end of its own issue; what comes under a hand held still is lit; more cards drawn below meanwhile are no new order', async () => {
    const s = await deck(room, { aims: '.mm-r' }), issue = { name: '나', classList: marks(), closest: (q) => (q === '.mm-r' ? issue : null) };
    s.down('a'); s.move(10); s.move(470); assert.equal(s.end(), 670); for (let i = 0; i < 60; i++) s.tick(); assert.ok(s.end() <= 584 && s.end() > 560, String(s.end())); assert.equal(s.names(), 'bcda');   // (the hand at 600, the bar from 640)
    s.over(issue); s.c.scrollTop += 100; s.tick(); assert.ok(issue.classList.contains('into')); s.over(null); s.c.scrollTop -= 100; s.tick(); assert.ok(!issue.classList.contains('into')); s.key(); assert.deepEqual(s.did, ['back']);
    const t = await deck(room, { still: true }), more = t.box.children[3]; t.box.children.pop(); t.down('a'); t.move(60); t.box.children.push(more); t.up(); assert.deepEqual(t.did, ['back']);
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
