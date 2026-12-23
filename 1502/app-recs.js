// 책장 (app.js's part): 추천 — on 논문's first screen, the KCI papers alike to the owner's, beside 최신 (app-kci.js)
import * as store from './store.js';
import { papers, research, kciq, $, liveFiles, LOCAL_KCI } from './app.js';
import { favList, favKey, favXk, favOf, favBtn, favPress } from './app-favs.js';
import { KH, kciHidden, kciHiddenReady, kciSetHidden, kciRow, kciNewSec } from './app-kci.js';
import { matchingFile, shelfTitles } from './app-paper-sheet.js';
import { ppChoose } from './app-papers-find.js';
import { wipFile, wipTopics, wipFind, named } from './app-wip.js';
import { isDoc, toast } from './app-ui.js';
import { fgWait } from './app-tables.js';
import { recommend } from './recommend.js';
/* The papers under way, the topics their folders are named for, the bookmarks and the marked papers (recSeeds) → KCI papers alike
   (recommend.js), worked out on this device from the index's own files while nothing else is asked, and kept here (kv 'paperRecs':
   { of, edition, seeds, rows, end }) for what they were made of. The list is drawn at once from what is kept; what is worked out
   meanwhile waits for the next visit, and 더 보기 goes on from the list in sight, with its own seeds. 최신 stands alone where there is no index, no bookmark, or no five good answers. */
