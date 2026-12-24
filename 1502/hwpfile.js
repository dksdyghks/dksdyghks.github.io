// 한글 files (.hwpx, .hwp 5) read, changed and written back, with no library and no DOM (tested in node).
// What is not changed is not made again: a paragraph nobody touched goes back byte for byte, and so do styles, pictures and
// every part of the file this app does not know. A changed paragraph is written anew from its characters, the character shape
// of each and the controls (a note, a table, a field) that stand among them.
//
// const d = await openHwp(bytes)   → { kind: 'hwpx' | 'hwp', sections: [{ list, page, outline, note, start }], fonts, char(id), para(id),
//                                      border(id), numbering(id), image(ref), changed(), text(), save(), withChar(id, change), withPara(id, change) }
// list = { paras: [para] }; a para is never changed in place: edit(), split() and the others put new ones in the list, so what
// was there before can be put back (되돌리기). A table with a row more is a new control in a new para, for the same reason.
// para = { c: its characters, ch: [the shape of each], at: [the control standing there, or null], end, pid, brk, lines }
// A shape the file lacks gets an id of its own here at once; the file gets it only when it is saved with the shape in use, and
// may then know it by another number.
import { crc32 } from './zipkit.js';

export const OBJ = '\uFFFC';   // where a control stands in a paragraph's characters
const u16 = (b, o) => b[o] | b[o + 1] << 8;
const u32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const i32 = (b, o) => u32(b, o) | 0;
const utf8 = new TextDecoder('utf-8'), utf16 = new TextDecoder('utf-16le'), enc = new TextEncoder();
const fail = (m) => { throw Object.assign(new Error(m), { hwp: true }); };
const join = (parts) => { let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); n = 0; for (const p of parts) { out.set(p, n); n += p.length; } return out; };
const MOST = 400 * 1024 * 1024;   // (a stream that swells past this is no document)

// 한글's streams often carry bytes after the end of the packed data, which a browser reports as an error once all is out:
// what came out before that is kept
async function inflate(bytes) {
  const r = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = [];
  let n = 0;
  try { for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; if (n > MOST) break; } }
  catch (e) { if (!n) throw e; }
  if (n > MOST) fail('파일이 너무 큽니다');
  return join(parts);
}
const deflate = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());

/* ================= paragraphs ================= */
let seq = 0;
const para = (o) => ({ k: ++seq, c: '', ch: [], at: [], end: null, pid: '', dirty: false, lines: null, ...o });
const anew = (p, o) => ({ ...p, dirty: true, lines: null, ...o });   // (한글's own line breaks no longer hold)
const listOf = (paras, o = {}) => ({ paras, was: paras.slice(), ...o });
const dirtyPara = (p) => p.dirty || p.at.some((a) => a && a.lists && a.lists.some(dirtyList));
export const dirtyList = (l) => l.paras.length !== l.was.length || l.paras.some((p, i) => p !== l.was[i] || dirtyPara(p));
// controls that show nothing of their own, or stand under the paragraph (a table): never lost by typing over the text around them
export const shown = (a) => !a || !(a.k === 'hid' || a.k === 'table' || a.k === 'box' || a.k === 'pic');
const NIL = /[\u200b\ufeff]/;   // letters that show nothing: a file's own stay in it
export const visible = (p) => { const at = []; for (let i = 0; i < p.c.length; i++) if (p.at[i] ? shown(p.at[i]) : !NIL.test(p.c[i])) at.push(i); return at; };   // the places of what is seen in the line itself
export const lookAt = (p, i) => { const at = visible(p), k = i ? at[Math.min(i, at.length) - 1] : at.length ? at[0] : -1; return k >= 0 && p.ch[k] ? p.ch[k] : p.end; };   // the shape that what is typed at the i-th visible place takes
// the real place, in the paragraph's own characters, of the i-th visible one; in a line with none, before the table or the picture that stands under it
export const real = (p, i, at = visible(p)) => { if (i) return at[Math.min(i, at.length) - 1] + 1; if (at.length) return at[0]; const k = p.at.findIndex((a) => a && !shown(a) && a.k !== 'hid'); return k < 0 ? p.c.length : k; };
const clean = (t) => String(t).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/[\u0000-\u0008\u000b-\u001f\u200b\ufeff\ufffc\ufffe\uffff]/g, '')
  .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');

const inPair = (p, i) => /^[\ud800-\udbff][\udc00-\udfff]$/.test(p.c.slice(i - 1, i + 1));   // (a rare 한자 or an emoji is two of p.c's characters: never parted)
// where writing may begin: not before the marks a section is set up by, which must stand first
const after = (p, i) => { if (i > 0 && inPair(p, i)) i--; let k = p.at.findIndex((a) => a && a.sec) + 1; if (k) while (p.at[k] && p.at[k].k === 'hid') k++; return Math.max(i, k); };
// n characters from i taken out and text put there, in the shape of the one before it (or in like); a control that shows nothing stays
export function edit(p, i, n, text, like) {
  const from = after(p, i); n = n ? Math.max(0, i + n + inPair(p, i + n) - from) : 0; i = from; text = clean(text);
  const kept = [];
  for (let k = i; k < i + n; k++) if (!shown(p.at[k])) kept.push(k);
  like ??= i > 0 && p.ch[i - 1] ? p.ch[i - 1] : p.ch[i] || p.end;
  return anew(p, {
    c: p.c.slice(0, i) + text + kept.map(() => OBJ).join('') + p.c.slice(i + n),
    ch: [...p.ch.slice(0, i), ...Array.from(text.split(''), () => like), ...kept.map((k) => p.ch[k]), ...p.ch.slice(i + n)],
    at: [...p.at.slice(0, i), ...text.split('').map(() => null), ...kept.map((k) => p.at[k]), ...p.at.slice(i + n)],
    tags: (p.tags || []).map(([s, e, t]) => [s >= i + n ? s + text.length - n : Math.min(s, i), e >= i + n ? e + text.length - n : Math.min(e, i), t]).filter(([s, e]) => e > s) });
}
export function split(list, at, i) {
  const p = list.paras[at]; i = after(p, i); const cut = (a, b) => ({ c: p.c.slice(a, b), ch: p.ch.slice(a, b), at: p.at.slice(a, b),
    tags: (p.tags || []).map(([s, e, t]) => [Math.max(0, s - a), Math.min(b, e) - a, t]).filter(([s, e]) => e > s) });
  const end = i > 0 ? p.ch[i - 1] : p.end;
  list.paras = [...list.paras.slice(0, at), anew(p, { ...cut(0, i), end }), anew(p, { ...cut(i, p.c.length), end: i < p.c.length ? p.end : end, k: ++seq, fresh: true, brk: false }), ...list.paras.slice(at + 1)];
}
export function merge(list, at) {   // a paragraph put at the end of the one before it, whose look it takes
  const a = list.paras[at - 1], b = list.paras[at], n = a.c.length;
  list.paras = [...list.paras.slice(0, at - 1), anew(a, { c: a.c + b.c, ch: a.ch.concat(b.ch), at: a.at.concat(b.at), end: b.c ? b.end : a.end,
    tags: [...(a.tags || []), ...(b.tags || []).map(([s, e, t]) => [s + n, e + n, t])] }), ...list.paras.slice(at + 1)];
  return n;
}
export function* walk(list, notes = true) {   // every paragraph, in reading order, those in tables and notes after the one they stand in
  for (const p of list.paras) {
    yield p;
    for (const a of p.at) if (a && a.lists && (notes || a.k !== 'note')) for (const l of a.lists) yield* walk(l, notes);
  }
}
// A line as it now stands on the page, put into its paragraph. now: its letters, OBJ for each control, and ids: the places in p of
// those controls. They part the line, and each part is held against its own, so only the stretch that differs is changed and
// the shapes and controls around it stay. lead: how many visible things a note's number is and stands behind; pend: { i, set },
// a look chosen for what is typed at i. → { p, to: where the change ended, num: null, or where the note's number was found (-1:
// nowhere) when it had to be put first again, pend: whether that look was used, gone: { i, look } of what was only taken out };
// null where now cannot have come of p. gone: that of the change before, for what is typed in the same place
export function typed(d, p, now, ids, { lead = 0, pend = null, gone = null } = {}) {
  const flat = (t) => t.replace(/\u00a0/g, ' '), at = visible(p), stands = (k) => p.at[k] && p.at[k].k !== 'ch', was = at.map((k) => (stands(k) ? OBJ : p.c[k])).join(''); let num = null;
  if (lead && !flat(now).startsWith(flat(was.slice(0, lead)))) {
    const own = at[lead - 1], j = ids.indexOf(own); num = -1; for (let n = 0; n <= j; n++) num = now.indexOf(OBJ, num + 1);
    now = was.slice(0, lead) + (num < 0 ? now : now.slice(0, num) + now.slice(num + 1)); ids = [...at.slice(0, lead).filter(stands), ...ids.filter((n) => n > own)];
  }
  const kept = ids.map((k) => at.indexOf(k)); if (kept.some((k, i) => k < 0 || !stands(ids[i]) || (i && k <= kept[i - 1])) || now.split(OBJ).length !== ids.length + 1) return null;
  const W = flat(was), N = flat(now), parts = []; if (N === W) return { p, to: 0, num, pend: false };
  const own = !!pend && N.length > W.length && N.startsWith(W.slice(0, pend.i)) && N.endsWith(W.slice(pend.i));
  if (own) parts.push([pend.i, pend.i, now.slice(pend.i, now.length - was.length + pend.i)]);
  else {
    let a = 0, n = 0;
    for (const z of [...kept, was.length]) {
      const y = z === was.length ? now.length : now.indexOf(OBJ, n), w = W.slice(a, z), m = N.slice(n, y); let s = 0, e = 0;
      while (s < w.length && s < m.length && w[s] === m[s]) s++; while (e < w.length - s && e < m.length - s && w.at(-1 - e) === m.at(-1 - e)) e++;
      if (w !== m) { if (s && /[\ud800-\udbff]/.test(w[s - 1])) s--; if (e && /[\udc00-\udfff]/.test(w.at(-e))) e--; parts.push([a + s, z - e, now.slice(n + s, y - e)]); }
      a = z + 1; n = y + 1;
    }
  }
  let q = p; for (const [s, e, add] of [...parts].reverse()) {   // (letters put in place of others take the look of the first of them)
    const from = real(p, s, at); q = edit(q, from, e > s ? at[e - 1] + 1 - from : 0, add, e > s ? p.ch[at[s]] : gone && gone.i === s ? gone.look : lookAt(p, s));
    if (own) q = setChar(d, q, visible(q)[s], add.length, pend.set);
  }
  return { p: q, to: parts.at(-1)[1], num, pend: own, gone: parts.length === 1 && !parts[0][2] ? { i: parts[0][0], look: p.ch[at[parts[0][0]]] } : null };
}
// the notes of a list in the order of their places, one in a table's cell where the table stands: the order they are numbered in
export function* notesOf(list) { for (const p of list.paras) for (const a of p.at) if (a && a.k === 'note') yield a; else if (a && a.lists) for (const l of a.lists) yield* notesOf(l); }
// From place s of paragraph i to place e of paragraph j taken out, what stands under those lines too (under the last one only
// with all). The mark of a field that begins, or ends, outside the paragraphs taken out whole stays, so that none is left with one
export function cut(list, i, s, j, e, all = false) {
  const was = list.paras, a = was[i], z = was[j], bare = (p) => { for (let k = p.c.length - 1; k >= 0; k--) if (!shown(p.at[k]) && p.at[k].k !== 'hid') p = removeAt(p, k); return p; };
  if (i === j) { const q = edit(a, s, Math.max(0, e - s), ''); list.paras = was.map((p) => (p === a ? (all ? bare(q) : q) : p)); return; }
  const open = [], lone = []; for (const p of was.slice(i + 1, j)) p.at.forEach((x, k) => { if (x && x.field) { if (x.field < 0 && open.length) open.pop(); else (x.field > 0 ? open : lone).push([x, p.ch[k]]); } });
  let head = bare(edit(a, s, a.c.length - s, '')), tail = edit(z, 0, e, ''); if (all) tail = bare(tail); for (const [x, ref] of [...lone, ...open]) head = put(head, head.c.length, x, ref);
  list.paras = [...was.slice(0, i), head, tail, ...was.slice(j + 1)]; merge(list, i + 1);
}
const plain = (p) => p.c.replaceAll(OBJ, '');

