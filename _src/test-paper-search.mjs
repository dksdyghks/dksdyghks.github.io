// 검색 · 논문: what a paper's line, its citation and the lists say, each part of it as shipped, over the published index
// where the index is what matters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart, loadShelf, fakeBox } from './lib-module-harness.mjs';
import { device, indexOf, published } from './lib-kciq.mjs';
import * as papers from './site/shelf/papers.js';
import * as naming from './site/shelf/naming.js';
import * as paperonly from './site/shelf/paperonly.js';
import * as terms from './site/shelf/terms.js';
import { journalPage } from './site/shelf/journal-pages.js';

const shelf = new URL('site/shelf', import.meta.url), source = (name) => readFileSync(new URL('site/shelf/' + name, import.meta.url), 'utf8');
const kciqOn = async (files) => loadPart(shelf, 'kciq.js', { ...device(files).env, paperonly });
// the search as shipped: the index holds `rows`, KCI answers with `kci` ([id, title] each: it says no more), 국회도서관 with `nanet`
const row = (n, title, o = {}) => [`ART9000${String(n).padStart(5, '0')}`, '', o.j ?? 0, o.ym || '202401', o.v ?? '1', o.i ?? '1', o.fp ?? '', o.lp ?? '', '0', o.c ?? '0', o.doi || '', o.a ?? '홍길동', title, o.ab || '', o.kw || ''];
async function searching({ env = {}, rows = [], journals = [['공법연구', '한국공법학회', rows.length]], files = indexOf(rows, { journals }), kci = [], nanet = [], total = nanet.length, when = {} } = {}) {
  const kciq = await kciqOn(files), esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const xml = `<MetaData><outputData><result><total>${kci.length}</total></result>${kci.map(([id, t]) => `<record><articleInfo article-id="${id}"><article-title lang="original">${esc(t)}</article-title></articleInfo></record>`).join('')}</outputData></MetaData>`;
  const api = { kciSearch: async () => { await when.kci; return xml; }, sourceDown: () => false, markSource() {}, isOffline: () => false,
    nanet: async (op, p) => { await (typeof when.nanet === 'function' ? when.nanet(p) : when.nanet); return { result: [{ totalCount: total, searchList: p.pageNo === '1' ? nanet : [] }] }; } };
  const lib = await loadPart(shelf, 'papers.js', { api, naming });
  const pfind = await loadPart(shelf, 'pfind.js', { ...env, api, papers: lib, kciq: { ...kciq, ...(when.respelled ? { respelled: when.respelled } : {}), search: async (...x) => { await (typeof when.idx === 'function' ? when.idx(...x) : when.idx); return kciq.search(...x); } }, naming, terms, paperonly });
  const start = (q, sort = 'rel') => { const f = pfind.feed(q, 'ARTICLE'), v = pfind.view(f, sort, '', []); v.start(); return { f, v }; };
  const ask = async (q, sort) => { const { f, v } = start(q, sort); await Promise.all(v.srcs.map((s) => s.p)); return { f, v }; };
  return { pfind, kciq, start, ask };
}
const until = async (yes) => { for (let i = 0; i < 400 && !yes(); i++) await new Promise((ok) => setTimeout(ok, 5)); assert.ok(yes()); };

test('an issue printed as two books goes by the number both have, however it is written', () => {
  const says = (journal, v, i) => papers.issueText({ journal, v, i });
  for (const i of ['42', '4-2', '4']) assert.equal(says('공법연구', '34', i), '제34집 제4호');
  for (const [v, i, want] of [['5', '21', '제5권 제2호'], ['6', '2-1', '제6권 제2호'], ['7', '2(2)', '제7권 제2호'], ['8', '12', '제8권 제1호'], ['8', '2', '제8권 제2호']]) assert.equal(says('비교형사법연구', v, i), want);
  assert.equal(says('민사법학', '', '391'), '제39-1호');
  // (a monthly's twelfth issue, and a journal long past its forty-second, are what they say)
  assert.equal(says('법조', '51', '12'), '제51권 제12호');
  assert.equal(says('민사법학', '', '42'), '제42호');
  const cited = papers.cite({ kind: 'ARTICLE', authors: ['홍길동'], title: '헌법개정의 방향', journal: '공법연구', publisher: '한국공법학회', year: '2006' }, { volume: '34', issue: '4-2', pages: '49-82' });
  assert.equal(cited, '홍길동, "헌법개정의 방향", 『공법연구』 제34집 제4호, 한국공법학회, 2006, 49-82면.');
});

test('the published index: every issue of the two journals stands beside its neighbours', async () => {
  const { search, article } = await kciqOn();
  assert.equal((await article('ART001016041')).i, '4');
  // (KCI adds a paper to an old issue now and then: counts here and below are what there is at least)
  for (const [journal, most, moved] of [['공법연구\u0001한국공법학회', 5, 32], ['비교형사법연구\u0001한국비교형사법학회', 4, 170]]) {
    const { rows } = await search('', { journal, size: 3000 });
    assert.ok(rows.length > 1000);
    assert.deepEqual(rows.filter((r) => Number(r.i) > most).map((r) => [r.v, r.i]), []);
    const two = rows.filter((r) => ['공법연구 34 4', '비교형사법연구 5 2', '비교형사법연구 6 2', '비교형사법연구 7 2', '비교형사법연구 8 1'].includes([r.journal, r.v, r.i].join(' ')));
    assert.ok(two.length >= moved, `${two.length}`);
  }
});

test('a journal numbered by issue alone is cited by its running number, with the part of an issue in parts', async () => {
  const says = (journal, v, i, y) => papers.issueText({ journal, v, i, y });
  for (const [j, v, i, want, y] of [['저스티스', '206', '1', '제206-1호'], ['저스티스', '134', '3', '제134-3호'], ['민사법학', '63', '2', '제63-2호'], ['저스티스', '190', '', '제190호'], ['저스티스', '', '100', '제100호'], ['저스티스', '26', '2', '제26권 제2호', '1993'], ['저스티스', '18', '', '제18권', '1985'],
    ['사법', '1', '78', '제78호'], ['사법', '1', '1', '제1호'], ['선거연구', '1', '25', '제25호'],   // (volume 1 throughout: the issue is the running number)
    ['민사법학', '55', '1', '제55호'],                                                              // (제55호 has one part at KCI and no other)
    ['교정연구', '69', '69', '제69호'], ['국제법무연구', '129', '129', '제129호'], ['교정연구', '26', '1', '제26권 제1호'], ['법조', '12', '12', '제12권 제12호'],
    ['교정연구', '63', '', '제63호', '2014'], ['교정연구', '26', '', '제26호', '2005'], ['교정연구', '26', '', '제26권', '2016'], ['교정연구', '30', '', '제30권'], ['국제법무연구', '124', '', '제124호'], ['국제법무연구', '', '4', '제4호']]) assert.equal(says(j, v, i, y), want, [j, v, i, y].join(' '));
  // over the published index: no two issues of such a journal go by one label, and none by the part alone
  const { search } = await kciqOn();
  for (const journal of ['저스티스\u0001한국법학원', '민사법학\u0001한국민사법학회', '사법\u0001사법발전재단']) {
    const { rows } = await search('', { journal, size: 3000 }), at = new Map();
    for (const r of rows) { const t = papers.issueText(r); at.set(t, (at.get(t) || new Set()).add(r.v + '/' + r.i)); }
    assert.deepEqual([...at].filter(([t, l]) => l.size > 1 || (/^제[123]호$/.test(t) && !journal.startsWith('사법') && !l.has(t[1] + '/'))), []);
  }
});

test('a line the shelf holds from before is cited by the right number', async () => {
  const S = { info: {}, index: { files: [], folders: [] }, prefs: {} };
  const { citeOf } = await loadShelf(shelf, 'app-paper-info.js', { S, naming, citedY: { old: [] }, isDoc: () => false, stem: (n) => n.replace(/\.pdf$/, '') }, { swapDeclared: true });
  const cited = (journal, issue, date, o = {}) => /』 ?(.*?), /.exec(citeOf({ id: 'a', name: '홍길동_권력분립.pdf', paper: { journal, issue, society: '한국법학원', date }, ...o }))?.[1];
  for (const [j, was, date, want] of [['저스티스', '제1호', '2025-02', '제206-1호'], ['저스티스', '제3호', '2013-02-28', '제134-3호'], ['저스티스', '제2호', '2021', '제182-2호'], ['민사법학', '제2호', '2013-06', '제63-2호'], ['민사법학', '제1호', '2011-09', '제55호'],
    ['민사법학', '제391호', '2007-12', '제39-1호'], ['공법연구', '제34집 제42호', '2006-06', '제34집 제4호'], ['비교형사법연구', '제8권 제12호', '2006-07', '제8권 제1호'], ['교정연구', '제69권 제69호', '2015-12', '제69호'], ['교정연구', '제63권', '2014-06', '제63호'], ['국제법무연구', '제124권', '2015-08', '제124호']]) {
    assert.equal(cited(j, was, date), want, [j, was, date].join(' '));
    assert.equal(cited(j, was, date, { paperLock: true }), want);
  }
  // (nothing else is touched, and nothing is guessed: two issues of 2011 came out in parts)
  for (const [j, t, date] of [['저스티스', '제1호', '1957-01'], ['저스티스', '제190호', '2022-06'], ['저스티스', '통권 제150호', '2015-10'], ['민사법학', '제1호', '2011'], ['민사법학', '제1호', ''], ['행정법연구', '제1호', '2013-02'], ['공법연구', '제34집 제4호', '2006-06'], ['법조', '제12권 제12호', '1963-12'], ['교정연구', '제26권 제1호', '2016-03'], ['교정연구', '제26권', '2016-03'], ['교정연구', '제30권', '2020'], ['교정연구', '제26권', ''], ['경쟁법연구', '제54권', '2026-09']]) assert.equal(cited(j, t, date), t);
});

test('a name printed with its letters apart is written as one word', async () => {
  const { v, f } = await (await searching({ rows: [row(1, '가명정보의 처리', { a: '홍 길 동·남궁 길동·洪 吉 童' })] })).ask('가명정보');
  assert.deepEqual(v.next(1, () => false)[0].a, ['홍길동', '남궁 길동', '洪吉童']);
  assert.equal(f.pool.recs.length, 1);
});

test('a title is shown without its footnote marks and with its middle dots, and a real question mark or a broken letter stays', async () => {
  const same = ['누구를 위한 규제인가?', '왜 국가인가?—권력의 근거', '中？사법의 비교', '？재판의 거부？의 의미', '제3조 1) 및 2)의 해석(제1항 2) 포함)', '규제와 5·18', 'A*B 분쟁', '洪？의 禮經', '재량의 위？어 한계', '홍길동？은 누구인가'];
  const wrong = [['국가배상과 책임의 배분*', '국가배상과 책임의 배분'], ['2022. 3. 24. 판결*을 중심으로', '2022. 3. 24. 판결을 중심으로'], ['과징금의 문제점47) - 요건을 중심으로', '과징금의 문제점 - 요건을 중심으로'], ['조례의 한계 25)', '조례의 한계'],
    ['국가배상？손실보상의 비교', '국가배상·손실보상의 비교'], ['표현의 자유* ** : 집회', '표현의 자유 : 집회'], ['한？미 협정과 제？개정의 연혁', '한·미 협정과 제·개정의 연혁']];
  for (const [t, want] of [...same.map((t) => [t, t]), ...wrong]) assert.equal(naming.plainTitle(t), want);
  // (a subtitle is closed with the dash it was opened with; which of two opened it cannot be told)
  for (const [t, want] of [['가상 제도의 연구 – 판례를 중심으로 -', '가상 제도의 연구 – 판례를 중심으로 –'], ['가상 제도의 연구 - 판례를 중심으로―', '가상 제도의 연구 - 판례를 중심으로-'],
    ...['가상 제도의 연구 - 판례를 중심으로 -', '가상 제도 - 연구 – 판례 -', '가상 제도의 연구 - 판례를 중심으로', 'State–Market Relations -'].map((t) => [t, t])]) assert.equal(naming.plainTitle(t), want);
  const { v } = await (await searching({ rows: wrong.map(([t], i) => row(i + 1, '규제 ' + t)) })).ask('규제');
  assert.deepEqual(v.next(9).map((r) => r.t).sort(), wrong.map(([, t]) => papers.tidyTitle('규제 ' + t)).sort());
});

test('a paper of no known year is of none of the years asked', async () => {
  const { search, inScope } = await kciqOn(indexOf([row(1, '재량행위의 통제', { ym: '200503' }), row(2, '재량행위의 왜곡', { ym: '0' }), row(3, '재량행위의 한계', { ym: '201503' })]));
  const found = async (o) => (await search('재량행위', { size: 9, ...o })).rows.map((r) => Number(r.id.slice(-1))).sort();
  assert.deepEqual([await found({}), await found({ y0: 2000, y1: 2009 }), await found({ y0: 2010 })], [[1, 2, 3], [1], [3]]);
  assert.deepEqual([{ y: '2005' }, { y: '' }, { y: '2015' }].map((r) => inScope({ y0: 2000, y1: 2009 }, r)), [true, false, false]);
});

test("a month's paper says whose 법학연구 it is", async () => {
  const months = [['법학논총', '법학연구소', '1738-6233'], ['법학연구', '법학연구원', '1226-8879'], ['법학연구', '법학연구소', ''], ['경희법학', '법학연구소', '1598-2335'], ['공법연구', '한국공법학회', '1225-4444']];
  const rows = months.map(([j, p, sn], i) => ({ id: 'ART90000000' + i, t: '권한의 배분*', a: ['洪 吉 童'], j, p, sn, y: '2026', m: '11', v: '3', i: '1' }));
  const { kciNew, kciRow } = await loadShelf(shelf, 'app-kci.js', { papers, naming, matchingFile: () => null, paperShortcut: () => '', fetch: async () => ({ ok: true, json: async () => rows }) });
  const line = (html) => /<span[^>]*>(.*?)<\/span>/.exec(html)[1].replace(/<[^>]+>/g, '|');
  assert.deepEqual((await kciNew()).map((x) => line(kciRow(x, {}))), ['법학논총 · 전남대학교 법학연구소', '법학연구 · 연세대학교 법학연구원', '법학연구', '경희법학', '공법연구'].map((j, i) => `|洪吉童|||${j} ${papers.issueText({ journal: months[i][0], v: '3', i: '1', y: '2026' }).replace(' ', '\u00a0')}\u00a0·\u00a02026.\u00a011.`));
  assert.equal((await kciNew())[0].t, '권한의 배분');
  assert.match(kciRow({ ...rows[0], ab: '권한을 나누는 까닭을 본다.' }, {}, { snip: true }), /권한을 나누는 까닭/); assert.equal(kciRow({ ...rows[0], ab: '.' }, {}, { snip: true }), kciRow(rows[0], {}, { snip: true }));
  // (the other names several houses print, in their Chinese letters too; one of its own keeps its short line)
  const house = [['判例硏究', '가상판례연구회'], ['法學論集', '청주대학교 법학연구소'], ['법학논집', '법학연구소'], ['비교법학', '가상대학교'], ['논문집', '가상대학교'], ['행정판례연구', '가상판례연구회']];
  assert.deepEqual(house.map((x) => naming.houseOf(...x)), ['가상판례연구회', '청주대학교 법학연구소', '이화여자대학교 법학연구소', '가상대학교', '가상대학교', '']);
});

test('a journal is found by its former name too', async () => {
  const { search } = await kciqOn(indexOf([row(1, '투자협정의 해석'), row(2, '권력분립의 의의', { j: 1 })], { journals: [['국제법무연구', '법무부', 1], ['공법연구', '한국공법학회', 1]] }));
  for (const q of ['국제법무연구', '통상법률', '통상 법률']) assert.deepEqual((await search(q)).rows.map((r) => r.id), ['ART900000001'], q);
});

test('an issue is found by the label it is cited by', async () => {
  const { search, recordScope } = await kciqOn();
  const found = async (q, n, ...issues) => {
    const s = recordScope(q), { total, rows } = await search(s.q, { sort: 'new', vol: s.vol, iss: s.iss, size: 100 });
    assert.ok(total >= n, `${q} ${total}`);
    assert.deepEqual([...new Set(rows.map(papers.issueText))].sort(), issues, q);
  };
  for (const [q, ...want] of [['민사법학 제39-1호', 14, '제39-1호'], ['민사법학 39-1', 14, '제39-1호'], ['공법연구 제34집 제4호', 32, '제34집 제4호'], ['공법연구 제34집 제4-2호', 32, '제34집 제4호'], ['공법연구 34-4', 32, '제34집 제4호']]) await found(q, ...want);
  // (저스티스 제206호: both its parts; 제1호: the first of 1957 — no first part of another)
  for (const [q, ...want] of [['저스티스 제206-1호', 10, '제206-1호'], ['저스티스 206-1', 10, '제206-1호'], ['저스티스 통권 제206호', 18, '제206-1호', '제206-2호'], ['저스티스 제1호', 5, '제1권'], ['저스티스 제26권 제2호', 10, '제26권 제2호'], ['저스티스 제190호', 8, '제190호'],
    ['민사법학 63-2', 10, '제63-2호'], ['민사법학 제39호', 21, '제39-1호', '제39-2호'], ['민사법학 제55호', 13, '제55호'], ['선거연구 제25호', 5, '제25호'], ['헌법학연구 28(4)', 22, '제28권 제4호']]) await found(q, ...want);
  assert.equal(recordScope('헌법 제21-2호'), null);
  // (pasted from a footnote: what follows the issue — the publisher, the date, the pages — is no word asked for)
  for (const [q, ...want] of [['공법연구 제45집 제3호, 2017, 245면', '공법연구', '45', '3'], ['공법연구 제45집 제3호(2017), 245-260면', '공법연구', '45', '3'], ['공법연구 제45집 제3호, 한국공법학회, 2017. 2, 245면 이하', '공법연구', '45', '3'], ['행정법연구 71호 211면', '행정법연구', '', '71']]) {
    const s = recordScope(q); assert.deepEqual([s.q, s.vol || '', s.iss || ''], want, q);
  }
  // (a year between a journal's name and the words)
  const asked = (q) => { const { q: words, year, y0, y1 } = recordScope(q) || {}; return [words, y0 ? [y0, y1].join('–') : year]; };
  assert.deepEqual(['공법연구 2010 손실보상', '공법연구 2010-2015 기본권 제한', '공법연구 2023헌나8 결정', '손실보상 2010 기준'].map(asked), [['공법연구 손실보상', '2010'], ['공법연구 기본권 제한', '2010–2015'], [undefined, undefined], [undefined, undefined]]);
});

