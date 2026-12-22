// 책장 (app.js's part): the folders as they look — tinted glass with the papers seen through it, in the colour the owner gave
// each — as icons or as rows, and dragged to a new place where they stand
import { $, esc, el, S } from './app.js';
import { uiGet, uiSet } from './app-prefs.js';
import { render } from './app-draw.js';
import { folderMenu, orderFolders } from './app-list.js';
import { sheet } from './app-ui.js';

/* ---------- the colours: [front, back, line], kept on every device (ui 'folderColor': { folder id: [when, colour] }) ----------
   A colour is a name below or the owner's own '#rrggbb'. A folder never given one takes the next that its level lacks, written
   down as given at 1: it stays the folder's own through moves and new orders, and any colour chosen by hand is newer. */
const COLORS = { blue: ['파랑', '#6BB8D6', '#4D94B0', '#1D4B5D'], yellow: ['노랑', '#F3CF52', '#D3A934', '#6A5210'], lilac: ['보라', '#A99BD0', '#8273AC', '#40345F'], green: ['초록', '#69C795', '#48A173', '#1B5438'],
  orange: ['주황', '#EB9C58', '#CC7637', '#69340F'], rose: ['분홍', '#DE8D93', '#BC6970', '#5E262C'], gray: ['회색', '#96918E', '#74706D', '#33302E'], glass: ['투명 유리'] };
