// 책장 (app.js's part): thumbnails, clicks in the list, ★ △ ✕ on the cover, the shelf's changes (ops)
import * as api from './api.js';
import * as store from './store.js';
import { shared, cases, bulk, $, noNet, unreached, offline, S, noteGone, readerSync, liveFiles, fileById, folderById, folderTrashed, folderOrder, folderCells, childFolders, folderPath } from './app.js';
import { markName, markFilter, mfHere, mfLabel, setMarkFilter } from './app-prefs.js';
import { goTo } from './app-shell.js';
import { renderBg, narrow, render } from './app-draw.js';
import { renderUsage, SORTS, pickAll, pickedFiles, atticBack } from './app-shelf.js';
import { ppRows, openJournal } from './app-papers-find.js';
import { kciRows } from './app-kci.js';
import { openCheckedPdf, kciSheet, paperGo, paperSheet, researcherSheet } from './app-paper-sheet.js';
import { tlGo, ruleRows, hintOf } from './app-law-screens.js';
import { onRecent } from './app-recent.js';
import { billRows, billSheet, courtSheet, courtPost, ruleSheet, lawGo, oldOf, holdingSheet, caseSheet } from './app-bills.js';
import { copyText, fgWait } from './app-tables.js';
import { uploadBox } from './app-upload.js';
import { AGAIN } from './app-places.js';
import { openFile } from './app-reading.js';
import { shareSheet } from './app-share.js';
import { mergeMarks, loadMarks, saveMarks, pushMarks, marksBack } from './app-marks.js';
import { needsOcr, isScan, ocrAsk, ocrGoing, ocrStop } from './app-ocr.js';
import { infoOf, paperLineText, citeOf, citeReady, citeCopy, offerOf, checkSheet, renameFile } from './app-paper-info.js';
import { itemMenu, moveMany, slide } from './app-move.js';
import { orderSheet } from './app-order.js';
import { brief } from './naming.js';
import { pour } from './arrange.js';
import { asIcons, setFolderView, colorSheet } from './app-folders.js';
import { wipFile, wipFolder, wipToggle } from './app-wip.js';
import { pickClick } from './app-desk.js';
import { isDoc, toast, hideToast, promptBox, pubEditSheet, confirmBox, menu, lit, stem, rid, shownName } from './app-ui.js';
// the mark just given is drawn by the pen on its cover in the list, once (the next drawing of the list puts it in place)
let justRated = null;
const drawNow = (f) => { if (!justRated || justRated.id !== f.id) return false; const fresh = Date.now() - justRated.at < 1500; justRated = null; return fresh; };
/* ---------- thumbnails: from this device, else fetched once ---------- */
let thumbIO = null;
function lazyThumbs() {
  if (!thumbIO) thumbIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { thumbIO.unobserve(e.target); loadThumb(e.target); } }, { rootMargin: '300px' });
  document.querySelectorAll('[data-thumb]:not([data-done])').forEach((t) => {
    t.dataset.done = '1';
    const id = t.dataset.thumb; if (!id) return;
    const url = thumbUrls.get(id);
    if (url) { t.style.backgroundImage = `url("${url}")`; t.classList.add('has'); return; }   // held already: drawn at once, so a list drawn again does not blink
    thumbIO.observe(t);
  });
}
const thumbUrls = new Map();
async function loadThumb(span) {
  const id = span.dataset.thumb;
  try {
    let url = thumbUrls.get(id);
    if (!url) {
      let b = await store.get('thumbs', id);
      if (!b) { if (!navigator.onLine) return; await fgWait(); b = await api.getMeta(id, 'thumb'); await store.put('thumbs', id, b).catch(() => {}); }   // (no room to keep it here: shown all the same)
      url = URL.createObjectURL(b); thumbUrls.set(id, url);
    }
    span.style.backgroundImage = `url("${url}")`; span.classList.add('has');
  } catch (e) { /* plain placeholder */ }
}

