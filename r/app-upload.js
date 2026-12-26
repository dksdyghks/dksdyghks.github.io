// 책장 (app.js's part): upload
import * as api from './api.js';
import * as store from './store.js';
import * as match from './kci-match.js';
import { caseOf, dayOf, judgmentOf, linesOf, sameCase } from './judgment.js';
import { INBOX, shared, pdfkit, A, naming, papers, laws, kci, kciq, LOCAL_KCI, $, esc, el, noNet, offline, S, I, syncOn, lockShown, folderTrashed, liveFiles, fileById, folderById, folderPath } from './app.js';
import { renderBg, paint, patchList } from './app-draw.js';
import { CAP } from './app-shelf.js';
import { takeIndex } from './app-list.js';
import { INTO, shelfBare } from './app-desk.js';
import { openFile, getBytes } from './app-reading.js';
import { savePosition } from './app-places.js';
import { textOf, fgWait } from './app-tables.js';
import { morePages, nameFromBand, ocrSoon } from './app-ocr.js';
import { matchingFile, shelfTitles } from './app-paper-sheet.js';
import { notePaper, paperOf, stampPaper, refuted, readings, nameFree, confirmOf, offerOf, confirmLater, upNew, upCheck, checkSheet, libSoon, judged, caseName } from './app-paper-info.js';
import { isIOS } from './app-settings.js';
import { isDoc, toast, hideToast, sheet, closeSheet, leaveSheet, navHash, confirmBox, stem, shownName, size, rid } from './app-ui.js';
/* ================= upload ================= */
// files dropped in: a dropped folder is opened, and the folders inside it, for its PDFs
function filesFromDrop(dt) {
  if (!dt) return Promise.resolve([]);
  const plain = [...(dt.files || [])];   // read now: the drop's data is gone once this handler returns
  const entries = [...(dt.items || [])].filter((i) => i.kind === 'file' && i.webkitGetAsEntry).map((i) => i.webkitGetAsEntry()).filter(Boolean);
  if (!entries.some((en) => en.isDirectory)) return Promise.resolve(plain);
  const out = [];
  const walk = async (en, depth) => {
    if (out.length >= 5000 || depth > 12) return;
    if (en.isFile) { if (/\.(?:pdf|hwpx?)$/i.test(en.name)) { try { out.push(await new Promise((res, rej) => en.file(res, rej))); } catch (e) { /* unreadable */ } } return; }
    if (!en.isDirectory) return;
    const r = en.createReader();
    for (;;) {
      const batch = await new Promise((res) => r.readEntries(res, () => res([])));
      if (!batch.length) break;
      for (const c of batch) await walk(c, depth + 1);
    }
  };
  return (async () => { for (const en of entries) await walk(en, 0); if (!out.length) toast('넣은 폴더에 PDF나 한글 파일이 없습니다'); return out; })();
}
/* ---------- a file dropped, or pasted, anywhere on the window ----------
   The browser opens a dropped PDF in place of the app wherever nobody takes it: over a sheet, the menu, a paper being read.
   So the window takes every one. On a paper's sheet a single file is that paper's (box._put, app-paper-sheet.js); on 검색 ›
   판례, or where a judgment was not found, they are judgments (app-judg.js); anywhere else they go to the shelf: into the
   folder they are let go over, or else the one shown. */
const hasFiles = (dt) => [...(dt?.types || [])].includes('Files');
const paperBox = () => { const b = document.querySelector('.sheet-wrap .paper-sheet'); return b && b._put ? b : null; };
const judgHere = () => laws.keepsOwn() && !paperBox() && !$('.sheet-wrap .drop-zone')
  && !!(S.readerId ? $(':is(.reader-host, .sheet-wrap) [data-judg-in]') : S.view.kind === 'cases' || $('[data-judg-in]'));
