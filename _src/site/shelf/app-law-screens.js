// 책장 (app.js's part): 헌재 결정, and the 판례 and 법령 screens
import * as api from './api.js';
import * as store from './store.js';
import { cases, laws, papers, research, moleg, rules, precq, ccnews, $, esc, el, unreached, offline, S, I, srcSwitch } from './app.js';
import { watchOf, watchCounts, watchToggle, watchSeen, watchBtn, watchRowHtml } from './app-prefs.js';
import { imeWhole } from './app-shell.js';
import { setText, setAttr, patchList, labnext } from './app-draw.js';
import { showEvidence } from './app-memos.js';
import { fileRow } from './app-shelf.js';
import { snipsHtml, pageHits } from './app-search.js';
import { shelfTitles } from './app-paper-sheet.js';
import { histDate, histSec, lawWhole } from './app-law-history.js';
import { billLine, courtCard, lawLinkCard, courtSheet, srcGo, lawGo, caseSheet } from './app-bills.js';
import { linkByl, copyText } from './app-tables.js';
import { lazyThumbs } from './app-list.js';
import { upload } from './app-upload.js';
import { downNote } from './app-settings.js';
import { finePointer, paperRef } from './app-papers-find.js';
import { allHome, allMore, allView } from './app-find-all.js';
import { answerTop, asAsked, nav, noteScroll, paintBack, toast, sheet, closeSheet } from './app-ui.js';
/* ---------- 헌재 결정: a card in 찾기, and the decision in a sheet ---------- */
async function caseCard(box, no, live, typed = '') {
  const head = '<h2 class="sec-h">헌재 결정</h2>';
  // (a citation typed or pasted with its day — 헌재 2006. 3. 30. 2005헌마19 — whose day is not the court's: said, under the card)
  const tm = /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?/.exec(String(typed || '').split(/\d{2,4}\s*헌/)[0] || '');
  const said = tm ? `${tm[1]}. ${Number(tm[2])}. ${Number(tm[3])}.` : '';
  const dayNote = (d) => (said && d && d.date && d.date !== said ? `<p class="none cs-day">입력한 날짜(${esc(said)})와 다릅니다 · 선고일 ${esc(d.date)}</p>` : '');
  // (cited in full — 헌재 2014. 12. 19. 2013헌다1, 판례집 26-2하, 1 — once its 판례집 book is read; marked until then: citeHtml)
  const card = (d) => `${head}<button type="button" class="case-card" data-case-open="${esc(no)}"><b>${esc(d.name || no)}</b><span>${cases.citeHtml(d)}${d.result ? ' · ' + esc(d.result) : ''}</span>${d.order || d.points ? `<em>${esc(String(d.order || d.points).split('\n')[0])}</em>` : ''}</button>${dayNote(d)}`;
  box.innerHTML = head + '<p class="none">헌법재판소 판례정보에서 검색 중…</p>';
  try {
    const d = await cases.decision(no, (pre) => { if (live()) box.innerHTML = card(pre); });
    if (!live()) return;
    if (d) { box.innerHTML = card(d); cases.book(d).then(() => { if (live() && box.isConnected) box.innerHTML = card(d); }, () => {}); }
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
const caseLike = (q) => !!(cases.caseQuery(q) || laws.courtQuery(q) || (!laws.articleQuery(q) && citedCase(q)));
// a question that reads as a law (its name, an article) rather than a case or plain words
const lawish = (q) => !caseLike(q) && !!(laws.articleQuery(q) || laws.lawKey(q) || /(?:법|법률|령|규칙|규정)$/.test(String(q || '').replace(/\s+/g, '')));
// the screen that answers what the other could not: a case number asked of 법령 → 판례 (판례 answers everything it is asked)
const otherKind = (kind, q) => (q && kind === 'law' && caseLike(q) ? 'cases' : '');
const unhash = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
// 판례 and 법령 have their own search, wide at the top of the page (the shelf's small box in the toolbar is put away here)
function syncFind() {
  // (while 판례 or 법령 is made beside the screen shown, that screen keeps its own frame: changed when the new one is put in)
  const c = $('.content'); if (c && c._staged) return;
  const main = $('.main'), src = lawView() || S.view.kind === 'papers', on = src || S.view.kind === 'write' || S.view.kind === 'memos';
  if (on && lawView() && c && c.children.length && !c.querySelector(':scope > .law-top:not(.pp-top):not([hidden]):not(.is-stale)')) return;   // (not on screen yet: swap sets it)
  if (!main) return;
  if (main.classList.contains('law-mode') !== on) main.classList.toggle('law-mode', on);
  if (main.classList.contains('src-mode') !== src) main.classList.toggle('src-mode', src);   // (자료 검색: its box stands in the bar's place)
}
/* The one frame of 자료 검색, for 전체 · 논문 · 판례 · 법령: the box (.law-top, under its name on a first screen), and
   under it (.law-cols) what was asked and what is told of the answer (.law-side: the four kinds, the question, its numbers)
   beside the answer itself (.law-body) — on a narrow screen, above it. */
// its name, 더서치, as drawn (Noto Serif KR ExtraLight, OFL) with the dot of 0128's own mark
const NAME_ART = '<svg viewBox="97 0 2659 958"><path d="M614 628Q614 633 608 635Q570 648 523 659Q476 670 427 678Q378 687 333 692Q288 698 254 700Q247 700 238 700Q229 700 222 700Q199 700 186 692Q173 685 164 666Q162 661 160 648Q159 636 159 618V488H215V634Q215 651 233 651Q272 651 322 648Q371 645 422 640Q474 634 521 626Q568 619 602 611Q609 610 611 615ZM581 431Q568 432 550 437Q533 442 519 448Q499 440 480 430Q461 420 446 410Q441 407 443 402L449 390Q468 392 489 394Q510 395 529 395ZM771 420Q745 420 708 422Q670 424 635 426Q600 429 581 431L529 395Q546 395 577 394Q608 393 644 392Q680 390 714 388Q747 386 771 384ZM760 958Q759 941 758 919Q758 897 758 873Q757 849 757 827Q757 805 757 789V72Q743 57 720 44Q697 32 670 24L676 4Q677 2 679 1Q681 0 686 0Q702 0 724 4Q746 8 767 13Q788 18 801 23Q812 27 812 41L810 90V768Q810 789 808 814Q807 838 805 864Q803 890 800 914Q796 938 792 958ZM215 503H159V241Q148 232 132 226Q115 219 97 215L101 196Q103 191 111 191Q124 191 144 192Q164 193 184 195Q205 197 217 200L215 235ZM539 226 208 235V200Q225 200 258 199Q290 198 328 197Q366 196 398 194Q429 193 442 192L468 178Q485 178 510 180Q534 181 547 184Q558 186 558 195Q558 204 556 211Q553 218 551 221Q547 226 539 226ZM1423 637 1214 381 1378 509 1424 538Q1436 556 1449 580Q1462 603 1468 617Q1476 637 1472 645Q1468 652 1459 655Q1450 658 1444 656Q1440 654 1434 648Q1428 643 1423 637ZM1378 509 1374 514 1214 381 1233 346ZM1550 392Q1536 393 1518 398Q1500 402 1486 409Q1466 401 1448 391Q1429 381 1415 371Q1410 366 1412 362L1416 353Q1435 355 1456 356Q1476 358 1495 358ZM1677 387Q1659 387 1634 388Q1609 388 1586 389Q1563 390 1550 392L1495 358Q1514 358 1548 357Q1581 356 1617 354Q1653 353 1677 352ZM1673 958Q1672 941 1672 919Q1671 897 1670 873Q1670 849 1670 827Q1670 805 1670 789V72Q1656 57 1633 44Q1610 32 1583 24L1589 4Q1590 2 1592 1Q1594 0 1599 0Q1615 0 1637 4Q1659 8 1680 13Q1701 18 1714 23Q1725 27 1725 41L1723 90V768Q1723 789 1722 814Q1720 838 1718 864Q1716 890 1712 914Q1709 938 1705 958ZM1264 204Q1257 190 1240 174Q1222 159 1202 148L1212 131Q1215 127 1222 128Q1238 131 1258 138Q1277 145 1294 153Q1312 161 1321 168Q1330 174 1330 186ZM971 671Q968 668 973 663Q1046 594 1105 515Q1164 436 1205 356Q1246 276 1264 204L1330 186Q1330 195 1328 205Q1310 286 1264 369Q1218 452 1148 531Q1079 610 989 679Q985 682 980 679ZM2578 958Q2577 941 2576 919Q2576 897 2576 873Q2575 849 2575 827Q2575 805 2575 789V72Q2561 57 2538 44Q2515 32 2488 24L2494 4Q2495 2 2497 1Q2499 0 2504 0Q2520 0 2542 4Q2564 8 2585 13Q2606 18 2619 23Q2630 27 2630 41L2628 90V768Q2628 789 2626 814Q2625 838 2623 864Q2621 890 2618 914Q2614 938 2610 958ZM2318 312Q2300 312 2266 312Q2231 313 2193 314Q2155 315 2124 316Q2093 317 2081 318Q2066 319 2042 324Q2017 328 2003 333Q1984 327 1964 317Q1945 307 1930 296Q1925 293 1927 288L1932 278Q1951 281 1974 282Q1997 284 2015 284Q2027 284 2057 284Q2087 284 2126 284Q2164 283 2203 282Q2242 281 2273 280Q2304 279 2318 278ZM2381 317 2315 312 2318 278 2347 263Q2354 260 2362 263Q2370 265 2382 270Q2393 276 2399 280Q2405 284 2400 291ZM1903 743Q1899 739 1903 736Q1998 675 2078 604Q2157 534 2218 460Q2278 385 2315 312L2351 299L2381 317Q2345 395 2276 476Q2206 556 2114 627Q2022 698 1918 750Q1914 753 1911 751ZM2413 707 2209 526 2363 601 2407 617Q2420 632 2434 652Q2447 671 2454 685Q2463 701 2460 708Q2458 715 2450 719Q2441 723 2433 721Q2429 720 2424 716Q2418 711 2413 707ZM2363 601 2360 605 2209 526 2232 499ZM2035 120Q2100 131 2164 134Q2227 137 2279 138Q2291 138 2292 146Q2293 150 2293 156Q2293 161 2292 166Q2291 172 2289 175Q2287 181 2277 181Q2251 181 2220 182Q2189 182 2160 184Q2130 185 2108 187Q2102 187 2099 186Q2096 185 2091 183Q2076 175 2060 162Q2043 150 2030 135Q2027 131 2029 128Z"/><circle cx="2710" cy="908" r="46"/></svg>';
const frameHtml = (mode, hint, label, names = '', cls = '') => `<div class="law-top${cls && ` ${cls}-top`}" data-mode="${mode}"><div class="law-hero" aria-hidden="true">${NAME_ART}</div><div class="law-find"><button type="button" class="ib nav-back" aria-label="뒤로" title="뒤로" hidden>${I.back}</button><input type="search" placeholder="${hint}" enterkeyhint="search" autocomplete="off" aria-label="${label}"${names && ' aria-autocomplete="list" aria-controls="law-sugg" aria-expanded="false"'}><button type="button" class="ib lf-x" aria-label="지우기" title="지우기">${I.close}</button><button class="lf-ico" type="button" aria-label="검색" title="검색">${I.search}</button></div>${names}</div>
  <div class="law-cols" data-mode="${mode}"><div class="law-side">${srcSwitch(mode)}<h1 class="law-q" hidden></h1><div class="law-told"></div></div><div class="law-body${cls && ` ${cls}-body`}"></div></div>`;
// what was asked, set large beside its answer (a long question smaller); a first screen has none, and bears the name
function setAsked(cols, q) {
  const h = $('.law-q', cols), told = $('.law-told', cols);
  for (const x of [cols, cols.previousElementSibling]) if (x) x.classList.toggle('at-home', !q);
  if (h._q === q && !told.classList.contains('is-stale')) return;
  h._q = q; h.textContent = q; h.hidden = !q; h.classList.toggle('long', q.length > 18); h.classList.remove('is-stale');
  told.classList.remove('is-stale'); told.textContent = ''; told.onclick = told.onchange = null;
}
// the answer there is on its way out: what was said of it is dimmed with it
const staleAsked = (cols) => { for (const x of cols.querySelectorAll('.law-q, .law-told')) x.classList.add('is-stale'); };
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
  const mode = S.view.kind, [hint, label] = { cases: ['사건번호 · 낱말 · 조문', '판례 검색'], law: ['법령 이름 · 조문', '법령 검색'], all: ['논문 · 판례 · 법령', '자료 검색'] }[mode];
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
    noteScroll(); if (v !== lawQ().trim()) answerTop(!v); setLawQ(v); renderLaw(c, how === 'push'); nav(how);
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
    if (e.key === 'Escape') { e.preventDefault(); if (!sug.hidden) { hide(); return; } inp.value = ''; ask('typing'); return; }   // a search box would clear itself
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!sug.hidden && at >= 0) { pick(at); return; } ask(); inp.blur(); }
  });
  // a keyboard at hand: ready to type (once the frame is on screen)
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !lawQ()) frame.top._onShow = [() => setTimeout(() => { if (inp.isConnected && !inp.closest('[hidden]')) inp.focus({ preventScroll: true }); }, 0)];
  $('.nav-back', frame.top).onclick = () => history.back();
  $('.lf-x', frame.top).onclick = () => { clearTimeout(S.sugT); asAsked(); inp.value = ''; ask(); if (finePointer()) inp.focus({ preventScroll: true }); };
  $('.src-sw', frame.cols).onclick = (e) => { const b = e.target.closest('[data-src]'); if (b && b.dataset.src !== S.view.kind) { clearTimeout(S.sugT); clearTimeout(S.qT); hide(); inp.blur(); srcGo(b.dataset.src, inp.value, b); } };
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
  const sec = btn.closest('.rc-sec'), scope = sec.dataset.rc, was = recent;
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
async function renderLaw(cIn, force = false) {
  const mode = S.view.kind;
  const q = lawQ().trim(), key = mode + '\u0001' + q;
  const fr = lawFrame(cIn);
  // (this question is on screen or on its way: asked again only by Enter)
  if (!force && fr.body.dataset.law === q && fr.body.dataset.mode === mode && fr.body._want === key) return;
  if (force) fr.body._want = '';
  const c = fr.body;
  c.dataset.law = q; c.dataset.mode = mode; c._want = key;
  const inp = $('.law-find input', fr.top);
  if (inp && inp.value.trim() !== q && document.activeElement !== inp) inp.value = q;
  const live = () => S.view.kind === mode && !S.q && lawQ().trim() === q;
  // a new frame (another screen was shown): made beside it and put in its place when its body is ready; the same frame (a
  // new question): the last answer stays, dimmed, until the new one is
  // (a frame still on its way — made for a question asked a moment ago and not yet shown — is this question's now: it is put in
  // place when this one is ready, else it would stay hidden behind the dimmed last screen for good)
  const nodes = fr.fresh ? [fr.top, fr.cols] : cIn._staged && cIn._staged.includes(fr.top) ? cIn._staged : null;
  if (fr.fresh) { if (cIn.children.length) stage(cIn, nodes); else { cIn.append(fr.top, fr.cols); for (const f of fr.top._onShow || []) f(); } }
  if (mode !== 'all') downNote(fr.cols, mode);   // (전체: each section says for itself what it could not reach)
  const show = () => { setAsked(fr.cols, q); if (nodes) swap(cIn, nodes); paintBack(); };
  if (!q) {
    // the first screen: drawn at once from what is at hand (the recent asks are on this device; the owner's research list is
    // asked once and kept) — a moment's wait only the first time
    const mine = await Promise.race([Promise.all([loadRecent(), research.mine()]).then((r) => r[1]), new Promise((ok) => setTimeout(() => ok(undefined), 320))]);
    laws.lawIndex();   // the names offered while typing, ready before the first letter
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
  const box = el('div', 'law-res');
  const was = [...c.children];
  let done = false;
  const commit = () => {
    if (done || !live() || c._want !== key) return;
    done = true;
    for (const x of was) x.remove();
    if (box.hidden) box.hidden = false;
    show();
  };
  if (was.length) { for (const x of was) x.classList.add('is-stale'); box.hidden = true; staleAsked(fr.cols); }
  c.appendChild(box);
  if (!was.length && !cIn._staged) setAsked(fr.cols, q);   // (nothing else on screen: its question at once)
  if (!was.length && !nodes) done = true;
  /* From a first screen there is no answer to leave up while the new one is made: the frame of the answer stands as soon as it
     is drawn (its sections say 검색 중), so the box moves at the press, not a second later under the reader's eyes. */
  const early = was.some((x) => x.matches('.law-home')) ? commit : null;
  setTimeout(commit, mode === 'cases' ? LEAD_WAIT + 100 : 2500);   // (whatever has come by then: a slow source does not keep the last answer up; 판례 waits for its first section — casesView)
  ({ cases: casesView, law: lawsView, all: allView })[mode](box, q, live, commit, early);
  if (mode !== 'all') tellSecs(fr.cols, box, live);
}
/* Beside an answer of 판례 or 법령: its sections that hold something, each with its count — a tap goes to one (and opens one
   that waits folded). Kept as the answer grows; an answer of one section says it in its own head. */
function tellSecs(cols, box, live) {
  const told = $('.law-told', cols);
  let due = 0;
  const draw = () => {
    due = 0;
    if (!live() || !box.isConnected) { seen.disconnect(); return; }
    if (box.hidden || told.classList.contains('is-stale')) return;
    const secs = [...box.children].filter((s) => s.matches('section') && !s.hidden && !s.matches('.is-wait, .is-empty') && $('.sec-h', s));
    const id = (s) => s.dataset.sec || s.className.split(' ')[0];
    const line = (s) => {
      const h = $('.sec-h', s).cloneNode(true), n = (/\d[\d,]*/.exec([...s.querySelectorAll('.sec-n')].map((x) => x.textContent).join(' ')) || [''])[0];
      for (const x of h.querySelectorAll('small, .sec-n, .slot-st, button')) x.remove();
      return `<button type="button" data-at="${esc(id(s))}"><span>${esc(h.textContent.trim())}</span>${n ? ` <em>${n}</em>` : ''}</button>`;
    };
    const html = secs.length > 1 ? `<div class="law-idx" role="group" aria-label="바로 가기">${secs.map(line).join('')}</div>` : '';
    if (told._html !== html || !told.firstChild !== !html) { told._html = html; told.innerHTML = html; }
    told.onclick = (e) => {
      const b = e.target.closest('[data-at]'), s = b && [...box.children].find((x) => id(x) === b.dataset.at); if (!s) return;
      if (s.classList.contains('is-folded')) $('.slot-more', s)?.click();
      s.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
  };
  const seen = new MutationObserver(() => { if (!due) due = requestAnimationFrame(draw); });
  seen.observe(box, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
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
function keepAnchor(scroller, fn) {
  if (!scroller || !scroller.isConnected) { fn(); return; }
  const top = scroller.getBoundingClientRect().top;
  let anchor = null, y0 = 0;
  if (scroller.scrollTop > 0) {
    const cand = scroller.querySelectorAll('.slot-h, .sec-h, .lrow, .row, .law-card, .x-go, .bill-line, p');
    for (const e of cand) { const r = e.getBoundingClientRect(); if (r.height && r.bottom > top + 1) { anchor = e; y0 = r.top; break; } }
  }
  fn();
  if (anchor && anchor.isConnected) { const d = anchor.getBoundingClientRect().top - y0; if (Math.abs(d) >= 1) scroller.scrollTop += d; }
}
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
const tlKind = (res) => { const t = String(res || ''); return !t || /심리\s*중/.test(t) ? 'no' : /(?:^|[\s,])(?:한정)?위헌(?!소원|확인)/.test(t) && !/^헌법불합치$/.test(t) ? 'un' : /헌법불합치/.test(t) ? 'un nc' : /각하/.test(t) && !/기각|합헌|인용/.test(t) ? 'dis' : 'ok'; };
const tlYear = (d) => Number((/((?:19|20)\d{2})\s*\./.exec(String(d || '')) || [])[1]) || 0;
async function csTimeline(r, pageOf) {
  const rows = [...(r.rows || [])], pages = Math.min(15, Math.ceil((r.total || 0) / Math.max(1, rows.length || 20)));
  for (let p = 2; p <= pages && rows.length < r.total; p++) { const x = await pageOf(p); if (!x || !x.rows || !x.rows.length) break; rows.push(...x.rows); }
  const now = new Date(Date.now() + 9 * 3600e3).getUTCFullYear();
  const dots = rows.map((x) => ({ no: x.no, y: tlYear(x.date) || (tlKind(x.result) === 'no' ? now : 0), k: tlKind(x.result), res: x.result || '심리중', date: x.date || '' })).filter((d) => d.y);
  if (dots.length < 2) return '';
  const from = Math.min(...dots.map((d) => d.y)), to = Math.max(...dots.map((d) => d.y));
  const rank = { un: 0, 'un nc': 1, ok: 2, dis: 3, no: 4 };
  const cols = [];
  for (let y = from; y <= to; y++) {
    const ds = dots.filter((d) => d.y === y).sort((a, b) => rank[a.k] - rank[b.k]);
    if (!ds.length) { cols.push('<span aria-hidden="true"></span>'); continue; }
    const shown = ds.slice(0, 4), more = ds.length - shown.length;
    cols.push(`<button type="button" class="cs-y" data-tly="${y}" title="${esc(`${y}년 · ${ds.map((d) => `${d.no} ${d.res}`).join(', ')}`)}" aria-label="${y}년 결정 ${ds.length}건">${shown.map((d) => `<i class="${d.k}" data-tln="${esc(d.no)}"></i>`).join('')}${more ? `<i class="ok more" aria-hidden="true" title="외 ${more}건"></i>` : ''}</button>`);
  }
  const n = (k) => dots.filter((d) => d.k === k || (k === 'un' && d.k === 'un nc')).length, un = n('un'), nc = dots.filter((d) => d.k === 'un nc').length;
  const sum = [un ? `위헌·헌법불합치 ${un}건${nc ? `(헌법불합치 ${nc})` : ''}` : '', n('ok') ? `합헌·기각 등 ${n('ok')}건` : '', n('dis') ? `각하 ${n('dis')}건` : '', n('no') ? `심리중 ${n('no')}건` : ''].filter(Boolean).join(' · ');
  return `<div class="cs-tl" data-tl><div class="cs-timeline" role="group" aria-label="연도별 결정 ${dots.length}건: ${esc(sum)}">${cols.join('')}</div><div class="cs-axis"><span>${from}</span><span>${to}</span></div><p class="law-note faint cs-tl-k">${esc(sum)}</p></div>`;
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
// the top of 판례 asked about a law or an article: what it is, and the law itself one tap away in 법령
const xHead = (title, go, attr, q) => `<div class="x-head"><b>${esc(title)}</b><button type="button" class="x-to" ${attr}="${esc(q)}">${esc(go)} ›</button></div>`;
// what one screen was asked that the other answers (typed, not yet sent there by Enter; or a link from before the two were apart)
const crossCard = (title, why, attr, q, go) => `<div class="law-card x-card"><div class="lc-h"><b>${esc(title)}</b></div><p class="law-note">${esc(why)}</p><div class="lc-acts"><button type="button" class="btn small" ${attr}="${esc(q)}">${esc(go)} ›</button></div></div>`;
// 판례: what was asked, in 헌재's records and the courts' judgments
const LEAD_WAIT = 4000;
// what 판례 asks for a question that names no one case: its sections in order, [kind, title, ask(page)] (전체 asks some of them)
async function caseAsks(q) {
  const art = laws.articleQuery(q);
  let secs, head = '', none = '판례 검색 결과가 없습니다 · 낱말을 바꾸거나 줄여 보세요';
  const words = q.trim().split(/\s+/).filter(Boolean), multi = !art && words.length >= 2 && typeof cases.byWords === 'function', hj = {};
  if (art) {
    // the cases on one article: 헌재's (for 헌법 and 헌법재판소법, the holdings its digest files under the article), and the
    // courts' judgments that name it in their 참조조문 (by the law's own name, as judgments write it)
    const own = !!laws.LAWS[art.law];
    const ref = `${art.law} ${laws.artLabel(art)}${art.para ? ` 제${art.para}항` : ''}`;
    const full = art.law === '헌법' ? Promise.resolve('헌법') : laws.lawOf(art.law).then((n) => (n && n.name) || art.law, () => art.law);
    // every name the law had (cases.byLawAll, precq.citingAll): an article asked by an old name is asked by that name, so a
    // 전부개정's old article finds what became of it (정치자금에관한법률 제30조 → 정치자금법 제45조) and the reverse
    const o = laws.oldLaw(art.law), asked = async () => (o ? art.law : await full);
    head = xHead(o && (o.whole || o.gone) ? '구 ' + ref : ref, '조문 보기', 'data-lq', q) + oldNameLine(o);
    // (and above its list, with its first rows, the decisions' flow by year: csTimeline)
    const decided = typeof cases.byLawAll === 'function' ? async (pg) => {
      const name = await asked(), r = await cases.byLawAll(name, art.art, art.para, pg);
      if (pg === 1 && r && r.total > 1) r.timeline = await csTimeline(r, (p) => cases.byLawAll(name, art.art, art.para, p)).catch(() => '');
      return r;
    } : async (pg) => cases.byLaw(await full, art.art, art.para, pg);
    const cited = typeof precq.citingAll === 'function' ? async (pg) => precq.citingAll(await asked(), art.art, art.sub, pg) : async (pg) => precq.citing(await full, art.art, art.sub, pg);
    secs = [own ? ['holding', '이 조문이 나오는 헌재 결정요지 <small>판례요지집</small>', (pg) => cases.byHolding(art.art === '전문' ? '헌법 전문' : ref, pg)] : ['law', '이 조문을 심판한 헌재 결정', decided]];
    if (typeof art.art === 'number') secs.push(['court', '이 조문을 참조한 법원 판결', cited]);
    none = '이 조문을 다룬 판례를 찾지 못했습니다';
  } else {
    // a law's name (its own, or one lawyers use): what 헌재 decided on it first; else words. Then the courts' judgments
    // (대법원 first) by their 사건명·판시사항·판결요지, and 헌법재판소: its cases by name, its digest of holdings, its leading decisions
    const key = laws.lawKey(q), named = key ? { name: laws.LAWS[key].full } : await laws.lawOf(q).catch(() => null);
    const name = named ? named.name : q, lawLike = !!named || (/(?:법|법률|령|규칙|규정)$/.test(q.replace(/\s+/g, '')) && !/헌법$/.test(q.replace(/\s+/g, '')));   // (관습헌법 · 헌법: no law 헌재 judged by that name)
    // 헌법재판소 first (its leading decisions, the 전원재판부's by name, its digest of holdings), then the courts; the 지정재판부's
    // dismissals by name last
    // (several words: 헌재's services hold a phrase only as written — each word is asked on its own and the decisions holding
    // every word kept, cases.byWords; what each 헌재 section said is kept for the line under the first: hj)
    const hjAsk = (kind, one) => async (pg) => {
      try { const r = multi ? await cases.byWords(kind, q, pg) : await one(pg); if (pg === 1) hj[kind] = r; return r; }
      catch (e) { if (pg === 1) hj[kind] = { err: e }; throw e; }
    };
    secs = [['leading', '헌재 주요 결정', hjAsk('leading', (pg) => cases.byLeading(q, pg))], ['name', '헌재 결정 <small>사건명 · 전원재판부</small>', hjAsk('name', (pg) => cases.byName(q, pg))], ['holding', '헌재 결정요지 <small>판례요지집</small>', hjAsk('holding', (pg) => cases.byHolding(q, pg))],
      ['court', '법원 판결', (pg) => precq.search(name, pg).then(named ? exactOnly : (x) => x)], ['panel', '헌재 지정재판부 결정 <small>사건명 · 각하 등</small>', (pg) => cases.byName(q, pg, '지정재판부')]];
    if (lawLike && key !== '헌법') secs.unshift(['law', '이 법률을 심판한 헌재 결정', (pg) => cases.byLaw(named ? named.name : q.replace(/\s+/g, ''), 0, 0, pg)]);
    // and after the courts, 법제처's interpretations whose 안건명 holds the words or the law's name (each opens at 국가법령정보센터)
    if (key !== '헌법') secs.push(['expc', '법령해석례 <small>법제처</small>', (pg) => moleg.interps(name, pg)]);
    if (named) { head = xHead(name, '법령 보기', 'data-lq', key ? q : name); none = '이 법령을 다룬 판례를 찾지 못했습니다'; }
  }
  return { art, secs, head, none, words, multi, hj };
}
// the one case a question names: { cno } (헌재's), { court } (a court's), or { shape } — shaped like a case number but none
// (2099헌마99999, a year to come or five digits: said so, not searched as words, which would show judgments that merely share
// its digits); null: none
function oneCase(q) {
  const art = laws.articleQuery(q), cited = art ? null : citedCase(q);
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
  if (cno) { box.innerHTML = '<div class="case-sec"></div>'; soon(caseCard($('.case-sec', box), cno, live, q)); mineSec(box, [cno.toLowerCase()], q, live); return; }
  if (court) { box.innerHTML = '<div class="court-sec"></div>'; let mineP = null; soon(courtCard($('.court-sec', box), court, live, () => mineP, q)); mineP = mineSec(box, [court.no.toLowerCase()], q, live); return; }
  if (shape) {
    box.innerHTML = `<div class="case-sec"><div class="law-card"><div class="lc-h"><b>${esc(shape)}</b></div><p class="none">그런 사건번호의 헌재 결정은 없습니다 · 연도와 번호를 확인해 보세요</p></div></div>`;
    commit(); return;
  }
  const { art, secs, head, none, words, multi, hj } = await caseAsks(q);
  if (!live()) return;
  /* Every section keeps its place from the start (fixed order, a one-line head that is never taken away): '찾는 중', then its
     count — or '이 말로는 없음' instead of folding away under what is already shown. What has come within 600 ms of the
     question is drawn at once (a moment longer while nothing has rows yet); a section that answers after that, with any
     section below it, comes in folded ('12건 ›', a tap opens it): nothing on screen is pushed down by a late answer. */
  box.innerHTML = head + secs.map(([k, t]) => lawSec(k, t)).join('') + `<p class="none law-empty" hidden>${none}</p>`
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
function theArticle(box, art, q, live) {
  const lold = S.lold && S.lold.q === q ? S.lold : null, ol = laws.oldLaw(art.law);
  const wholeOld = typeof art.art === 'number' && typeof laws.successor === 'function' && (!!(ol && (ol.whole || ol.gone)) || !!(lold && /전부\s*개정/.test(lold.old || '')));
  return wholeOld ? oldArticleCard(box, art, live, lold, ol) : articleCard(box, art, live, lold);
}
// 법령: a law, or one article of it — its text, the coming amendments, the bills before the Assembly, the shelf's papers that
// cite it — and its cases one tap away in 판례
async function lawsView(box, q, live, commit = () => {}, early = null) {
  if (caseLike(q)) { box.innerHTML = crossCard(q, '사건번호입니다 · 결정과 판결은 판례에서 봅니다', 'data-cq', q, '판례에서 보기'); commit(); return; }
  const art = laws.articleQuery(q);
  box._slots = { shown: false };
  const shown = () => { box._slots.shown = true; commit(); };
  const wait = setTimeout(shown, 600);   // (a slow article: the screen comes with its place held, 220 px of quiet lines)
  if (art) {
    /* An article's page, in this order: the article (its place held until it comes), the one line of 국회 계류 법안 (48 px,
       opens on a tap), the cases on it (one card), 법제처's interpretations, the shelf's papers that cite it. All but the
       article come in with it, in one frame, under it — nothing waits above what is already on screen. */
    box.innerHTML = '<div class="art-sec slot-art"></div><div class="bill-at"></div><div class="x-cases"></div>';
    if (early) early();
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
  if (!live()) return;
  if (key || named || lawish(q)) {
    // the law itself (a name the index does not hold is asked of 법제처: a law too new for the index, a rule); if none has that
    // name, the laws whose names come close. Under it its bills' line and its cases; then what comes later (국회입법조사처,
    // 행정규칙 · 자치법규) below those
    box.innerHTML = '<div class="whole-sec slot-art"></div><div class="bill-at"></div><div class="x-cases"></div><section class="nr-sec" hidden></section>';
    if (early) early();
    lawWhole($('.whole-sec', box), key || (named ? named.name : q), live).then((law) => {
      clearTimeout(wait);
      if (!live()) return;
      if (!law) { if ($('.whole-sec', box).dataset.err === 'repealed') casesLink($('.x-cases', box), q, null, live); else lawNamesSec(box, q, live, true); shown(); return; }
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
    : close ? '' : `<p class="none">‘${esc(q)}’ — 이 낱말이 이름에 든 법령은 없습니다</p>`)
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
    }).catch(() => {});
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
// under a law or an article (법령): what 판례 holds on it, counted, one tap away
function casesLink(at, q, art, live, law) {
  if (!at) return;
  at.innerHTML = `<button type="button" class="x-go" data-cq="${esc(q)}"><span><b>${art ? '이 조문의 판례' : '이 법령의 판례'}</b><small class="x-n">헌재 결정 · 법원 판결</small></span><i aria-hidden="true">›</i></button>`;
  const n = $('.x-n', at), asks = [];
  if (art) {
    const own = !!laws.LAWS[art.law], ref = art.art === '전문' ? '헌법 전문' : `${art.law} ${laws.artLabel(art)}${art.para ? ` 제${art.para}항` : ''}`;
    const fullP = art.law === '헌법' ? Promise.resolve('헌법') : laws.lawOf(art.law).then((x) => (x && x.name) || art.law, () => art.law);
    // (every name the law had: an old name is asked as it is, so a 전부개정's old article counts what became of it — the same
    // answers 판례 then shows, kept)
    const askedP = laws.oldLaw(art.law) ? Promise.resolve(art.law) : fullP;
    asks.push([own ? '헌재 결정요지' : '헌재 결정', own ? cases.byHolding(ref, 1) : askedP.then((nm) => (typeof cases.byLawAll === 'function' ? cases.byLawAll(nm, art.art, art.para, 1) : cases.byLaw(nm, art.art, art.para, 1)))]);
    if (typeof art.art === 'number') asks.push(['법원 판결', askedP.then((nm) => (typeof precq.citingAll === 'function' ? precq.citingAll(nm, art.art, art.sub, 1) : precq.citing(nm, art.art, art.sub, 1)))]);
  } else if (law) {
    if (laws.lawKey(law.full) !== '헌법') asks.push(['헌재 결정', cases.byLaw(law.full, 0, 0, 1)]);
    asks.push(['법원 판결', precq.search(law.full, 1).then(exactOnly)]);
  }
  Promise.allSettled(asks.map((a) => a[1])).then((rs) => {
    if (!live() || !at.isConnected) return;
    const parts = rs.map((r, i) => (r.status === 'fulfilled' && r.value ? `${asks[i][0]} ${Number((r.value.exact ?? r.value.total) || 0).toLocaleString()}건` : '')).filter(Boolean);
    if (parts.length) n.textContent = parts.join(' · ');
  });
}
// the shelf's papers that cite what was looked up, right under it
// (art: an article, found where the papers cite it however they write it — pageHits' articleFinder)
function mineSec(box, keys, q, live, art = null) {
  // (a place of its own from the start — its head says how far the reading has come — and its rows added under it; none found:
  // one line says so)
  const sec = el('section', 'mine-sec slot is-wait', '<h2 class="sec-h slot-h">내 책장에서 <span class="sec-n"></span><span class="slot-st">검색 중</span></h2><div class="list mine-list"></div>');
  box.appendChild(sec);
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
const lawRow = {
  // (the court's name without its spaces: '서울 고등법원', '대구지법 안동지원 영주시법원' are read as one court name)
  // (a row the index calls 전원합의체 tells the judgment's sheet so too, where its text cannot tell: laws.markEnbanc; the word
  // in the row is set right by courtSnips once the judgment is read — a 소부's signature outweighs the index)
  court: (r) => (r.enbanc && /^대법원$/.test(String(r.court || '').replace(/\s+/g, '')) && laws.markEnbanc(String(r.no).replace(/_.*$/, '')), `<button type="button" class="lrow pq-row" data-court-open="${esc(laws.courtRef({court:r.court.replace(/\s+/g, ''),no:String(r.no).replace(/_.*$/, ''),date:laws.courtDate(r.date)}))}"><b>${esc(r.name || r.no)}</b><span>${esc([r.court, r.date ? r.date + (/^\d{2,4}(?:마|그|스|브|카|모|로|초|라|느|무|루|아|즈)/.test(r.no) ? '자' : ' 선고') : '', r.nos || r.no].filter(Boolean).join(' '))}<span class="pq-eb">${r.enbanc ? ' 전원합의체' : ''}</span>${r.cat ?` · ${esc(r.cat)}` : ''}${r.oldName ? ` · <span class="cs-was">구 ${esc(r.oldName)}</span>` : ''}</span><span class="pq-snip" data-snip="${esc(laws.courtRef({court:r.court.replace(/\s+/g, ''),no:String(r.no).replace(/_.*$/, ''),date:laws.courtDate(r.date)}))}" data-at="${r.at || ''}"></span></button>`),
  name: (r) => caseRow(r.no, r.name, [r.no, r.date, r.court], r.result, '', r),
  panel: (r) => caseRow(r.no, r.name, [r.no, r.date, r.court], r.result, '', r),
  // (a decision found only under a name the law had before: its article as it was named then — 구 공직선거및선거부정방지법 …)
  law: (r) => caseRow(r.no, r.name, [r.no, r.date, r.oldName && r.target && !/^구\s/.test(r.target) ? '구 ' + r.target : r.target], r.result, r.order, r),
  // (its common name before its name only when it is another name: 'UCC 사전선거운동 금지 사건' twice says it once; a field
  // written twice by a merge of two lists is said once too)
  leading: (r) => caseRow(r.no, leadTitle(r), [r.no, r.date, onceEach(r.area)], '', '', r),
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
// under each judgment found, its 판시사항 (or 판결요지) at the words asked, marked: read from the judgment itself, three at a time
async function courtSnips(list, q, live) {
  const ws = precq.words(q).filter((w) => w.length > 1);
  const todo = [...list.querySelectorAll('.pq-snip:not([data-done])')];
  todo.forEach((x) => { x.dataset.done = '1'; });
  let i = 0;
  const one = async () => {
    while (i < todo.length && live()) {
      const x = todo[i++];
      try {
        const d = await laws.courtCase(x.dataset.snip);
        // (전원합의체 as the judgment itself reads, so the row says what its sheet and 인용 복사 will)
        const eb = d && x.isConnected && x.parentNode.querySelector('.pq-eb');
        if (eb) eb.textContent = d.enbanc ? ' 전원합의체' : '';
        // where the words were found: the 판결요지 when only it has them, else the 판시사항
        const t = d && (x.dataset.at === 'summary' ? d.summary || d.points : d.points || d.summary);
        if (t && x.isConnected) { x.innerHTML = (x.dataset.at === 'summary' ? '<em class="pq-at">판결요지</em> ' : '') + snipAt(t, ws); x.classList.add('on'); }
      } catch (e) { /* the row stays as it is */ }
    }
  };
  await Promise.all([one(), one(), one()]);
}
// under each holding of the digest found, the decision it comes from ('2004헌마554 · 2004. 10. 21.', and how many more): read
// from the digest (cases.holding, kept on this device) for the rows that come into view, two at a time
let hoIO = null;
const hoQueue = [];
let hoBusy = 0;
function holdingCites(list, live) {
  if (!hoIO) hoIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { hoIO.unobserve(e.target); hoQueue.push(e.target); hoPump(); } }, { rootMargin: '120px' });
  for (const r of list.querySelectorAll('.ho-row:not([data-hc])')) { r.dataset.hc = '1'; r._live = live; hoIO.observe(r); }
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
      if (!cites.length) for (const p of picked) for (const no of p.nos || []) if (!seen.has(no)) { seen.add(no); cites.push({ no, date: '' }); }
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
function snipAt(text, ws) {
  const flat = String(text).replace(/\s+/g, ' ').replace(/^[\[［]\d+[\]］]\s*/, '').trim();
  let at = -1;
  for (const w of ws) { const m = loose(w, 'i').exec(flat); if (m && (at < 0 || m.index < at)) at = m.index; }
  let start = at > 60 ? flat.lastIndexOf(' ', at - 40) + 1 : 0;
  if (start < 0) start = 0;
  const piece = (start ? '… ' : '') + flat.slice(start, start + 150) + (flat.length > start + 150 ? ' …' : '');
  let html = esc(piece);
  for (const w of ws) html = html.replace(loose(esc(w), 'gi'), (m) => `<mark>${m}</mark>`);
  return html;
}
// a decision's line. hint: what the line knows of it (its name, day, field, common name, 주요판례 card) — its sheet looks it up
// by these too when its number finds nothing, and shows them then
function caseRow(no, name, meta, result, order, hint = {}) {
  if (!no) return '';
  const h = ['name', 'date', 'area', 'nick', 'seq', 'joined'].map((k) => (hint[k] ? ` data-c${k}="${esc(hint[k])}"` : '')).join('');
  return `<button type="button" class="lrow" data-case-open="${esc(no)}"${h}><b>${esc(name || no)}</b><span>${meta.filter(Boolean).map(esc).join(' · ')}${result ? ` · <em>${esc(result)}</em>` : ''}</span>${order ? `<span class="lr-o">${esc(order.split('\n')[0])}</span>` : ''}</button>`;
}
const hintOf = (el) => (el ? { name: el.dataset.cname || '', date: el.dataset.cdate || '', area: el.dataset.carea || '', nick: el.dataset.cnick || '', seq: el.dataset.cseq || '', joined: el.dataset.cjoined === 'true' } : {});   // (joined: its line wrote '2012헌마190등(병합)': cited with 등 even when its decision cannot be read)
// a section of answers that keeps its place (.slot): its one-line head — title, count, state — is there from the start
function lawSec(kind, title) { return `<section class="law-sec slot is-wait" data-sec="${kind}"><h2 class="sec-h slot-h">${title} <span class="sec-n"></span><span class="slot-st">검색 중</span></h2><div class="list law-list"></div></section>`; }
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
  try {
    const r = await ask(page);
    if (!live()) return 0;
    const late = slot && page === 1 && box._slots && box._slots.shown && slotBelow(sec) && box.querySelector('section.law-sec') !== sec;   // (answered after the screen was drawn; the first section — what was asked about — is never folded)
    if (page === 1) list.innerHTML = '';
    const more = list.querySelector('.more'); if (more) more.remove();
    if (!r.total && page === 1 && kind === 'court' && r.common) {
      if (slot) { slotState(sec, 0, '너무 흔한 낱말이라 이 말만으로는 검색하지 않았습니다', '다른 말을 함께 넣어 보세요'); return 0; }
      list.innerHTML = '<p class="none">너무 흔한 낱말이라 법원 판결은 이 말만으로 검색하지 않았습니다 · 다른 말을 함께 넣어 보세요</p>'; return 0;
    }
    if (!r.total && page === 1) { if (slot) slotState(sec, 0); else if (keep) list.innerHTML = '<p class="none">없습니다</p>'; else sec.hidden = true; return 0; }
    // (법원 판결: those holding every word first; then, when they are few, the similar ones — those holding the most of the
    // words — under one line saying so, once, also after 더 보기. The count says how many hold every word)
    const rows = r.rows.map(lawRow[kind]), near = kind === 'court' ? r.rows.findIndex((x) => x.near) : -1;
    if (near >= 0 && !list.querySelector('.pq-near')) rows.splice(near, 0, `<p class="none pq-near">${r.exact ? '여기부터 비슷한 판결' : '모든 낱말이 든 판결은 없어 비슷한 판결을 보입니다'}</p>`);
    // (found word by word: said once, quietly, above the rows — and a word too common to sift by, said too)
    if (page === 1 && r.via === 'split' && r.total) {
      const ws = (r.words || []).join(' · '), lw = (r.loose || []).join(' · ');   // (several words too common: named one by one, not read as one phrase)
      rows.unshift(`<p class="none cs-split">낱말을 나눠 검색했습니다 · ${esc(ws)}${finalC(ws) ? '이' : '가'} 모두 든 결정${lw ? ` · ‘${esc(lw)}’${finalC(lw) ? '은' : '는'} 너무 많은 결정에 나와 그 말로는 거르지 않았습니다` : ''}</p>`);
    }
    if (page === 1 && r.timeline) rows.unshift(r.timeline);   // (the flow by year, drawn with the first rows: no shift)
    list.insertAdjacentHTML('beforeend', rows.join(''));
    const nearN = kind === 'court' && r.exact != null ? r.total - r.exact : 0;
    n.textContent = nearN > 0 ? `${r.exact ? `${r.exact.toLocaleString()}건 · ` : ''}비슷한 판결 ${nearN.toLocaleString()}건` : `${r.total.toLocaleString()}건`;
    if (slot && page === 1) { slotState(sec, r.total); if (late) slotFold(sec, `${(r.exact || r.total).toLocaleString()}건`, () => { if (kind === 'court') courtSnips(list, lawQ(), live); }); }
    // (the index of every two-letter piece leaves out only one-letter words and words with digits; an index built before it
    // left out the commonest words too, and says so)
    if (kind === 'court') { if (!sec.classList.contains('is-folded')) courtSnips(list, lawQ(), live); if (page === 1 && r.left && r.left.length) list.insertAdjacentHTML('afterbegin', `<p class="none pq-left">‘${esc(r.left.join(' '))}’은(는) ${r.left.every((w) => w.length < 2 || /\d/.test(w)) ? '한 글자이거나 숫자가 든 말이라 따로 검색하지 않았습니다' : '너무 흔해 빼고 검색했습니다'}</p>`); }
    if (kind === 'holding') holdingCites(list, live);
    const shown = list.querySelectorAll('.lrow').length;
    if (shown < r.total && r.rows.length) {
      list.insertAdjacentHTML('beforeend', `<button type="button" class="more">더 보기 · ${shown} / ${r.total}</button>`);
      list.lastElementChild.onclick = (e) => { e.currentTarget.textContent = '불러오는 중…'; fillSec(box, kind, ask, live, keep, page + 1); };
    }
    return r.total;
  } catch (e) {
    if (!live()) return 0;
    const more = list.querySelector('.more');
    const mo = MO_KINDS.includes(kind);
    const why = secTrouble(kind, e);
    if (page === 1) sec.dataset.off = '';
    if (page > 1 && more) more.textContent = '불러오지 못했습니다 · 다시 누르기';   // the rows already shown stay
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
    ${old?.old ? `${contextHtml}<p class="lc-ahead lc-old">${esc(cases.oldBand(old.old, old.by, false, coming || law.ahead ? 'upcoming' : 'current'))}<button type="button" class="law-eg lc-oldh" hidden>인용문 기준 연혁 보기</button></p>` : renamedNote(laws.oldLaw(a.law), true) + (context ? `<p class="law-note">${esc(context)} · ${coming || law.ahead ? '아래는 시행 예정 조문' : '아래는 현행 조회용 조문(저장본일 수 있음)'} <button type="button" class="law-eg lc-oldh" hidden>연혁 보기</button></p>` : '')}
    ${a.via === 'abbr' && typeof laws.foundAs === 'function' ? `<p class="law-note faint lc-via">‘${esc(a.law)}’ · ${esc(laws.foundAs(law.full))}</p>` : ''}
    ${law.ahead ? aheadNote(law) : coming ? `<p class="lc-ahead">${esc(typeof laws.comingDay === 'function' ? laws.comingDay(law, x) : laws.dateText(law.next.rev))}부터 시행되는 개정으로 새로 생기는 조문입니다.</p>` : ''}
    ${band}<div class="lc-t">${ps.map((t, k) => `<p class="${pick === k + 1 ? 'on' : ''}">${cases.linkCases(t)}</p>`).join('')}</div>
    ${coming || law.ahead ? '' : pendingNote(law, x)}
    <div class="lc-hist-at"></div>
    <div class="lc-acts">${prev ? go(prev, '‹ ' + laws.artLabel(prev)) : ''}<span class="sp"></span>${typeof x.art === 'number' && !coming ? '<button type="button" class="btn ghost small lc-watch" aria-pressed="false"></button>' : ''}<button type="button" class="btn ghost small lc-copy">복사</button><button type="button" class="btn ghost ev-add">근거 담기</button><a class="btn ghost small" href="${laws.lawGoKr.article(law.full, x.art, x.sub)}" target="_blank" rel="noopener">국가법령정보센터</a><span class="sp"></span>${next ? go(next, laws.artLabel(next) + ' ›') : ''}</div>
  </div>`;
  linkByl($('.lc-t', box), law.full);   // ('별표 23과 같다': the card's own law's 별표)
  const wb = $('.lc-watch', box);
  if (wb) { const wa = { law: a.law, art: x.art, sub: x.sub || 0, para: a.para || 0 }; watchBtn(wb, !!watchOf(wa)); wb.onclick = () => watchToggle(wa, wb); }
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
  const s = await laws.successor(a.law, a.art, day, {}).catch(() => null) || { whole: true, note: '', now: '', candidates: [] };
  if (!live()) return null;
  const now = s.now || (o && o.now) || (o ? '' : a.law), name = o ? o.name : a.law;
  const label = `구 ${name} ${laws.artLabel(a)}${a.para ? ` 제${a.para}항` : ''}`;
  const what = o && o.gone ? `${day} 폐지된 법률의 조문` : `${day ? day + ' ' : ''}전부개정 전 조문`;
  const oldT = s.old && s.old.text ? s.old : null;
  const ps = oldT ? laws.paras({ text: typeof laws.histText === 'function' ? laws.histText(oldT.text) : oldT.text }) : [];
  const pick = a.para && ps[a.para - 1] ? a.para : 0;
  const why = { map: '확인된 대응 조문', title: '제목이 같음', text: '내용이 비슷함', words: '낱말이 겹침', same: '같은 번호' };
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
export { loadRecent, caseCard, lawView, lawQ, citedCase, caseLike, oneCase, caseAsks, theArticle, lawNameRow, defRow, officialLaws, secTrouble, lawSec, slotState, slotFold, keepAnchor, courtSnips, holdingCites, recentRow, remember, unhash, syncFind, frameHtml, setAsked, staleAsked, lhRow, shortLaw, forgetRecent, renderLaw, tlGo, lawRow, ruleRows, hintOf, lawErr, goneText, chTitle, aheadNote, diffParas, articleCard, dotDayOf };
