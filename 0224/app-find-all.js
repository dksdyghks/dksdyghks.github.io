// 책장 (app.js's part): 자료 검색's 전체 — 논문, 판례 and 법령 asked at once, the best few of each
import { laws, cases, research, $, esc, el, S } from './app.js';
import { watchRowHtml } from './app-prefs.js';
import { setText } from './app-draw.js';
import { paperRef, paperLinkText, paperAddress, paperAsk, ppRow, ppPress, ppSearchHidden, ppWhyNone, syncPaperShelf } from './app-papers-find.js';
import { shelfTitles } from './app-paper-sheet.js';
import { recBest } from './app-recs.js';
import { caseLike, caseCard, oneCase, caseAsks, theArticle, lawNameRow, defRow, officialLaws, secTrouble, lawSec, lawRow, slotState, slotFold, keepAnchor, courtSnips, holdingCites, recentRow } from './app-law-screens.js';
import { courtCard, srcGo } from './app-bills.js';
/* One page with a section for each kind, its best five rows as the kind's own screen draws them, how many there are, and 모두
   보기 to that screen with the same question. Every section asks what its screen asks, by the same functions, so going there
   shows what has already come. (The screen's frame, its search box and its first drawing are 판례's and 법령's: renderLaw.) */
const TITLE = { papers: '논문', cases: '판례', law: '법령' };
const FEW = 5, MORE = 7;   // (a section in the wide first column of two: more of it, as tall as the two beside it)
const twoCols = () => matchMedia('(min-width: 1000px)').matches;   // (app.css: where the answer stands in two columns)
// which of them each section stands in: the wide one holds the first, and under a law, which is short, the papers (app.css)
const colsOf = (kinds, two) => kinds.map((k, i) => (two && i && !(kinds[0] === 'law' && k === 'papers') ? 1 : 0));
const HOLD = 1500, LEAD = 2500;   // how long a section that has answered waits for the ones above it; for the first, what was asked for
const REST = 900;   // … and how long a few papers wait for the sources that have not answered yet
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// the kind asked for comes first: a case by its number or name, a law or an article of it; any other words, 논문
// (named: a law's own name, or one lawyers use for it — laws.lawOf)
function kindsFor(q, named) {
  if (caseLike(q) || oneCase(q) || /[가-힣]\s*사건$/.test(q)) return ['cases', 'papers', 'law'];
  if (laws.articleQuery(q) || laws.lawKey(q) || named) return ['law', 'cases', 'papers'];
  return ['papers', 'cases', 'law'];
}
// five of two lists, the first giving `most` when both have enough, either filling what the other leaves
const blend = (a, b, most) => { const x = a.slice(0, Math.max(most, FEW - b.length)); return [...x.slice(0, FEW), ...b.slice(0, FEW - Math.min(FEW, x.length))]; };
// 판례's five: 헌재's (each decision once) and the courts'; judgments that hold only some of the words when there is nothing else
const HJ = { law: '헌재 결정', holding: '헌재 결정요지', leading: '헌재 주요 결정', name: '헌재 결정', panel: '지정재판부 결정' };
const rowsOf = (r) => (r && r.rows) || [];
function bestCases(got) {
  const seen = new Set(), hj = [];
  for (const k of Object.keys(HJ)) for (const r of rowsOf(got[k])) { const id = r.no || r.seq + r.title; if (!seen.has(id)) { seen.add(id); hj.push([k, r]); } }
  const all = rowsOf(got.court), whole = all.filter((r) => !r.near);
  return blend(hj, (whole.length || hj.length ? whole : all).map((r) => ['court', r]), 3);
}
// … and how many there are, as 판례's own headings count them
function casesCount(got) {
  const n = (x) => x.toLocaleString() + '건', k = Object.keys(HJ).find((x) => got[x] && got[x].total), c = got.court || {}, whole = c.exact ?? c.total;
  const down = (x) => got[x] && got[x].err;   // (said: a source not reached is no 'none')
  return [k ? `${HJ[k]} ${n(got[k].total)}` : Object.keys(HJ).some(down) ? '헌재 미확인' : '', whole ? `법원 판결 ${n(whole)}` : !k && c.total ? `비슷한 판결 ${n(c.total)}` : down('court') ? '법원 미확인' : ''].filter(Boolean).join(' · ');
}
// a paper that has learned more drawn again in its row — unless the row is being read and its new height would move what is
// under it (false: it stays as it was, and the next drawing shows the fuller one)
function redraw(c, row, html) {
  const v = c.getBoundingClientRect(), r = row.getBoundingClientRect(), fresh = el('div', '', html).firstElementChild;
  if (r.bottom <= v.top) { keepAnchor(c, () => row.replaceWith(fresh)); return true; }
  row.replaceWith(fresh);
  if (r.bottom >= v.bottom || Math.abs(fresh.getBoundingClientRect().height - r.height) < 1) return true;
  fresh.replaceWith(row);
  return false;
}
/* Each of these fills `at` (out of sight until its turn) and resolves to { n, label, note }: how many rows, the count for the
   head, and what the head says when there are none. count(t): a count that changed later. free(): rows may still be added. */
