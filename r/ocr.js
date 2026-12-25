// 스캔본 글자 읽기 (OCR): a page that is only a picture is read here, in this browser, with Tesseract.
// Korean first; a page that comes out mostly in Latin letters is read again as English, and the rest of that paper with it;
// one with many words the engine is unsure of (Hanja, which the Korean data has none of) is read for its Hanja too, likewise.
// The engine and its language data come from this site (vendor/tesseract-7.0.0) and are kept for use without internet.
const TESS = new URL('../1502/vendor/tesseract-7.0.0/', import.meta.url).href;
const workers = {};
let failed = null;

async function engine(lang) {
  if (workers[lang]) return workers[lang];
  const T = (await import(TESS + 'tesseract.esm.min.js')).default;
  failed = null;
  const w = await T.createWorker(lang, 1, {
    workerPath: TESS + 'worker.min.js', corePath: TESS + 'core', langPath: TESS + 'lang', gzip: true, cacheMethod: 'none',
    errorHandler: (e) => { failed = e; },   // a failure inside the engine is reported, never taken for an empty page
  });
  if (failed) { try { await w.terminate(); } catch (e) { /* gone */ } throw new Error('engine'); }
  workers[lang] = w;
  return w;
}
export async function stop(one) {
  for (const k of one ? [one].filter((x) => workers[x]) : Object.keys(workers)) { try { await workers[k].terminate(); } catch (e) { /* gone */ } delete workers[k]; }
}

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const hangulShare = (s) => { const h = (s.match(/[가-힣]/g) || []).length, l = (s.match(/[A-Za-z]/g) || []).length; return h + l ? h / (h + l) : 1; };

async function draw(pdfPage) {   // about 2000 px on the long side: enough for small print, quick enough for a tablet
  const v1 = pdfPage.getViewport({ scale: 1 });
  const vp = pdfPage.getViewport({ scale: Math.min(3.2, 2000 / Math.max(v1.width, v1.height)) });
  const c = document.createElement('canvas');
  c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}

// The engine's own line text is spaced right, while its 'words' are sometimes single Korean syllables. So the words of a
// line are taken from that text, each placed over the pieces it is made of; if the two ever disagree, close pieces are joined.
function lineWords(ln) {
  const ws = (ln.words || []).filter((x) => x.text && x.text.trim() && x.bbox);
  if (!ws.length) return [];
  const own = [];   // for every letter of the engine's pieces, which piece it is in
  ws.forEach((w, i) => { for (const ch of w.text.replace(/\s+/g, '')) own.push(i); });
  const tokens = String(ln.text || '').split(/\s+/).filter(Boolean);
  const flat = (a) => a.join('').replace(/\s+/g, '');
  if (tokens.length && flat(tokens) === flat(ws.map((w) => w.text)) && [...flat(tokens)].length === own.length) {
    const out = []; let k = 0;
    for (const tok of tokens) {
      const n = [...tok].length, a = own[k], b = own[k + n - 1]; k += n;
      let x0 = Infinity, x1 = -Infinity, cf = 100;
      for (let i = a; i <= b; i++) { x0 = Math.min(x0, ws[i].bbox.x0); x1 = Math.max(x1, ws[i].bbox.x1); cf = Math.min(cf, conf(ws[i])); }
      out.push([x0, x1, tok, cf]);
    }
    return out;
  }
  const h = Math.max(1, ln.bbox.y1 - ln.bbox.y0), out = [];
  for (const w of ws) {
    const last = out[out.length - 1];
    if (last && w.bbox.x0 - last[1] < 0.42 * h) { last[1] = Math.max(last[1], w.bbox.x1); last[2] += w.text.trim(); last[3] = Math.min(last[3], conf(w)); }
    else out.push([w.bbox.x0, w.bbox.x1, w.text.trim(), conf(w)]);
  }
  return out;
}
const conf = (w) => (typeof w.confidence === 'number' ? Math.round(w.confidence) : 0);   // how sure the engine is of a piece (0–100)

async function recognize(c, w) {   // the engine's own lines
  const r = await w.recognize(c, {}, { blocks: true, text: false });
  if (failed) throw new Error('engine');
  return (r.data.blocks || []).flatMap((b) => b.paragraphs || []).flatMap((pa) => pa.lines || []).filter((ln) => ln.bbox);
}
const laid = (found, { width: W, height: H }) => found.map((ln) => [ln.bbox, ln.mixed || lineWords(ln), ln.raised || []]).filter(([, words]) => words.length)
  .map(([L, words, up]) => [r4(L.x0 / W), r4(L.y0 / H), r4(L.x1 / W), r4(L.y1 / H), words.map(([a, z, t, cf]) => [r4(a / W), r4(z / W), t, cf]),
    ...(up.length ? [up.map((s) => [r4(s.x0 / W), r4(s.y0 / H), r4(s.x1 / W), r4(s.y1 / H), s.t || ''])] : [])]);

