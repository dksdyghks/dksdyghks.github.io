// 그때 조문: an article as it read on a day — the versions to switch between, the one that stood on a given day (a decision's
// day, the day of an act), and 신구조문 대비 between any two, compared unit by unit (항·호·목), never as one run of letters.
//
// Where the texts come from: the article's 연혁 as laws.js already keeps it (laws.artHistory — the record worked out
// beforehand for the laws of the owner's research, lawhist/, or the public mirror legalize-kr read on this device). No server
// of ours is asked. 국가법령정보센터's own 시행일 법령 service answers only callers it knows by a fixed address, which a
// Cloudflare Worker cannot have; so its page is offered as a link beside what is shown here, never called from here.
//
// What this can and cannot say (kept in the words on screen): each version is a promulgation (공포), with the day that
// promulgation as a whole took effect (판본 시행일). A 부칙 may give single articles another day, and a version's text holds
// every amendment promulgated by then whether in force or not. So the version 'on a day' is the last one promulgated and in
// force by its own 시행일 on that day — the text to start from, with the 부칙 still to be checked; where two amendments'
// days cross, it says so instead of choosing.
// The first half is pure (tested in node: test-lawtime.mjs); mount() draws it.

/* ---------------- 조·항·호·목 ---------------- */
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚㉛㉜㉝㉞㉟㊱㊲㊳㊴㊵㊶㊷㊸㊹㊺㊻㊼㊽㊾㊿';
const MARK = [
  [0, new RegExp(`^\\s*([${CIRC}])`)],                       // 항 ①
  [1, /^\s*(\d{1,3}(?:의\d{1,2})?)\.(?!\d)/],                 // 호 1. · 1의2.
  [2, /^\s*([가-하])\.(?=\s|$)/],                             // 목 가.
  [3, /^\s*(\d{1,2})\)(?=\s|$)/],                             // 세목 1)
  [4, /^\s*([가-하])\)(?=\s|$)/],                             // 가)
];
const LEVEL_NAME = ['항', '호', '목', '세목', '세목'];
const flat = (s) => String(s || '').replace(/\s+/g, '');
// the amendment notes 법제처 puts after a text (<개정 2015. 12. 24.>, [전문개정 2010. 1. 25.]): not the text itself
const NOTE = /\s*(?:<(?:개정|신설|전문개정|본조신설|제목개정|종전[^<>]*이동|삭제)[^<>]*>|\[(?:전문개정|본조신설|제목개정|종전[^\[\]]*이동|시행일[^\[\]]*)[^\[\]]*\])/g;
export const bodyOf = (text) => flat(String(text || '').replace(NOTE, '').replace(MARK[0][1], '').replace(MARK[1][1], '').replace(MARK[2][1], '').replace(MARK[3][1], '').replace(MARK[4][1], ''));

// an article's text → its units in order: [{ level (0 항 … 4), label ('①', '1', '가'), path ('①/1/가'), text, gone (삭제) }]
// A line with no mark continues the unit before it (a 항's 단서 on its own line, a table drawn in letters); the text before
// any mark — an article of one unnumbered sentence, or the 본문 before its 호 — is a unit of its own (level -1, label '').
export function units(text) {
  const out = [], trail = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) continue;
    let hit = null;
    for (const [level, re] of MARK) { const m = re.exec(line); if (m) { hit = { level, label: m[1] }; break; } }
    // (a 호 can only follow a 항 or the 본문; a mark deeper than anything open by two levels is running text: '1) 가.' in a sentence)
    if (hit && hit.level > 1 && !trail.some((t) => t.level === hit.level - 1) && !trail.some((t) => t.level >= hit.level)) hit = null;
    if (!hit) {
      const last = out[out.length - 1];
      if (last) { last.text += '\n' + line.trim(); continue; }
      out.push({ level: -1, label: '', path: '', text: line.trim(), gone: false }); continue;
    }
    while (trail.length && trail[trail.length - 1].level >= hit.level) trail.pop();
    trail.push(hit);
    out.push({ level: hit.level, label: hit.label, path: trail.map((t) => t.label).join('/'), text: line.trim(), gone: false });
  }
  for (const u of out) u.gone = /^삭제[.。]?(?:<[^<>]*>)?$/.test(bodyOf(u.text));   // '③ 삭제 <2010. 1. 25.>'
  return out;
}

