// 책장 — KCI 법학 논문을 낱말로 찾기. The index kciq/ (made from the law papers gathered into shelf/kci/law/ by
// _tools/kci_index.py, which describes its files) holds, for every two letters next to each other in a paper's title, authors
// and journal, and in the start of its abstract, the papers that have them (two lists: in the title, else only in the
// abstract). A search keeps the papers holding every piece of every word asked — first those whose title holds them all, then
// those whose abstract does — each newest first. f.bin carries every paper's journal, month and times-cited, so the whole set
// is narrowed (by journal, by year) and ordered (최신·피인용) without reading a row. Rows for the page shown come from m/.
// A published row keeps its number and never changes; the manifest says which rows stand, newest first (order.bin). Here a
// paper goes by its place in that order (0 the newest); v.at and v.order turn one into the other.
// The files are fetched as needed, each checked against the hash the manifest gives it, and kept on this device under that
// hash until a manifest no longer names it, so a search asked again, or offline, is answered at once.
import * as store from './store.js';
import * as paperonly from './paperonly.js';

const BASE = new URL('../1502/kciq/', import.meta.url);
const LETTERS = /[^0-9A-Za-zㄱ-ㆎ가-힣㐀-䶿一-鿿豈-﫿]+/g;
export const words = (q) => String(q || '').normalize('NFKC').replace(LETTERS, ' ').toLowerCase().split(' ').filter(Boolean);
// a word's ending particle, as typed ('직업의 자유', '헌법재판소의 결정'), is not asked for: '업의' would leave out every title
// that says '직업선택의'; a two-letter word (정의, 국가) is left as it is
const PARTICLE = /(?:으로서|에서|에게|으로|부터|까지|로서|의|은|는|이|가|을|를|에|와|과|로|도|만)$/;
export const bare = (w) => { if (!/[가-힣]$/.test(w) || w.length < 3) return w; const b = w.replace(PARTICLE, ''); return b.length >= 2 ? b : w; };
const piecesOf = (w) => { const out = []; for (let i = 0; i + 1 < w.length; i++) { const p = w.slice(i, i + 2); if (!/\d/.test(p) && !out.includes(p)) out.push(p); } return out; };
const shardOf = (p, n) => { let h = 0; for (let i = 0; i < p.length; i++) h = (Math.imul(h, 31) + p.charCodeAt(i)) >>> 0; return h % n; };

const broken = (code, more) => Object.assign(new Error('kciq'), { code, ...more });

