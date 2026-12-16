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
//   docStats(pages)              -> { bodySize, bodyFont, lineGap, marginTop, marginBottom }   (samples ≤14 pages)
//   textColumn(pages, stats?)    -> { W, H, odd: { l, r }, even: { l, r }, body, t?, b? } | null   the text column's edges (pages of size W×H),
//                                   the body text's size and the text's top and bottom (t, b)
//   textBounds(page, stats?)     -> { t, b } | null   one page's text, top to bottom (running head and foot left out)
//   footnotes(page, stats, ctx?) -> { notes: [{ no, text, y0, y1 } | { no: null, cont: true, text, y0, y1 }],
//                                     refs:  [{ no, x, y /* top of the marker box */, w, h }] }
//                                   ctx = { prevLastNo } (the previous page's last note number) helps accept a note
//                                   continued from the previous page; without it, only an indented continuation counts.
//   pageLabels(pages)            -> { offset, confident, scheme }   printed page = page.n + 1 + offset
//   outline(pages, stats?)       -> [{ title, level: 1..3, page, y }]
//   pageText(page, stats?)       -> body paragraphs (markers removed, running head/foot dropped), then "\n\n" and the notes
//   pageTextParts(page, stats?)  -> [[k, a, b]]: pageText's letters as page.items[k].s.slice(a, b), in its order
//   cleanCopy(str)               -> text selected in the text layer, ready to paste
//   flow(pages, stats?)          -> the paper as text in reading order for the reader's 읽기 화면 (see there)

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
function findGutter(items, W, body) {
  const bodyItems = items.filter((it) => it.h > body * 0.8 && it.h < body * 1.25);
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
    const a = Math.max(0, Math.floor(it.x / step)), b = Math.min(n - 1, Math.ceil((it.x + it.w) / step));
    for (let i = a; i <= b; i++) cover[i]++;
  }
  const max = Math.max(...cover);
  const lo = Math.floor(W * 0.3 / step), hi = Math.ceil(W * 0.7 / step);
  let best = null, run = 0, start = 0;
  for (let i = lo; i <= hi; i++) {
    if (cover[i] <= max * 0.02) { if (!run) start = i; run++; } else { if (run && (!best || run > best.run)) best = { run, start }; run = 0; }
  }
  if (run && (!best || run > best.run)) best = { run, start };
  if (!best || best.run * step < body * 1.2) return null;
  const mid = (best.start + best.run / 2) * step;
  // both sides must be substantial columns
  const left = bodyItems.filter((it) => it.x + it.w <= mid).length, right = bodyItems.filter((it) => it.x >= mid).length;
  if (left < bodyItems.length * 0.25 || right < bodyItems.length * 0.25) return null;
  return mid;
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
        && it.x >= L.x0 - 1.5 * L.h && it.x <= L.x1 + 1.5 * L.h;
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

// Group raised items that touch into tokens ("12" + ")" -> "12)").
function supTokens(L) {
  const toks = [];
  for (const s of L.sups) {
    const last = toks[toks.length - 1];
    if (last && s.x - (last.x + last.w) < 0.6 * s.h && Math.abs(s.y - last.y) < 0.5 * s.h) {
      last.s += s.s; last.w = s.x + s.w - last.x; last.h = Math.max(last.h, s.h);
    } else toks.push({ s: s.s, x: s.x, y: s.y, w: s.w, h: s.h });
  }
  return toks;
}

// The page as columns of lines, with the running head/foot and the footnote block marked.
function layout(page, stats) {
  const items = usable(page.items);
  const W = page.W || 600, H = page.H || 800;
  const body = (stats && stats.bodySize) || dominantSize(items) || 10;
  const gutter = findGutter(items, W, body);
  const groups = gutter ? [items.filter((it) => it.x + it.w / 2 < gutter), items.filter((it) => it.x + it.w / 2 >= gutter)] : [items];
  const cols = groups.map((g) => buildLines(g));
  const all = [].concat(...cols);
  // running head and foot: the first/last lines of the page, near the edge and set off from the text
  const { head, foot } = headFoot(all, H, body, (stats && stats.lineGap) || body * 1.6);
  for (const L of all) { L.head = head.has(L); L.foot = foot.has(L); }
  return { cols, all, body, gutter, W, H };
}

function isPageNo(t) { return /^[-–—\s]*\d{1,4}[-–—\s]*$/.test(t) || /^(p\.?|page)\s*\d{1,4}$/i.test(t.trim()); }

// ---------------------------------------------------------------- docStats
// Keep sampling identical whether the caller already holds the pages or streams them.
export function statsIndices(n) {
  return Array.from({ length: Math.min(14, n) }, (_, i) => n <= 14 ? i : Math.floor((i + 0.5) * n / 14));
}
export function docStats(pages) {
  const ps = (pages || []).filter((p) => p && p.items);
  const pick = statsIndices(ps.length).map(i => ps[i]);
  const items = [].concat(...pick.map((p) => usable(p.items)));
  const bodySize = dominantSize(items) || 10;
  const fontCount = new Map();
  for (const it of items) if (Math.abs(it.h - bodySize) < bodySize * 0.08) fontCount.set(it.f, (fontCount.get(it.f) || 0) + it.s.length);
  let bodyFont = '', fc = -1;
  for (const [f, c] of fontCount) if (c > fc) { fc = c; bodyFont = f; }
  const gaps = [], tops = [], bots = [];
  for (const p of pick) {
    const lay = layout(p, { bodySize });
    for (const col of lay.cols) {
      const bl = col.filter((L) => !L.head && !L.foot && Math.abs(L.h - bodySize) < bodySize * 0.15);
      for (let i = 1; i < bl.length; i++) { const g = bl[i].base - bl[i - 1].base; if (g > bodySize * 0.9 && g < bodySize * 3) gaps.push(g); }
      if (bl.length) { tops.push(bl[0].top); bots.push(bl[bl.length - 1].base); }
    }
  }
  return { bodySize, bodyFont, lineGap: median(gaps) || bodySize * 1.6, marginTop: median(tops), marginBottom: median(bots) };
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
  const date = year[1] ? /^(?:0?[1-9]|[12]\d|3[01])\.\s*/ : /^(?:0?[1-9]|1[0-2])\.\s*(?:0?[1-9]|[12]\d|3[01])\.\s*/;
  const found = date.exec(rest);
  return !!found && /^(?:(?:선고|자)\s*)?(?:\d{2}|\d{4})\s*(?:헌[가나다라마바사아자]|두|누|구합|구단|다|나|도|노|마|무|카합|가합|가단|수|수흐|재수|추|후|재두|재다|재도)\s*\d+/.test(rest.slice(found[0].length));
}
function noteStarts(block, body, lines) {
  let x = null;
  const markers = block.map(L => noteStart(L, body));
  return block.map((L, i) => {
    if (SYMBOL_START.test(L.text)) {
      if (x != null && L.x0 > x + 2 && /^(?:§§?|¶¶?)\s*\d/.test(L.text)) return null;
      x = null;
      return { symbol: true, no: null };
    }
    const start = markers[i];
    if (x != null && start?.kind === 'plain' && start.x > x + body * 0.6 &&
        courtDateBreak(block[i-1].text, L.text) &&
        (!referencedNote(L, lines, body) || markers.some(m => m?.no === start.no && Math.abs(m.x-x) <= body * 0.6))) return null;
    // An indented judgment paragraph can itself begin with [13] or (13).
    if (x != null && start && start.x > x + body * 0.6 &&
        (start.kind === 'bracket' || start.kind === 'paired') && !referencedNote(L, lines, body)) return null;
    if (start) x = start.x;
    return start;
  });
}

