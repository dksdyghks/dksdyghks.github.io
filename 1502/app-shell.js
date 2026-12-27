// 책장 (app.js's part): the app's frame (renderShell) — the rail, the bars, the menus
import { shared, bulk, $, esc, noNet, unreached, offline, S, I, APP_NAME, VIEWS, liveFiles, folderById, childFolders } from './app.js';
import { inSubtree } from './app-prefs.js';
import { lastPointer } from './app-move.js';
import { folderDrag, eatClick } from './app-folders.js';
import { shelfMenu, paperDrag } from './app-desk.js';
import { newDoc } from './app-docs.js';
import { fresh as freshMemo } from './app-memo-view.js';
import { paint, setText, setAttr, narrow, render, strut, draftAway } from './app-draw.js';
import { headOn, stopAsking, theBox } from './app-head.js';
import { tabsPanel } from './app-shelf.js';
import { endSearch } from './app-search.js';
import { finePointer } from './app-papers-find.js';
import { fgWait } from './app-tables.js';
import { onContentClick, startSelect, fileMenu, folderMenu } from './app-list.js';
import { fileKinds, takeDrops, uploadBox, upload, renderUploads } from './app-upload.js';
import { saveFile } from './app-share.js';
import { settings, paintSettingsDot } from './app-settings.js';
import { namesOn } from './app-recent.js';
import { floatOn } from './app-outline.js';
import { toList, stepsHtml, onStep } from './app-steps.js';
import { spotTo, scrollBackTo, secScroll, secKey, nav, noteScroll, backCloses, toast, confirmBox, menuAt, size } from './app-ui.js';
// a menu, or a folder of the shelf: each comes back scrolled where it was left
function goTo(kind, folder = null) {
  if (S.q && kind === S.view.kind && !folder) { endSearch(() => S.view.folder && goTo(kind)); return; }
  if (kind === 'memos') shared.memoSnapshotDirty = true;
  draftAway();
  noteScroll(); stopAsking();
  S.view = { kind, folder }; S.q = ''; S.select = null;
  render(); closeRail(); nav(); scrollBackTo(secScroll.get(secKey()) || 0);
}
// a menu pressed. 검색 opens at 전체, from its other tabs too, as 책장 does from a folder. The one that is on: up to its top (이전 comes back down), and at its top into its box — the shelf's by a mouse
// alone, a finger would raise the keyboard.
function onMenu(e) {
  const view = e.target.closest('[data-view]')?.dataset.view, src = view === 'find', kind = src ? 'all' : view, c = $('.content'); if (!view) return;
  closeRail(); draftAway();
  if (S.q || S.view.folder || kind !== S.view.kind) { goTo(kind); return; }
  if (toList()) return;
  if (c.scrollTop >= 4) { spotTo(c, 0); return; }
  if (!src) goTo(kind);
  if (src || finePointer()) theBox()?.focus();
}
function renderShell() {
  for (const x of [...document.body.children]) if (!x.matches('.lock-wrap')) x.remove();   // (the lock stays over what is drawn while the PIN is typed)
  document.body.insertAdjacentHTML('afterbegin', `
  <div class="app">
    <aside class="rail">
      <div class="brand"><span class="brand-mark"></span><b>${esc(APP_NAME)}</b><button type="button" class="ib rail-fold" aria-label="메뉴 접기" title="메뉴 접기">${FOLD_ICO}</button></div>
      <button class="btn primary up-btn"></button>
      <nav class="views" aria-label="메뉴">${VIEWS.map(([k, ico, t]) => `
        <button data-view="${k}" title="${t}">${I[ico]}<span>${t}</span>${k === 'home' ? '<em class="nv-c" aria-hidden="true"></em>' : ''}</button>`).join('')}
      </nav>
      <div class="tree-h">폴더</div>
      <div class="tree"></div>
      <div class="rail-foot">
        <p class="usage" hidden></p>
        <div class="foot-row"><button class="settings-btn" title="설정">${I.gear}<span>설정</span><i class="set-dot" hidden></i></button><button class="trash-btn" aria-label="휴지통" title="휴지통">${I.trash}<span>휴지통</span></button></div>
      </div>
    </aside>
    <div class="scrim"></div>
    <main class="main">
      <header class="bar">
        <button class="ib menu-btn" aria-label="폴더 · 휴지통 · 설정">${I.menu}</button>
        <div class="hd-steps">${stepsHtml()}</div>
        <div class="hd-left"></div>
        <label class="find"${finePointer() ? ' title="검색 · Ctrl+K · /"' : ''}>${I.search}<input type="search" enterkeyhint="search" autocomplete="off" spellcheck="false"><button type="button" class="find-x" aria-label="지우기">${I.close}</button></label>
        <div class="hd-name"></div>
        <button class="tabs-btn" hidden></button>
        <div class="hd-acts"></div>
        <div class="hd-kinds"></div>
        <div class="hd-line"></div>
      </header>
      <section class="content"></section>
      <div class="names" hidden></div>
    </main>
    <nav class="tabbar" aria-label="메뉴">${VIEWS.map(([k, ico, t]) => `<button type="button" data-view="${k}">${I[ico]}<span>${t}</span></button>`).join('')}</nav>
    <div class="offline" hidden></div>
    <div class="uploads" hidden></div>
    <div class="bulk" hidden></div>
    <div class="toast" hidden></div>
    <input type="file" class="file-in" accept="${fileKinds()}" multiple hidden>
    <input type="file" class="dir-in" webkitdirectory multiple hidden>
  </div>`);
  const app = $('.app');
  floatOn(app, $('.content')); strut($('.content'));
  renderUploads();   // (signed in again in the middle of an upload: its rows, with 다시)
  $('.up-btn').onclick = () => (S.view.kind === 'docs' ? newDoc() : S.view.kind === 'memos' ? freshMemo() : uploadBox());
  $('.file-in').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) upload(fs); closeRail(); };
  $('.dir-in').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) upload(fs); else toast('그 폴더에 PDF나 한글 파일이 없습니다'); closeRail(); };
  $('.views').onclick = $('.tabbar').onclick = onMenu;
  $('.tree').onclick = (e) => { const b = e.target.closest('[data-folder]'); if (b) goTo('home', b.dataset.folder); };
  $('.tree').addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-folder]'); if (!b || !/mouse|key/.test(lastPointer)) return; e.preventDefault(); folderMenu(b.dataset.folder, menuAt(e, lastPointer === 'key')); });
  $('.settings-btn').onclick = () => { closeRail(); settings(); };
  paintSettingsDot?.();
  $('.tabs-btn').onclick = (e) => tabsPanel(e.currentTarget);
  $('.trash-btn').onclick = () => goTo('trash');
  $('.hd-steps').onclick = onStep;
  $('.menu-btn').onclick = () => app.classList.toggle('rail-open');
  // the rail folded to its icons (.rail-mini, app.css): the owner's choice on a wide screen (kept on this device); between a
  // phone and that it is folded already, and the same button brings it out over the page, as ≡ does on a phone
  try { if (localStorage.getItem('shelf.railFold') === '1') app.classList.add('rail-folded'); } catch (e) {}
  $('.rail .rail-fold').onclick = () => {
    if (railWide.matches) { const on = !app.classList.contains('rail-folded'); app.classList.toggle('rail-folded', on); try { localStorage.setItem('shelf.railFold', on ? '1' : '0'); } catch (e) {} }
    else app.classList.toggle('rail-open');
  };
  new MutationObserver(railSync).observe(app, { attributes: true, attributeFilter: ['class'] });
  railSync();
  $('.scrim').onclick = closeRail;
  headOn(); namesOn();
  $('.content').addEventListener('click', onContentClick);
  $('.content').addEventListener('keydown', (e) => {   // a paper's (or folder's) name, reached with Tab: Enter or Space opens it
    const m = e.target.closest && (e.target.closest('.row .sub-chk[role="button"]') || e.target.closest('.row .meta[role="button"]'));   // (and 확인 필요 its sheet)
    if (!m || m !== e.target || (e.key !== 'Enter' && e.key !== ' ') || e.isComposing) return;
    e.preventDefault(); if (!e.repeat) m.click();   // (Enter held down in the box of a new name must not go on to open what has the name)
  });
  bulk.init({ S, liveFiles, childFolders, folderById, inSubtree, narrow, noNet, unreached, offline, fgWait, toast, confirmBox, saveFile, size, paint, setText, esc, I });   // (모두 내려받기)
  takeDrops();   // (files dropped, or pasted, anywhere on the window)
  folderDrag($('.content'));   // (a folder's icon under a resting finger is lifted, to be dragged)
  paperDrag($('.content'));   // (papers are carried to a folder, by the mouse alone)
  let lp = null, rest = null, rested = false;   // a finger resting on a row picks it: after 550 ms, or once the browser asks for a menu (Android), which is not opened
  $('.content').addEventListener('pointerdown', (e) => { rested = false; const row = e.target.closest('.row[data-file], .row[data-fid]'); if (!row || S.view.kind === 'docs' || e.pointerType === 'mouse' || row.closest('.fgrid') && !S.select) return; rest = () => { clearTimeout(lp); lp = null; rested = true; startSelect(row.dataset.file ? { file: row.dataset.file } : { folder: row.dataset.fid }); }; lp = setTimeout(rest, 550); });
  for (const t of ['pointerup', 'pointercancel', 'pointermove']) $('.content').addEventListener(t, (e) => { if (rested && t === 'pointerup') eatClick(); if (lp && (t !== 'pointermove' || Math.abs(e.movementY) > 3)) { clearTimeout(lp); lp = null; } });
  $('.content').addEventListener('contextmenu', (e) => { const row = e.target.closest('.row[data-file], .row[data-fid]'); if (!row) { shelfMenu(e); return; } e.preventDefault(); if (lp) rest(); if (rested) return; const at = menuAt(e, lastPointer === 'key'); row.dataset.file ? fileMenu(row.dataset.file, at) : folderMenu(row.dataset.fid, at); });
}
const railWide = matchMedia('(min-width: 1280px)'), railMid = matchMedia('(min-width: 700px) and (max-width: 1279px)');
let railFree = null;   // (the left menu out over the page: the phone's back puts it away)
function railSync() {
  const app = $('.app'), b = app && $('.rail .rail-fold', app); if (!b) return;
  const over = app.classList.contains('rail-open');
  if (over !== !!railFree) { if (railFree) railFree(); railFree = over && backCloses(closeRail); }
  const mini = railWide.matches ? app.classList.contains('rail-folded') : railMid.matches && !app.classList.contains('rail-open');
  if (app.classList.contains('rail-mini') !== mini) app.classList.toggle('rail-mini', mini);
  const t = mini ? '메뉴 펴기' : '메뉴 접기';
  setAttr(b, 'aria-label', t); setAttr(b, 'title', t); setAttr(b, 'aria-expanded', String(!mini));
}
for (const mq of [railWide, railMid]) mq.addEventListener && mq.addEventListener('change', () => { closeRail(); railSync(); });
const FOLD_ICO = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9.5 5v14"/></svg>';
function closeRail() { const a = $('.app'); if (a) a.classList.remove('rail-open'); }

export { renderShell, closeRail, goTo };
