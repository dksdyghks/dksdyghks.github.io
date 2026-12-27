// 책장 (app.js's part): the first screens of 자료 검색 — one frame for 논문 · 판례 · 법령, and 전체's
import * as store from './store.js';
import { OPEN } from './research.js';
import { anew, lastDecided, lastJudged } from './fresh.js';
import { research, ccnews, $, esc, el, unreached, S, I, LOCAL_KCI } from './app.js';
import { paint, setAttr } from './app-draw.js';
import { FV, PAPERS, favSec, favHomePaint, favPress, favXk, named } from './app-favs.js';
import { artLine, caseLine, keyOf, nameOfArt, ARTICLES, CASES } from './app-law-favs.js';
import { kciFav, kciFew, kciTop, kciTopics } from './app-kci.js';
import { campusSec, paperLinks, shelfTitles } from './app-paper-sheet.js';
import { freshInto, watchRowHtml } from './app-prefs.js';
import { recCome, recEnd, recFresh, recHide, recMore, recNone, recOf, recReady, recSaving, recSkip, recRow, recRows, keepView, newestInto } from './app-recs.js';
import { anySeed, recordsReady } from './app-seeds.js';
import { cnReady } from './app-law-screens.js';
import { srcGo } from './app-bills.js';
import { toast } from './app-ui.js';
/* A first screen has two parts, each under two names of which one is shown, side by side where there is room (app.css .s-home):
     .hm-mine  추천 | 즐겨찾기 — what goes with the owner's bookmarks and what is 연구 중, and the bookmarks themselves
     .hm-own   what the kind has of its own: 논문 최신 | 피인용, 판례 헌법재판소 | 법원 (ccnews.js), 법령 분야별 법령
   전체 has a few of what is new of each kind, and the first three 추천. What comes later has its room from the start: nothing
   under it moves. */
const KIND = {
  papers: { rec: '추천 논문', none: '논문이', favs: () => PAPERS, page: 10, row: (x, more, shelf) => recRow(x, shelf, { x: more, jtap: more }) },
  cases: { rec: '추천 판례', none: '판례가', favs: () => CASES, page: 5, row: (r, more) => caseLine(more ? r : { ...r, line: '' }, false, more ? hideBtn(r.nick || r.name || r.no) : '') },
  law: { rec: '추천 법령', none: '조문이', favs: () => ARTICLES, page: 5, row: (r, more) => artLine(more ? r : { ...r, line: '' }, false, more ? hideBtn(r.label || nameOfArt(r)) : '') },
};
const hideBtn = (of) => `<button type="button" class="kci-x" data-rec-x ${named('관심 없음 · 숨기기', of)} title="관심 없음 · 숨기기">${I.eyeOff}</button>`;
const FIRST = 5, FEW = 3, LEAST = 3;
const SAVING = '데이터 절약 모드에서는 논문을 추천하지 않습니다';
const quiet = (t) => `<p class="hm-quiet">${t}</p>`;
const grey = (n) => `<div class="list law-list kci-list sk-list" aria-hidden="true">${'<div class="kci-item sk-pp"></div>'.repeat(n)}</div>`;
const nameHtml = ([id, t], on) => `<h2 class="sec-h">${on ? `<button type="button" data-hm="${id}" aria-pressed="${id === on}">${t}</button>` : t}</h2>`;
// (one name alone is a heading, not something to press)
const headHtml = (names, on) => names.map((n) => nameHtml(n, names.length > 1 ? on : '')).join('');

// the room held for rows to come, at this width alone: turned, or a paper open beside it, a part is as tall as what is in it
const hold = (at, room) => { const w = `${at.getBoundingClientRect().width}px`; at.style.minHeight = `calc(${room}px - 99 * max(100cqi - ${w}, ${w} - 100cqi))`; };

