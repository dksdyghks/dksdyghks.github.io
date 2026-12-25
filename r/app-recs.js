// 책장 (app.js's part): 추천 — papers of KCI, cases and articles alike to the owner's own — and 논문's 최신 and 피인용
import * as store from './store.js';
import { papers, research, hjq, kciq, $, LOCAL_KCI } from './app.js';
import { favKey, favXk, favOf, favBtn, favPress } from './app-favs.js';
import { isFav, keyOf } from './app-law-favs.js';
import { KH, kciHidden, kciHiddenReady, kciSetHidden, kciRow, kciNewSec } from './app-kci.js';
import { matchingFile, shelfTitles } from './app-paper-sheet.js';
import { ppChoose } from './app-papers-find.js';
import { uiWhen } from './app-prefs.js';
import { anySeed, recordsReady, seeds, seedsKey, seedsReady, shelfNos } from './app-seeds.js';
import { toast } from './app-ui.js';
import { fgWait } from './app-tables.js';
import { lead } from './lead.js';
import { recommend } from './recommend.js';
/* The seeds (app-seeds.js) → what is alike, worked out on this device from the indexes' own files while nothing else is asked,
   and kept here for what it was made of: the papers (recommend.js; kv 'paperRecs': { of, edition, seeds, rows, end }), the cases
   and the articles (recommend-law.js; kv 'lawRecs': { of, v, cases, law }). A list is drawn at once from what is kept; what is
   worked out meanwhile waits for the next visit, and 더 보기 goes on from the list in sight, with its own seeds. */