function receive(files, to) {   // to: the folder they were let go over ('' the shelf itself), or undefined: the one shown
  if (!files.length) return;
  if (judgHere()) { import('./app-judg.js').then((m) => m.putIn(files)); return; }
  const b = paperBox();
  if (b && files.length === 1) { b._put(files[0]); return; }
  if ($('.sheet-wrap .drop-zone')) closeSheet();
  upload(files, '', null, { tell: true, ...(to === undefined ? {} : { to: to || null }) });
}
const shownFolder = () => (S.view.kind === 'home' && S.view.folder) || null;
let dropT = 0, dropOn = false, dropLit = null;
// the folder under a file held over the shelf: a folder of it, of the tree at the left or of the path at the top
const folderUnder = (n) => (shelfBare() ? n?.closest?.(INTO) || null : null), folderOf = (n) => (n ? n.dataset.fid || n.dataset.folder || '' : undefined);
function light(n) {
  if (n !== dropLit) { dropLit?.classList.remove('into'); n?.classList.add('into'); dropLit = n; }
  $('.app')?.classList.toggle('filing', !!n);
}
function dropVeil(on, at = null) {   // at: the folder it is held over
  clearTimeout(dropT); dropT = 0; light(on ? at : null);
  let v = document.querySelector('.drop-veil');
  if (!on) { v?.remove(); return; }
  dropT = setTimeout(() => dropVeil(false), 900);   // (a drag let go outside the window says nothing: the veil goes by itself)
  const b = paperBox(), shelf = !b && shelfBare(), into = shelf && folderById(at ? folderOf(at) : shownFolder());
  const word = b ? '놓으면 이 논문의 원문으로 넣습니다' : judgHere() ? '놓으면 판결문으로 넣습니다' : into ? `놓으면 ‘${into.name}’에 올립니다` : shelf ? '놓으면 책장에 올립니다' : '여기에 놓으면 올립니다';
  if (v && v._word === word) return;
  v?.remove();
  v = el('div', shelf ? 'drop-veil on-shelf' : 'drop-veil', `<div>${I.up}<b>${esc(word)}</b>${b ? `<span>${esc(b._name || '')}</span>` : ''}</div>`); v._word = word;
  document.body.appendChild(v);
}
function takeDrops() {
  if (dropOn) return; dropOn = true;
  const shut = () => lockShown || !$('.app');
  let own = false;   // (a picture or a link of the page itself, dragged: no file from outside)
  const ours = (e) => !own && hasFiles(e.dataTransfer) && !e.target?.closest?.('input[type="file"]');   // (a file box takes its own)
  window.addEventListener('dragstart', (e) => { own = !e.defaultPrevented; });   // (one the 한글 editor does not let begin has no end, nor has one whose source is drawn anew meanwhile; but while one is on, no pointer moves)
  for (const t of ['dragend', 'pointermove']) window.addEventListener(t, () => { own = false; }, { capture: true, passive: true });
  for (const t of ['dragenter', 'dragover']) window.addEventListener(t, (e) => {
    if (!ours(e)) return;
    e.preventDefault();
    if (shut()) { e.dataTransfer.dropEffect = 'none'; return; }
    dropVeil(true, folderUnder(e.target));
  });
  window.addEventListener('dragleave', (e) => { if (!e.relatedTarget && dropT) { clearTimeout(dropT); dropT = setTimeout(() => dropVeil(false), 250); } });   // (out of the window — or, in Safari, only over the next element)
  window.addEventListener('drop', (e) => {
    if (!ours(e)) return;
    const to = folderOf(folderUnder(e.target));
    e.preventDefault(); dropVeil(false);
    if (!shut()) filesFromDrop(e.dataTransfer).then((fs) => receive(fs, to));
  });
  // (files copied in the computer's file window: Ctrl+V puts them in as a drop does)
  window.addEventListener('paste', (e) => {
    if (e.defaultPrevented || shut() || !hasFiles(e.clipboardData) || e.target.closest?.('input, textarea, [contenteditable]:not([contenteditable="false"])')) return;
    const fs = [...e.clipboardData.files].filter((f) => /\.(?:pdf|hwpx?)$/i.test(f.name));
    if (fs.length) { e.preventDefault(); receive(fs); }
  });
  // (a page left while a file is on its way loses it: the browser asks first. On the shelf, its text still being read, it is safe)
  window.addEventListener('beforeunload', (e) => { if (S.uploads.some((u) => ['wait', 'read', 'up'].includes(u.status))) { e.preventDefault(); e.returnValue = ''; } });
}
// what a file chooser offers. (iPadOS, which does not know .hwp, greys out every 한글 file once a list names a kind it does know: there all files, and upload() passes over what is neither)
const fileKinds = () => (isIOS() ? '*/*' : 'application/pdf,.pdf,.hwp,.hwpx');
// one PDF chosen from the computer (many: as many as were fetched, a list): its download folder first, where the browser lets a page say so
async function pickPdf(input, many = false) {   // (input: the sheet's own chooser, whose change it hears itself)
  if (window.showOpenFilePicker && matchMedia('(pointer: fine)').matches) {
    try {
      const hs = await window.showOpenFilePicker({ id: 'paper-pdf', multiple: many, startIn: 'downloads', types: [{ description: 'PDF · 한글', accept: { 'application/pdf': ['.pdf'], 'application/x-hwp': ['.hwp', '.hwpx'] } }] });
      return many ? await Promise.all(hs.map((h) => h.getFile())) : hs[0] ? await hs[0].getFile() : null;
    } catch (e) { if (e.name === 'AbortError') return null; }   // (not allowed here: the plain chooser below)
  }
  if (input) { input.click(); return null; }
  const i = el('input'); i.type = 'file'; i.accept = fileKinds(); i.multiple = many; i.hidden = true; document.body.appendChild(i);
  return new Promise((done) => { const end = (f) => { i.remove(); done(f || null); }; i.onchange = () => end(many ? i.files.length && [...i.files] : i.files[0]); i.oncancel = () => end(); i.click(); });
}
/* ---------- the papers whose original was gone after ----------
   Their catalogue records, kept on this device for two weeks: a PDF that comes by any way — a drop, 공유, 파일 올리기 — and
   bears one's title and authors on its first pages is that paper, and takes its name and line from the record. One pressed within
   the hour that comes in, a single file, is opened as well, by whatever way it came: nothing else says that it was waited for. */
