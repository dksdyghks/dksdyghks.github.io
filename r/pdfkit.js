// The PDF engine (pdf.js, vendored) and what 책장 asks of it: open, picture of page 1, page texts for search.
const V = '../1502/vendor/pdfjs-4.10.38/';
let libp = null, ready = null, tries = 0, spent = false;

// (a failed load is forgotten, and asked for by another address: a browser may keep the failure of the first)
const take = () => import(V + 'pdf.min.js' + (tries ? '?r=' + tries : '')).then((m) => {
  m.GlobalWorkerOptions.workerSrc = new URL(V + 'pdf.worker.min.js', import.meta.url).href;
  return m;
}).catch((e) => { tries++; throw e; });
// what pdf.js asks of the browser and Safari before 17.4 has not: put in here, and before the worker's own words (engine)
function withResolvers() { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
const old = !Promise.withResolvers;
if (old) Promise.withResolvers = withResolvers;
export function lib() {
  if (!libp) { libp = take(); libp.catch(() => { libp = null; }); }
  return libp;
}
// pdf.js keeps a failed load of its worker for good, and every paper after it fails too: the worker's file is seen to come
// (beside the engine, so it holds nothing up) before pdf.js is given a paper, and a failure is tried again at the next one.
// (from another folder — /r/ has none of its own — it is given as it came: our service worker answers for no worker's file there)
// Should it fail all the same (the line gone since then: spent), the next paper gets the engine anew; one open keeps its own till then
const gone = () => Object.assign(new Error('pdf engine'), { code: 'offline', engine: true });
function engine() {
  return ready ||= Promise.all([spent ? take() : lib(), fetch(new URL(V + 'pdf.worker.min.js', import.meta.url)).then((r) => { if (!r.ok) throw new Error('worker'); return r.arrayBuffer(); })])
    .then(([m, worker]) => {
      if (old || V[1] === '.') m.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([old ? `Promise.withResolvers = ${withResolvers};\n` : '', worker], { type: 'text/javascript' }));
      if (spent) { spent = false; libp = Promise.resolve(m); } return m;
    }, () => { ready = null; throw gone(); });
}
export const warm = () => engine().catch(() => {});   // (the engine taken in while nothing is asked of it: the first paper opens sooner)
const opened = (task) => task.promise.catch((e) => {
  task.destroy().catch(() => {});   // (its worker, which stays otherwise)
  if (!/fake worker failed/.test(e?.message)) throw e;
  ready = null; spent = true; tries++; throw gone();
});

const OPTS = () => ({
  cMapUrl: new URL(V + 'cmaps/', import.meta.url).href,
  cMapPacked: true,
  standardFontDataUrl: new URL(V + 'standard_fonts/', import.meta.url).href,
  isEvalSupported: false,
  enableXfa: false,
});