let verP = null;
function version() {
  return verP || (verP = (async () => {
    const saved = await store.get('kv', 'kq:index').catch(() => null);
    let now = null;
    try { const r = await fetch(new URL('index.json', BASE), { cache: 'no-cache' }); if (r.ok) now = await r.json(); }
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
// A manifest with its order and the rows newer than the shards (see _tools/kci_index.py) read.
async function opened(manifest) {
  const v = { ...manifest, stopSet: new Set(manifest.stop), at: new Int32Array(manifest.slots).fill(-1), order: new Uint32Array(manifest.n), tail: [], memo: new Map() };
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
  return { place, row, title, rest: words(row.slice(13).join(' ')).join(' '), j: Number(row[2]), ym: Number(row[3].slice(0, 4)) * 13 + Number(row[3].slice(4)), c: Math.min(Number(row[9]), 65535) };
}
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
    const r = await fetch(url);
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
  const dv = await part(v, 'f.bin', (buf) => new DataView(buf));
  const f = { j: new Uint16Array(v.n), ym: new Uint16Array(v.n), c: new Uint16Array(v.n) };
  for (let id = 0; id < v.base; id++) {
    const k = v.at[id], o = id * 7;
    if (k >= 0) { f.j[k] = dv.getUint16(o, true); f.ym[k] = dv.getUint16(o + 2, true); f.c[k] = dv.getUint16(o + 4, true); }
  }
  for (const x of v.tail) { f.j[x.place] = x.j; f.ym[x.place] = x.ym; f.c[x.place] = x.c; }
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
// the places of the pieces that are not papers (paperonly.js): the listed rows, and of the newer ones those told by what they say
const asides = (v) => once(v, 'asides', async () => {
  const { upto, rows } = paperonly.listed(v), out = new Set();
  for (const id of rows) if (v.at[id] >= 0) out.add(v.at[id]);
  for (const { place, row } of v.tail) if (v.order[place] >= upto && paperonly.aside(rowFrom(v, row))) out.add(place);
  return out;
});
// what was found, each as hit(place, level) → the places, newest first, and their levels
const hit = (place, level) => place * 2 + level;
function found(hits, more) {
  const both = Uint32Array.from(hits).sort();
  return { ids: both.map((x) => x >>> 1), lvl: Uint8Array.from(both, (x) => x & 1), common: false, left: [], ...more };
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
function provision(q) {
  const text = String(q || '').normalize('NFKC').trim();
  if (text.length > 140 || !/\d\s*조/.test(text)) return null;
  const clean = text.replace(/[「」『』]/g, '').replace(/\s+/g,'').replace(/[.。]$/, '');
  const m = /^([가-힣]{1,55}(?:법률|법|시행령|시행규칙|조례|규칙))?제?(\d{1,4})조(?:의(\d{1,3}))?(?:제?(\d{1,3})항)?(?:제?(\d{1,3})호)?$/.exec(clean);
  if (!m || (!m[1] && !clean.startsWith('제'))) return null;
  const [,law,article,branch,para,item] = m;
  const prefix = law ? '(?:^|[^가-힣])(?:구|현행|개정|신|대한민국)?' + [...law].join('\\s*') + '\\s*[」』)]?\\s*[(]?\\s*' : '(?:^|[^0-9])';
  const number = (law ? '제?' : '제') + '\\s*' + article + '\\s*조';
  const tail = (branch ? '\\s*의\\s*'+branch+'(?!\\d)' : '(?!\\s*의\\s*\\d)') +
    (para ? '\\s*제?\\s*'+para+'\\s*항' : '') +
    (item ? '\\s*제?\\s*'+item+'\\s*호(?!\\s*의\\s*\\d)' : '');
  // Carry the name only through explicit lists, e.g. 헌법 제12조 제3항, 제16조.
  const prior = law ? String.raw`(?:제\s*\d{1,4}\s*조(?:\s*의\s*\d{1,3})?(?:\s*제\s*\d{1,3}\s*항)?(?:\s*제\s*\d{1,3}\s*호)?\s*(?:,|·|및|와|과)\s*){0,5}` : '';
  const re = new RegExp(prefix+prior+number+tail);
  return value => re.test(value);
}

// A question that is a journal's own name ('헌법학연구'), and what may follow it or a topic: '한양법학 2023', '공법연구 제51집
// 제3호', '사전투표 2023'. The words are asked without the numbers, which no index of words holds, and the numbers are held to
// the paper's own record. A long line that ends in a year is a pasted title, and stays as it is.
const JOURNALISH = /(?:연구|법학|논총|논집|논고|논단|학보|학회지|저널|리뷰|평론|포럼|회보|법조|저스티스)$/;
export const journalLike = (s) => /^[가-힣·\s]{2,24}$/.test(s) && JOURNALISH.test(s);
export function recordScope(input) {
  let q = String(input || '').normalize('NFKC').replace(/^[「『]([^」』]+)[」』]/, '$1').trim();
  const all = q; let year = '', vol = '', iss = '';
  const take = (re) => { const m = re.exec(q); if (!m) return ''; q = q.slice(0, m.index).trim().replace(/,$/, ''); return m[1]; };
  year = take(/[\s,]\s*\(?((?:19|20)\d{2})(?:년도?)?\)?\.?$/);
  iss = take(/\s*제?\s*(\d{1,4})\s*호$/);
  vol = take(/\s*제?\s*(\d{1,3})\s*[권집]$/);
  if (!year && !iss && !vol) return null;
  if ((iss || vol) ? !journalLike(q) : (q.length > 30 || q.split(/\s+/).length > 4 || !/[가-힣a-z]{2}/i.test(q))) return null;
  return { key: all, q, year, vol, iss };
}
export const inScope = (s, row) => (!s.year || String(row.y) === s.year || String(row.t || '').includes(s.year))
  && (!s.vol || String(row.v || '') === s.vol) && (!s.iss || String(row.i || '') === s.iss);

// Explicit constraints operate on each bibliographic field on its own.
// Quotes retain word order. Operators apply only at a term boundary, so
// hyphenated titles and leading/trailing subtitle rules stay ordinary text.
export function paperFilter(input) {
  const q = String(input || '').normalize('NFKC').replace(/[“”]/g,'"').trim();
  if (!q || q.length > 400) return null;
  // A pasted title often ends in a spaced Korean subtitle enclosed in dashes.
  if (/\s-[^-\s][^-]*[^-\s]-[.。]?$/.test(q) && !q.includes('"') && !q.includes(' AND ')) return null;
  // A publication year belongs to the bibliographic record, not to the
  // wording of the abstract. Leave dates inside titles and case numbers alone.
  const tail = /\s+(?:(연도|발행연도|year)\s*:\s*)?\(?((?:18|19|20)\d{2})년?\)?[.。]?$/i.exec(q);
  const stem = tail && q.slice(0,tail.index).trim();
  const title = stem && /(?:^|\s)"([^"]{6,})"(?=\s|$)/.exec(stem);
  const journal = stem && /(?:^|\s)["『「]?(?:[가-힣]+(?:법학|법연구|법학연구|법논집|법학논총)|법학연구|법학논총|법학논고|법조|사법|형사정책|저스티스)["』」]?[,.]?(?=\s|$)/.test(stem);
  const year = tail && (tail[1] || title || (journal && /\s/.test(stem))) ? tail[2] : '';
  const query = year ? stem : q;
  const terms = [], remote = [];
  let explicit = !!year;
  function add(s, negative = false) {
    const w = words(s).join(' ');
    if (!w) return;
    const statute = provision(s);
    const docket = !statute && docketInput(s);
    const caseNumber = docket && new RegExp('(?:^|[^0-9])'+docket+'(?![0-9])');
    const compact = text => text.replace(/([가-힣]) (?=[가-힣])/g,'$1');
    const literal = compact(w);
    const phrase = /^[a-z0-9 ]+$/.test(w) ? new RegExp('(?:^| )'+w+'(?: |$)') : null;
    const test = statute || (caseNumber
      // Preserve the boundary of adjacent docket numbers before joining
      // line breaks inside each one (2024헌나8 2024헌나9).
      ? text => caseNumber.test(text.replace(/(\d)\s+(?=\d{2}(?:\d{2})?\s*(?:헌[가나다라마바사아]|두|다|도|구합|구단|누|고합|고단|수흐|재수|수|추|마|모|후|재다|재두|재도)\s*\d)/g,'$1,').replace(/\s+/g,''))
      : text => {
          const field = words(text).join(' ');
          return phrase ? phrase.test(field) : compact(field).includes(literal);
        });
    terms.push({negative,test});
    if (!negative) remote.push(s);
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
  if (!explicit || !remote.length || terms.length>24) return null;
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
    for (const {negative,test} of terms) {
      if (front.some(test)) { if (negative) return -1; continue; }
      if (abstract && test(abstract)) { if (negative) return -1; level=1; }
      else if (!negative) return -1;
    }
    return level;
  };
  return {key:q, year, remote:year && title ? title[1] : remote.join(' '), match};
}

// Every row read, for what the two-letter pieces cannot answer: see(place, its line), in no set order. Bound concurrent transfers.
async function eachRow(v, see) {
  const count = Math.ceil(v.slots / v.block);
  let next = 0;
  await Promise.all(Array.from({ length: 24 }, async () => {
    while (next < count) {
      const b = next++;
      (await blockLines(v, b)).forEach((line, k) => { const place = v.at[b * v.block + k]; if (place >= 0) see(place, line); });
    }
  }));
}
const filtered = (v, filter) => once(v, 'filter:' + filter.key, async () => {
  const hits = [];
  await eachRow(v, (place, line) => {
    const row = line.split('\t'), level = filter.match({ t: row[12], y: row[3].slice(0, 4), a: row[11].split('·'), journal: v.journals[Number(row[2])][0], ab: row[13], kw: row[14] });
    if (level >= 0) hits.push(hit(place, level));
  });
  return found(hits);
});
async function provisionHits(v, check) {
  const rows = await once(v, 'provisions', async () => {
    const rows = [];
    await eachRow(v, (place, line) => {
      const text = line.normalize('NFKC');
      if (!/\d\s*조/.test(text)) return;
      const row = text.split('\t'), title = row[12], abstract = row.slice(13).join(' ');
      if (/\d\s*조/.test(title) || /\d\s*조/.test(abstract)) rows.push([place, title, abstract]);
    });
    return rows;
  });
  const hits = [];
  for (const [place, title, abstract] of rows) if (check(title)) hits.push(hit(place, 0)); else if (check(abstract)) hits.push(hit(place, 1));
  return found(hits);
}

// Exact lookups only fetch one directory and its matching row blocks.
export async function article(id) {
  if (!/^ART\d{6,12}$/.test(id)) return null;
  return withIndex(v=>articleAt(v,id));
}
async function articleAt(v,id) {
  if (!v) return null;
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
// A citation is one constraint. A shared article number or court name alone is not a related source.
export function exactReference(q) {
  return !!(docketInput(q) || provision(q) || doiInput(q));
}
const matches = async (v,q) => {
  const no = docketInput(q);
  return once(v,'words:'+(no || words(q).join(' ')),()=>no ? docketHits(v,no) : wordHits(v,q));
};
async function docketHits(v,no) {
  const hits = ((await part(v,'refs.json',json))[no] || []).flatMap(([id,level])=>v.at[id]>=0 ? [hit(v.at[id],level)] : []);
  // (as case_refs in _tools/kci_index.py: '2024년 12' is a date)
  const [,year,kind,number] = /^(\d+)([가-힣]+)(\d+)$/.exec(no);
  if (!/^(?:[년월일조항호쪽제]|대와제)/.test(kind)) {
    const re = new RegExp('(?:^|\\D)'+[year,...kind,number].join('\\s*')+'(?!\\d)');
    for (const {place,row} of v.tail) {
      const level = row.slice(12).findIndex(text=>re.test(text.normalize('NFKC')));
      if (level >= 0) hits.push(hit(place,Math.min(level,1)));
    }
  }
  return found(hits);
}
async function wordHits(v,q) {
  const ws = words(q).map((w) => ({ w, ps: piecesOf(bare(w)).filter((p) => !v.stopSet.has(p)) }));
  // Repeated words in a pasted excerpt share the same postings. Decode each
  // piece once, even if it occurs in several different words.
  const pieces = [...new Set(ws.flatMap((x) => x.ps))];
  if (!pieces.length) return found([], { common: ws.length > 0 });
  const both = intersect(await Promise.all(pieces.map(async (p) => {
    const lists = (await part(v, `p/${shardOf(p, v.shards)}.bin`, shard)).get(p);
    return lists ? heldBy(lists) : { ids: [], lvl: [] };
  })));
  const hits = [];
  both.ids.forEach((id, k) => { if (v.at[id] >= 0) hits.push(hit(v.at[id], both.lvl[k])); });
  for (const { place, title, rest } of v.tail) {
    const levels = pieces.map((p) => title.includes(p) ? 0 : rest.includes(p) ? 1 : 2), level = Math.max(...levels);
    if (level < 2) hits.push(hit(place, level));
  }
  return found(hits, { left: ws.filter((x) => !x.ps.length).map((x) => x.w) });
}
const json = (buf) => JSON.parse(new TextDecoder().decode(buf));
const blockLines = (v, b) => part(v, `m/${b}.tsv`, (buf) => new TextDecoder().decode(buf).split('\n').slice(0, -1));
async function rowOf(v, place) {
  const id = v.order[place];
  return rowFrom(v, (await blockLines(v, Math.floor(id / v.block)))[id % v.block].split('\t'));
}
function rowFrom(v, row) {
  const [kid, o, j, ym, vol, iss, fp, lp, open, cites, doi, authors, title, ab, annual] = row;
  const jn = v.journals[Number(j)];
  // (a paper of KCI's yearly list: no month, and its keywords where the abstract would be — kept as keywords, not shown as one)
  const keywordOnly = /^주제어: /.test(ab || '');
  const kw = (keywordOnly ? ab.slice(5) : annual || '').split(/,\s*/).filter(Boolean);
  return { id: kid, o, journal: jn[0], publisher: jn[1], ...(jn[3] ? {sere:jn[3]} : {}), y: ym ? ym.slice(0, 4) : '', m: ym && Number(ym.slice(4, 6)) ? String(Number(ym.slice(4, 6))) : '',
    v: vol || '', i: iss || '', fp: fp || '', lp: lp || '', open: open === '1', c: Number(cites) || 0, doi: doi || '',
    a: authors ? authors.split('·') : [], t: title || '', ab: keywordOnly ? '' : ab || '', kw };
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

// Built once per manifest, only on a DOI query. A missing block cannot
// establish uniqueness, so fail closed and allow the next attempt to retry.
async function doiIndex(v,doi) {
  const table = await once(v,'doi',async()=>{
    const table = new Map();
    await eachRow(v,(place,line)=>{
      const key = line.split('\t',11)[10].trim().toLowerCase();
      if (key) table.set(key,table.has(key) ? -1 : place);
    });
    return table;
  });
  let key = doi.toLowerCase();
  for (let i=0; i<=6; i++) {
    const place = table.get(key);
    if (place === -1) throw Object.assign(new Error('Duplicate DOI'),{code:'ambiguous'});
    if (place != null) return place;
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
//   papers    only papers: not an issue's own pieces (발간사, 목차, 토론문 …)
//   → { total, rows: [{…, at: 'title'|'abstract'}], common, left, journals: v.journals, n: v.n }
export async function search(q, options) {
  return withIndex(v=>searchAt(v,q,options));
}
// The word index has no bigram across the space in "환경법과 정책".
// Supplement a whole journal name only, keeping title and abstract matches.
function exactJournalNames(v, q) {
  const compact = s => s.replace(/[\s·⋅ㆍ・]/gu, '').normalize('NFKC'), key = compact(String(q));
  if (!/^[가-힣]{3,}$/.test(key)) return null;
  const same = v.journals.flatMap(([name],i)=>compact(name)===key ? [i] : []);
  return same.length ? new Set(same) : null;
}
// '집회의자유' is written '집회의 자유' in most papers, and a piece of two letters never spans a space: both are asked.
const spacedOut = (q) => String(q).replace(/([가-힣]{2,}의)(?=[가-힣]{2,}(?:\s|$))/g, '$1 ').trim();
async function openHits(v, q) {
  const open = spacedOut(q);
  if (open === String(q).trim()) return matches(v, q);
  const [a, b] = await Promise.all([matches(v, q), matches(v, open)]), level = new Map();
  for (const m of [b, a]) m.ids.forEach((id, k) => level.set(id, Math.min(m.lvl[k], level.get(id) ?? 1)));
  return a.common || b.common ? (b.ids.length > a.ids.length ? b : a) : found([...level].map(([id, l]) => hit(id, l)));
}
async function searchAt(v, q, { journal = -1, y0 = 0, y1 = 9999, vol = '', iss = '', sort = 'rel', page = 1, size = 20, facets = false, papers = false } = {}) {
  if (!v) throw broken('unavailable');
  const hasQ = words(q).length > 0;
  const doi = doiInput(q);
  const strict = !doi && paperFilter(q);
  const check = !doi && !strict && provision(q);
  const query = doi ? doiIndex(v,doi).then(place=>found(place==null ? [] : [hit(place,0)])) : check ? provisionHits(v,check) : strict ? filtered(v,strict) : hasQ ? openHits(v,q) : null;
  const [f, match] = await Promise.all([fields(v),query]);
  let ids = match ? Array.from(match.ids) : Array.from({ length: v.n }, (_, i) => i);
  const { left = [], common = false } = match || {}, lvl = new Uint8Array(v.n);
  match?.ids.forEach((id, k) => { lvl[id] = match.lvl[k]; });
  const venues = hasQ && !doi && !strict && !check && exactJournalNames(v, q);
  if (venues) {
    // (a name that can only be a journal's asks for that journal: papers whose words merely add up to it are not it)
    if (journalLike(String(q).trim())) ids = [];
    const have = new Set(ids);
    for (let i = 0; i < v.n; i++) if (venues.has(f.j[i])) { if (!have.has(i)) ids.push(i); lvl[i] = 0; }
  }
  const lo = y0 * 13, hi = y1 * 13 + 12;   // ym = year*13 + month (0 when the month is unknown), so Dec and an unknown month of the next year never collide
  ids = ids.filter((i) => !f.ym[i] || (f.ym[i] >= lo && f.ym[i] <= hi));   // the year first, so the journal tally covers the whole answer
  if (papers && !doi) { const out = await asides(v); ids = ids.filter((i) => !out.has(i)); }
  let jsel = -1;   // journal may be an index, or "name\u0001publisher" (as a journal's name is tapped)
  if (typeof journal === 'string' && journal) { const [nm, pb] = journal.split('\u0001'); jsel = v.journals.findIndex((j) => j[0] === nm && (j[1] || '') === (pb || '')); }
  else if (typeof journal === 'number') jsel = journal;
  if (typeof journal === 'string' && journal && jsel < 0) ids = [];
  let jFacet = [];
  if (facets) { const t = new Map(); for (const i of ids) t.set(f.j[i], (t.get(f.j[i]) || 0) + 1); jFacet = [...t.entries()].sort((a, b) => b[1] - a[1] || v.journals[b[0]][2] - v.journals[a[0]][2] || a[0] - b[0]); }
  if (jsel >= 0) ids = ids.filter((i) => f.j[i] === jsel);
  if (vol || iss) {
    const kept = await Promise.all(ids.map((i) => rowOf(v, i)));
    ids = ids.filter((_, k) => inScope({ vol, iss }, kept[k]));
  }
  // (ascending places: newest first)
  ids.sort(sort === 'cited' ? (a, b) => f.c[b] - f.c[a] || a - b : hasQ && sort === 'rel' ? (a, b) => lvl[a] - lvl[b] || a - b : (a, b) => a - b);
  const rows = await Promise.all(ids.slice((page - 1) * size, page * size).map(async (i) => ({ ...await rowOf(v, i), at: ['title', 'abstract'][lvl[i]] }))).then((l) => (papers && !doi ? l.filter((x) => !paperonly.aside(x)) : l));   // (a row the list does not reach yet)
  return { total: ids.length, rows, common: common && !venues, left, journals: v.journals, jFacet, n: v.n };
}
// the journals, as [name, publisher, count], most papers first (for the 골라 보기 list)
export async function journals() { const v = await version(); return v ? v.journals.filter((j) => j[2]).sort((a, b) => b[2] - a[2]) : []; }
// one edition of the index for 추천 (recommend.js): what holds a word or a case number, by place, and a place's row
export const reading = (use) => withIndex((v) => {
  if (!v) throw broken('unavailable');
  return use({ edition: v.files['order.bin'], n: v.n, hits: (q) => matches(v, q), row: (place) => rowOf(v, place) });
});
export async function ready() { return !!(await version()); }
// 8차: a journal's issues in the index, newest first, for the journal page's headers — journal as search takes it (an
// index, or "name\u0001publisher"). Each issue: its volume and number as KCI gives them, its month ('2026. 10.'; the year
// alone when the month is unknown), how many papers of it the index holds, its key (issueKey of a row, for grouping a
// list's rows under it), and gapAfter: true when the issue after it in the list (the older one) is not the one before it
// (same volume and a number more than one apart, or volumes more than one apart, or the next older volume's last issue
// not reached: 제23권 제3호 → 제21권 제1호) — the issues between are ones the index has not gathered. from / to: the oldest
// and newest issue's date; count: papers.
//   → { issues: [{ vol, no, date, n, key, gapAfter }], from, to, count, gaps }   (an empty answer when the index is not here)
export const issueKey = (r) => [r.v || '', r.i || '', r.y || ''].join('|');
export async function issues(journal) {
  const none = { issues: [], from: '', to: '', count: 0, gaps: 0 };
  const v = await version().catch(() => null);
  if (!v) return none;
  const r = await search('', { sort: 'new', journal, page: 1, size: v.n }).catch(() => null);
  if (!r || !r.rows.length) return none;
  const at = new Map();
  for (const x of r.rows) {
    const k = issueKey(x);
    let g = at.get(k);
    if (!g) { g = { vol: x.v || '', no: x.i || '', date: x.y ? `${x.y}.${x.m ? ` ${x.m}.` : ''}` : '', n: 0, key: k, ym: Number(x.y || 0) * 13 + Number(x.m || 0), all: 0 }; at.set(k, g); }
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
  const list = [...at.values()].sort((a, b) => b.ym - a.ym || (Number(b.vol) || 0) - (Number(a.vol) || 0) || (Number(b.no) || 0) - (Number(a.no) || 0));
  // (how many issues a volume of this journal has, as far as the index shows: the highest number seen)
  const most = Math.max(0, ...list.map((g) => Number(g.no) || 0));
  let gaps = 0;
  list.forEach((g, k) => {
    const o = list[k + 1];
    if (!o) { g.gapAfter = false; return; }
    const v1 = Number(g.vol), v0 = Number(o.vol), n1 = Number(g.no), n0 = Number(o.no);
    let gap;
    if (v1 && v0 && n1 && n0) gap = v1 === v0 ? n1 - n0 > 1 : v1 - v0 > 1 || (v1 - v0 === 1 && (n1 > 1 || (most && n0 < most)));
    else if (n1 && n0 && !v1 && !v0) gap = n1 - n0 > 1;   // (numbered by issue alone)
    else gap = !!(g.ym && o.ym && g.ym - o.ym > 13 * 1);   // (no numbers: more than a year apart)
    g.gapAfter = !!gap;
    if (gap) gaps++;
  });
  const told = list.filter((g) => g.n);   // (an issue known only by its table of contents has no paper to head)
  return { issues: told.map(({ ym, all, ...g }) => g), from: list[list.length - 1].date, to: list[0].date, count: told.reduce((n, g) => n + g.n, 0), gaps };
}
