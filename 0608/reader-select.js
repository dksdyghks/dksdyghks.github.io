// The text chosen in the reader (part of the Reader, reader.js): a range turned into marks and into the letters copied, its
// parts on each page, the tint and the handles over it, the bar over it, and the loupe that shows the letters under a finger.
import { HL, HL_NAMES, LIGHT_NOTE, LINE_END, PAPER, SPAN, UL, UL_NAMES, clamp, el, joinLines, polishText, uid } from './reader.js';
import { paintLoupe } from './reader-loupe.js';
import { syllables } from './analyze.js';
const SURE = '\u2060';   // (before a line's end: known to break inside a word)

export class ReaderSelect {
  // Text range -> one mark per page (boxes merged line by line). text = false: the boxes alone (the tint of what is being
  // chosen, redrawn at every move of a finger, needs no letters)
  marksFromRange(range, kind, color, text = true) {
    const out = [];
    for (const q of this.rangeParts(range)) {
      const rects = q.keep ? this.rectsFor(null, q.p, this.keptRects(q)) : this.rectsFor(q.sub, q.p);
      if (!rects.length) continue;
      let t;
      if (text) {
        const raw = this.rangeText(q.sub, q.keep);
        // A split DOI's second half may look like a superscript marker.
        // Supply only an adjacent identifier as context, never store it twice.
        const prev = out[out.length-1];
        const prefix = prev?.p === q.p.n-1 && /^[a-z0-9]/i.test(raw.trimStart()) &&
          /\b10\.\d{4,9}\/[^\s]*[-./]$/i.exec(prev.text)?.[0];
        const full = prefix && this.clean(prefix + raw.trimStart());
        t = full && full.startsWith(prefix) ? full.slice(prefix.length) : this.clean(raw);
      } else t = q.sub.toString();
      if (!t.trim()) continue;
      out.push(text ? { id: uid(), p: q.p.n, kind, color, rects, text: t, t: Date.now() } : { p:q.p.n, rects });
    }
    return out;
  }
  // what is copied of a range: the letters of its part on each page, read as one text (a word broken at the page's end
  // joined as at a line's end)
  // (for 다듬기: the same letters, as paragraphs — polishText)
  polishCopy(range) {
    const raw = this.rangeParts(range).map((q) => this.rangeText(q.sub, q.keep, true)).join(LINE_END).replace(/\uE000[\s\uE000]*/g, LINE_END);
    const t = polishText(raw.split(LINE_END), (ls) => this.clean(this.join(ls.join(LINE_END))));
    return t || this.rangeCopy(range);
  }
  // (bare: without the numbers of the notes that stand in it — for a paper of one's own; a memo's place is found by the letters as they stand)
  rangeCopy(range, bare = false) { return this.clean(this.join(this.rangeParts(range).map((q) => this.rangeText(q.sub, q.keep, true, bare && this.markSpans(q.p))).join(LINE_END))); }
  markSpans(p) { return p.spans && new Set(this.notesOf(p).refs.flatMap((r) => r.ks).map((k) => p.spans[k])); }
  // The part of a range on each page it touches. A range over a page break follows the text layer's order, which is the
  // PDF's: the foot of a page (its footnotes, its page number) comes after its last line of text, and the next page's
  // running head before its first. A sentence that runs on over the break would take all of that in, so a range over
  // pages keeps, on each, only the letters set no smaller than those it is chosen in (the body's, or a heading's) and the
  // small print that is part of the text (a quotation, a table: smallPrint): the notes and running heads between are passed
  // over in the tint, the mark and what is copied. (keep: those letters' spans.) Within one page
  // the same is done where a range goes from the text of one column to the text of the other: the notes lie between them.
  rangeParts(range) {
    const parts = [];
    // A drag normally touches just one page. Keep the general case for
    // ranges rooted outside text spans, such as select-all and copy.
    const pageOf = node => Number((node.nodeType === 3 ? node.parentElement : node)?.closest?.('.pg')?.dataset.n);
    const first = pageOf(range.startContainer), last = pageOf(range.endContainer);
    const bounded = first >= 0 && last >= first && last < this.pages.length;
    for (let i = bounded ? first : 0, end = bounded ? last : this.pages.length - 1; i <= end; i++) {
      const p = this.pages[i];
      if (!p.tl || !range.intersectsNode(p.tl)) continue;
      const sub = document.createRange();
      const lr = document.createRange(); lr.selectNodeContents(p.tl);
      const from = range.compareBoundaryPoints(Range.START_TO_START, lr) > 0, to = range.compareBoundaryPoints(Range.END_TO_END, lr) < 0;
      if (from) sub.setStart(range.startContainer, range.startOffset); else sub.setStart(lr.startContainer, lr.startOffset);
      if (to) sub.setEnd(range.endContainer, range.endOffset); else sub.setEnd(lr.endContainer, lr.endOffset);
      parts.push({ p, sub, from, to });
    }
    // (12.13) within one page, a range of the Pencil or a finger (loose) keeps only the lines between its ends: pdf.js lays
    // some pages' footnotes before their body, so a stroke slipping off the last line onto a note ran over the whole page
    if (parts.length === 1 && parts[0].from && parts[0].to && range.loose) this.bandPart(parts[0], range);
    const sizeOf = (node, q) => { const sp = node && (node.nodeType === 3 ? node.parentNode : node); return sp && sp.tagName === 'SPAN' && q ? this.spanSize(sp, q.p.el.getBoundingClientRect().height) : 0; };
    // the size the selection is set in: at its start (a heading or the body), never above the body's own (a bracket or a
    // comma is set a size larger)
    const at = sizeOf(range.startContainer, parts[0]) || sizeOf(range.endContainer, parts[parts.length - 1]);
    if (parts.length < 2) {
      const q = parts[0], side = q && q.from && q.to && this.columnSide(q.p), least = side && this.bodySize(q.p) * 0.88;
      const [a, b] = side ? [range.startContainer, range.endContainer].map((n) => (n.nodeType === 3 ? n.parentNode : n)) : [];
      if (!side || side(a.getBoundingClientRect()) === side(b.getBoundingClientRect()) || at < least || sizeOf(b, q) < least) return parts;
    }
    for (const q of parts) {
      const body = this.bodySize(q.p), ref = Math.min(at || body, body || at) * 0.88;
      if (!ref) continue;
      const H = q.p.el.getBoundingClientRect().height;
      const band = q.keep, small = this.smallPrint(q.p);
      q.keep = new Set();
      for (const sp of q.p.tl.querySelectorAll('span')) {
        if (!sp.firstChild || sp.firstChild.nodeType !== 3 || !q.sub.intersectsNode(sp)) continue;   // (letters, not a span of spans)
        // Space-only PDF runs have boxes of their own. rangeText keeps the
        // spaces in prose, but an isolated space must not create a highlight.
        if (!sp.textContent.trim() || (sp.firstChild===q.sub.endContainer && !q.sub.endOffset) ||
            (sp.firstChild===q.sub.startContainer && q.sub.startOffset===sp.firstChild.length)) continue;
        if ((this.spanSize(sp, H) >= ref || !(small.notes.has(sp) || small.refs.has(sp))) && (!band || band.has(sp))) q.keep.add(sp);
      }
    }
    this.omitRangeFolios(parts, range);
    return parts;
  }
  // Match a running folio only at a physical margin. A PDF may split its
  // number and journal name into separate runs, or mirror them on odd pages.
  rangeFolio(p, number) {
    const cache = p.bodySz;
    if (!cache?.edges || cache.tl !== p.tl || number < 1 || cache.edges.length > 200) return null;
    if (cache.number === number) return cache.folio;
    cache.number = number;
    cache.folio = null;
    const rows = [];
    for (const run of cache.edges) {
      let row = rows.find(r => Math.abs(r.y-run.y) <= Math.min(r.h,run.h)*0.4);
      if (!row) rows.push(row = {y:run.y,h:run.h,runs:[]});
      row.runs.push(run);
    }
    for (const row of rows) {
      const spans = row.runs.sort((a,b)=>a.left-b.left).map(r=>r.sp);
      const line = spans.map(sp=>sp.textContent).join(' ').normalize('NFKC').trim();
      if (line.length > 80) continue;
      const clean = line.replace(/^[\s|│┃·—–−-]+|[\s|│┃·—–−-]+$/g,'');
      const plain = /^(?:p\.?\s*|page\s+)?(\d{1,4})$|^\[(\d{1,4})\]$/i.exec(clean);
      let title = '', side = '';
      if (plain) {
        if (Number(plain[1] || plain[2]) !== number) continue;
      } else {
        const a = /^(\d{1,4})[\s|│┃·—–-]+(.+)$/.exec(clean);
        const b = /^(.+?)[\s|│┃·—–-]+(\d{1,4})$/.exec(clean);
        if (a && !b && Number(a[1]) === number) { title = a[2]; side = 'left'; }
        else if (b && !a && Number(b[2]) === number) { title = b[1]; side = 'right'; }
        else continue;
        if (/[\d§¶()[\].,:/]|^(?:(?:see|cf|compare|contra|cases?|joined cases?)\b|참고|참조)|(?:제|각주|참조|판례|판결|결정|조문|주석|번호|\b(?:article|section|note|chapter|paragraph))$/i.test(title)) continue;
        title = title.replace(/\s+/g,'').toLowerCase();
        if (title.length < 3) continue;
      }
      if (cache.folio) { cache.folio = null; return null; } // multiple candidates
      cache.folio = {spans, title, side, top:row.y < .5};
    }
    return cache.folio;
  }
  omitRangeFolios(parts, range) {
    const offset = this.labelOff();
    if (!Number.isInteger(offset)) return;
    const journal = name => !/(?:에관한|에대한)연구$/.test(name) && /(?:연구|논총|논집|학보|학회지|저널|법학|법제|법정책|법평론|법학논고|법학논문집|법학평론|review|journal|quarterly)$/.test(name);
    const paper = String(this.o?.title || '').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
    const rows = parts.map(q=>this.rangeFolio(q.p, q.p.n + 1 + offset));
    // If either endpoint is explicitly in a running head, preserve the selection.
    if (rows.some(r=>r?.spans.some(sp=>sp.firstChild===range.startContainer || sp.firstChild===range.endContainer))) return;
    for (let i=1; i<parts.length; i++) {
      const a=rows[i-1], b=rows[i];
      if (!a || !b || parts[i].p.n !== parts[i-1].p.n+1) continue;
      // A repeated legal citation is not evidence of a running title.
      // For alternating titles require mirrored numbers in the indexed band.
      if (a.title === b.title) {
        if (a.title && a.title !== paper && !journal(a.title)) continue;
      } else if (!(a.side && b.side && a.side!==b.side && a.top===b.top &&
          this.labels.scheme===(a.top?'header':'footer') &&
          (journal(a.title) || journal(b.title)))) continue;
      for (const sp of a.spans) parts[i-1].keep?.delete(sp);
      for (const sp of b.spans) parts[i].keep?.delete(sp);
    }
  }
  // which column of a page set in two a box on the screen lies in (0, 1); null: one column, or not known
  columnSide(p) {
    const e = this.colOf(p);
    if (e && (!p.twoC || p.twoC.items !== p.items)) p.twoC = { items: p.items, v: this.twoCols(p, e) };
    if (!e || !p.twoC.v) return null;
    const mid = p.el.getBoundingClientRect().left + (e.l + e.r) / 2 * this.scale * (p.k || 1);
    return (r) => ((r.left + r.right) / 2 >= mid ? 1 : 0);
  }
  // the band of a one-page part: its spans from the line of one end to the line of the other, a line spare either side; on a
  // page of two columns, the left end's column from its line down and the other's up to its line. A Pencil stroke whose
  // lines still reach far past how far it went up or down (range.travel, px: 3 times that and 2 lines) keeps the band alone
  // (12.13; a range that leaves nothing out is kept as it was)
  bandPart(q, range) {
    const box = (n) => { const sp = n && (n.nodeType === 3 ? n.parentNode : n); return sp && sp.tagName === 'SPAN' ? sp.getBoundingClientRect() : null; };
    const a = box(range.startContainer), b = box(range.endContainer);
    if (!a || !b || !a.height || !b.height) return;
    const p = q.p, h = Math.max(a.height, b.height), top = Math.min(a.top, b.top) - h, bot = Math.max(a.bottom, b.bottom) + h;
    const side = this.columnSide(p) || (() => 0);
    const [f, l] = side(a) <= side(b) ? [a, b] : [b, a];
    const all = [];
    // The usual PDF.js range consists of consecutive sibling spans.
    // Nested OCR and marked-content layers still use the general test.
    const start = q.sub.startContainer.parentNode, end = q.sub.endContainer.parentNode;
    let spans;
    if (start?.parentNode === p.tl && end?.parentNode === p.tl && start.tagName === 'SPAN' && end.tagName === 'SPAN') {
      spans = [];
      for (let n = start; n; n = n.nextElementSibling) {
        if (n.tagName === 'SPAN') spans.push(n);
        if (n.childElementCount) { spans = null; break; }
        if (n === end) break;
      }
    }
    for (const sp of spans || p.tl.querySelectorAll('span')) {
      if (!sp.firstChild || sp.firstChild.nodeType !== 3 || !q.sub.intersectsNode(sp)) continue;
      const r = sp.getBoundingClientRect(), cy = (r.top + r.bottom) / 2, band = cy >= top && cy <= bot;
      all.push({ sp, r, band, ok: side(f) === side(l) ? band : side(r) === side(f) ? cy >= f.top - h : cy <= l.bottom + h });
    }
    let keep = all.filter((x) => x.ok);
    const ink = keep.filter((x) => x.r.width && x.sp.textContent.trim());
    if (range.travel != null && ink.length && Math.max(...ink.map((x) => x.r.bottom)) - Math.min(...ink.map((x) => x.r.top)) > 3 * range.travel + 2 * h) keep = all.filter((x) => x.band);
    if (keep.length < all.length) q.keep = new Set(keep.map((x) => x.sp));
  }
  // the small print of a page (below 0.88 of the body's size) that is not part of its text, kept with its text layer like
  // bodySize: notes, on lines of their own with no body text under them, or in the top margin (footnotes, a running head; a
  // quotation set small has the text going on under it); refs, a note's number raised in a line of the body
  smallPrint(p) {
    if (p.notes && p.notes.tl === p.tl) return p.notes;
    const box = p.el.getBoundingClientRect(), H = box.height, ref = this.bodySize(p) * 0.88, big = [], small = [], low = [];
    const out = { tl: p.tl, notes: new Set(), refs: new Set() };
    if (!ref) return out;
    for (const sp of p.tl.querySelectorAll('span')) {
      if (!sp.firstChild || sp.firstChild.nodeType !== 3 || !sp.textContent.trim()) continue;
      const r = sp.getBoundingClientRect(); if (!r.width) continue;
      (r.height / H < ref ? small : big).push([sp, r]);
    }
    // (at the very foot, with no text under it: told by how its lines are set)
    const quotes = p.items && this.A?.footQuotes?.(p.items, this.stats || undefined) || [];
    const quoted = (r) => { const x = ((r.left + r.right) / 2 - box.left) / box.width, y = ((r.top + r.bottom) / 2 - box.top) / H; return quotes.some((q) => x > q[0] && x < q[2] && y > q[1] && y < q[3]); };
    const strips = (r) => { const k = (x) => Math.floor((x - box.left) / box.width * 100), a = k(r.left); return Array.from({ length: Math.max(1, k(r.right) - a) }, (_, i) => a + i); };
    for (const [sp, r] of big) if (r.bottom < box.top + H * 0.9 && /\p{L}/u.test(sp.textContent)) for (const i of strips(r)) low[i] = Math.max(low[i] || 0, r.top - box.top);
    for (const [sp, r] of small) {
      const cy = (r.top + r.bottom) / 2;
      if (big.some(([, o]) => o.top < cy && o.bottom > cy)) { if (/^\s*[([]?[\d⁰¹²³⁴-⁹]{1,3}[)\]⁾]?\s*$/.test(sp.textContent)) out.refs.add(sp); }
      else if (r.top < box.top + H * 0.11 || (!strips(r).some((i) => low[i] > r.top - box.top) && !quoted(r))) out.notes.add(sp);
    }
    return (p.notes = out);
  }
  noteSpans(p) { return this.smallPrint(p).notes; }
  // a span's type size, as a share of its page's height H (the same at any zoom)
  spanSize(sp, H) {
    const r = sp.getBoundingClientRect();
    return H && r.width ? r.height / H : 0;
  }
  // the size most of a page's letters are set in (kept with its text layer: a layer drawn afresh is measured again)
  bodySize(p) {
    if (p.bodySz && p.bodySz.tl === p.tl) return p.bodySz.v;
    const acc = new Map(), box = p.el.getBoundingClientRect(), H = box.height, edges = [];
    for (const sp of p.tl.querySelectorAll('span')) {
      if (!sp.firstChild || sp.firstChild.nodeType !== 3) continue;
      const n = sp.textContent.replace(/\s/g, '').length; if (!n) continue;
      const rect = sp.getBoundingClientRect();
      const k = H && rect.width && Math.round(rect.height / H * 4000); if (!k) continue;
      // Reuse the font measurement. No second geometry pass during a drag.
      const y = (rect.top + rect.height / 2 - box.top) / H;
      if (edges.length <= 200 && (y < .11 || y > .89)) edges.push({sp,y,h:rect.height/H,left:rect.left});
      acc.set(k, (acc.get(k) || 0) + n);
    }
    let v = 0, best = -1;
    for (const [k, n] of acc) if (n > best) { best = n; v = k / 4000; }
    if (v) p.bodySz = { tl: p.tl, v, edges };   // (not while the page has no size yet)
    return v;
  }
  // the screen boxes of the kept letters of a part (each span clipped to the part's ends)
  keptRects(q) {
    const out = [], r = document.createRange();
    for (const sp of q.keep) {
      const t = sp.firstChild; if (!t) continue;
      r.selectNodeContents(sp);
      if (t === q.sub.startContainer) r.setStart(t, q.sub.startOffset);
      if (t === q.sub.endContainer) r.setEnd(t, q.sub.endOffset);
      for (const b of r.getClientRects()) out.push(b);
    }
    return out;
  }
  clean(s) { try { return this.A.cleanCopy(s); } catch (e) { return String(s).replace(/\s+/g, ' ').trim(); } }
  // How this paper breaks its lines, seen from the pages laid out: 'space', where the PDF itself holds a space at the lines'
  // ends and only there where a word ends; 'words', where hardly a line breaks inside a word; else each break is judged by
  // its letters (analyze.lineBreaks, from the paper's text around the pages chosen).
  lineEnds() {
    const laid = (this.pages || []).filter((p) => p.tl), ends = [], lines = [];
    for (const p of laid) {
      let line = '', prev = null;
      for (const n of p.tl.children) {
        if (n.tagName !== 'BR') { line += n.textContent; continue; }
        if (!line.trim()) continue;
        if (prev && syllables(prev.line, line)) ends.push([prev.line, line, prev.space]);
        lines.push(line); prev = { line, space: n.space }; line = '';
      }
    }
    if (!this.breaks || this.breaks.texts !== this.texts || !this.texts) {
      const n = laid[0]?.n || 0, all = this.texts || lines, text = all.join('\n');
      const at = this.texts ? all.slice(0, n).join('\n').length : 0;
      this.breaks = { texts: this.texts, inWord: this.A.lineBreaks(text.slice(Math.max(0, Math.min(at - 10000, text.length - 30000))).slice(0, 30000)) };
    }
    const inWord = this.breaks.inWord, split = ends.map(([l, r]) => inWord(l, r));
    const told = ends.filter(([, , s]) => s != null), agree = ends.filter(([, , s], i) => s != null && s !== split[i]).length;
    const how = ends.length < 8 ? '' : told.some(([, , s]) => s) && agree >= told.length * 0.85 ? 'space'
      : split.filter(Boolean).length < ends.length * 0.25 ? 'words' : '';
    return { how, inWord: (l, r) => how !== 'words' && inWord(l, r) };
  }
  // the lines of a text put together: one word where a line broke inside it, else a line break, which clean() makes a space
  join(s) {
    if (!s.includes(LINE_END) || !this.A?.lineBreaks) return joinLines(s);
    const { inWord } = this.lineEnds();
    return joinLines(s, (l, r) => {
      const word = l.replace(SURE, '');
      return !/\s$/.test(l) && (word !== l && syllables(word, r) || inWord(word, r));
    });
  }
  // The letters of a range as they read. The text layer ends each line with a <br>, which has no letter: LINE_END stands for
  // it, with the space the PDF holds there before it, or SURE where the paper's lines end in spaces and this one does not.
  // keep: only these spans' letters (a part of a range over pages); open: leave a line end at the very end or start
  // unresolved, for rangeCopy to join the parts of the next page to; drop: these spans' letters left out
  rangeText(range, keep = null, open = false, drop = null) {
    const c = range.commonAncestorContainer;
    let s = '', how = null;
    if (c.nodeType === 3) s = range.toString();   // (within one run of letters)
    else {
      const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!range.intersectsNode(n)) continue;
        if (n.nodeType === 1) {
          if (n.tagName !== 'BR') continue;
          if (n.space != null && s && !s.endsWith(LINE_END) && (how ??= this.lineEnds().how) === 'space') s += n.space ? ' ' : syllables(s, '가') ? SURE : '';
          s += LINE_END; continue;
        }
        if (keep && n.parentNode.tagName === 'SPAN' && !keep.has(n.parentNode) && n.data.trim()) continue;   // (a space stays)
        if (drop && drop.has(n.parentNode)) { s += /\s/.test(n.data) ? ' ' : ''; continue; }
        s += n.data.slice(n === range.startContainer ? range.startOffset : 0, n === range.endContainer ? range.endOffset : n.data.length);
      }
    }
    s = s.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '');   // (some journals' fonts map their own brackets 뺷 뺸 to control codes)
    return open ? s : this.join(s);
  }
  rectsFor(range, p, list = range.getClientRects()) {
    const pr = p.el.getBoundingClientRect();
    const boxes = [];
    for (const r of list) {
      if (r.width < 0.5 || r.height < 0.5) continue;
      const x0 = Math.max(r.left, pr.left), x1 = Math.min(r.right, pr.right), y0 = Math.max(r.top, pr.top), y1 = Math.min(r.bottom, pr.bottom);
      if (x1 - x0 < 0.5 || y1 - y0 < 0.5) continue;
      boxes.push({ x0, x1, y0, y1 });
    }
    // drop boxes wholly inside another (some engines report a span and its text both)
    // A containing rectangle must intersect the vertical band of the
    // smaller one's midpoint. Avoid comparing each glyph to the entire page.
    const bands = new Map(), kept = [];
    for (const b of boxes) {
      b.area = (b.x1 - b.x0) * (b.y1 - b.y0);
      for (let k = Math.floor((b.y0 - .5) / 24); k <= Math.floor((b.y1 + .5) / 24); k++) {
        if (!bands.has(k)) bands.set(k, []);
        bands.get(k).push(b);
      }
    }
    for (const b of boxes) {
      const row = bands.get(Math.floor((b.y0 + b.y1) / 48));
      if (!row.some(o => o.area > b.area + .01 && o.x0 <= b.x0 + .5 && o.x1 >= b.x1 - .5 && o.y0 <= b.y0 + .5 && o.y1 >= b.y1 - .5)) kept.push(b);
    }
    kept.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2 || a.x0 - b.x0);
    const lines = [];
    for (const b of kept) {
      const h = b.y1 - b.y0, cy = (b.y0 + b.y1) / 2;
      const line = lines.find((l) => Math.abs(l.cy - cy) < Math.max(3, Math.min(h, l.h) * 0.5) && b.x0 - l.x1 < Math.max(h, l.h) * 3 && l.x0 - b.x1 < Math.max(h, l.h) * 3);
      if (line) { line.x0 = Math.min(line.x0, b.x0); line.x1 = Math.max(line.x1, b.x1); line.y0 = Math.min(line.y0, b.y0); line.y1 = Math.max(line.y1, b.y1); line.h = line.y1 - line.y0; line.cy = (line.y0 + line.y1) / 2; }
      else lines.push({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, h, cy });
    }
    const W = pr.width, H = pr.height;
    return lines.map((l) => [(l.x0 - pr.left) / W, (l.y0 - pr.top) / H, (l.x1 - l.x0) / W, (l.y1 - l.y0) / H].map((v) => Math.round(v * 1e5) / 1e5));
  }
  markAt(p, x, y) {   // x, y as fractions of the page
    const ms = this.byPage?.get(p.n) || [];
    for (let i = ms.length - 1; i >= 0; i--) {
      for (const r of ms[i].rects) {
        const padX = 2 / p.cw, padY = 3 / p.ch;
        if (x >= r[0] - padX && x <= r[0] + r[2] + padX && y >= r[1] - padY && y <= r[1] + r[3] + padY) return ms[i];
      }
    }
    return null;
  }

  /* ---------------- the text chosen ---------------- */
  // drawn as a light tint with a handle at each end (each handle drags that end, letter by letter)
  removeTint() {
    for (const n of this.tintNodes || []) n.remove();
    this.tintNodes = [];
  }
  removeHandles() {
    for (const n of Object.values(this.handles || {})) n.remove();
    this.handles = {};
  }
  drawSel() {
    this.removeTint();
    this.handles ||= {};
    const s = this.sel; if (!s) { this.removeHandles(); return false; }
    if (!s.a.node.isConnected || !s.b.node.isConnected) { this.clearSel(); return false; }   // its page was put away
    if (this.before(s.b, s.a)) { const t = s.a; s.a = s.b; s.b = t; }
    let range; try { range = this.rangeBetween(s.a, s.b); } catch (e) { this.removeHandles(); return false; }
    s.range = range; range.loose = !!s.loose;   // (a finger's: kept to the lines between its ends, rangeParts)
    const list = this.marksFromRange(range, 'hl', '', false);
    for (const m of list) {
      const layer = this.overlay(this.pages[m.p], 'pg-marks');
      for (const r of m.rects) {
        const x = el('i', 'mk sel');
        x.style.left = (r[0] * 100) + '%'; x.style.top = (r[1] * 100) + '%'; x.style.width = (r[2] * 100) + '%'; x.style.height = (r[3] * 100) + '%';
        layer.appendChild(x); this.tintNodes.push(x);
      }
    }
    const handle = (m, r, end) => {
      const h = this.handles[end] ||= el('b', 'sel-h ' + end);
      h.dataset.h = end;
      h.style.left = ((end === 'a' ? r[0] : r[0] + r[2]) * 100) + '%';
      h.style.top = ((end === 'a' ? r[1] : r[1] + r[3]) * 100) + '%';
      h.style.setProperty('--lh', `${Math.max(12, r[3] * this.pages[m.p].ch)}px`);
      const pg = this.pages[m.p].el;
      let layer = pg.querySelector('.pg-selh');
      if (!layer) { layer = el('div', 'pg-selh'); pg.appendChild(layer); }
      if (h.parentNode !== layer) layer.appendChild(h);
    };
    const first = list[0], last = list[list.length - 1];
    if (first) handle(first, first.rects[0], 'a');
    if (last) handle(last, last.rects[last.rects.length - 1], 'b');
    // kept for the loupe, which draws them without asking the page again: the tint, and each end as a caret on its line
    const end = (m, r, k) => ({ p: m.p, x: k === 'a' ? r[0] : r[0] + r[2], y: r[1], h: r[3] });
    s.boxes = list;
    s.ends = first ? { a: end(first, first.rects[0], 'a'), b: end(last, last.rects[last.rects.length - 1], 'b') } : null;
    if (!list.length) this.removeHandles();
    return list.length > 0;
  }
  clearSel() {
    this.sel = null;
    this.removeTint(); this.removeHandles();
    if (this.popKind === 'sel') this.hidePop();
  }
  // the end that stays while the other is moved (Shift): where a drag began, else the end farther from the caret c
  selFrom(c) {
    const s = this.sel;
    return s.from?.node.isConnected ? s.from : c && this.before(c, s.a) ? s.b : s.a;
  }
  // Shift and a click: what is chosen reaches to the letter clicked. Pages passed over quickly and not laid out since are laid
  // out first, and only then is it chosen: nothing in the middle is left out. (Farther than SPAN pages: it stays as it was.)
  async extendTo(x, y) {
    const s = this.sel, c = this.caretAt(x, y, { like: s.a }), page = (k) => Number(k.node.parentElement.closest('.pg').dataset.n);
    if (!c) return;
    const from = this.selFrom(c), ends = [page(from), page(c)].sort((p, q) => p - q), over = this.pages.slice(ends[0], ends[1] + 1);
    if (over.length > SPAN) return;
    this.hidePop(); this.reach = ends; this.update();
    for (let i = 0; i < 200 && this.sel === s && !over.every((p) => p.tl); i++) { await new Promise((r) => setTimeout(r, 40)); if (!this.dead) this.update(); }   // (the pictures of those laid go again)
    this.reach = null;
    if (this.dead || this.sel !== s || !over.every((p) => p.tl)) return;
    this.sel = { a: from, b: c, from, loose: true };
    if (this.drawSel()) this.selPop();
  }
  // Shift and an arrow: the moving end one letter on or back, or a line up or down, among letters of its own kind
  extendBy(way) {
    const s = this.sel, from = this.selFrom(), end = from.node === s.b.node && from.offset === s.b.offset ? s.a : s.b;
    const n = end.node, back = way === 'Left' || way === 'Up';
    let c = null;
    if (way === 'Up' || way === 'Down') {
      const at = Math.min(end.offset, n.length - 1), r = document.createRange(); r.setStart(n, at); r.setEnd(n, at + 1);
      const b = r.getBoundingClientRect(), x = end.offset > at ? b.right : b.left, line = (k) => k.node.parentNode.getBoundingClientRect();
      const own = line(end);
      for (let step = 1; step <= 6 && !c; step++) {
        const k = this.caretAt(x, (own.top + own.bottom) / 2 + (back ? -1 : 1) * step * own.height * 0.7, { like: from });
        if (k && (back ? line(k).bottom < own.top + own.height / 2 : line(k).top > own.bottom - own.height / 2)) c = k;
      }
    } else if (back ? end.offset > 0 : end.offset < n.length) c = { node: n, offset: end.offset + (back ? -1 : 1) };
    else {
      const p = this.pages[Number(n.parentElement.closest('.pg').dataset.n)], notes = this.noteSpans(p), kind = notes.has(n.parentNode);
      const w = document.createTreeWalker(p.tl, NodeFilter.SHOW_TEXT); w.currentNode = n;
      let k; do k = back ? w.previousNode() : w.nextNode(); while (k && (!k.data.trim() || notes.has(k.parentNode) !== kind));
      if (k) c = { node: k, offset: back ? k.length - 1 : 1 };
    }
    if (!c) return;
    this.sel = { a: from, b: c, from, loose: true };
    if (!this.drawSel()) return;
    const h = this.handles[this.sel.a === c ? 'a' : 'b']?.getBoundingClientRect(), v = this.scroller.getBoundingClientRect();
    if (h && (h.top < v.top || h.bottom > v.bottom)) this.scroller.scrollBy(0, h.top < v.top ? h.top - v.top - 40 : h.bottom - v.bottom + 40);
    this.selPop();
  }
  // the word a caret stands in (letters and digits, Hangul and Hanja alike); the caret itself when it is not in one
  wordAt(c) {
    const t = c.node.data || '', isW = (ch) => /[\p{L}\p{N}]/u.test(ch || '');
    let i = c.offset, j = c.offset;
    if (!isW(t[i]) && isW(t[i - 1])) i = j = i - 1;
    if (!isW(t[i])) return { a: c, b: { node: c.node, offset: Math.min(t.length, c.offset + 1) } };
    while (i > 0 && isW(t[i - 1])) i--;
    while (j < t.length && isW(t[j])) j++;
    return { a: { node: c.node, offset: i }, b: { node: c.node, offset: j } };
  }
  before(x, y) {   // the caret x comes before y in the text
    if (x.node === y.node) return x.offset < y.offset;
    try { return !!(x.node.compareDocumentPosition(y.node) & Node.DOCUMENT_POSITION_FOLLOWING); } catch (e) { return false; }
  }
  selBox() {   // where what is chosen stands, by its tint: the range of two pages takes in the whole of both
    const bs = (this.tintNodes || []).map((x) => x.getBoundingClientRect()), end = (way, k) => Math[way](...bs.map((r) => r[k]));
    return bs.length ? { left: end('min', 'left'), right: end('max', 'right'), top: end('min', 'top'), bottom: end('max', 'bottom') } : null;
  }
  // the bar over what is chosen: 형광펜 and 밑줄 in their colours (the last used first in mind), and 복사
  selPop(colours = false) {
    const s = this.sel; if (!s || !s.range) return;
    const rect = this.selBox(); if (!rect) return;
    const pop = this.$('.rd-pop');
    const sr = this.scroller.getBoundingClientRect();
    if (rect.bottom < sr.top + 40 || rect.top > sr.bottom - 40) { pop.hidden = true; this.popKind = 'sel'; return; }   // scrolled out of sight: back when it returns
    pop.classList.add('slim');
    pop.innerHTML = colours
      ? `<div class="pop-row pal">${HL.map((c, i) => `<button data-mk="hl" data-c="${c}" class="pd ${c === this.hlColor ? 'on' : ''}" style="--c:${c}" aria-label="형광펜 ${HL_NAMES[i]}" title="형광펜 ${HL_NAMES[i]}"><i></i></button>`).join('')}<span class="sep"></span>${UL.map((c, i) => `<button data-mk="ul" data-c="${c}" class="pl ${c === this.ulColor ? 'on' : ''}" style="--c:${c}" aria-label="밑줄 ${UL_NAMES[i]}" title="밑줄 ${UL_NAMES[i]}"><i></i></button>`).join('')}</div>${LIGHT_NOTE}`
      : `<div class="pop-row acts"><button data-mk="hl" data-c="${this.hlColor}"><i class="sa-dot" style="--c:${this.hlColor}"></i><span>형광펜</span></button><span class="sep"></span><button data-mk="ul" data-c="${this.ulColor}"><i class="sa-line" style="--c:${this.ulColor}"></i><span>밑줄</span></button><span class="sep"></span><button data-act="memo"><span>메모</span></button><span class="sep"></span><button data-act="copy"><span>복사</span></button><span class="sep"></span><button data-act="quote" aria-label="인용 문장과 출처 복사" title="문장과 출처 함께 복사"><span>인용</span></button><span class="sep"></span><button data-act="related" aria-label="관련 자료 검색"><span>자료</span></button>${this.o.onPolish ? '<span class="sep"></span><button data-act="polish"><span>다듬기</span></button>' : ''}<span class="sep"></span><button data-act="pal" class="sa-more" aria-label="색 고르기" title="색 고르기"><i class="sa-pal"></i></button></div>`;
    pop.onclick = (e) => {
      const b = e.target.closest('button'); if (!b || !this.sel) return;
      if (b.dataset.act === 'pal') { this.selPop(true); return; }
      if (b.dataset.act === 'memo') { this.keepMemo(this.memoAnchor(this.sel.range)); return; }
      if (b.dataset.mk) {
        const kind = b.dataset.mk, color = b.dataset.c;
        if (kind === 'ul') this.ulColor = color; else this.hlColor = color;
        const range = this.sel.range;
        this.clearSel(); this.hidePop();
        this.addMarks(this.marksFromRange(range, kind, color));
      } else if (b.dataset.act === 'quote' || b.dataset.act === 'related') {
        // A range ending at the next page's first caret contains no text from it.
        const parts = this.rangeParts(this.sel.range).map((q) => ({
          n: q.p.n, text: this.rangeText(q.sub, q.keep, true, this.markSpans(q.p))
        })).filter((q) => q.text.replace(/\uE000/g, '').trim());
        if (!parts.length) return;
        const text = this.clean(this.join(parts.map((q) => q.text).join(LINE_END)));
        if (!text.trim()) return;
        const first = parts[0].n, last = parts[parts.length - 1].n;
        if (b.dataset.act === 'quote') {
          this.copyQuote(text, first, last);
          this.clearSel(); this.hidePop();
        } else {
          const passage = this.passage(text, first, last);
          this.clearSel(); this.hidePop(); this.o.onRelated(passage);
        }
      } else if (b.dataset.act === 'copy') {
        this.copy(this.rangeCopy(this.sel.range, true));
        this.clearSel(); this.hidePop();
      } else if (b.dataset.act === 'polish' && this.o.onPolish) {   // (8차 계약: the passage to 다듬기, with the page it starts on)
        const range = this.sel.range, text = this.polishCopy(range), first = this.rangeParts(range)[0];
        const n = first ? first.p.n : this.current().page;
        this.clearSel(); this.hidePop();
        if (text.trim()) this.o.onPolish(text, { fileId: this.o.id, page: n, label: this.label(n), title: this.o.title || '' });
      }
    };
    this.showPop('sel', rect, true);
  }

  /* ---------------- the loupe ---------------- */
  // A finger choosing text hides the very letters it is on. While it presses (before the word is taken), drags the end of
  // what it took or moves a handle, a small magnified view of the letters under it floats above it (below it when there is
  // no room above), the end being moved marked as a caret. It is copied from the page pictures already on screen (the PDF
  // is never drawn again for it), once a frame, every position read before anything is drawn: it follows the finger
  // without holding up the drag. The mouse needs none: a pointer hides nothing.
  // x, y: the finger; tx, ty: where the end is looked for (a handle is held a little away from it); end: 'a', 'b' or none
  loupeAt(x, y, tx = x, ty = y, end = null) {
    let L = this.lp;
    if (!L) {
      L = this.lp = { el: el('div', 'rd-loupe'), cv: document.createElement('canvas'), raf: null, on: false };
      L.el.setAttribute('aria-hidden', 'true');
      L.el.appendChild(el('div')).appendChild(L.cv);
      this.root.appendChild(L.el);
      L.ctx = L.cv.getContext('2d', { alpha: false });
      if (!L.ctx) { L.el.remove(); this.lp = null; return; }
      L.cv.addEventListener('contextlost', () => {
        if (this.lp === L && L.on) this.loupeOff();
      });
    }
    if (!L.on) {   // measured afresh each time it comes (a phone turned, an iPad split since the last time)
      L.on = true; L.shown = false; L.below = false;
      L.w = Math.round(clamp(this.root.clientWidth * 0.44, 150, 216)); L.h = Math.round(L.w * 0.4);
      L.dpr = Math.min(window.devicePixelRatio || 1, 3);
      L.k = clamp(1.9 / this.scale, 1.6, 2);   // the small type of a page fitted to a phone twice as large, larger type a little less
      const cw = Math.round(L.w * L.dpr), ch = Math.round(L.h * L.dpr);
      if (L.cv.width !== cw || L.cv.height !== ch) { L.cv.width = cw; L.cv.height = ch; }
      L.el.style.width = L.w + 'px'; L.el.style.height = L.h + 'px';
      const bg = getComputedStyle(this.$('.rd-body')).backgroundColor || getComputedStyle(this.host).backgroundColor;
      L.desk = bg && !/^transparent$|,\s*0\)$/.test(bg) ? bg : '#E6E7E9';   // around the pages, as on the screen
      const top = this.$('.rd-top');
      L.inset = top ? Math.max(0, parseFloat(getComputedStyle(top).paddingTop) - 6) : 0;   // a phone's status bar: not under it
    }
    L.x = x; L.y = y; L.tx = tx; L.ty = ty; L.end = end;
    if (L.raf != null) return;
    const frame = requestAnimationFrame(() => {
      if (L.raf !== frame || this.lp !== L) return;
      L.raf = null;
      this.loupePaint();
    });
    L.raf = frame;
  }
  // the loupe for what the finger is doing: pressing (nothing chosen yet), taking in more after a long press, or moving a
  // handle (looked for at the handle's own distance from the finger, as move() does)
  loupeFollow(x, y) {
    const d = this.drag;
    if (d && d.mode === 'handle') this.loupeAt(x, y, x + d.ox, y + d.oy, d.end);
    else if (d && d.mode === 'touchsel') this.loupeAt(x, y, x, y, d.lend || 'b');
    else this.loupeAt(x, y);
  }
  loupeOff() {
    clearTimeout(this.loupeT);
    const L = this.lp;
    if (!L || !L.on) return;
    L.on = false;
    if (L.raf != null) { cancelAnimationFrame(L.raf); L.raf = null; }
    L.el.classList.remove('on');
  }
  loupePaint() {
    const lens = this.lp;
    if (!lens?.on || this.dead) return;
    let position;
    try {
      position = paintLoupe(lens, {
        root: this.root.getBoundingClientRect(), pagesTop: this.pagesEl.getBoundingClientRect().top,
        pages: this.pages, pageAtY: y => this.pageAtY(y), scale: this.scale,
        paper: this.paper ? PAPER : '#fff', marks: this.byPage, selection: this.sel
      });
    } catch (error) {
      // A visual failure must not discard a valid text range. Make unexpected
      // failures visible to diagnostics after removing the last painted frame.
      this.loupeOff();
      throw error;
    }
    if (!position) { this.loupeOff(); return; }
    lens.below = position.below;
    lens.el.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
    lens.el.classList.toggle('below', lens.below);
    if (!lens.shown) { lens.shown = true; lens.el.classList.add('on'); }
  }
}