/* ---------- clicks in the list ---------- */
function onContentClick(e) {
  if (pickClick(e)) return;   // (Ctrl or Shift held: picked, never opened)
  const t = e.target;
  const findTitle=t.closest('[data-find-title]');
  if (findTitle) {copyText(findTitle.dataset.findTitle,'학회 검색창에 붙여넣으세요');return;}
  const co = t.closest('[data-case-open]'); if (co) { caseSheet(co.dataset.caseOpen, [], hintOf(co)); return; }
  const cc = t.closest('[data-court-open]'); if (cc) { courtSheet(cc.dataset.courtOpen); return; }
  const po = t.closest('[data-court-post]'); if (po) { courtPost(po.dataset.courtPost); return; }
  const ru = t.closest('[data-rule]'); if (ru) { const r = ruleRows.get(ru.dataset.rule); if (r) ruleSheet(ru.dataset.rule.split(':')[0], r); return; }
  const il = t.closest('.case-ln');   // a citation inside an article's text: the decision, the judgment, or that article
  if (il) { if (il.dataset.case) caseSheet(il.dataset.case); else if (il.dataset.court) courtSheet(il.dataset.court); else if (il.dataset.art) lawGo(il.dataset.art, 'law', oldOf(il)); return; }
  const ty = t.closest('[data-tly]'); if (ty) { tlGo(ty); return; }
  const cno = t.closest('[data-copy-no]'); if (cno) { copyText(cno.dataset.copyNo, cases.COPY_NO); return; }   // (and the link opens)
  const aq = t.closest('[data-aq]'); if (aq) { lawGo(aq.dataset.aq, 'all'); return; }
  const pq = t.closest('[data-pq]'); if (pq) { paperGo(pq.dataset.pq); return; }
  const pw = t.closest('[data-who]'); if (pw) { researcherSheet(pw.dataset.who, pw.dataset.aid); return; }
  const pp = t.closest('[data-paper]'); if (pp) { const row = ppRows.get(pp.dataset.paper); if (row) paperSheet(row); return; }
  if (onRecent(t)) return;
  const lq = t.closest('[data-lq], [data-cq]'); if (lq) { if (lq.dataset.cq !== undefined) lawGo(lq.dataset.cq, 'cases'); else lawGo(lq.dataset.lq); return; }   // a law (법령) or its cases (판례)
  const ho = t.closest('[data-holding]'); if (ho) { holdingSheet(ho.dataset.holding, ho.dataset.title, ho.dataset.q); return; }
  const bl = t.closest('[data-bill]'); if (bl) { const b = billRows.get(bl.dataset.bill); if (b) billSheet(b.x, b.law); return; }
  const jn = t.closest('.pp-jn'); if (jn) { openJournal(jn.dataset.jn, jn.dataset.jp, jn.dataset.jy, jn.dataset.ji); return; }
  const kc = t.closest('[data-kci]'); if (kc) { const x = kciRows.get(kc.dataset.kci); if (x) { openCheckedPdf(x,kc); kciSheet(x); } return; }
  if (t.closest('[data-selall]')) { pickAll(); return; }
  const mfb = t.closest('[data-mf]'); if (mfb) { setMarkFilter(mfb.dataset.mf); return; }
  if (t.closest('[data-go-trash]')) { $('.trash-btn').click(); return; }
  const ck = t.closest('[data-ck]');
  if (ck) { const row = ck.closest('.row'); if (row) { pick(row.dataset.file ? { file: row.dataset.file } : { folder: row.dataset.fid }); } return; }
  const at = t.closest('.hd-path [data-folder]'); if (at) { goTo('home', at.dataset.folder || null); return; }
  const tb = t.closest(':is(.list-h, .empty-big) [data-t]'); if (tb) { toolDo(tb.dataset.t, tb); return; }
  const ab = t.closest('[data-attic-back]'); if (ab) { atticBack(ab.dataset.atticBack); return; }
  const r = t.closest('[data-restore]'); if (r) { doOps([{ op: 'restoreFile', id: r.dataset.restore }], '되살렸습니다'); return; }
  const rf = t.closest('[data-restore-folder]'); if (rf) { doOps([{ op: 'restoreFolder', id: rf.dataset.restoreFolder }], '되살렸습니다'); return; }
  const p = t.closest('[data-purge]'); if (p) { askPurge({ file: p.dataset.purge }).then((ok) => ok && doOps([{ op: 'purgeFile', id: p.dataset.purge }], '지웠습니다')); return; }
  const pf = t.closest('[data-purge-folder]'); if (pf) { askPurge({ folder: pf.dataset.purgeFolder }).then((ok) => ok && doOps([{ op: 'purgeFolder', id: pf.dataset.purgeFolder }], '지웠습니다')); return; }
  const mm = t.closest('[data-menu]'); if (mm) { lit(mm, fileMenu(mm.dataset.menu, mm.getBoundingClientRect())); return; }
  const chk = t.closest('[data-chk]'); if (chk && !S.select) { checkSheet(chk.dataset.chk); return; }   // (확인 필요 on a row)
  // (확인 필요 is a small chip: a finger's tap just beside it — within 12px above or below, 8px to a side — is a tap on it, not on
  // the row that opens the reader; its look stays as it is, only where it answers grows)
  if (!S.select && e.detail > 0) {
    const rw = t.closest('.row'), c = rw && rw.querySelector('.sub-chk[data-chk]');
    const b = c && c.getBoundingClientRect();
    if (b && b.width && e.clientX >= b.left - 8 && e.clientX <= b.right + 8 && e.clientY >= b.top - 12 && e.clientY <= b.bottom + 12) { checkSheet(c.dataset.chk); return; }
  }
  const fm = t.closest('[data-fmenu]'); if (fm) { lit(fm, folderMenu(fm.dataset.fmenu, fm.getBoundingClientRect())); return; }
  const sn = t.closest('[data-open]'); if (sn) { openFile(sn.dataset.open, sn.dataset.mark ? { page: Number(sn.dataset.page), mark: sn.dataset.mark } : sn.dataset.page != null ? { page: Number(sn.dataset.page), y: Number(sn.dataset.y) || 0, query: sn.dataset.q, nth: Number(sn.dataset.nth) } : {}); return; }
  const row = t.closest('.row');
  if (!row) return;
  if (S.select) { pick(row.dataset.file ? { file: row.dataset.file } : { folder: row.dataset.fid }); return; }
  // (a folder opens at one click or tap, with any pointer: the double click once asked of a mouse is gone (12.11, the owner:
  // an iPad would not open folders))
  if (row.dataset.fid) { goTo('home', row.dataset.fid); return; }
  if (row.dataset.file && S.view.kind !== 'trash') openFile(row.dataset.file);
}
function toggleSet(set, v) { if (set.has(v)) set.delete(v); else set.add(v); }
function pick(it) {   // tick or untick one row; with nothing ticked the selection ends
  const s = S.select ||= { files: new Set(), folders: new Set() }, id = it.file || it.folder, set = it.file ? s.files : s.folders;
  toggleSet(set, id);
  s.trail = (s.trail || []).filter((x) => x !== id).concat(set.has(id) ? id : []); s.run = null;   // (picked by hand, the latest last: Shift+click goes on from it, app-desk.js)
  if (!s.files.size && !s.folders.size) S.select = null;
  render();
}
function startSelect(first) {   // (picking already: one more, and none let go)
  const s = S.select ||= { files: new Set(), folders: new Set() }, id = first && (first.file || first.folder);
  if (id) { (first.file ? s.files : s.folders).add(id); s.trail = (s.trail || []).filter((x) => x !== id).concat(id); s.run = null; }
  if (navigator.vibrate) navigator.vibrate(10);
  render();
}

