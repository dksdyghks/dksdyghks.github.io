// 책장 (app.js's part): the shelf — tabs, folders, the list's rows, the trash and 보관고
import * as api from './api.js';
import * as store from './store.js';
import { shared, gradeSVG, penDraw, $, esc, el, noNet, unreached, offline, S, I, isSrc, pulling, syncOn, pull, liveFiles, shelfFiles, folderTrashed, fileById, folderById, childFolders, folderPath } from './app.js';
import { ownName, anyMarked, mfOn, mfLabel, inSubtree, mfHtml, setMarkFilter } from './app-prefs.js';
import { paint, setText, setAttr, patchList, narrow, render } from './app-draw.js';
import { boxFor, headFor, lineFor } from './app-head.js';
import { searchFor, endSearch } from './app-search.js';
import { srcHead, paintSteps } from './app-steps.js';
import { drawNow, lazyThumbs, onTools } from './app-list.js';
import { wipTag } from './app-wip.js';
import { keepColors, folderIcon, asIcons, held, spread, holdStill, dotColor } from './app-folders.js';
import { goTo } from './app-shell.js';
import { compareFile, openFile } from './app-reading.js';
import { pageLabel, printedOf } from './app-marks.js';
import { docsHead } from './app-docs.js';
import { memoHead } from './app-memo-view.js';
import { isScan, scanLine } from './app-ocr.js';
import { caseOf, CC, dotted } from './judgment.js';
import { infoOf, paperBits, offerOf, citeOf, citeReady } from './app-paper-info.js';
import { pullDown, isDoc, backCloses, toShelf, toast, MI, placeMenu, size, keepLeft, pageOf, nameHtml, shownName, titleText, authorText } from './app-ui.js';
function renderTabsBtn() {
  pruneTabs();
  const b = $('.tabs-btn'); if (!b) return;
  if (b.hidden !== !S.tabs.length) b.hidden = !S.tabs.length;
  setText(b, String(S.tabs.length));
  setAttr(b, 'aria-label', `열린 문서 ${S.tabs.length}개`); setAttr(b, 'title', '열린 문서');
}
// the papers open as tabs; only the one in front is drawn, the others keep just their place
const MAX_TABS = 8;
const CAP = 5 * 1024 ** 3;   // the server takes PDFs only up to this (its ROOM_CAP)
function pruneTabs() {
  const before = S.tabs.length;
  S.tabs = S.tabs.filter((t) => { const f = fileById(t.id); return f && !f.trashed && !folderTrashed(f.folder); });
  if (S.tabs.length !== before) saveTabs();
}
function saveTabs() { store.put('kv', 'tabs', S.tabs).catch(() => {}); }
// a file on a line that is cut short: a judgment begins with its number there (under a name of the owner's own, that name stands)
function lineName(f, own = shownName) {
  const is = caseOf({ name: f.name });
  return is ? `${is.no} ${is.court === CC ? '헌재' : is.court} ${dotted(is.day)}` : own(f);
}
function tabInfo() { return S.tabs.map((t) => ({ id: t.id, title: lineName(fileById(t.id) || { name: '' }) })); }
function rememberTab() {
  if (!S.reader || !S.readerId) return;
  const t = S.tabs.find((x) => x.id === S.readerId); if (!t) return;
  const c = S.reader.localPlace(); t.page = c.page; t.y = c.y; t.zoom = S.reader.zoom; t.at = Date.now();
  if (c.x == null) delete t.x; else t.x = c.x;
  saveTabs();
}
function addTab(id) {
  let t = S.tabs.find((x) => x.id === id);
  if (!t) {
    if (!S.tabs.length) resumeAgain();   // (no paper was open: a new reading, the 이어 읽기 pill speaks again)
    t = { id, page: null, y: 0, zoom: 1, at: Date.now() };
    S.tabs.push(t);
    while (S.tabs.length > MAX_TABS) { const old = S.tabs.filter((x) => x.id !== id).sort((a, b) => a.at - b.at)[0]; S.tabs = S.tabs.filter((x) => x !== old); }
  }
  t.at = Date.now();
  saveTabs();
  return t;
}
// the tabs in the order the owner dragged them to (kept on this device as the tabs are; the least recently used still goes first
// when there are too many — by when it was last looked at, not by where it stands)
function moveTabs(ids) {
  const by = new Map(S.tabs.map((t) => [t.id, t]));
  const next = ids.map((id) => by.get(id)).filter(Boolean);
  for (const t of S.tabs) if (!next.includes(t)) next.push(t);
  S.tabs = next; saveTabs();
  shared.readerTabsSig = JSON.stringify(tabInfo());
}
function switchTab(id) {
  if (id && id === S.reader?.peer?.o.id) S.reader.swapCompare();   // (it stands beside: the two change places)
  else if (id && id !== S.readerId) openFile(id, { tab: true, replace: true });
}
function closeTab(id) {
  const i = S.tabs.findIndex((x) => x.id === id);
  if (i < 0) { if (id === S.readerId) toShelf(); return; }
  S.tabs.splice(i, 1); saveTabs();
  if (id !== S.readerId) { if (S.reader) S.reader.setTabs(tabInfo()); return; }
  const next = S.tabs[i] || S.tabs[i - 1];
  if (next) openFile(next.id, { tab: true, replace: true, noRemember: true });
  else toShelf();   // the last tab: back to the shelf
}
// the papers left open, newest first: a tap goes back to one, × closes it, 모두 닫기 closes them all (undone from the toast)
function tabsPanel(anchor) {
  document.querySelectorAll('.menu-wrap').forEach((m) => m.remove());
  const list = S.tabs.slice().sort((x, y) => y.at - x.at);
  if (!list.length) return;
  const seen = (id) => id === S.readerId || id === S.reader?.peer?.o.id;
  const where = (t) => {
    const f = fileById(t.id), st = S.state.files[t.id];
    const pg = t.page != null ? t.page : st && !st.done ? st.page : null;
    return [seen(t.id) ? '지금 보는 문서' : '', f && f.pages && pg != null ? pageOf({ page: pg, o: printedOf(t.id) }, f.pages) : ''].filter(Boolean).join(' · ');
  };
  const sheetLike = !anchor || (innerWidth < 700 && matchMedia('(pointer: coarse)').matches);
  const w = el('div', 'menu-wrap tabs-wrap' + (sheetLike ? ' as-sheet' : ''), `<div class="menu tabs-pop" role="dialog" aria-label="열린 문서" tabindex="-1">
    <div class="tp-h"><b>열린 문서</b><span class="tp-n">${list.length}</span><button type="button" class="tp-all">모두 닫기</button></div>
    <ul class="tp-list">${list.map((t) => { const f = fileById(t.id); return `<li class="${seen(t.id) ? 'on' : ''}"><button type="button" class="tp-go" data-go="${t.id}"><span class="thumb" data-thumb="${f && f.thumb ? f.id : ''}">${coverMark(f && f.stars)}</span><span class="tp-m"><b>${f ? nameHtml(f) : ''}</b><small>${esc(where(t))}</small></span></button>${S.reader && !seen(t.id) ? `<button type="button" class="tp-compare" data-compare="${t.id}">나란히</button>` : ''}<button type="button" class="ib tp-x" data-x="${t.id}" aria-label="닫기" title="닫기">${I.close}</button></li>`; }).join('')}</ul></div>`);
  document.body.appendChild(w);
  const m = $('.menu', w);
  if (!sheetLike) placeMenu(m, anchor.getBoundingClientRect());
  lazyThumbs();
  requestAnimationFrame(() => w.classList.add('in'));
  const close = w._close = () => { document.removeEventListener('keydown', onKey, true); free(); w.classList.remove('in'); w.classList.add('out'); setTimeout(() => w.remove(), 140); };
  const free = backCloses(close);
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey, true);
  if (sheetLike) pullDown(m, close);
  m.focus({ preventScroll: true });
  w.addEventListener('click', (e) => {
    if (!e.target.closest('.menu')) { close(); return; }
    const cmp=e.target.closest('[data-compare]');
    if (cmp) { close(); compareFile(cmp.dataset.compare); return; }
    if (e.target.closest('.tp-all')) { close(); closeAllTabs(); return; }
    const x = e.target.closest('[data-x]');
    if (x) {
      const li = x.closest('li'); li.classList.add('going');
      setTimeout(() => { li.remove(); const n = m.querySelectorAll('.tp-list li').length; $('.tp-n', m).textContent = n; if (!n) close(); }, 160);
      closeTab(x.dataset.x);
      if (!S.reader) render();
      return;
    }
    const g = e.target.closest('[data-go]');
    if (g) { close(); if (S.reader) switchTab(g.dataset.go); else openFile(g.dataset.go, { tab: true }); }
  });
}
function closeAllTabs() {
  const before = S.tabs.map((t) => ({ ...t }));
  if (!before.length) return;
  if (S.reader) { S.reader.endCompare?.(); rememberTab(); }
  const kept = S.tabs.map((t) => ({ ...t }));
  S.tabs = []; saveTabs();
  if (S.readerId) toShelf(); else render();
  toast(`열린 문서 ${kept.length}개를 닫았습니다`, 6000, { label: '되돌리기', fn: () => { S.tabs = kept; saveTabs(); if (S.reader) S.reader.setTabs(tabInfo()); render(); } });
}

