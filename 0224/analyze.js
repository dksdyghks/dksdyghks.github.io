// 책장 — reading the text of a PDF page (pdf.js text content): footnotes and the markers that point to them,
// printed page numbers, headings, plain page text for search, and clean text for copying.
// Pure functions, no imports. Every detector is conservative: when unsure it returns nothing, because a wrong
// footnote or a wrong page number is worse than none.
//
// Input (built by the app from pdf.js at scale 1, rotation applied, origin top-left):
//   page = { n, W, H, items: [{ s, x, y /* baseline */, w, h /* font size */, f /* font name */, eol }] }
// All returned coordinates use the same space (points at scale 1, from the top-left of the page as displayed).
//
// Exports
//   docStats(pages)              -> { bodySize, bodyFont, lineGap, marginTop, marginBottom, folio, gutter }   (samples ≤14 pages; folio: the pages' own
//                                   numbers, gutter: where the columns part, each null where not known)
//   textColumn(pages, stats?)    -> { W, H, odd: { l, r }, even: { l, r }, body, t?, b? } | null   the text column's edges (pages of size W×H),
//                                   the body text's size and the text's top and bottom (t, b)
//   textBounds(page, stats?)     -> { t, b } | null   one page's text, top to bottom (running head and foot left out)
//   footnotes(page, stats, ctx?) -> { notes: [{ no, text, ks, y0, y1 } | { no: null, cont: true, text, y0, y1 }],
//                                     refs:  [{ no, x, y /* top of the marker box */, w, h }] }
//                                   ctx = { prevLastNo } (the previous page's last note number) helps accept a note
//                                   continued from the previous page; without it, only an indented continuation counts.
//                                   ctx.inWord (lineBreaks): a note's word broken at a line's end is put together again.
//   footQuotes(page, stats)      -> [[x0, y0, x1, y1]] in parts of the page: passages quoted in small print at a column's foot, no notes
//   noteRest(page, stats, run, c, ctx?) -> { text, ks, end } | null   the rest of a note (run: footnotes' last note of a column) in
//                                   the page's column c; end: that breaks off too
//   scanFootnotes(lines, inWord?) -> { notes, refs, rest }   the same of a scan's page (ocr.js's lines), in parts of the page; rest:
//                                   { text, next } what stands over the first note, numbered next, of a note of the page before
//   pageLabels(pages)            -> { offset, confident, scheme }   printed page = page.n + 1 + offset
//   journalLabels(labels, pages, first page) -> the same, by the journal's own pages where the PDF is numbered from 1
//   outline(pages, stats?)       -> [{ title, level: 1..3, page, y }]
//   pageText(page, stats?)       -> body paragraphs (markers removed, running head/foot dropped), then "\n\n" and the notes
//   pageTextParts(page, stats?)  -> [[k, a, b]]: pageText's letters as page.items[k].s.slice(a, b), in its order
//   cleanCopy(str)               -> text selected in the text layer, ready to paste
//   twoColumns(page, stats?)     -> true where the page is set in two columns
//   lineBreaks(text)             -> (left, right) => true where a line of this paper broke inside a word

const SYMBOL_START = /^[\s]*[*†‡※§¶#]/;
const KEEP_HYPHEN = /(^|[^A-Za-z])(self|non|quasi|well|cross|so|ex)-$/i;
const HANGUL = /[ㄱ-ㆎ가-힣]/;

function num(v) { return typeof v === 'number' && isFinite(v); }
function median(a) {
  if (!a.length) return 0;
  const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// ---------------------------------------------------------------- items and lines
function usable(items, overprint) {
  const out = [], origins = new Map();
  (items || []).forEach((it, k) => {
    if (!it || typeof it.s !== 'string' || !it.s.trim()) return;
    if (!num(it.x) || !num(it.y) || !num(it.h) || it.h < 1 || it.h > 400) return;
    // Some PDFs paint the same text twice for emphasis or an OCR overlay.
    // Keep the first run's original index. Never collapse merely nearby text.
    if (num(it.w) && it.w > 0 && !it.rot) {
      const key = it.x + ':' + it.y, prev = origins.get(key);
      if (prev && prev.s === it.s && prev.w === it.w && prev.h === it.h) {
        overprint?.add(k);
        return;
      }
      origins.set(key, it);
    }
    out.push({ s: it.s, x: it.x, y: it.y, w: num(it.w) && it.w > 0 ? it.w : it.s.length * it.h * 0.5, h: it.h, f: it.f || '', k });   // (k: its place in page.items)
  });
  return out;
}

// The size most of the text is set in (weighted by characters).
function dominantSize(items) {
  const acc = new Map();
  for (const it of items) {
    const k = Math.round(it.h * 4) / 4;
    acc.set(k, (acc.get(k) || 0) + it.s.replace(/\s/g, '').length);
  }
  let best = 0, bw = -1;
  for (const [k, w] of acc) if (w > bw) { bw = w; best = k; }
  return best;
}

// A gutter between two columns: a vertical band in the middle of the page that body lines never cross.
// (what stands in the top and bottom margin, a page number or a running head set in the middle, says nothing of it)
// share: how much of the text may stand in it all the same. -> { mid, a, b } (its middle and its edges)
// least: the size of the smallest print looked at, in parts of the text's
function findGutter(items, W, body, H, share = 0.02, least = 0.8) {
  const bodyItems = items.filter((it) => it.h > body * least && it.h < body * 1.25);
  if (bodyItems.length < 24) return null;
  if (bodyItems.length < 40) {
    // Compact two-column papers may contain one PDF run per line. Only
    // lower the item threshold for sustained pairs of substantial prose.
    const bands = new Map();
    for (const it of bodyItems) {
      if (it.w < W * 0.21 || it.s.trim().length < 10) continue;
      const b = Math.round(it.y / body);
      const side = it.x + it.w < W * 0.5 ? 1 : it.x > W * 0.5 ? 2 : 0;
      bands.set(b, (bands.get(b) || 0) | side);
    }
    if ([...bands.values()].filter(mask => mask === 3).length < 8) return null;
  }
  const step = 2, n = Math.ceil(W / step) + 1, cover = new Array(n).fill(0);
  for (const it of bodyItems) {
    if (it.y < H * 0.12 || it.y > H * 0.88) continue;
    const a = Math.max(0, Math.floor(it.x / step)), b = Math.min(n - 1, Math.ceil((it.x + it.w) / step));
    for (let i = a; i <= b; i++) cover[i]++;
  }
  const max = Math.max(...cover);
  const lo = Math.floor(W * 0.3 / step), hi = Math.ceil(W * 0.7 / step);
  let best = null, run = 0, start = 0;
  for (let i = lo; i <= hi; i++) {
    if (cover[i] <= max * share) { if (!run) start = i; run++; } else { if (run && (!best || run > best.run)) best = { run, start }; run = 0; }
  }
  if (run && (!best || run > best.run)) best = { run, start };
  if (!best || best.run * step < body * 1.2) return null;
  const mid = (best.start + best.run / 2) * step;
  // both sides must be substantial columns (a side short of text may be full of notes: then the notes show the gutter too)
  const left = bodyItems.filter((it) => it.x + it.w <= mid).length, right = bodyItems.filter((it) => it.x >= mid).length;
  if (left < bodyItems.length * 0.25 || right < bodyItems.length * 0.25) return least === 0.8 && share < 0.1 ? findGutter(items, W, body, H, share, 0.45) : null;
  return { mid, a: best.start * step, b: (best.start + best.run) * step };
}
// The lines that run across both columns (a heading set in the middle, a passage or a table over the whole page), as a test
// of an item: they cover the gutter, or leave no more of it free than a space between two words.
function acrossLines(items, g, body) {
  const rows = new Map();
  for (const it of items) { const k = Math.round(it.y / 2); (rows.get(k) || rows.set(k, []).get(k)).push(it); }
  const over = [];
  for (const row of rows.values()) {
    let free = 0, x = g.a;
    for (const it of row.sort((p, q) => p.x - q.x)) { if (it.x > x) free = Math.max(free, Math.min(it.x, g.b) - x); x = Math.max(x, it.x + it.w); }
    if (Math.max(free, g.b - x) < Math.min(body * 0.9, (g.b - g.a) * 0.5)) over.push(row.reduce((m, it) => (it.h > m.h ? it : m)));
  }
  // (with what is raised in them: a note's number)
  return (it) => over.some((o) => Math.abs(it.y - o.y) <= o.h * 0.22 || (it.h < o.h * 0.86 && it.y < o.y && it.y > o.y - o.h * 0.62));
}
// Where such lines hide the gutter: the columns' own lines must show it, and be the greater part of the page's text.
function hiddenGutter(items, W, body, H) {
  const seen = findGutter(items, W, body, H, 0.4), across = seen && acrossLines(items, seen, body);
  const rest = across && items.filter((it) => !across(it)), g = rest && findGutter(rest, W, body, H);
  if (!g || rest.length <= items.length * 0.5) return null;
  // eight lines of prose on either side at least: a table's cells are none
  const lines = [new Map(), new Map()];
  for (const it of rest) if (it.h > body * 0.8) {
    const side = lines[it.x < g.mid ? 0 : 1], k = Math.round(it.y / 2);
    side.set(k, (side.get(k) || 0) + it.s.replace(/\s/g, '').length);
  }
  return lines.every((side) => [...side.values()].filter((n) => n >= 10).length >= 8) ? g : null;
}

// The page that has too little on one side to tell (the paper's last, mostly): where the paper's other pages have it, when
// nothing here stands across it. (gutters: that of the even pages and of the odd ones, docStats)
function paperGutter(items, page, gutters, body) {
  const g = num(page.n) && gutters?.[page.n % 2];
  return g && items.some((it) => it.x > g.mid && it.h < body * 1.25) && !items.some((it) => it.x < g.mid - body * 0.3 && it.x + it.w > g.mid + body * 0.3 && it.y > page.H * 0.12 && it.y < page.H * 0.88) ? g : null;
}
function guttersOf(found) {   // [{ n, g }], g: null for a page read straight across
  if (found.filter((x) => x.g).length < Math.max(3, found.length * 0.6)) return null;
  const at = [0, 1].map((odd) => { const gs = found.filter((x) => x.g && x.n % 2 === odd).map((x) => x.g).sort((p, q) => p.mid - q.mid), m = gs[gs.length >> 1]; return m && gs.filter((g) => Math.abs(g.mid - m.mid) < 6).length >= gs.length * 0.7 ? m : null; });
  return [at[0] || at[1], at[1] || at[0]];
}

// Lines of one column: items on the same baseline, plus raised small items (superscript markers) attached to the line.
function buildLines(items) {
  const sorted = items.slice().sort((a, b) => b.h - a.h || a.y - b.y || a.x - b.x);
  const lines = [], bands = new Map();
  // Heights are sorted descending: each existing line is at least as
  // tall as the current run. Index its full candidate interval by
  // baseline bands, preserving insertion order and the exact old tests.
  // Dense character-by-character PDFs no longer scan unrelated rows.
  const band = y => Math.floor(y / 16);
  const addLine = L => {
    lines.push(L);
    const first = band(L.base - L.h), last = band(L.base + L.h);
    for (let b = first; b <= last; b++) {
      let list = bands.get(b);
      if (!list) bands.set(b, list = []);
      list.push(L);
      if (b === last || b + 1 === b) break;
    }
  };
  for (const it of sorted) {
    let target = null, raised = false;
    for (const L of bands.get(band(it.y)) || []) {
      if (Math.abs(L.base - it.y) > Math.max(L.h, it.h)) continue;
      const same = Math.abs(L.base - it.y) <= 0.22 * Math.min(L.h, it.h) + 0.3 && it.h >= 0.7 * L.h && it.h <= 1.45 * L.h;
      if (same) { target = L; raised = false; break; }
      const sup = it.h < 0.86 * L.h && it.y <= L.base + 0.06 * L.h && it.y >= L.base - 0.62 * L.h
        && it.x + it.w >= L.x0 - 2.2 * L.h && it.x <= L.x1 + 1.5 * L.h;
      if (sup && !target) { target = L; raised = true; }
    }
    if (!target) { addLine({ base: it.y, h: it.h, items: [it], sups: [], x0: it.x, x1: it.x + it.w }); continue; }
    if (raised) target.sups.push(it); else target.items.push(it);
    target.x0 = Math.min(target.x0, it.x); target.x1 = Math.max(target.x1, it.x + it.w);
  }
  for (const L of lines) {
    L.items.sort((a, b) => a.x - b.x); L.sups.sort((a, b) => a.x - b.x);
    L.text = joinItems(L.items);
    L.top = L.base - L.h * 0.9; L.bot = L.base + L.h * 0.25;
    L.font = L.items[0].f;
  }
  lines.sort((a, b) => a.base - b.base || a.x0 - b.x0);
  return lines;
}

function joinItems(items) {
  let out = '', prev = null;
  for (const it of items) {
    if (prev) {
      const gap = it.x - (prev.x + prev.w);
      if (gap > 0.18 * Math.min(prev.h, it.h) && !/\s$/.test(out) && !/^\s/.test(it.s)) out += ' ';
    }
    out += it.s; prev = it;
  }
  return out.replace(/\s+/g, ' ').trim();
}

// (two marks in one piece, '7)8)': each with its share of the width, by their letters)
function parted(it) {
  const ps = it.s.trim().split(/(?<=\d\))\s*(?=\d+\))/), n = ps.join('').length;
  let x = it.x;
  return ps.length < 2 ? [it] : ps.map((s) => { const w = it.w * s.length / n; x += w; return { ...it, s, x: x - w, w }; });
}
// Group raised items that touch into tokens ("12" + ")" -> "12)").
function supTokens(L) {
  const toks = [];
  for (const s of L.sups.flatMap(parted)) {
    const last = toks[toks.length - 1];
    if (last && !/[)\]⁾）]\s*$/.test(last.s) && s.x - (last.x + last.w) < 0.6 * s.h && Math.abs(s.y - last.y) < 0.5 * s.h) {   // (10)11): two)
      last.s += s.s; last.w = s.x + s.w - last.x; last.h = Math.max(last.h, s.h); last.ks.push(s.k);
    } else toks.push({ s: s.s, x: s.x, y: s.y, w: s.w, h: s.h, ks: [s.k] });
  }
  return toks;
}

