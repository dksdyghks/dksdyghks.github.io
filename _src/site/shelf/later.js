// 책장 — a court's judgment as later ones speak of it, in its sheet: what changed it, its page in the reporter, its course
// through the courts, and the judgments that cite it. What is there to say comes whole from precq.laterOf; here it is only drawn, and what is not
// known is not said.
import { laterOf } from './precq.js';
import { courtCase, courtHeld, courtName, courtRef, courtDate, courtCite, courtNear, courtQuery, DECISION } from './laws.js';
import { partOf, stay } from './cases.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const kindOf = (no) => (DECISION.test(no) ? '결정' : '판결');
const link = (x) => `data-court="${esc(courtRef({ court: x.court || '대법원', date: courtDate(x.date), no: x.no }))}"`;
const FIRST = 10, MORE = 50;

export const repHtml = (x) => (x.rep ? ` · ${esc(x.rep)}` : '');
export const nowHtml = (x) => x.now.map((n) => ` <button type="button" class="cs-now"${n.partly ? ' title="새 판결의 견해에 배치되는 범위에서"' : ''} ${link(n)}>${esc(n.say)}</button>`).join('');
export const byRows = (list) => list.map((b) => `<button type="button" class="cs-rel" ${link(b)}><b>${esc(courtCite({ courtName: b.court, date: b.date, no: b.no, enbanc: b.enbanc, kind: kindOf(b.no) }))}</b>${b.now ? `<span class="pq-now">${esc(b.now)}</span>` : ''}</button>`).join('');
export const byHtml = (x, kind) => (x.by.length ? `<details class="cs-fold cs-by"><summary>이 ${kind === '결정' ? '결정' : '판결'}을 인용한 판결</summary><div class="cs-rels">${byRows(x.by.slice(0, FIRST))}</div>${x.by.length > FIRST ? '<button type="button" class="btn ghost small cs-by-more">더 보기</button>' : ''}</details>` : '');

// → what was drawn from (its by: the judgments that cite it)
export async function show(body, d) {
  const x = await laterOf(d.filed?.court || courtName(d.courtName), d.filed?.no || d.no);   // (of joined ones, known by the first number)
  const meta = body.querySelector('.cs-meta');
  if (!body.isConnected || !meta) return;
  course(meta, d, x);
  const cites = body.querySelector('[data-part="cites"]'), next = cites ? cites.nextElementSibling : body.querySelector('.cs-fold') || body.querySelector('.cs-out');
  const html = byHtml(x, d.kind);
  stay(body, () => {
    meta.insertAdjacentHTML('beforeend', repHtml(x) + nowHtml(x));
    if (next) next.insertAdjacentHTML('beforebegin', html); else body.insertAdjacentHTML('beforeend', html);
  });
  wireMore(body, x);
  return x;
}
function wireMore(body, x) {
  const more = body.querySelector('.cs-by-more');
  if (more) more.onclick = () => {
    const list = more.previousElementSibling, at = list.children.length;
    list.insertAdjacentHTML('beforeend', byRows(x.by.slice(at, at + MORE)));
    more.hidden = list.children.length >= x.by.length;
    list.children[at].focus({ preventScroll: true });
  };
}
// for a judgment that did not open, before the ways to look elsewhere: those it may be, to be pressed (the line that says there
// is none goes when there are some under the very number), and the judgments that cite it
export async function offer(before, ref) {
  const q = courtQuery(ref) || {}, none = { by: [] };
  const [near, x] = await Promise.all([courtNear(ref).catch(() => []), q.court ? laterOf(q.court, q.no).catch(() => none) : none]);
  if (!before.isConnected) return;
  const cited = x.day && (!q.date || courtDate(x.day) === q.date);
  const may = cited && x.first ? [{ say: '함께 선고된 사건의 판결이 있습니다.', own: true, list: [{ no: x.first, court: q.court, date: x.day }] }] : near;
  if (may.some((g) => g.own)) before.previousElementSibling.remove();
  before.insertAdjacentHTML('beforebegin', may.map((g) => `<p class="cs-wait">${g.say}</p><div class="cs-rels">${byRows(g.list)}</div>`).join('') + (cited ? byHtml(x) : ''));
  wireMore(before.parentElement, x);
}

/* ---------------- 1심 › 2심 › 3심 ----------------
   Only by what the judgments say at their own heads: the one below (원심판결), the first (제1심판결), the one that sent it back
   (환송판결), the one above (제2심판결), or all of them (연관판결). A line that names two, or cannot be read whole, says nothing. */