function renderTree() {
  const box = $('.tree'), up = $('.up-btn'), [icon, does] = S.view.kind === 'docs' ? [I.plus, '새 문서'] : S.view.kind === 'memos' ? [I.plus, '새 메모'] : [I.up, '파일 올리기'];
  paint(up, `${icon}<span>${does}</span>`); setAttr(up, 'title', does);   // (what the column at the left makes: a new document in 문서)
  const walk = (parent, depth) => childFolders(parent).map((f) => `<button data-folder="${f.id}" class="${S.view.kind === 'home' && S.view.folder === f.id && !S.q ? 'on' : ''}" style="--d:${depth}" title="${esc(f.name)}">${I.folder}<span>${esc(f.name)}</span><i class="fd-dot" style="--c:${dotColor(f)}" aria-hidden="true"></i></button>` + (depth < 3 ? walk(f.id, depth + 1) : '')).join('');
  const html = walk(null, 0);
  // (before the shelf is known — a new device's first moments — nothing is said: '폴더가 없습니다' would be a guess)
  paint(box, html || (S.indexKnown ? '<p class="tree-empty">폴더가 없습니다</p>' : ''));
}

// the shelf's size: in the menu only from 90 % full (always in 설정), the menu folded or not
function renderUsage() {
  const used = S.index.files.reduce((s, f) => s + (f.size || 0), 0), near = S.indexKnown && used >= CAP * 0.9, u = $('.usage');
  if (u.hidden === near) u.hidden = !near;
  paint(u, near ? `<span>${size(used)}<i> / ${size(CAP)}</i></span><i> · </i><b>${used >= CAP ? '가득 참' : '거의 참'}</b>` : '');
}