/* ---------- 추천 ---------- */
// The rows of a kind in its place, with their buttons and 더 보기 (which goes on from the very list they are of). few: 전체's three
function recList(at, kind, alive, few) {
  const K = KIND[kind];
  let rows = [], of = null, show = few || FIRST;
  const draw = () => {
    const shelf = kind === 'papers' ? shelfTitles() : null, more = !few && (rows.length > show || !recEnd(of));
    at.innerHTML = `<div class="list law-list kci-list">${rows.slice(0, show).map((x) => K.row(x, !few, shelf)).join('')}${more ? '<button type="button" class="more">더 보기</button>' : ''}</div>`;
  };
  const rowOf = (b) => { const i = [...at.querySelectorAll('.kci-item')].indexOf(b.closest('.kci-item')); return { i, x: rows[i] }; };
  const more = async (b) => {
    b.disabled = true;
    const n = show;
    if (rows.length < n + K.page && !recEnd(of)) try { const l = await recMore(of, n + K.page - rows.length); of = l.of; rows.push(...l.rows); } catch { if (rows.length <= n) { b.disabled = false; toast('목록을 불러오지 못했습니다'); return; } }
    show += K.page;
    if (!alive()) return;
    draw(); at.querySelectorAll('.lrow')[Math.min(n, rows.length - 1)]?.focus({ preventScroll: true });
  };
  const hide = (b) => {
    const { i, x } = rowOf(b);
    rows.splice(i, 1); recHide(kind, x, true); draw();
    toast('숨겼습니다', 5000, { label: '되돌리기', fn: () => { recHide(kind, x, false); rows.splice(i, 0, x); if (alive()) draw(); } });
  };
  // (a bookmark pressed: the row stays under the finger until the next visit. A case's and an article's: app-law-favs.js)
  at.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.matches('.more')) more(b); else if (b.matches('.kci-x')) hide(b);
    else if (kind === 'papers' && b.dataset.fav != null) favPress(b, favXk(rowOf(b).x));
  };
  // whether there is anything of it to show; within(room): no taller than that, down to the least
  const fill = () => { rows = recRows(kind); of = recOf(kind); if (rows.length) draw(); return rows.length > 0; };
  const within = (room) => { while (room && show > LEAST && at.offsetHeight > room) { show--; draw(); } };
  // (cases and articles come first by the bookmarks alone, then by the papers found for them too: what is new then goes under a short list, into the room held for it)
  const further = (room) => {
    if (kind === 'papers' || rows.length >= (few || FIRST) || at.contains(document.activeElement)) return;
    const has = new Set(rows.map(keyOf)), n = rows.length;
    rows.push(...recRows(kind).filter((r) => !has.has(keyOf(r))));
    if (rows.length > n) { show = few || FIRST; draw(); within(room); }
  };
  return { fill, within, further };
}
// what is kept at once; else its room held in grey until it has been worked out
async function recInto(at, kind, live, few = 0) {
  const alive = () => live() && at.isConnected, list = recList(at, kind, alive, few);
  if (list.fill()) { recFresh(); return; }
  if (recSaving(kind)) { at.innerHTML = quiet(SAVING); return; }
  const none = recNone(kind);
  if (none || away()) { at.innerHTML = quiet(why(kind, none)); if (none) recFresh(); return; }
  at.innerHTML = grey(few || FIRST);
  const reached = await recCome(kind);
  if (!alive()) return;
  const room = at.offsetHeight;   // (now: when it was put in, the screen itself may not have been in sight)
  hold(at, room);   // (nothing found: the room stays for this visit, and what is under it with it)
  if (list.fill()) { list.within(room); recFresh().then(() => { if (alive()) list.further(room); }); } else at.innerHTML = quiet(why(kind, reached));
}
const away = () => navigator.onLine === false;
const why = (kind, reached = false) => (reached ? `추천할 ${KIND[kind].none} 없습니다` : unreached('추천합니다', '열어 주세요'));

