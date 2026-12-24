// 책장 (app.js's part): the shelf — tabs, folders, the list's rows, the trash and 보관고
import * as api from './api.js';
import * as store from './store.js';
import { shared, gradeSVG, penDraw, $, esc, el, noNet, unreached, offline, S, I, pulling, syncOn, pull, liveFiles, folderTrashed, fileById, folderById, childFolders, folderPath, isSrc } from './app.js';
import { markName, anyMarked, mfOn, mfLabel, inSubtree, mfHtml } from './app-prefs.js';
import { paint, setAttr, patchList, narrow, render } from './app-draw.js';
import { lawView } from './app-law-screens.js';
import { drawNow, lazyThumbs } from './app-list.js';
import { wipTag } from './app-wip.js';
import { keepColors, folderIcon, asIcons, held, spread, holdStill } from './app-folders.js';
import { compareFile, openFile } from './app-reading.js';
import { pageLabel, printedOf } from './app-marks.js';
import { OCR, needsOcr, isScan } from './app-ocr.js';
import { infoOf, paperBits, offerOf, citeOf, citeReady } from './app-paper-info.js';
import { isDoc, backCloses, toast, MI, size, date, keepLeft, pageOf, stem, nameHtml, shownName, titleText, authorText } from './app-ui.js';
function renderTabsBtn() {
  pruneTabs();
  const b = $('.tabs-btn'); if (!b) return;
  if (b.hidden !== !S.tabs.length) b.hidden = !S.tabs.length;
  if (!S.tabs.length) { if (b._html) { b._html = ''; b.innerHTML = ''; } return; }
  const front = S.tabs.slice().sort((x, y) => y.at - x.at).slice(0, 3);
  const html = `<span class="tb-covers">${front.map((t) => { const f = fileById(t.id); return `<span class="thumb" data-thumb="${f && f.thumb ? f.id : ''}"></span>`; }).join('')}</span><span class="tb-t">열린 문서</span><em>${S.tabs.length}</em>`;
  setAttr(b, 'aria-label', `열린 문서 ${S.tabs.length}개`);
  if (b._html !== html) { b._html = html; b.innerHTML = html; }
}
// the papers open as tabs; only the one in front is drawn, the others keep just their place
const MAX_TABS = 8;
const CAP = 9 * 1024 ** 3;   // the server takes PDFs only up to this, so the shelf never leaves R2's free tier
function pruneTabs() {
  const before = S.tabs.length;
  S.tabs = S.tabs.filter((t) => { const f = fileById(t.id); return f && !f.trashed && !folderTrashed(f.folder); });
  if (S.tabs.length !== before) saveTabs();
}
function saveTabs() { store.put('kv', 'tabs', S.tabs).catch(() => {}); }
function tabInfo() { return S.tabs.map((t) => ({ id: t.id, title: shownName(fileById(t.id) || { name: '' }) })); }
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
function switchTab(id) { if (id && id !== S.readerId) openFile(id, { tab: true, replace: true }); }
function closeTab(id) {
  const i = S.tabs.findIndex((x) => x.id === id);
  if (i < 0) { if (id === S.readerId) history.back(); return; }
  S.tabs.splice(i, 1); saveTabs();
  if (id !== S.readerId) { if (S.reader) S.reader.setTabs(tabInfo()); return; }
  const next = S.tabs[i] || S.tabs[i - 1];
  if (next) openFile(next.id, { tab: true, replace: true, noRemember: true });
  else history.back();   // the last tab: back to the shelf
}
// the papers left open, newest first: a tap goes back to one, × closes it, 모두 닫기 closes them all (undone from the toast)
function tabsSheet() { tabsPanel(null); }
function tabsPanel(anchor) {
  document.querySelectorAll('.menu-wrap').forEach((m) => m.remove());
  const list = S.tabs.slice().sort((x, y) => y.at - x.at);
  if (!list.length) return;
  const where = (t) => {
    const f = fileById(t.id), st = S.state.files[t.id];
    const pg = t.page != null ? t.page : st && !st.done ? st.page : null;
    return [t.id === S.readerId ? '지금 보는 문서' : '', f && f.pages && pg != null ? pageOf({ page: pg, o: printedOf(t.id) }, f.pages) : ''].filter(Boolean).join(' · ');
  };
  const sheetLike = !anchor || (innerWidth < 700 && matchMedia('(pointer: coarse)').matches);
  const w = el('div', 'menu-wrap tabs-wrap' + (sheetLike ? ' as-sheet' : ''), `<div class="menu tabs-pop" role="dialog" aria-label="열린 문서" tabindex="-1">
    <div class="tp-h"><b>열린 문서</b><span class="tp-n">${list.length}</span><button type="button" class="tp-all">모두 닫기</button></div>
    <ul class="tp-list">${list.map((t) => { const f = fileById(t.id); return `<li class="${t.id === S.readerId ? 'on' : ''}"><button type="button" class="tp-go" data-go="${t.id}"><span class="thumb" data-thumb="${f && f.thumb ? f.id : ''}">${coverMark(f && f.stars)}</span><span class="tp-m"><b>${f ? nameHtml(f) : ''}</b><small>${esc(where(t))}</small></span></button>${S.reader && t.id!==S.readerId ? `<button type="button" class="tp-compare" data-compare="${t.id}">비교</button>` : ''}<button type="button" class="ib tp-x" data-x="${t.id}" aria-label="닫기" title="닫기">${I.close}</button></li>`; }).join('')}</ul></div>`);
  document.body.appendChild(w);
  const m = $('.menu', w);
  if (!sheetLike) {
    const r = anchor.getBoundingClientRect(), mw = m.offsetWidth;
    const left = Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw));
    m.style.left = left + 'px'; m.style.top = (r.bottom + 6) + 'px';
    m.style.transformOrigin = `${Math.round(Math.min(mw, Math.max(0, r.right - left)))}px 0`;
  }
  lazyThumbs();
  requestAnimationFrame(() => w.classList.add('in'));
  const close = w._close = () => { document.removeEventListener('keydown', onKey, true); free(); w.classList.remove('in'); w.classList.add('out'); setTimeout(() => w.remove(), 140); };
  const free = backCloses(close);
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  document.addEventListener('keydown', onKey, true);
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
  if (S.reader) rememberTab();
  const kept = S.tabs.map((t) => ({ ...t }));
  S.tabs = []; saveTabs();
  if (S.readerId) history.back(); else render();
  toast(`열린 문서 ${kept.length}개를 닫았습니다`, 6000, { label: '되돌리기', fn: () => { S.tabs = kept; saveTabs(); if (S.reader) S.reader.setTabs(tabInfo()); render(); } });
}

