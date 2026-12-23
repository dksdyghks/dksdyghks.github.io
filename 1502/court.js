// 법원 beside 헌법재판소 on the 판례 home (ccnews.js draws the two): the Supreme Court's 판례속보 by 선고일 — each day's cases with
// what was at issue and how it ended — and the lower courts' 주요 판결, from the 책장 server's /api/court/* (the courts' own
// homepage, read there). A case opens in the judgment's sheet with its 쟁점, the 법리 and the court's reasoning as the court
// posted them, and the judgment itself (PDF): a judgment is posted within days, months before any collection has it.
//
//   viewTop(st), fillDay(…), viewLow(st)   the card's two tabs
//   known(q), find(q)   the judgment of a number (laws.courtQuery's) the news has: from what this device keeps; asked
//   posted(days, missed) every case it has posted of the last so many days, a few days' at a time, the newest first (missed(): the
//                       list, or most of the days, not reached)
//   judgmentHtml(x)     its sheet's text;  more(x) the court's own posting of it;  postHtml(x) a lower court's
import * as cases from './cases.js';
import { get, peek, keptKeys, MIN, esc, today, dot, dayOf, wdOf, withYear, oldNote, whyNot } from './ccnews.js';

const RIGHTS = 'https://www.scourt.go.kr/portal/popup/jeojak_pop.html';
const postUrl = (seq) => `https://www.scourt.go.kr/supreme/news/NewsViewAction2.work?seqnum=${encodeURIComponent(seq)}&gubun=4&type=5`;
const lowerUrl = (x) => `https://www.scourt.go.kr/portal/dcboard/DcNewsViewAction.work?gubun=44&seqnum=${encodeURIComponent(x.seq)}&cbub_code=${encodeURIComponent(x.code)}`;
const DAY = 24 * 3600e3;
const age = (date) => Math.round((Date.parse(today()) - Date.parse(date)) / 864e5);   // days since a 선고일
// 파기 is what a reader looks for first (as 위헌 is among 헌재's)
export const overturned = (r) => /파기|취소|변경/.test(r || '');
const resultHtml = (r) => (r ? `<em class="cn-res${overturned(r) ? ' cn-hot' : ''}">${esc(r)}</em>` : '');

/* ---------- 대법원: its 선고일, and one day's cases ---------- */
const pageAsk = (page) => get('court/days', { page }, page === 1 ? 20 * MIN : DAY);
const dayAsk = (post, date) => get('court/day', { seq: post.seq }, age(date) < 8 ? 6 * 60 * MIN : 30 * DAY);
// the 선고일 of the pages read, newest first. A page ends in the middle of a day (its 결정 on the next one): the last day is
// left out until the next page is read
function daysOf(st) {
  const by = new Map();
  for (const p of st.pages) for (const d of p.days || []) by.set(d.date, [...(by.get(d.date) || []), ...d.posts.filter((x) => !(by.get(d.date) || []).some((y) => y.seq === x.seq))]);
  const out = [...by].map(([date, posts]) => ({ date, posts })).sort((a, b) => b.date.localeCompare(a.date)), last = st.pages[st.pages.length - 1];
  if (last && last.more && out.length > 1) out.pop();
  return out;
}
const kindOf = (d) => (d.posts.some((x) => x.full) ? '전원합의체' : [...new Set(d.posts.map((x) => x.kind))].sort().reverse().join(' · '));   // (판결 before 결정)
export async function viewTop(st) {
  const r = await pageAsk(1);
  st.pages = [r.d, ...(st.pages || []).slice(1)];
  const days = daysOf(st), t = today();
  if (!days.length) return '<div data-cn-for="top"><p class="cn-none">최근 선고가 없습니다</p></div>';
  if (!st.date || !days.some((d) => d.date === st.date)) st.date = days[0].date;
  // a row a month, the newest first: as many as hold three days or more, the ones before a press away
  const months = monthsOf(days);
  if (!st.months) { let n = 0; st.months = months.findIndex(([, ds]) => (n += ds.length) >= 3) + 1 || months.length; }
  const rest = months.length > st.months || st.pages[st.pages.length - 1].more;
  const rows = months.slice(0, st.months).map(([k, ds], i, all) => `<div class="cn-mo"><span class="cn-mk">${k.slice(0, 4) !== t.slice(0, 4) ? k.slice(0, 4) + '년 ' : ''}${Number(k.slice(5))}월</span><div class="cn-mv"><div class="cn-days">`
    + ds.map((d) => `<button type="button" class="cn-day" data-cn-date="${d.date}" aria-pressed="${d.date === st.date}"><b>${dayOf(d.date)} <span>(${wdOf(d.date)})</span></b><small>${kindOf(d)}</small></button>`).join('')
    + (i === all.length - 1 && rest ? '<button type="button" class="cn-prev" data-ct-back>이전 선고</button>' : '') + '</div></div></div>').join('');
  return `<div data-cn-for="top"><div class="cn-cal">${rows}</div><div class="cn-dayp" aria-live="polite"></div>${oldNote(r)}</div>`;
}
const monthsOf = (days) => { const m = new Map(); for (const d of days) { const k = d.date.slice(0, 7); m.set(k, [...(m.get(k) || []), d]); } return [...m]; };
// one month more, whole: its last days may stand on the next pages
export async function older(st) {
  for (let i = 0; i < 4 && st.pages[st.pages.length - 1].more && monthsOf(daysOf(st)).length < st.months + 2; i++) st.pages.push((await pageAsk(st.pages.length + 1)).d);
  st.months += 1;
}

