// 한글 files (.hwpx, .hwp 5) read, changed and written back, with no library and no DOM (tested in node).
// What is not changed is not made again: a paragraph nobody touched goes back byte for byte, and so do styles, pictures and
// every part of the file this app does not know. A changed paragraph is written anew from its characters, the character shape
// of each and the controls (a note, a table, a field) that stand among them.
//
// const d = await openHwp(bytes)   → { kind: 'hwpx' | 'hwp', sections: [{ list, page, outline }], char(id), para(id), border(id),
//                                      numbering(id), image(ref), changed(), text(), save() }
// list = { paras: [para] }; a para is never changed in place: edit(), split() and merge() put new ones in the list, so what
// was there before can be put back (되돌리기).
// para = { c: its characters, ch: [the shape of each], at: [the control standing there, or null], end, pid }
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
const para = (o) => ({ k: ++seq, c: '', ch: [], at: [], end: null, pid: '', dirty: false, ...o });
const listOf = (paras, o = {}) => ({ paras, was: paras.slice(), ...o });
const dirtyPara = (p) => p.dirty || p.at.some((a) => a && a.lists && a.lists.some(dirtyList));
export const dirtyList = (l) => l.paras.length !== l.was.length || l.paras.some((p, i) => p !== l.was[i] || dirtyPara(p));
// controls that show nothing of their own, or stand under the paragraph (a table): never lost by typing over the text around them
export const shown = (a) => !a || !(a.k === 'hid' || a.k === 'table' || a.k === 'box' || a.k === 'pic');
const clean = (t) => String(t).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/[\u0000-\u0008\u000b-\u001f\ufffc\ufffe\uffff]/g, '')
  .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');