const SOUGHT_MS = 14 * 864e5, LATELY = 36e5;
let sought = [];   // (read anew each time: another window of the room writes there too)
const soughtAll = async () => (sought = ((await store.get('kv', 'sought').catch(() => null)) || sought).filter((r) => r && r.title && Date.now() - r.at < SOUGHT_MS));
async function seek(rec) {
  if (!rec || !rec.line || !rec.title) return;
  const all = await soughtAll();
  sought = [{ ...rec, at: Date.now() }, ...all.filter((r) => r.name !== rec.name)].slice(0, 60);
  store.put('kv', 'sought', sought).catch(() => {});
}
const lately = async () => (await soughtAll()).filter((r) => Date.now() - r.at < LATELY);
const herePaper = (r, titles = shelfTitles()) => matchingFile(titles, { t: r.title, a: r.authors });
// whether a press was answered with this file already, here or in another window; noted, if not
async function answered({ name }, id) {
  const all = await soughtAll(), r = all.find((x) => x.name === name), was = r?.file === id;
  if (r && !was) { r.file = id; store.put('kv', 'sought', all).catch(() => {}); }
  return was;
}
function uploadBox() {
  if (!matchMedia('(pointer: fine)').matches) { $('.file-in').click(); return; }   // iPad, phone: the system picker
  const where = S.view.kind === 'home' && S.view.folder ? folderPath(S.view.folder).map((f) => f.name).join(' › ') : '책장';
  const box = sheet(`<h2>파일 올리기</h2><div class="drop-zone">${I.up}<p>PDF나 한글 파일을 여기로 끌어다 놓으세요</p><div class="pick-row"><button class="btn primary pick-file">파일 고르기</button><button class="btn pick-dir">폴더째 고르기</button></div></div><p class="drop-where">올릴 곳 · ${esc(where)}</p>`);
  const z = $('.drop-zone', box);
  const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  z.ondragenter = z.ondragover = (e) => { if (!has(e)) return; e.preventDefault(); e.stopPropagation(); z.classList.add('over'); };
  z.ondragleave = (e) => { if (!z.contains(e.relatedTarget)) z.classList.remove('over'); };
  z.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); const got = filesFromDrop(e.dataTransfer); closeSheet(); got.then((fs) => { if (fs.length) upload(fs); }); };
  $('.pick-file', box).onclick = () => { closeSheet(); $('.file-in').click(); };
  $('.pick-dir', box).onclick = () => { closeSheet(); $('.dir-in').click(); };
}
const FULL_MSG = '자리가 없습니다';   // the panel says once, above the rows, what to do
// the PDFs shared to 연구실 from another app (sw.js keeps them in this folder's inbox): into the shelf as a drop would put them,
// a KCI download (KCI_FI….pdf) finding its paper by its name
async function takeShared() {
  const lost = /^#unshared=(\d{0,4})$/.exec(location.hash);
  if (lost || location.search === '?shared=1') history.replaceState(history.state, '', location.pathname + location.search.replace('?shared=1', '') + (lost ? '' : location.hash));
  try {
    if (!window.caches || !(await caches.has(INBOX()))) return;
    const c = await caches.open(INBOX()), unsure = [], sure = [];
    const take = ({ req, r, file }, i, all) => {
      const own = r.headers.has('x-folder'), one = all.length === 1;   // (own: one chosen here, holdFile)
      upload([file], '', null, { inbox: req.url, to: own ? r.headers.get('x-folder') || null : undefined, one, open: one && !own, taken: () => c.delete(req), ...(downs < 3 ? {} : { status: 'error', msg: '올리지 못했습니다' }) });
    };
    for (const req of await c.keys()) try {
      if (S.uploads.some((u) => u.inbox === req.url)) continue;   // (signed in again on the same page: on its way already)
      const r = await c.match(req), file = new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || '') || '공유한 PDF.pdf', { type: r.headers.get('content-type') || 'application/pdf' });
      (r.headers.has('x-ask') ? unsure : sure).push({ req, r, file });
    } catch (e) { /* one that cannot be read keeps none of the others out */ }
    sure.forEach(take);
    if (!unsure.length || $('.ask')) return;
    const yes = await confirmBox('받은 PDF를 책장에 넣을까요?', unsure.map((x) => x.file.name).join(', ').slice(0, 200), '넣기');
    if (yes) unsure.forEach(take); else if (yes === false) for (const x of unsure) await c.delete(x.req);   // (closed without an answer: asked again at the next start)
  } catch (e) { /* left in the inbox: taken in the next time the shelf opens */ } finally {
    if (lost) toast(`공유한 파일${lost[1] ? ` ${lost[1]}개를` : '을'} 받지 못했습니다. 다시 공유해 주세요.`, 10000);
  }
}
// (a phone puts the app away without a word: what was chosen there waits in the same inbox until it is in. A very big one would fill it)
function holdFile(u) {
  if (u.inbox || !window.caches || u.size > 5e7 || !matchMedia('(pointer: coarse)').matches) return;
  u.inbox = new URL(`inbox/${Date.now()}-${u.key}`, location.href).href;
  const c = caches.open(INBOX()), put = c.then((x) => x.put(u.inbox, new Response(u.file, { headers: { 'content-type': u.file.type, 'x-name': encodeURIComponent(u.name), 'x-folder': u.folder || '' } }))).catch(() => {});
  u.taken = () => put.then(() => c).then((x) => x.delete(u.inbox)).catch(() => {});
}
// the files opened with 연구실 from the computer (연결 프로그램: the manifest's file_handlers): in, and a single one opened to be read
function takeOpened() {
  if (takeOpened.on) return; takeOpened.on = true;
  window.postMessage({ lab: 'here' }, location.origin);   // (to the PC's Chrome extension, _src/chrome: files may come)
  window.launchQueue?.setConsumer(async (p) => {
    const files = (await Promise.all([...(p.files || [])].map((h) => h.getFile().catch(() => null)))).filter(Boolean);
    if (files.length) upload(files, '', null, { open: files.length === 1 });
  });
}
// known: a paper put in from its own sheet (a catalogue's record the owner chose) — { name, title, authors, doi, line }: when the PDF is
// that paper (KCI's own file of it, or its first pages bear the title and authors), its name and line are written as the record has them
// how: { open } a file to be read once it is in; { one: false } a single one of several that came together: not opened by itself; { tell } a word when it is in, should a sheet or a paper being read hide the panel;
// { taken } called once what was shared is in, or can never be: until then it waits in the inbox (takeShared);
// { given } it bears the name its source gives it and is no paper (a judgment, a report): nothing read in it, now or later,
// renames it or takes it for one; { pressed } brought back from the original of a paper; { done(there) } once it is in, or is not
async function upload(fileList,kciOriginal='',known=null,how={}) {
  const pdfs = fileList.filter((f) => /\.(?:pdf|hwpx?)$/i.test(f.name) || f.type === 'application/pdf');
  const skipped = fileList.length - pdfs.length;
  if (skipped) toast(`PDF나 한글 파일이 아닌 ${skipped}개는 건너뛰었습니다`);
  if (!pdfs.length) { if (how.taken) how.taken(); return; }
  if (LOCAL_KCI) kciq.ready().catch(() => {});   // (its small files on the way while the PDF is read)
  const folder = how.to !== undefined ? how.to : shownFolder();
  // Keep the KCI identifier for bibliography checks even with a readable display name.
  const orig=pdfs.length===1 && /^KCI_FI\d{9}\.pdf$/.test(kciOriginal)?kciOriginal:'';
  const kn = pdfs.length === 1 && known && known.line ? known : null;
  for (const file of pdfs) { const u = { key: rid(8), file, name: file.name, orig, kciOk: !!orig, known: kn, chosen: !!kn, status: 'wait', one: pdfs.length === 1, ...how, size: file.size, folder, p: 0 }; S.uploads.push(u); holdFile(u); }
  shut = false; renderUploads();
  pumpUploads();
  if (noLine || noNet()) S.uploads.forEach(heldUp);
}
// how many times in a row the app went down with files on their way, none of them ended: after three, what is kept in the inbox waits
// for a press (다시), for one of those files may be what does it
const DOWNS = 'shelf:upload-downs';
let downs = (() => { try { return +localStorage.getItem(DOWNS) || 0; } catch (e) { return 0; } })();
const noteDowns = (n) => { try { localStorage.setItem(DOWNS, n); } catch (e) { /* begun each time */ } };
let running = 0, noLine = 0;   // four small files at once, or two big ones (each held in memory whole); noLine: the line broke under one, or the lock came up
function pumpUploads() {
  while (!noLine && !noNet()) {
    const u = S.uploads.find((x) => x.status === 'wait'), n = u && u.size < 5e6 ? 1 : 2;
    if (!u || running + n > 4) break;
    running += n; noteDowns(downs + 1);
    uploadOne(u).finally(() => { running -= n; noteDowns(downs = 0); if (u.status === 'error') shut = false; renderUploads(); pumpUploads(); if (u.status !== 'wait') settled(u); });
  }
}
// the line is there again (or it is time to see whether it is): what waited goes on
function goOnUploads() { clearTimeout(noLine); noLine = 0; pumpUploads(); renderUploads(); }
function retry(list) { for (const u of list.filter(failed)) Object.assign(u, { status: 'wait', msg: '', full: false, p: 0, settled: false, said: false }); goOnUploads(); }
const shelved = (u) => ['index', 'done', 'dup'].includes(u.status), failed = (u) => u.status === 'error';
const behind = (u) => u.tell && (u.came || !!document.querySelector('.reader-host, .sheet-wrap'));   // (a paper being read, or a sheet, hides the panel, which has no row for one from the inbox: a toast says how it went)
const WAITS = '연결되면 이어서 올립니다', OTHER = '누른 논문과 다른 파일 같습니다';
// (said once, and not behind the lock; a moment later, for the sheet it was put in from is just closing)
function heldUp(u) { if (u.status !== 'wait' || u.waited || lockShown) return; u.waited = true; setTimeout(() => { if (behind(u)) toast(WAITS, 4000); }, 0); }
const onShelf = (u) => { const id = u.status === 'dup' ? u.have : failed(u) ? '' : u.id; return fileById(id) ? id : ''; };
// what an upload was for, as soon as it is on the shelf (its text still being read), was there already, or did not go in
function settled(u) {
  if (u.settled) return; u.settled = true;
  const there = onShelf(u);
  if (u.done) u.done(!!there);
  if (u.taken && (there || u.bad)) u.taken();
  if (u.open && there) { u.said = true; bringUp((u.sent && twinOf(there, u.name)) || there, u); return; }
  const all = (u.came ? inbox : S.uploads).filter((x) => x.tell && !x.said), not = all.filter(failed), again = not.filter((x) => !x.bad);
  if (!all.length || all.some((x) => !shelved(x) && !failed(x))) return;   // (one word for all of them, at the last)
  for (const x of all) x.said = true;
  if (!behind(u)) return;
  if (not.length) { toast(all.length > 1 ? `올리지 못함 ${not.length}편` : u.msg, 6000, again.length ? { label: '다시', fn: () => retry(again) } : undefined); return; }
  const one = all.find((x) => x.note) || u, id = onShelf(one);   // (of several, the one there is something to say of)
  toast(one.note || (one.status === 'dup' ? '이미 책장에 있습니다' : '책장에 넣었습니다'), 6000, id ? { label: '열기', fn: () => { closeSheet(); openFile(id); } } : undefined);
}
// the paper waited for, on the screen: the one being read stays, a tab beside it. Behind the lock it waits for the PIN; over words being
// typed or chosen, a mark being drawn, a 한글 document, a question, or a sheet one writes in or that is shown only once (공유 키) it is
// only told of. came: from the shelf's list, which may tell of a paper this press has been answered with
const busyIn = (rd) => rd && (rd.sel || rd.drag || rd.press || rd.two);
const occupied = () => S.hwp || busyIn(S.reader) || busyIn(S.reader?.peer) || document.querySelector('dialog[open], .menu-wrap, .sheet-wrap :is([type=text], [type=password], .key)')
  || document.activeElement?.matches?.('input:not([type=file]), textarea, [contenteditable]');