/* ---------- 추천 | 즐겨찾기 ---------- */
const MINE = '<section class="hm hm-mine" hidden><div class="hm-h" role="group" aria-label="추천과 즐겨찾기"></div><div class="hm-rec"></div><div class="pp-favs" hidden></div></section>';
function mineInto(home, kind, live) {
  const sec = $('.hm-mine', home), head = $('.hm-h', sec), rec = $('.hm-rec', sec), favs = $('.pp-favs', sec), K = KIND[kind], id = K.favs().id;
  const some = anySeed(kind);
  const lay = (n) => {
    if (!n) FV.open[id] = false; else if (!some) FV.open[id] = true;   // (nothing to recommend by, or a room with no index: the bookmarks alone)
    const names = [...(some ? [['rec', K.rec]] : []), ...(n ? [['fav', `즐겨찾기 <span class="sec-n">${n.toLocaleString()}${K.favs().unit}</span>`]] : [])], h = headHtml(names, FV.open[id] ? 'fav' : 'rec');
    if (head._h !== h) { const had = head.contains(document.activeElement); head._h = h; head.innerHTML = h; if (had) $('[aria-pressed="true"]', head)?.focus({ preventScroll: true }); }
    sec.hidden = !names.length; rec.hidden = !!FV.open[id];
    home.classList.toggle('is-bare', !names.length);
  };
  sec.dataset.of = kind;
  favs._told = lay;
  favSec(favs, K.favs());
  head.onclick = (e) => {
    const b = e.target.closest('[data-hm]'); if (!b || (b.dataset.hm === 'fav') === !!FV.open[id]) return;
    FV.open[id] = !FV.open[id]; favHomePaint();
  };
  if (some) recInto(rec, kind, live);
}

/* ---------- 법령's own: each field's laws ---------- */
const law1 = (q, label) => `<button type="button" data-lq="${esc(q)}">${esc(label)}</button>`;
const lawsHtml = () => `<div class="hm-h"><h2 class="sec-h">분야별 법령</h2></div><div class="lw-parts">${research.FIELDS.map((f) => `<div class="lw-l"><span class="lw-k">${esc(f.name)}</span><div class="lw-v">${f.laws.map(([label, name]) => law1(name || label, label)).join('')}</div></div>`).join('')}</div>`;
/* ---------- 논문's own ---------- */
function papersInto(own, live) {
  own.innerHTML = '<div class="hm-h" role="group" aria-label="KCI 법학 논문"></div><section class="kci-new" hidden></section><section class="pp-cited" hidden></section>';
  const names = [['new', '최신 논문'], ...(LOCAL_KCI ? [['cited', '피인용']] : [])], paint = (v) => { $('.hm-h', own).innerHTML = headHtml(names, v); };
  paint('new');
  own.addEventListener('click', (e) => { const b = e.target.closest('[data-hm]'); if (b) { own._pick(b.dataset.hm); $(`[data-hm="${b.dataset.hm}"]`, own)?.focus({ preventScroll: true }); } });
  return newestInto(own, live, paint);
}