test('a citation says whose institute the publisher is, in the sheet, for 국회도서관 and on the shelf', async () => {
  const { kciCite } = await loadShelf(shelf, ['app-kci.js', 'app-paper-sheet.js'], { papers, naming }, { expose: ['kciCite'] });
  const x = { t: '미필적 고의에 관한 연구', a: ['홍길동'], journal: '경희법학', publisher: '법학연구소', y: '2026', v: '61', i: '2', fp: '191', lp: '239' };
  assert.equal(kciCite(x), '홍길동, "미필적 고의에 관한 연구", 『경희법학』 제61권 제2호, 경희대학교 법학연구소, 2026, 191-239면.');
  assert.match(kciCite({ ...x, lp: '120' }), /2026, 191면\.$/);   // (KCI's last page before its first)
  assert.equal(papers.cite({ kind: 'ARTICLE', authors: x.a, title: x.t, journal: '고려법학', publisher: '법학연구원', year: '2026' }, { issue: '1' }), '홍길동, "미필적 고의에 관한 연구", 『고려법학』 제1호, 고려대학교 법학연구원, 2026.');
  const S = { info: {}, index: { files: [], folders: [] }, prefs: {} };
  const { citeOf } = await loadShelf(shelf, 'app-paper-info.js', { S, naming, citedY: { old: [] }, isDoc: () => false, stem: (n) => n.replace(/\.pdf$/, '') }, { swapDeclared: true });
  assert.equal(citeOf({ id: 'a', name: '홍길동_미필적 고의에 관한 연구.pdf', paper: { journal: '경희법학', issue: '제61권 제2호', society: '법학연구소', date: '2026-05' } }), '홍길동, "미필적 고의에 관한 연구", 『경희법학』 제61권 제2호, 경희대학교 법학연구소, 2026. 5.');
  // (volumes older than the body that prints them now name none)
  for (const [journal, publisher, y, said] of [['서울대학교 법학', '법학연구소', '1966', '2호, 1966,'], ['서울대학교 법학', '', '1961', '2호, 1961,'], ['서울대학교 법학', '법학연구소', '1967', '2호, 서울대학교 법학연구소, 1967,'],
    ['Journal of Korean Law', '아시아태평양법연구소', '2009', 'No. 2, 2009,'], ['Journal of Korean Law', '아시아태평양법연구소', '2010', 'No. 2, 서울대학교 아시아태평양법연구소, 2010,']]) assert.ok(kciCite({ ...x, journal, publisher, y }).endsWith(said + ' 191-239면.'), kciCite({ ...x, journal, publisher, y }));
  // (a name many universities share, and a publisher that names itself, are as KCI gives them — less 사단법인, which no citation prints)
  for (const [j, p] of [['법학연구', '법학연구소'], ['법학논총', '법학연구원'], ['법학연구', '연세대학교 법학연구원'], ['공법연구', '한국공법학회'], ['비교사법', '한국사법학회'], ['법조', '법조협회'], ['경희법학', '']]) assert.equal(naming.publisherOf(j, p), p);
  for (const p of ['사단법인 법조협회', '(사)법조협회', '사) 법조협회']) assert.equal(naming.publisherOf('법조', p), '법조협회');
});

test('a paper copied from the shelf is cited letter for letter as the search cites it', async () => {
  const S = { info: {}, index: { files: [], folders: [] }, prefs: {} }, copied = [], refs = await import('./site/shelf/refs.js'), biblio = await import('./site/shelf/biblio.js');
  const { kciCite } = await loadShelf(shelf, ['app-kci.js', 'app-paper-sheet.js'], { papers, naming }, { expose: ['kciCite'] });
  const { citeCopy, recordOf, restOf } = await loadShelf(shelf, ['app-paper-info.js', 'kci-match.js'], { S, naming, papers, biblio, kciq: { search: async () => null }, citedY: {}, isDoc: () => false, stem: (n) => n.replace(/\.pdf$/, ''),
    copyText: (t) => copied.push(t), citeReady: async () => refs }, { swapDeclared: true });
  const x = { journal: '행정법연구', publisher: '행정법이론실무학회', y: '2020', m: '11', v: '63', i: '', fp: '65', lp: '88', a: ['홍길동'], t: '가상 제도의 연구 - 판례를 중심으로 -' };
  for (const more of [{}, { a: ['홍길동', '김가상'] }, { a: ['홍길동', '김가상', '이가상'] }, { a: ['홍길동', '김가상', '이가상', '박가상', '최가상'], t: '가상 제도의 "연구"' }, { m: '' }, { a: [] },
    { journal: '법조', publisher: '사단법인 법조협회', v: '71', i: '5' }, { journal: '비교사법', publisher: '한국사법학회', v: '30', i: '1' }, { journal: '경희법학', publisher: '법학연구소', v: '61', i: '2' },
    { publisher: '' }, { lp: '65' }, { journal: 'Journal of East Asia and International Law', publisher: '이준국제법연구원', v: '13', i: '1' }, { journal: '항공우주정책 ·법학회지', publisher: '한국항공우주정책·법학회', v: '41', i: '1' }]) {
    const row = { ...x, ...more }, rec = await recordOf({ row, by: 'number' }), name = rec.name || rec.title;
    await citeCopy([{ id: 'a', name: name + '.pdf', paper: rec.line, ...restOf(row, name) }]);
    assert.equal(copied.pop(), kciCite(row));
  }
  assert.match(kciCite({ ...x, journal: '항공우주정책 ·법학회지' }), /『항공우주정책·법학회지』/);   // (the space is KCI's slip)
});

test('no journal of the index is cited under an institute alone, but for those whose university is not known', () => {
  const bare = /^(?:부설)?[가-힣]*연구[소원]$|^공익인권법센터$/, left = new Set();
  // (a journal keeps its place in the list: one KCI brings later comes after these, and holds up no night's index)
  for (const [journal, publisher, count] of JSON.parse(published('index.json')).journals.slice(0, 207)) {
    const said = naming.publisherOf(journal, publisher);
    if (!publisher.replace('⋅', '·').endsWith(said)) assert.match(said, /대학교 /, journal);
    else if (count && bare.test(publisher) && naming.nameless(publisher)) left.add(journal);
  }
  const known = ['IP & Data 法', 'The Journal of Law & IP', '법학논총', '법학연구', '인권법의 이론과 실제', '지적재산&정보법연구'];
  assert.deepEqual([...left].filter((j) => !known.includes(j)), []);
});

test("a paper KCI alone brings has its author, journal, issue and year from the index's record of its number", async () => {
  const rows = Array.from({ length: 25 }, (_, k) => row(k + 1, '중대범죄수사청 ' + (k + 1), { ym: `${2026 - k}01`, v: String(60 - k) }));
  const { ask } = await searching({ rows, kci: [['ART900000025', '중대범죄수사청 25'], ['ART900000099', '중대범죄수사청 안보수사에 관한 연구']] });
  const { v } = await ask('중대범죄수사청'), found = (id) => v.f.pool.recs.find((r) => r.kci === id);
  assert.equal(v.srcs.find((s) => s.base === 'idx').page, 1);   // (the index's first page of twenty does not reach it)
  assert.deepEqual([found('ART900000025').a.join(), found('ART900000025').journal, found('ART900000025').v, found('ART900000025').y], ['홍길동', '공법연구', '36', '2002']);
  assert.deepEqual([found('ART900000099').a.length, found('ART900000099').journal], [0, undefined]);   // (one the index lacks: nothing made up)
});

test("a paper KCI alone brings comes with the index's record of it, however late, and never as another's paper of its title", async () => {
  const at = indexOf([row(1, '인공지능과 법', { a: '김갑동' }), row(2, '인공지능과 법의 과제')], { base: 1 }), long = '인공지능과 법의 지배에 관한 비교법적 연구';
  const nanet = [['인공지능과 법', '1999'], [long, '2020']].map(([title, pubYear], i) => ({ lodID: 'N' + i, divFlag: 'ARTICLE', title, pubYear, authorList: [{ name: '홍길동' }], journal: { title: '가상논집' }, publisher: '가상학회' }));
  let come; const slow = new Promise((ok) => { come = ok; });
  const { start } = await searching({ files: (name) => (name === 'ids.bin' ? slow.then(() => at(name)) : at(name)), nanet, kci: [['ART900000001', '인공지능과 법'], ['ART900000098', long], ['ART900000099', '인공지능과 법']] });
  const { f } = start('인공지능과 법'), says = () => f.pool.recs.map((r) => [r.kci || '', r.a.join(), r.y || '', papers.clean(r.t)].join(' ')).sort();
  await until(() => f.pool.recs.length > 2);
  await new Promise((ok) => setTimeout(ok, 1700));
  assert.deepEqual(says().filter((t) => !/ 2024 /.test(t)), [' 홍길동 1999 인공지능과 법', ' 홍길동 2020 ' + long]);
  come(); await until(() => f.pool.recs.some((r) => r.kci === 'ART900000099'));
  // (one whose number the index lacks stands alone too, unless its title is long enough to be one paper's)
  assert.deepEqual(says(), [' 홍길동 1999 인공지능과 법', 'ART900000001 김갑동 2024 인공지능과 법', 'ART900000002 홍길동 2024 인공지능과 법의 과제', 'ART900000098 홍길동 2020 ' + long, 'ART900000099   인공지능과 법']);
});

test("the index's file of a paper that never comes keeps no paper of KCI's off the list", async () => {
  const { start } = await searching({ files: () => new Promise(() => {}), kci: [['ART900000001', '중대범죄수사청 안보수사에 관한 연구'], ['ART900000002', '중대범죄수사청의 권한']] });
  const { f } = start('중대범죄수사청');
  await new Promise((ok) => setTimeout(ok, 4000)); await until(() => f.pool.recs.length);
  assert.deepEqual(f.pool.recs.map((r) => [r.kci, r.t, r.a.length]), [['ART900000001', '중대범죄수사청 안보수사에 관한 연구', 0], ['ART900000002', '중대범죄수사청의 권한', 0]]);
});