async function bringUp(id, { sent, note, came }) {
  if (lockShown) { window.addEventListener('unlocked', () => bringUp(id, { sent, note, came }), { once: true }); return; }
  if (sent && await answered(sent, id) && came) return;
  const open = () => {
    leaveSheet();
    // (the room begun anew since the press, by the device or by a share: the screen it was pressed on goes under the paper, for Back)
    const anew = sent?.place && sent.at < performance.timeOrigin && !S.readerId && S.view.kind === 'home' && !S.view.folder && !S.q;
    if (anew) for (const st of [sent.place, {}]) history.pushState({ ...st, depth: ++shared.lastDepth, key: rid(11) }, '', st.nav && navHash(st.nav));
    openFile(id, { replace: anew });
  };
  // (a sheet with words not saved asks before it goes)
  const ask = async () => { const w = document.querySelector('.sheet-wrap'); if (w?._leave) await w._leave(); if (!w?._leave || !w.isConnected) open(); };
  if (occupied()) { toast(note || '책장에 넣었습니다', 6000, { label: '열기', fn: ask }); return; }
  hideToast(); open();
  if (note) toast(note, 6000);
}
// a paper's title on its first pages (letters and digits only: a line break, a 〈〉 or a ･ is no difference)
const bare = (v) => String(v || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function knownConflict(record, read) {
  if (!record) return false;
  const { authors, title } = read?.ev?.page || {};
  const doi = read?.ev?.printed?.doi;
  if (doi && record.doi && doi.toLowerCase() !== record.doi.toLowerCase()) return true;
  if (authors?.length && record.authors?.length && authors.some(a=>!record.authors.includes(a))) return true;
  return !!title && bare(record.title) !== bare(title) && bare(papers.mainTitle(record.title)) !== bare(title);
}
function titleOn(pages, title, authors = []) {
  const t = bare(title); if (t.length < 4) return false;
  return pages.filter(Boolean).some(p => {
    const text = bare((p.items || []).map(i => i.s).join('')).slice(0, 1200);
    const at = text.indexOf(t);
    if (at < 0 || at > 550) return false;
    const by = text.slice(Math.max(0, at - 100), at) + ' ' + text.slice(at + t.length, at + t.length + 220).split(/논문요지|국문초록|국문요약|목차|요약|주제어/)[0];
    return authors.length > 0 && authors.every(a => bare(a) && by.includes(bare(a)));
  });
}
// (its title is somewhere on its first pages, in hanja or in Hangul)
const told = (pages, r) => { const key = (s) => bare(naming.soft(naming.hangulize(s))); return key(pages.flatMap((p) => (p?.items || []).map((i) => i.s)).join('')).includes(key(papers.mainTitle(r.title))); };
// where the PDF of a whole issue has the paper asked for (its first page, or as its number says in a scan), or -1
async function inIssue(doc, r, front, page) {
  const n = doc.numPages, from = r.fp > 0 && r.fp <= n ? r.fp - 1 : 2;
  // (the contents page has both too, under its own heading)
  const on = (p) => !!p && [r.title, papers.mainTitle(r.title)].some((t) => titleOn([p], t, r.authors) && !/목차|차례|contents/.test(bare(p.items.map((x) => x.s).join('')).split(bare(t))[0]));
  if (n < 40 || !r.lp || n < 2 * (r.lp - r.fp + 1) || front.some(on)) return -1;
  if (!wordsOn(front) && !wordsOn([await page(from)])) return r.issue ? from : -1;
  for (let i = 2; i < n; i++) if (on(await page(i))) return i;   // (in order: a running head bears both too, and an issue may begin at a later number than 1)
  return -1;
}
// a whole issue brought for one of its papers: named as the issue, no paper of its own (u.start: the page it opens at)
async function wholeIssue(u, doc, front, asked) {
  const read = [], page = async (i) => (read[i] ||= (await pdfkit.pageItems(doc, i)).page);
  for (const r of u.known ? asked : asked.filter((r) => r.issue)) {
    const at = await inIssue(doc, r, front, page);
    if (at < 0) continue;
    await waitedFor(u, (n) => n.name === r.name);
    Object.assign(u, { start: at, given: true, known: null, name: `${r.line.journal} ${r.line.issue} 전체.pdf`.replace(/\s+/g, ' '), note: `권호 전체 · 누른 논문은 ${r.fp}쪽부터` });
    return;
  }
}
// the file is of a paper pressed within the hour: a single one is opened once it is in
async function waitedFor(u, is) { u.sent = (await lately()).find(is); if (u.sent && u.one) u.open = true; }
// (the paper chosen on its sheet and the one the index knows the file for: one work)
const sameWork = (rec, known) => match.bears(rec.row, known.title) && (!known.authors?.length || !rec.authors?.length || known.authors.some((a) => rec.authors.some((b) => bare(a) === bare(b))));
const openingOf = (t) => (t?.pages || []).slice(0, 2).map((s) => ({ items: [{ s: s.slice(0, 3000) }] }));   // (of a text kept: a 한글 file's is one long page, its notes and all)
const nodeOf = (v) => (/NODE\d{8}(?!\d)/i.exec(v || '') || [''])[0].toUpperCase();   // (DBpia's number of a paper: in its address, and its file's name)
const wordsOn = (pages) => pages.some((p) => bare((p?.items || []).map((i) => i.s).join('')).length > 20);
const nums = (v) => (String(v || '').match(/\d+/g) || []).map(Number);
function sameIssue(rec, read) {   // the record's 권호, or the paper's printing of it (every number of the record in it)
  const r = nums(rec), p = nums(read);
  return p.length && (!r.length || r.every((n) => p.includes(n))) ? String(read).trim() : rec;
}
// the same paper on the shelf in another file: the very author and title (its name, the one offered for it, or the one it was just
// read as: two copies let go together) and as many pages; of a judgment, the same case
function twinOf(id, name) {
  const judgment = caseOf(fileById(id));
  if (judgment) return liveFiles().find((o) => o.id !== id && sameCase(caseOf(o), judgment))?.id || '';
  const f = fileById(id), k = f && name && naming.filedBy(name)[0] && bare(stem(name)), is = (n) => !!n && bare(stem(n)) === k;
  const x = k && liveFiles().find((o) => o.id !== id && o.pages === f.pages && !(o.title && f.title && o.title !== f.title) && (is(o.name) || is(o.suggest?.name) || S.uploads.some((u) => u.id === o.id && is(u.as))));
  return x ? x.id : '';
}
const going = (id, but) => [...S.uploads, ...inbox].some((x) => x !== but && x.id === id && ['read', 'up', 'index'].includes(x.status));
// a file is on its way in
const comingIn = () => S.uploads.some((u) => !shelved(u) && !failed(u)) || liveFiles().some((f) => f.pending);
// the very file is on the shelf already, or was let go twice and is on its way there
async function isThere(u, set) {
  const have = fileById(u.id), there = have && !have.trashed && !folderTrashed(have.folder);
  if ((!there && !going(u.id, u)) || (there && u.tried && !have.text)) return false;   // (put in just now, its answer lost: to be finished)
  if (there && (u.pressed || (await lately()).length)) {   // (it may be another paper than the one pressed, there long since: its name and first pages are asked, as a new one's are)
    const asked = u.known ? [u.known] : await soughtAll(), t = await textOf(have).catch(() => null), words = [{ items: [{ s: have.name }] }, ...openingOf(t)];
    if (u.pressed && wordsOn(words) && !asked.some((r) => r.issue || told(words, r))) u.note = OTHER;
    await waitedFor(u, (r) => told(words, r));
  }
  set('dup', { msg: u.note || `이미 있습니다${there && have.folder ? ' · ' + ((folderById(have.folder) || {}).name || '') : ''}`, have: u.id });
  return true;
}
async function uploadDoc(u, buf, set) {   // a 한글 file: opened first, so only one that can be read is taken in
  const [{ openHwp }, { putHwp, hwpWords }] = await Promise.all([import('./hwpfile.js'), import('./app-hwp.js')]);
  let doc; try { doc = await openHwp(new Uint8Array(buf)); } catch (e) { set('error', { msg: e.hwp ? e.message : '열 수 없는 한글 파일입니다', bad: true }); return; }
  const id = u.id = await pdfkit.sha256id(buf);
  if (await isThere(u, set)) return;
  if (!fileById(id) && S.index.files.reduce((s, f) => s + (f.size || 0), 0) + buf.byteLength > CAP) { set('error', { msg: FULL_MSG, full: true }); return; }
  const words = openingOf(hwpWords(doc)); await waitedFor(u, (r) => told(words, r));
  set('up', { p: 0 });
  await putHwp(new Uint8Array(buf), u.name, u.folder, doc, { onProgress: (p) => { u.p = p; renderUploads(); } });
  set('done', { twin: twinOf(id) }); renderBg();
}
// a PDF that opens, is not on the shelf and has room there, its id noted; null: refused, its row says why
async function openPdf(u, buf, set) {
  if (!/%PDF-/.test(new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(1024, buf.byteLength))))) { set('error', { msg: 'PDF 파일이 아닙니다', bad: true }); return null; }
  const id = u.id = await pdfkit.sha256id(buf);
  if (!fileById(id) && S.index.files.reduce((s, f) => s + (f.size || 0), 0) + buf.byteLength > CAP) { set('error', { msg: FULL_MSG, full: true }); return null; }
  if (await isThere(u, set)) return null;
  try { return await pdfkit.openBytes(buf); }
  catch (e) { if (offline(e)) throw e; set('error', { msg: e && e.name === 'PasswordException' ? '암호가 걸린 PDF는 올릴 수 없습니다' : '열 수 없는 PDF입니다', bad: true }); return null; }   // (bad: the file itself — 다시 could only fail the same way, so its row offers 닫기)
}
// which paper it is: KCI's record of it says its author, its title and where it was published (c.known). One the index does not
// hold is named by its first page where that is sure (biblio.confirm: two witnesses); what is not is looked up in the
// catalogues next (libraryInfo), and offered if they do not bear it out. → { first: its first pages as read, c, rec }
async function whichPaper(u, doc) {
  if (!u.orig) u.orig = u.name = naming.tidyFileName(u.name);   // (….pdf.pdf, a stray ` at the end: the file's own name, tidied)
  if (u.kciOk && u.known) u.name = u.orig;   // keep the download name on a read failure or conflict
  let first = null, c = null, rec = null, front = [];
  const asked = u.known ? [u.known] : u.pressed ? await soughtAll() : await lately();
  try {
    front = [(await pdfkit.pageItems(doc, 0)).page, doc.numPages > 1 ? (await pdfkit.pageItems(doc, 1)).page : null];
    if (!u.kciOk && !asked.some((r) => told(front, r)) && await isJudgment(u, doc, front)) return {};
    if (!u.given) await wholeIssue(u, doc, front, asked);
  } catch (e) { /* taken as a paper */ }
  if (!u.given) try {
    const [p1, p2] = front;
    first = await nameFromBand(doc, p1, p2, naming.withFileName(naming.readFirstPages(p1, p2, await morePages(doc), await kci.names()), u.orig || u.name), u.orig || u.name);
    c = await confirmOf({ orig: u.orig, name: u.name, folder: u.folder }, first);
    rec = c && c.known;
    // (a scan has no words: the number of the address pressed, in its name, says which paper was pressed for it; another number, that it is another)
    const node = nodeOf(u.orig), pressed = !u.known && node && (await soughtAll()).find((r) => nodeOf(r.url) === node);
    if (pressed) Object.assign(u, { known: pressed, chosen: true });
    const is = (r) => (rec ? sameWork(rec, r) : titleOn([p1, p2], r.title, r.authors) && !knownConflict(r, first));
    if (!u.known || !is(u.known)) u.known = (await soughtAll()).find(is) || u.known;
    const words = wordsOn([p1, p2]), theirs = nodeOf(u.known?.url), other = !!node && !!theirs && node !== theirs;
    const same = !!(rec && u.known) && sameWork(rec, u.known), conflict = rec ? !!u.known && !same : knownConflict(u.known, first);
    // (a scan has no words to bear it out: the paper it was put in for, if the owner chose one, is taken at their word)
    u.sure = !!u.known && !conflict && (same || u.kciOk || titleOn([p1, p2], u.known.title, u.known.authors) || (u.chosen && !words && !other));
    // (a scan has no words to tell it from the one pressed: it is shown, under its own name)
    await waitedFor(u, (r) => (u.sure ? r.name === u.known.name : words ? told([p1, p2], r) : !u.known && !herePaper(r) && !(node && nodeOf(r.url))));
    if (u.sure) {
      if (same) u.known = { ...u.known, name: rec.name + '.pdf', title: rec.row.t, line: rec.line };
      u.name = u.known.name;
      // (the record has only numbers — 51, 3 — and a journal's unit is guessed until learnt: 권 for 집, no 통권; the paper's own
      // 권호 as it prints it, when it bears the same numbers, is the one kept)
      const rd = [c && c.line, c && c.suggest && c.suggest.line].find((l) => l && l.issue);
      if (rd) u.known = { ...u.known, line: { ...u.known.line, issue: sameIssue(u.known.line.issue, rd.issue) } };
      renderUploads();
    }
    else if ((rec || !conflict) && (S.prefs.autoName !== false || u.came) && c && c.name) { u.name = c.name + '.pdf'; renderUploads(); }   // (chosen for another paper: it is named as what it is)
    if (u.pressed && !u.sure && (words ? !asked.some((r) => told([p1, p2], r)) : other)) u.note = OTHER;
  } catch (e) { /* keeps the file's own name */ }
  return { first, c, rec };
}
async function isJudgment(u, doc, front) {
  const words = (pages) => pages.flatMap((p) => linesOf(p).map((l) => l.s)), is = judgmentOf(words(front));
  if (!is) return false;
  const last = []; if (!is.day) for (let n = Math.max(0, doc.numPages - 2); n < doc.numPages; n++) last.push((await pdfkit.pageItems(doc, n)).page);
  is.day = dayOf(is, words(last));
  Object.assign(u, { given: true, is, known: null, name: caseName(is, u.name) || u.name, note: u.pressed ? OTHER : u.note }); renderUploads();
  return true;
}
async function sendThumb(id, doc) {   // → whether it has a picture
  try { const b = await pdfkit.thumbnail(doc); if (!b) return false; await api.putMeta(id, 'thumb', b, 'image/jpeg'); await store.put('thumbs', id, b).catch(() => {}); return true; } catch (e) { return false; }
}
// its row, with what its record says of it, in one word to the library. (sure: the record's line, as the owner's: nothing read or
// looked up later is laid over it, nothing offered.) → its line
async function shelve(u, { rec }, file) {
  const id = u.id, line = u.sure ? u.known.line : rec ? rec.line : null;
  const says = line ? { paper: line, ...match.restOf(rec ? rec.row : { ...u.known, t: u.known.title, a: u.known.authors }, u.name), ...(u.sure ? { paperLock: true, nameLock: true } : {}), suggest: null } : u.given ? judged(u.is) : null;
  // (one from the inbox has its row already: it is written into)
  const row = (folder) => (u.came ? { op: 'updateFile', id, set: { pending: false, ...(nameFree(fileById(id)) ? { name: u.name } : {}), ...file } } : { op: 'addFile', file: { id, name: u.name, orig: u.orig, folder, ...file, text: false } });
  const add = (folder) => api.opsTogether([row(folder), ...(says ? [{ op: 'updateFile', id, set: says }] : [])]);
  let r = await add(u.folder);
  if (!r.results[0].ok && r.results[0].error === 'no_folder') r = await add(null);
  if (line) S.info[id] = line;
  await takeIndex(r.index);
  return line;
}
async function shelveTexts(u, doc, t, c, line) {
  const id = u.id;
  stampPaper(t, line || paperOf(c && c.line));
  notePaper(id, t);
  const against = !u.sure && !!line && refuted(id, line);   // (it cites works newer than the record's year: another paper's record)
  if (against) { stampPaper(t, null); S.info[id] = null; }
  await api.putMeta(id, 'text', await pdfkit.gzipJSON(t), 'application/gzip');
  await store.put('texts', id, t).catch(() => {});
  const scan = (await pdfkit.picturePages(doc, t.pages).catch(() => [])).length;   // a scan: its words are read next (글자 읽기)
  const r = await api.opsTogether([{ op: 'updateFile', id, set: { text: true, ...(scan ? { scan } : {}), ...(against ? { paper: null, title: null } : {}) } }]);
  await takeIndex(r.index);
  if (scan) ocrSoon(1500);
}
// papers on the shelf whose words (or picture) did not reach the server — the line broke off, the app was shut —: read again from
// this device's copy, or 검색 would never find a word of them. Tried again while there is no line; what cannot be read is let be
const sick = (e) => e.status >= 500 && e.code !== 'full';   // (the server in trouble)
let mending = false; const unread = new Set();
async function mendTexts() {
  if (mending || !syncOn) return;
  mending = true; clearTimeout(mendTexts.t);
  const less = (f) => !!f && !f.trashed && !f.pending && (!f.text || (!f.thumb && !isDoc(f))) && S.cached.has(f.id) && !unread.has(f.id) && !going(f.id);
  try {
    for (const { id } of liveFiles().filter(less)) {
      await fgWait();
      const f = fileById(id); if (!less(f)) continue;
      if (noNet() || api.serverDown() || document.hidden) { mendTexts.t = setTimeout(mendTexts, 30000); break; }
      let doc = null;
      try {
        const buf = await (await getBytes(f)).arrayBuffer(), hwp = isDoc(f) && await Promise.all([import('./hwpfile.js'), import('./app-hwp.js')]);
        if (!hwp) doc = await pdfkit.openBytes(buf);
        if (!f.text) await shelveTexts({ id, sure: true }, doc, hwp ? hwp[1].hwpWords(await hwp[0].openHwp(new Uint8Array(buf))) : await pdfkit.textIndex(doc, A), null, f.paper);
        if (!hwp && !f.thumb) { if (await sendThumb(id, doc)) await takeIndex((await api.opsTogether([{ op: 'updateFile', id, set: { thumb: true } }])).index); else unread.add(id); }
      } catch (e) {
        if (offline(e) || sick(e)) { mendTexts.t = setTimeout(mendTexts, 30000); break; }
        if (e.status !== undefined && e.status !== 413) break;   // (a refusal, not the file's fault)
        unread.add(id);
      }
      finally { doc?.destroy(); }
    }
  } finally { mending = false; }
}
// a PDF read and given its row: its paper, its picture, then its words. (there: once its bytes are on the server)
async function takeIn(u, doc, set, there) {
  const id = u.id, picture = sendThumb(id, doc), paper = await whichPaper(u, doc), { first, c, rec } = paper;
  let read = 0; const reading = pdfkit.textIndex(doc, A, (p) => { read = p; if (u.status === 'index') { u.p = p; renderUploads(); } return fgWait(); }).catch(() => null);
  const line = await shelve(u, paper, { ...await there(), pages: doc.numPages, thumb: await picture });
  if (u.start >= 0) savePosition(id, { page: u.start, y: 0 }, doc.numPages, true);
  renderBg();
  set('index', { p: read });
  settled(u);
  // page texts for search: after the file is safely stored, so a failure here never loses the upload
  const t = await reading;
  if (t) try { await shelveTexts(u, doc, t, c, line); } catch (e) { /* mendTexts, soon */ }
  const f = fileById(id); if (f && (!f.text || !f.thumb)) { clearTimeout(mendTexts.t); mendTexts.t = setTimeout(mendTexts, 5000); }
  if (!u.given) { readings.set(id, first); if (!u.sure && !rec) { await confirmLater(id); upNew.add(id); } }
  u.as = u.sure ? u.known.name : rec ? rec.name : c?.name || c?.suggest?.name;
  set('done', { twin: twinOf(id, u.as), ...(u.note ? { msg: u.note } : {}) });
  renderBg();
  libSoon();   // what its first page did not say: asked of the libraries now, not at the next start
  // (the word on what wants the owner's look comes once the catalogues answered — or a minute after the last upload)
  clearTimeout(upCheck.t); upCheck.t = setTimeout(() => upCheck(true), 60000);
}
/* ---------- PDFs that came by the server's inbox (the iPad's shortcut) ----------
   On the shelf already, unread: read here as one put in here is. had: the ids listed before the list that brought them — a paper
   pressed here that another device of the room has read first comes with its name. */