/* ---------- the frame ---------- */
const homeHtml = (kind) => `<div class="${kind === 'papers' ? 'pp-home' : 'law-home'} s-home">${kind === 'law' ? `<div class="lw-watch">${watchRowHtml()}</div>` : ''}${kind === 'papers' ? '<section class="pp-campus" hidden></section>' : ''}${MINE}<section class="hm hm-own"></section></div>`;
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
// A screen put in c and filled: fill(home, again) resolves once what it asked for has come. The one there already (새로고침) stays,
// and the place in it, until then (.is-next: the new one laid out behind it, so that it can be measured)
async function put(c, html, live, fill) {
  const home = el('div', '', html).firstElementChild, was = c.querySelector(':scope > :is(.s-home, .s-all):not(.is-stale, .is-next)');
  if (!was) { c.replaceChildren(home); fill(home, false); return home; }
  for (const x of [...c.children]) if (x !== was) x.remove();
  home.classList.add('is-next'); c.append(home); setAttr(was, 'aria-busy', 'true');
  await Promise.race([Promise.resolve(fill(home, true)).catch(() => {}), rest(8000)]);
  if (!live() || !home.isConnected) return null;
  const at = $('.content'), y = at.scrollTop;
  was.remove(); home.classList.remove('is-next'); at.scrollTop = y;
  return home;
}
// 전체's 모두 보기 of what is new: straight to the kind's own part, where it stands under 추천 (a narrow screen)
let toOwn = false;
function ownFirst(home) {
  const own = home._own && $('.hm-own', home);
  if (own && own.offsetTop > own.previousElementSibling.offsetTop) own.scrollIntoView();
}
// The first screen of a kind put into c, drawn from what this device holds; what is asked for goes on by itself
async function searchHome(c, kind, live) {
  await Promise.race([Promise.all([recReady(), recordsReady()]), rest(200)]);
  if (!live()) return null;
  return put(c, homeHtml(kind), live, (home, again) => {
    const own = $('.hm-own', home);
    home._own = toOwn; toOwn = false;
    mineInto(home, kind, live);
    if (kind === 'papers') { campusSec($('.pp-campus', home)); return papersInto(own, live).then(() => { if (live()) ownFirst(home); }); }
    if (OPEN && kind === 'cases') return newestInto(own, live);
    if (kind === 'cases') { ccnews.mount(own); return again && cnReady(own, 8000); }
    own.innerHTML = lawsHtml();
    return null;
  });
}
/* ---------- 전체 ---------- */
/* What is new: the papers of the chosen fields, 헌재's last 선고일, 대법원's month. The rows of the last visit are kept here (kv
   'newest') and stand with the screen; what has come since takes their place within two seconds while no one has touched it, else
   at the next visit */
