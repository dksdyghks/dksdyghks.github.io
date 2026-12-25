// what one decision or judgment cites, as a list at its end and, over it, drawn by court and by day (인용 관계 지도): only what its own text says — its 참조판례 field and the numbers its
// reasons name with their day — read with the app's own readers (cases.scanCases · cases.citesIn · laws.scanCourtCases, handed in).
// The two are of one reading (citesOf); the map has with it the judgments that cite this one (later.js), as that list has them.
// A number said without a day may be a party's own case or the one being tried: it is not listed. No count is said.
import { courtCite, courtRef, enbancOf, DECISION } from './laws.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const isHj = (court) => /헌법재판소|헌재/.test(court || '');
const dayOf = (s) => { const m = /^(\d{4})[-.]\s*(\d{1,2})[-.]\s*(\d{1,2})\.?$/.exec(String(s || '').trim()); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
const dots = (d) => (d ? `${d.slice(0, 4)}. ${Number(d.slice(5, 7))}. ${Number(d.slice(8))}.` : '');
// ('1995.10.26. 선고한 92헌바45', '1993. 5. 13. 선고, 92헌가10': the day right before a number)
const saidOn = (t) => { const m = /(\d{4}\s*\.\s*\d{1,2}\s*\.\s*\d{1,2})\s*\.?\s*(?:자|선\s*고(?:한|된)?)?\s*,?\s*$/.exec(t); return m ? dayOf(m[1]) : ''; };
const idOf = (hj, no) => (hj ? 'hj:' : '') + no;

// what stands right after a number: a court's ruling written out to its end — the numbers joined with it, 전원합의체, 판결 or 결정 —
// or 헌재's 등. Not written out, it is not said to be a 판결
const JOINED = '(?:-\\d{1,2}(?!\\d))?(?:\\s*\\([^()\\n]{1,8}\\))?', RULING = new RegExp(`^(${JOINED}(?:\\s*[,·ㆍ]\\s*\\d[\\d가-힣]*${JOINED})*)\\s*(전원합의체)?\\s*(판결|결정)`);
const WITH = /^\s*(?:등(?![가-힣])|\(\s*병합\s*\))/;

// the reasons without the outline of the case (사건의 개요): from its heading to the next one of its rank or above, whatever that says —
// '1.' to '2.', '가.' to '나.', an annex to the next annex. The words within a sentence are no heading
const noOutline = (text) => {
  let out = 0;   // (the rank passed over now: 1 an annex, 2 a number, 3 a letter)
  return text.split('\n').filter((line) => {
    const [head, no] = /^\s*(?:【이\s*유】\s*)?(?:(\d{1,2}|[가-하])\s*\.(?!\s*\d)|\[\s*별지[^\]]*\])/.exec(line) || [], rank = !head ? 9 : !no ? 1 : /\d/.test(no) ? 2 : 3;
    if (rank <= out) out = 0;
    if (head && /^[^.]{0,30}사건의?\s*개요/.test(line.slice(head.length))) out = rank;
    return !out;
  }).join('\n');
};

