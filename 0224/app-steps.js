// 책장 (app.js's part): 이전 페이지 · 다음 페이지 · 새로고침 at the left of every screen's head — an app opened from the desktop has no
// buttons of a browser — and 검색's head (app-head.js): whose the box is, the four kinds
import { $, S, I, SRC, cases, laws, ccnews, precq, hjq, kciq, pfind, isSrc, noNet, unreached, pull, syncNotebook, syncEvidenceNow } from './app.js';
import * as fresh from './fresh.js';
import { boxFor, headFor } from './app-head.js';
import { names, remember } from './app-recent.js';
import { setAttr } from './app-draw.js';
import { fetchAllMarks } from './app-marks.js';
import { uiPull } from './app-prefs.js';
import { atticLoad } from './app-shelf.js';
import { renderLaw, lawQ, askLaw } from './app-law-screens.js';
import { renderPapers, askPapers, paperRef, worded } from './app-papers-find.js';
import { srcGo } from './app-bills.js';
import { kciAnew } from './app-kci.js';
import { linksAnew } from './app-paper-sheet.js';
import { asAsked, closeSheet, isPassed, leaveScreen, toast } from './app-ui.js';
import { beside } from './app-beside.js';
const NEXT_ICO = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
const ANEW_ICO = '<svg viewBox="0 0 24 24"><path d="M19 12.2a7 7 0 1 1-2.1-5.2L19.4 9.4"/><path d="M19.6 4.6v4.9h-4.9"/></svg>';
const STEPS = { back: ['이전 페이지', () => I.back], next: ['다음 페이지', () => NEXT_ICO], anew: ['새로고침', () => ANEW_ICO] };
const stepsHtml = () => Object.entries(STEPS).map(([k, [name, ico]]) => `<button type="button" class="ib" data-step="${k}" aria-label="${name}" title="${name}"${k === 'anew' ? '' : ' disabled'}>${ico()}</button>`).join('');
// how long the typing rests before it is asked: the courts' servers are given more time than the index of papers
const KIND = { all: ['논문 · 판례 · 법령', '검색', 1000], papers: ['제목 · 저자 · DOI · KCI', '논문 검색', 380], cases: ['사건번호 · 낱말 · 조문', '판례 검색', 720], law: ['법령 이름 · 조문', '법령 검색', 460] };
const words = () => (S.view.kind === 'papers' ? S.pq || '' : lawQ());
// (over the list a decision is read in its place: the same question, or the menu that is on, comes back to it)
const toList = () => { const on = !!beside()?._page; if (on) closeSheet(); return on; };
const ask = (v, how) => (how === 'push' && v.trim() === words().trim() && toList() ? undefined : (S.view.kind === 'papers' ? askPapers : askLaw)(v, how));
const kindsHtml = () => `<div class="src-sw" role="group" aria-label="자료 종류">${SRC.map(([k, t]) => `<button type="button" data-src="${k}">${t}</button>`).join('')}</div>`;
function srcHead() {
  const kind = S.view.kind, [hint, label, rest] = KIND[kind];
  boxFor({ id: kind, hint, label, words: words(), names, undo: words, begun: kind === 'all' || kind === 'papers' ? kciq.warm : undefined,
    wait: (v, pasted) => (!v || (pasted && paperRef(v)) ? 0 : rest), typing: (v) => ask(v, 'typing'),
    ask: (v) => { ask(v, 'push'); if (worded(v)) remember(words()); },
    clear: () => { asAsked(); if (kind === 'papers') { S.pk = 'ARTICLE'; S.ks = 'rel'; } ask('', 'push'); } });   // (started over: the first screen)
  headFor({ kinds: kindsHtml(), press: onPress });
  for (const b of document.querySelectorAll('.src-sw [data-src]')) { const on = b.dataset.src === kind; b.classList.toggle('on', on); setAttr(b, 'aria-current', on ? 'true' : null); }
}
// one of the four pressed: it takes the words of the box along, typed and not yet asked too
function onPress(e) {
  const kind = e.target.closest('[data-src]')?.dataset.src, box = $('.bar .find input');
  if (kind === S.view.kind) toList(); else if (kind) { box.blur(); srcGo(kind, box.value, true); }
}
/* The places of the app's own history by their depth, as far as this page has seen them: the browser does not say what 다음 would
   open. 0 is where the app was entered: 이전 never leaves it. Told after every change of the history */
const trail = [], keyOf = (st) => st.key || st.r;
// how many places on 다음 leads: past those that cannot be made again (0: nowhere)
const ahead = () => trail.slice((history.state?.depth || 0) + 1).findIndex((st) => st && !isPassed(st)) + 1;
function paintSteps() {
  const st = history.state, d = st?.depth || 0;
  if (!st) return;   // (an address just opened: its place is put a moment later)
  if (trail[d] ? keyOf(trail[d]) !== keyOf(st) : !trail[d + 1]) trail.length = d;   // (a new place: what was ahead of the last one is gone)
  trail[d] = st;
  for (const [k, can] of [['back', d > 0], ['next', ahead() > 0]]) for (const b of document.querySelectorAll(`[data-step="${k}"]`)) b.disabled = !can;
}
addEventListener('popstate', () => setTimeout(paintSteps, 0));
/* 새로고침, in 검색: the question on screen asked again of every source — not shown again from what was kept of it — and, of what is
   gathered every night, today's. The answer on screen stays until the new one has come. Elsewhere: what the other devices have put */
const LEAST = 600, MOST = 12000;   // (the arrow turns at least once, never for good, and no longer on another menu: there it is pressed anew)
const onWay = (c) => c._staged || c.querySelector('.is-stale, .is-wait, [aria-busy="true"]') || c.getAttribute('aria-busy') === 'true';
async function askAnew(b) {
  if (noNet()) { toast(unreached('새로고침할 수 있습니다')); return; }
  if (b.classList.contains('is-on')) return;
  b.classList.add('is-on');
  const c = $('.content'), t0 = Date.now(), { kind } = S.view;
  let asking = !isSrc(S.view.kind);
  if (asking) othersNow().finally(() => { asking = false; });
  else {
    for (const m of [pfind, cases, laws, ccnews, precq, hjq, fresh]) m.anew();
    kciAnew(); linksAnew();
    await kciq.anew();
    if (S.view.kind === 'papers') renderPapers(c); else if (isSrc(S.view.kind)) renderLaw(c, true);
  }
  const seen = () => { const t = Date.now() - t0; if (t < LEAST || (t < MOST && S.view.kind === kind && (asking || onWay(c)))) setTimeout(seen, 120); else b.classList.remove('is-on'); };
  seen();
}
// the shelf and its places, the marks, the memos and what is kept as 근거, now and not at their next round. What this device has
// not sent yet stays: each of them puts it back over what comes. (The memos say how they are themselves: app.js notebookLabel)
async function othersNow() {
  const [shelf, marks] = await Promise.all([pull(), fetchAllMarks(true), uiPull(), syncNotebook(), syncEvidenceNow(), S.view.kind === 'trash' && atticLoad(true)]);
  if (S.view.kind === 'memos') $('.mm')?._reload();
  if (shelf === null || marks === null) toast(unreached('새로고침할 수 있습니다'));
}
const onStep = (e) => { const b = e.target.closest('[data-step]'); if (b) ({ back: leaveScreen, next: () => history.go(ahead() || 1), anew: askAnew })[b.dataset.step](b); };
export { srcHead, toList, paintSteps, stepsHtml, onStep };