const SORTS = [['added', '최근 올린 순'], ['opened', '최근 읽은 순'], ['published', '발간일순'], ['stars', '★순'], ['name', '이름순']];
const VIEWS2 = [['icon', '아이콘으로 보기', '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>'], ['list', '목록으로 보기', '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>']];
const sortLabel = () => (SORTS.find((x) => x[0] === S.sort) || SORTS[0])[1];
// the papers of the choice: those ticked, and those in a ticked folder
const pickedFiles = () => shelfFiles().filter((f) => S.select.files.has(f.id) || (f.folder && folderPath(f.folder).some((x) => S.select.folders.has(x.id))));
/* ---------- 책장's head (app-head.js) ---------- */
const hdIcon = (t, ico, name) => `<button type="button" class="ib" data-t="${t}" aria-label="${name}" title="${name}">${ico}</button>`;
const selBtn = (t, ico, name, on) => `<button class="btn" data-t="${t}" title="${name}" ${on ? '' : 'disabled'}>${ico}<span>${name}</span></button>`;
const sortBtn = () => hdIcon('sort', I.sort, `정렬: ${sortLabel()}`);
const pickBtn = () => `<button type="button" class="sec-act" data-t="selall">${allPicked() ? '선택 해제' : '전체 선택'}</button>`;
function onShelfHead(e) {
  const on = (q) => e.target.closest(q)?.dataset, to = on('[data-folder]'), mark = on('[data-mf]');
  if (to) goTo('home', to.folder || null); else if (mark) setMarkFilter(mark.mf); else onTools(e);
}
// (its line is the list's to fill; a search has none but, on a phone, 정렬)
const shelfHead = (has) => headFor({ left: '<button data-folder="">책장</button>', press: onShelfHead, line: !S.q ? null : narrow() ? sortBtn() : '', ...has });
// choosing: how many, and what is done with them (a phone: at its foot, in the place of the menus)
function headChoice() {
  const { files, folders } = S.select, n = files.size + folders.size, cite = pickedFiles().some(citeOf);
  citeReady();
  boxFor(null);
  shelfHead({ name: `<b aria-live="polite">${n}개 선택</b>`,
    acts: `${narrow() ? pickBtn() : ''}<span class="sel-acts">${selBtn('move', MI.move, '옮기기', n)}${selBtn('save', MI.save, '내려받기', n)}${selBtn('cite', MI.cite, '인용 복사', cite)}${selBtn('trash', I.trash, '휴지통으로', n)}</span>${hdIcon('endsel', I.close, '선택 끝')}` });
}
// 휴지통: its word on when things go, and 비우기, in its line — only while there is something in it
const binNote = () => [...S.index.files, ...S.index.folders].some((f) => f.trashed) ? '<span class="hint">7일 뒤 자동 삭제</span><button class="btn ghost danger" data-t="empty">휴지통 비우기</button>' : '';
function headTrash() {
  boxFor(null);
  headFor({ press: onTools, left: '<b>휴지통</b>', name: '<b class="hd-self">휴지통</b>', line: binNote() });
}
function renderHead() {
  const kind = S.view.kind;
  if (S.select) headChoice();
  else if (kind === 'trash') headTrash();
  else if (isSrc(kind)) srcHead();
  else if (kind === 'memos') memoHead();
  else if (kind === 'docs') docsHead();
  else if (kind !== 'home') { boxFor(null); headFor({}); }
  else {
    boxFor({ id: 'home', hint: '책장 검색', words: S.q, wait: 200, typing: searchFor, ask: searchFor, clear: endSearch, undo: endSearch });
    shelfHead({ acts: (narrow() ? '' : sortBtn()) + hdIcon('add', I.plus, '새로 만들기') });
  }
  paintSteps();
}