// The page as columns of lines, with the running head/foot and the footnote block marked.
function layout(page, stats) {
  const items = offFolio(usable(page.items), page, stats && stats.folio);
  const W = page.W || 600, H = page.H || 800;
  const body = (stats && stats.bodySize) || dominantSize(items) || 10;
  const gutter = findGutter(items, W, body, H) || hiddenGutter(items, W, body, H) || paperGutter(items, page, stats && stats.gutter, body);
  const across = gutter && acrossLines(items, gutter, body), groups = gutter ? [[], [], []] : [items];
  if (gutter) for (const it of items) groups[across(it) ? 2 : it.x + it.w / 2 < gutter.mid ? 0 : 1].push(it);
  const [left, right, wide = []] = groups.map((g) => buildLines(g));
  // (a line over both columns counts with the left one; what is read: the columns down to it, the line, the columns below)
  const cols = right ? [wide.length ? left.concat(wide).sort((a, b) => a.base - b.base || a.x0 - b.x0) : left, right] : [left];
  const flow = wide.length ? [] : cols;
  if (!flow.length) for (let i = 0, from = -Infinity; i <= wide.length; i++) {
    const to = wide[i]?.base ?? Infinity, part = (c) => c.filter((L) => L.base >= from && L.base < to);
    const l = part(left), r = part(right);
    if (l.length || r.length || !flow.length) flow.push(l, r, []);
    if (wide[i]) flow[flow.length - 1].push(wide[i]);
    from = to;
  }
  const all = [].concat(...cols);
  // running head and foot: the first/last lines of the page, near the edge and set off from the text
  const { head, foot } = headFoot(all, H, body, (stats && stats.lineGap) || body * 1.6, stats && stats.folio && num(page.n) ? page.n + stats.folio.off : null);
  for (const L of all) { L.head = head.has(L); L.foot = foot.has(L); }
  return { cols, flow, wide, all, body, gutter, W, H };
}

export const twoColumns = (page, stats) => { try { return !!layout(page, stats).gutter; } catch (e) { return false; } };

function isPageNo(t) { return /^[-–—\s]*\d{1,4}[-–—\s]*$/.test(t) || /^(p\.?|page)\s*\d{1,4}$/i.test(t.trim()); }

// The page's number printed on the line of the notes: known by its place, the same on the paper's pages, with the number
// that goes up with them. → { off: number − page.n, y, x: [even, odd pages' middles] } | null
function folioOf(pages) {
  const all = new Map();
  for (const p of pages) for (const it of usable(p.items)) {
    if (!num(p.n) || it.y < p.H * 0.86 || !/^[-–—\s]*\d{1,4}[-–—\s]*$/.test(it.s)) continue;
    const off = Number(it.s.replace(/\D/g, '')) - p.n; (all.get(off) || all.set(off, []).get(off)).push({ n: p.n, y: it.y, x: it.x + it.w / 2 });
  }
  const [off, at] = [...all].sort((a, b) => b[1].length - a[1].length)[0] || [];
  if (!at) return null;
  const y = median(at.map((a) => a.y)), x = [0, 1].map((odd) => median(at.filter((a) => a.n % 2 === odd).map((a) => a.x))), f = { off, y, x };
  const same = new Set(at.filter((a) => atFolio(a, a.n, f)).map((a) => a.n)).size;
  return same >= 4 && same >= pages.length * 0.6 ? f : null;
}
const atFolio = (a, n, f) => Math.abs(a.y - f.y) < 3 && Math.abs(a.x - f.x[n % 2]) < 3;
// (only where it stands among other letters: on them, or apart from them. '제|101|조', its number set in a font of its own, is neither)
function offFolio(items, page, f) {
  if (!f) return items;
  const no = items.find((it) => /^[-–—\s]*\d{1,4}[-–—\s]*$/.test(it.s) && Number(it.s.replace(/\D/g, '')) === page.n + f.off && atFolio({ x: it.x + it.w / 2, y: it.y }, page.n, f));
  if (!no) return items;
  const row = items.filter((it) => it !== no && Math.abs(it.y - no.y) < Math.max(it.h, no.h)), dash = new Set(row.filter((it) => /^[-–—\s]+$/.test(it.s) && it.x < no.x + no.w + no.h && it.x + it.w > no.x - no.h));
  const rest = row.filter((it) => !dash.has(it) && it.s.trim()), over = (it) => Math.min(it.x + it.w, no.x + no.w) - Math.max(it.x, no.x);
  return rest.length && (rest.some((it) => over(it) > no.h * 0.15) || rest.every((it) => over(it) < -0.3 * no.h)) ? items.filter((it) => it !== no && !dash.has(it)) : items;
}

// ---------------------------------------------------------------- docStats
// Keep sampling identical whether the caller already holds the pages or streams them.
export function statsIndices(n) {
  return Array.from({ length: Math.min(14, n) }, (_, i) => n <= 14 ? i : Math.floor((i + 0.5) * n / 14));
}
// A paper with more in its notes than in its text: the size most letters have is the notes'. The text's is then the larger
// one that stands above them, on most pages, with a fifth of the page's letters at least.
function overNotes(pages, size) {
  const larger = new Map(); let told = 0;
  for (const p of pages) {
    const sizes = new Map(), items = usable(p.items).filter((it) => it.y > p.H * 0.1 && it.y < p.H * 0.92);
    let all = 0;
    for (const it of items) { const k = Math.round(it.h * 4) / 4, n = it.s.replace(/\s/g, '').length, v = sizes.get(k) || [0, 0]; all += n; sizes.set(k, [v[0] + n, v[1] + n * it.y]); }
    const small = sizes.get(Math.round(size * 4) / 4);
    if (all < 200 || !small) continue;
    told++;
    for (const [k, [n, y]] of sizes) if (k > size * 1.08 && k < size * 1.7 && n > all * 0.2 && y / n < small[1] / small[0] - p.H * 0.1) larger.set(k, (larger.get(k) || 0) + 1);
  }
  const best = [...larger].sort((a, b) => b[1] - a[1])[0];
  return best && told > 2 && best[1] > told * 0.6 ? best[0] : size;
}
export function docStats(pages) {
  const ps = (pages || []).filter((p) => p && p.items);
  const pick = statsIndices(ps.length).map(i => ps[i]);
  const items = [].concat(...pick.map((p) => usable(p.items)));
  const bodySize = overNotes(pick, dominantSize(items)) || 10;
  const fontCount = new Map();
  for (const it of items) if (Math.abs(it.h - bodySize) < bodySize * 0.08) fontCount.set(it.f, (fontCount.get(it.f) || 0) + it.s.length);
  let bodyFont = '', fc = -1;
  for (const [f, c] of fontCount) if (c > fc) { fc = c; bodyFont = f; }
  const gaps = [], tops = [], bots = [], found = [], folio = folioOf(pick);
  for (const p of pick) {
    const lay = layout(p, { bodySize, folio }); found.push({ n: p.n, g: lay.gutter });
    for (const col of lay.cols) {
      const bl = col.filter((L) => !L.head && !L.foot && Math.abs(L.h - bodySize) < bodySize * 0.15);
      for (let i = 1; i < bl.length; i++) { const g = bl[i].base - bl[i - 1].base; if (g > bodySize * 0.9 && g < bodySize * 3) gaps.push(g); }
      if (bl.length) { tops.push(bl[0].top); bots.push(bl[bl.length - 1].base); }
    }
  }
  return { bodySize, bodyFont, lineGap: median(gaps) || bodySize * 1.6, marginTop: median(tops), marginBottom: median(bots), folio, gutter: guttersOf(found) };
}

// ---------------------------------------------------------------- textColumn
// The text column's left and right edges, for fitting the column (not the paper) to a narrow screen. Each sampled page of
// the paper's usual size gives the union of its lines (running head and foot left out); the column is the median page's
// edges, widened to take in the pages that nearly agree; odd and even pages apart only when a mirrored layout sets them
// apart. null when unsure — too few pages of text, the text over most of the page anyway, or more than a few letters
// outside the edges found: the reader then fits the whole page, as it does without this.
export function textColumn(pages, stats) {
  const ps = (pages || []).filter((p) => p && p.items && p.W > 0 && p.H > 0);
  if (ps.length < 2) return null;
  const key = (p) => Math.round(p.W) + 'x' + Math.round(p.H), sizes = new Map();
  for (const p of ps) sizes.set(key(p), (sizes.get(key(p)) || 0) + 1);
  let usual = '', un = 0;
  for (const [k, n] of sizes) if (n > un) { un = n; usual = k; }
  const same = ps.filter((p) => key(p) === usual), W = same[0].W, H = same[0].H;
  const st = stats && stats.bodySize ? stats : docStats(same);
  const body = st.bodySize || 10, chars = (L) => L.text.replace(/\s/g, '').length;
  const per = [];
  for (const p of same) {
    const lines = layout(p, st).all.filter((L) => !L.head && !L.foot && chars(L) >= 2 && L.h <= body * 2.2 && L.x1 > L.x0);
    if (lines.length < 8) continue;   // (a cover, a blank or scanned page)
    per.push({ n: p.n, lines, l: Math.min(...lines.map((L) => L.x0)), r: Math.max(...lines.map((L) => L.x1)) });
  }
  if (per.length < 2) return null;
  const near = W * 0.03;
  const edges = (list) => {
    const ml = median(list.map((x) => x.l)), mr = median(list.map((x) => x.r));
    return { l: Math.min(...list.map((x) => x.l).filter((v) => v >= ml - near)), r: Math.max(...list.map((x) => x.r).filter((v) => v <= mr + near)) };
  };
  let odd = edges(per), even = odd;   // (odd: the first, third … page — index 0, 2 …)
  const po = per.filter((x) => x.n % 2 === 0), pe = per.filter((x) => x.n % 2 === 1);
  if (po.length >= 2 && pe.length >= 2) {
    const a = edges(po), b = edges(pe);
    if (Math.abs(a.l - b.l) > W * 0.02 || Math.abs(a.r - b.r) > W * 0.02) { odd = a; even = b; }
  }
  // every line read must lie inside its page's edges (a hair over allowed): letters cut off are worse than a small page
  const tol = Math.max(2, body * 0.5);
  let all = 0, out = 0;
  for (const x of per) {
    const e = x.n % 2 === 0 ? odd : even;
    for (const L of x.lines) { const c = chars(L); all += c; if (L.x0 < e.l - tol || L.x1 > e.r + tol) out += c; }
  }
  if (!all || out > all * 0.02) return null;
  const w = Math.max(odd.r - odd.l, even.r - even.l);
  if (w > W * 0.86 || w < W * 0.3 || odd.l < 0 || even.l < 0 || odd.r > W || even.r > W) return null;
  const r1 = (v) => Math.round(v * 10) / 10;
  const res = { W: r1(W), H: r1(H), odd: { l: r1(odd.l), r: r1(odd.r) }, even: { l: r1(even.l), r: r1(even.r) }, body: r1(body) };
  // the text's top and bottom on these pages (a title set large, the footnotes in; the running head and foot — a page
  // number, the journal's name — left out): the pages may be cut to them, with a little room round the letters
  let t = Infinity, b = -Infinity;
  for (const p of same) { const v = textBounds(p, st); if (v) { t = Math.min(t, v.t); b = Math.max(b, v.b); } }
  const room = Math.max(4, body * 0.6);
  if (b > t && b - t > H * 0.35) { res.t = r1(Math.max(0, t - room)); res.b = r1(Math.min(H, b + room)); }
  return res;
}
// one page's text from top to bottom, without its running head and foot (null: too little text to say)
export function textBounds(page, stats) {
  if (!page || !page.items || !(page.H > 0)) return null;
  const st = stats && stats.bodySize ? stats : docStats([page]);
  const ls = layout(page, st).all.filter((L) => !L.head && !L.foot && L.text.replace(/\s/g, '').length >= 1 && L.bot > L.top);
  if (ls.length < 3) return null;
  return { t: Math.min(...ls.map((L) => L.top)), b: Math.max(...ls.map((L) => L.bot)) };
}