async function papersInto(at, q, { live, free, count, few = FEW }) {
  const a = await paperAsk(q, live);
  if (!a) return { n: 0 };
  const { f, v } = a, busy = () => v.srcs.some((s) => s.state === 'busy');
  // (the question's own papers; similar ones only when it has none. Looked at, not taken: 논문 lists them in its own order —
  // and what it has listed already is among them)
  const best = () => { const l = [...v.shown.filter((r) => !ppSearchHidden(r)), ...v.avail(ppSearchHidden)].sort(v.cmp).slice(0, few); return l.filter((r) => v.lv(r) === v.lv(l[0])); };
  // (none, or only a few, while sources are still answering: waited for — a row that comes later is not put in above what is
  // being read under it, so one that did not wait would stand alone under '12편')
  const short = () => live() && busy() && best().length < few;
  if (short()) await new Promise((ok) => {
    let t = 0;
    const end = () => { f.hear.delete(h); clearTimeout(t); ok(); }, h = () => { if (!short()) end(); else if (best().length) t ||= setTimeout(end, REST); };
    f.hear.add(h); h();
  });
  const shown = new Map(), html = (r) => { shown.set(r, r.ver); return ppRow(r, shelfTitles(), () => null, 'ARTICLE', q, true); };
  at.classList.add('kci-list');
  // (asked again as it was meant: said, as in 논문)
  at.innerHTML = (v.fixed ? `<p class="pp-split pp-fix">${esc(v.fixed.text)}</p>` : '') + best().map(html).join('');
  at.onclick = (e) => { ppPress(e.target, f); };
  let files = S.index.files;
  at._refreshShelf = () => { if (files !== S.index.files) { files = S.index.files; syncPaperShelf(at, f.pool.recs); } };
  const hear = () => {
    if (!live() || !at.isConnected) { f.hear.delete(hear); return; }
    count(v.countLine(ppSearchHidden));
    for (const [r, ver] of shown) if (r.ver !== ver) { const row = $(`[data-row="${r.n}"]`, at); if (row && !redraw($('.content'), row, html(r))) shown.set(r, ver); }
    if (shown.size && shown.size < few && free()) at.insertAdjacentHTML('beforeend', best().filter((r) => !shown.has(r)).slice(0, few - shown.size).map(html).join(''));
  };
  f.hear.add(hear);
  return { n: shown.size, label: v.countLine(ppSearchHidden), note: ppWhyNone(v) };
}
async function casesInto(at, q, { live, count }) {
  const one = oneCase(q);
  if (one && one.shape) return { n: 0, note: '그런 사건번호의 결정이 없습니다' };
  if (one) {
    at.className = 'of-card';
    await (one.cno ? caseCard(at, one.cno, live, q) : courtCard(at, one.court, live, null, q));
    return { n: 1 };
  }
  const { art, secs } = await caseAsks(q), has = (k) => secs.some((s) => s[0] === k), got = {};
  const ask = (ks) => Promise.all(secs.filter(([k]) => ks.includes(k)).map(([k, , page]) => page(1).then((r) => { got[k] = r; }, (e) => { got[k] = { err: e }; })));
  const any = () => Object.values(got).some((r) => r.total), first = art ? secs.map((s) => s[0]) : has('law') ? ['law', 'court'] : ['leading', 'name', 'court'];
  // (헌재 and the courts answer apart: what has come within 2.5 s is shown, the other's count joins the head)
  const all = ask(first);
  await Promise.race([all, wait(2500)]);
  if (!any()) await all;
  const down = () => Object.entries(got).find(([, r]) => r.err);
  if (!any() && !down()) await ask(Object.keys(HJ).filter((k) => !first.includes(k)));   // (nothing by those: the places 판례 looks further)
  if (!live()) return { n: 0 };
  const rows = bestCases(got), miss = down();
  at.innerHTML = rows.map(([k, r]) => lawRow[k](r)).join('');
  all.then(() => { if (live() && rows.length) count(casesCount(got)); });
  courtSnips(at, q, live); holdingCites(at, live);
  return { n: rows.length, label: casesCount(got), note: miss ? secTrouble(miss[0], miss[1].err) : got.court && got.court.common ? '너무 흔한 낱말입니다' : '' };
}
async function lawsInto(at, q, { live, named }) {
  if (caseLike(q) || oneCase(q)) return { n: 0 };
  const art = laws.articleQuery(q);
  if (art) { at.className = 'of-card slot-art'; await theArticle(at, art, q, live); return { n: 1 }; }
  const own = named && named.name;
  const [names, defs] = await Promise.all([laws.lawNames(q, 30, research.PREFER).catch(() => []), own ? [] : Promise.race([laws.defines(q).catch(() => []), wait(1200).then(() => [])])]);
  if (own) { const i = names.findIndex((x) => laws.sameLaw(x.name, own)); names.unshift(...(i < 0 ? [{ name: own }] : names.splice(i, 1))); }   // (the law asked for heads the laws whose names hold its own)
  let miss = null;   // (법제처, asked for a name the index does not hold, not reached: said, never 'none')
  const found = names.length || defs.length ? [] : await officialLaws(q).catch((e) => { miss = e; return []; });
  const rows = found.length ? found : blend(defs.map(defRow), names.map(lawNameRow), 2), n = found.length || names.length + defs.length;
  at.innerHTML = rows.slice(0, FEW).join('');
  return { n, label: names.length >= 30 ? '30개 넘게' : `${n}개`, note: miss && secTrouble('expc', miss) };
}
/* The sections stand in place from the start, one line each: the first in the wide column, the other two beside it (on a
   narrow screen all three in one). A section is drawn when it has answered and those above it in its column have too (or
   HOLD, for the first LEAD, has passed): it is always added under what is being read. One slower than that, with a section
   already read under it, waits behind 보기 — never pushed in above. */