// The block of small-type lines at the bottom of a column, above the running foot.
function noteBlock(col, body) {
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
  return block;
}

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
      // the longest run of consecutive numbers, in order
      let best = null;
      for (let i = 0; i < starts.length; i++) {
        if (!starts[i] || starts[i].symbol) continue;
        const run = [i]; let want = starts[i].no + 1;
        for (let j = i + 1; j < starts.length; j++) if (starts[j] && !starts[j].symbol && starts[j].no === want) { run.push(j); want++; }
        if (!best || run.length > best.length) best = run;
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
          colNotes.push({ no: null, cont: true, text: joinLines(lead), y0: lead[0].top, y1: lead[lead.length - 1].bot });
        }
      }
      for (let k = 0; k < best.length; k++) {
        const a = best[k], b = k + 1 < best.length ? best[k + 1] : block.length;
        const ls = [];
        for (let j = a; j < b; j++) { if (starts[j] && starts[j].symbol) break; ls.push(block[j]); }
        let text = joinLines(ls);
        if (starts[a].prefix) text = text.slice(starts[a].prefix);
        colNotes.push({ no: starts[a].no, text: text.trim(), x0: ls[0].x0, x1: ls[0].x1, y0: ls[0].top, y1: ls[ls.length - 1].bot });
      }
      // markers in the body of this column
      const nos = new Set(colNotes.filter((n) => n.no != null).map((n) => n.no));
      const blockTop = block[0].top;
      const colRefs = [];
      for (const L of col) {
        if (L.head || L.foot || L.base >= blockTop) continue;
        if (L.h < body * 0.9) continue;
        for (const t of supTokens(L)) {
          const no = raisedNumber(t.s);
          if (!nos.has(no)) continue;
          colRefs.push({ no, x: t.x, y: t.y - t.h * 0.9, w: t.w, h: t.h * 1.15 });
        }
      }
      // conservative: a column's notes count only if at least one of them is pointed to from its text
      if (!colRefs.length) continue;
      // each number pointed to at most once on the page
      const seen = new Set(), uniq = [];
      for (const r of colRefs) { if (seen.has(r.no)) { uniq.length = 0; break; } seen.add(r.no); uniq.push(r); }
      if (!uniq.length) continue;
      notes.push(...colNotes); refs.push(...uniq);
    }
    return { notes, refs };
  } catch (e) {
    return empty;
  }
}

// ---------------------------------------------------------------- printed page numbers
function marginNumbers(page) {
  const items = usable(page.items);
  if (!items.length) return [];
  const lines = buildLines(items);
  const H = page.H || 800;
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
  const top = lines.filter((L) => L.base < H * 0.14).slice(0, 2);
  const bot = lines.filter((L) => L.base > H * 0.86).slice(-2);
  for (const L of top) take(L, 'header');
  for (const L of bot) take(L, 'footer');
  return out;
}