function onTools(e) { const b = e.target.closest('[data-t]'); if (b) toolDo(b.dataset.t, b); }
async function toolDo(t, b) {
  if (t === 'upload') uploadBox();
  else if (t === 'newfolder') {
    const name = await promptBox('새 폴더', '폴더 이름', '', '만들기');
    if (name) doOps([{ op: 'addFolder', folder: { id: 'f_' + rid(10), name, parent: S.view.folder || null } }]);
  } else if (t === 'add') {
    const k = await lit(b, menu(b.getBoundingClientRect(), [['newfolder', '새 폴더'], ['upload', '파일 올리기'], ['saveall', S.view.folder ? '이 폴더 모두 저장' : '책장 전체 저장'], ['-'], ['select', '여러 개 고르기']], null));
    if (k) toolDo(k, b);
  } else if (t === 'sort') {
    // (a phone: the marks to see by are here too — its list has no heading line to hold them)
    const mfs = narrow() ? [...(markFilter ? [['mf:', '모든 논문 보기']] : []), ...mfHere().map(([k, m]) => ['mf:' + k, `${mfLabel(m)}만 보기`])] : [];
    const looks = childFolders(S.view.folder).length ? [['-'], ['view:icon', '폴더를 아이콘으로'], ['view:list', '폴더를 목록으로']] : [];
    const k = await lit(b, menu(b.getBoundingClientRect(), [...SORTS, ...(mfs.length ? [['-'], ...mfs] : []), ...looks], [S.sort, 'mf:' + markFilter, asIcons() ? 'view:icon' : 'view:list']));
    if (k && k.startsWith('mf:')) setMarkFilter(k.slice(3));
    else if (k && k.startsWith('view:')) setFolderView(k.slice(5));
    else if (k) { S.sort = S.prefs.sort = k; store.put('kv', 'prefs', S.prefs).catch(() => {}); render(); }
  }
  else if (t === 'saveall') bulk.save(S.view.folder ? { folder: S.view.folder } : {});
  else if (t === 'save' && S.select) {
    const sel = { files: [...S.select.files], folders: [...S.select.folders] };
    bulk.save(sel, () => { S.select = null; render(); });   // (picking ends once the saving starts; 취소 keeps it)
  } else if (t === 'select') startSelect();
  else if (t === 'cite' && S.select) citeCopy(pickedFiles(), true);
  else if (t === 'endsel') { S.select = null; render(); }
  else if (t === 'selall') pickAll();
  else if (t === 'trash' && S.select) {
    const files = [...S.select.files], folders = [...S.select.folders];
    toTrash(files, folders, () => { S.select = null; });   // (picking ends once they go; Esc or 취소 on the question keeps it)
  } else if (t === 'move' && S.select) {
    moveMany(b, [...S.select.files], [...S.select.folders]);
  } else if (t === 'empty') {
    if (await askPurge({})) doOps([{ op: 'emptyTrash' }], '휴지통을 비웠습니다');
  }
}

