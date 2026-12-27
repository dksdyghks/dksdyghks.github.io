// 책장 (app.js's part): 헌재 결정, and the 판례 and 법령 screens
import * as api from './api.js';
import { OPEN } from './research.js';
import * as terms from './terms.js';
import { naming, cases, laws, papers, research, moleg, rules, precq, hjq, kciq, $, unbroken, esc, el, unreached, offline, S, isSrc } from './app.js';
import { watchOf, watchCounts, watchToggle, watchSeen, watchBtn } from './app-prefs.js';
import { setText, setAttr, patchList, labnext } from './app-draw.js';
import { showEvidence } from './app-memos.js';
import { fileRow } from './app-shelf.js';
import { snipsHtml, pageHits } from './app-search.js';
import { shelfTitles } from './app-paper-sheet.js';
import { histDate, histSec, lawWhole } from './app-law-history.js';
import { billLine, courtCard, lawLinkCard, courtSheet, lawGo, caseSheet } from './app-bills.js';
import { linkByl, copyText } from './app-tables.js';
import { lazyThumbs } from './app-list.js';
import { upload } from './app-upload.js';
import { downNote } from './app-settings.js';
import { finePointer, paperRef, worded } from './app-papers-find.js';
import { favShow } from './app-favs.js';
import { artCardFav, artRowFav, caseCardFav, caseRowFav, dropRow } from './app-law-favs.js';
import { allView } from './app-find-all.js';
import { allHome, ownFirst, searchHome } from './app-search-home.js';
import { start as freshStart } from './fresh.js';
import { srcHead, paintSteps } from './app-steps.js';
import { theBox, boxWait } from './app-head.js';
import { fileOfCase, isOfCase } from './app-paper-info.js';
import { hereLine, isStep, nav, navNow, sameNav, noteScroll, sheet, closeSheet, toast } from './app-ui.js';
/* ---------- 헌재 결정: a card in 찾기, and the decision in a sheet ---------- */
async function caseCard(box, no, live, typed = '') {
  const head = `<h2 class="sec-h">헌재 결정</h2>${hereLine(lawView() && fileOfCase({ no }))}`;
  // (a citation typed or pasted with its day — 헌재 2006. 3. 30. 2005헌마19 — whose day is not the court's: said, under the card)
  const tm = /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?/.exec(String(typed || '').split(/\d{2,4}\s*헌/)[0] || '');
  const said = tm ? `${tm[1]}. ${Number(tm[2])}. ${Number(tm[3])}.` : '';
  const dayNote = (d) => (said && d && d.date && d.date !== said ? `<p class="none cs-day">입력한 날짜(${esc(said)})와 다릅니다 · 선고일 ${esc(d.date)}</p>` : '');
  // (cited in full — 헌재 2014. 12. 19. 2013헌다1, 판례집 26-2하, 1 — once its 판례집 book is read; marked until then: citeHtml)
  const card = (d) => `${head}${caseCardFav(`<button type="button" class="case-card" data-case-open="${esc(no)}"><b>${esc(d.name || no)}</b><span>${cases.citeHtml(d)}${d.result ? `\u00a0·\u00a0<em class="cn-res${cases.struck(d.result) ? ' cn-hot' : ''}">${esc(d.result)}</em>` : ''}</span>${d.order || d.points || (d.says || []).length ? `<em>${esc(d.order ? cases.orderLine(d.order) : (d.points || d.says[0].title).split('\n')[0])}</em>` : ''}</button>`, d)}${dayNote(d)}`;
  box.innerHTML = head + '<p class="none">헌법재판소 판례정보에서 검색 중…</p>';
  // (the index's line at once; the court's own, when it answers, in its place)
  let own = null, told = false;
  const mine = hjq.decision(no).then((r) => { own = r; if (r && !told && live()) box.innerHTML = card(r); return !!r; }, () => false);
  const court = (async () => { try {
    const d = await cases.decision(no, (pre) => { if (live() && !own) box.innerHTML = card(pre); }); told = !!d;
    if (!d) await mine;   // (none, or not reached: said once the index has none either)
    if (!live()) return;
    if (d) { const again = () => { if (live() && box.isConnected) box.innerHTML = card(d); }; box.innerHTML = card(d); cases.book(d).then(again, () => {}); cases.headingOf(no)?.then(again); }
    // not in the court's data: what is known of it, and the sheet with the ways to read it elsewhere
    else if (!own) box.innerHTML = head + `<button type="button" class="case-card" data-case-open="${esc(no)}"><b>헌재 ${esc(no)}</b><span>${esc(cases.missingLine(no))}</span><em>국가법령정보센터·헌재 판례검색에서 보기 ›</em></button>`;
  } catch (e) {
    await mine;
    if (live() && !own) { box.innerHTML = head + `<p class="cs-wait">${offline(e) ? unreached('결정을 검색해 보여 드립니다', '검색해 보세요') : '지금은 헌법재판소 판례정보에 닿지 않습니다'}</p>`; cases.askAgain(box, () => caseCard(box, no, live, typed)); }
  } })();
  await Promise.race([court, mine.then((there) => there || court)]);   // (a card to read is there)
}
/* ---------- 판례 and 법령: two screens, each with its own search (전체, app-find-all.js, is drawn in the same frame) ----------
   판례 (kind 'cases'): 헌재 결정 and the courts' judgments, by case number, words, an article (the cases on it) or a law's name;
   and, for words or a law's name, 법제처's 법령해석례.
   법령 (kind 'law'): every law's articles, by its name or an article — the text, how an article came to read so (연혁), the
   coming amendments, the bills before the Assembly, 법제처's interpretations of the article, the shelf's papers that cite it —
   and, one tap away, its cases in 판례; for words or a law's name, the 행정규칙 and 자치법규 by their names too. A case number
   asked of 법령 goes, on Enter, to 판례, which answers it.
   Each first screen: 추천 and 즐겨찾기, and what the kind has of its own (app-search-home.js). */
const lawView = (k = S.view.kind) => k === 'law' || k === 'cases' || k === 'all';
const lawQ = () => (S.view.kind === 'cases' ? S.cq : S.view.kind === 'all' ? S.aq : S.lq) || '';
const setLawQ = (v) => { if (S.view.kind === 'cases') S.cq = v; else if (S.view.kind === 'all') S.aq = v; else { S.lq = v; S.lold = null; } };   // (typed: no citation's old text behind it)
// a citation pasted from a paper or a footnote ('대법원 2006. 3. 16. 선고 2006두330 판결', '헌재 2004. 10. 21. 2004헌마554등
// 결정'): the one case it names (several different numbers are words to look for, not one case)
// Offer one shortcut only when every citation identifies the same decision.
const one = (xs) => xs.length && xs.every(x => x.no === xs[0].no && x.court === xs[0].court && x.date === xs[0].date) ? xs[0] : null;
const citedCase = (q) => {
  const decisions = cases.scanCases(q), judgments = laws.scanCourtCases(q);
  if (decisions.length && judgments.length) return null;
  const c = one(decisions), k = one(judgments);
  return c ? { cno:c.no } : k ? { court:{ no:k.no, court:k.court || '', ...(k.date?{date:k.date}:{}) } } : null;
};
// an article asked: today's, or as it stood before ('구 지방자치법 제22조': was says so)
const articleAsk = (q) => laws.articleQuery(q) || laws.oldArticleQuery?.(q) || null;
// the cases on it: only those on the old article, when its law is known by the same name still (an old name has its own map:
// laws.oldLaw) — and never the digest's holdings for an old 헌법: they are filed under today's articles
const oldOnly = (a) => !!a.was && !laws.oldLaw(a.law), inDigest = (a) => !!laws.LAWS[a.law] && !(a.was && a.law === '헌법');
// an article with words after it ('행정소송법 제12조 인근주민'): { art, of: the article as typed, rest }
const articleWords = (q) => { const m = /^(.*?조(?:\s*의\s*\d+)?(?:\s*제?\s*\d+\s*항)?)\s+(\D.*)$/.exec(q.trim()), art = m && articleAsk(m[1]); return art ? { art, of: m[1], rest: m[2] } : null; };
const caseLike = (q) => !!(cases.caseQuery(q) || laws.courtQuery(q) || (!articleAsk(q) && citedCase(q)));
// words that end as a law's name does ('위임입법', '시정명령' do too, and name none)
const asLaw = (q) => { const t = String(q || '').replace(/\s+/g, ''); return /(?:법|법률|령|규칙|규정)$/.test(t) && !/(?:헌법|입법|불법|명령|대통령)$/.test(t); };
// a question that reads as a law (its name, an article) rather than a case or plain words
const lawish = (q) => !caseLike(q) && !!(articleAsk(q) || laws.lawKey(q) || asLaw(q));
// the screen that answers what the other could not: a case number asked of 법령 → 판례 (판례 answers everything it is asked)
const otherKind = (kind, q) => (q && kind === 'law' && caseLike(q) ? 'cases' : '');
const unhash = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
// asked of 전체, 판례 or 법령 by the box in the head (srcHead). It returns a paper's own number or DOI, taken out of the address it
// was pasted in: that stands in the box from then on
function askLaw(typed, how) {
  const kind = S.view.kind, ref = kind === 'all' && paperRef(typed), q = laws.settledAsk(ref || typed), other = how === 'typing' ? '' : otherKind(kind, q);
  if (other) { lawGo(q, other); return; }   // (asked of the screen that does not answer it: to the one that does)
  if (how === 'typing' && q === lawQ().trim()) return;
  noteScroll(); $('.content').scrollTop = 0; setLawQ(q); srcHead(); renderLaw($('.content'), how === 'push'); nav(how);
  return ref || undefined;
}
// 검색's own measures (.src-mode) and those it shares with 메모 (.law-mode): on once the screen that has them is put in
function syncFind() {
  const main = $('.main'), c = $('.content'); if (!main || c?._staged) return;
  const src = isSrc(S.view.kind);
  if (lawView() && c?.children.length && !c.querySelector(':scope > .law-cols:not([hidden], .is-stale)')) return;   // (not on screen yet: swap sets it)
  main.classList.toggle('src-mode', src); main.classList.toggle('law-mode', src);
}
/* The one frame of 자료 검색, for 전체 · 논문 · 판례 · 법령, under the box in the head: what was asked and what is told of the
   answer (.law-side: the question, its numbers) beside the answer itself (.law-body) — on a narrow screen, above it. */
const frameHtml = (kind) => `<div class="law-cols" data-mode="${kind}"><div class="law-side"><h1 class="law-q" hidden></h1><div class="law-told"></div></div><div class="law-body${kind === 'papers' ? ' pp-body' : ''}"></div></div>`;
// what was asked, a heading for those who hear the page (the box shows it); a journal's, which no box holds, stands to be read (cls); a first screen has none
function setAsked(cols, q, cls = 'law-q') {
  const h = $('h1', cols), told = $('.law-told', cols);
  cols.classList.toggle('at-home', !q);
  if (h._q === q && h.className === cls) return;
  h._q = q; h.textContent = q; h.hidden = !q; h.className = cls;
  told.classList.remove('is-stale'); told.textContent = ''; told.onclick = told.onchange = null;
}
// the answer there is on its way out: what was said of it is dimmed with it
const staleAsked = (cols) => { for (const x of cols.querySelectorAll('h1, .law-told')) x.classList.add('is-stale'); };
// a keyboard at hand, and nothing asked: ready to type
const readyBox = () => { if (finePointer()) theBox()?.focus({ preventScroll: true }); };
/* A screen's frame (전체 · 판례 · 법령) made apart from the screen shown, and put in its
   place in one frame once it has something to show (stage → swap): what was there stays, dimmed, until then — no frame of
   an empty screen between the two. */
function stage(c, nodes) {
  if (c._staged) for (const x of c._staged) if (!nodes.includes(x)) x.remove();   // (an earlier screen still on its way: given up)
  for (const x of c.children) if (!nodes.includes(x)) x.classList.add('is-stale');
  setAttr(c, 'aria-busy', 'true'); boxWait(true);
  for (const n of nodes) { n.hidden = true; c.appendChild(n); }
  c._staged = nodes; c._html = null; c._first = undefined;
}
function swap(c, nodes) {
  if (!c._staged || (nodes && c._staged !== nodes)) return false;
  const ns = c._staged;
  for (const x of [...c.children]) if (!ns.includes(x)) x.remove();
  for (const n of ns) n.hidden = false;
  c._staged = null; setAttr(c, 'aria-busy', null);
  syncFind();
  c.scrollTop = 0;   // (a new screen starts at its top; scrollBackTo takes it back to where it was left, if anywhere)
  return true;
}
// the frame shown for this screen, or the one on its way (fresh: just made, not in the page yet)
function lawFrame(c) {
  const kind = S.view.kind, have = [...c.children].find((x) => x.dataset.mode === kind && !x.classList.contains('is-stale'));
  const cols = have || el('div', '', frameHtml(kind)).firstElementChild;
  return { cols, body: $('.law-body', cols), fresh: !have };
}
const shortLaw = (law) => (law === '대한민국헌법' ? '헌법' : law);
/* The last answers as they were left — the pages read, the sections and folds opened. A step in the history puts one back in
   one frame, where it was being read, instead of asking it again; one with a part still on its way, not reached, or come while
   another screen was shown (_missed), is asked. (법제처 out of reach alone: put back — it seldom answers the next moment; so are cases a 전부개정
   does not part yet: all of them are there.) */
