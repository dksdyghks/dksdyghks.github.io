// 책장 (app.js's part): the folders as they look — tinted glass with the papers seen through it, in the colour the owner gave
// each — as icons or as rows, and dragged to a new place where they stand
import { $, esc, el, S, lockShown, folderCells } from './app.js';
import { uiGet, uiSet } from './app-prefs.js';
import { render } from './app-draw.js';
import { folderMenu, orderFolders, reorder } from './app-list.js';
import { slide, moveTo } from './app-move.js';
import { arranged, seen, same, record, hold, aim, put } from './arrange.js';
import { sheet } from './app-ui.js';

/* ---------- the colours: [front, back, line], kept on every device (ui 'folderColor': { folder id: [when, colour] }) ----------
   A colour is a name below, or an '#rrggbb' from the time when any could be mixed: it stays, and stands among those in use. A folder never given one takes the next that its level lacks, written
   down as given at 1: it stays the folder's own through moves and new orders, and any colour chosen by hand is newer.
   The picture on it is kept the same way (ui 'folderGlyph'): one of GLYPH, or none unless one was chosen by hand. */
const COLORS = { blue: ['파랑', '#83BAD6', '#5E94B0', '#183442'], yellow: ['노랑', '#EED687', '#E0C67C', '#544623'], lilac: ['보라', '#A99CCC', '#8477A6', '#2B243B'], green: ['초록', '#8CBFA0', '#669A7C', '#1D3728'],
  orange: ['주황', '#DEA878', '#B78252', '#462C13'], rose: ['분홍', '#DDA2A7', '#B67D82', '#462A2C'], red: ['빨강', '#BB6D67', '#954A45', '#421C19'], teal: ['청록', '#63ACB3', '#3F878F', '#092D31'], navy: ['남색', '#5B71A1', '#3A4E7D', '#1D2841'], brown: ['갈색', '#9F7F64', '#7B5C42', '#352518'], gray: ['회색', '#9A9FA6', '#767A82', '#27292D'], glass: ['투명 유리'] };
