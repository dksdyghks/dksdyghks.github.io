// 책장 — 법원 판결을 낱말로 찾기. The index precq/ (made from the public mirror of 법제처's judgments by
// _tools/prec_search.py, once a month) holds, for every two letters next to each other in a judgment's 사건명, 판시사항 and
// 판결요지 once the spaces and punctuation are taken out, the judgments that have them (in three lists: in the name, else in
// the 판시사항, else only in the 판결요지). A search asks first for the words as one phrase (every piece of them written
// together: '소의 이익' as 소의·의이·이익), then for every word anywhere (each word's own pieces), less the phrase's: so the
// judgments that say what was asked come first, then those that have every word somewhere (and when these are few, those
// holding the most of the words, as like it: a question written as a sentence). Within each, those whose name
// holds it, then those whose 판시사항 does, then the rest; each in the index's own order (대법원 first, then 고등법원, then
// the rest; within each the leading judgments — 전원합의체, and those cited most — then newest first). Its parts are fetched
// as they are needed and kept on this device (until the index is made again), so a search asked again, or offline, is
// answered at once. (An index made before fmt 2 took its pieces within each word and left the commonest out: it is still
// read, the old way, until it is made again.) The judgments that came after it was made stand among its own, each at its
// place (current): those the mirror has taken in since (late.json, every night: _tools/prec_late.py) and those only the
// court's own news has yet (fresh.js). On an article those of the last months lead the list (newFirst).
import * as store from './store.js';
import { oldArticlesOf, oldLaw, successor, wasArticles, wholeOf, stoodUntil, oldLabel, artLabel, courtCase, courtRef, courtDate, lawIn, lawAliases, lawText } from './laws.js';
import * as terms from './terms.js';

const BASE = new URL('../1502/precq/', import.meta.url);
const LETTERS = /[^0-9A-Za-zㄱ-ㆎ가-힣㐀-䶿一-鿿\uF900-\uFAFF]+/g;
const OPENS = /^(?:(?:19|20)\d{2}|42\d{2}|\d{2})[가-힣]{1,4}\d{1,7}/;   // the number that opens a judgment (of joined numbers the first, as shelf/prec/ keys it)
export const words = (q) => String(q || '').normalize('NFKC').replace(LETTERS, ' ').toLowerCase().split(' ').filter(Boolean);
export const piecesOf = (w) => { const out = []; for (let i = 0; i + 1 < w.length; i++) { const p = w.slice(i, i + 2); if (!/\d/.test(p) && !out.includes(p)) out.push(p); } return out; };
const shardOf = (p, n) => { let h = 0; for (let i = 0; i < p.length; i++) h = (Math.imul(h, 31) + p.charCodeAt(i)) >>> 0; return h % n; };
const NONE = { ids: new Uint32Array(0), lvl: new Uint8Array(0) };

