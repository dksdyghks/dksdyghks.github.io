// A judgment's file as its paragraphs. A tagged PDF says itself what is a paragraph, a table and its cells, and what is only the
// page's foot or a watermark: nothing is guessed there, and a paragraph that runs over a page is one
import { openBytes, lib, pageItems, lineSpaces } from './pdfkit.js';
import { lineBreaks } from './analyze.js';

const HIDDEN = /[\u200b\u00ad\ufeff]/g, FOOT = /^-\s*(\d+)\s*-$/;
// what a line's end cannot part: a number, a syllable with its signs, and what stands on both sides of a quotation mark
const UNCUT = /^[^\s가-힣]*[가-힣]?(?:[^\s가-힣]*['"‘’“”(「『[][^\s가-힣]*[가-힣])*[^\s가-힣]*/;

// one page as drawn: its pieces of text by their number in the file's own order, its foot's number, and its pictures
async function drawn(page, n, O) {
  const { fnArray, argsArray } = await page.getOperatorList();
  const pieces = new Map(), pictures = [], marks = [], places = [];
  // at: how much larger, and where, what follows is drawn; line: the same of a line of text within it
  let at = [1, 0, 0], line = [1, 0, 0], size = 1, foot = 0;
  const within = (o, scale, x, y) => [o[0] * Math.abs(scale), o[1] + o[0] * x, o[2] + o[0] * y];
  fnArray.forEach((f, i) => {
    const a = argsArray[i], inside = marks.at(-1);
    if (f === O.beginMarkedContent || f === O.beginMarkedContentProps) {
      marks.push(a[0] === 'Artifact' ? 'none' : a[1] ?? inside);
      if (typeof a[1] === 'number' && !pieces.has(a[1])) pieces.set(a[1], []);
    }
    else if (f === O.endMarkedContent) marks.pop();
    else if (f === O.save) places.push(at);
    else if (f === O.restore) at = places.pop() || at;
    else if (f === O.transform) at = within(at, a[3], a[4], a[5]);
    else if (f === O.beginText) line = [1, 0, 0];
    else if (f === O.setTextMatrix) { const m = a.length === 1 ? a[0] : a; line = [Math.abs(m[3]), m[4], m[5]]; }
    else if (f === O.moveText || f === O.setLeadingMoveText) line = within(line, 1, a[0], a[1]);
    else if (f === O.setFont) size = a[1];
    else if (f === O.showText) {
      const [k, x, y] = within(at, ...line), em = size * k, wide = (gs) => gs.reduce((w, g) => w + (g?.width ?? -g), 0) * em / 1000;
      const s = a[0].map((g) => g?.unicode || '').join('').replace(HIDDEN, ''), first = UNCUT.exec(a[0].map((g) => g?.unicode?.[0] || '\u200b').join(''))[0].length;
      if (typeof inside !== 'number') foot = Number(FOOT.exec(s.trim())?.[1]) || foot;
      else pieces.get(inside).push({ s, page: n, y, end: x + wide(a[0].slice(0, a[0].findLastIndex((g) => g?.unicode?.trim()) + 1)), size: em, first: wide(a[0].slice(0, first)) });
    } else if ((f === O.paintImageXObject || f === O.paintInlineImageXObject) && inside !== 'none') pictures.push({ page: n, top: at[2] + at[0] });
  });
  return { pieces, foot, pictures };
}
// the paragraphs and tables in the file's own order → { blocks: [{ runs: [] } | { rows: [[a cell, one more { runs }]] }], marks: which
// numbered piece goes into which: [[block or cell, page, number, raised]] }; { } for a PDF that is not tagged, null where it is locked
async function tagged(bytes) {
  const L = await import('../1502/vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js');
  const pdf = await L.PDFDocument.load(bytes).catch(() => null), get = (d, k) => d.lookup(L.PDFName.of(k)), ref = (d) => d.get(L.PDFName.of('Pg'));
  const root = pdf && get(pdf.catalog, 'StructTreeRoot'), list = (x) => (x instanceof L.PDFArray ? x.asArray().map((k) => pdf.context.lookup(k)) : [x]);
  if (!root) return pdf && {};
  const over = (cell, way) => { for (const a of list(get(cell, 'A'))) { const n = a && get(a, way); if (n) return Math.min(100, Math.max(1, n.asNumber())); } return 1; };
  const nth = new Map(pdf.getPages().map((p, i) => [p.ref, i])), blocks = [], marks = [];
  const walk = (node, on, to, raised) => {
    const role = String(get(node, 'S') || '').slice(1);
    if (ref(node)) on = nth.get(ref(node));
    if (role === 'Table') blocks.push(to = { rows: [] });
    else if (role === 'TR' && to?.rows) to.rows.push([]);
    else if (/^T[DH]$/.test(role) && to?.rows?.length) to.rows.at(-1).push(to = { runs: [], table: to, down: over(node, 'RowSpan'), wide: over(node, 'ColSpan') });
    else if (/^(?:P|H\d?|LI|Caption|Note)$/.test(role) && !to?.table) blocks.push(to = { runs: [] });
    for (const kid of list(get(node, 'K'))) {
      const dict = kid instanceof L.PDFDict, mark = kid instanceof L.PDFNumber ? kid : dict && get(kid, 'MCID');
      if (mark && !to) blocks.push(to = { runs: [] });   // (a part with no name of its own)
      if (mark) marks.push([to, dict && ref(kid) ? nth.get(ref(kid)) : on, mark.asNumber(), raised || role === 'Span']);
      else if (dict && get(kid, 'S')) walk(kid, on, to, raised || role === 'Span');
    }
  };
  walk(root, 0, null, false);
  return { blocks, marks };
}
// (a line that stops where more would have fitted was ended there)
const ended = (p, r, margin) => p.end + r.first < margin - r.size / 2;
const below = (p, r) => p && Math.abs(p.y - r.y) > p.size;
// what stands between two pieces: a line cut at the margin goes on, its space kept in the file; one that keeps none is guessed at by
// its own words
function joints(all, margin) {
  const told = all.some((r, i) => below(all[i - 1], r) && /\s$/.test(all[i - 1].s)), inWord = told || lineBreaks(all.map((r) => r.s).join(' '));
  return (p, r) => (!below(p, r) || /\s$/.test(p.s) ? '' : ended(p, r, margin) ? '\n' : told || inWord(p.s, r.s) ? '' : ' ');
}
const SMALL = (n) => n.replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]);
const wordsOf = (runs, joint) => runs.reduce((t, r, i) => t + joint(runs[i - 1], r) + (r.raised && /^\d{1,3}$/.test(r.s) ? SMALL(r.s) : r.s), '').trim();
// a table's rows, every cell under its column: 〃 where the one above goes on, nothing where one is wide
function rowsOf(rows, joint) {
  const held = [];
  return rows.map((row) => {
    const out = [], down = () => { while (held[out.length] > 0) { held[out.length]--; out.push('〃'); } };
    for (const c of row) { down(); held[out.length] = c.down - 1; out.push(wordsOf(c.runs, joint), ...Array(c.wide - 1).fill('')); }
    down();
    return out;
  });
}

