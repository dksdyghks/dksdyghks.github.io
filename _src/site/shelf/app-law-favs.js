// 책장 (app.js's part): 즐겨찾기 of cases and articles
import { cases, laws, precq, hjq, $, unbroken, esc } from './app.js';
import { FV, favAt, favBtn, favList, favPress, favSet } from './app-favs.js';
import { lead } from './lead.js';
/* Kept, sent and pressed as the papers' are (app-favs.js), each under its one key:
     c:2018헌마456, c:2015다200000 — a lower court's with its court, c:서울고등법원|2018누12345 (its number may be another court's
       too) — and { no, court, date: 2021-05-27, name (what it goes by), since }
     l:공직선거법|59|0 — { law, art, sub, head, since }; never a 항
   A joined case is under the number it was decided by. Its button carries what is kept, so it can be drawn anywhere: one
   listener here answers all of them. */
const isCase = (k) => k.startsWith('c:'), isArt = (k) => k.startsWith('l:');
const ofHj = (no) => /^\d+헌/.test(no), TOP = /^(?:대법원|헌법재판소)?$/;
const cut = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
// a row or an open decision or judgment, as it is kept: { key, x }, or null
function caseFav(r) {
  const no = String(r.no || '').replace(/_.*$/, '').split(/[,·(]|등/)[0].replace(/\s+/g, '').replace(/^19(?=\d{2}[가-힣])/, '');
  if (!/^\d{2,4}[가-힣]{1,4}\d+$/.test(no)) return null;
  const court = ofHj(no) ? '헌법재판소' : laws.courtName(r.courtName || r.court);
  const x = { no, court, date: laws.courtDate(r.date), name: cut(r.nick || r.name, 100) };
  return { key: `c:${TOP.test(court) ? '' : court + '|'}${no}`, x };
}
function artFav(r) {
  const art = Number(r.art), sub = Number(r.sub) || 0, id = laws.lawId(String(r.law || '').replace(/^대한민국\s*(?=헌법$)/, ''));
  if (!id || !Number.isInteger(art) || art < 1 || id.length > 180) return null;
  return { key: `l:${id}|${art}|${sub}`, x: { law: id === '헌법' ? id : cut(r.law, 80), art, sub, head: cut(r.head, 60) } };
}
const fxOf = (x) => ` data-fx="${esc(JSON.stringify(x))}"`;
const nameOfArt = (x) => `${x.law} ${laws.artLabel(x)}`, nameOf = ({ x }) => (x.no ? x.name || x.no : nameOfArt(x));
const btnOf = (f, cls, label) => (f ? favBtn(f.key, !!favAt(f.key), label ? '' : nameOf(f), cls, label, fxOf(f.x)) : '');
// its row with the button beside it, as a paper's; in a card's upper corner; at the foot of its sheet
const beside = (row, f, own, more = '') => (f ? `<div class="kci-item fav-item"${own ? ` data-fk="${esc(f.key)}"` : ''}>${row}${own ? favBtn(f.key, true, nameOf(f)) : btnOf(f)}${more}</div>` : row);
const caseRowFav = (row, r) => beside(row, caseFav(r)), artRowFav = (row, r) => beside(row, artFav(r));
const caseCardFav = (card, r) => `<div class="fav-card">${card}${btnOf(caseFav(r))}</div>`;
const artCardFav = (r) => btnOf(artFav(r));
function caseSheetFav(box, d) {
  const f = caseFav(d), foot = $('.row-btns', box), was = $('.pp-favb', foot);
  if (!f || was?.dataset.fx === JSON.stringify(f.x)) return;
  was?.remove(); $('.ev-add', foot).insertAdjacentHTML('afterend', btnOf(f, ' btn ghost pp-favb', '<span>즐겨찾기</span>'));
}
// (a row and its button leave together)
const dropRow = (row) => (row.closest?.('.fav-item') || row).remove();
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-fx]'); if (!b) return;
  e.stopPropagation();
  const k = b.dataset.fav, x = JSON.parse(b.dataset.fx);
  favPress(b, x, k);
  if (isArt(k) && !x.head && favAt(k)) headOf(x).then((head) => { const had = favAt(k); if (head && had && !had.x.head) favSet(k, true, { ...had.x, head }); }, () => {});
}, true);
// (a row found by its words does not know the article's heading)
const headOf = async (x) => cut(laws.findArt(await laws.lawText(x.law), x.art, x.sub)?.title, 60);

/* ---------- a case's row, an article's ----------
   of a bookmark, or of what recommend-law.js gives ({ no, court, date, res, enbanc, name, nick, now, line }, { law, art, sub,
   para, label, head, line }): what changed a case since (now) is always said */