// An index beside the app (this one; hjq.js's), at `base`, kept here under `id`: its v.json — looked at each session, the last one
// standing in offline, and completed by `more` — and its parts, each kept on this device until the index is made again
const NET_WAIT = 1500, PART_WAIT = 20e3;   // (as long as the network is given where a copy kept here can answer; as a part is waited for)
const VER_FOR = 6 * 3600e3;   // (an app left open for days: looked at again)
export function openIndex(base, id, more) {
  let verP = null, verAt = 0, forgot = false;
  // (the parts of an index made before this one are let go, once a session)
  async function forget(cur) {
    if (forgot) return; forgot = true;
    try { for (const k of await store.keys('kv')) if (typeof k === 'string' && k.startsWith(id + ':') && k !== id + ':v' && !k.startsWith(id + ':' + cur + ':')) store.del('kv', k).catch(() => {}); } catch (e) { /* kept */ }
  }
  // a small file as it is now; the network not answering in time, the copy kept here (what it answers later: the next question's)
  async function fresh(name, key, ok) {
    let late = false;
    const had = await store.get('kv', key).catch(() => null), was = JSON.stringify(had);
    const net = fetch(new URL(name, base), { cache: 'no-cache', signal: AbortSignal.timeout(PART_WAIT) }).then(async (r) => {
      const d = r.ok && await r.json();
      if (!d || !ok(d)) return null;
      store.put('kv', key, d).catch(() => {});
      if (late && JSON.stringify(d) !== was) verP = null;
      return d;
    }).catch(() => null);
    if (had == null) return net;
    return (await Promise.race([net, new Promise((go) => setTimeout(() => { late = true; go(null); }, NET_WAIT))])) || had;
  }
  function version() {
    if (Date.now() - verAt > VER_FOR) { verP = null; verAt = Date.now(); }
    return (verP ||= (async () => {
      const v = await fresh('v.json', id + ':v', (d) => d.n);
      if (!v) { verP = null; return null; }
      await more(v);
      forget(v.v);
      return v;
    })());
  }
  // a file added to between two makings of the index, read with it (ok: it is this index's)
  const beside = (v, name, ok) => fresh(name + '.json', `${id}:${v.v}:${name}`, ok);
  const kept = new Map();   // the parts read in this session
  async function part(v, name, read) {
    const key = `${id}:${v.v}:${name}`;
    if (kept.has(key)) return kept.get(key);
    const p = (async () => {
      const have = await store.get('kv', key).catch(() => null);
      if (have != null) return have;
      if (!navigator.onLine) throw Object.assign(new Error('offline'), { code: 'offline' });
      // (asked under the index's version, so a part of the index before, still in the browser's cache, is never taken for it)
      const get = () => fetch(new URL(`${name}?v=${encodeURIComponent(v.v)}`, base), { signal: AbortSignal.timeout(PART_WAIT) });
      const r = await get().then((a) => (a.status >= 500 ? get() : a));   // (the site's host stumbles now and then: asked once more)
      if (!r.ok) throw Object.assign(new Error('index'), { code: 'unavailable' });
      const d = await read(r);
      store.put('kv', key, d).catch(() => {});
      return d;
    })();
    kept.set(key, p);
    p.catch(() => kept.delete(key));
    return p;
  }
  // where a piece's lists are: [the shard, its three lists], or null
  async function listsOf(v, p) {
    const buf = await part(v, `p/${shardOf(p, v.shards)}.bin`, (r) => r.arrayBuffer()), e = dirOf(buf).get(p);
    return e ? [buf, e] : null;
  }
  const drop = (v, name) => { const key = `${id}:${v.v}:${name}`; kept.delete(key); store.del('kv', key).catch(() => {}); };
  return { version, beside, part, drop, listsOf, anew: () => { verP = null; } };
}
const { version, beside, part, listsOf, anew: again } = openIndex(BASE, 'pq', async (v) => {
  v.stopSet = new Set(v.stop || []);
  // (changed.json, _tools/prec_later.py: the judgments a later 전원합의체 changed or gave up, by number)
  [v.late, v.now] = await Promise.all([beside(v, 'late', (d) => d.base === v.v), beside(v, 'changed', () => true).then((d) => d || {})]);
});
// What later judgments say of an earlier one (_tools/prec_later.py; like late.json, added to every night)
const roTo = (no) => no + (/[036]$/.test(no) ? '으로' : '로');   // (영 · 삼 · 육)
const sayNow = (rows) => (rows || []).map(([no, , how, partly]) => `${roTo(no)} ${partly ? '일부 ' : ''}${how}`).join(', ');
const changesOf = (v, court, no) => (court === '대법원' && v && v.now && v.now[no]) || [];
export const nowOf = async (court, no) => sayNow(changesOf(await version(), court, no));   // '2016도10912로 일부 변경', '' for none
// l/<k>.json: { now: [{ no, date, say, partly }] what changed it, by: [{ no, court, date, enbanc, now }] the judgments that cite it, those
// of the whole court first, then the newest; up: [{ no, date, end }] its appeal, rep: its page in the reporter }
const LATER_SHARDS = 512;
export async function laterOf(court, no) {
  const key = `${court}|${no}`, url = new URL(`l/${shardOf(key, LATER_SHARDS)}.json`, BASE);
  const [v, r] = await Promise.all([version(), fetch(url, { cache: 'no-cache' }).catch(() => fetch(url, { cache: 'force-cache' })).catch(() => null)]);
  const x = (r && r.ok && (await r.json())[key]) || {};
  const by = (x.by || []).map((s) => { const [n, d, c = '', eb] = s.split('|'), at = c || '대법원'; return { no: n, court: at, date: dayOf(d || ''), enbanc: eb === '1', now: sayNow(changesOf(v, at, n)) }; });
  return {
    now: changesOf(v, court, no).map((row) => ({ no: row[0], date: dayOf(row[1]), say: sayNow([row]), partly: !!row[3] })),
    by: [...by.filter((b) => b.enbanc), ...by.filter((b) => !b.enbanc)],
    up: (x.up || []).map(([n, d, end]) => ({ no: n, date: dayOf(d), end })), rep: typeof x.rep === 'string' ? x.rep : '',
    day: dayOf(x.day || ''), first: x.first || '',   // (of a judgment the collection has not: the day those that cite it name it with, and the one it is joined to)
  };
}
// the index with what came after it: docs, each before the line `at` of the index — so its number here is that and how many of
// them stand before it, and a line's own goes up by as many (withDocs, rowOf). One object while neither has changed
export const NEW_DAYS = 91;
const NO_NEWS = [];
let news = async () => NO_NEWS, ours = news, cur = null;
export const takeNews = (f) => { news = f; };
// the judgments the owner had and no open source gives (judg-store.js), as docs: own, its id there; held, as below; body, all its text
export const takeOwn = (f) => { ours = f; };
export const anew = () => { again(); ours.anew?.(); };
async function current() {
  const [v, come, own] = await Promise.all([version(), news(), ours()]);
  if (!v || (cur && cur.of === v && cur.come === come && cur.own === own)) return v && cur;
  const { docs: rows = [], have = [], top = 0 } = v.late || {}, late = new Set(rows.map(([, no, court]) => court + no)), sup = (x) => x.court === '대법원';
  const known = new Set([...have, ...own.filter(sup).map((x) => x.no)]);   // (the court's news of these is not shown beside them)
  const [high, rest] = (!own.every(sup) && await endsOf(v)) || [v.n, v.n];
  const place = (x) => (!sup(x) ? (/고등법원|특허법원/.test(x.court) ? high : rest) : x.eb ? 0 : top);
  const docs = [...own.filter((x) => !late.has(x.court + x.no)).map((x) => ({ ...x, at: place(x) })), ...rows.map(([at, no, court, day, name, cat, nos, eb, points, summary, refs]) => ({ at, no, court, day, name, cat, nos, eb, points, summary, refs })),
    ...come.filter((x) => !known.has(x.no)).map((x) => ({ ...x, at: x.eb ? 0 : top, summary: '' }))];
  const lower = (x) => (x.court === '대법원' ? 0 : 1);
  docs.sort((a, b) => a.at - b.at || lower(a) - lower(b) || b.eb - a.eb || b.day - a.day);
  for (const x of docs) x.held ||= [x.name, x.points, x.summary].map((t) => words(t).join(''));
  const since = new Date(Date.now() - NEW_DAYS * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
  const lately = new Map(docs.map((x, j) => [x.at + j, x.day]).filter(([, day]) => day >= since));
  const mine = new Map(docs.flatMap((x, j) => (x.own ? [[x.at + j, x]] : [])));
  return (cur = { ...v, n: v.n + docs.length, docs, lately, mine, of: v, come, own, said: new Map() });
}
// where the index's 고등법원 begin, and the courts below them (groupOf): found by halving, once an index; waited for a moment only
const ENDS_WAIT = 700;
async function endsOf(v) {
  const key = `pq:${v.v}:ends`, had = await store.get('kv', key).catch(() => null);
  if (had) return had;
  const found = Promise.all([1, 3].map((g) => firstOf(0, v.n, async (i) => groupOf(v, await rowOf({ ...v, docs: [] }, i)) > g)));
  found.then((ends) => { cur = null; return store.put('kv', key, ends); }).catch(() => {});
  return Promise.race([found.catch(() => null), new Promise((ok) => setTimeout(ok, ENDS_WAIT))]);
}
// a list of the index's lines with the docs it holds too (lvlOf: where, -1 not)
function withDocs(v, x, lvlOf) {
  if (!v.docs.length) return x;
  const n = x.ids.length + v.docs.length, ids = new Uint32Array(n), lvl = new Uint8Array(n);
  let j = 0, k = 0;
  const upTo = (id) => { for (; j < v.docs.length && v.docs[j].at <= id; j++) { const l = lvlOf(v.docs[j]); if (l >= 0) { ids[k] = v.docs[j].at + j; lvl[k++] = l; } } };
  for (let i = 0; i < x.ids.length; i++) { upTo(x.ids[i]); ids[k] = x.ids[i] + j; lvl[k++] = x.lvl[i]; }
  upTo(Infinity);
  return { ids: ids.subarray(0, k), lvl: lvl.subarray(0, k) };
}
// (an article's: below its leading judgments, a hundred of them, no one would see what is new)
const newFirst = (v, ids) => [...ids.filter((id) => v.lately.has(id)).sort((a, b) => v.lately.get(b) - v.lately.get(a)), ...ids.filter((id) => !v.lately.has(id))];
const dayOf = (d) => (/^\d{8}$/.test(d) && /[1-9]/.test(d) ? `${d.slice(0, 4)}. ${Number(d.slice(4, 6))}. ${Number(d.slice(6))}.` : '');
const docRow = (x) => ({ no: x.no, court: x.court, date: dayOf(x.day), name: x.name, cat: x.cat, nos: x.nos || x.no, enbanc: !!x.eb, cited: 0, ...(x.own ? { own: x.own } : {}), ...(x.news ? { text: x.points, about: x.about } : {}) });
// one shard: its pieces and where each one's three lists are (사건명, 판시사항, 판결요지)
const dirs = new WeakMap();
function dirOf(buf) {
  if (dirs.has(buf)) return dirs.get(buf);
  const dv = new DataView(buf), n = dv.getUint16(0, true), dir = new Map();
  let off = 2 + n * 28;
  for (let i = 0; i < n; i++) {
    const o = 2 + i * 28, lists = [];
    for (let f = 0; f < 3; f++) { const len = dv.getUint32(o + 4 + f * 8, true); lists.push({ off, len, cnt: dv.getUint32(o + 8 + f * 8, true) }); off += len; }
    dir.set(String.fromCharCode(dv.getUint16(o, true), dv.getUint16(o + 2, true)), lists);
  }
  dirs.set(buf, dir);
  return dir;
}
// a piece's judgments, ascending, each with where it holds the piece (0 사건명, 1 판시사항, 2 판결요지: the list it is in)
export function heldBy(buf, lists) {
  const parts = lists.map((e) => idsOf(buf, e));
  const n = parts.reduce((s, x) => s + x.length, 0), ids = new Uint32Array(n), lvl = new Uint8Array(n);
  const at = parts.map(() => 0);
  for (let k = 0; k < n; k++) {
    let best = -1;
    for (let f = 0; f < parts.length; f++) if (at[f] < parts[f].length && (best < 0 || parts[f][at[f]] < parts[best][at[best]])) best = f;
    ids[k] = parts[best][at[best]++]; lvl[k] = best;
  }
  return { ids, lvl };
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
async function heldOf(v, p) {
  const e = await listsOf(v, p);
  return withDocs(v, e ? heldBy(...e) : NONE, (x) => x.held.findIndex((t) => t.includes(p)));
}
// the judgments every piece is held by, each with the furthest place any piece is held in (its tier)
export function intersect(lists) {
  lists.sort((a, b) => a.ids.length - b.ids.length);
  let ids = lists[0].ids, lvl = lists[0].lvl;
  for (let j = 1; j < lists.length && ids.length; j++) {
    const other = lists[j], keepI = [], keepL = [];
    let lo = 0;
    for (let k = 0; k < ids.length; k++) {   // (the shorter list walks; the longer is searched from where the last one was found)
      const x = ids[k];
      let hi = other.ids.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (other.ids[mid] < x) lo = mid + 1; else hi = mid; }
      if (lo < other.ids.length && other.ids[lo] === x) { keepI.push(x); keepL.push(Math.max(lvl[k], other.lvl[lo])); }
    }
    ids = Uint32Array.from(keepI); lvl = Uint8Array.from(keepL);
  }
  return { ids, lvl };
}
// those of a (ascending) that b (ascending) has not
function minus(a, b) {
  if (!b.ids.length) return a;
  const ids = new Uint32Array(a.ids.length), lvl = new Uint8Array(ids.length);
  let j = 0, n = 0;
  for (let k = 0; k < a.ids.length; k++) {
    const x = a.ids[k];
    while (j < b.ids.length && b.ids[j] < x) j++;
    if (j < b.ids.length && b.ids[j] === x) continue;
    ids[n] = x; lvl[n++] = a.lvl[k];
  }
  return { ids: ids.subarray(0, n), lvl: lvl.subarray(0, n) };
}
// the name first, then the 판시사항, then the rest; each in the index's order (the ids are ascending): put into out from at
// (often: those whose 판결요지 alone holds it, and which stand with the ones whose 판시사항 does)
function tiers(x, often, out, at) {
  const tier = (k) => Math.min(x.lvl[k], often.has(x.ids[k]) ? 1 : 2);
  for (let t = 0; t < 3; t++) for (let k = 0; k < x.ids.length; k++) if (tier(k) === t) { out.ids[at] = x.ids[k]; out.lvl[at++] = x.lvl[k]; }
  return at;
}
const OFTEN_OF = 100, OFTEN_READ = 40;
async function ordered(v, term, ...groups) {
  const n = groups.reduce((s, g) => s + g.ids.length, 0), out = { ids: new Uint32Array(n), lvl: new Uint8Array(n) };
  // (of few judgments on a term said several ways — their 판시사항 may say it another way — those cited often: 2007도3061 for
  // 위법수집증거. They come first among an index's lines: OFTEN_READ of them read)
  const some = term && n <= OFTEN_OF ? groups.flatMap((g) => (g.lvl.includes(1) ? [...g.ids.filter((id, k) => g.lvl[k] === 2)].slice(0, OFTEN_READ) : [])) : [];
  const rows = await Promise.all(some.map((id) => rowOf(v, id).catch(() => null))), often = new Set(some.filter((id, i) => rows[i] && rows[i].cited >= v.lead));
  groups.reduce((at, g) => tiers(g, often, out, at), 0);
  return out;
}
// the words as one phrase first, then every word anywhere. A word of one letter (or of digits) has no piece of its own: it
// counts within the phrase, and is left aside (left) in the rest. The words' own pieces are asked first: when no judgment
// holds them all, none holds the phrase either, and its pieces across the words are not fetched. A long question's pieces
// are asked PIECES at a time (one shard each), the next ones only while some judgment still holds all asked so far: a
// passage pasted from a judgment is still found as it is, and one no judgment holds stops at the first PIECES. When fewer
// than NEAR_BELOW hold every word (of two different words or more that some judgment holds: of one word alone, the judgments
// holding some of its pieces are not like it — '사후적고찰' is not '적고'), those that hold the most of them follow (near)
const PIECES = 48, ACROSS = 4, NEAR_BELOW = 20;
// a word of the question said another way (terms.js: '처분성' is '항고소송의 대상', '행정소송의 대상' …): a judgment holding
// that other way holds the word. Those found only so (alike) follow the ones holding every word as typed — never before
// them — best first (ranked), and carry which way they said it (syn). Ideas of several words ('정당 보조금',
// '재량권 일탈 남용') are read as one (terms.concepts). At most VAR_MAX other ways an idea.
const VAR_MAX = 6;
const union = (a, b) => {   // ascending ids of either; of one in both, the nearer place
  if (!b.ids.length) return a;
  const ids = new Uint32Array(a.ids.length + b.ids.length), lvl = new Uint8Array(ids.length);
  let i = 0, j = 0, n = 0;
  while (i < a.ids.length || j < b.ids.length) {
    const x = i < a.ids.length ? a.ids[i] : Infinity, y = j < b.ids.length ? b.ids[j] : Infinity;
    if (x === y) { ids[n] = x; lvl[n++] = Math.min(a.lvl[i++], b.lvl[j++]); }
    else if (x < y) { ids[n] = x; lvl[n++] = a.lvl[i++]; }
    else { ids[n] = y; lvl[n++] = b.lvl[j++]; }
  }
  return { ids: ids.subarray(0, n), lvl: lvl.subarray(0, n) };
};
const asc = (x) => { const o = Array.from(x.ids, (id, k) => [id, x.lvl[k]]).sort((a, b) => a[0] - b[0]); return { ids: Uint32Array.from(o, (e) => e[0]), lvl: Uint8Array.from(o, (e) => e[1]) }; };
const has = (x, id) => { let lo = 0, hi = x.ids.length; while (lo < hi) { const m = (lo + hi) >> 1; if (x.ids[m] < id) lo = m + 1; else hi = m; } return lo < x.ids.length && x.ids[lo] === id ? lo : -1; };
// ours by the words themselves, their texts being here (lvl 3: only the judgment's own text says it): those that say what was asked
// as it is, those that say each word somewhere, and of every word those that say it
function inText(v, ws, left) {
  const one = [], each = [], says = ws.map(() => []), list = (l) => ({ ids: Uint32Array.from(l, (e) => e[0]), lvl: Uint8Array.from(l, (e) => e[1]) });
  for (const [id, x] of v.mine) {
    const at = (t) => { const k = x.held.findIndex((h) => h.includes(t)); return k < 0 && x.body.includes(t) ? 3 : k; };
    const whole = at(ws.join(''));
    if (whole >= 0) { one.push([id, whole]); continue; }
    const all = ws.map(at), asked = all.filter((_, i) => !left.includes(ws[i]));
    all.forEach((k, i) => { if (k >= 0) says[i].push([id, k]); });
    if (asked.length && !asked.includes(-1)) each.push([id, Math.max(...asked)]);
  }
  return { one: list(one), each: list(each), says: says.map(list) };
}
// the index out of reach (no line, and these words not asked before): ours alone, being here — or why, when none of them says it
async function oursAlone(v, ws, why) {
  const { one, each } = inText(v, ws, ws.filter((w) => !piecesOf(w).length)), n = one.ids.length + each.ids.length;
  if (!n) throw why;
  return { ...await ordered(v, false, one, each), exact: n, phrase: one.ids.length, miss: 'part' };
}
async function byPhrase(v, ws) {
  const own = ws.map(piecesOf), left = ws.filter((w, i) => !own[i].length);
  const phrase = piecesOf(ws.join(''));
  if (!phrase.length) return { ...NONE, common: false, left, phrase: 0, exact: 0 };
  const held = new Map();
  const ask = (ps) => Promise.all(ps.filter((p) => !held.has(p)).map(async (p) => { held.set(p, await heldOf(v, p)); }));
  const want = [...new Set(own.flat())];
  // the ideas of the question and, of each, its other ways of saying it with their pieces (asked with the words' own)
  const ideas = terms.concepts(ws).map((c) => ({ ...c, own: [...new Set(c.words.flatMap(piecesOf))],
    vars: c.variants.slice(0, VAR_MAX).map((t) => ({ text: t, ps: piecesOf(words(t).join('')) })).filter((x) => x.ps.length) }));
  const varPs = [...new Set(ideas.flatMap((c) => c.vars.flatMap((x) => x.ps)))].filter((p) => !want.includes(p));
  const said = ideas.some((c) => c.vars.length) ? ask(varPs) : null;
  if (said) said.catch(() => {});
  // (a short question's few pieces across the words are asked with its own ones, so it waits for one round, not two)
  const across = phrase.filter((p) => !want.includes(p)), early = across.length <= ACROSS ? ask(across) : null;
  if (early) early.catch(() => {});
  let one = NONE, rest = NONE, all = null;
  for (let k = 0; k < want.length && (!all || all.ids.length); k += PIECES) {
    const ps = want.slice(k, k + PIECES);
    await ask(ps);
    all = intersect([...(all ? [all] : []), ...ps.map((p) => held.get(p))]);
  }
  if (!all || all.ids.length) { await early; await ask(phrase); one = intersect(phrase.map((p) => held.get(p))); }   // (each word's pieces are among the phrase's)
  const mine = { ids: [...v.mine.keys()] }, { one: whole, each: some, says } = inText(v, ws, left);
  one = union(minus(one, mine), whole);
  if (all && ws.length > 1) rest = minus(union(minus(all, mine), some), one);
  // (among the like ones a word that ours say in their text counts as its pieces do)
  own.forEach((ps, i) => { for (const p of ps) if (held.has(p)) held.set(p, union(held.get(p), says[i])); });
  const exact = await ordered(v, ideas.every((c) => c.vars.length), one, rest), n = exact.ids.length;
  // found by another way of saying an idea: every idea held as typed or another way, less those found as typed
  let alike = NONE;
  const synOf = new Map();   // id → the other ways it says the ideas ('항고소송의 대상')
  if (said) {
    await said.catch(() => {});
    await ask(ideas.flatMap((c) => c.own));
    const each = ideas.map((c) => {
      const typed = c.own.length ? intersect(c.own.map((p) => held.get(p))) : null;
      const others = c.vars.map((x) => ({ text: x.text, h: x.ps.every((p) => held.has(p)) ? intersect(x.ps.map((p) => held.get(p))) : NONE }));
      const via = others.reduce((u, x) => (x.h.ids.length ? union(u, x.h) : u), NONE);
      return { c, typed, others, any: typed ? union(typed, via) : null };
    }).filter((e) => e.any);
    if (each.some((e) => e.others.some((x) => x.h.ids.length))) {
      const both = intersect(each.map((e) => e.any));
      alike = minus(both, asc(exact));
      for (const id of alike.ids) {
        const ways = [];
        for (const e of each) if (!(e.typed && has(e.typed, id) >= 0)) { const w = e.others.find((x) => has(x.h, id) >= 0); if (w) ways.push(w.text); }
        synOf.set(id, ways);
      }
    }
  }
  // after those holding every word as typed: the alike ones, then the like ones (near) — each by how much of the question
  // it holds and where (an idea said another way counting as held), then weighed by the court (ranked). The like ones only
  // when fewer than NEAR_BELOW hold every word as typed
  const known = new Set(ws.filter((w, i) => own[i].some((p) => held.has(p) && held.get(p).ids.length)));
  const nearToo = n < NEAR_BELOW && known.size > 1;
  const sc = alike.ids.length || nearToo ? scores(v, held, ideas) : null;
  const m = n + alike.ids.length;
  const base = { common: false, left, phrase: one.ids.length, exact: m, alike: alike.ids.length, synOf };
  if (!sc) return { ...exact, ...base };
  // (a question that names a law: only judgments on it are like it — not 조세범처벌법's for 중대재해처벌법)
  const law = nearToo && await lawIn(ws.join(' ')), on = law && await onLaw(v, law);
  const near = nearToo ? nearest(v, sc, union(asc(exact), alike), on) : NONE;
  const areas = [...new Set(ideas.flatMap((c) => terms.areasOf(c.text)))];
  const [a, b] = await Promise.all([ranked(v, byScore(alike, sc), areas), ranked(v, near, areas)]);
  const after = { ids: new Uint32Array(a.ids.length + b.ids.length), lvl: new Uint8Array(a.ids.length + b.ids.length) };
  after.ids.set(a.ids); after.ids.set(b.ids, a.ids.length); after.lvl.set(a.lvl); after.lvl.set(b.lvl, a.ids.length);
  const ids = new Uint32Array(n + after.ids.length), lvl = new Uint8Array(ids.length);
  ids.set(exact.ids); ids.set(after.ids, n); lvl.set(exact.lvl); lvl.set(after.lvl, n);
  return { ids, lvl, ...base, nearOf: new Set(near.ids) };
}
// the judgments on a law: those that name an article of it in their 참조조문 (a shard an article: of a long law ARTS of them, those
// that say a word of the rest of the question first), and those that name it — in their 사건명 when every article was asked: the
// letter pairs of a short name lie apart in many a longer text ('행정기본법' in a tax judgment of 1985)
const ARTS = 48;
async function onLaw(v, { name, rest }) {
  const text = await Promise.race([lawText(name).catch(() => null), new Promise((r) => setTimeout(r, READ_WAIT))]), ws = words(rest);
  const says = (a) => ws.some((w) => words(`${a.title} ${a.text}`).join('').includes(w)), arts = ((text && text.arts) || []).filter((a) => a.art > 0);
  const cited = [...arts.filter(says), ...arts.filter((a) => !says(a))].slice(0, ARTS).map((a) => citedIds(v, name, a.art, a.sub).catch(() => []));
  const far = arts.length && arts.length <= ARTS ? 0 : 2, names = [...new Set([name, ...lawAliases(name)].map((t) => words(t).join('')))].map(async (t) => {
    const h = intersect(await Promise.all(piecesOf(t).map((p) => heldOf(v, p))));
    return h.ids.filter((id, k) => h.lvl[k] <= far);
  });
  return new Set((await Promise.all([...names, ...cited])).flatMap((ids) => [...ids]));
}
// the judgments like the question (near): those holding the most of the words' pieces, each piece counting by how rare it
// is (idf) and where it is held (the name above the 판시사항 above the 판결요지 above the text of ours, WEIGHT) — so the judgments holding most of
// the words asked, and the rarer ones, come first; of equal ones the index's order. Pieces held next to each other count as
// far as they make up the word: k of its n, √(k/n) of their weight ('쟁의' of '권한쟁의'). A judgment that says an idea another
// way (ideas: terms.concepts) counts as holding all of it, where it says it. Only those holding at least NEAR_SHARE of what
// the words weigh (the rarity of all their pieces) are taken, at most NEAR_MAX; not those already found (not)
const WEIGHT = [2.0, 1.25, 1.0, 0.8], NEAR_SHARE = 0.25, NEAR_MAX = 200;
function scores(v, held, ideas) {
  const N = v.n, nums = () => new Float32Array(N), score = nums(), mass = nums(), at = new Uint8Array(N).fill(3);
  const got = nums(), had = nums(), sum = nums(), run = new Uint16Array(N), next = new Uint16Array(N);   // (of one idea; of a word's run)
  let whole = 0;
  for (const c of ideas) {
    let W = 0;
    for (const w of c.words) {
      const ps = piecesOf(w), close = (x) => { got[x] += sum[x] * Math.sqrt(run[x] / ps.length); sum[x] = run[x] = 0; };
      next.fill(0);
      ps.forEach((p, i) => {
        const h = held.get(p), df = h ? h.ids.length : 0;
        if (!df) return;   // (a piece no judgment has weighs nothing: a mistyped word does not keep the rest out)
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        W += idf;
        for (let k = 0; k < df; k++) {
          const x = h.ids[k], l = h.lvl[k];
          if (next[x] !== i) close(x);
          sum[x] += idf * WEIGHT[l]; run[x]++; next[x] = i + 1; had[x] += idf;
          if (l < at[x]) at[x] = l;
        }
      });
      for (let x = 0; x < N; x++) if (run[x]) close(x);
    }
    for (const o of c.vars) if (o.ps.every((p) => held.has(p))) {
      const h = intersect(o.ps.map((p) => held.get(p)));
      for (let k = 0; k < h.ids.length; k++) { const x = h.ids[k], l = h.lvl[k]; got[x] = Math.max(got[x], W * WEIGHT[l]); had[x] = W; if (W && l < at[x]) at[x] = l; }
    }
    for (let x = 0; x < N; x++) if (had[x]) { score[x] += got[x]; mass[x] += had[x]; got[x] = had[x] = 0; }
    whole += W;
  }
  return { score, mass, at, whole };
}
function nearest(v, sc, not, on) {
  const { score, mass, at, whole } = sc, N = v.n;
  if (!whole) return NONE;
  const found = new Uint8Array(N);
  for (const x of not.ids) found[x] = 1;
  const min = whole * NEAR_SHARE - 1e-6, take = [];
  for (let x = 0; x < N; x++) if (mass[x] >= min && !found[x] && (!on || on.has(x))) take.push(x);
  take.sort((a, b) => score[b] - score[a] || a - b);
  const top = take.slice(0, NEAR_MAX);
  return { ids: Uint32Array.from(top), lvl: Uint8Array.from(top, (x) => at[x]), score: Float32Array.from(top, (x) => score[x]), share: Float32Array.from(top, (x) => mass[x] / whole) };
}
// some found judgments (x: ids, lvl) by their score, best first (the alike ones: those saying a word another way)
function byScore(x, sc) {
  const o = Array.from(x.ids, (id, k) => ({ id, l: x.lvl[k], s: sc.score[id] })).sort((a, b) => b.s - a.s || a.id - b.id);
  return { ids: Uint32Array.from(o, (e) => e.id), lvl: Uint8Array.from(o, (e) => e.l), score: Float32Array.from(o, (e) => e.s) };
}
// the like ones weighed by the court too: the first RANK_TOP of them read (their lines: court, 전원합의체, how often cited),
// each score times 1.3 for 대법원, 1.4 for 전원합의체 and 1 + log10(1 + cited) — the leading judgment of a question above a
// lower court's that merely shares its words; a near one lifted only as far as it holds the question (its share, squared:
// a 전원합의체's on another matter shares a few pieces with any). The rest stay in their order after them.
const RANK_TOP = 40, AREA_BOOST = 1.3;
async function ranked(v, near, areas = []) {
  if (!near.ids.length || !near.score) return near;
  const k = Math.min(RANK_TOP, near.ids.length);
  const rows = await Promise.all(Array.from({ length: k }, (_, i) => rowOf(v, near.ids[i]).catch(() => null)));
  // (and, when the question holds a term of one field of law — '협의의 소익' is the 항고소송's — a judgment of that field 1.3)
  const boost = (r) => (r ? (r.court === '대법원' ? 1.3 : 1) * (r.enbanc ? 1.4 : 1) * (1 + Math.log10(1 + (r.cited || 0))) * (areas.includes(r.cat) ? AREA_BOOST : 1) : 1);
  const order = Array.from({ length: k }, (_, i) => ({ i, s: near.score[i] * (1 + (boost(rows[i]) - 1) * (near.share ? near.share[i] ** 2 : 1)) })).sort((a, b) => b.s - a.s || near.ids[a.i] - near.ids[b.i]);
  const ids = near.ids.slice(), lvl = near.lvl.slice();
  order.forEach((o, j) => { ids[j] = near.ids[o.i]; lvl[j] = near.lvl[o.i]; });
  return { ids, lvl };
}
// an index made before fmt 2: each word's pieces within it, the commonest (v.stop) not in the index and so left aside
async function byWords(v, ws) {
  const each = ws.map((w) => ({ w, all: piecesOf(w), ps: piecesOf(w).filter((p) => !v.stopSet.has(p)) }));
  const used = [...new Set(each.flatMap((x) => x.ps))];
  const left = each.filter((x) => !x.ps.length).map((x) => x.w);
  if (!used.length) return { ...NONE, common: each.some((x) => x.all.length), left: [], phrase: 0 };   // (common: what was asked is in nearly every judgment)
  const both = intersect(await Promise.all(used.map((p) => heldOf(v, p))));
  return { ...await ordered(v, false, both), common: false, left, phrase: 0 };
}
const asked = new Map();   // a question's judgments (their numbers in the index), while the app is open
async function matches(q, page) {
  const ws = words(q), key = ws.join(' '), had = asked.get(key);
  if (had && page > 1) return had;   // (the pages after are of the list shown, whatever has come since)
  const v = await current();
  if (!v) throw Object.assign(new Error('precq'), { code: 'unavailable' });
  if (had && had.v === v) return had;
  const r = { v, ...await ((v.fmt || 1) >= 2 ? byPhrase(v, ws) : byWords(v, ws)).catch((e) => oursAlone(v, ws, e)) };
  if (!r.miss) asked.set(key, r);
  return r;
}
function sift(m, on) {
  const at = [...m.ids.keys()].filter((k) => on.has(m.ids[k])), upTo = (n) => at.filter((k) => k < n).length;
  const exact = m.exact ?? m.ids.length;
  return { ...m, ids: m.ids.filter((id) => on.has(id)), lvl: at.map((k) => m.lvl[k]), exact: upTo(exact), alike: upTo(exact) - upTo(exact - (m.alike || 0)), phrase: upTo(m.phrase || 0) };
}
// those of a list that only asks for — { court: '대법원' | '하급심', years: 5 (this one the first), newest: true } — without a line a
// judgment being read: by number the index goes group by group (대법원's leading ones, its others, 고등법원's …), each newest first, so
// where a group or a year begins is found by halving, and the newest of all are the groups' own firsts (as untilOf goes)
const groupOf = (v, r) => (r.court === '대법원' ? 0 : /고등법원|특허법원/.test(r.court) ? 2 : 4) + (r.enbanc || r.cited >= (v.lead || Infinity) ? 0 : 1);
const firstOf = async (lo, hi, past) => { while (lo < hi) { const m = (lo + hi) >> 1; if (await past(m)) hi = m; else lo = m + 1; } return lo; };
async function narrowed(v, asked, { court = '', years = 0, newest = false }) {
  const ids = [...asked].filter((id) => !v.mine.has(id)).sort((a, b) => a - b), n = ids.length, row = (i) => rowOf(v, ids[i]), day = (r) => Number(courtDate(r.date).replace(/\D/g, ''));
  const first = (lo, hi, past) => firstOf(lo, hi, async (i) => past(await row(i)));
  const from = years ? (new Date().getFullYear() - years + 1) * 1e4 : 0;
  const ends = await Promise.all([0, 1, 2, 3, 4, 5].map((g) => first(0, n, (r) => groupOf(v, r) > g)));
  const runs = (await Promise.all(ends.map(async (hi, g) => {
    const lo = ends[g - 1] || 0;
    return court && (court === '대법원') !== g < 2 ? [lo, lo] : [lo, from ? await first(lo, hi, (r) => day(r) < from) : hi];
  }))).filter(([a, b]) => b > a);
  // (ours stand at no day's place among them: each looked at, a run of their own)
  const of = (id) => v.mine.get(id), own = asked.filter((id) => of(id) && of(id).day >= from && (!court || (court === '대법원') === (of(id).court === '대법원')));
  if (own.length) { ids.push(...own.sort((a, b) => of(b).day - of(a).day)); runs.push([n, ids.length]); }
  const total = runs.reduce((n, [a, b]) => n + b - a, 0), out = [];
  if (!newest) { const on = new Set(runs.flatMap(([a, b]) => ids.slice(a, b))); out.push(...asked.filter((id) => on.has(id))); }
  const heads = out.length ? [] : await Promise.all(runs.map(async ([a]) => day(await row(a))));
  return { total, async upTo(n) {
    while (out.length < Math.min(n, total)) {
      const k = heads.indexOf(Math.max(...heads)), run = runs[k];
      out.push(ids[run[0]++]);
      heads[k] = run[0] < run[1] ? day(await row(run[0])) : -1;
    }
    return out.slice(0, n);
  } };
}
// (kept with the list it is of: its pages are of one order)
function fewOf(of, only, ids, part = 0) {
  const key = part + JSON.stringify(only), kept = (of.few ||= new Map());
  if (!kept.has(key)) { const p = narrowed(of.v, ids, only); kept.set(key, p); p.catch(() => kept.delete(key)); }
  return kept.get(key);
}
async function block(v, b) {
  return part(v, `m/${b}.tsv`, (r) => r.text());
}
const lines = new Map();
async function rowOf(v, id) {
  let j = 0;
  while (j < v.docs.length && v.docs[j].at + j < id) j++;
  if (j < v.docs.length && v.docs[j].at + j === id) return docRow(v.docs[j]);
  id -= j;
  const b = Math.floor(id / v.block), key = v.v + ':' + b;
  if (!lines.has(key)) {
    const p = block(v, b).then((t) => t.split('\n'));
    lines.set(key, p); p.catch(() => lines.delete(key));   // (not had: asked for again the next time)
  }
  const [raw, c, d, name, k, written, eb, cited] = ((await lines.get(key))[id - b * v.block] || '').split('\t');
  if (!raw) return null;
  const no = (OPENS.exec(raw) || [raw])[0];
  return {
    no, court: v.courts[Number(c)] || '', date: dayOf(d), name: name || '', cat: v.cats[Number(k)] || '',
    nos: written || no, enbanc: eb === '1', cited: Number(cited) || 0,
    now: sayNow(changesOf(v, v.courts[Number(c)], no)),   // (what changed it since)
  };
}
// a page of the judgments found: { total, exact, rows: [{ no, court, date, name, cat, at, nos, enbanc, cited, near }], common,
// left, phrase }   (text: of one only the court's news has yet, what it says was at issue: the judgment itself is nowhere to be read)
// (no: the number that opens it — of joined numbers the first; nos: the numbers as the judgment writes them (2025다220617,
// 220618); at: where the words are — 'name', 'points' (판시사항), 'summary' (판결요지) or, of ours, 'text'; own: its id there; enbanc: 전원합의체; cited: how many
// judgments in the mirror name it in their 참조판례; phrase: how many of the first hold the words as one phrase — the rest
// have every word somewhere; exact: how many of all (total) hold every word — the rest (near: true on each) are the judgments
// like it (비슷한 판결), those holding the most of the words first, there only when fewer than NEAR_BELOW hold them all;
// alike: how many of the exact are found only by another way of saying a word (they follow those holding every word as
// typed; each carries syn: the ways it says them, ['항고소송의 대상']); miss: 'part' where the index was not reached (ours alone);
// word: the one word asked, on each found by it — its two-letter pieces, that is, which may lie apart in the judgment
// ('공소청' in '공소제기 … 소청심사'): only its text can tell (app-law-screens.js courtSnips);
// left: the words too short to be asked on their own, so only the phrase holds them; common:
// (an index made before fmt 2) every piece asked was too common to be in it)
// (among: only of these — an article's, as citingAll parted them; only: as narrowed takes it, the like ones then left out)
export async function search(q, page = 1, size = 20, among = null, only = null) {
  const m = among ? sift(await matches(q, page), new Set(among.map((x) => x.id))) : await matches(q, page);
  const all = m.exact ?? m.ids.length, few = only && await fewOf(m, only, [...m.ids.slice(0, all)]), exact = few ? few.total : all;
  const from = (page - 1) * size, ids = few ? (await few.upTo(from + size)).slice(from) : m.ids.slice(from, from + size), ws = words(q), one = ws.length === 1 && ws[0].length > 2 ? ws[0] : '';
  const rows = (await Promise.all([...ids].map(async (id, k) => {
    const r = await rowOf(m.v, id), syn = m.synOf && m.synOf.get(id);
    const at = ['name', 'points', 'summary', 'text'][m.lvl[few ? m.ids.indexOf(id) : from + k]], near = !few && (m.nearOf ? m.nearOf.has(id) : from + k >= exact);
    return r && { ...r, at, ...(near ? { near: true } : {}), ...(syn && syn.length ? { syn } : one && !near && !r.own ? { word: one } : {}) };
  }))).filter(Boolean);
  return { total: few ? exact : m.ids.length, exact, rows, common: m.common, left: m.left || [], phrase: m.phrase || 0, alike: m.alike || 0, miss: m.miss };
}
// the judgments that name an article in their 참조조문 (공직선거법 제250조: '공직선거법', 250, 0), in the index's order (대법원
// first, the leading judgments, then newest first): { total, rows }
export const citeKey = (law, art, sub) => `${String(law || '').replace(/[\s「」『』]/g, '').replace(/[ㆍᆞ]/g, '·')}|${Number(art)}${sub ? '의' + Number(sub) : ''}`;
async function citedIds(v, law, art, sub) {
  const key = citeKey(law, art, sub), d = await part(v, `a/${shardOf(key, v.arts)}.json`, (r) => r.json()), ids = (d && d[key]) || [];
  return [...withDocs(v, { ids, lvl: ids.map(() => 1) }, (x) => (x.refs.includes(key) ? 1 : -1)).ids];
}
// those come after the index was made that name an article (its citeKey): { rows: [{ no, day (yyyymmdd), points, … as a row }],
// whole: the nightly part was reached }
export async function newOn(key) {
  const v = await current();
  return { whole: !!(v && v.late), rows: v ? v.docs.filter((x) => x.refs.includes(key)).map((x) => ({ ...docRow(x), day: x.day, points: x.points, at: 'points' })) : [] };
}
export async function citing(law, art, sub, page = 1, size = 20) {
  const v = await current();
  if (!v || !v.arts) throw Object.assign(new Error('precq'), { code: 'unavailable' });
  const ids = await citedIds(v, law, art, sub);
  const from = (page - 1) * size;
  const rows = (await Promise.all(ids.slice(from, from + size).map((id) => rowOf(v, id)))).filter(Boolean).map((r) => ({ ...r, at: 'points' }));
  return { total: ids.length, rows };
}
// the judgments naming an article under any name the law had — today's, each old name it had only by a rename (the same
// numbers), and the old articles laws.successor's map says became it (정치자금에관한법률 제30조 for 정치자금법 제45조):
// laws.oldArticlesOf. Asked by an old name, today's article is found first (a rename: the same number; a 전부개정 or a
// repeal: the curated map), so '정치자금에관한법률 제30조' brings 정치자금법 제45조's judgments too. (The index already files
// most renamed names under today's.) One row a judgment, in the index's order (대법원 first, then the leading ones, then
// newest: an id's own order). A row only an old name gave carries oldName.
export async function todayOf(law, art, sub) {
  const o = oldLaw(law);
  if (!o || !o.now) return { name: law, art, sub };
  if (!o.whole && !o.gone) return { name: o.now, art, sub };
  const s = await successor(law, art, '', { sub }).catch(() => null), c = s && (s.candidates || []).find((x) => x.score >= 1);
  return c ? { name: c.law, art: c.art, sub: c.sub || 0 } : { name: law, art, sub };
}
// A law wholly revised under its own name (laws.wholeOf) gave the number to another article: a judgment from before that day, or
// whose 참조조문 names the old text, is on that one. Those come after the others, each with was ('2021. 1. 12. 전부개정 전 제22조')
// and its oldName ('지방자치법 제22조'): first the ones on what today's article was then (laws.wasArticles: 지방자치법 제28조 was
// 제22조), then the number's own. now: how many are on the article asked; old: '구 지방자치법 제22조' asked, only those from before
//   → { total, now, rows, names, miss }   (miss: as cases.byLawAll; or 'soon', some judgments of the years after the day not read:
//   the total stands, how many of them are on the article asked is not known)
// When a judgment is of: along a list of ids the index goes group by group (대법원's leading ones, its others, 고등법원 …), each
// newest first, so the 전부개정 a judgment is older than changes a few times only: the lines at the list's quarters are read,
// then at the quarters of each stretch whose ends differ — not a line a judgment
async function untilOf(v, ids, whole) {
  const rest = ids.filter((id) => !v.mine.has(id));
  if (rest.length < ids.length) {   // (ours stand at no day's place: each by its own)
    const until = await untilOf(v, rest, whole), of = new Map(rest.map((id, i) => [id, until[i]]));
    return ids.map((id) => of.get(id) ?? stoodUntil(whole, dayOf(v.mine.get(id).day)));
  }
  const out = new Array(ids.length).fill(''), seen = new Map();
  const at = (i) => { if (!seen.has(i)) seen.set(i, rowOf(v, ids[i]).then((r) => { const until = stoodUntil(whole, r.date); return { until, state: [r.court === '대법원' ? 0 : /고등법원|특허법원/.test(r.court) ? 1 : 2, r.enbanc || r.cited >= (v.lead || Infinity), until].join() }; })); return seen.get(i); };
  const walk = async (a, b) => {
    const [x, y] = await Promise.all([at(a), at(b)]);
    if (x.state === y.state) { out.fill(x.until, a, b + 1); return; }
    out[a] = x.until; out[b] = y.until;
    const step = Math.max(1, Math.ceil((b - a) / 4)), cuts = [];
    for (let i = a; i < b; i += step) cuts.push(i);
    cuts.push(b);
    if (cuts.length > 2) await Promise.all(cuts.slice(1).map((c, i) => walk(cuts[i], c)));
  };
  if (ids.length) await walk(0, ids.length - 1);
  return out;
}
// (a judgment of the first READ_YEARS after may still be on the old article: the 참조조문 of READ_MOST of them are read an ask, the
// oldest of each court's first, READ_WAIT at most; what is not read by then goes by its day, and unread says so)
const READ_YEARS = 10, READ_MOST = 20, READ_WAIT = 1500;   // (v.said: id → its day and 참조조문, once read; none where the record has no text of it)
async function partedAt(v, ids, whole, { name, art, sub }) {
  const y = parseInt(whole.by[0], 10) + READ_YEARS, until = await untilOf(v, ids, { days: ['soon', ...whole.days], by: [y + whole.by[0].slice(4), ...whole.by] });
  const { said } = v, soon = [], left = () => soon.filter(([, i]) => !said.has(ids[i]));
  for (let i = until.length - 1, k = 0; i >= 0; i--) { if (until[i] === 'soon') { soon.push([++k, i]); until[i] = ''; } else k = 0; }
  if (soon.length) await Promise.race([new Promise((r) => setTimeout(r, READ_WAIT)), Promise.allSettled(left().sort((a, b) => a[0] - b[0]).slice(0, READ_MOST).map(async ([, i]) => {
    const r = await rowOf(v, ids[i]), d = r.text === undefined && await courtCase(courtRef({ court: r.court.replace(/\s+/g, ''), no: r.no, date: courtDate(r.date) }));
    said.set(ids[i], [r.date, d ? d.laws : '']);
  }))]);
  for (const [, i] of soon) if (said.has(ids[i])) until[i] = stoodUntil(whole, ...said.get(ids[i]), name, art, sub);
  return { until, unread: left().length > 0 };
}
const allP = new Map();   // (an article's list, parted, while the app is open: its pages are of one order)
async function allCiting(v, law, art, sub, old) {
  const now = await todayOf(law, art, sub);
  const asks = [now, ...oldArticlesOf(now.name, now.art, now.sub || 0).map((o) => ({ name: o.name, art: o.art, sub: o.sub || 0 })), { name: law, art, sub }];
  const seen = new Set(), list = asks.filter((x) => { const k = citeKey(x.name, x.art, x.sub); if (seen.has(k)) return false; seen.add(k); return true; });
  const names = [...new Set(list.map((x) => x.name))], were = old ? [] : wasArticles(now.name, now.art, now.sub || 0);
  let part = false;   // (an old name's judgments, or an old article's, not reached)
  const some = (p) => citedIds(v, p.name, p.art, p.sub).catch(() => { part = true; return []; });
  const [whole, lists, olds] = await Promise.all([wholeOf(now.name, now.art).catch(() => undefined),
    Promise.all(list.map((x, i) => (i ? some(x) : citedIds(v, x.name, x.art, x.sub)))), Promise.all(were.map((p) => some({ name: now.name, ...p })))]);
  const from = new Map();   // id → the old name it came by (none for today's)
  lists.forEach((ids, i) => { for (const id of ids) if (!from.has(id)) from.set(id, i ? list[i] : null); });
  const ids = [...from.keys()].sort((a, b) => a - b), row = (id) => { const x = from.get(id); return { id, ...(x && x.name !== now.name ? { oldName: x.name } : {}) }; };
  if (!whole) return { v, list: newFirst(v, ids).map(row), now: ids.length, names, miss: part ? 'part' : whole === undefined && [...lists, ...olds].some((x) => x.length) ? 'whole' : '' };
  const own = ids.filter((id) => { const x = from.get(id); return !x || (x.art === now.art && x.sub === (now.sub || 0)); });
  const [{ until, unread }, ...others] = await Promise.all([partedAt(v, own, whole, now), ...were.map((p, k) => partedAt(v, olds[k], whole, { name: now.name, ...p }))]);
  const miss = part ? 'part' : others.some((x) => x.unread) ? 'whole' : unread ? 'soon' : '';
  const gone = new Map(own.map((id, i) => [id, until[i]])), fresh = newFirst(v, ids.filter((id) => !gone.get(id))), taken = new Set(fresh), out = old ? [] : fresh.map(row);
  const add = (u, a, some) => { for (const id of some) if (!taken.has(id)) { taken.add(id); out.push({ id, oldName: `${(from.get(id) || now).name} ${artLabel(a)}`, was: oldLabel(u, a) }); } };
  were.forEach((p, k) => add(p.upto, p, olds[k].filter((id, i) => others[k].until[i] === p.upto)));
  for (const u of whole.days) add(u, now, own.filter((id) => gone.get(id) === u));
  return { v, list: out, now: old ? out.length : fresh.length, names, miss };
}
// (parted: the list a page before came with — the pages after are of that one, though the article was asked again since)
export async function citingAll(law, art, sub, page = 1, size = 20, old = false, parted = null, only = null) {
  const v = await current();
  if (!v || !v.arts) throw Object.assign(new Error('precq'), { code: 'unavailable' });
  const key = [citeKey(law, art, sub), old].join('|');
  // (one with a part not reached is asked again from its first page; the pages after are of the one shown)
  const had = allP.get(key);
  if (!had || (page === 1 && (had.miss || had.v !== v))) { const p = Object.assign(allCiting(v, law, art, sub || 0, old), { v }); allP.set(key, p); p.then((r) => { p.miss = r.miss; }, () => allP.delete(key)); }
  const of = parted || await allP.get(key), { list, now, names, miss } = of, start = (page - 1) * size;
  if (only) {   // (those from before a 전부개정 after the others still)
    const [few, was] = await Promise.all([list.slice(0, now), list.slice(now)].map((l, i) => fewOf(of, only, l.map((x) => x.id), i))), at = new Map(list.map((x) => [x.id, x]));
    const ids = [...await few.upTo(start + size), ...await was.upTo(Math.max(0, start + size - few.total))].slice(start);
    return { total: few.total + was.total, now: few.total, rows: (await Promise.all(ids.map(async (id) => { const r = await rowOf(of.v, id); return r && { ...r, at: 'points', ...at.get(id) }; }))).filter(Boolean), names, miss, parted: of };
  }
  const rows = (await Promise.all(list.slice(start, start + size).map(async ({ id, ...more }) => { const r = await rowOf(of.v, id); return r && { ...r, at: 'points', ...more }; }))).filter(Boolean);
  return { total: list.length, now, rows, names, miss, parted: of };
}
export async function ready() { return !!(await version()); }