function sorted(files) {
  const opened = (f) => Math.max(S.state.files[f.id]?.at || 0, S.tabs.find((t) => t.id === f.id)?.at || 0);   // (looked at here without a page turned: its tab knows)
  const pub = (f) => infoOf(f)?.date || caseOf(f)?.day || '';
  const by = { added: (a, b) => b.added - a.added, published: (a, b) => (pub(b) > pub(a) ? 1 : pub(b) < pub(a) ? -1 : b.added - a.added), name: (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }), opened: (a, b) => opened(b) - opened(a) || b.added - a.added, stars: (a, b) => gradeRank(b.stars) - gradeRank(a.stars) || b.added - a.added }[S.sort];
  return files.slice().sort(by);
}

// the shelf's list: its heading and its rows, each row kept as it is while it reads the same (patchList). A new device whose
// shelf is not known yet shows grey rows where the papers will be (as many as last time), never '아직 올린 파일이 없습니다'
const LASTN = 'shelf.lastN';
const lastN = () => { try { const n = Number(localStorage.getItem(LASTN)); return n > 0 ? Math.min(n, 14) : 8; } catch (e) { return 8; } };
function noteLastN() { try { localStorage.setItem(LASTN, String(shelfFiles().filter((f) => !f.folder).length + childFolders(null).length)); } catch (e) { /* this time only */ } }
// 이어 읽기, only on the root shelf, in the list's line: the paper last read and not read through, at its place with one press,
// and after it, when two papers were last side by side, both again. Never papers that have been moved to the trash.
// No paper open (every window closed): no pill. Its × hides it for this reading on this device (kept as shelf.resumeOff);
// opening a paper when none is open starts a new reading and the pill speaks again.
const RESUME_OFF = 'shelf.resumeOff';
let resumeOff = false; try { resumeOff = localStorage.getItem(RESUME_OFF) === '1'; } catch (e) { /* this device keeps nothing */ }
function hideResume() {
  resumeOff = true; try { localStorage.setItem(RESUME_OFF, '1'); } catch (e) { /* this time only */ }
  render();
}
function resumeAgain() { if (resumeOff) { resumeOff = false; try { localStorage.removeItem(RESUME_OFF); } catch (e) { /* none kept */ } } }
function readingOn() {
  const files = new Map(shelfFiles().map((f) => [f.id, f])), pos = S.state.files || {}, { a, b } = S.lastPair || {};
  const pair = a?.id && b?.id && a.id !== b.id && files.has(a.id) && files.has(b.id) ? [a, b] : null;
  let id;
  for (const k of files.keys()) if (pos[k]?.at && !pos[k].done && (!id || pos[k].at > pos[id].at)) id = k;
  return id ? { f: files.get(id), at: pos[id], pair } : pair && { f: files.get(a.id), at: a, pair };
}
function readingLine() {
  const on = readingOn(); if (!on || !S.tabs?.length || resumeOff) return '';
  const name = esc(lineName(on.f, titleText)), off = S.select ? ' disabled' : '', pair = on.pair && esc(`나란히: ${on.pair.map((x) => lineName(fileById(x.id), titleText)).join(' · ')}`);
  return `<button type="button" class="hd-read${S.cached.has(on.f.id) ? '' : ' far'}" data-t="readon" title="${name}"${off}><small>이어 읽기</small><b>${name}</b><em>${esc(pageLabel(on.f.id, on.at.page || 0))}</em></button>`
    + `<button type="button" class="hd-readx" data-t="readoff" aria-label="이어 읽기 숨기기" title="이어 읽기 숨기기"${off}>${I.close}</button>`
    + (on.pair ? `<button type="button" class="hd-pair" data-t="readpair" aria-label="${pair}" title="${pair}"${off}>${I.pair}<span>나란히</span></button>` : '');
}
async function readOn(both) {
  const on = readingOn(), open = ({ id, page, y, x, zoom }) => openFile(id, { page: page || 0, y: y || 0, ...(zoom ? { zoom } : {}), ...(Number.isFinite(x) ? { x } : {}), resume: true });
  if (!on || (both && !on.pair)) return;
  if (!both) { open({ id: on.f.id, page: on.at.page, y: on.at.y }); return; }
  const [a, b] = on.pair, rd = await open(a);
  if (rd && !rd.dead && S.reader === rd) await compareFile(b.id, b.page, b, a);
}