// Open from bytes (pdf.js takes the buffer it is given, so a copy is passed)
export async function openBytes(bytes, password) {
  const pdfjs = await engine();
  const data = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes.slice(0));
  return opened(pdfjs.getDocument({ ...OPTS(), data, password }));
}
// … or while the file comes, so its first pages show before all of it is here: load(take, signal) hands on its pieces in order and
// gives the whole at the end (doc.file), part(from, to, signal) one asked for out of turn. The line is the caller's to mend, and to give
// up: pdf.js itself never asks again for a piece that did not come. (small, or its size not told: opened once all of it is here; larger:
// once its first 64 KB are. far: told how much has come, 0 to 1; where it says false before the paper opens it is no longer wanted, and
// the rest is not fetched)
export async function openComing(load, part, far) {
  const stop = new AbortController(), early = [];
  let pdfjs, range, drop, file;
  const left = new Promise((_, no) => { drop = no; });
  const begun = new Promise((ok, no) => {
    file = load((piece, total, got) => {
      if (total && far?.(got / total) === false) drop(new Error('left'));
      if (range) { range.onDataProgressiveRead(piece.slice()); return; }
      if (got === piece.length) early.length = 0;   // (sent again from its start)
      early.push(piece);
      if (!pdfjs || total <= 512 * 1024 || got < 64 * 1024) return;
      const head = new Uint8Array(got); early.splice(0).reduce((at, x) => { head.set(x, at); return at + x.length; }, 0);
      range = new pdfjs.PDFDataRangeTransport(total, head);
      range.requestDataRange = (from, to) => { part(from, to, stop.signal).then((d) => range.onDataRange(from, new Uint8Array(d))).catch(() => {}); };   // (did not come: it is in the whole, later)
      ok();
    }, stop.signal);
    file.then(() => { range?.onDataProgressiveDone(); ok(); }, no);
  });
  left.catch(() => {}); begun.catch(() => {});
  try {
    pdfjs = await Promise.race([engine(), left]);
    await Promise.race([begun, left]);
    const task = pdfjs.getDocument({ ...OPTS(), ...(range ? { range, rangeChunkSize: 32768 } : { data: await (await file).arrayBuffer() }) });
    const doc = await opened({ promise: Promise.race([task.promise, left]), destroy: () => task.destroy() });
    // (closed: no more of it is fetched. pdf.js itself says so only once its worker has ended, which waits for the whole file)
    return Object.assign(doc, { file, destroy: () => { stop.abort(); return task.destroy(); } });
  } catch (e) { stop.abort(); throw e; }
}

// Column fitting, heading detection, search and selection can request the
// same page at once. Share the PDF.js read, not a caller's mutable geometry.
// Keep only modest opening samples. A weak page key cannot mix two editions
// with the same fingerprint or keep a closed document alive.
const textReads = new WeakMap();
function pageTextContent(pg, n) {
  const pending = textReads.get(pg);
  if (pending) return pending;
  const read = pg.getTextContent().then(tc => {
    if (n >= 8 || !tc.items.length || tc.items.length > 640 ||
        tc.items.reduce((sum, it) => sum + (it.str?.length || 0), 0) > 24000) textReads.delete(pg);
    return tc;
  }, error => { textReads.delete(pg); throw error; });
  textReads.set(pg, read);
  return read;
}

// A page's text items in the shape analyze.js expects
export async function pageItems(doc, n, page) {
  const pdfjs = await lib();
  const pg = page || await doc.getPage(n + 1);
  const vp = pg.getViewport({ scale: 1 });
  const tc = await pageTextContent(pg, n);
  const items = [];
  for (const it of tc.items) {
    if (!('str' in it)) continue;
    const t = pdfjs.Util.transform(vp.transform, it.transform);
    const h = Math.hypot(t[2], t[3]);
    const h0 = Math.hypot(it.transform[2], it.transform[3]) || 1;
    items.push({ s: it.str, x: t[4], y: t[5], w: it.width * (h / h0 || 1), h, f: it.fontName, eol: !!it.hasEOL });
  }
  return { page: { n, W: vp.width, H: vp.height, items }, textContent: tc, pdfPage: pg };
}

// Which of a drawn page's lines end in a space the PDF holds (pdf.js leaves it out of the text): one answer for each line
// end of its text, null where unsure. Read from the drawing steps pdf.js still keeps; none, or no longer: null.
export function lineSpaces(page, items, OPS) {
  const ops = [...(page._intentStates?.values() || [])].map((s) => s.operatorList).find((o) => o?.lastChunk);
  if (!ops) return null;
  let drawn = ''; const spaced = new Set();
  ops.fnArray.forEach((f, i) => {
    if (f !== OPS.showText) return;
    for (const g of ops.argsArray[i][0]) {
      if (typeof g?.unicode !== 'string') continue;
      if (g.unicode.trim()) drawn += g.unicode; else spaced.add(drawn.length);
    }
  });
  const out = []; let line = '', at = 0;
  for (const it of items) {
    line += (it.s || '').replace(/\s+/g, '');
    if (!it.eol) continue;
    const i = line ? drawn.indexOf(line, at) : -1;
    if (i >= 0) at = i + line.length;
    out.push(i < 0 ? null : spaced.has(at));
    line = '';
  }
  return out;
}

