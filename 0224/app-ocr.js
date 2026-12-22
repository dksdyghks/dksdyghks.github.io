// 책장 (app.js's part): 스캔본 글자 읽기 (OCR)
import * as api from './api.js';
import * as store from './store.js';
import { pdfkit, A, naming, kci, unreached, offline, S, syncTags, syncOn, readerSync, liveFiles, folderTrashed, fileById } from './app.js';
import { renderBg } from './app-draw.js';
import { renderUsage } from './app-shelf.js';
import { textOf } from './app-tables.js';
import { applyPending } from './app-list.js';
import { getBytes } from './app-reading.js';
import { whenReaderIdle } from './app-marks.js';
import { notePaper, paperOf, stampPaper, stamped, readings, nameFree, confirmOf, confirmLater, settleRecord, libSoon } from './app-paper-info.js';
import { toast } from './app-ui.js';
/* ---------- 스캔본 글자 읽기 (OCR) ----------
   A paper whose pages are pictures gets its words read on this device (ocr.js; nothing leaves it but the result).
   An iPad or a computer does it on its own, one paper at a time; on a phone it waits for the file menu. The words
   go to the server, so every device can then search them, select them and mark them. */
const OCR = { id: null, done: 0, total: 0 };
let ocrRun = null;
// pages 3 to 6, for where the paper says it was published (a cover, a notice, a title page alone or a blank page can come
// before its first page): until two that carry text are in. items(i): page i as naming.js reads it (a read scan's words)
async function morePages(doc, items = async (i) => { const r = await pdfkit.pageItems(doc, i); r.pdfPage.cleanup(); return r.page; }) {
  const out = [];
  for (let i = 2, n = 0; i < Math.min(doc.numPages, 6) && n < 2; i++) {
    const pg = await items(i);
    if (!pg) break;
    out.push(pg);
    if (pg.items.some((x) => x.s && x.s.trim())) n++;
  }
  // ProQuest's document says where it was published at its end (Publication title: …): its last two pages too
  try {
    if (doc.numPages > 6) {
      const p0 = await items(0);
      if (p0 && p0.items.some((x) => /ProQuest document link/i.test(x.s || ''))) for (const i of [doc.numPages - 2, doc.numPages - 1]) { const pg = await items(i); if (pg) out.push(pg); }
    }
  } catch (e) { /* the first pages alone */ }
  return out;
}
// An author line the text layer does not carry (drawn, not written: 임 지 봉 under the title, yet no text there): that strip of
// page 1 is read like a scan, and the name read again with it. Only when the title is read but no author, and not on a phone.
async function nameFromBand(doc, p1, p2, first, fileName) {
  if (!first || first.name || !first.title || isPhone()) return first;
  const band = naming.authorBand(p1); if (!band) return first;
  let mod = null, pg = null;
  try {
    mod = await import('./ocr.js');
    pg = await doc.getPage(1);
    const vp = pg.getViewport({ scale: 1 });
    const r = await mod.readPage(pg, 'kor');
    const again = naming.withFileName(naming.readFirstPages(naming.withBand(p1, band, ocrPageItems(0, r.lines, vp.width, vp.height).items), p2), fileName);
    if (!again || !again.name) return first;
    return { ...again, journal: first.journal || again.journal, society: first.society || again.society, issue: first.issue || again.issue, date: first.date || again.date };
  } catch (e) { return first; } finally { if (pg) pg.cleanup(); if (mod && !ocrRun) mod.stop(); }
}
const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600 && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const needsOcr = (f) => !!f && f.scan > 0 && !f.ocr && !f.trashed && !f.pending && !folderTrashed(f.folder);
const isScan = (f) => !!f && f.scan > 0 && (!f.pages || f.scan * 2 >= f.pages);   // most of its pages are pictures
function ocrSoon(ms = 3000) {
  if (isPhone()) return;
  clearTimeout(ocrSoon.t); ocrSoon.t = setTimeout(() => ocrQueue(), ms);
}
// a device reads a scan on its own only up to this many pages (a longer one waits for 글자 읽기 in its menu), and never a PDF
// that turns out to have its text after all (taken for a scan by an older check: it is then marked as no scan)
const OCR_AUTO_MAX = 60;
const ocrSkip = new Set();
function ocrQueue(only) {
  if (ocrRun) return ocrRun;
  ocrRun = (async () => {
    let mod = null;
    try {
      for (;;) {
        const f = only ? fileById(only) : liveFiles().find((x) => needsOcr(x) && x.scan <= OCR_AUTO_MAX && !ocrSkip.has(x.id));
        if (!needsOcr(f) || !syncOn || !navigator.onLine) break;
        mod = mod || await import('./ocr.js');
        let r;
        try { r = await ocrFile(f, mod, !only); }
        catch (e) { if (only) toast(offline(e) ? unreached('할 수 있습니다') : '글자를 읽지 못했습니다'); break; }
        if (r === 'none' && only) toast('글자가 이미 들어 있는 PDF입니다. 따로 읽을 쪽이 없습니다');
        if (r) ocrSkip.add(f.id);
        if (only) break;
      }
    } finally {
      OCR.id = null; showOcrProgress();
      if (mod) await mod.stop();
      ocrRun = null;
    }
  })();
  return ocrRun;
}
function ocrPageItems(n, lines, W, H) {   // read words in the shape the page analysis expects (for page numbers, headings, the name)
  return { n, W, H, items: (lines || []).map((l) => ({ s: l[4].map((w) => w[2]).join(' '), x: l[0] * W, y: l[3] * H, w: (l[2] - l[0]) * W, h: (l[3] - l[1]) * H * 0.85, f: 'ocr', eol: true })) };
}
async function ocrFile(f, mod, auto) {
  const doc = await pdfkit.openBytes(await (await getBytes(f)).arrayBuffer());
  try {
    const t = (await textOf(f).catch(() => null)) || await pdfkit.textIndex(doc, A);
    const todo = await pdfkit.picturePages(doc, t.pages);
    if (!todo.length) {   // no page is a picture: not a scan after all
      const r = await api.ops([{ op: 'updateFile', id: f.id, set: { scan: 0 } }]);
      S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
      if (S.reader) { renderUsage(); readerSync(); } else renderBg();
      return 'none';
    }
    if (auto && todo.length > OCR_AUTO_MAX) return 'long';
    // each page read is kept here at once (one small record per page), so an interruption costs at most one page
    const key = (i) => 'ocr:' + f.id + ':' + i;
    const saved = { pages: {}, lang: ((await store.get('kv', 'ocr:' + f.id)) || {}).lang || 'kor' };
    for (const i of todo) { const l = await store.get('kv', key(i)); if (l) saved.pages[i] = l; }
    Object.assign(OCR, { id: f.id, total: todo.length, done: Object.keys(saved.pages).length }); showOcrProgress();
    for (const i of todo) {
      if (saved.pages[i]) continue;
      if (!fileById(f.id) || fileById(f.id).trashed) return;   // thrown away meanwhile
      const pg = await doc.getPage(i + 1);
      try { const r = await mod.readPage(pg, saved.lang); saved.pages[i] = r.lines; if (r.lang !== saved.lang) { saved.lang = r.lang; await store.put('kv', 'ocr:' + f.id, { lang: r.lang }); } }
      finally { pg.cleanup(); }
      await store.put('kv', key(i), saved.pages[i]);
      OCR.done++; showOcrProgress();
    }
    // the words go into the page texts (search), page numbers and headings are read from them, and the paper gets a name
    const pages = [];
    for (let i = 0; i < doc.numPages; i++) {
      const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: 1 });
      if (saved.pages[i]) { pages.push(ocrPageItems(i, saved.pages[i], vp.width, vp.height)); t.pages[i] = mod.textOf(saved.pages[i]); }
      else pages.push((await pdfkit.pageItems(doc, i, pg)).page);
      pg.cleanup();
    }
    try { const L = A.pageLabels(pages); if (L && L.confident) t.labels = L; } catch (e) { /* no numbering */ }
    try { const o = A.outline(pages, A.docStats(pages)); if (o && o.length && !(t.outline || []).length) t.outline = o; } catch (e) { /* no headings */ }
    t.chars = t.pages.reduce((s, x) => s + x.length, 0);
    const known = await kci.names();
    const first = (() => { try { return naming.withFileName(naming.readFirstPages(pages[0], pages[1] || null, pages.slice(2, 6), known), f.orig || f.name); } catch (e) { return null; } })();
    readings.set(f.id, first);
    const c = await confirmOf(f, first, { texts: t.pages }), rec = c && c.known;   // (KCI's record of it, else only what two witnesses bear out is written; the rest is offered)
    if (!stamped(t)) t.paper = null;   // (an older engine's reading is not kept)
    stampPaper(t, (rec && rec.line) || t.paper || (c && paperOf(c.line)) || null);
    notePaper(f.id, t);
    const when = Date.now();
    t.ocr = when;   // these texts carry the read words (devices holding older ones fetch these)
    const data = { v: 1, lang: saved.lang, pages: saved.pages };
    await api.putMeta(f.id, 'ocr', await pdfkit.gzipJSON(data), 'application/gzip');
    await api.putMeta(f.id, 'text', await pdfkit.gzipJSON(t), 'application/gzip');
    await store.put('texts', f.id, t); await store.put('texts', f.id + ':ocr', data);
    const set = { ocr: when, text: true };
    const now = fileById(f.id);
    if (nameFree(now) && pages[0] && saved.pages[0] && c && c.name) set.name = c.name + '.pdf';   // still its file name: named 저자_제목 when sure
    const r = await api.ops([{ op: 'updateFile', id: f.id, set }]);
    S.index = r.index; applyPending(await store.get('kv', 'pendingOps')); await store.put('kv', 'index', S.index); syncTags.lib = '';
    await store.del('kv', 'ocr:' + f.id); for (const i of todo) await store.del('kv', key(i));
    if (S.reader && S.readerId === f.id) { const rd = S.reader; whenReaderIdle(rd, () => rd.setOcr(data.pages, t)); }
    if (S.reader) { renderUsage(); readerSync(); } else renderBg();
    if (rec) await settleRecord(f.id, rec); else await confirmLater(f.id);
    libSoon();
  } finally { doc.destroy(); }
}
function showOcrProgress() {   // just the line under the paper's name, not the whole list
  for (const s of document.querySelectorAll('.row.file .ocr-p')) {
    const id = s.closest('.row').dataset.file;
    const f = fileById(id);
    s.textContent = !isScan(f) ? '' : OCR.id === id ? ` · 글자 읽는 중 ${OCR.done}/${OCR.total}쪽` : needsOcr(f) ? ' · 스캔본' : '';
  }
}
async function ocrData(f) {   // a read paper's words for the reader: kept here, else fetched once
  let d = await store.get('texts', f.id + ':ocr').catch(() => null);
  if (d || !navigator.onLine) return d;
  try { d = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'ocr')); await store.put('texts', f.id + ':ocr', d); } catch (e) { d = null; }
  return d;
}

export { OCR, ocrRun, morePages, nameFromBand, needsOcr, isScan, ocrSoon, ocrQueue, ocrPageItems, ocrData };
