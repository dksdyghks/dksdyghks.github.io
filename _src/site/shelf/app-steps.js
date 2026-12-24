// 책장 (app.js's part): 이전 페이지 · 다음 페이지 · 새로고침 of 검색 — an app opened from the desktop has no buttons of a browser
import { $, S, I, cases, laws, ccnews, precq, hjq, kciq, pfind, isSrc, noNet, unreached } from './app.js';
import * as fresh from './fresh.js';
import { renderLaw } from './app-law-screens.js';
import { renderPapers } from './app-papers-find.js';
import { kciAnew } from './app-kci.js';
import { linksAnew } from './app-paper-sheet.js';
import { toast } from './app-ui.js';
const NEXT_ICO = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
const ANEW_ICO = '<svg viewBox="0 0 24 24"><path d="M19 12.2a7 7 0 1 1-2.1-5.2L19.4 9.4"/><path d="M19.6 4.6v4.9h-4.9"/></svg>';
const stepsHtml = () => `<div class="pagers" role="group" aria-label="페이지 이동">${[['back', '이전 페이지', I.back], ['next', '다음 페이지', NEXT_ICO], ['anew', '새로고침', ANEW_ICO]].map(([k, name, ico]) => `<button type="button" class="ib" data-step="${k}" aria-label="${name}" title="${name}">${ico}</button>`).join('')}</div>`;
/* The places of the history by their depth, as far as this page has seen them: the browser does not say what 다음 would open.
   shut: a sheet that cannot be opened again (a menu's question) — the history passes over it. */
const trail = [];
const at = () => { const st = history.state; return st && st.nav ? st.depth || 0 : -1; };
function paintSteps() {
  const st = history.state, d = at();
  if (d >= 0) {
    if (!trail[d] || trail[d].key !== st.key) trail.length = d;   // (a new place: what was ahead of the last one is gone)
    trail[d] = { key: st.key, open: isSrc(st.nav.kind), shut: !!(st.sheet && !st.rec) };
  }
  // (전체 · 논문 · 판례 · 법령 are one menu: 이전 goes back across the switch between them, and not out of it)
  const back = d > 0 && !!st.from && isSrc(st.nav.kind) && isSrc(st.from), next = trail[d + 1];
  for (const [k, can] of [['back', back], ['next', !!next && next.open && !next.shut]]) for (const b of document.querySelectorAll(`.pagers [data-step="${k}"]`)) b.disabled = !can;
}
// a paper opened from the screen shown: the next place (over: in the place of a sheet)
function stepOver(over) { const d = at(); if (d >= 0) { trail.length = over ? d : d + 1; trail.push({ key: '', open: true }); } }
addEventListener('popstate', () => setTimeout(paintSteps, 0));
/* 새로고침: the question on screen asked again of every source — not shown again from what was kept of it — and, of what is
   gathered every night, today's. The answer on screen stays until the new one has come. */
const LEAST = 600, MOST = 12000;   // (the arrow turns at least once, and never for good)
const onWay = (c) => c._staged || c.querySelector('.is-stale, .is-wait, [aria-busy="true"]') || c.getAttribute('aria-busy') === 'true';
async function askAnew(b) {
  if (noNet()) { toast(unreached('새로 검색할 수 있습니다')); return; }
  if (b.classList.contains('is-on')) return;
  b.classList.add('is-on');
  const c = $('.content'), t0 = Date.now();
  for (const m of [pfind, cases, laws, ccnews, precq, hjq, fresh]) m.anew();
  kciAnew(); linksAnew();
  await kciq.anew();
  if (S.view.kind === 'papers') renderPapers(c); else if (isSrc(S.view.kind)) renderLaw(c, true);
  const seen = () => { const t = Date.now() - t0; if (t < LEAST || (t < MOST && onWay(c))) setTimeout(seen, 120); else b.classList.remove('is-on'); };
  seen();
}
const onStep = (e) => { const b = e.target.closest('[data-step]'); if (b) ({ back: () => history.back(), next: () => history.forward(), anew: askAnew })[b.dataset.step](b); };
export { stepsHtml, paintSteps, stepOver, onStep };