// ---------------------------------------------------------------- footnotes
// Fold marker punctuation only; keep the original note text and PDF offsets.
function markerText(s) {
  return s.replace(/[０-９（）［］]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/〔(\s*\d{1,3}\s*)〕|【(\s*\d{1,3}\s*)】/g, (_, a, b) => '[' + (a || b) + ']');
}

// Four digits inside paired brackets usually identify a citation year.
function raisedNumber(s) {
  // Require punctuation on Unicode superscripts. A bare ² can be an exponent.
  const raw = markerText(s.trim());
  const token = /[⁾)\]]$/.test(raw) ? raw.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁽⁾]/g, c => c.normalize('NFKC')) : raw;
  const m = /^(?:(\d{1,4})\s*\)?|\(\s*(\d{1,3})\s*\)|\[\s*(\d{1,3})\s*\])$/.exec(token);
  return m ? Number(m[1] || m[2] || m[3]) : null;
}

function noteStart(L, body) {
  const toks = supTokens(L);
  const first = L.items[0];
  if (toks.length && toks[0].x <= first.x + 0.5) {
    const no = raisedNumber(toks[0].s);
    if (no) return { no, kind: 'sup', x: toks[0].x };
  }
  const t = markerText(L.text);
  let m = /^(?:(\d{1,4})\s*\)|\(\s*(\d{1,3})\s*\)|\[\s*(\d{1,3})\s*\])\s*(?=\S)/.exec(t);
  if (m) return { no: Number(m[1] || m[2] || m[3]), kind: m[3] ? 'bracket' : m[2] ? 'paired' : 'paren', x: first.x, prefix: m[0].length };
  // "12. text": the period marks a note number even when it shares a run with the text
  m = /^(\d{1,3})\.\s+(\S.*)$/.exec(t);
  if (m) return { no: parseInt(m[1], 10), kind: 'plain', x: first.x, prefix: t.length - m[2].length };
  // "12 text": only when the number is its own piece of text (not "12 U.S.C. § 1983" or "45면" in one run)
  m = /^(\d{1,3})\s+(\S.*)$/.exec(t);
  if (m && /^\d{1,3}$/.test(first.s.trim())) return { no: parseInt(m[1], 10), kind: 'plain', x: first.x, prefix: t.length - m[2].length };
  return null;
}

// A short isolated note can sit in the same band as a running footer.
// Require a raised body reference and an explicit note marker, never a bare folio.
function referencedNote(L, lines, body, head) {
  if (L.h > body * 0.92 || L.h < body * 0.45) return false;
  const start = noteStart(L, body);
  if (!start || (start.kind === 'plain' && !/^\d{1,3}\./.test(markerText(L.text)))) return false;
  return lines.some(row => row.base < L.top && !head?.has(row) && !row.head && row.h > body * 0.92 &&
    row.sups.length && supTokens(row).some(t => raisedNumber(t.s) === start.no));
}

// An indented legal locator continues the numbered note above it. An independent
// symbol note (author credit, dedication, etc.) still ends that citation.
// A day or month on the next line of a court citation can look like "13. …".
function courtDateBreak(prev, line) {
  const year = /(?:^|\D)(?:19|20)\d\d\.\s*(?:(0?[1-9]|1[0-2])\.\s*)?$/.exec(markerText(prev));
  if (!year) return false;
  const rest = markerText(line);
  if (!year[1] && /^(?:0?[1-9]|1[0-2])\.\s*(?:0?[1-9]|[12]\d|3[01])\.(?!\s*\d)/.test(rest)) return true;   // (its month and day whole: '2025.' '8. 29.자')
  const date = year[1] ? /^(?:0?[1-9]|[12]\d|3[01])\.\s*/ : /^(?:0?[1-9]|1[0-2])\.\s*(?:0?[1-9]|[12]\d|3[01])\.\s*/;
  const found = date.exec(rest);
  return !!found && /^(?:(?:선고|자)\s*)?(?:\d{2}|\d{4})\s*(?:헌[가나다라마바사아자]|두|누|구합|구단|다|나|도|노|마|무|카합|가합|가단|수|수흐|재수|추|후|재두|재다|재도)\s*\d+/.test(rest.slice(found[0].length));
}
// (a date broken inside its year is no note: '(201' and '5. 2)', '대법원 2' and '018. 10. 30.', '20' and '24. 7., 53면', '(20' and
// '24), 53면'; nor is a line of '2017), 200면' or '24. 7., 53면' itself)
const YEAR = /^(?:19|20)\d\d$/, MONTH = '(?:0?[1-9]|1[0-2])';
const yearBreak = (prev, line) => {
  if (/^(?:19|20)\d\d\)/.test(line) || new RegExp(`^\\d{1,3}\\.\\s*${MONTH}\\.\\s*,`).test(line)) return true;
  const y = /(?:^|\D)([12]\d{0,2})$/.exec(prev.trimEnd()), m = new RegExp(`^(\\d{1,3})(?:\\)|\\.\\s*${MONTH}\\s*(?:\\)|\\.\\s*(?:[,)]|\\d{1,2}\\s*[.)])))`).exec(line);
  return !!y && !!m && YEAR.test(y[1] + m[1]);
};
// (a paragraph cited over the line's end: '…, 18. Aufl., 2011,' '§ 31 Rn. 25.'; '§ 2. …' may be a note of its own)
const SECTION = /^§§?\s*\d+(?![\d.])/;
function noteStarts(block, body, lines) {
  let x = null;
  const markers = block.map(L => noteStart(L, body));
  return block.map((L, i) => {
    if (SYMBOL_START.test(L.text)) {
      if (x != null && L.x0 > x + 2 && /^(?:§§?|¶¶?)\s*\d/.test(L.text)) return null;
      if (x != null && L.x0 > x - 2 && SECTION.test(L.text) && !/[.。]$/.test(block[i - 1].text)) return null;
      x = null;
      return { symbol: true, no: null };
    }
    const start = markers[i];
    if (x != null && start?.kind === 'plain' && start.x > x + body * 0.6 &&
        courtDateBreak(block[i-1].text, L.text) &&
        (!referencedNote(L, lines, body) || markers.some(m => m?.no === start.no && Math.abs(m.x-x) <= body * 0.6))) return null;
    if ((start?.kind === 'plain' || start?.kind === 'paren') && yearBreak(x == null ? '' : markerText(block[i-1].text), markerText(L.text))) return null;
    // An indented judgment paragraph can itself begin with [13] or (13).
    if (x != null && start && start.x > x + body * 0.6 &&
        (start.kind === 'bracket' || start.kind === 'paired') && !referencedNote(L, lines, body)) return null;
    if (start) x = start.x;
    return start;
  });
}

// The block of small-type lines at the bottom of a column, above the running foot.
function noteBlock(col, body, all) {
  const lines = col.filter((L) => !L.head && !L.foot);
  const block = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const L = lines[i];
    if (!(L.h <= body * 0.92 && L.h >= body * 0.45)) break;
    if (block.length) {
      const below = block[0], gap = below.top - L.bot, step = below.base - L.base;
      if (gap > Math.max(below.h, L.h) * 2.2 || step > Math.max(below.h, L.h) * 3.2) break;
    }
    block.unshift(L);
  }
  if (!block.length) return null;
  // there must be body text above the block, ending before it
  const above = lines.filter((L) => L.base < block[0].top);
  if (!above.some((L) => L.h > body * 0.92)) return null;
  const quoted = all ? 0 : quoteOver(block, above, body);
  return quoted === block.length ? null : block.slice(quoted);
}
// The same for the letters laid over the page: the places of such passages, [x0, y0, x1, y1] in parts of the page.
export function footQuotes(page, stats) {
  try {
    const lay = layout(page, stats), { W, H, body } = lay;
    return lay.cols.flatMap((col) => {
      const whole = noteBlock(col, body, true), n = whole ? whole.length - (noteBlock(col, body)?.length || 0) : 0, q = whole ? whole.slice(0, n) : [];
      return n ? [[Math.min(...q.map((L) => L.x0)) / W, q[0].top / H, Math.max(...q.map((L) => L.x1)) / W, q[n - 1].bot / H]] : [];
    });
  } catch (e) { return []; }
}
// How many lines of the block, from its top, are a passage quoted in small print and no notes: over the first note (or with
// none there), all set in from both sides of the text, by as much. (Fewer than three lines may as well be the rest of a note.)
function quoteOver(block, above, body) {
  const starts = noteStarts(block, body, above), first = starts.findIndex(Boolean), own = first < 0 ? block : block.slice(0, first);
  const text = above.filter((L) => Math.abs(L.h - body) < body * 0.08), side = (a) => a.sort((p, q) => p - q)[Math.floor(a.length / 4)];
  const l = side(text.map((L) => L.x0)), r = -side(text.map((L) => -L.x1));   // (where most lines begin and end)
  let n = own.length;   // (the rest of a note may stand between it and the first note: its lines are not set in at the right)
  while (n > 2 && own.slice(0, n - 1).some((L) => r - L.x1 < body * 0.8)) n--;
  if (n < 3) return 0;
  const q = own.slice(0, n), full = q.slice(0, -1), inL = median(full.map((L) => L.x0)) - l, inR = r - median(full.map((L) => L.x1));
  const even = full.every((L, i) => (!i || Math.abs(L.x0 - l - inL) < body * 0.3) && Math.abs(r - L.x1 - inR) < body * 0.6) && Math.abs(q[n - 1].x0 - l - inL) < body * 0.3;
  return even && inL > body * 0.8 && inR > body * 0.8 && Math.abs(inL - inR) < body * 0.9 ? n : 0;
}

