// 책장 (app.js's part): 스캔본 글자 읽기 (OCR)
import * as api from './api.js';
import * as store from './store.js';
import { pdfkit, A, naming, kci, unreached, offline, S, syncOn, readerSync, liveFiles, folderTrashed, fileById } from './app.js';
import { renderBg } from './app-draw.js';
import { renderUsage } from './app-shelf.js';
import { textOf } from './app-tables.js';
import { takeIndex } from './app-list.js';
import { getBytes } from './app-reading.js';
import { whenReaderIdle } from './app-marks.js';
import { notePaper, paperOf, stampPaper, stamped, readings, nameFree, confirmOf, confirmLater, settleRecord, libSoon, judged, caseName } from './app-paper-info.js';
import { caseOf, dayOf, judgmentOf, linesOf } from './judgment.js';
import { confirmBox, toast } from './app-ui.js';
/* ---------- 스캔본 글자 읽기 (OCR) ----------
   A paper whose pages are pictures gets its words read on this device (ocr.js; nothing leaves it but the result).
   An iPad or a computer does it on its own, one paper at a time; on a phone it waits to be asked (the file menu, or a search
   or a long press in the paper). The words go to the server, so every device can then search them, select them and mark them. */
const OCR = { id: null, done: 0, total: 0, stop: false };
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
let bands = 0;   // being read now: the engine is stopped by the last to need it, a page half read in it being lost for good
async function nameFromBand(doc, p1, p2, first, fileName) {
  if (!first || first.name || !first.title || isPhone()) return first;
  const band = naming.authorBand(p1); if (!band) return first;
  let mod = null, pg = null;
  bands++;
  try {
    mod = await import('./ocr.js');
    pg = await doc.getPage(1);
    const vp = pg.getViewport({ scale: 1 });
    const r = await mod.readPage(pg, 'kor');
    const again = naming.withFileName(naming.readFirstPages(naming.withBand(p1, band, ocrPageItems(0, r.lines, vp.width, vp.height).items), p2), fileName);
    if (!again || !again.name) return first;
    return { ...again, journal: first.journal || again.journal, society: first.society || again.society, issue: first.issue || again.issue, date: first.date || again.date };
  } catch (e) { return first; } finally { bands--; if (pg) pg.cleanup(); if (mod && !bands && !ocrRun) mod.stop(); }
}
const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600 && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const needsOcr = (f) => !!f && f.scan > 0 && !f.ocr && !f.trashed && !f.pending && !folderTrashed(f.folder);
const isScan = (f) => !!f && f.scan > 0 && (!f.pages || f.scan * 2 >= f.pages);   // most of its pages are pictures
// the scans asked for on this device (each with the reading it had then: 0, none): read first, whatever their length, on a phone
// too, and gone on with when the app is opened again
const ASKED = 'shelf:ocr-asked';
const askedAll = () => { try { return JSON.parse(localStorage.getItem(ASKED)) || {}; } catch (e) { return {}; } };
const isAsked = (f) => !!f && askedAll()[f.id] === (f.ocr || 0);
function noteAsked(id, had) { const all = askedAll(); all[id] = had; try { localStorage.setItem(ASKED, JSON.stringify(all)); } catch (e) { /* asked again next time */ } }
async function ocrAsk(id) {
  const f = fileById(id); if (!isScan(f) || ocrNow(f)) return;
  if (!navigator.onLine) { toast(unreached('할 수 있습니다')); return; }
  if (f.scan > OCR_AUTO_MAX && !await confirmBox('글자 읽기', `${f.scan}쪽이라 시간이 걸립니다. 앱을 닫으면 멈췄다가 다음에 이어 읽습니다.`, '읽기')) return;
  noteAsked(id, f.ocr || 0); ocrSkip.delete(id);
  if (OCR.id === id) { OCR.stop = false; showOcrProgress(); return; }   // (stopped, and asked for again with its page still in hand)
  toast(OCR.id ? '다른 스캔본을 읽는 중입니다. 끝나면 이어서 읽습니다' : '글자를 읽기 시작했습니다');
  ocrQueue(); showOcrProgress();
}
// 글자 읽기 멈추기: a reading asked for or going on. The page in hand is finished, those read are kept, and it does not begin again
const ocrNow = (f) => OCR.id === f.id && !OCR.stop, ocrGoing = (f) => ocrNow(f) || (!!ocrRun && isAsked(f));
const scanLine = (f) => (ocrNow(f) ? ` · 글자 읽는 중 ${OCR.done}/${OCR.total}쪽` : ocrGoing(f) ? ' · 곧 읽습니다' : needsOcr(f) ? ' · 스캔본' : '');   // (in the paper's row)
function ocrStop(id) {
  noteAsked(id); ocrSkip.add(id);
  if (OCR.id === id) OCR.stop = true;
  toast('글자 읽기를 멈췄습니다'); showOcrProgress();
}
// a paper on the shelf looked at again: its pages carry no words of their own (drawn letters, a broken font). It is a scan from now on
async function scanFound(f, doc, texts) {
  const scan = (await pdfkit.picturePages(doc, texts).catch(() => [])).length;
  if (scan <= (f.scan || 0)) return false;
  await takeIndex((await api.ops([{ op: 'updateFile', id: f.id, set: { scan } }])).index);
  ocrSoon(1500); if (!S.reader) renderBg();
  return true;
}
// an open paper that is a scan not yet read, for its reader: how far its reading is, and the way to ask for it. Else null
function scanOf(id) {
  const f = fileById(id); if (!needsOcr(f) || !isScan(f)) return null;
  const doing = ocrNow(f) ? `읽는 중 ${OCR.done}/${OCR.total}쪽` : !ocrGoing(f) ? '' : OCR.id ? '곧 읽습니다' : '읽는 중';
  return { doing, read: () => ocrAsk(id) };
}
function ocrSoon(ms = 3000) {
  if (isPhone() && !liveFiles().some(isAsked)) return;
  clearTimeout(ocrSoon.t); ocrSoon.t = setTimeout(() => ocrQueue(), ms);
}
window.addEventListener('online', () => { if (syncOn) ocrSoon(); });
// a device reads a scan on its own only up to this many pages (a longer one waits to be asked for), and never a PDF
// that turns out to have its text after all (taken for a scan by an older check: it is then marked as no scan)
const OCR_AUTO_MAX = 60;
const ocrSkip = new Set();
function ocrQueue() {
  if (ocrRun) return ocrRun;
  ocrRun = (async () => {
    let mod = null;
    await null;   // (with nothing to read this ends at once: not before ocrRun holds it, or it stood there for good and no scan was read)
    try {
      for (;;) {
        const own = liveFiles().find(isAsked);
        const f = own || (isPhone() ? null : liveFiles().find((x) => needsOcr(x) && x.scan <= OCR_AUTO_MAX && !ocrSkip.has(x.id)));
        if (!f || !syncOn || !navigator.onLine) break;
        let r;
        try {
          mod = mod || await import('./ocr.js').catch(() => { throw Object.assign(new Error('offline'), { code: 'offline' }); });
          r = await ocrFile(f, mod, !own);
        }
        catch (e) {
          if (e.code === 'auth') break;   // (signed out: one asked for goes on after the sign-in)
          if (own) toast(offline(e) ? unreached('할 수 있습니다') : '글자를 읽지 못했습니다');
          if (offline(e)) break;
          if (own) noteAsked(f.id);   // (one that fails is not tried at every start)
          ocrSkip.add(f.id); continue;   // (… and does not hold up the others)
        }
        if (own) noteAsked(f.id);
        if (own && r !== 'gone') toast(r === 'none' ? '글자가 이미 들어 있는 PDF입니다. 따로 읽을 쪽이 없습니다' : '글자를 다 읽었습니다');
        if (r) ocrSkip.add(f.id);
      }
    } finally {
      OCR.id = null;
      if (mod && !bands) await mod.stop();
      ocrRun = null; showOcrProgress();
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
    const had = f.ocr ? await ocrData(f) : null;   // (read before: the same pages again)
    if (f.ocr && !had) throw Object.assign(new Error('offline'), { code: 'offline' });
    const todo = had ? Object.keys(had.pages).map(Number) : await pdfkit.picturePages(doc, t.pages);
    if (!todo.length) {   // no page is a picture: not a scan after all
      await takeIndex((await api.ops([{ op: 'updateFile', id: f.id, set: { scan: 0 } }])).index);
      if (S.reader) { renderUsage(); readerSync(); } else renderBg();
      return 'none';
    }
    if (auto && todo.length > OCR_AUTO_MAX) return 'long';
    // each page read is kept here at once (one small record per page), so an interruption costs at most one page
    const key = (i) => 'ocr:' + f.id + ':' + i;
    const saved = { pages: {}, lang: ((await store.get('kv', 'ocr:' + f.id)) || {}).lang || 'kor' };
    for (const i of todo) { const l = await store.get('kv', key(i)); if (l) saved.pages[i] = l; }
    Object.assign(OCR, { id: f.id, stop: !auto && !isAsked(f), total: todo.length, done: Object.keys(saved.pages).length }); showOcrProgress();
    let looks = 2;   // (Hanja looked for on two pages at most: a poor print without it is not read twice all through)
    for (const i of todo) {
      if (saved.pages[i]) continue;
      if (OCR.stop || !fileById(f.id) || fileById(f.id).trashed) return 'gone';   // stopped, or thrown away meanwhile
      if (!api.hasToken()) throw Object.assign(new Error('auth'), { code: 'auth' });
      const pg = await doc.getPage(i + 1);
      try { const r = await mod.readPage(pg, saved.lang, { look: looks > 0, lean: isPhone() }); if (r.tried) looks--; saved.pages[i] = r.lines; if (r.lang !== saved.lang) { saved.lang = r.lang; await store.put('kv', 'ocr:' + f.id, { lang: r.lang }); } }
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
    try { const L = A.journalLabels(A.pageLabels(pages), pages.length, pages[0]); if (L && L.confident) t.labels = L; } catch (e) { /* no numbering */ }
    try { const o = A.outline(pages, A.docStats(pages)); if (o && o.length && !(t.outline || []).length) t.outline = o; } catch (e) { /* no headings */ }
    t.chars = t.pages.reduce((s, x) => s + x.length, 0);
    const known = await kci.names();
    const first = (() => { try { return naming.withFileName(naming.readFirstPages(pages[0], pages[1] || null, pages.slice(2, 6), known), f.orig || f.name); } catch (e) { return null; } })();
    readings.set(f.id, first);
    const is = judgmentOf([pages[0], pages[1]].flatMap((p) => linesOf(p).map((l) => l.s)));
    if (is) is.day = dayOf(is, t.pages.slice(-2).join('\n').split('\n'));
    const court = is || caseOf(f), c = court ? null : await confirmOf(f, first, { texts: t.pages }), rec = c && c.known;   // (KCI's record of it, else only what two witnesses bear out is written; the rest is offered)
    if (!stamped(t)) t.paper = null;   // (an older engine's reading is not kept)
    stampPaper(t, court ? null : (rec && rec.line) || t.paper || (c && paperOf(c.line)) || null);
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
    if (is && !f.paperLock) Object.assign(set, judged(is, nameFree(now) && caseName(is, now.name)));
    await takeIndex((await api.ops([{ op: 'updateFile', id: f.id, set }])).index);
    await store.del('kv', 'ocr:' + f.id); for (const i of todo) await store.del('kv', key(i));
    if (S.reader && S.readerId === f.id) { const rd = S.reader; whenReaderIdle(rd, () => rd.setOcr(data.pages, t)); }
    if (S.reader) { renderUsage(); readerSync(); } else renderBg();
    if (rec) await settleRecord(f.id, rec); else if (!court) await confirmLater(f.id);
    libSoon();
  } finally { doc.destroy(); }
}
function showOcrProgress() {   // just the line under the paper's name, not the whole list
  for (const s of document.querySelectorAll('.row.file .ocr-p')) {
    const f = fileById(s.closest('.row').dataset.file);
    s.textContent = isScan(f) ? scanLine(f) : '';
  }
  S.reader?.findN();
}
async function ocrData(f) {   // a read paper's words for the reader: kept here, else fetched once
  let d = await store.get('texts', f.id + ':ocr').catch(() => null);
  if (d || !navigator.onLine) return d;
  try { d = await pdfkit.gunzipJSON(await api.getMeta(f.id, 'ocr')); await store.put('texts', f.id + ':ocr', d); } catch (e) { d = null; }
  return d;
}

export { OCR, morePages, nameFromBand, needsOcr, isScan, scanFound, scanLine, ocrSoon, ocrAsk, ocrGoing, ocrStop, scanOf, ocrPageItems, ocrData };