test('a copied citation says what it is without', async () => {
  const said = [], sheets = [], { box, $, get } = fakeBox(), whole = { id: 'ART900000001', t: '검찰의 역할', a: ['홍길동'], journal: '공법연구', publisher: '한국공법학회', y: '2024', v: '52', i: '3', fp: '69', lp: '90' };
  Object.assign(box, { isConnected: true });
  const { kciSheet } = await loadShelf(shelf, ['app-kci.js', 'app-paper-sheet.js'], { papers, naming, kciq: { issueKey: (r) => [r.v || '', r.i || '', r.y || ''].join('|') }, journalPage, fileKinds: () => '', $, sheet: (html) => { sheets.push(html); return box; }, copyText: (t, note = '') => said.push([t, note]), S: { index: { files: [] }, info: {} }, liveFiles: () => [], kci: { artiIdOf: () => '', oaiRecord: async () => null },
    store: { get: async () => null, put: async () => {} }, pfind: { kciParse: () => ({ rows: [] }) }, api: { kciSearch: async () => ({}) }, titleHtml: (t) => t, rid: () => 'r', uiGet: (k, d) => d, favXk: () => '', favKey: () => '', favOf: () => '', I: {} });
  for (const x of [whole, { ...whole, a: [], journal: '', publisher: '', y: '', v: '', i: '' }, { ...whole, v: '', i: '' }, { ...whole, fp: '', lp: '' }]) { kciSheet(x); get('.cs-copy').onclick(); }
  assert.deepEqual(said, [['홍길동, "검찰의 역할", 『공법연구』 제52집 제3호, 한국공법학회, 2024, 69-90면.', ''], ['"검찰의 역할", 69-90면.', '저자·학술지·권호·연도 없음'], ['홍길동, "검찰의 역할", 『공법연구』, 한국공법학회, 2024, 69-90면.', '권호 없음'],
    ['홍길동, "검찰의 역할", 『공법연구』 제52집 제3호, 한국공법학회, 2024.', '면수 없음']]);
  assert.deepEqual(sheets.map((h) => (/pp-partial">(.*?)</.exec(h) || [])[1]), [undefined, '저자·학술지·권호·연도 미상 · 원문에서 확인한 뒤 쓰세요', '권호 미상 · 원문에서 확인한 뒤 쓰세요', '면수 미상 · 원문에서 확인한 뒤 쓰세요']);
  // (국회도서관's record knows no volume or issue; a thesis has none to miss)
  const p = { kind: 'ARTICLE', authors: ['홍길동'], title: '검찰의 역할', journal: '공법연구', publisher: '한국공법학회', year: '2024' };
  // (a translation whose record names the translator alone: its author is still to be seen)
  kciSheet({ ...whole, a: ['성춘향(역)'] }); assert.match(sheets.at(-1), />저자 미상 · 원문에서 확인한 뒤 쓰세요</); kciSheet({ ...whole, a: ['Hans Muster', '성춘향(역)'] }); assert.doesNotMatch(sheets.at(-1), /미상/);
  assert.match(sheets[0], /class="pp-jn cs-jn"[^>]*data-ji="52\|3\|2024">제52집 제3호<\/button>/); assert.doesNotMatch(sheets[1] + sheets[2], /data-ji/);   // (the sheet leads to the paper's issue)
  assert.deepEqual([papers.citeOf(p, null).lack, papers.citeOf(p, { volume: '52', issue: '3' }).lack, papers.citeOf(p, { volume: '52', issue: '3', pages: '69-90' }).lack, papers.citeOf({ ...p, kind: 'THESIS' }).lack || ''], ['권호·면수 없음', '면수 없음', '', '']);
});

// how many papers the list makes of an index record and 국회도서관's own of it, whichever comes first
const twoCatalogues = async () => {
  const lib = await loadPart(shelf, 'papers.js', { api: {}, naming }, { expose: ['shape'] });
  const { newPool, partOf } = await loadPart(shelf, 'pfind.js', { api: {}, papers: lib, kciq: {}, naming, terms, paperonly });
  let n = 0;
  const kciOf = ([t, journal, publisher, o = {}]) => partOf.idx({ id: 'ART9' + String(++n).padStart(8, '0'), t, a: [o.a || '홍길동'].flat(), journal, publisher, y: o.y || '2024', m: '6', v: '12', i: '1', fp: '1', lp: '30', c: 0, ab: '', kw: [] });
  const libOf = ([title, j, p, l = {}]) => partOf.nanet(lib.shape({ lodID: String(++n), divFlag: 'ARTICLE', title, pubYear: l.y || '2024', authorList: [l.a || '홍길동'].flat().map((name) => ({ name })), journal: { title: j }, publisher: p }));
  const poolOf = (l) => { const pool = newPool(); for (const x of l) pool.add({ ...x }, 0); return pool.recs; };
  return Object.assign((k, [title, j, p, l]) => {
    const kci = kciOf(k), nanet = libOf([title, j || k[1], p || k[2], l]);
    return [[kci, nanet], [nanet, kci]].map(poolOf);
  }, { kciOf, libOf, poolOf });
};

const LONG = '지방의회의 자율권과 그 한계에 관한 비교법적 연구 및 시사점';
test('one paper two catalogues write differently is one row, with the fuller record', async () => {
  const of = await twoCatalogues(), T = '지방의회의 자율권과 그 한계에 관한 연구';
  for (const [kci, lib] of [
    [[T, '법조', '사단법인 법조협회'], [T, '', '법조협회']], [[T, '행정판례연구', '한국행정판례연구회'], [T, '', '박영사']], [[T, '형사법의 신동향', '대검찰청'], [T, '', '대검찰청 검찰미래기획단']],
    [[T + '-자율권을 중심으로*', '국가법연구', '사단법인 한국국가법학회'], [T + ' :자율권을 중심으로', '', '한국국가법학회']],
    [['집회․시위의 자유와 사전신고제', '공법연구', '한국공법학회'], ['집회ㆍ시위의 自由와 事前申告制']],
    [['<논평> ' + T, '법과사회', '법과사회이론학회'], [T + ' <논평>']],
    [[T, '법학연구', '부산대학교 법학연구소'], [T, '法學硏究 : 釜山大學校 法學硏究所', '釜山大學校 法科大學·法學硏究所']], [[T, '법학논총', '국민대학교 법학연구소'], [T, '', '국민대학교출판부']],
    [[T, '법조', '사단법인 법조협회'], [T, '법조-최신판례분석', '법조협회']],
    [[T, '건설법연구', '건설법연구회'], [T, '건설법연', '건설법연구회']],
    [[T, '동아법학', '법학연구소'], [T + ' :예산안 심의를 소재로', '', '동아대학교 법학연구소']],
    [[T + ' - 예산안 심의를 소재로 -', '행정판례연구', '한국행정판례연구회'], [T + ' :대상판결: 대법원 2023. 6. 29. 선고 2022두12345 판결', '', '박영사']],
    [['過徵金賦課處分의 裁量權 統制', '행정판례연구', '한국행정판례연구회'], ['過微金賦課處分의 裁量權 統制', '', '박영사']], [['국가기관상호간의 권한쟁의에 관한 연구', '공법연구', '한국공법학회'], ['국가기간상호간의 권한쟁의에 관한 연구']],
    [[T + '(Ⅱ)', '공법연구', '한국공법학회'], [T + ' (II)']],
    [['자율권과 권한쟁의심판에 대한 평석', '동아법학', '법학연구소'], ['자율권과 권한쟁의심판1)에 대한 평석', '', '동아대학교 법학연구소']], [['N2O 배출규제의 법적 과제', '환경법연구', '한국환경법학회'], ['N₂O 배출규제의 법적 과제']],
    [['국가배상책임의 요건 재론', '행정법연구', '행정법이론실무학회'], ['국가배상책임(國家賠償責任)의 요건(要件) 재론(再論) :과실(過失)을 중심으로']],
    [[T + '(대상판결: 대법원 2023. 6. 29. 선고 2022두12345 판결)', '행정판례연구', '한국행정판례연구회'], [T, '', '박영사']],
    [[T + ' - 대법원 판례를 중심으로 -', '공법연구', '한국공법학회'], [T + ' :대법원의 판례를 중심으로']],
    [[T + ' - 지방자치법의 유추적용 가능성 - 대법원 2023. 6. 29. 선고 2022두12345 판결 -', '공법연구', '한국공법학회'], [T + ' :대법원 2023. 6. 29. 선고 2022두12345 판결']],
    [['지방의회 자율권의 한계', '공법연구', '한국공법학회'], ['지방의회 자율권의 한계에 관한 연구']], [['지방의회 자율권의 한계 - 예산안을 중심으로 -', '공법연구', '한국공법학회'], ['지방의회 자율권의 한계에 대한 고찰 :예산안을 중심으로']],
    [[T + ' ― 대법원 2023.6.29. 2022두12345를 계기로 ―', '공법연구', '한국공법학회'], [T + ' :대법원 2023. 6. 29. 선고 2022두12345 판결을 계기로']],
    [['게재논문 분석을 통해 본 연구동향', '교정연구', '한국교정학회'], ['교정연구 게재논문 분석을 통해 본 연구동향']],
    [[T, '원광법학', '법학연구소'], [T, '법학연구', '원광대학교 법학연구소']],
    [[LONG, '법학연구', '연세대학교 법학연구원'], [LONG, '', '경상국립대학교 법학연구소']], [[LONG, '공법연구', '한국공법학회', { y: '2025' }], [LONG]],
  ]) for (const recs of of(kci, lib)) {
    assert.equal(recs.length, 1, kci[0] + ' / ' + lib[0]);
    assert.deepEqual([recs[0].t, recs[0].journal, recs[0].publisher, recs[0].v, recs[0].fp], [kci[0].replace(/\*$/, ''), kci[1], kci[2], '12', '1']);
  }
});

test('one paper with its authors in another order, or the first by another spelling of the name, is one row', async () => {
  const of = await twoCatalogues(), J = ['행정법연구', '행정법이론실무학회'], three = ['김갑동', '이을순', '박병정'];
  const one = (recs) => assert.equal(recs.length, 1), two = (recs) => assert.equal(recs.length, 2);
  of(['행정판례의 이론적 조명(1) : 총론 편', ...J, { a: three }], ['행정판례의 이론적 조명.1,총론 편', '', '', { a: [three[2], three[0], three[1]] }]).forEach(one);
  of(['위법수집증거의 배제범위', ...J, { a: '류갑동' }], ['위법수집증거의 배제범위', '', '', { a: '유갑동' }]).forEach(one);
  of(['위법수집증거의 배제범위', ...J, { a: '류갑동' }], ['위법수집증거의 배제범위', '', '', { a: '유을순' }]).forEach(two);
  of(['위법수집증거의 배제범위', ...J, { a: '류갑동' }], ['위법수집증거의 배제범위', '', '', { a: '유갑동', y: '2023' }]).forEach(two);
  of(['위법수집증거의 배제범위', ...J, { a: '류갑동' }], ['위법수집증거의 배제범위', '중앙법학', '중앙법학회', { a: '유갑동' }]).forEach(two);
});

test('the parts of a series, and like titles that are not one, stay papers of their own', async () => {
  const of = await twoCatalogues(), T = '지방의회의 자율권과 그 한계에 관한 연구';
  const parts = [['(상)', '(하)'], ['(上)', '(下)'], ['', '(하)'], ['', 'Ⅱ'], ['(Ⅰ)', '(Ⅱ)'], ['(I)', '(Ⅱ)'], [' ①', ' ②'], ['(1)', '(2)'], ['1', '10'], ['(甲)', '(乙)'], [' A', ' B'], [' 제1부', ' 제2부'], [' 전편', ' 후편'], ['', '(속)'], ['(제76호)', '(제77호)'], ['', '(공법연구 제39호)'],
    ['(2007 상반기)', ''], [' - 예산안을 중심으로 -', ' - 예산안을 중심으로 (하) -'], [' - 제1 -', ' - 제10 -'], [' - 총칙을 중심으로 -', ' - 각칙을 중심으로 -'], [' - 2023년을 중심으로 -', ' - 2024년을 중심으로 -'],
    [' - 대법원 2023. 6. 29. 선고 2022두12345 판결을 계기로 -', ' - 대법원 2023. 6. 29. 선고 2022두54321 판결을 계기로 -'], [' - 2022두12345 판결의 평석(상) -', ' - 2022두12345 판결의 평석(하) -'], [' - 형법 제20조를 중심으로 -', ' - 형법 제20조의2를 중심으로 -'], [' - 독일의 판례를 중심으로 -', ' - 제2부 독일의 판례를 중심으로 -'], [' - 독일 판례를 중심으로 -', ' - 미국 판례를 중심으로 -']];
  for (const [a, b] of parts) for (const recs of of([T + a, '공법연구', '한국공법학회'], [T + b])) assert.equal(recs.length, 2, a + ' / ' + b);
  for (const [kci, lib] of [
    [['미국 헌법이론의 초기 수용', '공법연구', '한국공법학회'], ['영국 헌법이론의 초기 수용']], [['개정법률안의 해석: 각칙을 중심으로', '공법연구', '한국공법학회'], ['개정법률안의 해석: 총칙을 중심으로']],
    [[T, '법학연구', '연세대학교 법학연구원'], [T, '', '경상국립대학교 법학연구소']], [['국가기관상호간의 권한쟁의에 관한 연구', '공법연구', '한국공법학회'], ['국가기간상호간의 권한쟁의에 관한 연구', '행정판례연구', '박영사']], [[T, '법제연구', '한국법제연구원'], [T, '법제', '법제처']], [[T, '건설법연구', '건설법연구회'], [T, '건설법연', '건설법연구회', { a: '김갑동' }]], [[T, '공법연구', '한국공법학회'], [T, '행정판례연구', '박영사']],
    [[T, '법조', '사단법인 법조협회'], [T, '', '법조협회', { a: '김갑동' }]], [[T, '법조', '사단법인 법조협회'], [T, '', '법조협회', { y: '2025' }]],
    [[LONG, '공법연구', '한국공법학회', { y: '2026' }], [LONG]], [[LONG, '공법연구', '한국공법학회', { y: '2025' }], [LONG, '행정판례연구', '박영사']], [[LONG, '법학연구', '연세대학교 법학연구원'], [LONG, '', '경상국립대학교 법학연구소', { a: '김갑동' }]],
    [[T, '인권과 정의', '대한변호사협회'], [T, '대한변협신문', '대한변호사협회']], [['지방의회 자율권의 한계', '공법연구', '한국공법학회'], ['지방의회 자율권의 한계에 관한 연구', '행정판례연구', '박영사']],
    [['지방의회 자율권의 한계', '공법연구', '한국공법학회'], ['지방의회 자율권의 한계에 관한 연구(Ⅱ)']],
  ]) for (const recs of of(kci, lib)) assert.equal(recs.length, 2, kci.join() + ' / ' + lib.join());
});

test("of two papers it could be, the library's record goes to the one with its own title and year", async () => {
  const { kciOf, libOf, poolOf } = await twoCatalogues(), at = ['공법연구', '한국공법학회'], S1 = LONG + ' - 대법원 판례를 중심으로 -', S2 = LONG + ' - 대법원의 판례를 중심으로 -';
  for (const [a, b, lib] of [
    [kciOf([LONG, ...at]), kciOf([LONG, ...at, { y: '2025' }]), libOf([LONG, ...at, { y: '2025' }])],
    [kciOf([S1, ...at]), kciOf([S2, ...at]), libOf([S2, ...at])], [kciOf([LONG, ...at]), kciOf([S2, ...at]), libOf([S2, ...at])],
  ]) for (const l of [[a, b, lib], [b, a, lib], [b, lib, a]]) {
    const recs = poolOf(l);
    assert.deepEqual([recs.length, recs.find((r) => r.parts.nanet).kci], [2, b.kci]);
  }
  // (a paper the library has twice, its authors under two numbers, its journal's name in two ways)
  const twice = (x, y, j = at, k = at, t = LONG) => { const l = [[x, j], [y, k]].map(([ids, of]) => { const p = libOf([t, ...of]); return { ...p, a: ['홍길동', '김갑동'], raw: { ...p.raw, ids: { 홍길동: ids[0], 김갑동: ids[1] } } }; }); return [l, [...l].reverse()].map((x) => poolOf(x).length).join(); };
  const A = ['A1', 'B1'], B = ['A2', 'B2'], sea = (j) => [j, '한국바다학회'];
  assert.deepEqual([twice(A, ['A1', 'B2']), twice(A, B), twice(A, B, sea('바다경영론집'), sea('바다경영논집')), twice(A, B, sea('바다경영연구 특별호'), sea('바다경영연구'))], ['1,1', '1,1', '1,1', '1,1']);
  assert.deepEqual([twice(A, B, at, ['', '']), twice(A, B, at, ['행정판례연구', '박영사']), twice(A, B, sea('바다경영론집'), sea('바다경영논집'), '바다 경영의 과제'), twice(A, B, sea('바다경영연구'), sea('바다소식지'))], ['2,2', '2,2', '2,2', '2,2']);
});

test("국회도서관's word for the kind of piece is no part of its title", async () => {
  const { shape } = await loadPart(shelf, 'papers.js', { api: {}, naming }, { expose: ['shape'] }), of = (title) => shape({ lodID: '1', divFlag: 'ARTICLE', title, journal: { title: '바다 : 한국해양학회지' } });
  assert.equal(of('지방의회의 자율권 <논평>').title, '지방의회의 자율권');
  assert.equal(of('기로에 선 자율권 :<자율권의 역설>의 서평을 겸하여').title, '기로에 선 자율권 - 자율권의 역설의 서평을 겸하여 -');
  assert.equal(of('지방의회의 자율권').journal, '바다 : 한국해양학회지');
});

// 전체's section of papers as it stands: each row by its title, the line over the similar ones as itself
async function section(found, { few = 5, free = () => true, reads = () => {} } = {}) {
  const parts = [], cut = (h) => h.match(/<(\w+)[^>]*>[^<]*<\/\1>/g) || [], seen = { links: 0 };
  const at = { isConnected: true, classList: { add() {} }, set innerHTML(h) { parts.splice(0, parts.length, ...cut(h)); }, insertAdjacentHTML: (w, h) => parts.push(...cut(h)) };
  const node = (p) => ({ p, getBoundingClientRect: () => ({ top: 0, bottom: p.length, height: p.length }), replaceWith: (x) => parts.splice(parts.indexOf(p), 1, x.p), remove: () => parts.splice(parts.indexOf(p), 1),
    insertAdjacentHTML: (w, h) => parts.splice(parts.indexOf(p), 0, ...cut(h)), get nextElementSibling() { return parts[parts.indexOf(p) + 1] || null; } });
  const $ = (sel, root) => {
    if (sel === '.content') return { getBoundingClientRect: () => ({ top: 0, bottom: 900 }) };
    if (root.p) return root.p.includes('pp-by') || null;
    const p = parts.find((x) => x.includes(sel === '.pp-div' ? '"pp-div"' : sel.slice(1, -1))); return p ? node(p) : null;
  };
  const { papersInto } = await loadShelf(shelf, 'app-find-all.js', { $, el: (tag, cls, html) => ({ firstElementChild: node(html) }), S: { index: { files: [] } }, esc: (t) => t, paperAsk: async () => { await new Promise((ok) => setTimeout(ok, 5)); seen.come = true; return found; }, ppSearchHidden: () => false, shelfTitles: () => new Map(), ppWhyNone: () => '', noIndex: () => false, keepAnchor: (c, fn) => fn(),
    paperLinks: () => { seen.links++; assert.equal(seen.come, true, 'the long list waits for the papers'); }, ppRow: (r) => `<b data-row="${r.n}"${r.a.length ? ' class="pp-by"' : ''}>${r.t}${r.c ? ' ' + r.c : ''}</b>` }, { expose: ['papersInto'] });
  await papersInto(at, found.f.q, { live: () => true, free, count() {}, few, reads });
  return { seen, raw: () => parts, rows: () => parts.map((p) => p.replace(/<[^>]+>/g, '')) };
}
const LINE = '여기부터 비슷한 논문';

test('전체 fills its papers with similar ones under their line, and asks where each can be read', async () => {
  const rows = [row(1, '가상조합 해산명령의 요건'), row(2, '가상조합에 대한 해산명령과 비례원칙'), ...[3, 4, 5, 6, 7].map((n) => row(n, '가상조합의 설립과 운영 ' + n))];
  const { ask } = await searching({ rows }), found = await ask('가상조합 해산명령');
  await until(() => found.v.avail().length > 4);
  const { rows: at, seen } = await section(found);
  assert.equal(seen.links, 1);
  assert.deepEqual([at().slice(0, 2).sort(), at()[2], at().length], [['가상조합 해산명령의 요건', '가상조합에 대한 해산명령과 비례원칙'], LINE, 6]);
});

test('전체: what was asked for, come after the similar ones, goes above their line and the last of them gives way', async () => {
  const held = (n) => ({ lodID: 'N' + n, divFlag: 'ARTICLE', title: '가상조합 해산명령의 요건 ' + n, pubYear: '2020', authorList: [{ name: '김갑동' }], journal: { title: '공법연구' }, publisher: '한국공법학회' });
  const rows = [1, 2, 3, 4, 5, 6, 7].map((n) => row(n, '가상조합의 설립과 운영 ' + n));
  for (const free of [true, false]) {   // (false: what stands under the section is being read)
    let come; const { start } = await searching({ rows, nanet: [held(1), held(2)], when: { nanet: new Promise((ok) => { come = ok; }) } }), found = start('가상조합 해산명령');
    await until(() => found.v.avail().length > 4);
    const { rows: at } = await section(found, { free: () => free }), first = at();
    assert.deepEqual([first[0], first.length], [LINE, 6]);
    come(); await until(() => found.v.srcs.every((s) => s.state !== 'busy'));
    assert.deepEqual(at(), free ? ['가상조합 해산명령의 요건 1', '가상조합 해산명령의 요건 2', ...first.slice(0, 4)] : first);
  }
});

test('전체: a row drawn from a title alone is filled in when its author and journal come', async () => {
  let come; const { start } = await searching({ kci: [['ART900000001', '가상조합 해산명령의 요건']], nanet: [{ lodID: 'N1', divFlag: 'ARTICLE', title: '가상조합 해산명령의 요건', pubYear: '2020', authorList: [{ name: '김갑동' }], journal: { title: '공법연구' }, publisher: '한국공법학회' }], when: { nanet: new Promise((ok) => { come = ok; }) } });
  const found = start('가상조합 해산명령');
  await until(() => found.v.avail().length);
  const { raw } = await section(found);
  assert.doesNotMatch(raw()[0], /pp-by/);
  come(); await until(() => /pp-by/.test(raw()[0]));
});

test("a journal's issues stand in their order, months known or not, and only a real gap is called one", async () => {
  // [year and month, volume, number], as the index keeps them: newest first, an unknown month last of its year
  const of = async (list) => {
    const rows = [...list].sort((a, b) => b[0] - a[0]).flatMap(([ym, v, i], k) => [1, 2].map((n) => row(k * 2 + n, `가상의 연구 ${v} ${i} ${n}`, { ym: String(ym), v: String(v), i: String(i) })));
    const { issues, search } = await kciqOn(indexOf(rows, { journals: [['공법연구', '한국공법학회', rows.length]] })), journal = '공법연구\u0001한국공법학회', got = await issues(journal);
    // (the list a page at a time, under the same heads)
    const paged = []; for (let page = 1; page * 3 < rows.length + 3; page++) paged.push(...(await search('', { sort: 'issue', journal, page, size: 3, papers: true })).rows.map((r) => r.v + '/' + r.i));
    assert.deepEqual(paged, got.issues.flatMap((g) => [g.vol + '/' + g.no, g.vol + '/' + g.no]));
    return got;
  };
  const told = (got) => got.issues.map((g) => g.vol + '/' + g.no + (g.gapAfter ? ' …' : '')).join(' ');
  const quarterly = (y, v) => [1, 2, 3, 4].map((n) => [y * 100 + 3 * n, v, n]);
  const a = await of([[202600, 26, 3], [202603, 26, 1], [202600, 26, 2], ...quarterly(2025, 25)]);
  assert.equal(told(a), '26/3 26/2 26/1 25/4 25/3 25/2 25/1'); assert.deepEqual([a.from, a.to, a.gaps], ['2025. 3.', '2026.', 0]);
  // (a volume of five once, a year of three issues, a volume closed early for the next to begin in January: none is missing)
  assert.equal((await of([...quarterly(2025, 25), [202412, 24, 3], [202408, 24, 2], [202404, 24, 1], ...quarterly(2023, 23), [202312, 23, 5], ...quarterly(2022, 22)])).gaps, 0);
  assert.equal((await of([[202504, 25, 2], [202501, 25, 1], [202410, 24, 3], [202407, 24, 2], [202404, 24, 1], [202401, 23, 4], [202310, 23, 3], [202307, 23, 2], [202304, 23, 1]])).gaps, 0);
  // (one not gathered, inside a volume, at its beginning or at its end, is)
  assert.equal(told(await of([[202609, 26, 3], [202603, 26, 1], [202512, 25, 4], [202509, 25, 3], [202506, 25, 2], [202412, 24, 4]])), '26/3 … 26/1 25/4 25/3 25/2 … 24/4');
  assert.equal(told(await of([[202603, 26, 1], ...quarterly(2025, 25), ...quarterly(2024, 24).slice(0, 3), ...quarterly(2023, 23)])), '26/1 25/4 25/3 25/2 25/1 … 24/3 24/2 24/1 23/4 23/3 23/2 23/1');
  // (a journal asked for without its publisher, as an old paper's sheet does, is the one journal of that name; of two of a name neither is taken for the other)
  const kept = await kciqOn(indexOf([row(1, '가상의 연구'), row(2, '가상의 제도', { j: 1 }), row(3, '가상의 판례', { j: 2 })], { journals: [['공법연구', '한국공법학회', 1], ['가상법학', '가상학회', 1], ['가상법학', '다른학회', 1], ['공법연구', '공법연구소', 0]] }));
  assert.deepEqual(await Promise.all(['공법연구\u0001', '공법연구\u0001한국공법학회', '공법연구\u0001다른학회', '가상법학\u0001', '가상법학\u0001다른학회'].map(async (j) => (await kept.issues(j)).count)), [1, 1, 0, 0, 1]);
  // (two numbers printed as one issue, and one outside the numbers: neither leaves a gap)
  assert.equal(told(await of([[198600, 27, 4], [198600, 27, '2-3'], [198600, 27, 1], [198500, 26, '3-4'], [198500, 26, '1-2']])), '27/4 27/2-3 27/1 26/3-4 26/1-2');
  assert.equal(told(await of([[197200, 13, 1], [197200, 12, 2], [197200, '', ''], [196900, 12, 1]])), '13/1 12/2 / 12/1');
  assert.equal(told(await of([[198600, 27, 4], [198600, 27, '1-2']])), '27/4 … 27/1-2');
  // (numbered by issue alone, one issue printed in two parts, the number given where the volume goes, or in both places)
  assert.equal(told(await of([[202600, '', 113], [202611, '', 114], [202605, '', 112], [202511, '', 110]])), '/114 /113 /112 … /110');
  assert.equal(told(await of([[200803, '', 40], [200712, '', '39-1'], [200712, '', '39-2'], [200709, '', 38]])), '/40 /39-2 /39-1 /38');
  assert.equal(told(await of([[201608, '', 130], [201606, 129, 129], [201604, 128, 128], [201508, 124, ''], [201506, 123, '']])), '/130 129/129 128/128 … 124/ 123/');
  assert.equal(told(await of([[199000, 3, 1], [198900, 2, 2], [198900, 2, 1], [198800, 1, 1]])), '3/1 2/2 2/1 1/1');   // (the second issue of the second volume)
});

test('a paper from before the KCI numbers is one row however short its title, and has its text where the app knows a free page of it', async () => {
  const old = (n, title, o) => Object.assign(row(n, title, o), { 0: '', ...(o.free ? { 8: '1' } : {}) });
  const rows = [old(1, '환경권', { ym: '199600', fp: '1', free: true }), old(2, '환경권', { ym: '199600', fp: '1', a: '홍길순' }), old(3, '환경권', { ym: '199400', fp: '1' }), row(4, '환경권의 한계')];
  const { kciq, pfind, ask } = await searching({ rows }), { v } = await ask('환경권');
  while (v.relax() || v.srcs.some((s) => s.state === 'busy')) await Promise.all(v.srcs.map((s) => s.p));
  assert.deepEqual(v.next(9).map((r) => [r.t, r.a[0], r.y].join(' ')).sort(), ['환경권 홍길동 1994', '환경권 홍길동 1996', '환경권 홍길순 1996', '환경권의 한계 홍길동 2024']);
  // (the same rows asked for once more, as a page of similar papers or a second wording brings them)
  const pool = pfind.newPool();
  for (let n = 0; n < 2; n++) for (const x of (await kciq.search('환경권', { size: 9 })).rows) pool.add(pfind.partOf.idx(x));
  assert.equal(pool.recs.length, 4);
  const { rows: open } = await kciq.search('환경권', { size: 9, open: {} });
  assert.deepEqual(open.map((r) => [r.t, r.y, r.open, r.free]), [['환경권', '1996', false, true]]);   // (never said to be KCI's own)
  const v2 = pfind.view(pfind.feed('환경권', 'ARTICLE'), 'rel', '', [], { open: {} }); v2.start(); await v2.settle(4000);
  assert.deepEqual(v2.next(9).map((r) => [r.t, !!r.open]), [['환경권', false]]);
});

test("a scholar written in Hangul letters is a subject before he is an author; a Korean name is a person", async () => {
  const rows = [row(1, '정치신학의 번역', { a: '카를 슈미트', ym: '202401' }), row(2, '카를 슈미트의 헌법이론', { a: '홍길동', ym: '200101' }), row(3, '홍길동의 법사상', { a: '김갑동', ym: '202401' }), row(4, '재량의 한계', { a: '홍길동', ym: '199901' })];
  const of = async (q) => { const { v } = await searching({ rows }).then((s) => s.ask(q)); await v.settle(4000); return v.next(9).map((r) => r.t); };
  assert.equal((await of('카를 슈미트'))[0], '카를 슈미트의 헌법이론');
  assert.equal((await of('홍길동')).at(-1), '홍길동의 법사상');
});

test('the words a question only asks with are not looked for', async () => {
  const { kciq, pfind, ask } = await searching({ files: published });
  for (const [q, want] of [['조례로 벌칙을 정할 수 있는가', '조례로 벌칙을'], ['행정청은 확약을 철회할 수 있는지 여부', '행정청은 확약을 철회'], ['헌법재판소 결정에 대한 재심이 허용되는지', '헌법재판소 결정에 재심이'], ['공무원에게 구상권을 행사할 수 없는가', '공무원에게 구상권을'],
    ['형사책임의 승계 여부', '형사책임의 승계'], ['확약을 撤回할 수 있는가', '확약을 撤回'],
    // (a term that has such a word, a question of two words and one of nothing else stay as they are typed)
    ...['하자 있는 행정행위의 치유', '특허를 받을 수 있는 권리', '위헌 여부', '여부', '공유물 분할', '관할'].map((q) => [q, q])]) assert.equal(kciq.asked(q).join(' '), want);
  // over the published index: what the question is about comes first, and a title of these words is still found by it
  const of = async (q, n) => { const { v } = await ask(q); while (v.relax() || v.srcs.some((s) => s.state === 'busy')) await Promise.all(v.srcs.map((s) => s.p)); return { v, rows: v.next(n) }; };
  for (const r of (await of('조례로 벌칙을 정할 수 있는가', 2)).rows) assert.match(r.t, /조례.*벌칙/);
  for (const r of (await of('재판의 전제성이 인정되는지 여부', 5)).rows) assert.match(r.t, /전제성/);
  assert.equal((await of('“특허를 받을 수 있는 권리”에 관한 연구', 1)).rows[0].t, '“특허를 받을 수 있는 권리”에 관한 연구');
  // no paper has both: first those on what few papers say (확약), not on what a thousand do (과실)
  const { rows } = await of('과실 확약', 20);
  assert.deepEqual([rows.length, rows.every((r) => /확약/.test([r.t, r.ab, ...(r.kw || [])].join()))], [20, true]);
  const q = '사실의 불고지가 취소 사유에 해당하는지 여부', sc = pfind.scorer(q), p = (t, y) => sc({ t, y, a: [], kw: [], journal: '가상법학', ab: '' });
  assert.ok(p(q + ' - 가상의 판결을 소재로 -', '2005') > p('사실의 불고지와 취소 사유', '2026'));
});

test('what is on the question itself first: a word of the title before letters across two words, the title before its subtitle, and of many alike those much cited', async () => {
  const { kciq, pfind } = await searching(), of = (q) => { const sc = pfind.scorer(q); return (t, y, c = 0) => sc({ t, y, c, a: [], kw: [], journal: '가상법학', ab: '' }); };
  const fraud = of('사기'); assert.ok(fraud('사기의 고의', '1999') > fraud('재량권 심사 기준의 정비', '2026')); assert.ok(fraud('컴퓨터사기의 기수', '1999') > fraud('재량권 심사 기준의 정비', '2026'));
  for (const q of ['비례의 원칙', '비례원칙']) { const p = of(q); assert.ok(p('비례의 원칙과 그 한계', '2012') > p('가상 규제의 위헌성 - 비례의 원칙을 중심으로 -', '2026'), q); assert.ok(p('비례의 원칙과 그 한계', '2010', 200) > p('비례의 원칙과 그 심사', '2026', 0), q); }
  const equal = of('평등의 원칙'); assert.equal(equal('평등원칙과 그 심사', '2012'), equal('평등의 원칙과 심사', '2012')); assert.ok(equal('평등원칙과 그 심사', '2012') > equal('불평등원칙과 그 심사', '2012'));   // (one word or two)
  assert.deepEqual(['행정지도', '행정지도의', '심사강도', '준강도의', '신뢰도'].map(kciq.bare), ['행정지도', '행정지도', '심사강도', '준강도', '신뢰도']);   // (도 ends more words than it follows)
});
test('a case asked with a subject: the papers of both first, then those on the subject where few have the case', async () => {
  const of = async (l) => {
    const { ask } = await searching({ files: indexOf(l) }), { v } = await ask('양심적 병역거부 대법원 2016도10912');
    while (v.relax() || v.srcs.some((s) => s.state === 'busy')) await Promise.all(v.srcs.map((s) => s.p));
    return { line: v.countLine(), rows: v.next(20).map((r) => [r.t, v.label(v.g(r))]) };
  };
  const held = (n) => Array.from({ length: n }, (_, k) => row(k + 1, `양심적 병역거부의 정당한 사유 ${'abcdef'[k].repeat(3)}`, { ab: '대법원 2016도10912 판결을 다룬다.' })), near = row(11, '양심적 병역거부와 대체복무'), other = row(12, '병역의무의 이행');
  const few = await of([near, other, ...held(2)]);
  assert.deepEqual(few.rows.map(([t, l]) => [t.slice(0, 13), l]), [['양심적 병역거부의 정당한', ''], ['양심적 병역거부의 정당한', ''], ['양심적 병역거부와 대체복', '여기부터 비슷한 논문']]);
  assert.equal(few.line, '2편 · 비슷한 논문 1편');
  assert.equal((await of([near, other, ...held(5)])).rows.length, 5);
});

// n papers on 가명정보, a month apart from 2026. 12. back; every third says it in its abstract alone
const monthly = (n) => Array.from({ length: n }, (_, k) => row(k + 1, (k % 3 ? '가명정보의 처리와 그 한계 ' : '통계 작성의 법적 근거 ') + 'abcdefghijklmnopqrstuvwxyz'[k % 26].repeat(3 + (k / 26 | 0)), { ym: String(2026 - (k / 12 | 0)) + String(12 - k % 12).padStart(2, '0'), i: String(k + 1), ab: k % 3 ? '' : '가명정보를 다룬다.' }));
const fromLibrary = (n, title, pubYear) => ({ lodID: String(n), divFlag: 'ARTICLE', title, pubYear, authorList: [{ name: '김갑동' }], journal: { title: '가상법학' }, publisher: '가상법학회' });

test('최신 is one order by date, over 더 보기 too', async () => {
  const { ask } = await searching({ rows: monthly(50), nanet: [fromLibrary(1, '가명정보와 옛 법제', '2010'), fromLibrary(2, '가명정보의 해석', '2024'), fromLibrary(3, '가명정보 논의의 시작', '')] });
  const { v } = await ask('가명정보', 'new'), when = (r) => (Number(r.y) || 0) * 100 + (Number(r.m) || 0), all = v.next(20), first = all.map(when);
  assert.deepEqual([first.length, first[0], first[19]], [20, 202612, 202505]);   // (nothing the library has from before these comes with them)
  for (let k = 0; k < 4; k++) all.push(...await v.more(20));
  assert.equal(all.length, 53);
  assert.deepEqual(all.map(when), all.map(when).sort((a, b) => b - a));
  assert.deepEqual([...new Set(all.map((r) => v.label(v.g(r))))], ['']);
  assert.deepEqual([all.find((r) => r.t === '가명정보의 해석').y, all.at(-1).t], ['2024', '가명정보 논의의 시작']);
});

test('by date, a paper that comes too late for its place is told above the list and never put under an older one', async () => {
  let libIn; const when = { nanet: new Promise((ok) => { libIn = ok; }) }, year = (l) => l.map((r) => r.y).join(' ');
  const { start } = await searching({ rows: [row(1, '가명정보의 처리', { ym: '202206' }), row(2, '가명정보의 결합', { ym: '202106' })], when,
    nanet: [fromLibrary(1, '가명정보의 해석', '2025'), fromLibrary(2, '가명정보의 이용', '2010'), fromLibrary(3, '가명정보의 의의', '2024')] });
  const { v } = start('가명정보', 'new'); await until(() => v.srcs.find((s) => s.base === 'idx').state === 'ok');
  const seen = [year(v.next(20))]; libIn(); await until(() => v.srcs.find((s) => s.base === 'nanet').state === 'ok');
  seen.push(year(v.peek(20)), year(v.next(18)), year(v.under(v.avail())), year(await v.more(20)));   // (and nothing is lost: 더 보기 puts them in their places)
  assert.deepEqual(seen, ['2022 2021', '2025 2024 2010', '2010', '', '2025 2024']);
  assert.equal(year(v.shown), '2025 2024 2022 2021 2010');
  assert.match(source('app-papers-find.js'), /if \(!got\.v\.shown\.length\) got\.calm = ppCalm\(cols\);/);
});

test('an order pressed is drawn anew each time, one reached by going back as it was left', async () => {
  let libIn; const when = { nanet: new Promise((ok) => { libIn = ok; }) }, years = (v) => v.shown.map((r) => r.y).join(' ');
  const { pfind, kciq } = await searching({ rows: [row(1, '가명정보의 처리', { ym: '202206' })], when, nanet: [fromLibrary(1, '가명정보의 해석', '2025'), fromLibrary(2, '가명정보의 이용', '2010')] });
  const said = [], screen = await loadShelf(shelf, 'app-papers-find.js', { pfind, kciq, naming, research: {}, shared: { fgUntil: 0 }, S: {}, liveFiles: () => [], kciHiddenReady: async () => {}, kciHidden: () => false, KH: {}, history: { state: { nav: {} } },
    stepping: () => false, navNow: () => ({}), isNarrow: () => false, noteScroll() {}, nav: (how) => said.push(how) }, { expose: ['ppGo', 'ppHow'], replace: { renderPapers: () => said.push(screen.ppHow) } });
  const ask = (how) => screen.paperAsk('가명정보', () => true, { sort: 'new', how }), { v } = await ask('push');
  v.next(20); libIn(); await until(() => v.srcs.find((s) => s.base === 'nanet').state === 'ok');
  v.next(18); assert.equal(years(v), '2022 2010'); assert.equal(v.ordered(), true);
  await ask(''); assert.equal(years(v), '2022 2010');
  await ask('view'); v.next(20); assert.equal(years(v), '2025 2022 2010');
  v.shown.reverse(); assert.equal(v.ordered(), false);
  screen.ppGo({}); assert.deepEqual([said, screen.ppHow], [['view', 'view'], '']);
});

// 논문 with the one box of the head: what is typed in it, and what is asked for it
async function boxed(env, opts) {
  const node = () => ({ dataset: {}, classList: { add() {}, toggle() {} }, querySelector: () => null, addEventListener() {}, children: [] }), nodes = {}, inp = { ...node(), value: '', on: {}, parentElement: {}, blur() { document.activeElement = null; }, addEventListener(t, f) { this.on[t] = f; } };
  const document = { activeElement: inp, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
  const screen = await loadShelf(shelf, ['app-papers-find.js', 'app-head.js', 'app-steps.js'], { S: { view: { kind: 'papers' }, nar: null }, I: {}, $: (sel) => (sel === '.bar .find input' ? inp : (nodes[sel] ||= node())), document, imeWhole: naming.imeWhole, IME_PAUSE: naming.IME_PAUSE,
    paint() {}, setAttr() {}, narrow: () => false, names: { show() {}, hide() {}, key: () => false }, remember() {}, kciq: { doiInput: () => '', anew: async () => {} }, navigator: { onLine: true }, noteScroll() {}, nav() {}, isSrc: () => true, setAsked() {}, narrowedTo: () => ({}), isNarrow: () => false, history: { state: {} }, ...env }, opts);
  screen.headOn(); screen.srcHead();
  const type = (value) => { inp.value = value; inp.on.input({}); }, enter = (value) => { inp.value = value; inp.on.keydown({ key: 'Enter', currentTarget: inp, preventDefault() {} }); };
  return { screen, inp, node, type, enter };
}
test("the index's own files are on their way from the first letter typed in 전체 or 논문, of nothing else and not for an empty box", async () => {
  for (const [kind, want] of [['all', 2], ['papers', 2], ['cases', 0], ['law', 0]]) {
    let woken = 0; const { type } = await boxed({ S: { view: { kind }, nar: null }, lawQ: () => '', askLaw() {}, kciq: { doiInput: () => '', warm: () => { woken++; } } }, { replace: { renderPapers() {} } });
    type(''); assert.equal(woken, 0); type('선ㄱ'); type('선거'); assert.equal(woken, want, kind);
  }
});
test('a syllable begun and taken back after a pause: the question the box says again is asked', async () => {
  const S = { view: { kind: 'papers' }, nar: null }, asked = [], body = {}, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)); let turn = 0;
  const { screen, inp, node, type } = await boxed({ S }, { expose: ['paperResults'], replace: { ppCountHtml: () => '', ppNarHtml: () => '', ppBarHtml: () => '', ppNarrowed: async () => ({}), ppCalm: () => null, ppPaint: (...x) => { body.innerHTML = x[3]; }, paperAsk: async (q) => { asked.push(q); return { v: { shown: [1] } }; },
    renderPapers: () => { const t = ++turn; return screen.paperResults(node(), node(), Object.assign(body, node()), S.pq, () => t === turn); } } });
  type('가명정보 '); await sleep(450);
  inp.on.compositionstart({}); type('가명정보 ㄱ'); await sleep(800);
  assert.deepEqual(asked, []);
  type('가명정보 '); inp.on.compositionend({}); await sleep(800);
  assert.deepEqual([asked, body.innerHTML], [['가명정보'], '가명정보']);
  inp.on.compositionstart({}); type('가명정보법'); await sleep(450); assert.equal(asked.length, 1, 'the syllable may still grow');
  await sleep(300); assert.equal(asked.at(-1), '가명정보법', 'left open, but whole'); inp.on.compositionend({}); await sleep(450); assert.equal(asked.length, 2, 'asked once');
});
test("words typed on a journal's page are asked of that journal, through to Enter, and those after it of every journal", async () => {
  const S = { view: { kind: 'papers' }, nar: null }, asked = [], history = { state: {} };
  const { screen, enter, ...box } = await boxed({ S, history, pfind: { facetName: (n, p) => (n === '법학논총' ? (p ? n + '\u0001' + p : '') : n) }, kciq: { doiInput: () => '', journalLike: (w) => /연구$|논총$/.test(w) }, nav: (how) => { history.state = { typed: how === 'typing' }; } },
    { expose: ['openJournal'], replace: { renderPapers: () => asked.push([S.pjv || S.pq, S.pj || ''].map((x) => x.replace(/\u0001/g, '/'))) } });
  const type = async (value) => { box.type(value); await new Promise((ok) => setTimeout(ok, 400)); };
  screen.openJournal('공법연구', '한국공법학회', '2010'); assert.equal(S.pq, '공법연구');
  await type('손실'); await type('손실보상'); enter('손실보상'); enter('집회의 자유');
  screen.openJournal('공법연구', '한국공법학회'); enter('공법연구 손실보상');
  screen.openJournal('법학논총', '가상대학교'); enter('법학논총 손실보상'); screen.openJournal('법학논총', '가상대학교'); enter('행정법연구 손실보상');
  assert.deepEqual(asked, [['공법연구/한국공법학회/2010', ''], ['손실', '공법연구'], ['손실보상', '공법연구'], ['손실보상', '공법연구'], ['집회의 자유', ''],
    ['공법연구/한국공법학회', ''], ['공법연구 손실보상', ''], ['법학논총/가상대학교', ''], ['법학논총 손실보상', '법학논총/가상대학교'], ['법학논총/가상대학교', ''], ['행정법연구 손실보상', '']]);
});
test("a paper's address pasted in the box is asked at once, by the paper's own number, which stands in the box from then on", async () => {
  const S = { view: { kind: 'papers' }, nar: null }, asked = [], { inp, enter } = await boxed({ S }, { replace: { renderPapers: () => asked.push(S.pq) } }), url = 'https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiView.kci?sereArticleSearchBean.artiId=ART900000001';
  inp.value = url; inp.on.input({ inputType: 'insertFromPaste' }); await new Promise((ok) => setTimeout(ok, 20)); assert.deepEqual([asked, inp.value], [['ART900000001'], 'ART900000001']);
  enter(''); enter(url); assert.deepEqual([asked.at(-1), inp.value], ['ART900000001', 'ART900000001']);
});

test('a quotation mark typed before its words asks nothing and leaves the first screen', async () => {
  const S = { view: { kind: 'papers' }, nar: null }, seen = [], body = { dataset: {}, isConnected: true }, page = { querySelector: () => ({}) };
  const { renderPapers, paperAsk } = await loadShelf(shelf, 'app-papers-find.js', { S, $: (sel) => (sel === '.pp-body' ? body : {}), research: {}, store: { del: async () => {} }, document: {},
    kciq: { journals: async () => { seen.push('asked'); return []; }, doiInput: () => '' }, kciHiddenReady: async () => { seen.push('asked'); }, downNote() {}, setAsked: (c, q) => seen.push('head ' + q), searchHome: (c, kind) => { c.innerHTML = kind; }, paperLinks() {}, narrowedTo: () => ({}), isStep: () => false },
  { expose: ['renderPapers'], replace: { paperResults: () => seen.push('listed') } });
  for (const q of ['"', '…', '「', '']) { S.pq = q; await renderPapers(page); assert.equal(body.innerHTML, 'papers'); assert.equal(await paperAsk(q, () => true), null); }
  assert.deepEqual(seen, ['head ', 'head ', 'head ', 'head ']);
  S.pq = '"형'; await renderPapers(page); assert.deepEqual(seen.slice(4), ['listed']);
});

test('더 보기 shows the page this device has without waiting for KCI', async () => {
  const kci = monthly(12).map((r) => [r[0], r[12]]);
  for (const [n, want] of [[45, 20], [35, 15]]) {   // (a whole page; what is left, when only KCI is still out)
    const when = {}, { ask } = await searching({ rows: monthly(n), kci, when }), { v } = await ask('가명정보');
    assert.equal(v.next(20).length, 20);
    let late; when.kci = new Promise((ok) => { late = ok; });
    const t0 = Date.now(), add = await v.more(20, null, 1500);
    assert.equal(add.length, want); assert.ok(Date.now() - t0 < 1200, `${Date.now() - t0} ms`);
    late();
  }
});

test('similar papers fill a short page while KCI is still out, and 더 보기 goes on with them', async () => {
  const rows = [row(0, '가명정보 결합기관의 책임'), ...Array.from({ length: 45 }, (_, n) => row(n + 1, `가명정보의 보호 ${n + 1}`))];
  let late; const { start } = await searching({ rows, kci: [['ART900099999', '결합기관이 보관하는 가명정보']], when: { kci: new Promise((ok) => { late = ok; }) } }), { v } = start('가명정보 결합기관');
  await until(() => v.avail().length >= 20);
  const first = v.next(20);
  assert.deepEqual([first[0].t, v.lv(first[0]), v.label(v.g(first[1])), v.state('kci').state], ['가명정보 결합기관의 책임', 0, '여기부터 비슷한 논문', 'busy']);
  assert.equal((await v.more(20, null, 1500)).length, 20);
  late(); await until(() => v.state('kci').state === 'ok');
  assert.deepEqual(v.peek(1).map((r) => [r.t, v.cmp(r, first[1]) < 0]), [['결합기관이 보관하는 가명정보', true]]);   // (told above the list, its place before the similar ones)
});

test('더 보기 never comes back empty while similar papers are held for a library with pages left', async () => {
  const rows = Array.from({ length: 45 }, (_, n) => row(n + 1, `가명정보의 보호 ${n + 1}`)), when = {};
  const { start } = await searching({ rows, when, nanet: Array.from({ length: 5 }, (_, n) => fromLibrary(n + 1, `지방의회의 운영 ${n + 1}`, '2010')), total: 400 }), { v } = start('가명정보 결합기관');
  await until(() => v.relaxed && !v.srcs.some((s) => s.state === 'busy'));
  assert.equal(v.next(20).length, 5); let late; when.nanet = new Promise((ok) => { late = ok; });
  assert.equal((await v.more(20, null, 300)).length, 20);
  late();
});

test('a case number waits for KCI no longer than a question of several words does', async () => {
  const waits = [], same = (x) => String(x || '');
  const { Feed } = await loadPart(shelf, ['pfind.js', 'paperonly.js'], { api: { kciSearch: () => new Promise(() => {}) }, papers: { norm: same }, naming, terms, kciq: { words: (s) => s.split(' ') },
    setTimeout: (fn, ms) => waits.push(ms), clearTimeout() {} }, { expose: ['Feed'] });
  const wait = (q) => { const f = new Feed(q, 'ARTICLE'); f.pull(f.source('kci', 'kci', {})); return waits.pop(); };
  assert.deepEqual(['2015모1206', '선거일 선거운동', '미수'].map(wait), [8000, 8000, 75000]);
});

test('late papers take their places by themselves only in the first seconds, and only while nobody has touched the answer', async () => {
  const heard = {}, content = { scrollTop: 40 }, page = { activeElement: null, querySelector: () => content, addEventListener: (t, f) => { heard[t] = f; } };
  const { ppCalm } = await loadShelf(shelf, 'app-papers-find.js', { document: page }, { expose: ['ppCalm'] });
  const real = Date.now, at = real(); let now = at;
  Date.now = () => now;
  try {
    const fresh = () => { now += 60000; content.scrollTop = 40; page.activeElement = null; const cols = { contains: (x) => x === 'row' }; return [cols, ppCalm(cols)]; };
    let [cols, calm] = fresh();
    assert.equal(calm(), true); now += 4900; assert.equal(calm(), true); now += 200; assert.equal(calm(), false);
    [cols, calm] = fresh(); now += 1000; heard.pointerdown(); assert.equal(calm(), false);
    [cols, calm] = fresh(); now += 1000; content.scrollTop = 90; assert.equal(calm(), false);
    [cols, calm] = fresh(); now += 1000; page.activeElement = 'row'; assert.equal(calm(), false);
    [cols, calm] = fresh(); now += 1000; cols.onpointermove({ movementX: 0, movementY: 0 }); assert.equal(calm(), true);   // (the page moved under a mouse at rest)
    cols.onpointermove({ movementX: 2, movementY: 0 }); assert.equal(calm(), false);
  } finally { Date.now = real; }
  assert.match(source('app-papers-find.js'), /lateNote\(\);\n\s*if \(\(late \|\| !v\.ordered\(\)\) && got\.calm\?\.\(\)\) \{ again\(\); return; \}/);
});

test("KCI's letters wrapped twice are read as letters", async () => {
  const page = { createElement: () => ({ set innerHTML(m) { this.value = { '&auml;': 'ä', '&Uuml;': 'Ü' }[m] || m; } }) };
  const load = (env) => loadPart(shelf, 'pfind.js', { papers, naming, terms, paperonly, kciq: {}, ...env });
  const { xtext } = await load({ document: page }), bare = (await load({})).xtext;
  assert.equal(xtext('nach heutigem Verst&amp;auml;ndnis, &amp;Uuml;berblick &amp;lt;Recht&amp;gt; &amp;nosuch;'), 'nach heutigem Verständnis, Überblick <Recht> &nosuch;');
  assert.equal(xtext('<![CDATA[A &amp; B&#183;C <sup>1</sup>]]>'), 'A & B·C 1');
  assert.equal(bare('Verst&amp;auml;ndnis &amp; Recht'), 'Verst&auml;ndnis & Recht');
});

test('the papers on a decision write a subtitle as every list does', async () => {
  const { titleHtml } = await loadShelf(shelf, 'app-kci.js', { papers, naming }, { expose: ['titleHtml'] });
  const nodes = {}, node = (k) => nodes[k] ||= { dataset: {}, isConnected: true, appendChild() {}, addEventListener() {} };
  const { aboutSec } = await loadShelf(shelf, 'app-bills.js', { $: node, el: () => node('section'), setText() {}, shelfTitles: () => new Map(), matchingFile: () => ({ id: 'f1' }), kciIssue: () => '제1호', kciWhen: () => '2024.',
    titleHtml, readableMark: () => ' <em class="pp-open">PDF</em>', paperLinks: async () => {}, pfind: { aboutCase() {}, caseResults: async () => ({ rows: [{ t: '가명정보의 처리 - 그 한계를 중심으로 -', a: ['홍길동'], journal: '가상법학', onShelf: true }], failed: 0 }) },
    IntersectionObserver: class { constructor(f) { this.f = f; } observe(target) { this.f([{ isIntersecting: true, target }]); } unobserve() {} } }, { expose: ['aboutSec'] });
  aboutSec(node('box'), '2020헌마1'); await new Promise(setImmediate);
  assert.match(node('.cs-about-l').innerHTML, /<b>가명정보의 처리<i class="pp-sub">\u00a0— 그 한계를 중심으로<\/i> <em class="pp-mine">내 책장<\/em> <em class="pp-open">PDF<\/em><\/b><span>홍길동 · 가상법학 제1호 · 2024\.<\/span>/);
});

test('how many papers are on a decision is said only when all of them have come', async () => {
  const say = async (more) => {
    const nodes = {}, node = (k) => nodes[k] ||= { dataset: {}, isConnected: true, appendChild() {}, addEventListener() {} }, rows = Array.from({ length: 9 }, (_, i) => ({ t: `가상 논문 ${i}` }));
    const { aboutSec } = await loadShelf(shelf, 'app-bills.js', { $: node, el: () => node('section'), setText: (x, t) => { x.textContent = t; }, shelfTitles: () => new Map(), kciIssue: () => '', kciWhen: () => '', titleHtml: String, readableMark: () => '', paperLinks: async () => {}, pfind: { aboutCase() {}, caseResults: async () => ({ rows, failed: 0, ...more }) },
      IntersectionObserver: class { constructor(f) { this.f = f; } observe(target) { this.f([{ isIntersecting: true, target }]); } unobserve() {} } }, { expose: ['aboutSec'] });
    aboutSec(node('box'), '2020헌마1'); await new Promise(setImmediate); return [node('.sec-n').textContent, node('.cs-about-more').textContent];
  };
  assert.deepEqual(await say({}), ['9편', '논문 검색에서 ‘2020헌마1’ 더 보기 · 9편 ›']);
  for (const x of [{ limited: true }, { failed: 1 }]) assert.deepEqual(await say(x), ['', '논문 검색에서 ‘2020헌마1’ 더 보기 ›']);
});

test('추천 is worked out only once the search under way has been answered', async () => {
  let answering = true, asked = 0; const tick = () => new Promise((ok) => setTimeout(ok, 5));
  const { recFresh } = await loadShelf(shelf, 'app-recs.js', { papers, research: { ME: '' }, LOCAL_KCI: true, shelfTitles: () => new Map(), uiWhen() {}, anySeed: () => true, seeds: () => [{ x: { t: '가명정보의 처리' } }], seedsKey: () => 'k', seedsReady: async () => {}, recordsReady: async () => {}, lead: async () => null, KH: { local: Promise.resolve() }, store: { get: async () => null }, navigator: {},
    window: {}, kciq: { reading: async () => { asked++; } }, fgWait: async () => { while (answering) await tick(); } }, { expose: ['recFresh'] });
  const work = recFresh();
  await new Promise((ok) => setTimeout(ok, 120)); assert.equal(asked, 0);
  answering = false; await work; assert.equal(asked, 1);
});

test("a name pressed on a paper: that person's papers nearest it first, though they are old, and none left out", async () => {
  const rows = [...Array.from({ length: 40 }, (_, n) => row(n + 1, `가상상표의 유사 ${n + 1}`, { ym: '202401' })), row(90, '가상 기관소송의 당사자', { ym: '200501', kw: '권한쟁의' }), row(91, '가상 의회의 권한', { ym: '200101', j: 1 }), row(92, '가상 권한쟁의의 절차', { ym: '200301', j: 1 }), row(93, '권한쟁의의 다른 필자', { a: '김갑동' })];
  const { pfind } = await searching({ rows, journals: [['가상상표연구', '가상상표학회', 40], ['가상헌법연구', '가상헌법학회', 2]] });
  const first = async (paper) => { const v = pfind.view(pfind.feed('홍길동', 'ARTICLE', false, paper && pfind.pressedOn(paper)), 'rel', '', []); v.start(); await v.settle(4000); return [v.peek(20).slice(0, 4).map((r) => r.t), v.count().n]; };
  const typed = await first();
  assert.deepEqual(await first({ t: '가상 권한쟁의심판의 한계', kw: ['권한쟁의'], journal: '가상헌법연구' }), [['가상 권한쟁의의 절차', '가상 기관소송의 당사자', '가상 의회의 권한', '가상상표의 유사 1'], 43]);
  assert.equal((await first({ t: '의회의 연구', kw: [], journal: '' }))[0][0], '가상 의회의 권한');   // (no keywords: its title's words)
  assert.deepEqual(await first(), typed);   // (the same name typed is the newest first, before and after)
  assert.equal(typed[0][0], '가상상표의 유사 1');
});

test('papers of this year alone can be asked for', async () => {
  const { ppNarHtml, ppNarrowed } = await loadShelf(shelf, 'app-papers-find.js', { papers }, { expose: ['ppNarHtml', 'ppNarrowed'] });
  assert.match(ppNarHtml('ARTICLE', '', { years: '1' }), /<option value="">모든 기간<\/option><option value="1" selected>올해<\/option><option value="3">최근 3년<\/option>/);
  assert.deepEqual(await ppNarrowed('ARTICLE', { years: '1' }), { y0: new Date().getFullYear() });
});

test('the first and the last year can be given by hand: taken once both stand, in their order, and left as it was when they do not', async () => {
  const took = [], given = (now, ...typed) => {
    const field = (value) => ({ value, focus() {}, select() {} }), form = { addEventListener(t, f) { this[t] = f; }, contains: () => false, replaceWith(x) { this.left = x; }, querySelectorAll: () => fields }, sel = { value: 'own', replaceWith() {} };
    let fields;
    Object.defineProperty(form, 'innerHTML', { set(h) { form.hints = [...h.matchAll(/placeholder="(\d*)"/g)].map((m) => m[1]); fields = [...h.matchAll(/value="(\d*)"/g)].map((m, i) => ({ ...field(m[1]), placeholder: form.hints[i] })); } });
    own.form = form; ownYears(sel, now, (y) => took.push(y));
    typed.forEach((y, i) => { if (y === 'Escape') form.onkeydown({ key: y, preventDefault() {} }); else if (y) { fields[i].value = y; form.oninput({ target: fields[i] }); } }); form.focusout({ relatedTarget: null });
    assert.equal(form.left, sel); return sel.value;
  }, own = {};
  const { ownYears, ppNarHtml, ppNarrowed } = await loadShelf(shelf, 'app-papers-find.js', { papers, el: () => own.form }, { expose: ['ownYears', 'ppNarHtml', 'ppNarrowed'] });
  assert.equal(given('5', '2020', '2015'), '5'); assert.deepEqual(own.form.hints, [6, 0].map((n) => String(new Date().getFullYear() - n))); given('', '2015'); given('', '20'); given('2015-2020');
  assert.equal(given('5', '2015', 'Escape'), '5');   // (left by Escape, though both years stand)
  assert.deepEqual(took, ['2015-2020', `2015-${new Date().getFullYear()}`]);
  assert.deepEqual(await ppNarrowed('ARTICLE', { years: '2015-2020' }), { y0: 2015, y1: 2020 });
  assert.match(ppNarHtml('ARTICLE', '', { years: '2015-2020' }), /<option value="2015-2020" selected>2015–2020<\/option><option value="own">직접 입력<\/option>/);
});

// the answer to a question, and then to one more word in it, each as it stands when every source has answered
async function narrowing(o) {
  const { pfind } = await searching(o), all = async (v) => { v.start(); for (let i = 0; i < 3; i++) { await Promise.all(v.srcs.map((s) => s.p)); await v.probe(); } return v; };
  const ask = (q, words, journal = '') => all(pfind.view(pfind.feed(q, 'ARTICLE'), 'rel', journal, o.journals || [], words ? { words } : {}));
  return { pfind, ask, said: (v) => [v.next(50).map((r) => r.t).sort(), v.countLine()] };
}
test('a word looked for in the answer keeps to that answer: only papers with all the words, and the first question as it was', async () => {
  const { pfind, ask, said } = await narrowing({ rows: [row(1, '가명정보의 처리'), row(2, '가명정보와 독일의 입법'), row(3, '가명정보의 결합', { ab: '독일의 예를 본다' }), row(4, '독일의 연방주의')] });
  const v = await ask('가명정보'); v.next(20);
  assert.deepEqual(said(await ask('가명정보', '독일')), [['가명정보와 독일의 입법', '가명정보의 결합'], '2편']);
  assert.deepEqual(said(await ask('가명정보', '프랑스')), [[], '']);
  assert.equal(pfind.view(pfind.feed('가명정보', 'ARTICLE'), 'rel', '', []), v); assert.equal(v.shown.length, 3);
});

test('no paper of the answer that holds the word is lost: the similar ones under their line, and one whose whole abstract alone says it', async () => {
  const rows = [row(1, '가명정보 결합기관의 책임'), row(2, '가명정보와 독일의 입법'), row(3, '독일의 결합기관'), row(4, '독일의 연방주의')];
  const { pfind, ask, said } = await narrowing({ rows }), v = await ask('가명정보 결합기관'); assert.match(v.countLine(), /^1편 · 비슷한 논문 2편$/);
  for (const from of ['the answer drawn', 'opened anew']) {
    if (from === 'opened anew') pfind.anew();
    const w = await ask('가명정보 결합기관', '독일'); assert.deepEqual(w.left().map((r) => [r.t, w.label(w.g(r))]).sort(), [['가명정보와 독일의 입법', '여기부터 비슷한 논문'], ['독일의 결합기관', '여기부터 비슷한 논문']], from);
    assert.equal(w.countLine(), '0편 · 비슷한 논문 2편');
  }
  const f = pfind.feed('가명정보', 'ARTICLE'); await ask('가명정보');
  f.pool.add(pfind.partOf.kci({ id: 'ART900000001', t: '가명정보 결합기관의 책임', a: ['홍길동'], journal: '공법연구', y: '2024', v: '1', i: '1', ab: '이 글은 끝에서 독일의 예를 본다' }), 99);
  assert.deepEqual(said(await ask('가명정보', '독일')), [['가명정보 결합기관의 책임', '가명정보와 독일의 입법'], '2편']);
});

test('a number looked for in the answer is looked for: a year, a day, an article, which the index leaves out of what it is asked', async () => {
  const rows = [row(1, '저항권과 5·18 민주화운동', { ym: '202305' }), row(2, '저항권의 역사', { ab: '헌법 제37조 제2항을 본다' }), row(3, '저항권의 2023년 판결'), ...Array.from({ length: 30 }, (_, i) => row(10 + i, `저항권 ${'가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노'[i]}론`))];
  const { ask, said } = await narrowing({ rows });
  assert.deepEqual(said(await ask('저항권', '2023')), [['저항권과 5·18 민주화운동', '저항권의 2023년 판결'], '2편']);
  assert.deepEqual(said(await ask('저항권', '5·18 민주화운동')), [['저항권과 5·18 민주화운동'], '1편']);
  assert.deepEqual(said(await ask('저항권', '37조')), [['저항권의 역사'], '1편']);
  assert.deepEqual(said(await ask('공법연구', '2023')), [['저항권과 5·18 민주화운동', '저항권의 2023년 판결'], '2편']);
});

test('a source that does not answer the second time takes no paper away', async () => {
  const when = {}, held = (n, title) => ({ lodID: 'N' + n, divFlag: 'ARTICLE', title, pubYear: '2020', authorList: [{ name: '김갑동' }], journal: { title: '공법연구' }, publisher: '한국공법학회' });
  const { ask, said } = await narrowing({ when, rows: [row(1, '가명정보의 처리')], nanet: [held(1, '가명정보와 독일의 입법'), held(2, '가명정보의 해석')] });
  assert.equal((await ask('가명정보')).left().length, 3);
  when.nanet = Promise.reject(new Error('down')); when.nanet.catch(() => {});
  assert.deepEqual(said(await ask('가명정보', '독일'))[0], ['가명정보와 독일의 입법']);
});

test("a journal's name, or its volume and issue, stays the question when a word is looked for in its answer", async () => {
  const journals = [['공법연구', '한국공법학회', 3], ['가상공법연구', '가상학회', 1]];
  const { ask, said } = await narrowing({ journals, rows: [row(1, '독일의 예산', { v: '45', i: '3' }), row(2, '조세의 원칙', { v: '45', i: '3' }), row(3, '독일의 자치', { v: '44', i: '1' }), row(4, '독일의 공법연구', { j: 1, v: '45', i: '3' })] });
  assert.deepEqual(said(await ask('공법연구 제45집 제3호', '독일')), [['독일의 예산'], '1편']);
  assert.deepEqual(said(await ask('공법연구 45-3', '조세')), [['조세의 원칙'], '1편']);
  assert.deepEqual(said(await ask('공법연구', '독일')), [['독일의 예산', '독일의 자치'], '2편']);
});

test('several journals chosen together: the papers of each, counted together, whichever was chosen first', async () => {
  const journals = [['가상법학', '가상학회', 2], ['공법연구', '한국공법학회', 1], ['모의법학', '모의학회', 1]];
  const { pfind } = await searching({ rows: [row(1, '명확성의 원칙'), row(2, '명확성의 한계'), row(3, '명확성의 심사', { j: 1 }), row(4, '명확성의 판단', { j: 2 })], journals }), f = pfind.feed('명확성', 'ARTICLE');
  const v = pfind.view(f, 'rel', '가상법학\n공법연구', journals); v.start(); await Promise.all(v.srcs.map((s) => s.p));
  assert.deepEqual([v.next(20).map((r) => r.journal).sort(), v.count().n], [['가상법학', '가상법학', '공법연구'], 3]);
  assert.equal(pfind.view(f, 'rel', '공법연구\n가상법학', journals), v);
});

test('what the answer is held to stands in view, and one press lets go of one', async () => {
  const S = { pq: '선거', pk: 'ARTICLE', pj: '', nar: null }, node = { classList: { toggle() {} }, setAttribute() {}, dataset: {} };
  const { ppPick, ppChosenHtml, ppWord } = await loadShelf(shelf, 'app-papers-find.js', { S, papers, narrowedTo: () => S.nar || {}, pfind: { facetKey: (x) => x, facetKeys: (x) => x.split('\n').filter(Boolean), facetLabel: (x) => x }, $: (at, f) => f.input }, { expose: ['ppPick', 'ppChosenHtml', 'ppWord'], replace: { ppGo() {}, finePointer: () => true } });
  const press = (key, value) => ppPick({ closest: (at) => (at === `[data-${key}]` ? { ...node, dataset: { [key]: value } } : at === '.law-cols' ? { querySelectorAll: () => [] } : null) }), said = () => [...ppChosenHtml().matchAll(/<span>(.*?)<\/span>/g)].map((m) => m[1]);
  assert.equal(ppChosenHtml(), '');
  press('jpick', '가상법학'); press('jpick', '공법연구'); S.nar = { q: '선거', years: '2015-2020' };
  const input = { value: ' 구역표 ' }; ppWord({ preventDefault() {}, target: { input } }); ppWord({ preventDefault() {}, target: { input } });   // (the same word twice is one)
  assert.deepEqual(said(), ['가상법학', '공법연구', '‘구역표’']); assert.equal(S.pq, '선거');   // (the years stand in their own list)
  input.value = ' 형 '; ppWord({ preventDefault() {}, target: { input } }); assert.equal(said().length, 3);   // (a letter alone, which nothing could be held to)
  press('off', 'j가상법학'); assert.deepEqual(said(), ['공법연구', '‘구역표’']);
  press('off', 'w구역표'); press('jpick', '공법연구'); assert.deepEqual([said(), S.pj], [[], '']);
  press('jpick', '가상법학'); press('jpick', '공법연구'); press('jpick', ''); assert.equal(S.pj, '');
});

test('a row says why it was found: the word without its particle, or spaced otherwise, in its place in the abstract', async () => {
  const { paperExcerpt } = await loadShelf(shelf, 'app-papers-find.js', { kciq: { bare: (w) => w.replace(/의$/, '') } }), lead = '이 글은 관련된 논의를 차례로 살펴본다. '.repeat(6);
  assert.match(paperExcerpt(lead + '여기서 비례원칙은 엄격하게 적용된다.', '비례의 원칙'), /<mark>비례<\/mark><mark>원칙<\/mark>은/);
  assert.match(paperExcerpt(lead + '이러한 선거구 획정의 기준이 문제된다.', '선거구획정'), /^….*<mark>선거구 획정<\/mark>의/);
  assert.doesNotMatch(paperExcerpt('중국 가운데 일부 지역', '국가'), /<mark>/);
});

test("a row's journal and issue are pressed with a mouse, the issue only where this device's index has it; a finger's press on the row is the paper's", async () => {
  const S = { pq: '선거' }, jl = [['가상법학', '가상학회', 9]];
  for (const mouse of [false, true]) {
    const { ppRow } = await loadShelf(shelf, ['app-papers-find.js', 'app-kci.js'], { S, papers, naming, kciq: { issueKey: (r) => [r.v || '', r.i || '', r.y || ''].join('|') }, pfind: { gradeOf: () => '' }, narrowedTo: () => ({}), matchingFile: () => null, favX: () => null, favOf: () => '', favKey: () => '', paperShortcut: () => '' }, { expose: ['ppRow'], replace: { finePointer: () => mouse } });
    const r = { n: 1, t: '선거구의 획정', a: ['홍길동'], journal: '가상법학', y: '2023', m: '6', v: '12', i: '3', parts: { idx: { v: '12', i: '3', y: '2023' } } };
    const links = (x, jOf) => [...ppRow(x, new Map(), jOf, 'ARTICLE').matchAll(/<i class="pp-jn"([^>]*)>(.*?)<\/i>/g)].map((m) => [m[2], /data-ji="(.*?)"/.exec(m[1])?.[1] || '']);
    assert.deepEqual(links(r, () => jl[0]), mouse ? [['가상법학', ''], ['제12권\u00a0제3호', '12|3|2023']] : []);
    assert.deepEqual(links({ ...r, parts: {} }, () => jl[0]), mouse ? [['가상법학', '']] : []); assert.deepEqual(links(r, () => null), []);
  }
});

test('a journal typed in the window of journals is added, never one chosen already taken away', async () => {
  const input = { value: '공법' }, took = [], names = ['공법연구', '토지공법연구', '가상법학'], rows = names.map((jl) => ({ dataset: { jl }, hidden: false }));
  const box = { classList: { add() {} }, addEventListener(t, f) { this[t] = f; } }, l = { children: rows, style: {}, offsetHeight: 9 };
  const ask = async (now) => {
    for (const r of rows) r.classList = { contains: () => now.split('\n').includes(r.dataset.jl) };
    const { journalSheet } = await loadShelf(shelf, 'app-papers-find.js', { papers, pfind: { facetKey: (x) => x, facetKeys: (x) => x.split('\n').filter(Boolean), facetLabel: (x) => x }, sheet: () => box, afterSheet: (f) => f(), $: (at) => ({ '.jl-q': input, '.jl': l })[at] || null }, { expose: ['journalSheet'] });
    journalSheet(names.map((name) => ({ name, n: 1 })), now, (x) => took.push(x)); rows[2].hidden = true;
    box.keydown({ key: 'Enter', target: input, preventDefault() {} });
  };
  await ask(''); await ask('공법연구'); await ask('공법연구\n토지공법연구');
  assert.deepEqual(took, ['공법연구', '토지공법연구']);
});

test('the word being typed stays as it is while the answer is drawn around it', async () => {
  const part = (cls) => ({ cls, matches: (at) => at === '.' + cls, remove() { told.children.splice(told.children.indexOf(this), 1); }, before(...x) { told.children.splice(told.children.indexOf(this), 0, ...x); }, after(...x) { told.children.splice(told.children.indexOf(this) + 1, 0, ...x); } });
  const typed = part('pp-word'), told = { children: [part('was'), typed, part('was')] }, document = { activeElement: { closest: (at) => (at === '.pp-word' ? typed : null) } };
  const { ppTell } = await loadShelf(shelf, 'app-papers-find.js', { document, el: () => ({ children: ['pp-n', 'pp-word', 'pp-scope', 'pp-fcs'].map(part) }) }, { expose: ['ppTell'] });
  ppTell(told, ''); assert.deepEqual(told.children.map((x) => x.cls), ['pp-n', 'pp-word', 'pp-scope', 'pp-fcs']); assert.equal(told.children[1], typed);
  document.activeElement = null; ppTell(told, '<p>'); assert.equal(told.innerHTML, '<p>');
});

test('the cursor stays in its row when the row is drawn anew: on the same choice, on the next word when its own is let go of, else on the kind', async () => {
  const document = {}, button = (k, v) => ({ dataset: { [k]: v }, focus() { document.activeElement = this; } }), box = { list: [], contains: () => true, querySelectorAll: (at) => box.list.filter((x) => at === `[data-${Object.keys(x.dataset)[0]}]`) };
  const { ppHeld } = await loadShelf(shelf, 'app-papers-find.js', { document, $: (at) => box.list.find((x) => at === `[data-nk="${x.dataset.nk}"]`) }, { expose: ['ppHeld'] });
  const after = (at, ...list) => { document.activeElement = at; const back = ppHeld(box); box.list = list; document.activeElement = null; back(); return Object.values(document.activeElement?.dataset || {})[0]; }, kind = () => button('nk', 'kind');
  assert.equal(after(button('ji', '1|2|2023'), button('ji', '1|1|2023'), button('ji', '1|2|2023')), '1|2|2023');
  assert.equal(after(button('off', 'w독일'), kind(), button('off', 'w미국')), 'w미국');
  assert.equal(after(button('off', 'w독일'), kind()), 'kind');
});

test('what KCI did not answer is told in the line of the sources, and under the number where that line has no room', async () => {
  const { ppScope, ppCountHtml } = await loadShelf(shelf, 'app-papers-find.js', { S: { ks: 'rel' }, isNarrow: () => false, navNow: () => ({}), pfind: { refused: () => false, NAMES: { idx: '모아 둔 논문', nanet: '국회도서관', kci: 'KCI' } } }, { expose: ['ppScope', 'ppCountHtml'] });
  const v = (kci, state = 'ok') => { const by = { idx: { state }, nanet: { state }, kci }; return { f: {}, srcs: Object.entries(by).map(([base, x]) => ({ base, ...x })), state: (b) => by[b] }; };
  assert.equal(ppScope(v({ state: 'err' }), new Set()), '국회도서관 · 모아 둔 논문 · KCI 빠짐'); assert.equal(ppScope(v({ state: 'delayed' }), new Set()), '국회도서관 · 모아 둔 논문 · KCI 늦어짐');
  assert.equal(ppScope(v({ state: 'ok', total: 3 }), new Set()), '국회도서관 · 모아 둔 논문 · KCI'); assert.equal(ppScope(v({ state: 'busy' }, 'busy'), new Set()), '더 검색 중');
  assert.match(ppCountHtml('12편', 'KCI'), /12편<i class="pp-miss">KCI 빠짐<\/i>/); assert.doesNotMatch(ppCountHtml('12편', ''), /pp-miss/);
});

test('a journal or an issue in a row opens with Enter as with a press', async () => {
  const heard = [], document = { addEventListener: (t, f) => { if (t === 'keydown') heard.push(f); } }; let clicks = 0;
  await loadShelf(shelf, 'app-papers-find.js', { document });
  const press = (key, link) => heard.forEach((f) => f({ key, preventDefault() {}, target: { matches: (at) => link && at === 'i.pp-jn', closest: () => null, click() { clicks++; } } }));
  press('Enter', true); press('a', true); press('Enter', false); assert.equal(clicks, 1);
});

test('one issue stands by itself between the one before it and the one after, over the turn of a year', async () => {
  const node = () => ({ innerHTML: '', html: '', dataset: {}, isConnected: true, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, firstChild: {}, querySelector: () => null, querySelectorAll: () => [], insertAdjacentHTML(at, h) { this.html += h; } });
  const list = node(), key = '가상법학\u0001가상학회', S = { pjv: key + '\u00012023\u00012|1|2023' }, went = [], asked = [], all = [['2|2', '2023. 9.', 3], ['2|1', '2023. 3.', 2], ['1|4', '2022. 12.', 5]];
  const rows = [{ id: 'ART900000001', t: '첫째 글', y: '2023', v: '2', i: '1', fp: '1', lp: '30' }, { id: 'ART900000002', t: '둘째 글', y: '2023', v: '2', i: '1', fp: '31', lp: '60' }, { id: 'ART900000003', t: '다른 호의 글', y: '2023', v: '2', i: '10' }];
  const { journalView } = await loadShelf(shelf, ['app-papers-find.js', 'app-kci.js', 'app-recs.js'], { S, naming, papers, kci: { journalOf: () => null }, setAsked() {}, paintSteps() {}, noteScroll() {}, stepping: () => false, nav: (how) => went.push(how), history: { state: {}, replaceState() {} },
    kciq: { ready: async () => {}, journals: async () => [], issueKey: (r) => [r.v || '', r.i || '', r.y || ''].join('|'), search: async (q, o) => { asked.push(o); return { total: 3, rows: rows.slice() }; }, issues: async () => ({ issues: all.map(([k, date, n]) => ({ key: `${k}|${date.slice(0, 4)}`, vol: k.split('|')[0], no: k.split('|')[1], date, n })) }) },
    favXk: (x) => x, favOf: () => '', favKey: () => '', favBtn: () => '', matchingFile: () => null, paperShortcut: () => '', kciPg: () => '', shelfTitles: () => new Map(), getComputedStyle: () => ({ flexDirection: 'column' }), $: (sel) => (sel === '.pp-jlist' ? list : ['.pp-fcs', '.pp-fis'].includes(sel) ? null : node()) }, { expose: ['journalView'], replace: { renderPapers: () => went.push(S.pjv.split('\u0001').slice(2).join(' ')), inSight() {} } });
  await journalView(node(), node(), () => true);
  assert.deepEqual([asked[0].vol, asked[0].iss, asked[0].y0], ['2', '1', 2023]);
  assert.deepEqual([...list.html.matchAll(/data-kci=/g)].length, 2); assert.doesNotMatch(list.html, /다른 호의 글|class="more"/);
  assert.deepEqual([...list.html.matchAll(/data-ji="(.*?)" aria-label="(.*?)"/g)].map((m) => m.slice(1)), [['1|4|2022', '이전 호 제1권 제4호'], ['2|2|2023', '다음 호 제2권 제2호']]);
  assert.match(list.html, /제2권 제1호 · 2023\.\u00a03\. · 2편/);
  list.onclick({ target: { closest: (at) => (at === '[data-ji]' ? { dataset: { ji: '1|4|2022' } } : null) } });
  assert.deepEqual(went, ['2022 1|4|2022', 'view']);   // (in the place of the one before: ‹ goes back to the list it was opened from)
});

test("a journal's page has its years beside it, each the papers of that year alone, and a bookmark in every row", async () => {
  const node = () => ({ innerHTML: '', html: '', dataset: {}, isConnected: true, classList: { add() {}, remove() {} }, lastElementChild: {}, querySelector: () => null, querySelectorAll: () => [], appendChild() {}, insertAdjacentHTML(at, h) { this.html += h; } });
  const cov = node(), page = async (year, state = {}, gaps = 0, way = 'column') => {
    const list = node(), told = node(), line = node(), under = node(), asked = [], went = [], key = '가상법학\u0001가상법학회', S = { pjv: key + year };
    // (the second paper: known by its journal's table of contents alone, without a number of KCI)
    const rows = [{ id: 'ART900000001', t: '가명정보의 처리', a: ['홍길동'], y: '2023', m: '6', v: '1', i: '3', fp: '12', lp: '34', journal: '가상법학' }, { id: '', t: '가명정보의 결합', a: [], y: '2023' }];
    const { journalView } = await loadShelf(shelf, ['app-papers-find.js', 'app-kci.js', 'app-recs.js'], { S, naming, papers, kci: { journalOf: () => null }, setAsked() {}, paintSteps() {}, noteScroll() {}, stepping: () => false, nav: (how) => went.push(how), history: { state, replaceState(st) { this.state = st; } },
      kciq: { ready: async () => {}, journals: async () => [], issueKey: () => 'k', search: async (q, o) => { asked.push(o); return { total: 2, rows }; },
        issues: async () => ({ from: '2023. 6.', to: '2024. 6.', gaps, issues: [['2024. 6.', 3], ['2023. 12.', 2], ['2023. 6.', 4]].map(([date, n], i) => ({ key: 'i' + i, vol: '1', no: String(i + 1), date, n })) }) },
      favXk: (x) => x, favOf: () => '', favKey: () => 'k', favBtn: () => '<i data-fav></i>', favPress: (b, x) => went.push(x.t), matchingFile: () => null, paperShortcut: () => '', kciPg: (x) => (x.fp ? `${x.fp}–${x.lp}면` : ''),
      shelfTitles: () => new Map(), getComputedStyle: () => ({ flexDirection: way }), $: (sel) => (sel === '.pp-jlist' ? list : sel === '.pp-fcs' ? (told.html ? line : null) : sel === '.pp-fis' ? null : /^\[data-jy=/.test(sel) ? under : sel === '.law-told' ? told : sel === '.pp-jcov' ? cov : node()) }, { expose: ['journalView'], replace: { renderPapers: () => went.push(S.pjv.split('\u0001')[2] || 'all'), inSight() {} } });
    await journalView(Object.assign(node(), { querySelectorAll: () => [] }), node(), () => true);
    const at = [...list.html.matchAll(/<button[^>]*data-kci="([^"]*)".*?<i data-fav>/g)].map((m) => m[1].replace(/&quot;/g, '"'));
    return { list, told, line, under, asked, went, key, at, press: (jy) => told.onclick({ target: { closest: (at) => (at === '[data-jy]' ? { dataset: { jy } } : null) } }),
      mark: (kci) => { const b = { closest: () => ({ querySelector: () => ({ dataset: { kci } }) }) }; list.onclick({ target: { closest: (at) => (at === '[data-ji]' ? null : b) } }); } };
  };
  const all = await page(''), one = await page('\u00012023');
  // (gone back to: as many as were opened; a year it has nothing of: every year)
  const back = await page('', { nav: { pjv: all.key }, pages: 3 }), other = await page('', { nav: { pjv: '다른법학\u0001' }, pages: 3 }), older = await page('\u00011990');
  assert.deepEqual([back, other, older].map((p) => [p.asked[0].size, p.asked[0].y0]), [[72, undefined], [24, undefined], [24, undefined]]);
  assert.deepEqual([...all.told.html.matchAll(/data-jy="(\d*)">(?:<span>\d+<\/span> <em>· (\d+편)<\/em>|모든 기간)</g)].map((m) => m.slice(1).join(':')), [':', '2024:3편', '2023:6편']);
  // (the issues of the year chosen: under it where the years stand one under another, else in a line of their own under them all)
  const across = await page('\u00012023', {}, 0, 'row'), issues = (at) => at.html.replace(/<[^>]+>/g, '|').match(/제1권 제\d호\|+ \|· \d편/g)?.map((x) => x.replace(/[|]+/g, ''));
  assert.deepEqual([issues(one.under), one.line.html, issues(across.line), across.under.html], [['제1권 제3호 · 4편', '제1권 제2호 · 2편'], '', ['제1권 제3호 · 4편', '제1권 제2호 · 2편'], '']);
  assert.match(cov.innerHTML, /^모은 호 3개 · 2023\.\u00a06\. – 2024\.\u00a06\. <span><a[^>]*>KCI에서 보기<\/a><\/span>$/);
  assert.deepEqual([all.asked[0].journal, all.asked[0].y0], [all.key, undefined]);
  assert.deepEqual([one.asked[0].journal, one.asked[0].y0, one.asked[0].y1], [one.key, 2023, 2023]);
  all.press('2023'); one.press('2024'); one.press(''); one.press('2023');
  assert.deepEqual([all.went, one.went], [['2023', 'narrow'], ['2024', 'view', 'all', 'view']]);   // (one place in the history for them all)
  for (const k of all.at) all.mark(k);
  assert.deepEqual(all.went.slice(2), ['가명정보의 처리', '가명정보의 결합']);
  // (under an issue's head its papers' pages, and nothing the head has said; missing issues spoken of only where some are)
  assert.match(all.list.html, /<\/b><span[^>]*><em class="pp-by">홍길동<\/em><i class="pp-cut"><\/i>12–\u206034면<\/span>/); assert.doesNotMatch(cov.innerHTML, /빠진 호/); await page('', {}, 1); assert.match(cov.innerHTML, /빠진 호는 <a/);
});

// the list's screen as shipped, over a stand-in page
const listScreen = ($, pfind, lib, S = {}) => loadShelf(shelf, ['app-papers-find.js', 'app-kci.js'], { $, pfind, papers: lib, naming, kciq: {}, S: Object.assign(S, { index: { files: [] } }), isNarrow: () => false, navNow: () => ({}), narrowedTo: () => ({}), favX: () => ({}), favOf: () => '', favKey: () => '', favBtn: () => '', matchingFile: () => null, shelfTitles: () => new Map(), paperShortcut: () => '', setAsked() {}, paintSteps() {}, elsewhereRow: () => '', navigator: { onLine: true }, innerHeight: 800, requestAnimationFrame: (f) => S.frame?.(f) }, { expose: ['ppPaint', 'ppWhoInfo', 'ppPick'], replace: { ppGo: () => S.went?.() } });

test('nothing under what was chosen — a kind, a journal — says so, and one press lets it all go', async () => {
  const { pfind, ask } = await searching(), { f, v } = await ask('가명정보');
  for (const chosen of [{ pk: 'BOOK' }, { pk: 'ARTICLE', pj: '가상법학' }, {}]) {
    const { box, $, get } = fakeBox(), S = { pq: '가명정보', ks: 'new', ...chosen }; let went = 0; S.went = () => went++;
    Object.assign(get('.pp-klist'), { insertAdjacentHTML() {}, getBoundingClientRect: () => ({ top: 0, bottom: 900 }) }); v.j = chosen.pj || ''; f.kind = chosen.pk || 'ARTICLE';
    const { ppPaint, ppPick } = await listScreen($, pfind, papers, S); ppPaint(box, box, box, '가명정보', { f, v, jl: [], named: null }, () => true);
    const html = get(':scope > .pp-res').innerHTML, any = Object.keys(chosen).length > 0;
    assert.deepEqual([/고른 조건에 맞는 논문/.test(html), /data-nk="">조건 풀기</.test(html), /검색 결과가 없습니다/.test(html)], [any, any, !any]);
    if (any) { ppPick({ closest: (at) => (at === '[data-nk]' ? { dataset: { nk: '' } } : null) }, box); assert.deepEqual([S.pk, S.pj, S.ks, went], ['ARTICLE', '', 'new', 1]); }
  }
  // (a journal the question itself names was not chosen: there is nothing to let go)
  const { box, $, get } = fakeBox(); v.j = '가상법학';
  Object.assign(get('.pp-klist'), { insertAdjacentHTML() {}, getBoundingClientRect: () => ({ top: 0, bottom: 900 }) });
  (await listScreen($, pfind, papers, { pq: '가명정보', ks: 'rel' })).ppPaint(box, box, box, '가명정보', { f, v, jl: [], named: { name: '가상법학' } }, () => true);
  assert.match(get(':scope > .pp-res').innerHTML, /검색 결과가 없습니다/); assert.doesNotMatch(get(':scope > .pp-res').innerHTML, /조건 풀기/);
});

test('더 보기 pressed again and again, and papers that come late, go through to the end of what the screen says of them', async () => {
  let kciIn; const when = { kci: new Promise((ok) => { kciIn = ok; }) };
  const { pfind, start } = await searching({ rows: Array.from({ length: 45 }, (_, n) => row(n + 1, `가명정보의 처리 ${n + 1}`)), kci: [['ART900000099', '가명정보의 결합']], when });
  const { f, v } = start('가명정보'); await until(() => v.srcs.find((s) => s.base === 'idx').state === 'ok');
  const { box, $, get } = fakeBox(), more = get(':scope > .more'), drawn = [];
  Object.assign(get('.pp-klist'), { insertAdjacentHTML() {}, getBoundingClientRect: () => ({ top: 0, bottom: 900 }) }); more.insertAdjacentHTML = (at, html) => drawn.push(html.split('data-row=').length - 1);
  for (const at of ['.pp-sort', '.pp-facet']) Object.assign(get(at), { parentElement: { remove() {} }, insertAdjacentHTML() {} });
  const { ppPaint } = await listScreen($, pfind, papers); ppPaint(box, box, box, '가명정보', { f, v, jl: [], named: null }, () => true);
  const press = () => get(':scope > .pp-res').onclick({ target: { closest: (at) => (at === '.pp-klist > .more' ? more : null) } }), said = [];
  try { await press(); said.push(more.textContent); } finally { kciIn(); }
  await until(() => v.srcs.find((s) => s.base === 'kci').state === 'ok'); await press(); said.push(drawn.join('+'));
  assert.deepEqual(said, ['더 보기 · 40 / 45', '20+6']);
});

test('the journal chosen is brought into sight again once the journals of the whole answer stand beside it', async () => {
  const journals = [['가상법학', '가상학회', 2], ['공법연구', '한국공법학회', 2]], { pfind } = await searching({ rows: [row(1, '명확성의 원칙'), row(2, '명확성의 한계'), row(3, '명확성의 심사', { j: 1 }), row(4, '명확성의 판단', { j: 1 })], journals });
  const f = pfind.feed('명확성', 'ARTICLE'), v = pfind.view(f, 'rel', '공법연구', []); v.start();
  const { box, $, get } = fakeBox(), S = { pj: '공법연구', seen: 0, frame() { S.seen++; } };
  Object.assign(get('.pp-klist'), { insertAdjacentHTML() {}, getBoundingClientRect: () => ({ top: 0, bottom: 900 }) }); get(':scope > .pp-res').isConnected = true;
  Object.assign(get('.pp-sort'), { parentElement: {}, insertAdjacentHTML() {} });
  const { ppPaint } = await listScreen($, pfind, papers, S); ppPaint(box, box, box, '명확성', { f, v, jl: [], named: null }, () => true);
  assert.equal(S.seen, 1); await until(() => /가상법학/.test(get('.pp-facet').innerHTML)); assert.equal(S.seen, 2);
});
test('a paper that comes late and belongs above the last row of a short list is told, not put under it', async () => {
  let libIn; const { pfind, start } = await searching({ rows: [row(2, '투표가치의 평등과 그 밖의 쟁점에 관한 비교법적 검토')], when: { nanet: new Promise((ok) => { libIn = ok; }) }, nanet: [fromLibrary(1, '투표가치의 평등', '2025')] });
  const { f, v } = start('투표가치의 평등'); await until(() => v.srcs.find((s) => s.base === 'idx').state === 'ok');
  const { box, $, get } = fakeBox(), under = [], put = (at, html) => under.push(html);
  Object.assign(get('.pp-klist'), { insertAdjacentHTML: put, getBoundingClientRect: () => ({ top: 0, bottom: 900 }) }); get(':scope > .more').insertAdjacentHTML = put; get(':scope > .pp-res').isConnected = true;
  for (const at of ['.pp-sort', '.pp-facet']) Object.assign(get(at), { parentElement: { remove() {} }, insertAdjacentHTML() {} });
  const { ppPaint } = await listScreen($, pfind, papers); ppPaint(box, box, box, '투표가치의 평등', { f, v, jl: [], named: null }, () => true);
  libIn(); await until(() => v.srcs.find((s) => s.base === 'nanet').state === 'ok'); await until(() => /더 왔습니다/.test(get('.pp-scope').innerHTML));
  assert.match(get('.pp-scope').innerHTML, /관련 높은 논문 1편이 더 왔습니다/); assert.ok(!under.some((h) => h.includes('data-row')));
});

test('새로고침 brings back as many papers as were opened, and the place', async () => {
  const asked = [], shown = [], cIn = { scrollTop: 3000 }, { box, get } = fakeBox();
  const res = { classList: { add() {} }, _further: async (n) => { asked.push(n); const l = Array(Math.min(n, 15)).fill(1); shown.push(...l); return l; } }; box.children = []; box.dataset.kq = '가명정보';
  box.querySelector = (at) => (at === ':scope > .pp-res' ? res : get(at));
  const { paperResults } = await loadShelf(shelf, 'app-papers-find.js', { S: {}, $: (at, el) => el.querySelector(at), narrowedTo: () => ({}), navigator: { onLine: true } }, { expose: ['paperResults'],
    replace: { ppNarrowed: async () => ({}), ppCalm: () => null, paperAsk: async () => ({ v: { shown } }), ppPaint: () => { shown.push(...Array(20).fill(1)); cIn.scrollTop = 1200; } } });
  await paperResults(cIn, box, box, '가명정보', () => true, { n: 40, y: 3000 });
  assert.deepEqual([asked, cIn.scrollTop], [[20, 5], 3000]);
  // (back from a paper, in a room begun anew since: the history says how many; a question asked anew begins at the first page)
  const held = [], S = { view: { kind: 'papers' }, pq: '가명정보' }, body = Object.assign(fakeBox().box, { dataset: {}, querySelectorAll: () => [] }), history = { state: { rows: 40, scroll: 3000 } };
  for (const step of [true, false]) {
    const { renderPapers } = await loadShelf(shelf, 'app-papers-find.js', { S, history, isStep: () => step, $: () => body, store: { del: async () => {} }, document: {}, paperLinks() {}, downNote() {} },
      { expose: ['renderPapers'], replace: { paperResults: (...a) => held.push(a[5] || null), paperKey: () => 'k' + step, paperAddress: () => false } });
    await renderPapers({ querySelector: () => body });
  }
  assert.deepEqual(held, [{ n: 40, y: 3000 }, null]);
});

test('a name several researchers share says so on its card, and those likeliest meant are offered, the likeliest first', async () => {
  const work = (n) => ({ lodID: 'N' + n, divFlag: 'ARTICLE', title: '가명정보의 처리 ' + n, pubYear: '2024', authorList: [{ name: '홍길동', lodAuthorID: 'R13' }], journal: { title: '공법연구' }, publisher: '한국공법학회' });
  const card = async (people, topic = '') => {
    const asked = [], api = { nanet: async (op, p) => { asked.push(op); return { result: op === 'author' ? people : [{ totalCount: 3, searchList: [1, 2, 3].map(work) }] }; } };
    const lib = await loadPart(shelf, 'papers.js', { api, naming }), { pfind, ask } = await searching({ rows: [row(1, '가명정보의 처리')] }), { f, v } = await ask('홍길동');
    const { box, $, get } = fakeBox(), el = get('.pp-klist'); Object.assign(el, { insertAdjacentHTML() {}, getBoundingClientRect: () => ({ top: 0, bottom: 0 }) });
    const { ppPaint, ppWhoInfo } = await listScreen($, pfind, lib);
    v.topic = topic; ppPaint(box, box, box, '홍길동', { f, v, jl: [], named: null }, () => true);
    const at = get('.pp-who'), first = [at.dataset.aid, get('.pp-cardm').textContent];
    await new Promise((ok) => setTimeout(ok, 20));
    const now = [at.dataset.aid, get('.pp-cardm').textContent], n = asked.length;
    f.pool.recs[0].parts.nanet = { raw: { ids: { 홍길동: 'R13' } } };   // (one numbered paper comes later)
    return { first, now, later: ppWhoInfo(v), n, asked, lib };
  };
  const one = (n) => ({ lodID: 'R' + n, name_ko: '홍길동', orgName_ko: n + '번대학교' });
  const fifteen = Array.from({ length: 15 }, (_, n) => one(n)), many = await card(fifteen), alone = await card([one(0), { ...one(1), name_ko: '홍길동국' }]), topic = await card(fifteen, '가명정보');
  assert.deepEqual([many.first, many.now, alone.now], [['', ''], ['', '동명이인'], ['', '']]);
  // (one number says who it is only where the author's papers on a topic were asked for, and nobody else is asked there)
  assert.deepEqual([many.later.id, many.later.meta, topic.now[1], topic.later.id, topic.n], ['', '동명이인', '', 'R13', 0]);
  // (chosen among all of them, not among the first the library names; its list is not asked for twice)
  const { others } = await many.lib.researcher('홍길동', '');
  assert.deepEqual([others.length, others[0].id, others[0].label, many.asked.filter((op) => op === 'author').length], [12, 'R13', '13번대학교 · 공법연구', 1]);
});

test('the most cited stand first among the similar papers too', async () => {
  const rows = [row(1, '재량행위의 사법심사와 비례원칙'), row(2, '재량행위의 비례원칙', { c: '3' }), row(3, '사법심사의 범위와 재량행위', { c: '14' }), row(4, '비례원칙과 사법심사', { c: '9' })];
  const { ask } = await searching({ rows }), { v } = await ask('재량행위 사법심사 비례원칙', 'cited');
  await until(() => v.left().length === 4);
  assert.deepEqual(v.next(9).map((r) => [v.lv(r), r.c]), [[0, 0], [1, 14], [1, 9], [1, 3]]);
});

test('a word asked alone is not found by its pieces: such papers are similar ones, and none is lost', async () => {
  const { search } = await kciqOn();
  assert.equal((await search('한국제강', { size: 5 })).total, 0);
  const said = async (q) => { const { v } = await (await searching({ files: published })).ask(q); do await v.settle(4000); while (await v.probe()); const c = v.count(); return [c.exact, c.sim, v.next(40).map((r) => v.lv(r)).join('')]; };
  assert.deepEqual((await said('한국제강'))[0], 0);
  const [exact, sim, order] = await said('인사청문제도');
  assert.ok(exact >= 4 && sim >= 7 && order === '0'.repeat(exact) + '1'.repeat(sim), order);
});

test('a family name before the words puts that author first, and is looked for in no title', async () => {
  const rows = [row(1, '류치장의 기대가능성', { a: '홍길동', ym: '202501' }), row(2, '기대가능성의 본질', { a: '류갑동', ym: '199901' }), row(3, '기대가능성과 책임', { a: '이을순', ym: '202401' })];
  const { v } = await (await searching({ rows })).ask('류 기대가능성');
  assert.equal(v.next(1)[0].a[0], '류갑동');
});

test('for one word, a paper many cite comes before a short uncited one of its time, the recent stay in sight, and one of which nothing is known gains nothing by a bare title', async () => {
  const rows = [row(1, '책임능력과 기대가능성', { ym: '200901' }), row(2, '기대가능성의 체계적 지위와 판단기준에 관한 연구', { c: '40', ym: '200801' }), row(3, '책임과 기대가능성의 관계에 대하여', { ym: '202501' })];
  const { v } = await (await searching({ rows, nanet: [fromLibrary(9, '기대가능성이론', '1990')] })).ask('기대가능성이론');
  assert.equal(v.score({ t: '기대가능성이론', a: [], y: '1990' }), v.score({ t: '기대가능성이론의 역사', a: [], y: '1990' }));
  const { v: w } = await (await searching({ rows })).ask('기대가능성');
  assert.deepEqual(w.next(3).map((r) => r.y), ['2025', '2008', '2009']);
});

test('similar papers: first those that hold the word a question is about, as a word, then the others; those on the issue by its other name before', async () => {
  const others = Array.from({ length: 700 }, (x, i) => row(100 + i, '계약의 해제 ' + (i + 1)));
  const similar = async (q, rows) => { const { v } = await (await searching({ rows: [...rows, ...others] })).ask(q); do await v.settle(4000); while (await v.probe()); return v.next(9).filter((r) => v.lv(r) === 1).map((r) => r.t); };
  const l = await similar('집회 신고의무', [row(1, '집회의 자유와 장소의 선택'), row(2, '집시법상 집회의 개념'), ...Array.from({ length: 200 }, (x, i) => row(1000 + i, '의사의 신고의무 ' + (i + 1))), row(4, '집합건물 관리단집회의 결의')]);
  assert.deepEqual(l.slice(0, 2).sort(), ['집시법상 집회의 개념', '집회의 자유와 장소의 선택']);
  assert.deepEqual(await similar('드론비행법 명확성', [row(1, '드론비행법의 양형기준', { ym: '202609' }), row(2, '드론비행법의 쟁점 — 죄형법정주의를 중심으로', { ym: '202201' }), row(3, '드론비행법과 의회의 정치과정', { ym: '202608' })]).then((l) => [l[0], l.length]), ['드론비행법의 쟁점 — 죄형법정주의를 중심으로', 3]);
});

test('nothing found is not said while it is still being found out what the words mean: similar papers come after that', async () => {
  const rows = [row(1, '무지개 관찰자의 진술'), row(2, '관찰자 진술의 증거능력'), ...Array.from({ length: 300 }, (x, i) => row(100 + i, '계약의 해제 ' + (i + 1)))];
  for (const q of ['가람학회지 무지개 관찰자 진술', '관찰자 진술 심청', '무지개 관찰자 진술 1998']) {
    const { start } = await searching({ rows }), { f, v } = start(q), seen = [], look = () => seen.push([v.waiting, v.avail().length]);
    await v.settle(410, 1, 850); const said = v.probe(); f.hear.add(look); look();   // (as app-papers-find.js's paperAsk does)
    for (let on = true; on; look()) { on = v.waiting; await new Promise((ok) => setImmediate(ok)); }
    await said; assert.ok(v.avail().length, q);
    assert.deepEqual(seen.filter(([waiting, n]) => !waiting && !n), [], q);
  }
});

test('a question with something wrong, missing or said otherwise still leads to the paper meant, and says that it is not all there', async () => {
  const journals = [['공법연구', '한국공법학회', 4], ['가람법학', '가람대학교 법학연구소', 607], ['저스티스', '한국법학원', 2]], meant = '무지개 관찰의 공법적 한계 -관측소의 운영을 중심으로-';
  const others = Array.from({ length: 600 }, (x, i) => row(100 + i, '계약의 해제 ' + (i + 1), { j: 1, a: '성춘향' })), report = (n, ym) => row(n, '지난해 천문 관측 판례의 동향과 과제', { j: 1, ym, a: '심청' });
  const rows = [row(1, meant, { ym: '200306', v: '31', i: '2', fp: '150', lp: '171' }), row(2, '저녁노을의 헌법적 보호', { ym: '200406' }), row(3, '구름과 재산권'), row(4, '무지개 관찰자의 진술과 증거', { j: 1, ym: '201506', a: '이몽룡' }),
    row(5, '저녁노을 촬영의 자유', { j: 1, ym: '201606' }), row(6, '별빛 공해의 규제', { j: 2, ym: '201006', a: '임꺽정' }), row(7, '무지개 목격의 민사책임', { j: 1, a: '임꺽정' }), report(8, '201306'), report(9, '201506'), ...others];
  const { ask, pfind } = await searching({ rows, journals }), told = async (v) => { do await v.settle(4000); while (await v.probe()); return v.next(1).map((r) => [r.t, r.y, v.lv(r)])[0]; };
  for (const [q, title, similar, year] of [
    ['12) 홍길동, “무지개 관찰의 공법적 한계,” 공법연구 제31권 제2호, 2003. 6, 150면.', meant, 0],            // the comma inside the marks
    ['홍길동. 무지개 관찰의 공법적 한계 -관측소의 운영을 중심으로-. 공법연구. 2003;31(2):150-171.', meant, 0],
    ['무지개 관찰의 공법적 한계 -관측소의 운영을 중심으로- 홍길동 공법연구 2003. 31(2)', meant, 0],
    ['무지개 관찰의 한계와 자유 공법연구 2003', meant, 1],                                                     // a word of the title amiss
    ['무지개 관찰의 문제 가람법학 2015', '무지개 관찰자의 진술과 증거', 1],
    ['저녁노을 촬영 가람법학 2017', '저녁노을 촬영의 자유', 0],                                                // the year off by one (the line above tells that every year was asked)
    ['지난해 천문 관측 판례의 동향과 과제 가람법학 2013', '지난해 천문 관측 판례의 동향과 과제', 0, '2013'],  // the year of many words and a journal
    ['공법연구 무지개 별자리', meant, 1],
    ['공법연구 무지개 목격', '무지개 목격의 민사책임', 1],                                                     // what it is on goes before where it was printed
    ['한국법학원 저스티스 별빛', '별빛 공해의 규제', 1],
    ['별빗 공해', '별빛 공해의 규제', 1],
    ['저녁노을촬영자유', '저녁노을 촬영의 자유', 1],                                                            // words written as one, a particle left out
    ['가람법학 무지개 관찰자 진술에 관한 문제 2015', '무지개 관찰자의 진술과 증거', 1],
    ['무지개 관찰 한계', meant, 0],
    ['홀랄랄없는말', undefined, undefined],                                                                    // (nothing is like it)
  ]) {
    const first = await told((await ask(q)).v);
    assert.deepEqual([first?.[0], first?.[2]], [title, similar], q);
    if (year) assert.equal(first[1], year, q);
  }
  // (the journal named with who prints it: that journal's papers alone; when none of them is on the topic, every journal's)
  for (const [q, name, title, similar] of [['한국법학원 저스티스 별빛', '저스티스', '별빛 공해의 규제', 0], ['공법학회 공법연구 저녁노을 촬영', '', '저녁노을 촬영의 자유', 1]]) {
    const named = await pfind.journalQuestion(q, journals), v = pfind.view(pfind.feed(named.q, 'ARTICLE'), 'rel', named.name, journals);
    v.start();
    const first = await told(v);
    assert.deepEqual([named.name, first[0], first[2]], [name, title, similar], q);
  }
});

// (a clock five hundred times as fast: half a minute in 60 ms)
const fast = { setTimeout: (fn, ms) => setTimeout(fn, ms / 500) }, wait = (ms) => new Promise((ok) => setTimeout(ok, ms / 500));
test('the index of this device is waited for as long as its files are coming: it is no source that failed, and nothing is none', async () => {
  const { start } = await searching({ env: fast, rows: [row(1, '저녁노을의 보호'), row(2, '국가배상의 요건')], when: { idx: () => wait(30e3) } });
  for (const q of ['저녁노을', '노을의 저녁 보호']) {
    const { f, v } = start(q), seen = new Set(), look = () => seen.add([v.waiting, v.srcs.some((s) => s.state === 'err'), v.avail().length > 0].join());
    v.probe(); f.hear.add(look); await wait(20e3); look(); assert.deepEqual([...seen].filter((x) => !x.startsWith('true,false')), [], q);
    await until(() => !v.waiting); assert.equal(v.avail()[0]?.t, '저녁노을의 보호', q);
  }
});

test('the first rows are the same whichever order of the index answers first', async () => {
  const rows = [...Array.from({ length: 30 }, (x, i) => row(i + 1, `무지개의 보호 ${i + 1}`)), row(99, '무지개와 빛', { c: '900' })], all = [];
  for (const slow of ['rel', 'cited', '']) {
    const { start } = await searching({ rows, when: { idx: (q, o) => new Promise((ok) => setTimeout(ok, o.sort === slow ? 40 : 1)) } }), found = start('무지개');
    all.push((await section(found)).rows());
  }
  assert.deepEqual([all[0].length, all[1], all[2]], [5, all[0], all[0]]);
});

test('a count says 이상 while a source is still to answer', async () => {
  let come; const { start } = await searching({ rows: [row(1, '저녁노을의 보호')], when: { nanet: new Promise((ok) => { come = ok; }) } }), { v } = start('저녁노을');
  await until(() => v.srcs.filter((s) => s.base !== 'nanet').every((s) => s.state === 'ok')); assert.equal(v.countLine(), '1편 이상');
  come(); await until(() => !v.waiting); assert.equal(v.countLine(), '1편');
});

test('더 보기 on a line that is lost says so: it does not end with nothing', async () => {
  const rows = Array.from({ length: 45 }, (x, i) => row(i + 1, `무지개의 보호 ${i + 1}`)); let lost = false;
  const { start } = await searching({ env: fast, rows, when: { idx: async () => { if (lost) { await wait(12e3); throw new Error('lost'); } } } }), { v } = start('무지개');
  await until(() => v.srcs.every((s) => s.state === 'ok')); v.next(20); v.next(20); lost = true;
  assert.deepEqual([(await v.more(20)).length, v.failed], [0, true]); lost = false; assert.deepEqual([(await v.more(20)).length > 0, v.failed], [true, false]);
});

test('an answer made without a file of the index is not kept: the same question asks again', async () => {
  let lost = true; const { start } = await searching({ rows: [row(1, '국가배상의 요건')], when: { respelled: async () => { if (lost) throw new Error('lost'); return '국가배상'; } } });
  const read = async () => { const { v } = start('국가베상'); await v.probe(); await until(() => !v.waiting); return [v.fixed?.to, v.f.thin, v.avail().length > 0]; };
  assert.deepEqual(await read(), [undefined, true, false]); lost = false; assert.deepEqual(await read(), ['국가배상', undefined, true]);
});

test('a misspelt question whose index could not be had is read as it was meant once the line is back, though it was widened meanwhile', async () => {
  let lost = true; const { start } = await searching({ rows: [row(1, '국가배상의 요건')], when: { idx: () => (lost ? Promise.reject(new Error('lost')) : null), respelled: async () => '국가배상' } }), { v } = start('국가베상');
  await v.probe(); await until(() => !v.waiting); assert.deepEqual([v.fixed, v.avail().length], [null, 0]);
  lost = false; v.start(); v.probe(); await until(() => !v.waiting); assert.deepEqual([v.fixed?.to, v.avail().length], ['국가배상', 1]);
});

test('전체 is told that the words are meant as typed while a source is still silent', async () => {
  const { start } = await searching({ rows: [row(1, '저녁노을의 보호')], when: { kci: new Promise(() => {}), respelled: async () => '' } }), said = [];
  section(start('무지개'), { reads: (x) => said.push(x) }); await until(() => said.length); assert.equal(said[0], null);
});

test('nothing is widened before the index of this device has said what it holds', async () => {
  let say;
  const { start } = await searching({ rows: [row(1, '저녁노을의 보호'), row(2, '노을의 빛')], when: { idx: new Promise((ok) => { say = ok; }) } }), { v } = start('저녁노을');
  await until(() => v.srcs.some((s) => s.base === 'nanet' && s.state === 'ok'));
  assert.equal(v.relax(), false);
  say();
  await until(() => v.srcs.every((s) => s.state === 'ok'));
  assert.deepEqual([v.relax(), v.count().exact, v.count().sim], [false, 1, 0]);
});

test('a topic asked in its own words: the nearest first whatever its first word, and only a paper that holds it all is counted as found', async () => {
  const journals = [['공법연구', '한국공법학회', 60], ['바다공법연구', '한국바다학회', 2], ['가람법학', '가람대학교 법학연구소', 620]];
  const many = (n, from, t, o) => Array.from({ length: n }, (x, i) => row(from + i, t + ' ' + (i + 1), o));
  const rows = [row(1, '무지개다리의 연혁', { a: '별똥별' }), row(2, '달빛산책길의 관리책임', { j: 2 }), row(3, '달빛의 역사와 등산책길', { j: 1 }), row(4, '달빛산책길과 야간통행 — 구름행정법 제7조를 중심으로', { j: 2 }),
    row(5, '달빛산책길의 폐쇄', { j: 2 }), row(6, '야간통행 제한의 한계', { j: 2 }), ...many(6, 10, '달빛산책길조성사업의 회계', { j: 2 }), ...many(55, 100, '공법의 기초', { a: '심청' }), ...many(610, 200, '계약의 해제', { j: 2, a: '성춘향' })];
  const { ask, pfind } = await searching({ rows, journals }), told = async (v) => { do await v.settle(4000); while (await v.probe()); const { exact } = v.count(); return [exact, v.next(30).map((r) => r.t)]; };
  const of = async (q) => told((await ask(q)).v);
  // (달빛 … 산책길 is no 달빛산책길)
  let [exact, l] = await of('공법연구 달빛산책길');
  assert.equal(exact, 0, l.join(' / '));
  assert.ok(l.slice(0, 4).every((t) => /달빛/.test(t)) && !l.some((t) => /공법의 기초/.test(t)), l.join(' / '));   // (on the topic, not that journal's papers on anything)
  // (a long first word is one word: the paper on the two others comes with those on it)
  [, l] = await of('달빛산책길조성사업 야간통행 제한');
  assert.equal(l[0], '야간통행 제한의 한계', l.join(' / '));
  // (a subject before a law and its article)
  [, l] = await of('야간통행 구름행정법 7조');
  assert.equal(l[0], '달빛산책길과 야간통행 — 구름행정법 제7조를 중심으로', l.join(' / '));
  // (a word nobody writes: none, not one whose author and title have two pieces of it)
  assert.deepEqual(await of('별똥다리길'), [0, []]);
  // (a society and its journal, which has nothing on the topic)
  const named = await pfind.journalQuestion('공법학회 공법연구 야간통행', journals), v = pfind.view(pfind.feed(named.q, 'ARTICLE'), 'rel', named.name, journals);
  v.start();
  assert.match((await told(v))[1][0], /야간통행/);
});
