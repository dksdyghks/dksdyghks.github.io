// 책장 (app.js's part): 헌재 결정, and the 판례 and 법령 screens
import * as api from './api.js';
import * as store from './store.js';
import { naming, cases, laws, papers, research, moleg, rules, precq, ccnews, $, esc, el, unreached, offline, S, I } from './app.js';
import { watchOf, watchCounts, watchToggle, watchSeen, watchBtn, watchRowHtml } from './app-prefs.js';
import { imeWhole } from './naming.js';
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
import { allHome, allMore, allView } from './app-find-all.js';
import { start as freshStart } from './fresh.js';
import { answerTop, asAsked, isStep, nav, noteScroll, paintBack, toast, sheet, closeSheet, confirmBox } from './app-ui.js';
/* ---------- 헌재 결정: a card in 찾기, and the decision in a sheet ---------- */
async function caseCard(box, no, live, typed = '') {
  const head = '<h2 class="sec-h">헌재 결정</h2>';
  // (a citation typed or pasted with its day — 헌재 2006. 3. 30. 2005헌마19 — whose day is not the court's: said, under the card)
  const tm = /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?/.exec(String(typed || '').split(/\d{2,4}\s*헌/)[0] || '');
  const said = tm ? `${tm[1]}. ${Number(tm[2])}. ${Number(tm[3])}.` : '';
  const dayNote = (d) => (said && d && d.date && d.date !== said ? `<p class="none cs-day">입력한 날짜(${esc(said)})와 다릅니다 · 선고일 ${esc(d.date)}</p>` : '');
  // (cited in full — 헌재 2014. 12. 19. 2013헌다1, 판례집 26-2하, 1 — once its 판례집 book is read; marked until then: citeHtml)
  const card = (d) => `${head}<button type="button" class="case-card" data-case-open="${esc(no)}"><b>${esc(d.name || no)}</b><span>${cases.citeHtml(d)}${d.result ? ' · ' + esc(d.result) : ''}</span>${d.order || d.points ? `<em>${esc(d.order ? cases.orderLine(d.order) : d.points.split('\n')[0])}</em>` : ''}</button>${dayNote(d)}`;
  box.innerHTML = head + '<p class="none">헌법재판소 판례정보에서 검색 중…</p>';
  try {
    const d = await cases.decision(no, (pre) => { if (live()) box.innerHTML = card(pre); });
    if (!live()) return;
    if (d) { const again = () => { if (live() && box.isConnected) box.innerHTML = card(d); }; box.innerHTML = card(d); cases.book(d).then(again, () => {}); cases.headingOf(no)?.then(again); }
    // not in the court's data: what is known of it, and the sheet with the ways to read it elsewhere
    else box.innerHTML = head + `<button type="button" class="case-card" data-case-open="${esc(no)}"><b>헌재 ${esc(no)}</b><span>${esc(cases.missingLine(no))}</span><em>국가법령정보센터·헌재 판례검색에서 보기 ›</em></button>`;
  } catch (e) {
    if (live()) box.innerHTML = head + `<p class="none">${offline(e) ? unreached('결정을 검색해 보여 드립니다', '검색해 보세요') : '지금은 헌법재판소 판례정보에 닿지 않습니다'}</p>`;
  }
}
/* ---------- 판례 and 법령: two screens, each with its own search (전체, app-find-all.js, is drawn in the same frame) ----------
   판례 (kind 'cases'): 헌재 결정 and the courts' judgments, by case number, words, an article (the cases on it) or a law's name;
   and, for words or a law's name, 법제처's 법령해석례.
   법령 (kind 'law'): every law's articles, by its name or an article — the text, how an article came to read so (연혁), the
   coming amendments, the bills before the Assembly, 법제처's interpretations of the article, the shelf's papers that cite it —
   and, one tap away, its cases in 판례; for words or a law's name, the 행정규칙 and 자치법규 by their names too. A case number
   asked of 법령 goes, on Enter, to 판례, which answers it.
   Each first screen is the owner's research: the provisions the homepage lists (research.json), the cases a paper is about,
   and the laws of each field. */