function renderTree() {
  const box = $('.tree');
  const walk = (parent, depth) => childFolders(parent).map((f) => `<button data-folder="${f.id}" class="${S.view.kind === 'home' && S.view.folder === f.id && !S.q ? 'on' : ''}" style="--d:${depth}">${I.folder}<span>${esc(f.name)}</span></button>` + (depth < 3 ? walk(f.id, depth + 1) : '')).join('');
  const html = walk(null, 0);
  // (before the shelf is known — a new device's first moments — nothing is said: '폴더가 없습니다' would be a guess)
  paint(box, html || (S.indexKnown ? '<p class="tree-empty">폴더가 없습니다</p>' : ''));
}

// the shelf's size: in the menu only from 90 % full (always in 설정), the menu folded or not
function renderUsage() {
  const used = S.index.files.reduce((s, f) => s + (f.size || 0), 0), near = S.indexKnown && used >= CAP * 0.9, u = $('.usage');
  if (u.hidden === near) u.hidden = !near;
  paint(u, near ? `<span>${size(used)}<i> / 9GB</i></span><i> · </i><b>${used >= CAP ? '가득 참' : '거의 참'}</b>` : '');
}

function renderCrumbs() {
  const c = $('.crumbs');
  const one = S.q ? '책장 검색' : isSrc(S.view.kind) ? '검색' : S.view.kind === 'write' ? '다듬기' : S.view.kind === 'memos' ? '메모' : S.view.kind === 'trash' ? '휴지통' : '';
  if (one) { paint(c, `<b>${one}</b>`); return; }
  const path = folderPath(S.view.folder);
  const html = path.length ? [`<button data-folder="">책장</button>`, ...path.map((f, i) => i === path.length - 1 ? `<b>${esc(f.name)}</b>` : `<button data-folder="${f.id}">${esc(f.name)}</button>`)].join('<span class="sl">›</span>') : '<b>책장</b>';
  if (paint(c, html) && path.length) c.scrollLeft = c.scrollWidth;   // (too long for the bar: the open folder is the part kept in sight)
}