let NW = null;
const newReady = async () => { const kept = await store.get('kv', 'newest').catch(() => null); NW ||= kept || {}; };
const ownOf = (kind) => { toOwn = true; srcGo(kind, ''); };
const heard = ({ due, n }) => `<div class="kci-item fav-item"><button type="button" class="lrow pq-row" data-due="${due}"><b>${esc(ccnews.withYear(due))} 선고 ${n}건</b><span class="lrow-end">결과는 아직 반영되지 않았습니다</span></button></div>`;
const NEW = {
  newest: { name: '최신 논문', what: '최신 논문을', n: 6, get: () => kciFew(12, recSkip()), out: () => recSkip(), row: (x, shelf) => recRow(x, shelf, {}), all: () => { S.pk = 'ARTICLE'; keepView('new'); kciTop(); ownOf('papers'); } },
  hj: { name: '헌법재판소', what: '헌법재판소 소식을', n: 3, get: () => lastDecided(), row: (r) => (r.due ? heard(r) : caseLine(r)), all: (day) => { ccnews.turnTo('cc', 'sun', day); ownOf('cases'); } },
  ct: { name: '대법원', what: '대법원 소식을', n: 2, get: async () => lastJudged((await kciTopics())?.judged), row: (r) => caseLine(r), all: () => { ccnews.turnTo('ct', 'top'); ownOf('cases'); } },
};
const partHtml = (of, name) => `<section class="hm" data-of="${of}"><div class="hm-h"><h2 class="sec-h">${name}</h2><button type="button" class="slot-more" aria-label="${name} 모두 보기">모두 보기</button></div><div class="hm-rec"></div></section>`;
// on: what stands on the screen already; calm(): no one has touched it
async function newInto(sec, live, on, calm, again) {
  const id = sec.dataset.of, N = NEW[id], at = $('.hm-rec', sec), kept = NW?.[id], shelf = shelfTitles();
  const by = Date.now() + 2000;
  let rows = [], n = N.n;
  const take = (l) => { const out = N.out?.(); rows = l.filter((x) => !on.includes(x.id || x.no) && !out?.(x)); n = N.n; };
  const show = (html) => { paint(at, html); sec.hidden = !html; };
  const draw = () => show(rows.length ? `<div class="list law-list kci-list">${rows.slice(0, n).map((x) => N.row(x, shelf)).join('')}</div>` : '');
  $('.slot-more', sec).onclick = () => N.all(rows.find((r) => r.date)?.date);
  at.onclick = (e) => { if (e.target.closest('[data-again]')) { if (live() && sec.isConnected) newInto(sec, live, on, calm, true); return; } if (e.target.closest('[data-fav]')) kciFav(e); else { const b = e.target.closest('[data-due]'); if (b) N.all(b.dataset.due); } };
  if (kept && !again) { take(kept); draw(); } else at.innerHTML = grey(N.n);
  const got = await N.get().catch(() => null), was = at.innerHTML, room = at.offsetHeight;
  if (got) { NW = { ...NW, [id]: got }; store.put('kv', 'newest', NW).catch(() => {}); }
  if (!live() || !sec.isConnected || (kept && !again && (!got || !calm() || Date.now() > by || at.matches(':hover')))) return;
  if (!again) hold(at, room);
  if (!got && !kept) {
    at.innerHTML = quiet(`지금은 ${N.what} 불러오지 못했습니다 · <button type="button" class="law-eg" data-again>다시 시도</button>`);
    addEventListener('online', () => { if (live() && sec.isConnected) newInto(sec, live, on, calm, true); }, { once: true });
    return;
  }
  take(got || kept); draw();
  if (again) return;
  while (at.offsetHeight > room && n > LEAST) { n--; draw(); }
  if (kept && at.offsetHeight > room) show(was);   // (no room for them: at the next visit)
}
// the articles watched and what is new on them; what is new of each kind and,
// under it, the first 추천 of each
async function allHome(c, live) {
  await Promise.race([Promise.all([recReady(), recordsReady(), newReady()]), rest(200)]);
  if (!live()) return;
  const kinds = Object.keys(KIND).filter((k) => anySeed(k) && (away() || recSaving(k) ? recRows(k).length : !recNone(k)));
  const none = away() && !OPEN && !Object.keys(NW || {}).length, part = (of) => partHtml(of, NEW[of].name);
  const news = none ? '' : part('newest') + (OPEN ? `<section class="hm lw-fresh">${grey(5)}</section>` : `<div class="hm-two">${part('hj')}${part('ct')}</div>`);
  const html = `<div class="law-home s-all"><div class="lw-watch">${watchRowHtml()}</div>${OPEN ? '' : '<div class="lw-fresh"></div>'}${none ? quiet(unreached('최신 논문과 판례를 보여 드립니다')) : ''}<div class="hm-three">${news}${kinds.map((k) => partHtml(k, KIND[k].rec)).join('')}<section class="hm lw-laws">${lawsHtml()}</section></div></div>`;
  let calm = true, first = null;
  for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) addEventListener(ev, () => { calm = false; }, { once: true, capture: true, passive: true });
  const made = await put(c, html, live, (home, again) => {
    if (!again) home.style.visibility = 'hidden';   // (until its rows are in: at a start there is no other screen over it)
    for (const sec of home.querySelectorAll('.hm[data-of]')) {
      const kind = sec.dataset.of; if (!KIND[kind]) continue;
      $('.slot-more', sec).onclick = () => { FV.open[KIND[kind].favs().id] = false; if (kind === 'papers') S.pk = 'ARTICLE'; srcGo(kind, ''); };
      recInto($('.hm-rec', sec), kind, live, FEW);
    }
    first = freshInto($('.lw-fresh', home), again).catch(() => []);
    const all = first.then((on) => Promise.all([...home.querySelectorAll('.hm[data-of]')].filter((sec) => NEW[sec.dataset.of]).map((sec) => newInto(sec, live, on || [], () => calm, again))));
    if (!OPEN) all.then(() => (window.requestIdleCallback || setTimeout)(paperLinks));   // (221 KB: once the screen stands; the buttons change where they are)
    return all;
  });
  await Promise.race([first, rest(250)]);
  if (made) made.style.visibility = '';
  if (none) addEventListener('online', () => { if (live() && made?.isConnected) { anew(); allHome(c, live); } }, { once: true });
}
export { searchHome, allHome, ownFirst };