const TURN = ['blue', 'yellow', 'lilac', 'green', 'orange', 'rose'], OWN = /^#[0-9a-f]{6}$/i, MAX = 500;
const known = (c) => typeof c === 'string' && (Object.hasOwn(COLORS, c) || OWN.test(c));
const newer = (p, q) => (!p || (q && (q[0] > p[0] || (q[0] === p[0] && String(q[1]) > String(p[1])))) ? q : p);
const colorJoin = (a, b) => Object.fromEntries([...new Set([...Object.keys(a || {}), ...Object.keys(b || {})])].map((id) => [id, newer((a || {})[id], (b || {})[id])]).sort((p, q) => q[1][0] - p[1][0] || (p[0] < q[0] ? -1 : 1)).slice(0, MAX));   // (the newest MAX: the server keeps a value no larger than 32 KB)
const colorSave = (said, quiet) => uiSet('folderColor', colorJoin(uiGet('folderColor', {}), said), quiet);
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
  if (bare.length) colorSave(Object.fromEntries(bare.map((d) => [d.id, [1, colorOf(d)]])), true);
}
const mix = (hex, to, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('');
function shades(c) {
  if (!OWN.test(c)) return COLORS[c].slice(1);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return [c, mix(c, 0, .24), r * .3 + g * .59 + b * .11 > 105 ? mix(c, 0, .62) : mix(c, 255, .72)];
}

/* ---------- the drawing ---------- */
const GLYPH = { doc: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4M10 12h5M10 15.5h5', man: 'M12 4a3.75 3.75 0 1 0 0 7.5a3.75 3.75 0 0 0 0-7.5zM4.75 20c.4-3.9 3.3-6 7.25-6s6.85 2.1 7.25 6',
  talk: 'M12 3.5a2.75 2.75 0 0 0-2.75 2.75v5a2.75 2.75 0 0 0 5.5 0v-5A2.75 2.75 0 0 0 12 3.5zM6 11a6 6 0 0 0 12 0M12 17v3.5M8.75 20.5h6.5', law: 'M12 3.5v17M8 20.5h8M5 6.5h14M5 6.5l-2.75 7a2.9 2.9 0 0 0 5.5 0zM19 6.5l-2.75 7a2.9 2.9 0 0 0 5.5 0z' };
const glyphOf = (name) => { const n = String(name).normalize('NFC'); return /교수|선생|박사/.test(n) ? 'man' : /talk|발표|강연|강의|토론/i.test(n) ? 'talk' : /법|범죄|수사|재판|판례|헌/.test(n) ? 'law' : 'doc'; };
const BACK = 'M6 10C6 3.5 8.5 1 15 1H105C111.5 1 114 3.5 114 10V85C114 91 111.5 94 105 94H15C8.5 94 6 91 6 85Z', FRONT = 'M.2 29.5C-.4 22.5 2.3 19.5 9 19.5H56C61 19.5 63.3 20.6 66 24L70.5 30C73 33.3 75 34.5 79.5 34.5H111C117.7 34.5 120.4 37.5 119.8 44.5L116.3 91C115.8 98.5 113 101.5 106 101.5H14C7 101.5 4.2 98.5 3.7 91Z';
const sheets = (n) => `${n > 20 ? '<g transform="rotate(7 98 50)"><rect x="80" y="13.5" width="27" height="72" rx="4" fill="#E4E2DF"/><path d="M87 24h9M87 32h12" stroke="#B5B1AC" stroke-width="2.4"/></g>' : ''}${n > 5 ? '<g transform="rotate(2 80 50)"><rect x="58" y="6" width="33" height="82" rx="4" fill="#EFEDEA"/><path d="M75 16.5h9M75 26.5h9" stroke="#BDB9B4" stroke-width="2.4"/></g>' : ''}${n ? '<g transform="rotate(-9 44 60)"><rect x="19" y="5" width="55" height="84" rx="5" fill="#FBFAF8"/><path d="M26 15h40" stroke="#B9B5B0" stroke-width="3"/><path d="M26 26h17M49 26h17M26 33h17M49 33h17M26 40h40" stroke="#CFCBC6" stroke-width="2.2"/></g>' : ''}`;
function folderArt(name, n, color, u) {   // n: how many are in it (none, one, two or three sheets); u: a name of its own for the page
  const plain = color === 'glass', [a, b, line] = plain ? ['var(--fd-top)', 'var(--fd-back)'] : shades(color), low = plain ? 'var(--fd-low)' : b;
  return `<svg class="fd-art" viewBox="0 0 120 103" aria-hidden="true"><defs><linearGradient id="${u}a" x1="0" y1="0" x2="0" y2="1"><stop style="stop-color:${a}" stop-opacity="${plain ? .5 : .62}"/><stop offset=".55" style="stop-color:${a}" stop-opacity="${plain ? .34 : .5}"/><stop offset="1" style="stop-color:${low}" stop-opacity=".84"/></linearGradient><linearGradient id="${u}e" x1="0" y1="19" x2="0" y2="102" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity=".75"/><stop offset=".3" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity=".07"/></linearGradient><linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".12" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient><filter id="${u}f" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.6"/></filter><clipPath id="${u}c"><path d="${FRONT}"/></clipPath></defs>`
    + `<path d="${BACK}" style="fill:${b}"/><path d="${BACK}" fill="url(#${u}b)"/><g class="fd-pp">${sheets(n)}</g><g clip-path="url(#${u}c)"><path d="M-9 0H129V110H-9Z" style="fill:${b}"/><g class="fd-pp" filter="url(#${u}f)">${sheets(n)}</g><path d="${FRONT}" fill="url(#${u}a)"/><path d="${FRONT}" fill="none" stroke="url(#${u}e)" stroke-width="1.7"/></g>`
    + `${plain ? '' : `<path transform="translate(60 70) scale(1.3) translate(-12 -12)" d="${GLYPH[glyphOf(name)]}" fill="none" stroke="${line}" stroke-opacity=".85" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>`}</svg>`;
}
const folderIcon = (f, n) => folderArt(f.name, n, colorOf(f), 'fd-' + f.id);

/* ---------- as icons or as rows (the same on every device) ---------- */
const asIcons = () => uiGet('folderView', 'icon') !== 'list';
function setFolderView(v) { uiSet('folderView', v === 'list' ? 'list' : 'icon', true); render(); }

/* ---------- 색 바꾸기 ---------- */
function colorSheet(f, n) {
  const box = sheet(`<h2>폴더 색</h2><div class="fc-now"></div><div class="fc-row" role="group" aria-label="폴더 색">${Object.keys(COLORS).map((c) => `<button type="button" data-c="${c}" aria-label="${COLORS[c][0]}" title="${COLORS[c][0]}"><i style="--c:${c === 'glass' ? 'linear-gradient(135deg, var(--fd-top), var(--fd-back) 60%)' : COLORS[c][1]}"></i></button>`).join('')}<label title="직접 고르기"><i class="fc-own"></i><input type="color" aria-label="직접 고르기"></label></div>`);
  box.classList.add('fc-sheet');
  const own = $('input', box);
  const show = (c) => {
    $('.fc-now', box).innerHTML = `${folderArt(f.name, n, c, 'fc-')}<b>${esc(f.name)}</b>`;
    box.querySelectorAll('[data-c]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === c)));
    own.parentElement.classList.toggle('on', OWN.test(c)); own.style.setProperty('--c', c);
    if (OWN.test(c)) $('.fc-own', box).style.setProperty('--c', c);
  };
  const give = (c) => { show(c); colorSave({ [f.id]: [Date.now(), c] }); };
  own.value = shades(colorOf(f))[0]?.startsWith('#') ? shades(colorOf(f))[0] : '#8a8784';
  show(colorOf(f));
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) give(b.dataset.c); });
  own.addEventListener('input', () => show(own.value));   // (while the colour is being looked for only the picture here follows)
  own.addEventListener('change', () => give(own.value));
}

/* ---------- dragged where they stand: a mouse at once, a finger after resting on an icon (let go unmoved: its menu) ----------
   The folder held stays the node it was, the others go round it, so a finger's touch is never lost; the shelf is not drawn
   again meanwhile (held). Esc, or a touch the system takes back, puts all as it was. */