// d: the decision shown ({ no, info (its heading), date, court: true for a court's judgment, courtName, cites (참조판례), reason, summary, points })
// → [{ no, court ('' when the text does not say), day, joined, ref (in 참조판례), said ({ rest, enbanc, kind }: as RULING) }], the newest first, those without a day last
export function citesOf(d, read) {
  if (!d || !d.no) return [];
  const hj = d.court !== true, day = dayOf(d.date);
  // (the numbers joined with this one are this decision, as its heading says)
  const own = new Set(hj ? read.scanCases(String(d.info || '').replace(/[‧⋅•]/g, '·')).map((c) => idOf(true, c.no)) : []); own.add(idOf(hj, String(d.no).replace(/\s+/g, '')));
  // (the numbers a citation joins under one day — 2011헌바379, 383, 2012헌가17 — are one decision: its first number's line)
  const first = new Map();
  const reason = String(d.reason || '').split(/\n\s*【\s*하급심/)[0];   // (the judgments below, printed after it, cite for themselves)
  for (const c of read.citesIn([d.cites, d.points, d.summary, reason].filter(Boolean).join('\n'))) for (const no of c.nos || []) if (!first.has(no)) first.set(no, c.no);
  const leads = new Set(first.values()), found = new Map();
  const add = (one, court, when, more, ref) => {
    const at = isHj(court), no = at && first.get(one) || one, id = idOf(at, no), had = found.get(id), joined = at && (leads.has(no) || more), said = !at && more || null;
    if (own.has(id)) return;
    if (!had) { found.set(id, { no, court, day: when, joined, said, ref }); return; }
    had.day ||= when; had.court ||= court; had.joined ||= joined;
    if (said) had.said = { ...had.said || said, enbanc: said.enbanc || !!had.said?.enbanc };
  };
  const scan = (text, ref) => {
    const dated = new Map(read.citesIn(text).map((c) => [c.no, dayOf(c.date) || (c.day ? `${c.day.slice(0, 4)}-${c.day.slice(4, 6)}-${c.day.slice(6, 8)}` : '')]));
    for (const c of read.scanCases(text)) { const when = dated.get(c.no) || saidOn(text.slice(Math.max(0, c.i - 30), c.i)); if (ref || when) add(c.no, '헌법재판소', when, WITH.test(text.slice(c.i + c.len, c.i + c.len + 12)), ref); }
    let end = 0;
    for (const c of read.scanCourtCases(text)) {
      if (c.i < end) continue;   // (joined with the one before: '2013다30301, 30325 판결' is one judgment)
      const m = RULING.exec(text.slice(c.i + c.len, c.i + c.len + 120)); if (m) end = c.i + c.len + m[1].length;
      if (ref || c.date || /선고\s*,?\s*$/.test(text.slice(Math.max(0, c.i - 8), c.i))) add(c.no, c.court || '', dayOf(c.date) || saidOn(text.slice(Math.max(0, c.i - 30), c.i)), m && { rest: m[1].replace(/\s+/g, ' '), enbanc: !!m[2], kind: m[3] }, ref);
    }
  };
  if (d.cites) scan(d.cites, true);
  // (the judgment under appeal, the one before it and those the outline of the case tells of are this case's own, not cited)
  scan([d.points, d.summary, noOutline(reason.replace(/【[^】]*(?:[원윈]\s*심|제\s*[12]\s*심|환\s*송)[^】]*】\s*[^【\n]*/g, ''))].filter(Boolean).join('\n'), false);
  // (nothing cites what was decided after it: such a number is out of a later note or an editor's remark)
  return [...found.values()].filter((n) => !(day && n.day > day)).sort((x, y) => y.day.localeCompare(x.day));
}
const say = (n) => (isHj(n.court) ? `헌재 ${n.day ? dots(n.day) + ' ' : ''}${n.no}${n.joined ? '등' : ''}`
  : n.day && n.court && n.said ? courtCite({ courtName: n.court, date: dots(n.day), no: n.no + n.said.rest, enbanc: n.said.enbanc || enbancOf({ courtName: n.court, no: n.no }), kind: n.said.kind })
    : courtRef({ court: n.court, date: dots(n.day), no: n.no }));
const link = (n) => (isHj(n.court) ? `data-case="${esc(n.no)}"${n.day ? ` data-cdate="${dots(n.day)}"` : ''}` : `data-court="${esc(courtRef({ court: n.court, date: dots(n.day), no: n.no }))}"`);
const row = (n) => `<button type="button" class="cs-rel" ${link(n)}><b>${esc(say(n))}</b></button>`;
export const citesHtml = (list, kind) => (list.length ? `<details class="cs-fold cs-out-to"><summary>이 ${kind}이 인용한 결정·판결</summary><div class="cs-rels">${list.map(row).join('')}</div></details>` : '');

