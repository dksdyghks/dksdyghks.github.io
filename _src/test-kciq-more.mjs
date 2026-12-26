// 논문 검색: what the two-letter pieces alone do not answer (kciq/x/, made by _tools/kci_words.py), the narrowing by years and
// open texts, and a question asked again as it was meant. The index is made by the shipped tool of papers made up here: the
// first half in its shards, the rest as the newer rows a device reads whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPart } from './lib-module-harness.mjs';
import { device, published } from './lib-kciq.mjs';
import * as naming from './site/shelf/naming.js';
import * as terms from './site/shelf/terms.js';
import * as paperonly from './site/shelf/paperonly.js';
import { norm, doiKey, mainTitle, titleParts } from './site/shelf/papers.js';

const shelf = new URL('./site/shelf/', import.meta.url);
const paper = (n, t, more = {}) => ({ id: 'ART' + String(n).padStart(9, '0'), t, a: ['갑'], j: '헌법학연구', p: '학회', y: '2020', m: '06', v: '28', i: '4', fp: String(n * 10), ...more });
const PAPERS = [
  paper(1, '憲法裁判의 基準'), paper(2, '選擧運動의 自由'), paper(3, '관습 헌법의 의미'), paper(4, '관습과 헌법'),
  paper(5, '고위공직자범죄수사처의 독립성'), paper(6, 'ESG 공시와 이사의 책임', { ab: 'AI 활용' }), paper(7, 'Fair Trial and Said Rules'),
  paper(8, '형벌의 한계', { ab: '형법 제20조의 해석', open: 1, doi: '10.1000/ABC' }), paper(9, '기본권 충돌의 해결'), paper(10, '충돌하는 기본권', { y: '2018' }),
  paper(11, '선거관리위원회의 구성'), paper(12, '법인의 기본권 주체성', { j: '저스티스', v: '190', i: '', y: '2022' }), paper(13, '감사원의 직무감찰 범위', { a: ['을'], y: '2017' }),
  ...[14, 15, 16, 17, 18].map((n) => paper(n, `선거관리위원회와 헌법재판소 ${n}`, { ab: '가명정보처리자의 의무' })), paper(19, '보호 의무의 범위'), paper(20, '의무'),
];
function build(...rounds) {
  const dir = mkdtempSync(join(tmpdir(), 'kciq-'));
  try {
    execFileSync('python3', ['-B', '-c', `
import json, sys
sys.path.insert(0, sys.argv[1])
import kci_index
for docs in json.load(sys.stdin):
    kci_index.publish(*[(d, sys.argv[2], lambda j: {}, m) for d, m in [kci_index.one_each(docs)]][0])
`, new URL('_tools', shelf).pathname, dir], { input: JSON.stringify(rounds), stdio: ['pipe', 'ignore', 'inherit'] });
    const files = new Map();
    return (name) => { if (!files.has(name)) { try { files.set(name, readFileSync(join(dir, name))); } catch { files.set(name, undefined); } } return files.get(name); };
  } finally { process.on('exit', () => rmSync(dir, { recursive: true, force: true })); }
}
const whole = build(PAPERS), half = build(PAPERS.filter((p, i) => i % 2), PAPERS), bareIndex = (files) => (name) => {   // (an index made before x/)
  if (name !== 'index.json') return files(name);
  const m = JSON.parse(files(name));
  for (const k of Object.keys(m.files)) if (k.startsWith('x/')) delete m.files[k];
  return Buffer.from(JSON.stringify(m));
};
const load = async (files) => { const dev = device(files); return { dev, ...await loadPart(shelf, 'kciq.js', { ...dev.env, paperonly }) }; };
const ids = (r) => r.rows.map((x) => Number(x.id.slice(3)));
const found = async (k, q, o) => ids(await k.search(q, { size: 100, ...o })).sort((a, b) => a - b);

