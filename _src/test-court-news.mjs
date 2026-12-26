// 법원 beside 헌법재판소 on the 판례 home (court.js): the 선고일 and their cases, a judgment read whole before any collection has it,
// the lower courts' postings. (Cases here are made up.)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = [path.join(ROOT, '_src/site/shelf'), ...['1502', '0608', '0224'].map((r) => path.join(ROOT, r))];
const back = (n) => new Date(Date.now() + 9 * 3600e3 - n * 864e5).toISOString().slice(0, 10), plain = (h) => h.replace(/<\/(?:b|p|span|div|button|small|li|h4)>/g, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
// the server, played: answers by op and params; what it was asked is kept
function world(answers) {
  const asked = [], had = new Map();
  const get = async (op, params = {}) => {
    const k = op + '?' + new URLSearchParams(params); asked.push(k);
    const d = answers[k]; if (!d) throw Object.assign(new Error('none'), { code: 'none', status: 404 });
    if (d instanceof Error) throw d;
    had.set(k, [op, d]); return { d };
  };
  return { asked, get, peek: (op) => [...had.values()].filter((v) => v[0] === op).map((v) => v[1]), keptKeys: async () => [] };
}
const load = (dir, w = world({}), env = {}) => loadPart(dir, ['court.js', 'ccnews.js'], { cases: { linkCases: (t) => t, struck: (r) => r.startsWith('파기') }, store: {}, api: {}, ...env }, { importsFor: { 'court.js': { get: w.get, peek: w.peek, keptKeys: w.keptKeys } } });
const post = (seq, kind = '판결', full) => ({ seq: String(seq), kind, ...(full ? { full } : {}) });
const item = (no, more = {}) => ({ area: '민사', no, name: '손해배상', result: '상고기각', about: `${no}에서 다툰 일`, issue: '손해의 범위', ...more });
// a day's panel, with the little of the DOM it uses
const panel = () => { const box = { dataset: {}, innerHTML: '' }; return { box, querySelector: () => box, querySelectorAll: () => [] }; };

for (const dir of DIRS) {
  const name = path.basename(dir);
  test(`${name}: 선고일 by month, newest first; a day cut in two by the page waits for the rest`, async () => {
    const w = world({ 'court/days?page=1': { page: 1, more: true, days: [{ date: '2026-03-12', posts: [post(9)] }, { date: '2026-03-02', posts: [post(8), post(7, '결정')] }, { date: '2026-02-26', posts: [post(6, '판결', true)] }, { date: '2026-02-12', posts: [post(5)] }] },
      'court/days?page=2': { page: 2, more: true, days: [{ date: '2026-02-12', posts: [post(4, '결정')] }, { date: '2026-01-29', posts: [post(3)] }, { date: '2025-12-24', posts: [post(2)] }] },
      'court/days?page=3': { page: 3, more: false, days: [{ date: '2025-12-24', posts: [post(1, '결정')] }] } });
    const m = await load(dir, w), st = { open: new Set() };
    const days = (h) => [...h.matchAll(/data-cn-date="([\d-]+)" aria-pressed="(\w+)"><b>[^<]*<span>\((.)\)<\/span><\/b><small>([^<]*)/g)].map((x) => x.slice(1).join(' '));
    let h = await m.viewTop(st);
    assert.deepEqual(days(h), ['2026-03-12 true 목 판결', '2026-03-02 false 월 판결 · 결정', '2026-02-26 false 목 전원합의체']);
    assert.equal(st.date, '2026-03-12');
    assert.match(h, /이전 선고/);
    await m.older(st); h = await m.viewTop(st);
    assert.deepEqual(days(h).slice(2), ['2026-02-26 false 목 전원합의체', '2026-02-12 false 목 판결 · 결정', '2026-01-29 false 목 판결']);
    await m.older(st); h = await m.viewTop(st);
    assert.equal(days(h).at(-1), '2025-12-24 false 수 판결 · 결정');
    assert.doesNotMatch(h, /이전 선고/);
    assert.equal(w.asked.filter((k) => k === 'court/days?page=2').length, 1);
  });
  test(`${name}: a day's cases, four and then all; 민사 · 형사 stays as chosen; what failed is said, not left out`, async () => {
    const d = back(3), many = Array.from({ length: 6 }, (_, i) => item(`2026다90000${i}`)), crime = item('2026도900010', { area: '형사', result: '파기환송(일부)' });
    const w = world({ 'court/days?page=1': { page: 1, more: false, days: [{ date: d, posts: [post(21), post(22, '결정')] }] }, 'court/day?seq=21': { seq: '21', date: d, items: [...many, crime] }, 'court/day?seq=22': { seq: '22', date: d, items: [item('2026마900020')] } });
    const m = await load(dir, w), st = { open: new Set() }; await m.viewTop(st);
    const see = async () => { const p = panel(); await m.fillDay(p, st, () => true); return p.box.innerHTML; }, rows = (h) => [...h.matchAll(/<button type="button" class="cn-row ct-row" data-court-open="([^"]*)"( hidden)?>/g)].filter((x) => !x[2]).map((x) => x[1]);
    let h = await see();
    assert.equal(rows(h).length, 4); assert.match(h, /8건 모두 보기/); assert.match(plain(h), /전체 민사 형사/);
    st.open.add(d); h = await see();
    assert.equal(rows(h).length, 8); assert.match(plain(h), /판결 · 7건/); assert.match(plain(h), /결정 · 1건/);
    assert.match(rows(h).at(-1), /자 2026마900020$/); assert.match(rows(h)[0], / 선고 2026다900000$/);
    m.saveArea('형사'); h = await see();
    assert.deepEqual(rows(h), [`대법원 ${d.split('-').map((n) => Number(n) + '.').join(' ')} 선고 2026도900010`]);
    assert.match(h, /cn-hot">파기환송\(일부\)/); assert.doesNotMatch(plain(h), /판결 · 1건/);
    m.saveArea('');
    const down = await load(dir, world({ 'court/days?page=1': { page: 1, more: false, days: [{ date: d, posts: [post(21), post(22, '결정')] }] }, 'court/day?seq=21': { seq: '21', date: d, items: many }, 'court/day?seq=22': Object.assign(new Error('x'), { status: 502 }) }));
    const s2 = { open: new Set() }; await down.viewTop(s2); const p = panel(); await down.fillDay(p, s2, () => true);
    assert.match(plain(p.box.innerHTML), /결정은 지금 불러오지 못했습니다/);
  });
  test(`${name}: a judgment asked for by its number is found in the news, and only the Supreme Court's`, async () => {
    const d = back(5), w = world({ 'court/days?page=1': { page: 1, more: true, days: [{ date: back(1), posts: [post(31)] }, { date: d, posts: [post(30, '판결', true)] }] }, 'court/day?seq=30': { seq: '30', date: d, items: [item('2026다900031, 2026다900032(병합)')] } });
    const m = await load(dir, w), q = (no, more = {}) => ({ no, court: '대법원', date: d, ...more });
    assert.equal(m.known(q('2026다900031')), null);   // (nothing read yet, nothing asked)
    assert.equal(w.asked.length, 0);
    const x = await m.find(q('2026다900032'));
    assert.deepEqual([x.no, x.date, x.kind, x.full, x.seq], ['2026다900031, 2026다900032(병합)', d, '판결', true, '30']);
    assert.equal(m.known(q('2026다900031', { date: '' })).seq, '30');
    assert.equal(m.recent(x), true);
    assert.deepEqual(m.cite(x), { courtName: '대법원', date: d.split('-').map((n) => Number(n) + '.').join(' '), kind: '판결', no: '2026다900031, 2026다900032(병합)', enbanc: true });
    const n = w.asked.length;
    for (const y of [q('2026나900031', { court: '서울고등법원' }), q('2019다900001', { date: '2019-05-30' }), { no: '' }, null]) assert.equal(await m.find(y), null);
    assert.equal(w.asked.length, n);
    assert.equal(await m.more({ date: d, no: '2026다900031', about: 'x' }), null);   // (none posted: said so, not an error)
  });
  test(`${name}: the 쟁점 a line each; a number inside a date, or an article's, is not one`, async () => {
    const { points } = await load(dir);
    assert.deepEqual(points('1. 구 지방세법(2022. 2. 3. 법률 제90001호로 개정되기 전의 것) 제2조의 뜻, 2. 그 적용 범위 3. 증명책임'), ['1. 구 지방세법(2022. 2. 3. 법률 제90001호로 개정되기 전의 것) 제2조의 뜻', '2. 그 적용 범위', '3. 증명책임']);
    assert.deepEqual(points('[1] 앞의 문제 [2] 뒤의 문제'), ['[1] 앞의 문제', '[2] 뒤의 문제']);
    assert.deepEqual(points('2024. 1. 1. 이후의 처분인지 여부'), ['2024. 1. 1. 이후의 처분인지 여부']);
    assert.deepEqual(points(''), []);
  });
  test(`${name}: a judgment's sheet: 쟁점, 법리, then who said what; nothing of the text is lost or run as markup`, async () => {
    const m = await load(dir), x = { date: '2026-03-12', seq: '9', kind: '판결', full: true, no: '2026다900001', name: '손해배상', result: '파기환송', about: '손해의 <범위>가 다투어진 사건', issue: '1. 앞의 문제 2. 뒤의 문제' };
    const h = m.judgmentHtml(x);
    assert.match(plain(h), /전원합의체 · 파기환송/); assert.match(h, /손해의 &lt;범위&gt;가/); assert.equal((h.match(/class="ct-pt"/g) || []).length, 2); assert.match(h, /저작권보호정책/); assert.match(h, /seqnum=9&amp;gubun=4/);
    const r = m.reasonHtml(x, '첫째 법리이다.\n둘째 법리이다.\n☞ 원고가 배상을 구한 사안임\n☞ 원심은, 청구를 기각하였음\n☞ 대법원은 원심을 파기함\n- [손해의 범위] 통상의 손해를 한도로 함\n☞ 이에 대하여 대법관 1인의 반대의견이 있음');
    assert.deepEqual([...r.matchAll(/<span class="ct-who">([^<]*)</g)].map((v) => v[1]), ['사안', '원심', '대법원', '소수의견']);
    assert.match(r, /<li><b>손해의 범위<\/b> 통상의 손해를 한도로 함<\/li>/);
    for (const s of ['첫째 법리이다.', '둘째 법리이다.', '원고가 배상을 구한 사안임', '청구를 기각하였음', '반대의견이 있음']) assert.ok(r.includes(s), s);
    assert.equal(m.reasonHtml(x, ''), '');
  });
  test(`${name}: a lower court's posting: cited where it says its number, its parts under their names`, async () => {
    const m = await load(dir), x = { seq: '7003', code: '000420', posted: '2026-03-04', area: '행정', title: '공무상 요양을 인정한 사안', court: '창원지방법원', no: '2026구단90002', text: '사건번호: 창원지방법원 2026. 2. 25. 선고 2026구단90002 요양불승인처분취소\n판결요지: 1. 상당인과관계가 있다. 2. 처분은 위법하다.' };
    assert.deepEqual(m.postCase(x), { courtName: '창원지방법원', date: '2026. 2. 25.', kind: '판결', no: '2026구단90002', name: '요양불승인처분취소' });
    assert.equal(m.postCase({ text: '번호가 없는 글' }), null);
    const h = plain(m.postHtml(x)).replace(/ (?=[.,])/g, '');
    assert.match(h, /공무상 요양을 인정한 사안 창원지방법원 · 2026구단90002 · 행정 · 2026\. 3\. 4\. 게시/);
    assert.match(h, /판결요지 1\. 상당인과관계가 있다\. 2\. 처분은 위법하다\./);
  });
  test(`${name}: all that was posted of the last months, a day not reached left out; the judgments of an older day not asked for`, async () => {
    const w = world({ 'court/days?page=1': { page: 1, more: true, days: [{ date: back(2), posts: [post(31, '판결', true), post(30, '결정')] }, { date: back(9), posts: [post(29)] }] }, 'court/days?page=2': { page: 2, more: true, days: [{ date: back(9), posts: [post(28)] }, { date: back(200), posts: [post(1)] }] },
      'court/day?seq=31': { seq: '31', date: back(2), items: [item('2026다900031(본소), 2026다900032(반소)')] }, 'court/day?seq=30': new Error('down'), 'court/day?seq=29': { seq: '29', date: back(9), items: [item('2026다900029')] }, 'court/day?seq=28': { seq: '28', date: back(9), items: [] } });
    const m = await load(dir, w);
    const all = [], missed = []; for await (const part of m.posted(91, () => missed.push(1))) all.push(...part);
    assert.deepEqual(all.map((x) => [x.no, x.nos, x.date, x.full]), [['2026다900031', '2026다900031(본소), 2026다900032(반소)', back(2), true], ['2026다900029', '2026다900029', back(9), false]]);
    assert.ok(!w.asked.includes('court/day?seq=1') && !w.asked.includes('court/days?page=3')); assert.equal(missed.length, 0);
  });
  test(`${name}: what 헌법재판소 decided this month and the last: joined cases together, none yet to come; one whose result is not put in yet without one`, async () => {
    const at = (iso) => iso.replace(/-/g, '') + '1400', soon = back(-3), day = back(0), months = {}, days = {};
    for (const [d, items] of [[day, [{ eventNo: '2024헌가1', title: '가상법제11조위헌제청', result: '위헌' }, { eventNo: '2024헌바2', title: '가상법제11조위헌소원', result: '합헌,각하', merged: ['2024헌가1', '2024헌바2'] }, { eventNo: '2025헌마3', title: '다른법제2조위헌확인', result: '심리중' }]], [soon, [{ eventNo: '2025헌마4', title: '다른법제3조위헌확인', result: '' }]]]) { (months[d.slice(0, 7)] ||= []).push({ at: at(d), date: d, time: '14:00' }); days[at(d)] = { items }; }
    const asked = [], fetch = async (u) => { asked.push(u); const q = new URL(u).searchParams, d = q.get('at') ? days[q.get('at')] : { sentence: months[`${q.get('year')}-${q.get('month').padStart(2, '0')}`] || [] }; return { ok: true, json: async () => d }; };
    const m = await loadPart(dir, ['court.js', 'ccnews.js'], { cases: {}, store: { get: async () => null, put: async () => {} }, api: { base: () => 'http://x', hasToken: () => true, ask: (path) => fetch('http://x/api' + path) } });
    assert.deepEqual(await m.decided(() => assert.fail('all reached')), [{ no: '2024헌가1', nos: ['2024헌가1', '2024헌바2'], name: '가상법 제11조 위헌제청', date: day, result: '합헌,각하,위헌' }, { no: '2025헌마3', nos: ['2025헌마3'], name: '다른법 제2조 위헌확인', date: day, result: '' }]);
    assert.ok(!asked.some((u) => u.includes(at(soon))));
  });
  test(`${name}: a search waits a moment for the news and takes the days that have come, the newest; the rest when they are there`, async () => {
    let court, hj, rest; const slow = new Promise((ok) => { rest = ok; }), at = (n) => ({ no: `2026다${n}`, nos: `2026다${n}`, date: back(n), name: '손해배상', area: '민사', about: '', issue: '가상법 제5조' });
    const ccnews = { decided: async () => [], async* posted(days, missed) { yield [at(1)]; await slow; yield [at(8)]; missed(); }, points: (s) => [s], dot: (d) => d };
    const m = await loadPart(dir, 'fresh.js', { ccnews, cases: { takeNews() {} }, hjq: { takeNews: (f) => { hj = f; } }, laws: { scanArticles: () => [{ law: '가상법', art: 5, sub: 0 }], lawOf: async (n) => ({ name: n }) }, precq: { NEW_DAYS: 91, citeKey: (l, a) => `${l}|${a}`, takeNews: (f) => { court = f; }, newOn: async () => ({ whole: true, rows: [{ no: '가', day: back(1).replace(/-/g, ''), name: '손해배상', points: '[1] 가상법의 다툼', about: '' }] }) }, setTimeout: (f, ms) => setTimeout(f, ms / 20) });
    m.start(); assert.deepEqual((await court()).map((x) => [x.no, x.refs]), [['2026다1', ['가상법|5']]]); assert.deepEqual(await hj(), []);
    const a = { law: '가상법', art: 5 }, papers = async () => [{ id: 'x', t: '가상법 제5조', d: back(1) }], early = await m.newOn(a, papers); assert.deepEqual([early.whole, early.list.map((n) => [n.id, n.x.name || n.x.t])], [false, [['c가', '가상법의 다툼'], ['px', '가상법 제5조']]]);   // (a judgment says what was at issue, not 손해배상 alone)
    rest(); assert.equal((await m.newOn(a, papers, true)).whole, false, 'most of the days were not reached'); assert.equal((await court()).length, 2);
  });
  // (전체's first screen: the newest of each court, the one to be read first at the top)
  const freshOf = (ccnews, whole = true) => loadPart(dir, 'fresh.js', { ccnews: { decided: async (missed) => { if (!whole) missed(); return []; }, async* posted(days, missed) { if (!whole) missed(); }, nameParts: (n) => n.split(' / '), ...ccnews }, cases: { takeNews() {}, resultOf: (r) => r.replace(/,/g, ', '), struck: (r) => /^위헌|불합치/.test(r) }, hjq: { takeNews() {} }, laws: { scanArticles: () => [], lawOf: async (n) => ({ name: n }) }, precq: { NEW_DAYS: 91, citeKey: (l, a) => `${l}|${a}`, takeNews() {} } });
  test(`${name}: 헌재's last 선고일 with results, the law struck down first and what was turned away last; a later 선고일 whose results are awaited is one line over them`, async () => {
    const on = (no, date, result, title = '가상법 제1조 위헌소원') => ({ no, nos: [no], name: title, date, result }), last = back(9), rows = [on('2025헌마1', last, '각하'), on('2025헌마2', last, '인용(취소)', '기소유예처분취소'), on('2025헌바3', last, '합헌'), on('2025헌가4', last, '헌법불합치,각하', '가상법 제2조 위헌제청 / 가상의 사건'), on('2025헌가5', back(40), '위헌')];
    const m = await freshOf({ decided: async () => rows }), got = await m.lastDecided();
    assert.deepEqual(got.map((x) => x.no), ['2025헌가4', '2025헌바3', '2025헌마2', '2025헌마1']); assert.deepEqual([got[0].name, got[0].line, got[0].res, got[0].date], ['가상법 제2조 위헌제청', '가상의 사건', '헌법불합치, 각하', last]);
    const w = await (await freshOf({ decided: async () => [...rows, on('2025헌마8', back(1), ''), on('2025헌마9', back(1), '')] })).lastDecided(); assert.deepEqual([w[0], w[1].no, w.length], [{ due: back(1), n: 2 }, '2025헌가4', 5]);
    assert.equal(await (await freshOf({}, false)).lastDecided(), null, 'the court not reached is not a court that decided nothing');
  });
  test(`${name}: 대법원's month: the whole court's and those of the chosen fields first, then the rest, the newest first; none older`, async () => {
    const on = (n, days, more = {}) => ({ no: `2026다${n}`, nos: `2026다${n}`, date: back(days), name: '손해배상', area: '민사', about: `다툼 ${n}`, issue: '', result: '상고기각', ...more });
    const m = await freshOf({ async* posted() { yield [on(1, 1), on(2, 5, { about: '선거의 다툼', result: '파기환송' }), on(3, 9, { full: true })]; yield [on(4, 3), on(5, 60, { full: true })]; } });
    const got = await m.lastJudged((x) => /선거/.test(x.t)); assert.deepEqual(got.map((x) => [x.no, x.nick, x.res, x.enbanc]), [['2026다2', '선거의 다툼', '파기환송', false], ['2026다3', '다툼 3', '상고기각', true], ['2026다1', '다툼 1', '상고기각', false], ['2026다4', '다툼 4', '상고기각', false]]);
    assert.deepEqual((await m.lastJudged(null)).map((x) => x.no), ['2026다3', '2026다1', '2026다4', '2026다2']); assert.equal(await (await freshOf({}, false)).lastJudged(null), null);
  });
  test(`${name}: a case is called by its name, what it is about beside it, with a space before the bracket or none; a short word in brackets is part of the name`, async () => {
    const { nameParts } = await load(dir), of = (s) => nameParts(s).map((x) => x.replace(/ /g, ''));
    for (const gap of ['', ' ']) assert.deepEqual(of(`가상법 제9조 제1항 위헌제청${gap}(문서 배부를 금지한 조항(구법) 사건)`), ['가상법제9조제1항위헌제청', '문서배부를금지한조항(구법)사건']);
    assert.deepEqual(of('가상법 제9조 위헌소원(병합)'), ['가상법제9조위헌소원(병합)', '']);
  });
  test(`${name}: a judgment of the news and a report of 국회입법조사처, whose PDF the server brings, are put on the shelf and opened by one press`, async () => {
    const put = [], said = [], upload = (files, a, b, how) => put.push([files[0].name, how]), body = { innerHTML: '' }, btn = { textContent: '', disabled: false }, more = {}, nodes = { '.cs-body': body, '.ct-more': more, '.ct-put': btn };
    const pdf = new Blob(['%PDF-1.7']), ask = { base: () => 'http://x', hasToken: () => true, paperPdf: async (q) => (JSON.stringify(q).includes('none') ? null : { blob: pdf }) };
    const x = { kind: '판결', no: '2026다900001', name: '손해배상' }, ccnews = { cite: () => ({}), judgmentHtml: () => '', source: () => '', recent: () => true, reasonHtml: () => '', more: async () => ({ files: [{ url: 'http://x/1.pdf' }], text: '' }) };
    const m = await loadShelf(dir, 'app-bills.js', { $: (q) => (nodes[q] ||= {}), esc: String, api: ask, ccnews, upload, toast: (t) => said.push(t), fileOfCase: () => null, caseSheetFav() {}, laws: { courtCite: () => '대법원 2026. 3. 12. 선고 2026다900001 판결' } }, { expose: ['newsJudgment'] });
    m.newsJudgment({ isConnected: true }, x); await new Promise(setImmediate);
    assert.match(plain(more.outerHTML), /^판결문 PDF ?책장에 넣고 열기$/);
    await btn.onclick(); const [[file, how]] = put.splice(0);
    assert.deepEqual([file, how.open, how.given, btn.textContent], ['대법원 2026. 3. 12. 선고 2026다900001 판결.pdf', true, true, '넣는 중…']);
    how.done(false); assert.deepEqual([btn.disabled, btn.textContent], [false, '책장에 넣고 열기']);
    // (a report: its viewer elsewhere only where there is no PDF, or none came; one on the shelf is opened)
    const shelf = new Map(), sec = { isConnected: true, classList: { add() {} }, setAttribute() {} }, row = (n) => sec.innerHTML.split('<div class="nr-item"')[n], items = [1, 2, 3].map((n) => ({ id: 'r' + n, title: `가상의 쟁점 ${n}`, viewer: 'http://x/v' + n, ...(n < 3 && { pdf: n < 2 ? 'http://x/1.pdf' : 'http://x/none.pdf' }) }));
    const n = await loadPart(dir, 'nars.js', { api: { ...ask, ask: async () => ({ ok: true, json: async () => ({ total: 3, items }) }) }, papers: { clean: String, mainTitle: String } });
    await n.mount(sec, '가상의 쟁점', { upload, toast: (t) => said.push(t), mine: (t) => shelf.get(t) });
    const seen = (k) => [/nr-view"[^>]*hidden/.test(row(k)) ? '' : '원문 보기', /<button[^>]*>([^<]*)/.exec(row(k))?.[1] || ''].join('|');
    assert.deepEqual([1, 2, 3].map(seen), ['|책장에 넣고 열기', '|책장에 넣고 열기', '원문 보기|']);
    const press = async (id) => { const view = { hidden: true }, b = { dataset: { nrPut: id }, textContent: '책장에 넣고 열기', parentNode: { querySelector: () => view } }; await sec.onclick({ target: { closest: (q) => (q === '[data-nr-put]' ? b : null) } }); await new Promise(setImmediate); return view; };
    await press('r1'); const [[report, way]] = put.splice(0); assert.deepEqual([report, way.open, way.given], ['국회입법조사처_가상의 쟁점 1.pdf', true, true]);
    shelf.set('가상의 쟁점 1', { id: 'f0', name: '한가람_가상의 쟁점 1.pdf' }); way.done(true); assert.equal(seen(1), '|책장에 넣고 열기');
    shelf.set('가상의 쟁점 1', { id: 'f1', name: report }); way.done(true); assert.equal(seen(1), '|열기'); assert.match(row(1), /내 책장.*data-open-file="f1"/);
    said.length = 0; assert.equal((await press('r2')).hidden, false); assert.equal(seen(2), '|책장에 넣고 열기'); way.done(true); assert.equal(seen(2), '원문 보기|책장에 넣고 열기'); assert.deepEqual([put.length, said], [0, ['지금은 원문 PDF를 받지 못했습니다 · ‘원문 보기’로 열어 보세요']]);
  });
}
