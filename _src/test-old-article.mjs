import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadShelf, loadPart} from './lib-module-harness.mjs';

// An article of a law wholly revised under its own name: which 헌재 decisions and judgments are on today's and which on the old
// one of the number, how the lists part and count them, and '구 …법 제N조' as a question. Invented law, cases and index.
const DAYS = {days: ['2021-01-12', '2007-05-11'], ends: ['2022-01-13', '2007-05-11'], by: ['2022-01-13', '2008-05-11']}, NEW = '2021. 1. 12. 전부개정 전 ', OLD = '2007. 5. 11. 전부개정 전 ';
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) {
  const at = new URL(dir, import.meta.url);
  const [real, terms, cases] = await Promise.all([import(`./${dir}/laws.js`), import(`./${dir}/terms.js`), import(`./${dir}/cases.js`)]);

  // the courts' index, played: rows [court, yyyymmdd, enbanc] in its order, and which of them name which article
  const index = async (rows, cites, more = {}) => {
    const files = {'v.json': {v: 't', fmt: 2, n: rows.length, shards: 1, block: 4, arts: [].concat(cites).length, courts: ['대법원', '서울고등법원', '가상지방법원'], cats: ['일반행정'], lead: 10}};
    [].concat(cites).forEach((x, i) => { files[`a/${i}.json`] = x; });
    for (let i = 0; i * 4 < rows.length; i++) files[`m/${i}.tsv`] = rows.slice(i * 4, i * 4 + 4).map(([c, d, eb = 0], k) => `20${String(i * 4 + k).padStart(2, '0')}두${i * 4 + k + 1}\t${c}\t${d}\t가상 사건\t0\t\t${eb}\t0`).join('\n');
    const read = [], fetch = async (u) => { const f = String(u).replace(/^.*\/precq\//, '').replace(/\?.*$/, ''); read.push(f); const x = files[f]; return {ok: x !== undefined, json: async () => structuredClone(x), text: async () => x}; };
    const laws = {...real, oldLaw: () => null, oldArticlesOf: () => [], wasArticles: () => [], wholeOf: async () => DAYS, courtCase: async () => ({laws: ''}), ...more};
    return {read, files, ...await loadPart(at, 'precq.js', {...laws, terms, fetch, store: {get: async () => null, put: async () => {}, keys: async () => []}, navigator: {onLine: true}})};
  };
  const days = (...xs) => xs.map(([c, ...ds]) => ds.map((d) => [c, d])).flat();
  const say = (r) => r.rows.map((x) => [x.no.replace(/^.*두/, ''), x.was || '', x.oldName || ''].filter(Boolean).join(' '));

  test(dir + ' judgments on the old article of a number come after those on today\'s, group by group', async () => {
    const rows = days([0, '20240105', '20220203', '20210505', '20100303', '20060707'], [1, '20230101', '20211212', '20050505'], [2, '20220113', '20220112', '20070510']);
    const q = await index(rows, {'가상법|22': rows.map((_, i) => i)});
    const r = await q.citingAll('가상법', 22, 0), was = (u, ...ns) => ns.map((n) => `${n} ${u}제22조 가상법 제22조`);
    assert.deepEqual([r.total, r.now], [11, 4]);
    assert.deepEqual(say(r), ['1', '2', '6', '9', ...was(NEW, 3, 4, 7, 10), ...was(OLD, 5, 8, 11)]);
    // a page is a stretch of the same order
    const p2 = await q.citingAll('가상법', 22, 0, 2, 4); assert.deepEqual([say(p2), p2.now], [was(NEW, 3, 4, 7, 10), 4]);
    // '구 가상법 제22조' asked: only those
    const o = await q.citingAll('가상법', 22, 0, 1, 20, true); assert.deepEqual([o.total, o.now, say(o)], [7, 7, [...was(NEW, 3, 4, 7, 10), ...was(OLD, 5, 8, 11)]]);
    // a law never wholly revised: one list, as before
    const n = await (await index(rows, {'가상법|22': [0, 4]}, {wholeOf: async () => null})).citingAll('가상법', 22, 0); assert.deepEqual([n.total, n.now, say(n)], [2, 2, ['1', '5']]);
  });
  test(dir + ' a long list is parted as one by one, from a few of its lines', async () => {
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const day = (y) => `${y}${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`;
    const rows = [[0, 40], [0, 160], [1, 120], [2, 180]].flatMap(([c, n], g) => Array.from({length: n}, () => day(1995 + Math.floor(rnd() * 30))).sort().reverse().map((d) => [c, d, g === 0 ? 1 : 0]));
    const q = await index(rows, {'가상법|22': rows.map((_, i) => i)}), r = await q.citingAll('가상법', 22, 0, 1, 1000);
    const read = q.read.filter((f) => /^m\//.test(f)).length;
    const until = (d) => { const x = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`; return x < DAYS.by[1] ? 2 : x < DAYS.by[0] ? 1 : 0; };
    const want = [0, 1, 2].flatMap((k) => rows.flatMap(([, d], i) => (until(d) === k ? [i + 1] : [])));
    assert.deepEqual(r.rows.map((x) => Number(x.no.replace(/^.*두/, ''))), want); assert.equal(r.now, rows.filter(([, d]) => !until(d)).length);
    const one = await index(rows, {'가상법|22': rows.map((_, i) => i)}); await one.citingAll('가상법', 22, 0, 1, 1);
    assert.ok(one.read.filter((f) => /^m\//.test(f)).length < read / 2);   // (one row wanted: not every line is read to part the list)
  });
  test(dir + ' a judgment after the day that names the old text is on the old article; what today\'s article was comes with it', async () => {
    const rows = days([0, '20240105', '20230505', '20220707', '20200101', '20190303'], [1, '20190101']), laws = {
      '2023. 5. 5.': '[1] 구 가상법(2021. 1. 12. 법률 제17893호로 전부개정되기 전의 것, 이하 같다) 제22조', '2022. 7. 7.': '가상법 제22조, 구 가상법(2020. 1. 1. 법률 제1호로 개정되기 전의 것) 제9조', '2024. 1. 5.': '가상법 제22조'};
    const courtCase = async (ref) => { const d = Object.keys(laws).find((x) => ref.includes(x.replace(/\. ?/g, '-').replace(/-(\d)(?=-)/g, '-0$1').replace(/-$/, '')) || ref.includes(x)); return d ? {laws: laws[d]} : null; };
    // (one that names both old articles is under what today's was, once)
    const cites = {'가상법|22': [0, 1, 2, 3, 4], '가상법|17': [2, 4, 5]}, wasArticles = (law, art) => (art === 22 ? [{art: 17, sub: 0, upto: '2021-01-12'}] : []);
    const byDay = await (await index(rows, cites, {wasArticles})).citingAll('가상법', 22, 0);
    assert.deepEqual([byDay.now, say(byDay)], [3, ['1', '2', '3', `5 ${NEW}제17조 가상법 제17조`, `6 ${NEW}제17조 가상법 제17조`, `4 ${NEW}제22조 가상법 제22조`]]);
    const read = await (await index(rows, cites, {wasArticles, courtCase})).citingAll('가상법', 22, 0);
    assert.deepEqual([read.now, say(read)], [2, ['1', '3', `5 ${NEW}제17조 가상법 제17조`, `6 ${NEW}제17조 가상법 제17조`, `2 ${NEW}제22조 가상법 제22조`, `4 ${NEW}제22조 가상법 제22조`]]);
  });
  test(dir + ' a judgment of the years after whose text is late or not had: said, and right when asked again', async () => {
    const rows = days([0, '20240105', '20230505', '20200101']), said = (ref, n) => (/2023/.test(ref) ? {laws: `구 가상법(2021. 1. 12. 법률 제1호로 전부개정되기 전의 것) 제${n}조`} : {laws: '가상법 제22조'});
    const asks = async (cites, n, more = {}) => {
      let come, how = () => new Promise((r) => { come = r; }); const q = await index(rows, cites, {...more, courtCase: (ref) => how(ref)}), ask = async () => { const r = await q.citingAll('가상법', 22, 0); return [r.total, r.now, r.miss]; };
      const t = Date.now(), late = await ask(); assert.ok(Date.now() - t < 4000);   // (one that never comes holds nothing up)
      how = async () => { throw new Error('down'); }; const down = await ask(); how = async (ref) => said(ref, n); return [late, down, await ask()];
    };
    // those that name the number asked are all counted, whichever text they are on: the total stands
    assert.deepEqual(await asks({'가상법|22': [0, 1, 2]}, 22), [[3, 2, 'soon'], [3, 2, 'soon'], [3, 1, '']]);
    // one that names what the article was may be on another: not counted until it is read
    assert.deepEqual(await asks({'가상법|22': [2], '가상법|17': [1]}, 17, {wasArticles: () => [{art: 17, sub: 0, upto: '2021-01-12'}]}), [[1, 0, 'whole'], [1, 0, 'whole'], [2, 0, '']]);
  });

  test(dir + ' until when the text before a 전부개정 stood: its 시행일 where it is known, else a year on; not reached is no none', async () => {
    const now = new Date(Date.now() + 9 * 36e5).getUTCFullYear(), day = (y) => `${y}-02-29`, files = {'lawidx.json': {가상법: ['가상법', ''], 가정법: ['가정법', ''], 가령법: ['가령법', ''], 새법: ['새법', ''], 온법: ['온법', ''], 첫법: ['첫법', ''], 감염병의예방및관리에관한법률: ['감염병의 예방 및 관리에 관한 법률', '']},
      'lawhist/index.json': {laws: {가상법: ['법률'], 온법: ['법률']}, head: 'h', built: '20260101'},
      'lawhist/가상법/법률/2.json': {arts: {20: [{how: 'whole', d: '2021-01-12', eff: '20220113', text: 'x'}, {how: 'part', d: '2015-01-01', eff: '20150101'}]}},
      'lawhist/온법/법률/2.json': {arts: {20: [{how: 'whole', d: day(now), eff: `${now + 1}0301`}]}}};
    const whole = {files: {'가상법/법률': [['2021-01-12', 'x', ''], ['2007-05-11', 'y', '']], '가정법/법률': [['2020-12-29', 'z', '']], '새법/법률': [[day(now), 'z', '']], '온법/법률': [[day(now), 'z', ''], ['1999-01-05', 'z', '']], '첫법/법률': [['2002-02-04', '', '']], '감염병의예방및관리에관한법률/법률': [['2009-12-29', '', '']]}};
    let down = false; const of = async () => loadPart(at, 'laws.js', {api: {isOffline: () => false}, store: {get: async () => null, put: async () => {}}, navigator: {onLine: true},
      fetch: async (u) => { const f = decodeURIComponent(String(u)).replace(/^.*?(?=lawidx|lawhist)/, '').replace(/[?].*$/, ''), x = /whole/.test(f) ? !down && whole : files[f]; return {ok: !!x, status: x ? 200 : 504, json: async () => x}; }});
    const {wholeOf, stoodUntil} = await of(), unknown = {code: 'unavailable'};
    down = true; await assert.rejects(wholeOf('가정법', 19), unknown);
    down = false; assert.deepEqual(await wholeOf('가정법', 19), {days: ['2020-12-29'], ends: ['2020-12-29'], by: ['2021-12-29']});   // (asked again)
    assert.deepEqual(await wholeOf('가상법', 22), {days: ['2021-01-12', '2007-05-11'], ends: ['2022-01-13', '2007-05-11'], by: ['2022-01-13', '2008-05-11']});
    assert.equal(await wholeOf('가령법', 1), null);
    // the day a law was made is no 전부개정 of it, unless that day gave a law of another name its new one
    assert.equal(await wholeOf('첫법', 70), null); assert.deepEqual((await wholeOf('감염병의 예방 및 관리에 관한 법률', 1)).days, ['2009-12-29']);
    // one of this year: in force or not? where the record says it is not yet, only those before it count
    await assert.rejects(wholeOf('새법', 1), unknown); assert.deepEqual((await wholeOf('온법', 20)).days, ['1999-01-05']);
    // a case of the year between is on the old text; a version note is held against the 공포일 (one after it names the new text)
    const w = await wholeOf('가정법', 19), on = (d, t) => stoodUntil(w, d, t, '가정법', 19);
    assert.deepEqual([on('2021. 1. 14.', ''), on('2021. 1. 14.', '가정법 제19조'), on('2023. 5. 5.', '가정법 제19조'), on('2023. 5. 5.', '구 가정법(2020. 12. 29. 법률 제1호로 전부 개정되기 전의 것) 제19조'),
      on('2023. 5. 5.', '구 가정법(2021. 5. 1. 법률 제2호로 개정되기 전의 것) 제19조')], ['2020-12-29', '2020-12-29', '', '2020-12-29', '']);
  });
  test(dir + ' a long list of recent judgments: those nearest the day are read first', async () => {
    const rows = [...Array.from({length: 30}, (_, i) => [0, `${2029 - Math.floor(i / 6)}0${6 - (i % 6)}01`]), [0, '20200101'], ...Array.from({length: 9}, (_, i) => [1, `2024010${9 - i}`])], read = [];
    const courtCase = async (ref) => { read.push(ref); return {laws: /2025-0[12]-01/.test(ref) ? '구 가상법(2021. 1. 12. 법률 제1호로 전부개정되기 전의 것) 제22조' : '가상법 제22조'}; };
    const q = await index(rows, {'가상법|22': rows.map((_, i) => i)}, {courtCase}), r = await q.citingAll('가상법', 22, 0, 1, 99);
    assert.deepEqual([read.length, r.total, r.now, r.miss, say(r).slice(-3)], [20, 40, 37, 'soon', ['29', '30', '31'].map((n) => `${n} ${NEW}제22조 가상법 제22조`)]);
    // asked again, the others: each once
    const all = await q.citingAll('가상법', 22, 0, 1, 99); assert.deepEqual([read.length, new Set(read).size, all.total, all.now, all.miss], [39, 39, 40, 37, '']);
  });
  test(dir + ' the pages after are of the list shown, though the article was asked again meanwhile: none lost, none twice', async () => {
    const rows = [...Array.from({length: 10}, (_, i) => [0, `202512${20 - i}`]), ...Array.from({length: 10}, (_, i) => [0, `202312${30 - i}`]), ...Array.from({length: 20}, (_, i) => [1, `202511${30 - i}`])], had = new Set();
    // (each text comes at the second asking only)
    const courtCase = async (ref) => { if (!had.has(ref)) { had.add(ref); throw new Error('down'); } return {laws: /2023/.test(ref) ? '구 가상법(2021. 1. 12. 법률 제1호로 전부개정되기 전의 것) 제22조' : '가상법 제22조'}; };
    const q = await index(rows, {'가상법|22': rows.map((_, i) => i)}, {courtCase}), shown = [];
    const {caseAsks} = await screens({precq: q}), ask = (await caseAsks('가상법 제22조')).secs.find(([kind]) => kind === 'court')[2];
    shown.push(...(await ask(1)).rows); for (let i = 0; i < 3; i++) await q.citingAll('가상법', 22, 0);   // (the article watched is counted, 법령 of it opened)
    shown.push(...(await ask(2)).rows); assert.deepEqual([shown.length, new Set(shown.map((x) => x.no)).size], [40, 40]);
  });
  test(dir + ' a judgment whose text the record does not have is settled by its day: nothing is left to ask', async () => {
    let asked = 0; const q = await index(days([0, '20240105', '20200101']), {'가상법|22': [0, 1]}, {courtCase: async () => { asked++; return null; }});
    for (let i = 0; i < 2; i++) { const r = await q.citingAll('가상법', 22, 0); assert.deepEqual([r.total, r.now, r.miss, asked], [2, 1, '', 1]); }
  });
  test(dir + ' where a 전부개정 parts a list, or an old name\'s part of it, not reached: said, and asked again', async () => {
    const rows = days([0, '20240105', '20230101', '20200101', '20190101']); let down = true;
    const q = await index(rows, {'가상법|22': [0, 1, 2, 3]}, {wholeOf: async () => { if (down) throw new Error('down'); return DAYS; }}), ask = (p) => q.citingAll('가상법', 22, 0, p, 2);
    const first = await ask(1); assert.deepEqual([say(first), first.now, first.miss], [['1', '2'], 4, 'whole']);
    down = false; assert.deepEqual(say(await ask(2)), ['3', '4']);   // (the page after is of the list shown)
    const again = await ask(1); assert.deepEqual([say(again), again.now, again.miss, say(await ask(2))], [['1', '2'], 2, '', [`3 ${NEW}제22조 가상법 제22조`, `4 ${NEW}제22조 가상법 제22조`]]);
    // the file of the name it had before
    const o = await index(rows, [{'가상법|22': [0, 1]}, undefined], {wholeOf: async () => null, oldArticlesOf: () => [{name: '옛가상법', art: 22, sub: 0}]});
    const some = await o.citingAll('가상법', 22, 0); assert.deepEqual([some.total, some.miss], [2, 'part']);
    o.files['a/1.json'] = {'옛가상법|22': [2]}; const all = await o.citingAll('가상법', 22, 0); assert.deepEqual([all.total, all.miss], [3, '']);
  });

  test(dir + ' 구 …법 제N조 is read as an old article, and nothing else is', () => {
    const {oldArticleQuery, articleQuery, noteUntil} = real, ask = (q) => { const a = oldArticleQuery(q); return a && [a.law, a.art, a.para, a.was]; };
    assert.deepEqual(ask('구 지방자치법 제22조'), ['지방자치법', 22, 0, '구']);
    assert.deepEqual(ask('구 지방자치법 제22조 제1항').slice(1, 3), [22, 1]);
    assert.equal(ask('구 지방자치법(2021. 1. 12. 법률 제17893호로 전부개정되기 전의 것) 제22조')[3].slice(0, 12), '2021. 1. 12.');
    // 구 written on to the name of a law, unless the two together are one's
    real.addLawNames(['구가상보건법']); assert.deepEqual(['구지방자치법 제22조', '구집회 및 시위에 관한 법률 11조'].map(ask), [['지방자치법', 22, 0, '구'], ['집회및시위에관한법률', 11, 0, '구']]);
    assert.deepEqual([articleQuery('구지방자치법 제22조'), ask('구가상보건법 제3조'), articleQuery('구가상보건법 제3조').law], [null, null, '구가상보건법']);
    for (const q of ['구미시 조례 제3조', '구속 제1조', '지방자치법 제22조', '구법', '구 지방자치법']) assert.equal(ask(q), null, q);
    assert.equal(articleQuery('구 지방자치법 제22조'), null);   // (never read as today's)
    assert.deepEqual(['구', '2021. 1. 12. 전부 개정 전', '2009. 4. 1. 개정 전', '2006. 3. 1. 개정 전', '2022. 5. 1. 개정된 것', ''].map((n) => noteUntil(DAYS, n)), ['2021-01-12', '2021-01-12', '2021-01-12', '2007-05-11', '', '']);
  });

  // the screens. A section's list as they fill it: its HTML, what they look for in it
  const section = () => {
    let html = ''; const n = {textContent: ''}, more = {remove() { html = html.replace(/<button type="button" class="more">.*?<\/button>/, ''); }};
    const list = {get html() { return html; }, set innerHTML(x) { html = x; }, get innerHTML() { return html; }, insertAdjacentHTML: (w, x) => { html = w === 'afterbegin' ? x + html : html + x; },
      querySelector: (s) => (s === '.more' ? (html.includes('class="more"') ? more : null) : html.includes(s.slice(1)) ? {} : null), querySelectorAll: (s) => (s === '.lrow' ? html.match(/class="lrow[ "]/g) || [] : []), lastElementChild: more};
    const sec = {dataset: {}, classList: {contains: () => false, remove() {}, toggle() {}, add() {}}, querySelector: (s) => (s === '.law-list' ? list : s === '.sec-n' ? n : null)};
    return {box: {querySelector: () => sec}, list, n};
  };
  const lawsOf = (more) => ({...real, oldLaw: () => null, wholeOf: async () => DAYS, lawOf: async (x) => ({name: x}), unconstList: null, ...more});
  const screens = (env = {}, {parts = [], ...opts} = {}) => loadShelf(at, ['app-law-screens.js', ...parts], {cases, precq: {words: () => []}, laws: lawsOf(), ...env}, {...opts, expose: ['fillSec', 'csTimeline', 'casesLink', ...(opts.expose || [])]});
  const rowsOf = (now, ...olds) => [...Array.from({length: now}, (_, i) => ({no: `2024헌바${i + 1}`, name: '가상 사건', date: '2024. 5. 30.', result: '합헌', target: '가상법 제22조'})),
    ...olds.flatMap(([was, k, year]) => Array.from({length: k}, (_, i) => ({no: `${year}헌바${i + 1}`, name: '가상 사건', date: `${year}. 5. 30.`, result: '위헌', target: '가상법 제22조', oldName: '가상법 제22조', was})))];

  test(dir + ' the list parts the old article\'s under one line each, also after 더 보기, and counts them apart', async () => {
    const {fillSec, countOf} = await screens(), all = rowsOf(3, [NEW + '제22조', 4, 2015], [OLD + '제22조', 2, 2001]);
    const ask = async (p) => ({total: 9, now: 3, rows: all.slice((p - 1) * 4, p * 4)}), {box, list, n} = section();
    for (const p of [1, 2, 3]) await fillSec(box, 'law', ask, () => true, false, p);
    const heads = [...list.html.matchAll(/<p class="none pq-near">([^<]*)<\/p>|data-case-open="([^"]*)"/g)].map((m) => m[1] || m[2]);
    assert.deepEqual(heads, ['2024헌바1', '2024헌바2', '2024헌바3', NEW + '제22조', '2015헌바1', '2015헌바2', '2015헌바3', '2015헌바4', OLD + '제22조', '2001헌바1', '2001헌바2']);
    assert.equal(n.textContent, '3건 · 전부개정 전 6건');
    const only = section(); await fillSec(only.box, 'law', async () => ({total: 6, now: 0, rows: all.slice(3)}), () => true); assert.equal(only.n.textContent, '전부개정 전 6건');
    const none = section(); await fillSec(none.box, 'law', async () => ({total: 3, now: 3, rows: all.slice(0, 3)}), () => true); assert.equal(none.n.textContent, '3건');
    assert.deepEqual([countOf({total: 9, now: 3}), countOf({total: 3, now: 3}), countOf({total: 30, exact: 4}), countOf({total: 1200})], ['3건(전부개정 전 6건)', '3건', '4건', '1,200건']);
    // what was not reached is said beside the count, and where there would be 'none'
    const part = section(); await fillSec(part.box, 'law', async () => ({total: 9, now: 3, rows: all.slice(0, 4), miss: 'part'}), () => true); assert.equal(part.n.textContent, '3건 · 전부개정 전 6건 · 일부 미확인');
    const mixed = section(); await fillSec(mixed.box, 'law', async () => ({total: 9, now: 9, rows: all.slice(0, 4), miss: 'whole'}), () => true); assert.equal(mixed.n.textContent, '9건 · 전부개정 전 것 포함 가능');
    const soon = section(); await fillSec(soon.box, 'law', async () => ({total: 9, now: 4, rows: all.slice(0, 4), miss: 'soon'}), () => true); assert.equal(soon.n.textContent, '4건 · 전부개정 전 5건 이상');
    assert.deepEqual([countOf({total: 9, now: 9, miss: 'whole'}), countOf({total: 9, now: 3, miss: 'part'}), countOf({total: 0, now: 0, miss: 'part'}), countOf({total: 9, now: 3, miss: 'whole'}), countOf({total: 0, now: 0, miss: 'whole'})], ['9건(전부개정 전 것 포함 가능)', '3건(전부개정 전 6건 · 일부 미확인)', '0건(일부 미확인)', '3건(전부개정 전 6건 이상)', '0건(일부 미확인)']);
  });
  test(dir + ' a law\'s decisions, not all read yet: listed without a number, on every screen that counts them', async () => {
    const {fillSec, countOf, casesCount} = await screens({}, {parts: ['app-find-all.js']}), all = rowsOf(30), {box, list, n} = section(), r = {total: 30, rows: all.slice(0, 20), cut: true, miss: ''};
    await fillSec(box, 'law', async (p) => ({...r, rows: all.slice((p - 1) * 20, p * 20)}), () => true); assert.deepEqual([n.textContent, />([^<]*)<\/button>$/.exec(list.html)[1]], ['', '더 보기']);
    assert.deepEqual([countOf(r), countOf({...r, miss: 'part'}), casesCount({hj: r, court: {total: 7, exact: 7, rows: []}})], ['있음', '있음(일부 미확인)', '헌재 결정 있음 · 법원 판결 7건']);
  });
  test(dir + ' a count of two parts is read whole on a phone: under its heading, or in two lines at the head of 전체\'s part', () => {
    const css = readFileSync(new URL(dir + '/app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), rule = (s) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].trim() === s).map((m) => m[2]).join(' ');
    assert.match(rule('.src-mode .law-res:not(.of-res) .slot-h:is(:has(> .cs-nar), :has(> .sec-n:not(:empty)):not(:has(> small, > .slot-more)))'), /flex-wrap: wrap/); assert.match(rule('.of-res .slot-h > .sec-n'), /white-space: normal/);
  });
  test(dir + ' the flow by year is of the article asked, not of the number\'s old ones', async () => {
    const {csTimeline} = await screens(), all = rowsOf(3, [NEW + '제22조', 4, 2015]), hjq = {byArticle: async () => ({total: 7, now: 3, rows: all, all: all.slice(0, 3)})}, {caseAsks} = await screens({hjq});
    const html = (await (await caseAsks('가상진흥법 제22조')).secs[0][2](1, '')).timeline;
    assert.equal((html.match(/data-tl=/g) || html.match(/2024헌바\d/g) || []).length > 0, true); assert.doesNotMatch(html, /2015헌바/); assert.doesNotMatch(html, /위헌·헌법불합치 [1-9]/);
    // (a decision of joined cases is named as it is cited; its dot leads to its row by the bare number)
    const one = csTimeline([{...all[0], joined: true}, all[1]]); assert.match(one, /title="2024년 · 2024헌바1등 합헌, 2024헌바2 합헌"/); assert.match(one, /data-tln="2024헌바1"/);
  });
  test(dir + ' the flow by year has a dot only for a decision whose result was read, says how many were not, and none is drawn of cases still pending', async () => {
    const {csTimeline} = await screens(), flow = (...rows) => csTimeline(rows), wait = (n) => ({no: `2025헌바${n}`, name: '가상 사건', date: '', result: '심리중', target: ''});
    assert.equal(await flow(wait(1), wait(2)), '');
    const [a, b, c] = rowsOf(3), html = await flow(wait(1), a, b, {...c, result: ''}); assert.match(html, /연도별 결정 4건: 합헌·기각 등 2건 · 심리중 1건 · 결론 미확인 1건/); assert.doesNotMatch(html, /2024헌바3/);
  });
  test(dir + ' 구 …법 제N조: its lists ask for the old ones only; no holdings filed under today\'s 헌법', async () => {
    const asked = [], none = {total: 0, now: 0, rows: []}, byLawAll = async (law, art, para, page, old, sub) => { asked.push(['hj', old, sub]); return none; }, citingAll = async (law, art, sub, page, size, old) => { asked.push(['ct', old, sub]); return none; };
    const {caseAsks} = await screens({cases: {...cases, byLawAll}, hjq: {byArticle: async (a, n, o) => { asked.push(['ix', o.old, a.sub]); return {...none, all: [], nos: []}; }}, precq: {citingAll}});
    const run = async (q) => { asked.length = 0; const a = await caseAsks(q); for (const [, , ask] of a.secs) await ask(1); return [a.way.includes('aria-label="구 '), a.secs.map((s) => s[0]), [...new Set(asked.map(String))]]; };
    assert.deepEqual(await run('구 가상진흥법 제22조'), [true, ['hj', 'court', 'law'], ['ix,true,0', 'ct,true,0', 'hj,true,0']]);
    assert.deepEqual(await run('가상진흥법 제22조의3'), [false, ['hj', 'court', 'law'], ['ix,false,3', 'ct,false,3', 'hj,false,3']]);
    assert.deepEqual((await run('구 헌법 제9조')).slice(0, 2), [true, ['court']]); assert.deepEqual((await run('헌법 제10조'))[1], ['hj', 'court']);
  });
  // what took an old article's place. The law's record is played: its two 전부개정, two old articles of one number, today's text
  const successorOf = async (more = {}) => {
    const old = {'66': ['의안의 발의', '의안은 의원이 발의한다'], '66-2': ['조례안예고', '의장은 조례안을 예고할 수 있다']}, now = [[22, '주민소송'], [66, '회의의 비밀'], [76, '의안의 발의'], [77, '조례안 예고'], [28, '조례']];
    const {successor} = await loadPart(at, 'laws.js', {api: {}, store: {get: async () => null, put: async () => {}}, navigator: {onLine: true}, fetch: async () => ({ok: false, status: 504})}, {replace: {
      resolveLaw: async (n) => ({dir: n, file: '법률'}), wholeRevisions: async () => [{d: '2021-01-12'}, {d: '2007-05-11'}], titleOf: async (law, art, sub) => `${art}${sub ? '의' + sub : ''}의 제목`,
      versionAt: async (law, art, d, sub) => { const x = old[`${art}${sub ? '-' + sub : ''}`]; return x ? {title: x[0], text: x[1], d: `${d}의 전날`} : null; },
      lawText: async () => ({arts: now.map(([art, title]) => ({art, sub: 0, title, text: ''}))}), ...more}});
    return async (...a) => { const s = await successor(...a); return [s.day, s.old ? s.old.title : '', s.candidates.filter((c) => c.score >= 0.5).map((c) => `${c.art}${c.sub ? '의' + c.sub : ''} ${c.why}`)]; };
  };
  test(dir + ' the old text of 제N조의M is its own, never that of 제N조', async () => {
    const of = await successorOf(), day = '2021. 1. 12.';
    assert.deepEqual(await of('가상자치법', 66, day, {sub: 2}), [day, '조례안예고', ['77 title']]);
    assert.deepEqual(await of('가상자치법', 66, day), [day, '의안의 발의', ['76 title']]);
    assert.deepEqual(await of('가상자치법', 66, day, {sub: 3}), [day, '', []]);   // (not in the record: said so)
    assert.deepEqual(await of('공직선거및선거부정방지법', 58, '', {sub: 2}), ['', '', ['58의2 same']]);   // (renamed only: the numbers stay)
  });
  test(dir + ' the 전부개정 a citation means is the one nearest to its day; where none is known no article is named', async () => {
    const of = await successorOf(), day = async (d) => (await of('가상자치법', 66, d))[0];
    for (const d of ['2021. 1. 12.', '2021. 1. 21.', '2021. 1. 2.', '2022. 1. 13.', '']) assert.equal(await day(d), '2021. 1. 12.', d);
    assert.equal(await day('2007. 5. 17.'), '2007. 5. 11.');
    assert.deepEqual(await of('가상자치법', 22, '1999. 1. 1.'), ['', '', []]);
    // the record not reached: never 'the same number' — the days of the map checked by hand still serve
    const down = await successorOf({wholeRevisions: async () => []});
    assert.deepEqual(await down('가상자치법', 22, '2021. 1. 12.'), ['', '', []]);
    assert.deepEqual(await down('지방자치법', 22, '2021. 1. 21.'), ['2021. 1. 12.', '', ['28 map']]);
  });
  test(dir + ' the card of 구 …법 제N조의M asks for that article, and gives the 전부개정 the day of the record', async () => {
    const asked = [], box = {classList: {contains: () => false}, innerHTML: ''}, laws = lawsOf({successor: async (...a) => { asked.push(a); return {whole: true, note: '', now: '가상자치법', day: '2021. 1. 12.', candidates: [], old: {title: '조례안예고', text: '의장은 예고할 수 있다.', d: '2020-12-01'}}; }});
    const {oldArticleCard} = await screens({laws, $: () => null, histDate: (d) => d}, {expose: ['oldArticleCard']});
    await oldArticleCard(box, {law: '가상자치법', art: 66, sub: 2, para: 0}, () => true, {old: '2021. 1. 21. 전부 개정 전', by: 'judgment'}, null);
    assert.deepEqual(asked, [['가상자치법', 66, '2021. 1. 21.', {sub: 2}]]); assert.match(box.innerHTML, /<b>구 가상자치법 제66조의2<\/b><span>2021\. 1\. 12\. 전부개정 전 조문<\/span>/);
  });
  test(dir + ' 구 …법 제N조 in 법령: the article as it stood before the 전부개정, else today\'s, said so', async () => {
    const card = []; const laws = (whole) => lawsOf({wholeOf: async () => whole});
    const run = async (q, whole) => {
      card.length = 0; const s = await screens({laws: laws(whole)}, {expose: ['theArticle'], replace: {articleCard: (b, a, l, old) => { card.push('today', old && old.old, old && old.by); }, oldArticleCard: (b, a, l, old) => { card.push('old', old && old.old, old && old.by); }}});
      await s.theArticle({}, s.articleAsk(q), q, () => true); return [...card];
    };
    assert.deepEqual(await run('구 가상진흥법 제22조', DAYS), ['old', NEW + '제22조', 'typed']);
    assert.deepEqual(await run('구 가상진흥법(2005. 1. 1. 법률 제1호로 개정되기 전의 것) 제22조', DAYS), ['old', OLD + '제22조', 'typed']);
    assert.deepEqual(await run('구 가상진흥법 제22조', null), ['today', '구', 'typed']);
    assert.deepEqual(await run('가상진흥법 제22조', DAYS), ['today', null, null]);
    assert.equal(cases.oldBand('구', 'typed'), '아래는 현행 조문'); assert.match(cases.oldBand('구', 'judgment'), /^판결문이 인용한 것은/);
  });
  test(dir + ' a judgment read to be on the old article says so in its row', async () => {
    const said = {a: {laws: '구 가상진흥법(2021. 1. 12. 법률 제1호로 전부개정되기 전의 것) 제22조', date: '2023. 5. 5.', points: '가상의 판시'}, b: {laws: '가상진흥법 제22조', date: '2023. 5. 5.', points: '가상의 판시'}};
    // (every row near the view)
    const IntersectionObserver = class { constructor(f) { this.f = f; } observe(target) { this.f([{isIntersecting: true, target}]); } unobserve() {} };
    const {courtSnips} = await screens({laws: lawsOf({courtCase: async (r) => said[r]}), IntersectionObserver});
    const row = (snip) => { const tags = [], eb = {textContent: ''}, meta = {insertAdjacentHTML: (w, h) => tags.push(h), querySelector: () => null}; eb.parentNode = meta; return {tags, dataset: {snip, at: 'points'}, isConnected: true, classList: {add() {}}, parentNode: {querySelector: (s) => (s === 'span' ? {querySelector: () => ({isConnected: true})} : eb)}}; };
    const [a, b] = [row('a'), row('b')], list = {closest: () => null, querySelectorAll: () => [a, b]};
    await courtSnips(list, '가상진흥법 제22조', () => true); await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual([a.tags, b.tags], [[' · <span class="cs-was">구 가상진흥법 제22조</span>'], []]);
  });
  test(dir + ' gone back to: a list whose judgments of the years after are not all read is as it was left; one not reached is asked', async () => {
    const lists = new Map(), of = (text) => { lists.set('x', {textContent: text, querySelector: (s) => (s.includes('.lrow') ? {} : null)}); return !!leftList('x'); }, {leftList} = await screens({isStep: () => true}, {expose: ['leftList'], replace: {lists}});
    assert.deepEqual(['4건 · 전부개정 전 58건 이상', '4건(전부개정 전 것 포함 가능)', '3건 · 일부 미확인', '지금은 헌법재판소 자료에 닿지 않습니다'].map(of), [true, true, false, false]);
  });
  test(dir + ' a watched article counts its judgments whichever text they are on; a count that is not whole is not taken', async () => {
    const count = async (r) => (await (await loadPart(at, 'app-prefs.js', {laws: {LAWS: {}, artLabel: () => '제22조', oldLaw: () => null, lawOf: async () => null}, bills: {byAssembly: () => false}, hjq: {byArticle: async () => { throw new Error('unavailable'); }}, precq: {citingAll: async () => r}})).watchCounts({law: '가상법', art: 22}));
    assert.deepEqual([await count({total: 62, miss: ''}), await count({total: 62, miss: 'soon'}), await count({total: 58, miss: 'whole'}), await count({total: 58, miss: 'part'})], [62, 62, null, null].map((ct) => ({hj: null, ct, bl: null})));
  });
  test(dir + ' a watched article: the day after a blank answer, or an older list of the bills, nothing is said to be new', async () => {
    let day; const kv = {uiPrefs: {v: {watch: [{k: '가상법|22|0|0', law: '가상법', art: 22, sub: 0, para: 0, label: '가상법 제22조', v: 3, chk: 0, at: 1, seen: {hj: 5, ct: 7, bl: 3}, now: {hj: 5, ct: 7, bl: 3}}]}, at: {}, q: {}}};
    const p = await loadPart(at, 'app-prefs.js', {S: {}, laws: {LAWS: {}, artLabel: () => '제22조', oldLaw: () => null, lawOf: async () => null}, hjq: {byArticle: async () => ({total: day.hj})}, precq: {citingAll: async () => ({total: day.ct, miss: ''})},
      bills: {byAssembly: () => true, pending: async () => day, touching: (d) => d.rows}, document: {hidden: false, querySelectorAll: () => []}, navigator: {onLine: false}, api: {base: () => ''}, store: {get: async () => structuredClone(kv.uiPrefs), put: async () => {}}}, {expose: ['watchNow', 'watchNews', 'watchBase']});
    await p.uiLoad(); const news = [], bl = (n, more) => ({rows: Array(n).fill(0), missing: 0, ...more}), a = {law: '가상법', art: 22};
    // (opened on the day of the short answers: what was there before is still what was seen)
    for (const [d, open] of [[{hj: 0, ct: 0, ...bl(1, {stale: true})}, true], [{hj: 0, ct: 7, ...bl(1, {missing: 2})}, true], [{hj: 5, ct: 7, ...bl(3)}], [{hj: 6, ct: 7, ...bl(0)}, true], [{hj: 6, ct: 7, ...bl(1)}]]) {
      day = d; const c = await p.watchCounts(a), w = p.watchList()[0], now = p.watchNow(c, w); news.push(p.watchNews({now, seen: p.watchBase(w, now)})); if (open) p.watchSeen(a, c);
    }
    assert.deepEqual(news, ['', '', '', '새 결정 1', '새 법안 1']);
  });
  test(dir + ' a watched article: what is only counted another way is no news', async () => {
    const S = {}, uiAt = {}; let n = {hj: 12, ct: 70};
    const w = (more) => ({k: 'x|22|0|0', law: '가상법', art: 22, sub: 0, para: 0, label: '가상법 제22조', chk: 0, seen: {hj: 10, ct: 57, bl: 1}, now: {hj: 11, ct: 57, bl: 3}, ...more});
    const {watchBase} = await loadPart(at, 'app-prefs.js', {S, store: {get: async () => null, put: async () => {}}}, {expose: ['watchBase']});
    assert.deepEqual(watchBase(w(), {...n, bl: 3}), {hj: 11, ct: 70, bl: 1});             // the one new decision already said stays; 13 judgments more are the new way's
    assert.deepEqual(watchBase(w({v: 3}), {...n, bl: 3}), {hj: 10, ct: 57, bl: 1});        // counted this way before: news is news
    assert.deepEqual(watchBase(w({seen: null, now: null}), {...n, bl: 3}), {...n, bl: 3});
    assert.deepEqual(watchBase(w({v: 3, seen: {hj: undefined, ct: 57, bl: 1}, now: {hj: undefined, ct: 57, bl: 1}}), {...n, bl: 3}), {hj: 12, ct: 57, bl: 1});   // (헌재 did not answer when it was first watched: what comes after is news)
    assert.deepEqual(watchBase(w({v: 3, seen: {hj: 36, ct: 57, bl: 5}, now: {hj: 36, ct: 57, bl: 5}}), {...n, bl: 3}), {hj: 12, ct: 57, bl: 3});   // (fewer than were seen — those of another article let go, a bill settled: the next one is news)
  });
}