async function fileMenu(id, at) {
  const f = fileById(id); if (!f) return;
  citeReady();
  const marked = await store.get('marks', id).then((r) => !r || (r.marks || []).some((m) => !m.del), () => true);   // (not opened here yet: clearAllMarks asks the server)
  const k = await itemMenu(at, [['marks', f.stars || 0], ...(offerOf(f) ? [['check', '정보 확인']] : []), ['rename', '이름 바꾸기'], ['move', '옮기기'], ...(citeOf(f) ? [['cite', '인용 복사']] : []), ['share', isDoc(f) ? '내보내기' : '공유하기'], ...(isDoc(f) ? [] : [['paper', '학술지 정보 수정']]), ['wip', '연구 중', '', wipFile(f)], ['-'], ...(isScan(f) && (f.ocr || needsOcr(f)) ? [['ocr', ocrGoing(f) ? '글자 읽기 멈추기' : f.ocr ? '글자 다시 읽기 (스캔본)' : '글자 읽기 (스캔본)']] : []), ...(isDoc(f) ? [] : [['back', '예전 표시 되살리기'], ...(marked ? [['clear', '표시 모두 지우기', 'danger']] : [])]), ['trash', '휴지통으로', 'danger']], { title: stem(f.name), sub: paperLineText(f) || (f.pages ? f.pages + '쪽' : '') }, { file: id });
  if (k && k.startsWith('g:')) { const g = Number(k.slice(2)); rate(id, g === (f.stars || 0) ? 0 : g); return; }
  if (k === 'wip') wipToggle({ file: id });
  else if (k === 'rename') renameFile(id);
  else if (k === 'check') checkSheet(id);
  else if (k === 'cite') citeCopy([f]);
  else if (k === 'share') shareSheet(f);
  else if (k === 'paper') pubEditSheet(f, infoOf(f) ? null : (offerOf(f) || {}).whole);   // (no line yet: what was read of it, as in 정보 확인)
  else if (k === 'clear') clearAllMarks(f);
  else if (k === 'back') marksBack(f);
  else if (k === 'ocr') (ocrGoing(f) ? ocrStop : ocrAsk)(id);
  else if (k === 'trash') toTrash([id], []);
}
// what is about to go, named: one by its name, more by their number
const filesIn = (id, list = liveFiles()) => list.filter((f) => f.folder && folderPath(f.folder).some((x) => x.id === id)).length;
function goingWords(files, folders, inner) {
  const under = folders.length === 1 ? S.index.folders.filter((x) => x.id !== folders[0] && folderPath(x.id).some((y) => y.id === folders[0])).length : 0;
  if (files.length + folders.length > 1) return [files.length ? `파일 ${files.length}개` : '', folders.length ? `폴더 ${folders.length}개${inner ? `(안의 파일 ${inner}개 포함)` : ''}` : ''].filter(Boolean).join('와 ') + '를';
  if (files.length) return `‘${brief(shownName(fileById(files[0]) || {}), 40)}’ 파일을`;
  return `‘${brief(folderById(folders[0])?.name, 40)}’ 폴더${inner || under ? `와 안의 ${[under ? `폴더 ${under}개` : '', inner ? `파일 ${inner}개` : ''].filter(Boolean).join(', ')}를` : '를'}`;
}
// out of the trash for good: one file, one folder, or (neither named) all. The files wait 60 days in 보관고; a folder does not
function askPurge({ file, folder }) {
  if (away()) return Promise.resolve(false);
  const one = !!(file || folder), gone = (f) => f.trashed || folderTrashed(f.folder);
  const folders = file ? [] : folder ? [folder] : S.index.folders.filter((f) => f.trashed).map((f) => f.id);
  const files = file ? [file] : folder ? [] : S.index.files.filter(gone).map((f) => f.id), inner = folder ? filesIn(folder, S.index.files) : 0;
  const words = (one ? '' : '휴지통의 ') + goingWords(files, folders, inner) + (one ? ' 휴지통에서' : '') + ' 지웁니다.' + (files.length || inner ? ` ${folders.length ? '파일은 ' : ''}60일 동안 보관고에서 되살릴 수 있습니다.` : ' 되돌릴 수 없습니다.');
  return confirmBox(one ? '휴지통에서 지우기' : '휴지통 비우기', words, one ? '지우기' : '모두 지우기', true);
}
// to the trash: always asked first (Esc or 취소 keeps them); then 되돌리기 on the toast for a few seconds puts them back where they were
async function toTrash(files, folders, going = () => {}) {
  const n = files.length + folders.length; if (!n || away()) return false;
  const inner = folders.length ? liveFiles().filter((f) => f.folder && folderPath(f.folder).some((x) => folders.includes(x.id))).length : 0;
  const marks = n === 1 && files.length ? ((await store.get('marks', files[0]).catch(() => null))?.marks || []).filter((m) => !m.del).length : 0;   // (they stay with this file: a better copy of the paper has none)
  if (!await confirmBox('휴지통으로 옮기기', `${marks ? `표시 ${marks}개가 있는 ` : ''}${goingWords(files, folders, inner)} 휴지통으로 옮깁니다. 7일 안에 되살릴 수 있습니다.`, '휴지통으로', true)) return false;
  const r = await doOps(files.map((id) => ({ op: 'trashFile', id })).concat(folders.map((id) => ({ op: 'trashFolder', id }))), '', (draw) => { going(); draw(); });   // (going: only if they do; else all stays picked)
  if (!r) return false;
  if ((r.results || []).some((x) => !x.ok)) return true;   // (doOps said what went wrong)
  const back = folders.map((id) => ({ op: 'restoreFolder', id })).concat(files.map((id) => ({ op: 'restoreFile', id })));   // (folders first: a file goes back into its folder)
  toast(n > 1 ? `${n}개를 휴지통으로 옮겼습니다` : '휴지통으로 옮겼습니다', 8000, { label: '되돌리기', fn: () => doOps(back, '되돌렸습니다'), still: () => files.some((id) => fileById(id)?.trashed) || folders.some((id) => folderById(id)?.trashed) });
  return true;
}