const SORTS = [['added', '최근 올린 순'], ['opened', '최근 읽은 순'], ['published', '발간일 순'], ['stars', '★ 순'], ['name', '이름순']];
const VIEWS2 = [['icon', '아이콘으로 보기', '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>'], ['list', '목록으로 보기', '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>']];
const viewBtns = () => `<span class="fv-sw" role="group" aria-label="폴더 보기">${VIEWS2.map(([v, t, p]) => `<button type="button" data-t="view" data-v="${v}" aria-label="${t}" title="${t}" aria-pressed="${asIcons() === (v === 'icon')}"><svg viewBox="0 0 24 24">${p}</svg></button>`).join('')}</span>`;
const sortLabel = () => (SORTS.find((x) => x[0] === S.sort) || SORTS[0])[1];
// the papers of the choice: those ticked, and those in a ticked folder
const pickedFiles = () => liveFiles().filter((f) => S.select.files.has(f.id) || (f.folder && folderPath(f.folder).some((x) => S.select.folders.has(x.id))));
function renderTools() {
  const t = $('.tools'), bin = S.view.kind === 'trash' && !S.q && !S.select;
  // (said by classes: a :has() on the line made every change anywhere — a word laid on a page of a paper — restyle the whole document)
  t.parentElement.classList.toggle('in-trash', bin);
  if (S.select) {
    const n = S.select.files.size + S.select.folders.size, cite = pickedFiles().some(citeOf);
    citeReady();
    // (the same buttons, type and height as the bar has when nothing is picked: only what they do changes)
    paint(t, `<span class="sel-n" aria-live="polite"><b>${n}</b><span>개 선택</span></span><span class="sel-acts"><button class="btn" data-t="move" ${n ? '' : 'disabled'}>${MI.move}<span>옮기기</span></button><button class="btn" data-t="save" ${n ? '' : 'disabled'}>${MI.save}<span>저장</span></button><button class="btn" data-t="cite" title="인용 복사" ${cite ? '' : 'disabled'}>${MI.cite}<span>인용 복사</span></button><button class="btn" data-t="trash" ${n ? '' : 'disabled'}>${I.trash}<span>휴지통으로</span></button></span><span class="sp"></span><button class="btn ghost" data-t="endsel" aria-label="선택 끝">${I.close}<span>선택 끝</span></button>`);
    return;
  }
  if (bin) {
    const any = S.index.files.some((f) => f.trashed) || S.index.folders.some((f) => f.trashed);
    paint(t, `<span class="hint">7일 뒤 자동 삭제</span>${any ? '<button class="btn danger" data-t="empty">휴지통 비우기</button>' : ''}`);
    return;
  }
  if (lawView() || S.view.kind === 'memos') { paint(t, ''); return; }
  // a phone: one line — the search, then the order (an icon that says which) and ＋ (새 폴더 · 올리기 · 여러 개 고르기); the
  // same during a search, so the search box never jumps up when the first search runs
  if (narrow() && S.view.kind === 'home') {
    paint(t, `<button type="button" class="btn ghost tool-sort" data-t="sort" aria-label="정렬: ${sortLabel()}" title="${sortLabel()}">${I.sort}</button><button type="button" class="btn ghost tool-add" data-t="add" aria-label="새 폴더 · 올리기" title="새 폴더 · 올리기">${I.plus}</button>`);
    return;
  }
  if (S.q) { paint(t, ''); return; }
  // 모두 저장: this folder's papers and its folders' (at the top, the whole shelf — its size asked about first)
  const all = S.view.kind === 'home' ? (S.view.folder ? '모두 저장' : '책장 전체 저장') : '';
  paint(t, `<button class="btn" data-t="newfolder">${I.newfolder}<span>새 폴더</span></button>${all ? `<button class="btn" data-t="saveall" aria-label="${all}" title="${S.view.folder ? '이 폴더와 하위 폴더의 파일을 모두 저장' : '책장의 파일을 모두 저장'}">${MI.save}<span>${all}</span></button>` : ''}<span class="sp"></span>${S.view.kind === 'home' && childFolders(S.view.folder).length ? viewBtns() : ''}<button class="btn ghost" data-t="sort">${I.sort}<span>${sortLabel()}</span></button>`);
}