function libFrame(c) {
  const f = c._lib;
  if (f && c.firstElementChild === f.grid && f.list.parentNode === c && f.list.nextElementSibling === null) return f;
  c.innerHTML = '<div class="fgrid" hidden></div><div class="list"></div>';
  c._html = null; c._first = undefined;
  const [grid, list] = c.children;
  holdStill(grid);
  return (c._lib = { grid, list });
}
function renderFolder(c, folder) {
  if (held()) return;   // (a folder is being dragged: drawn when it is let go)
  const folders = childFolders(folder), live = shelfFiles();   // (책장은 PDF 참고 자료만: 한글 문서는 문서 탭에)
  const docFiles = liveFiles().filter(isDoc), files = sorted(live.filter((f) => (f.folder ?? null) === (folder ?? null)));
  if (!folders.length && !files.length && !S.indexKnown && !folder) {   // (the shelf not known yet: its shape, in grey)
    const fr = libFrame(c);
    gridShow(fr, false);
    lineFor(listLine(told('전체')).replace('data-t="selall"', 'disabled aria-hidden="true" tabindex="-1"'));   // (its place, not yet its use)
    patchList(fr.list, Array.from({ length: lastN() }, (_, i) => i), (i) => 'sk:' + i, () => '<div class="sk-row" aria-hidden="true"></div>');
    if (!fr.list.classList.contains('sk-list')) fr.list.classList.add('sk-list');
    setAttr(c, 'aria-busy', 'true');
    return;
  }
  setAttr(c, 'aria-busy', null);
  if (c._lib && c._lib.list.classList.contains('sk-list')) c._lib.list.classList.remove('sk-list');
  if (!folders.length && !files.length) {
    const binned = !folder && (S.index.files.some((f) => f.trashed) || S.index.folders.some((f) => f.trashed));   // (all of it put in the trash: said where it is)
    // (a shelf the server has not told of — no answer on a new device — is not called empty)
    const unknown = !folder && S.indexSrc !== 'server' && S.indexSrc !== 'store';
    // (한글 문서만 들어 있는 폴더 — 책장은 PDF 참고 자료만 보여 주니 그렇다고 말하고, 문서로 가는 길을 둔다)
    const docs = docFiles.filter((f) => (folder ? inSubtree(f.folder, folder) : !f.folder)).length;
    lineFor(folder ? listLine(pathHtml(folder, docs ? `문서 ${docs}개` : ''), false) : '');
    const html = `<div class="empty-big">${I.pdf}<p>${docs ? (folder ? '이 폴더에는 한글 문서만 있습니다' : '한글 문서만 있습니다') : folder ? '이 폴더는 비어 있습니다' : binned ? '책장이 비어 있습니다' : unknown ? '책장을 아직 불러오지 못했습니다' : '아직 올린 파일이 없습니다'}</p>${unknown ? '' : docs ? '<p class="sub"><button class="link" data-t="docs">문서에서 보기</button></p>' : `${binned ? '<p class="sub"><button class="link" data-go-trash>휴지통 열기</button></p>' : ''}<p class="sub"><button class="link" data-t="upload">파일 올리기</button></p>`}</div>`;
    paint(c, html); return;
  }
  const fr = libFrame(c);
  // 책장 by mark (★ · △ · ✕): the papers with it from this folder down, one list, each with its folder's name
  const mf = mfOn();
  const says = (count) => (folder ? pathHtml(folder, count) : !mf && readingLine() ? readingLine() + told(count) : told(count));
  if (mf) {
    gridShow(fr, false);
    const hits = sorted(live.filter((f) => mf.test(f) && inSubtree(f.folder, folder)));
    lineFor(listLine(says(`${mfLabel(mf)} · ${hits.length}개`)));
    patchList(fr.list, hits.length ? hits.map((f) => ({ f })) : [{ none: 1 }], (x) => (x.f ? 'f:' + x.f.id : 'mf:none'), (x) => (x.f ? fileRow(x.f, '', true) : `<p class="none">${esc(mf.name())} 표지를 단 논문이 ${folder ? '이 폴더에 ' : ''}없습니다</p>`));
    return;
  }
  lineFor(listLine(says(folder ? `${folders.length + files.length}개` : `전체 ${live.length}개`)));   // (전체: every paper, as the rail counts them)
  const icons = asIcons() && folders.length > 0;
  keepColors();
  if (icons) patchShelfRows(fr.grid, folders, [], live, docFiles);
  patchShelfRows(fr.list, icons ? [] : folders, files, live, docFiles);
  gridShow(fr, icons, files.length > 0);
  if (icons) spread(fr.grid, folder ?? null);
}
// the folders' icons stand above the papers' list (none: the list alone; no papers: no empty card)
function gridShow(fr, on, list = true) {
  if (!on && fr.grid.firstChild) fr.grid.replaceChildren();
  if (fr.grid.hidden === on) fr.grid.hidden = !on;
  if (fr.list.hidden !== (on && !list)) fr.list.hidden = on && !list;
}

