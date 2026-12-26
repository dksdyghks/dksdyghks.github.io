// 책장 (app.js's part): the stable-drawing contract, render(), and the one door to labnext.js
import * as api from './api.js';
import * as store from './store.js';
import { cases, laws, write, $, S, I, ROOM, isSrc, lockShown, liveFiles, folderPath, folderGone, queueDrafts } from './app.js';
import { showEvidence } from './app-memos.js';
import { readMemos } from './app-memo-store.js';
import { renderMemoView } from './app-memo-view.js';
import { renderTabsBtn, renderTree, renderUsage, renderHead, renderFolder, renderTrash, atticLoad, atticPaint } from './app-shelf.js';
import { renderSearch } from './app-search.js';
import { paperKey, renderPapers } from './app-papers-find.js';
import { lawView, lawDrawn, syncFind, renderLaw } from './app-law-screens.js';
import { copyText, textOf } from './app-tables.js';
import { lazyThumbs } from './app-list.js';
import { openFile, openFrom } from './app-reading.js';
import { saveFile } from './app-share.js';
import { backCloses, confirmBox, navNow, toast } from './app-ui.js';
/* ---------- the stable-drawing contract ----------
   1. Only what changed is drawn: every region goes through paint (the same HTML again changes nothing), every list through
      patchList (a row whose HTML is the same stays the very node it was: its cover is not decoded again, the focus in it
      stays, a finger on it keeps its tap).
   2. A redraw nobody asked for (another device's change, a paper's line filled in, a paper kept on this device) is one per
      frame at most, and waits while a finger or the mouse is down on the list or a Hangul syllable is being put together —
      it comes just after. */
let pressing = false, bgWaiting = false, bgRaf = 0, imeOn = false;
function renderBg() {
  if (pressing || imeOn) { bgWaiting = true; return; }
  if (bgRaf) return;
  bgRaf = requestAnimationFrame(() => {
    bgRaf = 0;
    if (pressing || imeOn) { bgWaiting = true; return; }
    if (!S.reader) render();
  });
}
const bgAfter = (ms) => { if (!bgWaiting) return; bgWaiting = false; setTimeout(() => { if (!S.reader) renderBg(); }, ms); };
document.addEventListener('pointerdown', (e) => { if (e.target && e.target.closest && e.target.closest('.content, .bar, .rail, .tabbar')) pressing = true; }, { capture: true, passive: true });
['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => {
  if (!pressing) return;
  pressing = false;
  bgAfter(350);   // after the tap's own click
}, { capture: true, passive: true }));
// (a press whose end this page never hears — the window left mid-press for another app, a system sheet, a call — is over)
const pressLost = () => { if (!pressing) return; pressing = false; bgAfter(60); };
window.addEventListener('blur', pressLost);
document.addEventListener('visibilitychange', () => { if (document.hidden) pressLost(); });
// (a word still being put together — 선ㄱ on the way to 선거 — is not a question yet, and nothing is drawn under it)
document.addEventListener('compositionstart', () => { imeOn = true; }, true);
document.addEventListener('compositionend', () => { imeOn = false; bgAfter(60); }, true);
document.addEventListener('focusout', () => { if (imeOn) { imeOn = false; bgAfter(60); } }, true);
// a region drawn again exactly as it is stays as it is (nothing replaced under a finger, no flicker of its pictures)
function paint(c, html) {
  if (c._html === html && c._first !== undefined && c._first === c.firstElementChild && (!c._first || c._first.isConnected)) return false;
  c.innerHTML = html; c._html = html; c._first = c.firstElementChild;
  return true;
}
/* WebKit lays what is put into a size container (.main) out in a second pass. Between the two the page is short, and its scroller is
   moved up and left there (더 보기 pressed, a paper picked: at the top again). A strut as tall as the page holds it meanwhile
   (.content::after), measured anew whenever a part of it takes another height; Chromium and Firefox need none */
