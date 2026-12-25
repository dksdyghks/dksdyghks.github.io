// 책장 (app.js's part): the clicks on what a search found — a paper, a decision, a judgment, a law. The shelf's list has them
// (app-list.js), and 0128.kr/search (search/closed.js)
import { cases } from './app.js';
import { ppRows, openJournal } from './app-papers-find.js';
import { kciRows } from './app-kci.js';
import { openCheckedPdf, kciSheet, paperGo, paperSheet, researcherSheet } from './app-paper-sheet.js';
import { tlGo, ruleRows, hintOf } from './app-law-screens.js';
import { onRecent } from './app-recent.js';
import { billRows, billSheet, openHere, courtSheet, courtPost, ruleSheet, lawGo, oldOf, holdingSheet, caseSheet } from './app-bills.js';
import { copyText } from './app-tables.js';
// → true: the click was one of these
export function answerClick(e) {
  const t = e.target;
  const findTitle=t.closest('[data-find-title]');
  if (findTitle) {copyText(findTitle.dataset.findTitle,'학회 검색창에 붙여 넣으세요');return true;}
  if (openHere(e)) return true;
  const co = t.closest('[data-case-open]'); if (co) { caseSheet(co.dataset.caseOpen, [], hintOf(co)); return true; }
  const cc = t.closest('[data-court-open]'); if (cc) { courtSheet(cc.dataset.courtOpen); return true; }
  const po = t.closest('[data-court-post]'); if (po) { courtPost(po.dataset.courtPost); return true; }
  const ru = t.closest('[data-rule]'); if (ru) { const r = ruleRows.get(ru.dataset.rule); if (r) ruleSheet(ru.dataset.rule.split(':')[0], r); return true; }
  const il = t.closest('.case-ln');   // a citation inside an article's text: the decision, the judgment, or that article
  if (il) { if (il.dataset.case) caseSheet(il.dataset.case); else if (il.dataset.court) courtSheet(il.dataset.court); else if (il.dataset.art) lawGo(il.dataset.art, 'law', oldOf(il)); return true; }
  const ty = t.closest('[data-tly]'); if (ty) { tlGo(ty); return true; }
  const cno = t.closest('[data-copy-no]'); if (cno) { copyText(cno.dataset.copyNo, cases.COPY_NO); return true; }   // (and the link opens)
  const aq = t.closest('[data-aq]'); if (aq) { lawGo(aq.dataset.aq, 'all'); return true; }
  const pq = t.closest('[data-pq]'); if (pq) { paperGo(pq.dataset.pq); return true; }
  const pw = t.closest('[data-who]'); if (pw) { researcherSheet(pw.dataset.who, pw.dataset.aid); return true; }
  const pp = t.closest('[data-paper]'); if (pp) { const row = ppRows.get(pp.dataset.paper); if (row) paperSheet(row); return true; }
  if (onRecent(t)) return true;
  const lq = t.closest('[data-lq], [data-cq]'); if (lq) { if (lq.dataset.cq !== undefined) lawGo(lq.dataset.cq, 'cases'); else lawGo(lq.dataset.lq); return true; }   // a law (법령) or its cases (판례)
  const ho = t.closest('[data-holding]'); if (ho) { holdingSheet(ho.dataset.holding, ho.dataset.title, ho.dataset.q); return true; }
  const bl = t.closest('[data-bill]'); if (bl) { const b = billRows.get(bl.dataset.bill); if (b) billSheet(b.x, b.law); return true; }
  const jn = t.closest('.pp-jn'); if (jn) { openJournal(jn.dataset.jn, jn.dataset.jp, jn.dataset.jy, jn.dataset.ji); return true; }
  const kc = t.closest('[data-kci]'); if (kc) { const x = kciRows.get(kc.dataset.kci); if (x) { openCheckedPdf(x,kc); kciSheet(x); } return true; }
  return false;
}