// (ks: where the letters of a note, or of its mark, stand: their runs' places in page.items, as they are read)
const runsOf = (lines) => lines.flatMap((L) => L.items.map((it) => it.k));
export function footnotes(page, stats, ctx) {
  const empty = { notes: [], refs: [] };
  try {
    const lay = layout(page, stats);
    const body = lay.body;
    const notes = [], refs = [];
    for (const col of lay.cols) {
      const block = noteBlock(col, body);
      if (!block) continue;
      const starts = noteStarts(block, body, col);
      // the longest run of consecutive numbers, in order; of raised ones before any other (a note may quote a list: '1. … 2. … 3. …')
      const raised = (run) => starts[run[0]].kind === 'sup';
      let best = null;
      for (let i = 0; i < starts.length; i++) {
        if (!starts[i] || starts[i].symbol) continue;
        const run = [i]; let want = starts[i].no + 1;
        for (let j = i + 1; j < starts.length; j++) if (starts[j] && !starts[j].symbol && starts[j].no === want) { run.push(j); want++; }
        if (!best || (raised(run) === raised(best) ? run.length > best.length : raised(run))) best = run;
      }
      if (!best) continue;
      // two lines claiming the same number, or a claimed start whose style differs from the others: unsure
      const kinds = new Set(best.map((i) => starts[i].kind));
      if (kinds.size > 1) continue;
      const kind = [...kinds][0];
      const xs = best.map((i) => starts[i].x);
      if (Math.max(...xs) - Math.min(...xs) > body * 0.6) continue;
      const claimed = new Set(best), numbers = new Set(best.map(i => starts[i].no));
      let dup = false;
      for (let i = 0; i < starts.length; i++) {
        if (claimed.has(i) || !starts[i] || starts[i].symbol) continue;
        // (under raised numbers a line set in from them, its number not raised, is a note's text: '…2009.' '10. 29. 선고')
        if (kind === 'sup' && starts[i].kind !== 'sup' && starts[i].x > xs[0] + body * 0.6) continue;
        // a line outside the run that looks exactly like a note start of the same style, aligned with the others
        // (a note whose number was lost, a duplicate, a gap in the numbering): ambiguous, so this column says nothing
        if (numbers.has(starts[i].no) || (starts[i].kind === kind && Math.abs(starts[i].x - xs[0]) < 1)) dup = true;
      }
      if (dup) continue;
      const startX = xs[0];
      // continuation lines of numbered notes (to learn their indent)
      const contX = [];
      for (let k = 0; k < best.length; k++) {
        const a = best[k], b = k + 1 < best.length ? best[k + 1] : block.length;
        for (let j = a + 1; j < b; j++) if (!starts[j] || !starts[j].symbol) contX.push(block[j].x0);
      }
      const colNotes = [];
      // lines at the top of the block before the first numbered note: a note continued from the previous page
      const firstIdx = best[0];
      const lead = [];
      for (let j = 0; j < firstIdx; j++) {
        if (starts[j] && starts[j].symbol) { lead.length = 0; break; }
        lead.push(block[j]);
      }
      if (lead.length) {
        const indentOk = contX.length ? Math.abs(lead[0].x0 - median(contX)) < 1.5 && Math.abs(lead[0].x0 - startX) > 2 : false;
        const prevOk = ctx && num(ctx.prevLastNo) && starts[firstIdx].no === ctx.prevLastNo + 1;
        if (indentOk || prevOk) {
          colNotes.push({ no: null, cont: true, text: joinLines(lead, null, ctx?.inWord), ks: runsOf(lead), y0: lead[0].top, y1: lead[lead.length - 1].bot });
        }
      }
      for (let k = 0; k < best.length; k++) {
        const a = best[k], b = k + 1 < best.length ? best[k + 1] : block.length;
        const ls = [];
        for (let j = a; j < b; j++) { if (starts[j] && starts[j].symbol) break; ls.push(block[j]); }
        let text = joinLines(ls, null, ctx?.inWord);
        if (starts[a].prefix) text = text.slice(starts[a].prefix);
        colNotes.push({ no: starts[a].no, text: text.trim(), ks: runsOf(ls), x0: ls[0].x0, x1: ls[0].x1, y0: ls[0].top, y1: ls[ls.length - 1].bot });
      }
      const last = colNotes[colNotes.length - 1];
      last.run = noteLook(lay, col, block, last.no, block.slice(best[best.length - 1]), contX);
      // markers in the body of this column (of both, where the notes run across the page)
      const nos = new Set(colNotes.filter((n) => n.no != null).map((n) => n.no));
      const blockTop = block[0].top;
      const colRefs = [], small = [];
      for (const L of block.some((b) => lay.wide.includes(b)) ? lay.all : col) {
        if (L.head || L.foot || L.base >= blockTop) continue;
        for (const t of supTokens(L)) {
          const no = raisedNumber(t.s);
          if (!nos.has(no)) continue;
          (L.h < body * 0.9 ? small : colRefs).push({ no, x: t.x, y: t.y - t.h * 0.9, w: t.w, h: t.h * 1.15, ks: t.ks, base: L.base });
        }
      }
      // (a passage quoted in small print has its note too: the number is taken where the text has it nowhere, between the one before and the one after)
      const inText = colRefs.slice();
      if (inText.length) for (const m of small) if (![...inText, ...small].some((o) => o !== m && (o.no === m.no || (o.no < m.no ? o.base > m.base : o.base < m.base)))) colRefs.push(m);
      // conservative: a column's notes count only if at least one of them is pointed to from its text
      if (!colRefs.length) continue;
      // each number pointed to at most once on the page
      const seen = new Set(), uniq = [];
      for (const r of colRefs) { if (seen.has(r.no)) { uniq.length = 0; break; } seen.add(r.no); uniq.push(r); }
      uniq.sort((a, b) => a.base - b.base || a.x - b.x);
      if (!uniq.length) continue;
      notes.push(...colNotes); refs.push(...uniq.map(({ base: _, ...r }) => r));
    }
    return { notes, refs };
  } catch (e) {
    return empty;
  }
}

// A note may run on at the foot of the next column. How its lines there must look, from the last note of a column: the same
// small print, set in as its own lines are, line under line. (end: its last line is full, and nothing of the notes below it)
function noteEdges(lay, col, block) {
  const ls = (block.some((L) => lay.wide.includes(L)) ? lay.all : col).filter((L) => !L.head && !L.foot && L.h > lay.body * 0.92 && L.h < lay.body * 1.1);
  const all = ls.length ? ls : block;
  return { l: Math.min(...all.map((L) => L.x0)), r: Math.max(...all.map((L) => L.x1)) };
}
function noteLook(lay, col, block, no, own, contX) {
  const { l, r } = noteEdges(lay, col, block), L = own[own.length - 1], steps = block.slice(1).map((x, i) => x.base - block[i].base);
  const wrapped = own.slice(0, -1).map((x) => x.x1);   // (lines set even on the left only: as long as the shortest that goes on)
  return { col: lay.cols.indexOf(col), no, h: median(own.map((x) => x.h)), f: L.font, step: steps.length ? median(steps) : 0,
    dx: own.length > 1 ? L.x0 - l : contX.length ? median(contX) - l : null, end: L === block[block.length - 1] && L.x1 > Math.min(r - L.h * 1.7, ...wrapped) };
}
// Those lines on a page, in its column c: before the note numbered next, or, with no note of their own there, at the column's
// foot. Of a note that ends as a whole one does (run.ended) only right over the next one, at the lines' own distance.
const NOT_REST = /^(?:[*※†‡·•○●■□▶]|(?:출처|자료|주|비고|근거|참고|sources?|notes?)\s*\d*\s*[:：)]|[<〈《\[【(]?\s*(?:표|그림|table|figure|fig\.)\s*[\dⅠ-Ⅹ<〉>-])/i;
export function noteRest(page, stats, run, c, ctx) {
  if (!run.end) return null;
  try {
    const lay = layout(page, stats), col = lay.cols[c];
    if (!col) return null;
    const found = restLines(lay, col, run, ctx);
    if (found) return found;
    // (one line alone right above the page number was taken for a running foot; a foot does not end as a sentence does)
    const low = col.filter((L) => L.foot && !isPageNo(L.text) && /(?:[.。]|[면쪽])$/.test(L.text));
    if (!low.length) return null;
    for (const L of low) L.foot = false;
    return restLines(lay, col, run, ctx);
  } catch (e) { return null; }
}
function restLines(lay, col, run, ctx) {
  const block = noteBlock(col, lay.body);
  if (!block) return null;
  const starts = noteStarts(block, lay.body, col), one = starts.findIndex((x) => x && x.no === run.no + 1);
  // (a date broken over two lines, '2008. 12. / 23. 선고', or '146, 335 / (339)': written another way than the next note's number: no note of its own)
  if (one > 0) for (let i = 0; i < one; i++) if (starts[i]?.no != null && starts[i].kind !== starts[one].kind) starts[i] = null;
  const first = starts.findIndex((x) => x && !x.symbol);
  if (first >= 0 && starts[first].no !== run.no + 1) return null;
  const { l, r } = noteEdges(lay, col, block), full = (L) => L.x1 > r - L.h * 1.7, out = [], next = first < 0 ? null : block[first];
  if (run.ended && (!next || next.base - block[first - 1]?.base > (run.step || run.h * 1.4) * 1.2)) return null;
  for (let i = (first < 0 ? block.length : first) - 1; i >= 0; i--) {
    const L = block[i], dx = L.x0 - l, below = out[0];
    if ((starts[i] && !SECTION.test(L.text)) || Math.abs(L.h - run.h) > run.h * 0.03 + 0.05) break;
    if (run.dx != null ? Math.abs(dx - run.dx) > 1.6 : dx < -1.6 || dx > run.h * 2.6 || (below && Math.abs(L.x0 - below.x0) > 1.6)) break;
    if (below && ((run.step && below.base - L.base > run.step * 1.2) || !full(L))) break;
    out.unshift(L);
  }
  if (!out.length || NOT_REST.test(out[0].text)) return null;
  // (what stands right above it, in the same print or not: the passage or the table it would be a part of)
  const lines = col.filter((L) => !L.head && !L.foot), above = lines[lines.indexOf(out[0]) - 1];
  if (above && out[0].base - above.base < (run.step || run.h * 1.4) * 1.15) return null;
  const last = out[out.length - 1];
  return { text: joinLines(out, null, ctx?.inWord), ks: runsOf(out), end: first < 0 && last === block[block.length - 1] && full(last) };
}

// ---------------------------------------------------------------- printed page numbers
function marginNumbers(page, { top = 0, bottom = page.H || 800 } = {}) {
  const items = usable(page.items);
  if (!items.length) return [];
  const lines = buildLines(items);
  const out = [];
  const take = (L, band) => {
    if (L.text.length > 80) return;
    // Only a folio or a number at the edge of a running head can vote.
    // Dockets, article numbers and footnote markers may also advance by one.
    const line = L.text.replace(/[０-９Ａ-Ｚａ-ｚ［］．／]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xfee0))
      .replace(/^[\s|│┃❙∣·—–−－-]+|[\s|│┃❙∣·—–−－-]+$/g, '');
    // A Roman preliminary folio is not an Arabic page, even if the main
    // article starts at a high journal page number.
    if (/^[ⅰ-ⅻⅠ-ⅫivxIVX]{1,6}$/.test(line)) {
      const roman = line.normalize('NFKC').toUpperCase();
      if (/^X{0,3}(?:IX|IV|V?I{0,3})$/.test(roman)) out.push({ roman, band, first: page.n === 0 && /^(?:ⅰ|i)$/.test(line) });
      return;
    }
    if (page.n === 0 && /^(?:표지|cover)$/i.test(line)) {
      out.push({ cover:true, band });
      return;
    }
    const single = /^(?:제\s*)?(\d{1,4})\s*(?:쪽|면)$|^(?:p\.?\s*|page\s+)?(\d{1,4})(?:\s*(?:\/|of)\s*\d{1,4})?$/i.exec(line);
    const bracket = /^\[\s*(\d{1,4})\s*\]$|^【\s*(\d{1,4})\s*】$/.exec(line);
    const label = single || bracket;
    if (label) {
      const v = Number(label[1] || label[2]);
      if (v) out.push({ v, band, explicit: true });
      return;
    }
    // Reporter citations can advance on either edge (e.g. 410 U.S. 113).
    // A separate, explicitly divided folio on the same line still counts.
    if (/^\d{1,4}\s+(?:U\.\s*S\.|S\.\s*Ct\.|F\.\s*(?:[234]d|Supp\.(?:\s*[23]d)?))\s+\d{1,4}\b/i.test(line) && !/[|│┃❙∣]/.test(line)) return;
    const left = /^(\d{1,4})(\s*[|│┃❙∣]\s*|\s+)(.+)$/.exec(line);
    if (left && Number(left[1]) && !/^[)）.,:;]|^(?:조|항|호|면|쪽|년)(?:[을를의에과와은는]|\s|$)/.test(left[3])) {
      out.push({ v: Number(left[1]), band, explicit: !!left[2].trim(), head: 'L' + left[3] });
    }
    const right = /^(.+?)(\s*[|│┃❙∣]\s*|\s+)(\d{1,4})$/.exec(line);
    if (!right || !Number(right[3])) return;
    const citation = /(?:[§¶,./:]|(?:^|\s)(?:제|주)|각주|주석|주해|판례|註|前揭論文|前揭書|각주\s*번호|사건\s*번호|문단|\b(?:article|art|section|sec|para|paragraph|rule|vol|no|note|footnote|chapter|at))$/i;
    const docket = /\d{2,4}\s*(?:헌[가나다라마바사아자]|두|누|구합|구단|다|나|도|노|마|무|카합|가합|가단|수|수흐|재수|추|후|재두|재다|재도)$/;
    const explicit = !!right[2].trim();
    if (explicit || (!citation.test(right[1]) && !docket.test(right[1]))) {
      out.push({ v: Number(right[3]), band, explicit, head: 'R' + right[1] });
    }
  };
  const edge = (bottom - top) * 0.14;
  for (const L of lines.filter((L) => L.base < top + edge).slice(0, 2)) take(L, 'header');
  for (const L of lines.filter((L) => L.base > bottom - edge).slice(-2)) take(L, 'footer');
  return out;
}