const lists = new Map();
const UNDONE = /(?:불러오는|검색) 중|중…|닿지 않|불러오지 못|연결되면|(?<!결론 )미확인/;
const leftList = (key) => { const b = isStep() && lists.get(key); return b && !b._missed && b.querySelector('.lrow, .law-card, .case-card, .is-empty') && !b.querySelector('.is-wait') && !UNDONE.test(b.textContent.replace(/법제처 자료에 닿지 않/g, '')) ? b : null; };
function goOnReading(box) {   // (the rows whose text was not read yet; the shelf, the bookmarks and the watched articles as they are now)
  for (const l of box.querySelectorAll('.law-list')) { l._refreshShelf?.(); for (const f of l._read || []) f(); }
  if (box.querySelector('[data-fav]')) favShow(true);
  for (const b of box.querySelectorAll('.lc-watch')) b._paint?.();
}
// the answer asked for: the menu, the question, and, of an article opened from a citation of its old text, which text that was
// (the same article asked by itself is another answer)
const lawKey = () => { const q = lawQ().trim(); return `${S.view.kind}\u0001${q}${S.view.kind === 'law' && S.lold && S.lold.q === q ? JSON.stringify(S.lold) : ''}`; };
const lawDrawn = (body) => body._want === lawKey();
async function renderLaw(cIn, force = false) {
  const mode = S.view.kind, q = lawQ().trim(), key = lawKey();
  const fr = lawFrame(cIn), c = fr.body;
  if (!force && lawDrawn(c)) return;   // (on screen or on its way: asked again only by Enter)
  c._want = key;
  const live = () => !S.q && lawKey() === key;
  // a new frame (another screen was shown): made beside it and put in its place when its body is ready; the same frame (a
  // new question): the last answer stays, dimmed, until the new one is
  // (a frame still on its way — made for a question asked a moment ago and not yet shown — is this question's now: it is put in
  // place when this one is ready, else it would stay hidden behind the dimmed last screen for good)
  const nodes = fr.fresh ? [fr.cols] : cIn._staged?.includes(fr.cols) ? cIn._staged : null;
  if (fr.fresh) { if (cIn.children.length) stage(cIn, nodes); else cIn.append(fr.cols); if (!q) readyBox(); }
  if (mode !== 'all') downNote(fr.cols, mode);   // (전체: each section says for itself what it could not reach)
  const show = () => { boxWait(false); setAttr(fr.cols, 'aria-busy', null); setAsked(fr.cols, q); if (nodes) swap(cIn, nodes); paintSteps(); };
  if (!worded(q)) {
    // the first screen: drawn at once from what is at hand
    laws.lawIndex();   // the names offered while typing, ready before the first letter
    freshStart();
    if (!live() || c._want !== key) return;
    setAsked(fr.cols, '');
    const alive = () => live() && c._want === key;
    let home = null;
    if (mode === 'all') await allHome(c, alive);
    else {   // (판례: 헌법재판소 · 법원 are shown once they have come, or 200 ms)
      home = await searchHome(c, mode, alive);
      if (home && mode === 'cases') await cnReady($('.hm-own', home), nodes ? 200 : 0);
    }
    if (alive()) { show(); if (home) ownFirst(home); }
    return;
  }
  const left = leftList(key);
  if (left) {
    c.replaceChildren(left); left.hidden = false; left.classList.remove('is-stale');
    show(); if (mode !== 'all') tellSecs(fr.cols, left, live)(); goOnReading(left, live);
    cIn._left = true;
    return;
  }
  const box = el('div', 'law-res'), tell = mode === 'all' ? null : tellSecs(fr.cols, box, live);
  // (asked by each part before it is put in: one that comes after the screen was left is missing. quiet: by what only goes on later)
  const part = Object.assign(() => live() || !(box._missed = true), { quiet: live });
  const was = [...c.children];
  let done = false;
  const commit = () => {
    if (done || !live() || c._want !== key) return;
    done = true;
    for (const x of was) x.remove();
    if (box.hidden) box.hidden = false;
    show();
    tell?.();   // (in the same frame: the line over the answer never comes and goes)
  };
  if (was.length) { for (const x of was) x.classList.add('is-stale'); box.hidden = true; staleAsked(fr.cols); setAttr(fr.cols, 'aria-busy', 'true'); boxWait(true); }
  c.appendChild(box);
  lists.delete(key); lists.set(key, box); if (lists.size > 12) lists.delete(lists.keys().next().value);
  if (!was.length && !cIn._staged) setAsked(fr.cols, q);   // (nothing else on screen: its question at once)
  if (!was.length && !nodes) done = true;
  /* From a first screen there is no answer to leave up while the new one is made: the frame of the answer stands as soon as it
     is drawn (its sections say 검색 중), so the box moves at the press, not a second later under the reader's eyes. */
  const early = was.some((x) => x.matches('.law-home')) ? commit : null;
  setTimeout(commit, mode === 'cases' ? LEAD_WAIT + 100 : 2500);   // (whatever has come by then: a slow source does not keep the last answer up; 판례 waits for its first section — casesView)
  // (판례 and 법령 are written in Hangul: 國家賠償 asks 국가배상. 전체 reads it so for those two; 논문 looks for both)
  ({ cases: casesView, law: lawsView, all: allView })[mode](box, mode === 'all' ? q : naming.hangulize(q), part, commit, early);
}
/* Beside an answer of 판례 or 법령: its sections that hold something, each with its count — a tap goes to one (and opens one
   that waits folded). The two courts' stand in it from the first, their counts (0 where there is none) as they come: on a
   narrow screen the line is over the answer, and nothing moves for it. The others join as the answer grows; an answer of one
   section says it in its own head. (A line that comes late all the same leaves what is being read where it is, and stays.) */
