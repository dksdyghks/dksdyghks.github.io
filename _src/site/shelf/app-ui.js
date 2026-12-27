// 책장 (app.js's part): going back (the history), small UI parts (toast, sheet, menus) and formats
import * as api from './api.js';
import { shared, gradeSVG, naming, $, unbidi, esc, el, unreached, offline, S, I, VIEWS, isSrc, lockShown, liveFiles, freshOf, folderGone, fileById, textSize } from './app.js';
import { marksNamed, markName } from './app-prefs.js';
import { closeRail } from './app-shell.js';
import { renderBg, narrow, render } from './app-draw.js';
import { stopAsking } from './app-head.js';
import { paintSteps } from './app-steps.js';
import { roomy, beside, canBeside, canPage, steady, letGo, besideIn, lineAt, toLine } from './app-beside.js';
import { paperOrigins } from './app-paper-sheet.js';
import { courtSheet, courtPost, ruleSheet, holdingSheet, caseSheet } from './app-bills.js';
import { doOps } from './app-list.js';
import { lastPointer } from './app-move.js';
import { floatOn } from './app-outline.js';
import { openFile, compareFile, stopOpening, closeReader } from './app-reading.js';
import { locked, infoOf, pubText, suggestLess, askedInfo, fillPaperInfo, hasAuthor } from './app-paper-info.js';
let menuPop = null;   // (a menu whose pages have places in the history, app-move.js: it goes back a page itself)
const onMenuPop = (f) => { menuPop = f; };
const closeMenus = () => document.querySelectorAll('.menu-wrap').forEach((m) => (m._close ? m._close() : m.remove()));   // (whoever waits on it hears 'nothing')
let popThen = null;   // (a step back the app itself took: what it goes on with)
const stepBack = (fn) => { popThen = fn; history.back(); };
const stepping = () => !!popThen;
const leaveScreen = () => { overs.length = 0; history.back(); };   // (이전 페이지: the screen goes, with what lies over it)
// (from a paper, and those it was opened from; what lies over it goes first, or the step back would take that alone: onPop)
const toShelf = () => {
  const rd = S.reader;
  closeSheet(true); while (rd?.shutLast?.());
  history.go(-1 - (history.state?.over || 0));
};
// (Back or Forward pressed on the lock: what is under it stays, and once the lock is open the history goes to its place again)
const stay = () => { const at = shared.lastDepth, n = at - (history.state?.depth ?? at); if (n) { popThen = () => { shared.lastDepth = at; }; history.go(n); } };
addEventListener('unlocked', stay);
// a jump within one text (its outline): a place of the history of its own, so that 이전 comes back to the line left
const spots = new Map();   // key of the place → { box, y }
function spotTo(box, y) {
  const st = history.state;
  if (!S.readerId && st && st.nav && Math.abs(box.scrollTop - y) > 1) {
    if (st.sheet) noteSheet(); else noteScroll();
    spots.set(st.key, { box, y: box.scrollTop });
    history.pushState({ ...history.state, key: rid(11), depth: (st.depth || 0) + 1, spots: (st.spots || 0) + 1, ...(st.sheet ? { chain: (st.chain || 0) + 1 } : {}) }, '', location.href);
    shared.lastDepth = history.state.depth; hereKey = history.state.key;
    spots.set(hereKey, { box, y });
    paintSteps();
  }
  box.scrollTop = y;
}
const spotLeft = (box) => !!history.state?.spots && spots.get(hereKey)?.box === box;
function spotBack(st) {
  const from = spots.get(hereKey), to = st && spots.get(st.key);
  if (popThen || menuPop || sheetBack || S.readerId || !from || !to || from.box !== to.box || !to.box.isConnected || !sameNav(st.nav, navNow())) return false;
  from.y = to.box.scrollTop; hereKey = st.key; shared.lastDepth = st.depth || 0;
  closeMenus(); to.box.scrollTop = to.y; paintSteps();
  return true;
}
// a place that cannot be made again — a sheet of its moment (a menu's question, settings …), a paper or a folder in the trash or
// deleted since: passed over, never an empty stop. (The first place is not: beyond it is no app)
const isPassed = (st) => (st.r ? !liveFiles().some((f) => f.id === st.r) && !freshOf(st.r)
  : st.sheet ? !st.rec || (st.rec.kind === 'paper' && !paperOrigins.has(st.rec.key))
  : st.depth > 0 && S.indexKnown && !!st.nav?.folder && folderGone(st.nav.folder));