// n characters from i taken out and text put there, in the shape of the one before it; a control that shows nothing stays
export function edit(p, i, n, text) {
  text = clean(text);
  const kept = [];
  for (let k = i; k < i + n; k++) if (!shown(p.at[k])) kept.push(k);
  const like = i > 0 && p.ch[i - 1] ? p.ch[i - 1] : p.ch[i] || p.end;
  return { ...p, dirty: true,
    c: p.c.slice(0, i) + text + kept.map(() => OBJ).join('') + p.c.slice(i + n),
    ch: [...p.ch.slice(0, i), ...Array.from(text.split(''), () => like), ...kept.map((k) => p.ch[k]), ...p.ch.slice(i + n)],
    at: [...p.at.slice(0, i), ...text.split('').map(() => null), ...kept.map((k) => p.at[k]), ...p.at.slice(i + n)],
    tags: (p.tags || []).map(([s, e, t]) => [s >= i + n ? s + text.length - n : Math.min(s, i), e >= i + n ? e + text.length - n : Math.min(e, i), t]).filter(([s, e]) => e > s) };
}
export function split(list, at, i) {
  const p = list.paras[at], cut = (a, b) => ({ c: p.c.slice(a, b), ch: p.ch.slice(a, b), at: p.at.slice(a, b),
    tags: (p.tags || []).map(([s, e, t]) => [Math.max(0, s - a), Math.min(b, e) - a, t]).filter(([s, e]) => e > s) });
  const end = i > 0 ? p.ch[i - 1] : p.end;
  list.paras = [...list.paras.slice(0, at), { ...p, ...cut(0, i), end, dirty: true }, { ...p, ...cut(i, p.c.length), k: ++seq, dirty: true, fresh: true }, ...list.paras.slice(at + 1)];
}
export function merge(list, at) {   // a paragraph put at the end of the one before it, whose look it takes
  const a = list.paras[at - 1], b = list.paras[at], n = a.c.length;
  list.paras = [...list.paras.slice(0, at - 1), { ...a, dirty: true, c: a.c + b.c, ch: a.ch.concat(b.ch), at: a.at.concat(b.at), end: b.c ? b.end : a.end,
    tags: [...(a.tags || []), ...(b.tags || []).map(([s, e, t]) => [s + n, e + n, t])] }, ...list.paras.slice(at + 1)];
  return n;
}
export function* walk(list, notes = true) {   // every paragraph, in reading order, those in tables and notes after the one they stand in
  for (const p of list.paras) {
    yield p;
    for (const a of p.at) if (a && a.lists && (notes || a.k !== 'note')) for (const l of a.lists) yield* walk(l, notes);
  }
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
const toxml = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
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
const color = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : /^#[0-9a-f]{8}$/i.test(v) ? '#' + v.slice(3).toLowerCase() : '');
const PIC = /^(?:pic)$/, SHAPE = /^(?:rect|ellipse|polygon|container|textart|curve|arc|line|connectLine|ole|chart|video|compose|dutmal|unknownObject)$/;

function hwpxSection(x) {
  const root = parseXml(x), refs = new Map();
  const shape = (a) => { let r = refs.get(a); if (!r) refs.set(a, r = { a, id: (/charPrIDRef\s*=\s*"([^"]*)"/.exec(a) || [])[1] || '0' }); return r; };
  const paras = (nodes) => nodes.map(one);
  const sub = (node, out = []) => { for (const c of node.k || []) { if (c.n === 'subList') { const ps = kids(c, 'p'); if (ps.length) out.push(listOf(paras(ps), { s: ps[0].s, e: ps[ps.length - 1].e, node: c })); } else if (c.k) sub(c, out); } return out; };
  const atom = (c) => {
    const a = { k: 'hid', s: c.s, e: c.e };
    const it = c.n === 'ctrl' ? c.k.find((q) => q.n !== '#') : c;
    if (!it) return a;
    if (it.n === 'footNote' || it.n === 'endNote') { a.k = 'note'; a.end = it.n === 'endNote'; }
    else if (it.n === 'tbl') { a.k = 'table'; a.lists = []; a.table = table(it, a.lists); const cap = kid(it, 'caption'); if (cap) { a.cap = sub(cap); a.lists.push(...a.cap); a.lists.sort((p, q) => p.s - q.s); } return a; }
    else if (PIC.test(it.n)) { a.k = 'pic'; a.img = attr(deep(it, 'img'), 'binaryItemIDRef'); size(a, it); }
    else if (it.n === 'equation') { a.k = 'eq'; const s = kid(it, 'script'); a.text = s ? unxml(x.slice(s.is, s.ie)).trim() : ''; }
    else if (it.n === 'autoNum') { a.k = 'num'; a.text = attr(it, 'num'); }
    else if (it.n === 'dutmal') { a.k = 'eq'; const s = kid(it, 'mainText'); a.text = s ? unxml(x.slice(s.is, s.ie)) : ''; }
    else if (SHAPE.test(it.n)) { a.k = 'box'; size(a, it); a.img = attr(deep(it, 'img'), 'binaryItemIDRef'); }
    else if (it.n === 'secPr') a.sec = it;
    else if (it.n === 'header' || it.n === 'footer' || it.n === 'hiddenComment') a.off = true;
    const l = sub(it); if (l.length) a.lists = l;
    return a;
  };
  const size = (a, it) => { const z = kid(it, 'sz'); a.w = num(z, 'width'); a.h = num(z, 'height'); };
  const table = (t, lists) => {
    const rows = kids(t, 'tr').map((r) => kids(r, 'tc').map((c) => {
      const ad = kid(c, 'cellAddr'), sp = kid(c, 'cellSpan'), z = kid(c, 'cellSz'), l = sub(c)[0] || listOf([], { s: 0, e: 0 });
      if (l.e) lists.push(l);
      return { list: l, col: num(ad, 'colAddr'), row: num(ad, 'rowAddr'), cs: num(sp, 'colSpan', 1), rs: num(sp, 'rowSpan', 1), w: num(z, 'width'), h: num(z, 'height'), bid: attr(c, 'borderFillIDRef'), va: attr(l.node, 'vertAlign') };
    }));
    return { rows, cols: num(t, 'colCnt'), w: num(kid(t, 'sz'), 'width') };
  };
  function one(node) {
    const p = para({ s: node.s, e: node.e, a: node.a, tag: /^<([^\s>/]+)/.exec(x.slice(node.s, node.s + 40))[1], pid: attr(node, 'paraPrIDRef'), brk: attr(node, 'pageBreak') === '1', rest: [] });
    const c = [];
    const put = (ch, ref, a = null) => { c.push(ch); p.ch.push(ref); p.at.push(a); };
    for (const r of node.k) {
      if (r.n === 'linesegarray') { p.seg = [r.s, r.e]; continue; }
      if (r.n !== 'run') { if (r.n !== '#') p.rest.push([r.s, r.e]); continue; }
      const ref = shape(r.a); p.end = ref;
      for (const q of r.k) {
        if (q.n === '#') continue;
        if (q.n !== 't') { put(OBJ, ref, atom(q)); continue; }
        for (const w of q.k) {
          if (w.n === '#') { for (const ch of (w.cdata ? x.slice(w.s, w.e) : unxml(x.slice(w.s, w.e))).replace(/[\r\n\ufffc]/g, '').split('')) put(ch, ref); continue; }
          const ch = { tab: '\t', lineBreak: '\n', nbSpace: '\u00a0', fwSpace: '\u2007', hyphen: '-' }[w.n];
          put(ch || OBJ, ref, { k: ch ? 'ch' : 'hid', t: true, s: w.s, e: w.e });
        }
      }
    }
    p.c = c.join('');
    if (!p.end) p.end = shape(' charPrIDRef="0"');
    return p;
  }
  const sec = root.k.find((n) => n.n !== '#'), top = kids(sec, 'p');
  if (!top.length) return { x, list: listOf([], { s: 0, e: 0 }), page: {}, outline: '' };
  const list = listOf(paras(top), { s: top[0].s, e: top[top.length - 1].e });
  const pr = list.paras.flatMap((p) => p.at).find((a) => a && a.sec)?.sec, pg = kid(pr, 'pagePr'), mg = kid(pg, 'margin');
  return { x, list, outline: attr(pr, 'outlineShapeIDRef'), page: { w: num(pg, 'width'), h: num(pg, 'height'), l: num(mg, 'left'), r: num(mg, 'right'), t: num(mg, 'top'), b: num(mg, 'bottom'), land: attr(pg, 'landscape') === 'NARROWLY' } };
}
function hwpxWrite(x, top) {
  // a stretch of the text with its lists written in place, and the layout 한글 kept for its lines (now untrue) left out
  const stretch = (s, e, lists, seg) => {
    let out = '', at = s;
    const cuts = [...(lists || []).map((l) => [l.s, l.e, l]), ...(seg ? [[seg[0], seg[1], null]] : [])].sort((a, b) => a[0] - b[0]);
    for (const [a, b, l] of cuts) { out += x.slice(at, a) + (l ? list(l) : ''); at = b; }
    return out + x.slice(at, e);
  };
  const atom = (a) => stretch(a.s, a.e, a.lists);
  const list = (l) => (dirtyList(l) ? l.paras.map(one).join('') : x.slice(l.s, l.e));
  function one(p) {
    if (!dirtyPara(p)) return x.slice(p.s, p.e);
    if (!p.dirty) return stretch(p.s, p.e, p.at.flatMap((a) => (a && a.lists) || []), p.seg);
    const ns = p.tag.replace(/[^:]*$/, '');
    let a = p.a, out = '';
    if (p.fresh) a = a.replace(/(\s)(id)="[^"]*"/, (m, s, k) => `${s}${k}="${Math.floor(Math.random() * 0x7ffffffe) + 1}"`).replace(/(pageBreak|columnBreak)="1"/g, '$1="0"');
    for (let i = 0; i < p.c.length || (!p.c.length && i === 0);) {
      const ref = p.ch[i] || p.end; let run = '', t = null;
      const flush = () => { if (t !== null) run += `<${ns}t>${t}</${ns}t>`; t = null; };
      for (; i < p.c.length && p.ch[i] === ref; i++) {
        const q = p.at[i], ch = p.c[i];
        if (q && !q.t) { flush(); run += atom(q); }
        else t = (t || '') + (q ? x.slice(q.s, q.e) : ch === '\t' ? `<${ns}tab width="0" leader="0" type="0"/>` : ch === '\n' ? `<${ns}lineBreak/>` : toxml(ch));
      }
      flush();
      out += `<${ns}run${ref.a}>${run || `<${ns}t/>`}</${ns}run>`;
      if (!p.c.length) break;
    }
    return `<${p.tag}${a}>${out}${p.fresh ? '' : p.rest.map(([s, e]) => x.slice(s, e)).join('')}</${p.tag}>`;
  }
  return x.slice(0, top.s) + list(top) + x.slice(top.e);
}

const FORMS = ['DIGIT', 'CIRCLED_DIGIT', 'ROMAN_CAPITAL', 'ROMAN_SMALL', 'LATIN_CAPITAL', 'LATIN_SMALL', 'CIRCLED_LATIN_CAPITAL', 'CIRCLED_LATIN_SMALL', 'HANGUL_SYLLABLE', 'CIRCLED_HANGUL_SYLLABLE', 'HANGUL_JAMO', 'CIRCLED_HANGUL_JAMO', 'HANGUL_PHONETIC', 'IDEOGRAPH', 'CIRCLED_IDEOGRAPH'];
const LINE = { SOLID: 'solid', DASH: 'dashed', DOT: 'dotted', DASH_DOT: 'dashed', DASH_DOT_DOT: 'dashed', LONG_DASH: 'dashed', CIRCLE: 'dotted', DOUBLE_SLIM: 'double', SLIM_THICK: 'double', THICK_SLIM: 'double', SLIM_THICK_SLIM: 'double' };
const ALIGN = ['justify', 'left', 'right', 'center', 'justify', 'justify'];

async function openHwpx(bytes) {
  const zip = readZip(bytes), byName = new Map(zip.map((e) => [e.name, e]));
  const text = async (n) => (byName.has(n) ? utf8.decode(await unpack(byName.get(n))) : '');
  const manifest = await text('META-INF/manifest.xml');
  if (/encryption-data/.test(manifest)) fail('암호가 걸린 한글 파일입니다. 한글에서 암호를 푼 뒤 올리세요.');
  const names = zip.map((e) => e.name).filter((n) => /^Contents\/section\d+\.xml$/i.test(n)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  if (!names.length) fail('본문이 없는 한글 파일입니다');
  const sections = [];
  for (const name of names) sections.push({ name, ...hwpxSection(await text(name)) });
  const head = parseXml(await text('Contents/header.xml')), items = new Map();
  const hpf = parseXml(await text('Contents/content.hpf'));
  for (const it of kids(deep(hpf, 'manifest'), 'item')) items.set(attr(it, 'id'), attr(it, 'href'));
  const by = (wrap, name) => { const m = new Map(); for (const n of kids(deep(head, wrap), name)) m.set(attr(n, 'id'), n); return m; };
  const chars = by('charProperties', 'charPr'), prs = by('paraProperties', 'paraPr'), fills = by('borderFills', 'borderFill'), nums = by('numberings', 'numbering'), buls = by('bullets', 'bullet');
  const fonts = new Map(); for (const f of kids(kids(deep(head, 'fontfaces'), 'fontface').find((f) => attr(f, 'lang') === 'HANGUL'), 'font')) fonts.set(attr(f, 'id'), attr(f, 'face'));
  const make = {
    char: (id) => { const n = chars.get(id); if (!n) return {}; const u = attr(kid(n, 'underline'), 'type'), s = attr(kid(n, 'strikeout'), 'shape'), sh = color(attr(n, 'shadeColor')); return { size: num(n, 'height', 1000) / 100, color: color(attr(n, 'textColor')), font: fonts.get(attr(kid(n, 'fontRef'), 'hangul')) || '', b: !!kid(n, 'bold'), i: !!kid(n, 'italic'), u: u === 'BOTTOM', s: !!s && s !== 'NONE' && s !== '3D', sup: !!kid(n, 'supscript'), sub: !!kid(n, 'subscript'), shade: sh, sp: num(kid(n, 'spacing'), 'hangul') }; },
    para: (id) => {
      const n = prs.get(id); if (!n) return {};
      const wide = kid(kid(n, 'switch'), 'case') || kid(n, 'switch') && kid(kid(n, 'switch'), 'default'), from = kid(n, 'margin') ? n : wide || n, per = from.n === 'case' ? 100 : 200;
      const mg = kid(from, 'margin'), v = (k) => num(kid(mg, k), 'value') / per, ls = kid(from, 'lineSpacing'), h = kid(n, 'heading');
      return { align: { LEFT: 'left', RIGHT: 'right', CENTER: 'center' }[attr(kid(n, 'align'), 'horizontal')] || 'justify', indent: v('intent'), left: v('left'), right: v('right'), prev: v('prev'), next: v('next'),
        lh: attr(ls, 'type') === 'PERCENT' ? num(ls, 'value', 160) / 100 : { pt: num(ls, 'value') / per, fixed: attr(ls, 'type') === 'FIXED' },
        head: { OUTLINE: 1, NUMBER: 2, BULLET: 3 }[attr(h, 'type')] || 0, num: attr(h, 'idRef'), level: num(h, 'level') };
    },
    border: (id) => { const n = fills.get(id); if (!n) return {}; const l = (k) => { const b = kid(n, k), t = LINE[attr(b, 'type')]; return t ? { t, w: parseFloat(attr(b, 'width')) || 0.12, c: color(attr(b, 'color')) } : null; }; return { l: l('leftBorder'), r: l('rightBorder'), t: l('topBorder'), b: l('bottomBorder'), fill: color(attr(deep(n, 'winBrush'), 'faceColor')) }; },
    numbering: (id) => { const n = nums.get(id); return n ? kids(n, 'paraHead').map((h) => ({ start: num(h, 'start', 1), form: Math.max(0, FORMS.indexOf(attr(h, 'numFormat'))), text: h.k.filter((q) => q.n === '#').map((q) => unxml(headText.slice(q.s, q.e))).join('') })) : null; },
    bullet: (id) => attr(buls.get(id), 'char') || '•',
  };
  const headText = await text('Contents/header.xml');
  const image = async (ref) => { const e = byName.get(items.get(ref)) || zip.find((z) => z.name.startsWith('BinData/' + ref + '.')); return e ? { name: e.name, bytes: await unpack(e) } : null; };
  return finish({ kind: 'hwpx', sections, make, image, async write(next) {
    const fresh = new Map();
    for (const s of sections) if (dirtyList(s.list)) fresh.set(s.name, enc.encode(hwpxWrite(s.x, s.list)));
    if (byName.has('Preview/PrvText.txt')) fresh.set('Preview/PrvText.txt', enc.encode(next));
    const out = [];
    for (const e of zip) {
      const b = fresh.get(e.name);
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
const T = { FACE: 19, BORDER: 20, CHAR: 21, NUM: 23, BULLET: 24, PARA: 25, BIN: 18, MAP: 17, P: 66, TEXT: 67, SHAPES: 68, SEG: 69, RANGE: 70, CTRL: 71, LIST: 72, PAGE: 73, COMP: 76, TABLE: 77, PIC: 85, EQ: 88 };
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

function hwpSection(b) {
  const refs = new Map(), shape = (id) => { let r = refs.get(id); if (!r) refs.set(id, r = { id }); return r; };
  const lists = (r, out = []) => {
    for (let i = 0; i < r.k.length; i++) {
      const c = r.k[i];
      if (c.tag === T.LIST) { const ps = []; let j = i + 1; while (j < r.k.length && r.k[j].tag === T.P) ps.push(r.k[j++]); if (ps.length) out.push(listOf(ps.map(one), { s: ps[0].s, e: last(ps[ps.length - 1]), head: c, level: ps[0].level })); i = j - 1; }
      else if (c.tag !== T.P) lists(c, out);
    }
    return out;
  };
  const under = (r, tag) => { for (const c of r.k) { if (c.tag === tag) return c; const d = c.tag !== T.P && under(c, tag); if (d) return d; } return null; };
  const atom = (code, raw, r) => {
    const a = { k: 'hid', raw, code };
    if (code === 9) { a.k = 'ch'; return a; }
    if (!r) return a;
    a.rec = r; a.s = r.s; a.e = last(r);
    const id = r.d.length >= 4 ? word(r.d) : '', l = lists(r);
    if (l.length) a.lists = l;
    if (id === 'fn  ' || id === 'en  ') { a.k = 'note'; a.end = id === 'en  '; }
    else if (id === 'tbl ') {
      a.k = 'table'; const t = under(r, T.TABLE), n = t ? u16(t.d, 4) : 0, cells = l.filter((x) => t && x.s > t.s), rows = Array.from({ length: n }, () => []);
      for (const x of cells) { const d = x.head.d; if (d.length < 34) continue; const c = { list: x, col: u16(d, 8), row: u16(d, 10), cs: u16(d, 12) || 1, rs: u16(d, 14) || 1, w: u32(d, 16), h: u32(d, 20), bid: String(u16(d, 32)), va: ['TOP', 'CENTER', 'BOTTOM'][u32(d, 4) >>> 5 & 3] }; (rows[c.row] || rows[0] || []).push(c); }
      a.cap = l.filter((x) => !t || x.s < t.s); a.table = { rows, cols: t ? u16(t.d, 6) : 0, w: r.d.length >= 20 ? u32(r.d, 16) : 0 };
    } else if (id === 'gso ') {
      const pic = under(r, T.PIC); a.w = u32(r.d, 16); a.h = u32(r.d, 20); a.k = pic ? 'pic' : 'box'; if (pic && pic.d.length >= 73) a.img = u16(pic.d, 71);
    } else if (id === 'eqed') { const q = under(r, T.EQ); a.k = 'eq'; a.text = q ? utf16.decode(q.d.subarray(6, 6 + u16(q.d, 4) * 2)).trim() : ''; }
    else if (id === 'atno') { a.k = 'num'; a.text = String(u16(r.d, 8)); }
    else if (id === 'secd') a.sec = r;
    else if (id === 'head' || id === 'foot' || id === 'tcmt') a.off = true;
    return a;
  };
  function one(r) {
    const get = (t) => r.k.find((c) => c.tag === t), tx = get(T.TEXT), cs = get(T.SHAPES), rt = get(T.RANGE), d = r.d, ctrls = r.k.filter((c) => c.tag === T.CTRL);
    const p = para({ s: r.s, e: last(r), head: d, level: r.level, pid: String(u16(d, 8)), brk: !!(d[11] & 4), rest: r.k.filter((c) => ![T.TEXT, T.SHAPES, T.SEG, T.RANGE, T.CTRL].includes(c.tag)), tags: [], seg: get(T.SEG) });
    const t = tx ? tx.d : new Uint8Array(0), sh = []; let ci = 0, si = 0, c = '';
    for (let o = 0; cs && o + 8 <= cs.d.length; o += 8) sh.push([u32(cs.d, o), shape(u32(cs.d, o + 4))]);
    if (!sh.length) sh.push([0, shape(0)]);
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
    return p;
  }
  const top = records(b), i0 = top.findIndex((r) => r.tag === T.P), ps = [];
  for (let i = i0; i >= 0 && i < top.length && top[i].tag === T.P; i++) ps.push(top[i]);   // (what follows them, 메모, goes back as it is)
  const list = ps.length ? listOf(ps.map(one), { s: ps[0].s, e: last(ps[ps.length - 1]), level: 0 }) : listOf([], { s: 0, e: 0 });
  const sec = list.paras.flatMap((p) => p.at).find((a) => a && a.sec)?.sec, pg = sec && under(sec, T.PAGE), v = (i) => (pg ? u32(pg.d, i * 4) : 0);
  return { b, list, outline: sec && sec.d.length >= 20 ? String(u16(sec.d, 18)) : '', page: { w: v(0), h: v(1), l: v(2), r: v(3), t: v(4), b: v(5), land: pg && pg.d.length >= 40 ? !!(u32(pg.d, 36) & 1) : false } };
}
function hwpWrite(b, top) {
  const out = [];
  // the records from s to e, with the lists among them written in place: how many paragraphs a list holds is told by its head
  const stretch = (s, e, lists, skip) => {
    let at = s;
    const cuts = [...(lists || []).filter(dirtyList).flatMap((l) => [[l.head.s, l.head.e, () => { const d = l.head.d.slice(); d[0] = l.paras.length & 255; d[1] = l.paras.length >> 8; out.push(record(T.LIST, l.head.level, d)); }], [l.s, l.e, () => list(l)]]), ...(skip || []).map((r) => [r.s, r.e, () => {}])].sort((x, y) => x[0] - y[0]);
    for (const [x, y, f] of cuts) { out.push(b.subarray(at, x)); f(); at = y; }
    out.push(b.subarray(at, e));
  };
  const list = (l) => l.paras.forEach((p, i) => one(p, i === l.paras.length - 1));
  function one(p, end) {
    const flag = !!(p.head[3] & 0x80);
    if (!dirtyPara(p) && flag === end) { out.push(b.subarray(p.s, p.e)); return; }
    const h = p.head.slice(), v = new DataView(h.buffer), L = p.level + 1;
    if (!p.dirty) {   // only what stands in it changed, or its place in the list: its own lines' layout is left out
      v.setUint32(0, ((u32(h, 0) & 0x7fffffff) | (end ? 0x80000000 : 0)) >>> 0, true);
      const inner = p.at.flatMap((a) => (a && a.lists) || []), re = inner.some(dirtyList) && p.seg;
      if (re) v.setUint16(16, 0, true);
      out.push(record(T.P, p.level, h));
      stretch(p.s + (u32(b, p.s) >>> 20 === 0xfff ? 8 : 4) + p.head.length, p.e, inner, re ? [p.seg] : []);
      return;
    }
    const units = [], pos = [], shapes = []; let n = 0, mask = u32(h, 4) & 0x800, was = null;   // (bit 11 as 한글 left it: it is set where nothing stands, too)
    const uni = (w) => { units.push(new Uint8Array([w & 255, w >> 8])); n++; };
    for (let i = 0; i < p.c.length; i++) {
      pos.push(n);
      if (p.ch[i] !== was) shapes.push([n, (was = p.ch[i]).id]);
      const a = p.at[i], w = p.c.charCodeAt(i);
      if (a) { units.push(a.raw); n += a.raw.length / 2; if (a.code < 32) mask |= 1 << a.code; }
      else if (w === 9) { const t = new Uint8Array(16); t[0] = t[14] = 9; units.push(t); n += 8; mask |= 1 << 9; }
      else { uni(w); if (w === 10) mask |= 1 << 10; }
    }
    pos.push(n);
    if (!shapes.length || (p.c.length && p.end !== was)) shapes.push([n, p.end.id]);
    if (n) uni(13); else n = 1;
    const sh = new DataView(new ArrayBuffer(shapes.length * 8)); shapes.forEach(([s, id], i) => { sh.setUint32(i * 8, s, true); sh.setUint32(i * 8 + 4, id, true); });
    const rt = new DataView(new ArrayBuffer(p.tags.length * 12)); p.tags.forEach(([s, e, t], i) => { rt.setUint32(i * 12, pos[s], true); rt.setUint32(i * 12 + 4, pos[e], true); rt.setUint32(i * 12 + 8, t, true); });
    v.setUint32(0, (n | (end ? 0x80000000 : 0)) >>> 0, true); v.setUint32(4, mask >>> 0, true); v.setUint16(12, shapes.length, true); v.setUint16(14, p.tags.length, true); v.setUint16(16, 0, true);
    if (p.fresh) { h[11] = 0; if (h.length >= 22) v.setUint32(18, 0, true); }
    out.push(record(T.P, p.level, h));
    if (units.length) out.push(record(T.TEXT, L, join(units)));
    out.push(record(T.SHAPES, L, new Uint8Array(sh.buffer)));
    if (p.tags.length) out.push(record(T.RANGE, L, new Uint8Array(rt.buffer)));
    for (const a of p.at) if (a && a.rec) stretch(a.s, a.e, a.lists);
    if (!p.fresh) for (const r of [...p.extra, ...p.rest]) out.push(b.subarray(r.s, last(r)));
  }
  out.push(b.subarray(0, top.s)); list(top); out.push(b.subarray(top.e));
  return join(out);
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
  for (const e of entries) sections.push({ entry: e, ...hwpSection(await open(e)) });
  const by = {}; const flat = (rs) => { for (const r of rs) { (by[r.tag] = by[r.tag] || []).push(r.d); flat(r.k); } };
  const info = cf.find('DocInfo'); if (info) flat(records(await open(info)));
  const str = (d, o) => utf16.decode(d.subarray(o + 2, o + 2 + u16(d, o) * 2)), at = (t, i) => (by[t] || [])[i];
  const make = {
    // (한글 sets the strike bits with a 3D line, 13 and up, where it draws none)
    char: (id) => { const d = at(T.CHAR, id); if (!d || d.length < 64) return {}; const p = u32(d, 46), sh = u32(d, 60), f = at(T.FACE, u16(d, 0)); return { size: i32(d, 42) / 100, color: bgr(u32(d, 52)), font: f ? str(f, 1) : '', i: !!(p & 1), b: !!(p & 2), u: (p >>> 2 & 3) === 1, s: !!(p >>> 18 & 7) && (p >>> 26 & 15) < 13, sup: !!(p >>> 15 & 1), sub: !!(p >>> 16 & 1), shade: sh === 0xffffff ? '' : bgr(sh), sp: d[21] << 24 >> 24 }; },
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
  return finish({ kind: 'hwp', sections, make, image, async write(next) {
    const fresh = new Map(), prv = cf.find('PrvText');
    for (const s of sections) if (dirtyList(s.list)) { const b = hwpWrite(s.b, s.list); fresh.set(s.entry, packed ? await deflate(b) : b); }
    if (prv) { const t = next.replace(/\n/g, '\r\n'), d = new Uint8Array(t.length * 2); for (let i = 0; i < t.length; i++) { d[i * 2] = t.charCodeAt(i) & 255; d[i * 2 + 1] = t.charCodeAt(i) >> 8; } fresh.set(prv, d); }
    return writeCompound(cf.list.map((e) => (fresh.has(e) ? { ...e, data: fresh.get(e) } : e)));
  } });
}

/* ================= both ================= */
function finish(d) {
  const keep = (f) => { const m = new Map(); return (id) => { if (!m.has(id)) m.set(id, f(id)); return m.get(id); }; };
  for (const [k, f] of Object.entries(d.make)) d[k] = keep(f);
  d.changed = () => d.sections.some((s) => dirtyList(s.list));
  d.text = () => { const out = []; for (const s of d.sections) for (const p of walk(s.list)) out.push(plain(p)); return out; };
  // the file with what was changed; read again and held against what is on screen before anyone is given it
  d.save = async () => {
    const want = d.text(), out = await d.write(want.filter((t) => t.trim()).join('\n').slice(0, 1000)), back = (await openHwp(out)).text();
    if (back.length !== want.length || back.some((t, i) => t !== want[i])) fail('저장할 파일을 확인하지 못했습니다');
    return out;
  };
  return d;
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