/* ---------- ★ △ ✕ on the cover (works offline too: kept here and sent when the internet is back) ---------- */
async function rate(id, n) {
  const f = fileById(id); if (!f) return;
  const at = Date.now();   // when it was given: the server keeps the newer of this and another device's (a ✕ given later elsewhere wins)
  const op = { op: 'updateFile', id, set: { stars: n }, at };
  const was = f.stars || 0;
  f.stars = n; f.rated = n ? at : null; f.starsAt = at;   // shown at once
  justRated = n ? { id, at } : null;
  if (S.reader && S.readerId === id) S.reader.setStars(n);
  render();
  if (n === -3 && was !== -3) toast(`‘${markName(-3)}’ 표시했습니다`, 5000, { label: '되돌리기', fn: () => rate(id, was) });
  await queueOp(op, (x) => x.op === 'updateFile' && x.id === id && 'stars' in x.set);
}
// a change kept here and sent when it can be, in the place of the one it replaces (same); where this device keeps nothing (its
// storage full, or let go), straight to the server
// (the queue is read and written back in turns: 되돌리기 pressed just as the answer to the change before it came was written over)
const coming = new Set();   // on their way into the queue, and already shown
let turn = Promise.resolve();
const inTurn = (fn) => { const p = turn.then(fn); turn = p.catch(() => {}); return p; };
async function queueOp(op, same) {
  coming.add(op);
  try {
    await inTurn(async () => { await store.put('kv', 'pendingOps', [...((await store.get('kv', 'pendingOps')) || []).filter((x) => !same(x)), op]); });
    coming.delete(op); await store.put('kv', 'index', S.index);
  } catch (e) {
    try {
      const r = await api.ops([{ ...op, sent: Date.now() }]);
      if ((r.results || []).some((x) => !x.ok)) throw Error('refused');
      await takeIndex(r.index); renderBg();
    } catch (e2) { toast('저장하지 못했습니다', 8000, { label: '다시 시도', fn: () => queueOp(op, same) }); }
    coming.delete(op); return;
  }
  flushOps();
}
/* ---------- the owner's order of one level's folders, and where each stands when they are laid out freely (cells, arrange.js):
   one word, kept, sent and undone together (works offline too, as a mark does); no ids: by name again ---------- */
