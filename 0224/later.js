// 책장 — a court's judgment as later ones speak of it, in its sheet: what changed it, its page in the reporter, its appeal, and
// the judgments that cite it. What is there to say comes whole from precq.laterOf; here it is only drawn, and what is not
// known is not said.
import { laterOf } from './precq.js';
import { courtName, courtRef, courtDate, courtCite, DECISION } from './laws.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const kindOf = (no) => (DECISION.test(no) ? '결정' : '판결');
const link = (x) => `data-court="${esc(courtRef({ court: x.court || '대법원', date: courtDate(x.date), no: x.no }))}"`;
const FIRST = 10, MORE = 50;

export const repHtml = (x) => (x.rep ? ` · ${esc(x.rep)}` : '');
export const nowHtml = (x) => x.now.map((n) => ` <button type="button" class="cs-now"${n.partly ? ' title="새 판결의 견해에 배치되는 범위에서"' : ''} ${link(n)}>${esc(n.say)}</button>`).join('');
export const upHtml = (x) => x.up.map((u) => `<div class="cs-meta cs-up">${DECISION.test(u.no) ? '재항고심' : '상고심'} <span class="case-ln" role="button" tabindex="0" ${link(u)}>${esc(u.no)}</span>${u.end ? ` · ${esc(u.end)}` : ''}</div>`).join('');
export const byRows = (list) => list.map((b) => `<button type="button" class="cs-rel" ${link(b)}><b>${esc(courtCite({ courtName: b.court, date: b.date, no: b.no, enbanc: b.enbanc, kind: kindOf(b.no) }))}</b>${b.now ? `<span class="pq-now">${esc(b.now)}</span>` : ''}</button>`).join('');
export const byHtml = (x, kind) => (x.by.length ? `<details class="cs-fold cs-by"><summary>이 ${kind === '결정' ? '결정' : '판결'}을 인용한 판결<span>${x.by.length.toLocaleString()}</span></summary><div class="cs-rels">${byRows(x.by.slice(0, FIRST))}</div>${x.by.length > FIRST ? '<button type="button" class="btn ghost small cs-by-more">더 보기</button>' : ''}</details>` : '');

// → what was drawn from, for the map of citations (labnext.js), or null once the sheet has gone
export async function show(body, d) {
  const x = await laterOf(courtName(d.courtName), d.no);
  const meta = body.querySelector('.cs-meta');
  if (!body.isConnected || !meta) return null;
  meta.insertAdjacentHTML('beforeend', repHtml(x) + nowHtml(x));
  meta.insertAdjacentHTML('afterend', upHtml(x));
  const cites = body.querySelector('[data-part="cites"]'), next = cites ? cites.nextElementSibling : body.querySelector('.cs-fold') || body.querySelector('.cs-out');
  const html = byHtml(x, d.kind);
  if (next) next.insertAdjacentHTML('beforebegin', html); else body.insertAdjacentHTML('beforeend', html);
  const more = body.querySelector('.cs-by-more');
  if (more) more.onclick = () => {
    const list = more.previousElementSibling, at = list.children.length;
    list.insertAdjacentHTML('beforeend', byRows(x.by.slice(at, at + MORE)));
    more.hidden = list.children.length >= x.by.length;
    list.children[at].focus({ preventScroll: true });
  };
  return x;
}