// First page as a small JPEG for the library list; n: another page (0-based) — the paper's own first page when a database's
// notice or cover comes before it (naming.readFirstPages gives it as page), so such papers do not all look alike
export async function thumbnail(doc, width = 240, n = 0) {
  const pg = await doc.getPage(Number.isInteger(n) && n > 0 && n < doc.numPages ? n + 1 : 1);
  let c;
  try {
    const vp1 = pg.getViewport({ scale: 1 });
    const scale = width / vp1.width;
    const vp = pg.getViewport({ scale });
    c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.78));
    return blob;
  } finally {
    if (c) c.width = c.height = 0;
    pg.cleanup();
  }
}

// Every page's text, plus the printed page numbering and headings, done once by the device that uploads the file
// (v 2: two columns told apart with a page number or a heading between them — app-reading.readAgain mends a text of v 1)
export async function textIndex(doc, A, onProgress, signal) {
  const pages = [];
  const n = doc.numPages;
  // Sample the same fourteen pages used by docStats first. Keep their geometry
  // only until each page's turn; the rest of the book is processed one at a time.
  if (n >= 40 && A.indexCollector && A.statsIndices) {
    const sample = new Map(), texts = new Array(n);
    let read = 0, last = Date.now();
    const check = () => { if (signal?.aborted) throw new DOMException('aborted', 'AbortError'); };
    const extract = async i => {
      check();
      const pg = await doc.getPage(i + 1);
      try {
        check();
        const { page } = await pageItems(doc, i, pg);
        check();
        return page;
      } finally { pg.cleanup(); }
    };
    const tick = async () => {
      if (onProgress && (read % 5 === 0 || read === n)) await onProgress(read / n);
      if (Date.now() - last >= 16) {
        await new Promise(resolve => setTimeout(resolve, 0));
        last = Date.now();
      }
      check();
    };
    for (const i of A.statsIndices(n)) {
      sample.set(i, await extract(i));
      read++;
      await tick();
    }
    const scan = A.indexCollector([...sample.values()]);
    let first;
    for (let i = 0; i < n; i++) {
      const sampled = sample.has(i);
      const page = sampled ? sample.get(i) : await extract(i);
      sample.delete(i); first ||= page;
      texts[i] = scan.add(page);
      if (!sampled) { read++; await tick(); }
    }
    check();
    const { labels, outline } = scan.finish();
    return { v: 2, pages: texts, labels: A.journalLabels(labels, n, texts[0], first), outline, chars: texts.reduce((s, t) => s + t.length, 0) };
  }
  for (let i = 0; i < n; i++) {
    if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
    const { page, pdfPage } = await pageItems(doc, i);
    pages.push(page);
    pdfPage.cleanup();
    if (onProgress && (i % 5 === 4 || i === n - 1)) await onProgress((i + 1) / n);
    if (i % 20 === 19) await new Promise((r) => setTimeout(r, 0));   // stay responsive on long books
  }
  const stats = A.docStats(pages);
  let labels = { offset: null, confident: false }, outline = [];
  try { labels = A.pageLabels(pages); } catch (e) { /* no numbering */ }
  const texts = new Array(n);
  try { outline = A.outline(pages, stats, (i,text) => { texts[i] = text; }); } catch (e) { /* no headings */ }
  // Older or interrupted outline passes may not have supplied all pages.
  for (let i = 0; i < n; i++) {
    if (texts[i] !== undefined) continue;
    try { texts[i] = A.pageText(pages[i], stats); }
    catch (e) { texts[i] = pages[i].items.map(x => x.s).join(' '); }
  }
  return { v: 2, pages: texts, labels: A.journalLabels(labels, n, texts[0], pages[0]), outline, chars: texts.reduce((s, t) => s + t.length, 0) };
}

