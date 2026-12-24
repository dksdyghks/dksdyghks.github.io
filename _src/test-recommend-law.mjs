import test from 'node:test';
import assert from 'node:assert/strict';
import { loadModule, loadPart } from './lib-module-harness.mjs';
import { device } from './lib-kciq.mjs';

// 추천 판례·법령 (recommend-law.js): over a small index of invented decisions, laid out as make-lead.mjs lays it, said to be of
// many more by rows on other matters. Over the index as shipped: test-lead-index.mjs.
const at = (f) => new URL(f, import.meta.url);
const [papers, naming, terms, paperonly] = await Promise.all(['papers', 'naming', 'terms', 'paperonly'].map((f) => import(at(`site/shelf/${f}.js`))));
const kci = await loadPart(at('site/shelf/'), ['kciq.js', 'recommend.js', 'laws.js'], { ...device().env, papers, naming, terms, paperonly, aside: paperonly.aside, api: {} });
const { leadIndex, decisions, laws, docketsOf } = await loadModule(at('site/shelf/recommend-law.js'), { papers, naming, terms, recommend: kci, laws: kci }), year = 2026;
const b36 = (n) => n.toString(36), gaps = (l) => l.sort((a, b) => a - b).map((x, i) => b36(x - (i ? l[i - 1] : 0))).join(','), part = (s, n) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % n;
const wpart = (k, n) => (Math.imul(k.charCodeAt(0) * 31 + k.charCodeAt(1), 0x9e3779b1) >>> 0) % n;
// laws: [name, day, gone, heads]; rows: [no, day, res, 'lead.cited.papers', arts, name, nick, now]; words: { key: [head nos, body nos, arts, told nos, how many have it, told by papers alone, by later decisions, papers] }; after: { no: [nos] }; also: { joined no: no }
function index({ laws: ls = [['헌법', '', '', ''], ['공직선거법', '', '', '59:선거운동기간|999:-'], ['가상법', '', '', ''], ['옛선거법', '', '-', ''], ['헌법재판소법', '', '', '']], rows, words = {}, after = {}, also = {}, was = {}, hj = 0 }) {
  const all = [...rows, ...Array.from({ length: 3000 }, (_, i) => [`${1990 + (i % 30)}헌마${90000 + i}`, '150101', '기각', '0.0.0', '', '다른 일', ''])], at = new Map(all.map((r, i) => [r[0], i])), n = 4, file = {}, put = (f, l) => { file[f] = (file[f] || '') + l.join('\t') + '\n'; };
  file['v.json'] = JSON.stringify({ v: 1, n: all.length, hj: hj || all.length, shards: n, names: 64, one: [], before: {}, was, also: Object.fromEntries(Object.entries(also).map(([k, no]) => [k, b36(at.get(no))])) });
  file['rows.tsv'] = [0, 1, 2, 3, 4, 7].map((c) => all.map((r) => r[c] || '').join('\n')).join('\n\t\n'); file['laws.tsv'] = ls.map((l) => l.join('\t')).join('\n');
  for (let b = 0; b * 64 < all.length; b++) file[`n/${b}.tsv`] = all.slice(b * 64, (b + 1) * 64).map((r) => `${r[5]}\t${r[6] || ''}`).join('\n');
  for (const [k, [h, b = [], arts = '', told = [], many = 0, unsaid = [], source = [], papers = 50]] of Object.entries(words)) put(`w/${wpart(k, n)}.tsv`, [k, papers, many || h.length + b.length + told.length, ...[told, h, b].map((l) => gaps(l.map((x) => at.get(x)))), arts, ...[unsaid, source].map((l) => gaps(l.map((x) => at.get(x))))]);
  for (const [no, l] of Object.entries(after)) put(`c/${part(no, 32)}.tsv`, [no, gaps(l.map((x) => at.get(x)))]);
  return leadIndex(async (name) => { if (off.has(name.split('/')[0])) throw new Error('off'); return file[name] || ''; });
}
const off = new Set();   // (parts not reached)
const paper = (t, kw = [], o = {}) => ({ x: { t, kw, ab: '', a: ['홍길동'], kci: '', y: '2024', journal: '공법연구', ...o } });
const row = (no, arts = '', o = {}) => [no, o.day || '200101', o.res || '합헌', (o.w || '1.0.0') + (o.dull ? '-' : ''), arts, o.name || '가상법 위헌소원', o.nick || '', o.now || ''];
const nos = (l) => l.map((r) => r.no);