const RC = { ready: null, kept: null, law: null, busy: null, t: 0, bad: false, hear: new Set() };
const RC_PAGE = 10, RC_FIRST = 14, RC_MOST = 50;
const recReady = () => (RC.ready ||= Promise.all(['paperRecs', 'lawRecs'].map((k) => store.get('kv', k).catch(() => null))).then(([p, l]) => {
  RC.kept ||= p && Array.isArray(p.rows) ? p : null;
  RC.law ||= l && Array.isArray(l.cases) && Array.isArray(l.law) ? l : null;
  uiWhen('wip', recSoon);
}));
const tell = (end) => { for (const h of [...RC.hear]) h(end); };
const paperSeeds = (all) => all.filter((s) => s.x).map(({ x }, i) => ({ x: i < 80 ? x : { t: x.t, kci: x.kci } }));   // (past the eightieth no more than its name)
function recSkip() {   // what is not shown: set aside, bookmarked, on the shelf, or the owner's own
  const shelf = shelfTitles(), me = papers.norm(research.ME);
  return (x) => kciHidden(x.id) || !!favOf(favXk(x)) || !!matchingFile(shelf, x) || (!!me && (x.a || []).some((a) => papers.norm(a) === me));
}
function lawSkip() {
  const nos = shelfNos();
  return (r) => isFav(r) || kciHidden(keyOf(r)) || (!!r.no && nos.has(r.no));
}
// (a search being answered, a paper being opened: first)
const idle = async () => { await fgWait(); await new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 1500 }) : setTimeout(ok, 60))); };
const recKeep = (k) => { RC.kept = k; store.put('kv', 'paperRecs', k).catch(() => {}); tell(); };
const thisYear = () => new Date().getFullYear();
// the cases and articles, worked out anew when the seeds, the index or what the court decided since are not those of what is kept
async function lawWork(all) {
  const ix = await lead(); if (!ix) throw new Error('lead');
  const mine = seedsKey(paperSeeds(all)), near = RC.kept?.of === mine ? RC.kept.rows : [];
  const late = await hjq.since(ix.rows.reduce((d, r) => (r.hj && r.day > d ? r.day : d), '')).catch(() => []);
  const of = seedsKey(all) + (near.length ? '+' : ''), v = `${ix.v.v}|${late.map((r) => r.no)}`;
  if (RC.law?.of === of && RC.law.v === v) return;
  const { decisions, laws } = await import('./recommend-law.js'), o = { near, skip: lawSkip(), year: thisYear() };
  RC.law = { of, v, cases: await decisions(ix, all, { ...o, late }), law: await laws(ix, all, o) };
  store.put('kv', 'lawRecs', RC.law).catch(() => {}); tell();
}
const recSaving = (kind) => kind === 'papers' && !!navigator.connection?.saveData;   // (some MB of the KCI index: not on such a connection)
async function paperWork(all) {
  if (recSaving('papers')) return;
  const own = paperSeeds(all), of = seedsKey(own);
  if (!own.length) return;
  await kciq.reading(async (ix) => {
    const { edition } = ix;
    if (RC.kept?.of === of && RC.kept.edition === edition) return;
    recKeep({ of, edition, seeds: own, ...await recommend(ix, own, { skip: recSkip(), year: thisYear(), want: RC_FIRST, pause: idle }) });
  });
}
// One at a time; a failure keeps what there is. The cases and articles first, then again by the papers found.
async function recWork() {
  await Promise.all([recReady(), KH.local, recordsReady()]);
  await idle();
  if (!anySeed()) return;
  let bad = false;
  const go = (p) => p.catch(() => { bad = true; });
  if (!RC.law) await go(lawWork(seeds()));
  await seedsReady(idle);
  const all = seeds();
  await go(paperWork(all)); await go(lawWork(all));
  RC.bad = bad;
}
const recFresh = () => { const p = (RC.busy || Promise.resolve()).then(recWork).catch(() => {}).finally(() => { if (RC.busy === p) RC.busy = null; }); return (RC.busy = p); };
// after a bookmark or a word on the shelf: ready by the time the first screen is opened again
function recSoon() { if (LOCAL_KCI) { clearTimeout(RC.t); RC.t = setTimeout(recFresh, 1500); } }
// the list of a kind as it stands (papers, cases, law): what is kept, without what has been bookmarked or set aside since
const LIST = { papers: () => RC.kept?.rows, cases: () => RC.law?.cases, law: () => RC.law?.law };
function recRows(kind) {
  if (!anySeed(kind)) return [];
  const skip = kind === 'papers' ? recSkip() : lawSkip();
  return (LIST[kind]() || []).filter((x) => !skip(x));
}
// worked out for these very seeds, and nothing found
function recNone(kind) {
  const all = seeds(), own = seedsKey(all);
  return !!LIST[kind]() && !recRows(kind).length && (kind === 'papers' ? RC.kept.of === seedsKey(paperSeeds(all)) : RC.law.of === own || RC.law.of === own + '+');
}
const recHide = (kind, x, on) => kciSetHidden([kind === 'papers' ? x.id : keyOf(x)], on);
// resolves once the kind has a list, or nothing more is being worked out: whether it was all reached
const recCome = (kind) => new Promise((ok) => {
  const h = (end) => { if (!end && !recRows(kind).length) return; RC.hear.delete(h); ok(!RC.bad); };
  RC.hear.add(h); recFresh().then(() => h(true));
});
// the papers after those of the list k in sight (recOf), as many as n → { of: the list with them, rows: them }. (Another may be kept by
// now, made anew behind the screen: this one goes on by its own seeds, and is kept only if it still is the one)
const recOf = (kind) => (kind === 'papers' ? RC.kept : null);
async function recMore(k, n) {
  const want = Math.min(RC_MOST, k.rows.length + n);
  if (k.end || want <= k.rows.length) return { of: k, rows: [] };
  const l = await kciq.reading((ix) => recommend(ix, k.seeds, { skip: recSkip(), year: thisYear(), want, have: k.rows }));
  const of = { ...k, ...l };
  if (RC.kept === k) recKeep(of);
  return { of, rows: l.rows.slice(k.rows.length) };
}
const recEnd = (k) => !k || k.end || k.rows.length >= RC_MOST;
// (a paper of the index with its bookmark)
const recRow = (x, shelf, opts) => kciRow(x, shelf, { ...opts, fav: favBtn(favOf(favXk(x)) || favKey(favXk(x)), !!favOf(favXk(x)), x.t) });