const boxes = () => !['trash', 'docs'].includes(S.view.kind);   // rows carry a checkbox here
const allPicked = () => { const all = shownItems(); return !!S.select && all.files.length + all.folders.length > 0 && all.files.every((id) => S.select.files.has(id)) && all.folders.every((id) => S.select.folders.has(id)); };
// the list's line, in the head: what it shows — the folder open, 이어 읽기, how many — and at its right the marks to see by and 전체 선택
// (what this list shows); on a phone 정렬 alone, for which there is no room beside the box (and 필터 끄기 while one mark is seen)
const told = (count) => `<h2 class="sec-h">${esc(count)}</h2>`;
function listLine(says, some = true) {
  if (narrow()) return `${says}${some && mfOn() ? '<button type="button" class="sec-act" data-mf="">필터 끄기</button>' : ''}${sortBtn()}`;
  return says + (some ? `${S.indexKnown && anyMarked() ? mfHtml() : ''}${pickBtn()}` : '');
}
// the folders over it, its own name whole. Each takes what is dropped on it (app-desk.js INTO); a phone shows the one right over it alone
function pathHtml(folder, count) {
  const over = [{ id: '', name: '책장' }, ...folderPath(folder)], own = over.pop();
  const part = (f) => `<button type="button"${f.id ? '' : ' class="top"'} data-folder="${f.id}" title="${esc(f.name)}">${esc(f.name)}</button><i>›</i>`;
  return `<nav class="hd-path" aria-label="지금 보는 폴더"><span>${(narrow() ? over.slice(-1) : over).map(part).join('')}<h2 title="${esc(own.name)}">${esc(own.name)}</h2></span><em>${esc(count)}</em></nav>`;
}
function pickAll(only) {   // everything in this list, or nothing if it already was (only: Ctrl+A, which never lets go)
  const all = shownItems();
  if (allPicked()) { if (only) return; S.select = null; }
  else if (all.files.length + all.folders.length) { const s = S.select ||= { files: new Set(), folders: new Set() }; all.files.forEach((id) => s.files.add(id)); all.folders.forEach((id) => s.folders.add(id)); s.trail = s.run = null; }
  render();
}
const ckBox = (on) => `<button type="button" class="ck" data-ck aria-label="선택" aria-pressed="${on ? 'true' : 'false'}">${I.check}</button>`;
function patchShelfRows(list, folders, files, live, docs = []) {
  // Count direct children once per draw. A search still shows the full size of each matching folder.
  const counts = new Map(), docsIn = new Map();
  if (folders.length) {
    const add = (m, id) => m.set(id, (m.get(id) || 0) + 1);
    for (const f of live) add(counts, f.folder);
    for (const f of docs) add(docsIn, f.folder);   // (한글 문서만 있는 폴더: 그 수를 말한다)
    for (const d of S.index.folders) if (!d.trashed) add(counts, d.parent);
  }
  patchList(list, [...folders.map((d) => ({ d })), ...files.map((f) => ({ f }))], (x) => (x.d ? 'd:' + x.d.id : 'f:' + x.f.id), (x) => (x.d ? folderRow(x.d, counts.get(x.d.id) || 0, docsIn.get(x.d.id) || 0) : fileRow(x.f)));
}
function folderRow(f, n, d = 0) {
  const sel = S.select && S.select.folders.has(f.id);
  return `<div class="row folder ${sel ? 'sel' : ''}" data-fid="${f.id}"><span class="ficon">${folderIcon(f, n || d)}${boxes() ? ckBox(sel) : ''}</span><span class="meta"${S.view.kind === 'trash' ? '' : ' role="button" tabindex="0"'}><b>${esc(f.name)}</b><span class="sub">${wipTag(f, true)}${n ? n + '개' : d ? `문서 ${d}개` : '비어 있음'}</span></span>${S.select ? '' : `<button class="ib more" data-fmenu="${f.id}" aria-label="${esc(f.name)} 메뉴">${I.more}</button>`}</div>`;
}

function fileRow(f, extra = '', showFolder = !!S.q, sub = '') {   // sub: its second line, in the place of the shelf's own
  const s = S.state.files[f.id];
  const sel = S.select && S.select.files.has(f.id);
  const where = showFolder && f.folder ? esc((folderById(f.folder) || {}).name || '') : '';
  return `<div class="row file ${sel ? 'sel' : ''} ${f.stars === -1 ? 'dim' : ''} ${extra ? 'hits' : ''} ${S.cached.has(f.id) || f.fresh ? '' : 'far'}" data-file="${f.id}">
    <span class="thumb${isDoc(f) ? ' th-doc' : ''}" data-thumb="${f.thumb ? f.id : ''}">${coverMark(f.stars, drawNow(f))}${readBar(f, s)}${boxes() ? ckBox(sel) : ''}</span>
    <span class="meta"${S.view.kind === 'trash' ? '' : ' role="button" tabindex="0"'}><b>${esc(titleText(f))}</b><span class="sub">${sub || `${f.stars === -3 && ownName(-3) ? `<span class="mk-done">${gradeSVG(-3)}${esc(ownName(-3))}</span>` : ''}${wipTag(f)}${subBits(f, where)}<span class="ocr-p">${isScan(f) ? scanLine(f) : ''}</span>`}</span>${extra}</span>
    ${S.select ? '' : `<button class="ib more" data-menu="${f.id}" aria-label="${esc(titleText(f))} 메뉴">${I.more}</button>`}</div>`;
}

