// 인용 관계 지도: the decisions and judgments one decision cites, and the judgments that cite it, laid out by
// court and by day. Only what the decision's own text says: its 참조판례 field and the case numbers its reasons name, read
// with the app's own readers (cases.scanCases · cases.citesIn · laws.scanCourtCases, handed in). Nothing is counted, ranked
// or guessed: a decision whose text names no other shows no map at all, and a citation that gives no day is drawn apart,
// marked as placed by the year of its number only.
// Pure but for nothing: it returns data and an SVG string; tested in node (test-citemap.mjs).

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const LANES = [['cc', '헌법재판소'], ['sc', '대법원'], ['lower', '각급 법원']];
const laneOf = (court) => (/헌법재판소|헌재/.test(court || '') ? 'cc' : !court || /대법원/.test(court) ? 'sc' : 'lower');
const dayOf = (s) => { const m = /^(\d{4})[-.]\s*(\d{1,2})[-.]\s*(\d{1,2})\.?$/.exec(String(s || '').trim()); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
const noOf = (n) => n.no + (n.joined ? '등' : '');
const dots = (d) => (d ? `${d.slice(0, 4)}. ${Number(d.slice(5, 7))}. ${Number(d.slice(8))}.` : '');
// the year a case was filed, from its number: 2018헌바223 → 2018, 99헌마1 → 1999, 2021도4472 → 2021, 4294형상1 (단기) → 1961
export function filedYear(no) {
  const m = /^(\d{2,4})/.exec(String(no || ''));
  if (!m) return 0;
  const y = Number(m[1]);
  if (m[1].length === 4) return y >= 4200 ? y - 2333 : y;
  return y >= 48 ? 1900 + y : 2000 + y;
}
const idOf = (lane, no) => `${lane}:${String(no).replace(/\s+/g, '')}`;

// d: the decision shown ({ no, info (its heading), date, court: true for a court's judgment, courtName, cites (참조판례), reason, summary, points })
// read: { scanCases(text), citesIn(text), scanCourtCases(text) } — the app's readers
// incoming: [{ no, court ('헌법재판소' | '대법원' | …), date }] — the judgments whose text names this one (precq.laterOf)
// → null when there is nothing to draw; else { center, nodes, edges, lanes, dropped }
export function build(d, read, incoming = [], opt = {}) {
  if (!d || !d.no) return null;
  const max = opt.max || 14;
  const self = { no: String(d.no).replace(/\s+/g, ''), court: d.court === true ? (d.courtName || '대법원') : '헌법재판소', day: dayOf(d.date) };
  self.lane = laneOf(self.court); self.id = idOf(self.lane, self.no);
  // (the numbers joined with this one are this decision, as its heading says)
  const own = new Set(self.lane === 'cc' && read.scanCases ? read.scanCases(String(d.info || '').replace(/[‧⋅•]/g, '·')).map((c) => idOf('cc', c.no)) : []); own.add(self.id);
  // (the numbers a citation joins under one day — 2011헌바379, 383, 2012헌가17 — are one decision: its first number's box)
  const whole = [d.cites, d.points, d.summary, d.reason].filter(Boolean).join('\n'), first = new Map();
  for (const c of (read.citesIn ? read.citesIn(whole) : [])) for (const no of c.nos || []) if (!first.has(no)) first.set(no, c.no);
  const leads = new Set(first.values());
  const nodes = new Map();
  const add = (said, court, day, src, dir) => {
    const no = laneOf(court) === 'cc' && first.get(said) || said;
    const lane = laneOf(court), id = idOf(lane, no);
    if (own.has(id) || !no) return;
    const had = nodes.get(id);
    if (had) {   // (the same decision named twice: its day once known stays; 참조판례 outranks the running text)
      if (!had.day && day) had.day = day;
      if (src === 'ref') had.src = 'ref';
      if (had.dir !== dir) had.both = true;
      return;
    }
    nodes.set(id, { id, no, court: lane === 'cc' ? '헌법재판소' : court || '', lane, day: day || '', src, dir, ...(lane === 'cc' && leads.has(no) ? { joined: true } : {}) });
  };
  const scan = (text, src) => {
    if (!text) return;
    const dated = new Map();
    for (const c of (read.citesIn ? read.citesIn(text) : [])) dated.set(c.no, dayOf(c.date) || (c.day ? `${c.day.slice(0, 4)}-${c.day.slice(4, 6)}-${c.day.slice(6, 8)}` : ''));
    // (정○훈(2016헌바360): a party and the number of his own case)
    for (const c of (read.scanCases ? read.scanCases(text) : [])) if (dated.get(c.no) || !/\p{S}[가-힣]?\($/u.test(text.slice(Math.max(0, c.i - 4), c.i))) add(c.no, '헌법재판소', dated.get(c.no) || '', src, 'out');
    // a court's judgment is cited with its day; a number the running text gives without one is the case being tried (당해사건).
    // One that has its court's name in one place and not in another is one judgment
    const courts = (read.scanCourtCases ? read.scanCourtCases(text) : []).filter((c) => c.date || src === 'ref' || /선고\s*,?\s*$/.test(text.slice(Math.max(0, c.i - 8), c.i)));
    const named = new Map(courts.filter((c) => c.court).map((c) => [c.no, c.court]));
    for (const c of courts) add(c.no, c.court || named.get(c.no) || '', dayOf(c.date), src, 'out');
  };
  scan(d.cites, 'ref');
  // (the judgment under appeal and the one before it are this case's own, not cited)
  scan([d.points, d.summary, String(d.reason || '').replace(/【[^】]*(?:[원윈]\s*심|제\s*[12]\s*심|환\s*송)[^】]*】\s*[^【\n]*/g, '')].filter(Boolean).join('\n'), 'text');
  // (a judgment cannot cite one decided after it: a number read out of a later note or an editor's remark is not a citation)
  if (self.day) for (const [id, n] of nodes) if (n.dir === 'out' && n.day && n.day > self.day) nodes.delete(id);
  for (const c of incoming || []) { const day = dayOf(c.date); if (self.day && day && day < self.day) continue; add(String(c.no).replace(/\s+/g, ''), c.court || '', day, 'later', 'in'); }
  if (!nodes.size) return null;
  // too many to read at once: the 참조판례 first, then those with a day, newest first; the rest are counted, not drawn
  // (of those that cite it, one without a day stands by the year in its number)
  const when = (n) => n.day || String(filedYear(n.no) || '');
  const all = [...nodes.values()].sort((a, b) => (a.dir === 'in' ? 0 : 1) - (b.dir === 'in' ? 0 : 1) || (a.src === 'ref' ? 0 : 1) - (b.src === 'ref' ? 0 : 1) || (a.dir === 'out' && (a.day ? 0 : 1) - (b.day ? 0 : 1)) || when(b).localeCompare(when(a)) || a.no.localeCompare(b.no));
  // (those that cite it, of which there may be hundreds, take no more than half the places the ones it cites could fill)
  const out = all.filter((n) => n.dir === 'out'), inn = all.filter((n) => n.dir === 'in').slice(0, Math.max(max >> 1, max - out.length));
  const shown = [...inn, ...out].slice(0, max), dropped = all.length - shown.length;
  const edges = shown.map((n) => (n.dir === 'in' ? { from: n.id, to: self.id, dir: 'in' } : { from: self.id, to: n.id, dir: 'out' }));
  const lanes = LANES.filter(([k]) => k === self.lane || shown.some((n) => n.lane === k)).map(([key, name]) => ({ key, name }));
  return { center: self, nodes: shown, all, edges, lanes, dropped, total: all.length };
}

/* ---------------- placing ---------------- */
const NW = 108, NH = 38, GAP = 8, PAD = 14, LANE_HEAD = 22, ROW = NH + 10;
// → { width, height, lanes: [{ key, name, y, h }], boxes: Map(id → { x, y, w, h }), years: [{ x, y }] }
export function layout(g, width = 720) {
  const items = [{ ...g.center, center: true }, ...g.nodes];
  const t = (n) => (n.day ? Date.parse(n.day + 'T00:00:00Z') : Date.UTC(filedYear(n.no) || 2000, 6, 1));
  const ts = items.map(t), lo = Math.min(...ts), hi = Math.max(...ts);
  const span = Math.max(hi - lo, 864e5 * 30);
  const x0 = PAD + NW / 2, x1 = width - PAD - NW / 2;
  const xOf = (n) => x0 + ((t(n) - lo) / span) * (x1 - x0);
  const boxes = new Map(), lanes = [];
  let y = 6;
  for (const lane of g.lanes) {
    const mine = items.filter((n) => n.lane === lane.key).sort((a, b) => xOf(a) - xOf(b) || (a.center ? -1 : 1));
    const rows = [];   // the right edge of the last box in each row
    for (const n of mine) {
      const cx = xOf(n);
      let r = rows.findIndex((right) => cx - NW / 2 >= right + GAP);
      if (r < 0) { r = rows.length; rows.push(-Infinity); }
      rows[r] = cx + NW / 2;
      boxes.set(n.id, { x: cx - NW / 2, y: y + LANE_HEAD + r * ROW, w: NW, h: NH });
    }
    const h = LANE_HEAD + Math.max(1, rows.length) * ROW + 6;
    lanes.push({ ...lane, y, h });
    y += h;
  }
  const years = [];
  const y0 = new Date(lo).getUTCFullYear(), y1 = new Date(hi).getUTCFullYear(), step = Math.max(1, Math.ceil((y1 - y0 + 1) / 8));
  for (let yr = y0; yr <= y1 + 1; yr += step) { const tt = Date.UTC(yr, 0, 1); if (tt < lo || tt > hi) continue; years.push({ x: x0 + ((tt - lo) / span) * (x1 - x0), y: yr }); }
  return { width, height: y + 18, lanes, boxes, years };
}

/* ---------------- drawing ---------------- */
// an SVG: a box a decision (a link the sheet already answers: data-case for 헌재, data-court for a court's), an arrow from
// the citing to the cited. id: a prefix for the arrowheads' ids (two maps on one page)
export function svg(g, opt = {}) {
  const L = layout(g, opt.width || 720), id = opt.id || 'cm';
  const box = (n) => L.boxes.get(n.id);
  const mid = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  const edge = (e) => {
    const a = L.boxes.get(e.from), b = L.boxes.get(e.to);
    if (!a || !b) return '';
    const A = mid(a), B = mid(b);
    // from the edge of one box to the edge of the other, bowed a little so arrows between the same pair of rows part
    const dx = B.x - A.x, dy = B.y - A.y;
    const out = (bx, m, sx, sy) => { const kx = Math.abs(sx) > 0.01 ? (bx.w / 2) / Math.abs(sx) : Infinity, ky = Math.abs(sy) > 0.01 ? (bx.h / 2) / Math.abs(sy) : Infinity, k = Math.min(kx, ky); return { x: m.x + sx * k, y: m.y + sy * k }; };
    const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
    const p = out(a, A, ux, uy), q = out(b, B, -ux, -uy);
    const bend = Math.min(26, len * 0.16) * (dx >= 0 ? 1 : -1);
    const cx = (p.x + q.x) / 2 - uy * bend, cy = (p.y + q.y) / 2 + ux * bend;
    return `<path class="cm-e cm-${e.dir}" d="M${p.x.toFixed(1)} ${p.y.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}" marker-end="url(#${id}-${e.dir})"/>`;
  };
  const node = (n, center) => {
    const b = box(n); if (!b) return '';
    const when = n.day ? dots(n.day) : `${filedYear(n.no) || ''}년 접수`;
    const link = center ? '' : n.lane === 'cc' ? ` data-case="${esc(n.no)}"` : ` data-court="${esc([n.court, n.day ? dots(n.day) : '', n.no].filter(Boolean).join(' '))}"`;
    const what = `${n.lane === 'cc' ? '헌재' : n.court || '법원'} ${noOf(n)}${n.day ? ', ' + dots(n.day) : ', 선고일은 본문에 없음'}${center ? ' (이 결정)' : n.dir === 'in' ? ' — 이 결정을 인용' : n.src === 'ref' ? ' — 참조판례' : ' — 본문에서 인용'}`;
    return `<g class="cm-n${center ? ' cm-c' : ''} cm-${center ? 'self' : n.dir}${n.day ? '' : ' cm-undated'}"${link}${center ? '' : ' role="button" tabindex="0"'}><title>${esc(what)}</title><rect x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w}" height="${b.h}" rx="8"/><text x="${(b.x + b.w / 2).toFixed(1)}" y="${(b.y + 15).toFixed(1)}" text-anchor="middle" class="cm-no">${esc(noOf(n))}</text><text x="${(b.x + b.w / 2).toFixed(1)}" y="${(b.y + 29).toFixed(1)}" text-anchor="middle" class="cm-day">${esc(when)}</text></g>`;
  };
  const lanes = L.lanes.map((l, i) => `<rect class="cm-lane${i % 2 ? ' alt' : ''}" x="0" y="${l.y}" width="${L.width}" height="${l.h}"/><text class="cm-ln" x="12" y="${l.y + 15}">${esc(l.name)}</text>`).join('');
  const years = L.years.map((yv) => `<line class="cm-yl" x1="${yv.x.toFixed(1)}" x2="${yv.x.toFixed(1)}" y1="4" y2="${L.height - 16}"/><text class="cm-yr" x="${yv.x.toFixed(1)}" y="${L.height - 4}" text-anchor="middle">${yv.y}</text>`).join('');
  const head = (k) => `<marker id="${id}-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="cm-h cm-${k}"/></marker>`;
  const n = g.nodes.length;
  return `<svg class="cm-svg" viewBox="0 0 ${L.width} ${L.height}" width="${L.width}" height="${L.height}" style="width:${L.width}px;height:${L.height}px" role="img" aria-label="인용 관계 지도: ${esc(g.center.no)}${n ? `와 결정·판결 ${n}건` : ''}"><defs>${head('out')}${head('in')}</defs>${lanes}${years}${g.edges.map(edge).join('')}${g.nodes.map((x) => node(x, false)).join('')}${node(g.center, true)}</svg>`;
}
// the same as a list (a small screen, a screen reader): each a link the sheet answers
export function listHtml(g) {
  const row = (n) => `<li><span class="case-ln" role="button" tabindex="0" ${n.lane === 'cc' ? `data-case="${esc(n.no)}"` : `data-court="${esc([n.court, n.day ? dots(n.day) : '', n.no].filter(Boolean).join(' '))}"`}>${esc(`${n.lane === 'cc' ? '헌재' : n.court || '법원'} ${n.day ? dots(n.day) + ' ' : ''}${noOf(n)}`)}</span><small>${n.dir === 'in' ? '이 결정을 인용' : n.src === 'ref' ? '참조판례' : '본문에서 인용'}${n.day ? '' : ' · 선고일은 본문에 없음'}</small></li>`;
  return `<ul class="cm-list">${g.nodes.map(row).join('')}</ul>`;
}
// the whole section: '' when there is nothing honest to draw
export function sectionHtml(g, opt = {}) {
  if (!g || !g.nodes.length) return '';
  const of = (dir, list) => list.filter((n) => n.dir === dir).length, all = g.all || g.nodes, self = g.center.lane === 'cc' ? '결정' : '판결';
  const out = of('out', all), inn = of('in', all), left = out - of('out', g.nodes), drawn = of('in', g.nodes);
  const count = [out ? `인용한 결정·판결 ${out}건` : '', inn ? `이 ${self}을 인용한 판결 ${inn}건` : ''].filter(Boolean).join(' · ');
  return `<section class="cs-sec cm" aria-label="인용 관계 지도"><h4>인용 관계 지도<span class="cm-count">${esc(count)}</span></h4>
    <div class="cm-scroll" tabindex="0">${svg(g, opt)}</div>
    <p class="cm-key"><span class="cm-k out">이 ${self}이 인용</span>${inn ? `<span class="cm-k in">이 ${self}을 인용</span>` : ''}<span class="cm-k undated">점선: 선고일이 본문에 없어 사건번호의 연도에 둠</span></p>
    <p class="cm-note">${self}문의 참조판례와 본문에 적힌 사건번호만으로 그렸습니다.${inn ? '' : ' 피인용 횟수나 이후 판례의 변경 여부는 담지 않습니다.'}${left ? ` 이 밖에 ${left}건은 아래 목록에 있습니다.` : ''}${inn > drawn ? ` 이 ${self}을 인용한 판결은 새것부터 ${drawn}건만 그렸습니다.` : ''}</p>
    <details class="cm-fold"><summary>목록으로 보기</summary>${listHtml({ ...g, nodes: all.filter((n) => n.dir === 'out' || g.nodes.includes(n)) })}</details></section>`;
}