// Pages that are pictures with (almost) no text, or whose letters are drawn as lines: a scan. A download notice laid over a scanned page still counts as almost none.
// A page counts only when an image covers most of it (PICTURE) as well: a page with little text and no picture — a slide, a
// table, a short handout, a title or blank page with a journal's logo — is no scan (its own text would else give way to a scan
// reader's words, and a computer would start reading a long PDF of short pages on its own). When most pages have little text,
// a sample of them is looked at first: mostly pictures, it is a scan throughout; none, it is not a scan at all.
const PICTURE = 0.5;
const DRAWN = 1500;   // strokes: a page of drawn letters has thousands, any other page with little text a few hundred
const strokes = (ops, O) => ops.fnArray.reduce((n, f, i) => (f === O.constructPath ? n + ops.argsArray[i][0].length : n), 0);
export async function picturePages(doc, texts) {
  const empty = [], broken = [], hollow = [];
  for (let i = 0; i < doc.numPages; i++) {
    const t = (texts[i] || '').replace(/\s+/g, '');
    if (garbled(t)) broken.push(i); else if (t.length < 150) empty.push(i); else if (hollowText(t)) hollow.push(i);
  }
  if (!empty.length) return broken;
  const pdfjs = await lib();
  // Mixed documents need a second pass. Reuse only successful sample decisions,
  // never the image data or a failed probe. The map holds at most twelve booleans.
  const sampled = new Map();
  const pictured = async (i) => {
    let pg = null;
    try {
      pg = await doc.getPage(i + 1); const ops = await pg.getOperatorList(), O = pdfjs.OPS;
      return imageShare(ops, O, pg.view) >= PICTURE || (!(texts[i] || '').trim() && strokes(ops, O) >= DRAWN);
    }
    catch (e) { return null; /* an unreadable page */ } finally { if (pg) pg.cleanup(); }
  };
  if (empty.length + broken.length >= doc.numPages * 0.5) {
    const n = Math.min(empty.length, 12), sample = Array.from({ length: n }, (_, k) => empty[Math.floor((k * empty.length) / n)]);
    let pics = 0;
    for (const i of sample) {
      const picture = await pictured(i);
      if (picture != null) sampled.set(i, picture);
      if (picture) pics++;
    }
    // (a paper whose text layer is mostly gone: its pages that kept only punctuation are gone too)
    if (pics >= sample.length * 0.75) return [...empty, ...broken, ...hollow].sort((a, b) => a - b);
    if (!pics) return broken;
  }
  const out = [];
  for (const i of empty) if (sampled.get(i) ?? await pictured(i)) out.push(i);
  return [...out, ...broken].sort((a, b) => a - b);
}
// How much of a page its images cover (0..1, summed over them): the unit square an image is painted into, under the transform
// in force (save/restore, cm, a form's matrix; only the area counts, so only each matrix's determinant). An image painted in
// a way not followed here (repeated, in a group) counts as covering the page, as any image did before.
export function imageShare(ops, O, view) {
  const area = view && view.length >= 4 ? Math.abs((view[2] - view[0]) * (view[3] - view[1])) || 1 : 1;
  const det = (m) => (m && m.length >= 4 ? m[0] * m[3] - m[1] * m[2] : 1);
  const one = new Set([O.paintImageXObject, O.paintInlineImageXObject, O.paintImageMaskXObject].filter((x) => x != null));
  const many = new Set([O.paintImageXObjectRepeat, O.paintImageMaskXObjectGroup, O.paintImageMaskXObjectRepeat, O.paintInlineImageXObjectGroup].filter((x) => x != null));
  const stack = [];
  let s = 1, cover = 0;
  for (let i = 0; i < ops.fnArray.length && cover < 1; i++) {
    const f = ops.fnArray[i], a = ops.argsArray[i];
    if (f === O.save || f === O.beginGroup) stack.push(s);
    else if (f === O.restore || f === O.endGroup) s = stack.length ? stack.pop() : 1;
    else if (f === O.transform) s *= det(a);
    else if (f === O.paintFormXObjectBegin) { stack.push(s); s *= det(a && a[0]); }
    else if (f === O.paintFormXObjectEnd) s = stack.length ? stack.pop() : 1;
    else if (one.has(f)) cover += Math.abs(s) / area;
    else if (many.has(f)) cover = 1;
  }
  return Math.min(1, cover);
}
// a text layer that kept only the punctuation and digits of a font that maps nothing else (,611.611,2,3,336)43.,31.,31..21,,,39)‘’):
// quotes and brackets with nothing between them and runs of commas and stops, 3 or more in 100 characters. A page of a paper
// can have as many (a questionnaire's ( ), a table's 1994. 1. 1., a 목차's leaders, e.g., Id.,), so it counts only in a paper
// whose text layer is mostly gone already (picturePages)
function hollowText(t) {
  if (t.length < 40) return false;
  const hollow = (t.match(/‘’|“”|\(\)|「」|『』|<>/g) || []).length + (t.match(/[,.](?=[,.])(?!\.\.)/g) || []).length;
  return hollow * 100 / t.length >= 3;
}
// text that is mostly not letters a Korean, Japanese or English paper uses: a font whose characters map to nothing sensible
function garbled(t) {
  if (t.length < 40) return false;
  const ok = (t.match(/[가-힣ㄱ-ㅎA-Za-z0-9\u3041-\u3096\u309D-\u309F\u30A1-\u30FA\u30FC-\u30FF\u3400-\u9FFF.,()·:;'"“”‘’\-–—「」『』｢｣<>%/~\[\]①-⑳ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]/g) || []).length;
  return ok / t.length < 0.5;
}

export async function gzipJSON(obj) {
  const s = new Blob([JSON.stringify(obj)]).stream();
  if (typeof CompressionStream === 'undefined') return new Blob([JSON.stringify(obj)], { type: 'application/json' });
  return new Response(s.pipeThrough(new CompressionStream('gzip'))).blob();
}
export async function gunzipJSON(blob) {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    return JSON.parse(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text());
  }
  return JSON.parse(await blob.text());
}

export async function sha256id(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return [...d.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// For files that cannot be rewritten (locked PDFs): every page drawn as a picture with its marks on it, into a new PDF of
// the same page sizes. Used only when writing real annotations into the file is impossible, so printing always shows marks.
export async function flattenWithMarks(bytes, marks, onProgress) {
  const PDFLib = await import('../1502/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js');
  const doc = await openBytes(bytes);
  let out;
  try {
    out = await PDFLib.PDFDocument.create();
    const byPage = new Map();
    for (const m of marks) { if (!byPage.has(m.p)) byPage.set(m.p, []); byPage.get(m.p).push(m); }
    for (let i = 0; i < doc.numPages; i++) {
      const pg = await doc.getPage(i + 1);
      let c, vp1, jpg;
      try {
        vp1 = pg.getViewport({ scale: 1 });
        const scale = Math.min(200 / 72, 4000 / Math.max(vp1.width, vp1.height));   // about 200 dpi
        const vp = pg.getViewport({ scale });
        c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const ctx = c.getContext('2d', { alpha: false });
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: ctx, viewport: vp }).promise;
        for (const m of byPage.get(i) || []) {
          for (const r of m.rects) {
            const x = r[0] * c.width, y = r[1] * c.height, w = r[2] * c.width, h = r[3] * c.height;
            ctx.save();
            if (m.kind === 'hl') { ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.45; ctx.fillStyle = m.color; ctx.fillRect(x, y - h * 0.06, w, h * 1.12); }
            else { ctx.fillStyle = m.color; const t = Math.max(2, h * 0.08); ctx.fillRect(x, y + h - t, w, t); }
            ctx.restore();
          }
        }
        jpg = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
        if (!jpg) throw new Error('PDF page encoding failed');
      } finally {
        // Drop the large raster before the JPEG is embedded, including on errors.
        if (c) c.width = c.height = 0;
        pg.cleanup();
      }
      const img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
      const page = out.addPage([vp1.width, vp1.height]);
      page.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      if (onProgress) onProgress((i + 1) / doc.numPages);
    }
  } finally {
    await doc.destroy();
  }
  return out.save();
}
