// 책장 (app.js's part): the touches of a computer, on the shelf alone — Ctrl or Shift with a click, the keys, a right click where
// nothing stands, and papers carried to a folder with the mouse. A finger or a pen is never answered here, and nothing here acts
// on another screen, under a window or a menu, or while something is being typed
import { $, el, S, lockShown, fileById, folderOrder, folderCells, childFolders } from './app.js';
import { mfOn, markFilter } from './app-prefs.js';
import { render } from './app-draw.js';
import { pick, toolDo, toTrash, renameFolder, orderFolders } from './app-list.js';
import { VIEWS2, pickAll } from './app-shelf.js';
import { renameFile } from './app-paper-info.js';
import { moveTo, lastPointer } from './app-move.js';
import { asIcons, setFolderView, held, eatClick } from './app-folders.js';
import { MI, menu, menuAt, titleText } from './app-ui.js';

const OVER = '.sheet-wrap, .menu-wrap, .reader-host, dialog[open], .app.rail-open';
const onShelf = () => S.view.kind === 'home' && !S.q;
const clear = () => !lockShown && !S.readerId && !!$('.app') && !$(OVER);
const bare = () => onShelf() && clear();   // the shelf, and nothing over it
const still = () => !held() && !carrying(), free = () => bare() && still();
const typing = (n) => !!(n && n.closest && n.closest('input, textarea, select, [contenteditable]'));
const mac = () => /^(Mac|iP)/.test(navigator.platform || '');

// the folders and papers of the list, or of what 책장 검색 found, in the order they are read on the screen (the page's own order: childFolders)
const SHOWN = '.content > :is(.fgrid, .list) > .row:is([data-fid], [data-file]), .content > .find-res .row:is([data-fid], [data-file])';
const rows = () => [...document.querySelectorAll(SHOWN)];
const rowOf = (n) => (n && n.closest ? n.closest(SHOWN) : null);
const idOf = (r) => r.dataset.file || r.dataset.fid;
const itemOf = (r) => (r.dataset.file ? { file: r.dataset.file } : { folder: r.dataset.fid });
const setOf = (r) => S.select[r.dataset.file ? 'files' : 'folders'];

/* ---------- picking: Ctrl+click takes one or lets it go (⌘ on a Mac, whose Ctrl+click is its right click), Shift+click goes as
   far as this one ---------- */
let press = {};   // the press a click comes of: a key let go a moment before the button, or pressed a moment after it, counts too
addEventListener('pointerdown', (e) => { press = e; if (e.pointerType === 'mouse' && rowOf(e.target)) getSelection().removeAllRanges(); }, true);   // (words marked by a sweep over the shelf: the browser would carry them off in place of the row)
function pickClick(e) {   // → true: the click is answered here
  const [ctrl, cmd, shift] = ['ctrlKey', 'metaKey', 'shiftKey'].map((k) => e[k] || press[k]), r = ctrl || cmd || shift ? rowOf(e.target) : null;
  if (!r || !e.detail || press.pointerType !== 'mouse' || e.target.closest('.more') || S.view.kind !== 'home' || !clear() || !still()) return false;   // (found by a search as well)
  if (mac() && ctrl) return true;   // (its menu is there already)
  const at = rows().indexOf(r);
  if (shift) pickTo(r); else if (mac() ? cmd : ctrl) pick(itemOf(r)); else return false;
  const now = rows()[at];   // (drawn anew; the keys go on from it, wherever on it the click was)
  if (now) $('.meta', now).focus({ preventScroll: true });
  return true;
}
// from the last one picked by hand (S.select.trail) to this one. Shift+click again aims the same stretch anew (S.select.run: what
// it had added); what was picked before it stays picked
function pickTo(r) {
  const all = rows(), s = S.select, from = s && s.trail ? all.findIndex((x) => idOf(x) === s.trail.at(-1)) : -1, to = all.indexOf(r);
  if (from < 0) { if (!s || !setOf(r).has(idOf(r))) pick(itemOf(r)); return; }
  if (s.run) for (const x of all) if (s.run.has(idOf(x))) setOf(x).delete(idOf(x));
  const run = all.slice(Math.min(from, to), Math.max(from, to) + 1).filter((x) => !setOf(x).has(idOf(x)));
  run.forEach((x) => setOf(x).add(idOf(x)));
  s.run = new Set(run.map(idOf));
  render();
}