// the line under a paper's title, in pieces: its author, then where it was published. The journal (and a folder's name) give way with … on a narrow screen, the date never
// does (.row .sub is a flex row; each piece carries its own ' · ' before it)
function subBits(f, where) {
  const b = paperBits(f), out = [], chk = S.view.kind !== 'trash' && !!offerOf(f);
  if (b && chk) b.p = '';   // (' · 권호 확인 필요' says no more than the '확인 필요' at the end)
  const put = (c, h) => out.push(`<span class="${c}">${out.length ? ' · ' : ''}${h}</span>`);
  const au = authorText(f);
  if (au) put('sub-au', esc(au));
  // (a phone: who and when first, the journal with its whole 권호 on a line of its own — never 형사소송 이론과 실… —, or after a date that stands alone)
  const own = narrow() && b && b.j;
  if (b && b.j && !own) put('sub-cut', b.j);
  if (b && b.d) put('sub-keep', b.d + b.p);
  else if (b && b.p) out.push(`<span class="sub-keep">${b.p}</span>`);   // (' · 권호 확인 필요' carries its own dot)
  if (!(b && (b.j || b.d)) && f.pages) put('sub-keep', f.pages + '쪽');
  if (isDoc(f)) { put('sub-keep', /x$/i.test(f.name) ? 'HWPX' : 'HWP'); put('sub-cut', '문서로 이동'); }   // (한글 문서는 문서 탭에 — 누르면 문서로 가서 연다)
  if (where) put('sub-cut', where);
  if (f.pending) put('sub-keep', '정리하는 중');
  // (a name or a line only one witness gave: a small word at the end, the date still in view — none for a confirmed paper)
  if (chk) out.push(`<span class="sub-chk" data-chk="${f.id}" role="button" tabindex="0" title="정보 확인">정보 확인</span>`);
  if (own) out.push(au || chk || f.stars === -3 ? `<span class="sub-jn own">${b.j}</span>` : `<span class="sub-jn">${out.length ? ' · ' : ''}${b.j}</span>`);
  return out.join('');
}

// how far a paper has been read: a thin line along the foot of its cover (none before the first page is left, or once read through)
function readBar(f, s) {
  if (!s || s.done || !f.pages || f.pages < 2 || !(s.page > 0)) return '';
  const p = Math.min(100, Math.max(4, Math.round(100 * (s.page + 1) / f.pages)));
  return `<i class="th-read" style="--p:${p}%" title="${s.page + 1} / ${f.pages}쪽까지 읽음"></i>`;
}
function gradeRank(v) { return v > 0 ? v : v === -3 ? 0.75 : v === -2 ? 0.5 : v === -1 ? -1 : 0; }   // ★★★ ★★ ★ ✓ △ (none) ✕
function coverMark(v, draw = false) { return v ? `<i class="cover-mark" data-g="${v}" aria-label="${v > 0 ? '별 ' + v + '개' : v === -3 ? '체크' : v === -2 ? '세모' : '엑스'}">${draw ? penDraw(v) : gradeSVG(v)}</i>` : ''; }

function shownItems() {   // what the list in view shows (전체 선택 picks these)
  if (S.q) {   // (a paper found by its name and in its text stands there twice)
    const rows = [...document.querySelectorAll('.content > .find-res:not(.is-stale) .row')], ids = (k) => [...new Set(rows.map((r) => r.dataset[k]).filter(Boolean))];
    return { files: ids('file'), folders: ids('fid') };
  }
  const mf = mfOn();
  if (mf) return { files: liveFiles().filter((f) => mf.test(f) && inSubtree(f.folder, S.view.folder)).map((f) => f.id), folders: [] };
  if (S.view.kind === 'home') return { files: shelfFiles().filter((f) => (f.folder ?? null) === (S.view.folder ?? null)).map((f) => f.id), folders: childFolders(S.view.folder).map((f) => f.id) };
  return { files: [], folders: [] };
}
// 휴지통: the day and the minute it went (two files of one name told apart by when they went)
const binnedAt = (t) => { const d = new Date(t), n = new Date(), hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; return d.getFullYear() === n.getFullYear() ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${hm}` : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${hm}`; };
function renderTrash(c) {
  const fs = S.index.folders.filter((f) => f.trashed), files = S.index.files.filter((f) => f.trashed || folderTrashed(f.folder));
  const topFiles = files.filter((f) => f.trashed && !folderTrashed(f.folder));
  if (!fs.length && !topFiles.length) { paint(c, `<div class="empty-big">${I.trash}<p>휴지통이 비어 있습니다</p></div>`); return; }
  paint(c, '<div class="list bin">' +
    fs.map((f) => `<div class="row folder"><span class="ficon">${folderIcon(f, 1)}</span><span class="meta"><b>${esc(f.name)}</b><span class="sub"><span class="sub-keep">${keepLeft(f.trashed)}</span><span class="sub-cut sub-past"> · ${binnedAt(f.trashed)}에 버림</span></span></span><button class="btn small" data-restore-folder="${f.id}">되살리기</button><button class="btn small danger ghost" data-purge-folder="${f.id}">지우기</button></div>`).join('') +
    topFiles.map((f) => `<div class="row file"><span class="thumb${isDoc(f) ? ' th-doc' : ''}" data-thumb="${f.thumb ? f.id : ''}"></span><span class="meta"><b>${nameHtml(f)}</b><span class="sub"><span class="sub-keep">${keepLeft(f.trashed)}</span><span class="sub-cut sub-past"> · ${binnedAt(f.trashed)}에 버림 · ${size(f.size)}</span></span></span><button class="btn small" data-restore="${f.id}">되살리기</button><button class="btn small danger ghost" data-purge="${f.id}">지우기</button></div>`).join('') + '</div>');
}