/* ================= HWPX: a ZIP of XML ================= */
function readZip(b) {
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { end = i; break; }
  if (end < 0) fail('열 수 없는 한글 파일입니다');
  const n = u16(b, end + 10), out = [];
  let p = u32(b, end + 16);
  for (let k = 0; k < n && p + 46 <= b.length && u32(b, p) === 0x02014b50; k++) {
    const nl = u16(b, p + 28), at = u32(b, p + 42), size = u32(b, p + 20);
    if (u16(b, p + 8) & 1) fail('암호가 걸린 한글 파일입니다. 한글에서 암호를 푼 뒤 올리세요.');
    const raw = b.subarray(p + 46, p + 46 + nl), from = at + 30 + u16(b, at + 26) + u16(b, at + 28);
    out.push({ name: utf8.decode(raw), raw, method: u16(b, p + 10), time: u32(b, p + 12), crc: u32(b, p + 16), full: u32(b, p + 24), data: b.subarray(from, from + size) });
    p += 46 + nl + u16(b, p + 30) + u16(b, p + 32);
  }
  if (!out.length) fail('열 수 없는 한글 파일입니다');
  return out;
}
const unpack = async (e) => (e.method === 0 ? e.data : e.method === 8 ? inflate(e.data) : fail('지원하지 않는 압축 방식입니다'));
function writeZip(entries) {   // (the order kept: mimetype first, stored)
  const parts = [], dir = []; let at = 0;
  for (const e of entries) {
    const h = new Uint8Array(30), v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, e.method, true); v.setUint32(10, e.time, true);
    v.setUint32(14, e.crc, true); v.setUint32(18, e.data.length, true); v.setUint32(22, e.full, true); v.setUint16(26, e.raw.length, true);
    parts.push(h, e.raw, e.data);
    const d = new Uint8Array(46), w = new DataView(d.buffer);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); d.set(h.subarray(4, 30), 6); w.setUint32(42, at, true);
    dir.push(d, e.raw); at += 30 + e.raw.length + e.data.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0), z = new Uint8Array(22), v = new DataView(z.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, entries.length, true); v.setUint16(10, entries.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true);
  return join([...parts, ...dir, z]);
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s) => (s.includes('&') ? s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => { try { return e[0] === '#' ? String.fromCodePoint(/x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m; } catch (x) { return ''; } }) : s);
const toxml = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]), quoted = (s) => toxml(s).replace(/"/g, '&quot;');
// a tree that remembers where each element lies in the text: { n: local name, a: attributes, s, e, is, ie, k: children }
export function parseXml(x) {
  const root = { n: '', a: '', s: 0, e: x.length, is: 0, ie: x.length, k: [] }, stack = [root];
  const re = /<(?:!--[\s\S]*?--|\?[\s\S]*?\?|!\[CDATA\[[\s\S]*?\]\]|![^>]*|(\/)?(?:[\w.-]+:)?([\w.-]+)((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/)?)>/g;
  let last = 0, m;
  while ((m = re.exec(x))) {
    const top = stack[stack.length - 1];
    if (m.index > last) top.k.push({ n: '#', s: last, e: m.index });
    last = re.lastIndex;
    if (!m[2]) { if (m[0].startsWith('<![')) top.k.push({ n: '#', s: m.index + 9, e: last - 3, cdata: true }); continue; }
    if (m[1]) {
      if (stack.length < 2 || top.n !== m[2]) fail('열 수 없는 한글 파일입니다');
      top.ie = m.index; top.e = last; stack.pop(); continue;
    }
    const node = { n: m[2], a: m[3] || '', s: m.index, e: last, is: last, ie: last, k: [] };
    top.k.push(node);
    if (!m[4]) { stack.push(node); if (stack.length > 400) fail('열 수 없는 한글 파일입니다'); }
  }
  if (stack.length > 1) fail('열 수 없는 한글 파일입니다');
  return root;
}
const attr = (node, name) => { const m = node && new RegExp('(?:^|\\s)' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(node.a); return m ? unxml(m[1] ?? m[2]) : ''; };
const num = (node, name, or = 0) => { const v = attr(node, name), n = Number(v); if (v === '' || !Number.isFinite(n)) return or; return n > 0x7fffffff ? n - 0x100000000 : n; };
const kid = (node, name) => (node ? node.k.find((c) => c.n === name) : undefined);
const kids = (node, name) => (node ? node.k.filter((c) => c.n === name) : []);
const deep = (node, name) => { for (const c of node ? node.k : []) { if (c.n === name) return c; if (c.k) { const d = deep(c, name); if (d) return d; } } return undefined; };
// an element's attributes with one of them set, or added
const withAttr = (a, name, v) => { const re = new RegExp('((?:^|\\s)' + name + '\\s*=\\s*)(?:"[^"]*"|\'[^\']*\')'), s = `"${quoted(String(v))}"`; return re.test(a) ? a.replace(re, (m, h) => h + s) : `${a} ${name}=${s}`; };
const color = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : /^#[0-9a-f]{8}$/i.test(v) ? '#' + v.slice(3).toLowerCase() : '');
const PIC = /^(?:pic)$/, SHAPE = /^(?:rect|ellipse|polygon|container|textart|curve|arc|line|connectLine|ole|chart|video|compose|dutmal|unknownObject)$/;

const WHAT = { PAGE: 'page', FOOTNOTE: 'fn', ENDNOTE: 'en', PICTURE: 'pic', TABLE: 'table', EQUATION: 'eq', TOTAL_PAGE: 'pages' }, KINDS = ['page', 'fn', 'en', 'pic', 'table', 'eq', 'pages'];
const FORMS = ['DIGIT', 'CIRCLED_DIGIT', 'ROMAN_CAPITAL', 'ROMAN_SMALL', 'LATIN_CAPITAL', 'LATIN_SMALL', 'CIRCLED_LATIN_CAPITAL', 'CIRCLED_LATIN_SMALL', 'HANGUL_SYLLABLE', 'CIRCLED_HANGUL_SYLLABLE', 'HANGUL_JAMO', 'CIRCLED_HANGUL_JAMO', 'HANGUL_PHONETIC', 'IDEOGRAPH', 'CIRCLED_IDEOGRAPH'];
const PLACES = ['NONE', 'TOP_LEFT', 'TOP_CENTER', 'TOP_RIGHT', 'BOTTOM_LEFT', 'BOTTOM_CENTER', 'BOTTOM_RIGHT', 'OUTSIDE_TOP', 'OUTSIDE_BOTTOM', 'INSIDE_TOP', 'INSIDE_BOTTOM'];
const form = (v) => Math.max(0, FORMS.indexOf(v)), code = (v) => (+v ? String.fromCharCode(+v) : ''), any = () => Math.floor(Math.random() * 0x7ffffffe) + 1;
// what a stretch of XML holds. Each thing found remembers the text it lies in (src), so that things of more than one text
// (the file's, and those made here) stand in one list
function hwpxReader(x, doc) {
  const paras = (nodes) => nodes.map(one);
  const sub = (node, out = []) => { for (const c of node.k || []) { if (c.n === 'subList') { const ps = kids(c, 'p'); if (ps.length) out.push(listOf(paras(ps), { src: x, s: ps[0].s, e: ps[ps.length - 1].e, node: c })); } else if (c.k) sub(c, out); } return out; };
  const atom = (c) => {
    const a = { k: 'hid', src: x, s: c.s, e: c.e };
    const it = c.n === 'ctrl' ? c.k.find((q) => q.n !== '#') : c;
    if (!it) return a;
    a.field = kids(c, 'fieldBegin').length - kids(c, 'fieldEnd').length;   // (one ctrl may hold several things)
    if (it.n === 'footNote' || it.n === 'endNote') { a.k = 'note'; a.end = it.n === 'endNote'; a.no = a.was = num(it, 'number'); a.pre = code(attr(it, 'prefixChar')); a.post = code(attr(it, 'suffixChar')); a.node = it; }
    else if (it.n === 'tbl') { a.k = 'table'; a.lists = []; a.node = it; size(a, it); a.table = table(it, a.lists); const cap = kid(it, 'caption'); if (cap) { a.cap = sub(cap); a.lists.push(...a.cap); a.lists.sort((p, q) => p.s - q.s); } return a; }
    else if (PIC.test(it.n)) { a.k = 'pic'; a.img = attr(deep(it, 'img'), 'binaryItemIDRef'); size(a, it); }
    else if (it.n === 'equation') { a.k = 'eq'; const s = kid(it, 'script'); a.text = s ? unxml(x.slice(s.is, s.ie)).trim() : ''; }
    else if (it.n === 'autoNum') { const f = kid(it, 'autoNumFormat'); Object.assign(a, { k: 'num', of: WHAT[attr(it, 'numType')] || 'page', no: num(it, 'num', 1), form: form(attr(f, 'type')), pre: attr(f, 'prefixChar'), post: attr(f, 'suffixChar'), sup: attr(f, 'supscript') === '1' }); a.text = counted(a.no, a.form); }
    else if (it.n === 'newNum') a.start = { of: WHAT[attr(it, 'numType')] || 'page', no: num(it, 'num', 1) };
    else if (it.n === 'pageNum') a.pages = { pos: attr(it, 'pos'), form: form(attr(it, 'formatType')), side: attr(it, 'sideChar') };
    else if (it.n === 'colPr') a.cols = num(it, 'colCount', 1);
    else if (it.n === 'dutmal') { a.k = 'eq'; const s = kid(it, 'mainText'); a.text = s ? unxml(x.slice(s.is, s.ie)) : ''; }
    else if (SHAPE.test(it.n)) { a.k = 'box'; size(a, it); a.img = attr(deep(it, 'img'), 'binaryItemIDRef'); }
    else if (it.n === 'secPr') a.sec = it;
    else if (it.n === 'header' || it.n === 'footer' || it.n === 'hiddenComment') { a.off = true; if (it.n !== 'hiddenComment') { a.foot = it.n === 'footer'; a.on = attr(it, 'applyPageType').toLowerCase() || 'both'; } }
    const l = sub(it); if (l.length) a.lists = l;
    return a;
  };
  const size = (a, it) => { const z = kid(it, 'sz'); a.w = num(z, 'width'); a.h = num(z, 'height'); a.inline = attr(kid(it, 'pos'), 'treatAsChar') === '1'; a.flow = { TOP_AND_BOTTOM: 'block', BEHIND_TEXT: 'behind', IN_FRONT_OF_TEXT: 'front' }[attr(it, 'textWrap')] || 'beside'; };
  const table = (t, lists) => {
    const rows = kids(t, 'tr').map((r) => kids(r, 'tc').map((c) => {
      const ad = kid(c, 'cellAddr'), sp = kid(c, 'cellSpan'), z = kid(c, 'cellSz'), l = sub(c)[0] || listOf([], { src: x, s: 0, e: 0 });
      if (l.e) lists.push(l);
      return { list: l, col: num(ad, 'colAddr'), row: num(ad, 'rowAddr'), cs: num(sp, 'colSpan', 1), rs: num(sp, 'rowSpan', 1), w: num(z, 'width'), h: num(z, 'height'), bid: attr(c, 'borderFillIDRef'), va: attr(l.node, 'vertAlign'), node: c };
    }));
    return { rows, cols: num(t, 'colCnt'), w: num(kid(t, 'sz'), 'width') };
  };
  function one(node) {
    const p = para({ src: x, s: node.s, e: node.e, a: node.a, tag: /^<([^\s>/]+)/.exec(x.slice(node.s, node.s + 40))[1], pid: attr(node, 'paraPrIDRef'), sid: attr(node, 'styleIDRef'), brk: attr(node, 'pageBreak') === '1', rest: [] });
    const c = [], idx = new Map(); let pos = 0, seg = null;
    const put = (ch, ref, a = null, n = 1) => { idx.set(pos, c.length); pos += n; c.push(ch); p.ch.push(ref); p.at.push(a); };
    for (const r of node.k) {
      if (r.n === 'linesegarray') { p.seg = [r.s, r.e]; seg = r; continue; }
      if (r.n !== 'run') { if (r.n !== '#') p.rest.push([r.s, r.e]); continue; }
      const ref = doc.shape(r.a); p.end = ref;
      for (const q of r.k) {
        if (q.n === '#') continue;
        if (q.n !== 't') { put(OBJ, ref, atom(q), 8); continue; }
        for (const w of q.k) {
          if (w.n === '#') { for (const ch of (w.cdata ? x.slice(w.s, w.e) : unxml(x.slice(w.s, w.e))).replace(/[\r\n\ufffc]/g, '').split('')) put(ch, ref); continue; }
          const ch = { tab: '\t', lineBreak: '\n', nbSpace: '\u00a0', fwSpace: '\u2007', hyphen: '-' }[w.n];
          put(ch || OBJ, ref, { k: ch ? 'ch' : 'hid', t: true, src: x, s: w.s, e: w.e }, w.n === 'tab' || w.n === 'titleMark' ? 8 : ch ? 1 : 0);
        }
      }
    }
    p.c = c.join('');
    if (!p.end) p.end = doc.shape(' charPrIDRef="0"');
    p.dirty = doc.made(p);
    if (seg && !p.dirty) p.lines = linesOf(kids(seg, 'lineseg').map((l) => ['textpos', 'vertpos', 'vertsize', 'textheight', 'baseline', 'spacing', 'horzpos', 'horzsize', 'flags'].map((k) => num(l, k))), idx, p.c.length);
    return p;
  }
  return { one, atom, paras };
}
// 한글's own lines of a paragraph: { at: the place in p.c where it begins, y, h, th, base, gap, x, w (1/100 pt), page, col }
function linesOf(rows, idx, n) {
  const near = (t) => { while (t > 0 && !idx.has(t)) t--; return idx.get(t) ?? n; };
  return rows.length ? rows.map(([t, y, h, th, base, gap, x, w, flag]) => ({ at: near(t), y, h, th, base, gap, x, w, page: !!(flag & 1), col: !!(flag & 2) })) : null;
}
function hwpxSection(x, doc) {
  const root = parseXml(x), sec = root.k.find((n) => n.n !== '#'), top = kids(sec, 'p');
  if (!top.length) return { x, list: listOf([], { src: x, s: 0, e: 0 }), page: {}, outline: '', note: {} };
  const list = listOf(hwpxReader(x, doc).paras(top), { src: x, s: top[0].s, e: top[top.length - 1].e });
  const pr = list.paras.flatMap((p) => p.at).find((a) => a && a.sec)?.sec, pg = kid(pr, 'pagePr'), mg = kid(pg, 'margin');
  const note = (n) => { const q = kid(pr, n), f = kid(q, 'autoNumFormat'), m = kid(q, 'numbering'); return { form: form(attr(f, 'type')), pre: attr(f, 'prefixChar'), post: q ? attr(f, 'suffixChar') : ')', start: num(m, 'newNum', 1), each: { ON_SECTION: 'section', ON_PAGE: 'page' }[attr(m, 'type')] || '' }; };
  return { x, list, outline: attr(pr, 'outlineShapeIDRef'), start: num(kid(pr, 'startNum'), 'page'), note: { fn: note('footNotePr'), en: note('endNotePr') },
    page: { w: num(pg, 'width'), h: num(pg, 'height'), l: num(mg, 'left'), r: num(mg, 'right'), t: num(mg, 'top'), b: num(mg, 'bottom'), hd: num(mg, 'header'), ft: num(mg, 'footer'), land: attr(pg, 'landscape') === 'NARROWLY' } };
}
const SAME = { char: (id) => id, para: (id) => id };
const raised = (was, c) => [c.sup ?? (was.sup && !c.sub), c.sub ?? (was.sub && !c.sup)];   // (one or the other, never both)
const ROW = 282;   // the least height of a table's row; 한글 makes it as tall as its text
const TAB = 4000;   // how wide a tab is said to be until 한글 lays the line out
const spread = (w, n) => Array.from({ length: n }, (_, i) => Math.floor(w * (i + 1) / n) - Math.floor(w * i / n));
const emptied = (p) => anew(p, { k: ++seq, fresh: true, brk: false, c: '', ch: [], at: [], tags: [], end: p.ch[0] || p.end });
// as: the ids of shapes made here as the file will have them
function hwpxWriter(as = SAME) {
  // a stretch of the text with its lists written in place, and the layout 한글 kept for its lines (now untrue) left out
  const stretch = (x, s, e, lists, seg) => {
    let out = '', at = s;
    const cuts = [...(lists || []).map((l) => [l.s, l.e, l]), ...(seg ? [[seg[0], seg[1], null]] : [])].sort((a, b) => a[0] - b[0]);
    for (const [a, b, l] of cuts) { out += x.slice(at, a) + (l ? list(l) : ''); at = b; }
    return out + x.slice(at, e);
  };
  const atom = (a) => stretch(a.src, a.s, a.e, a.lists);
  const list = (l) => (dirtyList(l) ? l.paras.map(one).join('') : l.src.slice(l.s, l.e));
  function one(p) {
    if (!dirtyPara(p)) return p.src.slice(p.s, p.e);
    if (!p.dirty) return stretch(p.src, p.s, p.e, p.at.flatMap((a) => (a && a.lists) || []), p.seg);
    const ns = p.tag.replace(/[^:]*$/, '');
    let a = withAttr(withAttr(p.a, 'paraPrIDRef', as.para(p.pid)), 'pageBreak', p.brk ? 1 : 0), out = '';
    if (p.fresh) a = a.replace(/(\s)(id)="[^"]*"/, (m, s, k) => `${s}${k}="${any()}"`).replace(/columnBreak="1"/g, 'columnBreak="0"');
    for (let i = 0; i < p.c.length || (!p.c.length && i === 0);) {
      const ref = p.ch[i] || p.end; let run = '', t = null;
      const flush = () => { if (t !== null) run += `<${ns}t>${t}</${ns}t>`; t = null; };
      for (; i < p.c.length && p.ch[i] === ref; i++) {
        const q = p.at[i], ch = p.c[i];
        if (q && !q.t) { flush(); run += atom(q); }
        else t = (t || '') + (q ? q.src.slice(q.s, q.e) : ch === '\t' ? `<${ns}tab width="${TAB}" leader="0" type="1"/>` : ch === '\n' ? `<${ns}lineBreak/>` : toxml(ch));
      }
      flush();
      out += `<${ns}run${withAttr(ref.a, 'charPrIDRef', as.char(ref.id))}>${run || `<${ns}t/>`}</${ns}run>`;
      if (!p.c.length) break;
    }
    return `<${p.tag}${a}>${out}${p.fresh ? '' : p.rest.map(([s, e]) => p.src.slice(s, e)).join('')}</${p.tag}>`;
  }
  return { one, atom, list };
}

const LINE = { SOLID: 'solid', DASH: 'dashed', DOT: 'dotted', DASH_DOT: 'dashed', DASH_DOT_DOT: 'dashed', LONG_DASH: 'dashed', CIRCLE: 'dotted', DOUBLE_SLIM: 'double', SLIM_THICK: 'double', THICK_SLIM: 'double', SLIM_THICK_SLIM: 'double' };
const ALIGN = ['justify', 'left', 'right', 'center', 'justify', 'justify'];

const LANGS = ['HANGUL', 'LATIN', 'HANJA', 'JAPANESE', 'OTHER', 'SYMBOL', 'USER'];
const CHAR_PARTS = ['fontRef', 'ratio', 'spacing', 'relSz', 'offset', 'italic', 'bold', 'underline', 'strikeout', 'outline', 'shadow', 'emboss', 'engrave', 'supscript', 'subscript'];   // (the order the format holds them to)
const DRAWN = /^(?:SOLID|DASH|DOT|DASH_DOT|DASH_DOT_DOT|LONG_DASH|CIRCLE|DOUBLE_SLIM|SLIM_THICK|THICK_SLIM|SLIM_THICK_SLIM|WAVE|DOUBLE_?WAVE)$/;   // (한글 draws no 3D line through letters: files carry that name where nothing shows)
const SUBLIST = ' id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="TOP" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0"';
// a text with some of its stretches replaced: [[from, to, what]]
const patch = (x, s, e, cuts) => { let out = '', at = s; for (const [a, b, w] of cuts.sort((p, q) => p[0] - q[0])) { out += x.slice(at, a) + w; at = b; } return out + x.slice(at, e); };
const retag = (x, node, set) => { let a = node.a; for (const [k, v] of Object.entries(set)) a = withAttr(a, k, v); const open = x.slice(node.s, node.is); return [node.s, node.is, /^<[^\s>/]+/.exec(open)[0] + a + (/\/\s*>$/.test(open) ? '/>' : '>')]; };

async function openHwpx(bytes) {
  const zip = readZip(bytes), byName = new Map(zip.map((e) => [e.name, e]));
  const text = async (n) => (byName.has(n) ? utf8.decode(await unpack(byName.get(n))) : '');
  const manifest = await text('META-INF/manifest.xml');
  if (/encryption-data/.test(manifest)) fail('암호가 걸린 한글 파일입니다. 한글에서 암호를 푼 뒤 올리세요.');
  const names = zip.map((e) => e.name).filter((n) => /^Contents\/section\d+\.xml$/i.test(n)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  if (!names.length) fail('본문이 없는 한글 파일입니다');
  const refs = new Map(), fresh = { char: new Map(), para: new Map(), border: new Map() }, sections = [];
  const doc = { shape: (a) => { let r = refs.get(a); if (!r) refs.set(a, r = { a, id: (/charPrIDRef\s*=\s*"([^"]*)"/.exec(a) || [])[1] || '0' }); return r; },
    made: (p) => (fresh.char.size || fresh.para.size) && (fresh.para.has(p.pid) || fresh.char.has(p.end.id) || p.ch.some((r) => fresh.char.has(r.id))) || false };
  for (const name of names) sections.push({ name, ...hwpxSection(await text(name), doc) });
  const headText = await text('Contents/header.xml'), head = parseXml(headText), items = new Map(), of = (n) => n.src ?? headText;
  const hpf = parseXml(await text('Contents/content.hpf'));
  for (const it of kids(deep(hpf, 'manifest'), 'item')) items.set(attr(it, 'id'), attr(it, 'href'));
  const by = (wrap, name) => { const m = new Map(); for (const n of kids(deep(head, wrap), name)) m.set(attr(n, 'id'), n); return m; };
  const chars = by('charProperties', 'charPr'), prs = by('paraProperties', 'paraPr'), fills = by('borderFills', 'borderFill'), nums = by('numberings', 'numbering'), buls = by('bullets', 'bullet');
  const faces = LANGS.map((L) => kids(deep(head, 'fontfaces'), 'fontface').find((f) => attr(f, 'lang') === L)), faceId = (i, name) => { const f = kids(faces[i], 'font').find((q) => attr(q, 'face') === name); return f && attr(f, 'id'); };
  const fonts = new Map(); for (const f of kids(faces[0], 'font')) fonts.set(attr(f, 'id'), attr(f, 'face'));
  // (margins and headings may stand in a switch: a form for newer 한글, in 1/100 pt, and one for older, in halves of that)
  const forms = (n, name) => [n, ...kids(n, 'switch').flatMap((s) => s.k)].filter((q) => kid(q, name)), per = (q) => (q.n === 'case' ? 100 : 200);
  const make = {
    char: (id) => { const n = chars.get(id); if (!n) return {}; const u = attr(kid(n, 'underline'), 'type'), s = attr(kid(n, 'strikeout'), 'shape'), sh = color(attr(n, 'shadeColor')); return { size: num(n, 'height', 1000) / 100, color: color(attr(n, 'textColor')), font: n.face || fonts.get(attr(kid(n, 'fontRef'), 'hangul')) || '', b: !!kid(n, 'bold'), i: !!kid(n, 'italic'), u: u === 'BOTTOM', s: DRAWN.test(s), sup: !!kid(n, 'supscript'), sub: !!kid(n, 'subscript'), shade: sh, sp: num(kid(n, 'spacing'), 'hangul') }; },
    para: (id) => {
      const n = prs.get(id); if (!n) return {};
      const from = forms(n, 'margin')[0] || n, unit = per(from);
      const mg = kid(from, 'margin'), v = (k) => num(kid(mg, k), 'value') / unit, ls = kid(from, 'lineSpacing'), h = kid(forms(n, 'heading')[0], 'heading');
      return { align: { LEFT: 'left', RIGHT: 'right', CENTER: 'center' }[attr(kid(n, 'align'), 'horizontal')] || 'justify', indent: v('intent'), left: v('left'), right: v('right'), prev: v('prev'), next: v('next'),
        lh: attr(ls, 'type') === 'PERCENT' ? num(ls, 'value', 160) / 100 : { pt: num(ls, 'value') / unit, fixed: attr(ls, 'type') === 'FIXED' },
        head: { OUTLINE: 1, NUMBER: 2, BULLET: 3 }[attr(h, 'type')] || 0, num: attr(h, 'idRef'), level: num(h, 'level') };
    },
    border: (id) => { const n = fills.get(id); if (!n) return {}; const l = (k) => { const b = kid(n, k), t = LINE[attr(b, 'type')]; return t ? { t, w: parseFloat(attr(b, 'width')) || 0.12, c: color(attr(b, 'color')) } : null; }; return { l: l('leftBorder'), r: l('rightBorder'), t: l('topBorder'), b: l('bottomBorder'), fill: color(attr(deep(n, 'winBrush'), 'faceColor')) }; },
    numbering: (id) => { const n = nums.get(id); return n ? kids(n, 'paraHead').map((h) => ({ start: num(h, 'start', 1), form: form(attr(h, 'numFormat')), text: h.k.filter((q) => q.n === '#').map((q) => unxml(headText.slice(q.s, q.e))).join('') })) : null; },
    bullet: (id) => attr(buls.get(id), 'char') || '•',
  };
  const image = async (ref) => { const e = byName.get(items.get(ref)) || zip.find((z) => z.name.startsWith('BinData/' + ref + '.')); return e ? { name: e.name, bytes: await unpack(e) } : null; };

  const stores = { char: chars, para: prs, border: fills }, next = {};
  const read = (x) => hwpxReader(x, doc).atom(parseXml(x).k[0]);
  const bank = {
    ids: (kind) => [...stores[kind].keys()],
    key: (kind, id) => { const n = stores[kind].get(id), x = of(n); return patch(x, n.s, n.e, [retag(x, n, { id: '' })]) + '|' + (n.face || ''); },
    // a shape as it would be with the change: its XML with no id, and a face the file's lists do not hold yet
    char(id, c) {
      const n = chars.get(id); if (!n) return null;
      const x = of(n), ns = /^<([^\s>/]*:)?/.exec(x.slice(n.s, n.is))[1] || ''; let a = withAttr(n.a, 'id', ''), face = n.face || '', parts = n.k.filter((q) => q.n !== '#').map((q) => [q.n, x.slice(q.s, q.e)]);
      const put = (name, on, at = '') => { parts = parts.filter((q) => q[0] !== name); if (on) parts.push([name, `<${ns}${name}${at}/>`]); };
      if (c.size) a = withAttr(a, 'height', Math.round(c.size * 100));
      if (c.color) a = withAttr(a, 'textColor', c.color.toUpperCase());
      if (c.shade !== undefined) a = withAttr(a, 'shadeColor', c.shade ? c.shade.toUpperCase() : 'none');
      if (c.i !== undefined) put('italic', c.i); if (c.b !== undefined) put('bold', c.b);
      const line = (name, k, v, off) => { const q = kid(n, name), at = q ? q.a : ' color="#000000"', sh = attr(q, 'shape'); put(name, true, withAttr(withAttr(at, 'shape', v && !DRAWN.test(sh) ? 'SOLID' : sh || 'SOLID'), k, v || off)); };
      if (c.u !== undefined && c.u !== make.char(id).u) line('underline', 'type', c.u && 'BOTTOM', 'NONE');
      if (c.s !== undefined && c.s !== make.char(id).s) line('strikeout', 'shape', c.s && 'SOLID', 'NONE');
      const [sup, sub] = raised(make.char(id), c); put('supscript', sup); put('subscript', sub);
      if (c.font) { const ids = LANGS.map((L, i) => faceId(i, c.font)); face = ids.every(Boolean) ? '' : c.font; if (!face) put('fontRef', true, LANGS.map((L, i) => ` ${L.toLowerCase()}="${ids[i]}"`).join('')); }
      const rank = (q) => (CHAR_PARTS.indexOf(q[0]) + 1 || 99); parts.sort((p, q) => rank(p) - rank(q));
      return { raw: `<${ns}charPr${a}>${parts.map((q) => q[1]).join('')}</${ns}charPr>`, face };
    },
    para(id, c) {
      const n = prs.get(id); if (!n) return null;
      const x = of(n), cuts = [retag(x, n, { id: '' })], al = kid(n, 'align');
      if (c.align && al) cuts.push(retag(x, al, { horizontal: c.align.toUpperCase() }));
      for (const q of forms(n, 'margin')) {
        for (const [k, name] of [['left', 'left'], ['right', 'right'], ['indent', 'intent'], ['prev', 'prev'], ['next', 'next']]) { const m = kid(kid(q, 'margin'), name); if (c[k] !== undefined && m) cuts.push(retag(x, m, { value: Math.round(c[k] * per(q)), unit: 'HWPUNIT' })); }
        const ls = kid(q, 'lineSpacing'); if (c.lh && ls) cuts.push(retag(x, ls, { type: 'PERCENT', value: Math.round(c.lh * 100) }));
      }
      if (c.head === 0) for (const q of forms(n, 'heading')) cuts.push(retag(x, kid(q, 'heading'), { type: 'NONE', idRef: 0, level: 0 }));
      return { raw: patch(x, n.s, n.e, cuts), face: '' };
    },
    border: () => ({ raw: '<hh:borderFill id="" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/>' + ['left', 'right', 'top', 'bottom'].map((k) => `<hh:${k}Border type="SOLID" width="0.12 mm" color="#000000"/>`).join('') + '<hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/></hh:borderFill>', face: '' }),
    add(kind, { raw, face }) {
      next[kind] ??= Math.max(-1, ...[...stores[kind].keys()].map(Number).filter(Number.isFinite)) + 1;
      const id = String(next[kind]++), n = parseXml(raw).k[0]; n.src = raw; n.face = face; stores[kind].set(id, n); fresh[kind].set(id, { raw, face }); return id;
    },
  };
  // the header with the shapes in use put after the file's own, and the ids they have there
  const header = (used) => {
    const cuts = [], as = { char: new Map(), para: new Map() }, added = LANGS.map(() => []);
    const fontRef = (face) => LANGS.map((L, i) => { let id = faceId(i, face); if (id === undefined && faces[i]) { let k = added[i].indexOf(face); if (k < 0) k = added[i].push(face) - 1; id = Math.max(-1, ...kids(faces[i], 'font').map((f) => num(f, 'id'))) + 1 + k; } return ` ${L.toLowerCase()}="${id ?? 0}"`; }).join('');
    for (const [kind, wrap] of [['char', 'charProperties'], ['para', 'paraProperties'], ['border', 'borderFills']]) {
      const ids = [...fresh[kind].keys()].filter((id) => used[kind].has(id)), w = deep(head, wrap); if (!ids.length) continue;
      const first = next[kind] - fresh[kind].size;
      cuts.push(retag(headText, w, { itemCnt: num(w, 'itemCnt', stores[kind].size - fresh[kind].size) + ids.length }), [w.ie, w.ie, ids.map((id, i) => { const { raw, face } = fresh[kind].get(id); if (kind !== 'border') as[kind].set(id, String(first + i)); const x = raw.replace(/(\sid=)""/, `$1"${first + i}"`); return face ? x.replace(/<([^\s>/]*:)?fontRef[^>]*>/, (m, ns = '') => `<${ns}fontRef${fontRef(face)}/>`) : x; }).join('')]);
    }
    added.forEach((list, i) => { if (!list.length) return; const w = faces[i], from = Math.max(-1, ...kids(w, 'font').map((f) => num(f, 'id'))) + 1; cuts.push(retag(headText, w, { fontCnt: num(w, 'fontCnt', kids(w, 'font').length) + list.length }), [w.ie, w.ie, list.map((f, k) => `<hh:font id="${from + k}" face="${quoted(f)}" type="TTF" isEmbedded="0"/>`).join('')]); });
    return { text: cuts.length ? patch(headText, 0, headText.length, cuts) : '', as: { char: (id) => as.char.get(id) ?? id, para: (id) => as.para.get(id) ?? id } };
  };

  const build = {
    ref: (like, id) => doc.shape(withAttr(like.a, 'charPrIDRef', id)),
    style: (names) => { const s = kids(deep(head, 'styles'), 'style').find((q) => names.includes(attr(q, 'name')) || names.includes(attr(q, 'engName'))); return s ? { sid: attr(s, 'id'), pid: attr(s, 'paraPrIDRef'), cid: attr(s, 'charPrIDRef') } : null; },
    copy: (a) => { const x = hwpxWriter().atom(a), own = (m, k) => `${k}"${any()}"`; return read(x.replace(/(\sinst[iI]d=)"[^"]*"/g, own).replace(/<(?:[\w.-]+:)?(\w+)\s[^>]*>/g, (m, n) => (n === 'tbl' || n === 'equation' || PIC.test(n) || SHAPE.test(n) ? m.replace(/(\sid=)"[1-9]\d*"/, own) : m))); },   // (its own numbers, and those of what stands in it, given anew)
    auto(p, end, no, f) { const ns = p.tag.replace(/[^:]*$/, ''); return read(`<${ns}ctrl><${ns}autoNum num="${no}" numType="${end ? 'ENDNOTE' : 'FOOTNOTE'}"><${ns}autoNumFormat type="${FORMS[f.form]}" userChar="" prefixChar="${quoted(f.pre)}" suffixChar="${quoted(f.post)}" supscript="0"/></${ns}autoNum></${ns}ctrl>`); },
    note(p, q, { end, no, f, old }) {
      const ns = p.tag.replace(/[^:]*$/, ''), name = ns + (end ? 'endNote' : 'footNote'), side = (k, v) => (v ? ` ${k}="${v.charCodeAt(0)}"` : '');
      const a = old ? withAttr(withAttr(old.node.a, 'number', no), 'instId', any()) : ` number="${no}"${side('prefixChar', f.pre)}${side('suffixChar', f.post)} instId="${any()}"`;
      return read(`<${ns}ctrl><${name}${a}><${ns}subList${old ? old.lists[0].node.a : SUBLIST}>${hwpxWriter().one(q)}</${ns}subList></${name}></${ns}ctrl>`);
    },
    table(p, q, { rows, cols, w, bid }) {
      const ns = p.tag.replace(/[^:]*$/, ''), side = 'left="510" right="510" top="141" bottom="141"', W = spread(w, cols), wr = hwpxWriter();
      const cell = (r, c) => `<${ns}tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${bid}"><${ns}subList${SUBLIST.replace('TOP', 'CENTER')}>${wr.one(q)}</${ns}subList><${ns}cellAddr colAddr="${c}" rowAddr="${r}"/><${ns}cellSpan colSpan="1" rowSpan="1"/><${ns}cellSz width="${W[c]}" height="${ROW}"/><${ns}cellMargin ${side}/></${ns}tc>`;
      return read(`<${ns}tbl id="${any()}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rows}" colCnt="${cols}" cellSpacing="0" borderFillIDRef="${bid}" noAdjust="0"><${ns}sz width="${w}" widthRelTo="ABSOLUTE" height="${rows * ROW}" heightRelTo="ABSOLUTE" protect="0"/><${ns}pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><${ns}outMargin left="283" right="283" top="283" bottom="283"/><${ns}inMargin ${side}/>`
        + Array.from({ length: rows }, (_, r) => `<${ns}tr>${Array.from({ length: cols }, (_, c) => cell(r, c)).join('')}</${ns}tr>`).join('') + `</${ns}tbl>`);
    },
    regular: (a) => !kid(a.node, 'cellzoneList') && a.table.rows.flat().every((c) => c.list.paras.length),   // (nothing in it that this does not know)
    regrid(a, plan) {   // the same table with its cells laid out by the plan
      const x = hwpxWriter().atom(a), t = read(x), n = t.node, trs = kids(n, 'tr'), old = t.table.rows.flat();
      const cell = ({ from, blank, ...c }) => {
        const o = old[from], q = o.node, cuts = [retag(x, kid(q, 'cellAddr'), { colAddr: c.col, rowAddr: c.row }), retag(x, kid(q, 'cellSpan'), { colSpan: c.cs, rowSpan: c.rs }), retag(x, kid(q, 'cellSz'), { width: c.w, height: c.h })];
        if (blank) cuts.push([o.list.s, o.list.e, hwpxWriter().one(emptied(o.list.paras[0]))], retag(x, q, { name: '' }));
        return patch(x, q.s, q.e, cuts);
      };
      const sz = kid(n, 'sz'), open = x.slice(trs[0].s, trs[0].is), body = Array.from({ length: plan.rows }, (_, r) => open + plan.cells.filter((c) => c.row === r).map(cell).join('') + `</${open.slice(1).match(/^[^\s>/]+/)[0]}>`).join('');
      return read(patch(x, n.s, n.e, [retag(x, n, { rowCnt: plan.rows, colCnt: plan.cols }), ...(sz ? [retag(x, sz, { width: plan.w, height: plan.h })] : []), [trs[0].s, trs[trs.length - 1].e, body]]));
    },
  };
  return finish({ kind: 'hwpx', sections, fonts: [...new Set(fonts.values())], make, image, bank, build, fresh, async write(preview, used, renumber) {
    const { text: headed, as } = header(used), put = new Map(), w = hwpxWriter(as);
    if (headed) put.set('Contents/header.xml', enc.encode(headed));
    sections.forEach((s, i) => {
      if (!dirtyList(s.list) && !renumber[i]) return;
      let x = s.x.slice(0, s.list.s) + w.list(s.list) + s.x.slice(s.list.e);
      if (renumber[i]) {
        const at = { fn: renumber[i].fn, en: renumber[i].en }; let now = {};
        x = x.replace(/<(?:[\w.-]+:)?(footNote|endNote|autoNum)\b[^>]*>/g, (m, name) => {
          if (name !== 'autoNum') { const k = name === 'endNote' ? 'en' : 'fn'; if (at[k] === null) { now = {}; return m; } now = { [k]: at[k]++ }; return m.replace(/(\snumber=)"[^"]*"/, `$1"${now[k]}"`); }
          const no = now[WHAT[(/\snumType="([^"]*)"/.exec(m) || [])[1]]]; return no === undefined ? m : m.replace(/(\snum=)"[^"]*"/, `$1"${no}"`);
        });
      }
      put.set(s.name, enc.encode(x));
    });
    if (byName.has('Preview/PrvText.txt')) put.set('Preview/PrvText.txt', enc.encode(preview));
    const out = [];
    for (const e of zip) {
      const b = put.get(e.name);
      if (!b) { out.push(e); continue; }
      const data = await deflate(b);
      out.push({ ...e, method: 8, crc: crc32(b), full: b.length, data });
    }
    return writeZip(out);
  } });
}

/* ================= HWP 5: a compound file of records ================= */
const FREE = 0xffffffff, LAST = 0xfffffffe, FATS = 0xfffffffd, DIFS = 0xfffffffc;
function readCompound(b) {
  const size = 1 << u16(b, 30), mini = 1 << u16(b, 32), cut = u32(b, 56), at = (i) => (i + 1) * size, per = size / 4;
  if (size !== 512 && size !== 4096) fail('열 수 없는 한글 파일입니다');
  const dif = []; for (let i = 0; i < 109; i++) dif.push(u32(b, 76 + i * 4));
  for (let s = u32(b, 68), n = u32(b, 72); n-- > 0 && s < DIFS;) { for (let i = 0; i < per - 1; i++) dif.push(u32(b, at(s) + i * 4)); s = u32(b, at(s) + (per - 1) * 4); }
  const table = (sectors) => { const out = []; for (const s of sectors) for (let i = 0; i < per; i++) out.push(at(s) + i * 4 + 4 <= b.length ? u32(b, at(s) + i * 4) : FREE); return out; };
  const fat = table(dif.slice(0, u32(b, 44)).filter((s) => s < DIFS));
  const chain = (s, t) => { const out = []; for (; s < DIFS && s < t.length && out.length <= t.length; s = t[s]) out.push(s); return out; };
  const take = (sectors, from, unit, n) => { const out = new Uint8Array(n); let k = 0; for (const s of sectors) { if (k >= n) break; const q = from(s, Math.min(unit, n - k)); out.set(q, k); k += unit; } return out; };
  const big = (s, n) => take(chain(s, fat), (i, m) => b.subarray(at(i), at(i) + m), size, n);
  const ds = chain(u32(b, 48), fat), dir = big(u32(b, 48), ds.length * size), miniFat = table(chain(u32(b, 60), fat)), root = big(u32(dir, 116), u32(dir, 120)), list = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const type = dir[o + 66], n = u32(dir, o + 120), s = u32(dir, o + 116);
    if (type === 2 && n > b.length) fail('열 수 없는 한글 파일입니다');
    list.push({ name: utf16.decode(dir.subarray(o, o + Math.max(0, u16(dir, o + 64) - 2))), type, raw: dir.slice(o, o + 128), left: u32(dir, o + 68), right: u32(dir, o + 72), child: u32(dir, o + 76),
      data: type === 2 ? (n >= cut ? big(s, n) : take(chain(s, miniFat), (i, m) => root.subarray(i * mini, i * mini + m), mini, n)) : null });
  }
  const under = (i) => { const out = [], st = [list[i]?.child]; while (st.length && out.length < list.length) { const k = st.pop(), e = list[k]; if (!e) continue; out.push(k); st.push(e.left, e.right); } return out; };
  const find = (path) => { let i = 0; for (const part of path.split('/')) { i = under(i).find((k) => list[k].name === part); if (i === undefined) return null; } return list[i]; };
  return { list, find, under: (path) => { const e = find(path); return e ? under(list.indexOf(e)).map((k) => list[k]) : []; } };
}
function writeCompound(list) {   // the same directory, name by name; the streams laid out anew
  const S = 512, M = 64, CUT = 4096, up = (n, d) => Math.ceil(n / d);
  const body = [], fat = [], miniFat = [], minis = [];
  const lay = (data) => { if (!data.length) return LAST; const s = fat.length, n = up(data.length, S), pad = new Uint8Array(n * S); pad.set(data); body.push(pad); for (let i = 1; i < n; i++) fat.push(s + i); fat.push(LAST); return s; };
  const dir = list.map((e) => e.raw.slice());
  const set = (i, s, n) => { const v = new DataView(dir[i].buffer); v.setUint32(116, s, true); v.setUint32(120, n, true); v.setUint32(124, 0, true); };
  list.forEach((e, i) => {
    if (e.type !== 2) return;
    if (e.data.length >= CUT) { set(i, lay(e.data), e.data.length); return; }
    if (!e.data.length) { set(i, LAST, 0); return; }
    const s = miniFat.length, n = up(e.data.length, M), pad = new Uint8Array(n * M); pad.set(e.data); minis.push(pad);
    for (let k = 1; k < n; k++) miniFat.push(s + k); miniFat.push(LAST); set(i, s, e.data.length);
  });
  const ms = join(minis); set(0, lay(ms), ms.length);
  const words = (a, fill = FREE) => { const n = up(a.length, S / 4) * (S / 4), v = new DataView(new ArrayBuffer(n * 4)); for (let i = 0; i < n; i++) v.setUint32(i * 4, i < a.length ? a[i] : fill, true); return new Uint8Array(v.buffer); };
  const mf = lay(words(miniFat)), nmf = up(miniFat.length, S / 4), ds = lay(join(dir));
  let nf = 0, nd = 0;
  for (;;) { const f = up(fat.length + nf + nd, S / 4), d = f > 109 ? up(f - 109, S / 4 - 1) : 0; if (f === nf && d === nd) break; nf = f; nd = d; }
  const f0 = fat.length, fs = Array.from({ length: nf }, (_, i) => f0 + i), d0 = f0 + nf;
  for (let i = 0; i < nf; i++) fat.push(FATS); for (let i = 0; i < nd; i++) fat.push(DIFS);
  body.push(words(fat));
  for (let i = 0; i < nd; i++) { const a = fs.slice(109 + i * 127, 109 + (i + 1) * 127); while (a.length < 127) a.push(FREE); a.push(i + 1 < nd ? d0 + i + 1 : LAST); body.push(words(a)); }
  const h = new Uint8Array(S), v = new DataView(h.buffer);
  h.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]); v.setUint16(24, 0x3e, true); v.setUint16(26, 3, true); v.setUint16(28, 0xfffe, true); v.setUint16(30, 9, true); v.setUint16(32, 6, true);
  v.setUint32(44, nf, true); v.setUint32(48, ds, true); v.setUint32(56, CUT, true); v.setUint32(60, mf, true); v.setUint32(64, nmf, true); v.setUint32(68, nd ? d0 : LAST, true); v.setUint32(72, nd, true);
  for (let i = 0; i < 109; i++) v.setUint32(76 + i * 4, i < nf ? fs[i] : FREE, true);
  return join([h, ...body]);
}
const T = { STYLE: 26, FNOTE: 74, FACE: 19, BORDER: 20, CHAR: 21, NUM: 23, BULLET: 24, PARA: 25, BIN: 18, MAP: 17, P: 66, TEXT: 67, SHAPES: 68, SEG: 69, RANGE: 70, CTRL: 71, LIST: 72, PAGE: 73, COMP: 76, TABLE: 77, PIC: 85, EQ: 88 };
function records(b) {   // { tag, level, d: data, s, e: where it lies, k: the records under it }
  const root = { level: -1, k: [] }, st = [root];
  for (let p = 0; p + 4 <= b.length;) {
    const s = p, h = u32(b, p); let n = h >>> 20; p += 4;
    if (n === 0xfff) { n = u32(b, p); p += 4; }
    if (p + n > b.length) { if (!(h & 0x3ff)) break; fail('열 수 없는 한글 파일입니다'); }
    const r = { tag: h & 0x3ff, level: h >>> 10 & 0x3ff, d: b.subarray(p, p + n), s, e: p + n, k: [] };
    p += n;
    while (st[st.length - 1].level >= r.level) st.pop();
    st[st.length - 1].k.push(r); st.push(r);
  }
  return root.k;
}
function record(tag, level, d) {
  const big = d.length >= 0xfff, h = new Uint8Array(big ? 8 : 4), v = new DataView(h.buffer);
  v.setUint32(0, (tag | level << 10 | (big ? 0xfff : d.length) << 20) >>> 0, true); if (big) v.setUint32(4, d.length, true);
  return join([h, d]);
}
const WITH = new Set([1, 2, 3, 11, 12, 14, 15, 16, 17, 18, 21, 22, 23]), WIDE = new Set([...WITH, 4, 5, 6, 7, 8, 9, 19, 20]);
const ONE = { 10: '\n', 24: '-', 30: '\u00a0', 31: '\u2007' };
const word = (d, o = 0) => String.fromCharCode(d[o + 3], d[o + 2], d[o + 1], d[o]);
const last = (r) => (r.k.length ? last(r.k[r.k.length - 1]) : r.e);

// (a control's own mark in the text: its code, its name turned about, its code again)
const mark = (code, id) => { const b = new Uint8Array(16); b[0] = b[14] = code; for (let i = 0; i < 4; i++) b[2 + i] = id.charCodeAt(3 - i); return b; };
const room = (n) => { const b = new Uint8Array(n); return [b, new DataView(b.buffer)]; };
// what a stretch of records holds; each thing found remembers the bytes it lies in (src)
function hwpReader(b, doc) {
  const lists = (r, out = []) => {
    for (let i = 0; i < r.k.length; i++) {
      const c = r.k[i];
      if (c.tag === T.LIST) { const ps = []; let j = i + 1; while (j < r.k.length && r.k[j].tag === T.P) ps.push(r.k[j++]); if (ps.length) out.push(listOf(ps.map(one), { src: b, s: ps[0].s, e: last(ps[ps.length - 1]), head: c, level: ps[0].level })); i = j - 1; }
      else if (c.tag !== T.P) lists(c, out);
    }
    return out;
  };
  const atom = (code, raw, r) => {
    const a = { k: 'hid', raw, code };
    if (code === 9) { a.k = 'ch'; return a; }
    if (code === 3 || code === 4) a.field = code === 3 ? 1 : -1;
    if (!r) return a;
    a.src = b; a.rec = r; a.s = r.s; a.e = last(r);
    const id = r.d.length >= 4 ? word(r.d) : '', l = lists(r), sign = (o) => (r.d.length > o + 1 && u16(r.d, o) ? String.fromCharCode(u16(r.d, o)) : '');
    if (l.length) a.lists = l;
    if (id === 'fn  ' || id === 'en  ') { a.k = 'note'; a.end = id === 'en  '; a.no = a.was = r.d.length >= 8 ? u16(r.d, 4) : 0; a.pre = sign(8); a.post = sign(10); }
    else if (id === 'tbl ') {
      a.k = 'table'; const t = under(r, T.TABLE), n = t ? u16(t.d, 4) : 0, cells = l.filter((x) => t && x.s > t.s), rows = Array.from({ length: n }, () => []);
      for (const x of cells) { const d = x.head.d; if (d.length < 34) continue; const c = { list: x, col: u16(d, 8), row: u16(d, 10), cs: u16(d, 12) || 1, rs: u16(d, 14) || 1, w: u32(d, 16), h: u32(d, 20), bid: String(u16(d, 32)), va: ['TOP', 'CENTER', 'BOTTOM'][u32(d, 4) >>> 5 & 3] }; (rows[c.row] || rows[0] || []).push(c); }
      a.cap = l.filter((x) => !t || x.s < t.s); a.table = { rows, cols: t ? u16(t.d, 6) : 0, w: r.d.length >= 20 ? u32(r.d, 16) : 0 };
    } else if (id === 'gso ') {
      const pic = under(r, T.PIC); a.k = pic ? 'pic' : 'box'; if (pic && pic.d.length >= 73) a.img = u16(pic.d, 71);
    } else if (id === 'eqed') { const q = under(r, T.EQ); a.k = 'eq'; a.text = q ? utf16.decode(q.d.subarray(6, 6 + u16(q.d, 4) * 2)).trim() : ''; }
    else if (id === 'atno') { const f = u32(r.d, 4); Object.assign(a, { k: 'num', of: KINDS[f & 15] || 'page', no: u16(r.d, 8), form: f >>> 4 & 255, pre: sign(12), post: sign(14), sup: !!(f >>> 12 & 1) }); a.text = counted(a.no, a.form); }
    else if (id === 'nwno') a.start = { of: KINDS[u32(r.d, 4) & 15] || 'page', no: u16(r.d, 8) };
    else if (id === 'pgnp') { const f = u32(r.d, 4); a.pages = { pos: PLACES[f >>> 8 & 15] || 'NONE', form: f & 255, side: sign(14) }; }
    else if (id === 'cold') a.cols = u16(r.d, 4) >>> 2 & 255 || 1;
    else if (id === 'secd') a.sec = r;
    else if (id === 'head' || id === 'foot' || id === 'tcmt') { a.off = true; if (id !== 'tcmt') { a.foot = id === 'foot'; a.on = ['both', 'even', 'odd'][u32(r.d, 4) & 3] || 'both'; } }
    if ((id === 'tbl ' || id === 'gso ') && r.d.length >= 24) { a.w = u32(r.d, 16); a.h = u32(r.d, 20); a.inline = !!(r.d[4] & 1); a.flow = ['beside', 'block', 'behind', 'front'][u32(r.d, 4) >>> 21 & 7] || 'beside'; }
    return a;
  };
  function one(r) {
    const get = (t) => r.k.find((c) => c.tag === t), tx = get(T.TEXT), cs = get(T.SHAPES), rt = get(T.RANGE), sg = get(T.SEG), d = r.d, ctrls = r.k.filter((c) => c.tag === T.CTRL);
    const p = para({ src: b, s: r.s, e: last(r), head: d, level: r.level, pid: String(u16(d, 8)), sid: String(d[10]), brk: !!(d[11] & 4), rest: r.k.filter((c) => ![T.TEXT, T.SHAPES, T.SEG, T.RANGE, T.CTRL].includes(c.tag)), tags: [], seg: sg });
    const t = tx ? tx.d : new Uint8Array(0), sh = []; let ci = 0, si = 0, c = '';
    for (let o = 0; cs && o + 8 <= cs.d.length; o += 8) sh.push([u32(cs.d, o), doc.shape(u32(cs.d, o + 4))]);
    if (!sh.length) sh.push([0, doc.shape(0)]);
    const idx = new Map();
    for (let o = 0; o + 1 < t.length;) {
      const w = u16(t, o), pos = o / 2; idx.set(pos, c.length);
      while (si + 1 < sh.length && sh[si + 1][0] <= pos) si++;
      p.end = sh[si][1];
      if (w === 13) { o += 2; break; }
      let ch = String.fromCharCode(w), a = null, n = 2;
      if (WIDE.has(w)) { n = 16; ch = w === 9 ? '\t' : OBJ; a = atom(w, t.subarray(o, o + 16), WITH.has(w) ? ctrls[ci++] : null); }
      else if (w < 32) { ch = ONE[w] || OBJ; if (w !== 10) a = { k: ONE[w] ? 'ch' : 'hid', raw: t.subarray(o, o + 2), code: w }; }
      else if (w === 0xfffc) a = { k: 'hid', raw: t.subarray(o, o + 2), code: w };
      c += ch; p.ch.push(sh[si][1]); p.at.push(a); o += n;
    }
    p.c = c; p.extra = ctrls.slice(ci);
    p.end = sh[sh.length - 1][1];
    const near = (pos) => { while (pos > 0 && !idx.has(pos)) pos--; return idx.get(pos) ?? 0; };
    for (let o = 0; rt && o + 12 <= rt.d.length; o += 12) { const e = u32(rt.d, o + 4); p.tags.push([near(u32(rt.d, o)), idx.has(e) ? idx.get(e) : c.length, u32(rt.d, o + 8)]); }
    p.dirty = doc.made(p);
    if (sg && !p.dirty) p.lines = linesOf(Array.from({ length: sg.d.length / 36 | 0 }, (_, i) => Array.from({ length: 9 }, (_, k) => i32(sg.d, i * 36 + k * 4))), idx, c.length);
    return p;
  }
  return { one, atom };
}
const under = (r, tag) => { for (const c of r.k) { if (c.tag === tag) return c; const d = c.tag !== T.P && under(c, tag); if (d) return d; } return null; };
function hwpSection(b, doc) {
  const top = records(b), i0 = top.findIndex((r) => r.tag === T.P), ps = [];
  for (let i = i0; i >= 0 && i < top.length && top[i].tag === T.P; i++) ps.push(top[i]);   // (what follows them, 메모, goes back as it is)
  // a 바탕쪽 for the last page lies under the last paragraph, whichever that is: it is of what follows, not of the paragraph
  if (ps.length) { const under = ps.at(-1).k, n = under.findIndex((r) => r.tag === T.LIST); if (n > 0) under.length = n; }
  const list = ps.length ? listOf(ps.map(hwpReader(b, doc).one), { src: b, s: ps[0].s, e: last(ps[ps.length - 1]), level: 0 }) : listOf([], { src: b, s: 0, e: 0, level: 0 });
  const sec = list.paras.flatMap((p) => p.at).find((a) => a && a.sec)?.sec, pg = sec && under(sec, T.PAGE), v = (i) => (pg ? u32(pg.d, i * 4) : 0);
  const notes = sec ? sec.k.filter((r) => r.tag === T.FNOTE) : [], note = (r) => { if (!r || r.d.length < 12) return { form: 0, pre: '', post: ')', start: 1, each: '' }; const f = u32(r.d, 0), s = (o) => (u16(r.d, o) ? String.fromCharCode(u16(r.d, o)) : ''); return { form: f & 255, pre: s(6), post: s(8), start: u16(r.d, 10) || 1, each: ['', 'section', 'page'][f >>> 10 & 3] || '' }; };
  return { b, list, outline: sec && sec.d.length >= 20 ? String(u16(sec.d, 18)) : '', start: sec && sec.d.length >= 22 ? u16(sec.d, 20) : 0, note: { fn: note(notes[0]), en: note(notes[1]) },
    page: { w: v(0), h: v(1), l: v(2), r: v(3), t: v(4), b: v(5), hd: v(6), ft: v(7), land: pg && pg.d.length >= 40 ? !!(u32(pg.d, 36) & 1) : false } };
}
const lift = (b, up) => { const out = b.slice(), v = new DataView(out.buffer); for (let p = 0; p + 4 <= out.length;) { const h = u32(out, p); let n = h >>> 20; v.setUint32(p, ((h & ~(0x3ff << 10)) | ((h >>> 10 & 0x3ff) + up) << 10) >>> 0, true); p += 4; if (n === 0xfff) { n = u32(out, p); p += 4; } p += n; } return out; };   // records put that much deeper
function hwpWriter(as = SAME) {
  let out = [];
  const put = (b, s, e, up) => { if (e > s) out.push(up ? lift(b.subarray(s, e), up) : b.subarray(s, e)); };
  // the records from s to e, with the lists among them written in place: how many paragraphs a list holds is told by its head
  const stretch = (b, s, e, lists, skip, up) => {
    let at = s;
    const cuts = [...(lists || []).filter(dirtyList).flatMap((l) => [[l.head.s, l.head.e, () => { const d = l.head.d.slice(); d[0] = l.paras.length & 255; d[1] = l.paras.length >> 8; out.push(record(T.LIST, l.head.level + up, d)); }], [l.s, l.e, () => list(l, l.level + up)]]), ...(skip || []).map((r) => [r.s, r.e, () => {}])].sort((x, y) => x[0] - y[0]);
    for (const [x, y, f] of cuts) { put(b, at, x, up); f(); at = y; }
    put(b, at, e, up);
  };
  const list = (l, level) => l.paras.forEach((p, i) => one(p, i === l.paras.length - 1, level));
  function one(p, end, level) {
    const flag = !!(p.head[3] & 0x80), b = p.src, up = level - p.level;
    if (!dirtyPara(p) && flag === end) { put(b, p.s, p.e, up); return; }
    const h = p.head.slice(), v = new DataView(h.buffer), L = level + 1;
    if (!p.dirty) {   // only what stands in it changed, or its place in the list: its own lines' layout is left out
      v.setUint32(0, ((u32(h, 0) & 0x7fffffff) | (end ? 0x80000000 : 0)) >>> 0, true);
      const inner = p.at.flatMap((a) => (a && a.lists) || []), re = inner.some(dirtyList) && p.seg;
      if (re) v.setUint16(16, 0, true);
      out.push(record(T.P, level, h));
      stretch(b, p.s + (u32(b, p.s) >>> 20 === 0xfff ? 8 : 4) + p.head.length, p.e, inner, re ? [p.seg] : [], up);
      return;
    }
    const units = [], pos = [], shapes = []; let n = 0, mask = u32(h, 4) & 0x800, was = null;   // (bit 11 as 한글 left it: it is set where nothing stands, too)
    const uni = (w) => { units.push(new Uint8Array([w & 255, w >> 8])); n++; };
    for (let i = 0; i < p.c.length; i++) {
      pos.push(n);
      if (p.ch[i] !== was) shapes.push([n, as.char((was = p.ch[i]).id)]);
      const a = p.at[i], w = p.c.charCodeAt(i);
      if (a) { units.push(a.raw); n += a.raw.length / 2; if (a.code < 32) mask |= 1 << a.code; }
      else if (w === 9) { const t = new Uint8Array(16); t[0] = t[14] = 9; t[2] = TAB & 255; t[3] = TAB >> 8; t[7] = 1; units.push(t); n += 8; mask |= 1 << 9; }
      else { uni(w); if (w === 10) mask |= 1 << 10; }
    }
    pos.push(n);
    if (!shapes.length || (p.c.length && p.end !== was)) shapes.push([n, as.char(p.end.id)]);
    if (n) uni(13); else n = 1;
    const sh = new DataView(new ArrayBuffer(shapes.length * 8)); shapes.forEach(([s, id], i) => { sh.setUint32(i * 8, s, true); sh.setUint32(i * 8 + 4, id, true); });
    const rt = new DataView(new ArrayBuffer(p.tags.length * 12)); p.tags.forEach(([s, e, t], i) => { rt.setUint32(i * 12, pos[s], true); rt.setUint32(i * 12 + 4, pos[e], true); rt.setUint32(i * 12 + 8, t, true); });
    v.setUint32(0, (n | (end ? 0x80000000 : 0)) >>> 0, true); v.setUint32(4, mask >>> 0, true); v.setUint16(8, as.para(p.pid), true); h[10] = p.sid; v.setUint16(12, shapes.length, true); v.setUint16(14, p.tags.length, true); v.setUint16(16, 0, true);
    h[11] = (p.fresh ? 0 : h[11] & ~4) | (p.brk ? 4 : 0);
    if (p.fresh && h.length >= 22) v.setUint32(18, 0, true);
    out.push(record(T.P, level, h));
    if (units.length) out.push(record(T.TEXT, L, join(units)));
    out.push(record(T.SHAPES, L, new Uint8Array(sh.buffer)));
    if (p.tags.length) out.push(record(T.RANGE, L, new Uint8Array(rt.buffer)));
    for (const a of p.at) if (a && a.rec) stretch(a.src, a.s, a.e, a.lists, [], L - a.rec.level);
    if (!p.fresh) for (const r of [...p.extra, ...p.rest]) put(b, r.s, last(r), up);
  }
  const done = (f) => { out = []; f(); return join(out); };
  return { atom: (a) => done(() => stretch(a.src, a.s, a.e, a.lists, [], 0)), one: (p, level) => done(() => one(p, true, level)), section: (b, l) => done(() => { put(b, 0, l.s, 0); list(l, 0); put(b, l.e, b.length, 0); }) };
}
const WIDTHS = [0.1, 0.12, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 1, 1.5, 2, 3, 4, 5], STYLES = ['', 'solid', 'dashed', 'dotted', 'dashed', 'dashed', 'dashed', 'dotted', 'double', 'double', 'double', 'double'];
const bgr = (n) => (n > 0xffffff ? '' : '#' + [n & 255, n >> 8 & 255, n >> 16 & 255].map((x) => x.toString(16).padStart(2, '0')).join(''));

async function openHwp5(bytes) {
  const cf = readCompound(bytes), fh = cf.find('FileHeader');
  if (!fh || !utf8.decode(fh.data.subarray(0, 17)).startsWith('HWP Document File')) fail('열 수 없는 한글 파일입니다');
  const flags = u32(fh.data, 36), packed = flags & 1;
  if (flags & 2) fail('암호가 걸린 한글 파일입니다. 한글에서 암호를 푼 뒤 올리세요.');
  if (flags & 4) fail('배포용 한글 파일은 열 수 없습니다. 한글에서 일반 문서로 저장한 뒤 올리세요.');
  const open = (e) => (packed ? inflate(e.data) : Promise.resolve(e.data));
  const entries = cf.under('BodyText').filter((e) => /^Section\d+$/.test(e.name)).sort((a, b) => a.name.slice(7) - b.name.slice(7)), sections = [];
  if (!entries.length) fail('본문이 없는 한글 파일입니다');
  const refs = new Map(), fresh = { char: new Map(), para: new Map(), border: new Map() };
  const doc = { shape: (id) => { let r = refs.get(id); if (!r) refs.set(id, r = { id }); return r; },
    made: (p) => (fresh.char.size || fresh.para.size) && (fresh.para.has(p.pid) || fresh.char.has(p.end.id) || p.ch.some((r) => fresh.char.has(r.id))) || false };
  for (const e of entries) sections.push({ entry: e, ...hwpSection(await open(e), doc) });
  const by = {}, info = cf.find('DocInfo'), ib = info ? await open(info) : new Uint8Array(0), rows = []; const flat = (rs) => { for (const r of rs) { (by[r.tag] = by[r.tag] || []).push(r.d); rows.push(r); flat(r.k); } }; flat(records(ib));
  const str = (d, o) => utf16.decode(d.subarray(o + 2, o + 2 + u16(d, o) * 2)), at = (t, i) => (by[t] || [])[i];
  // the faces, one list for each of the seven scripts, end to end as the counts say
  const map = rows.find((r) => r.tag === T.MAP), counts = Array.from({ length: map ? map.d.length / 4 | 0 : 0 }, (_, i) => u32(map.d, i * 4)), groups = LANGS.map((L, i) => { const from = counts.slice(1, i + 1).reduce((s, n) => s + n, 0); return (by[T.FACE] || []).slice(from, from + (counts[i + 1] || 0)); });
  const faceId = (i, name) => { const k = groups[i].findIndex((d) => str(d, 1) === name); return k < 0 ? undefined : k; }, faceOf = new Map();
  const make = {
    char: (id) => { const d = at(T.CHAR, id); if (!d || d.length < 64) return {}; const p = u32(d, 46), sh = u32(d, 60), f = groups[0][u16(d, 0)], ud = p >>> 2 & 3; return { size: i32(d, 42) / 100, color: bgr(u32(d, 52)), font: faceOf.get(id) || (f ? str(f, 1) : ''), i: !!(p & 1), b: !!(p & 2), u: ud === 1, s: !!(p >>> 18 & 7) && (p >>> 26 & 15) < 13, sup: !!(p >>> 15 & 1), sub: !!(p >>> 16 & 1), shade: sh === 0xffffff ? '' : bgr(sh), sp: d[21] << 24 >> 24 }; },   // (한글 draws no 3D line, 13 and up, through letters: files carry that number where nothing shows)
    para: (id) => { const d = at(T.PARA, +id); if (!d || d.length < 34) return {}; const p = u32(d, 0), v = (o) => i32(d, o) / 200, nu = d.length >= 54, kind = nu ? u32(d, 46) & 31 : p & 3, val = nu ? u32(d, 50) : i32(d, 24);
      return { align: ALIGN[p >>> 2 & 7] || 'justify', left: v(4), right: v(8), indent: v(12), prev: v(16), next: v(20), lh: kind === 0 ? val / 100 : { pt: val / 200, fixed: kind === 1 }, head: p >>> 23 & 3, num: String(u16(d, 30)), level: p >>> 25 & 7 }; },
    border: (id) => { const d = at(T.BORDER, id - 1); if (!d || d.length < 32) return {}; const l = (i) => { const o = 2 + i * 6, t = STYLES[d[o]] ?? 'solid'; return t ? { t, w: WIDTHS[d[o + 1]] || 0.12, c: bgr(u32(d, o + 2)) } : null; }; return { l: l(0), r: l(1), t: l(2), b: l(3), fill: d.length >= 40 && u32(d, 32) & 1 ? bgr(u32(d, 36)) : '' }; },
    numbering: (id) => { const d = at(T.NUM, id - 1); if (!d) return null; const out = []; let o = 0; for (let i = 0; i < 7 && o + 14 <= d.length; i++) { const form = u32(d, o) >>> 5 & 15; out.push({ form, text: str(d, o + 12), start: 1 }); o += 14 + u16(d, o + 12) * 2; } o += 2; for (let i = 0; i < out.length && o + 4 <= d.length; i++, o += 4) out[i].start = u32(d, o) || 1; return out; },
    bullet: (id) => { const d = at(T.BULLET, id - 1); return d && d.length >= 14 ? String.fromCharCode(u16(d, 12)) : '•'; },
  };
  const image = async (ref) => {
    const d = at(T.BIN, ref - 1); if (!d || (u16(d, 0) & 15) !== 1) return null;
    const id = u16(d, 2), e = cf.find('BinData/BIN' + id.toString(16).toUpperCase().padStart(4, '0') + '.' + str(d, 4)), how = u16(d, 0) >>> 4 & 3;
    return e ? { name: e.name, bytes: how === 1 || (how === 0 && packed) ? await inflate(e.data) : e.data } : null;
  };

  const TAG = { char: T.CHAR, para: T.PARA, border: T.BORDER }, PLACE = { border: 8, char: 9, para: 13 }, idOf = { char: (i) => i, para: String, border: (i) => String(i + 1) };   // (where each is counted; a border's number begins at 1)
  const base = { char: (by[T.CHAR] || []).length, para: (by[T.PARA] || []).length, border: (by[T.BORDER] || []).length }, store = (kind) => (by[TAG[kind]] = by[TAG[kind]] || []);
  const bank = {
    ids: (kind) => store(kind).map((d, i) => idOf[kind](i)),
    key: (kind, id) => store(kind)[kind === 'border' ? id - 1 : +id].join() + '|' + (kind === 'char' && faceOf.get(id) || ''),
    char(id, c) {
      const was = at(T.CHAR, id); if (!was || was.length < 64) return null;
      const d = was.slice(), v = new DataView(d.buffer), ink = (h) => parseInt(h.slice(5, 7) + h.slice(3, 5) + h.slice(1, 3), 16); let p = u32(d, 46), face = faceOf.get(id) || '';
      const bits = (at, n, x) => { p = (p & ~(((1 << n) - 1) << at) | x << at) >>> 0; }, now = make.char(id);
      if (c.size) v.setInt32(42, Math.round(c.size * 100), true);
      if (c.color) v.setUint32(52, ink(c.color), true);
      if (c.shade !== undefined) v.setUint32(60, c.shade ? ink(c.shade) : 0xffffffff, true);
      if (c.i !== undefined) bits(0, 1, c.i ? 1 : 0); if (c.b !== undefined) bits(1, 1, c.b ? 1 : 0);
      if (c.u !== undefined && c.u !== now.u) { bits(2, 2, c.u ? 1 : 0); if (c.u && (p >>> 4 & 15) > 12) bits(4, 4, 0); }
      if (c.s !== undefined && c.s !== now.s) { bits(18, 3, c.s ? 1 : 0); if (c.s && (p >>> 26 & 15) > 12) bits(26, 4, 0); }
      const [sup, sub] = raised(now, c); bits(15, 1, sup ? 1 : 0); bits(16, 1, sub ? 1 : 0);
      if (c.font) { const ids = LANGS.map((L, i) => faceId(i, c.font)); face = ids.every((x) => x !== undefined) ? '' : c.font; if (!face) ids.forEach((x, i) => v.setUint16(i * 2, x, true)); }
      v.setUint32(46, p, true); return { raw: d, face };
    },
    para(id, c) {
      const was = at(T.PARA, +id); if (!was || was.length < 34) return null;
      const d = was.slice(), v = new DataView(d.buffer), nu = d.length >= 54; let p = u32(d, 0);
      if (c.align) p = (p & ~28 | { justify: 0, left: 1, right: 2, center: 3 }[c.align] << 2) >>> 0;
      for (const [k, o] of [['left', 4], ['right', 8], ['indent', 12], ['prev', 16], ['next', 20]]) if (c[k] !== undefined) v.setInt32(o, Math.round(c[k] * 200), true);
      if (c.lh) { const n = Math.round(c.lh * 100); p = (p & ~3) >>> 0; v.setInt32(24, n, true); if (nu) { v.setUint32(46, (u32(d, 46) & ~31) >>> 0, true); v.setUint32(50, n, true); } }
      if (c.head === 0) p = (p & ~(3 << 23)) >>> 0;
      v.setUint32(0, p, true); return { raw: d, face: '' };
    },
    border: () => { const [d] = room(40); for (let i = 0; i < 4; i++) d[2 + i * 6] = d[3 + i * 6] = 1; d[26] = 1; return { raw: d, face: '' }; },   // (0.12 mm all round)
    add(kind, { raw, face }) { const id = idOf[kind](store(kind).push(raw) - 1); if (face) faceOf.set(id, face); fresh[kind].set(id, { raw, face }); return id; },
  };
  // DocInfo with the shapes in use put after the file's own of their kind, and the counts raised
  const header = (used) => {
    const as = { char: new Map(), para: new Map() }, count = counts.slice(), puts = [], added = LANGS.map(() => []), top = map ? map.level + 1 : 1;
    const end = (tag) => { let e = map.e; for (const r of rows) if (r.tag > T.MAP && r.tag <= tag && r.level === top) e = Math.max(e, last(r)); return e; };
    for (const kind of ['border', 'char', 'para']) {
      const ids = [...fresh[kind].keys()].filter((id) => used[kind].has(id)); if (!ids.length) continue;
      count[PLACE[kind]] += ids.length;
      puts.push([end(TAG[kind]), TAG[kind], join(ids.map((id, i) => {
        const { raw, face } = fresh[kind].get(id), d = raw.slice(), v = new DataView(d.buffer); if (kind !== 'border') as[kind].set(id, idOf[kind](base[kind] + i));
        if (face) LANGS.forEach((L, g) => { let x = faceId(g, face); if (x === undefined) { let k = added[g].indexOf(face); if (k < 0) k = added[g].push(face) - 1; x = groups[g].length + k; } v.setUint16(g * 2, x, true); });
        return record(TAG[kind], top, d);
      }))]);
    }
    const faceRows = rows.filter((r) => r.tag === T.FACE); let seen = 0;
    added.forEach((list, g) => {
      seen += counts[g + 1] || 0; if (!list.length) return; count[g + 1] += list.length;
      puts.push([seen ? last(faceRows[seen - 1]) : end(T.BIN), T.FACE + g / 10, join(list.map((name) => { const [d, v] = room(3 + name.length * 2); d[0] = 1; v.setUint16(1, name.length, true); for (let i = 0; i < name.length; i++) v.setUint16(3 + i * 2, name.charCodeAt(i), true); return record(T.FACE, top, d); }))]);
    });
    if (!puts.length) return { info: null, as: SAME };
    const m = map.d.slice(), v = new DataView(m.buffer); count.forEach((n, i) => v.setUint32(i * 4, n, true));
    const out = [ib.subarray(0, map.s), record(T.MAP, map.level, m)]; let p = map.e;
    for (const [e, , b] of puts.sort((x, y) => x[0] - y[0] || x[1] - y[1])) { out.push(ib.subarray(p, e), b); p = e; }
    out.push(ib.subarray(p));
    return { info: join(out), as: { char: (id) => as.char.get(id) ?? id, para: (id) => as.para.get(id) ?? id } };
  };

  const read = (code, id, b) => hwpReader(b, doc).atom(code, mark(code, id), records(b)[0]);
  const build = {
    ref: (like, id) => doc.shape(id),
    style: (names) => { const i = (by[T.STYLE] || []).findIndex((d) => names.includes(str(d, 0)) || names.includes(str(d, 2 + u16(d, 0) * 2))); if (i < 0) return null; const d = by[T.STYLE][i], o = 2 + u16(d, 0) * 2, e = o + 2 + u16(d, o) * 2; return { sid: String(i), pid: String(u16(d, e + 4)), cid: u16(d, e + 6) }; },
    copy(a) {   // (its own numbers among the file's things given anew)
      const b = hwpWriter().atom(a), v = new DataView(b.buffer);
      const go = (rs) => { for (const r of rs) { const id = r.tag === T.CTRL && r.d.length >= 4 ? word(r.d) : '', o = r.e - r.d.length; if ((id === 'fn  ' || id === 'en  ') && r.d.length >= 20) v.setUint32(o + 16, any(), true); else if ((id === 'tbl ' || id === 'gso ' || id === 'eqed') && r.d.length >= 40) v.setUint32(o + 36, any(), true); go(r.k); } };
      go(records(b)); return hwpReader(b, doc).atom(a.code, a.raw, records(b)[0]);
    },
    auto(p, end, no, f) { const [d, v] = room(16); d.set([...'onta'].map((c) => c.charCodeAt(0))); v.setUint32(4, (end ? 2 : 1) | f.form << 4, true); v.setUint16(8, no, true); v.setUint16(12, f.pre.charCodeAt(0) || 0, true); v.setUint16(14, f.post.charCodeAt(0) || 0, true); return read(18, 'atno', record(T.CTRL, p.level + 3, d)); },
    note(p, q, { end, no, f, old }) {
      const id = end ? 'en  ' : 'fn  ', L = p.level + 1; let d, v;
      if (old && old.rec.d.length >= 20) { d = old.rec.d.slice(); v = new DataView(d.buffer); }
      else { [d, v] = room(20); for (let i = 0; i < 4; i++) d[i] = id.charCodeAt(3 - i); v.setUint16(8, f.pre.charCodeAt(0) || 0, true); v.setUint16(10, f.post.charCodeAt(0) || 0, true); v.setUint32(12, f.form, true); }
      v.setUint16(4, no, true); v.setUint32(16, any(), true);   // (the number is two bytes; 한글 leaves what it likes in the two after it)
      const [h] = room(16); if (old && old.lists[0].head.d.length === 16) h.set(old.lists[0].head.d); h[0] = 1; h[1] = 0;
      return read(17, id, join([record(T.CTRL, L, d), record(T.LIST, L + 1, h), hwpWriter().one(q, L + 1)]));
    },
    table(p, q, { rows, cols, w, bid }) {
      const L = p.level + 1, W = spread(w, cols), [d, v] = room(46), [t, u] = room(22 + rows * 2), wr = hwpWriter();
      d.set([...' lbt'].map((c) => c.charCodeAt(0))); v.setUint32(4, 0x082a2211, true); v.setUint32(16, w, true); v.setUint32(20, rows * ROW, true); for (let i = 0; i < 4; i++) v.setUint16(28 + i * 2, 283, true); v.setUint32(36, any(), true);
      u.setUint32(0, 6, true); u.setUint16(4, rows, true); u.setUint16(6, cols, true); [510, 510, 141, 141].forEach((x, i) => u.setUint16(10 + i * 2, x, true)); for (let r = 0; r < rows; r++) u.setUint16(18 + r * 2, cols, true); u.setUint16(18 + rows * 2, bid, true);
      const out = [record(T.CTRL, L, d), record(T.TABLE, L + 1, t)];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const [h, x] = room(47); h[0] = 1; x.setUint32(4, 0x20, true); [c, r, 1, 1].forEach((n, i) => x.setUint16(8 + i * 2, n, true)); x.setUint32(16, W[c], true); x.setUint32(20, ROW, true); [510, 510, 141, 141].forEach((n, i) => x.setUint16(24 + i * 2, n, true)); x.setUint16(32, bid, true); x.setUint32(34, W[c], true);
        out.push(record(T.LIST, L + 1, h), wr.one(q, L + 1));
      }
      return read(11, 'tbl ', join(out));
    },
    regular(a) {   // nothing in it that this does not know: its cells one after another, and nothing between them
      const tr = under(a.rec, T.TABLE), o = tr ? 18 + u16(tr.d, 4) * 2 : 0; if (!o || tr.d.length < o + 2 || (tr.d.length >= o + 4 && u16(tr.d, o + 2))) return false;
      let at = tr.e; return a.table.rows.flat().map((c) => c.list).sort((x, y) => x.head.s - y.head.s).every((l) => { const next = l.head.s === at; at = l.e; return next; });
    },
    regrid(a, plan) {   // the same table with its cells laid out by the plan
      const b = hwpWriter().atom(a), t = read(11, 'tbl ', b), tr = under(t.rec, T.TABLE), old = t.table.rows.flat(), n = u16(tr.d, 4), o = 18 + n * 2;
      const d = t.rec.d.slice(), v = new DataView(d.buffer); v.setUint32(16, plan.w, true); v.setUint32(20, plan.h, true);
      const [m, u] = room(tr.d.length + (plan.rows - n) * 2); m.set(tr.d.subarray(0, 18)); m.set(tr.d.subarray(o), 18 + plan.rows * 2); u.setUint16(4, plan.rows, true); u.setUint16(6, plan.cols, true); for (let r = 0; r < plan.rows; r++) u.setUint16(18 + r * 2, plan.cells.filter((c) => c.row === r).length, true);
      const out = [record(T.CTRL, t.rec.level, d), b.subarray(t.rec.e, tr.s), record(T.TABLE, tr.level, m)];
      for (const { from, blank, ...c } of plan.cells) {
        const l = old[from].list, h = l.head.d.slice(0, blank ? 47 : undefined), x = new DataView(h.buffer), wide = h.length >= 38 && u32(h, 34) === u32(h, 16);
        [c.col, c.row, c.cs, c.rs].forEach((k, i) => x.setUint16(8 + i * 2, k, true)); x.setUint32(16, c.w, true); x.setUint32(20, c.h, true); if (wide) x.setUint32(34, c.w, true);
        if (blank) { h[0] = 1; h[1] = 0; h.fill(0, 38); }
        out.push(record(T.LIST, l.head.level, h), blank ? hwpWriter().one(emptied(l.paras[0]), l.level) : b.subarray(l.s, l.e));
      }
      out.push(b.subarray(Math.max(...old.map((c) => c.list.e))));
      return read(11, 'tbl ', join(out));
    },
  };
  return finish({ kind: 'hwp', sections, fonts: [...new Set(groups[0].map((f) => str(f, 1)))], make, image, bank, build, fresh, async write(preview, used, renumber) {
    const { info: docInfo, as } = header(used), put = new Map(), prv = cf.find('PrvText'), pack = (e, b) => put.set(e, packed ? deflate(b) : b), w = hwpWriter(as);   // (all is read before the first wait: the document may be written in meanwhile)
    if (docInfo) pack(info, docInfo);
    for (const [i, s] of sections.entries()) {
      if (!dirtyList(s.list) && !renumber[i]) continue;
      const b = w.section(s.b, s.list);
      if (renumber[i]) {
        const at = { fn: renumber[i].fn, en: renumber[i].en }, v = new DataView(b.buffer);
        const go = (rs, now) => { for (const r of rs) { const id = r.tag === T.CTRL && r.d.length >= 10 ? word(r.d) : '', o = r.e - r.d.length, k = id === 'fn  ' ? 'fn' : id === 'en  ' ? 'en' : ''; if (k && at[k] !== null) { v.setUint16(o + 4, at[k], true); go(r.k, { [k]: at[k]++ }); continue; } if (id === 'atno') { const no = now[KINDS[u32(r.d, 4) & 15]]; if (no !== undefined) v.setUint16(o + 8, no, true); } go(r.k, now); } };
        go(records(b), {});
      }
      pack(s.entry, b);
    }
    if (prv) { const t = preview.replace(/\n/g, '\r\n'), d = new Uint8Array(t.length * 2); for (let i = 0; i < t.length; i++) { d[i * 2] = t.charCodeAt(i) & 255; d[i * 2 + 1] = t.charCodeAt(i) >> 8; } put.set(prv, d); }
    return writeCompound(await Promise.all(cf.list.map(async (e) => (put.has(e) ? { ...e, data: await put.get(e) } : e))));
  } });
}

/* ================= both ================= */
function finish(d) {
  const keep = (f) => { const m = new Map(); return (id) => { if (!m.has(id)) m.set(id, f(id)); return m.get(id); }; };
  for (const [k, f] of Object.entries(d.make)) d[k] = keep(f);
  d.changed = () => d.sections.some((s) => dirtyList(s.list));
  d.text = () => { const out = []; for (const s of d.sections) for (const p of walk(s.list)) out.push(plain(p)); return out; };
  // the id of a shape: the file's own where it has one like it, else one made here, which the file gets when it is in use
  const known = {}, asked = new Map();
  const settle = (kind, it) => {
    if (!known[kind]) { known[kind] = new Map(); for (const id of d.bank.ids(kind)) { const k = d.bank.key(kind, id); if (!known[kind].has(k)) known[kind].set(k, id); } }
    const k = (typeof it.raw === 'string' ? it.raw : it.raw.join()) + '|' + it.face; let id = known[kind].get(k);
    if (id === undefined) { id = d.bank.add(kind, it); known[kind].set(k, id); }
    return id;
  };
  const change = (kind) => (id, c) => {
    const k = kind + id + JSON.stringify(c);
    if (!asked.has(k)) { const it = d.bank[kind](id, c), was = d[kind](id); asked.set(k, !it || Object.keys(c).every((x) => (x === 'font' ? false : was[x] === c[x] || (!was[x] && !c[x]))) ? id : settle(kind, it)); }
    return asked.get(k);
  };
  d.withChar = change('char'); d.withPara = change('para');
  d.boxed = () => d.bank.ids('border').find((id) => { const b = d.border(id); return !b.fill && [b.l, b.r, b.t, b.b].every((x) => x && x.t === 'solid' && x.w === 0.12 && (x.c || '#000000') === '#000000'); }) ?? settle('border', d.bank.border());   // (a plain table's border)
  // the numbers of the notes as the file holds them, where they run on by one: kept true when notes come and go
  const numbers = (l) => { const out = { fn: [], en: [] }; for (const a of notesOf(l)) out[a.end ? 'en' : 'fn'].push(a.was); return out; };
  const had = d.sections.map((s) => numbers(s.list));
  const renumber = () => {
    const now = d.sections.map((s) => numbers(s.list)), out = now.map(() => ({})), due = now.map(() => false);
    for (const k of ['fn', 'en']) {
      const each = d.sections.some((s) => s.note[k]?.each === 'page') || had.some((h) => h[k].some((n, i) => n !== h[k][0] + i)); let before = 0, next = 0;
      now.forEach((h, i) => {
        const first = had[i][k][0], f = d.sections[i].note[k], on = i && f?.each !== 'section', from = first === undefined ? (on ? next + 1 : f?.start || 1) : on && first === before + 1 ? next + 1 : first;
        out[i][k] = from; if (!each && h[k].some((n, j) => n !== from + j)) due[i] = true; else if (each) out[i][k] = null;
        if (had[i][k].length) before = had[i][k].at(-1); if (h[k].length) next = from + h[k].length - 1;
      });
    }
    return out.map((o, i) => (due[i] ? o : null));
  };
  const used = () => {
    const u = { char: new Set(), para: new Set(), border: new Set() };
    for (const s of d.sections) for (const p of walk(s.list)) { u.para.add(p.pid); if (!p.c || (d.kind === 'hwp' && p.end !== p.ch.at(-1))) u.char.add(p.end.id); for (const r of p.ch) u.char.add(r.id); if (d.fresh.border.size) for (const a of p.at) if (a && a.k === 'table') for (const r of a.table.rows) for (const c of r) u.border.add(c.bid); }
    return u;
  };
  // what the file says, in a form two files can be held together by: text, shapes, controls, a table's cells
  const says = (x) => {
    const m = {}, look = (kind, id) => (m[kind + id] ??= JSON.stringify(x[kind](id))), out = [];
    for (const s of x.sections) for (const p of walk(s.list)) {
      let last = null, runs = ''; p.ch.forEach((r, i) => { if (r === last) return; if (!last || look('char', r.id) !== look('char', last.id)) runs += i + look('char', r.id); last = r; });
      out.push([p.c, look('para', p.pid), p.brk ? 1 : 0, p.c ? runs : look('char', p.end.id), ...p.at.map((a) => (!a || a.k === 'ch' ? '' : a.k === 'note' ? 'note' + a.end : a.k === 'table' ? 'table' + a.table.cols + JSON.stringify(a.table.rows.map((r) => r.map((c) => [c.col, c.row, c.cs, c.rs, c.w]))) : a.k + (a.field || '')))].join('\n'));
    }
    return out;
  };
  // the file with what was changed; read again and held against what is on screen before anyone is given it
  d.save = async () => {
    const want = says(d), out = await d.write(d.text().filter((t) => t.trim()).join('\n').slice(0, 1000), used(), renumber()), back = says(await openHwp(out));
    if (back.length !== want.length || back.some((t, i) => t !== want[i])) fail('저장할 파일을 확인하지 못했습니다');
    return out;
  };
  return d;
}

/* ---------- editing: each gives a new paragraph (or false, where it cannot be done), and changes nothing it was given ---------- */
// the shape of n characters from i changed; an empty paragraph, or all of one, changes the shape its next letter takes, too
export function setChar(d, p, i, n, c) {
  if (i > 0 && inPair(p, i)) { i--; n++; } if (n && inPair(p, i + n)) n++;
  const m = new Map(), to = (r) => { if (!m.has(r)) { const id = d.withChar(r.id, c); m.set(r, id === r.id ? r : d.build.ref(r, id)); } return m.get(r); };
  const ch = p.ch.map((r, k) => (k >= i && k < i + n ? to(r) : r)), end = i <= 0 && i + n >= p.c.length ? to(p.end) : p.end;
  return end === p.end && ch.every((r, k) => r === p.ch[k]) ? p : anew(p, { ch, end });
}
export function setPara(d, p, c) { const pid = d.withPara(p.pid, c); return pid === p.pid ? p : anew(p, { pid }); }
export const setBreak = (p, on) => (p.brk === !!on ? p : anew(p, { brk: !!on }));   // a page begun at this paragraph
const swap = (p, i, a) => anew(p, { at: p.at.map((x, k) => (k === i ? a : x)) });
const put = (p, i, a, ref) => anew(p, { c: p.c.slice(0, i) + OBJ + p.c.slice(i), ch: [...p.ch.slice(0, i), ref, ...p.ch.slice(i)], at: [...p.at.slice(0, i), a, ...p.at.slice(i)],
  tags: (p.tags || []).map(([s, e, t]) => [s >= i ? s + 1 : s, e > i ? e + 1 : e, t]) });
// a control taken out (a note, a table, a picture); what the section or a field stands on is not
export function removeAt(p, i) {
  const a = p.at[i]; if (!a || a.k === 'hid' || a.k === 'ch') return false;
  const cut = (x) => (x.slice(0, i).concat(x.slice(i + 1)));
  return anew(p, { c: cut(p.c), ch: cut(p.ch), at: cut(p.at), tags: (p.tags || []).map(([s, e, t]) => [s > i ? s - 1 : s, e > i ? e - 1 : e, t]).filter(([s, e]) => e > s) });
}
// a footnote (or an endnote) at i, looking as those of the document do; its one paragraph holds its number and a space.
// A note stands in the text or in a table's cell, nowhere else
export function insertNote(d, s, p, i, { end = false } = {}) {
  i = after(p, i); let no = 1, here = false, old = null; const key = end ? 'en' : 'fn';
  const seek = (l) => { for (const q of l.paras) { if (q === p) here = true; for (const [k, a] of q.at.entries()) { if (q === p && k >= i) break; if (a && a.k === 'table') for (const r of a.table.rows) for (const c of r) { if (seek(c.list)) return true; } else if (a && a.k === 'note' && !!a.end === end) no++; } if (here) return true; } return false; };
  if (!seek(s.list)) return false;
  for (const x of [s, ...d.sections]) for (const q of walk(x.list)) for (const a of q.at) if (!old && a && a.k === 'note' && !!a.end === end && a.lists && a.lists[0].paras[0].at.some((y) => y && y.k === 'num')) old = a;
  const like = (i > 0 && p.ch[i - 1]) || p.ch[i] || p.end, f = s.note[key]; let q, sign, body;
  if (old) { q = old.lists[0].paras[0]; const k = q.at.findIndex((y) => y && y.k === 'num'); sign = q.ch[k]; body = q.ch[k + 1] || q.end; }
  else { const st = d.build.style(end ? ['미주', 'Endnote'] : ['각주', 'Footnote']); q = st ? { ...p, sid: st.sid, pid: st.pid } : p; sign = body = d.build.ref(like, st ? st.cid : d.withChar(like.id, { size: 9 })); }
  const num = d.build.auto(p, end, no, f), inner = anew(q, { k: ++seq, fresh: true, brk: false, c: OBJ + ' ', ch: [sign, body], at: [num, null], end: body, tags: [], rest: [], extra: [] });
  return put(p, i, d.build.note(p, inner, { end, no, f, old }), like);
}
// a paragraph of its own with a plain table, to stand after p: as wide as the text (or as w, for one in a cell)
export function insertTable(d, s, p, rows, cols, w = 0) {
  if (!(rows >= 1 && cols >= 1 && rows <= 200 && cols <= 60)) return false;
  const g = s.page, wide = w || (g.land && g.w < g.h ? g.h : g.w || 59528) - (g.l || 0) - (g.r || 0), head = d.para(p.pid).head, st = head ? d.build.style(['바탕글', 'Normal']) : null, pid = st ? st.pid : p.pid, sid = st ? st.sid : p.sid;
  const blank = { k: ++seq, fresh: true, brk: false, c: '', ch: [], at: [], tags: [], rest: [], extra: [], sid };
  const cell = anew(p, { ...blank, pid: d.withPara(pid, { left: 0, right: 0, indent: 0, prev: 0, next: 0, ...(head ? { head: 0 } : {}) }) }), t = d.build.table(p, cell, { rows, cols, w: Math.floor(wide), bid: d.boxed() });
  return anew(p, { ...blank, k: ++seq, pid, c: OBJ, ch: [p.end], at: [t] });
}
// the cells of a table on their grid, or null where they do not fill it once each
function grid(t) {
  const cells = t.rows.flat().map((c, from) => ({ from, col: c.col, row: c.row, cs: c.cs, rs: c.rs, w: c.w, h: c.h })), at = t.rows.map(() => new Array(t.cols).fill(null));
  for (const c of cells) for (let r = c.row; r < c.row + c.rs; r++) for (let k = c.col; k < c.col + c.cs; k++) { if (!at[r] || k >= t.cols || at[r][k]) return null; at[r][k] = c; }
  return at.length && at.every((r) => r.every(Boolean)) && at.every((r, i) => r.some((c) => c.row === i)) ? { cells, at } : null;
}
function columns(g, n) {   // how wide each column is, as far as the cells tell
  const w = new Array(n).fill(0); for (const c of [...g.cells].sort((x, y) => x.cs - y.cs)) { const span = w.slice(c.col, c.col + c.cs), none = span.filter((x) => !x).length; if (none) { const each = Math.floor(Math.max(0, c.w - span.reduce((s, x) => s + x, 0)) / none) || 1; for (let k = c.col; k < c.col + c.cs; k++) w[k] ||= each; } }
  return w;
}
const reshaped = (d, p, i, ask, make) => {   // ask: only whether it can be done
  const a = p.at[i]; if (!a || a.k !== 'table') return false;
  const g = d.build.regular(a) && grid(a.table), plan = g && make(g, a), order = (x, y) => x.row - y.row || x.col - y.col; if (!plan || ask) return !!plan;
  plan.cells.sort(order); const t = d.build.regrid(a, plan);
  const was = new Map(g.cells.map((c) => [c.from, a.table.rows.flat()[c.from].w])), got = t.table.rows.flat().sort(order);
  plan.cells.forEach((c, k) => { if (!c.blank && was.get(c.from) !== c.w) got[k].list.paras.forEach((q) => { q.dirty = true; q.lines = null; }); });   // (as wide as it was no more: its lines break elsewhere)
  return swap(p, i, t);
};
const least = (g, r) => Math.min(...g.at[r].filter((c) => c.rs === 1).map((c) => c.h), ...(g.at[r].some((c) => c.rs === 1) ? [] : [ROW])) || ROW;
// a row beside row r (of the table at i in p), its cells empty and looking as those of row r; a cell that spans the place grows
export function addRow(d, p, i, r, below = true, ask = false) {
  return reshaped(d, p, i, ask, (g, a) => {
    if (!g.at[r]) return null; const at = below ? r + 1 : r, h = least(g, r), over = (c) => c.row < at && c.row + c.rs > at;
    const cells = g.cells.map((c) => ({ ...c, row: c.row >= at ? c.row + 1 : c.row, rs: over(c) ? c.rs + 1 : c.rs, h: over(c) ? c.h + h : c.h }));
    for (const c of new Set(g.at[r])) if (!over(c)) cells.push({ ...c, row: at, rs: 1, h, blank: true });
    return { cells, rows: g.at.length + 1, cols: a.table.cols, w: a.table.w, h: (a.h || 0) + h };
  });
}
// a column beside column c; the table keeps its width, the others giving way in proportion
export function addCol(d, p, i, c, right = true, ask = false) {
  return reshaped(d, p, i, ask, (g, a) => {
    const n = a.table.cols; if (!(c >= 0 && c < n)) return null; const at = right ? c + 1 : c, w = columns(g, n), W = w.reduce((s, x) => s + x, 0), over = (q) => q.col < at && q.col + q.cs > at;
    w.splice(at, 0, w[c]); const all = W + w[at]; let sum = 0; const edge = [0, ...w.map((x) => Math.round((sum += x) * W / all))], span = (col, cs) => edge[col + cs] - edge[col];
    const cells = g.cells.map((q) => { const col = q.col >= at ? q.col + 1 : q.col, cs = over(q) ? q.cs + 1 : q.cs; return { ...q, col, cs, w: span(col, cs) }; });
    for (const q of new Set(g.at.map((row) => row[c]))) if (!over(q)) cells.push({ ...q, col: at, cs: 1, w: span(at, 1), blank: true });
    return { cells, rows: g.at.length, cols: n + 1, w: a.table.w, h: a.h || 0 };
  });
}
// a row, or a column, taken out: not the last one, nor one where a merged cell begins that goes on past it
export function delRow(d, p, i, r, ask = false) {
  return reshaped(d, p, i, ask, (g, a) => {
    if (g.at.length < 2 || !g.at[r] || g.at[r].some((c) => c.row === r && c.rs > 1)) return null; const h = least(g, r), over = (c) => c.row < r && c.row + c.rs > r;
    const cells = g.cells.filter((c) => c.row !== r).map((c) => ({ ...c, row: c.row > r ? c.row - 1 : c.row, rs: over(c) ? c.rs - 1 : c.rs, h: over(c) ? Math.max(ROW, c.h - h) : c.h })), rows = g.at.length - 1;
    return Array.from({ length: rows }, (_, k) => cells.some((c) => c.row === k)).every(Boolean) ? { cells, rows, cols: a.table.cols, w: a.table.w, h: Math.max(rows * ROW, (a.h || 0) - h) } : null;
  });
}
export function delCol(d, p, i, k, ask = false) {
  return reshaped(d, p, i, ask, (g, a) => {
    const n = a.table.cols; if (n < 2 || !(k >= 0 && k < n) || g.at.some((r) => r[k].col === k && r[k].cs > 1)) return null; const w = columns(g, n), over = (c) => c.col < k && c.col + c.cs > k;
    const cells = g.cells.filter((c) => c.col !== k).map((c) => ({ ...c, col: c.col > k ? c.col - 1 : c.col, cs: over(c) ? c.cs - 1 : c.cs, w: over(c) ? Math.max(1, c.w - w[k]) : c.w }));
    return g.at.every((_, r) => cells.some((c) => c.row === r)) ? { cells, rows: g.at.length, cols: n - 1, w: Math.max(1, a.table.w - w[k]), h: a.h || 0 } : null;
  });
}
// a stretch from place i of paragraph a to place j of paragraph b, to be put elsewhere in the same document with its shapes,
// notes, tables and pictures; marks that belong to the place itself (a section, a field, a header) stay behind
export function slice(d, l, a, i, b, j) {
  const copy = (q) => (q && (q.rec || (q.src && !q.t)) ? d.build.copy(q) : q);
  return { paras: l.paras.slice(a, b + 1).map((p, k) => { const whole = (n) => (n > 0 && inPair(p, n) ? n - 1 : n), from = k ? 0 : whole(i), to = a + k === b ? whole(j) : p.c.length, at = []; for (let n = from; n < to; n++) if (!p.at[n] || p.at[n].k !== 'hid') at.push(n);
    return anew(p, { k: ++seq, fresh: true, brk: false, c: at.map((n) => p.c[n]).join(''), ch: at.map((n) => p.ch[n]), at: at.map((n) => copy(p.at[n])), end: to > from ? p.ch[to - 1] : p.end, tags: [], rest: [], extra: [] }); }) };
}
const noteless = (p) => { for (let k = p.c.length - 1; k >= 0; k--) { const a = p.at[k]; if (a && a.k === 'note') p = removeAt(p, k); else if (a && a.lists) for (const l of a.lists) l.paras = l.paras.map(noteless); } return p; };
// a slice put at place i of paragraph at → where the caret then stands, [paragraph, place]. A note goes into no note: notes: false
export function paste(d, l, at, i, cut, { notes = true } = {}) {
  const parts = slice(d, cut, 0, 0, cut.paras.length - 1, cut.paras.at(-1).c.length).paras.map((p) => (notes ? p : noteless(p)));
  const p = l.paras[at]; i = after(p, i); const one = parts.length === 1, first = parts[0], tail = parts.at(-1);
  const glue = (x, y, o) => anew(x, { c: x.c + y.c, ch: x.ch.concat(y.ch), at: x.at.concat(y.at), tags: [...(x.tags || []), ...(y.tags || []).map(([s, e, t]) => [s + x.c.length, e + x.c.length, t])], ...o });
  const two = { paras: [p] }; split(two, 0, i); const [a, z] = two.paras, look = p.c ? {} : { pid: first.pid, sid: first.sid, end: first.end };
  if (one) { l.paras = [...l.paras.slice(0, at), glue(glue(a, first), z, { end: p.c ? p.end : first.end }), ...l.paras.slice(at + 1)]; return [at, i + first.c.length]; }
  l.paras = [...l.paras.slice(0, at), glue(a, first, { end: first.end, ...look }), ...parts.slice(1, -1), glue(tail, z, { end: z.c ? z.end : tail.end, ...(z.c ? { pid: p.pid, sid: p.sid } : {}) }), ...l.paras.slice(at + 1)];
  return [at + parts.length - 1, tail.c.length];
}

/* ---------- pages ---------- */
// where each paragraph of a section stood when 한글 last laid it out: { start, end: pages from 0, breaks: the places in p.c where
// a new page begins within it }, null for one changed since; null for all where the file does not tell (or has columns)
export function pages(s) {
  if (s.list.paras.some((p) => p.at.some((a) => a && a.cols > 1)) || !s.list.paras.some((p) => p.lines)) return null;
  const g = s.page, H = (g.land && g.w < g.h ? g.w : g.h) - g.t - g.b - g.hd - g.ft; let n = 0, last = null, reach = 0, row = null;
  // a table under its line may run over pages with no line of the body on them: how far down it reaches tells how many
  const tall = (a) => { const cells = a.table.rows.flat().filter((c) => c.rs === 1), at = {}; for (const c of cells) at[c.row] = Math.max(at[c.row] || 0, c.h); return Math.max(a.h || 0, Object.values(at).reduce((x, y) => x + y, 0)); };
  return s.list.paras.map((p, i) => {
    if (p.brk && i) { n++; last = null; }
    if (!p.lines) return null;
    const out = { start: n, end: n, breaks: [] };
    p.lines.forEach((l, k) => {
      const fell = last && (l.y < last.y || (l.y === last.y && l.x <= last.x));
      let by = fell ? 1 : 0;
      if (last && !k && reach && H > 0 && (fell || l.y - last.y - last.h - last.gap > 1500)) { const over = Math.floor(reach / H); by = Math.max(by, over + (l.y < reach % H - 300 ? 1 : 0)); row.end += Math.min(over, by); }
      n += by; if (by && k) out.breaks.push(l.at); if (!k) out.start = n;
      last = l;
    });
    out.end = n;
    const under = p.at.filter((a) => a && a.k === 'table' && !a.inline && a.flow === 'block'); reach = under.length ? last.y + under.reduce((x, a) => x + tall(a), 0) : 0; row = out;
    return out;
  });
}
// what stands on every page of a section: { num: { pos: 'BOTTOM_CENTER', form, side } or null, start: the first page's number (0: on
// from the section before), heads, foots: [{ on: 'both' | 'even' | 'odd', lists }] }
export function margins(s) {
  const all = s.list.paras.flatMap((p) => p.at).filter(Boolean), of = (foot) => all.filter((a) => a.off && a.foot === foot).map((a) => ({ on: a.on, lists: a.lists || [] }));
  return { num: all.find((a) => a.pages && a.pages.pos !== 'NONE')?.pages || null, start: all.find((a) => a.start && a.start.of === 'page')?.start.no || s.start || 0, heads: of(false), foots: of(true) };
}
export async function openHwp(bytes) {
  if (u32(bytes, 0) === 0xe011cfd0 && u32(bytes, 4) === 0xe11ab1a1) return openHwp5(bytes);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return openHwpx(bytes);
  if (utf8.decode(bytes.subarray(0, 23)).startsWith('HWP Document File V')) fail('한글 97 이전의 파일입니다. 한글에서 새 형식으로 저장한 뒤 올리세요.');
  return fail('열 수 없는 한글 파일입니다');
}
export const isHwp = (name) => /\.hwpx?$/i.test(name || '');

// ---------------------------------------------------------------- the numbers before a paragraph, in 한글's own forms
const HAN = '가나다라마바사아자차카타파하', JAMO = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ', ILI = '일이삼사오육칠팔구', CHN = '一二三四五六七八九';
const roman = (n) => [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((s, [v, t]) => { while (n >= v) { s += t; n -= v; } return s; }, '');
const tens = (n, d, t, h) => (n >= 1000 ? String(n) : (n >= 100 ? (n >= 200 ? d[(n / 100 | 0) - 1] : '') + h : '') + (n % 100 >= 10 ? (n % 100 >= 20 ? d[(n % 100 / 10 | 0) - 1] : '') + t : '') + (n % 10 ? d[n % 10 - 1] : ''));
const ring = (n, from, max) => (n <= max ? String.fromCodePoint(from + n - 1) : `(${n})`);
export function counted(n, form) {
  switch (form) {
    case 1: return ring(n, 0x2460, 20); case 2: return roman(n); case 3: return roman(n).toLowerCase();
    case 4: return String.fromCharCode(65 + (n - 1) % 26); case 5: return String.fromCharCode(97 + (n - 1) % 26);
    case 6: return ring(n, 0x24B6, 26); case 7: return ring(n, 0x24D0, 26); case 8: return HAN[(n - 1) % 14]; case 9: return ring(n, 0x326E, 14);
    case 10: return JAMO[(n - 1) % 14]; case 11: return ring(n, 0x3260, 14); case 12: return tens(n, ILI, '십', '백'); case 13: return tens(n, CHN, '十', '百'); case 14: return ring(n, 0x3280, 10);
    default: return String(n);
  }
}