// a PDF that is not tagged: its lines, and which of them go on in one paragraph
const POINTED = /^(?:【|\[|[·※<○①-⑳-]|(?:\d{1,2}|[가나다라마바사아자차카타파하])\s?[.)]\s+\D|\((?:\d{1,2}|[가나다라마바사아자차카타파하])\)\s)/;
async function linesOf(doc, n, page, O) {
  const { page: { items, H } } = await pageItems(doc, n, page), spaced = lineSpaces(page, items, O) || [], out = [];
  let line = null, at = 0;
  for (const it of items) {
    if (it.s.trim()) line = { s: (line?.s || '') + it.s, page: n, y: H - it.y, end: it.x + it.w, size: it.h };
    else if (line) line.s += it.s;
    if (it.eol) { if (line) out.push({ ...line, space: spaced[at] }); line = null; at++; }
  }
  return (line ? [...out, line] : out).map((l) => ({ ...l, s: l.s.replace(HIDDEN, '').trim() })).filter((l) => !FOOT.test(l.s));
}
function untagged(lines, margin) {
  const inWord = lineBreaks(lines.map((l) => l.s).join(' ')), told = lines.some((l) => l.space), blocks = [];
  lines.forEach((r, i) => {
    const p = lines[i - 1], parted = p && ((told ? p.space : null) ?? !inWord(p.s, r.s));
    r.first = (parted ? /^\S+/ : UNCUT).exec(r.s)[0].length * r.size;
    if (!p || Math.abs(p.size - r.size) > 0.6 || POINTED.test(r.s) || ended(p, r, margin)) blocks.push({ runs: [] });
    else if (parted) p.s += ' ';
    blocks.at(-1).runs.push(Object.assign(r, { of: blocks.at(-1) }));
  });
  return blocks;
}