export function pageLabels(pages) {
  return labelsFrom((pages || []).filter(p => p && p.items), marginNumbers);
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
  if (/^(국문\s*초록|초\s*록|요\s*약|Abstract|ABSTRACT|참고\s*문헌|References|REFERENCES|Bibliography|BIBLIOGRAPHY)$/.test(t.replace(/[<>【】\[\]〈〉《》]/g, '').trim())) return 'special';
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
const REFS = /^(?:참\s*고\s*문\s*헌|References|REFERENCES|Bibliography|BIBLIOGRAPHY)$/;
const APPENDIX = /^[\s<〈《【\[(]*(?:부\s*록|별\s*첨|별\s*표|Appendix|APPENDIX)(?:\s*\d{1,2})?(?:$|[\s>〉》】\])][^,]{0,40}$|[.:：][^,]{0,40}$)/;
const isRefs = (t) => REFS.test(String(t || '').replace(/[<>【】\[\]〈〉《》]/g, '').trim());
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
// opts.pages: the paper's page texts (index.pages), for the 목차 box and the chapters' lines; opts.ocr: it is a scan read by OCR
export function tidyOutline(list, opts = {}) {
  try { list = mendRomans(mendTitles((list || []).filter((x) => x && x.title)), opts.pages, !!opts.ocr); } catch (e) { /* as it was */ }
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
  const stats = docStats(sample), margins = [];
  let current, labelsFailed = false, outlineFailed = false;
  const scan = headingScan(stats, (_, text) => { current = text; });
  return {
    add(page) {
      if (!labelsFailed) {
        try { margins.push({ n: page.n, positions: marginNumbers(page) }); }
        catch { labelsFailed = true; }
      }
      current = undefined;
      if (!outlineFailed) {
        try { scan.add(page); } catch { outlineFailed = true; }
      }
      return current ?? pageText(page, stats);
    },
    finish() {
      const labels = labelsFrom(labelsFailed ? [] : margins, p => p.positions);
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
function joinLines(lines, dropped) {
  let out = '';
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].text;
    if (!out) { out = t; continue; }
    if (/[A-Za-z]-$/.test(out) && /^[A-Za-z0-9]/.test(t)) {
      const drop = /^[a-z]/.test(t) && !KEEP_HYPHEN.test(out) && !COPY_ID.test(out);
      if (drop && dropped) dropped.add(i - 1);
      out = drop ? out.slice(0, -1) + t : out + t;
      continue;
    }
    out += ' ' + t;
  }
  return out;
}

export function pageText(page, stats, prepared) {
  try {
    const lay = prepared || layout(page, stats);
    const body = lay.body;
    const parts = [], noteParts = [];
    for (const col of lay.cols) {
      const block = noteBlock(col, body);
      const blockTop = block ? block[0].top : Infinity;
      const lines = col.filter((L) => !L.head && !L.foot && L.base < blockTop);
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
      if (block) {
        let cur = [];
        const starts = noteStarts(block, body, lines);
        for (const [i, L] of block.entries()) {
          if (cur.length && starts[i]) { noteParts.push(joinLines(cur)); cur = []; }
          cur.push(L);
        }
        if (cur.length) noteParts.push(joinLines(cur));
      }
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
    const out = [], notes = [];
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
    for (const col of lay.cols) {
      const block = noteBlock(col, body);
      const blockTop = block ? block[0].top : Infinity;
      const lines = col.filter((L) => !L.head && !L.foot && L.base < blockTop);
      const left = lines.length ? Math.min(...lines.map((L) => L.x0)) : 0;
      const right = lines.length ? Math.max(...lines.map((L) => L.x1)) : 0;
      let P = push(out, lines);
      for (let i = 0; i < lines.length; i++) {
        const L = lines[i], prev = lines[i - 1];
        if (prev && (prev.x1 < right - body * 2 || L.x0 > left + body * 0.8 || L.top - prev.bot > body * 1.2)) { P.flush(); P = push(out, lines); }
        P.add(L);
      }
      P.flush();
      if (block) {
        let N = push(notes, block), n = 0;
        const starts = noteStarts(block, body, lines);
        for (const [i, L] of block.entries()) {
          if (n && starts[i]) { N.flush(); N = push(notes, block); n = 0; }
          N.add(L); n++;
        }
        N.flush();
      }
    }
    return out.concat(notes);
  } catch (e) {
    return null;
  }
}

// ---------------------------------------------------------------- reading view (읽기 화면)
// The paper set again as text for a screen: each page's lines in reading order — two columns found even under a title, an
// abstract or notes set across the page — as headings, paragraphs and the page's own notes, with every letter of the page's
// text in exactly one place (a running head or foot, a stamp up the margin: beside the page's marker). Conservative about
// order, honest about doubt: what it cannot be sure of is counted, and the reader says so when it is much.
//   flow(pages, stats?) -> { pages: [{ n, blocks, aside, chars, placed, unsure, why }], conf: { score, low, cols, why }, chars, placed }
//     block = { t: 'h1'|'h2'|'h3'|'p'|'small'|'row'|'note', no?, cont?, open?, y, lines: [[run…]] }
//     run   = [k, a, b, sep, flag]: page.items[k].s.slice(a, b), after sep ('' or ' '); flag 's' a raised marker,
//             'h' the last letter is a hyphen that only broke the word at a line's end (shown without it)
//     aside = [{ kind: 'head'|'foot'|'side', runs }]   (an item with rot: true is set across or up the page)
// Line breaks inside Korean words (HWP breaks a line between any two letters): what never starts a word is joined — a lone
// particle (을, 를, 의, 도 …), an ending (으며, 므로, 다는, 다고, 켰 …), what never stands alone (으로, 적인, 뿐), a noun made a
// verb (구별|하여, 필요|한, 완결|된); then the paper's own words decide — the two halves seen as one word elsewhere in it and
// not as two, the break is closed; a half that is no word of the paper's and looks like none (창조|주와, 위험배|분을) is joined;
// a word's own ending (한다, 결정은) keeps the space; with no evidence, a space (checked on a paper set with letters broken
// anywhere, t2colb, and by hand on four KCI papers: p8, p9, p10, p12).
const LONE_PARTICLE = /^[은는을를의에와과로께며도서고지써들적]$/;
const BOUND = /^(?:으로|에서|에게|까지|부터|보다|처럼|만큼|로서|로써|이라는|이라고|에는|에도|와의|과의|이다|이며|이고|적인|적으로|적이|들이|들은|들을|들의|들에|뿐)/;
// (endings and particles that never start a word, whatever the paper's own words say)
const ENDING = /^(?:으며|으나|으면|으므로|으니|으려|으로써|으로서|으로부터|으로의|으로는|으로도|므로|다는|다고|다면|다거나|다든지|더라도|는데|는지|는바|는가|라는|라고|라도|려는|려고|려면|면서|였다|였으|였던|였고|였는|었다|었으|었던|었고|었는|았다|았으|았던|았고|겠다|겠으|켰|졌다|졌으|졌던|졌고|졌는|졌음|에서의|에서는|에서도|에게는|에게도|에만|에의|로부터|로는|로도|로의|와는|과는|이나|이란|이라|이든|이었|이므로|이지만|인데|인바|인지|인가|입니다|까지|마저|조차|만을|만이|만으로|만의|뿐이|뿐만|지만|서는|서도|서의|야말로|이야말로)/;
// (a noun made a verb: the forms of 하다, 되다, 시키다 that follow one — 하나, 하자, 한국, 할인, 함께, 해석 are words)
const VERB = /^(?:하(?:여|였|고|는|다|지|게|면|며|기|도록|려|거나|더라도|던|듯|든|니|되|므로|겠|시)|했|한(?:다[가-힣]*)?$|할(?:지[가-힣]*|수록)?$|함(?:$|으로|에|을|이|은|과|도)|해(?:$|야|서|왔|졌|진다|볼)|되|된(?:$|다)|될(?:$|지)|됨(?:$|으로|에|을|이|은|과)|됐|시키|시켰|시킨|시킬|시킴)/;
// (one letter that is a word by itself: nothing is joined to it for being one letter)
const ONE = /^[제각본동전총현타당몇새첫옛맨양단약수및또더덜꼭잘못안왜곧즉그이저한두세네것바때등중내외간후위뒤앞옆밖속끝큰좀법점]$/;
const ONE_NOUN = /^[그이저수것바때등중내외간후전위뒤앞옆밖속끝법점]$/;   // (… and takes a particle: 그가, 수는, 점을)
const PART1 = /^[은는이가을를의에도로와과만서고며]$/;
const DE_NOUN = /^\s*(?:필요|있어|그치|기여|도움|목적|중요|유용|의의|한계|불과|사용|이용|쓰|걸리|드는|소요|초점|어려움|문제|적합|충분|주력|힘|노력|집중|이바지|장애|지장)/;   // (하는 데 필요한: the place, not the ending -는데)
// (a verb's or a particle's last letter: what ends so is a word whole, not the front half of one)
const NOT_STEM = /[한된인은는던진른운난킨온본긴할될을를일질릴날볼울길킬줄다에며이가의도로와과고서게지면]$/;
const PARTICLE_END = /들?(?:은|는|이|가|을|를|의|에|와|과|도|로|만|으로|에서|에게|이다|이며|이고|에는|에도)$/;
const ADNOMINAL = /[한된인은는던진른운난킨온본긴할될을를일질릴날볼울길킬줄]$/;   // (…한|이 사건: the letter a verb ends in before a noun)
const NOT_NOUN2 = /^(?:라고|그가|이가|내가|그의|그도|그로|이로|이도|별로|서로|바로|따로|주로|대로|때로|새로|하고|않고|있고|없고|되고|이고|또는|혹은)$/;
const hasFinal = (ch) => { const c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 && c % 28 !== 0; };
const finalOf = (ch) => { const c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 ? c % 28 : 0; };
const WORD_END = /[다은는을를에며]$/;   // (the letters a Korean word ends in, and almost never a noun: not 의 — 합의, 동의 —, 이, 가, 도, 과, 지 …)
const nonWs = (s) => s.replace(/\s/g, '').length;

// a gutter between two columns, robust to a title, an abstract or notes set across the page: the line x (near the middle)
// the fewest bands of body text cross, valid when on enough bands text stands on both sides of it with a gutter's gap
function flowGutter(items, W, body) {
  const bi = items.filter((it) => it.h > body * 0.75 && it.h < body * 1.3);
  if (bi.length < 12) return null;
  const band = body * 0.9, bands = new Map();
  for (const it of bi) { const b = Math.round(it.y / band); (bands.get(b) || bands.set(b, []).get(b)).push(it); }
  if (bands.size < 8) return null;
  const lo = Math.round(W * 0.3), hi = Math.round(W * 0.7);
  let best = null;
  for (let x = lo; x <= hi; x += 1) {
    let cross = 0;
    for (const its of bands.values()) if (its.some((it) => it.x < x - 0.5 && it.x + it.w > x + 0.5)) cross++;
    if (!best || cross < best.cross) best = { x, cross, x0: x, x1: x };
    else if (cross === best.cross && x === best.x1 + 1) { best.x1 = x; best.x = (best.x0 + best.x1) / 2; }
  }
  const x = best.x;
  let split = 0; const gaps = [];
  let lc = 0, rc = 0;
  for (const its of bands.values()) {
    if (its.some((it) => it.x < x - 0.5 && it.x + it.w > x + 0.5)) continue;
    const L = its.filter((it) => it.x + it.w <= x + 0.5), R = its.filter((it) => it.x >= x - 0.5);
    for (const it of L) lc += it.s.length; for (const it of R) rc += it.s.length;
    if (L.length && R.length) { split++; gaps.push(Math.min(...R.map((it) => it.x)) - Math.max(...L.map((it) => it.x + it.w))); }
  }
  if (split < 6 || split < (split + best.cross) * 0.35) return null;
  if (median(gaps) < body * 1.0 || lc < (lc + rc) * 0.2 || rc < (lc + rc) * 0.2) return null;
  return { x, cross: best.cross, split };
}

// the text's size: the commonest — or, in a paper whose notes outweigh its text, the larger size nearly as common (notes are
// set smaller than the text, never larger); and the font most of it is set in
function flowBody(ps, st) {
  const acc = new Map(), fonts = new Map();
  const pick = ps.length <= 40 ? ps : Array.from({ length: 40 }, (_, i) => ps[Math.floor((i + 0.5) * ps.length / 40)]);
  for (const p of pick) for (const it of usable(p.items)) { const k = Math.round(it.h * 4) / 4; acc.set(k, (acc.get(k) || 0) + nonWs(it.s)); }
  let s1 = 0, w1 = -1;
  for (const [k, w] of acc) if (w > w1) { w1 = w; s1 = k; }
  let body = s1;
  for (const [k, w] of acc) if (k > body && k <= s1 * 1.5 && w >= w1 * 0.5 && k >= s1 * 1.08) body = k;
  if (body !== s1) {
    for (const p of pick) for (const it of usable(p.items)) if (Math.abs(it.h - body) < body * 0.08) fonts.set(it.f, (fonts.get(it.f) || 0) + it.s.length);
    let f = '', c = -1; for (const [k, n] of fonts) if (n > c) { c = n; f = k; }
    st.bodyFont = f;
  }
  return body || st.bodySize || 10;
}

function headFoot(all, H, body, lead) {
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
    if (!isPageNo(L.text) && ((prev && L.top - prev.bot <= lead * 0.9) ||
        L.h > body * 1.05 || referencedNote(L, byBase, body, head))) break;
    foot.add(L);
  }
  return { head, foot };
}

// a line's runs, left to right: its items and its raised markers, a space where the page leaves one
function lineRuns(L, page) {
  const parts = L.items.map((it) => [it, '']).concat(L.sups.map((it) => [it, 's'])).sort((a, b) => a[0].x - b[0].x);
  const runs = [];
  let prev = null, prevS = '';
  for (const [it, flag] of parts) {
    const s = page.items[it.k].s, a = s.length - s.trimStart().length, b = s.trimEnd().length;
    if (b <= a) continue;
    let sep = '';
    if (prev) {
      const gap = it.x - (prev.x + prev.w);
      if (gap > 0.18 * Math.min(prev.h, it.h) || /\s$/.test(prevS) || /^\s/.test(s)) sep = ' ';
      if (flag === 's' && gap < 0.35 * it.h) sep = '';
    }
    runs.push([it.k, a, b, sep, flag]);
    prev = it; prevS = s;
  }
  return runs;
}

// the notes at the foot of a stream of lines: its last lines set small, from the first that starts a note (a number, a
// symbol) — lines before that one, in the same small block, carry on a note from before. null: none.
function noteTail(lines, body) {
  let i = lines.length;
  while (i > 0) {
    const L = lines[i - 1];
    if (!(L.h <= body * 0.92 && L.h >= body * 0.45)) break;
    if (i < lines.length) {
      const below = lines[i], gap = below.top - L.bot, step = below.base - L.base;
      if (gap > Math.max(below.h, L.h) * 2.2 || step > Math.max(below.h, L.h) * 3.2) break;
    }
    i--;
  }
  if (i >= lines.length) return null;
  const block = lines.slice(i);
  // (a note's number on a line of its own, '10)', the note's words on the next: a start too)
  const starts = noteStarts(block, body, lines).map((start, j) => start ||
    (/^\d{1,4}\)$/.test(block[j].text.trim()) ? { no: parseInt(block[j].text, 10), kind: 'alone' } : null));
  const first = starts.findIndex(Boolean);
  if (first < 0) return null;
  return { at: i, block, starts, first };
}

const isHead = (L, ctx) => {
  const t = L.text.trim(), body = ctx.body;
  if (!t) return null;
  if (L.h >= body * 1.15 && nonWs(t) >= 1 && t.length <= 160) return L.h >= body * 1.45 ? 'h1' : 'h2';
  const kind = headingKind(t);
  if (!kind || /다\.$|[,;]$/.test(t) || t.length > 70) return null;
  const bold = ctx.font && L.font && L.font !== ctx.font && Math.abs(L.h - body) < body * 0.15;
  const short = L.x1 < ctx.right - body * 2;
  const spaced = !ctx.prev || L.top - ctx.prev.bot >= ctx.lead * 0.55 || ctx.prev.sbEnd;
  if (!(bold || (short && spaced))) return null;
  // (a list of the same kind close under it — a printed 목차 box, Ⅰ. Ⅱ. Ⅲ. one under another — is no heading)
  if (!bold && ctx.next && !ctx.next.sb && headingKind(ctx.next.text) === kind && ctx.next.top - L.bot < ctx.lead * 0.5) return null;
  return kind === 'roman' || kind === 'chapter' || kind === 'special' ? 'h2' : 'h3';
};

function flowPage(page, st) {
  const W = page.W || 600, H = page.H || 800;
  const overprint = new Set(), ok = usable(page.items, overprint), okK = new Set(ok.map((it) => it.k));
  const aside = [], out = { n: page.n, blocks: [], aside, chars: 0, placed: 0, unsure: 0, why: [], cols: 1 };
  (page.items || []).forEach((it, k) => { if (it && typeof it.s === 'string' && !overprint.has(k)) out.chars += nonWs(it.s); });
  // (text set across or up the page, and items too odd to place — no size, no place: beside the marker, as they read)
  const odd = (page.items || []).map((it, k) => [it, k]).filter(([it, k]) => it && typeof it.s === 'string' && it.s.trim() && !overprint.has(k) && (!okK.has(k) || it.rot));
  const items = ok.filter((it) => !page.items[it.k].rot);
  if (!items.length) {
    if (odd.length) aside.push({ kind: 'side', runs: odd.map(([it, k], i) => [k, 0, it.s.length, i ? ' ' : '', '']) });
    out.placed = out.chars; return out;
  }
  const body = (st && st.bodySize) || dominantSize(items) || 10, lead = (st && st.lineGap) || body * 1.6;
  const g = flowGutter(items, W, body);
  const streams = [];
  if (!g) streams.push(buildLines(items));
  else {
    out.cols = 2;
    const crosses = (it) => it.x < g.x - 0.5 && it.x + it.w > g.x + 0.5;
    const segs = [];
    for (const R of buildLines(items)) {
      const span = R.items.some(crosses);
      let cur = segs[segs.length - 1];
      if (!cur || cur.span !== span) segs.push(cur = { span, items: [], rows: 0 });
      cur.items.push(...R.items, ...R.sups);
      if (Math.abs(R.h - body) < body * 0.2) cur.rows++;
    }
    const twoCol = (s) => s && !s.span && s.rows >= 3;
    // (a band across the page between two of two columns — a heading or a figure's caption set across — leaves their order in doubt)
    segs.forEach((s, i) => {
      if (s.span) { streams.push(buildLines(s.items)); if (twoCol(segs[i - 1]) && twoCol(segs[i + 1])) { s.mid = true; out.why.push('across'); } return; }
      const L = s.items.filter((it) => it.x + it.w / 2 < g.x), R = s.items.filter((it) => it.x + it.w / 2 >= g.x);
      if (L.length) streams.push(buildLines(L));
      if (R.length) streams.push(buildLines(R));
      if (i > 0 && segs[i - 1].mid) out.unsure += s.items.reduce((n, it) => n + nonWs(it.s), 0);
    });
  }
  const all = [].concat(...streams);
  const { head, foot } = headFoot(all, H, body, lead);
  for (const L of all) if (head.has(L) || foot.has(L)) aside.push({ kind: head.has(L) ? 'head' : 'foot', y: L.top, runs: lineRuns(L, page) });
  aside.sort((a, b) => (a.kind === 'foot') - (b.kind === 'foot') || a.y - b.y);
  if (odd.length) aside.push({ kind: 'side', runs: odd.map(([it, k], i) => [k, 0, it.s.length, i ? ' ' : '', '']) });
  // lines that lie over one another (text printed over text): their order cannot be read
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (head.has(a) || head.has(b) || foot.has(a) || foot.has(b)) continue;
    const ov = Math.min(a.bot, b.bot) - Math.max(a.top, b.top), ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    if (ov > 0.45 * Math.min(a.h, b.h) && ox > Math.min(a.h, b.h) && Math.abs(a.base - b.base) > 0.25 * Math.min(a.h, b.h)) { a.over = b.over = true; }
  }
  for (const L of all) if (L.over) out.unsure += nonWs(L.text);
  if (all.some((L) => L.over)) out.why.push('overlap');
  // one page laid out as one column though two seem to stand side by side (a wide gap down its middle on many lines)
  if (!g) {
    const mid = all.filter((L) => !head.has(L) && !foot.has(L) && Math.abs(L.h - body) < body * 0.2 && L.items.length > 1);
    const gappy = mid.filter((L) => L.items.some((it, i) => i && it.x - (L.items[i - 1].x + L.items[i - 1].w) > body * 1.2 && it.x > W * 0.3 && it.x < W * 0.72));
    if (mid.length >= 8 && gappy.length >= mid.length * 0.3) { out.unsure += gappy.reduce((n, L) => n + nonWs(L.text), 0); out.why.push('columns?'); }
  }
  // the body: each stream's lines, the notes at its foot apart
  const bodyLines = [], notes = [];
  for (const s of streams) {
    const lines = s.filter((L) => !head.has(L) && !foot.has(L));
    if (!lines.length) continue;
    const left = Math.min(...lines.map((L) => L.x0)), right = Math.max(...lines.map((L) => L.x1));
    let tail = noteTail(lines, body);
    // notes need body text above them on the page
    if (tail && !bodyLines.concat(lines.slice(0, tail.at)).some((L) => L.h > body * 0.92)) tail = null;
    const main = tail ? lines.slice(0, tail.at) : lines;
    main.forEach((L, i) => { L.left = left; L.right = right; L.sb = i === 0; bodyLines.push(L); });
    if (main.length) main[main.length - 1].sbEnd = true;
    if (tail) notes.push({ tail, left, right });
  }
  // headings, then paragraphs
  const ctx = { body, lead, font: st && st.bodyFont, right: 0, prev: null };
  let blk = null;
  const push = (t, L) => { blk = { t, y: L.top, lines: [] }; out.blocks.push(blk); };
  for (let i = 0; i < bodyLines.length; i++) {
    const L = bodyLines[i], prev = bodyLines[i - 1];
    ctx.right = L.right; ctx.prev = prev && !L.sb ? prev : null; ctx.next = bodyLines[i + 1] || null;
    const h = isHead(L, ctx);
    const runs = lineRuns(L, page);
    if (!runs.length) continue;
    const size = Math.abs(L.h - body) <= body * 0.12 ? 'p' : L.h < body ? 'small' : 'p';
    const gaps = L.items.filter((it, j) => j && it.x - (L.items[j - 1].x + L.items[j - 1].w) > body * 1.6).length;
    const t = h || (gaps >= 2 ? 'row' : size);
    let fresh = !blk || t !== blk.t || t === 'row' || (h && blk.t !== h);
    if (!fresh && h) {   // one heading over two lines: the same size, close below
      fresh = !(prev && Math.abs(prev.h - L.h) < body * 0.08 && L.top - prev.bot < L.h * 1.2);
    } else if (!fresh && prev) {
      if (L.sb) fresh = prev.x1 < prev.right - body * 2 || L.x0 > L.left + body * 0.5;
      else fresh = prev.x1 < prev.right - body * 2 || L.x0 > prev.x0 + body * 0.8 || (L.x0 < prev.x0 - body * 0.8 && blk.lines.length >= 2)
        || L.top - prev.bot > body * 1.2 || Math.abs(L.h - prev.h) > body * 0.15;
    }
    if (fresh) push(t, L);
    blk.lines.push(runs);
    if (!blk.firstLine) blk.firstLine = L;
    blk.lastLine = L;
  }
  // the notes: each from its start to the next
  for (const { tail } of notes) {
    let cur = null;
    tail.block.forEach((L, j) => {
      const s = tail.starts[j];
      const runs = lineRuns(L, page);
      if (!runs.length) return;
      if (!cur || (j >= tail.first && s)) { cur = { t: 'note', no: s && !s.symbol && j >= tail.first ? s.no : null, sym: !!(s && s.symbol), cont: j < tail.first, y: L.top, lines: [] }; out.blocks.push(cur); }
      cur.lines.push(runs);
    });
  }
  // the page's markers and notes: numbers pointed to and numbers given
  const refs = new Set(), given = new Set();
  for (const b of out.blocks) {
    if (b.t === 'note') { if (b.no != null) given.add(b.no); continue; }
    for (const ln of b.lines) for (const r of ln) if (r[4] === 's') {
      const no = raisedNumber(page.items[r[0]].s.slice(r[1], r[2]));
      if (no) refs.add(no);
    }
  }
  out.refs = refs.size; out.notes = given.size;
  if (given.size || refs.size) {
    const miss = [...refs].filter((n) => !given.has(n)).length + [...given].filter((n) => !refs.has(n)).length;
    out.noteMiss = miss;
    if (miss > Math.max(1, (refs.size + given.size) * 0.25)) {
      out.why.push('notes');
      for (const b of out.blocks) if (b.t === 'note') for (const ln of b.lines) for (const r of ln) out.unsure += nonWs(page.items[r[0]].s.slice(r[1], r[2])) * 0.5;
    }
  }
  for (const b of out.blocks) if (b.t === 'row') out.unsure += b.lines.flat().reduce((n, r) => n + nonWs(page.items[r[0]].s.slice(r[1], r[2])), 0) * 0.3;
  out.placed = 0;
  const seen = new Set();
  const take = (runs) => { for (const r of runs) { out.placed += nonWs(page.items[r[0]].s.slice(r[1], r[2])); seen.add(r[0]); } };
  for (const b of out.blocks) for (const ln of b.lines) take(ln);
  for (const a of aside) take(a.runs);
  out.lastBody = [...out.blocks].reverse().find((b) => b.t !== 'note') || null;
  out.firstBody = out.blocks.find((b) => b.t !== 'note') || null;
  return out;
}

