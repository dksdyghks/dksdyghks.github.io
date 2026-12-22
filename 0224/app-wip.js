// 책장 (app.js's part): 연구 중 — the folders and papers the owner is writing on now
import * as store from './store.js';
import { naming, papers, kciq, LOCAL_KCI, S, liveFiles, fileById, folderById } from './app.js';
import { uiGet, uiSet } from './app-prefs.js';
import { matchingFile, savedKciId } from './app-paper-sheet.js';
import { favXk } from './app-favs.js';
import { infoOf, hasAuthor } from './app-paper-info.js';
import { recSoon } from './app-recs.js';
import { isDoc, stem, toast } from './app-ui.js';
/* A folder named '연구 중 …' is under way by its name; any other folder or paper by the owner's word (the menu's 연구 중), and
   what lies in a folder follows the nearest word above it. Kept with the marks' names (app-prefs.js, ui 'wip'), on every device:
   { on: { folder or file id: [when, 1 | 0 | null] }, off: { file id: [when, 1 | null] } } — off: its bookmark taken away by
   hand; null: the word taken back. Two devices' words join id by id, the newer of each (wipJoin).
   Papers under way are bookmarked by themselves (app-favs.js) and are what 추천 looks at first (app-recs.js). */
const NAMED = /^\s*연구\s*중(?:인)?(?![가-힣])[\s\-‐-―−:：·_]*/, WIP_MAX = 300;
const wipJoin = (a, b) => Object.fromEntries(['on', 'off'].map((part) => {
  const out = {}, x = a?.[part] || {}, y = b?.[part] || {};
  for (const id of [...new Set([...Object.keys(x), ...Object.keys(y)])].sort()) { const [p, q] = [x[id], y[id]]; out[id] = !p || (q && (q[0] > p[0] || (q[0] === p[0] && (q[1] ?? -1) > (p[1] ?? -1)))) ? q : p; }
  return [part, out];
}));
let words = { on: {}, off: {} }, wordsOf = null;
function wip() {   // the words as they stand: { on: { id: 1 | 0 }, off: { id: 1 } }
  const v = uiGet('wip', null);
  if (v !== wordsOf) { wordsOf = v; words = Object.fromEntries(['on', 'off'].map((part) => [part, Object.fromEntries(Object.entries(v?.[part] || {}).filter(([, w]) => w[1] !== null).map(([id, w]) => [id, w[1]]))])); }
  return words;
}
const byName = (d) => NAMED.test(String(d.name).normalize('NFC'));
function wipFolder(id) {
  const { on } = wip();
  for (let d = folderById(id), n = 0; d && n++ < 60; d = folderById(d.parent)) {
    if (d.id in on) return !!on[d.id];
    if (byName(d)) return true;
  }
  return false;
}
const wipFile = (f) => { const { on } = wip(); return f.id in on ? !!on[f.id] : wipFolder(f.folder); };
// the word shown on a card: only where it was given, not on all that follows from it
const wipTagged = (x, folder) => { const { on } = wip(); return x.id in on ? !!on[x.id] && (folder || !wipFolder(x.folder)) : !!folder && byName(x); };
const wipTag = (x, folder) => (wipTagged(x, folder) ? '<span class="mk-done mk-wip">연구 중</span>' : '');
// (what is gone from the shelf for good is let go here — only once the server has told of the shelf; the trash keeps its word)
function wipSave(part, said, quiet) {   // (said: { id: 1 | 0 | null }, new words for `on` or `off`)
  const v = wipJoin(uiGet('wip', null), null);
  for (const [id, w] of Object.entries(said)) v[part][id] = [Math.max(Date.now(), (v[part][id]?.[0] || 0) + 1), w];
  const here = S.indexSrc === 'server' && new Set([...S.index.files, ...S.index.folders].map((x) => x.id));
  const trim = (m) => Object.fromEntries(Object.entries(m).filter(([id]) => !here || here.has(id)).sort((a, b) => b[1][0] - a[1][0]).slice(0, WIP_MAX).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  uiSet('wip', { on: trim(v.on), off: trim(v.off) }, quiet);
  recSoon();
}
function wipToggle({ file, folder }) {
  const id = file || folder, was = wip().on[id], now = file ? !wipFile(fileById(file)) : !wipFolder(folder);
  const say = (v) => wipSave('on', { [id]: v ?? null });
  say(null);
  if ((file ? wipFile(fileById(file)) : wipFolder(folder)) !== now) say(now ? 1 : 0);
  toast(now ? '‘연구 중’으로 표시했습니다' : '‘연구 중’ 표시를 뺐습니다', 5000, { label: '되돌리기', fn: () => say(was) });
}
const wipOff = (ids, off) => wipSave('off', Object.fromEntries(ids.map((id) => [id, off ? 1 : null])), true);
// what the folders under way are named for ('연구 중 - 관습헌법': 관습헌법)
const wipTopics = () => S.index.folders.filter((d) => !d.trashed && wipFolder(d.id) && wipTagged(d, true)).map((d) => String(d.name).normalize('NFC').replace(NAMED, '').trim()).filter(Boolean);

/* the papers under way, as bookmarks: [{ k, f, x, at }], newest first — a file with a journal's line, a KCI record or a name of
   author and title, not a 한글 draft, a talk, a lecture or a scan with no name. x: its KCI record once found (WK, kept on this device under the file's name then), else what the shelf has of it. */
const WK = { map: {}, n: 0 };
const wipLoad = async () => { WK.map = (await store.get('kv', 'wipKci').catch(() => null)) || {}; WK.n++; };
const known = (f) => { const e = WK.map[f.id]; return e && e.n === f.name ? e : null; };
function named(f) {
  const n = stem(f.name), cut = hasAuthor(f.name) ? n.indexOf('_') : -1;
  return { t: n.slice(cut + 1), a: cut > 0 ? n.slice(0, cut).replace(/ 외$/, '').split('·').map((s) => s.trim()) : [], kci: savedKciId(f) || '' };
}
function ownX(f) {
  const i = infoOf(f) || {}, [, y = '', m = ''] = /^(\d{4})(?:-(\d\d))?/.exec(i.date || '') || [], no = (re) => (re.exec(i.issue || '') || [])[1] || '';
  return { ...named(f), kind: 'ARTICLE', journal: i.journal || '', publisher: i.society || '', y, m, v: no(/제?(\d+)\s*[권집]/), i: no(/제?(\d+)\s*호/) };
}
const written = () => liveFiles().filter((f) => !isDoc(f) && !f.pending && !naming.GENRE.test(stem(f.name).split('_')[0].trim()) && wipFile(f));
let kept = [], keptOf = [];
function wipPapers() {   // (the same list until the shelf, the words or the records change)
  const of = [S.index, uiGet('wip', null), WK.n];
  if (of.every((x, i) => x === keptOf[i])) return kept;
  const { off } = wip();
  keptOf = of;
  return (kept = written().filter((f) => !(f.id in off)).map((f) => ({ k: 'w:' + f.id, f, at: f.added || 0, x: known(f)?.x || ((infoOf(f) || {}).journal || savedKciId(f) || hasAuthor(f.name) ? ownX(f) : null) }))
    .filter((e) => e.x).sort((a, b) => b.at - a.at || (a.k < b.k ? 1 : -1)));
}
// the KCI record of a paper under way: by the number in its file's name, else the one record of its title and author (or year)
async function recordOf(f) {
  const x = ownX(f);
  if (x.kci) return kciq.article(x.kci);
  const ws = (x.t.match(/[가-힣]{2,}/g) || []).sort((a, b) => b.length - a.length).slice(0, 3);
  if (papers.norm(x.t).length < 6 || !ws.length) return null;
  const r = await kciq.search(ws.map((w) => w.slice(0, 5)).join(' '), { size: 40 }), one = new Map([[papers.norm(papers.mainTitle(x.t)), f]]);
  const same = r.rows.filter((row) => row.id && matchingFile(one, row) && (x.a.length ? !x.y || !row.y || Math.abs(x.y - row.y) < 2 : x.y && x.y === row.y));
  return same.length === 1 ? same[0] : null;
}
// (asked of the index on this device, one by one while idle; none found: again after a month or under another name)
async function wipFind(pause) {
  if (!LOCAL_KCI) return;
  let news = false;
  for (const f of written()) {
    const e = known(f);
    if (e && (e.x || Date.now() - e.at < 30 * 864e5)) continue;
    await pause();
    let row;
    try { row = await recordOf(f); } catch (err) { break; }   // (offline: the next time)
    WK.map[f.id] = { n: f.name, at: Date.now(), x: row ? favXk(row) : null };
    news = true;
  }
  if (!news) return;
  for (const id of Object.keys(WK.map)) if (!fileById(id)) delete WK.map[id];
  WK.n++;
  store.put('kv', 'wipKci', WK.map).catch(() => {});
}
export { wipJoin, wipFolder, wipFile, wipTag, wipToggle, wipOff, wipTopics, wipLoad, wipPapers, wipFind, named };