async function allView(box, q, live, commit, early = null) {
  if (paperRef(q) || paperLinkText(q)) { paperAddress(box, q, live); commit(); return; }
  const named = await Promise.race([laws.lawOf(q).catch(() => null), wait(400).then(() => null)]);
  if (!live()) return;
  const into = { papers: papersInto, cases: casesInto, law: lawsInto }, c = $('.content');
  const one = !!oneCase(q);   // (a case by its number: over both columns, the papers on it under it in the wide one)
  box.classList.add('of-res'); box.classList.toggle('of-one', one);
  box.innerHTML = kindsFor(q, named).map((k) => lawSec(k, TITLE[k])).join('');
  box.addEventListener('click', (e) => { const b = e.target.closest('.of-all'); if (b) { if (b.dataset.of === 'papers') { S.pk = 'ARTICLE'; S.ks = 'rel'; S.nar = null; } srcGo(b.dataset.of, q); } });   // (논문: the kind and the order shown here, all years)
  if (early) early(); else setTimeout(commit, HOLD + 100);
  const secs = [...box.children], drawn = new Set();
  const seen = (sec) => { const r = sec.getBoundingClientRect(), v = c.getBoundingClientRect(); return r.height > 0 && r.bottom > v.top && r.top < v.bottom; };
  const two = twoCols(), place = colsOf(secs.map((s) => s.dataset.sec), two && !one), cols = [{ above: Promise.resolve(), hold: null }, { above: Promise.resolve(), hold: null }];
  secs.forEach((sec, i) => {
    const kind = sec.dataset.sec, at = $('.law-list', sec), count = (t) => { if (drawn.has(sec)) setText($('.sec-n', sec), t); }, mine = cols[place[i]];
    const free = () => !secs.some((x, k) => k > i && place[k] === place[i] && drawn.has(x) && seen(x));
    sec.insertAdjacentHTML('beforeend', `<button type="button" class="of-all" data-of="${kind}" aria-label="${TITLE[kind]} 모두 보기">모두 보기</button>`);
    at.hidden = true;
    const start = () => into[kind](at, q, { live, free, count, named, few: two && i === (one ? 1 : 0) ? MORE : FEW }).catch(() => ({ n: 0, note: '불러오지 못했습니다' }));
    const put = (r) => {
      if (!live() || !sec.isConnected) return;
      const late = r.n && !free();
      keepAnchor(c, () => {
        at.hidden = false;
        if (r.n) { drawn.add(sec); count(r.label || ''); }
        slotState(sec, r.n, r.note || '없음');
        if (late) slotFold(sec, r.label || '');
      });
      if (!i) commit();
    };
    // (논문 about an article: the index of papers is read whole to answer it — some 50 MB — so it is asked by a tap)
    if (kind === 'papers' && laws.articleQuery(q)) {
      slotState(sec, 1); slotFold(sec, '', () => { sec.classList.add('is-wait'); setText($('.slot-st', sec), '검색 중'); start().then(put); });
      return;
    }
    const got = start(), turn = Promise.race([mine.above, ...(mine.hold ? [mine.hold] : [])]);
    mine.above = Promise.all([mine.above, got]);
    mine.hold ||= Promise.race([Promise.all([got, wait(HOLD)]), wait(LEAD)]);
    Promise.all([got, turn]).then(([r]) => put(r));
  });
}
// 전체's first screen: what was asked lately, on any of the screens, the articles watched, and 추천's first three
function allHome() {
  return `<div class="law-home">${recentRow('')}<div class="lw-watch">${watchRowHtml()}</div><section class="of-recs" hidden></section></div>`;
}
const allMore = (home, live) => Promise.race([recBest($('.of-recs', home), live, () => { S.pk = 'ARTICLE'; srcGo('papers', ''); }), wait(250)]);
export { kindsFor, blend, bestCases, casesCount, redraw, allView, allHome, allMore };
