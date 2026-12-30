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
  writeFileSync(path.join(d, `${court}_${day}_${no}.md`), `---\n사건명: 가상 사건\n사건번호: '${no}'\n법원명: ${court}\n선고일자: '${day}'\n---\n## 판시사항\n가상의 쟁점${points}\n\n## 참조판례\n${refs}\n\n## 판례내용\n${head}【주 문】\n  ${order}\n【이 유】\n  ${why}\n  ${sign}\n`);
};
const ref = (day, no, page = '') => `대법원 ${day.split('-').map((x, i) => Number(x) + (i < 2 ? '. ' : '.')).join('')} 선고 ${no} 판결${page ? `(${page})` : ''}`;
const OLD = [['2001-01-05', '2000다1'], ['2002-02-05', '2001다2'], ['2003-03-05', '2002다3'], ['2004-04-05', '2003다4'], ['2005-05-05', '2004다5'], ['2006-06-05', '2005다6'], ['2007-06-05', '2006다7'], ['2007-07-05', '2006다8'], ['2007-08-05', '2006다19'], ['2007-08-09', '2006다18']];
const [A, B, C, D, E, F, G] = OLD.map(([day, no]) => ref(day, no));

mkdirSync(src); git('init', '-q');
for (let i = 0; i < 1000; i++) put('대법원', `1999-0${1 + i % 9}-1${i % 9}`, `98다${1000 + i}`);
for (const [day, no] of OLD) put('대법원', day, no);
put('가상지방법원', '2008-05-06', '2007가합5'); put('가상고등법원', '2009-01-02', '2008나7', { head: '【제1심판결】 가상지법 2008. 5. 6. 선고 2007가합5, 2007가합6(병합) 판결\n' }); put('가상고등법원', '2009-02-02', '2008나8'); put('가상고등법원', '2009-03-02', '2008나9'); put('가상고등법원', '2009-04-02', '2008나10');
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
// a case sent back once; one whose judgments have no day; lines that cannot be read for certain
const chain = [
  ['가상지방법원', '1990-02-01', '89가합1'], ['가상고등법원', '1991-02-01', '90나1', { head: '【제1심판결】 가상지방법원 1990. 2. 1. 선고 89가합1 판결\n' }],
  ['대법원', '1992-02-01', '91다1', { head: '【원심판결】 가상고등법원 1991.2.1. 선고 90나1 판결\n', order: '원심판결을 파기하고, 사건을 가상고등법원에 환송한다.' }],
  ['가상고등법원', '1993-02-01', '92나1', { head: '【제1심판결】 가상지방법원 1990. 2. 1. 선고 89가합1 판결\n【환송판결】 대법원 1992. 2. 1. 선고 91다1 판결\n' }],
  ['대법원', '1994-02-01', '93다1', { head: '【원심판결】 가상고법 1993. 2. 1. 선고 92나1 판결\n' }],
  ['가상행정법원', '', '2011구단1', { head: '【연관판결】가상고등법원,2012누1,2심-대법원,2013두1,3심\n' }], ['가상고등법원', '', '2012누1', { head: '【연관판결】가상행정법원,2011구단1,1심-대법원,2013두1,3심\n' }],
  ['대법원', '', '2013두1', { head: '【연관판결】가상행정법원,2011구단1,1심-가상고등법원,2012누1,2심\n', order: '상고를 모두 기각한다.' }],
  ['대법원', '1997-02-01', '96다1', { head: '【환송판결】 대법원 1992. 2. 1. 선고 91다1 판결\n' }],
  ['대법원', '1998-02-01', '97다1', { head: '【원심판결】 가상고법 1997. 2. 1. 선고 96나1 판결\n', order: '원고의 상고 중 가상금의 청구에 관한 부분을 각하한다. 원고의 나머지 상고와 피고의 상고를 각 기각한다.' }],
  ['가상고등법원', '1997-02-01', '96나1'],
  ['대법원', '1970-02-01', '69다1', { head: '【원심판결】 제1심 가상민사지방, 제2심 가상고등 1969. 2. 1. 선고 68나1 판결\n' }],
  ['대법원', '1995-02-01', '94다1', { head: '【원심판결】 가상고법 1994. 2. 1. 선고 93나1 판결, 가상고법 1994. 3. 1. 선고 93나2 판결\n' }],
  ['대법원', '1995-03-01', '94다2', { head: '【원심판결】 가상고법 1996. 2. 1. 선고 93나3 판결\n' }],
  ['대법원', '1995-04-01', '94다3', { head: '【원심판결】 가상군사법원에서 한 판결\n' }],
];
for (const x of chain) put(...x);
put('대법원', '2014-02-07', '2013다15', { refs: '대법원 1999. 4. 13. 선고 98다1003, 90001 판결, 대법원 1999. 5. 3. 선고 98다90002 판결' });
put('대법원', '2014-03-07', '2013다16', { why: '대법원 1959. 3. 11. 선고 4291선10 판결 참조. 가상의 근로자는 2013. 9. 10. 55시간10분을 일하고 2013. 12. 3. 21억6천만 원을 받았다.' });
const save = () => { git('add', '-A'); git('commit', '-qm', 'x'); return git('rev-parse', 'HEAD').trim(); };
mkdirSync(at('precq')); py('prec_search.py', src, at('precq'), save()); py('prec_later.py', src, at('precq'));