/* ---------- the raised numbers of notes ----------
   The engine takes the little number after a word for a quotation mark, or leaves it out. So it is looked for in the picture
   itself — small ink in the upper part of a line, outside its letters, with nothing under it — and what is found is put side by
   side, twice as large, and read as numbers alone. A line keeps them behind its words: [[x0, y0, x1, y1, what was read], …]
   (analyze.js, scanFootnotes). */
const LETTER = /[가-힣\u3400-\u9fff]/;
const middle = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1];
// a strip of the picture, a little smoothed, as ink (1) or paper (0)
function inkOf(px, W, H, X0, Y0, w, n) {
  const g = new Uint8Array(w * n), hist = new Uint32Array(256), ink = new Uint8Array(w * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < w; x++) {
    let v = 0, m = 0;
    for (let Y = Math.max(0, Y0 + y - 1); Y <= Math.min(H - 1, Y0 + y + 1); Y++) for (let X = Math.max(0, X0 + x - 1); X <= Math.min(W - 1, X0 + x + 1); X++) { v += px[(Y * W + X) * 4]; m++; }
    hist[g[y * w + x] = Math.round(v / m)]++;
  }
  let dark = 0, light = 255;
  for (let k = w * n * 0.02; k > 0; dark++) k -= hist[dark];
  for (let k = w * n * 0.5; k > 0; light--) k -= hist[light];
  if (light - dark < 60) return null;
  const cut = light - 0.38 * (light - dark);
  for (let i = 0; i < g.length; i++) ink[i] = g[i] < cut ? 1 : 0;
  return ink;
}
function piecesOf(ink, w, n) {   // the pieces of ink that hang together, each with its box and how much of it there is
  const out = [], next = [];
  for (let i = 0; i < ink.length; i++) if (ink[i] === 1) {
    const b = { x0: w, x1: 0, y0: n, y1: 0, a: 0 }; ink[i] = 2; next.push(i);
    while (next.length) {
      const j = next.pop(), x = j % w, y = (j - x) / w;
      b.a++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x + 1); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y + 1);
      for (let v = Math.max(0, y - 1); v <= Math.min(n - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) if (ink[v * w + u] === 1) { ink[v * w + u] = 2; next.push(v * w + u); }
    }
    out.push(b);
  }
  return out;
}
export function raisedIn(px, W, H, ln) {   // one line: the raised pieces beside its letters
  const big = (ln.words || []).flatMap((w) => w.symbols || []).filter((s) => LETTER.test(s.text)).map((s) => s.bbox), h = middle(big.map((s) => s.y1 - s.y0));
  if (big.length < 4 || !(h > 11) || !ln.baseline) return [];
  // the line's foot at x: as the engine has it, set right by its letters' own feet
  const B = ln.baseline, at = (x) => B.y0 + ((B.y1 - B.y0) / Math.max(1, B.x1 - B.x0)) * (x - B.x0), off = middle(big.map((s) => s.y1 - at((s.x0 + s.x1) / 2))), foot = (x) => at(x) + off;
  const X0 = Math.max(0, Math.floor(ln.bbox.x0 - h)), X1 = Math.min(W, Math.ceil(ln.bbox.x1 + 2.5 * h));
  const Y0 = Math.max(0, Math.floor(Math.min(foot(X0), foot(X1)) - 1.35 * h)), Y1 = Math.min(H, Math.ceil(Math.max(foot(X0), foot(X1)) + 0.12 * h));
  if (X1 - X0 < 8 || Y1 - Y0 < 8) return [];
  const ink = inkOf(px, W, H, X0, Y0, X1 - X0, Y1 - Y0); if (!ink) return [];
  const all = piecesOf(ink, X1 - X0, Y1 - Y0).filter((b) => b.a >= 0.004 * h * h).map((b) => ({ x0: X0 + b.x0, x1: X0 + b.x1, y0: Y0 + b.y0, y1: Y0 + b.y1, a: b.a }));
  const up = (b) => { const f = foot((b.x0 + b.x1) / 2); return b.y1 < f - 0.26 * h && b.y0 < f - 0.62 * h && b.y1 - b.y0 < 0.85 * h; };
  const inLetter = (b) => { const m = (b.x0 + b.x1) / 2; return big.some((s) => s.x1 - s.x0 < 1.5 * h && m > s.x0 && m < s.x1); };
  const under = (b) => all.some((o) => o.a > 0.01 * h * h && !up(o) && Math.min(o.x1, b.x1) - Math.max(o.x0, b.x0) > 0.3 * (b.x1 - b.x0));
  const sets = [];
  for (const b of all.filter((x) => up(x) && x.x1 - x.x0 < 1.2 * h && !inLetter(x) && !under(x)).sort((p, q) => p.x0 - q.x0)) {
    const l = sets.at(-1), tall = b.y1 - b.y0;
    if (l && b.x0 - l.x1 < 0.22 * h) Object.assign(l, { x1: Math.max(l.x1, b.x1), y0: Math.min(l.y0, b.y0), y1: Math.max(l.y1, b.y1), tall: Math.max(l.tall, tall) });
    else sets.push({ ...b, tall });
  }
  // (a part of a letter has the rest of it at its side; a quotation mark is not as tall)
  const beside = (s) => all.some((o) => !up(o) && o.y1 - o.y0 > 0.45 * h && o.x1 > s.x1 && o.x0 < s.x1 + 0.16 * h);
  return sets.filter((s) => s.tall > 0.41 * h && s.x1 - s.x0 > 0.12 * h && s.x1 - s.x0 < 1.6 * h && !beside(s));
}
async function addRaised(c, lang, found) {
  const { width: W, height: H } = c, px = c.getContext('2d').getImageData(0, 0, W, H).data, sets = [], Z = 2, gap = 60;
  for (const ln of found) { ln.raised = raisedIn(px, W, H, ln); sets.push(...ln.raised); }
  if (!sets.length) return;
  if (sets.length > 120) { for (const ln of found) ln.raised = []; return; }   // (no page has so many notes: dirt)
  const d = document.createElement('canvas'); let x = gap;
  for (const s of sets) { s.at = x; x += Math.ceil((s.x1 - s.x0) * Z) + gap * 2; }
  try {
    d.width = x; d.height = Math.ceil(Math.max(...sets.map((s) => s.y1 - s.y0)) * Z) + 60;
    const q = d.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, d.width, d.height); q.imageSmoothingQuality = 'high';
    for (const s of sets) q.drawImage(c, s.x0 - 2, s.y0 - 2, s.x1 - s.x0 + 4, s.y1 - s.y0 + 4, s.at, 30, (s.x1 - s.x0 + 4) * Z, (s.y1 - s.y0 + 4) * Z);
    const w = await engine(lang), r = await w.recognize(d, { tessedit_char_whitelist: '0123456789)*', tessedit_pageseg_mode: '11' }, { blocks: true, text: false }).catch(async (e) => { await stop(lang); throw e; });   // (these hold for this one picture; and an engine that failed is let go: the next page starts another)
    const seen = (r.data.blocks || []).flatMap((b) => b.paragraphs || []).flatMap((p) => p.lines || []).flatMap((l) => l.words || []).flatMap((v) => v.symbols || []);
    for (const s of sets) s.t = seen.filter((v) => { const m = (v.bbox.x0 + v.bbox.x1) / 2; return m > s.at - 40 && m < s.at + (s.x1 - s.x0) * Z + 40; }).map((v) => v.text).join('');
  } finally { d.width = d.height = 0; }
}