let inbox = [];
async function readInbox(had) {
  const away = () => { if (document.hidden) document.addEventListener('visibilitychange', () => readInbox(had), { once: true }); return document.hidden; };   // (read when one is back)
  if (inbox.length || !navigator.onLine || away()) return;
  const sent = await lately(), titles = shelfTitles(), here = new Map(sent.map((r) => [r, herePaper(r, titles)])), wanted = sent.filter((r) => !here.get(r));
  const theirs = (f) => sent.find((r) => here.get(r) === f), all = liveFiles().filter((f) => f.pending || (had && !had.has(f.id) && theirs(f)));
  if (inbox.length) return;
  inbox = all.map((f) => {
    const pressed = wanted.some((r) => f.added > r.at - 6e4);   // (a minute: the server's clock and this one)
    return { id: f.id, name: f.name, orig: f.orig || '', folder: f.folder, status: 'read', came: true, one: all.length === 1, pressed, tell: pressed };
  });
  try {
    for (const u of inbox) {
      if (!navigator.onLine || away()) break;
      const f = fileById(u.id); if (!f) { u.tell = false; continue; }
      if (!f.pending) { u.tell = false; const is = u.one && theirs(f); if (is) bringUp(u.id, { sent: is, came: true }); continue; }
      let doc = null;
      try {
        doc = await getBytes(f).then((b) => b.arrayBuffer()).then((b) => pdfkit.openBytes(b)).catch((e) => { if (offline(e) || (e.status && e.status !== 404)) throw e; return null; });
        if (doc) await takeIn(u, doc, (status, extra) => Object.assign(u, { status }, extra), () => ({}));
        else { await takeIndex((await api.opsTogether([{ op: 'updateFile', id: u.id, set: { pending: false } }])).index); Object.assign(u, { status: 'error', msg: '열 수 없는 PDF입니다', bad: true }); settled(u); }   // (it stays as it came)
      } catch (e) { break; } finally { doc?.destroy(); }
    }
  } finally { inbox = []; }
}
async function uploadOne(u) {
  const set = (status, extra = {}) => { Object.assign(u, { status }, extra); renderUploads(); };
  let doc = null;
  try {
    set('read');
    const buf = await u.file.arrayBuffer();
    if (isDoc(u)) { await uploadDoc(u, buf, set); return; }
    doc = await openPdf(u, buf, set);
    if (!doc) return;
    // on its way at once, while its names, its picture and its pages are read: the shelf has it only when it is all there
    const id = u.id, blob = new Blob([buf], { type: 'application/pdf' });
    set('up', { p: 0 });
    const sending = api.uploadFile(id, blob, (p) => { u.p = p; renderUploads(); }, u.tried);
    u.tried = true; sending.catch(() => {});   // (told below, where it is waited for)
    await takeIn(u, doc, set, async () => {
      await sending;
      await store.put('files', id, blob).then(() => S.cached.add(id), () => {});   // (no room here: fetched again when read. Before its row: should the answer be lost, mendTexts reads it from here)
      return { size: blob.size };
    });
  } catch (e) {
    // the line gone, the lock up, or the server in trouble (that once for each file: it could be the file): it waits, and goes by itself
    const locked = e.code === 'app_locked';
    if (offline(e) || locked || (sick(e) && !u.again)) {
      u.again ||= sick(e);
      noLine ||= locked && lockShown ? -1 : setTimeout(goOnUploads, 15000);   // (-1: until the PIN is given, sendKept in app.js)
      set('wait', { p: 0 });
      if (offline(e)) heldUp(u);
      return;
    }
    set('error', { msg: e.code === 'full' ? FULL_MSG : e.code === 'too_large' ? '파일이 너무 큽니다' : '올리지 못했습니다', full: e.code === 'full', all: !!e.all, bad: e.code === 'too_large' });
  } finally { doc?.destroy(); }
}
let shut = false;   // ✕ pressed while files are on their way: they go on out of sight, till one fails, all have ended or more come
function renderUploads() {
  const box = $('.uploads'); if (!box) return;
  const room = (px) => { const v = px ? px + 'px' : ''; if (document.documentElement.style.getPropertyValue('--up-room') !== v) { if (v) document.documentElement.style.setProperty('--up-room', v); else document.documentElement.style.removeProperty('--up-room'); } };
  const active = S.uploads.filter((u) => !['done', 'dup', 'error'].includes(u.status)).length; if (!active) shut = false;
  if (!S.uploads.length || shut) { if (!box.hidden) box.hidden = true; room(0); return; }
  const label = { wait: noLine || noNet() ? WAITS : '기다리는 중', read: '확인하는 중', up: '올리는 중', index: '본문 색인 중', done: '완료', dup: '', error: '' };
  if (box.hidden) box.hidden = false;
  // (the panel's frame once; its head drawn only when it changes, its rows keyed: the row going up is drawn anew with each
  // step, the others — 열기 on a file already there, 다시 — stay the very buttons they are, so a press on one is never lost)
  if (!box._up || box._up.top.parentNode !== box || box._up.ul.parentNode !== box) { box.innerHTML = '<div class="up-top"></div><ul></ul>'; box._html = null; box._up = { top: box.firstElementChild, ul: box.lastElementChild }; }
  const chk = (u) => u.status === 'done' && u.id && !upNew.has(u.id) && !!offerOf(fileById(u.id));   // (once looked up: upCheck)
  const nFail = S.uploads.filter(failed).length, nChk = active ? 0 : S.uploads.filter(chk).length, twin = (u) => (u.twin && fileById(u.twin) ? u.twin : '');
  paint(box._up.top, `<div class="up-h"><b>${active ? `올리는 중 ${S.uploads.filter(shelved).length}/${S.uploads.length}` : (nFail ? `올리지 못함 ${nFail}편` : '올리기 끝') + (nChk ? ` · ${nChk}편 확인 필요` : '')}</b><button class="ib" data-x aria-label="닫기">${I.close}</button></div>
    ${S.uploads.some((u) => u.status === 'error' && u.full) ? `<p class="up-note">${S.uploads.some((u) => u.status === 'error' && u.all) ? '서버 전체의 저장 공간이 찼습니다.' : `저장 공간(${size(CAP)})이 찼습니다. 휴지통을 비우거나 논문을 지운 뒤 <b>다시</b>를 누르세요.`}</p>` : ''}
    ${S.uploads.length > 30 ? `<p class="up-sum">${S.uploads.filter((u) => u.status === 'done').length}편 완료${S.uploads.filter((u) => u.status === 'dup').length ? ` · 이미 있던 ${S.uploads.filter((u) => u.status === 'dup').length}편` : ''}${S.uploads.filter((u) => u.status === 'error').length ? ` · 실패 ${S.uploads.filter((u) => u.status === 'error').length}편` : ''}${active ? ` · 남은 ${active}편` : ''}</p>` : ''}`);
  patchList(box._up.ul, (S.uploads.length > 30 ? S.uploads.filter((u) => !['done', 'dup', 'wait'].includes(u.status) || twin(u)).concat(S.uploads.filter((u) => u.status === 'wait').slice(0, 3)) : [...S.uploads.filter(failed), ...S.uploads.filter((u) => !failed(u))]), (u) => u.key, (u) => `<li class="${u.status}${u.status === 'dup' ? ' up-dup' : ''}${twin(u) || u.note ? ' up-twin' : ''}"><span class="n">${esc(shownName((u.status !== 'dup' && shelved(u) && fileById(u.id)) || { name: u.name }))}</span><span class="s">${u.msg ? esc(u.msg) : twin(u) ? '완료 · 같은 제목 있음' : label[u.status]}${u.status === 'up' || u.status === 'index' ? ' ' + Math.round(u.p * 100) + '%' : ''}</span>${u.status === 'error' ? (u.bad ? `<button class="btn small ghost" data-up-drop="${u.key}">닫기</button>` : `<button class="btn small" data-retry="${u.key}">다시</button>`) : u.status === 'dup' && u.have && fileById(u.have) ? `<button class="btn small ghost" data-up-open="${u.have}">열기</button>` : chk(u) ? `<button class="btn small ghost" data-up-chk="${u.id}">확인</button>` : shelved(u) && u.id && fileById(u.id) ? `<button class="btn small ghost" data-up-open="${twin(u) || u.id}">${twin(u) ? '기존 파일 ' : ''}열기</button>` : ''}<i class="upbar"><b style="width:${u.status === 'done' || u.status === 'dup' ? 100 : Math.round((u.status === 'up' ? u.p * 0.9 : u.status === 'index' ? 0.9 + u.p * 0.1 : 0) * 100)}%"></b></i></li>`);
  // (a file already on the shelf is a finished one too — its row grey, with the way to it: the panel goes by itself 5 s after
  // the last one is done; one that failed keeps it, for 다시)
  room(Math.ceil(box.getBoundingClientRect().height) + 18);   // (the list's end kept clear of the panel: room at its foot, nothing above moves)
  clearTimeout(S.upT);
  const finished = () => S.uploads.length && S.uploads.every((u) => ['done', 'dup'].includes(u.status) && !u.note);
  if (!active && finished()) S.upT = setTimeout(() => { if (finished()) { S.uploads = []; renderUploads(); } }, 5000);
  box.onclick = (e) => {
    if (e.target.closest('[data-x]')) { if (active) shut = true; else S.uploads = []; renderUploads(); return; }
    const uc = e.target.closest('[data-up-chk]'); if (uc) { checkSheet(uc.dataset.upChk); return; }
    const op = e.target.closest('[data-up-open]'); if (op) { S.uploads = S.uploads.filter((u) => (u.have || twin(u) || u.id) !== op.dataset.upOpen); renderUploads(); openFile(op.dataset.upOpen); return; }
    const dr = e.target.closest('[data-up-drop]'); if (dr) { S.uploads = S.uploads.filter((x) => x.key !== dr.dataset.upDrop); renderUploads(); return; }
    const r = e.target.closest('[data-retry]'); if (r) retry(S.uploads.filter((x) => x.key === r.dataset.retry));
  };
}

export { fileKinds, takeDrops, pickPdf, seek, soughtAll, comingIn, uploadBox, upload, renderUploads, mendTexts, readInbox, takeShared, takeOpened, goOnUploads };