const dot = (d) => (d ? laws.dateText(String(d).replace(/-/g, '')) : '');
// how it was decided, and what changed it since
const saidOf = ({ res, now }) => (res ? `\u00a0·\u00a0<em${cases.struck(res) ? ' class="cn-res cn-hot"' : ''}>${esc(res)}</em>` : '') + (now ? `\u00a0·\u00a0<span class="pq-now">${esc(now)}</span>` : '');
// (of a judgment the words the court put after its 사건명 — 손해배상(기)[명예훼손으로 인한 …] — say what it is about: they lead, the charge or claim follows;
// cut short, or begun with the name of an old law, they name nothing: then they follow, in a line of their own)
function namesOf(r) {
  const m = !ofHj(r.no) && !r.nick && /^(.{2,}?)(?:\[([^\]]{5,})\]?|\((?![^)]*(?:죄명|피고인))([^()]*\s[^()]*\s[^()]*)\)?)$/.exec(String(r.name || '').trim());
  if (!m) return { name: r.nick || r.name || r.no, under: '' };
  const words = m[2] || m[3];
  return /^구\s*「/.test(words) || !/[\])]\s*$/.test(r.name) ? { name: m[1], under: '', words } : { name: words, under: cut(m[1], 40) };
}
// a row of a first screen: its name, what it is (html), a line of it; its last part keeps clear of the buttons beside it (.lrow-end)
function lineBtn(kind, go, name, meta, line) {
  const end = ' class="lrow-end"';
  return `<button type="button" class="lrow ${kind}" ${go}><b${meta || line ? '' : end}>${esc(unbroken(name))}</b>${meta && `<span${line ? '' : end}>${meta}</span>`}${line ? `<span class="lr-o lrow-end">${esc(line)}</span>` : ''}</button>`;
}
function caseLine(r, own = false, more = '') {
  const hj = ofHj(r.no), { name, under, words } = namesOf(r), day = dot(laws.courtDate(r.date));
  const meta = hj ? [r.no, day].filter(Boolean).join(' · ') : [r.court, day && day + (laws.DECISION.test(r.no) ? '자' : ' 선고'), r.no, r.enbanc ? '전원합의체' : ''].filter(Boolean).join(' ') + (under ? ` · ${under}` : '');
  const go = hj ? `data-case-open="${esc(r.no)}" data-cname="${esc(r.name || name)}" data-cdate="${esc(day)}"` : `data-court-open="${esc(laws.courtRef({ court: String(r.court || '').replace(/\s+/g, ''), no: r.no, date: laws.courtDate(r.date) }))}"`;
  return beside(lineBtn('pq-row', go, name, esc(unbroken(meta)) + saidOf(r), words || r.line), caseFav(r), own, more);
}
function artLine(r, own = false, more = '') {
  const label = r.label || nameOfArt(r);
  return beside(lineBtn('def-row', `data-lq="${esc(label)}"`, label, esc(r.head || ''), r.line), artFav(r), own, more);
}
// the lists of them on 판례's and 법령's first screens: favSec(section.pp-favs, CASES | ARTICLES)
const NOW = new Map();   // number → { res, now } as the indexes have it, '' for neither
async function nowOf(x) {   // (an index not reached throws: asked again the next time, not taken for nothing having changed)
  if (!ofHj(x.no)) return { res: '', now: TOP.test(x.court) ? await precq.nowOf('대법원', x.no) : '' };
  const ix = await lead(); if (!ix) throw new Error('lead');
  const r = ix.rows[ix.at.get(x.no)];
  return { res: r ? r.res : (await hjq.decision(x.no))?.result || '', now: r?.now || ix.was[x.no] || '' };
}
function sayNow(sec) {
  for (const b of sec.querySelectorAll('.pp-favl > .fav-item')) {
    const x = favAt(b.dataset.fk)?.x; if (!x || NOW.has(x.no)) continue;
    nowOf(x).then((e) => { NOW.set(x.no, e); const said = saidOf(e); if (said && b.isConnected && !$('.pq-now, .cn-res', b)) $('.lrow > span', b).insertAdjacentHTML('beforeend', said); }, () => {});
  }
}
const CASES = { id: 'c', unit: '건', list: () => favList(isCase), row: (e) => caseLine({ ...e.x, ...NOW.get(e.x.no) }, true), drawn: sayNow };
const ARTICLES = { id: 'l', unit: '개', list: () => favList(isArt), row: (e) => artLine(e.x, true) };
// every bookmark, the last one first, as recommend-law.js takes them; and whether one of them is this row
const lawSeeds = () => favList(() => true).map(({ k, x }) => (isCase(k) ? { no: x.no, name: x.name || '' } : isArt(k) ? { law: x.law, art: x.art, sub: x.sub || 0 } : { x }));
const keyOf = (r) => (r.no ? caseFav(r) : artFav(r))?.key || '', isFav = (r) => !!FV.map[keyOf(r)]?.on;
export { caseRowFav, artRowFav, caseCardFav, artCardFav, caseSheetFav, dropRow, caseLine, artLine, nameOfArt, CASES, ARTICLES, lawSeeds, isFav, keyOf };
