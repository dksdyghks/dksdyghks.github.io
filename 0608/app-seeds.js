// 책장 (app.js's part): what the recommendations are made of — the bookmarks, and what is 연구 중 on the shelf
import * as store from './store.js';
import { cases, kciq, laws, liveFiles, naming, papers, LOCAL_KCI } from './app.js';
import { favKey, favList, favOf, favXk } from './app-favs.js';
import { lawSeeds } from './app-law-favs.js';
import { hasAuthor, infoOf } from './app-paper-info.js';
import { matchingFile, savedKciId } from './app-paper-sheet.js';
import { isDoc, stem } from './app-ui.js';
import { caseOf } from './judgment.js';
import { wipFile } from './app-wip.js';
/* A seed is a paper { x }, a decision { no } or an article { law, art, sub }, as recommend.js and recommend-law.js take them.
   The bookmarks and what is under way take turns, the newest first, so that neither fills the places alone; one that is both
   counts once. What is under way is only a seed: no bookmark, shown nowhere in 검색, sent nowhere. */
const OF_ONE = 12;   // (a folder's newest; its others after every other folder's)
const NONE_FOR = 30 * 864e5, ASK_MOST = 24;
const REC = { map: {}, ready: null };   // file → { n: its name then, at, x: its KCI record or null } (kv 'wipKci')
const recordsReady = () => (REC.ready ||= store.get('kv', 'wipKci').catch(() => null).then((m) => { REC.map = m || {}; }));
const recordOf = (f) => { const e = REC.map[f.id]; return e && e.n === f.name ? e : null; };

const splitName = (f) => { const n = stem(f.name), cut = hasAuthor(f.name) ? n.indexOf('_') : -1; return { by: cut > 0 ? n.slice(0, cut) : '', title: n.slice(cut + 1) }; };
// a judgment on the shelf → its number, '' for a paper (one on a judgment bears its author)
function judgmentNo(f) {
  const is = caseOf(f); if (is) return is.no;
  if (hasAuthor(f.name)) return '';
  const n = stem(f.name), hit = cases.scanCases(n)[0] || laws.scanCourtCases(n)[0];
  return hit ? String(hit.no).replace(/\s+/g, '') : '';
}
// a paper on the shelf as a bookmark would keep it: its KCI record once found, else what the shelf has of it; null when that is a bare file name
function paperX(f) {
  const known = recordOf(f)?.x; if (known) return known;
  const i = infoOf(f) || {}, kci = savedKciId(f) || '', { by, title } = splitName(f);
  if (!by && !kci && !i.journal) return null;
  const no = (re) => (re.exec(i.issue || '') || [])[1] || '', [, y = '', m = ''] = /^(\d{4})(?:-(\d\d))?/.exec(i.date || '') || [];
  return { t: title, a: by ? by.replace(/ 외$/, '').split('·').map((s) => s.trim()) : [], kind: 'ARTICLE', journal: i.journal || '', publisher: i.society || '', y, m, v: no(/제?(\d+)\s*[권집]/), i: no(/제?(\d+)\s*호/), kci, kw: [] };
}
const isTalk = (f) => naming.GENRE.test(stem(f.name).split('_')[0].trim());
// the files under way, newest first, no folder with more than OF_ONE before the others had their turn
function filesUnderWay() {
  const of = new Map(), first = [], rest = [];
  for (const f of liveFiles().filter((x) => !x.pending && wipFile(x)).sort((a, b) => (b.added || 0) - (a.added || 0) || (a.id < b.id ? 1 : -1))) {
    const n = (of.get(f.folder) || 0) + 1; of.set(f.folder, n);
    (n > OF_ONE ? rest : first).push(f);
  }
  return [...first, ...rest];
}
function underWay() {
  const given = new Set(), out = [];
  for (const f of filesUnderWay()) {
    const no = judgmentNo(f), x = no || isDoc(f) || isTalk(f) ? null : paperX(f), key = no ? `c:${no}` : x && favKey(x);
    if (!key || given.has(key) || (x && favOf(x))) continue;
    given.add(key); out.push(no ? { no } : { x });
  }
  return out;
}
function inTurns(a, b) {
  const out = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) out.push(...a.slice(i, i + 1), ...b.slice(i, i + 1));
  return out;
}
function seeds() {
  if (!LOCAL_KCI) return [];
  const kept = lawSeeds(), nos = new Set(kept.map((s) => s.no).filter(Boolean));
  return inTurns(underWay().filter((s) => !nos.has(s.no)), kept);
}
// what a list was made of: the same seeds, the same list
const seedsKey = (list) => JSON.stringify(list.map(({ x, no, law, art, sub }) => (x ? x.kci || papers.norm(x.t) : no || `${law}|${art}|${sub || 0}`)));
const shelfNos = () => new Set(liveFiles().map(judgmentNo).filter(Boolean));

/* The KCI record of a paper under way, for its keywords and abstract: by the number in its file's name, else the one record of
   its title and author. Asked of the index on this device while it is idle; one not found is asked again after a month. */
async function findRecord(f, x) {
  if (x.kci) return kciq.article(x.kci);
  const ws = (x.t.match(/[가-힣]{2,}/g) || []).sort((a, b) => b.length - a.length).slice(0, 3);
  if (papers.norm(x.t).length < 6 || !ws.length) return null;
  const r = await kciq.search(ws.map((w) => w.slice(0, 5)).join(' '), { size: 40 }), one = new Map([[papers.norm(papers.mainTitle(x.t)), f]]);
  const same = r.rows.filter((row) => row.id && matchingFile(one, row) && (x.a.length ? !x.y || !row.y || Math.abs(x.y - row.y) < 2 : x.y && x.y === row.y));
  return same.length === 1 ? same[0] : null;
}
async function seedsReady(pause) {
  await recordsReady();
  let news = false;
  for (const f of filesUnderWay().slice(0, ASK_MOST)) {
    const e = recordOf(f), x = isDoc(f) || isTalk(f) || judgmentNo(f) ? null : paperX(f);
    if (!x || (e && (e.x || Date.now() - e.at < NONE_FOR))) continue;
    await pause();
    try { const row = await findRecord(f, x); REC.map[f.id] = { n: f.name, at: Date.now(), x: row ? favXk(row) : null }; news = true; } catch (err) { break; }   // (offline: the next time)
  }
  if (!news) return;
  const here = new Set(liveFiles().map((f) => f.id));
  REC.map = Object.fromEntries(Object.entries(REC.map).filter(([id]) => here.has(id)));
  store.put('kv', 'wipKci', REC.map).catch(() => {});
}
// whether there is anything to recommend from (papers: only a paper is)
const anySeed = (kind = '') => LOCAL_KCI && (kind === 'papers' ? favList().length > 0 || underWay().some((s) => s.x) : favList(() => true).length > 0 || underWay().length > 0);
export { seeds, seedsKey, seedsReady, recordsReady, anySeed, shelfNos };