function tellSecs(cols, box, live) {
  let due = 0, read = false;
  const draw = () => {
    due = 0;
    const told = $('.law-told', box) || $('.law-told', cols);   // (법령: a place of its own by the text — lawsView)
    if (!live() || !box.isConnected) { seen.disconnect(); return; }
    if (box.hidden || told.classList.contains('is-stale')) return;
    const secs = [...box.children].filter((s) => s.matches('section') && !s.hidden && !s.matches('[data-tap].is-folded, :not([data-sec="hj"], [data-sec="court"]):is(.is-empty, .is-wait:not(:has(.lrow)))') && $('.sec-h', s));
    const id = (s) => s.dataset.sec || s.className.split(' ')[0];
    const line = (s) => {
      const h = $('.sec-h', s).cloneNode(true), n = (/\d[\d,]*/.exec([...s.querySelectorAll('.sec-n')].map((x) => x.textContent).join(' ')) || [$('.slot-st', s)?.textContent === NONE ? '0' : ''])[0];
      for (const x of h.querySelectorAll('small, .sec-n, .slot-st, button, .cs-nar')) x.remove();
      return `<button type="button" data-at="${esc(id(s))}"><span>${esc(h.textContent.trim())}</span>${n ? ` <em>${n}</em>` : ''}</button>`;
    };
    const html = secs.length > (told.firstChild ? 0 : 1) ? `<div class="law-idx" role="group" aria-label="바로 가기">${secs.map(line).join('')}</div>` : '';
    if (told._html !== html || !told.firstChild !== !html) {
      const y = box.getBoundingClientRect().top;
      told._html = html; told.innerHTML = html;
      const d = read ? box.getBoundingClientRect().top - y : 0;
      if (d && $('.content').scrollTop) $('.content').scrollTop += d;   // (nothing scrolled yet: the counts stay in sight)
    }
    read ||= !!box.getClientRects().length && !!box.querySelector('.lrow, .row, .law-card');   // (a frame still made aside is not read)
    told.onclick = (e) => {
      const b = e.target.closest('[data-at]'), s = b && [...box.children].find((x) => id(x) === b.dataset.at); if (!s) return;
      if (s.classList.contains('is-folded')) $('.slot-more', s)?.click();
      s.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
  };
  box._seen?.disconnect();   // (an answer put back has one watcher, the new one)
  const seen = box._seen = new MutationObserver(() => { if (!due) due = requestAnimationFrame(draw); });
  seen.observe(box, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  return draw;
}
// 헌법재판소's card and 법원's: the screen waits a moment for them, and each keeps the height it last had (in this browser) while
// it is read, so what is under it does not move when it comes
const CNH = 'shelf.cnH';
function cnReady(home, ms) {
  const cards = home ? [...home.querySelectorAll('.cn-side.on > .cn-card')] : []; if (!cards.length) return Promise.resolve();
  const key = (card) => `${CNH}.${card.parentNode.dataset.cnSide}${card.closest('.cn-one') ? '' : '2'}`, read = (card) => !card.querySelector('.cn-wait');
  let kept = 0;
  for (const card of cards) try { const h = Number(localStorage.getItem(key(card))); if (h > 40 && h < 900) { card.style.minHeight = h + 'px'; kept++; } } catch (e) { /* none kept */ }
  const keep = () => {
    for (const card of cards.filter(read)) try {
      const held = card.style.minHeight; card.style.minHeight = '';
      const h = Math.round(card.getBoundingClientRect().height); card.style.minHeight = held;
      if (h > 40) localStorage.setItem(key(card), String(h));
    } catch (e) { /* this time only */ }
  };
  // ready: nothing in the cards still '불러오는 중' — the day's list under its head too (it comes in two steps). A device that has
  // no height kept for them waits longer the first time (the last screen stays, dimmed): a card that grew from one line to a
  // day's forty decisions under the reader moved the whole screen
  const waiting = () => cards.some((card) => !read(card));
  if (ms && kept < cards.length) ms = Math.max(ms, 2500);
  return new Promise((ok) => {
    const done = () => { mo.disconnect(); clearTimeout(t); for (const card of cards.filter(read)) card.style.minHeight = ''; ok(); setTimeout(keep, 50); };
    const mo = new MutationObserver(() => { if (!waiting()) done(); });
    for (const card of cards) mo.observe(card, { childList: true, subtree: true });
    const t = setTimeout(done, ms);
    if (!waiting()) done();
  });
}
/* the place on screen held still while something above it changes: the first thing seen at the top of the view is measured,
   the change made, and the view scrolled by what that thing moved (Safari has no scroll anchoring of its own) */
function anchorOf(scroller) {   // (what puts the view back once the change is made)
  if (scroller && scroller.isConnected && scroller.scrollTop > 0) {
    const top = scroller.getBoundingClientRect().top;
    for (const e of scroller.querySelectorAll('.slot-h, .sec-h, .lrow, .row, .law-card, .x-go, .bill-line, p')) {
      const r = e.getBoundingClientRect();
      if (r.height && r.bottom > top + 1) return () => { const d = e.isConnected ? e.getBoundingClientRect().top - r.top : 0; if (Math.abs(d) >= 1) scroller.scrollTop += d; };
    }
  }
  return () => {};
}
function keepAnchor(scroller, fn) { const back = anchorOf(scroller); fn(); back(); }
// an article asked by a name its law had before: one quiet line under the head on what became of the name, and that the
// decisions and judgments under both are shown together
function oldNameLine(o) {
  if (!o || !o.now) return '';
  const fin = finalC(o.now), was = `${esc(o.name)}${finalC(o.name) ? '은' : '는'}`;
  const how = o.gone ? `${laws.dateText(String(o.gone).replace(/-/g, '')) || ''} 폐지되었습니다 · 뒤를 이은 법률 ${esc(o.nowText || o.now)}`
    : o.whole ? `${esc(o.date)} 전부개정으로 ${esc(o.now)}${fin ? '이' : '가'} 되었습니다 · 이어받은 조문의 결정과 판결도 함께 검색합니다`
    : `${esc(o.date)} ${esc(o.now)}${fin && fin !== 8 ? '으로' : '로'} 이름이 바뀌었습니다 · 옛 이름과 지금 이름의 결정과 판결을 함께 보여 드립니다`;
  return `<p class="law-note x-old">${was} ${how}</p>`;
}
/* 결정 흐름: above an article's 헌재 decisions, one dot a decision by the year it was decided — 위헌·한정위헌 red, 헌법불합치
   (amber, .nc), 합헌·기각 quiet, 각하 faint, 심리중 an empty ring at the right end — 40 px high, drawn with the first rows. A
   year is a button: a tap goes to that year's first decision in the list (more pages read until it is there). */
const tlKind = (res) => { const t = String(res || ''); return /심리\s*중/.test(t) ? 'no' : /(?:^|[\s,])(?:한정)?위헌(?!소원|확인)/.test(t) && !/^헌법불합치$/.test(t) ? 'un' : /헌법불합치/.test(t) ? 'un nc' : /각하/.test(t) && !/기각|합헌|인용/.test(t) ? 'dis' : 'ok'; };
const tlYear = (d) => Number((/((?:19|20)\d{2})\s*\./.exec(String(d || '')) || [])[1]) || 0;
function csTimeline(rows) {
  const now = new Date(Date.now() + 9 * 3600e3).getUTCFullYear();
  const all = rows.map((x) => ({ no: x.no, name: caseNo(x), y: tlYear(x.date) || now, k: x.date && !x.result ? '' : tlKind(x.result || '심리중'), res: x.result || '심리중', date: x.date || '' })), dots = all.filter((d) => d.k), dark = all.length - dots.length;   // (a decision whose 주문 is not at hand: no dot, and said so)
  if (dots.length < 2 || dots.every((d) => d.k === 'no')) return '';
  const from = Math.min(...dots.map((d) => d.y)), to = Math.max(...dots.map((d) => d.y));
  const rank = { un: 0, 'un nc': 1, ok: 2, dis: 3, no: 4 };
  const cols = [];
  for (let y = from; y <= to; y++) {
    const ds = dots.filter((d) => d.y === y).sort((a, b) => rank[a.k] - rank[b.k]);
    if (!ds.length) { cols.push('<span aria-hidden="true"></span>'); continue; }
    const shown = ds.slice(0, 4), more = ds.length - shown.length;
    cols.push(`<button type="button" class="cs-y" data-tly="${y}" title="${esc(`${y}년 · ${ds.map((d) => `${d.name} ${d.res}`).join(', ')}`)}" aria-label="${y}년 결정 ${ds.length}건">${shown.map((d) => `<i class="${d.k}" data-tln="${esc(d.no)}"></i>`).join('')}${more ? `<i class="ok more" aria-hidden="true" title="외 ${more}건"></i>` : ''}</button>`);
  }
  const n = (k) => dots.filter((d) => d.k === k || (k === 'un' && d.k === 'un nc')).length, un = n('un'), nc = dots.filter((d) => d.k === 'un nc').length;
  const sum = [un ? `위헌·헌법불합치 ${un}건${nc ? `(헌법불합치 ${nc})` : ''}` : '', n('ok') ? `합헌·기각 등 ${n('ok')}건` : '', n('dis') ? `각하 ${n('dis')}건` : '', n('no') ? `심리중 ${n('no')}건` : '', dark ? `결론 미확인 ${dark}건` : ''].filter(Boolean).join(' · ');
  return `<div class="cs-tl" data-tl><div class="cs-timeline" role="group" aria-label="연도별 결정 ${all.length}건: ${esc(sum)}">${cols.join('')}</div><div class="cs-axis"><span>${from}</span><span>${to}</span></div><p class="law-note faint cs-tl-k">${esc(sum)}</p></div>`;
}
// 더 보기 of a list pressed, until its rows have come (4 s at most); false: there is none, or it was not reached
async function moreOf(list) {
  const more = list.querySelector(':scope > .more'); if (!more) return false;
  if (more.onclick) more.click();
  for (const t0 = Date.now(); Date.now() - t0 < 4000 && more.isConnected && !more.onclick;) await new Promise((ok) => setTimeout(ok, 60));
  return !more.isConnected;
}
// a year of the flow tapped: its first decision in the list, read further page by page until it is there
async function tlGo(btn) {
  const sec = btn.closest('section'), list = sec && $('.law-list', sec), y = Number(btn.dataset.tly);
  if (!list) return;
  const want = new Set([...btn.querySelectorAll('[data-tln]')].map((i) => i.dataset.tln));
  const find = () => [...list.querySelectorAll('[data-case-open]')].find((x) => want.has(x.dataset.caseOpen) || tlYear(x.dataset.cdate) === y);
  for (let k = 0; k < 15 && !find(); k++) {
    if (!await moreOf(list)) break;
  }
  const row = find(); if (!row) return;
  row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  row.classList.add('tl-hit'); setTimeout(() => row.classList.remove('tl-hit'), 1600);
  row.focus({ preventScroll: true });
}
// 판례 asked about a law or an article: the law itself one tap away in 법령, at the end of the first section's head
const lawWay = (title, go, q) => `<button type="button" class="x-to" data-lq="${esc(q)}" aria-label="${esc(title)} ${go}">${go} ›</button>`;
// what one screen was asked that the other answers (typed, not yet sent there by Enter; or a link from before the two were apart)
const crossCard = (title, why, attr, q, go) => `<div class="law-card x-card"><div class="lc-h"><b>${esc(title)}</b></div><p class="law-note">${esc(why)}</p><div class="lc-acts"><button type="button" class="btn small" ${attr}="${esc(q)}">${esc(go)} ›</button></div></div>`;
// 판례: what was asked, in 헌재's records and the courts' judgments
const LEAD_WAIT = 4000;
// what 판례 asks for a question that names no one case: its sections in order, [kind, title, ask(page, only), tap] (전체 asks some of
// them; tap: asked only when it is opened). flow: a list with the decisions' flow by year above it
const flow = (ask) => async (pg, only) => { const r = await ask(pg, only); return pg === 1 && !only ? { ...r, timeline: csTimeline(r.all) } : r; };
// (its rows quote the court's digest: whose it is stands by the name, as 법제처's does)
const hjTitle = (words = '') => `헌재 결정 <small>${words && esc(words) + ' ·\u00a0'}헌법재판소 판례정보</small>`;
async function caseAsks(q) {
  const within = articleAsk(q) ? null : articleWords(q), art = within ? within.art : articleAsk(q);
  let unknown = false, secs, head = '', way = '', none = '판례 검색 결과가 없습니다 · 낱말을 바꾸거나 줄여 보세요';
  if (art) {
    // the cases on one article: 헌재's by the index (hjq.byArticle) — with, for a statute's, those only the court's own list has, which
    // is asked beside it: pending ones, the 지정재판부's — and the courts' judgments that name it in their 참조조문
    const own = inDigest(art), old = oldOnly(art), former = art.law === '헌법' && old;
    const no = `${laws.artLabel(art)}${art.para ? ` 제${art.para}항` : ''}`;
    const full = art.law === '헌법' ? '헌법' : await laws.lawOf(art.law).then((n) => (n && n.name) || (unknown = !laws.oldLaw(art.law), art.law), () => art.law);
    // every name the law had (cases.byLawAll, precq.citingAll): an article asked by an old name is asked by that name, so a
    // 전부개정's old article finds what became of it (정치자금에관한법률 제30조 → 정치자금법 제45조) and the reverse
    const o = laws.oldLaw(art.law), asked = o ? art.law : full;
    // (said with the law's name as it is written, 집회 및 시위에 관한 법률: articleQuery gives it run together)
    way = lawWay(`${art.was || (o && (o.whole || o.gone)) ? '구 ' : ''}${full.replace(/\s+/g, '') === art.law ? full : art.law} ${no}`, '조문 보기', within ? within.of : q);
    head = oldNameLine(o);
    const onArt = { law: asked, art: art.art, sub: art.sub, para: art.para };
    const rest = async (pg) => {
      const [{ nos }, first] = await Promise.all([hjq.byArticle(onArt, 1, { old }).catch(() => ({ nos: [] })), cases.byLawAll(asked, art.art, art.para, 1, old, art.sub)]), had = new Set(nos), rows = [...first.rows];
      for (let p = 2; rows.length < first.total; p++) { const more = (await cases.byLawAll(asked, art.art, art.para, p, old, art.sub)).rows; if (!more.length) break; rows.push(...more); }
      const left = rows.filter((x) => !had.has(x.no));
      return { ...first, now: undefined, total: left.length, rows: left.slice((pg - 1) * 20, pg * 20) };
    };
    let parted = null;
    const cited = async (pg, only) => { const r = await precq.citingAll(asked, art.art, art.sub, pg, 20, old, pg > 1 ? parted : null, only); parted = r.parted; return r; };
    secs = within ? [['hj', hjTitle(within.rest), (pg, only) => hjq.search(within.rest, pg, { only, among: hjq.among(onArt, old) })]]
      : [['hj', hjTitle(), flow((pg, only) => hjq.byArticle(onArt, pg, { old, only }))]];
    if (former) secs = [];
    // (with words: only those of them that hold the words)
    const sifted = async (pg, only) => { parted ||= (await precq.citingAll(asked, art.art, art.sub, 1, 1, old)).parted; return precq.search(within.rest, pg, 20, parted.list, only); };
    if (typeof art.art === 'number') secs.push(within ? ['court', `이 조문을 참조한 법원 판결 <small>${esc(within.rest)}</small>`, sifted] : ['court', '이 조문을 참조한 법원 판결', cited]);
    if (!own && !within && !former) secs.push(['law', '그 밖의 헌재 사건', rest]);
    none = unknown ? lawErr({ code: 'nolaw' }) : '이 조문을 다룬 판례를 찾지 못했습니다';
  } else {
    // a law's name (its own, or one lawyers use): what 헌재 decided on it, else what its names and its digest say the words in
    // (hjq.js) — then the courts' judgments by their 사건명·판시사항·판결요지. What only the court's own lists have — a law's
    // pending cases, the 지정재판부's dismissals — is asked of them when it is opened (tap)
    const key = laws.lawKey(q), named = key ? { name: laws.LAWS[key].full } : await laws.lawOf(q).catch(() => null);
    const name = named ? named.name : q, on = named || (key ? null : await laws.lawIn(q, true).catch(() => null));   // ('중대재해처벌법 경영책임자': what 헌재 has on that law, still pending too)
    secs = [named && key !== '헌법' ? ['hj', hjTitle(), flow((pg, only) => hjq.byArticle({ law: name }, pg, { only }))] : ['hj', hjTitle(), (pg, only) => hjq.search(q, pg, { only })],
      ['court', '법원 판결', (pg, only) => precq.search(name, pg, 20, null, only).then(named ? exactOnly : (x) => x)]];
    if (key !== '헌법' && (on || asLaw(q))) secs.push(['law', `${on ? esc(on.name) : '이 법률'} 헌재 사건 전체 <small>심리중 포함</small>`, (pg) => cases.byLaw(on ? on.name : q.replace(/\s+/g, ''), 0, 0, pg), true]);
    secs.push(['panel', '헌재 지정재판부 결정 <small>사건명 · 각하 등</small>', (pg) => cases.byName(q, pg, '지정재판부'), true]);
    // and after the courts, 법제처's interpretations whose 안건명 holds the words or the law's name
    if (key !== '헌법') secs.splice(2, 0, ['expc', '법령해석례 <small>법제처</small>', (pg) => moleg.interps(name, pg)]);
    if (named) { way = lawWay(name, '법령 보기', key ? q : name); none = '이 법령을 다룬 판례를 찾지 못했습니다'; }
  }
  if (OPEN) secs = secs.filter(([k]) => k === 'hj' || k === 'court');   // (the two indexes; the other lists are asked through a server)
  return { art, secs, head, way, none, unknown };   // (unknown: no law of the name asked)
}
// the one case a question names: { cno } (헌재's), { court } (a court's), or { shape } — shaped like a case number but none
// (2099헌마99999, a year to come or five digits: said so, not searched as words, which would show judgments that merely share
// its digits); null: none
function oneCase(q) {
  const art = articleAsk(q), cited = art ? null : citedCase(q);
  const cno = cases.caseQuery(q) || (cited && cited.cno), court = laws.courtQuery(q) || (cited && cited.court);
  if (cno) return { cno };
  if (court) return { court };
  const shape = !art && typeof cases.caseShape === 'function' && cases.caseShape(q);
  return shape ? { shape } : null;
}
async function casesView(box, q, live, commit = () => {}, early = null) {
  const { cno, court, shape } = oneCase(q) || {};
  // (one case: its card in place once found, or after 600 ms with its line '찾는 중', then the shelf's papers citing it below)
  const soon = (p) => Promise.race([p, new Promise((ok) => setTimeout(ok, 600))]).then(commit, commit);
  if (cno) { box.innerHTML = '<div class="case-sec"></div>'; const card = caseCard($('.case-sec', box), cno, live, q); soon(card); mineSec(box, [cno.toLowerCase()], q, live, null, card); return; }
  if (court) { box.innerHTML = '<div class="court-sec"></div>'; let mineP = null; const card = courtCard($('.court-sec', box), court, live, () => mineP, q); soon(card); mineP = mineSec(box, [court.no.toLowerCase()], q, live, null, card); return; }
  if (shape) {
    box.innerHTML = `<div class="case-sec"><div class="law-card"><div class="lc-h"><b>${esc(shape)}</b></div><p class="none">그런 사건번호의 헌재 결정은 없습니다 · 연도와 번호를 확인해 보세요</p></div></div>`;
    commit(); return;
  }
  const { art, secs, head, way, none, unknown } = await caseAsks(q);
  if (!live()) return;
  /* Every section keeps its place from the start (fixed order, a one-line head that is never taken away): '찾는 중', then its
     count — or '없음' instead of folding away under what is already shown. What has come within 600 ms of the
     question is drawn at once (a moment longer while nothing has rows yet); a section that answers after that, with
     rows to read below it, comes in folded ('12건 ›', a tap opens it): nothing on screen is pushed down by a late answer. */
  box.innerHTML = head + (secs.length ? '' : way) + secs.map(([k, t], i) => lawSec(k, t, i ? '' : way)).join('') + `<p class="none law-empty" hidden>${none}</p>`
    + (art ? '' : `<p class="law-note faint cs-scope">${laws.keepsOwn() ? '전문은 넣은 판결문만 검색합니다' : '결정문·판결문 전문은 검색하지 않습니다'}</p>`);
  // (drawn when every section has answered; or, from 600 ms on, once the first section — the one read first — has; at
  // 1.5 s whatever has come: the sections that answer later come folded, so the top ones are seldom folded)
  const st = { shown: false, t0: Date.now(), left: 0, any: false };
  box._slots = st;
  if (early) { box.classList.add('is-coming'); early(); }   // (the heads at once; the rows all together, as ever: go)
  const go = () => { if (st.shown) return; st.shown = true; box.classList.remove('is-coming'); commit(); };
  const led = () => !leadSec(box)?.classList.contains('is-wait');
  const check = () => { if (!st.shown && Date.now() - st.t0 >= 590 && st.any && led()) go(); };
  const done = (n) => {
    st.any = st.any || n > 0;
    if (--st.left) { check(); return; }
    if (!st.any && live()) {
      const p = $('.law-empty', box), off = $('[data-off]', box) && !unknown, narrowed = !!$('.cs-nar', box);   // (narrowed to none: each head says so, beside what undoes it)
      if (off) setText(p, '일부 자료에 닿지 않아 결과가 빠질 수 있습니다 · 잠시 뒤 다시 검색해 보세요');
      else if (!narrowed) for (const s of box.querySelectorAll('.slot.is-empty')) if ($('.slot-st', s).textContent === NONE) { s.hidden = !$('.x-to', s); setText($('.slot-st', s), ''); }   // (none anywhere: said once, under them)
      p.hidden = narrowed && !off;
    }
    // (the lesser lists under the two courts': drawn only when they have something)
    else for (const s of box.querySelectorAll('.slot.is-empty:not([data-sec="hj"], [data-sec="court"])')) if ($('.slot-st', s).textContent === NONE) s.hidden = true;
    go();
  };
  setTimeout(check, 600);
  // (the first section is what was asked about, 헌재's — the courts' where it has none: at 1.5 s the screen comes once it has answered; until then, up to 4 s, the last answer stays dimmed rather than
  // the first section coming folded away under the courts' rows)
  setTimeout(() => { if (led()) go(); }, 1500);
  setTimeout(go, LEAD_WAIT);
  // 행정심판 재결례 (국민권익위 온라인행정심판): right after 법원 판결, from the server's index of the last three years (adjud.js) —
  // drawn by adjud.js inside a place of its own, shown when it has rows (or what it could not reach)
  const courtSec = !art && !OPEN && $('[data-sec="court"]', box);
  if (courtSec) {
    courtSec.insertAdjacentHTML('afterend', lawSec('acrc', '행정심판 재결례 <small>국민권익위 온라인행정심판</small>').replace('<div class="list law-list"></div>', '<div class="aj-wrap" hidden><section data-sec="acrc-in"></section></div>'));
    st.left++;
    const slot = $('[data-sec="acrc"]', box), wrap = $('.aj-wrap', slot), inner = $('[data-sec="acrc-in"]', slot);
    import('./adjud.js').then((m) => m.render(inner, q, () => live() && slot.isConnected, { sheet, closeSheet, lawGo, caseSheet, courtSheet, toast }), () => 0).then((n) => {
      n = Number(n) || 0;
      if (!live() || !slot.isConnected) { done(0); return; }
      const said = !inner.hidden && !!inner.textContent.trim();   // (rows, or the line on what it could not reach)
      if (!said) { slotState(slot, 0); done(0); return; }
      const open = () => { slot.classList.remove('slot', 'is-wait', 'is-folded'); $('.slot-h', slot).hidden = true; wrap.hidden = false; };
      if (!st.shown || !slotBelow(slot)) open();
      else slotFold(slot, n ? `${n.toLocaleString()}건` : '보기', open);
      done(n);
    }, () => done(0));
  }
  st.left += secs.filter((s) => !s[3]).length;
  for (const [k, , ask, tap] of secs) {
    const sec = $(`[data-sec="${k}"]`, box), only = chosen(k);
    if (!tap) { if (only) sec._only = only; fillSec(box, k, ask, live, false, 1, only).then(done); continue; }
    sec.dataset.tap = ''; slotState(sec, 1);
    slotFold(sec, '', () => { sec.classList.add('is-wait'); setText($('.slot-st', sec), '검색 중'); fillSec(box, k, ask, live); });
  }
}
// (an article as it read before a 전부개정 — 구 정치자금에관한법률 제30조, a judgment's '식품위생법(2009. 2. 6. 전부 개정되기
// 전의 것) 제58조' — is not today's article of that number: its own card, oldArticleCard)
async function theArticle(box, art, q, live) {
  const ol = laws.oldLaw(art.law);
  let lold = S.lold && S.lold.q === q ? S.lold : null;
  if (art.was && !lold && !ol) {   // ('구 …' typed: as it stood before the 전부개정 its note names, else before the last one)
    const n = await laws.lawOf(art.law).catch(() => null), w = typeof art.art === 'number' ? await laws.wholeOf((n && n.name) || art.law, art.art).catch(() => null) : null;
    if (!live()) return null;
    const until = w && laws.noteUntil(w, art.was);
    lold = { old: until ? laws.oldLabel(until, art) : art.was, by: 'typed' };
  }
  const wholeOld = typeof art.art === 'number' && typeof laws.successor === 'function' && (!!(ol && (ol.whole || ol.gone)) || !!(lold && /전부\s*개정/.test(lold.old || '')));
  return wholeOld ? oldArticleCard(box, art, live, lold, ol) : articleCard(box, art, live, lold);
}
// 법령: a law, or one article of it — its text, the coming amendments, the bills before the Assembly, the shelf's papers that
// cite it — and its cases one tap away in 판례
async function lawsView(box, q, live, commit = () => {}, early = null) {
  if (caseLike(q)) { box.innerHTML = crossCard(q, '사건번호입니다 · 결정과 판결은 판례에서 봅니다', 'data-cq', q, '판례에서 보기'); commit(); return; }
  const art = articleAsk(q);
  box._slots = { shown: false };
  const shown = () => { box._slots.shown = true; commit(); };
  const anew = () => renderLaw($('.content'), true);
  const wait = setTimeout(shown, 600);   // (a slow article: the screen comes with its place held, 220 px of quiet lines)
  const frame = (text, more = '', found = '') => { box.classList.toggle('has-text', !found); box.innerHTML = `${found}<div class="law-told"></div><div class="${text} slot-art"></div><div class="bill-at"></div><div class="x-cases"></div>${more}`; if (early) early(); };
  if (art) {
    /* An article's page, in this order: the article (its place held until it comes), the one line of 국회 계류 법안 (48 px,
       opens on a tap), the cases on it (one card), 법제처's interpretations, the shelf's papers that cite it. All but the
       article come in with it, in one frame, under it — nothing waits above what is already on screen. */
    frame('art-sec');
    theArticle($('.art-sec', box), art, q, live).then((law) => {
      clearTimeout(wait);
      if (!live()) return;
      const again = $('.ask-again', box); if (again) again.onclick = anew;   // (with what stands under it)
      const num = !!law && typeof art.art === 'number';
      if (num && !OPEN) billLine($('.bill-at', box), law, art, live);
      casesLink($('.x-cases', box), q, art, live);
      if (num && !OPEN && laws.lawKey(law.full) !== '헌법') {
        box.insertAdjacentHTML('beforeend', `<section class="law-sec slot mo-sec is-wait" data-sec="artexpc"><h2 class="sec-h slot-h">이 조문 관련 법령해석례 <small>법제처</small> <span class="sec-n"></span><span class="slot-st">검색 중</span></h2><div class="list law-list"></div></section>`);
      }
      const tail = art.art === '전문' ? '전문' : `제${art.art}조${art.sub ? '의' + art.sub : ''}${art.para ? `제${art.para}항` : ''}`;
      const names = art.law === '헌법' ? ['헌법', '대한민국헌법'] : [art.law.replace(/\s+/g, '')];
      mineSec(box, names.flatMap((nm) => [nm + tail, '「' + nm + '」' + tail]), q, live, art);
      shown();
      if (num && watchOf(art)) watchCounts(art).then((c) => { if (live()) watchSeen(art, c); }, () => {});   // (opened: what is new is seen)
      if (num) artInterps($('[data-sec="artexpc"]', box), law, art, live);
    });
    return;
  }
  const key = laws.lawKey(q), named = key ? null : await laws.lawOf(q).catch(() => null);
  const { on, arts } = key || named || lawish(q) ? { arts: [] } : await titled(q);
  if (!live()) return;
  if (arts.length === 1) { clearTimeout(wait); await lawsView(box, arts[0].at, live, commit, early); return; }
  if (key || named || on || lawish(q)) {
    // the law itself (a name the index does not hold is asked of 법제처: a law too new for the index, a rule); if none has that
    // name, the laws whose names come close. Under it its bills' line and its cases; then what comes later (국회입법조사처,
    // 행정규칙 · 자치법규) below those
    const found = arts.length ? `<section class="law-sec names-sec"><h2 class="sec-h">조문 <span class="sec-n">${arts.length}개</span></h2><div class="list law-list">${arts.map(defRow).join('')}</div></section>` : '';
    frame('whole-sec', '<section class="nr-sec" hidden></section>', found);
    lawWhole($('.whole-sec', box), key || (named || on || { name: q }).name, live).then((law) => {
      clearTimeout(wait);
      if (!live()) return;
      if (!law) { const why = $('.whole-sec', box).dataset.err; if (why === 'repealed') casesLink($('.x-cases', box), q, null, live); else { box.classList.remove('has-text'); $('.law-told', box).remove(); if (why === 'nolaw') lawNamesSec(box, q, live, true); else cases.askAgain(box, anew); } shown(); return; }
      const ren = named && named.was ? renamedNote(laws.oldLaw(q)) : '', h = ren && $('.whole-sec .lc-h', box);
      if (h) h.insertAdjacentHTML('afterend', ren);
      if (!OPEN) billLine($('.bill-at', box), law, null, live);
      casesLink($('.x-cases', box), key ? q : law.full, null, live, law);
      shown();
      // 국회입법조사처's reports that name this law in their titles (the law itself, not its 시행령 or 규칙)
      if (!OPEN && !/(?:시행령|시행규칙)$/.test(law.full)) import('./nars.js').then((m) => m.lawSection($('.nr-sec', box), law.full, { upload, toast, live, aliases: laws.lawAliases(law.full), mine: (t) => shelfTitles().get(papers.norm(papers.mainTitle(t))) }), () => 0);
      if (key !== '헌법') ruleSecs(box, law.full.replace(/\s*(?:시행령|시행규칙)$/, ''), live);
    });
    return;
  }
  clearTimeout(wait);
  lawNamesSec(box, q, live).then(shown, shown);
}
// 법령 asked a law's name or words: 법제처's interpretations whose 안건명 holds the words or the law's name, the 행정규칙 (훈령·예규·고시 …)
// and 자치법규 (조례·규칙) whose names hold them, from 법제처's lists. Quiet: a section shows only once it has rows (none, or
// 법제처 not answering, leaves nothing behind)
function ruleSecs(box, q, live) {
  for (const [kind, title, ask] of [['expc', '법령해석례 <small>법제처</small>', (pg) => moleg.interps(q, pg)],
    ['admrul', '행정규칙', (pg) => moleg.rules(q, pg)],
    ['ordin', '자치법규', (pg) => moleg.ordins(q, pg)]]) {
    const sec = el('section', 'mo-sec', `<h2 class="sec-h">${title} <span class="sec-n"></span></h2><div class="list law-list"></div>`);
    sec.dataset.sec = kind; sec.hidden = true;
    box.appendChild(sec);
    fillSec(box, kind, ask, live).then((n) => { if (n > 0 && live()) sec.hidden = false; });
  }
}
// words after a law's name (법령): the law, and its articles whose title they are, or else is made of them ('행정기본법 비례의 원칙',
// '공직선거법 선거구획정'). None of either when some law's own name holds the whole question
async function titled(q) {
  const on = await laws.lawIn(q, true).catch(() => null);
  if (!on || (await laws.lawNames(q, 1).catch(() => [])).length) return { arts: [] };
  const law = await laws.lawText(on.name).catch(() => null), tight = (s) => String(s || '').replace(/[\s·ㆍ]/g, ''), all = ((law && law.arts) || []).filter((x) => x.title);
  const same = all.filter((x) => tight(x.title) === tight(on.rest)), ws = on.rest.split(/\s+/);
  const arts = (same.length ? same : all.filter((x) => ws.every((w) => tight(x.title).includes(tight(w))))).map((x) => ({ law: on.name, art: x.art, sub: x.sub, sentence: x.title, at: `${on.name} ${laws.artLabel(x)}` }));
  return { on, arts };
}
// under an article (법령): 법제처's interpretations of it — its law's list by name, those whose 안건명 cite this article
// (제60조, not 제60조의2; not another law's 제60조 named in the same 안건명); quiet like the rules above
async function artInterps(sec, law, a, live) {
  if (!sec || laws.lawKey(law.full) === '헌법') return;   // (법제처 does not interpret the constitution)
  let r;
  try { r = await moleg.articleInterps(law.full, a.art, a.sub); }
  catch (e) { if (live() && sec.isConnected) slotState(sec, 0, offline(e) ? unreached('검색할 수 있습니다', '검색해 보세요') : '지금은 법제처 자료에 닿지 않습니다'); return; }
  if (!live() || !sec.isConnected) return;
  if (!r.total) { slotState(sec, 0, '없음'); return; }
  const page = (k) => r.rows.slice(k * 10, k * 10 + 10).map(lawRow.expc).join('');
  const list = $('.law-list', sec);
  setText($('.sec-n', sec), `${r.total}건`);
  list.innerHTML = page(0) + (r.of > r.read ? `<p class="law-note faint">이 법령의 해석례 ${r.of.toLocaleString()}건 가운데 ${r.read}건에서 검색했습니다</p>` : '');
  slotState(sec, r.total);
  if (slotBelow(sec)) slotFold(sec, `${r.total}건`);   // (late, and the shelf's papers are under it: behind its head)
  let k = 0;
  const more = () => {
    if ((k + 1) * 10 >= r.rows.length) return;
    const note = list.querySelector(':scope > .law-note');
    const b = el('button', 'more'); b.type = 'button'; b.textContent = `더 보기 · ${(k + 1) * 10} / ${r.total}`;
    list.insertBefore(b, note);
    b.onclick = () => { b.remove(); k++; list.insertBefore(document.createRange().createContextualFragment(page(k)), note); more(); };
  };
  more();
}
// words that are no law's name: the laws whose names hold them, each one tap away, and the same words in 판례
function currentLawRows(d) {
  const rows = d?.LawSearch?.law;
  return (Array.isArray(rows) ? rows : rows ? [rows] : []).filter(x => typeof x?.법령명한글 === 'string' && x.법령명한글.trim() && x.현행연혁코드 !== '연혁');
}
// a law found by its name, and an article that says what a word means
const lawNameRow = (x) => `<button type="button" class="lrow" data-lq="${esc(x.name)}"><b>${esc(x.name)}</b><span>${esc([x.name === '대한민국헌법' ? '헌법' : x.kind || '법률', x.also ? '약칭 ' + x.also : ''].filter(Boolean).join(' · '))}</span></button>`;
const defRow = (d) => { const lab = `${d.law} 제${d.art}조${d.sub ? '의' + d.sub : ''}${d.para ? ` 제${d.para}항` : ''}`; return artRowFav(`<button type="button" class="lrow def-row" data-lq="${esc(lab)}"><b>${esc(lab)}</b><span class="lrow-end">${esc(String(d.sentence || '').replace(/^[①-⑳]\s*/, ''))}</span></button>`, d); };
// the laws of that name 국가법령정보센터 knows (one too new for this app's index): asked once a session
const official = new Map();
const lawLink = (name, url) => { const a = document.createElement('a'); a.href = url; a.textContent = name; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
function officialLaws(q) {
  if (OPEN) return Promise.resolve([]);
  if (!official.has(q)) {
    const p = api.lawSearch({ target: 'law', query: q, display: '20' }).then((d) => [...new Set(currentLawRows(d).map((x) => x.법령명한글))].map((name) => { const a = lawLink(name, laws.lawGoKr.law(name)); a.className = 'lrow'; return a.outerHTML; }));
    official.set(q, p); p.catch(() => official.delete(q));
  }
  return official.get(q);
}
async function lawNamesSec(box, q, live, close) {
  // (the dictionary's terms are asked at once with the names: those that come within 600 ms are drawn with the section, in
  // their place above it; a later answer goes under it, so nothing already on screen is pushed down)
  const termsP = moleg.terms(q).catch(() => []);
  // (and the articles that say what the word means — 공직선거법 제58조 제1항 for 선거운동: laws.defines, from the records worked
  // out beforehand, a moment — drawn with the section, above its list)
  const defsP = typeof laws.defines === 'function' && !close ? laws.defines(q).catch(() => []) : Promise.resolve([]);
  let early = null; termsP.then((ts) => { if (early === null) early = ts; });
  const names = await laws.lawNames(q, 30, research.PREFER).catch(() => []);
  if (!live()) return;
  if (early === null) await Promise.race([termsP, new Promise((ok) => setTimeout(ok, 600))]);
  const defs = await Promise.race([defsP, new Promise((ok) => setTimeout(() => ok([]), 400))]);
  if (!live()) return;
  const sec = el('section', 'law-sec names-sec');
  const defsHtml = defs && defs.length ? `<h2 class="sec-h">‘${esc(q)}’의 뜻을 정한 조문 <span class="sec-n">${defs.length}개</span></h2><div class="list law-list def-list">${defs.map(defRow).join('')}</div>` : '';
  sec.innerHTML = defsHtml + (names.length
    ? `<h2 class="sec-h">${close ? '비슷한 이름의 법령' : '법령'} <span class="sec-n">${names.length >= 30 ? '30개 넘게' : names.length + '개'}</span></h2><div class="list law-list">${names.map(lawNameRow).join('')}</div>`
    : close ? '' : `<p class="none">${navigator.onLine === false ? unreached('검색할 수 있습니다', '검색해 보세요') : `법령 이름에 ‘${esc(q)}’ 검색 결과가 없습니다`}</p>`)
    + `<p class="law-note x-also"><button type="button" class="law-eg" data-cq="${esc(q)}">판례에서 ‘${esc(q)}’ 검색</button></p>`;
  box.appendChild(sec);
  if ((close || !names.length) && q.trim().length >= 2 && q.length <= 200 && navigator.onLine !== false) {
    const more = el('div', 'law-note'), all = lawLink('국가법령정보센터에서 검색', laws.lawGoKr.search(q));
    all.className = 'law-eg';
    sec.appendChild(more); more.append(all);
    officialLaws(q).then((found) => {
      if (!found.length || !live() || !more.isConnected) return;
      sec.querySelector('.none')?.remove();
      more.before(el('h2', 'sec-h', '국가법령정보센터 원문'), el('div', 'list law-list', found.join('')));
    }, (e) => { const p = live() && sec.querySelector('.none'); if (p) setText(p, secTrouble('expc', e)); });   // (법제처 not asked: 'none' was not known)
  }
  // a term 법제처's dictionary of legal terms has (the words themselves, not a term that merely holds them): one quiet line
  // above, each opening its definitions at 국가법령정보센터
  const termLine = (ts) => {
    const name = (t) => { const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(t.name); return m ? `${esc(m[1])} <small>(${esc(m[2])})</small>` : esc(t.name); };   // (the law that defines it, quiet)
    return el('p', 'mo-term', `<b>용어</b> ${ts.map((t) => `<a href="${esc(moleg.page.lstrm(t.id))}" target="_blank" rel="noopener">${name(t)}</a>`).join('<span aria-hidden="true"> · </span>')}<small>법령용어사전 · 국가법령정보센터</small>`);
  };
  if (early && early.length) sec.before(termLine(early));
  else if (early === null) termsP.then((ts) => { if (ts.length && live() && sec.isConnected) sec.appendChild(termLine(ts)); });
  ruleSecs(box, q, live);
}
// a law's own name asked of the courts' index: only the judgments that hold all of it (the similar ones, holding a few of
// its words — '…처벌등에관한법률위반' for another 처벌 법률 — are not about this law)
const exactOnly = (r) => (r && r.exact != null ? { ...r, rows: r.rows.filter((x) => !x.near), total: r.exact } : r);
// how many a kind of case holds, said beside the others: '3건', and of an article whose law was wholly revised since '3건(전부개정 전
// 59건)' (those on another article of the number: cases.byLawAll, precq.citingAll); and what of them was not reached (their miss).
// Older ones not all told apart: '전부개정 전 59건 이상' where some were, else a word that some may be among them
const older = (r) => (!r.cut && r.now < r.total ? `전부개정 전 ${(r.total - r.now).toLocaleString()}건${r.miss && r.miss !== 'part' ? ' 이상' : ''}` : '');
const missed = (r) => (!r.miss ? '' : r.miss === 'part' || !r.total ? '일부 미확인' : older(r) ? '' : '전부개정 전 것 포함 가능');
// (cut: not all read — how many is not known)
const countOf = (r) => { const more = [older(r), missed(r)].filter(Boolean); return (r.cut ? '있음' : `${Number(r.now ?? r.exact ?? r.total ?? 0).toLocaleString()}건`) + (more.length ? `(${more.join(' · ')})` : ''); };
// under a law or an article (법령): what 판례 holds on it, counted, one tap away
function casesLink(at, q, art, live, law) {
  if (!at) return;
  at.innerHTML = `<button type="button" class="x-go" data-cq="${esc(q)}"><span><b>${art ? '이 조문의 판례' : '이 법령의 판례'}</b><small class="x-n"><span>헌재 결정</span> <span>법원 판결</span></small></span><i aria-hidden="true">›</i></button>`;
  const n = $('.x-n', at), asks = [];
  if (art) {
    const old = oldOnly(art);
    const fullP = art.law === '헌법' ? Promise.resolve('헌법') : laws.lawOf(art.law).then((x) => (x && x.name) || art.law, () => art.law);
    // (every name the law had: an old name is asked as it is, so a 전부개정's old article counts what became of it — the same
    // answers 판례 then shows, kept)
    const askedP = laws.oldLaw(art.law) ? Promise.resolve(art.law) : fullP;
    if (art.law !== '헌법' || !old) asks.push(['헌재 결정', askedP.then((nm) => hjq.byArticle({ law: nm, art: art.art, sub: art.sub, para: art.para }, 1, { old }))]);
    if (typeof art.art === 'number') asks.push(['법원 판결', askedP.then((nm) => (typeof precq.citingAll === 'function' ? precq.citingAll(nm, art.art, art.sub, 1, 20, old) : precq.citing(nm, art.art, art.sub, 1)))]);
  } else if (law) {
    if (laws.lawKey(law.full) !== '헌법') asks.push(['헌재 결정', hjq.byArticle({ law: law.full })]);
    asks.push(['법원 판결', precq.search(law.full, 1).then(exactOnly)]);
  }
  Promise.allSettled(asks.map((a) => a[1])).then((rs) => {
    if (!live() || !at.isConnected) return;
    const parts = rs.map((r, i) => (r.status === 'rejected' ? `${asks[i][0].slice(0, 2)} 미확인` : r.value ? `${asks[i][0]} ${countOf(r.value)}` : '')).filter(Boolean);   // (as 전체 says it: never as if there were none)
    if (parts.length) n.innerHTML = parts.map((p) => `<span>${p}</span>`).join(' ');
  });
}
// the shelf's papers that cite what was looked up, right under it
// (art: an article, found where the papers cite it however they write it — pageHits' articleFinder)
function mineSec(box, keys, q, live, art = null, after = null) {
  if (OPEN) return null;
  // (a place of its own from the start — its head says how far the reading has come — and its rows added under it; none found:
  // one line says so)
  const sec = el('section', 'mine-sec slot is-wait', '<h2 class="sec-h slot-h">내 책장에서 <span class="sec-n"></span><span class="slot-st">검색 중</span></h2><div class="list mine-list"></div>');
  box.appendChild(sec);
  // (under a case's card that is still coming: it joins once the card is there, so nothing read moves down)
  if (after) { sec.hidden = true; Promise.race([after, new Promise((ok) => setTimeout(ok, LEAD_WAIT))]).then(() => { sec.hidden = false; }); }
  const list = $('.mine-list', sec), n = $('.sec-n', sec), st = $('.slot-st', sec);
  let fin = null; const out = new Promise((ok) => { fin = ok; });   // (what was found, once every paper is read)
  pageHits(keys.map((k) => k.toLowerCase()), live, (results, done, all) => {
    results = results.filter((r) => !keys.some((k) => isOfCase(r.f, k)));   // (the judgment itself, kept here)
    if (done === all && fin) { const f = fin; fin = null; setTimeout(() => f(results.slice()), 0); }
    patchList(list, results.slice(0, 40), (r) => r.f.id, (r) => fileRow(r.f, snipsHtml(r, q)));
    setText(n, results.length && done === all ? `${results.length}개가 인용` : '');
    if (done < all) setText(st, `검색 중 ${done}/${all}`);
    else slotState(sec, results.length, all ? `${all.toLocaleString()}개 중 인용한 파일 없음` : '본문을 읽은 파일 없음');
    lazyThumbs();
  }, art).catch(() => {}).finally(() => { if (fin) fin([]); });
  return out;
}
// (the court's name without its spaces: '서울 고등법원', '대구지법 안동지원 영주시법원' are read as one court name)
const refOf = (r) => laws.courtRef({ court: r.court.replace(/\s+/g, ''), no: String(r.no).replace(/_.*$/, ''), date: laws.courtDate(r.date) });
const lawRow = {
  // (a row the index calls 전원합의체 tells the judgment's sheet so too, where its text cannot tell: laws.markEnbanc; the word
  // in the row is set right by courtSnips once the judgment is read — a 소부's signature outweighs the index)
  court: (r) => (r.enbanc && /^대법원$/.test(String(r.court || '').replace(/\s+/g, '')) && laws.markEnbanc(String(r.no).replace(/_.*$/, '')), caseRowFav(`<button type="button" class="lrow pq-row" data-court-open="${esc(refOf(r))}"><b>${esc(unbroken(r.name || r.no))}</b><span>${esc(unbroken([r.court, r.date ? r.date + (/^\d{2,4}(?:마|그|스|브|카|모|로|초|라|느|무|루|아|즈)/.test(r.no) ? '자' : ' 선고') : '', r.nos || r.no].filter(Boolean).join(' ')))}<span class="pq-eb">${r.enbanc ? ' 전원합의체' : ''}</span>${r.now ? `\u00a0·\u00a0<span class="pq-now">${esc(r.now)}</span>` : ''}${r.oldName ? ` · <span class="cs-was">구 ${esc(r.oldName)}</span>` : ''}</span><span class="pq-snip lrow-end" data-snip="${esc(refOf(r))}"${r.text === undefined ? '' : ` data-text="${esc(r.text)}"`} data-at="${r.at || ''}"${r.word ? ` data-word="${esc(r.word)}"` : ''}${r.syn ? ` data-syn="${esc(r.syn.join('|'))}"` : ''}></span></button>`, r)),
  // (헌재's by the index: with the passage of the digest that answers, where the words stand — a dissent's said to be one)
  hj: (r) => caseRow(r.no, leadTitle(r), [caseNo(r), r.date, r.oldName && !r.was ? '구 ' + r.oldName : ''], r.result, '', r, r.says ? `${r.says.op ? `<i class="pq-at">${esc(r.says.op)}</i> ` : ''}${snipAt(holding(r.says), r.says.forms)}` : ''),
  panel: (r) => caseRow(r.no, r.name, [caseNo(r), r.date, r.court], r.result, '', r),
  // (a decision found only under a name the law had before: its article as it was named then — 구 공직선거및선거부정방지법 …)
  law: (r) => caseRow(r.no, r.name, [caseNo(r), r.date, r.oldName && r.target && !/^구\s/.test(r.target) ? '구 ' + r.target : r.target], r.result, r.order, r),
  expc: (r) => ruleRow('expc', { ...r, no: r.nos[0], name: r.title }, moRow(moleg.page.expc, r.seq, r.title, [r.no ? `안건번호 ${r.no}` : '', r.asker ? `질의 ${r.asker}` : '', r.date ? `${r.date} 회신${r.by && r.by !== '법제처' ? ` (${r.by})` : ''}` : ''])),
  // (a rule in force opens its text here too, from the public mirrors: ruleSheet; one no longer in force, at 국가법령정보센터)
  admrul: (r) => ruleRow('admrul', r, moRow(moleg.page.admrul, r.seq, r.name, [r.kind, r.date ? `${r.date} 발령${r.no ? ` 제${r.no}호` : ''}` : '', r.dept, r.now])),
  ordin: (r) => ruleRow('ordin', r, moRow(moleg.page.ordin, r.seq, r.name, [r.org, r.kind, r.date ? `${r.date} 공포` : '', r.past ? '연혁 · 폐지' : ''])),   // (moleg puts the ones no longer in force last, past)
};
// (its title before the words of the holding when it is short; in their place when it alone has what was asked)
const holding = ({ title, text, forms = [] }) => (title.length < 40 ? `${title} — ${text}` : forms.some((w) => loose(w, 'i').test(title)) && !forms.some((w) => loose(w, 'i').test(text)) ? title : text);
const caseNo = (r) => r.no + (r.joined ? '등' : '');   // (a decision of joined cases, as it is cited)
const tightW = (x) => String(x || '').replace(/[\s·ㆍ.,'"‘’“”「」『』()]/g, '');
// (its common name before its name only when it is another name: 'UCC 사전선거운동 금지 사건' twice says it once)
const leadTitle = (r) => {
  const name = String(r.name || ''), nicks = [...new Set(String(r.nick || '').split(' · ').map((x) => x.trim()).filter((x) => x && tightW(x) !== tightW(name) && !tightW(name).includes(tightW(x))))];
  return nicks.length ? `${nicks.join(' · ')} · ${name}` : name;
};
// what the app can read the text of (rules.readable): the same row, a button that opens it (the rows on screen: ruleRows)
const ruleRows = new Map();
function ruleRow(t, r, link) {
  if (!rules.readable(t, r)) return link;
  const key = `${t}:${r.id || r.seq}`;
  ruleRows.set(key, r);
  if (ruleRows.size > 400) ruleRows.delete(ruleRows.keys().next().value);
  return link.replace(/^<a class="lrow mo-row" href="[^"]*" target="_blank" rel="noopener">([\s\S]*)<\/a>$/, `<button type="button" class="lrow mo-row rl-row" data-rule="${esc(key)}">$1</button>`);
}
const moRow = (url, seq, title, meta) => {
  const m = esc(meta.filter(Boolean).join(' · '));
  return seq ? `<a class="lrow mo-row" href="${url(seq)}" target="_blank" rel="noopener"><b>${esc(title)}</b><span>${m}</span></a>` : `<div class="lrow mo-row"><b>${esc(title)}</b><span>${m}</span></div>`;
};
// under each judgment found, its 판시사항 (or 판결요지) at the words asked, marked: read from the judgment itself as its row
// comes near the view, three at a time. Once those at hand are read, a row that got no text gives up the two lines kept for it,
// and drop(rows) takes out those found by a word's pieces (precq: word) that do not hold the word itself
async function courtSnips(list, q, live, drop) {
  // (asked an article: a judgment that names it as it stood before a 전부개정 says so, once it is read)
  const a = articleAsk(q), name = a && typeof a.art === 'number' && (await laws.lawOf(a.law).catch(() => null) || {}).name, whole = name && await laws.wholeOf(name, a.art).catch(() => null);
  const ws = a && typeof a.art === 'number' ? [artIn([name, a.law], a)] : precq.words(q).filter((w) => w.length > 1);
  const later = import('./later.js').catch(() => null), todo = [], bare = [], apart = [];
  let busy = 0;
  const one = async (x) => {
    const row = x.parentNode;
    try {
      // (one only the court's news has: what the news says of it)
      const said = x.dataset.text, d = said === undefined ? await laws.courtCase(x.dataset.snip) : { points: said };
      // (전원합의체 as the judgment itself reads, so the row says what its sheet and 인용 복사 will)
      const eb = said === undefined && d && row.querySelector('.pq-eb');
      if (eb) eb.textContent = d.enbanc ? ' 전원합의체' : '';
      const ends = eb && await later; if (ends) sayResult(row, ends.endOf(d));
      if (eb && whole && !eb.parentNode.querySelector('.cs-was') && laws.stoodUntil(whole, d.date, d.laws, name, a.art, a.sub)) eb.parentNode.insertAdjacentHTML('beforeend', ` · <span class="cs-was">구 ${esc(`${name} ${laws.artLabel(a)}`)}</span>`);
      // where the words were found: the 판결요지 when only it has them, else the 판시사항 (by its name, or what papers call it: by what the two say)
      // (one of ours, whose whole text is read for the words: there, where its 판시사항 do not have them or it has none)
      const says = (t) => ws.some((w) => (t || '').search(w.source ? w : loose(w, 'i')) >= 0);
      const at = x.dataset.at === 'name' && d && !says(d.points) && says(d.summary) ? 'summary' : x.dataset.at, body = d?.own && (at === 'text' || (!(d.points || d.summary) && at !== 'name'));
      const t = d && (body ? d.reason : at === 'summary' ? d.summary || d.points : (ws[0]?.source && onArticle(d, ws[0])) || d.points || d.summary), w = x.dataset.word;
      if (!t) bare.push(x);
      else if (drop && w && onlyPieces(w, [row.querySelector('b').textContent, d.points, d.summary].join('\n'))) apart.push(row);
      else { x.innerHTML = (body || at === 'summary' ? `<em class="pq-at">${body ? '본문' : '판결요지'}</em> ` : '') + snipAt(t, x.dataset.syn ? [...ws, ...x.dataset.syn.split('|')] : ws, body); x.classList.add('on'); }
    } catch (e) { bare.push(x); }
  };
  const next = () => {
    if (!(live.quiet || live)()) return;   // (gone on when its list is put back)
    while (busy < 3 && todo.length) { busy++; one(todo.shift()).then(() => { busy--; next(); }); }
    if (!busy && bare.length + apart.length) keepAnchor(list.closest('.content'), () => { for (const x of bare.splice(0)) { x.previousElementSibling.classList.add('lrow-end'); x.remove(); } const out = apart.splice(0).filter((x) => x.isConnected); if (out.length) drop(out); });
  };
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); todo.push(e.target); } next(); }, { root: list.closest('.content'), rootMargin: '300px 0px' });
  (list._read ||= []).push(next);
  for (const x of list.querySelectorAll('.pq-snip[data-snip]:not([data-done])')) { x.dataset.done = '1'; io.observe(x); }
}
// a text with every two letters of a word somewhere and the word nowhere (one that lacks a piece is not the text the index read)
const onlyPieces = (w, t) => !loose(w, 'i').test(t) && [...w].slice(1).every((c, i) => /\d/.test([...w][i] + c) || loose([...w][i] + c, 'i').test(t));   // (a piece with a digit is not kept in the index: precq.js piecesOf)
// a word is found across the spaces and marks a judgment puts in it ('소의이익' in '소의 이익', '재량권일탈' in '재량권 일탈·남용'),
// as the index of judgments by their words reads them
const GAP = '[^0-9A-Za-z\\u3131-\\u318E\\uAC00-\\uD7A3\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF]{0,3}';
const loose = (w, flags) => new RegExp([...w].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(GAP), flags);
// the words asked on this screen, as they are looked for in a decision opened from it (quoted.js); null: a case, an article or nothing
// (an idea of several words whole and by its other names, 과잉금지원칙 for 비례의 원칙: no 원칙 of another's; a word with its particle or without)
function askedHere() {
  const q = naming.hangulize(({ all: S.aq, papers: S.pq, cases: S.cq, law: S.lq }[S.view.kind] || '').trim()), ideas = q && !caseLike(q) && !articleAsk(q) ? terms.concepts(precq.words(q)) : [];
  const ws = ideas.flatMap((c) => [c.text, ...c.variants, ...c.words.filter((w) => kciq.bare(w).length > 2)]).flatMap((w) => [w, kciq.bare(w)].map(tightW)).filter((w) => w.length > 1).sort((a, b) => b.length - a.length);
  return ws.length ? { words: new RegExp(ws.map((w) => loose(w).source).join('|'), 'gi') } : null;
}
// asked an article: the place a judgment names it with its law ('구 집시법(2007. 5. 11. … 개정되기 전의 것) 제10조, 제11조') — not
// another law's article of the number, nor any '제2항' or '관한'
const ANY = '[^0-9A-Za-z가-힣]{0,3}';
const artIn = (names, a) => new RegExp(`(?<![가-힣])(${names.filter(Boolean).map((n) => [...n.replace(/[^0-9A-Za-z가-힣]/g, '')].join(ANY)).join('|')})(${ANY}(?:\\([^()]*\\)${ANY})?(?:제\\d+조(?:의\\d+)?(?:\\s*제\\d+[항호])*[\\s,·ㆍ및]+)*)(제${a.art}조${a.sub ? `의${a.sub}(?!\\d)` : '(?!의\\d)'}${a.para ? `(?:\\s*제${a.para}항)?` : ''})`, 'g');
// of a judgment's numbered holdings the one on the article asked, as its 참조조문 number them ('[1] … / [2] 행정소송법 제12조')
function onArticle(d, re) {
  const parts = (t) => String(t || '').replace(/\s*[[［][^\d\]］][^\]］]*[\]］]/g, '').split(/(?=[[［]\d+[\]］])/), no = (t) => /^[[［](\d+)/.exec(t)?.[1];
  const at = no(parts(d.laws).find((x) => no(x) && x.search(re) >= 0) || '');
  return at && String(d.points || '').split(/(?=[[［]\d+[\]］])/).find((x) => no(x) === at);
}
// where the most of them stand together in a judgment's reasons, not among its parties; -1: none of them there
function together(flat, ws) {
  const from = flat.search(/【\s*이\s*유\s*】/), at = ws.flatMap((w) => [...flat.matchAll(w.source ? new RegExp(w, 'g') : loose(w, 'gi'))].map((m) => [m.index, w])).filter(([i]) => i > from).sort((a, b) => a[0] - b[0]);
  let best = -1, most = 0;
  at.forEach(([i], k) => {
    const near = new Set();
    for (let j = k; j < at.length && at[j][0] < i + 110; j++) near.add(at[j][1]);
    if (near.size > most) [best, most] = [i, near.size];
  });
  return best;
}
function snipAt(text, ws, whole) {   // (ws: words, or an article: artIn; whole: a judgment's whole text)
  const flat = String(text).replace(/\s+/g, ' ').replace(/^[\[［]\d+[\]］]\s*/, '').trim();
  let at = whole ? together(flat, ws) : -1;
  if (at < 0) for (const w of ws) { const i = flat.search(w.source ? w : loose(w, 'i')); if (i >= 0 && (at < 0 || i < at)) at = i; }
  let start = at > 60 ? flat.lastIndexOf(' ', at - 40) + 1 : 0;
  if (start < 0) start = 0;
  const piece = (start ? '… ' : '') + flat.slice(start, start + 150) + (flat.length > start + 150 ? ' …' : '');
  let html = esc(piece);
  for (const w of ws) html = w.source ? html.replace(w, (m, law, gap, art) => (/[가-힣\d]/.test(gap) ? `<mark>${law}</mark>${gap}<mark>${art}</mark>` : `<mark>${m}</mark>`)) : html.replace(loose(esc(w), 'gi'), (m) => `<mark>${m}</mark>`);
  return html;
}
// a decision's line. hint: what the line knows of it (its name, day, field, common name, 주요판례 card) — its sheet looks it up
// by these too when its number finds nothing, and shows them then
function caseRow(no, name, meta, result, order, hint = {}, says = '') {
  if (!no) return '';
  const h = ['name', 'date', 'area', 'nick', 'seq', 'joined'].map((k) => (hint[k] ? ` data-c${k}="${esc(hint[k])}"` : '')).join('');
  return caseRowFav(`<button type="button" class="lrow${says ? ' pq-row' : ''}" data-case-open="${esc(no)}"${h}><b>${esc(unbroken(name || no))}</b><span${says || order ? '' : ' class="lrow-end"'}>${esc(unbroken(meta.filter(Boolean).join(' · ')))}${result ? `\u00a0·\u00a0<em${cases.struck(result) ? ' class="cn-res cn-hot"' : ''}>${esc(result)}</em>` : ''}</span>${says ? `<span class="pq-snip on${order ? '' : ' lrow-end'}">${says}</span>` : ''}${order ? `<span class="lr-o lrow-end">${esc(cases.orderLine(order))}</span>` : ''}</button>`, { ...hint, name: hint.name || name, no });
}
// a row's outcome said as the decision's own 주문 has it
function sayResult(row, said) {
  const at = $('span', row), em = $('em', at) || el('em'); if (!said) return;
  if (!em.isConnected) at.append('\u00a0·\u00a0', em);
  setText(em, said); em.className = cases.struck(said) ? 'cn-res cn-hot' : '';
}
const hintOf = (el) => (el ? { name: el.dataset.cname || '', date: el.dataset.cdate || '', area: el.dataset.carea || '', nick: el.dataset.cnick || '', seq: el.dataset.cseq || '', joined: el.dataset.cjoined === 'true' } : {});   // (joined: its line wrote '2012헌마190등(병합)': cited with 등 even when its decision cannot be read)
// a section of answers that keeps its place (.slot): its one-line head — title, count, state — is there from the start
function lawSec(kind, title, way = '') { return `<section class="law-sec slot is-wait" data-sec="${kind}"><h2 class="sec-h slot-h">${title} <span class="sec-n"></span><span class="slot-st">검색 중</span>${way}</h2><div class="list law-list"></div></section>`; }
// its state once answered: rows (the head says how many), or none (the section stays, one quiet line)
const NONE = OPEN ? '찾지 못했습니다' : '없음';
function slotState(sec, n, note = '', why = '') {
  if (sec.classList.contains('is-wait')) sec.classList.remove('is-wait');
  if (sec.classList.contains('is-empty') !== !n) sec.classList.toggle('is-empty', !n);
  const st = $('.slot-st', sec);
  if (st) { setText(st, n ? '' : OPEN && note === '없음' ? NONE : note || NONE); setAttr(st, 'title', why || null); }
}
// a late answer, with sections under it already drawn: the rows wait behind 보기 in the head (a tap opens them)
function slotFold(sec, label, open) {
  sec.classList.add('is-folded');
  const h = $('.slot-h', sec), n = $('.sec-n', sec);
  if (n && !n.textContent) n.textContent = label;   // (the count in the head; the button opens the rows)
  let b = h.querySelector('.slot-more:not(.of-all, .ask-again)');
  if (!b) { b = el('button', 'slot-more'); b.type = 'button'; h.appendChild(b); }
  b.textContent = '보기'; b.setAttribute('aria-expanded', 'false');
  b.setAttribute('aria-label', `${label} 보기`);
  b.onclick = (e) => { e.stopPropagation(); sec.classList.remove('is-folded'); b.remove(); if (open) open(); };
}
// what could not be had: asked for again, by the button in its head (again(true): pressed, not the line come back)
function slotAgain(sec, again) {
  const b = el('button', 'slot-more ask-again', '다시 시도'); b.type = 'button';
  $('.slot-h > .ask-again', sec)?.remove(); $('.slot-h', sec).append(b);
  b.onclick = (e) => { b.remove(); sec.classList.add('is-wait'); setText($('.slot-st', sec), '검색 중'); again(!!e); };
}
const leadSec = (box) => box.querySelector('section.law-sec:not(.is-empty)');   // (what is read first: the first section that has not come up empty)
const slotBelow = (sec) => { for (let n = sec.nextElementSibling; n; n = n.nextElementSibling) if (!n.hidden && n.matches('.x-cases, section:not(.is-folded, .is-empty, .is-wait:not(:has(.lrow, .row)))')) return true; return false; };   // (something to read there: a bare head may be pushed down)
const MO_KINDS = ['expc', 'admrul', 'ordin'];   // (법제처's)
const secTrouble = (kind, e) => (navigator.onLine === false || offline(e) ? unreached('검색할 수 있습니다', '검색해 보세요') : kind === 'court' ? '지금은 판결 색인에 닿지 않습니다' : MO_KINDS.includes(kind) ? '지금은 법제처 자료에 닿지 않습니다' : '지금은 헌법재판소 자료에 닿지 않습니다');
// one section of answers, a page at a time; resolves to how many there are in all. A slot keeps its place whatever comes
// (none: its head says so); another section (행정규칙 · 자치법규) is quiet, shown only once it has rows
// what narrows a list of cases and puts the newest first, in its head: of 헌재's what its answer has of them (hjq.page: kinds, marks)
const YEARS = [['', '모든 기간'], ['1', '올해'], ['3', '최근 3년'], ['5', '최근 5년'], ['10', '최근 10년'], ['20', '최근 20년']], ORDER = [['', '관련도순'], ['1', '최신순']];
const narrowBy = { hj: (r) => [['res', '결과', [['', '모든 결과'], ...r.kinds.map((k) => [k, k])]], ['kind', '사건', [['', '모든 사건'], ...r.marks.map((k) => [k, k])]]], court: () => [['court', '법원', [['', '모든 법원'], ['대법원', '대법원'], ['하급심', '하급심']]]] };
// (what was chosen is kept with the question's place in the history: chosen(kind))
const chosen = (kind) => (sameNav(history.state?.nav, navNow()) && history.state.only?.[kind]) || null;
function narrowHead(sec, by, only, again) {
  const kind = sec.dataset.sec, on = only || {}, own = (k, list) => (on[k] && !list.some(([v]) => v === on[k]) ? [...list, [on[k], on[k]]] : list);
  const bar = el('span', 'pp-nar cs-nar', [...by, ['years', '기간', YEARS], ['newest', '순서', ORDER]].filter((x) => x[2].length > 2 || x[0] === 'newest' || on[x[0]]).map(([k, name, list]) => `<select name="${k}" aria-label="${name}">${own(k, list).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`).join(''));
  for (const x of bar.children) { x.value = on[x.name] || ''; x.classList.toggle('on', !!x.value); }
  $('.sec-n', sec).after(bar);
  bar.onchange = () => {
    const now = [...bar.children].filter((x) => { x.classList.toggle('on', !!x.value); return x.value; });
    sec._only = now.length ? Object.fromEntries(now.map((x) => [x.name, x.value])) : null;
    if (sameNav(history.state?.nav, navNow())) history.replaceState({ ...history.state, only: { ...history.state.only, [kind]: sec._only } }, '');
    sec.classList.add('is-wait'); $('.sec-n', sec).textContent = ''; setText($('.slot-st', sec), '검색 중');
    again(sec._only);
  };
}
async function fillSec(box, kind, ask, live, keep, page = 1, only = null) {
  const sec = $(`[data-sec="${kind}"]`, box); if (!sec) return 0;
  const list = $('.law-list', sec), n = $('.sec-n', sec), slot = sec.classList.contains('slot');
  const press = (b, p) => { b.onclick = () => { b.onclick = null; b.textContent = '불러오는 중…'; fillSec(box, kind, ask, live, keep, p, only); }; };   // (once: pressed twice, a page would come twice)
  try {
    const r = await ask(page, only);
    if (!live() || (sec._only || null) !== only) return 0;
    const late = slot && page === 1 && !('tap' in sec.dataset) && sec._only === undefined && box._slots && box._slots.shown && slotBelow(sec) && leadSec(box) !== sec;   // (answered after the screen was drawn; the first section — what was asked about — is never folded, nor one narrowed by hand)
    const stay = page === 1 && box._slots && box._slots.shown ? anchorOf(list.closest('.content')) : null;   // (the first section, answering while those under it are read)
    if (page === 1) { list.innerHTML = ''; sec._gone = 0; }
    const more = list.querySelector('.more'); if (more) more.remove();
    const left = () => r.total - sec._gone, moreText = () => (r.cut ? '더 보기' : `더 보기 · ${list.querySelectorAll('.lrow').length} / ${left()}`);
    if (!r.total && page === 1 && kind === 'court' && r.common) {
      if (slot) { slotState(sec, 0, '너무 흔한 낱말이라 이 말만으로는 검색하지 않았습니다', '다른 말을 함께 넣어 보세요'); return 0; }
      list.innerHTML = '<p class="none">너무 흔한 낱말이라 법원 판결은 이 말만으로 검색하지 않았습니다 · 다른 말을 함께 넣어 보세요</p>'; return 0;
    }
    if (slot && page === 1 && narrowBy[kind] && (only || r.total > 4) && !$('.cs-nar', sec)) narrowHead(sec, narrowBy[kind](r), only, (few) => fillSec(box, kind, ask, live, keep, 1, few));
    if (!r.total && page === 1) { if (slot) { n.textContent = ''; slotState(sec, 0, only ? '없음' : missed(r)); } else if (keep) list.innerHTML = '<p class="none">없습니다</p>'; else sec.hidden = true; return 0; }
    // (헌재's: those holding every word, three rows at least, then the courts' judgments; the similar ones by 더 보기)
    const near = r.rows.findIndex((x) => x.near), few = Math.max(3, near), brief = page === 1 && kind === 'hj' && near >= 0 && r.rows.length > few && !sec._brief, shown = brief ? r.rows.slice(0, few) : r.rows; sec._brief ||= brief;
    // (법원 판결: those holding every word first; then, when they are few, the similar ones — those holding the most of the
    // words — under one line saying so, once, also after 더 보기. The count says how many hold every word — or, of 헌재's, that
    // these are the similar ones: near)
    // (the cases on an article as it stood before a 전부개정 come after those on today's, each such group under its line:
    // '2021. 1. 12. 전부개정 전 제22조', also after 더 보기)
    let was = page > 1 ? sec._was || '' : '';
    const oldHead = (x) => { const on = x.was && x.was !== was; was = x.was || ''; return on ? `<p class="none pq-near">${esc(x.was)}</p>` : ''; };
    const rows = shown.map((x) => oldHead(x) + lawRow[kind](x)), found = kind === 'court' ? '판결' : '결정';
    sec._was = was;
    if (near >= 0 && near < shown.length && !list.querySelector('.pq-near')) rows.splice(near, 0, `<p class="none pq-near">${r.exact ? `여기부터 비슷한 ${found}` : `모든 낱말이 든 ${found}은 없어 비슷한 ${found}을 보입니다`}</p>`);
    if (page === 1 && r.timeline) rows.unshift(r.timeline);   // (the flow by year, drawn with the first rows: no shift)
    list.insertAdjacentHTML('beforeend', rows.join(''));
    const nearN = r.exact != null ? r.total - r.exact : 0, oldN = r.now != null ? r.total - r.now : 0;
    const and = (k, more) => `${k ? `${k.toLocaleString()}건 · ` : ''}${more}`;
    n.textContent = [r.cut ? '' : nearN > 0 ? and(r.exact, `비슷한 ${found} ${nearN.toLocaleString()}건`) : oldN > 0 ? and(r.now, older(r)) : `${left().toLocaleString()}건`, missed(r)].filter(Boolean).join(' · ');
    if (slot && page === 1) { slotState(sec, r.total); if (late) slotFold(sec, r.cut ? '' : `${(r.exact || r.now || r.total).toLocaleString()}건`); }
    // (rows that turn out not to hold the word: counted out with them; when none of a page is left, the next one)
    const drop = (rows) => {
      rows.forEach(dropRow);
      sec._gone += rows.length;
      const m = list.querySelector('.more');
      n.textContent = left() ? `${left().toLocaleString()}건` : '';
      if (!left()) slotState(sec, 0); else if (m && m.onclick) { m.textContent = moreText(); if (page < 3 && !list.querySelector('.lrow')) m.click(); }
    };
    // (the index of every two-letter piece leaves out only one-letter words and words with digits; an index built before it
    // left out the commonest words too, and says so)
    if (kind === 'hj') for (const b of list.querySelectorAll('[data-case-open]')) cases.readResult(b.dataset.caseOpen).then((said) => sayResult(b, said), () => {});
    if (kind === 'court') { courtSnips(list, naming.hangulize(lawQ()), live, drop); if (page === 1 && r.left && r.left.length) list.insertAdjacentHTML('afterbegin', `<p class="none pq-left">‘${esc(r.left.join(' '))}’은(는) ${r.left.every((w) => w.length < 2 || /\d/.test(w)) ? '한 글자이거나 숫자가 든 말이라 따로 검색하지 않았습니다' : '너무 흔해 빼고 검색했습니다'}</p>`); }
    if (list.querySelectorAll('.lrow').length < left() && r.rows.length) {
      list.insertAdjacentHTML('beforeend', `<button type="button" class="more">${moreText()}</button>`);
      press(list.lastElementChild, brief ? 1 : page + 1);
    }
    stay?.();
    return r.total;
  } catch (e) {
    if (!live()) return 0;
    const more = list.querySelector('.more');
    const mo = MO_KINDS.includes(kind);
    const why = secTrouble(kind, e);
    if (page === 1) { sec.dataset.off = ''; if (sec._only !== undefined) list.innerHTML = n.textContent = ''; }   // (not the rows of the last choice)
    if (page > 1 && more) { more.textContent = '불러오지 못했습니다 · 다시 시도'; press(more, page); }   // the rows already shown stay
    else if (mo && e && e.code === 'no_key') { slotState(sec, 0); sec.hidden = true; }   // (a server without 법제처's key: nothing to show)
    else if (slot) { slotState(sec, 0, why); slotAgain(sec, () => fillSec(box, kind, ask, live, keep, page, only)); }
    else list.innerHTML = `<p class="none">${why}</p>`;
    return 0;
  }
}
const lawErr = (e) => (offline(e) ? unreached('볼 수 있습니다', '검색해 보세요') : e && e.code === 'nolaw' ? '그 이름의 법령을 찾지 못했습니다. 정식 이름이나 약칭으로 검색해 보세요' : e && e.code === 'repealed' ? `폐지된 법률입니다${goneText(e)}` : '지금은 불러오지 못했습니다');
// a repealed law: ' (1994. 3. 16. 폐지 · 뒤를 이은 법률: 공직선거법)' — what laws.lawText knows of it
const goneText = (e) => { const t = [e && e.date ? `${laws.dateText(String(e.date).replace(/-/g, ''))} 폐지` : '', e && e.now ? `뒤를 이은 법률: ${esc(e.now)}` : ''].filter(Boolean).join(' · '); return t ? ` (${t})` : ''; };
// a law asked by the name it had before (laws.oldLaw): '공직선거및선거부정방지법은 2005. 8. 4. 공직선거법으로 이름이 바뀌었습니다'
// (art: under one article, whose number a 전부개정 may have changed)
const finalC = (w) => { const c = String(w || '').charCodeAt(String(w || '').length - 1) - 0xac00; return c >= 0 && c < 11172 ? c % 28 : 0; };   // (받침: 0 none, 8 ㄹ)
function renamedNote(o, art) {
  if (!o || o.gone || !o.now) return '';
  const fin = finalC(o.now);
  const how = o.whole ? `${o.date} 전부개정되어 ${o.now}${fin ? '이' : '가'} 되었습니다${art ? ' · 조문 번호가 다를 수 있습니다' : ''}` : `${o.date} ${o.now}${fin && fin !== 8 ? '으로' : '로'} 이름이 바뀌었습니다`;
  return `<p class="lc-ahead lc-old lc-renamed">${esc(o.name)}${finalC(o.name) ? '은' : '는'} ${esc(how)}</p>`;
}
// a chapter's name, its own notes (<신설 2005.8.4>, <개정 …>) kept quiet beside it
const chTitle = (t) => { const m = /^(.*?)\s*(<[^<>]*>\s*)+$/.exec(t); return m ? `${esc(m[1])} <small>${esc(t.slice(m[1].length).trim())}</small>` : esc(t); };
// a coming amendment (or a text not yet in force) as the article and the law show it
const aheadNote = (law) => `<p class="lc-ahead">${esc(laws.dateText(law.rev))}부터 시행되는 조문입니다. 지금 시행 중인 조문은 <a href="${laws.lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터</a>에서 확인하세요.</p>`;
function pendingNote(law, x) {
  if (!law.next) return '';
  const pend = laws.pendingArt(law, x);
  // (each article on its own day — law.next.when: the law's other days are other articles', not this one's)
  const later = law.later && law.later.length && !law.next.when ? ` 그 뒤 ${law.later.map((r) => laws.dateText(r)).join(', ')}에도 시행 예정 개정이 있습니다.` : '';
  if (!pend) return `<p class="lc-same">${esc(laws.dateText(law.next.rev))} 시행 예정 개정이 있으나 이 조문은 그대로입니다.${esc(later)}</p>`;
  if (!pend.art) return `<p class="lc-ahead">${esc(pend.date)}부터 이 조문은 없어집니다.</p>`;
  return `<details class="lc-next" open><summary>${esc(pend.date)}부터 이렇게 바뀝니다</summary><div class="lc-t">${diffParas(x, pend.art)}</div></details>${later ? `<p class="lc-same">${esc(later.trim())}</p>` : ''}`;
}
// the coming text, paragraph by paragraph: what it adds marked, what it drops struck through (신구 대비 in place)
const diffParas = (today, coming) => laws.pendingParas(today, coming).map((p) => (p.diff
  ? `<p class="chg">${p.diff.map(([k, t]) => (k === '=' ? esc(t) : k === '+' ? `<ins>${esc(t)}</ins>` : `<del>${esc(t)}</del>`)).join('')}</p>`
  : `<p>${cases.linkCases(p.text)}</p>`)).join('');