function onPop(e) {
  if (lockShown && !popThen && !sheetBack) return;
  const asked = $('.ask');
  if (asked && !popThen && !menuPop && !sheetBack) { asked.close(); stay(); return; }   // (back on a question is its 취소: what is under it stays)
  // (and on a window of the browser's own kind — 메모에 담기, a memo being written — its 취소, which asks before words are lost: an
  // iPhone has no CloseWatcher, and the screens under it went back instead. A sheet opened in it goes first, as below)
  const box = !popThen && !menuPop && !sheetBack && [...document.querySelectorAll('dialog[open]')].at(-1);
  if (box && !box.querySelector('.sheet-wrap')) { if (box.dispatchEvent(new Event('cancel', { cancelable: true }))) box.close(); stay(); return; }
  // (no CloseWatcher: what backCloses was told of goes first, the last of what was opened at this place)
  const at = shared.lastDepth, top = !popThen && !menuPop && !sheetBack && (history.state?.depth || 0) < at && !(S.readerId && document.querySelector('.reader-host.rh-next')) && overs.findLast((o) => o.at === at);
  if (top) { overs.splice(overs.indexOf(top), 1); top.fn(); stay(); return; }
  const over = S.readerId && !popThen && [...document.querySelectorAll('.sheet-wrap')].find((w) => w._free);
  if (over) { over._back(); stay(); return; }   // (… and before it a sheet over the paper)
  // (back takes what lies over the pages away first: an iPhone has no CloseWatcher. A paper on its way is given up before it)
  const rd = S.readerId && !popThen && !document.querySelector('.reader-host.rh-next') && S.reader;
  if (rd?.shutLast?.()) { stay(); return; }
  if (spotBack(e && e.state)) return;
  const st = stepTo(e && e.state);
  if (popThen) { const fn = popThen; popThen = null; shared.lastDepth = (history.state && history.state.depth) || 0; fn(); return; }
  if (menuPop) { shared.lastDepth = (history.state && history.state.depth) || 0; paintSteps(); menuPop(); return; }
  if (sheetBack) { sheetBack = false; shared.lastDepth = (history.state && history.state.depth) || 0; paintSteps(); return; }   // (a sheet closed by its ✕, Esc or a button took its own place in the history away)
  const back = ((st && st.depth) || 0) < shared.lastDepth;
  shared.lastDepth = (st && st.depth) || 0;
  if (S.readerId && !/#r=/.test(location.hash)) {
    // (the screen under the paper is the one the history goes back to — after 다듬기로 보내기 it was not the one left)
    if (st && st.nav && !sameNav(st.nav, navNow())) { closeReader(true); stopAsking(); applyNav(st); } else closeReader();
    if (st && st.sheet && st.rec) reopenSheet(st.rec);
    return;
  }
  // a paper opened from the one read (a work its footnote cites): back at the first; one still on its way is given up; a place
  // whose paper is on screen already, or closed since, is passed over
  if (S.readerId && st && st.r) {
    if (st.r === S.readerId && stopOpening()) return;
    if (st.r !== S.readerId && S.tabs.some((t) => t.id === st.r)) openFile(st.r, { tab: true, replace: true, find: st.find }).then((rd) => { const p = st.pair && S.lastPair; if (p?.a?.id === st.r && rd && S.reader === rd) compareFile(p.b.id, p.b.page, p.b, p.a); }); else if (back) history.back();
    return;
  }
  // a paper's place reached by going back (from 다듬기, where its passage was sent): the paper again, at the page it was left
  if (!S.readerId && st && st.r && !st.nav) {
    document.querySelectorAll('.sheet-wrap').forEach((w) => w.remove());
    if (isPassed(st)) { sheetBack = !back; history.back(); } else openFile(st.r, { tab: true, replace: true });
    return;
  }
  if (S.readerId || !st || !st.nav) return;
  // a sheet open now closes (as its ✕ does: whoever waits on it hears 'no') — the history is already where it should be
  const open = document.querySelector('.sheet-wrap .sheet-x');
  sheetQuiet = true;
  try { if (open) open.click(); else closeSheet(); } finally { sheetQuiet = false; }
  closeMenus();
  if (isPassed(st)) { sheetBack = !back && !st.above; history.back(); return; }
  if (!sameNav(st.nav, navNow()) || !sameChoice(st.nav, navNow())) {
    // (a search box still holding the cursor keeps what is typed in it: let go of, it shows the question gone back to)
    const at = document.activeElement; if (at && at.closest && at.closest('.bar .find')) at.blur();
    stopAsking();
    applyNav(st);
  } else { closeRail(); paintSteps(); }   // back from a sheet: the screen under it stays as it was
  if (st.sheet && st.rec) reopenSheet(st.rec);   // a decision's sheet, where it was left
}
// a screen left by a step in the history (and the sheet over it): where it was, kept by its place's key and written into that
// place once a step comes back to it — the history lets only the place one is at be written
const leftAt = new Map();
let hereKey;   // (the place on screen)
function stepTo(st) {
  const c = $('.content'), box = document.querySelector('.sheet-wrap .sheet');
  if (!S.readerId) leftAt.set(hereKey, { nav: navNow(), at: c ? whereAt(c) : {}, sheet: box && placeOf(box) });
  if (!st || !st.nav) return st;   // (a paper: the screen under it stays)
  hereKey = st.key;
  const x = leftAt.get(hereKey); leftAt.delete(hereKey);
  if (!x || !sameNav(x.nav, st.nav)) return st;
  st = { ...st, ...x.at, ...(st.rec && x.sheet ? { rec: { ...st.rec, ...x.sheet } } : {}) };
  history.replaceState(st, '');
  return st;
}
// the screen a place in the history keeps, put back as it was left (its question, its scroll)
let stepped = false;
const isStep = () => stepped;   // (the screen being drawn is one gone back to)
// the screen drawn with its answer put back as it was left, not asked again
function asLeft() { stepped = true; try { render(); } finally { stepped = false; } }
function applyNav(st) {
  const n = st.nav;
  const c0 = $('.content'); if (c0 && !S.q) secScroll.set(secKey(), c0.scrollTop);   // (the menu left by going back: where it was, for its next visit)
  S.view = { kind: n.kind === 'trash' || isSrc(n.kind) || VIEWS.some(([kind]) => kind === n.kind) ? n.kind : 'home', folder: n.folder || null }; S.q = n.q || ''; S.select = null;
  S.lq = n.lq || ''; S.cq = n.cq || ''; S.aq = n.aq || ''; S.pq = n.pq || ''; if (n.pk !== undefined) S.pk = n.pk; if (n.ps !== undefined) S.ps = n.ps; S.pjv = n.pjv || ''; S.pj = n.pj || ''; S.ks = n.ks || ''; S.nar = n.nar ? (globalThis.SHELF_CONFIG && globalThis.SHELF_CONFIG.open ? { ...n.nar, mine: false } : n.nar) : null;   // (0128.kr/search: no 책장 — a '내 책장' filter kept in the history is not brought back)
  S.lold = n.lo || null;
  asLeft();
  closeRail(); paintSteps();
  scrollBackTo(st.scroll || 0);
}
// back to y on the screen now shown: the answers come a moment later, so once the screen is long enough again (for up to 3 s);
// given up when another screen comes first
let scrollSeq = 0, yet = null;   // (yet: the line still to be reached)
function scrollBackTo(y) {
  const c = $('.content'); if (!c) return;
  const my = ++scrollSeq, key = history.state && history.state.key;
  const busy = () => c.getAttribute('aria-busy') === 'true' && !!c._staged;   // (the screen still on its way: the last one stays where it is)
  const left = c._left; c._left = false;   // (an answer put back as it was left: there at once)
  if (!busy()) c.scrollTop = left ? y : 0;
  const t0 = Date.now();
  let reset = !busy(), till = 0, touched = false, read = -1;
  yet = reset && Math.abs(c.scrollTop - y) < 2 ? null : y;
  const there = () => { if (my === scrollSeq) yet = null; };
  for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(ev, () => { touched = true; there(); }, { once: true, capture: true, passive: true });
  const tick = () => {
    if (my !== scrollSeq || !c.isConnected || (history.state && history.state.key) !== key) { there(); return; }
    if (busy() && Date.now() - t0 < 3000) { setTimeout(tick, 30); return; }
    if (!reset) { reset = true; c.scrollTop = 0; }
    if (!(y > 0)) { there(); return; }
    if (touched) return;   // (scrolled or typed in meanwhile: left alone)
    // (watched a little longer once there: the answer drawn over a screen just as long can move it again)
    const max = c.scrollHeight - c.clientHeight, late = Date.now() - t0 > 3000;
    if (max < y - 2 && max !== read) { read = max; $('.pp-klist > .more', c)?.click(); }   // (read again: the pages of papers opened then, one after another)
    if (max >= y - 2 || late) { if (Math.abs(c.scrollTop - Math.min(y, max)) > 1) c.scrollTop = Math.min(y, max); there(); till ||= Date.now() + 900; }
    if (!late && !(till && Date.now() > till)) setTimeout(tick, 90);
  };
  if (reset && !(y > 0)) return;
  setTimeout(tick, reset ? 60 : 30);
}
// how far each menu's screen was scrolled when it was left (책장 and each folder on its own), for coming back to it
const secScroll = new Map();
const secKey = () => S.view.kind + ':' + (S.view.kind === 'home' ? S.view.folder || '' : '');
// what the question on screen is narrowed to: { q, years, open, words, raw, near } — its years, only papers whose text is open, more words, the question
// kept as typed (never asked as they were meant), and the paper a name was pressed on (pfind.pressedOn). It belongs to its question: another one asked, it is let go
const narrowedTo = () => (S.nar && S.nar.q === (S.pq || '').trim() ? S.nar : {});
// the screen one is on, as history keeps it
const navNow = () => ({ kind: S.view.kind, folder: S.view.folder || null, q: S.q || '', lq: S.view.kind === 'law' ? S.lq || '' : '', cq: S.view.kind === 'cases' ? S.cq || '' : '', aq: S.view.kind === 'all' ? S.aq || '' : '', pq: S.view.kind === 'papers' ? S.pq || '' : '', pk: S.pk, ps: S.ps, pjv: S.pjv || '', pj: S.pj || '', ks: S.ks || '', nar: S.view.kind === 'papers' && narrowedTo().q ? { ...S.nar } : null,
  lo: S.view.kind === 'law' && S.lold && S.lold.q === S.lq ? S.lold : null });   // (an article opened from a citation of its old text)