const setOrder = (o) => { S.index.order = { ...S.index.order, [o.parent || 'top']: { ids: o.ids, at: o.at, ...(o.cells ? { cells: o.cells } : {}) } }; };
// (draw: how the shelf goes to what it now is, inside slide — the drag's own puts its tile down first)
async function orderFolders(parent, ids, cells, draw = render, undoing = false) {
  const was = folderOrder(parent), wasAt = folderCells(parent), op = { op: 'orderFolders', parent, ids, ...(cells ? { cells } : {}), at: Date.now() };
  setOrder(op); slide(draw);   // shown at once
  toast(undoing ? '되돌렸습니다' : '순서를 바꿨습니다', undoing ? 2600 : 8000, undoing ? undefined : { label: '되돌리기', fn: () => orderFolders(parent, was, wasAt, render, true) });
  await queueOp(op, (x) => x.op === 'orderFolders' && x.parent === parent);
}
// a new sequence alone (순서 바꾸기, a row dragged): poured into the cells there are, so the shape stays
const reorder = (parent, ids, draw) => orderFolders(parent, ids, pour(childFolders(parent).map((f) => f.id), folderCells(parent), ids), draw);
let flushing = null, again = false;
async function flushOps() {   // changes made without internet, in order, each with its time: the server keeps whichever is newer
  if (flushing) again = true;
  if (flushing || !navigator.onLine) return flushing;
  again = false; flushing = (async () => {
    let left = [], held = [];
    try {
      const q = (await store.get('kv', 'pendingOps')) || [];
      if (!q.length) return again;
      // (each with when it is sent, by this device's clock as its at is: the server takes the mark's age from the two, so a
      // device clock running slow or fast does not matter)
      const sent = Date.now();
      const r = await api.ops(q.map((o) => (o.at ? { ...o, sent } : o)));
      // (what the server adds to this device's times: it wrote these at index.updated and took each mark as given at
      // index.updated − (sent − at), i.e. at + this. applyPending sets a mark still queued beside the server's so, and a
      // mark given just after another one on its way is not taken for the older)
      if (r.index && Number.isFinite(r.index.updated)) clockSkew = r.index.updated - sent;
      // what was sent goes from the queue, and only that: a mark given meanwhile took its file's earlier one's place in the
      // queue (rate), so the queue is not just longer — counting off q.length lost that newer mark
      // (an order the server does not know yet, this app being the newer: kept, shown here, and sent again later)
      held = q.filter((o, i) => o.op === 'orderFolders' && ((r.results || [])[i] || {}).error === 'bad_op');
      const gone = q.filter((o) => !held.includes(o)).map((o) => JSON.stringify(o));
      await inTurn(async () => {
        left = ((await store.get('kv', 'pendingOps')) || []).filter((o) => { const i = gone.indexOf(JSON.stringify(o)); if (i < 0) return true; gone.splice(i, 1); return false; });
        await store.put('kv', 'pendingOps', left);
      });
      await takeIndex(r.index); noteGone();
      if (S.reader) { renderUsage(); readerSync(); } else renderBg();
    } catch (e) { left = []; again = false; clearTimeout(flushOps.t); flushOps.t = setTimeout(flushOps, AGAIN); /* kept here */ } finally { flushing = null; }
    return again || left.length > held.length;
  })().then((more) => { if (more) flushOps(); });   // (given while these were on their way: sent now, not at the next return to the app)
  return flushing;
}
// the shelf as an answer of the server brings it, with what waits here to be sent. An answer made before a change can come after the
// change's own: one older than what was taken already is let go of
let taken = 0;
async function takeIndex(index) {
  if ((index.rev || 0) < taken) return;
  taken = index.rev || 0; S.index = index;
  const s = S.select, n = () => s.files.size + s.folders.size;
  if (s && n()) {   // (picked here, put in the trash on another device: picked no longer)
    const live = new Set(liveFiles().map((f) => f.id));
    for (const id of s.files) if (!live.has(id)) s.files.delete(id);
    for (const id of s.folders) if (!folderById(id) || folderTrashed(id)) s.folders.delete(id);
    if (!n()) S.select = null;
  }
  try { applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); } catch (e) { /* this device keeps nothing now: shown all the same */ }
}
let clockSkew = 0;
function applyPending(q) {   // (a mark another device gave after this one was queued stays: the server keeps it too)
  for (const o of [...(q || []), ...coming]) if (o.op === 'orderFolders') { const was = (S.index.order || {})[o.parent || 'top']; if (!(was && was.at > o.at + clockSkew)) setOrder(o); }
    else if (o.op === 'updateFile') { const f = fileById(o.id); if (f && 'stars' in o.set && !(o.at && (f.starsAt || f.rated || 0) > o.at + clockSkew)) f.stars = o.set.stars; }
}

