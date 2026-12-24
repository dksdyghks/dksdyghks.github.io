// 책장 (app.js's part): the app's frame (renderShell) — the rail, the bars, the menus
import { shared, bulk, $, esc, noNet, unreached, offline, S, I, APP_NAME, VIEWS, isSrc, srcLast, srcSwitch, liveFiles, folderById, childFolders } from './app.js';
import { imeWhole, IME_PAUSE } from './naming.js';
import { inSubtree } from './app-prefs.js';
import { lastPointer } from './app-move.js';
import { folderDrag, eatClick } from './app-folders.js';
import { shelfMenu, paperDrag } from './app-desk.js';
import { paint, setText, setAttr, narrow, render } from './app-draw.js';
import { showEvidence } from './app-memos.js';
import { tabsPanel } from './app-shelf.js';
import { fgWait } from './app-tables.js';
import { onContentClick, startSelect, onTools, fileMenu, folderMenu } from './app-list.js';
import { fileKinds, takeDrops, uploadBox, upload } from './app-upload.js';
import { saveFile } from './app-share.js';
import { settings } from './app-settings.js';
import { stepsHtml, onStep } from './app-steps.js';
import { onSwitch } from './app-bills.js';
import { floatOn } from './app-outline.js';
import { spotTo, scrollBackTo, secScroll, secKey, nav, noteScroll, backCloses, toast, confirmBox, menuAt, size } from './app-ui.js';
function renderShell() {
  for (const x of [...document.body.children]) if (!x.matches('.lock-wrap')) x.remove();   // (the lock stays over what is drawn while the PIN is typed)
  document.body.insertAdjacentHTML('afterbegin', `
  <div class="app">
    <aside class="rail">
      <div class="brand"><span class="brand-mark"></span><b>${esc(APP_NAME)}</b><button type="button" class="ib rail-fold" aria-label="메뉴 접기" title="메뉴 접기">${FOLD_ICO}</button></div>
      <button class="btn primary up-btn" title="파일 올리기">${I.up}<span>파일 올리기</span></button>
      <nav class="views" aria-label="메뉴">${VIEWS.map(([k, ico, t]) => `
        <button data-view="${k}" title="${t}">${I[ico]}<span>${t}</span>${k === 'home' ? '<em class="nv-c" aria-hidden="true"></em>' : ''}</button>`).join('')}
        <button type="button" data-evidence title="근거함">${EVID_ICO}<span>근거함</span></button>
      </nav>
      <div class="tree-h">폴더</div>
      <div class="tree"></div>
      <div class="rail-foot">
        <p class="usage" hidden></p>
        <div class="foot-row"><button class="settings-btn" title="설정">${I.gear}<span>설정</span></button><button class="trash-btn" aria-label="휴지통" title="휴지통">${I.trash}<span>휴지통</span></button></div>
      </div>
    </aside>
    <div class="scrim"></div>
    <main class="main">
      <header class="bar">
        <button class="ib menu-btn" aria-label="폴더 · 휴지통 · 설정">${I.menu}</button>
        <nav class="crumbs" aria-label="지금 보는 곳"></nav>
        ${srcSwitch()}
        ${stepsHtml()}
        <button class="tabs-btn" hidden></button>
        <div class="toolrow"><div class="tools"></div><label class="find">${I.search}<input type="search" placeholder="제목과 본문 검색" enterkeyhint="search" autocomplete="off"></label></div>
      </header>
      <div class="offline" hidden></div>
      <section class="content"></section>
    </main>
    <nav class="tabbar" aria-label="메뉴">${VIEWS.map(([k, ico, t]) => `<button type="button" data-view="${k}">${I[ico]}<span>${t}</span></button>`).join('')}<button type="button" data-evidence>${EVID_ICO}<span>근거함</span></button></nav>
    <div class="uploads" hidden></div>
    <div class="bulk" hidden></div>
    <div class="toast" hidden></div>
    <input type="file" class="file-in" accept="${fileKinds()}" multiple hidden>
    <input type="file" class="dir-in" webkitdirectory multiple hidden>
  </div>`);
  const app = $('.app');
  floatOn(app, $('.content'));
  $('.up-btn').onclick = () => uploadBox();
  $('.file-in').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) upload(fs); closeRail(); };
  $('.dir-in').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) upload(fs); else toast('그 폴더에 PDF나 한글 파일이 없습니다'); closeRail(); };
  // a menu (책장 · 자료 검색 · 메모, or 휴지통): each comes back scrolled where it was left
  const goView = (kind) => { if(kind==='memos')shared.memoSnapshotDirty=true; noteScroll(); clearTimeout(S.qT); clearTimeout(S.sugT); S.view = { kind, folder: null }; S.q = ''; $('.find input').value = ''; S.select = null; render(); closeRail(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); };
  // (근거함 is a window over whatever is shown, not a screen)
  $('.views').onclick = $('.tabbar').onclick = (e) => { if (e.target.closest('[data-evidence]')) { closeRail(); showEvidence(); return; } const b = e.target.closest('[data-view]'); if (!b) return; const c = $('.content'), v = b.dataset.view, here = !S.q && !S.view.folder && (v === 'find' ? isSrc(S.view.kind) : S.view.kind === v); if (here && (c.scrollTop >= 4 || v === 'find')) { closeRail(); if (c.scrollTop < 4) $('.law-find input', c)?.focus(); else spotTo(c, 0); } else goView(b.dataset.view === 'find' ? srcLast : b.dataset.view); };   // (the menu one is in, again: up to its top, 이전 comes back down; 검색 at its top: into its box)
  $('.tree').onclick = (e) => { const b = e.target.closest('[data-folder]'); if (!b) return; noteScroll(); S.view = { kind: 'home', folder: b.dataset.folder }; S.q = ''; $('.find input').value = ''; S.select = null; render(); closeRail(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); };
  $('.tree').addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-folder]'); if (!b || !/mouse|key/.test(lastPointer)) return; e.preventDefault(); folderMenu(b.dataset.folder, menuAt(e, lastPointer === 'key')); });
  $('.settings-btn').onclick = () => { closeRail(); settings(); };
  $('.src-sw').onclick = onSwitch;
  $('.pagers').onclick = onStep;
  $('.tabs-btn').onclick = (e) => tabsPanel(e.currentTarget);
  $('.trash-btn').onclick = () => goView('trash');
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
  const fin = $('.find input');
  // 찾기 asks once the typing has stood 200 ms — never for a syllable still being put together (선ㄱ), and never again for
  // what is asked already (a space after it, a letter typed and taken back). A Mac's, an iPad's or an iPhone's Korean
  // keyboard keeps the last syllable open until the next key: 선거 left standing (whole syllables, no bare ㄱ) is asked
  // after a longer pause, as it was before
  let finIme = false;
  const finAsk = (ms = 200) => { clearTimeout(S.qT); S.qT = setTimeout(() => { if (finIme && !imeWhole(fin.value)) return; const v = fin.value.trim(); if (v === S.q) return; S.q = v; render(); }, ms); };
  fin.addEventListener('compositionstart', () => { finIme = true; clearTimeout(S.qT); });
  fin.addEventListener('compositionend', () => { finIme = false; finAsk(); });
  fin.addEventListener('blur', () => { if (finIme) { finIme = false; finAsk(); } });
  fin.addEventListener('input', (e) => { if (e.isComposing || finIme) { if (imeWhole(fin.value)) finAsk(IME_PAUSE); else clearTimeout(S.qT); return; } finAsk(); });
  fin.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) { if (!fin.value) fin.blur(); clearTimeout(S.qT); fin.value = ''; if (S.q) { S.q = ''; render(); } } });
  $('.content').addEventListener('click', onContentClick);
  $('.content').addEventListener('keydown', (e) => {   // a paper's (or folder's) name, reached with Tab: Enter or Space opens it
    const m = e.target.closest && (e.target.closest('.row .sub-chk[role="button"]') || e.target.closest('.row .meta[role="button"]'));   // (and 확인 필요 its sheet)
    if (!m || m !== e.target || (e.key !== 'Enter' && e.key !== ' ') || e.isComposing) return;
    e.preventDefault(); if (!e.repeat) m.click();   // (Enter held down in the box of a new name must not go on to open what has the name)
  });
  $('.crumbs').onclick = (e) => { const b = e.target.closest('[data-folder]'); if (b) { noteScroll(); S.view = { kind: 'home', folder: b.dataset.folder || null }; S.select = null; render(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); } };
  $('.tools').onclick = onTools;
  bulk.init({ S, liveFiles, childFolders, folderById, inSubtree, narrow, noNet, unreached, offline, fgWait, toast, confirmBox, saveFile, size, paint, setText, esc, I });   // (모두 저장)
  takeDrops();   // (files dropped, or pasted, anywhere on the window)
  folderDrag($('.content'));   // (a folder's icon under a resting finger is lifted, to be dragged)
  paperDrag($('.content'));   // (papers are carried to a folder, by the mouse alone)
  let lp = null, rest = null, rested = false;   // a finger resting on a row picks it: after 550 ms, or once the browser asks for a menu (Android), which is not opened
  $('.content').addEventListener('pointerdown', (e) => { rested = false; const row = e.target.closest('.row[data-file], .row[data-fid]'); if (!row || e.pointerType === 'mouse' || row.closest('.fgrid') && !S.select) return; rest = () => { clearTimeout(lp); lp = null; rested = true; startSelect(row.dataset.file ? { file: row.dataset.file } : { folder: row.dataset.fid }); }; lp = setTimeout(rest, 550); });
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
const EVID_ICO = '<svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>';
function closeRail() { const a = $('.app'); if (a) a.classList.remove('rail-open'); }

export { renderShell, closeRail };