const SHOW = 4, AREA_KEY = 'shelf:ct-area';
const savedArea = () => { try { return localStorage.getItem(AREA_KEY) || ''; } catch (e) { return ''; } };
export const saveArea = (a) => { try { if (a) localStorage.setItem(AREA_KEY, a); else localStorage.removeItem(AREA_KEY); } catch (e) { /* this device keeps nothing */ } };
export async function fillDay(sec, st, live) {
  const box = sec.querySelector('.cn-dayp'); if (!box) return;
  const d = daysOf(st).find((x) => x.date === st.date);
  sec.querySelectorAll('[data-cn-date]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cnDate === st.date)));
  if (!d) { box.innerHTML = ''; return; }
  const head = (n, more = '') => `<div class="cn-dh"><b>${esc(withYear(d.date))} 선고</b>${n ? `<span>${n}건</span>` : ''}${more}</div>`;
  if (box.dataset.day !== d.date) box.innerHTML = head(0) + '<p class="cn-wait">불러오는 중…</p>';
  const got = await Promise.all(d.posts.map((p) => dayAsk(p, d.date).then((r) => ({ p, r }), (e) => ({ p, e }))));
  if (!live() || st.date !== d.date) return;
  box.dataset.day = d.date;
  if (got.every((g) => g.e)) {   // (offline: read again by itself once the device is back online)
    const off = got[0].e.code === 'offline'; box.dataset.day = '';
    box.innerHTML = head(0) + `<p class="cn-quiet">${esc(whyNot(got[0].e, '법원'))}${off ? '' : ' · <button type="button" class="law-eg" data-cn-retry>다시 불러오기</button>'}</p>`;
    if (off) addEventListener('online', () => { if (live() && st.date === d.date) fillDay(sec, st, live); }, { once: true });
    return;
  }
  const items = got.flatMap(({ p, r }) => (r ? r.d.items || [] : []).map((x) => ({ ...x, post: p })));
  // 민사 · 형사 · 특별: the one chosen stays chosen (on this device); a day without it shows all
  const areas = [...new Set(items.map((x) => x.area).filter(Boolean))], want = savedArea(), on = areas.includes(want) ? want : '';
  const shown = items.filter((x) => !on || x.area === on), all = st.open.has(d.date);
  const pick = areas.length > 1 ? `<div class="ct-areas" role="group" aria-label="분야">${['', ...areas].map((a) => `<button type="button" data-ct-area="${esc(a)}" aria-pressed="${a === on}">${esc(a || '전체')}</button>`).join('')}</div>` : '';
  let n = 0;
  const kinds = new Set(shown.map((x) => x.post)).size;
  const part = (p) => {
    const mine = shown.filter((x) => x.post === p); if (!mine.length) return '';
    const label = `${p.full ? '전원합의체 ' : ''}${p.kind}`, folded = n >= SHOW && !all;
    return (kinds > 1 || p.full || p.kind === '결정' ? `<p class="cn-th"${folded ? ' hidden' : ''}>${label} · ${mine.length}건</p>` : '')
      + `<div class="cn-list">${mine.map((x) => rowHtml(x, d.date, n++ >= SHOW && !all)).join('')}</div>`;
  };
  const failed = got.find((g) => g.e);
  box.innerHTML = head(shown.length, pick) + d.posts.map(part).join('') + (items.length ? '' : '<p class="cn-none">사건 목록이 없습니다</p>')
    + (shown.length > SHOW && !all ? `<button type="button" class="cn-more" data-cn-all="${d.date}">${shown.length}건 모두 보기</button>` : '')
    + (failed ? `<p class="cn-quiet">${esc(failed.p.kind)}은 지금 불러오지 못했습니다</p>` : '') + oldNote((got.find((g) => g.r && g.r.old) || {}).r);
}
const bareNo = (s) => String(s || '').replace(/\s*\([^()]*\)\s*$/, '').replace(/\s+/g, '');
const rowHtml = (x, date, hidden) => `<button type="button" class="cn-row ct-row" data-court-open="${esc(`대법원 ${dot(date)}${x.post.kind === '결정' ? '자' : ' 선고'} ${bareNo(x.no.split(', ')[0])}`)}"${hidden ? ' hidden' : ''}>`
  + `<b>${esc(x.about || x.name)}</b><span>${[esc(x.no), esc(x.name), resultHtml(x.result)].filter(Boolean).join(' · ')}</span></button>`;

/* ---------- 각급법원: the lower courts' 주요 판결, newest first ---------- */
const LOW = 6;
export async function viewLow(st) {
  const first = await get('court/lower', { page: 1 }), pages = [first];
  for (let p = 2; p <= (st.lowPages || 1); p++) pages.push(await get('court/lower', { page: p }, DAY).catch(() => null));
  const seen = new Set(), items = pages.flatMap((r) => (r && r.d.items) || []).filter((x) => !seen.has(x.seq) && seen.add(x.seq));
  if (!items.length) return '<div data-cn-for="low"><p class="cn-none">올라온 판결이 없습니다</p></div>';
  const show = st.lowShow || LOW, last = pages[pages.length - 1];
  const more = items.length > show || (last && last.d.more);
  return `<div data-cn-for="low"><div class="cn-list">${items.slice(0, show).map((x) => `<button type="button" class="cn-row ct-row" data-court-post="${esc(x.seq + ':' + x.code)}"><b>${esc(x.title)}</b><span>${[esc(x.court), esc(x.area)].filter(Boolean).join(' · ')}</span></button>`).join('')}</div>`
    + (more ? '<button type="button" class="cn-more" data-ct-low>더 보기</button>' : '') + `${oldNote(first)}</div>`;
}
export function moreLow(st) { st.lowShow = (st.lowShow || LOW) + 10; st.lowPages = Math.max(st.lowPages || 1, Math.ceil(st.lowShow / 10)); }

/* ---------- a judgment the news has ---------- */
const isTop = (q) => !!q && !!q.no && (!q.court || q.court === '대법원');
const has = (d, q) => (d.items || []).find((x) => x.no.split(', ').some((n) => bareNo(n) === q.no));
const made = (d, x, post) => ({ date: d.date, seq: d.seq, kind: (post && post.kind) || (/^\d{4}(?:마|그|스|모|로|초|무|아|즈)/.test(x.no) ? '결정' : '판결'), full: !!(post && post.full), ...x });
// (its day's posting says whether the whole court sat)
const postOf = (seq) => { for (const v of peek('court/days')) for (const d of v.days || []) for (const p of d.posts) if (p.seq === seq) return p; return null; };
function among(all, q) {
  for (const d of all) { if (q.date && d.date !== q.date) continue; const x = has(d, q); if (x) return made(d, x, postOf(d.seq)); }
  return null;
}
export const known = (q) => (isTop(q) ? among(peek('court/day'), q) : null);
// asked: from what this device keeps, then (its 선고일 known, this last half year) from the court's postings of that day
export async function find(q) {
  if (!isTop(q)) return null;
  const have = known(q) || among(await keptKeys('court/day'), q);
  if (have || !q.date || age(q.date) > 200 || age(q.date) < 0) return have;
  for (let page = 1; page <= 12; page++) {
    const { d } = await pageAsk(page), day = (d.days || []).find((x) => x.date === q.date);
    for (const p of day ? day.posts : []) { const r = await dayAsk(p, q.date).catch(() => null), x = r && has(r.d, q); if (x) return made(r.d, x, p); }
    if (!d.more || (d.days.length && d.days[d.days.length - 1].date < q.date)) return null;
  }
  return null;
}
export async function* posted(days, missed) {
  const posts = new Map();
  let lost = 0;
  for (let page = 1; page < 9; page++) {
    const { d, old } = await pageAsk(page), here = (d.days || []).filter((x) => age(x.date) <= days);
    if (old) missed();
    for (const x of here) for (const p of x.posts) posts.set(p.seq, [p, x.date]);
    if (!d.more || here.length < d.days.length) break;
  }
  const all = [...posts.values()];
  for (let i = 0; i < all.length; i += 4) {   // (four at a time; a day not reached is left for the next time)
    const got = await Promise.all(all.slice(i, i + 4).map(([p, date]) => dayAsk(p, date).then((r) => (r.d.items || []).map((x) => made(r.d, x, p)), () => { lost += 1; return []; })));
    yield got.flat().map((x) => ({ ...x, nos: x.no, no: bareNo(x.no.split(', ')[0]) }));
  }
  if (lost > all.length / 2) missed();   // (one posting that never opens is not that)
}
// a judgment of these weeks is in no collection yet
export const recent = (x) => age(x.date) < 45;
export const cite = (x) => ({ courtName: '대법원', date: dot(x.date), kind: x.kind, no: x.no, enbanc: x.full });
export const source = (x) => postUrl(x.seq);
// the court's own posting of the case: { seq, text, files }, or null when it has none (the day's list still says what it says)
export const more = (x) => get('court/case', { date: x.date, no: x.no.split(', ')[0], about: x.about }, age(x.date) < 22 ? DAY : 30 * DAY)
  .then((r) => r.d, (e) => { if (e && (e.code === 'none' || e.status === 400)) return null; throw e; });

// '1. … 2. …' as its lines; a number inside a date ('2022. 2. 3. 법률 …') is not one
export function points(s) {
  const t = String(s || '').trim();
  for (const mark of [(n) => `${n}. `, (n) => `[${n}]`, (n) => `(${n})`]) {
    if (!t.startsWith(mark(1))) continue;
    const at = [0];
    for (let n = 2, i = 1; n < 30; n++) {
      let j = i;
      while ((j = t.indexOf(mark(n), j)) >= 0 && (!/\s$/.test(t.slice(0, j)) || /\d\.\s*$/.test(t.slice(0, j)))) j += 1;
      if (j < 0) break;
      at.push(j); i = j + 1;
    }
    if (at.length > 1) return at.map((a, i) => t.slice(a, at[i + 1]).trim().replace(/,$/, ''));
  }
  return t ? [t] : [];
}
const p = (t, x, cls = '') => `<p${cls ? ` class="${cls}"` : ''}>${cases.linkCases(t, 'judgment', null, dot(x.date))}</p>`;
// a line of the 쟁점 with its number hung before it
const pt = (t, x) => { const m = /^(\d{1,2}\.|\[\d{1,2}\]|\(\d{1,2}\))\s*/.exec(t); return m ? p(t.slice(m[0].length), x, 'ct-pt').replace('>', `><span class="ct-no">${m[1]} </span>`) : p(t, x); };
const part = (h, body) => (body ? `<section class="cs-sec ct-sec"><h4>${h}</h4>${body}</section>` : '');
const wait = (text) => `<div class="ct-more"><p class="cs-wait">${esc(text)}</p></div>`;
export function judgmentHtml(x) {
  return `<div class="cs-name">${esc(x.name || x.no)}</div>`
    + `<div class="cs-meta">${[x.full && '<b class="cs-res cs-eb">전원합의체</b>', x.result && `<b class="cs-res${overturned(x.result) ? ' ct-hot' : ''}">${esc(x.result)}</b>`].filter(Boolean).join(' · ')}</div>`
    + (x.about ? `<p class="ct-about">${esc(x.about)}</p>` : '')
    + part('쟁점', points(x.issue).map((t, i, a) => (a.length > 1 ? pt(t, x) : p(t, x))).join(''))
    + wait('불러오는 중…') + foot('대법원 판례속보', postUrl(x.seq));
}
const foot = (name, url) => `<p class="ct-src">출처 <a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a> · <a href="${RIGHTS}" target="_blank" rel="noopener">저작권보호정책</a></p>`;
/* The posting's text: first the 법리, then what the case was ('☞ …') and how each court saw it, with '- …' under them. Who
   speaks is said beside each paragraph, from its own first word. */
const WHO = [[/^(?:대법원|이 법원)(?:은|의|이)/, '대법원'], [/^(?:원심|항소심|환송 후 원심)(?:은|의|이|판결)/, '원심'], [/^제1심(?:은|의|이|법원|판결|결정)/, '제1심'], [/(?:반대|별개|보충)의견/, '소수의견']];
export function reasonHtml(x, text) {
  const law = [], said = [];
  for (const l of String(text || '').split('\n').map((s) => s.trim()).filter(Boolean)) {
    if (/^☞/.test(l)) said.push({ t: l.replace(/^☞\s*/, ''), subs: [] });
    else if (said.length) { const s = said[said.length - 1]; s.subs.push(l.replace(/^[-–]\s*/, '')); }
    else law.push(l);
  }
  let before = '';
  const rows = said.map((s, i) => {
    const m = WHO.find(([re, who]) => (who === '소수의견' ? re.test(s.t.slice(0, 80)) && /의견(?:이 있음|의 요지)/.test(s.t) : re.test(s.t))), who = m ? m[1] : i ? '' : '사안';
    const label = who && who !== before ? who : ''; if (who) before = who;
    const sub = s.subs.map((t) => { const b = /^\[([^\[\]]{2,120})\]\s*/.exec(t); return `<li>${b ? `<b>${esc(b[1])}</b> ` : ''}${cases.linkCases(b ? t.slice(b[0].length) : t, 'judgment', null, dot(x.date))}</li>`; }).join('');
    return `<div class="ct-say"><span class="ct-who">${label}</span><div>${p(s.t, x)}${sub ? `<ul>${sub}</ul>` : ''}</div></div>`;
  }).join('');
  return part('법리', law.map((t) => p(t, x)).join('')) + part('사안과 판단', rows);
}

/* ---------- a lower court's posting ---------- */
export const post = (seq, code) => get('court/post', { seq, code }, 7 * DAY).then((r) => r.d);
// ('사건번호: 창원지방법원 2026. 11. 25. 선고 2026구단1062 국가유공자…취소' → how it is cited, and its name)
export function postCase(x) {
  const m = /([가-힣]+(?:법원|지원)(?:\s?\([^()]{1,8}\))?)\s*(\d{4}\s*\.\s*\d{1,2}\s*\.\s*\d{1,2}\s*\.?)\s*(선고|자)\s*(\d{4}[가-힣]{1,3}\d{1,7})(?:\s*(?:판결|결정))?[ \t]*([^\n]{0,80})/.exec(String(x.text || '').slice(0, 1500));
  return m ? { courtName: m[1], date: m[2].replace(/\s*\.\s*/g, '. ').trim().replace(/([^.])$/, '$1.'), kind: m[3] === '자' ? '결정' : '판결', no: m[4], name: m[5].trim() } : null;
}
export function postHtml(x) {
  const out = [], first = { h: '', ls: [] }; let s = first;
  for (const l of String(x.text || '').split('\n').map((t) => t.trim()).filter(Boolean)) {
    const h = /^【\s*(.+?)\s*】\s*(.*)$/.exec(l) || /^((?:사건|판결|결정)(?:요지|번호|개요)|판시사항|주문|이유|제목)\s*[:：]\s*(.*)$/.exec(l);
    if (h) { s = { h: h[1], ls: h[2] ? [h[2]] : [] }; out.push(s); } else s.ls.push(l);
  }
  const day = { date: x.posted || today() };
  return `<div class="cs-name">${esc(x.title)}</div><div class="cs-meta">${[x.court, x.no, x.area, x.posted && dot(x.posted) + ' 게시'].filter(Boolean).map(esc).join(' · ')}</div>`
    + [first, ...out].filter((y) => y.ls.length && y.h !== '제목').map((y) => part(esc(y.h), y.ls.flatMap((l) => points(l)).map((l) => pt(l, day)).join(''))).join('').replace('<h4></h4>', '')
    + foot('전국법원 주요판결', lowerUrl(x));
}
export const lowerPage = lowerUrl;