function strut(c) {
  if (CSS.supports('overflow-anchor', 'auto')) return;
  const tall = (h) => c.style.setProperty('--page', h + 'px'), sized = new ResizeObserver(() => { tall(0); tall(c.scrollHeight); });
  new MutationObserver(() => { sized.disconnect(); for (const x of [c, ...c.children]) sized.observe(x); }).observe(c, { childList: true });
}
const setText = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
const setAttr = (e, k, v) => { if (!e) return; if (v == null) { if (e.hasAttribute(k)) e.removeAttribute(k); } else if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
const tpl = document.createElement('template');
const nodeOf = (html) => { tpl.innerHTML = html.trim(); const n = tpl.content.firstElementChild; tpl.innerHTML = ''; return n; };
// what has the focus, said so that the same control can be found again in a row drawn anew
function focusKey(row) {
  const a = document.activeElement;
  if (!a || !row.contains(a)) return null;
  for (const k of ['menu', 'fmenu', 'open', 'ck', 'restore', 'purge', 'caseOpen', 'courtOpen', 'holding', 'pr', 'kci']) if (a.dataset && a.dataset[k] !== undefined) return `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${CSS.escape(a.dataset[k])}"]`;
  if (a.classList.contains('meta')) return '.meta';
  return a === row ? ':scope' : null;
}
/* A keyed list: items in order, each with its key and its HTML. A row whose key and HTML are as drawn is kept as it is (only
   moved when the order changed); a row with new HTML is replaced in its place; a new key is put in; what is gone goes. The
   focus inside a replaced row goes to the same control in the new one. Returns how many rows were written. */
function patchList(list, items, keyFn, htmlFn) {
  const old = new Map();
  for (const ch of [...list.children]) { if (ch._key != null && !old.has(ch._key)) old.set(ch._key, ch); else ch.remove(); }
  let prev = null, wrote = 0;
  for (const it of items) {
    const k = keyFn(it), h = htmlFn(it);
    let n = old.get(k);
    if (n) old.delete(k);
    if (n && n._html !== h) {
      const fk = focusKey(n), m = nodeOf(h);
      if (n.style.gridArea) m.style.gridArea = n.style.gridArea;   // (a folder in its cell: the grid a row shorter for a moment, the shelf would scroll up)
      n.replaceWith(m); n = m; wrote++;
      if (fk) { const t = fk === ':scope' ? n : n.querySelector(fk); if (t && t.focus) t.focus({ preventScroll: true }); }
    } else if (!n) { n = nodeOf(h); wrote++; }
    if (!n) continue;
    n._key = k; n._html = h;
    const want = prev ? prev.nextSibling : list.firstChild;
    if (n !== want) { const a = document.activeElement, mine = a && n.contains(a); list.insertBefore(n, want); if (mine) a.focus({ preventScroll: true }); }   // (moved in the page, a node loses the focus: a new name takes another place)
    prev = n;
  }
  for (const n of old.values()) { n.remove(); wrote++; }
  return wrote;
}
// a phone (below 700 px): the menus as a bar at the foot, the shelf's tools as two icons beside its search
const phoneMq = matchMedia('(max-width: 699px)');
const narrow = () => phoneMq.matches;
phoneMq.addEventListener && phoneMq.addEventListener('change', () => { if ($('.app') && !S.reader) render(); });
let pickFree = null;   // (picking: the phone's back ends it)
function render() {
  if (!$('.app')) return;
  if (S.view.kind === 'recent') S.view = { kind: 'home', folder: null };
  // (a folder that went to the trash — on another device, or before a step back to it: the nearest one still there is shown. An
  // empty one in its place would take files that are then nowhere to be seen)
  if (S.view.folder && S.indexKnown && folderGone(S.view.folder)) {
    S.view = { ...S.view, folder: folderPath(S.view.folder).filter((f) => !folderGone(f.id)).at(-1)?.id || null }; S.select = null;
    if (!S.readerId && history.state?.nav) history.replaceState({ ...history.state, nav: navNow() }, '');
  }
  for (const b of document.querySelectorAll('.views [data-view]')) {
    const on = (b.dataset.view === S.view.kind || (b.dataset.view === 'find' && isSrc(S.view.kind))) && !(S.view.kind === 'home' && S.view.folder && !S.q);   // (a search goes over the whole shelf)
    if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
    b.classList.toggle('in', b.dataset.view === S.view.kind && !on);   // (a folder's name is lit in its place; the narrow rail has no names)
    setAttr(b, 'aria-current', on ? 'page' : null);   // (said to a screen reader too)
  }
  // the bar at a phone's foot: 책장 is on in its folders and its search too (they are the shelf's)
  for (const b of document.querySelectorAll('.tabbar [data-view]')) {
    const on = !(draftOver && narrow()) && (b.dataset.view === S.view.kind || (b.dataset.view === 'find' && isSrc(S.view.kind)));
    if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
    setAttr(b, 'aria-current', on ? 'page' : null);
  }
  const app = $('.app');
  if (draftOver?.view !== S.view.kind) draftAway();
  placeWriting();
  for (const b of document.querySelectorAll('[data-writing]')) { b.classList.toggle('on', !!draftOver && narrow()); setAttr(b, 'aria-expanded', String(!!draftOver)); }   // (beside a screen it is open, and the screen is the one that is on)
  setText($('.views .nv-c'), String(liveFiles().length || ''));
  setAttr(app, 'data-view', S.view.kind);
  if (app.classList.contains('phone') !== narrow()) app.classList.toggle('phone', narrow());
  const tb = $('.trash-btn'), tOn = S.view.kind === 'trash';
  if (tb.classList.contains('on') !== tOn) tb.classList.toggle('on', tOn);
  renderTree(); renderUsage(); renderHead(); renderTabsBtn();
  const c = $('.content');
  if (c._staged && !lawView()) {   // (전체, 판례 or 법령 on its way, and another screen asked for: it is given up)
    for (const x of c._staged) x.remove();
    c._staged = null; setAttr(c, 'aria-busy', null);
    for (const x of c.querySelectorAll(':scope > .is-stale')) x.classList.remove('is-stale');
  }
  if (app.classList.contains('picking') !== !!S.select) {
    app.classList.toggle('picking', !!S.select);
    if (pickFree) pickFree();
    pickFree = S.select && backCloses(() => { S.select = null; render(); });
  }
  syncFind();
  if (S.view.kind === 'memos') { renderMemoView(c); return; }
  if (S.q) { renderSearch(c); return; }
  if (lawView()) { const b = c.querySelector(':scope > .law-cols:not(.is-stale):not([hidden]) > .law-body:not(.pp-body)') || c.querySelector(':scope > .law-cols:not(.is-stale) > .law-body:not(.pp-body)'); if (!b || !lawDrawn(b) || !b.querySelector('.law-home, .law-res')) renderLaw(c); else b.querySelector('.of-res .kci-list')?._refreshShelf?.(); return; }   // asked of servers: drawn again only for a new question
  if (S.view.kind === 'papers') {
    const b = c.querySelector(':scope > .law-cols > .pp-body');
    if (!b || b.dataset.ppkey !== paperKey() || !b.querySelector('.pp-home, .pp-res, .pp-kci, .pp-jv')) renderPapers(c);
    else b.querySelector(':scope > .pp-res')?._refreshShelf?.();
    return;
  }
  if (S.view.kind === 'write') { write.show(c, { files: liveFiles, textOf, toast, openFrom }); return; }   // (drawn once: kept as typed while the app redraws)
  if (S.view.kind === 'trash') { renderTrash(c); atticPaint(c); atticLoad(); }
  else renderFolder(c, S.view.folder);
  lazyThumbs();
}
// 원고 without a paper (labnext.js writing): a pane of the app itself — beside what is shown, under it on an upright tablet,
// alone on a phone, where another screen asked for puts it away. close(): closes it; null once it is
let draftOver = null, draftBack = null;
const draftAway = () => { if (draftOver && narrow()) draftOver.close(); };
function draftStands(host, close) {
  if (draftBack) draftBack();
  if (close) $('.app').append(host); else host.remove();
  $('.app').classList.toggle('with-draft', !!close);
  draftOver = close && { close, view: S.view.kind };
  draftBack = close && narrow() ? backCloses(close) : null;
  render();
}
// 원고 is seen only where something is written in it: its places in the menus stand while hasDrafts(). What is known is kept, so
// that the next menu is drawn with it at once; asked again after each round with the server, which brings the drafts of the
// other devices here (app.js syncDraftsNow)
const DRAFTS = 'shelf.drafts:' + ROOM;
let drafts = false;
try { drafts = localStorage.getItem(DRAFTS) === '1'; } catch (e) { /* asked after the first round */ }
const hasDrafts = () => drafts;
async function noteDrafts() {
  const D = await import('./drafts.js').catch(() => null), now = await D?.written(store, ROOM).catch(() => drafts);
  if (!D || now === drafts || (!now && (D.desk.pane || draftOver)) || !$('.app')) return;   // (never from under an open pane)
  drafts = now;
  try { if (now) localStorage.setItem(DRAFTS, '1'); else localStorage.removeItem(DRAFTS); } catch (e) { /* for this window alone */ }
  renderBg();
  if (S.view.kind === 'memos') $('.mm')?._reload?.();   // (쓴 곳, 안 쓴 것)
}
function placeWriting() {
  for (const nav of document.querySelectorAll('.views, .tabbar')) {
    const b = nav.querySelector('[data-writing]');
    if (b && !drafts) b.remove();
    if (!b && drafts) nav.insertAdjacentHTML('beforeend', `<button type="button" data-writing title="원고">${I.polish}<span>원고</span></button>`);
  }
}
/* LABNEXT-HOOK 0/4 — the one door to labnext.js (그때 조문 · 인용한 결정 · 원고 창 · 참고문헌 내보내기): loaded when first used */
const labnext = (fn, ...a) => import('./labnext.js').then((m) => m[fn] && m[fn]({ room: ROOM, store, laws, cases, toast, copyText, saveFile, showEvidence, queueDrafts, cards: async () => (await readMemos(() => {})).cards, narrow, draftStands, confirm: confirmBox, backCloses, menu: () => $('.app').classList.toggle('rail-open'),
  openFile: (id, at) => openFile(id, at || {}), live: () => !lockShown && api.hasToken() && !!$('.app') }, ...a)).catch(() => {});

export { renderBg, paint, strut, setText, setAttr, patchList, narrow, render, draftAway, hasDrafts, noteDrafts, labnext };
