// 책장 (app.js's part): the app's frame (renderShell) — the rail, the bars, the menus
import { shared, bulk, $, esc, noNet, unreached, offline, S, I, APP_NAME, VIEWS, TABS, srcLast, liveFiles, folderById, childFolders } from './app.js';
import { inSubtree } from './app-prefs.js';
import { paint, setText, setAttr, narrow, render } from './app-draw.js';
import { showEvidence } from './app-memos.js';
import { tabsPanel } from './app-shelf.js';
import { fgWait } from './app-tables.js';
import { onContentClick, startSelect, onTools, fileMenu, folderMenu } from './app-list.js';
import { filesFromDrop, uploadBox, upload } from './app-upload.js';
import { saveFile } from './app-share.js';
import { isApp, INSTALL_ICO, installApp, settings } from './app-settings.js';
import { scrollBackTo, secScroll, secKey, nav, noteScroll, toast, confirmBox, size } from './app-ui.js';
function renderShell() {
  document.body.innerHTML = `
  <div class="app">
    <aside class="rail">
      <div class="brand"><span class="brand-mark"></span><b>${esc(APP_NAME)}</b><button type="button" class="ib rail-fold" aria-label="메뉴 접기" title="메뉴 접기">${FOLD_ICO}</button></div>
      <button class="btn primary up-btn">${I.up}<span>PDF 올리기</span></button>
      <nav class="views" aria-label="메뉴">${VIEWS.map(([k, ico, t]) => `
        <button data-view="${k}">${I[ico]}<span>${t}</span>${k === 'home' ? '<em class="nv-c" aria-hidden="true"></em>' : ''}</button>`).join('')}
        <button type="button" data-evidence>${EVID_ICO}<span>근거함</span></button>
      </nav>
      <div class="tree-h">폴더</div>
      <div class="tree"></div>
      <div class="rail-foot">
        <div class="usage"><div class="usage-t"></div><div class="usage-bar"><i></i></div><div class="usage-d"></div></div>
        <button type="button" class="install-btn" ${isApp() ? 'hidden' : ''}>${INSTALL_ICO}<span>앱으로 설치</span></button>
        <div class="foot-row"><button class="settings-btn">${I.gear}<span>설정</span></button><button class="trash-btn" aria-label="휴지통">${I.trash}<span>휴지통</span></button></div>
      </div>
    </aside>
    <div class="scrim"></div>
    <main class="main">
      <header class="bar">
        <button class="ib menu-btn" aria-label="폴더 · 휴지통 · 설정">${I.menu}</button>
        <nav class="crumbs" aria-label="지금 보는 곳"></nav>
        <nav class="topnav" aria-label="메뉴">${VIEWS.map(([k, ico, t]) => `<button data-view="${k}">${I[ico]}<span>${t}</span></button>`).join('')}</nav>
        <button class="tabs-btn" hidden></button>
      </header>
      <div class="toolrow"><div class="tools"></div><label class="find">${I.search}<input type="search" placeholder="제목과 본문에서 찾기" enterkeyhint="search" autocomplete="off"></label></div>
      <div class="offline" hidden>인터넷에 연결되어 있지 않습니다 · 이 기기에 받아 둔 파일만 열 수 있습니다</div>
      <section class="content"></section>
    </main>
    <nav class="tabbar" aria-label="메뉴">${TABS.map(([k, ico, t]) => `<button type="button" data-view="${k}">${I[ico]}<span>${t}</span></button>`).join('')}<button type="button" data-evidence>${EVID_ICO}<span>근거함</span></button></nav>
    <div class="uploads" hidden></div>
    <div class="bulk" hidden></div>
    <div class="toast" hidden></div>
    <input type="file" class="file-in" accept="application/pdf,.pdf" multiple hidden>
    <input type="file" class="dir-in" webkitdirectory multiple hidden>
  </div>`;
  const app = $('.app');
  $('.up-btn').onclick = () => uploadBox();
  $('.file-in').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) upload(fs); closeRail(); };
  $('.dir-in').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) upload(fs); else toast('그 폴더에 PDF가 없습니다'); closeRail(); };
  // a menu (책장 · 논문 · 판례 · 법령 · 다듬기, or 휴지통): each comes back scrolled where it was left
  const goView = (kind) => { if(kind==='memos')shared.memoSnapshotDirty=true; noteScroll(); clearTimeout(S.qT); clearTimeout(S.sugT); S.view = { kind, folder: null }; S.q = ''; $('.find input').value = ''; S.select = null; render(); closeRail(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); };
  // (근거함 is a window over whatever is shown, not a screen: the same one 연구 메모's 근거함 button opens)
  $('.views').onclick = $('.topnav').onclick = $('.tabbar').onclick = (e) => { if (e.target.closest('[data-evidence]')) { closeRail(); showEvidence(); return; } const b = e.target.closest('[data-view]'); if (b) goView(b.dataset.view === 'find' ? srcLast : b.dataset.view); };
  $('.tree').onclick = (e) => { const b = e.target.closest('[data-folder]'); if (!b) return; noteScroll(); S.view = { kind: 'home', folder: b.dataset.folder }; S.q = ''; $('.find input').value = ''; S.select = null; render(); closeRail(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); };
  $('.settings-btn').onclick = () => { closeRail(); settings(); };
  $('.install-btn').onclick = () => { closeRail(); installApp(); };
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
  fin.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) { clearTimeout(S.qT); fin.value = ''; if (S.q) { S.q = ''; render(); } } });
  $('.content').addEventListener('click', onContentClick);
  $('.content').addEventListener('keydown', (e) => {   // a paper's (or folder's) name, reached with Tab: Enter or Space opens it
    const m = e.target.closest && (e.target.closest('.row .sub-chk[role="button"]') || e.target.closest('.row .meta[role="button"]'));   // (and 확인 필요 its sheet)
    if (!m || m !== e.target || (e.key !== 'Enter' && e.key !== ' ') || e.isComposing) return;
    e.preventDefault(); m.click();
  });
  $('.crumbs').onclick = (e) => { const b = e.target.closest('[data-folder]'); if (b) { noteScroll(); S.view = { kind: 'home', folder: b.dataset.folder || null }; S.select = null; render(); nav(); scrollBackTo(secScroll.get(secKey()) || 0); } };
  $('.tools').onclick = onTools;
  bulk.init({ S, liveFiles, childFolders, folderById, inSubtree, narrow, noNet, unreached, offline, fgWait, toast, confirmBox, saveFile, size, paint, setText, esc, I });   // (모두 저장)
  // drop PDFs anywhere on the library to upload them into the folder being shown
  const main = $('.main');
  main.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); main.classList.add('drop'); } });
  main.addEventListener('dragleave', (e) => { if (e.target === main || !main.contains(e.relatedTarget)) main.classList.remove('drop'); });
  main.addEventListener('drop', (e) => { e.preventDefault(); main.classList.remove('drop'); filesFromDrop(e.dataTransfer).then((fs) => { if (fs.length) upload(fs); }); });
  let lp = null;   // a long press on a row starts selecting
  $('.content').addEventListener('pointerdown', (e) => { const row = e.target.closest('.row[data-file], .row[data-fid]'); if (!row || e.pointerType === 'mouse') return; lp = setTimeout(() => { lp = null; pressedAt = Date.now(); startSelect(row.dataset.file ? { file: row.dataset.file } : { folder: row.dataset.fid }); }, 550); });
  for (const t of ['pointerup', 'pointercancel', 'pointermove']) $('.content').addEventListener(t, (e) => { if (lp && (t !== 'pointermove' || Math.abs(e.movementY) > 3)) { clearTimeout(lp); lp = null; } });
  $('.content').addEventListener('contextmenu', (e) => { const row = e.target.closest('.row[data-file], .row[data-fid]'); if (!row) return; e.preventDefault(); row.dataset.file ? fileMenu(row.dataset.file, e.clientX, e.clientY) : folderMenu(row.dataset.fid, e.clientX, e.clientY); });
}
const railWide = matchMedia('(min-width: 1181px)'), railMid = matchMedia('(min-width: 700px) and (max-width: 1180px)');
function railSync() {
  const app = $('.app'), b = app && $('.rail .rail-fold', app); if (!b) return;
  const mini = railWide.matches ? app.classList.contains('rail-folded') : railMid.matches && !app.classList.contains('rail-open');
  if (app.classList.contains('rail-mini') !== mini) app.classList.toggle('rail-mini', mini);
  const t = mini ? '메뉴 펴기' : '메뉴 접기';
  setAttr(b, 'aria-label', t); setAttr(b, 'title', t); setAttr(b, 'aria-expanded', String(!mini));
}
for (const mq of [railWide, railMid]) mq.addEventListener && mq.addEventListener('change', () => { closeRail(); railSync(); });
const FOLD_ICO = '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9.5 5v14"/></svg>';
const EVID_ICO = '<svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>';
function closeRail() { const a = $('.app'); if (a) a.classList.remove('rail-open'); }
// a word being typed in Hangul whose syllables are whole (선거 — not 선ㄱ, a bare jamo): fit to be asked while its last
// syllable is still open (a Mac's, an iPad's, an iPhone's Korean keyboard keeps it open until the next key)
const imeWhole = (v) => !!String(v || '').trim() && !/[\u1100-\u11FF\u3131-\u318E\uA960-\uA97F\uD7B0-\uD7FF]/.test(v);
const IME_PAUSE = 600;

let pressedAt = 0;
export { renderShell, closeRail, imeWhole, pressedAt };
