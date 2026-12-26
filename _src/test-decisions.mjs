import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadPart} from './lib-module-harness.mjs';

// 헌재 결정: how a decision of joined cases is cited, and the lists of decisions on an article. The court's service is
// played: `answers` gives the rows of an operation by what is asked; every asking is counted. Invented decisions.
const ok = (all, {pageNo = 1, numOfRows = 20} = {}) => { const rows = all.slice((pageNo - 1) * numOfRows, pageNo * numOfRows); return {header: {resultCode: '00'}, body: {totalCount: all.length, items: rows.length ? {item: rows} : ''}}; };
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) {
  const at = new URL(dir, import.meta.url);
  const [laws, terms] = await Promise.all([import(`./${dir}/laws.js`), import(`./${dir}/terms.js`)]);
  const court = async (answers, kv = {}, more = {}) => {
    const asked = [], navigator = {onLine: true};
    const api = {isOffline: () => false, publicData: async (path, q) => { const op = path.split('/').pop(); asked.push(op); const a = answers[op]; if (!a) throw new Error('down'); return ok(await a(q) || [], q); }};
    const store = {get: async (_, k) => kv[k], put: async (_, k, v) => { kv[k] = structuredClone(v); }};
    return {asked, kv, navigator, ...await loadPart(at, 'cases.js', {...laws, lawOf: async (name) => ({name}), ...more, terms, api, store, navigator})};
  };
  const row = (eventNo, more = {}) => ({eventNum: '1', eventNo, eventNm: '가상법 제1조 위헌소원', panreType: '판례집', jgdmtCort: '전원재판부', rstaRsta: '합헌', rstaDate: '20180531', ...more});
  const record = (more) => ({reason: '이유의 글', volumeInfo: '10', seriesInfo: '1', pages: '88~113', panreInfo: null, panreTitle: null, ...more});

  test(dir + ' a decision of joined cases is cited with 등 wherever its heading stands', async () => {
    const say = async (more) => { const c = await court({getKorPrcdntList: () => [row('2013헌바322')], getKorPrcdntDetail: () => [record(more)]}); const d = await c.decision('2013헌바322'); return [c.cite(d), c.citeCopy(d).text.includes('2013헌바322등'), c.asked.length]; };
    const plain = '헌재 2018. 5. 31. 2013헌바322', joined = plain + '등';
    assert.deepEqual(await say({panreInfo: '(2018. 5. 31. 2013헌바322, 2016헌바354(병합) 전원재판부)'}), [joined, true, 2]);
    // later records leave panreInfo empty and write the heading after the title
    assert.deepEqual(await say({panreTitle: '가상법 제1조 위헌소원 등\n[2018. 5. 31. 2013헌바322, 2016헌바354, 2017헌바360·398(병합)]\n'}), [joined, true, 2]);
    assert.deepEqual(await say({panreTitle: '가상법 제1조 위헌소원\n[2018. 5. 31. 2013헌바322]\n'}), [plain, false, 2]);
    assert.deepEqual(await say({panreTitle: '가상법 제1조·제2조(변론의 병합) 위헌소원\n[2018. 5. 31. 2013헌바322]'}), [plain, false, 2]);
  });
  test(dir + ' … also in round brackets after the title, and where the court says only that it was joined', async () => {
    const say = async (no, more, group = () => []) => { const c = await court({getKorPrcdntList: () => [row(no)], getKorPrcdntDetail: () => [record(more)], getMergedCase: group}); return c.cite(await c.decision(no)); };
    assert.equal(await say('95헌마990', {panreTitle: '가상법 제1조 위헌확인\n(1995.12.27. 95헌마990·991·992(병합) 全員裁判部)'}), '헌재 2018. 5. 31. 95헌마990등');
    assert.equal(await say('95헌마990', {panreTitle: '가상법 제1조(1995. 1. 1. 개정) 위헌확인\n(1995.12.27. 95헌마990 全員裁判部)'}), '헌재 2018. 5. 31. 95헌마990');
    assert.equal(await say('2013헌바990', {}, () => [{eventNo: '2013헌바990', mrgNms: '(병합)'}]), '헌재 2018. 5. 31. 2013헌바990등');
    assert.equal(await say('2013헌바990', {}, () => [{eventNo: '2013헌바990', mrgNms: ''}]), '헌재 2018. 5. 31. 2013헌바990');
  });
  test(dir + ' the outcome of a decision read before, for its line in a list: by its 주문, and none of one not read', async () => {
    const at = (order) => ({v: 1, at: 1, d: {no: '2013헌바322', name: '가상 사건', date: '2018. 5. 31.', result: '합헌', order}});
    const c = await court({}, {'case:2013헌바322': at('1. 가상법 제1조는 헌법에 위반되지 아니한다.\n2. 나머지 청구를 각하한다.'), 'case:2013헌바323': at('')});
    assert.deepEqual([await c.readResult('2013헌바322'), await c.readResult('2013헌바323'), await c.readResult('2013헌바324'), c.asked], ['합헌, 각하', '', '', []]);
  });
  test(dir + ' the result is what the 주문 says: none before it is read, whatever the lists file it under', async () => {
    const order = '1. 가상법 별표1의 “가나구” 부분은 헌법에 위반된다.\n2. 나머지 청구를 기각한다.', c = await court({getKorPrcdntList: () => [row('95헌마990', {rstaRsta: '기각'})], getKorPrcdntDetail: () => [record({textOfDecision: order})]});
    assert.deepEqual([(await c.byName('가상')).rows[0].result, (await c.brief('95헌마990')).result], ['', '']);
    const first = [], d = await c.decision('95헌마990', (x) => first.push(x.result)); assert.deepEqual([d.result, first.filter(Boolean)], ['위헌, 기각', []]);
    assert.equal(c.orderLine(d.order), '1. 가상법 별표1의 “가나구” 부분은 헌법에 위반된다.');
    assert.equal(c.orderLine('1. 청구인 갑의 청구를 각하한다.\n2. 가상법 제1조는 헌법에 합치되지 아니한다.'), '2. 가상법 제1조는 헌법에 합치되지 아니한다.');
    assert.equal(c.orderLine('심판청구를 모두 각하한다.'), '심판청구를 모두 각하한다.');
    assert.equal(c.orderLine('1. 가상법 제1조는 헌법에 합치되지 아니함을 확인한다.\n2. 가상법 제2조는 헌법에 위반되지 아니한다.'), '1. 가상법 제1조는 헌법에 합치되지 아니함을 확인한다.');
    assert.equal(c.orderLine('1. 청구인 갑의 청구를 각하한다.\n2. 나머지 청구를 기각한다.'), '2. 나머지 청구를 기각한다.');
    // every outcome the 주문 says, though the lists file one; a 합헌 of one reading alone is the 한정합헌 it is filed as
    assert.deepEqual([c.resultOf('합헌', '1. 가상법 제1조는 헌법에 위반되지 아니한다.\n2. 갑의 청구를 각하한다.'), c.resultOf('기각', '1. 갑의 청구를 기각한다.\n2. 가상법 제1조는 헌법에 위반되지 아니한다.'), c.resultOf('합헌', '제1조에 대한 청구는 각하하고, 제2조는 헌법에 위반되지 아니한다.'),
      c.resultOf('한정합헌', '가상법 제1조는 이를 좁게 해석하는 한 헌법에 위반되지 아니한다.')], ['합헌, 각하', '합헌, 기각', '합헌, 각하', '한정합헌']);
  });
  test(dir + ' the reasons, filed by mistake where the 주문 stands, are not shown as one', async () => {
    const c = await court({getKorPrcdntList: () => [row('2020헌마990', {rstaRsta: '헌법불합치,기각'})], getKorPrcdntDetail: () => [record({eventNo: '2020헌마990', rstaRsta: '헌법불합치,기각', textOfDecision: '(4) 환경권 침해 여부\n가상법 제8조는 청구인들의 권리를 침해한다.'})]}), d = await c.decision('2020헌마990');
    assert.deepEqual([d.order, d.result], ['', '헌법불합치, 기각'], 'what it was filed as stands');
    const {orderText} = await court({}); assert.deepEqual([orderText('(4) 그러므로 청구인의 주장은 이유 없다.'), orderText('1. 심판청구를 기각한다.'), orderText('심판청구를 기각한다.')], ['', '1. 심판청구를 기각한다.', '심판청구를 기각한다.']);
  });
  test(dir + ' the opinions of a court\'s 판결요지 stand each from its own line', async () => {
    const {judgmentView} = await court({}), html = judgmentView({no: '2090다1', name: '가상 사건', courtName: '대법원', date: '2090. 1. 2.', kind: '판결', points: '가상의 요건', summary: '[다수의견] 요건을 갖추었다.\n[대법관 홍길동의 반대의견] 요건을 갖추지 못하였다.'});
    assert.deepEqual([...html.matchAll(/class="cs-para[^>]*>([^<]*)/g)].map((m) => m[1]), ['[다수의견] 요건을 갖추었다.', '[대법관 홍길동의 반대의견]', '요건을 갖추지 못하였다.']);
  });
  test(dir + ' filed with no 주문 to read, only a 각하 with its ground is taken as it is', async () => {
    const say = async (rstaRsta) => { const c = await court({getKorPrcdntList: () => [row('2020헌마990', {rstaRsta})]}); return [(await c.byName('가상')).rows[0].result, (await c.brief('2020헌마990')).result]; };
    assert.deepEqual([await say('각하(2호),각하(4호)'), await say('각하(1호후단)'), await say('각하'), await say('합헌,각하(4호)')], [['각하(2호), 각하(4호)', '각하(2호), 각하(4호)'], ['각하(1호후단)', '각하(1호후단)'], ['', ''], ['', '']]);
  });
  test(dir + ' which book of a volume a decision is printed in: unknown when the answer is lost, and asked again; known to be unwritten, not', async () => {
    let lost = true; const c = await court({getOcprOutlineList: () => { if (lost) throw new Error('503'); return []; }}), d = {no: '2090헌마1', src: '판례집', vol: '29', ser: '1', pages: '1~20', date: '2017. 3. 1.'};
    for (const [now, asks] of [[true, 1], [false, 2], [false, 2]]) { lost = now; const b = await c.book(d); assert.deepEqual([b.sure, c.asked.length], [false, asks]); }
  });
  test(dir + ' a holding comes from the decision it is signed with, not from one its text mentions', async () => {
    const holding = (title, content) => ({title, cntntpth: '가상 > 길', content, eventNo: '', seqNo: '7'});
    const c = await court({getOcprOutlineDetail: () => [holding('가', '우리 재판소는 헌재 2001. 1. 18. 99헌바990 결정에서 달리 보았으나 이를 바꾼다.\n헌재 2010. 2. 25. 2008헌가990등, 판례집 22-1상, 1, 5'), holding('나', '글이다. 헌재 2005. 3. 31. 2003헌바990, 판례집 17-1, 2, 3')]});
    const from = async (t) => (await c.holding('7', t)).same[0].cites.map((x) => x.no); assert.deepEqual([await from('가'), await from('나')], [['2008헌가990'], ['2003헌바990']]);
  });
  test(dir + ' the line over an opinion stays its own, however many judges sign it', async () => {
    const c = await court({}), head = '5. 재판관 가나다, 재판관 라마바, 재판관 사아자, 재판관 차카타, 재판관 파하가의 반대의견', text = '우리는 이 조항이 헌법에 위반된다고 생각하므로, 다음과 같이 의\n견을 밝힌다.';
    assert.equal(c.unwrap(`${head}\n${text}`), `${head}\n${text.replace('\n', '')}`);
  });
  test(dir + ' a record without a heading: the court is asked who was decided with it', async () => {
    const bare = record({volumeInfo: null, seriesInfo: null, pages: null});
    const say = async (group) => { const c = await court({getKorPrcdntList: () => [row('2024헌마990', {panreType: '결정문', rstaDate: '20261022'})], getKorPrcdntDetail: () => [bare], getMergedCase: group}); const d = await c.decision('2024헌마990'); await c.decision('2024헌마990'); return [c.cite(d), c.asked.filter((x) => x === 'getMergedCase').length]; };
    assert.deepEqual(await say(() => [{mrgNms: '2024헌마990,2025헌마12(병합)'}]), ['헌재 2026. 10. 22. 2024헌마990등', 1]);
    assert.deepEqual(await say(() => []), ['헌재 2026. 10. 22. 2024헌마990', 1]);
  });
  test(dir + ' a decision kept without its heading learns it, and never loses its text', async () => {
    const was = () => ({'case:2013헌바322': {v: 1, at: 1, d: {no: '2013헌바322', name: '가상 사건', date: '2018. 5. 31.', joined: false, info: '', src: '판례집', vol: '30', ser: '1', pages: '88~113', reason: '기기에 남은 글'}}});
    const told = {getKorPrcdntList: () => [row('2013헌바322')], getKorPrcdntDetail: () => [record({reason: '', panreTitle: '가상 사건\n[2018. 5. 31. 2013헌바322, 2016헌바354(병합)]'})]};
    const c = await court(told, was()), d = await c.decision('2013헌바322');
    assert.deepEqual([d.joined, d.reason, c.asked.length], [true, '기기에 남은 글', 2]);
    assert.equal((await c.decision('2013헌바322')).joined, true); assert.equal(c.asked.length, 2);   // (once)
    for (const answers of [{}, {getKorPrcdntList: () => []}, {getKorPrcdntList: () => [row('2013헌바322')], getKorPrcdntDetail: () => []}]) {
      const x = await court(answers, was()); assert.equal((await x.decision('2013헌바322')).reason, '기기에 남은 글'); assert.equal(x.kv['case:2013헌바322'].d.reason, '기기에 남은 글');
    }
    const off = await court(told, was()); off.navigator.onLine = false;
    assert.equal((await off.decision('2013헌바322')).reason, '기기에 남은 글'); assert.equal(off.asked.length, 0);
  });
  test(dir + ' … and is there at once though the court is slow: its 등 comes into the same decision', async () => {
    const kv = {'case:2013헌바322': {v: 1, at: 1, d: {no: '2013헌바322', name: '가상 사건', date: '2018. 5. 31.', result: '합헌', order: '가상법 제1조는 헌법에 위반되지 아니한다.', joined: false, info: '', src: '판례집', vol: '30', ser: '1', pages: '88~113', reason: '기기에 남은 글'}}};
    // (opened from a line that carries 등: known at once, nothing asked)
    const l = await court({}, structuredClone(kv)), known = await l.decision('2013헌바322', null, {joined: true}); assert.deepEqual([l.cite(known), l.asked.length], ['헌재 2018. 5. 31. 2013헌바322등', 0]);
    let answer; const slow = new Promise((r) => { answer = r; });
    const c = await court({getKorPrcdntList: () => slow, getKorPrcdntDetail: () => [record({panreTitle: '가상 사건\n[2018. 5. 31. 2013헌바322, 2016헌바354(병합)]'})]}, kv, {setTimeout: (f, ms) => setTimeout(f, ms / 20)});
    const first = [], d = await Promise.race([c.decision('2013헌바322', (x) => first.push(x)), new Promise((r) => setTimeout(r, 1000))]);
    assert.deepEqual([d && d.reason, d && d.joined, first], ['기기에 남은 글', false, []]);
    assert.deepEqual(await c.brief('2013헌바322'), {no: '2013헌바322', name: '가상 사건', date: '2018. 5. 31.', result: '합헌', joined: false}); assert.equal(c.asked.length, 1);   // (asked once for all)
    const later = c.headingOf('2013헌바322').then(() => c.cite(d)); answer([row('2013헌바322')]);
    assert.equal(await later, '헌재 2018. 5. 31. 2013헌바322등'); await new Promise((r) => setTimeout(r, 1));
    assert.deepEqual([c.headingOf('2013헌바322'), c.kv['case:2013헌바322'].d.joined, c.kv['case:2013헌바322'].d.reason], [undefined, true, '기기에 남은 글']);
  });
  test(dir + ' a heading of a hundred holdings, each with the same long line of case numbers, is read in about the time of one', async () => {
    const line = Array.from({length: 1500}, (_, i) => (i % 6 ? i + 100 : `20${10 + i % 9}헌마${i + 1}`)).join('·'), rows = (n) => Array.from({length: n}, (_, i) => ({title: `판시 ${i + 1}`, cntntpth: '가상의 제목', content: '판시의 글', eventNo: i === 1 ? '2001헌가7' : line}));
    const c = await court({getOcprOutlineDetail: (q) => rows(q.seqNo % 2 ? 100 : 1)});
    let seq = 0; const cost = async (odd) => { let least = Infinity; for (let i = 0; i < 4; i++) { seq += 2; const t = process.cpuUsage().user; await c.holding(seq + odd, '판시 1'); least = Math.min(least, process.cpuUsage().user - t); } return least; };
    const one = await cost(0), all = await cost(1);
    assert.ok(all < one * 25 + 2e4, `${all} against ${one}`);
    const h = await c.holding(1, '판시 1'); assert.deepEqual([h.same.length, h.read, h.others.length, h.others.includes('2001헌가7'), h.others[0]], [1, 100, 1501, true, '2010헌마1']);
  });
  test(dir + ' … and into the lines to cite it by, drawn before the court answered', async () => {
    const kv = {'case:2013헌바322': {v: 1, at: 1, d: {no: '2013헌바322', name: '가상 사건', date: '2018. 5. 31.', result: '합헌', joined: false, info: '', src: '판례집', vol: '30', ser: '1', pages: '88~113', book: {vs: '30-1', h: '상', sure: true}, reason: '기기에 남은 글'}}};
    let answer; const slow = new Promise((r) => { answer = r; }), c = await court({getKorPrcdntList: () => slow, getKorPrcdntDetail: () => [record({panreTitle: '가상 사건\n[2018. 5. 31. 2013헌바322, 2016헌바354(병합)]'})]}, kv, {setTimeout: (f, ms) => setTimeout(f, ms / 20)});
    const d = await c.decision('2013헌바322'), at = {hidden: true}, told = [], box = {isConnected: true, addEventListener() {}, querySelector: (q) => (q === '.cs-citeas' ? at : null), querySelectorAll: () => []};
    c.wireCase(box, d, {onBook: (x) => told.push(c.cite(x))}); const said = () => [...at.innerHTML.matchAll(/<span>([^<]*)/g)].map((m) => m[1]);
    assert.deepEqual([said()[1], at.hidden], ['헌재 2018. 5. 31. 2013헌바322', false]);
    const heard = c.headingOf('2013헌바322'); answer([row('2013헌바322')]); await heard; await new Promise((r) => setTimeout(r, 1));
    assert.deepEqual(said(), ['헌재 2018. 5. 31. 2013헌바322등, 판례집 30-1상, 88', '헌재 2018. 5. 31. 2013헌바322등']); assert.equal(told.at(-1), '헌재 2018. 5. 31. 2013헌바322등');
  });
  test(dir + ' … also of a decision opened by a later number of its group', async () => {
    const kv = {'case:2016헌바354': {v: 1, at: 1, d: {no: '2013헌바322', asked: '2016헌바354', name: '가상 사건', date: '2018. 5. 31.', result: '합헌', joined: false, info: '', src: '판례집', vol: '30', ser: '1', pages: '88~113', book: {vs: '30-1', h: '상', sure: true}, reason: '기기에 남은 글'}}};
    let answer; const slow = new Promise((r) => { answer = r; }), c = await court({getKorPrcdntList: (q) => (q.eventNo === '2013헌바322' ? [row('2013헌바322')] : []), getKorPrcdntDetail: () => [record({pages: null})], getMergedCase: () => slow}, kv, {setTimeout: (f, ms) => setTimeout(f, ms / 20)});
    const d = await c.decision('2016헌바354'), at = {}, told = [];
    c.wireCase({isConnected: true, addEventListener() {}, querySelector: (q) => (q === '.cs-citeas' ? at : null), querySelectorAll: () => []}, d, {onBook: (x) => told.push(c.cite(x))});
    const heard = c.headingOf('2016헌바354'); answer([{mrgNms: '2013헌바322,2016헌바354(병합)'}]); await heard; await new Promise((r) => setTimeout(r, 1));
    assert.deepEqual(told, ['헌재 2018. 5. 31. 2013헌바322', '헌재 2018. 5. 31. 2013헌바322등']); assert.match(at.innerHTML, /2013헌바322등/);
  });
  test(dir + ' the numbers of a line that carries others, by whatever mark parts them', async () => {
    const c = await court({getKorPrcdntList: () => ['2006헌바113&#8228;114', '2009헌라8&#8231;9', '96헌가4등', '2008헌가25'].map((eventNo) => ({eventNo, eventNm: '가상', rstaDate: '20090101', rstaRsta: '합헌'}))});
    assert.deepEqual((await c.byName('가상')).rows.map((r) => [r.no, r.joined]), [['2006헌바113', true], ['2009헌라8', true], ['96헌가4', true], ['2008헌가25', false]]);
  });

  test(dir + ' an opinion named beside the steps of the test opens the reasons at its first line', async () => {
    const reason = ['1. 사건의 개요', '가상의 글이다.', '2. 판단', '(가) 목적의 정당성 및 수단의 적합성', '글이다.', '(나) 침해의 최소성', '글이다.', '3. 재판관 갑, 재판관 을의 반대의견', '우리는 생각이 다르다.', '(가) 침해의 최소성', '글이다.', '(나) 법익의 균형성', '글이다.'].join('\n');
    const document = {createElement: () => ({}), head: {appendChild() {}}, addEventListener() {}}, html = (await court({}, {}, {document})).caseView({no: '2020헌마1', name: '가상 사건', date: '2021. 1. 2.', court: '전원재판부', order: '', points: '', summary: '', cites: '', laws: '', reason});
    const rows = [...html.matchAll(/<div class="cs-test-row">(.*?)<\/div>/g)].map((m) => [...m[1].matchAll(/(?:data-test-go="reason:(\d+)")?>([^<]+)<\/(?:button|span)>/g)].map((x) => [x[2], x[1] && new RegExp(`data-para="${x[1]}">([^<]*)`).exec(html)[1]]));
    assert.deepEqual(rows, [[['심사기준', undefined], ['목적', '(가) 목적의 정당성 및 수단의 적합성'], ['수단', '(가) 목적의 정당성 및 수단의 적합성'], ['최소성', '(나) 침해의 최소성']],
      [['반대의견', '3. 재판관 갑, 재판관 을의 반대의견'], ['최소성', '(가) 침해의 최소성'], ['균형성', '(나) 법익의 균형성']]]);
  });

  // the decisions on an article: a line a number, the 주문 at one number of joined cases only
  const line = (eventNo, endDate, endRsta, refreeePrvsn, lawArtiClent = '', eventNm = '가상법 제11조 위헌소원') => ({eventNo, endDate, endRsta, refreeePrvsn, lawArtiClent, eventNm});
  const on = async (lines, ask, whole = null) => { const c = await court({getLawCaseList: lines}, {}, {wholeOf: async () => whole}); return c.byLawAll(...ask); };

  test(dir + ' cases decided as one are one line of an article, counted once', async () => {
    const a = '가상법 제11조 제1호', not = `${a}는 헌법에 합치되지 아니한다.`;
    const r = await on(() => [
      line('2020헌가4', '20240425', '각하', a, '1. 2020헌가4 사건의 위헌법률심판제청을 각하한다.\n2. 가상법 제11조 제1호는 헌법에 위반된다.\n3. 가상법 제12조는 헌법에 합치되지 아니한다.\n4. 가상법 제13조는 헌법에 위반되지 아니한다.'),
      line('2021헌가29', '20240425', '위헌,헌법불합치', a), line('2021헌바16', '20240425', '위헌,헌법불합치,합헌', a), line('2023헌마7', '20240425', '기각', a), line('2023헌마8', '20240425', '각하(4호)', a),
      line('2013헌바322', '20180531', '헌법불합치', a, not), line('2016헌바354', '20180531', '헌법불합치', a), line('2018헌가3', '20180531', '헌법불합치', a), line('2018헌가9', '20180531', '헌법불합치', '가상법 제11조 제2호'),
      // (two decisions of a day, and one that may be of either)
      line('2006헌바20', '20091229', '합헌', a, '이 조항은 헌법에 위반되지 아니한다.'), line('2006헌바13', '20091229', '합헌', a, '이 조항은 헌법에 위반되지 아니한다.'), line('2006헌바59', '20091229', '합헌', a)], ['가상법', 11]);
    assert.deepEqual(r.rows.map((x) => [x.no + (x.joined ? '등' : ''), x.result]), [['2020헌가4등', '위헌, 헌법불합치, 합헌, 각하'], ['2023헌마7', ''], ['2023헌마8', '각하(4호)'],
      ['2013헌바322등', '헌법불합치'], ['2018헌가9', ''], ['2006헌바20', '합헌'], ['2006헌바13', '합헌'], ['2006헌바59', '']]);   // (no 주문 in its line: no result, but for a 각하 with its ground)
    assert.deepEqual([r.total, r.now], [8, 8]);
  });
  test(dir + ' what the court decided these weeks stands on its article and by its name before the lists have it, once', async () => {
    const news = [{no: '2024헌가1', nos: ['2024헌가1', '2024헌바2'], name: '구 가상법 제11조 제1항 위헌제청', date: '2026-12-23', result: '위헌'}, {no: '2025헌마3', nos: ['2025헌마3'], name: '가상법 제11조의2 위헌확인', date: '2026-12-23', result: '기각,각하'},
      {no: '2025헌바4', nos: ['2025헌바4'], name: '다른법 제11조 위헌소원', date: '2026-12-23', result: '합헌'}, {no: '2020헌바5', nos: ['2020헌바5'], name: '가상법 제11조 위헌소원', date: '2026-12-23', result: '합헌'}];
    // (one of the two joined still pending in the list; one it has decided by now)
    const lines = () => [line('2024헌바2', '', '심리중', '가상법 제11조 제3항'), line('2025헌바9', '', '심리중', '가상법 제11조'), line('2020헌바5', '20261223', '합헌', '가상법 제11조', '가상법 제11조는 헌법에 위반되지 아니한다.')];
    const c = await court({getLawCaseList: lines, getKorPrcdntList: () => [row('2020헌바5', {eventNm: '가상법 제11조 위헌소원'})]}, {}, {wholeOf: async () => null}), say = (r) => [r.total, r.rows.map((x) => [x.no + (x.joined ? '등' : ''), x.date, x.result])];
    assert.deepEqual(say(await c.byLawAll('가상법', 11)), [3, [['2024헌바2', '', '심리중'], ['2025헌바9', '', '심리중'], ['2020헌바5', '2026. 12. 23.', '합헌']]]);
    c.takeNews(async () => news);
    const all = await c.byLawAll('가상법', 11); assert.deepEqual(say(all), [3, [['2025헌바9', '', '심리중'], ['2024헌가1등', '2026. 12. 23.', '위헌'], ['2020헌바5', '2026. 12. 23.', '합헌']]]); assert.equal(all.rows[1].target, '가상법 제11조 제3항');
    assert.deepEqual(say(await c.byLawAll('가상법', 11, 0, 1, false, 2)), [1, [['2025헌마3', '2026. 12. 23.', '기각, 각하']]]);
    assert.deepEqual(say(await c.byName('가상법 제11조')), [3, [['2024헌가1등', '2026. 12. 23.', '위헌'], ['2025헌마3', '2026. 12. 23.', '기각, 각하'], ['2020헌바5', '2018. 5. 31.', '']]]);
    assert.equal((await c.byName('가상법 제11조', 1, '지정재판부')).total, 1);
  });
  // the service knows an article by its number alone: 제11조, 제11조의2 and 부칙 제11조 come for 11
  test(dir + ' the decisions on 제N조의M are its own, and never those of 제N조', async () => {
    const lines = () => [line('2024헌바1', '20240530', '합헌', '가상법 제11조 제1항'), line('2023헌바2', '20230525', '위헌', '가상법 제11조 제2의 제1항'), line('2022헌바3', '20220526', '합헌', '구 가상법 제11조의2'),
      line('2021헌바4', '20210527', '합헌', '가상법 부칙 제11조 제1항'), line('2020헌바5', '20200528', '합헌', '가상법 제11조 제12의'), line('2019헌바6', '20190530', '각하', '')];
    const c = await court({getLawCaseList: lines}, {}, {wholeOf: async () => null}), say = async (...ask) => { const r = await c.byLawAll(...ask); return [r.total, r.now, r.rows.map((x) => x.no)]; };
    assert.deepEqual(await say('가상법', 11, 0, 1, false, 2), [3, 3, ['2023헌바2', '2022헌바3', '2019헌바6']]);
    assert.deepEqual(await say('가상법', 11), [2, 2, ['2024헌바1', '2019헌바6']]);   // (kept apart from the answer above)
    const r = await c.byLaw('가상법', 11, 0, 1, 12); assert.deepEqual([r.total, r.rows.map((x) => x.target)], [2, ['가상법 제11조의12', '']]);
    assert.equal((await c.byLaw('가상법', 0, 0)).total, 6);   // (a whole law: all of them)
  });
  // … and a law by the letters of its name, wherever they stand: 군가상법 and 가상법 시행령 come for 가상법
  test(dir + ' the decisions on an article are of the law asked, not of one whose name holds its name', async () => {
    const at = ['군가상법 제3조 제1항', '가상법 시행령 제3조', '가상법 제3조', '구 가상법 제3조 제2항', '구가상법 제3조', '가상법(2020. 1. 1. 법률 제1호로 개정된 것) 제3조', '제3조'], lines = () => at.map((t, i) => line(`2020헌바${9 - i}`, '20200528', '합헌', t));
    const c = await court({getLawCaseList: lines}, {}, {wholeOf: async () => null}), all = await c.byLawAll('가상법', 3), few = await c.byLaw('가상법', 3, 0);
    assert.deepEqual([all, few].map((r) => [r.total, r.rows.map((x) => x.no)]), Array(2).fill([5, [7, 6, 5, 4, 3].map((n) => `2020헌바${n}`)]));
    assert.equal((await c.byLaw('군가상법', 3, 0)).rows[0].target, '군가상법 제3조 제1항');
    // (and of the whole law the same, and how many)
    const whole = await c.byLaw('가상법', 0, 0); assert.deepEqual([whole.total, whole.rows.map((x) => x.no)], [5, few.rows.map((x) => x.no)]);
  });
  // a case named for the law brings its lines on other laws too; a name misspelt is the law still
  test(dir + ' … nor of another law reviewed in a case that is named for it', async () => {
    const lines = () => [line('2020헌바3', '20200528', '합헌', '가상및시위법 제3조'), line('2020헌바2', '20200528', '합헌', '가상시위법 제3조'), line('2020헌바1', '20200528', '합헌', '나라소송법 제3조')];
    const c = await court({getLawCaseList: lines}, {}, {wholeOf: async () => null}), all = await c.byLawAll('가상및시위법', 3);
    assert.deepEqual([all.total, all.rows.map((x) => x.no)], [2, ['2020헌바3', '2020헌바2']]);
  });
  // a name no law has is a part of one ('보안법'): whatever holds it
  test(dir + ' … but by a part of a law\'s name the decisions on that law are found', async () => {
    const c = await court({getLawCaseList: () => [line('2020헌바1', '20200528', '합헌', '국가가상법 제3조')]}, {}, {wholeOf: async () => null, lawOf: async () => null});
    for (const r of [await c.byLawAll('가상법', 3), await c.byLaw('가상법', 3, 0), await c.byLaw('가상법', 0, 0)]) assert.deepEqual([r.total, r.rows[0]?.target], [1, '국가가상법 제3조']);
  });
  // (three hundred lines a name: how many decisions there are is not known then, unlike when a page was only not reached)
  test(dir + ' an article with more lines than are read: told apart from one a page of which failed', async () => {
    const lines = (n) => Array.from({length: n}, (_, i) => line(`2020헌바${i + 1}`, '20200528', '합헌', '가상법 제3조')), of = async (n, bad) => { const c = await court({getLawCaseList: (q) => { if (bad && q.pageNo > 1) throw new Error('down'); return lines(n); }}, {}, {wholeOf: async () => null}), r = await c.byLawAll('가상법', 3); return [r.total, !!r.cut, r.miss]; };
    assert.deepEqual([await of(299), await of(320), await of(150, true)], [[299, false, ''], [300, true, ''], [100, false, 'part']]);
  });
  // the service gives a line for every article a case reviewed
  test(dir + ' the decisions on a whole law: each once, with all its articles; how many only when all were read', async () => {
    const a = (no, ...arts) => arts.map((n) => line(no, '20200528', '합헌', `가상법 제${n}조`, `가상법 제${n}조는 헌법에 위반되지 아니한다.`)), of = async (lines, page = 1, law = '가상법') => { const c = await court({getLawCaseList: lines}), r = await c.byLaw(law, 0, 0, page); return {...r, says: r.rows.map((x) => `${x.no} ${x.target}`), asked: c.asked.length}; };
    const two = await of(() => [...a('2020헌바1', 1, 2), ...a('2019헌바7', 3)]);
    assert.deepEqual([two.total, two.cut, two.says], [2, false, ['2020헌바1 가상법 제1조 · 제2조', '2019헌바7 가상법 제3조']]);
    // (cases decided as one, their 주문 at one number only: one decision)
    const joined = await of(() => [line('2020헌가4', '20200528', '위헌', '가상법 제1조', '가상법 제1조는 헌법에 위반된다.'), line('2020헌가9', '20200528', '위헌', '가상법 제1조')]); assert.deepEqual([joined.total, joined.rows[0].joined], [1, true]);
    // 60 cases of three lines (one of them across the service's own pages): read as far as the page asked needs
    const many = () => Array.from({length: 60}, (_, i) => a(`2020헌바${100 + i}`, 1, 2, 3)).flat(), pages = await Promise.all([1, 2, 3, 4].map((p) => of(many, p)));
    assert.deepEqual(pages.map((r) => [r.rows.length, r.cut, r.asked]), [[20, true, 1], [20, true, 2], [20, true, 2], [0, true, 2]]);
    assert.equal(new Set(pages.flatMap((r) => r.says)).size, 60); assert.ok(pages.flatMap((r) => r.says).every((x) => x.endsWith('제1조 · 제2조 · 제3조')));
    // the name written together too, as the court wrote it once: not reached, said
    let down = false; const both = (q) => { if (/\s/.test(q.lawNm)) return [line('2020헌바1', '20200528', '합헌', '가상 및 시위에 관한 법률 제1조')]; if (down) throw new Error('down'); return [line('99헌바1', '20001030', '합헌', '가상및시위에관한법률 제1조')]; };
    const named = await of(both, 1, '가상 및 시위에 관한 법률'); assert.deepEqual([named.total, named.miss], [2, '']);
    down = true; const part = await of(both, 1, '가상 및 시위에 관한 법률'); assert.deepEqual([part.total, part.miss], [1, 'part']);
  });
  test(dir + ' … also where a 전부개정 parts them, and under an old name', async () => {
    const whole = {days: ['2021-01-12'], ends: ['2022-01-13'], by: ['2022-01-13']}, lines = (q) => (Number(q.provision) !== 11 ? [] : [line('2015헌바1', '20160526', '합헌', `${q.lawNm} 제11조의2`), line('2014헌바2', '20150528', '합헌', `${q.lawNm} 제11조`),
      line('2023헌바3', '20240530', '합헌', `${q.lawNm} 제11조의2`, `구 ${q.lawNm}(2021. 1. 12. 법률 제1호로 전부개정되기 전의 것) 제11조의2는 헌법에 위반되지 아니한다.`)]);
    const r = await on(lines, ['가상법', 11, 0, 1, false, 2], whole), was = '2021. 1. 12. 전부개정 전 제11조의2';
    assert.deepEqual([r.now, r.rows.map((x) => [x.no, x.was])], [0, [['2023헌바3', was], ['2015헌바1', was]]]);
    const asked = [], c = await court({getLawCaseList: (q) => { asked.push(q.lawNm); return lines(q); }}, {}, {wholeOf: async () => null, oldArticlesOf: (law, art, sub) => { asked.push([law, art, sub]); return [{name: '옛가상법', art, sub}]; }});
    assert.deepEqual([(await c.byLawAll('가상법', 11, 0, 1, false, 2)).rows.map((x) => [x.no, x.oldName]), asked], [[['2023헌바3', undefined], ['2015헌바1', undefined]], [['가상법', 11, 2], '가상법', '옛가상법']]);
  });
  test(dir + ' the decisions filed under the name written together are found too', async () => {
    const asked = [], r = await on((q) => { asked.push(q.lawNm); return q.lawNm === '가상 및 시위에 관한 법률' ? [line('2010헌마111', '20101028', '기각', '가상 및 시위에 관한 법률 제11조')]
      : [line('2000헌바67', '20031030', '위헌', '가상및시위에관한법률 제11조 제1호'), line('99헌바1', '20001030', '합헌', '형법 제11조', '', '가상및시위에관한법률 제20조 위헌소원')]; }, ['가상 및 시위에 관한 법률', 11]);
    assert.deepEqual(asked, ['가상 및 시위에 관한 법률', '가상및시위에관한법률']);
    assert.deepEqual([r.rows.map((x) => [x.no, x.oldName]), r.names], [[['2010헌마111', undefined], ['2000헌바67', undefined]], ['가상 및 시위에 관한 법률']]);
  });
  test(dir + ' what was not reached of an article’s decisions is said, and asked again from the first page', async () => {
    const lines = Array.from({length: 24}, (_, i) => line(`2010헌마${100 + i}`, i < 21 ? '20230101' : '20200101', '기각', '가상 및 시위에 관한 법률 제11조')), whole = {days: ['2021-01-12'], ends: ['2021-01-12'], by: ['2022-01-12']};
    let down = 'name'; const c = await court({getLawCaseList: (q) => { if (/\s/.test(q.lawNm)) return lines; if (down === 'name') throw new Error('down'); return [line('2000헌바67', '20031030', '위헌', '가상및시위에관한법률 제11조')]; }}, {}, {wholeOf: async () => { if (down === 'whole') throw new Error('down'); return whole; }});
    const ask = async (p = 1) => { const r = await c.byLawAll('가상 및 시위에 관한 법률', 11, 0, p); return [r.total, r.now, r.miss, r.rows.length]; };
    assert.deepEqual(await ask(), [24, 21, 'part', 20]);
    down = 'whole'; assert.deepEqual([await ask(2), await ask(), await ask(2)], [[24, 21, 'part', 4], [25, 25, 'whole', 20], [25, 25, 'whole', 5]]);   // (a later page is of the list shown)
    down = ''; assert.deepEqual([await ask(), await ask(2)], [[25, 21, '', 20], [25, 21, '', 5]]);
    const n = c.asked.length; await ask(); assert.equal(c.asked.length, n);   // (whole: kept)
    // none under the number itself, one under what the article was: no 'none' while nothing says which it is
    const o = await court({getLawCaseList: (q) => (Number(q.provision) === 17 ? [line('2019헌바450', '20211125', '합헌', '가상법 제17조')] : [])}, {}, {wholeOf: async () => { if (down) throw new Error('down'); return whole; }, wasArticles: () => [{art: 17, sub: 0, upto: '2021-01-12'}]});
    down = 'whole'; const none = await o.byLawAll('가상법', 22); down = ''; const one = await o.byLawAll('가상법', 22); assert.deepEqual([[none.total, none.miss], [one.total, one.now, one.miss]], [[0, 'whole'], [1, 0, '']]);
  });
  test(dir + ' a 호 the records write as 항 is a 호, and a 항 stays one', async () => {
    const r = await on(() => [
      line('2021헌가1', '20230323', '헌법불합치', '구 가상법 제11조 제2항', '구 가상법 제11조 제2호 중 가상 부분은 헌법에 합치되지 아니한다.'),
      line('2018헌바137', '20180726', '헌법불합치', '가상법 제11조 제1항 제1호', '', '가상법 제11조 제1호 위헌소원'),
      line('2017헌바1', '20180101', '합헌', '가상법 제11조 제1항 제2호', '가상법 제11조 제1항 제2호는 헌법에 위반되지 아니한다.'),
      line('2016헌바1', '20170101', '합헌', '가상법 제11조 제3항')], ['가상법', 11]);
    assert.deepEqual(r.rows.map((x) => x.target), ['구 가상법 제11조 제2호', '가상법 제11조 제1호', '가상법 제11조 제1항 제2호', '가상법 제11조 제3항']);
  });
  test(dir + ' decisions on an article as it stood before a 전부개정 come apart, with those on the article today’s one was', async () => {
    const lines = (q) => ({22: [
      line('2026헌마3', '', '심리중', '지방자치법 제22조'), line('2023헌바1', '20240530', '합헌', '지방자치법 제22조 제1항', '지방자치법 제22조 제1항은 헌법에 위반되지 아니한다.'),
      line('2021헌바2', '20230831', '합헌', '구 지방자치법 제22조', '구 지방자치법(2007. 5. 11. 법률 제8423호로 전부개정되고, 2021. 1. 12. 법률 제17893호로 전부개정되기 전의 것) 제22조 단서는 헌법에 위반되지 아니한다.'),
      line('2016헌마1', '20170727', '기각', '지방자치법 제22조')],
    17: [line('2024헌바9', '20250123', '합헌', '지방자치법 제17조'), line('2019헌바450', '20211125', '합헌', '지방자치법 제17조 제1항'), line('2003헌바5', '20060126', '합헌', '지방자치법 제17조')]})[q.provision];
    const whole = {days: ['2021-01-12', '2007-05-11'], ends: ['2022-01-13', '2007-05-11'], by: ['2022-01-13', '2008-05-11']}, now = '2021. 1. 12. 전부개정 전 ';
    const r = await on(lines, ['지방자치법', 22], whole);
    assert.deepEqual(r.rows.map((x) => [x.no, x.was, x.oldName]), [['2026헌마3', undefined, undefined], ['2023헌바1', undefined, undefined],
      ['2019헌바450', now + '제17조', '지방자치법'], ['2021헌바2', now + '제22조', '지방자치법'], ['2016헌마1', now + '제22조', '지방자치법']]);
    assert.deepEqual([r.total, r.now], [5, 2]);
    const old = await on(lines, ['지방자치법', 22, 0, 1, true], whole);
    assert.deepEqual([old.rows.map((x) => x.no), old.now], [['2021헌바2', '2016헌마1'], 2]);
    // decided after the day on an article it names as 구: filed before the day it is the old one's, later a changed one of today's
    const late = await on(() => [line('2020헌바371', '20230926', '각하', '구 가상법 제11조 제4호'), line('2006헌바59', '20091229', '합헌', '구 가상법 제11조 제1호')], ['가상법', 11], {days: ['2007-05-11'], ends: ['2007-05-11'], by: ['2008-05-11']});
    assert.deepEqual(late.rows.map((x) => [x.no, x.was]), [['2020헌바371', undefined], ['2006헌바59', '2007. 5. 11. 전부개정 전 제11조']]);
  });
  test(dir + ' red is for a law struck down and a judgment thrown out, not for the name of a case', async () => {
    const {struck} = await import(`./${dir}/cases.js`);
    for (const r of ['위헌', '한정위헌', '헌법불합치', '인용(위헌확인)', '파기환송']) assert.equal(struck(r), true, r);
    for (const r of ['합헌', '기각', '인용(취소)', '가상법 제2조 위헌확인', '']) assert.equal(struck(r), false, r);
  });
}