const navHash = (n) => (n.kind === 'all' ? '#find' + (n.aq ? '=' + encodeURIComponent(n.aq) : '') : n.kind === 'law' ? '#law' + (n.lq ? '=' + encodeURIComponent(n.lq) : '') : n.kind === 'cases' ? '#cases' + (n.cq ? '=' + encodeURIComponent(n.cq) : '') : n.kind === 'papers' ? '#papers' + (n.pq ? '=' + encodeURIComponent(n.pq) : '') : n.kind === 'docs' ? '#docs' : n.kind === 'memos' ? '#memos' : n.kind === 'trash' ? '#trash' : n.folder ? '#f=' + n.folder : '#');
const sameNav = (a, b) => !!a && !!b && a.kind === b.kind && (a.folder || null) === (b.folder || null) && (a.q || '') === (b.q || '') && (a.lq || '') === (b.lq || '') && (a.cq || '') === (b.cq || '') && (a.aq || '') === (b.aq || '') && (a.pq || '') === (b.pq || '') && (a.pjv || '') === (b.pjv || '') && (a.pj || '') === (b.pj || '') && !a.nar?.raw === !b.nar?.raw && String(a.nar?.near || '') === String(b.nar?.near || '') && JSON.stringify(a.lo || null) === JSON.stringify(b.lo || null);
// what the papers on screen are narrowed to: the first narrowing, and each word looked for in the answer, takes a place of its own, so going back undoes it
const narrowIn = (n) => (n.kind === 'papers' ? [n.pk ?? 'ARTICLE', n.pj || '', n.nar?.years || '', !!n.nar?.open, !!n.nar?.mine, (n.nar?.words || []).join('\n')] : []);
const sameChoice = (a, b) => narrowIn(a).join('|') === narrowIn(b).join('|');
const isNarrow = (n) => { const [k, ...x] = narrowIn(n); return !!k && (k !== 'ARTICLE' || x.some(Boolean)); };
// how: 'push' (a question asked, a view or folder opened: going back returns to the screen before) or 'typing' (what is
// being typed: one passing place on top of the history, taken over by the question once it is asked — so going back never
// stops at half a word), or 'view' (the same question in another order, kind or journal: its own place says so, no new one), or
// 'narrow' (narrowed: a place over the answer's before it, marked with what that was held to, so that widening it again goes back there)
function nav(how = 'push') {
  if (S.readerId) return;
  const n = navNow();
  if (!sameNav(history.state?.nav, n)) leaveBeside();
  const st = history.state || {}, cur = st.nav;
  const url = location.pathname + location.search + (navHash(n) === '#' ? '' : navHash(n));
  const key = Math.random().toString(36).slice(2);
  const push = (typed) => history.pushState({ nav: n, depth: (st.depth || 0) + 1, typed, key }, '', url);
  const put = (typed) => history.replaceState({ nav: n, depth: st.depth || 0, typed, key }, '', url);
  if (!cur) history.replaceState({ nav: n, depth: st.depth ?? shared.lastDepth, typed: how === 'typing', key }, '', url);
  else if (how === 'view' && !st.sheet && cur.kind === n.kind) history.replaceState({ ...st, nav: n, typed: false }, '', url);
  else if (how === 'narrow' && !st.sheet && cur.kind === n.kind) { if (st.typed) history.replaceState({ ...st, typed: false }, ''); push(false); history.replaceState({ ...history.state, narrow: narrowIn(cur).join('|') }, ''); }
  else if (st.sheet && st.rec) push(how === 'typing');   // from a decision's sheet: it keeps its place, to come back to
  else if (st.sheet) { if (!sameNav(cur, n)) put(how === 'typing'); }   // from another sheet: its place is taken
  else if (st.typed) {
    // the tip is a half-typed, passing entry. A deliberate move into a sub-screen (a journal's own list) keeps it, so going
    // back returns to the search; more typing, or finishing the same search box (Enter, a facet, a sort), takes its place.
    if (how !== 'typing' && (n.pjv || '')) push(false);
    else put(how === 'typing');
  } else if (!sameNav(cur, n)) push(how === 'typing');
  shared.lastDepth = (history.state && history.state.depth) || 0; hereKey = history.state && history.state.key;
  paintSteps();
}
// an answer that came while typing and was then used (a paper opened, an order chosen, 더 보기, a link): a question asked, no
// passing place any more. Heard before the press is acted on, so a sheet's place is put on top of it
function keepAsked(e) {
  const st = history.state, n = st && st.nav;
  if (!n || !st.typed || st.sheet || !(n.q || n.pq || n.cq || n.lq || n.aq)) return;
  if (e.target.closest && e.target.closest('.find-res .row, :is(.law-cols, .find-res) :is(button, a, [role="link"])')) history.replaceState({ ...st, typed: false }, '');
}
document.addEventListener('click', keepAsked, true);
// what was being typed is an answer used: a place of its own from here on
function asAsked() { const st = history.state; if (st && st.nav && st.typed && !st.sheet) history.replaceState({ ...st, typed: false }, ''); }
// how a screen stands: the line it is at, or is still to be brought back to (one whose answer is on its way: its top), and a
// whole law's chapters opened (back from an article, they are open again where they were)
function whereAt(c) {
  if (c.getAttribute('aria-busy') === 'true' || c.querySelector(':scope > [aria-busy="true"]')) return { scroll: yet || 0 };
  return { scroll: yet ?? c.scrollTop, ...(S.view.kind === 'law' ? { folds: [...c.querySelectorAll('.law-whole .lw-fold')].map((d, i) => (d.open ? i : -1)).filter((i) => i >= 0) } : {}) };
}
// before a screen is changed: how far it is scrolled, kept with it (so going back returns there)
function noteScroll() {
  const st = history.state, c = $('.content');
  if (c && !S.q && !S.readerId) secScroll.set(secKey(), c.scrollTop);
  if (st && st.nav && !st.typed && !st.sheet && c) history.replaceState({ ...st, ...whereAt(c) }, '');
  else if (beside() && st?.under) leftAt.set(st.under, { nav: navNow(), at: whereAt(c) });   // (read on while a paper was open beside)
}

// (and each time the scrolling rests: the page read again, or let go of by the device, comes back to it — a browser keeps nothing written as the page goes)
let rests = 0;
document.addEventListener('scroll', (e) => { if (e.target !== $('.content')) return; clearTimeout(rests); rests = setTimeout(noteScroll, 300); }, { capture: true, passive: true });

/* ================= small UI parts ================= */
let toastT = null, shown = null, waits = null;   // (waits: a 되돌리기 another notice came over — it is back for the time it had left, while there is something to put back: action.still)
// (over the reader: above whichever of its floating controls it would lie on — the pages and zoom, the tools, 돌아가기)
function clearOf(t) {
  const bars = [...document.querySelectorAll('.reader-host :is(.rd-ind, .rd-tools, .rd-walk, .rd-ret, .rd-slip)')].filter((x) => getComputedStyle(x).visibility !== 'hidden').map((x) => x.getBoundingClientRect()).filter((b) => b.width);
  if (!bars.length) return;
  const was = parseFloat(getComputedStyle(t).bottom), h = t.offsetHeight, half = t.offsetWidth / 2 + 8, mid = innerWidth / 2; let foot = was;
  for (const b of bars.sort((a, c) => c.bottom - a.bottom)) if (b.left < mid + half && b.right > mid - half && innerHeight - b.bottom < foot + h + 8 && innerHeight - b.top > foot - 8) foot = innerHeight - b.top + 10;
  if (foot > was) t.style.bottom = foot + 'px';
}
// 문구 규칙: _src/README.md ‘연구실 앱 문구 규칙’
function toast(msg, ms = 2600, action) {
  const t = $('.toast') || (() => { const x = el('div', 'toast'); document.body.appendChild(x); return x; })();
  t.textContent = ''; t.style.bottom = '';
  const m = el('span', 'toast-m'); m.textContent = msg; t.appendChild(m);
  t.hidden = false; t.classList.add('in');
  t.classList.toggle('has-act', !!action);
  t.classList.toggle('over-tools', !!document.querySelector('.reader-host'));
  t.classList.toggle('over-up', narrow() && !document.querySelector('.reader-host') && !!document.querySelector('.uploads:not([hidden])'));   // (a phone: above the upload panel, not over its rows)
  t.setAttribute('role', 'status');
  if (action) { const b = el('button', 'toast-act'); b.type = 'button'; b.textContent = action.label; b.onclick = () => { hideToast(); action.fn(); }; t.appendChild(b); }
  if (t.classList.contains('over-tools')) clearOf(t);
  clearTimeout(toastT); toastT = setTimeout(hideToast, ms);
  const undo = action?.label === '되돌리기';
  if (shown) waits = { ...shown, ms: shown.till - Date.now() };
  if (undo) waits = null;
  shown = undo ? { msg, action, till: Date.now() + ms } : null;
}
function hideToast() {
  const t = $('.toast'), w = waits; if (t) { t.classList.remove('in'); t.hidden = true; }
  shown = waits = null; if (w && w.action.still?.() !== false) toast(w.msg, Math.max(w.ms, 3000), w.action);
}
// clicked twice fast: a button of a toast, a menu or a window has gone at the first click, a folder or a paper has opened. The second
// is not for what stands there now; and none closes a menu or a window by falling beside it: it is the first that has just opened it
let first = '', down = null;
addEventListener('pointerdown', (e) => { down = e.target; }, true);
addEventListener('click', (e) => {
  if (down && down !== e.target && e.target.matches?.('.sheet-wrap, .rd-jump, .ask')) { e.preventDefault(); e.stopPropagation(); return; }   // (words swept out of a window and let go beside it: not a press beside it)
  const at = (x) => e.target.closest?.(x), row = at('.row')?.dataset, on = ['.toast', '.menu-wrap', '.sheet-wrap', '.ask', '.pp-row'].find(at) || row?.fid || row?.file;
  if (e.detail < 2) first = on?.[0] !== '.' || at('button') ? on : '';
  else if ((first && on !== first) || e.target.matches?.('.menu-wrap, .sheet-wrap, .ask')) { e.preventDefault(); e.stopPropagation(); }
}, true);