let recent = null;   // [{ k, q }], newest first: what each screen (전체 and 논문 too) was asked, eight of each at most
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
// 판례 and 법령 have their own search, wide at the top of the page (the shelf's small box in the toolbar is put away here)
// the four kinds in the bar: the one asked for is marked at once (its screen can take a moment to come, the last one dimmed under it)
function paintSwitch() {
  for (const b of document.querySelectorAll('.src-sw [data-src]')) { const on = b.dataset.src === S.view.kind; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
}
function syncFind() {
  paintSwitch();
  // (while 판례 or 법령 is made beside the screen shown, that screen keeps its own frame: changed when the new one is put in)
  const c = $('.content'); if (c && c._staged) return;
  const main = $('.main'), src = lawView() || S.view.kind === 'papers', on = src || S.view.kind === 'write' || S.view.kind === 'memos';
  if (on && lawView() && c && c.children.length && !c.querySelector(':scope > .law-top:not(.pp-top):not([hidden]):not(.is-stale)')) return;   // (not on screen yet: swap sets it)
  if (!main) return;
  if (main.classList.contains('law-mode') !== on) main.classList.toggle('law-mode', on);
  if (main.classList.contains('src-mode') !== src) main.classList.toggle('src-mode', src);   // (자료 검색: its box stands in the bar's place)
}
/* The one frame of 자료 검색, for 전체 · 논문 · 판례 · 법령: the box (.law-top, under its name on a first screen), and
   under it (.law-cols) what was asked and what is told of the answer (.law-side: the question, its numbers)
   beside the answer itself (.law-body) — on a narrow screen, above it. */
// its name, 검색, as drawn (Noto Serif KR ExtraLight, OFL) with the dot of 0128's own mark
const NAME_ART = '<svg viewBox="64 0 1815 968"><path d="M639 351Q625 352 607 356Q589 361 575 366Q532 352 504 331Q499 328 501 323L505 314Q524 317 544 318Q565 320 584 320ZM771 350Q753 349 727 349Q701 349 677 350Q653 350 639 351L584 320Q603 320 638 319Q673 318 710 316Q746 315 771 314ZM480 154Q462 154 428 154Q393 155 356 156Q318 157 287 158Q256 159 245 160Q232 161 210 165Q189 169 176 174Q158 169 139 159Q120 149 106 139Q101 136 103 132L109 120Q127 123 149 124Q171 126 188 126Q199 126 228 126Q256 125 293 124Q330 124 368 124Q405 123 436 122Q466 121 480 120ZM543 160 479 154 476 121 507 104Q514 101 522 104Q530 107 541 113Q552 119 557 122Q562 126 559 133ZM66 610Q63 607 66 604Q164 540 245 465Q326 390 386 310Q445 231 479 154L515 141L543 160Q512 242 444 327Q377 412 284 488Q191 563 84 618Q79 621 76 620ZM758 564Q757 552 756 535Q756 518 756 500Q755 482 755 464Q755 446 755 432V72Q741 57 718 44Q695 32 668 24L674 4Q675 0 684 0Q700 0 722 4Q744 8 765 13Q786 18 799 23Q810 27 810 41L808 90V412Q808 443 806 471Q804 499 800 522Q796 546 790 564ZM347 658Q331 642 299 630L303 615Q304 611 311 611Q324 611 342 612Q359 614 376 616Q394 618 406 621L407 655ZM375 946Q372 938 370 926Q368 915 367 904L347 658L407 651L415 892Q415 912 412 924Q410 937 405 946ZM791 915 396 921 397 887Q430 887 474 886Q517 886 562 885Q608 884 648 882Q688 881 715 880L742 873Q752 870 758 870Q765 869 771 872L795 881Q801 884 801 891Q801 898 798 905Q795 912 791 915ZM741 649Q661 648 572 650Q483 653 404 655L405 621Q435 621 478 620Q522 619 570 618Q617 618 660 616Q703 615 733 613ZM800 657 740 649 730 613 758 599Q765 595 772 599Q780 602 791 608Q802 613 807 617Q811 620 809 627ZM777 875 735 876 740 649 800 656Q798 707 792 764Q785 822 777 875ZM1222 176Q1214 164 1198 152Q1182 139 1163 129L1173 110Q1176 106 1183 107Q1200 110 1218 116Q1236 122 1252 129Q1268 136 1277 143Q1286 149 1286 160ZM1698 596Q1697 579 1696 554Q1696 529 1696 504Q1695 478 1695 460V69Q1682 55 1661 43Q1640 31 1615 24L1621 5Q1622 2 1624 1Q1627 0 1631 0Q1646 0 1667 4Q1688 7 1708 12Q1728 17 1739 22Q1752 26 1750 39L1748 85V440Q1748 466 1746 494Q1744 523 1740 550Q1736 576 1731 596ZM1500 591Q1499 573 1498 548Q1497 524 1497 498Q1497 473 1497 455V122Q1486 109 1466 98Q1447 88 1425 81L1431 62Q1433 57 1441 57Q1455 57 1474 60Q1494 64 1512 68Q1530 73 1541 78Q1551 82 1551 94L1549 135V435Q1549 463 1547 492Q1545 520 1541 546Q1537 572 1532 591ZM1711 346 1535 350V318L1711 314ZM1685 674Q1662 674 1622 674Q1583 674 1536 674Q1489 675 1444 676Q1400 676 1366 677Q1331 678 1317 679Q1301 680 1274 684Q1248 689 1232 695Q1210 688 1189 678Q1168 667 1151 655Q1146 652 1148 647L1154 635Q1174 639 1200 642Q1226 644 1245 644Q1258 644 1290 644Q1323 643 1368 642Q1412 642 1461 641Q1510 640 1556 640Q1601 639 1636 638Q1670 637 1685 636ZM1739 680 1684 674 1680 636 1705 624Q1712 621 1718 624Q1725 627 1735 633Q1745 639 1749 643Q1753 647 1750 654ZM1688 968Q1687 950 1686 926Q1685 903 1684 880Q1684 856 1684 838V674H1739L1737 823Q1737 843 1735 870Q1733 896 1730 922Q1727 948 1722 968ZM1384 506 1196 313 1350 412 1387 428Q1398 441 1409 458Q1420 475 1425 486Q1431 499 1428 506Q1425 513 1417 517Q1409 521 1402 519Q1398 518 1394 514Q1389 510 1384 506ZM1350 412 1347 416 1196 313 1217 284ZM966 553Q963 549 968 545Q1031 490 1082 428Q1133 365 1169 300Q1205 236 1222 176L1286 160Q1286 171 1283 179Q1263 246 1222 314Q1180 381 1120 444Q1060 506 982 560Q977 564 973 560Z"/><circle cx="1833" cy="918" r="46"/></svg>';
const frameHtml = (mode, hint, label, names = '', cls = '') => `<div class="law-top${cls && ` ${cls}-top`}" data-mode="${mode}"><div class="law-hero" aria-hidden="true">${NAME_ART}</div><div class="law-find"><input type="search" placeholder="${hint}" enterkeyhint="search" autocomplete="off" aria-label="${label}"${names && ' aria-autocomplete="list" aria-controls="law-sugg" aria-expanded="false"'}><button type="button" class="ib lf-x" aria-label="지우기" title="지우기">${I.close}</button><button class="lf-ico" type="button" aria-label="검색" title="검색${finePointer() ? ' (Ctrl+K)' : ''}">${I.search}</button></div>${names}</div>
  <div class="law-cols" data-mode="${mode}"><div class="law-side"><h1 class="law-q" hidden></h1><div class="law-told"></div></div><div class="law-body${cls && ` ${cls}-body`}"></div></div>`;
// what was asked, a heading for those who hear the page (the box shows it); a journal's, which no box holds, stands to be read (cls); a first screen has none, and bears the name
function setAsked(cols, q, cls = 'law-q') {
  const h = $('h1', cols), told = $('.law-told', cols);
  for (const x of [cols, cols.previousElementSibling]) if (x) x.classList.toggle('at-home', !q);
  if (h._q === q && h.className === cls) return;
  h._q = q; h.textContent = q; h.hidden = !q; h.className = cls;
  told.classList.remove('is-stale'); told.textContent = ''; told.onclick = told.onchange = null;
}
// the answer there is on its way out: what was said of it is dimmed with it
const staleAsked = (cols) => { for (const x of cols.querySelectorAll('h1, .law-told')) x.classList.add('is-stale'); };
/* A screen's frame (판례 · 법령 · 논문: the search box and the body under it) made apart from the screen shown, and put in its
   place in one frame once it has something to show (stage → swap): what was there stays, dimmed, until then — no frame of
   an empty screen between the two. */
function stage(c, nodes) {
  if (c._staged) for (const x of c._staged) if (!nodes.includes(x)) x.remove();   // (an earlier screen still on its way: given up)
  for (const x of c.children) if (!nodes.includes(x)) x.classList.add('is-stale');
  setAttr(c, 'aria-busy', 'true');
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
  for (const fn of ns.flatMap((n) => n._onShow || [])) fn();
  return true;
}
// the frame shown for this screen, or the one on its way (fresh: just made, not in the page yet)
function lawFrame(c) {
  const mode = S.view.kind, [hint, label] = { cases: ['사건번호 · 낱말 · 조문', '판례 검색'], law: ['법령 이름 · 조문', '법령 검색'], all: ['논문 · 판례 · 법령', '검색'] }[mode];
  const mine = (t) => t && t.dataset.mode === mode && !t.classList.contains('is-stale') && t.parentNode === c;
  const tops = [...c.querySelectorAll(':scope > .law-top:not(.pp-top)')];
  const have = (c._staged || []).find((t) => t.classList && t.classList.contains('law-top') && mine(t)) || tops.find((t) => mine(t) && !t.hidden);
  const parts = (top, fresh) => ({ top, cols: top.nextElementSibling, body: $('.law-body', top.nextElementSibling), fresh });
  if (have) return parts(have, false);   // its own frame (논문 찾기's looks alike, and so does the other screen's: replaced)
  const hold = document.createElement('div');
  hold.innerHTML = frameHtml(mode, hint, label, '<div class="law-sugg" id="law-sugg" role="listbox" aria-label="법령 이름" hidden></div>');
  const frame = parts(hold.firstElementChild, true);
  const inp = $('.law-find input', frame.top), sug = $('.law-sugg', frame.top);
  inp.value = lawQ();
  // asked of the courts' servers: it waits a little longer for the typing to settle, and Enter asks at once
  // the search that runs by itself while typing leaves the names offered where they are (they used to vanish under the
  // finger at that moment); Enter, a name picked, Esc or a tap elsewhere closes them
  const ask = (how = 'push') => {
    clearTimeout(S.qT); if (how !== 'typing') { clearTimeout(S.sugT); hide(); }
    if (!inp.isConnected) return;   // this box was put away (the other screen opened) before its turn
    if (S.view.kind !== mode) {
      // the last screen's box, still shown (dimmed) while the screen just opened is made: what is asked in it is asked of that
      // screen, not lost (판례에서 찾기 › from 법령, then a new question typed before 판례 has come)
      const v = inp.value.trim();
      if (how !== 'typing' && inp.closest('.is-stale') && lawView()) lawGo(v, otherKind(S.view.kind, v) || S.view.kind);   // (an empty box: that screen's first page)
      return;
    }
    const ref = mode === 'all' && paperRef(inp.value);   // (a paper's number or DOI, out of the address or brackets it was pasted in)
    if (ref) inp.value = ref;
    const v = laws.settledAsk(inp.value.trim()), other = how === 'typing' ? '' : otherKind(mode, v);
    if (other) { lawGo(v, other); return; }   // asked of the screen that does not answer it: to the one that does
    noteScroll(); if (how !== 'typing' || v !== lawQ().trim()) answerTop(!v); setLawQ(v); renderLaw(c, how === 'push'); nav(how);
  };
  $('.lf-ico', frame.top).onclick = () => { if (!inp.value.trim()) { inp.focus(); return; } ask(); inp.blur(); };
  let lawIme = false;   // (a syllable still being put together asks nothing: 선ㄱ is not a question)
  inp.addEventListener('compositionstart', () => { lawIme = true; });
  inp.addEventListener('compositionend', () => { lawIme = false; inp.dispatchEvent(new Event('input')); });
  // the names of laws that begin with (or hold) what is typed, from the app's own index: one tap and the law opens
  let shown = [], at = -1, seq = 0;
  function hide() { seq++; shown = []; at = -1; sug.hidden = true; sug.textContent = ''; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); }
  const mark = () => {
    sug.querySelectorAll('[role="option"]').forEach((x, i) => { x.setAttribute('aria-selected', String(i === at)); if (i === at) x.scrollIntoView({ block: 'nearest' }); });
    if (at >= 0) inp.setAttribute('aria-activedescendant', 'law-sugg-' + at); else inp.removeAttribute('aria-activedescendant');
  };
  async function suggest() {
    const t = inp.value.trim(), my = ++seq;
    if (t.length < 2 || /\d/.test(t) || document.activeElement !== inp) { hide(); return; }
    if (mode !== 'law' && !/(?:법|법률|령|규칙|규정)$/.test(t.replace(/\s+/g, ''))) { hide(); return; }
    const names = await laws.lawNames(t, 7, research.PREFER).catch(() => []);
    if (my !== seq || document.activeElement !== inp || inp.value.trim() !== t) return;
    if (!names.length || (names.length === 1 && laws.sameLaw(names[0].name, t))) { hide(); return; }
    shown = names; at = -1;
    const pat = new RegExp(t.replace(/\s+/g, '').split('').map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'));
    const mark1 = (name) => { const m = pat.exec(name); return m ? esc(name.slice(0, m.index)) + '<b>' + esc(m[0]) + '</b>' + esc(name.slice(m.index + m[0].length)) : esc(name); };
    sug.innerHTML = names.map((x, i) => `<button type="button" role="option" id="law-sugg-${i}" aria-selected="false" tabindex="-1" data-i="${i}"><span>${mark1(x.name)}</span>${x.also ? `<small>${esc(x.also)}</small>` : x.kind ? `<small>${esc(x.kind)}</small>` : ''}</button>`).join('');
    // (under the box wherever it sits: the name above it moves it down)
    const box = inp.closest('.law-find'); if (box) sug.style.top = Math.round(box.offsetTop + box.offsetHeight + 6) + 'px';
    sug.hidden = false; inp.setAttribute('aria-expanded', 'true');
  }
  const pick = (i) => { const x = shown[i]; if (!x) return; inp.value = x.name; ask(); inp.blur(); };
  sug.addEventListener('pointerdown', (e) => e.preventDefault());
  sug.addEventListener('mousedown', (e) => e.preventDefault());   // the box keeps the focus (and a phone its keyboard) while a name is picked
  sug.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) pick(Number(b.dataset.i)); });
  inp.addEventListener('input', (e) => { clearTimeout(S.sugT); S.sugT = setTimeout(suggest, 80); clearTimeout(S.qT); if ((e.isComposing || lawIme) && !imeWhole(inp.value)) return; S.qT = setTimeout(() => { if (lawIme && !imeWhole(inp.value)) return; ask('typing'); }, { law: 460, cases: 720, all: 1000 }[mode]); });
  inp.addEventListener('blur', () => { clearTimeout(S.sugT); setTimeout(() => { if (document.activeElement !== inp) hide(); }, 150); });
  inp.addEventListener('keydown', (e) => {
    if (!sug.hidden && shown.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); at = e.key === 'ArrowDown' ? (at + 1 >= shown.length ? -1 : at + 1) : (at - 1 < -1 ? shown.length - 1 : at - 1); mark(); return; }
    if (e.key === 'Escape' && (e.isComposing || e.keyCode === 229)) return;   // (the IME takes its own Esc)
    if (e.key === 'Escape') { e.preventDefault(); if (!sug.hidden) { hide(); return; } clearTimeout(S.sugT); clearTimeout(S.qT); inp.value = lawQ(); inp.blur(); return; }   // (the answer stays; ✕ clears it)
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!sug.hidden && at >= 0) { pick(at); return; } ask(); inp.blur(); }
  });
  // a keyboard at hand: ready to type (once the frame is on screen)
  if (matchMedia('(pointer: fine)').matches && !lawQ()) frame.top._onShow = [() => setTimeout(() => { if (inp.isConnected && !inp.closest('[hidden]')) inp.focus({ preventScroll: true }); }, 0)];
  $('.lf-x', frame.top).onclick = () => { clearTimeout(S.sugT); asAsked(); inp.value = ''; ask(); if (finePointer()) inp.focus({ preventScroll: true }); };
  return frame;
}
// the first screens. 법령: the provisions of the owner's research, each field's laws, the recent asks.
// 판례: the cases the owner's papers are about, the cases on the provisions of their research, the recent asks.
const lawChip = (attr) => (q, label, sub) => `<button type="button" ${attr}="${esc(q)}"><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
const lhRow = (k, html) => (html ? `<div class="lh-row"><span class="lh-k">${esc(k)}</span><div class="lh-v">${html}</div></div>` : '');
const shortLaw = (law) => (law === '대한민국헌법' ? '헌법' : law);
function provisionRows(mine, chip) {   // each article of the owner's research by its group (the law itself when no article is named)
  return (mine ? mine.provisions : []).map((g) => lhRow(g.group, g.items.flatMap((it) => (it.arts.some((a) => /^제\s*\d/.test(a))
    ? it.arts.filter((a) => /^제\s*\d/.test(a)).map((a) => chip(`${shortLaw(it.law)} ${a}`, `${shortLaw(it.law)} ${a}`, it.topic))
    : [chip(shortLaw(it.law), shortLaw(it.law), it.topic)])).join(''))).join('');
}
// the recent asks, each with its own ✕, and 모두 지우기 (app's click handler: data-rc-del / data-rc-clear). scope: the screen
// whose asks they are, or '' — 전체's list of them all, each question once, opening where it was last asked
const RC_ATTR = { papers: 'data-pq', cases: 'data-cq', law: 'data-lq', all: 'data-aq' }, RC_KIND = { papers: '논문', cases: '판례', law: '법령' };
const recentRow = (scope) => {
  const list = (recent || []).filter((x, i, l) => (scope ? x.k === scope : l.findIndex((y) => y.q === x.q) === i)).slice(0, scope ? 8 : 12);
  if (!list.length) return '';
  return `<section class="rc-sec" data-rc="${scope}"><h2 class="sec-h rc-h"><span>최근 검색</span><button type="button" class="rc-clear" data-rc-clear>모두 지우기</button></h2><div class="law-ex rc-list">${list.map(({ k, q }) => `<span class="rc-item"><button type="button" ${RC_ATTR[k]}="${esc(q)}" title="${esc(q)}"><span>${esc(q)}</span>${!scope && RC_KIND[k] ? `<small>${RC_KIND[k]}</small>` : ''}</button><button type="button" class="rc-x" data-rc-del="${esc(q)}" aria-label="‘${esc(q)}’ 기록 지우기" title="이 기록 지우기"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></span>`).join('')}</div></section>`;
};
const keepRecent = (list) => { const n = {}; recent = list.filter((x) => (n[x.k] = (n[x.k] || 0) + 1) <= 8); store.put('kv', 'srcRecent', recent).catch(() => {}); };
// forget one recent ask (q), or all of a list's (null); the row changes in place, 되돌리기 brings them back
async function forgetRecent(q, btn) {
  await loadRecent();
  const sec = btn.closest('.rc-sec'), scope = sec.dataset.rc, all = new Set(recent.filter((x) => !scope || x.k === scope).map((x) => x.q)).size;
  if (q == null && !await confirmBox('최근 검색 모두 지우기', `최근 검색 ${all}개를 지웁니다. 지운 직후에만 되돌릴 수 있습니다.`, '모두 지우기', true)) return;
  const was = recent;
  const paintSec = () => {
    const cur = document.querySelector(`.rc-sec[data-rc="${scope}"]`); if (!cur) return;
    const html = recentRow(scope);
    if (html) cur.outerHTML = html; else cur.hidden = true;   // (kept, hidden: 되돌리기 fills it again in the same place)
  };
  keepRecent(was.filter((x) => (scope && x.k !== scope) || (q != null && x.q !== q)));
  paintSec();
  toast(q == null ? '최근 검색을 모두 지웠습니다' : '기록을 지웠습니다', 5000, { label: '되돌리기', fn: () => {
    keepRecent([...recent.filter((x) => !was.some((y) => y.k === x.k && y.q === x.q)), ...was]);   // (asks made since stay first)
    paintSec();
  } });
}
function lawHome(mine) {
  const chip = lawChip('data-lq');
  const mineRows = provisionRows(mine, chip);
  const fields = research.FIELDS.map((f) => lhRow(f.name, f.laws.map(([label, name]) => chip(name || label, label)).join(''))).join('');
  return `<div class="law-home">
    <div class="lw-watch">${watchRowHtml()}</div>
    ${mineRows ? `<h2 class="sec-h">내 연구 조문</h2><div class="lh">${mineRows}</div>` : ''}
    <h2 class="sec-h">${research.OWN ? '내 연구 분야 법령' : '분야별 법령'}</h2><div class="lh">${fields}</div>
    ${recentRow('law')}
  </div>`;
}
function caseHome(mine) {
  const chip = lawChip('data-cq');
  const mineRows = provisionRows(mine, chip);
  return `<div class="law-home">
    ${mineRows ? `<h2 class="sec-h">내 연구 조문의 판례</h2><div class="lh">${mineRows}</div>` : ''}
    ${recentRow('cases')}
  </div>`;
}
/* The last answers as they were left — the pages read, the sections and folds opened. A step in the history puts one back in
   one frame, where it was being read, instead of asking it again; one with a part still on its way, not reached, or come while
   another screen was shown (_missed), is asked. (법제처 out of reach alone: put back — it seldom answers the next moment; so are cases a 전부개정
   does not part yet: all of them are there.) */
const lists = new Map();
const UNDONE = /(?:불러오는|검색) 중|중…|닿지 않|불러오지 못|연결되면|미확인/;
const leftList = (key) => { const b = isStep() && lists.get(key); return b && !b._missed && b.querySelector('.lrow, .law-card, .case-card, .is-empty') && !b.querySelector('.is-wait') && !UNDONE.test(b.textContent.replace(/법제처 자료에 닿지 않|전부개정 미확인/g, '')) ? b : null; };
function goOnReading(box, live) {   // (the rows whose text was not read yet; the shelf, the bookmarks and the watched articles as they are now)
  for (const l of box.querySelectorAll('.law-list')) { l._refreshShelf?.(); for (const f of l._read || []) f(); }
  if (box.querySelector('[data-fav]')) favShow(true);
  for (const b of box.querySelectorAll('.lc-watch')) b._paint?.();
  for (const r of box.querySelectorAll('.ho-row')) if (!r.querySelector('.ho-cite.on')) delete r.dataset.hc;
  holdingCites(box, live);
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
  const inp = $('.law-find input', fr.top);
  if (inp && inp.value.trim() !== q && document.activeElement !== inp) inp.value = q;
  const live = () => !S.q && lawKey() === key;
  // a new frame (another screen was shown): made beside it and put in its place when its body is ready; the same frame (a
  // new question): the last answer stays, dimmed, until the new one is
  // (a frame still on its way — made for a question asked a moment ago and not yet shown — is this question's now: it is put in
  // place when this one is ready, else it would stay hidden behind the dimmed last screen for good)
  const nodes = fr.fresh ? [fr.top, fr.cols] : cIn._staged && cIn._staged.includes(fr.top) ? cIn._staged : null;
  if (fr.fresh) { if (cIn.children.length) stage(cIn, nodes); else { cIn.append(fr.top, fr.cols); for (const f of fr.top._onShow || []) f(); } }
  if (mode !== 'all') downNote(fr.cols, mode);   // (전체: each section says for itself what it could not reach)
  const show = () => { setAttr(fr.cols, 'aria-busy', null); setAsked(fr.cols, q); if (nodes) swap(cIn, nodes); paintBack(); };
  if (!worded(q)) {
    // the first screen: drawn at once from what is at hand (the recent asks are on this device; the owner's research list is
    // asked once and kept) — a moment's wait only the first time
    const mine = await Promise.race([Promise.all([loadRecent(), research.mine()]).then((r) => r[1]), new Promise((ok) => setTimeout(() => ok(undefined), 320))]);
    laws.lawIndex();   // the names offered while typing, ready before the first letter
    freshStart();
    if (!live() || c._want !== key) return;
    setAsked(fr.cols, '');
    c.innerHTML = { cases: caseHome, law: lawHome, all: allHome }[mode](mine || null);
    if (mode === 'all') { await allMore($('.law-home', c), () => live() && c._want === key); if (!live() || c._want !== key) return; show(); return; }
    if (mode === 'cases') {   // 헌법재판소 · 법원 at the top of 판례: shown once they have come (or 200 ms)
      const home = $('.law-home', c); ccnews.mount(home);
      await cnReady(home, nodes ? 200 : 0);
      if (!live() || c._want !== key) return;
    }
    show();
    if (mine === undefined) research.mine().then((m) => {   // (slow: the owner's rows come in when it answers — rows of their own place)
      if (!m || !live() || c._want !== key || !c.isConnected) return;
      const h = $('.law-home', c); if (!h) return;
      const fresh = el('div', '', mode === 'cases' ? caseHome(m) : lawHome(m)).firstElementChild;
      const cn = h.querySelector(':scope > .cn'); if (cn) fresh.prepend(cn);
      keepAnchor($('.content'), () => h.replaceWith(fresh));
    });
    return;
  }
  remember(q, mode);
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
  if (was.length) { for (const x of was) x.classList.add('is-stale'); box.hidden = true; staleAsked(fr.cols); setAttr(fr.cols, 'aria-busy', 'true'); }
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
   that waits folded). Kept as the answer grows; an answer of one section says it in its own head. (On a narrow screen the
   line stands over the answer: one that comes late leaves what is being read where it is, and stays.) */
function tellSecs(cols, box, live) {
  let due = 0, read = false;
  const draw = () => {
    due = 0;
    const told = $('.law-told', box) || $('.law-told', cols);   // (법령: a place of its own by the text — lawsView)
    if (!live() || !box.isConnected) { seen.disconnect(); return; }
    if (box.hidden || told.classList.contains('is-stale')) return;
    const secs = [...box.children].filter((s) => s.matches('section') && !s.hidden && !s.matches('.is-wait, .is-empty') && $('.sec-h', s));
    const id = (s) => s.dataset.sec || s.className.split(' ')[0];
    const line = (s) => {
      const h = $('.sec-h', s).cloneNode(true), n = (/\d[\d,]*/.exec([...s.querySelectorAll('.sec-n')].map((x) => x.textContent).join(' ')) || [''])[0];
      for (const x of h.querySelectorAll('small, .sec-n, .slot-st, button')) x.remove();
      return `<button type="button" data-at="${esc(id(s))}"><span>${esc(h.textContent.trim())}</span>${n ? ` <em>${n}</em>` : ''}</button>`;
    };
    const html = secs.length > (told.firstChild ? 0 : 1) ? `<div class="law-idx" role="group" aria-label="바로 가기">${secs.map(line).join('')}</div>` : '';
    if (told._html !== html || !told.firstChild !== !html) {
      const y = box.getBoundingClientRect().top;
      told._html = html; told.innerHTML = html;
      const d = read ? box.getBoundingClientRect().top - y : 0;
      if (d) $('.content').scrollTop += d;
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
async function csTimeline(r, pageOf) {
  const n0 = r.now ?? r.total ?? 0;   // (those on an old article of the number, after them, are not of its flow)
  let rows = [...(r.rows || [])]; const pages = Math.min(15, Math.ceil(n0 / Math.max(1, rows.length || 20)));
  for (let p = 2; p <= pages && rows.length < n0; p++) { const x = await pageOf(p); if (!x || !x.rows || !x.rows.length) break; rows.push(...x.rows); }
  rows = rows.slice(0, n0);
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
// a year of the flow tapped: its first decision in the list, read further page by page until it is there
async function tlGo(btn) {
  const sec = btn.closest('section'), list = sec && $('.law-list', sec), y = Number(btn.dataset.tly);
  if (!list) return;
  const want = new Set([...btn.querySelectorAll('[data-tln]')].map((i) => i.dataset.tln));
  const find = () => [...list.querySelectorAll('[data-case-open]')].find((x) => want.has(x.dataset.caseOpen) || tlYear(x.dataset.cdate) === y);
  for (let k = 0; k < 15 && !find(); k++) {
    const more = list.querySelector(':scope > .more'); if (!more) break;
    more.click();
    const t0 = Date.now(); while (Date.now() - t0 < 4000 && list.querySelector(':scope > .more') === more && more.isConnected) await new Promise((ok) => setTimeout(ok, 60));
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
// what 판례 asks for a question that names no one case: its sections in order, [kind, title, ask(page)] (전체 asks some of them)
async function caseAsks(q) {
  const within = articleAsk(q) ? null : articleWords(q), art = within ? within.art : articleAsk(q);
  let secs, head = '', way = '', none = '판례 검색 결과가 없습니다 · 낱말을 바꾸거나 줄여 보세요';
  const words = q.trim().split(/\s+/).filter(Boolean), multi = !art && words.length >= 2 && typeof cases.byWords === 'function', hj = {};
  if (art) {
    // the cases on one article: 헌재's (for 헌법 and 헌법재판소법, the holdings its digest files under the article), and the
    // courts' judgments that name it in their 참조조문 (by the law's own name, as judgments write it)
    const own = inDigest(art), old = oldOnly(art);
    const no = `${laws.artLabel(art)}${art.para ? ` 제${art.para}항` : ''}`, ref = `${art.law} ${no}`;
    const full = art.law === '헌법' ? '헌법' : await laws.lawOf(art.law).then((n) => (n && n.name) || art.law, () => art.law);
    // every name the law had (cases.byLawAll, precq.citingAll): an article asked by an old name is asked by that name, so a
    // 전부개정's old article finds what became of it (정치자금에관한법률 제30조 → 정치자금법 제45조) and the reverse
    const o = laws.oldLaw(art.law), asked = o ? art.law : full;
    // (said with the law's name as it is written, 집회 및 시위에 관한 법률: articleQuery gives it run together)
    way = lawWay(`${art.was || (o && (o.whole || o.gone)) ? '구 ' : ''}${full.replace(/\s+/g, '') === art.law ? full : art.law} ${no}`, '조문 보기', within ? within.of : q);
    head = oldNameLine(o);
    // (and above its list, with its first rows, the decisions' flow by year: csTimeline)
    const decided = typeof cases.byLawAll === 'function' ? async (pg) => {
      const page = (p) => cases.byLawAll(asked, art.art, art.para, p, old, art.sub), r = await page(pg);
      if (pg === 1 && r && r.total > 1) r.timeline = await csTimeline(r, page).catch(() => '');
      return r;
    } : async (pg) => cases.byLaw(full, art.art, art.para, pg, art.sub);
    let parted = null;
    const cited = typeof precq.citingAll === 'function' ? async (pg) => { const r = await precq.citingAll(asked, art.art, art.sub, pg, 20, old, pg > 1 ? parted : null); parted = r.parted; return r; } : async (pg) => precq.citing(full, art.art, art.sub, pg);
    secs = [own ? ['holding', '이 조문이 나오는 헌재 결정요지 <small>판례요지집</small>', (pg) => cases.byHolding(art.art === '전문' ? '헌법 전문' : ref, pg)] : ['law', '이 조문을 심판한 헌재 결정', decided]];
    if (art.law === '헌법' && old) secs = [];
    // (with words: only those of them that hold the words)
    const sifted = async (pg) => { parted ||= (await precq.citingAll(asked, art.art, art.sub, 1, 1, old)).parted; return precq.search(within.rest, pg, 20, parted.list); };
    if (typeof art.art === 'number') secs.push(within ? ['court', `이 조문을 참조한 법원 판결 <small>${esc(within.rest)}</small>`, sifted] : ['court', '이 조문을 참조한 법원 판결', cited]);
    none = '이 조문을 다룬 판례를 찾지 못했습니다';
  } else {
    // a law's name (its own, or one lawyers use): what 헌재 decided on it first; else words. Then the courts' judgments
    // (대법원 first) by their 사건명·판시사항·판결요지, and 헌법재판소: its cases by name, its digest of holdings, its leading decisions
    const key = laws.lawKey(q), named = key ? { name: laws.LAWS[key].full } : await laws.lawOf(q).catch(() => null);
    const name = named ? named.name : q, first = key || named ? null : await laws.lawIn(q, true).catch(() => null);   // ('중대재해처벌법 경영책임자': what 헌재 has on that law, still pending too)
    // 헌법재판소 first (its leading decisions, the 전원재판부's by name, its digest of holdings), then the courts; the 지정재판부's
    // dismissals by name last
    // (several words: 헌재's services hold a phrase only as written — each word is asked on its own and the decisions holding
    // every word kept, cases.byWords — or, when no section of 헌재's has one, those holding all but one: near; what each 헌재
    // section said is kept for the line under the first: hj)
    const answers = [];
    const hjAsk = (kind, one) => async (pg) => {
      const p = multi ? cases.byWords(kind, q, pg) : one(pg);
      if (pg > 1) return p;
      answers.push(p);
      try {
        let r = await p;
        if (r.near && (await Promise.allSettled(answers)).some((x) => x.value && x.value.total && !x.value.near)) r = { ...r, total: 0, rows: [] };
        return hj[kind] = r;
      } catch (e) { hj[kind] = { err: e }; throw e; }
    };
    secs = [['leading', '헌재 주요 결정', hjAsk('leading', (pg) => cases.byLeading(q, pg))], ['name', '헌재 결정 <small>사건명 · 전원재판부</small>', hjAsk('name', (pg) => cases.byName(q, pg))], ['holding', '헌재 결정요지 <small>판례요지집</small>', hjAsk('holding', (pg) => cases.byHolding(q, pg))],
      ['court', '법원 판결', (pg) => precq.search(name, pg).then(named ? exactOnly : (x) => x)], ['panel', '헌재 지정재판부 결정 <small>사건명 · 각하 등</small>', (pg) => cases.byName(q, pg, '지정재판부')]];
    // (a law's own name: what 헌재 decided on it first. A name the index of laws has not — 정신보건법, but 노동법 and 양벌규정 too —
    // is words first, and may be a law's after them)
    const on = named || first;
    if (key !== '헌법' && (on ? laws.lawKey(on.name) !== '헌법' : asLaw(q))) secs.splice(on ? 0 : 3, 0, ['law', '이 법률을 심판한 헌재 결정', (pg) => cases.byLaw(on ? on.name : q.replace(/\s+/g, ''), 0, 0, pg)]);
    // and after the courts, 법제처's interpretations whose 안건명 holds the words or the law's name (each opens at 국가법령정보센터) —
    // before the 지정재판부's dismissals, which run to pages of one title
    if (key !== '헌법') secs.splice(-1, 0, ['expc', '법령해석례 <small>법제처</small>', (pg) => moleg.interps(name, pg)]);
    if (named) { way = lawWay(name, '법령 보기', key ? q : name); none = '이 법령을 다룬 판례를 찾지 못했습니다'; }
  }
  return { art, secs, head, way, none, words, multi, hj };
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
  const { art, secs, head, way, none, words, multi, hj } = await caseAsks(q);
  if (!live()) return;
  /* Every section keeps its place from the start (fixed order, a one-line head that is never taken away): '찾는 중', then its
     count — or '이 말로는 없음' instead of folding away under what is already shown. What has come within 600 ms of the
     question is drawn at once (a moment longer while nothing has rows yet); a section that answers after that, with any
     section below it, comes in folded ('12건 ›', a tap opens it): nothing on screen is pushed down by a late answer. */
  box.innerHTML = head + (secs.length ? '' : way) + secs.map(([k, t], i) => lawSec(k, t, i ? '' : way)).join('') + `<p class="none law-empty" hidden>${none}</p>`
    + (art ? '' : '<p class="law-note faint cs-scope">결정문·판결문 전문은 검색하지 않습니다</p>');
  // (drawn when every section has answered; or, from 600 ms on, once the first section — the one read first — has; at
  // 1.5 s whatever has come: the sections that answer later come folded, so the top ones are seldom folded)
  const st = { shown: false, t0: Date.now(), left: 0, any: false };
  box._slots = st;
  if (early) { box.classList.add('is-coming'); early(); }   // (the heads at once; the rows all together, as ever: go)
  const first = $('.slot', box);
  const go = () => { if (st.shown) return; st.shown = true; box.classList.remove('is-coming'); commit(); };
  const check = () => { if (!st.shown && Date.now() - st.t0 >= 590 && st.any && first && !first.classList.contains('is-wait')) go(); };
  const done = (n) => {
    st.any = st.any || n > 0;
    if (--st.left === 0) { if (!st.any && live()) { const p = $('.law-empty', box); if ($('[data-off]', box)) setText(p, '일부 자료에 닿지 않아 결과가 빠질 수 있습니다 · 잠시 뒤 다시 검색해 보세요'); p.hidden = false; } go(); }
    else check();
  };
  setTimeout(check, 600);
  // (the first section is what was asked about — 이 조문을 심판한 헌재 결정, 헌재 주요 결정 — and the one a cold 헌재 service keeps
  // longest: at 1.5 s the screen comes once it has answered; until then, up to 4 s, the last answer stays dimmed rather than
  // the first section coming folded away under the courts' rows)
  setTimeout(() => { if (!first || !first.classList.contains('is-wait')) go(); }, 1500);
  setTimeout(go, LEAD_WAIT);
  // 행정심판 재결례 (국민권익위 온라인행정심판): right after 법원 판결, from the server's index of the last three years (adjud.js) —
  // drawn by adjud.js inside a place of its own, shown when it has rows (or what it could not reach)
  const courtSec = !art && $('[data-sec="court"]', box);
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
  st.left += secs.length;
  const fills = secs.map(([k, , ask]) => [k, fillSec(box, k, ask, live).then((n) => { done(n); return n; })]);
  // several words: under the first 헌재 section's head, from the start, one chip a word (each its own search) — and once the
  // three 헌재 sections have answered with nothing for the whole of it, that head says so: '‘과잉금지 선거운동’ 전체로는 없음'.
  // Nothing comes in later that would push the sections below down: the chips' line is there from the first frame
  if (multi) {
    const lead = $('[data-sec="leading"]', box);
    if (lead) {
      $('.slot-h', lead).insertAdjacentHTML('afterend', `<div class="cq-chips cq-words" role="group" aria-label="낱말별로 검색"><span class="cq-l">낱말별로 검색</span>${words.slice(0, 6).map((w) => `<button type="button" data-cq="${esc(w)}">${esc(w)}</button>`).join('')}</div>`);
      Promise.all(fills.filter(([k]) => k === 'leading' || k === 'name' || k === 'holding').map((x) => x[1])).then(() => {
        if (!live() || !lead.isConnected) return;
        const rs = ['leading', 'name', 'holding'].map((k) => hj[k]);
        if (rs.some((r) => !r || r.err) || rs.some((r) => r.total)) return;   // (a section that could not ask is no 'none')
        slotState(lead, 0, `‘${q.trim()}’ 전체로는 없음`, '낱말을 하나씩 검색해 보세요');
        lead.classList.add('cq-none');
      });
    }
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
      const num = !!law && typeof art.art === 'number';
      if (num) billLine($('.bill-at', box), law, art, live);
      casesLink($('.x-cases', box), q, art, live);
      if (num && laws.lawKey(law.full) !== '헌법') {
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
      if (!law) { if ($('.whole-sec', box).dataset.err === 'repealed') casesLink($('.x-cases', box), q, null, live); else { box.classList.remove('has-text'); $('.law-told', box).remove(); lawNamesSec(box, q, live, true); } shown(); return; }
      const ren = named && named.was ? renamedNote(laws.oldLaw(q)) : '', h = ren && $('.whole-sec .lc-h', box);
      if (h) h.insertAdjacentHTML('afterend', ren);
      billLine($('.bill-at', box), law, null, live);
      casesLink($('.x-cases', box), key ? q : law.full, null, live, law);
      shown();
      // 국회입법조사처's reports that name this law in their titles (the law itself, not its 시행령 or 규칙)
      if (!/(?:시행령|시행규칙)$/.test(law.full)) import('./nars.js').then((m) => m.lawSection($('.nr-sec', box), law.full, { upload, toast, live, aliases: laws.lawAliases(law.full), mine: (t) => shelfTitles().has(papers.norm(papers.mainTitle(t))) }), () => 0);
      if (key !== '헌법') ruleSecs(box, law.full.replace(/\s*(?:시행령|시행규칙)$/, ''), live);
    });
    return;
  }
  clearTimeout(wait);
  lawNamesSec(box, q, live).then(shown, shown);
}
// 법령 asked a law's name or words: the 행정규칙 (훈령·예규·고시 …) and 자치법규 (조례·규칙) whose names hold them, from
// 법제처's lists. Quiet: a section shows only once it has rows (none, or 법제처 not answering, leaves nothing behind)
function ruleSecs(box, q, live) {
  for (const [kind, title, ask] of [['admrul', '행정규칙', (pg) => moleg.rules(q, pg)],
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
const defRow = (d) => { const lab = `${d.law} 제${d.art}조${d.sub ? '의' + d.sub : ''}${d.para ? ` 제${d.para}항` : ''}`; return `<button type="button" class="lrow def-row" data-lq="${esc(lab)}"><b>${esc(lab)}</b><span>${esc(String(d.sentence || '').replace(/^[①-⑳]\s*/, ''))}</span></button>`; };
// the laws of that name 국가법령정보센터 knows (one too new for this app's index): asked once a session
const official = new Map();
const lawLink = (name, url) => { const a = document.createElement('a'); a.href = url; a.textContent = name; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
function officialLaws(q) {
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
    : close ? '' : `<p class="none">${navigator.onLine === false ? unreached('검색할 수 있습니다', '검색해 보세요') : `‘${esc(q)}’ — 이 낱말이 이름에 든 법령은 없습니다`}</p>`)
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
// 59건)' (those on another article of the number: cases.byLawAll, precq.citingAll); and what of them was not reached (their miss)
const MISS = { part: '일부 미확인', whole: '전부개정 미확인', soon: '전부개정 미확인' };
// (cut: not all read — how many is not known)
const countOf = (r) => { const n = (x) => (r.cut ? '있음' : `${Number(x || 0).toLocaleString()}건`), more = [!r.cut && r.now < r.total && `전부개정 전 ${n(r.total - r.now)}`, MISS[r.miss]].filter(Boolean); return n(r.now ?? r.exact ?? r.total) + (more.length ? `(${more.join(' · ')})` : ''); };
// under a law or an article (법령): what 판례 holds on it, counted, one tap away
function casesLink(at, q, art, live, law) {
  if (!at) return;
  at.innerHTML = `<button type="button" class="x-go" data-cq="${esc(q)}"><span><b>${art ? '이 조문의 판례' : '이 법령의 판례'}</b><small class="x-n">헌재 결정 · 법원 판결</small></span><i aria-hidden="true">›</i></button>`;
  const n = $('.x-n', at), asks = [];
  if (art) {
    const own = inDigest(art), old = oldOnly(art), ref = art.art === '전문' ? '헌법 전문' : `${art.law} ${laws.artLabel(art)}${art.para ? ` 제${art.para}항` : ''}`;
    const fullP = art.law === '헌법' ? Promise.resolve('헌법') : laws.lawOf(art.law).then((x) => (x && x.name) || art.law, () => art.law);
    // (every name the law had: an old name is asked as it is, so a 전부개정's old article counts what became of it — the same
    // answers 판례 then shows, kept)
    const askedP = laws.oldLaw(art.law) ? Promise.resolve(art.law) : fullP;
    if (art.law !== '헌법' || !old) asks.push([own ? '헌재 결정요지' : '헌재 결정', own ? cases.byHolding(ref, 1) : askedP.then((nm) => (typeof cases.byLawAll === 'function' ? cases.byLawAll(nm, art.art, art.para, 1, old, art.sub) : cases.byLaw(nm, art.art, art.para, 1, art.sub)))]);
    if (typeof art.art === 'number') asks.push(['법원 판결', askedP.then((nm) => (typeof precq.citingAll === 'function' ? precq.citingAll(nm, art.art, art.sub, 1, 20, old) : precq.citing(nm, art.art, art.sub, 1)))]);
  } else if (law) {
    if (laws.lawKey(law.full) !== '헌법') asks.push(['헌재 결정', cases.byLaw(law.full, 0, 0, 1)]);
    asks.push(['법원 판결', precq.search(law.full, 1).then(exactOnly)]);
  }
  Promise.allSettled(asks.map((a) => a[1])).then((rs) => {
    if (!live() || !at.isConnected) return;
    const parts = rs.map((r, i) => (r.status === 'rejected' ? `${asks[i][0].slice(0, 2)} 미확인` : r.value ? `${asks[i][0]} ${countOf(r.value)}` : '')).filter(Boolean);   // (as 전체 says it: never as if there were none)
    if (parts.length) n.textContent = parts.join(' · ');
  });
}
// the shelf's papers that cite what was looked up, right under it
// (art: an article, found where the papers cite it however they write it — pageHits' articleFinder)
function mineSec(box, keys, q, live, art = null, after = null) {
  // (a place of its own from the start — its head says how far the reading has come — and its rows added under it; none found:
  // one line says so)
  const sec = el('section', 'mine-sec slot is-wait', '<h2 class="sec-h slot-h">내 책장에서 <span class="sec-n"></span><span class="slot-st">검색 중</span></h2><div class="list mine-list"></div>');
  box.appendChild(sec);
  // (under a case's card that is still coming: it joins once the card is there, so nothing read moves down)
  if (after) { sec.hidden = true; Promise.race([after, new Promise((ok) => setTimeout(ok, LEAD_WAIT))]).then(() => { sec.hidden = false; }); }
  const list = $('.mine-list', sec), n = $('.sec-n', sec), st = $('.slot-st', sec);
  let fin = null; const out = new Promise((ok) => { fin = ok; });   // (what was found, once every paper is read)
  pageHits(keys.map((k) => k.toLowerCase()), live, (results, done, all) => {
    if (done === all && fin) { const f = fin; fin = null; setTimeout(() => f(results.slice()), 0); }
    patchList(list, results.slice(0, 40), (r) => r.f.id, (r) => fileRow(r.f, snipsHtml(r, q)));
    setText(n, results.length && done === all ? `${results.length}편이 인용` : '');
    if (done < all) setText(st, `검색 중 ${done}/${all}`);
    else slotState(sec, results.length, all ? `${all}편에는 인용한 곳이 없습니다` : '본문을 읽은 논문이 아직 없습니다');
    lazyThumbs();
  }, art).catch(() => {}).finally(() => { if (fin) fin([]); });
  return out;
}
// the recent asks, kept on this device (once in a list for each of 판례 and 법령, and before that in one: taken in once)
async function loadRecent() {
  if (recent) return;
  const kept = await store.get('kv', 'srcRecent').catch(() => null);
  if (recent) return;
  if (Array.isArray(kept)) { recent = kept; return; }
  const [l, c] = (await Promise.all(['lawRecent', 'caseRecent'].map((k) => store.get('kv', k).catch(() => null)))).map((x) => (Array.isArray(x) ? x : null));
  if (recent) return;
  keepRecent([...(c || []).map((q) => ({ k: 'cases', q })), ...(l || []).map((q) => ({ k: c || lawish(q) ? 'law' : 'cases', q }))]);
  for (const k of ['lawRecent', 'caseRecent']) store.del('kv', k).catch(() => {});
}
function remember(q, mode) {   // kept once the question has stood a moment (not every half-typed word)
  clearTimeout(S.lawRemT);
  S.lawRemT = setTimeout(async () => {
    if (!q || S.view.kind !== mode || (mode === 'papers' ? S.pq || '' : lawQ()).trim() !== q || otherKind(mode, q)) return;
    await loadRecent();
    keepRecent([{ k: mode, q }, ...recent.filter((x) => x.k !== mode || x.q !== q)]);
  }, 1500);
}
// (the court's name without its spaces: '서울 고등법원', '대구지법 안동지원 영주시법원' are read as one court name)
const refOf = (r) => laws.courtRef({ court: r.court.replace(/\s+/g, ''), no: String(r.no).replace(/_.*$/, ''), date: laws.courtDate(r.date) });
const lawRow = {
  // (a row the index calls 전원합의체 tells the judgment's sheet so too, where its text cannot tell: laws.markEnbanc; the word
  // in the row is set right by courtSnips once the judgment is read — a 소부's signature outweighs the index)
  court: (r) => (r.enbanc && /^대법원$/.test(String(r.court || '').replace(/\s+/g, '')) && laws.markEnbanc(String(r.no).replace(/_.*$/, '')), `<button type="button" class="lrow pq-row" data-court-open="${esc(refOf(r))}"><b>${esc(r.name || r.no)}</b><span>${esc([r.court, r.date ? r.date + (/^\d{2,4}(?:마|그|스|브|카|모|로|초|라|느|무|루|아|즈)/.test(r.no) ? '자' : ' 선고') : '', r.nos || r.no].filter(Boolean).join(' '))}<span class="pq-eb">${r.enbanc ? ' 전원합의체' : ''}</span>${r.now ? ` · <span class="pq-now">${esc(r.now)}</span>` : ''}${r.cat ?` · ${esc(r.cat)}` : ''}${r.oldName ? ` · <span class="cs-was">구 ${esc(r.oldName)}</span>` : ''}</span><span class="pq-snip" data-snip="${esc(refOf(r))}"${r.text === undefined ? '' : ` data-text="${esc(r.text)}"`} data-at="${r.at || ''}"${r.word ? ` data-word="${esc(r.word)}"` : ''}${r.syn ? ` data-syn="${esc(r.syn.join('|'))}"` : ''}></span></button>`),
  name: (r) => caseRow(r.no, r.name, [caseNo(r), r.date, r.court], r.result, '', r),
  panel: (r) => caseRow(r.no, r.name, [caseNo(r), r.date, r.court], r.result, '', r),
  // (a decision found only under a name the law had before: its article as it was named then — 구 공직선거및선거부정방지법 …)
  law: (r) => caseRow(r.no, r.name, [caseNo(r), r.date, r.oldName && r.target && !/^구\s/.test(r.target) ? '구 ' + r.target : r.target], r.result, r.order, r),
  // (its common name before its name only when it is another name: 'UCC 사전선거운동 금지 사건' twice says it once; a field
  // written twice by a merge of two lists is said once too)
  // ('경제 · 재산권 · 조세관계에 관한 결정': the field alone — the row is a decision's)
  leading: (r) => caseRow(r.no, leadTitle(r), [caseNo(r), r.date, onceEach(r.area).replace(/에 관한 결정(?= · |$)/g, '')], '', '', r),
  // (a holding is opened by its heading and its own title — the heading alone opens its first: cases.holding)
  holding: (r) => {
    const parts = String(r.path || '').split('>').map((x) => x.trim()).filter(Boolean);
    const law = /^기타 법령편/.test(r.path || '') && parts.length > 1 ? parts[parts.length - 1] : '';
    const head = law && !r.title.includes(law) ? `${law} ${r.title}` : r.title;
    // (the decision it comes from — 사건번호 · 선고일 — read from the digest once the row is in view: its line is held from the start)
    return `<button type="button" class="lrow ho-row" data-holding="${esc(r.seq)}" data-title="${esc(r.title)}"${r.q ? ` data-q="${esc(r.q)}"` : ''}><b>${esc(head)}</b><span>${esc(law ? '심판대상 · ' + parts.slice(1, -1).filter((x) => !/^</.test(x)).join(' > ') : r.path)}</span><span class="ho-cite">&nbsp;</span></button>`;
  },
  // 법제처's lists: a list is all the service gives, so each row opens its own page at 국가법령정보센터
  expc: (r) => moRow(moleg.page.expc, r.seq, r.title, [r.no ? `안건번호 ${r.no}` : '', r.asker ? `질의 ${r.asker}` : '', r.date ? `${r.date} 회신${r.by && r.by !== '법제처' ? ` (${r.by})` : ''}` : '']),
  // (one in force opens its text here, from the public mirrors: ruleSheet; one no longer in force, at 국가법령정보센터)
  admrul: (r) => ruleRow('admrul', r, moRow(moleg.page.admrul, r.seq, r.name, [r.kind, r.date ? `${r.date} 발령${r.no ? ` 제${r.no}호` : ''}` : '', r.dept, r.now])),
  ordin: (r) => ruleRow('ordin', r, moRow(moleg.page.ordin, r.seq, r.name, [r.org, r.kind, r.date ? `${r.date} 공포` : '', r.past ? '연혁 · 폐지' : ''])),   // (moleg puts the ones no longer in force last, past)
};
const caseNo = (r) => r.no + (r.joined ? '등' : '');   // (a decision of joined cases, as it is cited)
const tightW = (x) => String(x || '').replace(/[\s·ㆍ.,'"‘’“”「」『』()]/g, '');
const leadTitle = (r) => {
  const name = String(r.name || ''), nicks = [...new Set(String(r.nick || '').split(' · ').map((x) => x.trim()).filter((x) => x && tightW(x) !== tightW(name) && !tightW(name).includes(tightW(x))))];
  return nicks.length ? `${nicks.join(' · ')} · ${name}` : name;
};
// 'A · B · A · B' → 'A · B' (a value that holds ' · ' itself, as 정치 · 선거관계에 관한 결정 does, said once)
const onceEach = (t) => {
  const s = String(t || '').trim();
  if (!s) return '';
  const parts = s.split(' · ');
  for (let k = 1; k <= parts.length / 2; k++) {
    if (parts.length % k) continue;
    const unit = parts.slice(0, k).join(' · ');
    if (parts.every((p, i) => p === parts[i % k])) return unit;
  }
  return s;
};
// a 행정규칙 or 자치법규 whose text the app can read: the same row, a button that opens it (the rows on screen: ruleRows)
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
  const todo = [], bare = [], apart = [];
  let busy = 0;
  const one = async (x) => {
    const row = x.parentNode;
    try {
      // (one only the court's news has: what the news says of it)
      const said = x.dataset.text, d = said === undefined ? await laws.courtCase(x.dataset.snip) : { points: said };
      // (전원합의체 as the judgment itself reads, so the row says what its sheet and 인용 복사 will)
      const eb = said === undefined && d && row.querySelector('.pq-eb');
      if (eb) eb.textContent = d.enbanc ? ' 전원합의체' : '';
      if (eb && whole && !eb.parentNode.querySelector('.cs-was') && laws.stoodUntil(whole, d.date, d.laws, name, a.art, a.sub)) eb.parentNode.insertAdjacentHTML('beforeend', ` · <span class="cs-was">구 ${esc(`${name} ${laws.artLabel(a)}`)}</span>`);
      // where the words were found: the 판결요지 when only it has them, else the 판시사항
      const t = d && (x.dataset.at === 'summary' ? d.summary || d.points : d.points || d.summary), w = x.dataset.word;
      if (!t) bare.push(x);
      else if (drop && w && onlyPieces(w, [row.querySelector('b').textContent, d.points, d.summary].join('\n'))) apart.push(row);
      else { x.innerHTML = (x.dataset.at === 'summary' ? '<em class="pq-at">판결요지</em> ' : '') + snipAt(t, x.dataset.syn ? [...ws, ...x.dataset.syn.split('|')] : ws); x.classList.add('on'); }
    } catch (e) { bare.push(x); }
  };
  const next = () => {
    if (!(live.quiet || live)()) return;   // (gone on when its list is put back)
    while (busy < 3 && todo.length) { busy++; one(todo.shift()).then(() => { busy--; next(); }); }
    if (!busy && bare.length + apart.length) keepAnchor(list.closest('.content'), () => { for (const x of bare.splice(0)) x.hidden = true; const out = apart.splice(0).filter((x) => x.isConnected); if (out.length) drop(out); });
  };
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); todo.push(e.target); } next(); }, { root: list.closest('.content'), rootMargin: '300px 0px' });
  (list._read ||= []).push(next);
  for (const x of list.querySelectorAll('.pq-snip:not([data-done])')) { x.dataset.done = '1'; io.observe(x); }
}
// a text with every two letters of a word somewhere and the word nowhere (one that lacks a piece is not the text the index read)
const onlyPieces = (w, t) => !loose(w, 'i').test(t) && [...w].slice(1).every((c, i) => loose([...w][i] + c, 'i').test(t));
// under each holding of the digest found, the decision it comes from ('2004헌마554 · 2004. 10. 21.', and how many more): read
// from the digest (cases.holding, kept on this device) for the rows that come into view, two at a time
let hoIO = null;
const hoQueue = [];
let hoBusy = 0;
function holdingCites(list, live) {
  if (!hoIO) hoIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { hoIO.unobserve(e.target); hoQueue.push(e.target); hoPump(); } }, { rootMargin: '120px' });
  for (const r of list.querySelectorAll('.ho-row:not([data-hc])')) { r.dataset.hc = '1'; r._live = live.quiet || live; hoIO.observe(r); }
}
function hoPump() {
  while (hoBusy < 2 && hoQueue.length) {
    const r = hoQueue.shift();
    if (!r.isConnected || (r._live && !r._live())) continue;
    hoBusy++;
    cases.holding(r.dataset.holding, r.dataset.title, r.dataset.q || '').then((h) => {
      const x = r.querySelector('.ho-cite'); if (!x || !r.isConnected) return;
      const picked = (h && (h.pick && h.pick.length ? h.pick : h.same)) || [];
      const cites = [], seen = new Set();
      for (const p of picked) for (const c of p.cites || []) if (!seen.has(c.no)) { seen.add(c.no); cites.push(c); }
      const nos = [...new Set(picked.flatMap((p) => p.nos || []))];   // (of the heading: more than one are not all this holding's)
      if (!cites.length && nos.length === 1) cites.push({ no: nos[0], date: '' });
      if (!cites.length) return;
      cites.sort((a, b) => String(a.day || '9').localeCompare(String(b.day || '9')));   // (the first decision that held it)
      const c = cites[0];
      x.textContent = [c.no + (c.joined ? '등' : ''), c.date ? c.date + ' 결정' : ''].filter(Boolean).join(' · ') + (cites.length > 1 ? ` 외 ${cites.length - 1}건` : '');
      x.classList.add('on');
    }, () => {}).finally(() => { hoBusy--; hoPump(); });
  }
}
// a word is found across the spaces and marks a judgment puts in it ('소의이익' in '소의 이익', '재량권일탈' in '재량권 일탈·남용'),
// as the index of judgments by their words reads them
const GAP = '[^0-9A-Za-z\\u3131-\\u318E\\uAC00-\\uD7A3\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF]{0,3}';
const loose = (w, flags) => new RegExp([...w].map((ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(GAP), flags);
// asked an article: the place a judgment names it with its law ('구 집시법(2007. 5. 11. … 개정되기 전의 것) 제10조, 제11조') — not
// another law's article of the number, nor any '제2항' or '관한'
const ANY = '[^0-9A-Za-z가-힣]{0,3}';
const artIn = (names, a) => new RegExp(`(?<![가-힣])(${names.filter(Boolean).map((n) => [...n.replace(/[^0-9A-Za-z가-힣]/g, '')].join(ANY)).join('|')})(${ANY}(?:\\([^()]*\\)${ANY})?(?:제\\d+조(?:의\\d+)?(?:\\s*제\\d+[항호])*[\\s,·ㆍ및]+)*)(제${a.art}조${a.sub ? `의${a.sub}(?!\\d)` : '(?!의\\d)'}${a.para ? `(?:\\s*제${a.para}항)?` : ''})`, 'g');
function snipAt(text, ws) {   // (ws: words, or an article: artIn)
  const flat = String(text).replace(/\s+/g, ' ').replace(/^[\[［]\d+[\]］]\s*/, '').trim();
  let at = -1;
  for (const w of ws) { const i = flat.search(w.source ? w : loose(w, 'i')); if (i >= 0 && (at < 0 || i < at)) at = i; }
  let start = at > 60 ? flat.lastIndexOf(' ', at - 40) + 1 : 0;
  if (start < 0) start = 0;
  const piece = (start ? '… ' : '') + flat.slice(start, start + 150) + (flat.length > start + 150 ? ' …' : '');
  let html = esc(piece);
  for (const w of ws) html = w.source ? html.replace(w, (m, law, gap, art) => (/[가-힣\d]/.test(gap) ? `<mark>${law}</mark>${gap}<mark>${art}</mark>` : `<mark>${m}</mark>`)) : html.replace(loose(esc(w), 'gi'), (m) => `<mark>${m}</mark>`);
  return html;
}
// a decision's line. hint: what the line knows of it (its name, day, field, common name, 주요판례 card) — its sheet looks it up
// by these too when its number finds nothing, and shows them then
function caseRow(no, name, meta, result, order, hint = {}) {
  if (!no) return '';
  const h = ['name', 'date', 'area', 'nick', 'seq', 'joined'].map((k) => (hint[k] ? ` data-c${k}="${esc(hint[k])}"` : '')).join('');
  return `<button type="button" class="lrow" data-case-open="${esc(no)}"${h}><b>${esc(name || no)}</b><span>${meta.filter(Boolean).map(esc).join(' · ')}${result ? ` · <em>${esc(result)}</em>` : ''}</span>${order ? `<span class="lr-o">${esc(cases.orderLine(order))}</span>` : ''}</button>`;
}
const hintOf = (el) => (el ? { name: el.dataset.cname || '', date: el.dataset.cdate || '', area: el.dataset.carea || '', nick: el.dataset.cnick || '', seq: el.dataset.cseq || '', joined: el.dataset.cjoined === 'true' } : {});   // (joined: its line wrote '2012헌마190등(병합)': cited with 등 even when its decision cannot be read)
// a section of answers that keeps its place (.slot): its one-line head — title, count, state — is there from the start
function lawSec(kind, title, way = '') { return `<section class="law-sec slot is-wait" data-sec="${kind}"><h2 class="sec-h slot-h">${title} <span class="sec-n"></span><span class="slot-st">검색 중</span>${way}</h2><div class="list law-list"></div></section>`; }
// its state once answered: rows (the head says how many), or none ('이 말로는 없음' — the section stays, one quiet line)
function slotState(sec, n, note = '', why = '') {
  if (sec.classList.contains('is-wait')) sec.classList.remove('is-wait');
  if (sec.classList.contains('is-empty') !== !n) sec.classList.toggle('is-empty', !n);
  const st = $('.slot-st', sec);
  if (st) { setText(st, n ? '' : note || '이 말로는 없음'); setAttr(st, 'title', why || null); }
}
// a late answer, with sections under it already drawn: the rows wait behind 보기 in the head (a tap opens them)
function slotFold(sec, label, open) {
  sec.classList.add('is-folded');
  const h = $('.slot-h', sec), n = $('.sec-n', sec);
  if (n && !n.textContent) n.textContent = label;   // (the count in the head; the button opens the rows)
  let b = h.querySelector('.slot-more:not(.of-all)');
  if (!b) { b = el('button', 'slot-more'); b.type = 'button'; h.appendChild(b); }
  b.textContent = '보기'; b.setAttribute('aria-expanded', 'false');
  b.setAttribute('aria-label', `${label} 보기`);
  b.onclick = (e) => { e.stopPropagation(); sec.classList.remove('is-folded'); b.remove(); if (open) open(); };
}
const slotBelow = (sec) => { for (let n = sec.nextElementSibling; n; n = n.nextElementSibling) if (!n.hidden && n.matches('section, .x-cases, .mine-sec')) return true; return false; };
const MO_KINDS = ['expc', 'admrul', 'ordin'];   // (법제처's)
const secTrouble = (kind, e) => (offline(e) ? unreached('검색할 수 있습니다', '검색해 보세요') : kind === 'court' ? '지금은 판결 색인에 닿지 않습니다' : MO_KINDS.includes(kind) ? '지금은 법제처 자료에 닿지 않습니다' : '지금은 헌법재판소 자료에 닿지 않습니다');
// one section of answers, a page at a time; resolves to how many there are in all. A slot keeps its place whatever comes
// (none: its head says so); another section (행정규칙 · 자치법규) is quiet, shown only once it has rows
async function fillSec(box, kind, ask, live, keep, page = 1) {
  const sec = $(`[data-sec="${kind}"]`, box); if (!sec) return 0;
  const list = $('.law-list', sec), n = $('.sec-n', sec), slot = sec.classList.contains('slot');
  const press = (b, p) => { b.onclick = () => { b.onclick = null; b.textContent = '불러오는 중…'; fillSec(box, kind, ask, live, keep, p); }; };   // (once: pressed twice, a page would come twice)
  try {
    const r = await ask(page);
    if (!live()) return 0;
    const late = slot && page === 1 && box._slots && box._slots.shown && slotBelow(sec) && box.querySelector('section.law-sec') !== sec;   // (answered after the screen was drawn; the first section — what was asked about — is never folded)
    const stay = page === 1 && box._slots && box._slots.shown ? anchorOf(list.closest('.content')) : null;   // (the first section, answering while those under it are read)
    if (page === 1) { list.innerHTML = ''; sec._gone = 0; }
    const more = list.querySelector('.more'); if (more) more.remove();
    const left = () => r.total - sec._gone, moreText = () => (r.cut ? '더 보기' : `더 보기 · ${list.querySelectorAll('.lrow').length} / ${left()}`);
    if (!r.total && page === 1 && kind === 'court' && r.common) {
      if (slot) { slotState(sec, 0, '너무 흔한 낱말이라 이 말만으로는 검색하지 않았습니다', '다른 말을 함께 넣어 보세요'); return 0; }
      list.innerHTML = '<p class="none">너무 흔한 낱말이라 법원 판결은 이 말만으로 검색하지 않았습니다 · 다른 말을 함께 넣어 보세요</p>'; return 0;
    }
    if (!r.total && page === 1) { if (slot) slotState(sec, 0, MISS[r.miss]); else if (keep) list.innerHTML = '<p class="none">없습니다</p>'; else sec.hidden = true; return 0; }
    // (법원 판결: those holding every word first; then, when they are few, the similar ones — those holding the most of the
    // words — under one line saying so, once, also after 더 보기. The count says how many hold every word — or, of 헌재's, that
    // these are the similar ones: near)
    // (the cases on an article as it stood before a 전부개정 come after those on today's, each such group under its line:
    // '2021. 1. 12. 전부개정 전 제22조', also after 더 보기)
    let was = page > 1 ? sec._was || '' : '';
    const oldHead = (x) => { const on = x.was && x.was !== was; was = x.was || ''; return on ? `<p class="none pq-near">${esc(x.was)}</p>` : ''; };
    const rows = r.rows.map((x) => oldHead(x) + lawRow[kind](x)), near = kind === 'court' ? r.rows.findIndex((x) => x.near) : -1;
    sec._was = was;
    if (near >= 0 && !list.querySelector('.pq-near')) rows.splice(near, 0, `<p class="none pq-near">${r.exact ? '여기부터 비슷한 판결' : '모든 낱말이 든 판결은 없어 비슷한 판결을 보입니다'}</p>`);
    // (found word by word: said once, quietly, above the rows — and a word too common to sift by, said too)
    if (page === 1 && r.via === 'split' && r.total && !r.near) {
      const ws = (r.words || []).join(' · '), lw = (r.loose || []).join(' · ');   // (several words too common: named one by one, not read as one phrase)
      rows.unshift(`<p class="none cs-split">낱말을 나눠 검색했습니다 · ${esc(ws)}${finalC(ws) ? '이' : '가'} ${r.words.length > 1 ? '모두 ' : ''}든 결정${lw ? ` · ‘${esc(lw)}’${finalC(lw) ? '은' : '는'} 너무 많은 결정에 나와 그 말로는 거르지 않았습니다` : ''}</p>`);
    }
    if (page === 1 && r.timeline) rows.unshift(r.timeline);   // (the flow by year, drawn with the first rows: no shift)
    list.insertAdjacentHTML('beforeend', rows.join(''));
    const nearN = kind === 'court' && r.exact != null ? r.total - r.exact : 0, oldN = r.now != null ? r.total - r.now : 0;
    const and = (k, what, m) => `${k ? `${k.toLocaleString()}건 · ` : ''}${what} ${m.toLocaleString()}건`;
    n.textContent = [r.cut ? '' : r.near ? and(0, '비슷한 결정', r.total) : nearN > 0 ? and(r.exact, '비슷한 판결', nearN) : oldN > 0 ? and(r.now, '전부개정 전', oldN) : `${left().toLocaleString()}건`, MISS[r.miss]].filter(Boolean).join(' · ');
    if (slot && page === 1) { slotState(sec, r.total); if (late) slotFold(sec, r.cut ? '' : `${(r.exact || r.now || r.total).toLocaleString()}건`); }
    // (rows that turn out not to hold the word: counted out with them; when none of a page is left, the next one)
    const drop = (rows) => {
      for (const x of rows) x.remove();
      sec._gone += rows.length;
      const m = list.querySelector('.more');
      n.textContent = left() ? `${left().toLocaleString()}건` : '';
      if (!left()) slotState(sec, 0); else if (m && m.onclick) { m.textContent = moreText(); if (page < 3 && !list.querySelector('.lrow')) m.click(); }
    };
    // (the index of every two-letter piece leaves out only one-letter words and words with digits; an index built before it
    // left out the commonest words too, and says so)
    if (kind === 'court') { courtSnips(list, naming.hangulize(lawQ()), live, drop); if (page === 1 && r.left && r.left.length) list.insertAdjacentHTML('afterbegin', `<p class="none pq-left">‘${esc(r.left.join(' '))}’은(는) ${r.left.every((w) => w.length < 2 || /\d/.test(w)) ? '한 글자이거나 숫자가 든 말이라 따로 검색하지 않았습니다' : '너무 흔해 빼고 검색했습니다'}</p>`); }
    if (kind === 'holding') holdingCites(list, live);
    if (list.querySelectorAll('.lrow').length < left() && r.rows.length) {
      list.insertAdjacentHTML('beforeend', `<button type="button" class="more">${moreText()}</button>`);
      press(list.lastElementChild, page + 1);
    }
    stay?.();
    return r.total;
  } catch (e) {
    if (!live()) return 0;
    const more = list.querySelector('.more');
    const mo = MO_KINDS.includes(kind);
    const why = secTrouble(kind, e);
    if (page === 1) sec.dataset.off = '';
    if (page > 1 && more) { more.textContent = '불러오지 못했습니다 · 다시 누르기'; press(more, page); }   // the rows already shown stay
    else if (mo && e && e.code === 'no_key') { if (slot) slotState(sec, 0, '자료를 받을 수 없습니다'); else sec.hidden = true; }   // (a server without 법제처's key: nothing to show)
    else if (slot) slotState(sec, 0, why);
    else list.innerHTML = `<p class="none">${why}</p>`;
    return 0;
  }
}
const lawErr = (e) => (offline(e) ? unreached('볼 수 있습니다', '검색해 보세요') : e && e.code === 'nolaw' ? '그 이름의 법령을 찾지 못했습니다. 정식 이름이나 약칭으로 검색해 보세요' : e && e.code === 'repealed' ? `폐지된 법률입니다${goneText(e)}` : '지금은 불러오지 못했습니다. 잠시 뒤 다시 검색해 보세요');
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
  try { law = await laws.lawText(a.law); } catch (e) { if (live()) box.innerHTML = e && /unregistered|nolaw|repealed/.test(e.code) ? lawLinkCard(a, e.code, e) : `<div class="law-card"><p class="none">${lawErr(e)}</p></div>`; return null; }
  if (!live()) return null;
  const context = old ? cases.caseLawNote(old.by, old.caseDate) : '';
  const contextHtml = context ? `<p class="law-note faint">${esc(context)}</p>` : '';
  if (a.art === '전문') {   // 헌법 전문: the preamble itself
    box.innerHTML = `<div class="law-card"><div class="lc-h"><b>헌법 전문</b><span>${esc(law.title || law.full)}</span></div>
      ${contextHtml}<div class="lc-t">${law.preamble ? `<p>${esc(law.preamble)}</p>` : '<p class="none">전문을 불러오지 못했습니다</p>'}</div>
      <div class="lc-acts"><button type="button" class="btn ghost small" data-lq="헌법 제1조">제1조 ›</button><span class="sp"></span><button type="button" class="btn ghost small lc-copy">복사</button><a class="btn ghost small" href="${laws.lawGoKr.law(law.full)}" target="_blank" rel="noopener">국가법령정보센터</a></div></div>`;
    $('.lc-copy', box).onclick = () => copyText(`대한민국헌법 전문\n${law.preamble || ''}`.trim());
    return law;
  }
  let x = laws.findArt(law, a.art, a.sub), coming = false;
  const name = a.law === '헌법' ? '헌법' : law.full;
  if (!x && law.next) { x = laws.findArt(law.next, a.art, a.sub); coming = !!x; }   // an article the coming amendment adds
  // (a 구법 article today's law no longer has: the citation is right, the text is gone — said so, with the versions compared)
  if (!x && old?.old) { box.innerHTML = `<div class="law-card">${contextHtml}<p class="lc-ahead lc-old">${esc(cases.oldBand(old.old, old.by, true))}</p><p class="none">${esc(law.full)}의 마지막 조문은 ${laws.artLabel(law.arts[law.arts.length - 1])}</p><div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a></div></div>`; return law; }
  if (!x) { box.innerHTML = `<div class="law-card">${contextHtml}${renamedNote(laws.oldLaw(a.law), true)}<p class="none">${esc(law.full)}에서 그 조문을 찾지 못했습니다 · 마지막 조문은 ${laws.artLabel(law.arts[law.arts.length - 1])}</p>${context ? `<div class="lc-acts"><a class="btn ghost small" href="${laws.lawGoKr.oldNew(law.full)}" target="_blank" rel="noopener">국가법령정보센터 신구법 비교</a></div>` : ''}</div>`; return law; }
  const list = coming ? law.next.arts : law.arts, i = list.indexOf(x), prev = list[i - 1], next = list[i + 1];
  const ps = laws.paras(x), pick = a.para && ps[a.para - 1] ? a.para : 0;
  const go = (y, text) => `<button type="button" class="btn ghost small" data-lq="${esc(name + ' ' + laws.artLabel(y))}">${text}</button>`;
  const uc = await Promise.race([ucP, new Promise((ok) => setTimeout(() => ok(null), 600))]);
  if (!live()) return null;
  let band = '';
  try { band = uc && uc.idx && typeof laws.ucArticleBand === 'function' ? laws.ucArticleBand(uc.idx, law.full, x.art, x.sub) : ''; } catch (e) { band = ''; }
  box.innerHTML = `<div class="law-card"${uc && uc.idx ? ' data-vb=""' : ''}>
    <div class="lc-h"><b>${esc(name)} ${laws.artLabel(x)}${x.title ? `<span class="lc-tt">(${esc(x.title)})</span>` : ''}</b><span>${esc([String(x.chapter || '').replace(/\s*(?:<[^<>]*>\s*)+$/, ''), law.src ? law.title : ''].filter(Boolean).join(' · '))}</span></div>
    ${old?.old ? `${contextHtml}<p class="lc-ahead lc-old">${esc(cases.oldBand(old.old, old.by, false, coming || law.ahead ? 'upcoming' : 'current'))}<button type="button" class="law-eg lc-oldh" hidden>${old.by === 'typed' ? '연혁 보기' : '인용문 기준 연혁 보기'}</button></p>` : renamedNote(laws.oldLaw(a.law), true) + (context ? `<p class="law-note">${esc(context)} · ${coming || law.ahead ? '아래는 시행 예정 조문' : '아래는 현행 조회용 조문(저장본일 수 있음)'} <button type="button" class="law-eg lc-oldh" hidden>연혁 보기</button></p>` : '')}
    ${a.via === 'abbr' && typeof laws.foundAs === 'function' ? `<p class="law-note faint lc-via">‘${esc(a.law)}’ · ${esc(laws.foundAs(law.full))}</p>` : ''}
    ${law.ahead ? aheadNote(law) : coming ? `<p class="lc-ahead">${esc(typeof laws.comingDay === 'function' ? laws.comingDay(law, x) : laws.dateText(law.next.rev))}부터 시행되는 개정으로 새로 생기는 조문입니다.</p>` : ''}
    ${band}<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${cases.linkCases(t, '', null, '', name)}</p>`).join('')}</div>
    ${coming || law.ahead ? '' : pendingNote(law, x)}
    <div class="lc-hist-at"></div>
    <div class="lc-acts">${prev ? go(prev, '‹ ' + laws.artLabel(prev)) : ''}<span class="sp"></span>${typeof x.art === 'number' && !coming ? '<button type="button" class="btn ghost small lc-watch" aria-pressed="false"></button>' : ''}<button type="button" class="btn ghost small lc-copy">복사</button><button type="button" class="btn ghost ev-add">근거 담기</button><a class="btn ghost small" href="${laws.lawGoKr.article(law.full, x.art, x.sub)}" target="_blank" rel="noopener">국가법령정보센터</a><span class="sp"></span>${next ? go(next, laws.artLabel(next) + ' ›') : ''}</div>
  </div>`;
  linkByl($('.lc-t', box), law.full);   // ('별표 23과 같다': the card's own law's 별표)
  const wb = $('.lc-watch', box);
  if (wb) { const wa = { law: a.law, art: x.art, sub: x.sub || 0, para: a.para || 0 }; (wb._paint = () => watchBtn(wb, !!watchOf(wa)))(); wb.onclick = () => watchToggle(wa, wb); }
  const articleCitation = () => {
    const effective = coming ? (typeof laws.comingDay === 'function' ? laws.comingDay(law,x) : laws.dateText(law.next.rev))
      : law.rev ? laws.dateText(String(law.rev).replace(/-/g,'')) : '';
    const state = [coming || law.ahead ? '시행 예정 조문' : old ? '현행 조회용 조문' : '', effective ? (coming ? '조문 시행일 ' : '판본 시행일 ')+effective : '판본 시행일 미확인'].filter(Boolean).join(' · ');
    return `${law.full} ${laws.artLabel(x)}${pick ? ` 제${pick}항` : ''} (${state})`;
  };
  $('.lc-copy', box).onclick=()=>copyText(`${articleCitation()}\n${pick ? ps[pick-1] : x.text}`);
  $('.ev-add',box).onclick=()=>showEvidence({kind:'법령',title:name+' '+laws.artLabel(x),
    cite:articleCitation(),url:laws.lawGoKr.article(law.full,x.art,x.sub)});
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
    ${ps.length ? `<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${cases.linkCases(t)}</p>`).join('')}</div><p class="law-note faint">${esc([oldT.d ? `${histDate(oldT.d)} 공포된 판` : '그때의 판', 'legalize-kr의 기록'].join(' · '))}</p>`
      : `<p class="law-note">그때 조문의 글은 이 앱의 기록에 없습니다 · 국가법령정보센터의 신구법 비교나 연혁에서 볼 수 있습니다</p>`}
    <h4 class="lc-sub">이 조문을 이어받은 현행 조문${cands.some((c) => c.score >= 1) ? '' : '(후보)'}</h4>
    ${cands.length ? `<div class="list law-list lc-succs">${cands.map(cand).join('')}</div>` : '<p class="none">이어받은 현행 조문을 찾지 못했습니다 · 신구법 비교에서 확인해 보세요</p>'}
    ${same}
    <div class="lc-acts">${cmp}<span class="sp"></span>${ps.length ? '<button type="button" class="btn ghost small lc-copy">복사</button><button type="button" class="btn ghost ev-add">근거 담기</button>' : ''}</div>
  </div>`;
  const cp = $('.lc-copy', box);
  if (cp) $('.ev-add',box).onclick=()=>showEvidence({kind:'법령',title:label,cite:label+' ('+what+')',url:now?laws.lawGoKr.oldNew(now):''});
  if (cp) cp.onclick = () => copyText(`${label} (${what})\n${pick ? ps[pick - 1] : ps.join('\n')}`);
  const det = $('.lc-cur', box);
  if (det) det.addEventListener('toggle', async () => {
    const inn = $('.lc-cur-in', det); if (!det.open || inn.dataset.done) return; inn.dataset.done = '1';
    try {
      const law = await laws.lawText(now), x = laws.findArt(law, a.art, a.sub);
      inn.innerHTML = x ? `<p class="law-note faint">지금의 ${esc(law.full)} ${laws.artLabel(x)}${x.title ? `(${esc(x.title)})` : ''} — 위 조문과는 다른 조문입니다</p><div class="lc-t">${laws.paras(x).map((t) => `<p>${cases.linkCases(t)}</p>`).join('')}</div><p><button type="button" class="law-eg" data-lq="${esc(law.full + ' ' + laws.artLabel(x))}">현행 조문으로 가기 ›</button></p>` : `<p class="none">${esc(law.full)}에는 지금 그 번호의 조문이 없습니다</p>`;
    } catch (e) { inn.innerHTML = `<p class="none">${lawErr(e)}</p>`; }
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
export { loadRecent, caseCard, lawView, lawQ, citedCase, articleAsk, countOf, caseLike, oneCase, caseAsks, theArticle, lawNameRow, defRow, titled, officialLaws, secTrouble, lawSec, slotState, slotFold, keepAnchor, refOf, courtSnips, holdingCites, recentRow, remember, unhash, syncFind, frameHtml, setAsked, staleAsked, lhRow, shortLaw, forgetRecent, renderLaw, lawDrawn, tlGo, lawRow, ruleRows, hintOf, lawErr, goneText, chTitle, aheadNote, diffParas, articleCard, dotDayOf };