// what is printed on the sheets, from its first line to its last: a small page set on a larger sheet (헌법학연구's on A4) has its
// head and its foot there, not at the sheet's edges
function printedArea(ps) {
  const ys = ps.map(p => usable(p.items).map(it => it.y).sort((a, b) => a - b)).filter(y => y.length);
  return { top: median(ys.map(y => y[0])), bottom: median(ys.map(y => y.at(-1))) };
}
export function pageLabels(pages) {
  const ps = (pages || []).filter(p => p && p.items), read = (area) => labelsFrom(ps, p => marginNumbers(p, area)), found = read();
  return found.confident ? found : read(printedArea(ps));
}
// the journal's pages as the first page prints them ('2016년 1월, 313~329'): where they are as many as the PDF's, a page is cited
// from the first of them, whatever an offprint has at its foot (1, 2, 3 …). Years (1987~2010) and days of a month (2016. 3. 5~8) are no pages
const JOURNAL_PAGES = /(?:(?:19|20)\d{2}[^\n]{0,30}?|\bpp?\s*\.?\s*|[권호卷號]\s*[^\n\d]{0,12})(?<!\d\s*[.월]\s*(?=(?:[12]?\d|3[01])\D))(\d{1,4})\s*[~∼〜～\-–—―−]\s*(\d{1,4})(?!\d)/g;
export function journalLabels(labels, n, ...first) {   // (first: that page's text, and the page as it is set, with its running head)
  if (labels?.offset) return labels;
  // (at its head only: further down a note may name another paper's pages, as many by chance)
  const text = first.map((p) => (p?.items ? buildLines(usable(p.items)).map((L) => L.text).join('\n') : p || '').slice(0, 500)).join('\n');
  const from = [...text.matchAll(JOURNAL_PAGES)].map((m) => [Number(m[1]), m[2] - m[1] + 1])
    .find(([a, many]) => a > 1 && !(a > 1899 && a < 2100) && (many === n || labels?.confident && many === n - 1));
  return from ? { ...labels, offset: from[0] - 1, confident: true } : labels;
}
function labelsFrom(ps, read) {
  const none = { offset: null, confident: false, scheme: null };
  try {
    if (ps.length < 3) return none;
    const counts = new Map(), bands = new Map(), folios = [], prelim = [];
    const running = new Map();
    let withCand = 0, cover = false;
    for (const p of ps) {
      const positions = read(p);
      const cands = positions.filter(c => !c.roman && !c.cover);
      if (!cands.length && positions.some(c => c.first || c.cover)) cover = true;
      if (!cands.length && positions.some(c => c.roman)) prelim.push(p.n);
      if (!cands.length) continue;
      withCand++;
      const seen = new Set();
      for (const c of cands) {
        const off = c.v - (p.n + 1);
        if (c.head) {
          const key = c.band + c.head.replace(/\s+/g, ' ');
          if (!running.has(key)) running.set(key, []);
          running.get(key).push({ off, seen, n:p.n });
        }
        if (seen.has(off)) continue;
        seen.add(off);
        counts.set(off, (counts.get(off) || 0) + 1);
        const b = bands.get(off) || { header: 0, footer: 0 }; b[c.band]++; bands.set(off, b);
      }
      if (cands.some(c => c.explicit)) folios.push(seen);
    }
    let best = null, bc = 0;
    for (const [off, c] of counts) if (c > bc) { bc = c; best = off; }
    if (best == null || bc < 3 || bc < withCand * 0.7) return none;
    // One offset cannot describe a compilation with restarted numbering.
    // A blank cover supplies no contrary evidence.
    if (cover && best >= 0) return none;
    if (folios.some(offsets => !offsets.has(best))) return none;
    // A repeated running title and side can reveal a restart even without a
    // printed divider. Ignore unrelated numbers if this page has a good folio.
    for (const group of running.values()) {
      // Another title starting from pages 1, 2 at the back of the PDF.
      for (let i = 1; i < group.length; i++) {
        const a = group[i-1], b = group[i];
        if (a.n > 0 && a.off === -a.n && b.n === a.n + 1 && b.off === a.off &&
            !a.seen.has(best) && !b.seen.has(best)) return none;
      }
      if (group.length >= 3 && group.filter(c => c.off === best).length >= 2 &&
          group.some(c => !c.seen.has(best))) return none;
    }
    if (prelim.length >= 2 && prelim.some(n => n + 1 + best > 0)) return none;
    // the runner-up must be far behind (a margin full of numbers gives many offsets the same support)
    for (const [off, c] of counts) if (off !== best && c > bc * 0.5) return none;
    // numbers that start after the PDF's first page: a notice or a cover put before the paper (KJCI, earticle) moves them
    // on by a page or so (the pages before the one printed 1 are labelled apart: 표지)
    if (best < -3) return none;
    const b = bands.get(best);
    return { offset: best, confident: true, scheme: b.header >= b.footer ? 'header' : 'footer' };
  } catch (e) {
    return none;
  }
}