test('a law\'s whole name of several words brings the papers that write it short, also while the index lacks its list', async () => {
  const files = build([paper(1, '집시법의 위헌성'), paper(2, '집회 및 시위에 관한 법률의 위헌성'), paper(3, '집회와 시위의 자유'), paper(4, '중대재해처벌법의 위헌성'), paper(5, '「중대재해 처벌 등에 관한 법률」의 위헌성'), paper(6, '중대재해와 형법')]);
  const older = (name) => { const b = files(name); if (name !== 'x/abbr.json') return b; const d = JSON.parse(b); for (const n of Object.keys(d)) if (n.startsWith('중대재해')) delete d[n]; return Buffer.from(JSON.stringify(d)); };
  for (const f of [files, older]) { const k = await load(f);
    for (const [q, want] of [['집회 및 시위에 관한 법률 위헌성', [1, 2]], ['집시법 위헌성', [1, 2]], ['중대재해 처벌 등에 관한 법률 위헌성', [4, 5]], ['중대재해처벌법', [4, 5]]]) assert.deepEqual(await found(k, q), want, q); }
});
for (const [name, files] of [['in the shards', whole], ['partly newer than them', half]]) test('papers ' + name + ' are found however their words are written', async () => {
  const k = await load(files), v = JSON.parse(files('index.json'));
  assert.equal(v.base, files === whole ? 20 : 10);
  for (const [q, want] of [
    ['헌법재판 기준', [1]], ['憲法裁判', [1, 14, 15, 16, 17, 18]], ['선거운동', [2]], ['選擧運動의 自由', [2]],
    ['관습헌법', [3]], ['공수처', [5]], ['고위공직자범죄수사처', [5]], ['공수처 독립성', [5]],
    ['esg', [6]], ['ai', [6]], ['fair', [7]], ['기본권 충돌', [9, 10]], ['선거관리위윈회', []],
    ['감사원에 의한 직무감찰', [13]], ['형법 제20조', [8]], ['10.1000/abc', [8]], ['공 수 처', [5]], ['"보호의무"', [19]], ['의무 -보호의무', [14, 15, 16, 17, 18, 20]],
  ]) assert.deepEqual(await found(k, q), want, q);
  assert.deepEqual(ids(await k.search('기본권 충돌')), [9, 10]);   // (the words side by side first)
});

test("the papers' journals, years and times cited come packed, and mean the same as unpacked: an index made before, or an engine that cannot unpack, has them as before", async () => {
  const files = build(PAPERS.map((p, i) => ({ ...p, c: String(i * 37 % 300), m: String(i % 12 + 1).padStart(2, '0'), y: String(2000 + i), open: i % 3 ? 0 : 1 }))), older = (name) => { const b = files(name); if (name !== 'index.json') return b; const m = JSON.parse(b); delete m.files['fz.bin']; return Buffer.from(JSON.stringify(m)); };
  const said = async (files, more = {}) => {
    const dev = device(files), k = await loadPart(shelf, 'kciq.js', { ...dev.env, paperonly, ...more }), out = [];
    for (const [q, o] of [['기본권', {}], ['의무', { sort: 'cited' }], ['의무', { sort: 'date', facets: true }], ['헌법', { y0: 2005, y1: 2016 }], ['', { journal: 1, sort: 'cited' }], ['', { open: true }]]) { const r = await k.search(q, { size: 100, ...o }); out.push([ids(r), r.total, r.jFacet]); }
    return [out, dev.requests.filter((n) => /^fz?\.bin/.test(n))];
  };
  const [plain, asked] = await said(older), [packed, now] = await said(files), [old, bin] = await said(files, { DecompressionStream: undefined });
  assert.ok(plain.every(([rows]) => rows.length)); assert.deepEqual([asked, now, bin], [['f.bin'], ['fz.bin'], ['f.bin']]); assert.deepEqual(packed, plain); assert.deepEqual(old, plain);
});

