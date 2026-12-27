// 책장 (app.js's part): 자료 검색's 전체 — 논문, 판례 and 법령 asked at once, the best few of each
import { naming, laws, research, $, esc, el, S } from './app.js';
import { setText } from './app-draw.js';
import { paperRef, paperLinkText, paperAddress, paperAsk, ppRow, ppPress, ppSearchHidden, ppWhyNone, noIndex, syncPaperShelf } from './app-papers-find.js';
import { shelfTitles, paperLinks, elsewhereRow } from './app-paper-sheet.js';
import { articleAsk, countOf, caseLike, caseCard, oneCase, caseAsks, theArticle, lawNameRow, defRow, titled, officialLaws, secTrouble, lawSec, lawRow, slotState, slotFold, slotAgain, keepAnchor, refOf, courtSnips } from './app-law-screens.js';
import { courtCard, srcGo } from './app-bills.js';
import { dropRow } from './app-law-favs.js';
import { roomy } from './app-beside.js';
/* One page with a section for each kind, its best five rows as the kind's own screen draws them, how many there are, and 모두
   보기 to that screen with the same question. Every section asks what its screen asks, by the same functions, so going there
   shows what has already come. (The screen's frame, its search box and its first drawing are 판례's and 법령's: renderLaw.) */
const TITLE = { papers: '논문', cases: '판례', law: '법령' };
const FEW = 5, MORE = 7;   // (a section in the wide first column of two: more of it, as tall as the two beside it)
// which of them each section stands in: the wide one holds the first, and under a law, which is short, the papers (app.css)
const colsOf = (kinds, two) => kinds.map((k, i) => (two && i && !(kinds[0] === 'law' && k === 'papers') ? 1 : 0));
const HOLD = 1500, LEAD = 2500;   // how long a section that has answered waits for the ones above it; for the first, what was asked for (from the first of the others on)
const REST = 900;   // … and how long a few papers wait for the sources that have not answered yet, and one court's cases for the other's
const COMMON = '너무 흔한 낱말입니다';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// the kind asked for comes first: a case by its number or name, a law or an article of it; any other words, 논문
// (named: a law's own name, or one lawyers use for it — laws.lawOf)
function kindsFor(q, named) {
  if (caseLike(q) || oneCase(q) || /[가-힣]\s*사건$/.test(q)) return ['cases', 'papers', 'law'];
  if (articleAsk(q) || laws.lawKey(q) || named) return ['law', 'cases', 'papers'];
  return ['papers', 'cases', 'law'];
}
// five of two lists, the first giving `most` when both have enough, either filling what the other leaves
const blend = (a, b, most) => { const x = a.slice(0, Math.max(most, FEW - b.length)); return [...x.slice(0, FEW), ...b.slice(0, FEW - Math.min(FEW, x.length))]; };
// 판례's five: 헌재's and the courts'; those that hold only some of the words when there is nothing else
const rowsOf = (r) => (r && r.rows) || [];
function bestCases(got) {
  const [hj, all] = ['hj', 'court'].map((k) => rowsOf(got[k]).map((r) => [k, r])), of = (l, near) => l.filter(([, r]) => !!r.near === near), whole = blend(of(hj, false), of(all, false), 3);
  return whole.length ? whole : blend(of(hj, true), of(all, true), 3);
}
// … and how many there are, as 판례's own headings count them
function casesCount(got) {
  const whole = (r) => (r && (r.now ?? r.exact ?? r.total)) || 0, some = whole(got.hj) || whole(got.court);
  const part = (k, own, what) => {
    const r = got[k] || {};
    return whole(r) ? `${own} ${countOf(r)}` : r.total && !some ? `비슷한 ${what} ${r.total.toLocaleString()}건` : r.err || r.miss ? `${own.slice(0, 2)} 미확인` : '';   // (said: a source not reached is no 'none')
  };
  return [part('hj', '헌재 결정', '결정'), part('court', '법원 판결', '판결')].filter(Boolean).join(' · ');
}
// a paper that has learned more drawn again in its row — unless the row is being read and its new height would move what is
// under it (false: it stays as it was, and the next drawing shows the fuller one). bare: a title alone, filled in any case
function redraw(c, row, html, bare) {
  const v = c.getBoundingClientRect(), r = row.getBoundingClientRect(), fresh = el('div', '', html).firstElementChild;
  if (r.bottom <= v.top) { keepAnchor(c, () => row.replaceWith(fresh)); return true; }
  row.replaceWith(fresh);
  if (bare || r.bottom >= v.bottom || Math.abs(fresh.getBoundingClientRect().height - r.height) < 1) return true;
  fresh.replaceWith(row);
  return false;
}
/* Each of these fills `at` (out of sight until its turn) and resolves to { n, label, note }: how many rows, the count for the
   head, and what the head says when there are none. count(t): a count that changed later. free(): rows may still be added.
   lost: some of it could not be had (lost(): found out later). reads(null): the words are meant as typed. */