/* The phone's back takes away what lies over the screen — the reader's panel, a menu, the left menu, picking — before it leaves
   the screen (Android asks for the close; an iPhone and an iPad do not: onPop puts the step back again; no place in the history is
   taken). What was opened over it since with a place of its own there — a sheet, 옮길 곳 — goes first. fn does it; what is returned
   lets go of it. With a mouse Esc is each one's own. */
const overs = [];
function backCloses(fn) {
  if (!matchMedia('(pointer: coarse)').matches) return () => {};
  const depth = () => (history.state && history.state.depth) || 0, at = depth();
  if (!window.CloseWatcher) { const one = { fn, at }; overs.push(one); return () => { const i = overs.indexOf(one); if (i >= 0) overs.splice(i, 1); }; }
  let w;
  const wait = () => { w = new window.CloseWatcher(); w.onclose = () => {
    if (lockShown) addEventListener('unlocked', wait, { once: true });   // (pressed on the lock: heard again once that is open)
    else if (depth() > at) { wait(); history.back(); } else fn();
  }; };
  wait();
  return () => { removeEventListener('unlocked', wait); w.destroy(); };
}

// how much of the page a keyboard on the screen covers: --kb, over which what is typed into and its window stay; --kt: how far it has moved the view down
function keyboardRoom() {
  const v = window.visualViewport, page = document.documentElement; let was = '0 0', shown = null, high = 0;
  const fit = () => {
    const large = v.scale > 1.01, whole = large ? page.clientHeight : innerHeight, at = document.activeElement;   // (an iPhone's innerHeight shrinks as the page is enlarged)
    const board = whole - v.height * v.scale, up = board > 2;   // (its own height: the page enlarged by two fingers alone has none)
    const kb = up ? Math.max(0, Math.round(whole - v.height - v.offsetTop)) : 0, top = up ? Math.round(v.offsetTop) : 0, now = kb + ' ' + top;
    if (now === was) return;
    was = now; page.style.setProperty('--kb', kb + 'px'); page.style.setProperty('--kt', top + 'px');
    if (up && (at !== shown || board > high + 20)) {   // (once for a field and a keyboard: the window may then be turned to read)
      shown = at; high = board;
      if (at?.closest?.('.sheet, .jump-card, dialog')) at.scrollIntoView({ block: 'nearest' });
    }
    if (up) return;
    shown = null; high = 0;
    if (!large) window.scrollTo(0, 0);   // (iOS can leave the page moved up when the keyboard goes: it never scrolls itself)
  };
  if (v) for (const t of ['resize', 'scroll']) v.addEventListener(t, fit);
}
keyboardRoom();

// A sheet takes the focus (Tab stays in it), Escape closes it as ✕ does, and the focus goes back to what opened it. A sheet
// that replaces another gives the focus back to what opened the first.
// Over the library a sheet has its own place in the history, so the back button (or a swipe back) closes the sheet alone and
// the screen under it — its search, its answers, how far it was scrolled — stays; a sheet that replaces another shares it.
let sheetFrom = null, sheetBack = false, sheetQuiet = false, sheetChain = false;
/* A decision's, a judgment's or a holding's sheet keeps what it is in its place in the history (and '&open=' in the address):
   going on from it to an article (or a paper that cites it) leaves it there, so Back opens it again where it was scrolled;
   so does Forward after it was closed. A link to it (#cases=2007헌마1001&open=2007헌마1001) opens it too. */
/* Going on from a decision's sheet to one it cites (its trail grows) takes a place of its own in the history: Back (the phone's
   swipe, the ‹ in its head) returns to the decision it came from, where it was scrolled; ✕ closes the whole chain at once. */
