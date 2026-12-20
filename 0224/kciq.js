// 책장 — KCI 법학 논문을 낱말로 찾기. The index kciq/ (made from the law papers gathered into shelf/kci/law/ by
// _tools/kci_index.py) holds, for every two letters next to each other in a paper's title, authors and journal, and in the
// start of its abstract, the papers that have them (two lists: in the title, else only in the abstract). A search keeps the
// papers holding every piece of every word asked — first those whose title holds them all, then those whose abstract does —
// each in the index's order (newest first). f.bin carries every paper's journal, month and times-cited, so the whole set
// is narrowed (by journal, by year) and ordered (최신·피인용) without reading a row. Rows for the page shown come from m/.
// The parts are fetched as needed and kept on this device until the index is made again, so a search asked again, or
// offline, is answered at once.
import * as store from './store.js';

const BASE = new URL('../1502/kciq/', import.meta.url);
const MAX_BLOCKS = 250;   // (rows in blocks of 512: up to 128,000 papers, every law paper KCI holds)
const LETTERS = /[^0-9A-Za-zㄱ-ㆎ가-힣㐀-䶿一-鿿豈-﫿]+/g;
export const words = (q) => String(q || '').normalize('NFKC').replace(LETTERS, ' ').toLowerCase().split(' ').filter(Boolean);
// a word's ending particle, as typed ('직업의 자유', '헌법재판소의 결정'), is not asked for: '업의' would leave out every title
// that says '직업선택의'; a two-letter word (정의, 국가) is left as it is
const PARTICLE = /(?:으로서|에서|에게|으로|부터|까지|로서|의|은|는|이|가|을|를|에|와|과|로|도|만)$/;
export const bare = (w) => { if (!/[가-힣]$/.test(w) || w.length < 3) return w; const b = w.replace(PARTICLE, ''); return b.length >= 2 ? b : w; };
const piecesOf = (w) => { const out = []; for (let i = 0; i + 1 < w.length; i++) { const p = w.slice(i, i + 2); if (!/\d/.test(p) && !out.includes(p)) out.push(p); } return out; };
const shardOf = (p, n) => { let h = 0; for (let i = 0; i < p.length; i++) h = (Math.imul(h, 31) + p.charCodeAt(i)) >>> 0; return h % n; };