test('the case a bookmark names comes first, and says so', async () => {
  const ix = await index({ rows: [row('2019헌바1'), row('2020헌바2', '!1.59')] });
  const got = await decisions(ix, [paper('가상의 문제 ― 헌재 2020. 1. 1. 선고 2019헌바1 결정을 중심으로')], { year });
  assert.deepEqual(nos(got), ['2019헌바1']); assert.equal(got[0].why, 'case'); assert.match(got[0].line, /^논문에 나온 사건 · ‘/);
  assert.deepEqual(docketsOf('97헌마1, 1997헌마1, 2011 도 15767, 2020헌바00012'), ['97헌마1', '2011도15767', '2020헌바12']);
});
test('decisions on the article a bookmark names: the same 항 before another', async () => {
  const ix = await index({ rows: [row('2019헌바1', '!1.59/2'), row('2019헌바2', '!1.59/1'), row('2019헌바3', '!2.7')] });
  const got = await decisions(ix, [paper('공직선거법 제59조 제1항의 검토')], { year });
  assert.equal(got[0].no, '2019헌바2'); assert.ok(!nos(got).includes('2019헌바3')); assert.match(got[0].line, /^공직선거법 제59조 제1항 · ‘/);
});
test('a rare subject brings its decisions; one that every decision has, or a word of any paper, brings none', async () => {
  const many = Array.from({ length: 400 }, (_, i) => row('2018헌마' + (i + 1))), ix = await index({ rows: [row('2019헌바1'), ...many], words: { 우주자원: [['2019헌바1']], 가상제도: [many.slice(0, 22).map((r) => r[0]), [], '', [], 400] } });
  assert.deepEqual(nos(await decisions(ix, [paper('우주자원의 소유권', ['우주자원'])], { year })), ['2019헌바1']);
  assert.deepEqual(await decisions(ix, [paper('가상제도의 고찰', ['가상제도'])], { year }), []);
  assert.deepEqual(await decisions(ix, [paper('헌법과 제도에 관한 연구', ['헌법', '제도'])], { year }), []);
});
test('one common word alone brings neither a decision nor an article; with the field it is of, a rare one, or one of a single special law, it does', async () => {
  const ls = [['헌법', '', '', ''], ['공직선거법', '', '', ''], ['민법', '', '', ''], ['가상법', '', '', ''], ['헌법재판소법', '', '', '']], on = (law, from, n) => Array.from({ length: n }, (_, i) => row(`2019다${from + i}`, `${law}.${i + 1}`));
  const rows = [...on(2, 100, 7), ...on(3, 200, 2), ...on(1, 300, 6)], is = (from, n) => on(0, from, n).map((r) => r[0]);
  // 가상기간: most of its decisions on 민법, a few on 가상법; 온라인: many papers, few decisions; 투표운동: on 공직선거법
  const ix = await index({ laws: ls, rows, words: { 가상기간: [[...is(100, 7), ...is(200, 2)], [], '~2.814:9', [], 73, [], [], 107], 온라인: [[], [], '~2.106:6', [is(100, 1)[0]], 0, [is(100, 1)[0]], [], 645], 투표운동: [is(300, 6), [], '', [], 0, [], [], 400], 우주자원: [is(200, 1)] } });
  const got = async (...a) => { const s = [paper(...a)]; return [nos(await decisions(ix, s, { year })), (await laws(ix, s, { year })).map((r) => r.label)]; };
  assert.deepEqual(await got('온라인 시대의 헌법', ['온라인']), [[], []]);
  assert.deepEqual(await got('인허가의 가상기간', ['가상기간']), [[], []]);
  const [d, l] = await got('가상법 제1조의 가상기간', ['가상기간']); assert.ok(d.length && d.every((no) => is(200, 2).includes(no)), d.join()); assert.ok(!l.some((x) => x.startsWith('민법')), l.join());
  assert.ok((await got('투표운동의 한계', ['투표운동']))[0].length); assert.deepEqual((await got('우주자원의 소유권', ['우주자원']))[0], is(200, 1));
});
test('two signs: with no keywords to go by, one word of a title that has several is not enough; with another of them, or a like paper that names it, it is', async () => {
  const ix = await index({ rows: [row('2019헌바1'), row('2019헌바2', '', { day: '200202' }), row('2019헌바3', '', { day: '200303' })], words: { 가상수용: [['2019헌바1', '2019헌바3']], 자연인격: [['2019헌바1']], 석호생태: [['2019헌바2']] } });
  const get = async (p, o = {}) => nos(await decisions(ix, [p], { year, ...o })), t = '자연인격과 석호생태의 헌법적 가상수용';
  assert.deepEqual(await get(paper(t)), ['2019헌바1']); assert.deepEqual(await get(paper('석호생태의 문제', ['석호생태'])), ['2019헌바2']);
  assert.ok((await get(paper(t), { near: [{ t: t + ' 재론', kw: [], ab: '헌재 2019헌바3 결정', y: '2024' }] })).includes('2019헌바3'));
});
test('a keyword is said whole, though the index has it short; the short one, that others have in them, brings nothing alone', async () => {
  const some = Array.from({ length: 6 }, (_, i) => row(`2019헌바${i + 1}`, '1.59', { day: `2001${10 + i}` })), ix = await index({ rows: [...some, row('2020헌바1', '1.8')], words: { 선거보: [some.map((r) => r[0]).slice(0, 5), [], '', ['2020헌바1'], 6] } });
  const got = await decisions(ix, [paper('선거보도의 공정성', ['선거보도'])], { year }); assert.deepEqual(nos(got), ['2020헌바1']); assert.match(got[0].line, /^선거보도 · /);
});
test('an article: not for one that a few of a word’s papers name, under a heading that is on another matter, when the paper names another law; nor for a heading that every law has', async () => {
  const ls = [['헌법', '', '', ''], ['가상자치법', '', '', '47:인사청문회|9:가상시정명령'], ['가상질서법', '', '', '18:자진납부'], ['가상통신법', '', '', '15:가상시정명령'], ['가상환경법', '', '', '3:가상시정명령'], ['헌법재판소법', '', '', '']];
  const ix = await index({ laws: ls, rows: [row('2019헌바1', '!2.18'), row('2019헌바2', '1.47')], words: { 가상과태료: [['2019헌바1'], [], '~1.47:6|~2.18:4', [], 0, [], [], 54], 가상시정명령: [['2019헌바2'], [], '1.9:가상시정명령|3.15:가상시정명령|4.3:가상시정명령', [], 0, [], [], 40] } });
  const got = async (...a) => (await laws(ix, [paper(...a)], { year })).map((r) => r.label);
  const l = await got('가상과태료제도와 「가상질서법」의 개선방안', ['가상과태료', '가상질서법']); assert.ok(l.some((x) => x.startsWith('가상질서법 제18조')), l.join()); assert.ok(!l.some((x) => x.startsWith('가상자치법')), l.join());
  assert.deepEqual(await got('가상시정명령의 문제점', ['가상시정명령', '이행강제']), []);
});
test('left out: what skip() says, the bookmarked decision itself, 기소유예 cases', async () => {
  const ix = await index({ rows: [row('2019헌바1', '!1.59'), row('2019헌바2', '!1.59', { day: '200202' }), row('2019헌바3', '!1.59', { day: '200303' }), row('2019헌마4', '!1.59', { name: '기소유예처분취소', dull: true })] });
  const got = await decisions(ix, [{ no: '2019헌바1' }], { year, skip: (r) => r.no === '2019헌바2' });
  assert.deepEqual(nos(got), ['2019헌바3']); assert.match(got[0].line, /^2019헌바1과 같은 조문$/);
});
test('a bookmarked decision leads to the later one that followed it and to the one that changed it', async () => {
  const ix = await index({ hj: 3, rows: [row('2010헌바1', '!2.7'), row('2015헌바9', '!2.7', { day: '180101', res: '위헌' }), row('2017헌바7'), ['99도1', '000101', '', '0.3.0', '', '업무방해', '', '2007도482로 변경'], ['2007도482', '110317', 'c', '0.9.3', '', '업무방해', '']], after: { '2010헌바1': ['2015헌바9'] } });
  assert.deepEqual(nos(await decisions(ix, [{ no: '2010헌바1' }], { year })), ['2015헌바9']);
  const got = await decisions(ix, [{ no: '99도1' }], { year }); assert.equal(got[0].no, '2007도482'); assert.equal(got[0].why, 'changed'); assert.equal(got[0].enbanc, true);
});
test('of two alike the leading and newer one is before; one ruled constitutional before the article was struck down is after', async () => {
  const ix = await index({ rows: [row('2005헌바1', '!1.59', { day: '060101', w: '1.9.9' }), row('2018헌바2', '!1.59', { day: '220224', res: '위헌', w: '2.4.6' })] });
  assert.deepEqual(nos(await decisions(ix, [paper('공직선거법 제59조의 문제')], { year })), ['2018헌바2', '2005헌바1']);
});
test('the first five: no more than two of one article or one bookmark while others have any', async () => {
  const on = (a, from, n) => Array.from({ length: n }, (_, i) => row(`2019헌바${from + i}`, `!${a}`, { day: `2001${10 + i}` })), ix = await index({ rows: [...on('1.59', 10, 8), ...on('1.60', 30, 8), ...on('2.7', 50, 8)] });
  const got = await decisions(ix, [paper('공직선거법 제59조와 공직선거법 제60조'), paper('가상법 제7조의 해석')], { year }), five = got.slice(0, 5);
  assert.equal(got.length, 10);
  for (const f of [(r) => r.what]) { const c = new Map(); for (const r of five) c.set(f(r), (c.get(f(r)) || 0) + 1); assert.ok(Math.max(...c.values()) <= 2); }
  assert.ok(five.filter((r) => r.of === 1).length === 2);
  const alone = await decisions(await index({ rows: on('1.59', 10, 8) }), [paper('공직선거법 제59조의 문제')], { year }); assert.equal(alone.length, 2);   // (one article: two, never a list of one thing)
});
test('laws: the article named, with its heading; not one gone, not one of a law no longer in force, not another country’s', async () => {
  const ix = await index({ rows: [row('2019헌바1', '!1.59')] });
  const got = await laws(ix, [paper('공직선거법 제59조와 공직선거법 제999조, 옛선거법 제3조, 독일 기본법 제21조')], { year });
  assert.deepEqual(got.map((r) => r.label), ['공직선거법 제59조']); assert.equal(got[0].head, '선거운동기간'); assert.equal(got[0].n, 1);
  assert.deepEqual(await laws(ix, [paper('독일 기본법 제21조와 정당')], { year }), []);
});
test('laws: an article that is in everything stands, but not in front, and not alone', async () => {
  const many = Array.from({ length: 700 }, (_, i) => row('2018헌마' + (i + 1), '0.37/2')), ix = await index({ rows: [row('2019헌바1', '!1.59 0.37/2'), row('2019헌바2', '!1.59 0.37/2', { day: '200202' }), ...many] });
  const got = await laws(ix, [paper('공직선거법 제59조의 문제', [], { ab: '헌법 제37조 제2항의 과잉금지' })], { year });
  assert.equal(got[0].label, '공직선거법 제59조'); assert.ok(got.slice(1).some((r) => r.label === '헌법 제37조 제2항'));
  const papers = ['우주자원 고찰', '가상화폐 고찰'].map((t) => paper(t, [t.slice(0, 4)], { ab: '이 글은 기본권 제한을 살핀다' }));
  assert.deepEqual(await laws(ix, papers, { year }), []);
});
test('decisions come since the index was made are found by the article their name says', async () => {
  const ix = await index({ rows: [row('2019헌바1', '!1.59')] }), late = [{ no: '2025헌바9', day: '20261217', res: '위헌', name: '공직선거법 제59조 위헌소원', hj: true }];
  assert.ok(nos(await decisions(ix, [paper('공직선거법 제59조의 문제')], { year, late })).includes('2025헌바9')); assert.ok(!ix.at.has('2025헌바9'));
});
test('no bookmarks, a decision not in the index, papers with nothing in them: nothing', async () => {
  const ix = await index({ rows: [row('2019헌바1', '!1.59')] });
  for (const s of [[], [{ no: '2099헌마1' }], [paper('')], [paper('On the Rule of Law', ['rule of law'])]]) { assert.deepEqual(await decisions(ix, s, { year }), []); assert.deepEqual(await laws(ix, s, { year }), []); }
});