/* ---------- 보관고: papers deleted for good wait 60 days on the server (under the trash, quietly; none: nothing at all) ----------
   The list is kept here and drawn with the trash at once; it is asked again when the trash is opened (at most once a minute)
   and after a deletion, and its section (at the foot, so nothing above it moves) is drawn again only when it changed. */
let attic = null, atticP = null;
function atticLoad(force) {
  if (atticP) return atticP;
  if (!syncOn || noNet() || (!force && Date.now() - shared.atticAt < 60e3)) return Promise.resolve(attic);
  atticP = (async () => {
    const items = []; let cursor = null, n = 0;
    try { do { const d = await api.attic(cursor); items.push(...((d && d.items) || [])); cursor = d && d.next; } while (cursor && ++n < 20); }
    catch (e) { return attic; }
    shared.atticAt = Date.now();
    const was = JSON.stringify(attic); attic = items;
    if (JSON.stringify(items) !== was && S.view.kind === 'trash' && !S.q) atticPaint($('.content'));
    return attic;
  })().finally(() => { atticP = null; });
  return atticP;
}
function atticLeft(exp) { const d = Math.ceil((exp - Date.now()) / 86400e3); return d > 1 ? `${d}일 뒤 삭제` : '곧 삭제'; }   // (휴지통 keepLeft와 같은 말)
const atticRow = (x) => `<div class="row file attic-row"><span class="meta"><b>${nameHtml(x)}</b><span class="sub"><span class="sub-keep">${atticLeft(x.expires)}</span><span class="sub-cut sub-past"> · ${binnedAt(x.purgedAt)}에 지움 · ${size(x.size)}</span></span></span><button class="btn small ghost" data-attic-back="${x.id}">되살리기</button></div>`;
function atticPaint(c) {
  if (!c || S.view.kind !== 'trash' || S.q) return;
  let sec = c.querySelector(':scope > .attic');
  if (!attic || !attic.length) { if (sec) sec.remove(); return; }
  if (!sec) { sec = el('section', 'attic'); c.appendChild(sec); }
  const open = !!sec.querySelector('details[open]');
  paint(sec, `<details class="attic-fold"><summary><h2 class="sec-h">보관고 · 60일 <small>휴지통에서 지운 파일</small></h2><b class="attic-n">${attic.length}개</b></summary><div class="list">${attic.map(atticRow).join('')}</div></details>`);
  const d = $('details', sec); if (d && open) d.open = true;
}
// one back onto the shelf (its old folder if it is still there): the shelf then comes as any change does (pull)
const atticBusy = new Set();
async function atticBack(id) {
  if (noNet()) { toast(unreached('할 수 있습니다')); return; }
  if (atticBusy.has(id)) return;
  atticBusy.add(id);
  try {
    await api.atticRestore(id);
    attic = (attic || []).filter((x) => x.id !== id); atticPaint($('.content'));
    for (let i = 0; i < 30 && pulling; i++) await new Promise((r) => setTimeout(r, 100));
    await pull();
    toast('책장에 되살렸습니다');
  } catch (e) {
    if (e && e.code === 'exists') toast('같은 파일이 책장이나 휴지통에 있어 되살리지 않았습니다', 5000);
    else if (e && e.code === 'not_found') { toast('이미 되살렸거나 보관 기간이 지났습니다', 4000); atticLoad(true); }
    else toast(offline(e) ? unreached('할 수 있습니다') : '되살리지 못했습니다. 다시 해 주세요', 4200);
  } finally { atticBusy.delete(id); }
}

export { renderTabsBtn, CAP, lineName, tabInfo, rememberTab, addTab, moveTabs, switchTab, closeTab, tabsPanel, renderTree, renderUsage, renderHead, SORTS, VIEWS2, sorted, noteLastN, renderFolder, readOn, hideResume, pickAll, pickedFiles, patchShelfRows, fileRow, hdIcon, told, renderTrash, attic, atticLoad, atticPaint, atticBack };