test('what was fetched while the words were typed is not asked for again by the search, and a lost line then does it no harm; the unpacked fields are not fetched before they are asked for', async () => {
  const plain = await load((name) => { if (name !== 'index.json') return whole(name); const m = JSON.parse(whole(name)); delete m.files['fz.bin']; return Buffer.from(JSON.stringify(m)); }); await plain.warm(); assert.ok(plain.dev.requests.includes('order.bin') && !plain.dev.requests.includes('f.bin'), String(plain.dev.requests));
  const k = await load(whole); await k.warm(); const early = [...k.dev.requests]; assert.ok(early.includes('fz.bin') && !early.some((n) => /^[mp]\//.test(n)), String(early));
  assert.deepEqual(await found(k, '기본권 충돌'), [9, 10]); assert.deepEqual(k.dev.requests.slice(early.length).filter((n) => early.includes(n)), []);
  const cut = await load(whole); cut.dev.network.onLine = false; await cut.warm(); cut.dev.network.onLine = true; assert.deepEqual(await found(cut, '기본권 충돌'), [9, 10]);
});
test('without x/ — an index made before, or files that do not come — papers are found as by the pieces alone', async () => {
  const before = await load(bareIndex(whole)), dev = device((name) => (name.startsWith('x/') ? null : whole(name)));
  const cut = { ...await loadPart(shelf, 'kciq.js', { ...dev.env, paperonly }) };
  for (const k of [before, cut]) for (const [q, want] of [['관습헌법', []], ['헌법재판', [14, 15, 16, 17, 18]], ['ai', [6, 7]], ['형법 제20조', [8]], ['10.1000/ABC', [8]], ['"보호의무"', [19]], ['기본권 충돌', [9, 10]]])
    assert.deepEqual(await found(k, q), want, q);
  assert.deepEqual([await found(before, '공수처'), await found(cut, '공수처')], [[], [5]]);
  dev.network.files = whole;   // … and the poorer answer is not kept once they do
  assert.deepEqual(await found(cut, '관습헌법'), [3]);
  assert.deepEqual(await found(cut, 'ai'), [6]);
});

test('a short word asks the network for no more than one small file besides', async () => {
  const k = await load(whole);
  await k.search('선거');
  const extra = k.dev.requests.filter((n) => n.startsWith('x/'));
  assert.equal(extra.length, 1);
  assert.match(extra[0], /^x\/h\d+\.bin$/);
  const v = JSON.parse(published('index.json'));
  const sizes = Object.keys(v.files).filter((n) => /^x\/h/.test(n)).map((n) => published(n).length);
  assert.ok(Math.max(...sizes) < 30000, String(Math.max(...sizes)));
});

test('years and open texts narrow the papers, their count and the journals', async () => {
  for (const files of [whole, half]) {
    const k = await load(files);
    assert.deepEqual(await found(k, '기본권', { y0: 2019, y1: 2022 }), [9, 12]);
    assert.deepEqual(await found(k, '', { open: {} }), [8]);
    const open = { also: new Set(['ART000000009', 'ART000000012']), not: new Set(['ART000000008']) };
    const r = await k.search('기본권', { open, facets: true });
    assert.deepEqual([r.total, r.jFacet.map(([j, n]) => [r.journals[j][0], n]).sort()], [2, [['저스티스', 1], ['헌법학연구', 1]]]);
    assert.deepEqual(await found(k, '', { open }), [9, 12]);
    // (every paper of a journal said yes to, whatever `not` holds)
    const all = await k.search('', { size: 100 }), law = all.rows.filter((x) => x.journal === '저스티스' && x.id).map((x) => x.id).sort();
    const got = await k.search('', { size: 100, open: { journal: (j) => j.journal === '저스티스', not: new Set(law) } });
    assert.ok(law.length); assert.deepEqual(got.rows.filter((x) => x.journal === '저스티스').map((x) => x.id).sort(), law);
    assert.ok(got.rows.every((x) => x.journal === '저스티스' || x.open));
  }
});

test('a record is asked for in the forms it is cited by', async () => {
  const k = await load(whole), s = k.recordScope;
  const as = (q) => { const x = s(q); return x && [x.q, x.y0 ?? x.year, x.y1 ?? x.year, x.vol, x.iss]; };
  assert.deepEqual(as('탄핵 2017-2019'), ['탄핵', 2017, 2019, '', '']);
  assert.deepEqual(as('2017~2019 탄핵'), ['탄핵', 2017, 2019, '', '']);
  assert.deepEqual(as('2023 사전투표'), ['사전투표', '2023', '2023', '', '']);
  assert.deepEqual(['2023 사전투표', '1997-1998 외환위기', '사전투표 2023', '탄핵 2017-2019'].map((q) => !!s(q).lead), [true, true, false, false]);
  assert.deepEqual(as('헌법학연구 28(4)'), ['헌법학연구', '', '', '28', '4']);
  assert.deepEqual(as('헌법학연구 28-4'), ['헌법학연구', '', '', '28', '4']);
  assert.deepEqual(as('저스티스 통권 제190호'), ['저스티스', '', '', '', '190']);
  for (const q of ['2023', '2019-2017', '코로나 19-2', '2023 개정 형사소송법의 주요 내용과 과제', '2024헌나8']) assert.equal(s(q), null, q);
  assert.deepEqual(await found(k, '저스티스', { iss: '190' }), [12]);
  assert.ok(k.inScope(s('탄핵 2017-2019'), { y: '2018' }) && !k.inScope(s('탄핵 2017-2019'), { y: '2020' }));
});

test('a paper registered twice is opened under either number', async () => {
  const twice = [paper(1, '논문의 제목', { fp: '5' }), paper(2, '논문의 제목', { fp: '5', ab: '초록' }), paper(3, '다른 글')], k = await load(build(twice));
  assert.deepEqual(await found(k, '논문의 제목'), [2]);
  assert.equal((await k.article('ART000000001')).id, 'ART000000002');
  assert.deepEqual(await found(k, '', { open: { also: new Set(['ART000000001']) } }), [2]);
});

test('what was meant is found for a slip, a wrong keyboard and a footnote pasted whole', async () => {
  const k = await load(whole);
  assert.equal(await k.respelled('선거관리위윈회'), '선거관리위원회');
  assert.equal(await k.respelled('선거관리위윈회의 구성'), '선거관리위원회의 구성');
  await assert.rejects((await load((name) => (name === 'x/spell.txt' ? null : whole(name)))).respelled('선거관리위윈회'), { code: 'unavailable' });   // (not had: not 'no such word')
  for (const q of ['선거관리위원회', '없는낱말뿐', '헌법', 'constitution', '']) assert.equal(await k.respelled(q), '', q);
  assert.equal(k.fromKeys('tkwjsxnvy'), '사전투표');
  assert.equal(k.fromKeys('rhkstmqgjsqjq'), '관습헌법');
  assert.equal(k.fromKeys('the law'), '');
  assert.equal(await k.respelled('rhkstmqgjsqjq'), '관습헌법');
  const c = (q) => { const x = k.citation(q); return x && [x.title, x.author, x.year]; }, want = ['감사원의 직무감찰, 그 범위', '홍길동', '2017'];
  for (const q of ['홍길동, “감사원의 직무감찰, 그 범위”, 헌법학연구 제28권 제4호, 학회, 2017, 130면', '홍길동, 「감사원의 직무감찰, 그 범위」, 『헌법학연구』 제28권 제4호(2017), 130-150면.',
    '홍길동, 감사원의 직무감찰, 그 범위, 헌법학연구 제28권 제4호, 학회, 2017, 130면', '홍길동(2017). 감사원의 직무감찰, 그 범위. 헌법학연구, 28(4), 130-150.']) assert.deepEqual(c(q), want, q);
  for (const q of ['"선거운동의 자유"', '공법연구 제51집 제3호', '공직선거법 제250조, 제251조', '감사원의 직무감찰, 그 범위']) assert.equal(c(q), null, q);
});

// --- the screen's side (pfind.js): every source held to the narrowing, and the question asked again
const papersRow = (t, more) => ({ id: t, kind: 'ARTICLE', title: t, authors: ['병'], journal: '공법연구', publisher: '학회', year: '2021', ids: {}, ...more });
async function find(q, { library = [], o, files = whole, kind = 'ARTICLE', search = null } = {}) {
  const k = await load(files), asked = [];
  const pfind = await loadPart(shelf, 'pfind.js', { api: { kciSearch: async () => { throw Object.assign(Error(), { code: 'no_key' }); }, markSource() {}, sourceDown: () => true },
    papers: { norm, doiKey, mainTitle, titleParts, clean: (s) => String(s || ''), tidyTitle: (s) => s, search: async (x, y) => { asked.push(x); return search ? search(x, y) : { total: library.length, rows: library.filter((r) => x.split(/\s+/).some((w) => r.title.includes(w))) }; } }, kciq: k, naming, terms, paperonly });
  const f = pfind.feed(q, kind), v = pfind.view(f, 'rel', '', [], o);
  const heard = []; v.start(); f.hear.add(() => heard.push(v.fixed?.to || ''));
  for (let i = 0; i < 200 && (i < 4 || f.mending || v.srcs.some((s) => s.state === 'busy')); i++) await new Promise((ok) => setTimeout(ok, 5));
  return { pfind, f, v, asked, heard, rows: v.next(50).map((r) => r.kci || r.t) };
}
test('a view tells what it asked instead, and keeps to what was typed when that finds papers', async () => {
  let r = await find('선거관리위윈회');
  assert.equal(r.v.fixed.text, '‘선거관리위원회’로 검색했습니다');
  assert.deepEqual([r.v.fixed.from, r.rows.length, r.asked], ['선거관리위윈회', 6, ['선거관리위윈회', '선거관리위원회']]);
  assert.equal(r.pfind.feed('선거관리위윈회', 'ARTICLE'), r.f);   // (back to the question: as it was left)
  r = await find('선거관리위윈회', { library: [papersRow('선거관리위윈회')] });
  assert.deepEqual([r.v.fixed, r.rows], [null, ['선거관리위윈회']]);
  r = await find('을, "감사원의 직무감찰 범위", 헌법학연구 제28권 제4호, 학회, 2017, 130면');
  assert.deepEqual([r.v.fixed.text, r.rows[0], r.v.count().exact], ['논문 제목으로 검색했습니다', 'ART000000013', 1]);
  r = await find('선거관리위원회');
  assert.equal(r.v.fixed, null);
});
test('what was typed can be asked as it was typed', async () => {
  const r = await find('선거관리위윈회'), {pfind} = r;
  const f = pfind.feed('선거관리위윈회', 'ARTICLE', true), v = pfind.view(f, 'rel', '', []);
  assert.notEqual(f, r.f);
  v.start(); for (let i = 0; i < 200 && (i < 4 || v.srcs.some((s) => s.state === 'busy')); i++) await new Promise((ok) => setTimeout(ok, 5));
  assert.deepEqual([v.fixed, f.q, v.count().exact], [null, '선거관리위윈회', 0]);
  assert.equal(pfind.feed('선거관리위윈회', 'ARTICLE').fixed.to, '선거관리위원회');   // (what it was read as is still there to go back to)
});
test('a view is held to the years and the open texts in every source, its count and journals too', async () => {
  const library = [papersRow('기본권의 역사', { year: '2009' }), papersRow('기본권의 미래')];
  let r = await find('기본권', { library, o: { y0: 2020, y1: 2022 } });
  assert.deepEqual([r.rows.sort(), r.v.count().exact], [['ART000000009', 'ART000000012', '기본권의 미래'], 3]);
  assert.equal(r.pfind.view(r.f, 'rel', '', [], { y0: 2020, y1: 2022 }), r.v);
  assert.notEqual(r.pfind.view(r.f, 'rel', '', []), r.v);
  const open = () => ({ also: new Set(['ART000000009', 'ART000000010']), not: new Set() });
  r = await find('기본권', { library, o: { open: open() } });
  assert.deepEqual([r.rows.sort(), r.v.count().n], [['ART000000009', 'ART000000010'], 2]);
  assert.deepEqual([...r.pfind.journalCounts(r.f).values()].map((e) => e.n), [2]);
  assert.equal(r.pfind.view(r.f, 'rel', '', [], { open: open() }), r.v);   // (the same papers in another Set)
});

// --- years before the words, or none of that year; what 국회도서관 can and cannot add to a narrowed view
const YEARS = [paper(1, '1987년 헌법의 성립'), paper(2, '헌법의 해석', { y: '2023' }), paper(3, '헌법과 정치', { y: '2024' }), paper(4, '형벌론', { y: '2023', ab: '헌법' }), paper(5, '헌법 해설 1987헌가12', { y: '2019' }),
  paper(6, '2050 탄소중립과 기본권'), paper(7, '탄소중립의 이행', { y: '2022' }), paper(8, '외환위기 이후의 회사법', { y: '1998' }), paper(9, '외환위기의 교훈', { y: '2022' })].map((p) => ({ ...p, j: '공법연구' }));
test('a year before the words puts its papers first and leaves none out', async () => {
  for (const files of [build(YEARS), build(YEARS.slice(4), YEARS), build(YEARS.slice(0, 4), YEARS)]) {
    const k = await load(files), ask = async (q) => { const s = k.recordScope(q); return ids(await k.search(s.q, { size: 50, ...k.scopeYears(s) })); };
    assert.deepEqual(await ask('1987 헌법'), [1, 2, 3, 5, 4]);   // (named in the title; a case number names none)
    assert.deepEqual(await ask('2023 헌법'), [2, 1, 3, 5, 4]);
    assert.deepEqual(await ask('2050 탄소중립'), [6, 7]);
    assert.deepEqual(await ask('1997-1998 외환위기'), [8, 9]);
    assert.deepEqual(await ask('헌법 2023'), [2, 4]);
  }
  const old = build(YEARS), k = await load((name) => (name === 'x/year.json' ? undefined : old(name)));   // (an index without the list: by the year of each paper)
  assert.deepEqual(ids(await k.search('헌법', { lead: { y0: 2023, y1: 2023 } })).slice(0, 1), [2]);
});
test('a view keeps the papers of every year for a year before the words, and says when a year after them has none', async () => {
  const files = build(YEARS);
  let r = await find('1987 헌법', { files });
  assert.deepEqual([r.rows[0], r.rows.length, r.v.count().exact, r.v.fixed, r.asked], ['ART000000001', 5, 5, null, ['1987 헌법']]);
  r = await find('2023 헌법', { files, library: [papersRow('헌법의 미래', { year: '2020' })] });
  assert.deepEqual([r.rows[0], r.rows.includes('헌법의 미래')], ['ART000000002', true]);
  assert.notEqual(r.pfind.feed('헌법 2023', 'ARTICLE'), r.f);
  r = await find('헌법 2023', { files });
  assert.deepEqual([r.rows.sort(), r.v.fixed], [['ART000000002', 'ART000000004'], null]);
  r = await find('헌법 1987', { files, library: [papersRow('헌법의 미래', { year: '2020' })] });
  assert.equal(r.v.fixed.text, '모든 연도에서 검색했습니다');
  assert.deepEqual([r.rows[0], r.rows.length], ['ART000000001', 6]);
  r = await find('탄소중립 1987', { files, library: [papersRow('탄소중립의 옛글', { year: '1987' })] });
  assert.deepEqual([r.v.fixed, r.rows], [null, ['탄소중립의 옛글']]);
  r = await find('없는낱말 1987', { files });
  assert.deepEqual([r.v.fixed, r.rows], [null, []]);
});
const pages = (n, row) => async (x, { page }) => ({ total: n * 20, rows: page > n ? [] : Array.from({ length: 20 }, (_, i) => row((page - 1) * 20 + i)) });
test('only open texts: the library, which does not say which are, is not read on', async () => {
  const library = pages(10, (n) => papersRow('기본권의 연구 ' + n)), o = { open: { also: new Set(['ART000000009']), not: new Set() } };
  const r = await find('기본권', { search: library, o }), n = r.asked.length;
  assert.deepEqual([r.rows, r.v.countLine(), r.v.hasMore()], [['ART000000009'], '1편', false]);
  await r.v.more(20); assert.equal(r.asked.length, n);
  assert.equal((await find('기본권', { search: library })).v.hasMore(), true);
});
test('theses of the years chosen: the first screen reads on, and the count says there may be more', async () => {
  const theses = (every) => pages(10, (n) => papersRow('기본권의 연구 ' + n, { kind: 'THESIS', year: n % every ? '2001' : '2021' }));
  let r = await find('기본권', { search: theses(10), kind: 'THESIS', o: { y0: 2020 } });
  assert.deepEqual([r.asked.length, r.rows.length, r.v.countLine()], [3, 6, '6편 이상']);
  r = await find('기본권', { search: theses(1), kind: 'THESIS', o: { y0: 2020 } });
  assert.deepEqual([r.asked.length, r.rows.length], [1, 20]);
  r = await find('기본권', { search: theses(10), kind: 'THESIS' });
  assert.deepEqual([r.asked.length, r.v.countLine()], [1, '200편']);
  r = await find('기본권', { search: pages(2, (n) => papersRow('기본권의 연구 ' + n, { kind: 'THESIS', year: n ? '2001' : '2021' })), kind: 'THESIS', o: { y0: 2020 } });
  assert.deepEqual([r.asked.length, r.v.countLine()], [2, '1편']);
});
test("한글's own marks are read as they were meant, and what no font can show is left out", async () => {
  const k = await load(build([paper(1, '\u{F0854}중대재해처벌법\u{F0855}의 위상 - 판결을 중심으로 - \u{F0848}', { ab: '업무상\uF09E이론상 \u{F0850}처분 등\u{F0851}에\uF000 해당' }), paper(2, '보통의 제목 -')]));
  const one = async (q) => (await k.search(q, { size: 9 })).rows[0], first = await one('위상');
  assert.equal(first.t, '『중대재해처벌법』의 위상 - 판결을 중심으로'); assert.equal(first.ab, '업무상·이론상 ‘처분 등’에 해당'); assert.equal((await one('보통')).t, '보통의 제목 -');
});
test('hanja and Hangul are one in a constrained question', async () => {
  const k = await load(build([paper(1, '상법 제806조 및 제808조에 관한 大法院判決 評釋'), paper(2, '行政理論의 變遷'), paper(3, '憲法 제12조의 意味'), paper(4, '\uf967當利得의 返還'), paper(5, '행정이론의 비판')]));
  for (const [q, want] of [['상법 제806조 및 제808조에 관한 대법원판결 평석', [1]], ['"행정이론"', [2, 5]], ['"行政理論"', [2, 5]], ['행정이론 -변천', [5]], ['헌법 제12조', [3]], ['부당이득', [4]], ['부당이득 반환', [4]]])
    assert.deepEqual(await found(k, q), want, q);
});
test('a verb in hanja that only asks: the words after it are each looked for as themselves', async () => {
  const k = await load(build([paper(1, '행정청의 부작위와 위헌확인'), paper(2, '該當性과 不作爲'), paper(3, '不作爲 違憲確認의 要件'), paper(4, '부작위의 위법성')]));
  for (const q of ['해당하는지 부작위 위헌확인', '該當하는지 不作爲 違憲確認', '해당하는지 不作爲 위헌확인']) assert.deepEqual(await found(k, q), [1, 3], q);
});

test('a file of x/ that is late is waited for: only one that cannot be had leaves the answer to the words alone', async () => {
  const late = device(async (name) => { if (name.startsWith('x/')) await new Promise((ok) => setTimeout(ok, 60)); return whole(name); });   // (a clock a hundred times as fast: six seconds)
  const k = await loadPart(shelf, 'kciq.js', { ...late.env, paperonly, setTimeout: (fn, ms) => setTimeout(fn, ms / 100) });
  assert.deepEqual(await found(k, '선거 운동'), [2]);   // (選擧運動)
  for (const [stuck, q, want] of [[/^x\/h/, '관습', [3, 4]], [/^x\/j/, '선거관리위원회', [11, 14, 15, 16, 17, 18]], [/^x\/year/, '2020 기준', [1]], [/^x\/abbr/, '감사원', [13]], [/^x\/l/, 'ESG 공시', [6]]]) {
    const k = await load((name) => (stuck.test(name) ? null : whole(name))), scope = k.recordScope(q);
    const got = ids(await k.search(scope ? scope.q : q, { size: 100, ...(scope ? k.scopeYears(scope) : {}) })).sort((a, b) => a - b);
    for (const id of want) assert.ok(got.includes(id), q + ' ' + got);
  }
});

test('an issue with its year, a year before an exclusion, a statute all in hanja, and OR', async () => {
  const k = await load(whole), s = k.recordScope;
  for (const q of ['헌법학연구 제28권 제4호 2020', '헌법학연구 제28권 제4호, 2020', '헌법학연구 제28권 제4호(2020)', '헌법학연구 제28권 제4호 (2020)', '헌법학연구 28(4), 2020'])
    assert.deepEqual([s(q)?.q, s(q)?.vol, s(q)?.iss, s(q)?.year], ['헌법학연구', '28', '4', '2020'], q);
  for (const q of ['2020 -의무', '2019-2020 -의무']) assert.equal(s(q), null, q);
  assert.deepEqual(await found(k, '刑法 第20條'), await found(k, '형법 제20조'));
  assert.deepEqual(await found(k, '의무 刑法 第20條'), await found(k, '의무 형법 제20조'));
  assert.deepEqual(await found(k, '기본권 OR 충돌'), await found(k, '기본권 충돌'));
});