function sheetRec(rec, html) {
  const st0 = history.state;
  sheetChain = !S.readerId && !!(st0 && st0.nav && st0.sheet && st0.rec && document.querySelector('.sheet-wrap'))
    && (rec.trail || []).length > (st0.rec.trail || []).length;
  let box;
  const text = /^(?:case|court|post|holding)$/.test(rec.kind);   // (a decision and the like: read in the list's place where there is room)
  try { box = typeof html === 'function' ? html() : sheet(html, text && 'page'); } finally { sheetChain = false; }
  const st = history.state;
  if (!S.readerId && st && st.sheet && st.nav) {
    const h = navHash(st.nav), open = rec.no && /^#(?:find|cases|law)/.test(h) ? '&open=' + encodeURIComponent(rec.no) : '';
    history.replaceState({ ...st, rec: { ...rec, trail: (rec.trail || []).slice(-6) } }, '', location.pathname + location.search + (h === '#' ? '' : h) + open);
    paintSteps();
  }
  let still;   // (the line it is read at, for the page read again or put away by the phone)
  if (text) box.addEventListener('scroll', () => { clearTimeout(still); still = setTimeout(() => { if (box.isConnected) noteSheet(); }, 600); }, { passive: true });
  if (text) setTimeout(() => { const foot = $('.row-btns', box); if (foot) floatOn(foot, box, rec); }, 0);
  return box;
}
// where a sheet is being read: how far down, and which of its folds are open — each by its own name and its turn among those
// of that name, so a part that is drawn late (what the decision cites, as a map) never stands for another
const foldsOf = (box) => { const n = {}; return [...box.querySelectorAll('details')].map((d) => { const k = d.dataset.part || d.className; n[k] = (n[k] || 0) + 1; return [k + ':' + n[k], d]; }); };
// (line, size: its paragraph, and the 글 크기 it was read in, for a text whose letters have been made larger since)
const placeOf = (box) => ({ scroll: box.scrollTop, open: foldsOf(box).filter(([, d]) => d.open).map(([k]) => k), line: lineAt(box), size: textSize() });
function noteSheet() {
  const st = history.state, box = document.querySelector('.sheet-wrap .sheet');
  if (!S.readerId && st && st.sheet && st.rec && box) history.replaceState({ ...st, rec: { ...st.rec, ...placeOf(box) } }, '');
}
// leaving a sheet for a screen it links to: the sheet's place stays in the history (with where it was being read)
function leaveSheet() {
  const st = history.state;
  noteSheet();
  if (!(st && st.sheet && st.rec)) { closeSheet(); return; }
  closeSheet(true); sheetFrom = null;
}
function reopenSheet(rec) {
  const go = { paper: paperOrigins.get(rec.key), case: () => caseSheet(rec.no, rec.trail || [], rec.hint || {}), court: () => courtSheet(rec.no, rec.trail || []), post: () => courtPost(rec.ref), holding: () => holdingSheet(rec.seq, rec.title, rec.q || '', rec.trail || []), rule: () => rec.row && ruleSheet(rec.t, rec.row) }[rec.kind];
  if (!go) return false;
  reopening = true; try { go(); } finally { reopening = false; }
  const box = document.querySelector('.sheet-wrap .sheet'), y = rec.scroll || 0, open = rec.open || [];
  if (box && (y > 0 || open.length)) {
    // (its text comes a moment later: its folds as they were, then back to where it was once it is long enough,
    // for up to 4 s; given up when the reader begins to read)
    const t0 = Date.now(), set = new Set(), line = rec.size !== textSize() && rec.line;
    let touched = false;
    for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) box.addEventListener(ev, () => { touched = true; }, { once: true, capture: true, passive: true });
    const tick = () => {
      if (!box.isConnected || touched) return;
      let n = 0;
      if (rec.open) for (const [k, d] of foldsOf(box)) if (!set.has(k)) { set.add(k); if (d.open !== open.includes(k)) { d.open = !d.open; n++; } }
      const late = Date.now() - t0 > 4000, long = line ? box.querySelectorAll('.cs-para').length > line[0] : box.scrollHeight - box.clientHeight >= y - 2;
      box.scrollTop = y;   // (as far as it goes yet: a part read as it comes into view, the papers on the case, comes so)
      if (line && (late || long)) toLine(box, line);   // (at its line as soon as there is one, and kept there while the rest comes)
      if (late || (long && !n && Date.now() - t0 > 700 && open.every((k) => set.has(k)))) return;
      setTimeout(tick, 80);
    };
    setTimeout(tick, 60);
  }
  return true;
}
// side: a paper, a researcher — beside the list of 검색 on a wide screen (app-beside.js), over it elsewhere; false: gone on to from
// the sheet open now, with its own ‹; none: a window of the app's own (설정, 파일 올리기, a name asked for)
let reopening = false;
const sheet = (html, side) => (side === 'page' ? putSheet(html, canPage() && side) : side && canBeside() ? steady(() => putSheet(html, true)) : putSheet(html));
function putSheet(html, side) {
  const was = document.querySelector('.sheet-wrap'), from = was && !(beside() && !was.contains(document.activeElement)) ? sheetFrom : document.activeElement;
  const page = side === 'page', set = side && (!page || roomy());
  if (side && !page && beside() && !reopening && history.state?.rec) { history.replaceState({ ...history.state, rec: null }, ''); paintSteps(); }   // (another paper in the place of one that could be opened again)
  // (such a window over a decision read in the list's place has a place of its own in the history: closed, as by Back, it gives
  // the decision back at its line)
  const above = side === undefined && !!beside()?._page;
  if (sheetChain || above) noteSheet();
  closeSheet(true);
  sheetFrom = from;
  const st = history.state;
  if (!S.readerId && st && st.nav && (!st.sheet || sheetChain || above)) { if (!st.sheet) noteScroll(); history.pushState({ ...history.state, sheet: true, rec: null, typed: false, spots: 0, ...(set && !page ? { under: st.key } : {}), depth: (st.depth || 0) + 1, above, chain: st.sheet && !above ? (st.chain || 0) + 1 : 0, key: Math.random().toString(36).slice(2) }, '', location.href); shared.lastDepth = history.state.depth; hereKey = history.state.key; paintSteps(); }
  const w = el('div', 'sheet-wrap', `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1"><button class="ib sheet-x" aria-label="닫기">${I.close}</button>${html}</div>`);
  w._page = page;
  if (side) besideIn(w); else (document.querySelector('dialog[open]') || document.body).appendChild(w);   // (asked in a memo's window it goes in there: nothing outside stands above a native window)
  // (over a paper it has no place in the history: one gone on to from another gives that back, as its ‹ does)
  w._back = () => { const to = $('.cs-back', w); if (to) to.click(); else (w._leave || closeSheet)(); };
  if (S.readerId) w._free = backCloses(w._back);
  const box = $('.sheet', w), h = $('h2, h3', box);
  if (h) { h.id = h.id || 'sh-' + rid(6); box.setAttribute('aria-labelledby', h.id); }
  requestAnimationFrame(() => w.classList.add('in'));
  if (!set || page) box.focus({ preventScroll: true });   // (beside: the keys stay in the list)
  w.addEventListener('click', (e) => {
    // (이전 · 다음 stand under the backdrop: a tap there is theirs, not one beside the sheet — but for a paper, which covers them)
    const step = !S.readerId && e.target === w && document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.matches('[data-step]:enabled:not([data-step="anew"])'));
    if (step && !w._leave) step.click(); else if (e.target === w || e.target.closest('.sheet-x')) (w._leave || closeSheet)();   // (_leave: asks first)
  });
  pullDown(box, () => closeSheet(), () => box.matches('.case-sheet') && innerWidth < 700);
  return box;
}
function closeSheet(keepFocus) {
  if (!keepFocus && !sheetQuiet) noteSheet();   // (so Forward opens it again at its line)
  const had = document.querySelectorAll('.sheet-wrap'), drop = () => had.forEach((w) => { w.remove(); if (w._free) w._free(); if (w._closed) w._closed(); });
  if (beside() && !beside().contains(document.activeElement)) sheetFrom = null;   // (the keys are elsewhere: left there)
  if (beside() && !beside()._page) steady(drop); else drop();
  if (keepFocus || !had.length) return;
  letGo();
  // its place in the history goes too — unless the same moment opens another sheet, or goes on to another screen (nav: that
  // screen takes the place)
  if (sheetQuiet) return;   // (closed by the history itself: it is already where it should be)
  setTimeout(() => { if (!document.querySelector('.sheet-wrap') && !S.readerId && history.state && history.state.sheet) { sheetBack = !history.state.above; history.go(-1 - (history.state.chain || 0)); } }, 0);
  const f = sheetFrom; sheetFrom = null;
  if (f && f.isConnected && f.focus) f.focus({ preventScroll: true });
}
// the screen is left with a paper open beside its list: that goes, and what comes takes its place in the history
function leaveBeside() { if (!beside()) return; if (beside()._page) { leaveSheet(); return; } closeSheet(true); history.replaceState({ ...history.state, rec: null }, ''); }
// a choice made in a sheet, acted on once the sheet's own place in the history is gone
function afterSheet(fn) {
  const { key, sheet } = history.state || {};
  closeSheet();
  const t0 = Date.now(), go = () => { if (sheet && history.state?.key === key && Date.now() - t0 < 1000) setTimeout(go, 16); else fn(); };
  setTimeout(go, 0);
}
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
window.addEventListener('keydown', (e) => {
  if (lockShown || e.target?.closest?.('.ev-dialog, .ask')) return;   // the foreground dialog owns focus
  const ws = document.querySelectorAll('.sheet-wrap'); const w = ws[ws.length - 1];
  if (document.querySelector('.menu-wrap')) return;   // (a menu over the sheet handles its own keys)
  if (e.key === 'Escape' && (!w || w === beside()) && $('.app.rail-open')) { e.preventDefault(); closeRail(); return; }   // (the left menu out over the page goes first)
  if (!w) return;
  const box = $('.sheet', w);
  if (e.key === 'Escape' && (e.isComposing || e.keyCode === 229)) return;   // (a word still being put together — 한글 입력 — takes its Esc itself; Tab is still kept in the sheet)
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const x = $('.sheet-x', box); if (x) x.click(); else closeSheet(); return; }
  if (e.key !== 'Tab' || w === beside()) return;
  const fs = [...box.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
  if (!fs.length) { e.preventDefault(); box.focus(); return; }
  const first = fs[0], last = fs[fs.length - 1], at = document.activeElement;
  if (!box.contains(at)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  else if (e.shiftKey && (at === first || at === box)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
}, true);

// Esc also ends picking (as 선택 끝 does) when nothing is open over the list
window.addEventListener('keydown', (e) => {
  if (lockShown) return;
  if (e.key !== 'Escape' || e.isComposing || !S.select || S.readerId || e.defaultPrevented || document.querySelector('.sheet-wrap, .menu-wrap')) return;
  if (e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]')) return;
  S.select = null; render();
});

/* where a menu stands: under the button it came from, its right edge with the button's; from a point (a right click) its top
   left corner is at the point, as in Windows — over it when there is no room below, moved left only as far as it must be */
function placeMenu(m, r) {
  const mw = m.offsetWidth, mh = m.offsetHeight, dot = r.left === r.right, gap = dot ? 0 : 6;
  const left = Math.max(8, Math.min(innerWidth - mw - 8, dot ? r.left : r.right - mw)), below = r.bottom + gap + mh + 8 <= innerHeight, up = r.top - gap - mh;
  const top = below ? r.bottom + gap : Math.max(8, dot && up < 8 ? innerHeight - mh - 8 : up);
  m.style.left = left + 'px'; m.style.top = top + 'px';
  m.style.transformOrigin = `${Math.round(Math.min(mw, Math.max(0, r.right - left)))}px ${Math.round(Math.min(mh, Math.max(0, r.bottom - top)))}px`;   // it grows out of where it was asked
}
// a menu asked by the menu key or Shift+F10 stands at what the keys are on, not where the mouse was left
const menuAt = (e, byKey) => { const r = byKey ? e.target.getBoundingClientRect() : { left: e.clientX, top: e.clientY, bottom: e.clientY }; return { left: r.left, right: r.left, top: r.top, bottom: r.bottom }; };
function promptBox(title, label, value, ok, orig, most = 200) {
  return new Promise((resolve) => {
    const box = sheet(`<h2>${esc(title)}</h2><label class="field"><span>${esc(label)}</span><input type="text" value="${esc(value)}" maxlength="${most}"></label>${orig ? `<p class="orig-name">처음 이름 · <span>${esc(orig)}</span> <button class="link restore" type="button">되돌리기</button></p>` : ''}<div class="row-btns"><button class="btn ghost cancel">취소</button><button class="btn primary ok">${esc(ok)}</button></div>`);
    const inp = $('input', box);
    if (orig) $('.restore', box).onclick = () => { inp.value = orig; inp.focus(); };
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
    const done = (v) => { closeSheet(); resolve(v); };
    $('.ok', box).onclick = () => { const v = inp.value.trim(); if (v) done(v); else inp.focus(); };
    $('.cancel', box).onclick = () => done(null);
    // (Enter's own keypress must not reach the button the focus goes back to — 새 폴더 — and open this box again)
    inp.onkeydown = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); $('.ok', box).click(); } if (e.key === 'Escape') { e.preventDefault(); done(null); } };
    box.closest('.sheet-wrap').addEventListener('click', (e) => { if (e.target.classList.contains('sheet-wrap') || e.target.closest('.sheet-x')) resolve(null); });
  });
}
// 학술지 정보 고치기: the paper's journal, 권호, date and society as the owner sets them — kept (paperLock) so that no reading or
// library record changes them later; all left empty: no line at all (a draft, a talk). 자동으로 다시 읽기 gives the line back
// to the automatic reading. A date as written anywhere — 2023. 2., 2023-02, 2023.02.15, 2023년 2월 — is kept as 2023-02.
const dateIn = (v) => {
  const m = /^\s*((?:19|20)\d{2})(?:\s*[.\-/년]\s*(\d{1,2})(?:\s*[.\-/월]\s*(\d{1,2}))?)?\s*[.월일]?\s*$/.exec(String(v || ''));
  if (!m) return null;
  const mo = m[2] ? +m[2] : 0, d = m[3] ? +m[3] : 0;
  if (m[2] && !(mo >= 1 && mo <= 12)) return null;
  if (m[3] && !(d >= 1 && d <= new Date(+m[1], mo, 0).getDate())) return null;
  return m[1] + (mo ? '-' + String(mo).padStart(2, '0') + (d ? '-' + String(d).padStart(2, '0') : '') : '');
};
function pubEditSheet(f, prefill) {   // (prefill: an offered line)
  const i = prefill || infoOf(f) || {};
  const fld = (k, label, v, ph = '') => `<label class="field"><span>${esc(label)}</span><input type="text" name="${k}" value="${esc(v || '')}" maxlength="120"${ph ? ` placeholder="${esc(ph)}"` : ''}></label>`;
  const box = sheet(`<h2>학술지 정보 고치기</h2><p class="sheet-p small">${esc(shownName(f))}</p>`
    + fld('journal', '학술지', i.journal) + fld('issue', '권호', i.issue, '예: 제51집 제3호')
    + fld('date', '발간일', i.date ? pubText(i.date) : '', '예: 2023. 2.') + fld('society', '학회·발행처', i.society)
    + `<div class="row-btns">${locked(f) ? '<button class="btn ghost auto">자동으로 다시 읽기</button><span class="sp"></span>' : ''}<button class="btn ghost cancel">취소</button><button class="btn primary ok">저장</button></div>`);
  const inp = (k) => $(`input[name="${k}"]`, box);
  setTimeout(() => inp('journal').focus(), 60);
  const words = () => ['journal', 'issue', 'date', 'society'].map((k) => inp(k).value).join('\n'), was = words();
  $('.cancel', box).onclick = box.closest('.sheet-wrap')._leave = async () => { if (words() === was || await confirmBox('변경 버리기', '저장하지 않은 내용을 버립니다. 되돌릴 수 없습니다.', '버리기', true)) closeSheet(); };
  // Keep changes in the dialog until the server accepts them, including a reset.
  async function saveLine(set, message) {
    const controls = box.querySelectorAll('input, .ok, .auto');
    controls.forEach((c) => { c.disabled = true; });
    box.setAttribute('aria-busy', 'true');
    try {
      const r = await doOps([{ op: 'updateFile', id: f.id, set }], message);
      if (!r || (r.results || []).some((x) => !x.ok)) return;
      if (set.paperLock) S.info[f.id] = set.paper;
      else {
        askedInfo.delete(f.id); delete S.info[f.id];
        setTimeout(() => fillPaperInfo().catch(() => {}), 1500);
      }
      if (box.isConnected) closeSheet();
      if (!S.reader) renderBg();
    } finally {
      controls.forEach((c) => { c.disabled = false; });
      box.removeAttribute('aria-busy');
    }
  }
  if (locked(f)) $('.auto', box).onclick = async () => { if (await confirmBox('자동으로 다시 읽기', '직접 적은 학술지 정보를 지우고 파일에서 다시 읽습니다. 되돌릴 수 없습니다.', '다시 읽기', true)) saveLine({ paper: null, paperLock: false }, '자동으로 읽은 정보로 돌아갑니다'); };
  $('.ok', box).onclick = async () => {
    const v = (k) => inp(k).value.replace(/\s+/g, ' ').trim();
    const date = v('date') ? dateIn(v('date')) : '';
    if (date === null) { toast('발간일은 2023. 2. 처럼 적어 주세요'); inp('date').focus(); return; }
    const p = { journal: v('journal'), society: v('society'), issue: v('issue'), date };
    if (!p.journal && (p.issue || p.society)) { toast('학술지 이름을 적어 주세요'); inp('journal').focus(); return; }
    const paper = p.journal || p.date ? p : null;
    const now = fileById(f.id) || f, sg = now.suggest && (now.suggest.paper || now.suggest.drop) ? { suggest: suggestLess(now, ['paper']) } : {};
    await saveLine({ paper, paperLock: true, ...sg }, '학술지 정보를 저장했습니다');
  };
  box.addEventListener('keydown', (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); $('.ok', box).click(); } });
}
// The one question before something is lost: over whatever is open (a sheet or a window under it stays), 취소 first. Closed in any
// way but its own buttons — Esc, back, the lock, a press beside it — nothing is done (null); a second one is never put over it.
const ASK_WAIT = 600;   // (ms: the second tap of the double tap that opened it presses nothing)
function confirmBox(title, text, ok, danger) {
  if ($('.ask')) return Promise.resolve(null);
  return new Promise((resolve) => {
    const box = el('dialog', 'ask', `<div><h2 id="ask-h">${esc(title)}</h2><p id="ask-p">${esc(text).replace(/니다\. (?![^‘]*’)/g, '니다.<br>')}</p><div class="row-btns"><button type="button" class="btn ghost cancel">취소</button><button type="button" class="btn ${danger ? 'danger' : 'primary'} ok">${esc(ok)}</button></div></div>`);
    for (const [k, v] of [['role', 'alertdialog'], ['aria-labelledby', 'ask-h'], ['aria-describedby', 'ask-p'], ['tabindex', '-1']]) box.setAttribute(k, v);
    const at = Date.now();
    let yes = null;
    box.onclose = () => { box.remove(); resolve(yes); };
    box.onkeydown = (e) => { e.stopPropagation(); if (e.repeat) e.preventDefault(); };   // (a key still held from before answers nothing)
    box.onclick = (e) => {
      const go = e.target.closest('.ok');
      if (!e.target.closest('.cancel') && (!(go || e.target === box) || Date.now() - at < ASK_WAIT)) return;
      if (e.target !== box) yes = !!go;
      box.close();
    };
    document.body.appendChild(box); box.showModal(); $('.cancel', box).focus();
  });
}
async function shareKeySheet() {
  let d;
  try { d = await api.makeShareKey(/iPhone/.test(navigator.userAgent) ? '아이폰' : '아이패드'); }
  catch (e) { toast(offline(e) ? unreached('만들 수 있습니다') : '만들지 못했습니다'); return; }
  const url = api.base() + '/api/inbox';
  const box = sheet(`<h2>공유 키</h2>
    <p class="sheet-p small">이 화면을 닫으면 키를 다시 볼 수 없습니다.</p>
    <div class="key-row"><code class="key">Bearer ${esc(d.token)}</code><button class="btn small copy-key">복사</button></div>
    <ol class="steps">
      <li><b>단축어</b> 앱에서 <b>＋</b>를 눌러 새 단축어를 만들고, 이름을 <b>책장에 넣기</b>로 바꿉니다.</li>
      <li>아래쪽 <b>ⓘ</b>를 눌러 <b>공유 시트에서 보기</b>를 켭니다. 맨 위 입력 종류는 <b>PDF</b>만 남깁니다.</li>
      <li>동작 추가에서 <b>URL의 콘텐츠 가져오기</b>를 고르고, URL 자리에 아래 주소를 붙여 넣습니다.<div class="key-row"><code>${esc(url)}</code><button class="btn small copy-url">복사</button></div></li>
      <li>그 동작을 펼쳐 <b>방법</b>은 <b>POST</b>, <b>헤더</b>를 하나 추가해 키는 <b>Authorization</b>, 값은 위의 <b>Bearer …</b> 전체를 붙여 넣습니다.</li>
      <li><b>요청 본문</b>은 <b>파일</b>로 바꾸고, 파일 자리에 <b>단축어 입력</b>을 넣습니다.</li>
      <li>PDF에서 <b>공유</b> → <b>책장에 넣기</b>.</li>
    </ol>`);
  const copy = async (t, b) => { try { await navigator.clipboard.writeText(t); b.textContent = '복사됨'; setTimeout(() => { b.textContent = '복사'; }, 1600); } catch (e) { toast('길게 눌러 직접 복사해 주세요'); } };
  $('.copy-key', box).onclick = (e) => copy('Bearer ' + d.token, e.currentTarget);
  $('.copy-url', box).onclick = (e) => copy(url, e.currentTarget);
}
function marksRow(v) {
  const named = marksNamed();
  const b = (g, on, label) => { const t = named ? esc(markName(g)) : ''; return `<button data-k="g:${g}" class="${on ? 'on' : ''}" aria-label="${label}${t && ' · ' + t}" title="${t || label}">${gradeSVG(g > 0 ? 1 : g)}${t && `<span class="mark-lbl">${t}</span>`}</button>`; };
  return `<div class="menu-marks" role="group" aria-label="표지">${b(1, v >= 1, '별 1개')}${b(2, v >= 2, '별 2개')}${b(3, v >= 3, '별 3개')}<span class="sep"></span>${b(-3, v === -3, '체크')}${b(-2, v === -2, '세모')}${b(-1, v === -1, '엑스')}</div><hr>`;   // (pressed again, a mark comes off)
}
const MI = {
  rename: '<svg viewBox="0 0 24 24"><path d="M4 20h4.5L19 9.5 14.5 5 4 15.5z"/><path d="M12.5 7l4.5 4.5"/></svg>',
  move: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M10 13h6M13.5 10.5L16 13l-2.5 2.5"/></svg>',
  order: I.sort,
  paper: '<svg viewBox="0 0 24 24"><path d="M5 19.5v-15A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5a1.5 1.5 0 0 0 1.5 1.5H19"/><path d="M9 7.5h6M9 11h4"/></svg>',
  case: '<svg viewBox="0 0 24 24"><path d="M12 4v16M8 20h8M5.5 7h13"/><path d="M5.5 7L3 13.5a2.8 2.8 0 0 0 5 0zM18.5 7L16 13.5a2.8 2.8 0 0 0 5 0z"/></svg>',
  cite: '<svg viewBox="0 0 24 24"><path d="M10 7.5H5.5A1.5 1.5 0 0 0 4 9v4h6zM10 13c0 2.5-1.4 4-4 4.5M20 7.5h-4.5A1.5 1.5 0 0 0 14 9v4h6zM20 13c0 2.5-1.4 4-4 4.5"/></svg>',
  print: '<svg viewBox="0 0 24 24"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="2"/><path d="M7 14h10v6H7z"/></svg>',
  orig: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M20.5 3.5L10 14"/><path d="M20.5 3.5l-6.5 17-4-6.5-6.5-4z"/></svg>',
  ocr: '<svg viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 9h8M8 12h8M8 15h5"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4.5v4h4"/><path d="M12 8v4.5l3 1.8"/></svg>',
  clear: '<svg viewBox="0 0 24 24"><path d="M15.6 4.4l4 4a1.5 1.5 0 0 1 0 2.1L11 19H6.5l-3-3a1.5 1.5 0 0 1 0-2.1l10-9.5a1.5 1.5 0 0 1 2.1 0z"/><path d="M10 8.5l5.5 5.5M11 19h9"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20z"/><path d="M9 13.5l2.2 2.2L15.2 11.5"/></svg>',
  wip: '<svg viewBox="0 0 24 24"><path d="M6 21V4.5h12l-2.8 4 2.8 4H6"/></svg>',
  color: '<svg viewBox="0 0 24 24"><path d="M12 3.5S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 3.5 12 3.5z"/><path d="M9 15a3 3 0 0 0 3 3"/></svg>',
  newfolder: I.newfolder, upload: I.up, newdoc: I.doc, select: I.select,   // (a phone's ＋)
};
MI.as = MI.rename; MI.save = MI.saveall = MI.share = MI.orig;   // 다른 이름으로 저장, 내려받기 (one file, a folder's ⋯, ＋, the choice's line)
// the right button pressed beside an open menu: it goes, and what lies there answers the same press, as in Windows
function pressOn(w, done) {
  w.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (e.target.closest('.menu')) return;
    done(null);
    if (lastPointer !== 'mouse') return;
    w.remove();
    document.elementFromPoint(e.clientX, e.clientY)?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
  });
}
// a panel standing on the foot of a phone, pulled down by its top (its handle), closes — as the hand that opened it there expects
function pullDown(m, close, when = () => true) {
  let from = null, d = 0;
  m.addEventListener('touchstart', (e) => { const t = e.touches[0]; from = e.touches.length === 1 && m.scrollTop <= 0 && t.clientY < m.getBoundingClientRect().top + 56 && getSelection().isCollapsed && when() ? t.clientY : null; d = 0; }, { passive: true });
  m.addEventListener('touchmove', (e) => {
    if (from === null) return;
    d = Math.max(0, e.touches[0].clientY - from);
    if (d > 4) { e.preventDefault(); m.style.transition = 'none'; m.style.transform = `translateY(${d}px)`; }
  }, { passive: false });
  const end = (e) => { if (from === null) return; from = null; m.style.transition = ''; if (d > 80 && e.type === 'touchend') close(); else m.style.transform = ''; };
  for (const t of ['touchend', 'touchcancel']) m.addEventListener(t, end);
}
function menu(rect, items, current, head, kind = '') {
  return new Promise((resolve) => {
    closeMenus();
    const from = document.activeElement;
    const sheetLike = innerWidth < 700 && matchMedia('(pointer: coarse)').matches;
    const isOn = (k) => (Array.isArray(current) ? current.includes(k) : k === current);   // (an order and a view: both said)
    const row = ([k, label, cls]) => (k === '-' ? '<hr>' : k === 'marks' ? marksRow(label)
      : `<button type="button" data-k="${k}" class="mi-b ${cls || ''} ${isOn(k) ? 'on' : ''}" role="menuitem">${MI[k] ? `<i class="mi">${MI[k]}</i>` : ''}<span>${esc(label)}</span>${isOn(k) ? `<i class="mi-on">${I.check}</i>` : ''}</button>`);
    const rows = items.map(row).join('');   // (an outline: its way up and back stay over its list)
    const w = el('div', 'menu-wrap' + (sheetLike ? ' as-sheet' : ''), `<div class="menu ${kind}" role="menu" tabindex="-1">${head ? `<div class="menu-h"><b>${esc(head.title)}</b>${head.sub ? `<span>${esc(head.sub)}</span>` : ''}</div>` : ''}${kind === 'outline' ? `<div class="ol-top">${rows.replace('<hr>', '</div><div class="ol-list">')}</div>` : rows}</div>`);
    document.body.appendChild(w);
    const m = $('.menu', w);
    if (!sheetLike) placeMenu(m, rect);
    requestAnimationFrame(() => w.classList.add('in'));
    const done = (v) => {
      document.removeEventListener('keydown', onKey, true); free();
      w.classList.remove('in'); w.classList.add('out');
      setTimeout(() => w.remove(), 140);
      const at = document.activeElement;
      if (from && from !== document.body && from.isConnected && (!at || at === document.body || w.contains(at))) from.focus({ preventScroll: true });
      resolve(v);
    };
    w._close = () => done(null);
    if (sheetLike) pullDown(m, w._close);
    const free = backCloses(w._close);
    const btns = () => [...m.querySelectorAll('.mi-b:not([disabled])')];
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); done(null); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const bs = btns(), i = bs.indexOf(document.activeElement);
        const n = e.key === 'ArrowDown' ? (i + 1) % bs.length : (i <= 0 ? bs.length - 1 : i - 1);
        if (bs[n]) bs[n].focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    $('.mi-b.on', m)?.scrollIntoView({ block: 'nearest' });
    m.focus({ preventScroll: true });
    w.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b || !e.target.closest('.menu')) done(b ? b.dataset.k : null); });
    pressOn(w, done);
  });
}