/* ---------- clear every mark in a file (the PDF itself is untouched); undo from the toast ---------- */
async function clearAllMarks(f) {
  const all = await loadMarks(f.id);
  const live = all.filter((m) => !m.del);
  if (!live.length) { toast('지울 표시가 없습니다'); return; }
  await pushMarks(f.id);   // (the server keeps them as they were before the last one goes: they have to be there)
  const kept = !(await store.get('marks', f.id))?.pending;
  if (!await confirmBox('표시 모두 지우기', `‘${brief(shownName(f), 40)}’의 표시(밑줄·형광펜) ${live.length}개를 모두 지웁니다. PDF 원본은 그대로입니다. ${kept ? '60일 동안 ‘예전 표시 되살리기’로' : '지운 직후에만'} 되돌릴 수 있습니다.`, '모두 지우기', true)) return;
  const now = Date.now(), after = (m) => Math.max(now, (m.t || 0) + 1);   // (a mark from a device whose clock runs ahead goes too)
  const next = all.map((m) => (m.del ? m : { id: m.id, del: true, t: after(m) }));
  await saveMarks(f.id, next);
  if (S.reader && S.readerId === f.id) S.reader.setRemoteMarks(next);
  toast(`표시 ${live.length}개를 지웠습니다`, 9000, { label: '되돌리기', fn: async () => {
    const rec = await store.get('marks', f.id);
    const back = mergeMarks(rec ? rec.marks : next, live.map((m) => ({ ...m, t: Math.max(Date.now(), after(m) + 1) })));
    await saveMarks(f.id, back);
    if (S.reader && S.readerId === f.id) S.reader.setRemoteMarks(back);
    toast('되돌렸습니다');
  } });
}
async function renameFolder(id) {
  const f = folderById(id), n = f && await promptBox('폴더 이름 바꾸기', '폴더 이름', f.name, '바꾸기');
  if (n) doOps([{ op: 'renameFolder', id, name: n }]);
}
async function folderMenu(id, at) {
  const f = folderById(id); if (!f) return;
  const k = await itemMenu(at, [['rename', '이름 바꾸기'], ['color', '색·그림 바꾸기'], ['move', '옮기기'], ...(childFolders(f.parent).length > 1 ? [['order', '순서 바꾸기']] : []), ['save', bulk.onPC() ? 'PC에 모두 저장' : '모두 저장'], ['wip', '연구 중', '', wipFolder(id)], ...(matchMedia('(pointer: coarse)').matches && S.view.kind === 'home' ? [['select', '여러 개 고르기']] : []), ['-'], ['trash', '휴지통으로', 'danger']], { title: f.name, sub: '폴더' }, { folder: id });
  if (k === 'wip') wipToggle({ folder: id });
  else if (k === 'select') startSelect({ folder: id });   // (a finger: an icon held is lifted, not picked)
  else if (k === 'rename') renameFolder(id);
  else if (k === 'color') colorSheet(f, childFolders(id).length + liveFiles().filter((x) => x.folder === id).length);
  else if (k === 'order') { const ids = await orderSheet(f), at = f.parent ?? null; if (ids) (ids.length ? reorder : orderFolders)(at, ids); }   // (none: 이름순)
  else if (k === 'save') bulk.save({ folder: id });
  else if (k === 'trash') toTrash([], [id]);
}