test('one overturned gives its place to the one that overturned it, and stands marked when the bookmark names it', async () => {
  const mk = () => index({ rows: [row('2010헌바1', '!1.59', { now: '2020헌바2 위헌' }), row('2020헌바2', '!1.59', { day: '200101', res: '위헌' })] });
  assert.deepEqual(nos(await decisions(await mk(), [paper('공직선거법 제59조의 문제')], { year })), ['2020헌바2']);
  const got = await decisions(await mk(), [paper('헌재 2010헌바1 결정에 대한 검토')], { year }), old = got.find((r) => r.no === '2010헌바1'); assert.equal(old.now, '2020헌바2 위헌'); assert.ok(nos(got).includes('2020헌바2'));
});
test('a joined number is the case it was joined to', async () => {
  const ix = await index({ rows: [row('2012헌마734')], also: { '2013헌바338': '2012헌마734' } });
  assert.deepEqual(nos(await decisions(ix, [paper('인터넷 실명제 ― 2013헌바338 결정')], { year })), ['2012헌마734']);
});
test('no reason in how a paper goes about it, nor in a compound that is not there while its first part is', async () => {
  const ix = await index({ rows: [row('2019헌바1'), row('2019헌바2')], words: { 비례성심사: [['2019헌바2']], 완전히: [['2019헌바2']], 우주자원: [['2019헌바1'], [], '', ['2019헌바1']] } });
  assert.deepEqual(await decisions(ix, [paper('가상 사안의 비례성심사', ['비례성심사'])], { year }), []);
  assert.deepEqual(nos(await decisions(ix, [paper('우주자원제도의 구조', ['우주자원제도'])], { year })), ['2019헌바1']);
});
test('an article alone bookmarked: its leading decisions, three at most, and the articles that stand beside it; its name said once', async () => {
  const on = Array.from({ length: 30 }, (_, i) => row(`2019헌바${10 + i}`, `${i % 2 ? '!' : ''}1.59${i < 6 ? ' !2.7' : ''}`, { day: `2001${10 + (i % 18)}`, w: i === 5 ? '2.40.9' : '1.0.0' }));   // (on so many that it says nothing of a paper)
  const ix = await index({ rows: [...on, row('2019헌바90', '!2.8')] }), seed = [{ law: '공직선거법', art: 59, sub: 0 }];
  const d = await decisions(ix, seed, { year }); assert.equal(d.length, 3); assert.equal(d[0].no, '2019헌바15'); for (const r of d) assert.equal(r.line, '공직선거법 제59조의 판례');
  const l = await laws(ix, seed, { year }); assert.deepEqual(l.map((r) => [r.label, r.line]), [['가상법 제7조', '공직선거법 제59조의 판례 6건에 함께 나온 조문']]);
  assert.deepEqual(nos(await decisions(ix, seed, { year, skip: (r) => r.no !== '2019헌바20' })), ['2019헌바20']);
});
test('among several bookmarks the article marked has its seat in the first five', async () => {
  const many = (a, from, n) => Array.from({ length: n }, (_, i) => row(`2019헌바${from + i}`, `!${a}`, { day: `2001${10 + (i % 18)}` })), ix = await index({ rows: [...many('1.59', 100, 60), ...many('2.7', 200, 5), ...many('2.8', 300, 5)] });
  const d = await decisions(ix, [paper('가상법 제7조의 해석'), paper('가상법 제8조의 해석'), { law: '공직선거법', art: 59, sub: 0 }], { year }); assert.ok(d.slice(0, 5).some((r) => r.line === '공직선거법 제59조의 판례'), d.map((r) => r.line).join());
});
test('a subject only papers discuss a decision under is said to be the papers’, and comes after those that say it themselves', async () => {
  const ix = await index({ rows: [row('2019헌바1'), row('2019헌바2'), row('2019헌바3')], words: { 우주자원: [['2019헌바2'], [], '', ['2019헌바1', '2019헌바2', '2019헌바3'], 0, ['2019헌바1'], ['2019헌바3']] } });
  const d = await decisions(ix, [paper('우주자원의 소유권', ['우주자원'])], { year }), line = Object.fromEntries(d.map((r) => [r.no, r.line]));
  assert.equal(d[0].no, '2019헌바2'); assert.match(line['2019헌바2'], /^우주자원 · ‘/); assert.match(line['2019헌바1'], /^우주자원 논문에 나온 사건 · ‘/); assert.match(line['2019헌바3'], /^우주자원 판례들이 따른 사건 · ‘/);
});
test('laws: of a marked decision its own article said to be its own; 헌법재판소법 only for who marked it; 벌칙 not among the first five', async () => {
  const ls = [['헌법', '', '', ''], ['공직선거법', '', '', '59:선거운동기간|255:벌칙'], ['가상법', '', '', ''], ['옛선거법', '', '-', ''], ['헌법재판소법', '', '', '45:위헌결정|47:위헌결정의 효력']], ix = await index({ laws: ls, rows: [row('2019헌바1', '!1.59 4.45 4.47 1.255'), row('2019헌바2', '4.45 4.47 !2.7')] });
  const l = await laws(ix, [{ no: '2019헌바1' }], { year }); assert.equal(l[0].label, '공직선거법 제59조'); assert.equal(l[0].line, '2019헌바1의 심판대상 조문'); assert.ok(!l.some((r) => r.law === '헌법재판소법' || r.art === 255), l.map((r) => r.label).join());
  assert.ok((await laws(ix, [{ law: '헌법재판소법', art: 47, sub: 0 }], { year })).length);
});
test('a law of a long name goes by its short one in a reason, by its full one on the row', async () => {
  const ix = await index({ laws: [['헌법', '', '', ''], ['집회 및 시위에 관한 법률', '', '', '11:옥외집회와 시위의 금지 장소']], rows: [row('2019헌바1', '!1.11')] });
  const p = [paper('집회 및 시위에 관한 법률 제11조의 문제')]; assert.match((await decisions(ix, p, { year }))[0].line, /^집시법 제11조 · ‘/); assert.equal((await laws(ix, p, { year }))[0].label, '집회 및 시위에 관한 법률 제11조');
});
test('a part of the index not reached is a failure, never a shorter list', async () => {
  const over = { rows: [row('2019헌바1', '!1.59'), row('2019헌바2', '!1.59')], words: { 우주자원: [['2019헌바1']] }, after: { '2019헌바1': ['2019헌바2'] } };
  for (const [part, seed] of [['w', paper('우주자원의 소유권', ['우주자원'])], ['c', { no: '2019헌바1' }]]) { const ix = await index(over); off.add(part); await assert.rejects(decisions(ix, [seed], { year }), /off/); off.clear(); assert.ok((await decisions(ix, [seed], { year })).length); }
});
test('a decision marked that the index does not have is gone by by its name', async () => {
  const ix = await index({ rows: [row('2019헌바1')], words: { 우주자원: [['2019헌바1']] } });
  assert.deepEqual(nos(await decisions(ix, [{ no: '2018두90001', name: '우주자원 채굴허가취소' }], { year })), ['2019헌바1']); assert.deepEqual(await decisions(ix, [{ no: '2018두90001' }], { year }), []);
  const on = await index({ rows: [row('2019헌바1', '!1.59')], words: { 위헌소원: [['2019헌바1']] } }), own = await decisions(on, [{ no: '2004헌바90001', name: '공직선거법 제59조 제1항 위헌소원' }], { year });
  assert.deepEqual([own[0].no, own[0].line], ['2019헌바1', '2004헌바90001과 같은 조문']);   // (by its article; '위헌소원' is no subject)
  assert.deepEqual(await decisions(on, [{ no: '2004헌바90001', name: '가상법 제3조 위헌소원' }], { year }), []);
});
test('what changed a decision that is in no row is known by its number', async () => {
  assert.deepEqual((await index({ rows: [row('2019헌바1')], was: { '2004헌바9': '2011헌바3 헌법불합치' } })).was, { '2004헌바9': '2011헌바3 헌법불합치' });
  assert.deepEqual((await index({ rows: [row('2019헌바1')] })).was && true, true);
});