const TURN = ['blue', 'yellow', 'lilac', 'green', 'orange', 'rose'], OWN = /^#[0-9a-f]{6}$/i, MAX = 500;
const known = (c) => typeof c === 'string' && (Object.hasOwn(COLORS, c) || OWN.test(c));
const newer = (p, q) => (!p || (q && (q[0] > p[0] || (q[0] === p[0] && String(q[1]) > String(p[1])))) ? q : p);
const colorJoin = (a, b) => Object.fromEntries([...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].map((id) => [id, newer((a || {})[id], (b || {})[id])]).sort((p, q) => q[1][0] - p[1][0] || (p[0] < q[0] ? -1 : 1)).slice(0, MAX));   // (the newest MAX: the server keeps a value no larger than 32 KB)
const lookSave = (k, said, quiet) => uiSet(k, colorJoin(uiGet(k, {}), said), quiet);
let drawn = {}, drawnOf = [];
function colorOf(f) {
  const v = uiGet('folderColor', null), w = v && v[f.id];
  if (w && known(w[1])) return w[1];
  if (drawnOf[0] !== S.index || drawnOf[1] !== v) {   // every folder without a colour, level by level, the oldest first
    drawn = {}; drawnOf = [S.index, v];
    const used = {};
    const add = (d, c) => { const u = used[d.parent || 'top'] ||= {}; u[c] = (u[c] || 0) + 1; };
    const all = S.index.folders.slice().sort((a, b) => (a.created || 0) - (b.created || 0) || (a.id < b.id ? -1 : 1));
    const bare = all.filter((d) => { const c = v && v[d.id] && v[d.id][1]; if (known(c)) add(d, c); return !known(c); });
    for (const d of bare) { const u = used[d.parent || 'top'] || {}; add(d, (drawn[d.id] = TURN.reduce((a, c) => ((u[c] || 0) < (u[a] || 0) ? c : a)))); }
  }
  return drawn[f.id] || TURN[0];
}
function keepColors() {   // (the colours taken in turn, written down once the shelf is the server's own)
  if (S.indexSrc !== 'server' || !S.index.folders.length) return;
  const v = uiGet('folderColor', {}), bare = S.index.folders.filter((d) => !(v[d.id] && known(v[d.id][1])));
  if (bare.length) lookSave('folderColor', Object.fromEntries(bare.map((d) => [d.id, [1, colorOf(d)]])), true);
}
const mix = (hex, to, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');
function shades(c) {
  if (!OWN.test(c)) return COLORS[c].slice(1);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  c = mix(c, 150, Math.max(.18, 1 - 95 / (Math.max(r, g, b) - Math.min(r, g, b))));   // (no more colour in it than in the liveliest named one; its hue stays)
  return [c, mix(c, 0, .24), r * .3 + g * .59 + b * .11 > 105 ? mix(c, 0, .62) : mix(c, 255, .72)];
}

/* ---------- the drawing ---------- */
// (24 by 24, one thin line)
const GLYPH = {
  man: ['사람', 'M12 4a3.75 3.75 0 1 0 0 7.5a3.75 3.75 0 0 0 0-7.5zM4.75 20c.4-3.9 3.3-6 7.25-6s6.85 2.1 7.25 6'],
  men: ['모임', 'M9 5a3.25 3.25 0 1 0 0 6.5a3.25 3.25 0 0 0 0-6.5zM2.75 19.5c.35-3.4 2.85-5.25 6.25-5.25s5.9 1.85 6.25 5.25M15.75 5.1a3.25 3.25 0 0 1 0 6.3M17.75 14.75c2 .7 3.25 2.35 3.5 4.75'],
  talk: ['발표', 'M12 3.5a2.75 2.75 0 0 0-2.75 2.75v5a2.75 2.75 0 0 0 5.5 0v-5A2.75 2.75 0 0 0 12 3.5zM6 11a6 6 0 0 0 12 0M12 17v3.5M8.75 20.5h6.5'],
  cap: ['강의', 'M12 5l9.5 4.5L12 14L2.5 9.5zM6.5 11.5v5c1.4 1.4 3.3 2 5.5 2s4.1-.6 5.5-2v-5M21.5 9.5v6'],
  pen: ['원고', 'M4 20l1-4.5L15.75 4.75a1.77 1.77 0 0 1 2.5 0l1 1a1.77 1.77 0 0 1 0 2.5L8.5 19zM13.75 6.75l3.5 3.5'],
  vote: ['선거', 'M4.5 13h15a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V14a1 1 0 0 1 1-1zM7.5 13V4.5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1V13M10 8l1.5 1.5L14.25 6.5'],
  globe: ['외국', 'M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c-2.4 2.3-3.6 5.1-3.6 8.5s1.2 6.2 3.6 8.5c2.4-2.3 3.6-5.1 3.6-8.5S14.4 5.8 12 3.5z'],
  hall: ['기관', 'M12 4l8.5 5h-17zM6.5 12v5M12 12v5M17.5 12v5M3.5 20h17'],
  gavel: ['형사', 'M12.75 3.75l7.5 7.5M7.25 9.25l7.5 7.5M13.75 4.75l-5.5 5.5M19.25 10.25l-5.5 5.5M11 13l-7 7M14 20.5h7'],
  shield: ['기본권', 'M12 3.5l7.5 2.75v5.5c0 4.2-2.9 7.2-7.5 8.75c-4.6-1.55-7.5-4.55-7.5-8.75v-5.5z'],
  say: ['표현', 'M5 4.5h14a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1h-7l-4 4v-4H5a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1zM8 8.75h8M8 12h5'],
  chip: ['정보', 'M8 7h8a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5'],
  law: ['재판', 'M12 3.5v17M8 20.5h8M5 6.5h14M5 6.5l-2.75 7a2.9 2.9 0 0 0 5.5 0zM19 6.5l-2.75 7a2.9 2.9 0 0 0 5.5 0z'],
  book: ['법', 'M12 6.75C10 5.25 7 4.6 3.5 4.75v13.5c3.5-.15 6.5.5 8.5 2c2-1.5 5-2.15 8.5-2V4.75C17 4.6 14 5.25 12 6.75zM12 6.75v13.5'],
  box: ['자료', 'M4.5 4.5h15a1 1 0 0 1 1 1V8a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1zM5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 12.5h4'],
  doc: ['문서', 'M7.5 3.5H14l4 4v12a1 1 0 0 1-1 1H7.5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM14 3.5v4h4M9.5 12h5.5M9.5 15.5h5.5'] };
function glyphOf(f) {
  const w = uiGet('folderGlyph', {})[f.id], g = w && w[1];
  return Object.hasOwn(GLYPH, g || '') ? g : 'none';
}
const line = (g, w = 1.25) => `d="${GLYPH[g][1]}" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const BACK = 'M6 10C6 3.5 8.5 1 15 1H105C111.5 1 114 3.5 114 10V85C114 91 111.5 94 105 94H15C8.5 94 6 91 6 85Z', FRONT = 'M.2 29.5C-.4 22.5 2.3 19.5 9 19.5H56C61 19.5 63.3 20.6 66 24L70.5 30C73 33.3 75 34.5 79.5 34.5H111C117.7 34.5 120.4 37.5 119.8 44.5L116.3 91C115.8 98.5 113 101.5 106 101.5H14C7 101.5 4.2 98.5 3.7 91Z';
const sheets = (n) => `${n > 20 ? '<g transform="rotate(7 98 50)"><rect x="80" y="13.5" width="27" height="72" rx="4" fill="#E1E3E7"/><path d="M87 24h9M87 32h12" stroke="#AEB2BA" stroke-width="2.4"/></g>' : ''}${n > 5 ? '<g transform="rotate(2 80 50)"><rect x="58" y="6" width="33" height="82" rx="4" fill="#EDEEF1"/><path d="M75 16.5h9M75 26.5h9" stroke="#B6BAC2" stroke-width="2.4"/></g>' : ''}${n ? '<g transform="rotate(-9 44 60)"><rect x="19" y="5" width="55" height="84" rx="5" fill="#FEFEFF"/><path d="M26 15h40" stroke="#B2B6BE" stroke-width="3"/><path d="M26 26h17M49 26h17M26 33h17M49 33h17M26 40h40" stroke="#CBCED4" stroke-width="2.2"/></g>' : ''}`;
function folderArt(n, color, u, g = 'none') {   // n: how many are in it (none, one, two or three sheets); u: a name of its own for the page
  const plain = color === 'glass', [a, b, ink] = plain ? ['var(--fd-top)', 'var(--fd-back)', '#FFFFFF'] : shades(color), low = plain ? 'var(--fd-low)' : b;
  return `<svg class="fd-art" viewBox="0 0 120 103" aria-hidden="true"><defs><linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:${a}" stop-opacity="${plain ? .5 : .62}"/><stop offset=".55" style="stop-color:${a}" stop-opacity="${plain ? .34 : .5}"/><stop offset="1" style="stop-color:${low}" stop-opacity=".84"/></linearGradient><linearGradient id="${u}e" x1="0" y1="19" x2="0" y2="102" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity=".75"/><stop offset=".3" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity=".07"/></linearGradient><linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".12" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient><filter id="${u}f" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.6"/></filter><clipPath id="${u}c"><path d="${FRONT}"/></clipPath></defs>`
    + `<path d="${BACK}" style="fill:${b}"/><path d="${BACK}" fill="url(#${u}b)"/><g class="fd-pp">${sheets(n)}</g><g clip-path="url(#${u}c)"><path d="M-9 0H129V110H-9Z" style="fill:${b}"/><g class="fd-pp" filter="url(#${u}f)">${sheets(n)}</g><path d="${FRONT}" fill="url(#${u}a)"/><path d="${FRONT}" fill="none" stroke="url(#${u}e)" stroke-width="1.7"/></g>`
    + `${g === 'none' ? '' : `<g class="fd-g" transform="translate(60 70) scale(1.3) translate(-12 -12)">${plain ? `<path stroke="#000000" stroke-opacity=".3" ${line(g, 3.5)}/>` : ''}<path stroke="${ink}" stroke-opacity="${plain ? 1 : .85}" ${line(g)}/></g>`}</svg>`;
}
const folderIcon = (f, n) => folderArt(n, colorOf(f), 'fd-' + f.id, glyphOf(f));
const dotColor = (f) => { const c = colorOf(f); return c === 'glass' ? 'var(--fd-top)' : shades(c)[0]; };   // (a folder's own colour, as the rail's small dot shows it)

/* ---------- as icons or as rows (the same on every device) ---------- */
const asIcons = () => uiGet('folderView', 'icon') !== 'list';
function setFolderView(v) { uiSet('folderView', v === 'list' ? 'list' : 'icon', true); render(); }

/* ---------- 색·그림 바꾸기 ---------- */
function palette() {   // the colours to choose from, each once: those the folders wear, the most worn first, then the others
  const many = {};
  for (const d of S.index.folders) { const c = colorOf(d); many[c] = (many[c] || 0) + 1; }
  return [Object.keys(many).sort((a, b) => many[b] - many[a]), Object.keys(COLORS).filter((c) => !many[c])];
}
function colorSheet(f, n) {
  const [used, rest] = palette();
  const dot = (c) => { const t = COLORS[c]?.[0] || '직접 고른 색'; return `<button type="button" data-c="${c}" aria-label="${t}" title="${t}"><i style="--c:${c === 'glass' ? 'linear-gradient(135deg, var(--fd-top), var(--fd-back) 60%)' : shades(c)[0]}"></i></button>`; };
  const group = (t, list) => (list.length ? `<h3>${t}</h3><div class="fc-row" role="group" aria-label="${t}">${list.map(dot).join('')}</div>` : '');
  const box = sheet(`<h2>폴더 색·그림</h2><div class="fc-now"></div>${group('쓰고 있는 색', used)}${group('다른 색', rest)}<h3>그림</h3><div class="fc-row fc-pic" role="group" aria-label="그림"><button type="button" data-g="none">없음</button>${Object.keys(GLYPH).map((g) => `<button type="button" data-g="${g}" aria-label="${GLYPH[g][0]}" title="${GLYPH[g][0]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" ${line(g)}/></svg></button>`).join('')}</div>`);
  box.classList.add('fc-sheet');
  let color = colorOf(f), glyph = glyphOf(f);
  const show = (c, g = glyph) => {
    color = c; glyph = g;
    $('.fc-now', box).innerHTML = `${folderArt(n, c, 'fc-', g)}<b>${esc(f.name)}</b>`;
    box.querySelectorAll('[data-c]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === c)));
    box.querySelectorAll('[data-g]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.g === g)));
  };
  show(color);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c], [data-g]');
    if (b?.dataset.c) { show(b.dataset.c); lookSave('folderColor', { [f.id]: [Date.now(), color] }); }
    else if (b) { show(color, b.dataset.g); lookSave('folderGlyph', { [f.id]: [Date.now(), glyph] }); }
  });
}

/* ---------- where they stand: a level laid out freely (arrange.js) has each icon in a cell of its own; any other flows, as many to a
   row as the screen has room for. The CSS says how many: an empty grid beside it is asked (its own cells add to its columns, and
   set aside for as long as the asking takes they leave it shorter: the shelf scrolls up), and again only when the width changes */
let cols = 0;
function columns(grid) {
  const q = el('div', 'fgrid'); q.style.cssText = 'height:0;padding:0'; grid.before(q); cols = across(q); q.remove();
  return cols;
}
const across = (grid) => { const t = getComputedStyle(grid).gridTemplateColumns; return /px/.test(t) && !t.includes('(') ? t.split(' ').length : 0; };   // (0: not on the page now — the reader over it)
const nameIn = (x) => x.dataset.fid || x.dataset.id, kids = (box) => [...box.children].filter(nameIn);
const idsOf = (box) => kids(box).map(nameIn);
const lay = (grid, rows) => { const at = new Map(rows.flatMap((row, r) => row.map(([id, c]) => [id, `${r + 1} / ${c + 1}`]))); for (const x of kids(grid)) x.style.gridArea = at.get(x.dataset.fid) || ''; };
// with the drawing itself, so no other arrangement is ever seen. The cells it was drawn by stay with the grid: another device's
// may be here already while the drawing waits for a press to end, and a drag goes by what is on the screen
const spread = (grid, level) => { grid._cells = folderCells(level); place(grid); };
function place(grid) {
  const cells = grid._cells, C = grid._C = cells ? cols || columns(grid) : 0;
  lay(grid, C ? seen(arranged(idsOf(grid), cells, C), C) : []);
}

/* ---------- dragged where they stand: a mouse at once, a finger after resting on an icon (let go unmoved: its menu) ----------
   The folder held stays the node it was, the others go round it, so a finger's touch is never lost; the shelf is not drawn
   again meanwhile (held). Icons only change cells: the one held is put in the cell it would land in, a hollow there, and drawn
   under the pointer; for a new line between two rows a mark is drawn and nobody moves. Rows go round each other in the list. Esc,
   a second finger, the window left, or a touch the system takes back puts all as it was.
   The memos' cards go by the same hand, as rows: what carries them is told by their screen (cardsIn, app-memo-view.js) — { b: the card, aims:
   what it may be let go over, still: no places here, put(over): kept as it lies, back(): as it was; both → the card drawn anew } */
const REST = 350, EDGE = 56;
let cardOn = null; const cardsIn = (f) => { cardOn = f; };
let d = null, timer = 0, spent = null;   // spent: the pointer whose drag was given up, still down
const held = () => !!(d && d.on);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// the shelf has gone from under the hand (뒤로, the lock, signed out), or the press was on a tile that has just been drawn anew: given up
const gone = (x) => !x.b.isConnected || lockShown || !!S.readerId || (x.put ? S.view.kind !== 'memos' : S.view.kind !== 'home' || (S.view.folder ?? null) !== x.parent);
function lift() {
  if (!d || gone(d)) { d = null; return; }
  const r = d.b.getBoundingClientRect(), [x, y] = d.touch ? [d.x, d.y] : [d.sx, d.sy];   // (a mouse holds it where it was pressed, however far its first move went)
  d.b.getAnimations().forEach((a) => a.cancel());   // (taken while it was still on its way)
  Object.assign(d, { on: true, into: null, ox: x - r.left, oy: y - r.top, at: d.scroll.scrollTop, near: strip(), was: idsOf(d.box).join() });
  if (d.icons) { d.cells = d.box._cells; chart(d.box._C || across(d.box) || 1); d.slot = el('i', 'fd-slot'); d.mark = el('i', 'fd-line'); d.mark.append(el('i')); d.mark.hidden = true; d.box.append(d.slot, d.mark); }
  d.b.classList.add('held'); d.box.classList.add('dragging');
  if (d.touch && navigator.vibrate) navigator.vibrate(12);
  if (d.icons) around(atOnce);
  follow(); requestAnimationFrame(edge);
}
// the grid measured, and the arrangement without the folder held: at the lift as it is on the screen, before anything is written
// (sixty tiles laid out anew are felt in the hand), and again when the width changes under it
function chart(C) {
  const { b, box } = d, id = b.dataset.fid, was = arranged(d.was.split(','), d.cells, C), rows = seen(was, C), first = !d.C;
  const r = rows.findIndex((x) => x.some(([i]) => i === id)), c = rows[r].find(([i]) => i === id)[1];
  const css = getComputedStyle(box);
  // (the rows as tall as they are, and as many, from here on: one once opened stays, so nothing below comes back up under the hand)
  const set = () => { lay(box, rows); box.style.gridTemplateRows = C === d.C ? `repeat(${d.n}, ${d.h}px)` : ''; };
  if (!first) set();
  if (C !== d.C) { Object.assign(d, { C, h: parseFloat(css.gridTemplateRows) || b.offsetHeight, n: rows.length }); if (!first) set(); }
  const w = b.offsetWidth, pw = parseFloat(css.gridTemplateColumns) + parseFloat(css.columnGap), ph = d.h + parseFloat(css.rowGap);
  Object.assign(d, { base: hold(was, id, C), home: [r, c], w, pw, ph, x0: b.offsetLeft - c * pw, y0: b.offsetTop - r * ph, key: '' });
  if (first) set();
}
function follow() {
  const { b, box, slot } = d, at = box.getBoundingClientRect();
  if (slot) { const p = b.firstElementChild; slot.style.cssText = `left:${b.offsetLeft + p.offsetLeft}px;top:${b.offsetTop + p.offsetTop}px;width:${p.offsetWidth}px;height:${p.offsetHeight}px`; }
  const dx = d.icons ? d.x - d.ox - at.left - b.offsetLeft : 0, dy = d.y - d.oy - at.top - b.offsetTop;
  b.style.transform = `translate(${dx}px,${dy}px)`;
}
// a part of the path over the list, or 책장 in the head, under the hand: the folder goes there when it is let go
function aimUp() {
  const n = document.elementFromPoint(d.x, d.y)?.closest(d.aims || '.hd-path [data-folder], .hd-left [data-folder]'), to = n && (d.put || (n.dataset.folder || null) !== d.parent) ? n : null;
  if (to !== d.into) light(to);
}
function light(to) { d.into?.classList.remove('into'); to?.classList.add('into'); $('.app').classList.toggle('filing', !!to); d.into = to; }
// how far the hand is into the strip at the list's head (-) or foot (+, over the phone's bar): none once the end of a card's own issue is in sight
const strip = () => {
  if (d.into) return 0;
  const r = d.scroll.getBoundingClientRect(), up = r.top + EDGE, down = r.bottom - ($('.tabbar')?.offsetHeight || 0) - EDGE, own = d.put && d.box.getBoundingClientRect();
  return d.y < up ? (own?.top >= up ? 0 : d.y - up) : d.y > down ? (own?.bottom <= down ? 0 : d.y - down) : 0;
};
function edge() {   // each frame while held: in such a strip the shelf scrolls, faster the nearer. However it has scrolled (the wheel), the folder stays under the hand
  if (!held()) return;
  if (gone(d)) { letGo(false); return; }
  const c = d.scroll, v = strip(); if (v * d.near <= 0 || Math.abs(v) > Math.abs(d.near) + 7) d.near = 0;   // (taken up in one: that one scrolls once it has been left, or gone into farther)
  if (v && !d.near && d.moved) c.scrollTop += Math.max(-14, Math.min(14, v / 4));
  if (d.moved && c.scrollTop !== d.at) { d.at = c.scrollTop; aimUp(); if (!d.into) around(); follow(); }
  requestAnimationFrame(edge);
}
const atOnce = (_, draw) => draw();
function glide(nodes, draw) {   // what is drawn anew goes from where it is seen now (perhaps still on its way) to its place
  if (calm()) { draw(); return; }
  const old = nodes.map((x) => x.getBoundingClientRect()), inView = (r) => r.bottom > 0 && r.top < innerHeight;
  nodes.forEach((x) => x.getAnimations().forEach((a) => a.cancel()));
  draw();
  nodes.forEach((x, i) => {
    const n = x.getBoundingClientRect(), dx = old[i].left - n.left, dy = old[i].top - n.top;
    if (Math.hypot(dx, dy) > .5 && (inView(old[i]) || inView(n))) x.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.25,1.05)' });
  });
}
const others = () => [...kids(d.box).filter((x) => x !== d.b), d.box.nextElementSibling];
function around(go = glide) {
  const { b, box } = d, at = box.getBoundingClientRect();
  if (!d.icons) {   // a row goes past another once its edge is over that one's middle, however tall either is
    if (d.still) return;
    const all = kids(box), me = all.indexOf(b), top = d.y - d.oy - at.top, foot = top + b.offsetHeight, mid = (x) => x.offsetTop + x.offsetHeight / 2; let to = me;
    while (to + 1 < all.length && foot > mid(all[to + 1])) to++;
    if (to === me) while (to && top < mid(all[to - 1])) to--;
    if (to > me) glide(all.slice(me + 1, to + 1), () => b.before(...all.slice(me + 1, to + 1))); else if (to < me) glide(all.slice(to, me), () => b.after(...all.slice(to, me)));
    return;
  }
  // an icon's, the cell under the middle of its tile, on the rows as they are without it
  const { base, home, w, h, pw, ph, x0, y0, slot, mark } = d, x = d.x - d.ox + w / 2 - at.left - x0, y = d.y - d.oy + h / 2 - at.top - y0;
  const to = aim(base, (x + (pw - w) / 2) / pw, (y - h / 2) / ph), key = `${to.gap}:${to.row}:${to.col}`;
  if (key === d.key) return;
  const out = put(base, to), last = base.rows.length, line = to.gap < last, rows = line ? base.rows.map((r) => r.row) : out.rows;   // line: a new one above a row
  Object.assign(d, { key, out, n: Math.max(d.n, rows.length) });
  go(others(), () => {
    box.style.gridTemplateRows = `repeat(${d.n}, ${h}px)`;
    lay(box, rows); if (line) b.style.gridArea = `${home[0] + 1} / ${home[1] + 1}`;
  });
  slot.hidden = line; mark.hidden = !line;
  if (line) mark.style.cssText = `top:${y0 + to.gap * ph - (ph - h) / 2}px;--x:${x0 + to.col * pw}px;--w:${w}px`;
}
function letGo(keep) {
  clearTimeout(timer);
  const x = d, up = x?.into; if (up) light(null);
  d = null;
  if (!x || !x.on) return;
  if (gone(x)) keep = false;
  if (!keep) spent = x.id;
  const { b, box, slot, mark } = x, ids = idsOf(box), out = x.icons && x.out.lines;
  if (x.put) {
    if (gone(x)) { x.back(); render(); return; }   // (the shelf come in its place waited for the hand: held)
    if (!x.moved) { b.style.transform = ''; b.classList.remove('held'); box.classList.remove('dragging'); return; }   // (a press that rested: it opens the card as any other)
    const was = b.getBoundingClientRect(), n = keep && (up || !ids.join().startsWith(x.was)) ? x.put(up) : x.back();   // (more may have been drawn below meanwhile)
    if (n && !calm()) { n.classList.add('landing'); n.animate([{ transform: `translateY(${was.top - n.getBoundingClientRect().top}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,.78,.2,1)' }).onfinish = () => n.classList.remove('landing'); }
    return;
  }
  const down = () => {   // (inside slide: it has seen the tile in the hand, and brings it from there to its place)
    b.style.transform = ''; b.classList.remove('held'); box.classList.remove('dragging'); b.classList.add('landing'); setTimeout(() => b.classList.remove('landing'), 320);
    if (x.icons) { slot.remove(); mark.remove(); box.style.gridTemplateRows = ''; if (box.nextElementSibling) box.nextElementSibling.getAnimations().forEach((a) => a.cancel()); }
    render();
  };
  if (keep && up) { slide(down); moveTo([], [b.dataset.fid], up.dataset.folder || null); }
  else if (keep && x.moved && out && !same(out, x.base.was, x.C)) { const now = record(out); orderFolders(x.parent, now.ids, now.cells, down); }
  else if (keep && x.moved && !out && ids.join() !== x.was) reorder(x.parent, ids, down);
  else { slide(down); if (keep && !x.moved && x.touch) folderMenu(b.dataset.fid, { left: x.x, right: x.x, top: x.y, bottom: x.y }); }
}
function eatClick() {   // the click a browser makes of the press that has just ended
  const eat = (x) => x.stopPropagation(); addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 50);
}
function folderDrag(c) {   // c: .content, which scrolls
  c.addEventListener('pointerdown', (e) => {
    const card = S.view.kind === 'memos' && cardOn?.(e.target), b = card ? card.b : e.target.closest('.row[data-fid]');
    if (d || !b || e.button || !e.isPrimary || !card && (S.view.kind !== 'home' || S.q || S.select || e.target.closest('.more')) || e.ctrlKey || e.metaKey || e.shiftKey) return;   // (Ctrl or Shift: a click that picks, app-desk.js. The tick at the foot of the picture is pressed to pick, and pulled as the picture is)
    const box = b.parentElement, icons = box.classList.contains('fgrid'), touch = e.pointerType !== 'mouse';
    if (touch && !icons && !card) return;   // (a row answers a resting finger by being picked: app-shell.js)
    d = { ...card, b, box, icons, touch, id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, scroll: c, parent: S.view.folder ?? null };
    if (touch) timer = setTimeout(lift, card ? 500 : REST);   // (a card is read with the finger resting on it)
  });
  addEventListener('pointerdown', (e) => { if (d && e.pointerId !== d.id) letGo(false); else if (e.pointerId === spent) spent = null; }, true);
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    d.x = e.clientX; d.y = e.clientY;
    const far = Math.hypot(d.x - d.sx, d.y - d.sy) > 7;
    if (!d.on) { if (!far) return; if (d.touch || (!d.icons && !d.aims && d.box.children.length < 2)) { letGo(false); return; } lift(); if (!d) return; }
    if (far) d.moved = true;
    if (gone(d)) letGo(false); else if (d.moved) { aimUp(); if (!d.into) around(); follow(); }
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => {
    const mine = d && e.pointerId === d.id;
    if ((mine && d.on && (d.moved || !d.put)) || e.pointerId === spent) { spent = null; eatClick(); }   // (not a press that opens it)
    if (mine) { letGo(t === 'pointerup'); spent = null; }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && held()) { e.preventDefault(); e.stopPropagation(); letGo(false); } }, true);
  addEventListener('blur', () => { if (d) letGo(false); });
  c.addEventListener('contextmenu', (e) => { if (d && (d.touch || d.on)) { e.preventDefault(); e.stopImmediatePropagation(); } });   // (a resting finger's own menu; the other button pressed in mid-drag)
  // (the window, the rail, a turned tablet, a scroll bar come or gone: told before the frame is drawn)
  new ResizeObserver(() => {
    const grid = c._lib && c._lib.grid; cols = 0;
    if (held()) { if (gone(d)) letGo(false); else if (d.icons) { glide(others(), () => { chart(columns(d.box) || 1); around(atOnce); }); follow(); } } else if (grid && !grid.hidden && grid._cells && columns(grid) !== grid._C) place(grid);
  }).observe(c);
}
// (a finger that holds a folder does not scroll the shelf: heard on the icons alone, so the rest scrolls untouched)
const holdStill = (grid) => grid.addEventListener('touchmove', (e) => { if (held()) e.preventDefault(); }, { passive: false });

export { colorJoin, colorOf, dotColor, keepColors, folderIcon, folderArt, asIcons, setFolderView, colorSheet, held, spread, eatClick, folderDrag, cardsIn, holdStill };