function sorted(files) {
  const opened = (f) => (S.state.files[f.id] && S.state.files[f.id].at) || 0;
  const pub = (f) => (infoOf(f) || {}).date || '';
  const by = { added: (a, b) => b.added - a.added, published: (a, b) => (pub(b) > pub(a) ? 1 : pub(b) < pub(a) ? -1 : b.added - a.added), name: (a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }), opened: (a, b) => opened(b) - opened(a) || b.added - a.added, stars: (a, b) => gradeRank(b.stars) - gradeRank(a.stars) || b.added - a.added }[S.sort];
  return files.slice().sort(by);
}

// the shelf's list: its heading and its rows, each row kept as it is while it reads the same (patchList). A new device whose
// shelf is not known yet shows grey rows where the papers will be (as many as last time), never '아직 올린 파일이 없습니다'
const LASTN = 'shelf.lastN';
const lastN = () => { try { const n = Number(localStorage.getItem(LASTN)); return n > 0 ? Math.min(n, 14) : 8; } catch (e) { return 8; } };
function noteLastN() { try { localStorage.setItem(LASTN, String(liveFiles().filter((f) => !f.folder).length + childFolders(null).length)); } catch (e) { /* this time only */ } }
// A single disclosure, only on the root shelf. Read excerpts lazily, and
// never include marks from papers that have been moved to the trash.
function readingWidget(container, show) {
  if (!container) return;
  container.hidden = !show;
  if (!show) { container.open = false; container.replaceChildren(); return; }
  const files = new Map(liveFiles().map(f=>[f.id,f]));
  const pos = S.state.files || {}, pair = S.lastPair;
  const both = pair?.a?.id && pair?.b?.id && pair.a.id !== pair.b.id && files.has(pair.a.id) && files.has(pair.b.id);
  let id;
  for (const k of files.keys()) if (pos[k]?.at && !pos[k].done && (!id || pos[k].at>pos[id].at)) id=k;
  const title = id => stem(files.get(id).name);
  if (!id && !both) { container.hidden=true; return; }
  const summary = el('summary');
  summary.textContent = '이어 읽기';
  if (both) {
    const hint=el('small');hint.textContent=' 두 편 함께 열기';summary.append(hint);
  }
  const links = el('div','resume-links');
  container.replaceChildren(summary,links);
  const add = (label,description,run) => {
    const b = el('button'); b.type='button';
    const small = el('small'); small.textContent=label;
    const name = el('span'); name.textContent=description;
    b.append(small,name); b.onclick=run; links.append(b);
  };
  const populate = () => {
    if (!container.open || links.childElementCount) return;
    // A comparison keeps its own two places. Don't let it hide later solo reading
    // of either paper. Ignore sub-percent differences from fitting the same page.
    const paired = both && [pair.a,pair.b].find(item=>item.id===id);
    const recent = pos[id];
    if (id && (!paired || recent.page!==paired.page ||
        (Number.isFinite(recent.y) && Number.isFinite(paired.y) && Math.abs(recent.y-paired.y)>=.01))) {
      const page = recent.page||0, label = pageLabel(id,page);
      const pdf = paired && printedOf(id) ? ' (PDF '+(page+1)+'쪽)' : '';
      add('최근 논문 · '+label+pdf,title(id),()=>openFile(id));
    }
    if (both) {
      const group=el('div','resume-pair');
      for (const item of [pair.a,pair.b]) {
        const line=el('button');line.type='button';
        const t=el('span');t.textContent=title(item.id);
        const num=el('small');num.textContent=((Number(item.page)||0)+1)+(files.get(item.id).pages?' / '+files.get(item.id).pages:'쪽');
        line.append(t,num);
        line.onclick=()=>openFile(item.id,{page:item.page,y:item.y,zoom:item.zoom,...(Number.isFinite(item.x)?{x:item.x}:{}),resume:true});
        group.append(line);
      }
      const reopen=el('button','resume-both','두 편 함께 열기 ↗');reopen.type='button';
      group.append(reopen);
      if (paired) links.append(group); else links.prepend(group);
      reopen.onclick=async()=>{
        if (![pair.a,pair.b].every(p=>liveFiles().some(f=>f.id===p.id))) return;
        const rd = await openFile(pair.a.id,{page:pair.a.page,y:pair.a.y,zoom:pair.a.zoom,...(Number.isFinite(pair.a.x)?{x:pair.a.x}:{}),resume:true});
        if (rd && !rd.dead && S.reader===rd) await compareFile(pair.b.id,pair.b.page,pair.b,pair.a);
      };
    }
  };
  container.ontoggle = () => { if (!container.open) links.replaceChildren(); else populate(); };
  if (container.open) populate();
}