/* ---------- the keys ---------- */
const MOVES = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.isComposing || e.keyCode === 229 || typing(e.target) || !(S.select ? S.view.kind === 'home' && clear() && still() : free())) return;   // (picking: in what a search found as well)
  const one = mac() ? e.metaKey : e.ctrlKey, other = mac() ? e.ctrlKey : e.metaKey;
  if (one && !other && !e.shiftKey && !e.altKey) {   // (code: the same key while the keyboard is on 한글)
    if (/^a$/i.test(e.key) || e.code === 'KeyA') { e.preventDefault(); if (!e.repeat) pickAll(true); }
    return;
  }
  if (one || other || e.shiftKey || e.altKey) return;
  if (MOVES.includes(e.key)) { if (!S.q) walk(e); }
  else if (e.key === 'Delete' || e.key === 'F2') act(e);
});
// Delete: what is picked, or the one the ring is on. F2: the one the ring is on, or the only one picked. A press of the mouse
// leaves the focus on a row as well, but unseen, and is never taken for a choice; the key itself makes the ring show there, so
// what counts is where it was to be seen before the key
let ring = null, binning = null;   // binning: what is on its way to the trash
for (const t of ['focusin', 'focusout', 'keyup', 'pointerup']) document.addEventListener(t, () => { const a = document.activeElement; ring = a && a.matches(':focus-visible') ? rowOf(a) : null; });
function act(e) {
  const r = rowOf(document.activeElement), at = r && r === ring ? itemOf(r) : null;
  const files = S.select ? [...S.select.files] : [], folders = S.select ? [...S.select.folders] : [], n = files.length + folders.length;
  if (!at && !(e.key === 'F2' ? n === 1 : n)) return;
  e.preventDefault();
  if (e.repeat) return;   // (held down: once)
  if (e.key === 'F2') {
    const it = at || (files.length ? { file: files[0] } : { folder: folders[0] });
    if (it.file) renameFile(it.file); else renameFolder(it.folder);
    return;
  }
  if (binning) return;   // (pressed twice in a hurry: the first is still on its way, and the ring may be on one that goes)
  binning = n ? [...files, ...folders] : [idOf(r)];
  (n ? toTrash(files, folders, () => { S.select = null; }) : toTrash(at.file ? [at.file] : [], at.folder ? [at.folder] : []))
    .finally(() => { binning = null; });
}
// (Enter pressed right after it, as one answers a question: what goes is not opened as well)
addEventListener('keydown', (e) => { const r = binning && /^(Enter| )$/.test(e.key) && rowOf(e.target); if (r && binning.includes(idOf(r))) { e.preventDefault(); e.stopPropagation(); } }, true);