// ---------------------------------------------------------------- headings
const ROMAN_UP = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ';
function headingKind(t) {
  t = t.trim();
  if (isRefs(t) || /^(국문\s*초록|초\s*록|요\s*약|Abstract|ABSTRACT)$/.test(t.replace(/[<>【】\[\]〈〉《》]/g, '').trim())) return 'special';
  if (new RegExp('^[' + ROMAN_UP + ']+\\s*[.．]\\s*\\S').test(t)) return 'roman';
  if (/^[IVX]{1,6}\.\s+\S/.test(t)) return 'roman';
  if (/^제\s*\d+\s*장(\s|$)/.test(t)) return 'chapter';
  if (/^제\s*\d+\s*절(\s|$)/.test(t)) return 'section';
  if (/^\d{1,2}\.\s*[^\d\s.]/.test(t)) return 'arabic';
  if (/^[A-H]\.\s+[A-Z가-힣]/.test(t)) return 'latin';
  if (/^[가-하]\.\s*[^\s”’"')\]」』]/.test(t)) return 'hangul';   // (다.” … is the end of a quotation, not a heading)
  if (/^\(\d{1,2}\)\s*\S/.test(t)) return 'paren';
  return null;
}

// a contents list cleaned of what the paper's own printed 목차 box puts into it: a line holding two headings side by side
// (Ⅰ. 서론 Ⅳ. 결론 — the box's two columns read across), and a heading listed in the box before the same heading in the text
const MARK = /(?:^|\s)(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]{1,4}\s*[.．]|(?:I|II|III|IV|V|VI|VII|VIII|IX|X)\.\s|\d{1,2}\.\s*(?=[가-힣A-Za-z「『‘“(]))\s*\S/g;
const headKey = (t) => String(t || '').replace(/^[\sⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX\d.．()가-하]{1,6}?[.．)]\s*/, '').replace(/[\s「」｢｣『』‘’“”'"·:：\-–—]/g, '').slice(0, 24);
// ---- a scan's headings mended (8차 E4) ----
// A scan's reader (OCR) reads a chapter's roman numeral as anything: Ⅰ as Ｌ or l, Ⅲ as 피, m, IlI or Ⅱl, Ⅳ as #, 0 or 1 — and
// a heading it read so is no roman (dropped, or taken for a lower one: '피. 쟁점별 검토' under '2. 프랑스'). The paper's own
// printed 목차 box, when it has one, names the chapters in order: each is found again in the text (the same words on a line
// of their own, whatever is read before the dot) and given its numeral (Ⅰ, Ⅱ, …) at the top level. Without a box, a known
// misreading is read as its numeral by the chapters before and after it (Ⅱ … ? … Ⅳ → Ⅲ). And what a list after the
// references heading reads as headings (a book's entry, '2. 사1386, 14070[1617, 2012.') is no heading; a footnote's number
// glued to a heading ('개관2', '차이점33)') is not its words.
const ROMANS = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ';
const ASCII_ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
const OCR_ROMAN = { 'Ｌ': 1, L: 1, l: 1, '|': 1, 'Ｉ': 1, 'ㅣ': 1, 'Il': 2, lI: 2, ll: 2, 'Ⅰl': 2, 'Ⅰ1': 2, 'Ⅱl': 3, 'ⅡI': 3, IlI: 3, lll: 3, Ill: 3, IIl: 3, lIl: 3, '피': 3, '미': 3, m: 3, 'Ⅲl': 4, lV: 4, 'Ⅰv': 4, 'Ⅰ∨': 4, IV: 4, '#': 0, '0': 0, 'O': 0, 'Ｏ': 0, '': 0 };
const HEAD_RE = /^\s*(\S{0,4}?)\s*[.．]\s*(\S.*)$/;
function romanOf(t) {   // { v (0: a misreading of no known numeral), ocr, rest } for a heading led by a roman numeral or its misreading
  const m = HEAD_RE.exec(String(t || ''));
  if (!m) return null;
  const pre = m[1], rest = m[2];
  if (pre.length === 1 && ROMANS.includes(pre)) return { v: ROMANS.indexOf(pre) + 1, ocr: false, rest };
  if (ASCII_ROMAN[pre]) return { v: ASCII_ROMAN[pre], ocr: false, rest };
  if (pre in OCR_ROMAN && pre !== '' && !/^\d+$/.test(pre) && /^[가-힣「『"“(]/.test(rest)) return { v: OCR_ROMAN[pre], ocr: true, rest };
  return null;
}
const SIGNS = '[^\\p{L}\\p{N}]*';   // (what a journal sets around a heading)
const REFS = new RegExp(`^${SIGNS}(?:참\\s*고\\s*문\\s*헌|인용\\s*문헌|References|REFERENCES|Bibliography|BIBLIOGRAPHY)${SIGNS}$`, 'u');
export const isRefs = (t) => REFS.test(t || '');
// what follows the list of works under it: an abstract, its keywords, the days the paper was sent in and read, a book's next chapter
const AFTER_REFS = new RegExp(`^${SIGNS}(?:(?:(?:[국영]\\s*문|한글)\\s*)?(?:초\\s*록|요\\s*약|요약문)${SIGNS}$|(?:Abstract|Zusammenfassung|Résumé)\\s*(?:$|[^\\s\\w])|(?:논\\s*문\\s*)?(?:투\\s*고|접\\s*수|심\\s*사)\\s*일?\\s*자?\\s*(?:$|[:：\\d])|(?:주\\s*제|색\\s*인)\\s*어|Key\\s*-?words?(?![a-z])|제\\s*\\d+\\s*[장편](?:\\s|$))`, 'iu');
export const endsRefs = (t) => AFTER_REFS.test(t || '') || APPENDIX.test(t || '');
const APPENDIX = /^[\s<〈《【\[(]*(?:부\s*록|별\s*첨|별\s*표|Appendix|APPENDIX)(?:\s*\d{1,2})?(?:$|[\s>〉》】\])][^,]{0,40}$|[.:：][^,]{0,40}$)/;
// where the works a paper lists at its end stand: the line, past the paper's middle, that holds their heading alone, to the
// page with the line that ends them → { page, line, title, yf (how far down), to }, or null
export function refsAt(pages) {
  const lines = (n) => String(pages[n] || '').split('\n');
  for (let page = Math.ceil((pages || []).length / 2); page < (pages || []).length; page++) {
    const line = lines(page).findIndex(isRefs);
    if (line < 0) continue;
    let to = page;
    while (to < pages.length - 1 && !lines(to).slice(to === page ? line + 1 : 0).some(endsRefs)) to++;
    return { page, line, title: lines(page)[line].trim(), yf: line / lines(page).length, to };
  }
  return null;
}
const squash = (t) => String(t || '').replace(/[\s·ㆍ「」『』"“”'‘’]/g, '');
// the printed 목차 box on the first pages: its chapters' words, in order (null without one)
function contentsBox(pages) {
  for (let pi = 0; pi < Math.min(3, pages.length); pi++) {
    const lines = String(pages[pi] || '').split('\n');
    const at = lines.findIndex((l) => /^\s*[<〈《【\[(]?\s*목\s*차\s*[>〉》】\])]?\s*$/.test(l));
    if (at < 0) continue;
    const ent = [];
    for (let i = at + 1; i < lines.length && ent.length < 16; i++) {
      const l = lines[i].trim().replace(/[\s.·…]{3,}\d{1,4}$/, '').replace(/\s+\d{1,4}$/, '');
      if (!l) { if (ent.length) break; continue; }
      if (headingKind(l) === 'special') break;
      const m = /^([^가-힣\s]{0,4}?)\s*[.．]?\s*([가-힣「『(][^\n]{0,38})$/.exec(l);
      if (!m || l.length > 44) break;
      const pre = m[1], title = m[2].trim();
      if (/^[가-하]\s*[.．)]/.test(title) || /^\(?\d{1,2}\)$/.test(pre)) { ent.push({ sub: true }); continue; }   // (가. or (1): an entry under a chapter)
      ent.push({ pre, title, line: i });
    }
    const top = ent.filter((e) => !e.sub);
    if (top.length >= 2) return { page: pi, line: top[top.length - 1].line, titles: top.map((e) => e.title), pres: top.map((e) => e.pre) };
  }
  return null;
}
// each of the box's chapters found again in the text: { k, page, yf } (yf: how far down its page, by its line)
// a line's words without what leads it: a numeral as read (Ⅲ, 피., Ｌ, #.) and its dot
const lineWords = (l) => String(l || '').trim().replace(/^(?:피|미|ㅣ)\s*[.．]\s*/, '').replace(/^[^가-힣「『]{0,6}/, '');
function lineOf(pages, page, title) {
  const want = squash(lineWords(String(title).replace(HEAD_RE, '$2')));
  if (!want) return -1;
  const lines = String(pages[page] || '').split('\n');
  return lines.findIndex((l) => squash(lineWords(l)) === want || squash(l) === squash(title));
}
function findChapters(pages, box) {
  const out = [];
  let pi = box.page, li = box.line + 1;
  for (let k = 0; k < box.titles.length; k++) {
    const want = squash(box.titles[k]);
    let hit = null;
    for (let p = pi; p < pages.length && !hit; p++) {
      const lines = String(pages[p] || '').split('\n');
      for (let i = p === pi ? li : 0; i < lines.length; i++) {
        const rest = lineWords(lines[i]);
        if (rest && squash(rest) === want) { hit = { k, page: p, yf: lines.length > 1 ? i / lines.length : 0, line: i, lead: lines[i].trim().slice(0, lines[i].trim().length - rest.length).replace(/[\s.．]+$/, '') }; break; }
      }
    }
    if (!hit) continue;
    out.push(hit); pi = hit.page; li = hit.line + 1;
  }
  return out;
}
function mendRomans(list, pages, scan) {
  let out = list.map((x) => ({ ...x }));
  // (a scan only: a paper set in type has its numerals as printed, and its box lists sections too)
  const box = scan && pages && pages.length ? contentsBox(pages) : null;
  // a chapter: an entry led, in the box or in the text, by a numeral or what a numeral is misread as — never by a plain
  // digit in both (1. 의의 is a section)
  const lead = (t) => t === '' || ROMANS.includes(t) || !!ASCII_ROMAN[t] || (t in OCR_ROMAN && !/^\d+$/.test(t));
  const found = box ? findChapters(pages, box).filter((f) => lead(box.pres[f.k]) || lead(f.lead)) : [];
  if (box && found.length >= 2) {
    found.forEach((f, n) => {
      const words = box.titles[f.k], key = squash(words), numeral = ROMANS[n] || String(n + 1);
      const e = out.find((x) => x.page === f.page && squash(String(x.title).replace(HEAD_RE, '$2')) === key);
      const r = e && romanOf(e.title);
      if (e) { if (!(r && !r.ocr)) e.title = `${numeral}. ${words}`; e.level = 1; }   // (a numeral read right stays as printed)
      else out.push({ title: `${numeral}. ${words}`, level: 1, page: f.page, yf: Math.round(f.yf * 1000) / 1000, mended: true });
    });
    // the chapters put back in their place on their page: every entry of that page by its line in the page's text (an
    // entry not found there keeps its place after the one before it); a chapter put back is scrolled to just above the
    // heading after it (or below the one before)
    const mendedPages = new Set(out.filter((x) => x.mended).map((x) => x.page));
    let ln = -1, lastPage = -1;
    for (const x of out) {
      if (!mendedPages.has(x.page)) continue;
      if (x.page !== lastPage) { ln = -1; lastPage = x.page; }
      const at = x.mended ? Math.round(x.yf * String(pages[x.page] || '').split('\n').length) : lineOf(pages, x.page, x.title);
      x._ln = at >= 0 ? at : ln + 0.01; ln = x._ln;
    }
    out = out.map((x, i) => [x, i]).sort((a, b) => a[0].page - b[0].page || (mendedPages.has(a[0].page) ? a[0]._ln - b[0]._ln : 0) || a[1] - b[1]).map(([x]) => x);
    out.forEach((x, i) => {
      if (!x.mended) return;
      const next = out.slice(i + 1).find((q) => q.page === x.page && q.y != null), prev = out.slice(0, i).reverse().find((q) => q.page === x.page && q.y != null);
      if (next) { x.y = Math.max(0, next.y - 30); delete x.yf; } else if (prev) { x.y = prev.y + 30; delete x.yf; }
    });
    for (const x of out) { delete x._ln; delete x.mended; }
    return out;
  }
  // no box: a misreading between true numerals takes the numeral between them; alone, its likeliest reading (that, a scan
  // only: a paper set in type — or read by its publisher — has a misreading mended only right between two numerals,
  // Ⅱ … m. … Ⅳ; '미. 국의 제도', 'L. 영국' there are its own words)
  const rs = out.map((x) => ({ x, r: romanOf(x.title) })).filter((o) => o.r);
  if (!rs.some((o) => o.r.ocr)) return out;
  for (let i = 0; i < rs.length; i++) {
    const o = rs[i]; if (!o.r.ocr) continue;
    const prev = rs.slice(0, i).reverse().find((q) => !q.r.ocr || q.fixed), next = rs.slice(i + 1).find((q) => !q.r.ocr);
    let v = 0;
    if (prev) v = (prev.fixed || prev.r.v) + 1;
    else if (next && next.r.v > 1) v = next.r.v - (rs.slice(0, rs.indexOf(next)).filter((q) => q.r.ocr).length);
    if (!v || (next && v >= next.r.v)) v = o.r.v;
    if (!v) continue;
    if (!scan && !(prev && next && v === (prev.fixed || prev.r.v) + 1 && v === next.r.v - 1)) continue;
    o.fixed = v; o.x.title = `${ROMANS[v - 1]}. ${o.r.rest}`; o.x.level = 1;
  }
  return out;
}
// a heading's last word and the number glued to it ('개관2', '사례1'): { key (the words before the number, without the
// heading's own numbering), n } or null
const GLUED = /([가-힣])(\d{1,3})$/;
const gluedOf = (t) => { const m = GLUED.exec(t); return m ? { key: t.slice(0, m.index + 1).replace(/^\S{1,4}\s*[.．)]\s*/, '').trim(), n: Number(m[2]), word: (/[가-힣]+$/.exec(t.slice(0, m.index + 1)) || [''])[0] } : null; };
function mendTitles(list) {
  let refs = false;
  const out = [];
  // (the same words numbered in turn — 사례1, 사례2 — are headings so numbered, not a note's number: kept)
  const numbered = new Map();
  for (const x of list) { const g = gluedOf(String(x.title || '').trim()); if (g) { if (!numbered.has(g.key)) numbered.set(g.key, new Set()); numbered.get(g.key).add(g.n); } }
  for (const x of list) {
    let t = String(x.title || '');
    // (a note's number glued to the last word — not 제9 of an article cut short, nor a case number's 헌마554; a bare number
    // is kept when the same words come numbered next to it (사례1 · 사례2) or the heading numbers that word already
    // (모형1과 모형2); with its ')' — 차이점33) — it is a note's always)
    if (!/제\d{1,3}\)?$|조의\d{1,3}\)?$|\d{2,4}\s*[가-힣]{1,3}\d{1,6}\)?$/.test(t)) {
      const g = /\)$/.test(t) ? null : gluedOf(t.trim());
      const own = g && ((numbered.get(g.key) || new Set()).has(g.n - 1) || (numbered.get(g.key) || new Set()).has(g.n + 1) || (g.word && new RegExp(g.word + '\\s*\\d').test(t.trim().slice(0, -String(g.n).length - g.word.length))));
      if (!own) t = t.replace(/([가-힣])\d{1,3}\)?$/, '$1');
    }
    t = t.replace(/([가-힣)])\s*[*†‡]+$/, '$1').trim();
    if (headingKind(t) === 'special') t = t.replace(/[^\p{L}]/gu, '');   // (■ 참 고 문 헌 ■, 【국문초록】)
    if (isRefs(t)) refs = true;
    else if (refs && APPENDIX.test(t)) refs = false;   // (an appendix after the references: headings again — 부록's 1. 설문지 2020 stays; an abstract's lines are no headings)
    else if (refs && (x.level || 1) >= 1) {
      const k = headingKind(t), body = t.replace(/^\S{1,4}\s*[.．)]\s*/, '');
      if (k && k !== 'special' && k !== 'roman' && k !== 'chapter' && (/\d/.test(body) || (/,/.test(body) && [...body].length > 12) || [...body].length > 24)) continue;   // (a book's entry, not a heading: 국내문헌, (2) 논문, 기타 stay)
      if (k === 'roman' || k === 'chapter') refs = false;   // (a chapter after the references: headings again)
    }
    out.push(t === x.title ? x : { ...x, title: t });
  }
  return out;
}
// the list of works at the end, put in its place where the headings lack it (set no larger than the text, it was not taken for one)
function withRefs(list, pages) {
  const at = list.length && !list.some((x) => isRefs(x.title)) && refsAt(pages);
  if (!at) return list;
  const before = (x) => x.page < at.page || (x.page === at.page && lineOf(pages, x.page, x.title) < at.line);
  return [...list.filter(before), { title: at.title, level: 1, page: at.page, yf: at.yf }, ...list.filter((x) => !before(x))];
}
// opts.pages: the paper's page texts (index.pages), for the 목차 box and the chapters' lines; opts.ocr: it is a scan read by OCR
export function tidyOutline(list, opts = {}) {
  try { list = mendRomans(mendTitles(withRefs((list || []).filter((x) => x && x.title), opts.pages)), opts.pages, !!opts.ocr); } catch (e) { /* as it was */ }
  const xs = (list || []).filter((x) => x && x.title);
  // (a decision named by its date is one heading: the 10. of 1993. 12. 10. 선고 is no second number)
  const undated = (t) => String(t).replace(/(?:19|20)\d{2}\s*\.\s*\d{1,2}\s*\.(?:\s*\d{1,2}\s*\.)?/g, (m) => m.replace(/\S/g, '#'));
  const two = (t) => { const ms = [...undated(t).matchAll(MARK)]; return ms.length >= 2 && ms[1].index > 2; };
  let out = xs.filter((x) => !two(x.title));
  // a heading of the box on the first pages met again on a later page (the text itself): the later one stays (a heading
  // that comes back in another chapter — 1. 개관, 소결 — is not the box's, and stays where it is)
  // (only a run of them, or most of a page's entries: the box lists several headings together, a heading of the text stands
  // alone — and the text's own 1. 의의 and 2. 내용 under Ⅱ., met again under Ⅲ., are two of its page's entries, not most;
  // the first pages are the paper's own, after a cover or a notice put before it)
  // (a journal's margin logo glued to an entry of the box — 시사점 Legislation — leaves it the same heading)
  const first = Math.min(...out.map((x) => x.page ?? 0));
  const sameKey = (a, b) => a === b || (b.length >= 6 && a.startsWith(b) && /^[A-Za-z]+$/.test(a.slice(b.length)));
  const twin = out.map((x, i) => { const k = headKey(x.title); return !!k && x.page <= first + 1 && out.slice(i + 1).some((y) => sameKey(k, headKey(y.title)) && (y.page > x.page || (y.page === x.page && (y.y || 0) > (x.y || 0)))); });
  const perPage = {}, onPage = {};
  out.forEach((x, i) => { onPage[x.page] = (onPage[x.page] || 0) + 1; if (twin[i]) perPage[x.page] = (perPage[x.page] || 0) + 1; });
  const boxPage = (p) => perPage[p] >= 2 && perPage[p] * 2 > onPage[p];
  out = out.filter((x, i) => !(twin[i] && (twin[i - 1] || twin[i + 1] || boxPage(x.page))));
  return out.length >= 2 ? out : xs;
}

export function outline(pages, stats, onText) {
  try {
    const ps = (pages || []).filter((p) => p && p.items);
    if (!ps.length) return [];
    const st = stats && stats.bodySize ? stats : docStats(ps);
    const scan = headingScan(st, onText);
    for (const p of ps) scan.add(p);
    return scan.finish();
  } catch (e) {
    return [];
  }
}

// Carry only small per-page evidence forward. Never retain the layouts of two books.
export function indexCollector(sample) {
  const stats = docStats(sample), margins = [], area = labelsFrom(sample, p => marginNumbers(p)).confident ? null : printedArea(sample);
  let current, labelsFailed = false, outlineFailed = false;
  const scan = headingScan(stats, (_, text) => { current = text; });
  return {
    add(page) {
      if (!labelsFailed) {
        try { margins.push({ n: page.n, sheet: marginNumbers(page), print: area && marginNumbers(page, area) }); }
        catch { labelsFailed = true; }
      }
      current = undefined;
      if (!outlineFailed) {
        try { scan.add(page); } catch { outlineFailed = true; }
      }
      return current ?? pageText(page, stats);
    },
    finish() {
      const ps = labelsFailed ? [] : margins, found = labelsFrom(ps, p => p.sheet), labels = found.confident || !area ? found : labelsFrom(ps, p => p.print);
      let outline = [];
      if (!outlineFailed) {
        try { outline = scan.finish(); } catch { /* no headings */ }
      }
      return { labels, outline };
    }
  };
}