// a button whose menu is open: lit, and said so, until the menu's choice is dealt with
const lit = (b, p) => { b.setAttribute('aria-expanded', 'true'); return p.finally(() => b.removeAttribute('aria-expanded')); };

/* ================= formats ================= */
function size(b) { if (!b) return '0MB'; if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + 'KB'; if (b < 1024 ** 3) return (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0) + 'MB'; return (b / 1024 ** 3).toFixed(1) + 'GB'; }
function date(t) { if (!t) return ''; const d = new Date(t), n = new Date(); return d.getFullYear() === n.getFullYear() ? `${d.getMonth() + 1}월 ${d.getDate()}일` : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; }
function keepLeft(t) { const d = Math.ceil((t + 7 * 86400e3 - Date.now()) / 86400e3); return d > 1 ? `${d}일 뒤 삭제` : '곧 삭제'; }   // the server keeps the trash for 7 days
function pageOf(s, pages) { const o = Number.isInteger(s.o) ? s.o : null; return o == null ? `${s.page + 1} / ${pages}쪽` : `${s.page + 1 + o >= 1 ? s.page + 1 + o : '표지'} / ${pages + o}쪽`; }   // same numbers as the reader (표지: before the page printed 1)
function ago(t) { if (!t) return ''; const s = (Date.now() - t) / 1000; if (s < 90) return '방금'; if (s < 3600) return Math.round(s / 60) + '분 전'; if (s < 86400) return Math.round(s / 3600) + '시간 전'; if (s < 86400 * 7) return Math.round(s / 86400) + '일 전'; return date(t); }
function stem(n) { return unbidi(n || '').replace(/\.(?:pdf|hwpx?)$/i, ''); }
const isDoc = (f) => /\.hwpx?$/i.test((f && f.name) || '');   // a 한글 file (app-hwp.js), not a paper
// a name kept as 저자_제목 (naming.js), as it is shown: the title, and its author apart from it — on a shelf's row the first
// words of the line under the title, elsewhere a small muted word before it. The underscore is never shown.
// Only when hasAuthor says so and every name before the _ reads as a person's (홍길동, 홍길동·김철수, 홍길동 외); else null and
// the name is shown as it is. The stored name is never changed. A subject or a document named by hand (민법_총칙, 강의안_민법,
// 기말고사_자료, 한국_법제) is no person: 3 syllables (4 with a two-syllable surname), never ending as a subject's or a document's
// word. A name it is unsure of is shown as it is.
const NOT_PERSON = /(법|론|학|안|사|어|례|집|권|편|과|약|가|고사|각론|총칙|강의|자료|정리|판례|연구|메모|발제|개관|요약|문제|답안|과제|노트|필기|시험|기출|논문|조문|원문|본문|문헌|보고서)$/;
// (and the words of the law that read like a 3-syllable name: a party's role, a subject — 채무자_회생법, 공무원_연금법, 임대차_보호)
const NOT_PERSON_WORD = /^(채무자|채권자|소비자|근로자|노동자|사업자|사용자|이용자|피해자|가해자|소유자|보호자|보험자|수급자|수급인|도급인|임차인|임대인|상속인|피상속인|피고인|피의자|변호인|대리인|신청인|청구인|수형자|장애인|공무원|정당성|임대차|하도급|한중일|남북한|정부안|소수자|이주민|부동산|국회법|선거법)$/;
const personLike = (n) => !!n && naming.isSurnameStart(n) && (n.length === 3 || (n.length === 4 && /^(남궁|제갈|선우|독고|황보|사공|서문|동방)/.test(n))) && !NOT_PERSON.test(n) && !NOT_PERSON_WORD.test(n);
// (before a title in words — 김보학_가상 제도의 …, not 민법학_총칙 — a name may end as a subject does; only the subjects' own words are none)
const SUBJECT = /(?:법|법학|론|강의|강의안|초안|자료|정리|판례|연구|메모|발제|개관|요약|문제|답안|과제|노트|필기|시험|기출|논문|조문|원문|본문|문헌|보고서|총칙|각론|고사|사례|판례집)$/;
const titled = (t) => /\s/.test(t) && (t.match(/[가-힣]/g) || []).length >= 10;
function displayName(f) {
  if (isDoc(f)) return null;   // (서면_최종.hwp: no author in it)
  const name = stem(f && f.name);
  const label = /^([^_]{2,20})_(\S.*)$/.exec(name);
  if (label && naming.GENRE.test(label[1].trim())) return { au: label[1].trim(), title: label[2].trim() };   // (발표문_…: what it is, where an author would stand)
  if (/^[^_가-힣]+(?:\s외)?_/.test(name)) {   // an author in another script: Jane Sample, John Sample 외
    const cut = name.indexOf('_'), au = name.slice(0, cut).trim(), p = naming.nameParts(name);
    return p.title && (p.authors || /^\p{Lu}[\p{L}.'’ ·-]+(?:\s외)?$/u.test(au) && /\s/.test(au)) && naming.downloadName(name) === null ? { au, title: name.slice(cut + 1).trim() } : null;
  }
  const cut = name.indexOf('_'), au = name.slice(0, cut).trim(), title = name.slice(cut + 1).trim();
  const people = au.replace(/\s외(?:\s*\d+\s*[인명])?$/, ''), each = people.split(/\s*[·ㆍ,]\s*/).filter(Boolean), abroad = (p) => naming.foreignName(p) || /^\p{Lu}[\p{Script=Latin}.'’ -]+$/u.test(p);
  if (cut > 1 && title && naming.downloadName(name) === null && each.some(abroad) && each.every((p) => abroad(p) || personLike(naming.personName(p))) && (people !== au || each.length > 1 || titled(title))) return { au, title };   // (토마스 바이겐트 외_…, 홍길동·Jane Sample_…)
  if (!hasAuthor(name)) return null;
  const parts = au.split(/[\s·ㆍ,]+/).filter((p) => p && p !== '외' && !/^\d+인$/.test(p));
  if (!title || !parts.length || naming.GENRE.test(au) || !parts.every((p) => { const n = naming.personName(p); return personLike(n) || (titled(title) && !!n && n.length === 3 && naming.isSurnameStart(n) && !SUBJECT.test(n) && !NOT_PERSON_WORD.test(n)); })) return null;   // (발표문_…: a label, no author)
  return { au, title };
}
const bareTitle = (f) => { const s = stem(f && f.name); return /\s/.test(s) || !/[가-힣][_+][가-힣]/.test(s) ? s : s.replace(/[_+]+/g, ' ').trim(); };   // (가상국과_연합의_행정부에_: a download's spaces)
const nameHtml = (f) => { const d = displayName(f); return d ? `<span class="au">${esc(d.au)}</span> ${esc(d.title)}` : esc(bareTitle(f)); };   // (inside a <b>)
const shownName = (f) => { const d = displayName(f); return d ? `${d.au}, ${d.title}` : bareTitle(f); };   // in plain words: a tab, a sheet's line, a copied source
const titleText = (f) => { const d = displayName(f); return (d ? d.title : bareTitle(f)).replace(/(?<=[가-힣])\s?[･・ㆍ‧∙·]\s?(?=[가-힣])/g, '·'); };   // (수사･기소, 형사소송법 · 검찰청법: one middle dot) a shelf row's first line, and
const authorText = (f) => { const d = displayName(f); return d ? d.au : ''; };   // the first words of its second
function rid(n) { const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map((x) => a[x % 36]).join(''); }

// a sheet's word that what it is about is a file here
const hereLine = (f) => (f ? `<p class="pp-here">내 책장에 있습니다 <button type="button" class="btn ghost small" data-open-file="${f.id}" aria-label="책장에서 열기">열기</button></p>` : '');
export { hereLine, asLeft, sameNav, sameChoice, narrowIn, pullDown, applyNav, isStep, isPassed, asAsked, backCloses, afterSheet, isNarrow, stepBack, leaveScreen, stepping, toShelf, narrowedTo, isDoc, onPop, spotTo, spotLeft, scrollBackTo, secScroll, secKey, navNow, navHash, nav, noteScroll, toast, hideToast, sheetRec, placeOf, leaveSheet, reopenSheet, sheet, closeSheet, leaveBeside, promptBox, pubEditSheet, confirmBox, shareKeySheet, MI, marksRow, menu, lit, pressOn, placeMenu, menuAt, closeMenus, onMenuPop, size, date, keepLeft, pageOf, ago, stem, nameHtml, shownName, titleText, authorText, rid };