// (a change the server is slow to take says so after half a second — '저장하는 중…' — and the same change pressed again while
// the first is on its way is not sent twice: two folders of one name from one impatient tap)
const opsBusy = new Set();
const away = () => noNet() && !toast(unreached('할 수 있습니다'));   // (no internet: said, and nothing begun)
async function doOps(ops, done, draw = (f) => f()) {   // (draw: how the list goes to what it now is — app-move.js slides the rows)
  if (away()) return false;
  const key = JSON.stringify(ops);
  if (opsBusy.has(key)) return false;
  opsBusy.add(key);
  let slowShown = false;
  const slow = setTimeout(() => { slowShown = true; toast('저장하는 중…', 180000); }, 500);
  const settle = () => { clearTimeout(slow); opsBusy.delete(key); };
  try {
    let r;
    try { r = await api.ops(ops); } finally { settle(); }
    if (slowShown && !done) hideToast();
    await takeIndex(r.index); noteGone(true);
    if (ops.some((o) => /^purge|^emptyTrash$/.test(o.op))) shared.atticAt = 0;   // (the attic has them now: asked again as the trash is drawn)
    const bad = (r.results || []).find((x, i) => !x.ok && !(ops[i].op === 'addFolder' && folderById(ops[i].folder.id)));   // (a folder made at the first telling, its answer lost: made)
    if (S.reader) readerSync();
    draw(render);
    if (bad) toast(bad.error === 'cycle' ? '폴더를 그 안의 폴더로 옮길 수는 없습니다' : bad.error === 'no_folder' ? '그 폴더가 더 이상 없습니다' : '일부를 처리하지 못했습니다');
    else if (done) toast(done);
    return r;
  } catch (e) {
    toast(offline(e) ? (noNet() ? unreached('할 수 있습니다') : '서버에 닿지 않아 하지 못했습니다 · 잠시 뒤 다시 해 주세요') : '처리하지 못했습니다. 다시 해 주세요.', 4200);
    return false;
  }
}

export { drawNow, lazyThumbs, onContentClick, pick, startSelect, onTools, toolDo, fileMenu, toTrash, rate, flushOps, takeIndex, applyPending, clearAllMarks, renameFolder, folderMenu, orderFolders, reorder, doOps };