function headingScan(st, onText) {
  const body = st.bodySize, gap = st.lineGap || body * 1.6;
  // how many of the paper's characters are set in each size (to a tenth of a point): a size much of the text is in is the
  // text's (a paper whose notes outweigh it: the notes' size is the commonest, its text a size above), not its headings'
  const sizes = new Map();
  let chars = 0;
  const shareAt = (h) => { let c = 0; for (const [k, n] of sizes) if (Math.abs(k / 10 - h) <= h * 0.03) c += n; return chars ? c / chars : 1; };
  const candidates = [];
  function add(p) {
    for (const it of usable(p.items)) {
      const k = Math.round(it.h * 10);
      sizes.set(k, (sizes.get(k) || 0) + it.s.length);
      chars += it.s.length;
    }
    const lay = layout(p, st);
    // The indexer can consume this page immediately. Do not retain a
    // second copy of every line and its coordinates for a long paper.
    if (onText) onText(p.n, pageText(p, st, lay));
    for (const col of lay.cols) {
      const block = noteBlock(col, body);
      const blockTop = block ? block[0].top : Infinity;
      const lines = col.filter((L) => !L.head && !L.foot && L.base < blockTop);
      const colW = Math.max(1, Math.max(...lines.map((L) => L.x1)) - Math.min(...lines.map((L) => L.x0)));
      const left = Math.min(...lines.map((L) => L.x0));
      for (let i = 0; i < lines.length; i++) {
        const L = lines[i];
        const kind = headingKind(L.text);
        if (!kind) continue;
        const t = L.text;
        const ko = HANGUL.test(t);
        if (/다\.$|[,;]$/.test(t)) continue;
        if (L.h < body * 0.95) continue;
        const bigger = L.h >= body * 1.04;
        const bold = st.bodyFont && L.font && L.font !== st.bodyFont && Math.abs(L.h - body) < body * 0.1;
        // a long numbered line (one naming a decision, a law or a foreign act: 1. 대법원 2019. 3. 28. 선고 2016두43176 판결의
        // 사실관계 및 경과) counts only when the whole of it is set larger — not a heading run into the next column's text,
        // not a body line that starts '다. ' after a line break — in a size few of the paper's characters are in (not its
        // text's, a size above its notes'), and in a font's size: a scan reader's line (ocrPageItems: f 'ocr', one item a
        // line) is as tall as its letters make its box, so its height tells no heading from the text
        const len = (xs) => xs.reduce((n, it) => n + it.s.length, 0);
        const allBig = bigger && len(L.items.filter((it) => it.h >= body * 1.04)) >= 0.9 * len(L.items)
          && !L.items.some((it) => it.f === 'ocr');
        if (t.length > (ko ? (allBig ? 70 : 40) : 90)) continue;
        const prev = lines[i - 1];
        const spaced = !prev || (L.top - prev.bot) >= gap * 0.75;
        const short = (L.x1 - L.x0) < colW * 0.75;
        const centered = Math.abs((L.x0 + L.x1) / 2 - (left + colW / 2)) < body && (L.x0 - left) > body * 2;
        if (!(bigger || bold || (spaced && short && (L.x0 - left < body * 2.5 || centered)))) continue;
        if (kind === 'special' && !(bigger || bold || spaced)) continue;
        candidates.push({ title: t, kind, page: p.n, y: L.top, checkSize: ko && t.length > 40 ? L.h : null });
      }
    }
  }

  function finish() {
    // A long heading is credible only if the font is rare over the entire paper.
    const cands = candidates.filter(c => c.checkSize === null || shareAt(c.checkSize) < 0.12);
    return rankHeadings(cands);
  }
  return { add, finish };
}

function rankHeadings(cands) {
  if (cands.length < 2) return [];
  // levels: roman/chapter/special = 1; the other families by the order they first appear (in a book or a thesis, under
  // 제N장 and 제N절, Ⅰ. Ⅱ. are a lower family — when its chapters are its frame: two of them at least, the first before any
  // Ⅰ.; one law's chapter quoted in a paper's text, 제2장 선거관리위원회, is no frame of the paper)
  const chap = cands.filter((c) => c.kind === 'chapter'), roman = cands.findIndex((c) => c.kind === 'roman');
  const framed = chap.length >= 2 && (roman < 0 || cands.indexOf(chap[0]) < roman);
  const top = framed ? ['chapter', 'special'] : ['roman', 'chapter', 'special'];
  const order = [];
  for (const c of cands) if (!top.includes(c.kind) && !order.includes(c.kind)) order.push(c.kind);
  const fixed = { section: 2 };
  let out = cands.map((c) => {
    let level = 1;
    if (!top.includes(c.kind)) level = Math.min(3, (fixed[c.kind] || 0) || 2 + order.indexOf(c.kind));
    return { title: c.title, level, page: c.page, y: Math.round(c.y * 10) / 10 };
  });
  out = tidyOutline(out);
  // a long one (a book, a thesis) keeps its upper levels; it is never left with none for being long
  if (out.length > 120) out = out.filter((o) => o.level <= 2);
  if (out.length > 400) out = out.filter((o) => o.level <= 1);
  return out;
}

// ---------------------------------------------------------------- page text
// Keep lookup text and the PDF positions used to paint its hits in lockstep.
// A line-final hyphen in a DOI or URL is part of the source identifier.
const SEARCH_GAP = /[\u00ad\u200b\u2060]/g;
function joinLines(lines, dropped, inWord) {
  let out = '';
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].text;
    if (!out) { out = t; continue; }
    if (/[A-Za-z]-$/.test(out) && /^[A-Za-z0-9]/.test(t)) {
      const drop = /^[a-z]/.test(t) && !KEEP_HYPHEN.test(out) && !COPY_ID.test(out) && !/(?:https?:\/\/|www\.)(?:[^\s가-힣]*[^\s가-힣.,;] ){0,2}[^\s가-힣]*[/=&][^\s가-힣]*$/i.test(out);   // (the last: an address's third line)
      if (drop && dropped) dropped.add(i - 1);
      out = drop ? out.slice(0, -1) + t : out + t;
      continue;
    }
    out += (inWord?.(out, t) ? '' : ' ') + t;
  }
  return out;
}

// the lines of the text as they are read (lay.flow), and each column's notes with the lines above them
function reading(lay) {
  const notes = lay.cols.map((col) => {
    const block = noteBlock(col, lay.body), top = block ? block[0].top : Infinity;
    return { block, lines: col.filter((L) => !L.head && !L.foot && L.base < top) };
  });
  const text = new Set(notes.flatMap((n) => n.lines));
  return { texts: lay.flow.map((part) => part.filter((L) => text.has(L))), notes: notes.filter((n) => n.block) };
}

export function pageText(page, stats, prepared) {
  try {
    const lay = prepared || layout(page, stats);
    const body = lay.body;
    const parts = [], noteParts = [], { texts, notes } = reading(lay);
    for (const lines of texts) {
      const left = lines.length ? Math.min(...lines.map((L) => L.x0)) : 0;
      const right = lines.length ? Math.max(...lines.map((L) => L.x1)) : 0;
      // paragraphs: a new one starts after a short line or at an indented line
      let para = [];
      const flush = () => { if (para.length) { parts.push(joinLines(para)); para = []; } };
      for (let i = 0; i < lines.length; i++) {
        const L = lines[i], prev = lines[i - 1];
        if (prev && (prev.x1 < right - body * 2 || L.x0 > left + body * 0.8 || L.top - prev.bot > body * 1.2)) flush();
        para.push(L);
      }
      flush();
    }
    for (const { block, lines } of notes) {
      let cur = [];
      const starts = noteStarts(block, body, lines);
      for (const [i, L] of block.entries()) {
        if (cur.length && starts[i]) { noteParts.push(joinLines(cur)); cur = []; }
        cur.push(L);
      }
      if (cur.length) noteParts.push(joinLines(cur));
    }
    return (parts.join('\n') + (noteParts.length ? '\n\n' + noteParts.join('\n') : '')).replace(SEARCH_GAP, '');
  } catch (e) {
    return '';
  }
}

// The letters of pageText, item by item: [k, a, b] for page.items[k].s.slice(a, b), in pageText's order (whitespace aside,
// the same letters: no running head or foot, no raised note markers, a word broken at a line's end joined as pageText joins
// it). The reader paints 찾기's hits from it, so a hit counted in pageText is the hit shown, and only it.
export function pageTextParts(page, stats) {
  try {
    const lay = layout(page, stats);
    const body = lay.body;
    const out = [], notes = [], read = reading(lay);
    const push = (to, lines) => {
      let para = [];
      const flush = () => {
        const dropped = new Set();
        if (para.length > 1 && para.some(L => /[A-Za-z]-$/.test(L.text))) joinLines(para, dropped);
        para.forEach((L, i) => {
          const segs = L.items.filter((it) => it.s.trim()).map((it) => [it.k, 0, it.s.length]);
          // (joinLines: 'consti-' + 'tution' → 'constitution' — the hyphen at the end of this line dropped)
          if (dropped.has(i) && segs.length) {
            const last = segs[segs.length - 1], s = page.items[last[0]].s, j = s.trimEnd().length - 1;
            if (s[j] === '-') { segs.pop(); if (j > 0) segs.push([last[0], 0, j]); if (j + 1 < s.length) segs.push([last[0], j + 1, s.length]); }
          }
          // Ignore discretionary breaks without changing any UTF-16 offsets.
          for (const [k, a, b] of segs) {
            const s = page.items[k].s;
            let from = a, gap;
            SEARCH_GAP.lastIndex = a;
            while ((gap = SEARCH_GAP.exec(s)) && gap.index < b) {
              if (gap.index > from) to.push([k, from, gap.index]);
              from = gap.index + 1;
            }
            if (from < b) to.push([k, from, b]);
          }
        });
        para = [];
      };
      return { para, flush, add: (L) => para.push(L) };
    };
    for (const lines of read.texts) {
      const left = lines.length ? Math.min(...lines.map((L) => L.x0)) : 0;
      const right = lines.length ? Math.max(...lines.map((L) => L.x1)) : 0;
      let P = push(out, lines);
      for (let i = 0; i < lines.length; i++) {
        const L = lines[i], prev = lines[i - 1];
        if (prev && (prev.x1 < right - body * 2 || L.x0 > left + body * 0.8 || L.top - prev.bot > body * 1.2)) { P.flush(); P = push(out, lines); }
        P.add(L);
      }
      P.flush();
    }
    for (const { block, lines } of read.notes) {
      let N = push(notes, block), n = 0;
      const starts = noteStarts(block, body, lines);
      for (const [i, L] of block.entries()) {
        if (n && starts[i]) { N.flush(); N = push(notes, block); n = 0; }
        N.add(L); n++;
      }
      N.flush();
    }
    return out.concat(notes);
  } catch (e) {
    return null;
  }
}

function headFoot(all, H, body, lead, pageNo = null) {
  const byBase = all.slice().sort((a, b) => a.base - b.base);
  const head = new Set(), foot = new Set();
  for (let i = 0; i < Math.min(2, byBase.length); i++) {
    const L = byBase[i], next = byBase[i + 1];
    const gapNext = next ? next.top - L.bot : Infinity;
    const isHead = L.base < H * 0.14 && L.text.length < 90 && (isPageNo(L.text)
      || (L.h < body * 0.97 && gapNext > lead * 0.5)
      || (gapNext > lead * 1.6 && L.text.length < 50 && L.h <= body * 1.02));
    if (isHead) head.add(L); else break;
  }
  for (let i = byBase.length - 1; i >= Math.max(0, byBase.length - 2); i--) {
    const L = byBase[i], prev = byBase[i - 1];
    if (head.has(L)) break;
    if (L.base <= H * 0.86 || L.text.length >= 90) break;
    // (a number alone, right under small print set as it is: the last figures of a note, broken over the line's end — where the
    // page's own number is known, or stands under it. Else it is taken for the page's: a figure too many would be a false citation)
    const own = (pageNo != null || [...foot].some((x) => isPageNo(x.text))) && L.h < body * 0.92 && /^\d{1,4}$/.test(L.text) && Number(L.text) !== pageNo && byBase.slice(0, i).some((p) => p.base < L.base && L.base - p.base < L.h * 2 && Math.abs(L.h - p.h) < L.h * 0.03 && Math.abs(L.x0 - p.x0) < L.h * 2.6 && p.text.length > 9);
    if ((own || !isPageNo(L.text)) && (own || (prev && L.top - prev.bot <= lead * 0.9) ||
        L.h > body * 1.05 || referencedNote(L, byBase, body, head))) break;
    foot.add(L);
  }
  return { head, foot };
}

