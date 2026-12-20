// 책장 (app.js's part): the stable-drawing contract, render(), and the one door to labnext.js
import * as api from './api.js';
import * as store from './store.js';
import { shared, cases, laws, write, $, S, ROOM, isSrc, noteSrc, lockShown, liveFiles } from './app.js';
import { showEvidence, renderMemoView } from './app-memos.js';
import { renderTabsBtn, renderTree, renderUsage, renderCrumbs, renderTools, renderFolder, renderTrash, atticLoad, atticPaint } from './app-shelf.js';
import { renderSearch } from './app-search.js';
import { paperKey, renderPapers } from './app-papers-find.js';
import { lawView, lawQ, syncFind, renderLaw } from './app-law-screens.js';
import { copyText, textOf } from './app-tables.js';
import { lazyThumbs } from './app-list.js';
import { uploadBox } from './app-upload.js';
import { openFile, openFrom } from './app-reading.js';
import { toast } from './app-ui.js';
// Keep the original controls and listeners. Arrange only the toolbar, once per mounted view.
function layoutMemoTools(c) {
  const view=c.querySelector(':scope > .mn-view');
  if (!view || view.querySelector('.mn-controls')) return;
  const head=view.querySelector('.mn-head'), bar=head.querySelector('.mn-transfer');
  const manage=document.createElement('button'), tools=document.createElement('div');
  manage.type='button';
  manage.className='btn';
  manage.textContent='관리';
  manage.setAttribute('aria-expanded','false');
  manage.setAttribute('aria-controls','mn-tools');
  tools.className='mn-transfer mn-tools';
  tools.id='mn-tools';
  tools.hidden=true;
  tools.append(...bar.querySelectorAll('[data-mn=refresh],[data-mn=backup],[data-mn=restore]'));
  head.after(tools);
  bar.append(manage);
  manage.onclick=()=>{
    tools.hidden=!tools.hidden;
    manage.setAttribute('aria-expanded',String(!tools.hidden));
  };
  const controls=document.createElement('div'), search=view.querySelector('.mn-search');
  controls.className='mn-controls';
  search.before(controls);
  controls.append(search,view.querySelector('.mn-filters'));
  const help=document.createElement('p');
  help.className='mn-guide';
  help.textContent='논문에서 문장을 선택하고 ‘메모’를 누르면 원문과 쪽수가 함께 남습니다.';
  view.querySelector('.mn-results').after(help);
}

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
document.addEventListener('pointerdown', (e) => { if (e.target && e.target.closest && e.target.closest('.content, .toolrow, .bar, .rail, .tabbar')) pressing = true; }, { capture: true, passive: true });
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
      n.replaceWith(m); n = m; wrote++;
      if (fk) { const t = fk === ':scope' ? n : n.querySelector(fk); if (t && t.focus) t.focus({ preventScroll: true }); }
    } else if (!n) { n = nodeOf(h); wrote++; }
    if (!n) continue;
    n._key = k; n._html = h;
    const want = prev ? prev.nextSibling : list.firstChild;
    if (n !== want) list.insertBefore(n, want);
    prev = n;
  }
  for (const n of old.values()) { n.remove(); wrote++; }
  return wrote;
}
// a phone (below 700 px): the menus as a bar at the foot, the shelf's tools as two icons beside its search
const phoneMq = matchMedia('(max-width: 699px)');
const narrow = () => phoneMq.matches;
phoneMq.addEventListener && phoneMq.addEventListener('change', () => { if ($('.app') && !S.reader) render(); });
function render() {
  if (!$('.app')) return;
  if (S.view.kind === 'recent') S.view = { kind: 'home', folder: null };
  for (const b of document.querySelectorAll('.views [data-view], .topnav [data-view]')) {
    const on = !S.q && b.dataset.view === S.view.kind && !(S.view.kind === 'home' && S.view.folder);
    if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
    setAttr(b, 'aria-current', on ? 'page' : null);   // (said to a screen reader too)
  }
  // the bar at a phone's foot: 책장 is on in its folders and its search too (they are the shelf's)
  noteSrc(S.view.kind);
  for (const b of document.querySelectorAll('.tabbar [data-view]')) {
    const on = b.dataset.view === S.view.kind || (b.dataset.view === 'find' && isSrc(S.view.kind));
    if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
    setAttr(b, 'aria-current', on ? 'page' : null);
  }
  const app = $('.app');
  setText($('.views .nv-c'), String(liveFiles().length || ''));
  setAttr(app, 'data-view', S.view.kind);
  if (app.classList.contains('phone') !== narrow()) app.classList.toggle('phone', narrow());
  const tb = $('.trash-btn'), tOn = !S.q && S.view.kind === 'trash';
  if (tb.classList.contains('on') !== tOn) tb.classList.toggle('on', tOn);
  renderTree(); renderUsage(); renderCrumbs(); renderTools(); renderTabsBtn();
  const c = $('.content');
  if (c._staged && !lawView()) {   // (판례 or 법령 on its way, and another screen asked for: it is given up)
    for (const x of c._staged) x.remove();
    c._staged = null; setAttr(c, 'aria-busy', null);
    for (const x of c.querySelectorAll(':scope > .is-stale')) x.classList.remove('is-stale');
  }
  if (c.classList.contains('picking') !== !!S.select) c.classList.toggle('picking', !!S.select);
  syncFind();
  if (S.view.kind === 'memos') { renderMemoView(c); layoutMemoTools(c); return; }
  if (S.q) { renderSearch(c); return; }
  if (lawView()) { const b = c.querySelector(':scope > .law-body:not(.pp-body):not(.is-stale):not([hidden])') || c.querySelector(':scope > .law-body:not(.pp-body):not(.is-stale)'); if (!b || b.dataset.law !== lawQ().trim() || b.dataset.mode !== S.view.kind || !b.querySelector('.law-home, .law-res')) renderLaw(c); return; }   // asked of servers: drawn again only for a new question
  if (S.view.kind === 'papers') {
    const b = c.querySelector(':scope > .pp-body');
    if (!b || b.dataset.ppkey !== paperKey() || !b.querySelector('.pp-home, .pp-res, .pp-kci, .pp-jv')) renderPapers(c);
    else b.querySelector(':scope > .pp-res')?._refreshShelf?.();
    return;
  }
  if (S.view.kind === 'write') { write.show(c, { files: liveFiles, textOf, toast, openFrom }); return; }   // (drawn once: kept as typed while the app redraws)
  if (S.view.kind === 'trash') { renderTrash(c); atticPaint(c); atticLoad(); }
  else renderFolder(c, S.view.folder);
  lazyThumbs();
  if (S.view.kind === 'home' && !S.view.folder && S.indexKnown) labStart(c);   // LABNEXT-HOOK 1/7 (시작하기)
}
/* LABNEXT-HOOK 0/7 — the one door to labnext.js (그때 조문 · 인용 관계 지도 · 내 원고 창 · 참고문헌 내보내기 · 시작하기): loaded when first used */
const labnext = (fn, ...a) => import('./labnext.js').then((m) => m[fn] && m[fn]({ room: ROOM, store, laws, cases, toast, copyText, showEvidence, files: liveFiles, upload: uploadBox,
  openFile: (id, at) => openFile(id, at || {}), live: () => !lockShown && api.hasToken() && !!$('.app') }, ...a)).catch(() => {});
// (시작하기 never weighs on the way in: nothing is loaded for it when it is put away, and the first time only once the shelf has been drawn)
let labStartT = 0;
function labStart(c) {
  try { if (localStorage.getItem('lab-start-hidden:' + ROOM) === '1') return; } catch (e) { return; }
  if (shared.labStartOn) { labnext('home', c); return; }
  clearTimeout(labStartT);
  labStartT = setTimeout(() => { const now = $('.content'); if (!now || S.view.kind !== 'home' || S.view.folder || S.q || S.reader) return; shared.labStartOn = true; labnext('home', now); }, 1500);
}

export { renderBg, paint, setText, setAttr, patchList, narrow, render, labnext };
