// What later judgments say of an earlier one: read from the judgments' own texts (_tools/prec_later.py) on a small mirror of
// made-up judgments, asked for as the app asks (precq.laterOf), and drawn as its sheet draws it (later.js)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadShelf } from './lib-module-harness.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), tools = path.join(root, '_src/site/shelf/_tools');
const bench = '대법원장 김가상(재판장) 이가상 박가상 최가상 정가상 강가상 조가상 윤가상 장가상';
const dir = mkdtempSync(path.join(tmpdir(), 'later-')), src = path.join(dir, 'mirror'), at = (f) => path.join(dir, f);
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-C', src, ...a], { encoding: 'utf8' });
const py = (tool, ...a) => execFileSync('python3', ['-B', path.join(tools, tool), ...a], { encoding: 'utf8' });
const put = (court, day, no, { refs = '', head = '', points = '', order = '상고를 기각한다.', why = '상고이유를 판단한다.', sign = '대법관 이가상(재판장) 박가상(주심) 최가상' } = {}) => {
  const d = path.join(src, '민사', court === '대법원' ? '대법원' : '하급심'); mkdirSync(d, { recursive: true });
  writeFileSync(path.join(d, `${court}_${day}_${no}.md`), `---\n사건명: 가상 사건\n사건번호: '${no}'\n---\n## 판시사항\n가상의 쟁점${points}\n\n## 참조판례\n${refs}\n\n## 판례내용\n${head}【주 문】\n  ${order}\n【이 유】\n  ${why}\n  ${sign}\n`);
};
const ref = (day, no, page = '') => `대법원 ${day.split('-').map((x, i) => Number(x) + (i < 2 ? '. ' : '.')).join('')} 선고 ${no} 판결${page ? `(${page})` : ''}`;
const OLD = [['2001-01-05', '2000다1'], ['2002-02-05', '2001다2'], ['2003-03-05', '2002다3'], ['2004-04-05', '2003다4'], ['2005-05-05', '2004다5'], ['2006-06-05', '2005다6'], ['2007-06-05', '2006다7'], ['2007-07-05', '2006다8'], ['2007-08-05', '2006다19'], ['2007-08-09', '2006다18']];
const [A, B, C, D, E, F, G] = OLD.map(([day, no]) => ref(day, no));

mkdirSync(src); git('init', '-q');
for (let i = 0; i < 1000; i++) put('대법원', `1999-0${1 + i % 9}-1${i % 9}`, `98다${1000 + i}`);
for (const [day, no] of OLD) put('대법원', day, no);
put('가상고등법원', '2009-01-02', '2008나7'); put('가상고등법원', '2009-02-02', '2008나8'); put('가상고등법원', '2009-03-02', '2008나9'); put('가상고등법원', '2009-04-02', '2008나10');
put('대법원', '2010-01-07', '2009다10', { refs: `${ref(...OLD[0], '공2001상, 101')}(변경), ${C}`, sign: bench,
  why: `이와 달리 판단한 대법원 2001. 1. 5. 선고 \n  2000다1 판결, \n  2002. 2. 5. 선고 2001다2 판결 등은 이 판결의 견해에 배치되는 범위 내에서 이를 모두 변경하기로 한다. ${C} 참조.` });
put('대법원', '2011-01-07', '2010다11', { refs: `${ref(...OLD[2], '공2003상, 303')}(폐기)`, sign: bench, why: `이와 견해를 달리한 ${C}은 폐기하기로 한다. ${ref('2004-04-06', '2003다4')}도 변경하기로 한다.` });
put('대법원', '2011-03-07', '2010다15', { refs: `${G}(폐기), ${ref('2007-07-06', '2006다8')}(변경), ${ref(...OLD[2], '공2003상, 303')}, ${ref(...OLD[3], '공2003하, 404')}`, sign: bench,
  why: `이와 다른 취지의 ${G}은 이 견해에 저촉되는 부분에 한하여 이를 변경하기로 한다. ${ref('2007-07-06', '2006다8')}, ${ref('2005-08-06', '2006다19')}, ${ref('2007-08-05', '2006다18')}도 변경하기로 한다.`, points: ' [전원합의체판결 : 본판결로 99.02.11. 98다1001 판결폐기]' });
put('대법원', '2012-01-07', '2011다12', { refs: `${ref(...OLD[4], '공2005상, 505')}(변경), ${ref(...OLD[0], '공2001상, 111')}`, sign: bench,
  why: `종전 법리는 유지되어야 한다. 그러므로 상고를 기각하기로 하여 주문과 같이 판결한다. 이 판결에는 대법관 박가상의 반대의견이 있는 외에는 관여 법관의 의견이 일치하였다.\n  5. 대법관 박가상의 반대의견은 다음과 같다. ${E}은 변경되어야 한다.` });