// an article of 헌법 or 헌법재판소법, the paragraph asked for picked out; the articles before and after one tap away
// old: { old, by } when the article was opened from a citation of its old text (a judgment's 구 …법(… 개정되기 전의 것)) —
// the card says above the text that it is today's, and leads to the article's 연혁 for the version meant
async function articleCard(box, a, live, old = null) {
  // (a place held for it: its quiet lines in the card's size, .slot-art — else one line)
  box.innerHTML = box.classList.contains('slot-art') ? '' : '<div class="law-card"><p class="none">조문을 불러오는 중…</p></div>';
  // (the 위헌·헌법불합치 band is drawn with the card when the list is at hand within a moment — not put in above the text later)
  const ucP = typeof laws.unconstList === 'function' ? Promise.resolve().then(() => laws.unconstList()).catch(() => null) : Promise.resolve(null);
  let law;
  try { law = await laws.lawText(a.law); } catch (e) { if (live()) { box.innerHTML = lawLinkCard(a, e?.code, e); if (!/nolaw|repealed/.test(e?.code)) cases.askAgain(box, () => articleCard(box, a, live, old)); } return null; }
  if (!live()) return null;
  const context = old ? cases.caseLawNote(old.by, old.caseDate) : '';
  const contextHtml = context ? `<p class="law-note faint">${esc(context)}</p>` : '';
  if (a.art === '전문') {   // 헌법 전문: the preamble itself
    box.innerHTML = `<div class="law-card"><div class="lc-h"><b>헌법 전문</b><span>${esc(law.title || law.full)}</span></div>
      ${contextHtml}<div class="lc-t">${law.preamble ? `<p>${esc(law.preamble)}</p>` : '<p class="none">전문을 불러오지 못했습니다</p>'}</div>
      <div class="lc-acts"><span class="sp"></span><button type="button" class="btn ghost small lc-copy">복사</button><a class="btn ghost small" href="${laws.lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터</a><span class="sp"></span><button type="button" class="btn ghost small" data-lq="헌법 제1조">제1조 ›</button></div></div>`;
    $('.lc-copy', box).onclick = () => copyText(`대한민국헌법 전문\n${law.preamble || ''}`.trim());
    return law;
  }
  let x = laws.findArt(law, a.art, a.sub), coming = false;
  const name = a.law === '헌법' ? '헌법' : law.full;
  if (!x && law.next) { x = laws.findArt(law.next, a.art, a.sub); coming = !!x; }   // an article the coming amendment adds
  // (a 구법 article today's law no longer has: the citation is right, the text is gone — said so, with the versions compared)
  if (!x && old?.old) { box.innerHTML = `<div class="law-card"><p class="lc-ahead lc-old">${esc(cases.oldBand(old.old, old.by, true))}</p><p class="none">${esc(law.full)}의 마지막 조문은 ${laws.artLabel(law.arts[law.arts.length - 1])}</p><div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a></div></div>`; return law; }
  if (!x) { box.innerHTML = `<div class="law-card">${contextHtml}${renamedNote(laws.oldLaw(a.law), true)}<p class="none">${esc(law.full)}에서 그 조문을 찾지 못했습니다 · 마지막 조문은 ${laws.artLabel(law.arts[law.arts.length - 1])}</p>${context ? `<div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a></div>` : ''}</div>`; return law; }
  const list = coming ? law.next.arts : law.arts, i = list.indexOf(x), prev = list[i - 1], next = list[i + 1];
  const ps = laws.paras(x), pick = a.para && ps[a.para - 1] ? a.para : 0;
  const go = (y, text) => `<button type="button" class="btn ghost small" data-lq="${esc(name + ' ' + laws.artLabel(y))}">${text}</button>`;
  const uc = await Promise.race([ucP, new Promise((ok) => setTimeout(() => ok(null), 600))]);
  if (!live()) return null;
  let band = '';
  try { band = uc && uc.idx && typeof laws.ucArticleBand === 'function' ? laws.ucArticleBand(uc.idx, law.full, x.art, x.sub) : ''; } catch (e) { band = ''; }
  box.innerHTML = `<div class="law-card"${uc && uc.idx ? ' data-vb=""' : ''}>
    ${artCardFav({ law: name, art: x.art, sub: x.sub, head: x.title })}<div class="lc-h"><b>${esc(name)} ${laws.artLabel(x)}${x.title ? `<span class="lc-tt">(${esc(x.title)})</span>` : ''}</b><span>${esc([String(x.chapter || '').replace(/\s*(?:<[^<>]*>\s*)+$/, ''), law.src ? law.title : ''].filter(Boolean).join(' · '))}</span></div>
    ${old?.old ? `<p class="lc-ahead lc-old">${esc(cases.oldBand(old.old, old.by, false, coming || law.ahead ? 'upcoming' : 'current'))}<button type="button" class="law-eg lc-oldh" hidden>${old.by === 'typed' ? '연혁 보기' : '인용문 기준 연혁 보기'}</button></p>` : renamedNote(laws.oldLaw(a.law), true) + (context ? `<p class="law-note">${esc(context)} · ${coming || law.ahead ? '아래는 시행 예정 조문' : '아래는 현행 조문'} <button type="button" class="law-eg lc-oldh" hidden>연혁 보기</button></p>` : '')}
    ${a.via === 'abbr' && typeof laws.foundAs === 'function' ? `<p class="law-note faint lc-via">‘${esc(a.law)}’ · ${esc(laws.foundAs(law.full))}</p>` : ''}
    ${law.ahead ? aheadNote(law) : coming ? `<p class="lc-ahead">${esc(typeof laws.comingDay === 'function' ? laws.comingDay(law, x) : laws.dateText(law.next.rev))}부터 시행되는 개정으로 새로 생기는 조문입니다.</p>` : ''}
    ${band}<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${cases.linkCases(t, '', null, '', name)}</p>`).join('')}</div>
    ${coming || law.ahead ? '' : pendingNote(law, x)}
    <div class="lc-hist-at"></div>
    <div class="lc-acts">${prev ? go(prev, '‹ ' + laws.artLabel(prev)) : ''}<span class="sp"></span><button type="button" class="btn ghost small lc-copy">복사</button><button type="button" class="btn ghost small ev-add">메모에 담기</button>${typeof x.art === 'number' && !coming ? '<button type="button" class="btn ghost small lc-watch" aria-pressed="false"></button>' : ''}<a class="btn ghost small" href="${laws.lawGoKr.article(law.full, x.art, x.sub)}" target="_blank" rel="noopener">국가법령정보센터</a><span class="sp"></span>${next ? go(next, laws.artLabel(next) + ' ›') : ''}</div>
  </div>`;
  linkByl($('.lc-t', box), law.full);   // ('별표 23과 같다': the card's own law's 별표)
  const wb = $('.lc-watch', box);
  if (wb) { const wa = { law: a.law, art: x.art, sub: x.sub || 0, para: a.para || 0 }; (wb._paint = () => watchBtn(wb, !!watchOf(wa)))(); wb.onclick = () => watchToggle(wa, wb); }
  // (the law in force is copied as it is cited, by its name and number; one still to come, or one opened from a citation of an
  // older text, says of which day it is — as every memo does)
  const soon = coming || law.ahead, day = coming && typeof laws.comingDay === 'function' ? laws.comingDay(law, x) : laws.dateText(String((coming ? law.next : law).rev || '').replace(/-/g, ''));
  const at = `${law.full} ${laws.artLabel(x)}${pick ? ` 제${pick}항` : ''}`, dated = laws.datedArt(at, day, soon);
  $('.lc-copy', box).onclick = () => copyText(`${soon || old ? dated : at}\n${pick ? ps[pick - 1] : x.text}`);
  $('.ev-add', box).onclick = () => showEvidence({ kind: '법령', title: name + ' ' + laws.artLabel(x), cite: dated, url: laws.lawGoKr.article(law.full, x.art, x.sub) }, box);
  const hp = histSec($('.lc-hist-at', box), law, x, live);
  if (typeof labnext === 'function') labnext('lawCard', box, { law, x, old, live });   // LABNEXT-HOOK 1/4 (그때 조문 · 신구조문 대비)
  if (old?.old || context) oldHist(box, old?.old || '');
  // (its 연혁 line comes with the card when it is found within a moment: what goes under the card is put there after it)
  await Promise.race([hp, new Promise((ok) => setTimeout(ok, 500))]);
  return law;
}
/* An article of a law as it read before a 전부개정 (or before its law was repealed): today's article of the same number is
   another article, so it is never this card's body. The card says what happened ('2009. 2. 6. 전부개정 전 조문입니다'), shows
   the old text when the record has it (laws.versionAt, through laws.successor), the articles of today's law that took it over
   — the checked map first, then the likest by title and words — the way to 국가법령정보센터's 신구법 비교, and, folded, today's
   article of that number for what it is ('현행 제58조(다른 내용) 보기'). */
const dotDayOf = (t) => { const m = /((?:19|20)\d{2})\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})/.exec(String(t || '')); return m ? `${m[1]}. ${Number(m[2])}. ${Number(m[3])}.` : ''; };
async function oldArticleCard(box, a, live, old, o) {
  box.innerHTML = box.classList.contains('slot-art') ? '' : '<div class="law-card"><p class="none">조문을 불러오는 중…</p></div>';
  const day = dotDayOf(old && old.old) || (o && o.gone ? dotDayOf(o.gone) : o ? o.date : '');
  const s = await laws.successor(a.law, a.art, day, { sub: a.sub }).catch(() => null) || { whole: true, note: '', now: '', candidates: [] };
  if (!live()) return null;
  const now = s.now || (o && o.now) || (o ? '' : a.law), name = o ? o.name : a.law;
  const label = `구 ${name} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
  const until = s.day || day, what = o && o.gone ? `${day} 폐지된 법률의 조문` : `${until ? until + ' ' : ''}전부개정 전 조문`;
  const oldT = s.old && s.old.text ? s.old : null;
  const ps = oldT ? laws.paras({ text: typeof laws.histText === 'function' ? laws.histText(oldT.text) : oldT.text }) : [];
  const pick = a.para && ps[a.para - 1] ? a.para : 0;
  const why = { map: '확인된 대응 조문', title: '제목이 같음', text: '내용이 비슷함', words: '낱말이 겹침' };
  const cands = (s.candidates || []).filter((c) => c && c.law && typeof c.art === 'number');
  const cand = (c) => `<button type="button" class="lrow lc-succ" data-lq="${esc(`${c.law} 제${c.art}조${c.sub ? '의' + c.sub : ''}`)}"><b>${esc(c.law)} 제${c.art}조${c.sub ? '의' + c.sub : ''}${c.title ? ` <span class="lc-tt">(${esc(c.title)})</span>` : ''}</b><span>${esc(why[c.why] || (c.score >= 1 ? '확인된 대응 조문' : '비슷한 조문'))}</span></button>`;
  const cmp = now ? `<a class="btn ghost small" href="${laws.lawGoKr.oldNew(now)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a>` : `<a class="btn ghost small" href="${laws.lawGoKr.search(name)}" target="_blank" rel="noopener">국가법령정보센터에서 검색</a>`;
  const same = now && !(o && o.gone && !s.candidates.length) ? `<details class="lc-cur"><summary>현행 ${esc(now)} ${laws.artLabel(a)}(다른 내용) 보기</summary><div class="lc-cur-in"><p class="none">불러오는 중…</p></div></details>` : '';
  const context = old ? cases.caseLawNote(old.by, old.caseDate) : '';
  box.innerHTML = `<div class="law-card lc-oldart">
    <div class="lc-h"><b>${esc(label)}</b><span>${esc(what)}</span></div>
    ${context ? `<p class="law-note faint">${esc(context)}</p>` : ''}
    <p class="lc-ahead lc-old">${esc(s.note || `${what}입니다. 같은 번호의 현행 조문은 다른 조문입니다.`)}</p>
    ${ps.length ? `<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${cases.linkCases(t)}</p>`).join('')}</div><p class="law-note faint">${esc([oldT.d ? `${histDate(oldT.d)} 공포된 판` : '그때의 판', '출처 법제처'].join(' · '))}</p>`
      : `<p class="law-note">그때 조문의 글은 이 앱의 기록에 없습니다 · 국가법령정보센터의 신구법 비교나 연혁에서 볼 수 있습니다</p>`}
    <h4 class="lc-sub">이 조문을 이어받은 현행 조문${cands.some((c) => c.score >= 1) ? '' : '(후보)'}</h4>
    ${cands.length ? `<div class="list law-list lc-succs">${cands.map(cand).join('')}</div>` : '<p class="none">이어받은 현행 조문을 찾지 못했습니다 · 신구법 비교에서 확인해 보세요</p>'}
    ${same}
    <div class="lc-acts">${ps.length ? '<button type="button" class="btn ghost small lc-copy">복사</button><button type="button" class="btn ghost small ev-add">메모에 담기</button>' : ''}<span class="sp"></span>${cmp}</div>
  </div>`;
  const cp = $('.lc-copy', box);
  if (cp) $('.ev-add',box).onclick=()=>showEvidence({kind:'법령',title:label,cite:label+' ('+what+')',url:now?laws.lawGoKr.oldNew(now):''},box);
  if (cp) cp.onclick = () => copyText(`${label} (${what})\n${pick ? ps[pick - 1] : ps.join('\n')}`);
  const det = $('.lc-cur', box);
  if (det) det.addEventListener('toggle', async () => {
    const inn = $('.lc-cur-in', det); if (!det.open || inn.dataset.done) return; inn.dataset.done = '1';
    try {
      const law = await laws.lawText(now), x = laws.findArt(law, a.art, a.sub);
      inn.innerHTML = x ? `<p class="law-note faint">지금의 ${esc(law.full)} ${laws.artLabel(x)}${x.title ? `(${esc(x.title)})` : ''} — 위 조문과는 다른 조문입니다</p><div class="lc-t">${laws.paras(x).map((t) => `<p>${cases.linkCases(t)}</p>`).join('')}</div><p><button type="button" class="law-eg" data-lq="${esc(law.full + ' ' + laws.artLabel(x))}">현행 조문으로 가기 ›</button></p>` : `<p class="none">${esc(law.full)}에는 지금 그 번호의 조문이 없습니다</p>`;
    } catch (e) { delete inn.dataset.done; inn.innerHTML = `<p class="none">${lawErr(e)}</p>`; }
  });
  return null;
}
// the old-text band's way into the article's 연혁 (histSec): shown once the 연혁 fold is there; it opens the fold and, once
// its versions are drawn, the one the note means — for "2011. 3. 31. 개정 전" the newest before that day, for "… 개정된 것"
// the newest on or before it (the versions are newest first, each headed by its date)
function oldHist(box, note) {
  const b = $('.lc-oldh', box), det = $('.lc-hist', box);
  if (!b || !det) return;
  const show = () => { b.hidden = det.hidden || det.dataset.none === '1'; };   // (the fold that found no record: no way into it)
  new MutationObserver(show).observe(det, { attributes: true, attributeFilter: ['hidden', 'data-none'] });
  show();
  const dash = (t) => { const m = /((?:19|20)\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})/.exec(t || ''); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
  // ("… 시행 전" dates the version by the day the change took effect: each version's 시행 day, said beside its date when it differs)
  const day = dash(note), before = / 전$/.test(note || ''), byEff = / 시행 전$/.test(note || '');
  b.onclick = () => {
    det.open = true;
    det.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (!day) return;
    const t0 = Date.now();
    const pick = () => {
      if (!det.isConnected) return;
      const vs = [...det.querySelectorAll('.hs-v')];
      if (!vs.length) { if (Date.now() - t0 < 15000) setTimeout(pick, 300); return; }
      const hit = vs.find((d) => {
        const at = byEff ? d.dataset.eff : dash(($('summary b', d) || {}).textContent);
        return at && (before ? at < day : at <= day);
      });
      if (hit) { hit.open = true; setTimeout(() => hit.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60); }
    };
    pick();
  };
}
export { moreOf, sayResult, askLaw, readyBox, caseCard, lawView, lawQ, citedCase, articleAsk, countOf, caseLike, oneCase, caseAsks, theArticle, lawNameRow, defRow, titled, officialLaws, secTrouble, lawSec, slotState, slotFold, slotAgain, keepAnchor, cnReady, refOf, courtSnips, unhash, syncFind, frameHtml, setAsked, staleAsked, shortLaw, renderLaw, lawDrawn, tlGo, lawRow, ruleRows, hintOf, askedHere, lawErr, goneText, chTitle, aheadNote, diffParas, articleCard, dotDayOf };