function libFrame(c) {
  const f = c._lib;
  if (f && c.firstElementChild === f.head && f.list.parentNode === c && f.list.nextElementSibling === null) return f;
  c.innerHTML = '<div class="list-h"></div><details class="resume-read" hidden></details><div class="fgrid" hidden></div><div class="list"></div>';
  c._html = null; c._first = undefined;
  const [head, resume, grid, list] = c.children;
  holdStill(grid);
  return (c._lib = { head, resume, grid, list });
}
function renderFolder(c, folder) {
  if (held()) return;   // (a folder is being dragged: drawn when it is let go)
  const folders = childFolders(folder), live = liveFiles();
  const files = sorted(live.filter((f) => (f.folder ?? null) === (folder ?? null)));
  if (!folders.length && !files.length && !S.indexKnown && !folder) {   // (the shelf not known yet: its shape, in grey)
    const fr = libFrame(c);
    gridShow(fr, false);
    paint(fr.head, listHeadInner('전체').replace('data-selall', 'disabled aria-hidden="true" tabindex="-1"'));   // (its place, not yet its use)
    fr.head.hidden = narrow() && !S.select;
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
    const html = `<div class="empty-big">${I.pdf}<p>${folder ? '이 폴더는 비어 있습니다' : binned ? '책장이 비어 있습니다' : unknown ? '책장을 아직 불러오지 못했습니다' : '아직 올린 파일이 없습니다'}</p>${unknown ? '' : `${binned ? '<p class="sub"><button class="link" data-go-trash>휴지통 열기</button></p>' : ''}<p class="sub"><button class="link" data-t="upload">파일 올리기</button></p>`}</div>`;
    paint(c, html); return;
  }
  const fr = libFrame(c);
  // 책장 by mark (★ · △ · ✕): the papers with it from this folder down, one list, each with its folder's name
  const mf = mfOn();
  readingWidget(fr.resume,!folder && !mf);
  fr.head.classList.toggle('beside', !fr.resume.hidden);
  fr.resume.inert = !!S.select;   // (while choosing it keeps its place, so the row just ticked does too)
  if (mf) {
    gridShow(fr, false);
    const hits = sorted(live.filter((f) => mf.test(f) && inSubtree(f.folder, folder)));
    const label = `${mfLabel(mf)} · ${hits.length}편`;
    paint(fr.head, narrow() && !S.select ? `<h2 class="sec-h">${esc(label)}</h2><button type="button" class="link mk-all" data-mf="">모두 보기</button>` : listHeadInner(label));
    if (fr.head.hidden) fr.head.hidden = false;
    patchList(fr.list, hits.length ? hits.map((f) => ({ f })) : [{ none: 1 }], (x) => (x.f ? 'f:' + x.f.id : 'mf:none'), (x) => (x.f ? fileRow(x.f, '', true) : `<p class="none">${esc(mf.name())} 표지를 단 논문이 ${folder ? '이 폴더에 ' : ''}없습니다</p>`));
    return;
  }
  paint(fr.head, listHeadInner(folder ? `${folders.length + files.length}개` : files.length ? '전체' : '폴더'));
  // (a phone keeps its first rows high: the heading and 전체 선택 show only while picking)
  const hideHead = narrow() && !S.select;
  if (fr.head.hidden !== hideHead) fr.head.hidden = hideHead;
  const icons = asIcons() && folders.length > 0;
  keepColors();
  if (icons) patchShelfRows(fr.grid, folders, [], live);
  patchShelfRows(fr.list, icons ? [] : folders, files, live);
  gridShow(fr, icons, files.length > 0);
  if (icons) spread(fr.grid, folder ?? null);
}
// the folders' icons stand above the papers' list (none: the list alone; no papers: no empty card)
function gridShow(fr, on, list = true) {
  if (!on && fr.grid.firstChild) fr.grid.replaceChildren();
  if (fr.grid.hidden === on) fr.grid.hidden = !on;
  if (fr.list.hidden !== (on && !list)) fr.list.hidden = on && !list;
}