const laws = await import('./site/shelf/laws.js'), terms = await import('./site/shelf/terms.js');
const shelf = (reach = () => true, more = {}) => loadShelf(new URL('site/shelf/', import.meta.url), ['precq.js', 'later.js'], { ...laws, terms, navigator: { onLine: true },
  store: { get: async () => null, put: async () => {}, keys: async () => [] },
  fetch: async (u) => { const f = at('precq/' + String(u).replace(/^.*\/precq\//, '').replace(/\?.*$/, '')); if (!reach(f)) throw new TypeError('Failed to fetch'); return { ok: existsSync(f), json: async () => JSON.parse(readFileSync(f, 'utf8')) }; }, ...more });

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
  assert.deepEqual(await q.laterOf('대법원', '98다1000'), { now: [], by: [], up: [], rep: '', day: '', first: '' });
});
test('not reached, nothing is said', async () => {
  const q = await shelf((f) => !/changed|\/l\//.test(f));
  assert.deepEqual(await q.laterOf('대법원', '2000다1'), { now: [], by: [], up: [], rep: '', day: '', first: '' });
});
test('the sheet: each is a link its judgment opens by, ten of those citing it and the rest asked for', async () => {
  const q = await shelf(), x = await q.laterOf('대법원', '2000다1');
  assert.match(q.nowHtml(x), /<button [^>]*data-court="대법원 2010-01-07 2009다10"[^>]*>2009다10으로 일부 변경<\/button>/);
  const by = Array.from({ length: 23 }, (_, i) => ({ no: `2020다${i + 1}`, court: '대법원', date: '2021. 1. 2.', enbanc: !i, now: i === 1 ? '2022다9로 변경' : '' }));
  const html = q.byHtml({ by }, '판결');
  assert.match(html.replace(/<[^>]+>/g, ' '), /이 판결을 인용한 판결 +대법원 2021\. 1\. 2\. 선고 2020다1 전원합의체 판결 +대법원 2021\. 1\. 2\. 선고 2020다2 판결 +2022다9로 변경/);
  assert.equal((html.match(/class="cs-rel"/g) || []).length, 10); assert.match(html, /더 보기/);
  assert.equal(q.byHtml({ by: [] }, '판결'), '');
  for (const m of (html + q.nowHtml(x)).matchAll(/data-court="([^"]+)"/g)) assert.ok(laws.courtQuery(m[1])?.date, m[1]);
});
// 1심 › 2심 › 3심 at the head: a court's judgment as the app has it (laws.js, from the small mirror), and its line
const courts = async () => {
  const files = execFileSync('ls', ['-R', src], { encoding: 'utf8' }).match(/^\S+\.md$/gm), prec = {};
  for (const f of files) { const [, , no] = f.slice(0, -3).split('_'); prec[no] = `민사|${f.slice(0, -3)}`; }
  const { partOf, stay } = await import('./site/shelf/cases.js');
  const answer = (body) => ({ ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body });
  const q = await loadShelf(new URL('site/shelf/', import.meta.url), ['precq.js', 'later.js', 'laws.js'], { terms, partOf, stay, api: {}, navigator: { onLine: true }, CSS: { supports: () => true }, document: { createElement: () => ({}) },
    store: { get: async () => null, put: async () => {}, keys: async () => [] },
    fetch: async (u) => { const t = decodeURIComponent(String(u)); if (/\/prec\//.test(t)) return answer(JSON.stringify(prec));
      const f = /\/precq\//.test(t) ? at('precq/' + t.replace(/^.*\/precq\//, '').replace(/\?.*$/, '')) : path.join(src, t.split('/main/')[1] || t.split('/').slice(-3).join('/')); return existsSync(f) ? answer(readFileSync(f, 'utf8')) : { ok: false, status: 404 }; } });
  // → its words, the numbers that open, the one shown
  return async (ref) => {
    const meta = { closest: () => null, after: (x) => { x.parentNode = meta; meta.line = x; } };
    await q.course(meta, await q.courtCase(ref));
    const html = meta.line?.innerHTML || '';
    return [html.replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' '), [...html.matchAll(/<span class="cs-at" data-court="([^"]+)"/g)].map((m) => m[1]), (/<b>(.*?)<\/b>/.exec(html) || ['', ''])[1].replace(/<[^>]+>/g, '').replace(/\u00a0/g, ' ')];
  };
};
test('the course of a case through the courts, as its judgments name each other: each the app has opens', async () => {
  const line = await courts();
  assert.deepEqual(await line('가상고등법원 2008나7'), ['가상지방법원 2008. 5. 6. 2007가합5 › 가상고등법원 2009. 1. 2. 2008나7 › 대법원 2013. 1. 7. 2012다13 상고기각', ['가상지방법원 2008-05-06 2007가합5', '대법원 2013-01-07 2012다13'], '가상고등법원 2009. 1. 2. 2008나7']);
  assert.deepEqual(await line('대법원 2012다13'), ['가상지방법원 2008. 5. 6. 2007가합5 › 가상고등법원 2009. 1. 2. 2008나7 › 대법원 2013. 1. 7. 2012다13 상고기각', ['가상지방법원 2008-05-06 2007가합5', '가상고등법원 2009-01-02 2008나7'], '대법원 2013. 1. 7. 2012다13 상고기각']);
  const all = '가상지방법원 1990. 2. 1. 89가합1 › 가상고등법원 1991. 2. 1. 90나1 › 대법원 1992. 2. 1. 91다1 파기환송 › 가상고등법원 1993. 2. 1. 92나1 › 대법원 1994. 2. 1. 93다1 상고기각';
  assert.equal((await line('대법원 93다1'))[0], all, 'sent back once'); assert.equal((await line('가상고등법원 92나1'))[0], all);
  assert.deepEqual(await line('대법원 96다1'), ['가상지방법원 1990. 2. 1. 89가합1 › 가상고등법원 1991. 2. 1. 90나1 › 대법원 1992. 2. 1. 91다1 파기환송 › … › 대법원 1997. 2. 1. 96다1 상고기각', ['가상지방법원 1990-02-01 89가합1', '가상고등법원 1991-02-01 90나1', '대법원 1992-02-01 91다1'], '대법원 1997. 2. 1. 96다1 상고기각'], 'the one it was sent back to is not named: said so');
  for (const ref of ['가상행정법원 2011구단1', '가상고등법원 2012누1', '대법원 2013두1']) assert.equal((await line(ref))[0], '가상행정법원 2011구단1 › 가상고등법원 2012누1 › 대법원 2013두1 상고기각', 'undated');
});
test('one the app lacks is words only; a line that cannot be read for certain says nothing', async () => {
  const line = await courts();
  assert.deepEqual(await line('대법원 69다1'), ['가상고등법원 1969. 2. 1. 68나1 › 대법원 1970. 2. 1. 69다1 상고기각', [], '대법원 1970. 2. 1. 69다1 상고기각']);
  assert.equal((await line('대법원 94다1'))[0], '', 'two judgments below'); assert.equal((await line('대법원 94다2'))[0], '', 'below it, but of a later day');
  assert.equal((await line('대법원 94다3'))[0], ''); assert.equal((await line('대법원 98다1000'))[0], '');
});
test('what the 대법원 made of the judgment below is the same word from the text as in the index', async () => {
  const line = await courts();
  assert.match((await line('가상고등법원 96나1'))[0], / › 대법원 1998\. 2\. 1\. 97다1 상고기각\(일부 각하\)$/);
  for (const [no, end] of [['2012다16', '파기환송'], ['2012다17', '일부 파기환송'], ['2013다14', '일부 파기환송'], ['97다1', '상고기각(일부 각하)']]) assert.ok((await line(`대법원 ${no}`))[2].endsWith(`${no} ${end}`), no);
});
test('a judgment the collection has not: who cites it, the one it was decided with, and those it may be, each to be pressed', async () => {
  const near = [{ say: '이 번호의 판결은 선고일이 다릅니다.', own: true, list: [{ no: '98다9', court: '대법원', date: '1999. 1. 2.' }] }];
  const offered = async (ref, found = []) => {
    const q = await shelf(undefined, { courtNear: async () => found }), out = { html: '', none: true };
    await q.offer({ isConnected: true, previousElementSibling: { remove() { out.none = false; } }, parentElement: { querySelector: () => null }, insertAdjacentHTML: (_, html) => { out.html = html; } }, ref);
    return [out.none, out.html.replace(/<button [^>]*data-court="([^"]+)"[^>]*>/g, '[$1] ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()];
  };
  const by = '이 판결을 인용한 판결 [대법원 2014-02-07 2013다15] 대법원 2014. 2. 7. 선고 2013다15 판결';
  assert.deepEqual(await offered('대법원 1999-04-13 98다90001'), [false, '함께 선고된 사건의 판결이 있습니다. [대법원 1999-04-13 98다1003] 대법원 1999. 4. 13. 선고 98다1003 판결 ' + by]);
  assert.deepEqual(await offered('대법원 98다90002'), [true, by]);
  assert.deepEqual(await offered('대법원 1999-05-04 98다90002'), [true, ''], 'cited there with another day');
  const lacked = async (no) => (await (await shelf()).laterOf('대법원', no)).by.map((b) => b.no);
  assert.deepEqual([await lacked('55시간10'), await lacked('21억6')], [[], []], 'an amount after a day is no number');
  assert.deepEqual(await lacked('4291선10'), ['2013다16'], 'of a kind of old the collection has none of');
  assert.deepEqual(await offered('대법원 1999-01-03 98다9', near), [false, '이 번호의 판결은 선고일이 다릅니다. [대법원 1999-01-02 98다9] 대법원 1999. 1. 2. 선고 98다9 판결']);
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