/* ---------------- words ---------------- */
// (what laws.wordDiff does is better — it is handed in by the app; this one stands in for it in the tests and when it is absent)
const PIECE = /\s+|(?:(?!ㆍ)[\p{L}\p{N}])+|\S/gu;
export function plainDiff(before, after) {
  const a = String(before || '').match(PIECE) || [], b = String(after || '').match(PIECE) || [];
  const n = a.length, m = b.length;
  if (!n || !m || n * m > 250000) return [['-', String(before || '')], ['+', String(after || '')]].filter((x) => x[1]);
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  const push = (k, t) => { const l = out[out.length - 1]; if (l && l[0] === k) l[1] += t; else out.push([k, t]); };
  let i = 0, j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { push('=', a[i]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) push('-', a[i++]); else push('+', b[j++]); }
  while (i < n) push('-', a[i++]);
  while (j < m) push('+', b[j++]);
  return out;
}
function likeness(a, b) {   // letter pairs shared (Dice): 0 … 1
  if (!a || !b) return 0;
  if (a === b) return 1;
  const pairs = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = pairs(a), B = pairs(b);
  let both = 0;
  for (const [k, n] of A) both += Math.min(n, B.get(k) || 0);
  return (2 * both) / Math.max(1, a.length - 1 + b.length - 1);
}

/* ---------------- 신구조문 대비 ---------------- */
// rows in the order of the new text, a unit the new text dropped where it stood in the old:
//   { kind: 'same' | 'changed' | 'moved' | 'added' | 'removed', level, a, b, ops }
//   a, b: the unit in the old and the new text (null when it is not there); ops: [['=' | '-' | '+', text]] for 'changed'
//   'moved': the same words under another number (a 호 put in before it moves the rest down) — renumbered, not rewritten
// A unit is matched with its counterpart of the same level only: first the same place and words, then the same words
// elsewhere, then the likest left (the same place counts a little, the same parent a little less), so one 호 put in shows as
// one 호 added — not as every 호 after it rewritten.
export function structDiff(oldText, newText, opt = {}) {
  const diff = opt.wordDiff || plainDiff;
  const A = units(oldText), B = units(newText);
  const ab = A.map((u) => bodyOf(u.text)), bb = B.map((u) => bodyOf(u.text));
  const pair = B.map(() => -1), used = new Set();
  const take = (k, i) => { pair[k] = i; used.add(i); };
  // (an article that is one unnumbered sentence on either side: the two are each other's, however much changed)
  if (A.length === 1 && B.length === 1 && A[0].level === B[0].level) take(0, 0);
  B.forEach((u, k) => { if (pair[k] >= 0) return; const i = A.findIndex((v, j) => !used.has(j) && v.level === u.level && v.path === u.path && ab[j] === bb[k]); if (i >= 0) take(k, i); });
  B.forEach((u, k) => { if (pair[k] >= 0 || !bb[k] || u.gone) return; const i = A.findIndex((v, j) => !used.has(j) && v.level === u.level && ab[j] === bb[k]); if (i >= 0) take(k, i); });
  const parent = (p) => p.split('/').slice(0, -1).join('/');
  const cands = [];
  B.forEach((u, k) => {
    if (pair[k] >= 0) return;
    A.forEach((v, j) => {
      if (used.has(j) || v.level !== u.level) return;
      // (삭제 where a unit stood is that unit, changed: the place tells, not the words)
      const samePlace = v.path === u.path;
      const s = (u.gone || v.gone) ? (samePlace ? 0.6 : 0) : likeness(ab[j], bb[k]) + (samePlace ? 0.2 : parent(v.path) === parent(u.path) ? 0.1 : 0);
      if (s >= 0.5) cands.push([s, k, j]);
    });
  });
  cands.sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (const [, k, j] of cands) if (pair[k] < 0 && !used.has(j)) take(k, j);
  const rows = [];
  let lastA = -1;
  const gone = (upTo) => { for (let j = 0; j < upTo && j < A.length; j++) if (!used.has(j)) { used.add(j); rows.push({ kind: 'removed', level: A[j].level, a: A[j], b: null, ops: [['-', A[j].text]] }); } };
  B.forEach((u, k) => {
    // (what the old text had before this unit's counterpart and the new text dropped: struck out where it stood — a unit put
    // in comes first, so '다목 신설' reads under 나목 and the 호 dropped after them reads after)
    if (pair[k] >= 0) { gone(pair[k]); lastA = pair[k]; }
    else {   // (…but a dropped unit as deep or deeper stood before the place a new one of this level takes: ③ 삭제, then ④ 신설)
      const stop = pair.slice(k + 1).find((j) => j >= 0) ?? A.length;
      for (let j = lastA + 1; j < stop && (used.has(j) || A[j].level >= u.level); j++) if (!used.has(j)) { used.add(j); rows.push({ kind: 'removed', level: A[j].level, a: A[j], b: null, ops: [['-', A[j].text]] }); }
    }
    if (pair[k] < 0) { rows.push({ kind: 'added', level: u.level, a: null, b: u, ops: [['+', u.text]] }); return; }
    const v = A[pair[k]];
    if (flat(v.text) === flat(u.text)) { rows.push({ kind: 'same', level: u.level, a: v, b: u, ops: [['=', u.text]] }); return; }
    const sameWords = ab[pair[k]] === bb[k];
    rows.push({ kind: sameWords && v.label !== u.label ? 'moved' : sameWords ? 'same' : 'changed', level: u.level, a: v, b: u, ops: sameWords && v.label === u.label ? [['=', u.text]] : diff(v.text, u.text), ...(sameWords && v.label === u.label ? { note: true } : {}) });
  });
  gone(A.length);
  return rows;
}
// what changed, in a line: '항 1곳 고침 · 호 1곳 신설 · 호 2곳 번호 이동'
export function diffSummary(rows) {
  const n = {};
  for (const r of rows) { if (r.kind === 'same') continue; const k = `${LEVEL_NAME[Math.max(0, r.level)]}|${r.kind}`; n[k] = (n[k] || 0) + 1; }
  const word = { changed: '고침', added: '신설', removed: '삭제', moved: '번호 이동' };
  const order = ['changed', 'added', 'removed', 'moved'];
  return Object.entries(n).sort((x, y) => LEVEL_NAME.indexOf(x[0].split('|')[0]) - LEVEL_NAME.indexOf(y[0].split('|')[0]) || order.indexOf(x[0].split('|')[1]) - order.indexOf(y[0].split('|')[1]))
    .map(([k, c]) => `${k.split('|')[0]} ${c}곳 ${word[k.split('|')[1]]}`).join(' · ');
}