// ---------------------------------------------------------------- line ends
// Whether two lines meet inside a word ('절차적 정|당성을') or between two, told by the paper itself: how often the letters
// on either side of the break stand together, and how often apart, within its own text. (The break itself is in that text
// as a space: one is taken off. The weights were fitted on public decisions set in lines: 95–97 of 100 breaks right.)
const SYL_END = /[ㄱ-ㆎ가-힣\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]$/, SYL_START = /^[ㄱ-ㆎ가-힣\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
export const syllables = (l, r) => SYL_END.test(l) && SYL_START.test(r);
const breakKeys = (l, r) => [l + '|', l.slice(-1) + '|', '|' + r, '|' + r[0], l.slice(-1) + '|' + r[0]];
const BREAK_WEIGHTS = [0.7, 0.4, 0.9, 0.25, 0.8];
export function lineBreaks(text) {
  const t = '  ' + String(text).replace(/\d+/g, '0').replace(/\s+/g, ' '), seen = new Map();
  let together = 1, apart = 1;
  for (let i = 3; i < t.length; i++) {
    if (t[i] === ' ') continue;
    const space = t[i - 1] === ' ' ? 1 : 0, j = i - space;
    if (space) apart++; else together++;
    for (const k of breakKeys(t.slice(j - 2, j), t.slice(i, i + 2))) {
      let v = seen.get(k); if (!v) seen.set(k, v = [0, 0]);
      v[space]++;
    }
  }
  const q = together / (together + apart);
  return (left, right) => {
    const l = left.replace(/\d+/g, '0').slice(-2), r = right.replace(/\d+/g, '0').slice(0, 2);
    // (a number, a mark or a Latin letter on one side: apart unless the paper says otherwise)
    if (!SYL_END.test(l) && !SYL_START.test(r)) return false;
    return breakKeys(l, r).reduce((z, k, i) => {
      const [a, b] = seen.get(k) || [0, 1];
      return z + BREAK_WEIGHTS[i] * Math.log((a + q / 2) * (1 - q) / ((Math.max(0, b - 1) + (1 - q) / 2) * q));
    }, syllables(l, r) ? 0.8 : -1) > 0;
  };
}

// ---------------------------------------------------------------- clean copy
const ABBR = /(^|[^A-Za-z])(vol|no|nos|pp|p|art|arts|para|paras|sec|secs|ch|chap|cl|fig|n|nn|ed|eds|v|vs|cf|id|ibid|op|cit|at|supra|infra|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|st|mr|mrs|ms|dr|prof|u\.s|e\.g|i\.e)$/i;

// Dots, digits and hyphens inside a DOI or URL belong to the source identifier.
const COPY_ID = /(?:https?:\/\/|10\.\d{4,9}\/)\S*$/i;

export function cleanCopy(str) {
  if (typeof str !== 'string') return '';
  let s = str.replace(/\r\n?/g, '\n').replace(/[   ]/g, ' ').replace(/­/g, '').replace(/[​﻿]/g, '');
  // paragraphs: blank lines stay as one line break; single line breaks inside a paragraph are joined
  const paras = s.split(/\n\s*\n/);
  const out = paras.map((p) => {
    const lines = p.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
    let t = '';
    for (const l of lines) {
      if (!t) { t = l; continue; }
      // Join a wrapped Korean journal DOI only if its numeric tail is complete.
      if (/\b10\.\d{4,9}\/[^\s]*[.\/-]$|\b10\.\d{4,9}\/$/.test(t) &&
          !/^10\.\d{4,9}\//.test(l) && /^[A-Za-z0-9][\w.\/-]*$/.test(l) && /[.\/](?:19|20)\d{2}[.\/]\d{1,3}[.\/]\d{1,3}[.\/]\d{1,5}\.?$/.test(t + l)) {
        t += l; continue;
      }
      if (/[A-Za-z]-$/.test(t) && /^[A-Za-z0-9]/.test(l)) {
        // a word broken at the line end loses its hyphen; a compound ("self-executing", "Anglo-American") keeps it
        t = /^[a-z]/.test(l) && !KEEP_HYPHEN.test(t) && !COPY_ID.test(t) ? t.slice(0, -1) + l : t + l;
        continue;
      }
      t += ' ' + l;
    }
    // A closing parenthesis can end a case number, not a superscript.
    // Preserve balanced citations and identifiers even if selection starts mid-citation.
    let depth = 0, cursor = 0;
    t = t.replace(/([가-힣A-Za-z.,;!?"”’」』)\]])(\d{1,3})\)(?=[\s,.;:"”’」』)\]]|[가-힣]|$)/g, (m, a, d, off, all) => {
      const close = off + m.length - 1;
      for (; cursor < close; cursor++) {
        if (all[cursor] === '(') depth++;
        else if (all[cursor] === ')' && depth) depth--;
      }
      if (depth) return m;
      const left = all.slice(Math.max(0, off - 32), off + 1);
      if (/(?:제|[조항호]의|[0-9０-９]{2,4}\s*[가-힣]{1,4}(?:[0-9０-９]{1,7}[,，])?)$/.test(left) || ABBR.test(left.slice(0, -1)) && a === '.') return m;
      const token = all.slice(all.lastIndexOf(' ', off) + 1, off + 1);
      return COPY_ID.test(token) ? m : a;
    });
    // superscript markers without ")" right after sentence punctuation: "constitution.12 The" / "없다.3 이러한"
    t = t.replace(/(^|[\s(“"'‘])([^\s(“"'‘]*?)([가-힣]|[A-Za-z]{3,})([.,;])(\d{1,3})(?=\s+[A-Z가-힣“"‘(]|\s*$)/g,
      (m, pre, word, last, punct, d) => {
        const w = word + last;
        if (COPY_ID.test(w) || (/^[A-Za-z]/.test(last) && ABBR.test(w))) return m;
        return pre + word + last + punct;
      });
    t = t.replace(/\s+([.,;:!?)\]」』”’])/g, '$1').replace(/([(\[「『“‘])\s+/g, '$1');
    return t.replace(/ {2,}/g, ' ').trim();
  });
  return out.filter(Boolean).join('\n');
}

/* ---------- the notes of a scan ----------
   lines: as ocr.js gives them, [x0, y0, x1, y1, words, raised?] in parts of the page; raised: the small raised pieces found in the
   line's picture, [x0, y0, x1, y1, what was read there]. The numbers at the foot are read well, the raised ones hardly ever: so
   one left unread is told by the two beside it, and only where it can be no other. */
const SCAN_NO = /^[「『(“"'‘]?\s*(\d{1,3}) ?[).\]] ?(?=\S)/;
export function scanFootnotes(lines, inWord) {
  let at = 0;   // (ks: a line's words, numbered through the page)
  const none = { notes: [], refs: [], rest: null }, all = (lines || []).map((l) => ({ ks: l[4].map(() => at++), x0: l[0], y0: l[1], x1: l[2], y1: l[3], t: l[4].map((w) => w[2]).join(' ').trim(), words: l[4], bad: l[4].some((w) => w.length > 3), up: (l[5] || []).find((m) => m[0] < l[0] + 0.03 && /^\d+\)?$/.test(m[4]))?.[4].replace(')', '') })).filter((l) => l.t);
  if (all.length < 6) return none;
  const mid = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1];
  // (two columns: the engine reads across them often enough, and its lines are then no lines)
  const halves = (a) => a.filter((l) => l.x1 - l.x0 > 0.2 && (l.x1 < 0.56 || l.x0 > 0.44)).length, gap = (l) => l.words.some((w, i) => i && w[0] - l.words[i - 1][1] > 0.018 && w[0] > 0.42 && l.words[i - 1][1] < 0.58);
  if (halves(all) > all.length * 0.35 || all.filter(gap).length > Math.max(3, all.length * 0.2)) return none;
  const wide = all.filter((l) => l.x1 - l.x0 > 0.45); if (wide.length < 4) return none;
  const left = mid(wide.map((l) => l.x0)), right = mid(wide.map((l) => l.x1)), rows = all.filter((l) => l.x1 > left && l.x0 < right).sort((a, b) => a.y1 - b.y1);
  while (rows.length && /^[\s\-–—~_.·|]*\d{0,4}[\s\-–—~_.·|]*$/.test(rows.at(-1).t)) rows.pop();   // the page's number
  // the notes: the lines at the foot below the widest space, in smaller print, the first numbered one near their head
  const starts = rows.map((l, i) => ({ i, no: Number(SCAN_NO.exec(l.t)?.[1] || l.up || 0) })).filter((s) => s.no && rows[s.i].x0 < left + 0.06);
  let run = [];
  for (let k = starts.length - 1; k >= 0; k--) {   // the last run of numbers, one after another (one of them unread at most)
    const s = starts[k], n = run[0]; if (n && !(n.no - s.no === 1 || n.no - s.no === 2)) { if (s.no >= n.no || run.length > 1) break; run = []; break; } run.unshift(s);
  }
  if (!run.length) return none;
  const from = run[0].i, foot = rows.slice(from), body = rows.slice(0, from);
  if (body.length < 3 || foot.length > rows.length * 0.8) return none;
  const h = (a) => mid(a.map((l) => l.y1 - l.y0)), pitch = (a) => { const d = a.slice(1).map((l, i) => l.y1 - a[i].y1).filter((v) => v > 0.004); return d.length ? mid(d) : 0; };
  const text = body.filter((l) => l.t.length > 12), step = pitch(body), own = foot.length > 2 ? pitch(foot) : 0, over = rows[from].y1 - rows[from - 1].y1;
  if (!text.length || !(over > 1.4 * step || (own && own < 0.92 * step)) || (own ? own > step : h(foot) > 0.97 * h(text))) return none;
  // (what stands over the first number in the same print, after a space of its own, is the rest of a note of the page before)
  let top = from; while (own && top > 0 && rows[top].y1 - rows[top - 1].y1 < 1.15 * own) top--;
  const rest = top < from && top > 0 && rows[top].y1 - rows[top - 1].y1 > 1.4 * step && rows.slice(top, from - 1).every((l) => l.x1 > right - 0.04) && !rows.slice(top, from).some((l) => l.bad) ? { text: scanText(rows.slice(top, from), inWord), ks: rows.slice(top, from).flatMap((l) => l.ks), next: run[0].no } : null;
  // each note's lines; a short line is its last: what stands after one is the next note, its number unread (only when that is what is missing)
  const notes = [];
  run.forEach((s, k) => {
    const mine = rows.slice(s.i, run[k + 1]?.i ?? rows.length), lost = (run[k + 1]?.no ?? s.no + 1) - s.no - 1, cuts = mine.map((l, i) => i).filter((i) => i && mine[i - 1].x1 < right - 0.04);
    const put = (no, ls) => notes.push(ls.some((l) => l.bad) ? { no } : { no, ks: ls.flatMap((l) => l.ks), y0: ls[0].y0, y1: ls.at(-1).y1, x0: Math.min(...ls.map((l) => l.x0)), x1: Math.max(...ls.map((l) => l.x1)),
      text: scanText([{ t: ls[0].t.replace(SCAN_NO.test(ls[0].t) ? SCAN_NO : ls[0].up ? /^\S{1,3} / : '', '').trim() }, ...ls.slice(1)], inWord), ...(ls.at(-1) === rows.at(-1) && ls.at(-1).x1 > right - 0.02 ? { on: true } : {}) });
    if (!cuts.length && !lost) put(s.no, mine);
    else if (cuts.length === 1 && lost === 1) { put(s.no, mine.slice(0, cuts[0])); mine[cuts[0]] = { ...mine[cuts[0]], t: mine[cuts[0]].t.replace(/^[^가-힣A-Za-z「『]{1,5}/, '') }; put(s.no + 1, mine.slice(cuts[0])); }
    else for (let n = s.no; n <= s.no + lost; n++) notes.push({ no: n });   // (known to be there, not where it ends; a line misread: not what it says)
  });
  // the raised ones over them, in the order they are read
  const marks = lines.flatMap((l) => l[5] || []).filter((m) => m[3] < rows[from].y0 + 0.004).map((m) => { const at = body.reduce((b, l) => (Math.abs((l.y0 + l.y1) / 2 - (m[1] + m[3]) / 2) < Math.abs((b.y0 + b.y1) / 2 - (m[1] + m[3]) / 2) ? l : b)); return { m, at: body.indexOf(at), read: m[4].replace(/\D/g, '') }; }).sort((a, b) => a.at - b.at || a.m[0] - b.m[0]);
  return { rest, notes: notes.filter((n) => n.text), refs: inOrder(marks, notes.map((n) => n.no)).map(([k, no]) => { const [x0, y0, x1, y1] = marks[k].m; return { no, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }) };
}
const scanText = (ls, inWord) => ls.reduce((t, l) => (!t ? l.t : t + (inWord?.(t, l.t) ? '' : ' ') + l.t), '');
// which mark is which number: the one read as it, and the only one between two of those (or the page's ends) where one number
// is missing between them → [[mark, number]]. (Of two left unread side by side neither: a speck taken for the one and the other
// not found, and both would open another's note)
function inOrder(marks, nos) {
  const out = [], sure = [[-1, -1]], all = nos.map(String);
  marks.forEach((m, k) => { const i = all.indexOf(m.read); if (i > sure.at(-1)[1] && marks.filter((o) => o.read === m.read).length === 1) { sure.push([k, i]); out.push([k, nos[i]]); } });
  if (!out.length) return out;
  sure.push([marks.length, nos.length]);
  sure.slice(1).forEach(([k, i], j) => {
    if (k - sure[j][0] !== 2 || i - sure[j][1] !== 2) return;
    const r = marks[k - 1].read; if (!(r.length === all[i - 1].length && all.includes(r))) out.push([k - 1, nos[i - 1]]);
  });
  return out.sort((x, y) => x[0] - y[0]);
}