/* ----- the arrows, Home and End: from one to the next as they lie on the screen ----- */
// (where each is laid, not where it is seen on its way there)
const laid = () => rows().map((row) => { const box = row.parentElement; return { row, id: idOf(row), x: box.offsetLeft + row.offsetLeft + row.offsetWidth / 2, y: box.offsetTop + row.offsetTop }; });
// ← → the next one in the same line of icons; ↑ ↓ the line above or below, there the one nearest to column x: no line is passed
// over, so none is out of reach. → its place in all, or -1: no one that way
function step(all, at, key, x) {
  const { y } = all[at];
  if (key === 'ArrowLeft' || key === 'ArrowRight') { const to = at + (key === 'ArrowLeft' ? -1 : 1); return all[to] && all[to].y === y ? to : -1; }
  const line = key === 'ArrowDown' ? all.find((b) => b.y > y) : all.filter((b) => b.y < y).at(-1);
  return line ? all.reduce((m, b, i) => (b.y === line.y && (m < 0 || Math.abs(b.x - x) < Math.abs(all[m].x - x)) ? i : m), -1) : -1;
}
let goal = null;   // ↑ and ↓ one after another keep to the column they set out from: [the one they are on, that column]
function walk(e) {
  const on = rowOf(e.target);
  if (!on && e.target.closest('.tree, .uploads')) return;   // (they scroll by these keys. Any other button — 책장, 새 폴더, 설정, which keep the focus or are given it back — has no use for them)
  const all = laid(), at = on ? all.findIndex((b) => b.row === on) : -1; if (!all.length) return;
  const x = at < 0 ? 0 : goal && goal[0] === all[at].id ? goal[1] : all[at].x;
  const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : at < 0 ? begin(all) : step(all, at, e.key, x);
  if (to < 0) return;   // (the shelf scrolls, as it did)
  e.preventDefault();
  goal = at >= 0 && /Up|Down/.test(e.key) ? [all[to].id, x] : null;
  $('.meta', all[to].row).focus({ preventScroll: true });
  const c = $('.content'); if (all[to].y === all[0].y) c.scrollTop = 0;   // (the first line: with what stands over it)
  const v = c.getBoundingClientRect(), b = all[to].row.getBoundingClientRect();
  if (b.bottom > v.bottom - 14) c.scrollTop += b.bottom - v.bottom + 14; else if (b.top < v.top + 14) c.scrollTop += b.top - v.top - 14;
}
// nothing has the focus (a paper was read, a folder gone back from, the one it was on put in the trash): the one that last had it
// on this level, or its nearest neighbour then that is still here, if it is in sight; else the first in sight
const lastAt = new Map(), level = () => `${S.view.folder || ''}|${mfOn() ? markFilter : ''}`;
document.addEventListener('focusin', (e) => { const r = onShelf() ? rowOf(e.target) : null; if (r) lastAt.set(level(), [idOf(r), rows().map(idOf)]); });
function begin(all) {
  const v = $('.content').getBoundingClientRect(), box = (i) => all[i].row.getBoundingClientRect(), [id, then = []] = lastAt.get(level()) || [], k = then.indexOf(id);
  const near = [...then.slice(k), ...then.slice(0, k).reverse()].find((x) => all.some((b) => b.id === x)), i = near ? all.findIndex((b) => b.id === near) : -1;
  if (i >= 0 && box(i).bottom > v.top && box(i).top < v.bottom) return i;
  return Math.max(0, all.findIndex((b, j) => box(j).top >= v.top));
}

/* ---------- a right click where nothing stands: what can be done on this shelf, in the words of its bar ---------- */
async function shelfMenu(e) {
  if (lastPointer !== 'mouse' || e.target.closest('.row, button, a, input, label, summary') || !free()) return;
  e.preventDefault();
  const at = S.view.folder ?? null, own = folderOrder(at).length || folderCells(at), [v, words, art] = VIEWS2.find(([x]) => (x === 'icon') !== asIcons()), look = 'as-' + v;
  MI[look] = `<svg viewBox="0 0 24 24">${art}</svg>`;
  const k = await menu(menuAt(e), [['newfolder', '새 폴더'], ['upload', '파일 올리기'], ['newdoc', '새 문서'], ...(childFolders(at).length && !mfOn() ? [['-'], ...(own ? [['order', '이름순으로 정렬']] : []), [look, words]] : [])], null);
  if (k === 'order') orderFolders(at, []); else if (k === look) setFolderView(v); else if (k) toolDo(k);
}

/* ---------- papers carried with the mouse: the one pressed, or all that are picked if it is one of them, to a folder of the
   shelf, of the tree at the left, or of the path over the list. Let go anywhere else, or Esc: nothing has happened ---------- */
