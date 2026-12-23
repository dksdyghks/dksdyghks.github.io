import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {loadShelf, loadPart} from './lib-module-harness.mjs';

// 자료 검색's 전체: which kind comes first, the five rows and the counts, one asking for two screens, the addresses, the
// recent asks. Invented rows; nothing is asked of any server.
const tick = () => new Promise((r) => setTimeout(r, 5));
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) {
  const at = new URL(dir, import.meta.url);
  const [laws, cases] = await Promise.all([import(`./${dir}/laws.js`), import(`./${dir}/cases.js`)]);
  const {kindsFor, blend, bestCases, casesCount, redraw} = await loadShelf(at, ['app-law-screens.js', 'app-find-all.js'], {laws, cases, el: (_, __, html) => ({firstElementChild: html})});

  test(dir + ' the kind asked for comes first', () => {
    const first = (q, named) => kindsFor(q, named)[0];
    for (const q of ['2016헌나1', '2020도1234', '대통령 탄핵 사건']) assert.equal(first(q), 'cases', q);
    for (const q of ['헌법 제37조', '공직선거법 제250조 제2항']) assert.equal(first(q), 'law', q);
    assert.equal(first('가상진흥법', {name: '가상진흥법'}), 'law');
    for (const q of ['비례원칙', '표현의 자유와 선거', '행정법']) assert.equal(first(q), 'papers', q);
    assert.deepEqual([...kindsFor('비례원칙')].sort(), ['cases', 'law', 'papers']);
  });
  test(dir + ' five rows of two lists, each decision once', () => {
    assert.deepEqual(blend([1, 2, 3, 4], ['a', 'b', 'c'], 3), [1, 2, 3, 'a', 'b']);
    assert.deepEqual(blend([1, 2, 3, 4, 5, 6], [], 3), [1, 2, 3, 4, 5]);
    assert.deepEqual(blend([1], ['a', 'b', 'c', 'd', 'e'], 3), [1, 'a', 'b', 'c', 'd']);
    const hj = (no) => ({no}), court = [{no: '2001다1'}, {no: '2001다2', near: true}];
    const got = {leading: {total: 2, rows: [hj('2001헌가1'), hj('2002헌가2')]}, name: {total: 1, rows: [hj('2001헌가1')]}, court: {total: 9, exact: 1, rows: court}};
    assert.deepEqual(bestCases(got).map(([k, r]) => k + r.no), ['leading2001헌가1', 'leading2002헌가2', 'court2001다1']);
    assert.equal(casesCount(got), '헌재 주요 결정 2건 · 법원 판결 1건');
    assert.deepEqual(bestCases({court: {total: 1, exact: 0, rows: [court[1]]}}).map(([, r]) => r.no), ['2001다2']);
    assert.equal(casesCount({name: {err: 1}, court: {total: 3, rows: []}}), '헌재 미확인 · 법원 판결 3건');
  });
  test(dir + ' two screens asking the same at once ask once; a failure is asked again', async () => {
    let n = 0, fail = false, blank = false;
    const api = {publicData: async () => { n++; await tick(); if (fail) throw new Error('down'); if (blank) return {header: {resultCode: '00'}, body: {totalCount: 0, items: ''}}; return {header: {resultCode: '00'}, body: {totalCount: 1, items: {item: [{eventNo: '2001헌가1', eventNm: '가상 사건', rstaDate: '20010101'}]}}}; }};
    const {byName} = await loadPart(at, 'cases.js', {api});
    const [a, b] = await Promise.all([byName('가상'), byName('가상')]);
    assert.equal(n, 1); assert.deepEqual(a, b); await byName('가상'); assert.equal(n, 1);
    fail = true; await assert.rejects(byName('다른')); fail = false; const m = n;
    assert.equal((await byName('다른')).total, 1); assert.ok(n > m);
    // (the portal's blank page is no answer: asked by two at once it is one asking, and the next asking goes out again)
    blank = true; const k = n; const [x, y] = await Promise.all([byName('빈 답'), byName('빈 답')]); assert.equal(x.total + y.total, 0); assert.equal(n, k + 1);
    blank = false; assert.equal((await byName('빈 답')).total, 1);
  });
  test(dir + ' a late fuller row never moves the rows being read under it', () => {
    // a column of rows of these heights in a view of 300, scrolled by y; the row at i learns more and would be h tall
    const late = (y, i, h, heights = [100, 100, 100, 100, 100]) => {
      const c = {isConnected: true, scrollTop: y, getBoundingClientRect: () => ({top: 0, bottom: 300}), querySelectorAll: () => col}, col = [];
      const row = (height) => { const r = {height, isConnected: true, getBoundingClientRect: () => { const top = col.slice(0, col.indexOf(r)).reduce((s, x) => s + x.height, 0) - c.scrollTop; return {top, bottom: top + r.height, height: r.height}; }, replaceWith: (x) => { col[col.indexOf(r)] = x; }}; return r; };
      col.push(...heights.map(row));
      const seen = col.filter((r, j) => { const b = r.getBoundingClientRect(); return j !== i && b.bottom > 0 && b.top < 300; }), was = seen.map((r) => r.getBoundingClientRect().top), fuller = row(h);
      const drawn = redraw(c, col[i], fuller);
      assert.deepEqual(seen.map((r) => r.getBoundingClientRect().top), was); assert.equal(col[i] === fuller, drawn);
      return drawn;
    };
    assert.equal(late(0, 0, 140), false);    // in view, others under it: left as drawn
    assert.equal(late(0, 0, 100), true);     // … the same height: drawn
    assert.equal(late(250, 0, 140), true);   // above the view: drawn, the view held
    assert.equal(late(0, 4, 140), true);     // below the view
    // (one that stood as a title alone is filled in, whatever its height)
    const c = {getBoundingClientRect: () => ({top: 0, bottom: 300})}, row = (height) => ({getBoundingClientRect: () => ({top: 0, bottom: height, height}), replaceWith() {}});
    assert.deepEqual([redraw(c, row(40), row(60)), redraw(c, row(40), row(60), true)], [false, true]);
  });
  test(dir + ' the first screen of 논문 shows what was searched there, as the other kinds do', () => {
    const src = readFileSync(new URL(dir + '/app-papers-find.js', import.meta.url), 'utf8'), home = src.slice(src.indexOf('<div class="pp-home'));
    assert.ok(home.indexOf("${recentRow('papers')}") > 0 && home.indexOf("${recentRow('papers')}") < home.indexOf('pp-campus'));
    assert.ok(src.lastIndexOf('loadRecent()', src.indexOf('<div class="pp-home')) > src.indexOf('import '));   // (read before it is drawn: nothing jumps)
  });
  test(dir + ' the first screen of 논문 shows what was searched there, as the other kinds do', () => {
    const src = readFileSync(new URL(dir + '/app-papers-find.js', import.meta.url), 'utf8'), home = src.slice(src.indexOf('<div class="pp-home'));
    assert.ok(home.indexOf("${recentRow('papers')}") > 0 && home.indexOf("${recentRow('papers')}") < home.indexOf('pp-campus'));
    assert.ok(src.lastIndexOf('loadRecent()', src.indexOf('<div class="pp-home')) > src.indexOf('import '));   // (read before it is drawn: nothing jumps)
  });
  test(dir + ' a source not reached is never said to have none', async () => {
    const navigator = {onLine: true}, pfind = await import('./site/shelf/pfind.js');
    const {ppWhyNone} = await loadShelf(at, 'app-papers-find.js', {navigator, pfind, api: {isOffline: () => false}});
    const v = (...srcs) => ({srcs, state: (b) => srcs.find((s) => s.base === b) || null}), ok = {state: 'ok', total: 0}, err = {state: 'err', total: 0};
    assert.equal(ppWhyNone(v(ok, ok)), ''); assert.equal(ppWhyNone(v(ok, err)), '일부 미확인'); assert.equal(ppWhyNone(v(ok, {state: 'delayed'})), '일부 미확인');
    assert.equal(ppWhyNone(v(err, {...ok, common: true})), '너무 흔한 낱말입니다'); assert.equal(ppWhyNone(v(err, err)), '지금은 논문 자료에 닿지 않습니다');
    navigator.onLine = false; assert.match(ppWhyNone(v(err, err)), /인터넷에 연결되면 검색할 수 있습니다/);   // (as the other kinds say it)
  });
  test(dir + ' every screen has its own address, told apart in the history', async () => {
    const {S, navNow, navHash, sameNav} = await loadShelf(at, 'app-ui.js', {}, {expose: ['sameNav']});
    const seen = [];
    for (const [kind, k, h] of [['all', 'aq', '#find'], ['papers', 'pq', '#papers'], ['cases', 'cq', '#cases'], ['law', 'lq', '#law']]) {
      S.view = {kind, folder: null}; S[k] = ''; assert.equal(navHash(navNow()), h);
      S[k] = '비례 원칙'; const n = navNow(); assert.equal(decodeURIComponent(navHash(n)), h + '=비례 원칙');
      assert.ok(sameNav(n, navNow()) && !seen.some((x) => sameNav(x, n))); seen.push(n);
      S[k] = '다른 것'; assert.ok(!sameNav(n, navNow()));
      // (an article opened by a citation of its old text has a place of its own)
      S[k] = '비례 원칙'; S.lold = {q: S[k], old: '2010. 1. 1. 개정 전'}; const then = navNow(); assert.equal(sameNav(n, then), kind !== 'law'); assert.ok(sameNav(then, structuredClone(then))); S.lold = null;
    }
  });
  test(dir + ' the two old lists of recent asks become one', async () => {
    const kv = {lawRecent: ['헌법 제1조'], caseRecent: ['2016헌나1']};
    const store = {get: async (_, k) => kv[k], put: async (_, k, v) => { kv[k] = v; }, del: async (_, k) => { delete kv[k]; }};
    const {loadRecent, recentRow} = await loadShelf(at, 'app-law-screens.js', {laws, cases, store}, {expose: ['loadRecent']});
    await loadRecent(); await tick();
    assert.deepEqual(kv, {srcRecent: [{k: 'cases', q: '2016헌나1'}, {k: 'law', q: '헌법 제1조'}]});
    assert.match(recentRow(''), /data-cq="2016헌나1"[\s\S]*data-lq="헌법 제1조"/);
    assert.doesNotMatch(recentRow('law'), /2016헌나1/);
  });
}