let verP = null;
function version() {
  return (verP ||= (async () => {
    let v = null;
    try { const r = await fetch(new URL('fast/v.json', BASE), { cache: 'no-cache' }); if (r.ok) { v = await r.json(); if (v && v.n) store.put('kv', 'kq:v', v).catch(() => {}); } }
    catch (e) { /* offline: the last v.json kept on this device stands in, so the index (its parts also kept) still answers */ }
    if (!v || !v.n) v = await store.get('kv', 'kq:v').catch(() => null);
    if (!v || !v.n) { verP = null; return null; }
    v.stopSet = new Set(v.stop || []);
    forget(v.v);
    return v;
  })());
}
let forgot = false;   // the parts of an index made before this one are let go (once a session)
async function forget(cur) {
  if (forgot) return; forgot = true;
  try { for (const k of await store.keys('kv')) if (typeof k === 'string' && k.startsWith('kq:') && k !== 'kq:v' && !k.startsWith('kq:' + cur + ':')) store.del('kv', k).catch(() => {}); } catch (e) { /* kept */ }
}
const kept = new Map();   // the parts read in this session
async function part(v, name, read) {
  const key = 'kq:' + v.v + ':' + name;
  if (kept.has(key)) return kept.get(key);
  const p = (async () => {
    const have = await store.get('kv', key).catch(() => null);
    if (have != null) return have;
    // Decoded shards are transient. Their source bundle may already be on this device.
    if (v.group && name.endsWith('.bin')) {
      const i = name === 'f.bin' ? -1 : Number(name.slice(2,-4));
      const bundle = i < 0 ? 'fields' : 'p'+Math.floor(i/v.group);
      const data = await part(v,bundle,r=>r.json());
      return Uint8Array.from(atob(i < 0 ? data : data[i]),ch=>ch.charCodeAt(0)).buffer;
    }
    if (!navigator.onLine) throw Object.assign(new Error('offline'), { code: 'offline' });
    const url = new URL(v.group ? 'fast/'+name.replace(/^m\/(\d+)\.tsv$/,'m$1')+'.json' : name, BASE);
    url.searchParams.set('v',v.v);
    const r = await fetch(url);
    if (!r.ok) throw Object.assign(new Error('kciq'), { code: 'unavailable' });
    const packet = v.group ? await r.json() : null;
    if (v.group && (packet?.v !== v.v || packet.data == null)) throw Object.assign(new Error('index changed'),{code:'unavailable',changed:true});
    const d = v.group ? packet.data : await read(r);
    store.put('kv', key, d).catch(() => {});
    return d;
  })();
  kept.set(key, p);
  p.catch(() => kept.delete(key));
  return p;
}
// f.bin: for every paper, journalIdx, ym (year*13+month, month 0 when unknown), cites, flags (bit0 원문 공개)
const fieldTables = new WeakMap();
function fields(v) {
  if (fieldTables.has(v)) return fieldTables.get(v);
  const pending = part(v, 'f.bin', (r) => r.arrayBuffer()).then((buf) => {
    const dv = new DataView(buf), n = v.n, j = new Uint16Array(n), ym = new Uint16Array(n), c = new Uint16Array(n), fl = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const o = i * 7; j[i] = dv.getUint16(o, true); ym[i] = dv.getUint16(o + 2, true); c[i] = dv.getUint16(o + 4, true); fl[i] = dv.getUint8(o + 6); }
    return { j, ym, c, fl };
  });
  fieldTables.set(v,pending);
  pending.catch(()=>fieldTables.delete(v));
  return pending;
}
// one shard: its pieces and where each one's two lists are (title, abstract)
const dirs = new WeakMap();
function dirOf(buf) {
  if (dirs.has(buf)) return dirs.get(buf);
  const dv = new DataView(buf), n = dv.getUint16(0, true), dir = new Map();
  let off = 2 + n * 20;
  for (let i = 0; i < n; i++) {
    const o = 2 + i * 20, lists = [];
    for (let f = 0; f < 2; f++) { const len = dv.getUint32(o + 4 + f * 8, true); lists.push({ off, len, cnt: dv.getUint32(o + 8 + f * 8, true) }); off += len; }
    dir.set(String.fromCharCode(dv.getUint16(o, true), dv.getUint16(o + 2, true)), lists);
  }
  dirs.set(buf, dir);
  return dir;
}
function idsOf(buf, e) {
  const u8 = new Uint8Array(buf, e.off, e.len), out = new Uint32Array(e.cnt);
  let i = 0, k = 0, last = 0;
  while (i < u8.length && k < e.cnt) {
    let v = 0, s = 0, b;
    do { b = u8[i++]; v += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80);
    last += v; out[k++] = last;
  }
  return out;
}
// a piece's papers, ascending, each with where it holds the piece (0 title, 1 abstract)
function heldBy(buf, lists) {
  const parts = lists.map((e) => idsOf(buf, e));
  const n = parts[0].length + parts[1].length, ids = new Uint32Array(n), lvl = new Uint8Array(n);
  const at = [0, 0];
  for (let k = 0; k < n; k++) {
    let best = -1;
    for (let f = 0; f < 2; f++) if (at[f] < parts[f].length && (best < 0 || parts[f][at[f]] < parts[best][at[best]])) best = f;
    ids[k] = parts[best][at[best]++]; lvl[k] = best;
  }
  return { ids, lvl };
}
function intersect(lists) {
  lists.sort((a, b) => a.ids.length - b.ids.length);
  let ids = lists[0].ids, lvl = lists[0].lvl;
  for (let j = 1; j < lists.length && ids.length; j++) {
    const other = lists[j], keepI = [], keepL = [];
    let lo = 0;
    for (let k = 0; k < ids.length; k++) {
      const x = ids[k];
      let hi = other.ids.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (other.ids[mid] < x) lo = mid + 1; else hi = mid; }
      if (lo < other.ids.length && other.ids[lo] === x) { keepI.push(x); keepL.push(Math.max(lvl[k], other.lvl[lo])); }
    }
    ids = Uint32Array.from(keepI); lvl = Uint8Array.from(keepL);
  }
  return { ids, lvl };
}
// A row number belongs to one index generation. Retry the whole operation
// once after a version conflict, never combine postings from two editions.
async function withIndex(read) {
  for (let pass = 0; ; pass++) {
    const pending = version();
    const v = await pending;
    try { return await read(v); }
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
  return {key:q, remote:year && title ? title[1] : remote.join(' '), match};
}

const filterResults = new WeakMap();
async function filtered(v, filter) {
  if (!filterResults.has(v)) filterResults.set(v,new Map());
  const cache=filterResults.get(v);
  if (cache.has(filter.key)) return cache.get(filter.key);
  const ids=[],lvl=[];
  const count=Math.ceil(v.n/v.block);
  if (!Number.isInteger(count) || count<1 || count>MAX_BLOCKS) throw Object.assign(new Error('index size'),{code:'unavailable'});
  for (let start=0;start<count;start+=5) {
    const batch=await Promise.all(Array.from({length:Math.min(5,count-start)},(_,i)=>blockLines(v,start+i)));
    for (const [i,lines] of batch.entries()) {
      const offset=(start+i)*v.block;
      for(let k=0;k<v.block && offset+k<v.n;k++) {
        const row=lines[k]?.split('\t');
        if(!row || row.length<13) throw Object.assign(new Error('incomplete index'),{code:'unavailable'});
        const level=filter.match({t:row[12],y:row[3].slice(0,4),a:row[11].split('·'),journal:v.journals[Number(row[2])]?.[0],ab:row[13],kw:row[14]});
        if(level>=0){ids.push(offset+k);lvl.push(level);}
      }
    }
  }
  const result={ids,lvl,common:false,left:[]};
  if(cache.size>=24)cache.delete(cache.keys().next().value);
  cache.set(filter.key,result);
  return result;
}

const provisions = new WeakMap();
async function provisionRows(v) {
  const entries = [], count = Math.ceil(v.n / v.block);
  // Same public row blocks as a DOI search. Bound concurrent transfers.
  if (!Number.isInteger(count) || count < 1 || count > MAX_BLOCKS) throw Object.assign(new Error('index size'),{code:'unavailable'});
  for (let start=0; start<count; start+=5) {
    const batch = await Promise.all(Array.from({length:Math.min(5,count-start)},(_,i)=>blockLines(v,start+i)));
    for (const [i,lines] of batch.entries()) {
      const offset = (start+i)*v.block;
      for (let k=0; k<v.block && offset+k<v.n; k++) {
        const row = lines[k]?.split('\t');
        if (!row || row.length < 13) throw Object.assign(new Error('incomplete index'),{code:'unavailable'});
        const title = row[12].normalize('NFKC'), abstract = [row[13],row[14]].filter(Boolean).join(' ').normalize('NFKC');
        if (/\d\s*조/.test(title) || /\d\s*조/.test(abstract)) entries.push([offset+k,title,abstract]);
      }
    }
  }
  return entries;
}
async function provisionHits(v, check) {
  if (!provisions.has(v)) {
    const pending = provisionRows(v);
    provisions.set(v,pending);
    pending.catch(()=>provisions.delete(v));
  }
  const ids = [], lvl = [];
  for (const [id,title,abstract] of await provisions.get(v)) {
    const level = check(title) ? 0 : check(abstract) ? 1 : -1;
    if (level >= 0) { ids.push(id); lvl.push(level); }
  }
  return {ids,lvl,common:false,left:[]};
}

// Exact lookups only fetch one directory and its matching row blocks.
export async function article(id) {
  if (!/^ART\d{6,12}$/.test(id)) return null;
  return withIndex(v=>articleAt(v,id));
}
async function articleAt(v,id) {
  if (!v?.refs) return null;
  const entries = await part(v,'articles',r=>r.json());
  const ix = entries[id];
  if (!Number.isInteger(ix) || ix < 0 || ix >= v.n) return null;
  const row = await rowOf(v,ix);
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
const asked = new Map();   // a question's papers (their numbers in the index), while the app is open
async function matches(v,q) {
  if (!v) throw Object.assign(new Error('kciq'), { code: 'unavailable' });
  const no = v.refs && docketInput(q);
  if (no) {
    const hits = (await part(v,'refs',r=>r.json()))[no] || [];
    return {v,ids:Uint32Array.from(hits,p=>p[0]),lvl:Uint8Array.from(hits,p=>p[1]),common:false,left:[]};
  }
  const tokens = words(q), key = v.v + ':' + tokens.join(' ');
  if (asked.has(key)) return { v, ...asked.get(key) };
  const ws = tokens.map((w) => ({ w, ps: piecesOf(bare(w)).filter((p) => !v.stopSet.has(p)) }));
  const used = ws.filter((x) => x.ps.length);
  if (!used.length) { const r = { ids: new Uint32Array(0), lvl: new Uint8Array(0), common: ws.length > 0, left: [] }; asked.set(key, r); return { v, ...r }; }
  // Repeated words in a pasted excerpt share the same postings. Decode each
  // piece once, even if it occurs in several different words.
  const pieces = [...new Set(used.flatMap((x) => x.ps))];
  const lists = await Promise.all(pieces.map(async (p) => {
    const buf = await part(v, `p/${shardOf(p, v.shards)}.bin`, (r) => r.arrayBuffer());
    const e = dirOf(buf).get(p);
    return e ? heldBy(buf, e) : { ids: new Uint32Array(0), lvl: new Uint8Array(0) };
  }));
  const both = intersect(lists);
  const r = { ids: both.ids, lvl: both.lvl, common: false, left: ws.filter((x) => !x.ps.length).map((x) => x.w) };
  asked.set(key, r);
  return { v, ...r };
}
const blocks = new Map();
async function blockLines(v,b) {
  const key = v.v + ':' + b;
  if (!blocks.has(key)) {
    const pending = part(v, `m/${b}.tsv`, r=>r.text()).then(t=>t.split('\n'));
    blocks.set(key,pending);
    pending.catch(()=>blocks.delete(key));
  }
  return blocks.get(key);
}
async function rowOf(v, id) {
  const b = Math.floor(id / v.block), lines = await blockLines(v,b);
  const row = (lines[id - b * v.block] || '').split('\t');
  if (!row[0] && !row[12]) return null;   // (a paper of KCI's yearly list has no id: kci_bulk.py)
  const [kid, o, j, ym, vol, iss, fp, lp, open, cites, doi, authors, title, ab, annual] = row;
  const jn = v.journals[Number(j)] || ['', '', 0];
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

// Build once per snapshot, only on a DOI query. A missing block cannot
// establish uniqueness, so fail closed and allow the next attempt to retry.
const doiTables = new WeakMap();
async function doiTable(v) {
  if (doiTables.has(v)) return doiTables.get(v);
  const pending = (async () => {
    const table = new Map(), count = Math.ceil(v.n / v.block);
    if (!Number.isInteger(count) || count < 1 || count > MAX_BLOCKS) throw new Error('DOI index unavailable');
    for (let start = 0; start < count; start += 6) {
      const batch = Array.from({length: Math.min(count - start, 6)}, (_,i) => start + i);
      await Promise.all(batch.map(async b => {
        const lines = await blockLines(v,b);
        for (let k=0; k<v.block && b*v.block+k<v.n; k++) {
          const row = lines[k]?.split('\t',11);
          if (!row || row.length < 11 || !/^(?:ART\d+)?$/.test(row[0])) throw new Error('Incomplete DOI index');
          if (!row[10]) continue;
          const key = row[10].trim().toLowerCase();
          table.set(key, table.has(key) ? -1 : b*v.block+k);
        }
      }));
    }
    return table;
  })();
  doiTables.set(v,pending);
  try { return await pending; } catch (e) { doiTables.delete(v); throw e; }
}
async function doiIndex(v,doi) {
  const table = await doiTable(v);
  let key = doi.toLowerCase();
  for (let i=0; i<=6; i++) {
    const id = table.get(key);
    if (id === -1) throw Object.assign(new Error('Duplicate DOI'),{code:'ambiguous'});
    if (id != null) return id;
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
  const id = await doiIndex(v,doi);
  return id == null ? null : rowOf(v,id);
}

const asc = (a, b) => a - b;
// a page of law papers that hold every word asked, narrowed and ordered as told:
//   q         the words (empty: every paper, for a journal's list or the newest)
//   journal   an index into v.journals (only that journal's papers)
//   y0, y1    the years to keep (inclusive)
//   sort      'rel' (title first, then abstract, each newest), 'new' (newest), 'cited' (most cited), 'issue' (a journal:
//             newest issue first) — 'rel' needs q; without q it falls back to 'new'
//   → { total, rows: [{…, at: 'title'|'abstract'}], common, left, journals: v.journals, n: v.n }
export async function search(q, options) {
  return withIndex(v=>searchAt(v,q,options));
}
// The word index has no bigram across the space in "환경법과 정책".
// Supplement a whole journal name only, keeping title and abstract matches.
const compactJournals = new WeakMap();
function exactJournalNames(v, q) {
  const compact = s => s.replace(/[\s·⋅ㆍ・]/gu, '').normalize('NFKC');
  const key = compact(String(q));
  if (!/^[가-힣]{3,}$/.test(key)) return;
  if (!compactJournals.has(v)) {
    const byName = new Map();
    v.journals.forEach(([name], index) => {
      const k = compact(name);
      if (!byName.has(k)) byName.set(k, new Set());
      byName.get(k).add(index);
    });
    compactJournals.set(v, byName);
  }
  return compactJournals.get(v).get(key);
}
async function searchAt(v, q, { journal = -1, y0 = 0, y1 = 9999, sort = 'rel', page = 1, size = 20, facets = false } = {}) {
  if (!v) throw Object.assign(new Error('kciq'), { code: 'unavailable' });
  const hasQ = words(q).length > 0;
  const doi = doiInput(q);
  const strict = !doi && paperFilter(q);
  const check = !doi && !strict && provision(q);
  const query = doi ? doiIndex(v,doi).then(i=>({ids:i==null?[]:[i],lvl:[0],left:[],common:false})) : check ? provisionHits(v,check) : strict ? filtered(v,strict) : hasQ ? matches(v,q) : null;
  const [f, match] = await Promise.all([fields(v),query]);
  let ids, lvl = null, left = [], common = false;
  if (hasQ) { const m = match; ids = Array.from(m.ids); lvl = new Map(); for (let k = 0; k < m.ids.length; k++) lvl.set(m.ids[k], m.lvl[k]); left = m.left; common = m.common; }
  else { ids = Array.from({ length: v.n }, (_, i) => i); }
  const venues = hasQ && !doi && !strict && !check && exactJournalNames(v, q);
  if (venues) {
    for (let i = 0; i < v.n; i++) if (venues.has(f.j[i])) {
      if (!lvl.has(i)) ids.push(i);
      lvl.set(i, 0);
    }
    common = false;
  }
  const lvlOf = (id) => (lvl ? lvl.get(id) : 0);
  const lo = y0 * 13, hi = y1 * 13 + 12;   // ym = year*13 + month (0 when the month is unknown), so Dec and an unknown month of the next year never collide
  ids = ids.filter((i) => !f.ym[i] || (f.ym[i] >= lo && f.ym[i] <= hi));   // the year first, so the journal tally covers the whole answer
  let jsel = -1;   // journal may be an index, or "name\u0001publisher" (as a journal's name is tapped)
  if (typeof journal === 'string' && journal) { const [nm, pb] = journal.split('\u0001'); jsel = v.journals.findIndex((j) => j[0] === nm && (j[1] || '') === (pb || '')); }
  else if (typeof journal === 'number') jsel = journal;
  if (typeof journal === 'string' && journal && jsel < 0) ids = [];
  let jFacet = [];
  if (facets) { const t = new Map(); for (const i of ids) t.set(f.j[i], (t.get(f.j[i]) || 0) + 1); jFacet = [...t.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]); }
  if (jsel >= 0) ids = ids.filter((i) => f.j[i] === jsel);
  const use = hasQ && sort === 'rel' ? 'rel' : sort === 'cited' ? 'cited' : 'new';
  if (use === 'rel') {
    const lv = new Map(ids.map((i) => [i, lvlOf(i)]));
    ids.sort((a, b) => lv.get(a) - lv.get(b) || a - b);   // a is already newest-first (the index's order)
  } else if (use === 'cited') {
    ids.sort((a, b) => f.c[b] - f.c[a] || a - b);
  } else {
    ids.sort(asc);   // the index is newest first, so ascending id = newest first
  }
  const from = (page - 1) * size, pageIds = ids.slice(from, from + size);
  const rows = (await Promise.all(pageIds.map(async (id) => { const r = await rowOf(v, id); return r && { ...r, at: ['title', 'abstract'][hasQ ? lvlOf(id) : 0] }; }))).filter(Boolean);
  return { total: ids.length, rows, common, left, journals: v.journals, jFacet, n: v.n, ymMax: v.ymMax };
}
// the journals, as [name, publisher, count], most papers first (for the 골라 보기 list)
export async function journals() { const v = await version(); return v ? v.journals : []; }
export async function ready() { return !!(await version()); }
// 8차: a journal's issues in the index, newest first, for the journal page's headers — journal as search takes it (an
// index, or "name\u0001publisher"). Each issue: its volume and number as KCI gives them, its month ('2026. 10.'; the year
// alone when the month is unknown), how many of its papers the index holds, its key (issueKey of a row, for grouping a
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
    if (!g) { g = { vol: x.v || '', no: x.i || '', date: x.y ? `${x.y}.${x.m ? ` ${x.m}.` : ''}` : '', n: 0, key: k, ym: Number(x.y || 0) * 13 + Number(x.m || 0) }; at.set(k, g); }
    g.n++;
  }
  const first=r.rows[0];
  const ji=v.journals.findIndex(j=>j[0]===first.journal && j[1]===first.publisher);
  for (const g of at.values()) {
    const [sere,vol,n]=v.checked?.[ji+'|'+g.key] || [];
    if (g.n===n && /^(?:SER|[A-Z])?\d{5,12}$/.test(sere) && /^VOL\d{6,12}$/.test(vol))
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
  return { issues: list.map(({ ym, ...g }) => g), from: list[list.length - 1].date, to: list[0].date, count: r.rows.length, gaps };
}
// 8차: the index's rows that pass a test (a case number in a title or the start of an abstract, which the two-letter
// pieces do not hold): every row read, a block at a time (blocks kept on this device), newest first. Up to `most`.
export async function rowsHolding(test, { most = 40 } = {}) {
  const v = await version();
  if (!v) return [];
  const out = [];
  const nb = Math.min(Math.ceil(v.n / v.block), 60);   // (a far larger index would want an index of its own)
  for (let b = 0; b < nb && out.length < most; b++) {
    for (let k = 0; k < v.block && out.length < most; k++) {
      const id = b * v.block + k;
      if (id >= v.n) break;
      const r = await rowOf(v, id).catch(() => null);
      if (r && test(r)) out.push(r);
    }
  }
  return out;
}
