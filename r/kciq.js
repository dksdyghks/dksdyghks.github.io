// 책장 — KCI 법학 논문을 낱말로 찾기. The index kciq/ (made from the law papers gathered into shelf/kci/law/ by
// _tools/kci_index.py, which describes its files) holds, for every two letters next to each other in a paper's title, authors
// and journal, and in the start of its abstract, the papers that have them (two lists: in the title, else only in the
// abstract). A search keeps the papers holding every piece of every word asked — first those whose title holds them all, then
// those whose abstract does — each newest first. f.bin carries every paper's journal, month and times-cited, so the whole set
// is narrowed (by journal, by year) and ordered (최신·피인용) without reading a row. Rows for the page shown come from m/.
// A published row keeps its number and never changes; the manifest says which rows stand, newest first (order.bin). Here a
// paper goes by its place in that order (0 the newest); v.at and v.order turn one into the other.
// What those pieces cannot answer has files of its own (x/, _tools/kci_words.py): hanja read in Hangul, words written with a
// space or without, Latin words, DOIs, article numbers, short names, misspellings. Without them (an index made before, a
// file that does not come) the pieces alone answer.
// The files are fetched as needed, each checked against the hash the manifest gives it, and kept on this device under that
// hash until a manifest no longer names it, so a search asked again, or offline, is answered at once.
import * as store from './store.js';
import * as paperonly from './paperonly.js';
import * as naming from './naming.js';
import * as terms from './terms.js';

const BASE = new URL('../1502/kciq/', import.meta.url);
const LETTERS = /[^0-9A-Za-zㄱ-ㆎ가-힣㐀-䶿一-鿿豈-﫿]+/g;
export const words = (q) => String(q || '').normalize('NFKC').replace(LETTERS, ' ').toLowerCase().split(' ').filter(Boolean);
// a word's ending particle, as typed ('직업의 자유', '헌법재판소의 결정'), is not asked for: '업의' would leave out every title
// that says '직업선택의'; a two-letter word (정의, 국가) is left as it is. (_tools/kci_words.py reads PARTICLE from here.
// Two particles together go as one, '법원에의 접근' — but '결과의', '도로의' are nouns with one; and '도' ends more words, 행정지도 · 준강도 · 신뢰도, than it follows.)
const PARTICLE = /(?:에서의|에게의|으로부터의|(?<!으)로부터의|으로서의|(?<!으)로서의|으로의|(?<![으도항진경통])로의|에의|(?<![결효성초경통교학])과의|와의|까지의|부터의|에서는|에서도|에게는|에는|에도|으로서|에서|에게|으로|부터|까지|로서|의|은|는|이|가|을|를|에|와|과|로|만)$/;
export const bare = (w) => { if (!/[가-힣]$/.test(w) || w.length < 3) return w; const b = w.replace(PARTICLE, ''); return b.length >= 2 ? b : w.replace(/의$/, ''); };
// the words that only join others ('감사원에 의한 직무감찰') or only ask ('승계 여부'): not asked for while two others are
const JOINS = /^(?:대한|대하여|관한|관하여|관련하여|관련한|관련된|의한|의하여|위한|위하여|따른|통한|있어서|있어서의|어떤|어떻게|어떠한지|및|또는|여부|[있없하되]는[가지])$/;
// (a verb that asks is the noun it is made of — '확약을 철회할 수 있는가' 철회 — or none: '정할 수 있는가', '재심이 허용되는지'.
// '특허를 받을 수 있는 권리' asks nothing)
const ASKS = /(?:(?!(?:인정|허용|적용|성립|해당|행사)[할될])(\S{2,})[할될]|\S+) 수 [있없](?:는[가지]|을까)(?!\S)|(?:(?!(?:인정|허용|적용|성립|해당)[하되])(\S{2,})|\S+)[하되]는[가지](?!\S)/g;
const nouns = (q) => { const all = words(q), some = words(all.join(' ').replace(ASKS, '$1$2')); return some.length ? some : all; };
const keyed = (q) => { const all = nouns(q), some = all.filter((w) => !JOINS.test(w)); return some.length > 1 ? some : all; };
export const asked = (q) => keyed(terms.shorten(q));
const piecesOf = (w) => { const out = []; for (let i = 0; i + 1 < w.length; i++) { const p = w.slice(i, i + 2); if (!/\d/.test(p) && !out.includes(p)) out.push(p); } return out; };
// (Latin words of two letters or more, by three: ' ai' the beginning of one. asksOf asks for the beginning of a short word
// alone: 'ai' is not in 'fair', but a Bundesverfassungsgericht is a Verfassungsgericht)
const latinOf = (w) => (w.match(/[a-z]{2,}/g) || []).flatMap((run) => Array.from({ length: run.length - 1 }, (_, i) => (' ' + run).slice(i, i + 3)));
const hash32 = (p) => { let h = 0; for (let i = 0; i < p.length; i++) h = (Math.imul(h, 31) + p.charCodeAt(i)) >>> 0; return h; };
const shardOf = (p, n) => hash32(p) % n;

const broken = (code, more) => Object.assign(new Error('kciq'), { code, ...more });