put('대법원', '2013-01-07', '2012다13', { refs: `${F}(변경)`, head: '【원심판결】 가상고법 2009. 1. 2. 선고 2008나7 판결\n', why: `${ref('2010-01-07', '2009다10')} 참조. 이 사건은 대법원 2005. 5. 5. 선고 2004다5 판결로 파기환송되었다. 그 환송판결(${E})의 취지에 따른 것이다.` });
put('대법원', '2013-02-07', '2012다16', { head: '【원심판결】 가상고법 2009. 3. 2. 선고 2008나9 판결\n', order: '원심판결을 파기하고, 사건을 가상고등법원에 환송한다. 원심판결의 당사자 표시 중 “가”를 “나”로 경정한다.' });
put('대법원', '2013-03-07', '2012다17', { head: '【원심판결】 가상고법 2009. 4. 2. 선고 2008나10 판결\n', order: '원심판결의 피고 패소 부분 중 예비적 청구에 관한 부분을 모두 파기하고, 이 부분 사건을 가상고등법원에 환송한다.' });
for (const no of ['2012누8', '2015누9', '2015누10']) put('가상고등법원', '', no, { refs: ref('1999-02-11', '98다1001'), why: `${no === '2012누8' ? '표\n------------------\n\n주1) ' : ''}${ref('1999-03-12', '98다1002')} 참조.` });
put('대법원', '2014-01-07', '2013다14', { head: '【원심판결】 가상고법 2009. 2. 2. 선고 2008나8 판결\n', order: '원심판결 중 피고 패소 부분을 파기하고, 이 부분 사건을 가상고등법원에 환송한다. 나머지 상고를 기각한다.' });
const save = () => { git('add', '-A'); git('commit', '-qm', 'x'); return git('rev-parse', 'HEAD').trim(); };
mkdirSync(at('precq')); py('prec_search.py', src, at('precq'), save()); py('prec_later.py', src, at('precq'));