/* ---------------- 인용 관계 지도 ---------------- */
const LANES = ['헌법재판소', '대법원', '각급 법원'], laneOf = (n) => (isHj(n.court) ? 0 : !n.court || /대법원/.test(n.court) ? 1 : 2);
const MAX = 14;   // (more than that is not read at once: 참조판례 first, then the newest; the lists have them all, and the map says so)
// cites: citesOf(d); later: the judgments that cite it ([{ no, court, date, enbanc }], in their list's order). What has no day has no place here
// → null when there is nothing to draw; else { self, nodes: [the citation, dir: 'out' (this one cites it) | 'in' (it cites this one)], more: some are not drawn }
export function mapOf(d, cites, later = []) {
  const self = d && { no: String(d.no || '').replace(/\s+/g, ''), court: d.court === true ? d.courtName || '대법원' : '헌법재판소', day: dayOf(d.date), joined: d.joined };
  if (!self?.day) return null;
  const inn = later.map((b) => ({ no: b.no, court: b.court, day: dayOf(b.date), dir: 'in', said: { rest: '', enbanc: b.enbanc, kind: DECISION.test(b.no) ? '결정' : '판결' } })).filter((n) => n.day >= self.day);
  const out = cites.filter((n) => n.day).map((n) => ({ ...n, dir: 'out' })).sort((a, b) => !!b.ref - !!a.ref);
  // (of those that cite it, hundreds at times: half the places, or those the others leave)
  const nodes = [...inn.slice(0, Math.max(MAX / 2, MAX - out.length)), ...out].slice(0, MAX);
  return nodes.length ? { self, nodes, more: cites.length + later.length > nodes.length } : null;
}
// a box each, at its day, in its court's band; where two would lie over each other the later one goes a row down
const W = 108, H = 44, GAP = 8, PAD = 14, HEAD = 24;
export function layout({ self, nodes }, width) {
  const all = [self, ...nodes], at = (n) => Date.parse(n.day), lo = Math.min(...all.map(at)), hi = Math.max(...all.map(at));
  const x0 = PAD + W / 2, xOf = (t) => x0 + (t - lo) / Math.max(hi - lo, 864e5 * 30) * (width - 2 * x0);
  const boxes = new Map(), lanes = [], years = [];
  let y = 0;
  LANES.forEach((name, k) => {
    const mine = all.filter((n) => laneOf(n) === k).sort((a, b) => at(a) - at(b)), rows = [];   // (rows: how far right each is taken)
    if (!mine.length) return;
    for (const n of mine) {
      const x = xOf(at(n)) - W / 2;
      let r = rows.findIndex((right) => x >= right + GAP);
      if (r < 0) r = rows.length;
      rows[r] = x + W;
      boxes.set(n, { x, y: y + HEAD + r * (H + GAP) });
    }
    const h = HEAD + rows.length * (H + GAP) + GAP;
    lanes.push({ name, y, h }); y += h;
  });
  const first = new Date(lo).getUTCFullYear(), last = new Date(hi).getUTCFullYear(), step = Math.ceil((last - first + 1) / 8);
  for (let yr = first; yr <= last; yr += step) if (Date.UTC(yr, 0) >= lo) years.push({ x: xOf(Date.UTC(yr, 0)), year: yr });
  return { width, height: y + 20, lanes, boxes, years };
}
const px = (n) => n.toFixed(1);
export function svg(g, L, kind) {
  // an arrow from the citing to the cited, from the edge of one box to the edge of the other, bowed a little so that those between the same rows
  // part — by the gap between the boxes, not their middles: bowed more than it is long, its head would point back
  const arrow = (n) => {
    const [a, b] = (n.dir === 'in' ? [n, g.self] : [g.self, n]).map((x) => { const p = L.boxes.get(x); return { x: p.x + W / 2, y: p.y + H / 2 }; });
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const k = Math.min(W / 2 / Math.abs(ux || 1e-9), H / 2 / Math.abs(uy || 1e-9)), bend = Math.min(26, Math.max(0, len - 2 * k) * .16) * (ux < 0 ? -1 : 1);
    return `<path class="cm-e cm-${n.dir}" d="M${px(a.x + ux * k)} ${px(a.y + uy * k)}Q${px((a.x + b.x) / 2 - uy * bend)} ${px((a.y + b.y) / 2 + ux * bend)} ${px(b.x - ux * k)} ${px(b.y - uy * k)}" marker-end="url(#cm-${n.dir})"/>`;
  };
  const box = (n) => {
    const { x, y } = L.boxes.get(n), text = (cls, dy, t) => `<text class="${cls}" x="${px(x + W / 2)}" y="${px(y + dy)}" text-anchor="middle">${esc(t)}</text>`;
    return `<g class="cm-n ${n.dir ? `cm-${n.dir}" ${link(n)} role="button" tabindex="0"` : 'cm-self"'}><title>${esc(say(n))}${n.dir === 'in' ? `, 이 ${kind}을 인용` : ''}</title><rect x="${px(x)}" y="${px(y)}" width="${W}" height="${H}" rx="8"/>${text('cm-no', 19, n.no + (n.joined ? '등' : ''))}${text('cm-day', 35, dots(n.day))}</g>`;
  };
  const head = (dir) => `<marker id="cm-${dir}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path class="cm-h cm-${dir}" d="M0 0L10 5L0 10z"/></marker>`;
  return `<svg class="cm-svg" style="width:${L.width}px;height:${L.height}px"><defs>${head('out')}${head('in')}</defs>${L.lanes.map((l, i) => (i % 2 ? `<rect class="cm-lane" y="${l.y}" width="${L.width}" height="${l.h}"/>` : '')).join('')}`
    + `${L.years.map((t) => `<path class="cm-yl" d="M${px(t.x)} 0V${L.height - 18}"/><text class="cm-yr" x="${px(t.x)}" y="${L.height - 4}" text-anchor="middle">${t.year}</text>`).join('')}${g.nodes.map(arrow).join('')}${[...g.nodes, g.self].map(box).join('')}</svg>`;
}
// room: the width of the text. On a phone the map is wider, up to 560, as far as its boxes would pile up else: it scrolls in itself, and
// the courts' names stand still
export function mapHtml(g, kind, room) {
  if (!g) return '';
  const L = layout(g, Math.min(960, Math.max(room, Math.min(560, 2 * PAD + (g.nodes.length + 1) * (W + GAP))))), both = new Set(g.nodes.map((n) => n.dir)).size > 1;
  return `<section class="cs-sec cm"><h4>인용 관계 지도</h4><div class="cm-scroll"><div class="cm-lns">${L.lanes.map((l) => `<span style="top:${l.y}px">${l.name}</span>`).join('')}</div>${svg(g, L, kind)}</div>`
    + `${both || g.more ? `<div class="cm-key">${both ? `<span class="out">이 ${kind}이 인용</span><span class="in">이 ${kind}을 인용</span>` : ''}${g.more ? '<small>나머지는 목록에 있습니다</small>' : ''}</div>` : ''}</section>`;
}