let verP = null;
function version() {
  return verP || (verP = (async () => {
    const saved = await store.get('kv', 'kq:index').catch(() => null);
    let now = null;
    try { const r = await store.load(new URL('index.json', BASE), { cache: 'no-cache' }); if (r.ok) now = await r.json(); }
    catch (e) { /* offline: the index last opened on this device stands in */ }
    // (a new index is taken up once the files every search reads are here; till then the one before it answers)
    let failed = null;
    for (const v of [now, saved]) if (v?.files) {
      try {
        const ix = await opened(v);
        if (v === now) store.put('kv', 'kq:index', v).catch(() => {});
        forget(v);
        return ix;
      } catch (e) { failed ||= e; }
    }
    verP = null;
    if (failed) throw failed;
    return null;
  })());
}
// 새로고침: the index on the server is taken up when it is another than the one open (it is made anew every night)
export async function anew() {
  try {
    const [v, r] = await Promise.all([verP, fetch(new URL('index.json', BASE), { cache: 'no-cache' })]), now = r.ok && await r.json();
    if (now?.files && v?.files && JSON.stringify(now.files) !== JSON.stringify(v.files)) verP = null;
  } catch (e) { /* the one open goes on */ }
}
// A manifest with its order and the rows newer than the shards (see _tools/kci_index.py) read.
async function opened(manifest) {
  const v = { ...manifest, stopSet: new Set(manifest.stop), at: new Int32Array(manifest.slots).fill(-1), order: new Uint32Array(manifest.n), tail: [], memo: new Map(), x: {} };
  for (const name of Object.keys(manifest.files)) { const m = /^x\/([a-z])\d+\.bin$/.exec(name); if (m) v.x[m[1]] = (v.x[m[1]] || 0) + 1; }
  const first = Math.floor(v.base / v.block), count = Math.ceil(v.slots / v.block);
  const [runs, ...late] = await Promise.all([part(v, 'order.bin', varints), ...Array.from({ length: v.base < v.slots ? count - first : 0 }, (_, i) => blockLines(v, first + i))]);
  let place = 0;
  for (let i = 0; i < runs.length; i += 2) for (let k = 0; k < runs[i + 1]; k++) { v.order[place] = runs[i] + k; v.at[runs[i] + k] = place++; }
  if (place !== v.n) throw broken('unavailable');
  for (let id = v.base; id < v.slots; id++) if (v.at[id] >= 0) v.tail.push(tailRow(v, v.at[id], late[Math.floor(id / v.block) - first][id % v.block].split('\t')));
  return v;
}
// a newer row, as the shards and f.bin would hold it
function tailRow(v, place, row) {
  const title = words([row[12], row[11], v.journals[Number(row[2])][0]].join(' ')).join(' ');
  return { place, row, title, rest: words(row.slice(13).join(' ')).join(' '), journal: v.journals[Number(row[2])][0], j: Number(row[2]), ym: Number(row[3].slice(0, 4)) * 13 + Number(row[3].slice(4)), c: Math.min(Number(row[9]), 65535), open: Number(row[8]) & 1 };
}
// … and as x/ would (more_files of _tools/kci_words.py, for one row): two sets each, the title's and the rest's — each kind
// made when first asked for
const hangul = (t) => (naming.HAS_HAN.test(t) ? naming.hangulize(t) : t);
const MORE = {
  h: (texts) => texts.filter((t) => naming.HAS_HAN.test(t)).flatMap((t) => { const plain = words(t); return words(naming.hangulize(t)).flatMap((w, i) => (w === plain[i] ? [] : [...piecesOf(w), ...piecesOf(naming.soft(w))])); }),
  j: (texts) => texts.flatMap((t) => { const ws = words(hangul(t)); return ws.slice(1).flatMap((w, i) => [jointOf(ws[i], w), jointOf(bare(ws[i]), w)]).filter(Boolean); }),
  l: (texts) => texts.flatMap(words).flatMap(latinOf),
};
function tailMore(x, kind) {
  const have = x.more ||= {};
  if (have[kind]) return have[kind];
  const { row } = x, head = [row[12], ...row[11].split('·'), x.journal];
  const rest = kind === 'l' ? row.slice(13) : (/^주제어: /.test(row[13]) ? row[13].slice(5) : row[14] || '').split(/,\s*/).filter(Boolean);
  return have[kind] = [new Set(MORE[kind](head)), new Set(MORE[kind](rest))];
}
// the piece across the space between two words ('기본권', '충돌' → 권충), one side at least Hangul
const jointOf = (a, b) => { const p = a.slice(-1) + b[0]; return /^(?:[가-힣][가-힣a-z]|[a-z][가-힣])$/.test(p) ? p : ''; };
// { a number KCI gave a paper it registered twice: the number the paper is kept under }, by the index last opened on this device
export const dropped = async () => (await store.get('kv', 'kq:index').catch(() => null))?.moved || {};
let forgot = false;   // the files no longer named are let go (once a session)
async function forget(v) {
  if (forgot) return; forgot = true;
  const named = new Set(['kq:index', ...Object.keys(v.files).map((name) => keyOf(v, name))]);
  try { for (const k of await store.keys('kv')) if (typeof k === 'string' && k.startsWith('kq:') && !named.has(k)) store.del('kv', k).catch(() => {}); } catch (e) { /* kept */ }
}
const keyOf = (v, name) => 'kq:' + name + ':' + v.files[name];
const hashOf = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).subarray(0, 5), (b) => b.toString(16).padStart(2, '0')).join('');
const kept = new Map();   // the files read in this session, as `read` made them of their bytes
function part(v, name, read) {
  const key = keyOf(v, name);
  if (kept.has(key)) return kept.get(key);
  const p = (async () => {
    const have = await store.get('kv', key).catch(() => null);
    if (have) return read(have);
    if (!navigator.onLine) throw broken('offline');
    const url = new URL(name, BASE);
    url.searchParams.set('v', v.files[name]);
    const r = await store.load(url);
    if (!r.ok && r.status !== 404) throw broken('unavailable');
    const bytes = r.ok && await r.arrayBuffer();
    // (another release's file, or none: this manifest is no longer, or not yet, the site's)
    if (!bytes || await hashOf(bytes) !== v.files[name]) throw broken('unavailable', { changed: true });
    store.put('kv', key, bytes).catch(() => {});
    return read(bytes);
  })();
  kept.set(key, p);
  p.catch(() => kept.delete(key));
  return p;
}
// a file of x/: null when this index has none, or it cannot be had now (told: the answer given without it is not kept)
async function extra(v, name, read, told) {
  if (!v.files[name]) return null;
  try { return await part(v, name, read); } catch (e) { if (told) told.thin = true; return null; }
}
// what is worked out once from an opened index (tried again when it failed)
function once(v, what, make) {
  if (!v.memo.has(what)) {
    const p = make();
    v.memo.set(what, p);
    p.catch(() => v.memo.delete(what));
  }
  return v.memo.get(what);
}
function varints(buf) {
  const u8 = new Uint8Array(buf);
  let n = 0;
  for (const b of u8) if (b < 128) n++;
  const out = new Uint32Array(n);
  for (let i = 0, k = 0; k < n; k++) {
    let x = 0, s = 1, b;
    do { b = u8[i++]; x += (b & 0x7f) * s; s *= 128; } while (b & 0x80);
    out[k] = x;
  }
  return out;
}
// for every paper, by its place: its journal, ym (year*13+month, month 0 when unknown) and times cited
const fields = (v) => once(v, 'fields', async () => {
  // (fz.bin: the same column by column, packed; f.bin row by row, for an index or an engine without it)
  const packed = v.files['fz.bin'] && typeof DecompressionStream === 'function', step = packed ? 2 : 7, one = packed ? v.base : 1;
  const dv = packed ? await part(v, 'fz.bin', async (buf) => new DataView(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
    : await part(v, 'f.bin', (buf) => new DataView(buf));
  const f = { j: new Uint16Array(v.n), ym: new Uint16Array(v.n), c: new Uint16Array(v.n), open: new Uint8Array(v.n) };
  for (let id = 0; id < v.base; id++) {
    const k = v.at[id], o = id * step;
    if (k >= 0) { f.j[k] = dv.getUint16(o, true); f.ym[k] = dv.getUint16(2 * one + o, true); f.c[k] = dv.getUint16(4 * one + o, true); f.open[k] = dv.getUint8(6 * one + (packed ? id : o)) & 1; }
  }
  for (const x of v.tail) { f.j[x.place] = x.j; f.ym[x.place] = x.ym; f.c[x.place] = x.c; f.open[x.place] = x.open; }
  return f;
});
// one shard: its pieces and where each one's two lists are (title, abstract)
function shard(buf) {
  const dv = new DataView(buf), n = dv.getUint16(0, true), dir = new Map();
  let off = 2 + n * 20;
  for (let i = 0; i < n; i++) {
    const o = 2 + i * 20, lists = [];
    for (let f = 0; f < 2; f++) { const len = dv.getUint32(o + 4 + f * 8, true); lists.push(new Uint8Array(buf, off, len)); off += len; }
    dir.set(String.fromCharCode(dv.getUint16(o, true), dv.getUint16(o + 2, true)), lists);
  }
  return dir;
}
// a piece's rows, ascending, each with where it holds the piece (0 title, 1 abstract)
function heldBy(lists) {
  const [a, b] = lists.map((bytes) => { const ids = varints(bytes); for (let k = 1; k < ids.length; k++) ids[k] += ids[k - 1]; return ids; });
  const n = a.length + b.length, ids = new Uint32Array(n), lvl = new Uint8Array(n);
  for (let k = 0, i = 0, j = 0; k < n; k++) {
    const rest = i === a.length || (j < b.length && b[j] < a[i]);
    ids[k] = rest ? b[j++] : a[i++]; lvl[k] = rest ? 1 : 0;
  }
  return { ids, lvl };
}
// the rows either list has, each with the better of its places
function union(a, b) {
  if (!a || !b) return a || b;
  if (!a.ids.length || !b.ids.length) return a.ids.length ? a : b;
  const ids = new Uint32Array(a.ids.length + b.ids.length), lvl = new Uint8Array(ids.length);
  let n = 0;
  for (let i = 0, j = 0; i < a.ids.length || j < b.ids.length; n++) {
    const x = i < a.ids.length ? a.ids[i] : Infinity, y = j < b.ids.length ? b.ids[j] : Infinity;
    ids[n] = Math.min(x, y);
    lvl[n] = Math.min(x <= y ? a.lvl[i] : 9, y <= x ? b.lvl[j] : 9);
    if (x <= y) i++;
    if (y <= x) j++;
  }
  return { ids: ids.subarray(0, n), lvl: lvl.subarray(0, n) };
}
function intersect(lists) {
  lists.sort((a, b) => a.ids.length - b.ids.length);
  let { ids, lvl } = lists[0];
  for (let j = 1; j < lists.length && ids.length; j++) {
    const other = lists[j], keepI = [], keepL = [];
    let lo = 0;
    for (let k = 0; k < ids.length; k++) {
      const x = ids[k];
      let hi = other.ids.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (other.ids[mid] < x) lo = mid + 1; else hi = mid; }
      if (lo < other.ids.length && other.ids[lo] === x) { keepI.push(x); keepL.push(Math.max(lvl[k], other.lvl[lo])); }
    }
    ids = keepI; lvl = keepL;
  }
  return { ids, lvl };
}
// the places of the pieces that are not papers (paperonly.js): the listed rows, and of those after the list the ones told by
// what they say (files a device has: it read them whole while they were after `base`)
const asides = (v) => once(v, 'asides', async () => {
  const { upto, rows } = paperonly.listed(v), out = new Set(rows.map((id) => v.at[id])), first = Math.floor((upto || v.base) / v.block);
  const blocks = await Promise.all(Array.from({ length: Math.ceil(v.slots / v.block) - first }, (_, i) => blockLines(v, first + i)));
  blocks.flat().forEach((line, i) => {
    const id = first * v.block + i;
    if (id >= upto && v.at[id] >= 0 && paperonly.aside(rowFrom(v, line.split('\t')))) out.add(v.at[id]);
  });
  return out;
});
// what was found, each as hit(place, level) → the places, newest first, and their levels
// (level: 0 the words side by side in the title, 1 in the title, 2 in the abstract or the keywords, 3 one word's letters in pieces)
const hit = (place, level) => place * 4 + level;
const AT = ['title', 'title', 'abstract', 'pieces'];
function found(hits, more) {
  const both = Uint32Array.from(hits).sort();
  return { ids: both.map((x) => x >>> 2), lvl: Uint8Array.from(both, (x) => x & 3), common: false, left: [], ...more };
}
// A place belongs to one manifest. Retry the whole operation once with the
// site's manifest after a mismatch, never combine files from two editions.
async function withIndex(read) {
  for (let pass = 0; ; pass++) {
    const pending = version();
    try { return await read(await pending); }
    catch (e) {
      if (!e?.changed) throw e;
      if (pending === verP) verP = null;
      if (pass) throw e;
    }
  }
}

// Numbers are absent from the word index. For a direct statute citation,
// verify the whole reference in one field. A title must never supply the law
// for an unrelated article number in its abstract.
// ('民法 第103條 第2項' is asked as 민법 제103조 제2항)
const lawful = (t) => (/第\s*\d+\s*[條項號]|[法律令則例]\s*\d+\s*條/.test(t) ? t.replace(/(第)?(\s*\d+\s*)([條項號])/g, (_, no, n, unit) => (no ? '제' : '') + n + { 條: '조', 項: '항', 號: '호' }[unit]).replace(/[一-鿿豈-﫿]+(?=\s*제?\s*\d+\s*조)/g, (w) => hangul(w)) : t);
// (a law by a name lawyers shorten or write long: 국배법 · 형소법 · 집시법 … ask the whole name too, and the whole name its short one)
const lawTight = (s) => String(s || '').replace(/\s+/g, '');
const lawAlias = new Map();
for (const [short, name] of terms.SHORT || []) if (lawTight(short)) { if (!lawAlias.has(lawTight(short))) lawAlias.set(lawTight(short), new Set()); lawAlias.get(lawTight(short)).add(lawTight(name)); if (!lawAlias.has(lawTight(name))) lawAlias.set(lawTight(name), new Set()); lawAlias.get(lawTight(name)).add(lawTight(short)); }
const lawForms = (law) => [...new Set([lawTight(law), ...(lawAlias.get(lawTight(law)) || [])])].filter(Boolean);
// ('제5조' and '5조' alike: the article of the law named, or article 5 wherever it is cited when no law is named)
function provision(q) {
  const text = lawful(String(q || '').normalize('NFKC')).trim();
  if (text.length > 140 || !/\d\s*조/.test(text)) return null;
  const clean = text.replace(/[「」『』]/g, '').replace(/\s+/g,'').replace(/[.。]$/, '');
  const m = /^([가-힣]{1,55}(?:법률|법|시행령|시행규칙|조례|규칙))?제?(\d{1,4})조(?:의(\d{1,3}))?(?:제?(\d{1,3})항)?(?:제?(\d{1,3})호)?$/.exec(clean);
  if (!m) return null;
  const [,law,article,branch,para,item] = m;
  const prefix = law ? '(?:^|[^가-힣])(?:구|현행|개정|신|대한민국)?(?:' + lawForms(law).map((n) => [...n].join('\\s*')).join('|') + ')\\s*[」』)]?\\s*[(]?\\s*' : '(?:^|[^0-9])';
  const number = '제?' + '\\s*' + article + '\\s*조';
  const tail = (branch ? '\\s*의\\s*'+branch+'(?!\\d)' : '(?!\\s*의\\s*\\d)') +
    (para ? '\\s*제?\\s*'+para+'\\s*항' : '') +
    (item ? '\\s*제?\\s*'+item+'\\s*호(?!\\s*의\\s*\\d)' : '');
  // Carry the name only through explicit lists, e.g. 헌법 제12조 제3항, 제16조.
  const prior = law ? String.raw`(?:제\s*\d{1,4}\s*조(?:\s*의\s*\d{1,3})?(?:\s*제\s*\d{1,3}\s*항)?(?:\s*제\s*\d{1,3}\s*호)?\s*(?:,|·|및|와|과)\s*){0,5}` : '';
  const re = new RegExp(prefix+prior+number+tail);
  return Object.assign((value) => re.test(value), { article });
}

// A question that is a journal's own name ('헌법학연구'), and what may follow it or a topic: '한양법학 2023', '공법연구 제51집
// 제3호', '사전투표 2023'. The words are asked without the numbers, which no index of words holds, and the numbers are held to
// the paper's own record. A long line that ends in a year is a pasted title, and stays as it is.
const JOURNALISH = /(?:연구|법학|논총|논집|논고|논단|학보|학회지|저널|리뷰|평론|포럼|회보|법조|저스티스)$/;
export const journalLike = (s) => /^[가-힣·\s]{2,24}$/.test(s) && JOURNALISH.test(s);
// (also '저스티스 통권 제190호', '헌법학연구 28(4)', '28-4' after a journal's name; a span of years, '탄핵 2017-2019'; and a year
// before one or two words, '2023 사전투표' — with 년, or before more words, it is the beginning of a title. A year before them is
// as often what the papers are about ('1987 헌법', '2050 탄소중립', '1997-1998 외환위기'): `lead` — nothing is left out for it, and the
// papers that name it in their title, then those of that year, come first)
const YEAR = '((?:19|20)\\d{2})', SPAN = YEAR + '년?\\s*[-~–—∼〜]\\s*' + YEAR;
// (a footnote's own end, '공법연구 제45집 제3호, 한국공법학회, 2017. 2, 245-260면 이하': of what follows the issue the year counts)
const NOTE = /^([^\d,]{2,24}\s\D{0,5}\d[^,.()]*?[집권호])[\s,(]*(?:[가-힣]+(?:학회|연구소|연구원|협회)\s*,\s*)?((?:19|20)\d{2})?(?:년|[.\s]+\d{1,2}월?)*[\s,.)]*(?:\d+\s*(?:[-~–]\s*\d+)?\s*[면쪽](?:\s*이하)?[\s.]*)?$/;
export function recordScope(input, named = false) {
  let q = String(input || '').normalize('NFKC').replace(/^[「『]([^」』]+)[」』]/, '$1').replace(NOTE, (all, at, year) => (year ? `${at} ${year}` : at)).replace(/([권집호])(\((?:19|20)\d{2}(?:년도?)?\)\.?)$/, '$1 $2').trim();
  const all = q; let year = '', vol = '', iss = '', span = null, ahead = null;
  const take = (re) => { const m = re.exec(q); if (!m) return ''; q = q.slice(0, m.index).trim().replace(/,$/, ''); return m[1]; };
  const years = (m) => m && +m[1] <= +m[2] && { year: m[1] + '-' + m[2], y0: +m[1], y1: +m[2] };
  span = years(new RegExp('[\\s,]\\s*\\(?' + SPAN + '(?:년도?)?\\)?\\.?$').exec(q));
  if (span) q = q.slice(0, q.search(new RegExp('[\\s,]\\s*\\(?' + SPAN))).trim();
  else year = take(/[\s,]\s*\(?((?:19|20)\d{2})(?:년도?)?\)?\.?$/);
  if (!year && !span && !docketInput(q)) {
    const m = new RegExp('^' + SPAN + '(?:년도?)?\\s+(?=[^\\s-])').exec(q);
    ahead = (span = years(m)) ? m : /^((?:19|20)\d{2})\s+(?=[^\s-]\S*(?:\s+\S+)?$)/.exec(q);
    if (ahead) { q = q.slice(ahead[0].length); if (!span) year = ahead[1]; }
  }
  // (between a journal's name and the words: '공법연구 2010 손실보상')
  if (!year && !span) {
    const at = new RegExp('^(\\D+?)\\s+(?:' + SPAN + '|' + YEAR + ')(?:년도?)?\\s+(?=[^\\d제\\s-])').exec(q);
    if (at && journalLike(at[1])) { q = at[1] + ' ' + q.slice(at[0].length); if (at[4]) year = at[4]; else span = years([, at[2], at[3]]); }
  }
  q = q.replace(/\s*\(\s*통권\s*제?\s*\d{1,4}\s*호\s*\)$/, '');
  const pair = /\s+제?\s*(\d{1,3})\s*권?\s*(?:\(\s*제?\s*(\d{1,3})\s*호?\s*\)|-\s*(\d{1,3}))$/.exec(q);
  if (pair && journalLike(q.slice(0, pair.index))) { q = q.slice(0, pair.index); vol = pair[1]; iss = pair[2] || pair[3]; }
  else {
    iss = take(/\s*(?:통권\s*)?제?\s*(\d{1,4}(?:-\d{1,2})?)\s*호$/);
    vol = take(/\s*제?\s*(\d{1,3})\s*[권집]$/);
  }
  if (!year && !span && !iss && !vol) return null;
  // (a year after many words is one of them, but for a journal among them)
  const many = !named && (q.length > 30 || q.split(/\s+/).length > 4);
  if ((iss || vol) ? !journalLike(q) : many || !/[가-힣a-z]{2}/i.test(q)) return null;
  return { key: all, q, year, vol, iss: naming.issueNo(q, vol, iss), ...span, ...(ahead ? { lead: true } : {}) };
}
// the years a scope keeps, or puts first, as search takes them
export const scopeYears = (s) => { const at = s?.y0 ? { y0: s.y0, y1: s.y1 } : s?.year ? { y0: +s.year, y1: +s.year } : {}; return s?.lead ? { lead: at } : at; };
// a year named in a title — not a case number's ('2024헌나8')
const YEARS = /(?:^|[^0-9])((?:19|20)[0-9]{2})(?![0-9]|\s*(?!년)[가-힣]{1,3}\s*[0-9])/g;
// how much a paper is of the years put first: 2 its title names one, 1 it is of one, 0 neither
export const ofYears = ({ y0, y1 }, row) => { const is = (y) => +y >= y0 && +y <= y1; return Array.from(String(row.t || '').normalize('NFKC').matchAll(YEARS), (m) => m[1]).some(is) ? 2 : is(row.y) ? 1 : 0; };
// (a journal numbered by issue alone may have it where others have the volume, 저스티스 190호, and the part of one beside it: 제206-1호
// is 206 and 1, and 제206호 asks for its parts)
const ofIssue = ({ vol, iss }, { journal, v, i }) => {
  const asked = [vol, iss].filter(Boolean).join('-');
  if (!asked || asked === [v, i].filter(Boolean).join('-')) return true;
  if (naming.issueUnit(journal) === '호') return asked === (i && !(+v > +i) ? String(i).split('-')[0] : String(v));
  return (!vol || String(v || '') === vol) && (!iss || String(i || '') === iss);
};
export const inScope = (s, row) => (s.lead || (s.y0 ? +row.y >= s.y0 && +row.y <= s.y1 : !s.year || String(row.y) === s.year || String(row.t || '').includes(s.year))) && ofIssue(s, row);

// A footnote pasted whole: '저자, “제목”, 학술지 제31권 제3호, 학회, 2025, 137면', with 「제목」, or with no marks at all → its title,
// author and year. Asked only when the line itself finds nothing (some titles name another paper this way).
export function citation(input) {
  const q = String(input || '').normalize('NFKC').replace(/[“”]/g, '"').trim();
  if (q.length > 500 || !/\d\s*[권집호](?![가-힣])|\d\s*[면쪽]|\bpp?\.\s*\d|\d\s*\(\d+\)/.test(q)) return null;
  const apa = /^([^()"「]{2,60}?)\s*\(((?:19|20)\d{2})[^()]*\)[.,]?\s*(.{6,}?)\.\s*[^.,]{2,40},\s*\d+\s*(?:\(|,|권)/.exec(q);   // 저자(2023). 제목. 학술지, 39(4), 269-290.
  if (apa) return { title: apa[3].replace(/[\s,.]+$/, ''), author: (/^[가-힣]{2,5}/.exec(apa[1]) || [''])[0], year: apa[2] };
  const listed = /^([^.]{2,60})\.\s+(.{6,}?)[.\s]+[^.]{2,40}\.\s+((?:19|20)\d{2})\s*;\s*\d/.exec(q);   // 저자. 제목. 학술지. 2003;31(2):150-171.
  if (listed) return { title: listed[2], author: (/^[가-힣]{2,5}/.exec(listed[1]) || [''])[0], year: listed[3] };
  const quoted = /"(.{6,}?)(?:,"|"(?=\s*(?:[,(]|$)))|「(.{6,}?)」(?=\s*(?:[,.]|『|$))|‘([^’]{8,})’(?=\s*,)/.exec(q);
  let title = quoted && (quoted[1] || quoted[2] || quoted[3]), before = quoted ? q.slice(0, quoted.index) : '';
  if (!title) {   // 저자, 제목, 학술지 제31권 …
    const cells = q.split(/\s*,\s*/), at = cells.findIndex((c, i) => i > 1 && (/\d+\s*[권집호]/.test(c) || /^\(?(?:19|20)\d{2}/.test(c)));
    if (at < 2 || !/^[가-힣A-Za-z][^\d]{1,40}$/.test(cells[0])) return null;
    title = cells.slice(1, /^제?\s*\d/.test(cells[at]) ? at - 1 : at).join(', ');
    before = cells[0];
  }
  title = title.replace(/[\s,.]+$/, '');
  if (words(title).join('').length < 6) return null;
  const year = /(?:^|[^\d])((?:19|20)\d{2})(?!\d)(?!\s*[두다도누고헌])/.exec(quoted ? q.slice(quoted.index + quoted[0].length) : q.slice(q.indexOf(title) + title.length));
  return { title, author: (/([가-힣]{2,5})\s*(?:외\s*\d*\s*인?\s*)?[,·/(]?\s*$/.exec(before.split(/[·,]/)[0]) || [])[1] || '', year: year ? year[1] : '' };
}

// Explicit constraints operate on each bibliographic field on its own.
// Quotes retain word order. Operators apply only at a term boundary, so
// hyphenated titles and leading/trailing subtitle rules stay ordinary text.
const COURTLY = /^(?:대법원|대판|헌재|헌법재판소|[가-힣]*(?:고등|지방|행정|가정)?법원|전원합의체|선고|판결|결정|사건|[\d.,]+)$/;
export function paperFilter(input) {
  const q = lawful(String(input || '').normalize('NFKC')).replace(/[“”]/g,'"').trim();
  if (!q || q.length > 400) return null;
  // A pasted title often has a spaced Korean subtitle enclosed in dashes, its author and its journal after it.
  if (/\s-[^-\s][^-]*[^-\s]-(?:[.。]?$|\s)/.test(q) && !q.includes('"') && !q.includes(' AND ')) return null;
  // A publication year belongs to the bibliographic record, not to the
  // wording of the abstract. Leave dates inside titles and case numbers alone.
  const tail = /\s+(?:(연도|발행연도|year)\s*:\s*)?\(?((?:18|19|20)\d{2})년?\)?[.。]?$/i.exec(q);
  const stem = tail && q.slice(0,tail.index).trim();
  const title = stem && /(?:^|\s)"([^"]{6,})"(?=\s|$)/.exec(stem);
  const journal = stem && /(?:^|\s)["『「]?(?:[가-힣]+(?:법학|법연구|법학연구|법논집|법학논총)|법학연구|법학논총|법학논고|법조|사법|형사정책|저스티스)["』」]?[,.]?(?=\s|$)/.test(stem);
  const year = tail && (tail[1] || title || (journal && /\s/.test(stem))) ? tail[2] : '';
  const query = year ? stem : q;
  const tests = [], remote = [], asks = [];
  let explicit = !!year;
  function add(s, negative = false) {
    const w = words(s).join(' ');
    if (!w) return;
    const statute = provision(s);
    const docket = !statute && docketInput(s);
    const caseNumber = docket && new RegExp('(?:^|[^0-9])'+docket+'(?![0-9])');
    const compact = text => text.replace(/([가-힣]) (?=[가-힣])/g,'$1');
    // (where either has hanja, both are read in Hangul: 理論 is 이론)
    const han = naming.HAS_HAN.test(s), read = t => words(naming.soft(hangul(t))).join(' ');
    const literal = compact(w), sound = compact(read(s));
    const phrase = /^[a-z0-9 ]+$/.test(w) ? new RegExp('(?:^| )'+w+'(?: |$)') : null;
    const test = statute ? text => statute(hangul(text)) : (caseNumber
      // Preserve the boundary of adjacent docket numbers before joining
      // line breaks inside each one (2024헌나8 2024헌나9).
      ? text => caseNumber.test(text.replace(/(\d)\s+(?=\d{2}(?:\d{2})?\s*(?:헌[가나다라마바사아]|두|다|도|구합|구단|누|고합|고단|수흐|재수|수|추|마|모|후|재다|재두|재도)\s*\d)/g,'$1,').replace(/\s+/g,''))
      : text => {
          if (!phrase && (han || naming.HAS_HAN.test(text))) return compact(read(text)).includes(sound);
          const field = words(text).join(' ');
          return phrase ? phrase.test(field) : compact(field).includes(literal);
        });
    tests.push({negative,test});
    if (!negative) { remote.push(s); asks.push({ s, article: statute?.article, docket }); }
  }
  // Read legal references as a unit wherever they occur. Never drop the
  // article/paragraph numbers when the research topic precedes the law.
  if (docketInput(q)) return null;
  const wholeLaw = provision(query);
  const refs = /(?:^|\s)(-?)"([^"]+)"(?=\s|$)|(?:^|\s)(-?)((?:(?:(?:(?:대한민국|미국|일본국?|독일|영국|프랑스|캐나다|호주|북한|중국|대만|유럽연합)(?:의)?\s+)?(?:[「『][가-힣 ]{1,55}[」』]|[가-힣]{1,49}(?:법률|법|시행령|시행규칙|조례|규칙)))\s*제?\s*|제\s*)\d{1,4}\s*조(?:\s*의\s*\d{1,3})?(?:\s*제?\s*\d{1,3}\s*항)?(?:\s*제?\s*\d{1,3}\s*호)?|(?:(?:헌재|헌법재판소)\s*)?(?:\d{4}|\d{2})\s*헌[가나다라마바사아]\s*\d{1,4}(?:\s*결정)?|(?:\d{4}|\d{2})\s*(?:두|다|도|구합|구단|누|고합|고단|수흐|재수|수|추|마|모|후|재다|재두|재도)\s*\d{1,7})(?=\s|$)|(?:^|\s)(\S+)/gu;
  if (!year && !/\d\s*조|\d\s*[가-힣]|(?:^|\s)-[^\s-]|(?:^|\s)"[^"]+"(?:\s|$)|\sAND\s/.test(q)) return null;
  for (const m of query.matchAll(refs)) {
    if (m[2]) { explicit=true; add(m[2],!!m[1]); continue; }
    const token=m[5] || m[3]+m[4];
    if (m[4] && (provision(m[4]) || docketInput(m[4]))) {
      if (m[4] === query && !year) return null;
      if (wholeLaw && m[4] !== query) {
        // Keep multiword statute names together. Disambiguate only a known
        // short statute or an explicitly delimited name after a keyword.
        const prefix = q.slice(0,m.index).trim();
        if (!/^(?:[「『]|(?:헌법|공직선거법|선거관리위원회법|국민투표법|정당법|정치자금법|군형법|형법|민법|형사소송법|민사소송법|행정절차법|행정소송법|행정기본법|헌법재판소법|개인정보보호법|국가공무원법|국회법|지방자치법)(?:\s|제|\d))/.test(m[4]) ||
            /(?:^|\s)(?:구|신|개정|현행|군|대한민국|일본|미국|독일|프랑스|중국|북한)$/.test(prefix)) return null;
      }
      explicit=true;
      add(m[4],!!m[3]);
      continue;
    }
    if (token==='AND' && remote.length) { explicit=true; continue; }
    const exclude = /^-[^-]/.test(token) && remote.length>0 && !token.endsWith('-');
    if (exclude) explicit=true;
    add(exclude ? token.slice(1) : token,exclude);
  }
  if (!explicit || !remote.length || tests.length>24) return null;
  // A pasted subtitle can begin with a hyphen touching its first word.
  // Require the complete printed title, including the hyphen, for this exception.
  const printed = t => String(t || '').normalize('NFKC').replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
  const subtitle = q.length >= 16 && /\s-\S/.test(q) && !/\sAND\s/.test(q) ? printed(q) : '';
  const match = row => {
    if (subtitle && printed(row.t) === subtitle) return 0;
    if (year && String(row.y) !== year) return -1;
    const front = [row.t, ...(Array.isArray(row.a) ? row.a : [row.a]), row.journal, ...(Array.isArray(row.kw) ? row.kw : [row.kw])].filter(Boolean).map(x=>String(x).normalize('NFKC'));
    const abstract = String(row.ab || '').normalize('NFKC');
    let level = 0;
    for (const {negative,test} of tests) {
      if (front.some(test)) { if (negative) return -1; continue; }
      if (abstract && test(abstract)) { if (negative) return -1; level=1; }
      else if (!negative) return -1;
    }
    return level;
  };
  // (a case or an article asked with a subject, and nothing narrower: the subject and the law's name, the court's words left out)
  const plain = !/"|\sAND\s/.test(q) && tests.every(t=>!t.negative);
  const subject = !year && plain ? asks.filter(a=>!a.docket && !COURTLY.test(a.s)).map(a=>a.s).join(' ') : '';
  // (a year said with a journal and words, with no mark that it must be so: asked again by its words when nothing has it all)
  return {key:q, year, subject, loose: !!year && plain && !tail[1], remote:year && title ? title[1] : remote.join(' '), asks, match};
}

// Every row read, or those of `places`, for what the two-letter pieces cannot answer: see(place, its line), in no set order.
// Bound concurrent transfers: about 3,000 rows on their way, whatever a file holds.
async function eachRow(v, see, places = null) {
  const blocks = new Map();
  if (places) for (const place of places) { const id = v.order[place], b = Math.floor(id / v.block); blocks.set(b, [...(blocks.get(b) || []), id % v.block]); }
  else for (let b = 0; b * v.block < v.slots; b++) blocks.set(b, null);
  const todo = [...blocks];
  await Promise.all(Array.from({ length: Math.ceil(3072 / v.block) }, async () => {
    for (let next; (next = todo.shift());) {
      const [b, wanted] = next, lines = await blockLines(v, b);
      for (const k of wanted || lines.keys()) { const place = v.at[b * v.block + k]; if (place >= 0) see(place, lines[k]); }
    }
  }));
}
// the rows that say 'n조' (x/art.json, and the newer ones): null when the index has no such list
async function articleRows(v, no, told) {
  const list = await extra(v, 'x/art.json', json, told);
  if (!list) return null;
  const re = new RegExp('(?:^|\\D)' + no + '\\s*조'), out = new Set();
  for (const id of list[no] || []) if (v.at[id] >= 0) out.add(v.at[id]);
  for (const { place, row } of v.tail) if (re.test(row.slice(12).join(' ').normalize('NFKC'))) out.add(place);
  return out;
}
// the places of the papers of the years put first (x/year.json for their titles, and the newer ones), as ofYears
async function yearRows(v, f, at) {
  const list = await extra(v, 'x/year.json', json), of = Uint8Array.from(f.ym, (ym) => { const y = Math.floor(ym / 13); return +(y >= at.y0 && y <= at.y1); });
  for (const [y, ids] of Object.entries(list || {})) if (+y >= at.y0 && +y <= at.y1) for (const id of ids) if (v.at[id] >= 0) of[v.at[id]] = 2;
  for (const { place, row } of v.tail) of[place] = ofYears(at, { t: row[12], y: row[3].slice(0, 4) });
  return of;
}
// The rows that may say a phrase, however it is spaced there: each of its words by all its pieces but those a space inside it
// may have broken ('보호 의무' for 보호의무) — one of a word of four letters, two of six.
async function maybe(v, s, told) {
  // (a word in hanja: as it is read, and as a compound says it)
  const read = v.x.h && naming.HAS_HAN.test(s) ? words(hangul(s)) : words(s), sound = read.map((w, i) => (w === words(s)[i] ? w : naming.soft(w)));
  const all = read.map((w, i) => [...new Set([w, sound[i]])].map(bare).map((b) => [b, piecesOf(b).filter((p) => !v.stopSet.has(p))])).filter((ways) => ways.every(([, ps]) => ps.length));
  if (!all.length) return null;
  const one = async ([b, ps]) => {
    const lists = await Promise.all(ps.map((p) => heldRows(v, { p, far: b.length > 3 }, told))), may = b.length > 5 ? 2 : b.length > 3 ? 1 : 0;
    if (!may || lists.length <= may) return new Set(intersect(lists).ids);
    const n = new Uint8Array(v.slots);
    for (const l of lists) for (const id of l.ids) n[id]++;
    return new Set(Array.from(n.keys()).filter((id) => n[id] >= lists.length - may));
  };
  const held = await Promise.all(all.map(async (ways) => { const [a, b] = await Promise.all(ways.map(one)); return b ? new Set([...a, ...b]) : a; }));
  const [least, ...rest] = held.sort((a, b) => a.size - b.size), out = new Set();
  for (const id of least) if (v.at[id] >= 0 && rest.every((l) => l.has(id))) out.add(v.at[id]);
  for (const x of v.tail) out.add(x.place);
  return out;
}
// Where a constrained question's papers can be: what it asks for, by the pieces, the longest first, until few are left. What
// it leaves out narrows nothing. (null: anywhere)
async function candidates(v, filter, told) {
  if (!v.x.j) return null;
  const f = filter.year ? await fields(v) : null;
  let left = null;
  for (const { s, article, docket } of [...filter.asks].sort((a, b) => b.s.length - a.s.length)) {
    if (left && left.size <= 40) break;
    let some = null;
    if (article) some = await articleRows(v, article, told);
    else if (docket) some = new Set((await matches(v, docket)).ids);
    else some = await maybe(v, s, told);
    if (told.thin) return null;
    if (some) left = left ? new Set([...left].filter((place) => some.has(place))) : some;
  }
  return left && f ? new Set([...left].filter((place) => Math.floor(f.ym[place] / 13) === +filter.year)) : left;
}
const filtered = (v, filter) => unlessThin(v, 'filter:' + filter.key, async () => {
  const hits = [], told = {};
  await eachRow(v, (place, line) => {
    const row = line.split('\t'), level = filter.match({ t: row[12], y: row[3].slice(0, 4), a: row[11].split('·'), journal: v.journals[Number(row[2])][0], ab: row[13], kw: row[14] });
    if (level >= 0) hits.push(hit(place, level + 1));
  }, await candidates(v, filter, told));
  return found(hits, told);
});
// what is worked out once, unless a file of x/ was missing for it: then it is worked out again when next asked
function unlessThin(v, what, make) {
  const p = once(v, what, make);
  p.then((r) => { if (r.thin && v.memo.get(what) === p) v.memo.delete(what); }, () => {});
  return p;
}
async function provisionHits(v, check) {
  const some = await articleRows(v, check.article);
  const rows = await once(v, 'provisions' + (some ? ':' + check.article : ''), async () => {
    const rows = [];
    await eachRow(v, (place, line) => {
      const text = line.normalize('NFKC');
      if (!/\d\s*조/.test(text)) return;
      const row = text.split('\t'), title = row[12], abstract = row.slice(13).join(' ');
      if (/\d\s*조/.test(title) || /\d\s*조/.test(abstract)) rows.push([place, legible(title), legible(abstract)]);
    }, some);
    return rows;
  });
  const hits = [];
  for (const [place, title, abstract] of rows) if (check(hangul(title))) hits.push(hit(place, 1)); else if (check(hangul(abstract))) hits.push(hit(place, 2));
  return found(hits);
}

// Exact lookups only fetch one directory and its matching row blocks.
export async function article(id) {
  if (!/^ART\d{6,12}$/.test(id)) return null;
  return withIndex(v=>articleAt(v,id));
}
async function articleAt(v,id) {
  if (!v) return null;
  id = v.moved?.[id] || id;   // (registered twice: the number the paper is kept under)
  let place = v.tail.find(x=>x.row[0]===id)?.place;
  if (place == null) {
    const ids = await part(v,'ids.bin',buf=>new Uint32Array(buf)), no = Number(id.slice(3));
    // (a row since replaced has the same number)
    for (let k = ids.indexOf(no); k >= 0 && place == null; k = ids.indexOf(no,k+1)) if (v.at[k] >= 0) place = v.at[k];
  }
  const row = place == null ? null : await rowOf(v,place);
  return row?.id === id ? row : null;
}
// Fold printing variants only for identifiers. Do not turn a whole
// paragraph or multiple citations into one exact lookup.
function printedId(text) {
  return String(text || '').trim()
    .replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/^(?:\d{1,3}\s*\)|\(\s*\d{1,3}\s*\)|\[\s*\d{1,3}\s*\])\s*/, '')
    .replace(/\s+참조[.。]?$/, '');
}
function docketInput(q) {
  const raw = String(q).normalize('NFKC').replace(/\s+/g,'');
  if (/^(?:\d{2}|\d{4})[가-힣]{1,3}\d{1,7}$/.test(raw)) return raw;
  // refs is indexed by docket only. Keep other constraints such as a date,
  // a second case or a research topic in the ordinary keyword query.
  const t = printedId(q).replace(/\s+/g,'').replace(/[.。]$/, '');
  const cc = /^(?:헌재|헌법재판소)?((?:\d{2}|\d{4})헌[가나다라마바사아]\d{1,4})(?:결정)?$/.exec(t);
  if (cc) return cc[1];
  const court = /^(?:대법원|대법|대판)?((?:\d{2}|\d{4})(?:다|두|도|므|마|모|무|스|후|추|수|재다|재두|재도)\d{1,7})(?:판결|결정)?$/.exec(t);
  return court ? court[1] : '';
}
// A citation, an address or a number is one constraint. A shared article number or court name alone is not a related source.
// (a subject before the law, 개발제한구역 도시계획법 21조, is no part of its name; what ends in 관한 or 위한 is)
const SUBJECT = /(?:^|\s)[가-힣]{2,}(?<![관위]한)\s+[가-힣]{2,}법\s*제?\s*\d+\s*조/;
export function exactReference(q) {
  return !!(docketInput(q) || (provision(q) && !SUBJECT.test(q)) || doiInput(q) || /^\s*(?:https?:\S+|[a-z]*\d[^\s가-힣]*)\s*$/i.test(q));
}
const matches = async (v,q) => {
  const no = docketInput(q);
  return unlessThin(v,'words:'+(no || words(q).join(' ')),()=>no ? docketHits(v,no) : wordHits(v,q));
};
async function docketHits(v,no) {
  const hits = ((await part(v,'refs.json',json))[no] || []).flatMap(([id,level])=>v.at[id]>=0 ? [hit(v.at[id],level+1)] : []);
  // (as case_refs in _tools/kci_index.py: '2024년 12' is a date)
  const [,year,kind,number] = /^(\d+)([가-힣]+)(\d+)$/.exec(no);
  if (!/^(?:[년월일조항호쪽제]|대와제)/.test(kind)) {
    const re = new RegExp('(?:^|\\D)'+[year,...kind,number].join('\\s*')+'(?!\\d)');
    for (const {place,row} of v.tail) {
      const level = row.slice(12).findIndex(text=>re.test(text.normalize('NFKC')));
      if (level >= 0) hits.push(hit(place,Math.min(level,1)+1));
    }
  }
  return found(hits);
}
// The question as what each of its words asks for: a word is held when one of its ways is, a way when all its pieces are.
//   as typed; its hanja read (理論 이론, 行政立法 행정립법 · 행정입법); a short name's whole one, and the other way round
// A piece: { p } two letters within a word, { p, far } across a space too (a word of four letters or more), { name, whole } a name.
function asksOf(v, q, wide = false) {
  if (v.files['x/abbr.json']) q = terms.shorten(q);
  const plain = v.x.h && naming.HAS_HAN.test(q) ? naming.hangulize(q) : q, read = nouns(plain), said = words(q), heard = words(plain);
  let at = 0;   // (each word read, and the same letters as typed: one syllable for each hanja)
  const typed = read.map((w) => { while (!heard[at].startsWith(w)) at++; return said[at++].slice(0, w.length); }), keep = new Set(keyed(read.join(' ')));
  const pieces = (w) => { const b = bare(w), far = !!v.x.j && b.length > 3;
    return [...piecesOf(b).filter((p) => !v.stopSet.has(p) && !(v.x.l && /^[a-z]+$/.test(p))), ...(v.x.l ? latinOf(b).filter((p) => p[0] !== ' ' || new RegExp('(?:^|[^a-z])' + p.slice(1) + '[a-z]?(?![a-z])').test(b)) : [])].map((p) => ({ p, far: far && p.length === 2 })); };
  return read.flatMap((w, i) => {
    if (!keep.has(w) || read.indexOf(w) !== i) return [];
    const ways = new Set([w]);
    if (typed[i] !== w) { ways.add(typed[i]); ways.add(naming.soft(w)); }
    const pair = v.files['x/abbr.json'] ? terms.shortOf(bare(w)) : [];
    const own = [...ways].map(pieces);
    if (pair.length) {
      if (bare(w) === pair[0]) own.length = 0;   // (the letters of a short name stand in other words: only the name itself)
      for (const name of pair) if (name !== bare(w) || !own.length) own.push([{ name, whole: name !== pair[0] }]);
    }
    if (wide) for (const x of [...terms.expand(bare(w)).slice(1), ...terms.nearOf(bare(w))]) own.push(piecesOf(words(x).map(bare).join('')).filter((p) => !v.stopSet.has(p)).map((p) => ({ p, far: true })));
    return [{ w, before: i && keep.has(read[i - 1]) ? read[i - 1] : '', ways: own.filter((ps) => ps.length) }];
  });
}
const pieceKey = (p) => (p.length === 3 ? String.fromCharCode(p.charCodeAt(0) | p.charCodeAt(1) << 8, p.charCodeAt(2)) : p);
// the rows (of the first `base`) that hold a piece
async function heldRows(v, { p, far, name, whole }, told) {
  if (name) {   // (its rows are listed: short questions fetch one small file for them; a name put in since is asked by its letters)
    const all = await extra(v, 'x/abbr.json', json, told), [title, rest] = all?.[name] || [[], []];
    if (!all?.[name] && (!all || name.length > 5)) return intersect(await Promise.all((whole ? keyed(name) : [name]).flatMap((w) => piecesOf(bare(w))).filter((p) => !v.stopSet.has(p)).map((p) => heldRows(v, { p }, told))));
    const at = [...title.map((id) => [id, 0]), ...rest.map((id) => [id, 1])].sort((a, b) => a[0] - b[0]);
    return { ids: Uint32Array.from(at, (x) => x[0]), lvl: Uint8Array.from(at, (x) => x[1]) };
  }
  const from = async (letter, optional) => {
    const read = (dir) => { const lists = dir?.get(pieceKey(p)); return lists ? heldBy(lists) : null; };
    return read(optional ? await extra(v, `x/${letter}${shardOf(p, v.x[letter])}.bin`, shard, told) : await part(v, `p/${shardOf(p, v.shards)}.bin`, shard));
  };
  const none = { ids: [], lvl: [] };
  if (p.length === 3) return (await from('l', true)) || none;
  const read = v.x.h && /^[가-힣]{2}$/.test(p);
  const [a, b, c] = await Promise.all([from('p'), read ? from('h', true) : null, far ? from('j', true) : null]);
  return union(union(a, b), c) || none;
}
// … and where a newer row holds it: 0 its title, 1 the rest, 2 nowhere
function tailHolds(v, x, { p, far, name, whole }) {
  if (name) {
    const [title, rest] = whole ? x.tight ||= [x.title, x.rest].map((t) => hangul(t).replace(/ /g, '')) : [x.title, x.rest], as = whole ? words(name).join('') : name;
    return title.includes(as) ? 0 : rest.includes(as) ? 1 : 2;
  }
  if (p.length === 3) { const l = tailMore(x, 'l'); return l[0].has(p) ? 0 : l[1].has(p) ? 1 : 2; }
  const has = (k) => (v.x.h && tailMore(x, 'h')[k].has(p)) || (far && tailMore(x, 'j')[k].has(p));
  return x.title.includes(p) || has(0) ? 0 : x.rest.includes(p) || has(1) ? 1 : 2;
}
async function wordHits(v,q) {
  const told = {}, ws = asksOf(v, q), said = ws.filter((x) => x.ways.length);
  if (!said.length) return found([], { common: ws.length > 0 });
  // Repeated words in a pasted excerpt share the same postings. Decode each
  // piece once, even if it occurs in several different words.
  const plain = new Map(), either = [], keyOf = (x) => x.name || x.p + (x.far ? '+' : '');
  for (const { ways } of said) if (ways.length === 1) for (const x of ways[0]) plain.set(keyOf(x), x); else either.push(ways);
  const all = [...plain.values()], reads = new Map(), held = (x) => { const k = keyOf(x); if (!reads.has(k)) reads.set(k, heldRows(v, x, told)); return reads.get(k); };
  const every = async (xs) => { let both = null;   // (a long excerpt: once no row is left, its other pieces are not fetched)
    for (let i = 0; i < xs.length && !(both && !both.ids.length); i += 16) both = intersect([...(both ? [both] : []), ...await Promise.all(xs.slice(i, i + 16).map(held))]);
    return both; };
  const lists = await Promise.all([...(all.length ? [every(all)] : []), ...either.map(async (ways) => (await Promise.all(ways.map(every))).reduce(union))]);
  // (a Latin list that did not come: the word by its two-letter pieces, as an index without x/ is asked)
  if (told.thin && v.x.l && said.some(({ ways }) => ways.some((xs) => xs.some((x) => x.p?.length === 3)))) return { ...await wordHits({ ...v, x: {} }, q), thin: true };
  const both = intersect(lists);
  // the words side by side in a title: by the piece across each space of the question
  const pairs = said.map((x) => (x.before ? jointOf(bare(x.before), x.w) : '')).filter(Boolean).map((p) => ({ p, far: true }));
  const beside = v.x.j && pairs.length && both.ids.length ? intersect(await Promise.all(pairs.map(held))) : { ids: [], lvl: [] };
  const close = new Set(); beside.ids.forEach((id, k) => { if (!beside.lvl[k]) close.add(id); });
  // (few papers, and pieces across a space among what they were found by: each is read, for the word itself to stand there. One
  // word asked alone, whatever its pieces: 한국제강 is not 일제강점기 한국의 국제법. Those stay as what they are, level 3)
  const one = said.length < 2, loose = new Set(), pieces = new Set(), long = said.filter((x) => x.ways.length === 1 && x.ways[0].some((y) => y.far)).map((x) => bare(x.w));
  if (long.length && both.ids.length && both.ids.length <= 20) {
    const near = (xs) => every(xs.map((x) => ({ ...x, far: false }))), sure = new Set(intersect(await Promise.all([...(all.length ? [near(all)] : []), ...either.map(async (ways) => (await Promise.all(ways.map(near))).reduce(union))])).ids);
    await Promise.all([...both.ids].filter((id) => (one || !sure.has(id)) && v.at[id] >= 0).map(async (id) => {
      const x = await rowOf(v, v.at[id]), text = naming.soft(words(naming.hangulize([x.t, ...x.a, x.journal, x.ab, ...(x.kw || [])].join(' '))).join(''));
      if (!long.every((w) => text.includes(naming.soft(w)))) (one && sure.has(id) ? pieces : loose).add(id);
    }));
  }
  const hits = [];
  both.ids.forEach((id, k) => { if (v.at[id] >= 0 && !loose.has(id)) hits.push(hit(v.at[id], pieces.has(id) ? 3 : both.lvl[k] ? 2 : close.has(id) ? 0 : 1)); });
  for (const x of v.tail) {
    const at = (xs) => { let worst = 0; for (const y of xs) if ((worst = Math.max(worst, tailHolds(v, x, y))) > 1) break; return worst; };
    let level = at(all);
    for (const ways of either) if (level < 2) level = Math.max(level, Math.min(...ways.map(at)));
    if (level < 2) hits.push(hit(x.place, level ? 2 : v.x.j && pairs.length && !at(pairs) ? 0 : 1));
  }
  return found(hits, { left: ws.filter((x) => !x.ways.length).map((x) => x.w), asked: true, ...told });
}
// The papers that hold the most of a question no paper holds all of. Of each word what counts is the share of its pieces a
// paper has, one that few papers say (여론조사공표) more than one that thousands do; so a word misspelt, or two written as one,
// still tell what is right in them. The year said counts, the one beside it half.
//   → score, by place; like(head, rest, year, journal), the same of a paper read elsewhere: by its title and journal, and by its other words
const MOST_WORDS = 24, SAME_YEAR = 6, ABSTRACT = 0.75, ENOUGH = 0.35, LEAST = 0.2, ALONE = 0.35, MOST = 100;
const total = (l, of) => l.reduce((n, x) => n + of(x), 0), grown = (share) => share ** 2;
async function saidBy(v, x, told) {
  const l = await heldRows(v, x, told), at = [], part = [], take = (place, level) => { at.push(place); part.push(level ? ABSTRACT : 1); };
  l.ids.forEach((id, k) => { if (v.at[id] >= 0) take(v.at[id], l.lvl[k]); });
  for (const t of v.tail) { const level = tailHolds(v, t, x); if (level < 2) take(t.place, level); }
  return { letters: words(x.name || x.p).join(''), tells: Math.log2(1 + 1e5 / (at.length + 5)), at, part };
}
const tight = (s) => words(s).join('');
// the journal named among the words (공법연구 통일법제, 서울대 법학 하도급) and the words that are left
function journalSaid(v, asks) {
  const names = new Map(v.journals.map(([name]) => tight(name)).filter(journalLike).flatMap((k) => [[k, k], [k.replace('대학교', '대'), k]]));
  for (let n = Math.min(3, asks.length - 1); n > 0; n--) for (let i = 0; i + n <= asks.length; i++) {
    const name = names.get(asks.slice(i, i + n).map((x) => x.w).join(''));
    if (name) return [name, asks.filter((x, k) => k < i || k >= i + n)];
  }
  return ['', asks];
}
async function mostHits(v, q) {
  const told = {}, reads = new Map(), ids = [], f = await fields(v), [score, best, has] = [1, 2, 3].map(() => new Float32Array(v.n));
  const read = (x) => { const k = (x.name || x.p) + (x.far ? '+' : ''); if (!reads.has(k)) reads.set(k, saidBy(v, x, told)); return reads.get(k); };
  const [journal, rest] = journalSaid(v, asksOf(v, q, true).filter((x) => x.ways.length));
  const asks = await Promise.all(rest.slice(0, MOST_WORDS).map(async (x) => {
    const ways = await Promise.all(x.ways.map(async (way) => { const pieces = await Promise.all(way.map(read)); return { pieces, all: total(pieces, (p) => p.tells) }; }));
    return { ways, weight: ways[0].all / ways[0].pieces.length };   // (what its pieces tell on average: a long word is one word too)
  }));
  for (const { ways, weight } of asks) {
    best.fill(0);
    for (const { pieces, all } of ways) {
      has.fill(0);
      for (const { at, part, tells } of pieces) at.forEach((place, k) => { has[place] += tells * part[k]; });
      has.forEach((x, place) => { if (x) best[place] = Math.max(best[place], grown(x / all)); });
    }
    best.forEach((x, place) => { score[place] += weight * x; });
  }
  // (the journal named finds nothing by itself: to a paper that holds a word it is one word more)
  const all = total(asks, (x) => x.weight), placed = (x, name) => x + (journal && tight(name) === journal ? Math.min(x, all / asks.length) : 0);
  const years = [...String(q).matchAll(/(?<!\d)(?:19|20)\d\d(?!\d)/g)].map((m) => +m[0]);
  const dated = (y) => Math.max(0, ...years.map((at) => (at === y ? SAME_YEAR : Math.abs(at - y) === 1 ? SAME_YEAR / 2 : 0)));
  score.forEach((x, place) => { if (x) { ids.push(place); score[place] = placed(x, v.journals[f.j[place]][0]) + dated(Math.floor(f.ym[place] / 13)); } });
  // (kept with the answer: what the measure needs, not the lists it was read from)
  const said = asks.map(({ ways, weight }) => ({ weight, ways: ways.map(({ pieces, all }) => ({ all, pieces: pieces.map(({ letters, tells }) => ({ letters, tells })) })) }));
  const share = (p, head, rest) => (head.includes(p) ? 1 : rest.includes(p) ? ABSTRACT : 0);
  const like = (head, rest, y, journal) => dated(y) + placed(total(said, ({ ways, weight }) => weight * Math.max(...ways.map(({ pieces, all }) => grown(total(pieces, (p) => p.tells * share(p.letters, head, rest)) / all)))), journal);
  return { ids, lvl: new Uint8Array(ids.length), score, like, least: all * (asks.length > 1 ? LEAST : ALONE), ...told };
}
const json = (buf) => JSON.parse(new TextDecoder().decode(buf));
const blockLines = (v, b) => part(v, `m/${b}.tsv`, (buf) => new TextDecoder().decode(buf).split('\n').slice(0, -1));
async function rowOf(v, place) {
  const id = v.order[place];
  const r = rowFrom(v, (await blockLines(v, Math.floor(id / v.block)))[id % v.block].split('\t'));
  return r.id ? r : { ...r, row: id };   // (a paper without a KCI number is known by its row)
}
// 한글's own marks, which no other font can show: 『 』 ‘ ’ “ ” · and dashes as they were meant; a mark not known is left out, and
// with it the dash that led to nothing
const OWN = /[\uE000-\uF8FF\u{F0000}-\u{10FFFF}]/u, MARKS = { 0xf0854: '『', 0xf0855: '』', 0x10beb7: '『', 0x10beb8: '』', 0xf0850: '‘', 0xf0851: '’', 0xf0852: '“', 0xf0853: '”', 0xf09e: '·', 0xf0a0: '·', 0xf0848: '–', 0xf080f: '–', 0xf081a: '–' };
export const legible = (t) => (OWN.test(t) ? t.replace(new RegExp(OWN, 'gu'), (c) => MARKS[c.codePointAt(0)] || '').replace(/[ \t]{2,}/g, ' ').replace(/[\s–-]+$/, '').trim() : t);
function rowFrom(v, row) {
  const [kid, o, j, ym, vol, iss, fp, lp, open, cites, doi, authors, title, ab, annual] = row;
  const jn = v.journals[Number(j)];
  // (a paper of KCI's yearly list: no month, and its keywords where the abstract would be — kept as keywords, not shown as one)
  const keywordOnly = /^주제어: /.test(ab || '');
  // (open: on KCI; free: a paper without a KCI number whose text another site gives)
  const kw = (keywordOnly ? ab.slice(5) : annual || '').split(/,\s*/).filter(Boolean);
  return { id: kid, o, journal: jn[0], publisher: jn[1], ...(jn[3] ? {sere:jn[3]} : {}), y: ym ? ym.slice(0, 4) : '', m: ym && Number(ym.slice(4, 6)) ? String(Number(ym.slice(4, 6))) : '',
    v: vol || '', i: naming.issueNo(jn[0], vol, iss), fp: fp || '', lp: lp || '', open: open === '1' && !!kid, free: open === '1' && !kid, c: Number(cites) || 0, doi: doi || '',
    a: authors ? authors.split('·').map(naming.closeName) : [], t: naming.plainTitle(legible(title || '')), ab: keywordOnly ? '' : legible(ab || ''), kw: kw.map(legible) };
}
// A DOI is an identifier, not a bag of words. Keep punctuation (even a
// terminal period can be registered) until after the exact lookup.
export function doiInput(input) {
  let q = String(input || '').trim();
  if (q.length > 1024) return '';
  q = printedId(q).replace(/[\u200b\u00ad]/g, '');
  // Strip paired citation wrappers, keeping punctuation inside the pair.
  const pairs = {'(':')','[':']','<':'>','「':'」','“':'”','‘':'’','"':'"',"'":"'","【":"】"};
  for (let i=0; i<4; i++) {
    q = q.replace(/^doi(?:\s*[:：]\s*|\s+)/i, '');
    const close = pairs[q[0]];
    if (!close) break;
    const outer = q.replace(/[.,;:。，]+$/, '');
    q = (outer.endsWith(close) ? outer.slice(1,-1) : q.slice(1)).trim();
  }
  const link = /^(?:https?:\/\/)?(?:dx\.)?doi\.org\/([^?#]*)/i.exec(q);
  // A second citation after a resolver query or fragment is still part of the paste.
  if (link && /\s|[;,，、；](?:https?:\/\/|(?:dx\.)?doi\.org\/|doi[:：]|10\.\d{4,9}(?:\/|%2f)|ART\d{9}\b)/i.test(q.slice(link[0].length))) return '';
  if (link) {
    try { q = decodeURIComponent(link[1]); } catch { return ''; }
  }
  // A soft line break after a separator is common in a PDF. Only
  // rejoin a single split when the result has a journal's numeric tail.
  const wrap = /^(10\.\d{4,9}\/(?:[\w.\/-]*[.\/-])?)\s+([\w-][\w.\/-]*)$/i.exec(q);
  if (wrap && !/^10\.\d{4,9}\//.test(wrap[2]) && /[.\/](?:(?:19|20)\d{2}[.\/]\d{1,3}[.\/]\d{1,3}|(?:19|20)\d{2}\.\.\d{1,4}|\d{1,4}[.\/](?:19|20)\d{2}(?:0[1-9]|1[0-2]))[.\/]\d{1,5}\.?$/.test(wrap[1] + wrap[2])) q = wrap[1] + wrap[2];
  if (/[;,，、；](?:doi[:：]|(?:dx\.)?doi\.org\/)?10\.\d{4,9}\//i.test(q) || /https?:\/\//i.test(q)) return '';
  return /^10\.\d{4,9}\/[^\s?#\\\x00-\x1f\x7f]+$/i.test(q) && !/[\uD800-\uDFFF]/u.test(q) && !/(?:^|\/)\.{1,2}(?:\/|$)/.test(q) ? q : '';
}

// The papers with a DOI: x/d lists its hash, and the row says whether it is the one. (An index without x/d is read whole,
// once.) A missing block cannot establish uniqueness, so fail closed and allow the next attempt to retry.
async function doiPlaces(v,key) {
  const said = (line) => line.split('\t',11)[10].trim().toLowerCase();
  const list = v.x.d && await extra(v, `x/d${shardOf(key, v.x.d)}.bin`, (buf) => new Uint32Array(buf));
  if (list) {
    const h = hash32(key), out = [];
    for (let i = 0; i < list.length; i += 2) if (list[i] === h && v.at[list[i + 1]] >= 0) out.push(v.at[list[i + 1]]);
    for (const {place,row} of v.tail) if (row[10].trim().toLowerCase() === key) out.push(place);
    const same = [];
    await eachRow(v, (place,line)=>{ if (said(line) === key) same.push(place); }, out);
    return same;
  }
  const table = await once(v,'doi',async()=>{
    const table = new Map();
    await eachRow(v,(place,line)=>{ const key = said(line); if (key) table.set(key,[...(table.get(key) || []),place]); });
    return table;
  });
  return table.get(key) || [];
}
async function doiIndex(v,doi) {
  let key = doi.toLowerCase();
  for (let i=0; i<=6; i++) {
    const places = await doiPlaces(v,key);
    if (places.length > 1) throw Object.assign(new Error('Duplicate DOI'),{code:'ambiguous'});
    if (places.length) return places[0];
    const end = key.slice(-1);
    if (!/[.,;:。，“”’」"'>)\]]/.test(end)) break;
    const open = end === ')' ? '(' : end === ']' ? '[' : end === '>' ? '<' : '';
    if (open && key.split(open).length >= key.split(end).length) break;
    key = key.slice(0,-1);
  }
  return null;
}
export async function doiArticle(input) {
  const doi = doiInput(input);
  if (!doi) return null;
  return withIndex(v=>doiAt(v,doi));
}
async function doiAt(v,doi) {
  if (!v) throw new Error('DOI index unavailable');
  const place = await doiIndex(v,doi);
  return place == null ? null : rowOf(v,place);
}

// a page of law papers that hold every word asked, narrowed and ordered as told:
//   q         the words (empty: every paper, for a journal's list or the newest)
//   journal   an index into v.journals (only that journal's papers)
//   y0, y1    the years to keep (inclusive)
//   sort      'rel' (title first, then abstract, each newest), 'new' (newest), 'cited' (most cited), 'issue' (a journal:
//             newest issue first) — 'rel' needs q; without q it falls back to 'new'
//   lead      { y0, y1 }: in 'rel', the papers that name one of these years in their title, then those of these years, first
//             among those whose title holds the words, and among the others
//   open      { also, not, journal }: only papers whose text is open — the index's own mark, with the KCI numbers in `also`,
//             without those in `not` (Sets), and every numbered paper of the journals `journal` says yes to; the totals and the journals' tallies are of these
//   papers    only papers: not an issue's own pieces (발간사, 목차, 토론문 …)
//   → { total (without those that have the word's letters in pieces), rows: [{…, at: 'title'|'abstract'|'pieces'}], common, left, journals: v.journals, n: v.n }
export async function search(q, options) {
  return withIndex(v=>searchAt(v,q,options));
}
// The word index has no bigram across the space in "환경법과 정책".
// Supplement a whole journal name only, keeping title and abstract matches.
const FORMER = { 통상법률: '국제법무연구' };   // (KCI has every volume of it under the later name)
function exactJournalNames(v, q) {
  const compact = s => s.replace(/[\s·⋅ㆍ・]/gu, '').normalize('NFKC'), key = compact(String(q));
  if (!/^[가-힣]{3,}$/.test(key)) return null;
  const same = v.journals.flatMap(([name],i)=>[key, FORMER[key]].includes(compact(name)) ? [i] : []);
  return same.length ? new Set(same) : null;
}
// '집회의자유' is written '집회의 자유' in most papers, and a piece of two letters never spans a space: both are asked.
// (and a title printed with its letters apart, '공 직 선 거 법', is one word)
const spacedOut = (q) => (/^\s*(?:[가-힣]\s+){2,}[가-힣]\s*$/.test(q) ? String(q).replace(/\s+/g, '') : String(q)).replace(/([가-힣]{2,}의)(?=[가-힣]{2,}(?:\s|$))/g, '$1 ').trim();
async function openHits(v, q) {
  const open = spacedOut(q);
  if (open === String(q).trim()) return matches(v, q);
  const [a, b] = await Promise.all([matches(v, q), matches(v, open)]), level = new Map();
  for (const m of [b, a]) m.ids.forEach((id, k) => level.set(id, Math.min(m.lvl[k], level.get(id) ?? 3)));
  return a.common || b.common ? (b.ids.length > a.ids.length ? b : a) : found([...level].map(([id, l]) => hit(id, l)));
}
// ('A OR B': the word between two terms is not one to look for)
const noOr = (q) => String(q).replace(/(\S)\s+OR\s+(?=\S)/g, '$1 ');
// which places' papers have an open text, by the question's { also, not, journal }
async function openPlaces(v, { also, not, journal }) {
  const f = await fields(v), is = Uint8Array.from(f.open), have = [...(also || [])], no = [...(not || [])];
  if (!have.length && !no.length && !journal) return is;
  const at = await once(v, 'numbers', async () => {
    const ids = await part(v, 'ids.bin', (buf) => new Uint32Array(buf)), at = new Map();
    ids.forEach((no, id) => { if (no && v.at[id] >= 0) at.set(no, v.at[id]); });
    for (const { place, row } of v.tail) if (row[0]) at.set(Number(row[0].slice(3)), place);
    for (const [from, to] of Object.entries(v.moved || {})) if (at.has(Number(to.slice(3)))) at.set(Number(from.slice(3)), at.get(Number(to.slice(3))));
    return at;
  });
  for (const [list, bit] of [[have, 1], [no, 0]]) for (const id of list) { const place = at.get(Number(String(id).replace(/^ART/, ''))); if (place != null) is[place] = bit; }
  if (journal) { const gives = v.journals.map(([name, publisher, , sere]) => !!journal({ journal: name, publisher, sere })); for (const place of at.values()) if (gives[f.j[place]]) is[place] = 1; }
  return is;
}
async function searchAt(v, q, { journal = -1, y0 = 0, y1 = 9999, vol = '', iss = '', sort = 'rel', page = 1, size = 20, open = null, facets = false, papers = false, lead = null, most = false, holding = '' } = {}) {
  if (!v) throw broken('unavailable');
  if (!paperFilter(q)) q = noOr(q);
  const hasQ = words(q).length > 0;
  const doi = !most && doiInput(q);
  const strict = !most && !doi && paperFilter(q);
  const check = !most && !doi && !strict && provision(q);
  const query = most ? mostHits(v, q) : doi ? doiIndex(v,doi).then(place=>found(place==null ? [] : [hit(place,1)])) : check ? provisionHits(v,check) : strict ? filtered(v,strict) : hasQ ? openHits(v,q) : null;
  const [f, match] = await Promise.all([fields(v),query]);
  let ids = match ? Array.from(match.ids) : Array.from({ length: v.n }, (_, i) => i);
  const { left = [], common = false } = match || {}, lvl = new Uint8Array(v.n);
  match?.ids.forEach((id, k) => { lvl[id] = match.lvl[k]; });
  const venues = hasQ && !most && !doi && !strict && !check && exactJournalNames(v, q);
  if (venues) {
    // (a name that can only be a journal's asks for that journal: papers whose words merely add up to it are not it)
    if (journalLike(String(q).trim())) ids = [];
    const have = new Set(ids);
    for (let i = 0; i < v.n; i++) if (venues.has(f.j[i])) { if (!have.has(i)) ids.push(i); lvl[i] = 0; }
  }
  const lo = y0 * 13, hi = y1 * 13 + 12;   // ym = year*13 + month (0 when the month is unknown), so Dec and an unknown month of the next year never collide
  if (y0 || y1 < 9999) ids = ids.filter((i) => f.ym[i] >= lo && f.ym[i] <= hi);   // the year first, so the journal tally covers the whole answer (a paper of no known year is of none asked)
  if (papers && !doi) { const out = await asides(v); ids = ids.filter((i) => !out.has(i)); }
  if (open) { const is = await openPlaces(v, open); ids = ids.filter((i) => is[i]); }
  let jsel = -1;   // journal may be an index, or "name\u0001publisher" (as a journal's name is tapped)
  if (typeof journal === 'string' && journal) { const [nm, pb] = journal.split('\u0001'), its = v.journals.filter((j) => j[0] === nm && j[2]); jsel = v.journals.findIndex((j) => j[0] === nm && (j[1] || '') === (pb || '')); if (jsel < 0 && !pb && its.length === 1) jsel = v.journals.indexOf(its[0]); }   // (named without its publisher: the one journal of that name)
  else if (typeof journal === 'number') jsel = journal;
  if (typeof journal === 'string' && journal && jsel < 0) ids = [];
  let jFacet = [];
  if (facets) { const t = new Map(); for (const i of ids) if (lvl[i] < 3) t.set(f.j[i], (t.get(f.j[i]) || 0) + 1); jFacet = [...t.entries()].sort((a, b) => b[1] - a[1] || v.journals[b[0]][2] - v.journals[a[0]][2] || a[0] - b[0]); }
  if (jsel >= 0) ids = ids.filter((i) => f.j[i] === jsel);
  if (vol || iss) {
    const kept = await Promise.all(ids.map((i) => rowOf(v, i)));
    ids = ids.filter((_, k) => inScope({ vol, iss }, kept[k]));
  }
  const score = match?.score;
  if (holding) { const has = new Set((await openHits(v, holding)).ids); ids = ids.filter((i) => has.has(i)); }
  // (less than a fifth of what the question tells, for one word alone less than a third, is not like it: 홀랄랄없는말 finds none)
  const least = most && Math.max(match.least, ENOUGH * ids.reduce((n, i) => Math.max(n, score[i]), 0));
  if (most) ids = ids.filter((i) => score[i] >= least);
  const of = lead?.y0 && hasQ && sort === 'rel' ? await yearRows(v, f, lead) : null;
  // (ascending places: newest first)
  ids.sort(most ? (a, b) => score[b] - score[a] || a - b : of ? (a, b) => (lvl[a] > 1) - (lvl[b] > 1) || of[b] - of[a] || lvl[a] - lvl[b] || a - b : sort === 'cited' ? (a, b) => f.c[b] - f.c[a] || a - b : hasQ && sort === 'rel' ? (a, b) => lvl[a] - lvl[b] || a - b : (a, b) => a - b);
  if (sort === 'issue' && jsel >= 0) { const nth = await once(v, 'issues:' + jsel, () => byIssue(v, f.j, jsel)); ids.sort((a, b) => nth.get(a) - nth.get(b)); }
  if (most) ids = ids.slice(0, MOST);
  const rows = await Promise.all(ids.slice((page - 1) * size, page * size).map(async (i) => ({ ...await rowOf(v, i), at: AT[lvl[i]] }))).then((l) => (papers && !doi ? l.filter((x) => !paperonly.aside(x)) : l));   // (a row the list does not reach yet)
  return { total: ids.filter((i) => lvl[i] < 3).length, rows, common: common && !venues, left, ...(most ? { like: match.like, least } : {}), ...(match?.thin ? { thin: true } : {}), journals: v.journals, jFacet, n: v.n };
}
// the journals, as [name, publisher, count], most papers first (for the 골라 보기 list)
export async function journals() { const v = await version(); return v ? v.journals.filter((j) => j[2]).sort((a, b) => b[2] - a[2]) : []; }
// one edition of the index for 추천 (recommend.js): what holds a word or a case number, by place, and a place's row
export const reading = (use) => withIndex((v) => {
  if (!v) throw broken('unavailable');
  return use({ edition: v.files['order.bin'], n: v.n, hits: async (q) => { const m = await matches(v, q); return { ...m, lvl: m.lvl.map((x) => (x > 1 ? 1 : 0)) }; }, row: (place) => rowOf(v, place) });
});
// A question that found nothing, as it may have been meant: typed with the keyboard in English (tkwjsxnvy → 사전투표), or a word
// no paper has that differs in one letter part from one many have (헌법제판소 → 헌법재판소). '' when there is nothing to say.
export async function respelled(q) {
  return withIndex(async (v) => {
    if (!v) return '';
    const text = String(q || '').trim(), typed = /^[A-Za-z\s]{3,}$/.test(text) ? fromKeys(text) : '';
    if (typed && (await openHits(v, typed)).ids.length) return typed;
    if (/^[A-Za-z\s]*$/.test(text) && !typed) return '';
    let changed = false;
    const out = [];
    for (const w of (typed || text).split(/\s+/)) {
      const b = bare(w);
      let as = w;
      if (/^[가-힣]{4,12}$/.test(b) && !(await openHits(v, w)).ids.length) {
        const list = v.files['x/spell.txt'] && await part(v, 'x/spell.txt', (buf) => new TextDecoder().decode(buf).split('\n'));
        const near = list && list.find((x) => x.length === b.length && oneOff(x, b));
        if (near) { as = near + w.slice(b.length); changed = true; }
      }
      out.push(as);
    }
    return changed ? out.join(' ') : '';
  });
}
const jamo = (ch) => { const c = ch.charCodeAt(0) - 0xac00; return [Math.floor(c / 588), Math.floor(c % 588 / 28), c % 28]; };
function oneOff(a, b) {
  let at = -1;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { if (at >= 0) return false; at = i; }
  if (at < 0) return false;
  const x = jamo(a[at]), y = jamo(b[at]);
  return x.filter((z, i) => z !== y[i]).length === 1;
}
// 두벌식: what the same keys write in Hangul — '' unless they make whole syllables, two at least in each word
const KEYS = Object.fromEntries('r ㄱ R ㄲ s ㄴ e ㄷ E ㄸ f ㄹ a ㅁ q ㅂ Q ㅃ t ㅅ T ㅆ d ㅇ w ㅈ W ㅉ c ㅊ z ㅋ x ㅌ v ㅍ g ㅎ k ㅏ o ㅐ i ㅑ O ㅒ j ㅓ p ㅔ u ㅕ P ㅖ h ㅗ y ㅛ n ㅜ b ㅠ m ㅡ l ㅣ'.split(' ').map((x, i, l) => [x, l[i + 1]]).filter((x, i) => !(i % 2)));
const LEADS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', VOWELS = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', TAILS = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const JOIN = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ', ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ', ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ' };
export function fromKeys(text) {
  const out = [];
  for (const word of String(text).trim().split(/\s+/)) {
    const js = [...word].map((ch) => KEYS[ch] || KEYS[ch.toLowerCase()]);
    let made = '';
    for (let i = 0; i < js.length;) {
      const lead = LEADS.indexOf(js[i]);
      let vowel = js[i + 1];
      if (lead < 0 || !VOWELS.includes(vowel || ' ')) return '';
      i += 2;
      if (JOIN[vowel + js[i]]) vowel = JOIN[vowel + js[i++]];
      // (a consonant before a vowel begins the next syllable)
      const ends = (k) => js[k] && LEADS.includes(js[k]) && !VOWELS.includes(js[k + 1] || ' ');
      let tail = '';
      if (ends(i) && TAILS.includes(js[i])) { tail = js[i++]; if (ends(i) && JOIN[tail + js[i]]) tail = JOIN[tail + js[i++]]; }
      made += String.fromCharCode(0xac00 + lead * 588 + VOWELS.indexOf(vowel) * 28 + (tail ? TAILS.indexOf(tail) : 0));
    }
    if (made.length < 2) return '';
    out.push(made);
  }
  return out.join(' ');
}
export async function ready() { return !!(await version()); }
// what every search of words reads, on its way while the words are typed (f.bin, ten times fz.bin, only once they are asked)
export const warm = () => withIndex((v) => v?.files['fz.bin'] && fields(v)).catch(() => {});
// an issue's volume and number to compare it by: a running number, alone or given twice (129권 129호), as a volume
const numbersOf = (r) => { const vol = parseInt(r.v, 10) || 0, [no = 0, part = 0] = String(r.i || '').split('-').map((x) => parseInt(x, 10) || 0); return !vol ? [no, 0, part] : no === vol && vol > 12 ? [vol, 0, 0] : [vol, no, part]; };
const byNumbers = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
// one journal's papers issue by issue, newest first (place → its turn): by month — an issue whose month KCI has not given
// stands by its number among those of its year
async function byIssue(v, js, j) {
  const places = [], at = new Map();
  js.forEach((x, place) => { if (x === j) places.push(place); });
  (await Promise.all(places.map((place) => rowOf(v, place)))).forEach((r, k) => {
    const key = issueKey(r), g = at.get(key) || { y: Number(r.y) || 0, m: 0, nos: numbersOf(r), places: [] };
    g.m = Math.max(g.m, Number(r.m) || 0); g.places.push(places[k]); at.set(key, g);
  });
  const list = [...at.values()], dated = list.filter((g) => g.m);
  for (const g of list) if (!g.m) {
    const year = dated.filter((o) => o.y === g.y), before = year.filter((o) => byNumbers(o.nos, g.nos) < 0);
    g.m = before.length ? Math.max(...before.map((o) => o.m)) : year.length ? Math.min(...year.map((o) => o.m)) : 0;
  }
  list.sort((a, b) => b.y - a.y || b.m - a.m || byNumbers(b.nos, a.nos));
  return new Map(list.flatMap((g) => g.places).map((place, k) => [place, k]));
}
// 8차: a journal's issues in the index, newest first, for the journal page's headers — journal as search takes it (an
// index, or "name\u0001publisher"). Each issue: its volume and number as KCI gives them, its month ('2026. 10.'; the year
// alone when the month is unknown), how many papers of it the index holds, its key (issueKey of a row, for grouping a
// list's rows under it), and gapAfter: true when the issue after it in the list (the older one) is not the one before it
// (same volume and a number more than one apart, volumes more than one apart, or a volume that begins later than its first
// issue or ends before those beside it, with the time of an issue between) — the issues between are ones the index has not gathered. from / to: the oldest
// and newest issue's date; count: papers.
//   → { issues: [{ vol, no, date, n, key, gapAfter }], from, to, count, gaps }   (an empty answer when the index is not here)
export const issueKey = (r) => [r.v || '', r.i || '', r.y || ''].join('|');
export async function issues(journal) {
  const none = { issues: [], from: '', to: '', count: 0, gaps: 0 };
  const v = await version().catch(() => null);
  if (!v) return none;
  const r = await search('', { sort: 'issue', journal, page: 1, size: v.n }).catch(() => null);
  if (!r || !r.rows.length) return none;
  const at = new Map();
  for (const x of r.rows) {
    const k = issueKey(x);
    let g = at.get(k);
    if (!g) { g = { vol: x.v || '', no: x.i || '', date: x.y ? `${x.y}.${x.m ? ` ${x.m}.` : ''}` : '', n: 0, key: k, ym: Number(x.y || 0) * 13 + Number(x.m || 0), nos: numbersOf(x), all: 0 }; at.set(k, g); }
    g.all++;
    if (!paperonly.aside(x)) g.n++;
  }
  const first=r.rows[0];
  const ji=v.journals.findIndex(j=>j[0]===first.journal && j[1]===first.publisher);
  for (const g of at.values()) {
    const [sere,vol,n]=v.checked?.[ji+'|'+g.key] || [];
    if (g.all===n && /^(?:SER|[A-Z])?\d{5,12}$/.test(sere) && /^VOL\d{6,12}$/.test(vol))
      g.kciUrl='https://www.kci.go.kr/kciportal/po/search/poSereArtiList.kci?sereId='+sere+'&volIsseId='+vol;
  }
  const list = [...at.values()], last = new Map();   // (last: the highest number of each volume here)
  for (const { nos: [vol, no] } of list) last.set(vol, Math.max(last.get(vol) || 0, no));
  const months = (g) => Math.floor(g.ym / 13) * 12 + g.ym % 13;
  const gap = (g, o) => {
    const [v1, n1] = g.nos, [v0, n, part] = o.nos, n0 = part === n + 1 ? part : n;   // (3-4: two numbers in one issue)
    if (!(v1 || n1) || !(v0 || n0)) return false;   // (one outside the numbers, as a special issue is)
    if (!v1 || !v0 || !n1 !== !n0) return g.ym - o.ym > 13;   // (no numbers to compare: more than a year apart)
    if (v1 !== v0 + 1 || !n1) return v1 > v0 + 1 || (v1 === v0 && n1 - n0 > 1);
    if (n1 > 1) return true;
    const most = Math.min(last.get(v0 - 1) || 0, g.nos[0] === list[0].nos[0] ? Infinity : last.get(v1));   // (the newest volume is still under way)
    return n0 < most && g.ym % 13 > 0 && o.ym % 13 > 0 && (months(g) - months(o)) * most >= 24;
  };
  let gaps = 0;
  list.forEach((g, k) => { g.gapAfter = k + 1 < list.length && gap(g, list[k + 1]); if (g.gapAfter) gaps++; });
  const told = list.filter((g) => g.n);   // (an issue known only by its table of contents has no paper to head)
  return { issues: told.map(({ ym, nos, all, ...g }) => g), from: list[list.length - 1].date, to: list[0].date, count: told.reduce((n, g) => n + g.n, 0), gaps };
}