// → { pages, chars, lines (the text alone, a file's first lines first), blocks, whole }; blocks: { text, big (set larger: a heading),
// note (a note's number), pics: [the pages of the pictures after it] } or { rows: [[a cell's text]], pics }. whole: false where
// pages are known to be missing, null where the file does not tell. opens: the first page's lines → whether to read on (a book
// put in by mistake is not read through)
export async function readPdf(bytes, opens = () => true) {
  const doc = await openBytes(bytes);
  try {
    const { OPS } = await lib(), pages = [], lines = [];
    let tree = null;
    for (let i = 0; i < doc.numPages; i++) {
      const p = await doc.getPage(i + 1);
      pages.push(await drawn(p, i, OPS));
      if (!tree?.blocks) lines.push(...await linesOf(doc, i, p, OPS));
      p.cleanup();
      if (i) continue;
      if (lines.length && !opens(lines.map((l) => l.s))) return told(lines.map((l) => ({ text: l.s })), 1, null);
      tree = await tagged(bytes);
    }
    // (pieces numbered and no list of them, or a list of more than there is: pages taken out of another file)
    let cut = pages.some((p, i) => p.foot && p.foot !== i + 1) || (tree && !tree.blocks && pages.some((p) => p.pieces.size));
    for (const [to, page, n, raised] of tree?.marks || []) {
      const runs = pages[page]?.pieces.get(n);
      cut ||= !runs;
      for (const r of runs || []) if (to?.runs) to.runs.push(Object.assign(r, { raised, of: to.table || to }));
    }
    const all = tree?.blocks ? pages.flatMap((p) => [...p.pieces.values()].flat()) : lines, sizes = {};
    for (const r of all) sizes[r.size.toFixed(1)] = (sizes[r.size.toFixed(1)] || 0) + r.s.length;
    const body = Number(Object.keys(sizes).sort((a, b) => sizes[b] - sizes[a])[0]), margin = Math.max(0, ...all.filter((r) => Math.abs(r.size - body) < 0.6).map((r) => r.end));
    const found = tree?.blocks || untagged(lines, margin), joint = joints(all, margin);
    for (const { page, top } of pages.flatMap((p) => p.pictures)) {
      const over = all.findLast((r) => r.of && (r.page < page || (r.page === page && r.y > top)));
      if (over) (over.of.pics ||= []).push(page + 1);
    }
    const blocks = found.map((b) => (b.rows ? { rows: rowsOf(b.rows, joint), pics: b.pics }
      : { text: wordsOf(b.runs, joint), big: b.runs[0]?.size > body * 1.08, note: b.runs.length > 1 && /^\d{1,3}\s*$/.test(b.runs[0].s) ? Number(b.runs[0].s) : 0, pics: b.pics })).filter((b) => b.rows || b.text || b.pics);
    return told(blocks, pages.length, tree?.blocks || cut ? !cut : null);
  } finally { doc.destroy(); }
}
function told(blocks, pages, whole) {
  const lines = blocks.flatMap((b) => (b.rows ? b.rows.map((r) => r.join(' ').replace(/\s+/g, ' ')) : b.text.split('\n')));
  return { pages, chars: lines.join('').length, lines, blocks, whole };
}
export async function readHwp(bytes) {
  const { openHwp } = await import('./hwpfile.js');
  return told((await openHwp(bytes)).text().map((t) => ({ text: t.replace(/\s+/g, ' ').trim() })).filter((b) => b.text), 0, null);
}