/* ---------------- the version on a day ---------------- */
export const dash = (s) => { const m = /^(\d{4})[-.]?\s*(\d{1,2})[-.]?\s*(\d{1,2})\.?$/.exec(String(s || '').trim().replace(/\.\s+/g, '.')); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
export const dots = (s) => { const d = dash(s); return d ? `${d.slice(0, 4)}. ${Number(d.slice(5, 7))}. ${Number(d.slice(8))}.` : ''; };
export const validDay = (s) => { const d = dash(s); if (!d) return ''; const t = new Date(d + 'T00:00:00Z'); return Number.isFinite(t.getTime()) && t.toISOString().slice(0, 10) === d ? d : ''; };
const effOf = (e) => dash(e.eff) || dash(e.d);

// list: an article's 연혁 as laws.artHistory gives it (newest first: { d 공포일, eff 판본 시행일, no, kind, type, title, text,
// gone, how }); day: 'YYYY-MM-DD'. → { state, pick, index, next, waiting, crossed, effKnown }
//   state 'ok'       pick is the version that stood (index into list); next: the version that replaced it (null: none has)
//         'gone'     the article was not in the law on that day (the version then had dropped it)
//         'before'   the day is before the article was put in (its record starts with its 신설 or the law's 제정)
//         'unknown'  the day is before the record begins, or the list is empty: nothing can be said from here
//   waiting: versions promulgated by that day but not yet in force on it (newest first)
//   crossed: an amendment promulgated earlier takes effect later than the one picked — their texts overlap; 부칙 decides
export function asOf(list, day, opt = {}) {
  const want = validDay(day), all = (list || []).filter((e) => e && dash(e.d));
  if (!want || !all.length) return { state: 'unknown', pick: null, index: -1, next: null, waiting: [], crossed: false, effKnown: false };
  const asc = all.map((e, i) => ({ e, i })).sort((x, y) => dash(x.e.d).localeCompare(dash(y.e.d)) || y.i - x.i);
  const known = asc.filter((x) => dash(x.e.d) <= want);
  const base = asc[0].e;
  if (!known.length) {
    const starts = base.how === 'new' || (base.how === 'whole' && base.kind === '제정');
    return { state: starts ? 'before' : 'unknown', pick: null, index: -1, next: asc[0].e, waiting: [], crossed: false, effKnown: false, ...(opt.done === false ? { partial: true } : {}) };
  }
  let p = known.length - 1;
  const waiting = [];
  while (p >= 0 && effOf(known[p].e) > want) { waiting.push(known[p].e); p--; }
  if (p < 0) {
    // (promulgated but not yet in force, and nothing older in the record: what stood before is not known here)
    const starts = base.how === 'new' || (base.how === 'whole' && base.kind === '제정');
    return { state: starts ? 'before' : 'unknown', pick: null, index: -1, next: known[0].e, waiting, crossed: false, effKnown: false };
  }
  const at = known[p], pos = asc.indexOf(at), next = asc[pos + 1] ? asc[pos + 1].e : null;
  const crossed = known.slice(0, p).some((x) => effOf(x.e) > want);
  // (a search of the mirror that has not finished may yet find a change between the one picked and the day)
  return { state: at.e.gone ? 'gone' : 'ok', pick: at.e, index: at.i, next, waiting, crossed, effKnown: !!dash(at.e.eff), ...(opt.done === false ? { partial: true } : {}) };
}
// the versions to switch between, newest first: the day each is known by (its 시행일 when the record has one, else 공포일)
export function versions(list) {
  return (list || []).map((e, i) => ({ i, day: effOf(e), label: dots(effOf(e)) || '날짜 미상', by: dash(e.eff) ? '시행' : '공포', gone: !!e.gone, how: e.how || '', kind: e.kind || '' }));
}
// 구 공직선거법(2015. 12. 24. 법률 제13617호로 개정되기 전의 것) 제250조 — refs.oldLawCite's form, kept here too so this module
// stands alone; next: the version that replaced the text meant
export function oldCite(law, article, next, type = '') {
  const name = String(law || '').trim(), art = String(article || '').trim();
  if (!next || !dash(next.d)) return `${name}${art ? ' ' + art : ''}`;
  const how = /전부개정/.test(next.kind || '') ? '전부 개정' : /폐지/.test(next.kind || '') ? '폐지' : '개정';
  const num = next.no ? ` ${next.type || type || '법률'} 제${String(next.no).replace(/^0+/, '')}호로` : '';
  return `구 ${name}(${dots(next.d)}${num} ${how}되기 전의 것)${art ? ' ' + art : ''}`;
}
// the day a decision or a judgment gives to start from: its own day (선고일·결정일). The day of the act a case turns on is
// not in the data; the reader sets it.
export const caseDay = (d) => validDay(d && d.date);

/* ---------------- drawing ---------------- */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const opsHtml = (ops, side) => ops.map(([k, t]) => (k === '=' ? esc(t) : k === '+' ? (side === 'a' ? '' : `<ins>${esc(t)}</ins>`) : side === 'b' ? '' : `<del>${esc(t)}</del>`)).join('');
const KIND_WORD = { changed: '고침', added: '신설', removed: '삭제', moved: '번호 이동' };
// rows → 신구조문 대비: two columns (구 | 신) that fold into one where there is no room (CSS), unchanged units quiet
export function diffHtml(rows, heads = ['종전', '개정']) {
  if (!rows.length) return '<p class="lt-none">비교할 본문이 없습니다</p>';
  const body = rows.map((r) => {
    const lv = Math.max(0, r.level);
    const tag = r.kind === 'same' ? '' : `<span class="lt-tag lt-${r.kind}">${KIND_WORD[r.kind]}</span>`;
    const a = r.a ? (r.kind === 'changed' || r.kind === 'moved' ? opsHtml(r.ops, 'a') : esc(r.a.text)) : '';
    const b = r.b ? (r.kind === 'changed' || r.kind === 'moved' ? opsHtml(r.ops, 'b') : esc(r.b.text)) : '';
    const one = r.kind === 'same' ? esc(r.b.text) : opsHtml(r.ops, '');
    return `<div class="lt-row lt-k-${r.kind}" data-lv="${lv}"><div class="lt-a">${a ? (r.kind === 'removed' ? `<del>${a}</del>` : a) : '<span class="lt-void">(없음)</span>'}</div><div class="lt-b">${b ? (r.kind === 'added' ? `<ins>${b}</ins>` : b) : '<span class="lt-void">(삭제)</span>'}${tag}</div><div class="lt-one">${one}${tag}</div></div>`;
  }).join('');
  return `<div class="lt-cmp" role="table" aria-label="신구조문 대비"><div class="lt-row lt-head" role="row"><div class="lt-a" role="columnheader">${esc(heads[0])}</div><div class="lt-b" role="columnheader">${esc(heads[1])}</div></div>${body}</div>`;
}
// 조문 연혁, as a line of time: one dot a version, by year, the one shown marked
export function timelineHtml(list, on = -1, width = 600) {   // width: the px it is drawn at, so its year labels keep their size
  const vs = versions(list).filter((v) => v.day);
  if (vs.length < 2) return '';
  const t = (d) => Date.parse(d + 'T00:00:00Z'), lo = Math.min(...vs.map((v) => t(v.day))), hi = Math.max(...vs.map((v) => t(v.day)), lo + 864e5);
  const W = Math.max(260, Math.min(900, Math.round(width) || 600)), x = (d) => 12 + ((t(d) - lo) / (hi - lo)) * (W - 24);
  const y0 = new Date(lo).getUTCFullYear(), y1 = new Date(hi).getUTCFullYear(), step = Math.max(1, Math.ceil((y1 - y0) / Math.max(2, Math.floor(W / 96))));
  let ticks = '';
  for (let y = y0 + 1; y <= y1; y += step) { const d = `${y}-01-01`; if (t(d) < lo || t(d) > hi) continue; ticks += `<line x1="${x(d).toFixed(1)}" x2="${x(d).toFixed(1)}" y1="16" y2="24" class="lt-tick"/><text x="${x(d).toFixed(1)}" y="38" text-anchor="middle" class="lt-yr">${y}</text>`; }
  const dotsSvg = vs.map((v) => `<circle cx="${x(v.day).toFixed(1)}" cy="20" r="${v.i === on ? 6 : 4}" class="lt-dot${v.i === on ? ' on' : ''}${v.gone ? ' gone' : ''}" data-i="${v.i}"><title>${esc(v.label)} ${v.by}${v.kind ? ' · ' + esc(v.kind) : ''}</title></circle>`).join('');
  return `<svg class="lt-line" viewBox="0 0 ${W} 44" role="img" aria-label="조문 연혁 ${vs.length}개 판, ${esc(vs[vs.length - 1].label)}부터 ${esc(vs[0].label)}까지" width="${W}" height="44" style="width:${W}px;height:44px;max-width:100%" preserveAspectRatio="xMidYMid meet"><line x1="12" x2="${W - 12}" y1="20" y2="20" class="lt-axis"/>${ticks}${dotsSvg}</svg>`;
}

const withTimeout = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(Object.assign(new Error('timeout'), { code: 'timeout' })), ms); Promise.resolve(p).then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); }); });