const boxes = () => !S.q && S.view.kind !== 'trash';   // rows carry a checkbox here
const allPicked = () => { const all = shownItems(); return !!S.select && all.files.length + all.folders.length > 0 && all.files.every((id) => S.select.files.has(id)) && all.folders.every((id) => S.select.folders.has(id)); };
function listHeadInner(label) {   // the list's heading, with 전체 선택 at its right (it picks what this list shows); 책장's marks to sort by beside it
  const mf = S.view.kind === 'home' && !S.q && S.indexKnown && !narrow() && anyMarked() ? mfHtml() : '';
  return `<h2 class="sec-h">${esc(label)}</h2>${mf}${boxes() ? `<button type="button" class="sec-act" data-selall>${allPicked() ? '선택 해제' : '전체 선택'}</button>` : ''}`;
}
function pickAll(only) {   // everything in this list, or nothing if it already was (only: Ctrl+A, which never lets go)
  const all = shownItems();
  if (allPicked()) { if (only) return; S.select = null; }
  else if (all.files.length + all.folders.length) { const s = S.select ||= { files: new Set(), folders: new Set() }; all.files.forEach((id) => s.files.add(id)); all.folders.forEach((id) => s.folders.add(id)); s.trail = s.run = null; }
  render();
}
const ckBox = (on) => `<button type="button" class="ck" data-ck aria-label="선택" aria-pressed="${on ? 'true' : 'false'}">${I.check}</button>`;
function patchShelfRows(list, folders, files, live) {
  // Count direct children once per draw. A search still shows the full size of each matching folder.
  const counts = new Map();
  if (folders.length) {
    const add = id => counts.set(id, (counts.get(id) || 0) + 1);
    for (const f of live) add(f.folder);
    for (const d of S.index.folders) if (!d.trashed) add(d.parent);
  }
  patchList(list, [...folders.map((d) => ({ d })), ...files.map((f) => ({ f }))], (x) => (x.d ? 'd:' + x.d.id : 'f:' + x.f.id), (x) => (x.d ? folderRow(x.d, counts.get(x.d.id) || 0) : fileRow(x.f)));
}
function folderRow(f, n) {
  const sel = S.select && S.select.folders.has(f.id);
  return `<div class="row folder ${sel ? 'sel' : ''}" data-fid="${f.id}"><span class="ficon">${folderIcon(f, n)}${boxes() ? ckBox(sel) : ''}</span><span class="meta"${S.view.kind === 'trash' ? '' : ' role="button" tabindex="0"'}><b>${esc(f.name)}</b><span class="sub">${wipTag(f, true)}${n ? n + '개' : '비어 있음'}</span></span>${S.select ? '' : `<button class="ib more" data-fmenu="${f.id}" aria-label="${esc(f.name)} 메뉴">${I.more}</button>`}</div>`;
}