const REST = 350, EDGE = 56;
let d = null, timer = 0;
const held = () => !!(d && d.on);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const kids = (box) => [...box.children].filter((x) => x.dataset.fid);
function lift() {
  if (!d) return;
  const r = d.b.getBoundingClientRect();
  Object.assign(d, { on: true, ox: d.x - r.left, oy: d.y - r.top, was: kids(d.box).map((x) => x.dataset.fid).join() });
  d.b.classList.add('held'); d.box.classList.add('dragging');
  if (d.icons) { d.slot = el('i', 'fd-slot'); d.box.append(d.slot); }
  if (d.touch && navigator.vibrate) navigator.vibrate(12);
  follow(); requestAnimationFrame(edge);
}
function follow() {
  const { b, box, slot } = d, at = box.getBoundingClientRect();
  if (slot) { const p = b.firstElementChild; slot.style.cssText = `left:${b.offsetLeft + p.offsetLeft}px;top:${b.offsetTop + p.offsetTop}px;width:${p.offsetWidth}px;height:${p.offsetHeight}px`; }
  const dx = d.icons ? d.x - d.ox - at.left - b.offsetLeft : 0, dy = d.y - d.oy - at.top - b.offsetTop;
  b.style.transform = `translate(${dx}px,${dy}px)`;
}
function edge() {   // each frame while held: near the top or the foot the shelf scrolls, faster the nearer
  if (!held()) return;
  const r = d.scroll.getBoundingClientRect(), v = d.y < r.top + EDGE ? d.y - r.top - EDGE : d.y > r.bottom - EDGE ? d.y - r.bottom + EDGE : 0;
  if (v && d.moved) { const y = d.scroll.scrollTop; d.scroll.scrollTop += Math.max(-14, Math.min(14, v / 4)); if (y !== d.scroll.scrollTop) { around(); follow(); } }
  requestAnimationFrame(edge);
}
function around() {   // the folder's place is the one whose middle is nearest
  const { b, box } = d, all = kids(box), me = all.indexOf(b), at = box.getBoundingClientRect();
  let to = me, near = Infinity;
  all.forEach((x, i) => { const n = Math.hypot(d.icons ? d.x - at.left - x.offsetLeft - x.offsetWidth / 2 : 0, d.y - at.top - x.offsetTop - x.offsetHeight / 2); if (n < near) { near = n; to = i; } });
  if (to === me) return;
  const pass = to > me ? all.slice(me + 1, to + 1) : all.slice(to, me), old = pass.map((x) => x.getBoundingClientRect());
  if (to > me) b.before(...pass); else b.after(...pass);
  if (!calm()) pass.forEach((x, i) => { const n = x.getBoundingClientRect(); x.animate([{ transform: `translate(${old[i].left - n.left}px,${old[i].top - n.top}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.25,1.05)' }); });
}
function letGo(keep) {
  clearTimeout(timer);
  const x = d; d = null;
  if (!x || !x.on) return;
  const { b, box, slot } = x, from = b.style.transform;
  b.style.transform = ''; b.classList.remove('held'); box.classList.remove('dragging'); if (slot) slot.remove();
  if (!calm() && x.moved) b.animate([{ transform: from, zIndex: 5 }, { transform: 'none', zIndex: 5 }], { duration: 220, easing: 'cubic-bezier(.2,.9,.25,1)' });
  const ids = kids(box).map((n) => n.dataset.fid);
  if (keep && x.moved && ids.join() !== x.was) orderFolders(x.parent, ids);
  else { render(); if (keep && !x.moved && x.touch) folderMenu(b.dataset.fid, x.x, x.y); }
}
function folderDrag(c) {   // c: .content, which scrolls
  c.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.row[data-fid]');
    if (d || !b || e.button || S.view.kind !== 'home' || S.q || S.select || e.target.closest('.more, .ck')) return;
    const box = b.parentElement, icons = box.classList.contains('fgrid'), touch = e.pointerType !== 'mouse';
    if (touch && !icons) return;   // (a row answers a resting finger by being picked: app-shell.js)
    d = { b, box, icons, touch, id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, scroll: c, parent: S.view.folder ?? null };
    if (touch) timer = setTimeout(lift, REST);
  });
  addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    d.x = e.clientX; d.y = e.clientY;
    const far = Math.hypot(d.x - d.sx, d.y - d.sy) > 7;
    if (!d.on) { if (!far) return; if (d.touch || d.box.children.length < 2) { letGo(false); return; } lift(); }
    if (far) d.moved = true;
    if (d.moved) { around(); follow(); }
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => {
    if (!d || e.pointerId !== d.id) return;
    if (d.on) { const eat = (x) => x.stopPropagation(); addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => removeEventListener('click', eat, true), 50); }   // (not a press that opens it)
    letGo(t === 'pointerup');
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && held()) { e.preventDefault(); e.stopPropagation(); letGo(false); } }, true);
  c.addEventListener('contextmenu', (e) => { if (d && d.touch) { e.preventDefault(); e.stopImmediatePropagation(); } });   // (a resting finger's own menu)
}
// (a finger that holds a folder does not scroll the shelf: heard on the icons alone, so the rest scrolls untouched)
const holdStill = (grid) => grid.addEventListener('touchmove', (e) => { if (held()) e.preventDefault(); }, { passive: false });

export { colorJoin, colorOf, keepColors, folderIcon, folderArt, asIcons, setFolderView, colorSheet, held, folderDrag, holdStill };