/* ---------- Hanja among Hangul ----------
   The engine's Korean data has no Hanja, its Chinese no Hangul, and with both it takes a whole word from one of them
   (憲法裁判所는 → 憲法裁判所三). So the page is read with each, and every line put together letter by letter: the Hanja that
   the Chinese reading is sure of, in the places where the Korean one is not; all else, and the spaces, from the Korean. */
const BOTH = 'kor+chi_tra', SURE = 94, HAN = /[\u3400-\u9fff\uf900-\ufaff]/;
const letters = (words) => words.flatMap((w, n) => (w.symbols || []).map((s) => ({ t: s.text, cf: conf(s), a: s.bbox.x0, z: s.bbox.x1, n })));
function mixed(ln, han) {   // ln: the Korean line, han: the letters the Chinese reading has there → its words, as lineWords gives them
  const kor = letters(ln.words || []), h = Math.max(1, ln.bbox.y1 - ln.bbox.y0), mid = (x) => (x.a + x.z) / 2;
  const tokens = String(ln.text || '').split(/\s+/).filter(Boolean);
  if (tokens.join('') === kor.map((x) => x.t).join('')) { let k = 0, left = tokens[0]?.length; for (const x of kor) { if (left <= 0) left = tokens[++k].length; x.n = k; left -= x.t.length; } }
  // the two rows of letters laid side by side: each with the one nearest to it, or (0.8 of a letter's height apart) alone
  const cost = [], from = [];
  for (let i = 0; i <= kor.length; i++) {
    cost.push([]); from.push([]);
    for (let j = 0; j <= han.length; j++) {
      const ways = [i && j ? cost[i - 1][j - 1] + Math.abs(mid(kor[i - 1]) - mid(han[j - 1])) / h : Infinity, i ? cost[i - 1][j] + 0.8 : Infinity, j ? cost[i][j - 1] + 0.8 : Infinity];
      const best = i || j ? Math.min(...ways) : 0;
      cost[i].push(best); from[i].push(ways.indexOf(best));
    }
  }
  const row = [];
  for (let i = kor.length, j = han.length; i || j;) {
    const way = from[i][j], k = kor[i - 1], c = han[j - 1], sure = way !== 1 && HAN.test(c.t) && c.cf >= SURE;
    if (way !== 2) i--;
    if (way !== 1) j--;
    if (sure && (way === 2 || c.cf > k.cf || !/[가-힣]/.test(k.t))) row.unshift({ ...c, n: k ? k.n : 0 });
    else if (way !== 2) row.unshift({ ...k, alone: way === 1 });
  }
  // (what the Korean reading made of a Hanja besides: a piece alone beside one, that it was not sure of)
  const beside = (x) => !!x && HAN.test(x.t), words = [];
  row.forEach((x, i) => {
    if (x.alone && x.cf < 98 && (beside(row[i - 1]) || beside(row[i + 1]))) return;
    const w = words.at(-1);
    if (w && w.n === x.n) { w[1] = Math.max(w[1], x.z); w[2] += x.t; w[3] = Math.min(w[3], x.cf); }
    else words.push(Object.assign([x.a, x.z, x.t, x.cf], { n: x.n }));
  });
  return words;
}
async function withHanja(c, found) {   // found: the page's Korean lines, if read already
  const w = await engine(BOTH);   // (one engine turned from one to the other, in some 40 ms: two hold half as much memory again)
  if (!found) { await w.reinitialize('kor', 1); found = await recognize(c, w); }
  await w.reinitialize('chi_tra', 1);
  const chi = await recognize(c, w);
  for (const ln of found) {
    const L = ln.bbox, y = (L.y0 + L.y1) / 2;
    ln.mixed = mixed(ln, letters(chi.filter((o) => o.bbox.y0 < y && o.bbox.y1 > y && o.bbox.x0 < L.x1 && o.bbox.x1 > L.x0).flatMap((o) => o.words || [])));
  }
  return found;
}
// Hangul alone leaves 0–2 words in 100 unsure (a worn print too), a page with Hanja 9 and more
const unsure = (lines) => {
  const w = lines.flatMap((l) => l[4]).filter((x) => /[가-힣]/.test(x[2]));
  return w.filter((x) => x[3] < 50).length > 1 + w.length * 0.05;
};
// what comes out when the engine meets letters it has not learnt, German names mostly: figures it does not believe in itself.
// Such a word keeps how sure it was, and a note with one in it is not shown (analyze.js, scanFootnotes)
const misread = (w) => w[3] < 35 && /\d/.test(w[2]) && (w[2].match(/[\p{L}\d]/gu) || []).length > 2;
const hanjaIn = (lines) => [...textOf(lines)].filter((ch) => HAN.test(ch)).length;