// host: an empty element on the article's card. ctx: { law, x (the article shown), laws (laws.js), day ('YYYY-MM-DD', when the
// card was opened from a decision), dayWhat ('선고일'), copy(text), evidence({ kind, title, cite, url }), live() }
// Returns { destroy }. Nothing is asked of the network until the reader opens it, unless a day came with the card.
export function mount(host, ctx) {
  const { law, x, laws } = ctx;
  if (!host || !law || !x || typeof x.art !== 'number' || !laws || typeof laws.artHistory !== 'function') return null;
  const label = laws.artLabel ? laws.artLabel(x) : `제${x.art}조${x.sub ? '의' + x.sub : ''}`;
  const out = laws.lawGoKr && laws.lawGoKr.article ? laws.lawGoKr.article(law.full, x.art, x.sub) : '';
  const wordDiff = typeof laws.wordDiff === 'function' ? laws.wordDiff : plainDiff;
  const clean = (t) => (typeof laws.histText === 'function' ? laws.histText(t) : String(t || ''));
  const alive = () => host.isConnected && (!ctx.live || ctx.live());
  let h = null, sel = -1, mode = 'then', busy = false, dead = false, day = validDay(ctx.day) || '';
  host.classList.add('lt');
  host.innerHTML = `<div class="lt-bar"><span class="lt-lab">시행일 기준</span><div class="lt-seg" role="group" aria-label="조문의 판"><button type="button" class="lt-v on" data-i="-1" aria-pressed="true">현행</button><span class="lt-wait" role="status">지난 판 확인 중…</span></div></div>
    <div class="lt-when"><label class="lt-day"><span>그때 조문</span><input type="date" min="1948-07-17" aria-label="기준일" value="${esc(day)}"></label><output class="lt-said" role="status" aria-live="polite"></output></div>
    <div class="lt-view" hidden></div>`;
  const seg = host.querySelector('.lt-seg'), said = host.querySelector('.lt-said'), view = host.querySelector('.lt-view'), input = host.querySelector('input[type=date]');
  { const t = new Date(); input.max = new Date(+t - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  const card = host.closest('.law-card');
  const shown = () => { if (card) card.classList.toggle('lt-old', sel >= 0); };

  const drawSeg = () => {
    const vs = h && h.list ? versions(h.list) : [];
    // (the newest version of the record is the text the card shows, when they read the same: it is '현행', not a second button)
    const top = vs[0] && h.list[0] && !h.list[0].gone && flat(clean(h.list[0].text)) === flat(clean(x.text));
    const rest = vs.filter((v) => !(top && v.i === 0));
    const more = !h ? '' : h.err ? `<button type="button" class="lt-more" data-act="search">다시 찾기</button>` : h.idle && !h.big ? `<button type="button" class="lt-more" data-act="search">지난 판 찾기</button>`
      : !h.done && !h.big ? `<button type="button" class="lt-more" data-act="search">더 찾기</button>` : '';
    const none = h && !rest.length && !more ? `<span class="lt-wait">${h.big ? '판이 큰 법령입니다' : '바뀐 적이 없습니다'}</span>` : '';
    seg.innerHTML = `<button type="button" class="lt-v${sel < 0 ? ' on' : ''}" data-i="-1" aria-pressed="${sel < 0}">현행</button>`
      + rest.map((v) => `<button type="button" class="lt-v${sel === v.i ? ' on' : ''}${v.gone ? ' gone' : ''}" data-i="${v.i}" aria-pressed="${sel === v.i}" title="${esc(`${v.label} ${v.by}${v.kind ? ' · ' + v.kind : ''}`)}">${esc(v.label)}${v.by === '공포' ? '<small>공포</small>' : ''}</button>`).join('')
      + (busy ? '<span class="lt-wait" role="status">지난 판을 읽는 중…</span>' : more + none);
  };
  const why = (e) => (e === 'offline' ? '인터넷에 연결되면 지난 판을 찾을 수 있습니다' : e === 'busy' ? '지금은 판 목록을 받지 못했습니다 · 한 시간쯤 뒤 다시 찾아 보세요' : e === 'timeout' ? '지난 판을 읽는 데 시간이 오래 걸립니다 · 다시 찾아 보세요' : '지금은 지난 판을 읽지 못했습니다');
  const outLink = out ? ` · <a href="${esc(out)}" target="_blank" rel="noopener">국가법령정보센터 연혁</a>` : '';
  const sayDay = () => {
    if (!day) { said.innerHTML = ''; return; }
    if (!h || busy) { said.textContent = `${dots(day)} 기준 판을 찾는 중…`; return; }
    if (h.err && !(h.list || []).length) { said.innerHTML = `${esc(why(h.err))}${outLink}`; return; }
    if (h.idle || h.big) { said.innerHTML = h.big ? `판이 큰 법령이라 이 기기에서 지난 판을 읽지 않습니다${outLink}` : '‘지난 판 찾기’를 누르면 이 날의 판을 찾습니다'; return; }
    const r = asOf(h.list, day, { done: h.done });
    const what = ctx.dayWhat ? `${ctx.dayWhat} ` : '';
    if (r.state === 'ok') {
      const top = r.index === 0 && !r.next;
      said.innerHTML = `${esc(what + dots(day))} › <b>${esc(dots(r.pick.d))} 공포 판</b>${r.effKnown ? ` · 판본 시행일 ${esc(dots(r.pick.eff))}` : ' · 시행일 미확인'}${top ? ' · 현행과 같은 판' : ''}`
        + (r.waiting.length ? ` <span class="lt-warn">그날에는 ${esc(dots(r.waiting[0].d))} 공포 개정이 아직 시행 전</span>` : '')
        + (r.crossed ? ' <span class="lt-warn">시행일이 엇갈리는 개정이 있습니다 · 부칙을 확인하세요</span>' : '')
        + (r.partial ? ' <span class="lt-warn">더 찾으면 달라질 수 있습니다</span>' : '');
      return;
    }
    said.innerHTML = (r.state === 'gone' ? `${esc(dots(day))}에는 이 조문이 법에 없었습니다(삭제된 판)` : r.state === 'before' ? `${esc(dots(day))}에는 아직 이 조문이 없었습니다 · ${esc(dots(r.next && r.next.d))} ${r.next && r.next.how === 'new' ? '신설' : '제정'}`
      : `${esc(dots(day))}의 판은 이 앱의 기록에 없습니다`) + outLink;
  };
  const drawView = () => {
    shown();
    if (sel < 0 || !h || !h.list[sel]) { view.hidden = true; view.innerHTML = ''; return; }
    const e = h.list[sel], asc = versions(h.list).slice().sort((a, b) => a.day.localeCompare(b.day) || b.i - a.i);
    const pos = asc.findIndex((v) => v.i === sel), nextE = pos >= 0 && asc[pos + 1] ? h.list[asc[pos + 1].i] : null, prevE = pos > 0 ? h.list[asc[pos - 1].i] : null;
    const text = clean(e.text), name = law.full || law.title || '';
    const cite = oldCite(name, label, nextE, h.type || law.type || '');
    const num = e.no ? `${e.type || h.type || law.type || '법령'} 제${String(e.no).replace(/^0+/, '')}호` : '';
    const head = `<div class="lt-h"><b>${esc(dots(e.d))} 공포 판</b><span>${esc([e.kind, num, dash(e.eff) ? `판본 시행일 ${dots(e.eff)}` : '시행일 미확인'].filter(Boolean).join(' · '))}</span></div>`;
    const tabs = [['then', '그때 조문'], ['now', '현행과 대비'], ...(prevE && !prevE.gone ? [['prev', '직전 판과 대비']] : [])];
    if (!tabs.some(([k]) => k === mode)) mode = 'then';
    let body = '';
    if (e.gone) body = '<p class="lt-none">이 판에서는 이 조문이 빠져 있습니다</p>';
    else if (mode === 'then') body = `${e.title ? `<p class="lt-tt">(${esc(e.title)})</p>` : ''}<div class="lt-text">${(laws.paras ? laws.paras({ text }) : text.split('\n')).map((p) => `<p>${esc(p)}</p>`).join('')}</div>`;
    else {
      const a = mode === 'now' ? text : clean(prevE.text), b = mode === 'now' ? clean(x.text) : text;
      const rows = structDiff(a, b, { wordDiff });
      const sum = diffSummary(rows);
      const ta = mode === 'now' ? e.title : prevE.title, tb = mode === 'now' ? x.title : e.title;
      body = `<p class="lt-sum">${sum ? esc(sum) : '본문이 같습니다'}${(ta || '') !== (tb || '') ? ` · 제목 <del>${esc(ta || '없음')}</del> <ins>${esc(tb || '없음')}</ins>` : ''}</p>`
        + diffHtml(rows, mode === 'now' ? [`${dots(e.d)} 공포 판`, '현행'] : [`${dots(prevE.d)} 공포 판`, `${dots(e.d)} 공포 판`]);
    }
    view.hidden = false;
    view.innerHTML = `${head}${timelineHtml(h.list, sel, (view.clientWidth || host.clientWidth || 600))}<div class="lt-tabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" class="lt-tab${mode === k ? ' on' : ''}" aria-selected="${mode === k}" data-mode="${k}">${t}</button>`).join('')}</div>
      <div class="lt-body">${body}</div>
      <p class="lt-note">공포된 판의 글입니다. 부칙에 따라 조문마다 시행일·적용례가 다를 수 있으니 적용 법조는 부칙과 판결문으로 확인하세요.${outLink}</p>
      <div class="lt-acts">${nextE ? `<button type="button" class="btn ghost small" data-act="cite">구법 인용 복사</button>` : ''}${e.gone ? '' : '<button type="button" class="btn ghost small" data-act="text">조문 복사</button>'}${ctx.evidence && !e.gone ? '<button type="button" class="btn ghost small" data-act="ev">근거 담기</button>' : ''}<button type="button" class="btn ghost small" data-act="now">현행으로</button></div>`;
    view.dataset.cite = cite;
  };
  // the line of time is drawn at the px it is shown at (a card drawn before it is laid out would shrink its years): fitted
  // once it is, and again when the card changes width
  const fitLine = () => {
    if (dead || !alive()) { if (fitRo) fitRo.disconnect(); return; }
    const svg = view.querySelector('.lt-line'), w = view.clientWidth;
    if (svg && h && w && Math.abs(w - svg.width.baseVal.value) > 24) svg.outerHTML = timelineHtml(h.list, sel, w);
  };
  const fitRo = typeof ResizeObserver === 'function' ? new ResizeObserver(fitLine) : null;
  if (fitRo) fitRo.observe(view);
  const draw = () => { if (dead || !alive()) return; drawSeg(); sayDay(); drawView(); requestAnimationFrame(fitLine); };
  const pickDay = () => {
    if (!day || !h || h.idle || !(h.list || []).length) return;
    const r = asOf(h.list, day, { done: h.done });
    if (r.state === 'ok') { const top = r.index === 0 && !r.next && flat(clean(h.list[0].text)) === flat(clean(x.text)); sel = top ? -1 : r.index; }
    else if (r.state === 'gone') sel = r.index;
  };
  const load = async (live) => {
    if (busy) return;
    busy = true; draw();
    try {
      const r = await withTimeout(laws.artHistory(law, x, live ? { live: true } : {}), live ? 45000 : 12000);
      if (dead || !alive()) return;
      h = r || { list: [], done: true, none: true };
      // (a search stopped by the network keeps what it found, and says why)
    } catch (e) {
      if (dead || !alive()) return;
      h = { ...(h || {}), list: (h && h.list) || [], done: false, idle: false, err: (e && e.code) || 'unavailable' };
    } finally { busy = false; }
    pickDay(); draw();
    // (a day came with the card, and the record must be searched for: searched now, once — the reader asked by coming here)
    if (day && live === false && h && h.idle && !h.big && !h.err) load(true);
  };
  host.addEventListener('click', (ev) => {
    const v = ev.target.closest('.lt-v'); if (v) { sel = Number(v.dataset.i); draw(); return; }
    const m = ev.target.closest('[data-mode]'); if (m) { mode = m.dataset.mode; drawView(); return; }
    const d = ev.target.closest('.lt-dot'); if (d) { sel = Number(d.dataset.i); draw(); return; }
    const a = ev.target.closest('[data-act]'); if (!a) return;
    const e = h && h.list[sel];
    if (a.dataset.act === 'search') { load(true); return; }
    if (a.dataset.act === 'now') { sel = -1; draw(); return; }
    if (!e) return;
    if (a.dataset.act === 'cite' && ctx.copy) ctx.copy(view.dataset.cite);
    if (a.dataset.act === 'text' && ctx.copy) ctx.copy(`${view.dataset.cite}\n${clean(e.text)}`);
    if (a.dataset.act === 'ev' && ctx.evidence) ctx.evidence({ kind: '법령', title: `${law.full} ${label} (${dots(e.d)} 공포 판)`, cite: view.dataset.cite, url: out });
  });
  input.addEventListener('change', () => {
    day = validDay(input.value); ctx.dayWhat = '';
    if (!day) { sayDay(); return; }
    if (h && h.idle && !h.big) { load(true); return; }
    pickDay(); draw();
  });
  load(false);
  return { destroy() { dead = true; if (fitRo) fitRo.disconnect(); if (card) card.classList.remove('lt-old'); } };
}