async function papersInto(at, q, { live, free, count, few = FEW, again, lost, reads }) {
  const a = await paperAsk(q, live);
  if (!a) return { n: 0 };
  const { f, v } = a;
  // (the question's own papers, then similar ones. Looked at, not taken: 논문 lists them in its own order — and what it has
  // listed already is among them)
  const best = () => [...v.shown.filter((r) => !ppSearchHidden(r)), ...v.avail(ppSearchHidden)].sort(v.cmp).slice(0, few), own = (r) => !v.lv(r);
  // (none of its own, or only a few, while sources are still answering: waited for — a row that comes later is not put in above
  // what is being read under it, so one that did not wait would stand alone under '12편')
  const short = () => live() && v.waiting && best().filter(own).length < few;
  if (short()) await new Promise((ok) => {
    let t = 0;
    const end = () => { f.hear.delete(h); clearTimeout(t); ok(); }, h = () => { if (f.offer === null) reads(null); if (!short()) end(); else if (best().length) t ||= setTimeout(end, REST); };
    f.hear.add(h); h();
  });
  const shown = new Map(), html = (r) => { shown.set(r, r.ver); return ppRow(r, shelfTitles(), () => null, 'ARTICLE', q, true); };
  const rows = (l, line) => l.map((r) => (own(r) || line ? '' : (line = `<div class="pp-div">${esc(v.label(v.g(r)))}</div>`)) + html(r)).join('');   // (line: the one over the similar ones is there)
  at.classList.add('kci-list');
  // (asked again as it was meant: said, as in 논문)
  paperLinks();   // (where each can be read, as 논문 knows it. After the papers have come: the list is long, and on a phone's line it held them up)
  keepAnchor($('.content'), () => { at.innerHTML = (v.fixed ? `<p class="pp-split pp-fix">${esc(v.fixed.text)}</p>` : '') + rows(best()); });
  at.onclick = (e) => { ppPress(e.target, f); };
  let files = S.index.files;
  at._refreshShelf = () => { if (files !== S.index.files) { files = S.index.files; syncPaperShelf(at, f.pool.recs); } };
  const hear = () => {
    if (!(live.quiet || live)() || !at.isConnected || at._hear !== hear) { f.hear.delete(hear); return; }   // (or drawn anew since)
    count(v.countLine(ppSearchHidden)); if (noIndex(v) && !v.waiting) lost();
    if (!shown.size) { if (best().length) { f.hear.delete(hear); again(); } return; }   // (none could be shown when it was drawn: drawn anew)
    for (const [r, ver] of shown) if (r.ver !== ver) { const row = $(`[data-row="${r.n}"]`, at); if (row && !redraw($('.content'), row, html(r), !$('.pp-by, .pp-when', row))) shown.set(r, ver); }
    const late = free() ? best().filter((r) => !shown.has(r)) : [];
    if (late.length) keepAnchor($('.content'), () => add(late));
  };
  // (the question's own go above the line, the last similar ones giving way; similar ones fill what is left)
  const add = (late) => {
    const was = [...shown.keys()], line = $('.pp-div', at), more = rows(late.filter(own).slice(0, few - was.filter(own).length));
    if (line) line.insertAdjacentHTML('beforebegin', more); else at.insertAdjacentHTML('beforeend', more);
    for (const r of was.reverse()) if (shown.size > few && !own(r)) { shown.delete(r); $(`[data-row="${r.n}"]`, at)?.remove(); }
    if (line && !line.nextElementSibling) line.remove();
    else at.insertAdjacentHTML('beforeend', rows(late.filter((r) => !own(r)).slice(0, few - shown.size), line));
  };
  at._hear = hear; f.hear.add(hear); (at._read ||= []).push(() => { f.hear.add(hear); hear(); });   // (put back by a step in the history: it hears on)
  // (fixed: a word misspelt, as it was read — not a footnote read as its paper, nor the same words over other years)
  const x = v.fixed, fixed = x && !x.author && !x.year && !q.includes(x.to) ? x : null;
  return { n: shown.size, label: v.countLine(ppSearchHidden), note: ppWhyNone(v), lost: noIndex(v), fixed };
}
async function casesInto(at, q, { live, count, seen, lost, said = '' }) {
  const one = oneCase(q);
  if (one && one.shape) return { n: 0, none: '그런 사건번호의 결정이 없습니다' };
  if (one) {
    at.className = 'of-card';
    await (one.cno ? caseCard(at, one.cno, live, q) : courtCard(at, one.court, live, null, q));
    return { n: 1 };
  }
  const { secs } = await caseAsks(q), got = {}, both = secs.filter(([k]) => k === 'hj' || k === 'court');
  const any = () => Object.values(got).some((r) => r.total), down = () => Object.entries(got).find(([, r]) => r.err);
  // (헌재's and the courts' answer apart: one that has come is shown after 2.5 s, the other said to be on its way)
  const each = both.map(([k, , page]) => page(1).then((r) => { got[k] = r; }, (e) => { got[k] = { err: e }; })), all = Promise.all(each);
  await Promise.race([all, Promise.all([Promise.race(each), wait(2500 - REST)]).then(() => wait(REST))]);
  if (!any()) await all;
  if (!live()) return { n: 0 };
  const miss = down(), due = () => both.filter(([k]) => !got[k]).map(([k]) => k), wanted = due();
  const label = () => [casesCount(got), ...due().map((k) => (k === 'hj' ? '헌재 결정' : '법원 판결') + ' 검색 중')].filter(Boolean).join(' · ');
  // (rows being read keep their place: the other court's come under them)
  const own = { hj: '[data-case-open]', court: '[data-court-open]' }, html = (l) => l.map(([k, r]) => lawRow[k](r)).join('');
  const draw = () => keepAnchor($('.content'), () => {
    const rows = bestCases(got);
    if (seen(at) && at.querySelector('.lrow')) at.insertAdjacentHTML('beforeend', html(rows.filter(([k]) => !at.querySelector(own[k]))));
    else at.innerHTML = (rows.length ? said : '') + html(rows);
    courtSnips(at, q, live, drop);
  });
  // (judgments that turn out not to hold the word: the next ones in their place — of a page all gone, the next page's)
  let page = 1;
  const drop = async (xs) => {
    const c = got.court, ref = (x) => x.dataset.courtOpen, gone = new Set(xs.map(ref));
    c.rows = c.rows.filter((r) => !gone.has(refOf(r))); c.total -= xs.length; c.exact -= xs.length;
    xs.forEach(dropRow);
    if (!c.rows.length && c.total && page < 3) c.rows = rowsOf(await secs.find(([k]) => k === 'court')[2](++page).catch(() => null));
    if (!live()) return;
    const on = new Set([...at.querySelectorAll('.pq-row')].map(ref));
    at.insertAdjacentHTML('beforeend', bestCases(got).filter(([k, r]) => k === 'court' && !on.has(refOf(r))).map(([, r]) => lawRow.court(r)).join(''));
    courtSnips(at, q, live, drop); count(label());
    if (!at.querySelector('.lrow')) { at.innerHTML = ''; slotState(at.closest('section'), 0, '없음'); }
  };
  const n = bestCases(got).length, part = () => !!down() || Object.values(got).some((r) => r.miss === 'part');
  draw();
  // (what came later, or did not come)
  all.then(() => {
    if (!live() || !n) return;
    count(label()); if (part()) lost();
    if (bestCases(got).some(([k]) => wanted.includes(k))) draw();
  });
  return { n, get label() { return label(); }, get lost() { return part(); }, note: miss ? secTrouble(miss[0], miss[1].err) : got.court && got.court.common ? COMMON : '' };
}
async function lawsInto(at, q, { live, named, said = '' }) {
  if (caseLike(q) || oneCase(q)) return { n: 0 };
  const art = articleAsk(q);
  if (art) { at.className = 'of-card slot-art'; await theArticle(at, art, q, live); return { n: 1 }; }
  const own = (await named)?.name;
  let miss = null;   // (the index of names, or 법제처, not reached: said, never 'none')
  const [names, defs] = await Promise.all([laws.lawNames(q, 30, research.PREFER).catch((e) => { miss = e; return []; }), own ? [] : Promise.race([laws.defines(q).catch(() => []), wait(1200).then(() => [])])]);
  if (own) { const i = names.findIndex((x) => laws.sameLaw(x.name, own)); names.unshift(...(i < 0 ? [{ name: own }] : names.splice(i, 1))); }   // (the law asked for heads the laws whose names hold its own)
  if (!own && !names.length && !defs.length) { const { on, arts } = await titled(q); defs.push(...arts); if (on) names.push(on); }
  const found = names.length || defs.length ? [] : await officialLaws(q).catch((e) => { miss = e; return []; });
  const rows = found.length ? found : blend(defs.map(defRow), names.map(lawNameRow), 2), n = found.length || names.length + defs.length;
  at.innerHTML = (rows.length ? said : '') + rows.slice(0, FEW).join('');
  return { n, label: names.length >= 30 ? '30개+' : `${n}개`, note: !n && miss && secTrouble('expc', miss) };   // (the same '+' the papers count and the laws' own screen use: a count known only up to here)
}
/* The sections stand in place from the start, one line each: the first in the wide column, the other two beside it (on a
   narrow screen all three in one). A section is drawn when it has answered and those above it in its column have too (or
   HOLD, for the first LEAD, has passed): it is always added under what is being read. One slower than that, with a section
   already read under it, waits behind 보기 — never pushed in above. */