const laws = await import('./site/shelf/laws.js'), terms = await import('./site/shelf/terms.js');
const shelf = (reach = () => true) => loadShelf(new URL('site/shelf/', import.meta.url), ['precq.js', 'later.js'], { ...laws, terms, navigator: { onLine: true },
  store: { get: async () => null, put: async () => {}, keys: async () => [] },
  fetch: async (u) => { const f = at('precq/' + String(u).replace(/^.*\/precq\//, '').replace(/\?.*$/, '')); if (!reach(f)) throw new TypeError('Failed to fetch'); return { ok: existsSync(f), json: async () => JSON.parse(readFileSync(f, 'utf8')) }; } });

test('a judgment is said to be changed only where the whole court itself says so of it, and how far', async () => {
  const q = await shelf(), say = (no) => q.nowOf('대법원', no);
  assert.equal(await say('2000다1'), '2009다10으로 일부 변경');
  assert.equal(await say('2001다2'), '2009다10으로 일부 변경', 'named after a line broken inside the citation');
  assert.equal(await say('2002다3'), '2010다11로 폐기', 'cited in support by one, given up by another');
  assert.equal(await say('2003다4'), '2010다11로 변경', 'a day one slip off its own');
  assert.deepEqual([await say('2006다19'), await say('2006다18')], ['', ''], 'two slips off, or the day of a judgment whose number is one slip off: of none for certain');
  assert.equal(await say('2006다7'), '2010다15로 일부 변경', '\'부분에 한하여\', and the opinion\'s word before the mark\'s');
  assert.equal(await say('98다1001'), '2010다15로 폐기', 'only its headnote says so');
  assert.equal(await say('2004다5'), '', 'only the dissent would change it, though the 참조판례 marks it');
  assert.equal(await say('2005다6'), '', 'a mark in a judgment that changes nothing');
  assert.equal(await q.nowOf('가상고등법원', '2000다1'), '', 'another court\'s of the same number');
});
test('its page only where all agree, its appeal with the outcome, and the judgments that cite it: the whole court\'s first', async () => {
  const q = await shelf(), x = await q.laterOf('대법원', '2002다3');
  assert.equal(x.rep, '공2003상, 303'); assert.equal((await q.laterOf('대법원', '2000다1')).rep, '', 'two pages written: neither');
  assert.equal((await q.laterOf('대법원', '2004다5')).rep, '', 'one alone writes it'); assert.equal((await q.laterOf('대법원', '2003다4')).rep, '', 'a volume before its day');
  assert.deepEqual(x.by.map((b) => [b.no, b.date, b.enbanc]), [['2010다15', '2011. 3. 7.', true], ['2010다11', '2011. 1. 7.', true], ['2009다10', '2010. 1. 7.', true]]);
  assert.deepEqual((await q.laterOf('대법원', '2004다5')).by.map((b) => b.no), ['2011다12'], 'the case\'s own history is no citation');
  assert.deepEqual((await q.laterOf('가상고등법원', '2008나7')).up, [{ no: '2012다13', date: '2013. 1. 7.', end: '상고기각' }]);
  assert.deepEqual(await Promise.all(['2008나8', '2008나9', '2008나10'].map(async (no) => (await q.laterOf('가상고등법원', no)).up[0].end)), ['일부 파기환송', '파기환송', '일부 파기환송']);
  assert.deepEqual((await q.laterOf('대법원', '98다1002')).by.map((b) => b.no), ['2015누9', '2015누10', '2012누8'], 'undated by the year in the number, newest first; after a footnote\'s rule too');
  assert.deepEqual(await q.laterOf('대법원', '98다1000'), { now: [], by: [], up: [], rep: '' });
});
test('not reached, nothing is said', async () => {
  const q = await shelf((f) => !/changed|\/l\//.test(f));
  assert.deepEqual(await q.laterOf('대법원', '2000다1'), { now: [], by: [], up: [], rep: '' });
});
test('the sheet: each is a link its judgment opens by, ten of those citing it and the rest asked for', async () => {
  const q = await shelf(), x = await q.laterOf('대법원', '2000다1');
  assert.match(q.nowHtml(x), /<button [^>]*data-court="대법원 2010-01-07 2009다10"[^>]*>2009다10으로 일부 변경<\/button>/);
  const up = q.upHtml(await q.laterOf('가상고등법원', '2008나7')).replace(/<[^>]+>/g, '');
  assert.equal(up, '상고심 2012다13 · 상고기각');
  assert.equal(q.upHtml({ up: [{ no: '2020마1', date: '2020. 1. 2.', end: '' }] }).replace(/<[^>]+>/g, ''), '재항고심 2020마1');
  const by = Array.from({ length: 23 }, (_, i) => ({ no: `2020다${i + 1}`, court: '대법원', date: '2021. 1. 2.', enbanc: !i, now: i === 1 ? '2022다9로 변경' : '' }));
  const html = q.byHtml({ by }, '판결');
  assert.match(html.replace(/<[^>]+>/g, ' '), /이 판결을 인용한 판결 +23 +대법원 2021\. 1\. 2\. 선고 2020다1 전원합의체 판결 +대법원 2021\. 1\. 2\. 선고 2020다2 판결 +2022다9로 변경/);
  assert.equal((html.match(/class="cs-rel"/g) || []).length, 10); assert.match(html, /더 보기/);
  assert.equal(q.byHtml({ by: [] }, '판결'), '');
  for (const m of (html + q.nowHtml(x)).matchAll(/data-court="([^"]+)"/g)) assert.ok(laws.courtQuery(m[1])?.date, m[1]);
});
test('a night: the new judgments alone read, what they say of the old added once, as the whole made again says it', async () => {
  put('대법원', '2026-10-08', '2025다20', { refs: `${D}(변경), ${A}`, sign: bench, why: `이와 다른 ${D}은 변경하기로 한다.`, head: '【원심판결】 가상고법 2009. 2. 2. 선고 2008나8 판결\n' });
  save(); writeFileSync(at('files'), git('-c', 'core.quotePath=false', 'ls-files')); writeFileSync(at('new'), py('prec_late.py', '--new', at('files'), at('precq')));
  assert.equal(readFileSync(at('new'), 'utf8').trim().split('\n').length, 1);
  py('prec_later.py', src, at('precq'), at('new')); py('prec_later.py', src, at('precq'), at('new'));
  const q = await shelf();
  assert.equal(await q.nowOf('대법원', '2003다4'), '2025다20으로 변경, 2010다11로 변경');
  assert.deepEqual((await q.laterOf('대법원', '2000다1')).by.map((b) => b.no), ['2025다20', '2011다12', '2009다10']);
  mkdirSync(at('whole')); for (const f of ['m', 'v.json']) symlinkSync(at('precq/' + f), at('whole/' + f)); py('prec_later.py', src, at('whole'));
  for (const f of ['changed.json', ...Array.from({ length: 512 }, (_, i) => `l/${i}.json`)]) assert.equal(readFileSync(at('precq/' + f), 'utf8'), readFileSync(at('whole/' + f), 'utf8'), f);
});