function fileRow(f, extra = '', showFolder = !!S.q) {
  const s = S.state.files[f.id];
  const sel = S.select && S.select.files.has(f.id);
  const where = showFolder && f.folder ? esc((folderById(f.folder) || {}).name || '') : '';
  return `<div class="row file ${sel ? 'sel' : ''} ${f.stars === -1 ? 'dim' : ''} ${extra ? 'hits' : ''}" data-file="${f.id}">
    <span class="thumb${isDoc(f) ? ' th-doc' : ''}" data-thumb="${f.thumb ? f.id : ''}">${coverMark(f.stars, drawNow(f))}${readBar(f, s)}${boxes() ? ckBox(sel) : ''}</span>
    <span class="meta"${S.view.kind === 'trash' ? '' : ' role="button" tabindex="0"'}><b>${esc(titleText(f))}</b><span class="sub">${f.stars === -3 ? `<span class="mk-done">${gradeSVG(-3)}${esc(markName(-3))}</span>` : ''}${wipTag(f)}${subBits(f, where)}<span class="ocr-p">${isScan(f) ? (OCR.id === f.id ? ` · 글자 읽는 중 ${OCR.done}/${OCR.total}쪽` : needsOcr(f) ? ' · 스캔본' : '') : ''}</span></span>${extra}</span>
    <span class="here ${S.cached.has(f.id) ? 'on' : ''}" title="${S.cached.has(f.id) ? '이 기기에 받아 둠' : ''}">${S.cached.has(f.id) ? I.device : ''}</span>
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
  if (isDoc(f)) put('sub-keep', /x$/i.test(f.name) ? 'HWPX' : 'HWP');
  if (where) put('sub-cut', where);
  if (f.pending) put('sub-keep', '정리하는 중');
  // (a name or a line only one witness gave: a small word at the end, the date still in view — none for a confirmed paper)
  if (chk) out.push(`<span class="sub-chk" data-chk="${f.id}" role="button" tabindex="0" title="정보 확인">확인 필요</span>`);
  if (own) out.push(au || f.stars === -3 ? `<span class="sub-jn own">${b.j}</span>` : `<span class="sub-jn">${out.length ? ' · ' : ''}${b.j}</span>`);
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
  const mf = mfOn();
  if (mf) return { files: liveFiles().filter((f) => mf.test(f) && inSubtree(f.folder, S.view.folder)).map((f) => f.id), folders: [] };
  if (S.view.kind === 'home') return { files: liveFiles().filter((f) => (f.folder ?? null) === (S.view.folder ?? null)).map((f) => f.id), folders: childFolders(S.view.folder).map((f) => f.id) };
  return { files: [], folders: [] };
}
function renderTrash(c) {
  const fs = S.index.folders.filter((f) => f.trashed), files = S.index.files.filter((f) => f.trashed || folderTrashed(f.folder));
  const topFiles = files.filter((f) => f.trashed && !folderTrashed(f.folder));
  if (!fs.length && !topFiles.length) { paint(c, `<div class="empty-big">${I.trash}<p>휴지통이 비어 있습니다</p></div>`); return; }
  paint(c, '<div class="list bin">' +
    fs.map((f) => `<div class="row folder"><span class="ficon">${folderIcon(f, 1)}</span><span class="meta"><b>${esc(f.name)}</b><span class="sub"><span class="sub-keep">${keepLeft(f.trashed)}</span><span class="sub-cut sub-past"> · ${date(f.trashed)}에 버림</span></span></span><button class="btn small" data-restore-folder="${f.id}">되살리기</button><button class="btn small danger ghost" data-purge-folder="${f.id}">지우기</button></div>`).join('') +
    topFiles.map((f) => `<div class="row file"><span class="thumb${isDoc(f) ? ' th-doc' : ''}" data-thumb="${f.thumb ? f.id : ''}"></span><span class="meta"><b>${nameHtml(f)}</b><span class="sub"><span class="sub-keep">${keepLeft(f.trashed)}</span><span class="sub-cut sub-past"> · ${date(f.trashed)}에 버림 · ${size(f.size)}</span></span></span><button class="btn small" data-restore="${f.id}">되살리기</button><button class="btn small danger ghost" data-purge="${f.id}">지우기</button></div>`).join('') + '</div>');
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
function atticLeft(exp) { const d = Math.ceil((exp - Date.now()) / 86400e3); return d > 1 ? `${d}일 남음` : '곧 지워짐'; }
const atticRow = (x) => `<div class="row file attic-row"><span class="meta"><b>${nameHtml(x)}</b><span class="sub"><span class="sub-keep">${atticLeft(x.expires)}</span><span class="sub-cut sub-past"> · ${date(x.purgedAt)}에 지움 · ${size(x.size)}</span></span></span><button class="btn small" data-attic-back="${x.id}">되살리기</button></div>`;
function atticPaint(c) {
  if (!c || S.view.kind !== 'trash' || S.q) return;
  let sec = c.querySelector(':scope > .attic');
  if (!attic || !attic.length) { if (sec) sec.remove(); return; }
  if (!sec) { sec = el('section', 'attic'); c.appendChild(sec); }
  paint(sec, `<h2 class="sec-h">보관고 · 60일 <small>휴지통에서 지운 파일</small></h2><div class="list">${attic.map(atticRow).join('')}</div>`);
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
    else toast(offline(e) ? unreached('할 수 있습니다') : '되살리지 못했습니다. 다시 해 주세요.', 4200);
  } finally { atticBusy.delete(id); }
}

export { renderTabsBtn, CAP, tabInfo, rememberTab, addTab, moveTabs, switchTab, closeTab, tabsSheet, tabsPanel, renderTree, renderUsage, renderCrumbs, SORTS, VIEWS2, renderTools, sorted, noteLastN, renderFolder, pickAll, pickedFiles, patchShelfRows, fileRow, renderTrash, attic, atticLoad, atticPaint, atticBack };