export function flow(pages, stats) {
  const ps = (pages || []).filter((p) => p && p.items);
  const st = { ...(stats && stats.bodySize ? stats : docStats(ps)) };
  st.bodySize = flowBody(ps, st);
  const body = st.bodySize || 10;
  const fp = ps.map((p) => { try { return flowPage(p, st); } catch (e) { const r = { n: p.n, blocks: [], aside: [{ kind: 'side', runs: p.items.map((it, k) => [k, 0, it.s.length, k ? ' ' : '', '']).filter((r) => p.items[r[0]].s.trim()) }], chars: 0, placed: 0, unsure: 0, why: ['error'] }; p.items.forEach((it) => { r.chars += nonWs(it.s || ''); }); r.placed = r.chars; r.unsure = r.chars; return r; } });
  // the paper's own words (inside lines only: a line's first and last are the ones in question)
  // (a token's Hangul runs: 존엄성’을, 책임(責任)을, ‘위험’이라는 — the first is a word if the token or a bracket opens with it)
  const words = new Map(), wins = new Map(), starts = new Set(), ends = new Set();
  const add = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  const byN = new Map(ps.map((p, i) => [p.n, i]));
  for (const f of fp) {
    const pg = ps[byN.get(f.n)];
    for (const b of f.blocks) for (const ln of b.lines) {
      const toks = ln.map((r) => r[3] + pg.items[r[0]].s.slice(r[1], r[2])).join('').split(/\s+/).filter(Boolean).slice(1, -1);
      for (const t of toks) {
        const re = /[가-힣]+/g;
        let m;
        while ((m = re.exec(t))) {
          const core = m[0], i0 = m.index, i1 = i0 + core.length;
          const opens = i0 === 0 || /^[(\[「『“‘"'<〈《]+$/.test(t.slice(0, i0)), closes = i1 === t.length || !/[가-힣]/.test(t.slice(i1));
          if (opens && (closes || core.length >= 2)) add(words, core);
          if (opens && core.length >= 2) starts.add(core.slice(0, 2));
          if (closes && core.length >= 2) ends.add(core.slice(-2));
          for (let i = 0; i < core.length - 1; i++) { add(wins, core.slice(i, i + 2)); if (i < core.length - 2) add(wins, core.slice(i, i + 3)); }
        }
      }
    }
  }
  // each break between two Hangul letters: 'join', 'space' or null (no evidence). lt, ft: the tokens that meet; rest: the
  // line after ft
  let jr = '';   // (the rule that decided, for st.debug)
  const R = (v, why) => { jr = why; return v; };
  const judge = (lt, ft, rest) => {
    const a = (/[가-힣]+$/.exec(lt) || [''])[0], b = (/^[가-힣]+/.exec(ft) || [''])[0];
    if (!a || !b) return R('space', 'none');
    const al = a[a.length - 1], wa = words.get(a) || 0, wb = words.get(b) || 0;
    const lone = b.length === 1 && !/[가-힣]/.test(ft.slice(1));   // (the letter and at most a mark after it)
    if (lone) {
      if (LONE_PARTICLE.test(b)) return R('join', 'lone');
      if (b === '가') return R(hasFinal(al) ? 'space' : 'join', 'ga');
      if (b === '이') {   // (입법권|이, 경향성|이 — and 관한|이 사건)
        if (!hasFinal(al) || WORD_END.test(a)) return R('space', 'i');
        if (ADNOMINAL.test(a) && !(words.get(a + '을') || words.get(a + '은') || words.get(a + '의') || words.get(a + '에'))) return R('space', 'i');
        return R('join', 'i');
      }
      if (b === '만') return R(/^\s*\d/.test(rest) ? 'space' : 'join', 'man');
      if (b === '데' && (/^데,/.test(ft) || al === '인' || (al === '는' && !DE_NOUN.test(rest)))) return R('join', 'de');
      if (b === '나' && /[이거으었였겠았했러하]$/.test(a)) return R('join', 'na');
      if (b === '다' && (/^다[.,!?)」』”’]/.test(ft) || ft === '다')) return R('join', 'da');   // (…이|다. — a sentence's last letter alone)
      if (b === '상' && !NOT_STEM.test(a)) return R('join', 'sang');   // (사실|상, 헌법|상)
      if (/^[수것바때등중및]$/.test(b)) return R('space', 'dep');
    }
    if (ENDING.test(b)) return R('join', 'ending');
    if (b[0] === '뿐') return R(finalOf(al) === 8 ? 'space' : 'join', 'ppun');   // (민법|뿐만 — 할 뿐)
    if (/^[이그저]$/.test(a) && /^것/.test(b)) return R('join', 'igeot');
    if (/^들(?:이|은|을|의|에|과|도|로|만|에게|에서)/.test(b) && !NOT_STEM.test(a)) return R('join', 'deul');   // (제자|들을 — 강의를 들을)
    if (!wb && BOUND.test(b)) return R('join', 'bound');   // (…구속|으로, 지속|적인: what never stands alone)
    if (a.length === 1 && PART1.test(a) && /[^가-힣(\[「『“‘<〈《]$/.test(lt.slice(0, -1))) return R('space', 'quoted');   // (‘…’는|법격언, (Aquinas)에|의해서: the particle of a word in quotes)
    if (VERB.test(b) && !/(?:고자|도록|야|려|려고)$/.test(a)) {   // (구별|하여, 검토|된다, 필요|한: a noun made a verb — not 증거가|하는, 이를|하고, 하여야|한다)
      const be = /^[되된될됨됐]/.test(b);
      if (!(be ? /[다은는을를에이가게로도며서와과면]$/ : /[다은는을를에게며서와과면]$/).test(a)) {
        if (!/[이가의지도로고]$/.test(a)) return R('join', 'verb');
        // (평가|하고, 논의|되는, 유지|하는 — 그가|하는: a noun of two letters, or one whose last two are a word of the paper's)
        if (a.length === 2 ? !NOT_NOUN2.test(a) : a.length > 2 && (words.get(a.slice(-2)) || 0) > 0 && !NOT_NOUN2.test(a.slice(-2))) return R('join', 'verb2');
      }
    }
    // the paper's own words: the letters at the break seen inside a word (not where a particle only follows a word:
    // 국가가|보상 is no 가보상, 위험|이러한 no 위험이)
    const sB = b.length >= 2 && starts.has(b.slice(0, 2)), sA = a.length >= 2 && ends.has(a.slice(-2));
    let gl = 0;
    if (b.length >= 2 && !(a.length >= 2 && PART1.test(al) && words.has(a.slice(0, -1)) && (wb || sB))) gl += wins.get(al + b.slice(0, 2)) || 0;
    if (a.length >= 2 && !(b.length >= 2 && PART1.test(b[0]) && sB)) gl += wins.get(a.slice(-2) + b[0]) || 0;
    if (a.length === 1 && b.length === 1) gl += wins.get(a + b) || 0;
    if (gl > 0 && (!wa || !wb)) return R('join', 'seen');
    if (gl && wa && wb) return R(gl > Math.min(wa, wb) ? 'join' : 'space', 'seen2');
    // a half that is no word of the paper's and starts like none of them
    if (!wb && !sB && b.length >= 2) {
      const stem = b.replace(PARTICLE_END, '');   // (one letter and its particle, after what is no word's end: 창조|주와, 위험배|분을, 형집|행에)
      if (stem.length === 1 && stem !== b && !ONE_NOUN.test(stem) && !PART1.test(stem) && !NOT_STEM.test(a)) return R('join', 'stem1');
      if (a.length === 1 && (!ONE.test(a) || (wins.get(a + b[0]) || 0) > 0)) return R('join', 'one');   // (일|반국민이, 세|속사회의, 법|리가)
    }
    if (!gl && wa && wb) return R('space', 'words');
    // (not 제809조|제1항 — the letter is no word's front half — nor 정도의|반: a word follows 의)
    if ((a.length === 1 && !wa && !ONE.test(a) && /^[(\[「『“‘"'<〈《]*$/.test(lt.slice(0, -1))) || (b.length === 1 && !wb && !ONE.test(b) && !(al === '의' && a.length >= 2))) return R('join', 'letter');   // (one letter the paper never uses as a word: 구|태여, 엄|밀히)
    if (!gl && WORD_END.test(a)) return R('space', 'end');   // (a word's own ending: 한다, 결정은, 사건마다 …)
    return R(null, '');
  };
  // every line break inside a block (and a block carried over from the column or page before): its letters' meeting
  const breaks = [];
  const lastTok = (txt) => { const m = /(\S+)\s*$/.exec(txt); return m ? m[1] : ''; };
  const firstTok = (txt) => { const m = /^\s*(\S+)/.exec(txt); return m ? m[1] : ''; };
  let prevBody = null, prevPg = null;
  fp.forEach((f) => {
    const pg = ps[byN.get(f.n)];
    for (const b of f.blocks) {
      for (let i = 1; i < b.lines.length; i++) breaks.push({ pg, b, prev: b.lines[i - 1], next: b.lines[i], ppg: pg });
    }
    // a paragraph carried over from the page before: its last line full, this page's first line not set in
    const fb = f.firstBody;
    if (fb && prevBody && prevBody.t === fb.t && (fb.t === 'p' || fb.t === 'small') && f.blocks.indexOf(fb) === 0) {
      const last = prevBody.lastLine, first = fb.firstLine;
      if (last && first && last.x1 >= last.right - body * 2 && first.x0 <= first.left + body * 0.5 && !/[.?!。」』”"]\s*$/.test(last.text)) {
        fb.cont = true; prevBody.open = true;
        breaks.push({ pg, b: fb, prev: prevBody.lines[prevBody.lines.length - 1], next: fb.lines[0], ppg: prevPg, cross: true });
      }
    }
    if (f.lastBody) { prevBody = f.lastBody; prevPg = pg; }
  });
  // first the sure ones (a hyphen, punctuation); then by the paper's own words; the rest a space
  let J = 0, S = 0;
  const pend = [], identifiers = new WeakSet();
  for (const x of breaks) {
    const pr = x.prev[x.prev.length - 1], nr = x.next[0];
    const A = x.ppg.items[pr[0]].s.slice(pr[1], pr[2]), B = x.pg.items[nr[0]].s.slice(nr[1], nr[2]);
    const lt = lastTok(x.prev.map((r) => r[3] + x.ppg.items[r[0]].s.slice(r[1], r[2])).join('')), ft = firstTok(x.next.map((r, i) => (i ? r[3] : '') + x.pg.items[r[0]].s.slice(r[1], r[2])).join(''));
    // Follow a line-wrapped source only while the same token continues.
    if (/[A-Za-z]-$/.test(A) && /^[A-Za-z0-9]/.test(B) && (COPY_ID.test(lt) || identifiers.has(x.prev))) {
      nr[3] = '';
      const nextText = x.next.map(r => r[3] + x.pg.items[r[0]].s.slice(r[1],r[2])).join('');
      if (!/\s/.test(nextText)) identifiers.add(x.next);
      continue;
    }
    if (/[A-Za-z]-$/.test(A) && /^[a-z]/.test(B) && !KEEP_HYPHEN.test(lt) && pr[4] !== 's') { pr[4] = 'h'; nr[3] = ''; continue; }
    if (/[A-Za-z]-$/.test(A) && /^[A-Za-z0-9]/.test(B)) { nr[3] = ''; continue; }   // (a compound kept whole: self-executing)
    if (/^[.,;:!?)\]」』”’]/.test(B) || /[(\[「『“‘]$/.test(A)) { nr[3] = ''; continue; }
    if (!(/[가-힣]$/.test(A) && /^[가-힣]/.test(B)) || pr[4] === 's') { nr[3] = ' '; continue; }
    const nl = x.next.map((r, i) => (i ? r[3] : '') + x.pg.items[r[0]].s.slice(r[1], r[2])).join('').replace(/^\s+/, '');
    const v = judge(lt, ft, nl.slice(ft.length));
    if (st.debug) st.debug.push(`${lt}|${ft} ${v} ${jr}`);
    if (v === 'join') { nr[3] = ''; J++; } else if (v === 'space') { nr[3] = ' '; S++; } else pend.push(nr);
  }
  // (no evidence either way: a space — what is left after the rules above was, in every paper tried, two words far more often
  // than one: 인정되고|있지, 두드러진|특성인, 사상으로서|이러한)
  for (const nr of pend) nr[3] = ' ';
  // how sure: letters whose place is in doubt, over all the paper's letters
  let chars = 0, placed = 0, unsure = 0;
  const why = new Set();
  for (const f of fp) { chars += f.chars; placed += f.placed; unsure += f.unsure; for (const w of f.why) why.add(w); delete f.firstBody; delete f.lastBody; }
  for (const f of fp) for (const b of f.blocks) { delete b.last; delete b.lastLine; delete b.firstLine; }
  const two = fp.filter((f) => f.cols === 2).length, text = fp.filter((f) => f.blocks.length).length;
  const score = chars ? Math.max(0, 1 - unsure / chars) : 0;
  const low = !chars || score < 0.93 || placed < chars;
  return { pages: fp, conf: { score: Math.round(score * 1000) / 1000, low, cols: text ? (two >= text * 0.5 ? 2 : 1) : 0, twoPages: two, why: [...why], joins: J, spaces: S, guessed: pend.length }, chars, placed };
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
