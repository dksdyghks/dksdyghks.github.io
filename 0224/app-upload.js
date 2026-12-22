// 책장 (app.js's part): upload
import * as api from './api.js';
import * as store from './store.js';
import { pdfkit, A, naming, papers, kci, $, esc, noNet, offline, S, I, folderTrashed, fileById, folderById, folderPath } from './app.js';
import { renderBg, paint, patchList } from './app-draw.js';
import { CAP } from './app-shelf.js';
import { openFile } from './app-reading.js';
import { morePages, nameFromBand, ocrSoon } from './app-ocr.js';
import { notePaper, paperOf, stampPaper, readings, confirmOf, offerOf, confirmLater, upNew, upCheck, checkSheet, libSoon } from './app-paper-info.js';
import { isDoc, toast, sheet, closeSheet, stem, rid } from './app-ui.js';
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
function uploadBox() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) { $('.file-in').click(); return; }   // iPad, phone: the system picker
  const where = S.view.kind === 'home' && S.view.folder ? folderPath(S.view.folder).map((f) => f.name).join(' › ') : '책장';
  const box = sheet(`<h2>파일 올리기</h2><div class="drop-zone" tabindex="0">${I.up}<p>PDF나 한글 파일을 여기로 끌어다 놓으세요</p><div class="pick-row"><button class="btn primary pick-file">파일 고르기</button><button class="btn pick-dir">폴더째 고르기</button></div></div><p class="drop-where">올릴 곳 · ${esc(where)}</p>`);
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
  if (/[?&]shared=1/.test(location.search)) history.replaceState(history.state, '', location.pathname + location.hash);
  const name = 'shelf-inbox:' + new URL('./', location.href).href;
  try {
    if (!window.caches || !navigator.onLine || !(await caches.has(name))) return;   // (offline: kept for when the shelf opens online)
    const c = await caches.open(name), files = [];
    for (const req of await c.keys()) {
      const r = await c.match(req);
      if (r) files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || '') || '공유한 PDF.pdf', { type: r.headers.get('content-type') || 'application/pdf' }));
      await c.delete(req);
    }
    await caches.delete(name);
    if (files.length) upload(files);
  } catch (e) { /* left in the inbox: taken in the next time the shelf opens */ }
}
// known: a paper put in from its own sheet (a catalogue's record the owner chose) — { name, title, authors, doi, line }: when the PDF is
// that paper (KCI's own file of it, or its first pages bear the title and authors), its name and line are written as the record has them
async function upload(fileList,kciOriginal='',known=null) {
  const pdfs = fileList.filter((f) => /\.(?:pdf|hwpx?)$/i.test(f.name) || f.type === 'application/pdf');
  const skipped = fileList.length - pdfs.length;
  if (skipped) toast(`PDF나 한글 파일이 아닌 ${skipped}개는 건너뛰었습니다`);
  if (!pdfs.length) return;
  const folder = S.view.kind === 'home' ? (S.view.folder || null) : null;
  // Keep the KCI identifier for bibliography checks even with a readable display name.
  const orig=pdfs.length===1 && /^KCI_FI\d{9}\.pdf$/.test(kciOriginal)?kciOriginal:'';
  const kn = pdfs.length === 1 && known && known.line ? known : null;
  for (const file of pdfs) S.uploads.push({ key: rid(8), file, name: file.name, orig, kciOk: !!orig, known: kn, size: file.size, folder, status: 'wait', p: 0 });
  renderUploads();
  pumpUploads();
}
let running = 0;
function pumpUploads() {
  while (running < 2) {
    const u = S.uploads.find((x) => x.status === 'wait');
    if (!u) break;
    running++;
    uploadOne(u).finally(() => { running--; renderUploads(); pumpUploads(); });
  }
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
const nums = (v) => (String(v || '').match(/\d+/g) || []).map(Number);
function sameIssue(rec, read) {   // the record's 권호, or the paper's printing of it (every number of the record in it)
  const r = nums(rec), p = nums(read);
  return p.length && (!r.length || r.every((n) => p.includes(n))) ? String(read).trim() : rec;
}
async function uploadDoc(u, buf, set) {   // a 한글 file: opened first, so only one that can be read is taken in
  const [{ openHwp }, { putHwp }] = await Promise.all([import('./hwpfile.js'), import('./app-hwp.js')]);
  let doc; try { doc = await openHwp(new Uint8Array(buf)); } catch (e) { set('error', { msg: e.hwp ? e.message : '열 수 없는 한글 파일입니다', bad: true }); return; }
  const id = await pdfkit.sha256id(buf), have = fileById(id); u.id = id;
  if (have && !have.trashed && !folderTrashed(have.folder)) { set('dup', { msg: `이미 있습니다${have.folder ? ' · ' + ((folderById(have.folder) || {}).name || '') : ''}`, have: id }); return; }
  if (!have && S.index.files.reduce((s, f) => s + (f.size || 0), 0) + buf.byteLength > CAP) { set('error', { msg: FULL_MSG, full: true }); return; }
  set('up', { p: 0 });
  await putHwp(new Uint8Array(buf), u.name, u.folder, doc, (p) => { u.p = p; renderUploads(); });
  set('done'); renderBg();
}
async function uploadOne(u) {
  const set = (status, extra = {}) => { Object.assign(u, { status }, extra); renderUploads(); };
  try {
    set('read');
    const buf = await u.file.arrayBuffer();
    if (isDoc(u)) { await uploadDoc(u, buf, set); return; }
    if (!/%PDF-/.test(new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(1024, buf.byteLength))))) { set('error', { msg: 'PDF 파일이 아닙니다', bad: true }); return; }
    const id = await pdfkit.sha256id(buf);
    u.id = id;
    if (!fileById(id) && S.index.files.reduce((s, f) => s + (f.size || 0), 0) + buf.byteLength > CAP) { set('error', { msg: FULL_MSG, full: true }); return; }
    const have = fileById(id);
    if (have && !have.trashed && !folderTrashed(have.folder)) { set('dup', { msg: `이미 있습니다${have.folder ? ' · ' + ((folderById(have.folder) || {}).name || '') : ''}`, have: have.id }); return; }
    let doc;
    try { doc = await pdfkit.openBytes(buf); }
    catch (e) { set('error', { msg: e && e.name === 'PasswordException' ? '암호가 걸린 PDF는 올릴 수 없습니다' : '열 수 없는 PDF입니다', bad: true }); return; }   // (bad: the file itself — 다시 could only fail the same way, so its row offers 닫기)
    const pages = doc.numPages;
    if (!u.orig) u.orig = u.name = naming.tidyFileName(u.name);   // (….pdf.pdf, a stray ` at the end: the file's own name, tidied)
    if (u.kciOk && u.known) u.name = u.orig;   // keep the download name on a read failure or conflict
    // what the first page says: "저자_제목" and where it was published — written only where it is sure (biblio.confirm: two
    // witnesses); what is not is looked up in the catalogues next (libraryInfo), and offered if they do not bear it out
    let first = null, c = null;
    try {
      const p1 = (await pdfkit.pageItems(doc, 0)).page;
      const p2 = pages > 1 ? (await pdfkit.pageItems(doc, 1)).page : null;
      first = await nameFromBand(doc, p1, p2, naming.withFileName(naming.readFirstPages(p1, p2, await morePages(doc), await kci.names()), u.orig || u.name), u.orig || u.name);
      c = await confirmOf({ orig: u.orig, name: u.name, folder: u.folder }, first);
      const conflict = knownConflict(u.known, first);
      u.sure = !!u.known && !conflict && (u.kciOk || titleOn([p1, p2], u.known.title, u.known.authors));
      if (u.sure) {
        u.name = u.known.name;
        // (the record has only numbers — 51, 3 — and a journal's unit is guessed until learnt: 권 for 집, no 통권; the paper's own
        // 권호 as it prints it, when it bears the same numbers, is the one kept)
        const rd = [c && c.line, c && c.suggest && c.suggest.line].find((l) => l && l.issue);
        if (rd) u.known = { ...u.known, line: { ...u.known.line, issue: sameIssue(u.known.line.issue, rd.issue) } };
        renderUploads();
      }
      else if (!conflict && S.prefs.autoName !== false && c && c.name) { u.name = c.name + '.pdf'; renderUploads(); }
    } catch (e) { /* keeps the file's own name */ }
    let thumb = null;
    try { thumb = await pdfkit.thumbnail(doc); } catch (e) { /* no picture */ }
    set('up', { p: 0 });
    await api.uploadFile(id, new Blob([buf], { type: 'application/pdf' }), (p) => { u.p = p; renderUploads(); });
    if (thumb) { try { await api.putMeta(id, 'thumb', thumb, 'image/jpeg'); await store.put('thumbs', id, thumb); } catch (e) { thumb = null; } }
    const r = await api.ops([{ op: 'addFile', file: { id, name: u.name, orig: u.orig, folder: u.folder, size: buf.byteLength, pages, thumb: !!thumb, text: false } }]);
    const res = r.results[0];
    if (!res.ok && res.error === 'no_folder') await api.ops([{ op: 'addFile', file: { id, name: u.name, orig: u.orig, folder: null, size: buf.byteLength, pages, thumb: !!thumb, text: false } }]);
    S.index = r.index;
    if (u.sure) {   // (the record's line, as the owner's: nothing read or looked up later is laid over it, nothing offered)
      try { const r3 = await api.ops([{ op: 'updateFile', id, set: { paper: u.known.line, paperLock: true, nameLock: true, suggest: null } }]); S.index = r3.index; S.info[id] = u.known.line; }
      catch (e) { u.sure = false; }
    }
    await store.put('files', id, new Blob([buf], { type: 'application/pdf' })); S.cached.add(id);
    renderBg();
    set('index', { p: 0 });
    // page texts for search: after the file is safely stored, so a failure here never loses the upload
    try {
      const t = await pdfkit.textIndex(doc, A, (p) => { u.p = p; renderUploads(); });
      stampPaper(t, u.sure ? u.known.line : paperOf(c && c.line));
      notePaper(id, t);
      const gz = await pdfkit.gzipJSON(t);
      await api.putMeta(id, 'text', gz, 'application/gzip');
      await store.put('texts', id, t);
      const scan = (await pdfkit.picturePages(doc, t.pages).catch(() => [])).length;   // a scan: its words are read next (글자 읽기)
      const r2 = await api.ops([{ op: 'updateFile', id, set: { text: true, ...(scan ? { scan } : {}) } }]);
      S.index = r2.index;
      if (scan) ocrSoon(1500);
    } catch (e) { /* search will not include this file */ }
    doc.destroy();
    await store.put('kv', 'index', S.index);
    readings.set(id, first); if (!u.sure) { await confirmLater(id); upNew.add(id); }
    set('done');
    renderBg();
    libSoon();   // what its first page did not say: asked of the libraries now, not at the next start
    // (the word on what wants the owner's look comes once the catalogues answered — or a minute after the last upload)
    clearTimeout(upCheck.t); upCheck.t = setTimeout(() => upCheck(true), 60000);
  } catch (e) {
    set('error', { msg: offline(e) ? (noNet() ? '인터넷 연결이 끊겼습니다' : '서버에 닿지 않습니다') : e.code === 'full' ? FULL_MSG : e.code === 'too_large' ? '파일이 너무 큽니다' : '올리지 못했습니다', full: e.code === 'full' });
  }
}
function renderUploads() {
  const box = $('.uploads'); if (!box) return;
  const room = (px) => { const v = px ? px + 'px' : ''; if (document.documentElement.style.getPropertyValue('--up-room') !== v) { if (v) document.documentElement.style.setProperty('--up-room', v); else document.documentElement.style.removeProperty('--up-room'); } };
  if (!S.uploads.length) { if (!box.hidden) box.hidden = true; room(0); return; }
  const active = S.uploads.filter((u) => !['done', 'dup', 'error'].includes(u.status)).length;
  const label = { wait: '기다리는 중', read: '확인하는 중', up: '올리는 중', index: '본문 색인 중', done: '완료', dup: '', error: '' };
  if (box.hidden) box.hidden = false;
  // (the panel's frame once; its head drawn only when it changes, its rows keyed: the row going up is drawn anew with each
  // step, the others — 열기 on a file already there, 다시 — stay the very buttons they are, so a press on one is never lost)
  if (!box._up || box._up.top.parentNode !== box || box._up.ul.parentNode !== box) { box.innerHTML = '<div class="up-top"></div><ul></ul>'; box._html = null; box._up = { top: box.firstElementChild, ul: box.lastElementChild }; }
  const chk = (u) => u.status === 'done' && u.id && !upNew.has(u.id) && !!offerOf(fileById(u.id));   // (once looked up: upCheck)
  const nChk = active ? 0 : S.uploads.filter(chk).length;
  paint(box._up.top, `<div class="up-h"><b>${active ? `올리는 중 ${S.uploads.length - active}/${S.uploads.length}` : '올리기 끝' + (nChk ? ` · ${nChk}편 확인 필요` : '')}</b>${active ? '' : '<button class="ib" data-x aria-label="닫기">' + I.close + '</button>'}</div>
    ${S.uploads.some((u) => u.status === 'error' && u.full) ? '<p class="up-note">저장 공간(9GB)이 찼습니다. 휴지통을 비우거나 논문을 지운 뒤 <b>다시</b>를 누르세요.</p>' : ''}
    ${S.uploads.length > 30 ? `<p class="up-sum">${S.uploads.filter((u) => u.status === 'done').length}편 완료${S.uploads.filter((u) => u.status === 'dup').length ? ` · 이미 있던 ${S.uploads.filter((u) => u.status === 'dup').length}편` : ''}${S.uploads.filter((u) => u.status === 'error').length ? ` · 실패 ${S.uploads.filter((u) => u.status === 'error').length}편` : ''}${active ? ` · 남은 ${active}편` : ''}</p>` : ''}`);
  patchList(box._up.ul, (S.uploads.length > 30 ? S.uploads.filter((u) => !['done', 'dup', 'wait'].includes(u.status)).concat(S.uploads.filter((u) => u.status === 'wait').slice(0, 3)) : S.uploads), (u) => u.key, (u) => `<li class="${u.status}${u.status === 'dup' ? ' up-dup' : ''}"><span class="n">${esc(stem(u.name))}</span><span class="s">${u.msg ? esc(u.msg) : label[u.status]}${u.status === 'up' || u.status === 'index' ? ' ' + Math.round(u.p * 100) + '%' : ''}</span>${u.status === 'error' ? (u.bad ? `<button class="btn small ghost" data-up-drop="${u.key}">닫기</button>` : `<button class="btn small" data-retry="${u.key}">다시</button>`) : u.status === 'dup' && u.have && fileById(u.have) ? `<button class="btn small ghost" data-up-open="${u.have}">열기</button>` : chk(u) ? `<button class="btn small ghost" data-up-chk="${u.id}">확인</button>` : ''}<i class="upbar"><b style="width:${u.status === 'done' || u.status === 'dup' ? 100 : Math.round((u.status === 'up' ? u.p * 0.9 : u.status === 'index' ? 0.9 + u.p * 0.1 : 0) * 100)}%"></b></i></li>`);
  // (a file already on the shelf is a finished one too — its row grey, with the way to it: the panel goes by itself 5 s after
  // the last one is done; one that failed keeps it, for 다시)
  room(Math.ceil(box.getBoundingClientRect().height) + 18);   // (the list's end kept clear of the panel: room at its foot, nothing above moves)
  clearTimeout(S.upT);
  const finished = () => S.uploads.length && S.uploads.every((u) => u.status === 'done' || u.status === 'dup');
  if (!active && finished()) S.upT = setTimeout(() => { if (finished()) { S.uploads = []; renderUploads(); } }, 5000);
  box.onclick = (e) => {
    if (e.target.closest('[data-x]')) { S.uploads = []; renderUploads(); return; }
    const uc = e.target.closest('[data-up-chk]'); if (uc) { checkSheet(uc.dataset.upChk); return; }
    const op = e.target.closest('[data-up-open]'); if (op) { S.uploads = S.uploads.filter((u) => u.have !== op.dataset.upOpen); renderUploads(); openFile(op.dataset.upOpen); return; }
    const dr = e.target.closest('[data-up-drop]'); if (dr) { S.uploads = S.uploads.filter((x) => x.key !== dr.dataset.upDrop); renderUploads(); return; }
    const r = e.target.closest('[data-retry]'); if (r) { const u = S.uploads.find((x) => x.key === r.dataset.retry); if (u) { u.status = 'wait'; u.msg = ''; u.full = false; u.p = 0; renderUploads(); pumpUploads(); } }
  };
}

export { filesFromDrop, uploadBox, upload, renderUploads, takeShared };