async function allView(box, q, live, commit, early = null) {
  if (paperRef(q) || paperLinkText(q)) { paperAddress(box, q, live); commit(); return; }
  const read = naming.hangulize(q);   // (판례 and 법령 are written in Hangul; 논문 looks for both)
  // (the names of the laws still on their way: the order by what can only be one)
  const named = laws.lawOf(read).catch(() => null), first = await Promise.race([named, wait(400).then(() => laws.lawLike(read))]);
  if (!live()) return;
  const into = { papers: papersInto, cases: casesInto, law: lawsInto }, c = $('.content');
  const one = !!oneCase(read);   // (a case by its number: over both columns, the papers on it under it in the wide one)
  // (a case number or an article: 판례 or 법령 is what was asked — the papers on it are a side, asked on a tap: never a
  //  '검색 중' left running under an answer that has come)
  const exact = !!(one || articleAsk(read));
  box.classList.add('of-res'); box.classList.toggle('of-one', one);
  box.innerHTML = kindsFor(read, first).map((k) => lawSec(k, TITLE[k])).join('');
  box.addEventListener('click', (e) => { const b = e.target.closest('.of-all'); if (b) { if (b.dataset.of === 'papers') { S.pk = 'ARTICLE'; S.ks = 'rel'; S.nar = null; } srcGo(b.dataset.of, b.dataset.q || q); } });   // (논문: the kind and the order shown here, all years)
  if (early) early(); else setTimeout(commit, HOLD + 100);
  const secs = [...box.children], drawn = new Set();
  const seen = (sec) => { const r = sec.getBoundingClientRect(), v = c.getBoundingClientRect(); return r.height > 0 && r.bottom > v.top && r.top < v.bottom; };
  const two = roomy(), place = colsOf(secs.map((s) => s.dataset.sec), two && !one), cols = [0, 1].map(() => { let next; const other = new Promise((ok) => { next = ok; }); return { above: Promise.resolve(), hold: null, other, next }; });
  const bare = new Set();   // (those with nothing to show, and nothing left unasked)
  // (meant: what 논문 read a misspelt question as, or null. unread: those with nothing for the words as typed, asked again when 논문 reads them only later)
  let none = '', meant = null, told; const unread = [];
  secs.forEach((sec, i) => {
    const kind = sec.dataset.sec, at = $('.law-list', sec), count = (t) => { if (drawn.has(sec)) setText($('.sec-n', sec), t.replace(/ · /g, '\u00a0· ')); }, mine = cols[place[i]];
    const free = () => !secs.some((x, k) => k > i && place[k] === place[i] && drawn.has(x) && seen(x));
    sec.insertAdjacentHTML('beforeend', `<button type="button" class="of-all" data-of="${kind}" aria-label="${TITLE[kind]} 모두 보기">모두 보기</button>`);
    at.hidden = true;
    const ask = (x, said) => into[kind](at, x, { live, free, count, seen, named, said, again, lost: () => { if (drawn.has(sec) && !$('.ask-again', sec)) slotAgain(sec, again); }, reads: (x) => told(x), few: two && i === (one ? 1 : 0) ? MORE : FEW }).catch(() => ({ n: 0, note: '불러오지 못했습니다' }));
    let wanted = false;   // (asked for by a press: opened where it is, however its answer comes)
    const again = (pressed) => { wanted ||= pressed; at.hidden = !drawn.has(sec); return start().then(put); };
    const start = async () => {
      if (kind === 'papers') {
        meant = new Promise((ok) => { told = ok; });
        const r = await ask(q); told(r.fixed);
        if (r.fixed) for (const f of unread.splice(0)) f();
        return r;
      }
      const r = await ask(read);
      if (r.n || r.note || r.none) return r;
      const x = await meant;
      if (!x) unread.push(again);
      if (!x || !live()) return r;
      $('.of-all', sec).dataset.q = x.to;   // (국가베상: none, and 논문 read it as 국가배상 — asked so once, and said)
      return ask(x.to, `<p class="pp-split pp-fix">${esc(x.text)}</p>`);
    };
    const put = (r) => {
      if (!live() || !sec.isConnected) return;
      const late = r.n && !wanted && !drawn.has(sec) && !free();
      keepAnchor(c, () => {
        at.hidden = false;
        if (r.n) { drawn.add(sec); count(r.label || ''); }
        slotState(sec, r.n, r.note || r.none || '없음');
        if (late) slotFold(sec, r.label || '');
        const all = $('.of-all', sec); if (all) all.hidden = !(r.n > 1);   // (one result or none: the kind's own screen has nothing more to show)
        if (r.lost || (!r.n && r.note && r.note !== COMMON)) slotAgain(sec, again);
        if (r.none) none = r.none;
        if (r.n || r.note) bare.delete(sec); else bare.add(sec);
        if (bare.size === secs.length) box.innerHTML = `<p class="none law-empty">${none || '검색 결과가 없습니다 · 낱말을 바꾸거나 줄여 보세요'}</p>${none ? '' : elsewhereRow(q)}`;   // (nothing anywhere, every source asked: said once, not three times)
      });
      if (!i) commit();
    };
    if (exact && kind === 'papers') {   // (asked when its 보기 is pressed; until then one quiet line, no '검색 중' over the answer)
      bare.add(sec); slotState(sec, 1);
      slotFold(sec, '', () => { if (!live() || !sec.isConnected) return; wanted = true; sec.classList.add('is-wait'); setText($('.slot-st', sec), '검색 중'); start().then(put); });
      return;
    }
    // (논문 about an article: more of their index is read for it than for words, so its cases go first; not 법제처's text, which may take long)
    const got = start(), turn = Promise.race([mine.above, ...(mine.hold ? [mine.hold] : [])]);
    mine.above = Promise.all([mine.above, got]);
    if (mine.hold) got.then(mine.next);
    mine.hold ||= Promise.race([Promise.all([got, wait(HOLD)]), mine.other.then(() => wait(LEAD))]);
    Promise.all([got, turn]).then(([r]) => put(r));
  });
}
export { kindsFor, blend, bestCases, casesCount, redraw, allView };