// one page -> { lines: [[x0, y0, x1, y1, [[x0, x1, word, sure?], …], raised?], …] (places as parts of the page, 0..1), lang, tried }
// (look: Hanja may be looked for, at the price of a second reading, tried; lean: never two engines at once, for a phone)
export async function readPage(pdfPage, lang = 'kor', { look = false, lean = false } = {}) {
  const c = await draw(pdfPage);
  try {
    let used = lang, tried = false;
    const found = lang === BOTH ? await withHanja(c) : await recognize(c, await engine(lang));
    let lines = laid(found, c);
    if (lang === 'kor' && lines.length && hangulShare(textOf(lines)) < 0.15) {
      if (lean) await stop(lang);
      lines = laid(await recognize(c, await engine('eng')), c); used = 'eng';
    } else if (look && lang === 'kor' && unsure(lines)) {
      if (lean) await stop(lang);
      const both = laid(await withHanja(c, found), c); tried = true;
      if (hanjaIn(both) >= 10) { lines = both; used = BOTH; } else { for (const ln of found) ln.mixed = null; if (lean) await stop(BOTH); }
    }
    if (used !== 'eng') try { await addRaised(c, used, found); lines = laid(found, c); } catch (e) { /* without the raised numbers */ }
    for (const l of lines) for (const w of l[4]) w.length = misread(w) ? 4 : 3;
    return { lines, lang: used, tried };
  } finally { c.width = c.height = 0; }
}

// the words of a page as plain text, a line to a line (for search)
export function textOf(lines) {
  return (lines || []).map((l) => l[4].map((w) => w[2]).join(' ')).join('\n');
}