const RC = { ready: null, kept: null, busy: null, t: 0, turn: 0 };
const RC_PAGE = 10, RC_FIRST = 14, RC_MOST = 50, RC_LEAST = 5, RC_WAIT = 4000, RC_VIEW = 'shelf.paperView';
const recReady = () => (RC.ready ||= store.get('kv', 'paperRecs').catch(() => null).then((k) => { RC.kept = k && Array.isArray(k.rows) ? k : null; }));
const recView = (v) => { try { if (v) localStorage.setItem(RC_VIEW, v); return localStorage.getItem(RC_VIEW); } catch (e) { return ''; } };
// strongest first: the papers under way and their folders' topics, the bookmarks by hand, then two papers marked ★ or ✓
function recSeeds() {
  const favs = favList();
  if (!favs.length) return [];
  const under = favs.filter((e) => e.f), hand = favs.filter((e) => !e.f), topics = wipTopics().slice(0, 3);
  const marked = liveFiles().filter((f) => (f.stars > 0 || f.stars === -3) && !isDoc(f) && !wipFile(f)).sort((a, b) => (b.starsAt || b.rated || 0) - (a.starsAt || a.rated || 0) || (a.id < b.id ? -1 : 1)).slice(0, 2);
  return [...topics.map((t) => ({ x: { t }, w: 2 })), ...under.slice(0, hand.length ? 4 : 7).map((e) => ({ x: e.x, w: 2 })), ...hand.map((e, i) => ({ x: i < 80 ? e.x : { t: e.x.t, kci: e.x.kci } })), ...marked.map((f) => ({ x: named(f), w: 0.5, weak: true }))];
}
const recOf = (seeds) => JSON.stringify(seeds.map(({ x, w, weak }) => [weak ? 1 : 0, w || 1, x.kci || papers.norm(x.t)]));
function recSkip() {   // what is not shown: set aside, bookmarked, on the shelf, or the owner's own
  const shelf = shelfTitles(), me = papers.norm(research.ME);
  return (x) => kciHidden(x.id) || !!favOf(favXk(x)) || !!matchingFile(shelf, x) || (!!me && (x.a || []).some((a) => papers.norm(a) === me));
}
// (a search being answered, a paper being opened: first)
const idle = async () => { await fgWait(); await new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 1500 }) : setTimeout(ok, 60))); };
const recKeep = (k) => { RC.kept = k; store.put('kv', 'paperRecs', k).catch(() => {}); };
// worked out anew when the bookmarks or the index are not those of what is kept (one at a time; a failure keeps what there is)
async function recWork() {
  await Promise.all([recReady(), KH.local]);
  await idle();
  if (navigator.connection?.saveData) return;
  await wipFind(idle);
  const seeds = recSeeds(), of = recOf(seeds);
  if (!seeds.length) return;
  await kciq.reading(async (ix) => {
    const { edition } = ix;
    if (RC.kept?.of === of && RC.kept.edition === edition) return;
    recKeep({ of, edition, seeds, ...await recommend(ix, seeds, { skip: recSkip(), year: new Date().getFullYear(), want: RC_FIRST, pause: idle }) });
  });
}
// the list k with n more after it, k itself when there are none
async function recMore(k, n) {
  const want = Math.min(RC_MOST, k.rows.length + n);
  if (k.end || want <= k.rows.length) return k;
  const l = await kciq.reading((ix) => recommend(ix, k.seeds, { skip: recSkip(), year: new Date().getFullYear(), want, have: k.rows })), next = { ...k, ...l };
  if (RC.kept === k) recKeep(next);
  return next;
}
const recFresh = () => { const p = (RC.busy || Promise.resolve()).then(recWork).catch(() => {}).finally(() => { if (RC.busy === p) RC.busy = null; }); return (RC.busy = p); };
// after a bookmark or a word on the shelf: ready by the time the first screen is opened again
function recSoon() { if (LOCAL_KCI) { clearTimeout(RC.t); RC.t = setTimeout(recFresh, 1500); } }
const recRows = () => { const skip = recSkip(); return RC.kept && favList().length ? RC.kept.rows.filter((x) => !skip(x)) : []; };
// (a paper of the index with its bookmark)
const recRow = (x, shelf, opts) => kciRow(x, shelf, { ...opts, fav: favBtn(favOf(favXk(x)) || favKey(favXk(x)), !!favOf(favXk(x))) });
// 피인용: the papers most cited in KCI, of every year or of the last few (chosen beside the heading, kept on this device)
const CITED_YEARS = [['', '모든 기간'], ['3', '최근 3년'], ['10', '최근 10년']], CITED_KEY = 'shelf.citedYears', CITED_MOST = 200;
const citedYears = (v) => { try { if (v != null) localStorage.setItem(CITED_KEY, v); v = localStorage.getItem(CITED_KEY); } catch (e) { /* this time only */ } return CITED_YEARS.some(([k]) => k === v) ? v : ''; };
async function citedMore(k, n) {
  const rows = k.rows.slice(), want = Math.min(CITED_MOST, rows.length + n);
  let { page, end, years } = k;
  while (rows.length < want && !end) {
    const r = await kciq.search('', { sort: 'cited', ...(years ? { y0: new Date().getFullYear() - years + 1 } : {}), papers: true, size: 25, page: ++page });
    end = page * 25 >= r.total;
    rows.push(...r.rows.filter((x) => x.c && !kciHidden(x.id)));
  }
  return { rows, page, end, years };
}
const citedOf = (years) => ({ rows: [], of: { rows: [], page: 0, end: false, years }, show: RC_PAGE, more: citedMore, most: CITED_MOST });
let able = false;   // (추천 has enough to show)
const recSwitch = (now) => (LOCAL_KCI ? `<div class="pp-sort pp-rv" role="group" aria-label="보기">${[...(able ? [['rec', '추천']] : []), ['new', '최신'], ['cited', '피인용']].map(([v, t]) => `<button type="button" data-rv="${v}" class="${v === now ? 'on' : ''}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>` : '');
const recHead = (now, years = '') => `<div class="list-h"><h2 class="sec-h">KCI 법학 논문</h2>${recSwitch(now)}${now === 'cited' ? `<span class="pp-kci">${ppChoose('cited', '기간', CITED_YEARS, years, years)}</span>` : ''}</div>`;
async function recSec(home, live) {
  const sec = $('.pp-recs', home), news = $('.kci-new', home), c = home.closest('.content'), turn = ++RC.turn, alive = () => live() && sec.isConnected && turn === RC.turn;
  const lists = { rec: { rows: [], of: null, show: RC_PAGE, more: recMore }, cited: citedOf(citedYears()) };   // (of: what is kept, of which rows are the part to show)
  let view = '', l = lists.rec;
  const take = () => { const r = lists.rec; r.of = RC.kept; r.rows = recRows(); return r.rows.length >= RC_LEAST; };
  const showNew = () => { view = 'new'; return kciNewSec(news, () => alive() && view === 'new'); };
  const draw = () => {
    const shelf = shelfTitles(), more = l.rows.length > l.show || (!l.of.end && l.of.rows.length < (l.most || RC_MOST));
    sec.innerHTML = `${recHead(view, l.of?.years)}<div class="list law-list kci-list">${l.rows.slice(0, l.show).map((x) => recRow(x, shelf, { x: true, jtap: true })).join('')}${more ? '<button type="button" class="more">더 보기</button>' : ''}</div>`;
    sec.hidden = false;
  };
  const showList = (v) => { view = v; l = lists[v]; draw(); news.hidden = true; };
  const showCited = async (still) => {   // (still(): the reader has not gone to another list while it was fetched)
    const k = lists.cited, years = k.of.years;
    if (!k.rows.length) { k.of = await citedMore(k.of, RC_PAGE + 1); k.rows = k.of.rows.slice(); }
    if (alive() && still() && lists.cited.of.years === years) showList('cited');
  };
  sec.onchange = async (e) => {   // (another span of years: the list there stays until the other has come)
    const s = e.target.closest('[data-nk="cited"]'); if (!s) return;
    const was = lists.cited, years = s.value;
    if (years === was.of.years) return;
    lists.cited = citedOf(years);
    try { await showCited(() => view === 'cited'); if (lists.cited.of.years === years) citedYears(years); }
    catch { if (lists.cited.of.years === years) { lists.cited = was; s.value = was.of.years; toast('목록을 불러오지 못했습니다'); } return; }
    if (alive() && view === 'cited') $('[data-nk="cited"]', sec)?.focus({ preventScroll: true });
  };
  const press = (v) => { for (const b of home.querySelectorAll('[data-rv]')) { const on = b.dataset.rv === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
  let to = '';
  home.onclick = async (e) => {   // (from either heading: they stand at the same place)
    const v = e.target.closest('[data-rv]')?.dataset.rv, was = view;
    if (!v || v === (to || view)) return;
    to = v; press(v);   // (the list there stays in sight until the other is drawn)
    try {
      if (v === 'rec') showList('rec'); else if (v === 'cited') await showCited(() => to === v); else await showNew();
    } catch { if (alive() && to === v) { to = ''; press(was); toast('목록을 불러오지 못했습니다'); } return; }
    if (!alive() || to !== v) return;
    to = ''; recView(v);
    if (v === 'new') sec.hidden = true;
    $(`[data-rv="${v}"]`, v === 'new' ? news : sec)?.focus({ preventScroll: true });
  };
  sec.onclick = async (e) => {
    const b = e.target.closest('button'), id = b?.dataset.kciX;
    if (b?.matches('.more')) {
      b.disabled = true;
      const k = l, was = k.of;
      if (k.rows.length < k.show + RC_PAGE) try { k.of = await k.more(was, k.show + RC_PAGE - k.rows.length); } catch { if (k.rows.length <= k.show) { b.disabled = false; toast('목록을 불러오지 못했습니다'); return; } }
      k.rows.push(...k.of.rows.slice(was.rows.length));
      const n = k.show; k.show += RC_PAGE;
      if (!alive() || l !== k || view === 'new') return;
      draw();
      sec.querySelectorAll('.lrow')[Math.min(n, k.rows.length - 1)]?.focus({ preventScroll: true });
    } else if (id) {
      const { rows } = l, now = view, at = rows.findIndex((x) => x.id === id), [x] = rows.splice(at, 1);
      kciSetHidden([id], true); draw();
      toast('숨겼습니다', 5000, { label: '되돌리기', fn: () => { kciSetHidden([id], false); rows.splice(at, 0, x); if (alive() && view === now) draw(); } });
    } else if (b?.dataset.fav) {   // (the row stays under the finger, its bookmark pressed, while 즐겨찾기 above takes it in)
      const x = l.rows.find((r) => r.id === b.closest('.kci-item').querySelector('[data-kci]').dataset.kci), y = b.getBoundingClientRect().top;
      favPress(b, favXk(x));
      c.scrollTop += b.getBoundingClientRect().top - y;
    }
  };
  kciHiddenReady().catch(() => {});
  able = false;
  await Promise.all([recReady(), KH.local]);
  if (!alive()) return;
  const last = recView();
  if (LOCAL_KCI && last === 'cited') {
    able = favList().length > 0 && take();
    try { await showCited(() => !view); if (view) { recFresh(); return; } } catch { /* 추천 or 최신 instead */ }
    if (!alive()) return;
  }
  if (LOCAL_KCI && favList().length) {
    able = take();
    if (able && last !== 'new') { showList('rec'); recFresh(); return; }
    // The first answers ever: grey rows for the few seconds they take, unless the screen is read or touched meanwhile
    if (!RC.kept && last !== 'new' && navigator.onLine && !navigator.connection?.saveData) {
      let easy = true;
      const touched = () => { easy = false; stop(); }, on = ['scroll', 'pointerdown', 'keydown'];
      let stop; const late = new Promise((ok) => { stop = ok; setTimeout(ok, RC_WAIT); });
      able = true;
      sec.innerHTML = `${recHead('rec')}<div class="list law-list kci-list sk-list" aria-hidden="true">${'<div class="kci-item sk-pp"></div>'.repeat(5)}</div>`; sec.hidden = false;
      for (const t of on) c.addEventListener(t, touched, { once: true, passive: true });
      await Promise.race([recFresh(), late]);
      for (const t of on) c.removeEventListener(t, touched);
      if (!alive()) return;
      able = take();
      if (able && easy) { showList('rec'); return; }
    } else recFresh();
  }
  await showNew();
  if (alive() && view === 'new') sec.hidden = true;
}
// the first three, from what is kept, for 전체's first screen (nothing kept: nothing said); more(): to all of them
async function recBest(sec, live, more) {
  await Promise.all([recReady(), KH.local]);
  recSoon();   // (worked out anew in a while when what they were made of has changed: for the next visit)
  const rows = LOCAL_KCI ? recRows() : [];
  if (rows.length < RC_LEAST || !live() || !sec.isConnected) return;
  const shelf = shelfTitles();
  sec.innerHTML = `<h2 class="sec-h slot-h">추천 논문<button type="button" class="slot-more" aria-label="추천 논문 모두 보기">모두 보기</button></h2><div class="list law-list kci-list">${rows.slice(0, 3).map((x) => recRow(x, shelf)).join('')}</div>`;
  sec.hidden = false;
  sec.onclick = (e) => {
    const b = e.target.closest('.slot-more, [data-fav]'); if (!b) return;
    if (!b.dataset.fav) { recView('rec'); more(); return; }
    const id = b.closest('.kci-item').querySelector('[data-kci]').dataset.kci;
    favPress(b, favXk(rows.find((x) => x.id === id)));
  };
}
export { recBest, recSec, recRow, recSoon, recSwitch };