const LINE = /^(?:제\s*1\s*심[^,\d]*,\s*제\s*2\s*심\s*)?(제\s*1\s*심\s*)?([가-힣·ㆍ]+(?:법원|고법|지법|행법|가법|고등|지방|가정)(?:\s?[가-힣]+(?:지원|법원|부))*)[\s(]*(?:(\d{4}\s*\.\s*\d{1,2}\s*\.\s*\d{1,2})[\s.]*(?:자|선고|고지)?[\s,:]*)?(?:\([가-힣]+\)\s*)?(\d{2,4}\s?[가-힣]{1,4}\s?\d+(?:-\d+)?)(?!\d)/;
const ANOTHER = /(?:법원|고법|지법|지원|당원)[^가-힣\d]{0,6}\d/;
const tight = (s) => String(s || '').replace(/\s+/g, '');
function oneOf(text) {
  const t = String(text || '').trim(), m = LINE.exec(t), date = m && courtDate(tight(m[3]));
  if (!m || (m[3] && !date) || ANOTHER.test(t.slice(m[0].length))) return null;
  return { court: m[2].split(/\s+/).map((w) => courtName(w.replace(/(고등|지방|가정)$/, '$1법원'))).join(' '), date, no: tight(m[4]), first: !!m[1] };
}
const top = (d) => courtName(d.courtName) === '대법원';
function headOf(d) {
  const head = String(d.reason || '').split(/【\s*(?:주\s*문|이\s*유)/)[0], one = (...names) => names.map((n) => oneOf(partOf(head, n))).find(Boolean) || null;
  const under = one('원심판결', '원심결정', '원판결', '원결정', '원심'), first = one('제1심판결', '제1심결정', '제1심') || (top(d) ? null : under);
  return { under: top(d) ? under : null, first: first && { ...first, first: true }, back: one('환송판결', '환송결정'), over: one('제2심판결', '항소심판결'), all: allOf(partOf(head, '연관판결'), top(d)) };
}
// '서울행정법원,2016구단29401,1심-대법원,2018두1,3심', in a judgment of the 2심: null when its own place among them is not plain
function allOf(text, isTop) {
  const list = tight(text).split('-').map((x) => /^([가-힣]+),(\d+[가-힣]+\d+),([123])심$/.exec(x)), at = list.map((m) => m && Number(m[3]));
  const own = isTop ? 3 : at.includes(1) ? 2 : 1;
  if (at.includes(null) || new Set([...at, own]).size !== at.length + 1) return null;
  const of = (yes) => list.filter((m) => yes(Number(m[3]))).sort((a, b) => a[3] - b[3]).map((m) => ({ court: m[1], date: '', no: m[2] }));
  return { before: of((n) => n < own), after: of((n) => n > own) };
}
// what a 대법원 judgment's 주문 made of the one below (as _tools/prec_later.py outcome), '' when it is not one of these
export function endOf(d) {
  const s = top(d) ? tight(partOf(d.reason, '주문')) : '', dropped = [...s.matchAll(/(재항고|상고)(?:들)?(?:[를을]|중[^.]{0,80}?부분을|[와과][^.]{0,40}?[를을])(?:모두|각|각각)*(기각|각하)/g)];
  if (s.includes('파기')) {
    const some = s.split('파기').slice(0, -1).map((x) => x.split('다.').pop()).some((x) => /원심?(?:판결|결정)(?:의|중)|부분을?(?:모두|각)*$/.test(x));
    return `${dropped.length || some ? '일부 ' : ''}파기${(/(환송|이송)(?:한다|하고|하며|하기로)/.exec(s) || [])[1] || ''}`;
  }
  return dropped.length ? dropped[0][1] + (new Set(dropped.map((m) => m[2])).size > 1 ? '기각(일부 각하)' : dropped[0][2]) : '';
}
// the judgments before it, the first one first; read: the text of one of them, null when the app has none
async function before(d, read) {
  const { first, back, under, all } = headOf(d);
  if (all) return all.before;
  const through = async (x) => { const t = x && await read(x); return x ? [...(t ? await before(t, read) : []), { ...x, end: t ? endOf(t) : '' }] : []; };
  if (top(d) && !under) return back ? [...await through(back), { court: '', date: '', no: '…' }] : [];   // (sent back once: the one that came between is not named)
  const list = [first, ...await through(back), ...await through(under)].filter(Boolean);
  return list.filter((x, i) => list.findIndex((y) => y.no === x.no && y.court === x.court) === i).sort((a, b) => !!b.first - !!a.first);
}
async function after(d, x, read) {
  const { over, all } = headOf(d);
  const list = all ? all.after : over ? [over, ...(await laterOf(over.court, over.no)).up.slice(0, 1)] : x.up.slice(0, 1);
  return Promise.all(list.map(async (u) => ({ court: '대법원', ...u, end: u.end || (all && u.court === '대법원' && await read(u).then((t) => t && endOf(t))) || '' })));
}
const day = (s) => { const m = /^(\d+)-(\d+)-(\d+)$/.exec(courtDate(s)); return m ? `${m[1]}.\u00a0${Number(m[2])}.\u00a0${Number(m[3])}. ` : ''; };
export const courseHtml = (list) => list.map((x, i) => {
  const no = x.held ? `<span class="case-ln" role="button" tabindex="0">${esc(x.no)}</span>` : `<span class="cs-no">${esc(x.no)}</span>`, t = `${esc(x.court)} ${day(x.date)}${no}${x.end ? ` ${esc(x.end)}` : ''}`.trimStart();
  return `<span class="cs-at"${x.held ? ' ' + link(x) : ''}>${x.self ? `<b>${t}</b>` : t}${i < list.length - 1 ? '\u00a0›' : ''}</span>`;
}).join(' ');
// under the line of its court and day: at once by its own words, then with what the others say (x: laterOf it)
export async function course(meta, d, x) {
  const line = document.createElement('div'), self = { court: d.courtName, date: d.date, no: d.no, end: endOf(d), self: true }, seen = new Set([d.no]);
  line.className = 'cs-meta cs-course';
  const read = async (y) => { if (seen.has(y.no)) return null; seen.add(y.no); const h = await courtHeld(y); return h && courtCase(courtRef(h)).catch(() => null); };
  const draw = (list) => {
    const days = list.map((y) => courtDate(y.date)).filter(Boolean);
    if (list.length < 2 || days.some((t, i) => i && t < days[i - 1])) return;   // (a day misprinted in one of them)
    stay(meta.closest('.note-t, .cs-body'), () => { line.innerHTML = courseHtml(list); if (!line.parentNode) meta.after(line); });
  };
  draw([...await before(d, async () => null), self]);
  const up = after(d, x || await laterOf(courtName(d.courtName), d.no), read), list = [...await before(d, read), self, ...await up];
  draw(await Promise.all(list.map(async (y) => { const h = y.self || !y.court ? null : await courtHeld(y); return h ? { ...y, date: h.date || y.date, held: true } : y; })));
}