const FAR = 7, EDGE = 56;   // (as a folder's own drag, app-folders.js)
const INTO = '.content .row[data-fid], .tree [data-folder], .hd-path [data-folder], .hd-left [data-folder]';
let p = null;   // the press { id, file, x, y, sx, sy }; carried, also { files, card, lit, to, near, line }; off: given up, the button still down
const carrying = () => !!(p && p.card);
function lift() {
  const files = (S.select && S.select.files.has(p.file) ? [...S.select.files] : [p.file]).filter(fileById);
  if (!files.length) { p = null; return; }
  p.files = files; p.card = el('div', 'carry'); p.card.textContent = files.length > 1 ? `${files.length}개` : titleText(fileById(files[0]));
  document.body.append(p.card); $('.app').classList.add('carrying');
  for (const r of rows()) if (files.includes(r.dataset.file)) r.classList.add('carried');
  p.near = Math.sign(edge($('.content')));   // (taken up near an edge: that one scrolls once it has been left)
  requestAnimationFrame(tick);
}
function follow() {   // the card beside the pointer, and the folder under it lit — one that something of these would really move to
  const { x, y, card, files } = p, n = document.elementFromPoint(x, y), t = n && n.closest(INTO), to = (t && (t.dataset.fid || t.dataset.folder)) || null;
  card.style.transform = `translate(${Math.max(8, Math.min(x + 14, innerWidth - card.offsetWidth - 8))}px, ${Math.max(8, Math.min(y + 14, innerHeight - card.offsetHeight - 8))}px)`;
  const lit = t && files.some((id) => { const f = fileById(id); return f && (f.folder ?? null) !== to; }) ? t : null;
  if (lit !== p.lit) { if (p.lit) p.lit.classList.remove('into'); if (lit) lit.classList.add('into'); p.lit = lit; }
  p.to = to; p.line = !!n?.closest('.hd-line');
}
// how far the pointer is into the strip at the foot of a box (+) or at its head (-), there on either side of the edge
const edge = (box) => { const r = box.getBoundingClientRect(); return p.x < r.left || p.x > r.right ? 0 : p.y > r.bottom - EDGE ? p.y - r.bottom + EDGE : Math.abs(p.y - r.top) < EDGE ? p.y - r.top - EDGE : 0; };
function tick() {   // each frame while carried: in such a strip of the list or of the tree it scrolls, the nearer the edge the faster
  if (!carrying()) return;
  if (!bare()) { putDown(); return; }   // (the shelf has gone from under it: 뒤로, the lock)
  const c = $('.content'), t = $('.tree'), v = p.line ? 0 : edge(c); if (Math.sign(v) !== p.near) p.near = 0;
  for (const [box, d] of [[c, p.near ? 0 : v], [t, edge(t)]]) if (d) box.scrollTop += Math.max(-14, Math.min(14, d / 4));
  follow(); requestAnimationFrame(tick);   // (the wheel may have turned too)
}
function putDown() {
  if (!carrying()) return;
  const { card, lit } = p; p.card = null; p.off = true;
  document.querySelectorAll('.app.carrying, .row.carried').forEach((n) => n.classList.remove('carrying', 'carried'));
  if (lit) lit.classList.remove('into');
  card.classList.add('gone'); setTimeout(() => card.remove(), 140);
}
function paperDrag(c) {   // c: .content
  c.addEventListener('pointerdown', (e) => {
    const r = rowOf(e.target);
    if (e.pointerType !== 'mouse' || e.button || !r || !r.dataset.file || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest('.more, .sub-chk') || !free()) return;   // (the tick on the cover: pressed it picks, pulled it goes with the paper)
    p = { id: e.pointerId, file: r.dataset.file, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY };
  });
}
addEventListener('pointerdown', (e) => { if (p) { putDown(); if (e.pointerId === p.id) p = null; } }, true);
addEventListener('pointermove', (e) => {
  if (!p || p.off || e.pointerId !== p.id) return;
  if (!(e.buttons & 1)) { putDown(); p = null; return; }   // (let go where this page could not hear it)
  p.x = e.clientX; p.y = e.clientY;
  if (!p.card && Math.hypot(p.x - p.sx, p.y - p.sy) > FAR) lift();
  if (carrying()) follow();
});
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => {
  if (!p || e.pointerId !== p.id) return;
  if (carrying()) follow();
  const { files, to } = p, go = t === 'pointerup' && carrying() && p.lit;
  putDown(); if (p.off) eatClick();   // (not a press that opens it)
  p = null; if (go) moveTo(files, [], to);
}, true);
addEventListener('keydown', (e) => { if (carrying()) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); putDown(); } } }, true);
addEventListener('contextmenu', (e) => { if (carrying()) { e.preventDefault(); e.stopPropagation(); } }, true);   // (the other button in mid-carry)
addEventListener('blur', putDown);

export { INTO, bare as shelfBare, pickClick, shelfMenu, paperDrag };