// 피인용: the papers most cited in KCI, of every year or of the last few (chosen beside the heading, kept on this device)
const VIEW = 'shelf.paperView', CITED_YEARS = [['', '모든 기간'], ['3', '최근 3년'], ['10', '최근 10년']], CITED_KEY = 'shelf.citedYears', CITED_MOST = 200;
const keepView = (v) => { try { localStorage.setItem(VIEW, v); } catch (e) { /* this time only */ } };
const lastView = () => { try { return localStorage.getItem(VIEW) === 'cited' ? 'cited' : 'new'; } catch (e) { return 'new'; } };
const citedYears = (v) => { try { if (v != null) localStorage.setItem(CITED_KEY, v); v = localStorage.getItem(CITED_KEY); } catch (e) { /* this time only */ } return CITED_YEARS.some(([k]) => k === v) ? v : ''; };
async function citedMore(k, n) {
  const rows = k.rows.slice(), want = Math.min(CITED_MOST, rows.length + n);
  let { page, end, years } = k;
  while (rows.length < want && !end) {
    const r = await kciq.search('', { sort: 'cited', ...(years ? { y0: thisYear() - years + 1 } : {}), papers: true, size: 25, page: ++page });
    end = page * 25 >= r.total;
    rows.push(...r.rows.filter((x) => x.c && !kciHidden(x.id)));
  }
  return { rows, page, end, years };
}
const noList = () => toast('목록을 불러오지 못했습니다');
// the list of 피인용 in its section; show(years) draws it (throws when it is not reached: what was there stays)
function citedSec(sec, live) {
  let k = null, show = RC_PAGE;
  const alive = () => live() && sec.isConnected, need = async (c, n) => (c.rows.length < n + 1 && !c.end ? citedMore(c, n + 1 - c.rows.length) : c);
  const draw = () => {
    const shelf = shelfTitles(), rows = k.rows.filter((x) => !kciHidden(x.id));
    sec.innerHTML = `<div class="kci-filter pp-kci">${ppChoose('cited', '기간', CITED_YEARS, k.years, k.years)}</div><div class="list law-list kci-list">${rows.slice(0, show).map((x) => recRow(x, shelf, { x: true, jtap: true })).join('')}${rows.length > show || !k.end ? '<button type="button" class="more">더 보기</button>' : ''}</div>`;
  };
  const open = async (years) => { const c = await need({ rows: [], page: 0, end: false, years }, RC_PAGE); if (alive()) { k = c; show = RC_PAGE; draw(); } };
  sec.onchange = async (e) => {
    const s = e.target.closest('[data-nk="cited"]'); if (!s) return;
    const was = k.years;
    try { await open(s.value); citedYears(s.value); if (alive()) $('[data-nk="cited"]', sec)?.focus({ preventScroll: true }); } catch { s.value = was; noList(); }
  };
  sec.onclick = async (e) => {
    const b = e.target.closest('button'), id = b?.dataset.kciX;
    if (b?.matches('.more')) {
      b.disabled = true;
      const n = show;
      try { k = await need(k, show + RC_PAGE); show += RC_PAGE; } catch { b.disabled = false; noList(); return; }
      if (!alive()) return;
      draw(); sec.querySelectorAll('.lrow')[n]?.focus({ preventScroll: true });
    } else if (id) {
      kciSetHidden([id], true); draw();
      toast('숨겼습니다', 5000, { label: '되돌리기', fn: () => { kciSetHidden([id], false); if (alive()) draw(); } });
    } else if (b?.dataset.fav) favPress(b, favXk(k.rows.find((r) => r.id === b.closest('.kci-item').querySelector('[data-kci]').dataset.kci)));
  };
  return { shown: () => !!k, open };
}
/* 최신 | 피인용 of 논문's first screen: own holds .kci-new and .pp-cited; names(v) marks the one shown. The list there stays in
   sight until the other is drawn. → pick(view) */
async function newestInto(own, live, names) {
  const news = $('.kci-new', own), sec = $('.pp-cited', own), cited = citedSec(sec, live);
  let view = '', want = '';
  const show = (v) => { view = v; news.hidden = v !== 'new'; sec.hidden = v !== 'cited'; names(v); };
  const pick = async (v) => {
    if (v === want) return;
    want = v; names(v);
    try {
      if (v === 'new') await kciNewSec(news, () => live() && want === 'new'); else if (!cited.shown()) await cited.open(citedYears());
    } catch (e) { if (live() && want === v) { want = view; if (view) names(view); } throw e; }
    if (live() && want === v) show(v);
  };
  own._pick = (v) => pick(v).then(() => { if (want === v) keepView(v); }, noList);
  kciHiddenReady().catch(() => {});
  await KH.local;
  await pick(LOCAL_KCI ? lastView() : 'new').catch(() => pick('new')).catch(() => {});
}
export { recRows, recNone, recCome, recOf, recMore, recEnd, recSaving, recHide, recRow, recSoon, recFresh, recReady, recSkip, keepView, newestInto };
