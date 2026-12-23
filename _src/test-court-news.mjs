// 법원 beside 헌법재판소 on the 판례 home (court.js): the 선고일 and their cases, a judgment read whole before any collection has it,
// the lower courts' postings. (Cases here are made up.)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPart } from './lib-module-harness.mjs';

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
const load = (dir, w = world({}), env = {}) => loadPart(dir, ['court.js', 'ccnews.js'], { cases: { linkCases: (t) => t }, store: {}, api: {}, ...env }, { importsFor: { 'court.js': { get: w.get, peek: w.peek, keptKeys: w.keptKeys } } });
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
}
