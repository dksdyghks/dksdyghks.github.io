// 그때 조문: 조·항·호·목 units, 신구조문 대비 by unit, and the version that stood on a day — on made cases and on the real
// record of 공직선거법 제250조 (1502/lawhist)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
const here = path.dirname(fileURLToPath(import.meta.url)), root = process.env.DATA_ROOT || path.join(here, '..');
const real = JSON.parse(fs.readFileSync(path.join(root, '1502/lawhist/공직선거법/법률/25.json'), 'utf8')).arts['250'];
const dirs = ['site/shelf', '../1502', '../0608'].filter((d) => fs.existsSync(new URL(d + '/lawtime.js', import.meta.url)));
for (const dir of dirs) {
  const T = await import(new URL(dir + '/lawtime.js', import.meta.url));
  const OLD = ['① 누구든지 다음 각 호의 행위를 하여서는 아니 된다. <개정 2010. 1. 25.>', '1. 허위의 사실을 공표하는 행위', '2. 사실을 왜곡하여 공표하는 행위', '가. 방송을 이용하는 경우', '나. 신문을 이용하는 경우', '3. 그 밖에 대통령령으로 정하는 행위',
    '② 제1항을 위반한 자는 3년 이하의 징역에 처한다.', '③ 삭제 <2010. 1. 25.>'].join('\n');
  const NEW = ['① 누구든지 다음 각 호의 행위를 하여서는 아니 된다. <개정 2010. 1. 25., 2015. 12. 24.>', '1. 허위의 사실을 공표하는 행위', '1의2. 허위의 사실을 게시하는 행위', '2. 사실을 왜곡하여 공표하는 행위', '가. 방송을 이용하는 경우', '나. 신문ㆍ통신을 이용하는 경우', '다. 정보통신망을 이용하는 경우',
    '② 제1항을 위반한 자는 5년 이하의 징역 또는 3천만원 이하의 벌금에 처한다.', '④ 제2항의 미수범은 처벌한다.'].join('\n');

  test(dir + ' units: 항·호·목 with their places, a 단서 on its own line, 삭제', () => {
    const u = T.units(OLD);
    assert.deepEqual(u.map((x) => [x.level, x.path]), [[0, '①'], [1, '①/1'], [1, '①/2'], [2, '①/2/가'], [2, '①/2/나'], [1, '①/3'], [0, '②'], [0, '③']]);
    assert.equal(u[7].gone, true); assert.equal(u[0].gone, false);
    const plain = T.units('이 법은 선거가 국민의 자유로운 의사에 의하여 공정히 행하여지도록 한다.\n다만, 그러하지 아니하다.');
    assert.deepEqual(plain.map((x) => [x.level, x.label]), [[-1, '']]);
    assert.match(plain[0].text, /\n다만/);
    // the 본문 before the 호 of an article without 항, and marks inside running text
    const noPara = T.units('이 법에서 사용하는 용어의 뜻은 다음과 같다.\n1. "선거"란 … 말한다.\n2. "후보자"란 1) 등록한 자를 말한다.\n가. 예비후보자');
    assert.deepEqual(noPara.map((x) => x.path), ['', '1', '2', '2/가']);
    assert.deepEqual(T.units('① 제1항 2. 3. 의 날\n1의2. 삽입된 호\n가) 깊은 목').map((x) => x.path), ['①', '①/1의2']);   // ('가)' with no 세목 open is running text)
    assert.deepEqual(T.units(''), []);
    assert.equal(T.bodyOf('① 누구든지 한다. <개정 2010. 1. 25.>'), T.bodyOf('①  누구든지 한다. <개정 2010. 1. 25., 2015. 12. 24.>'));
  });
  test(dir + ' 신구조문 대비: one 호 put in is one 호 added; a changed 목 is that 목; 삭제 and 신설 where they stand', () => {
    const rows = T.structDiff(OLD, NEW);
    const got = rows.map((r) => [r.kind, r.a ? r.a.path : null, r.b ? r.b.path : null]);
    assert.deepEqual(got, [
      ['same', '①', '①'],                // only its <개정 …> note moved: not a change of the text
      ['same', '①/1', '①/1'],
      ['added', null, '①/1의2'],
      ['same', '①/2', '①/2'],
      ['same', '①/2/가', '①/2/가'],
      ['changed', '①/2/나', '①/2/나'],
      ['added', null, '①/2/다'],
      ['removed', '①/3', null],
      ['changed', '②', '②'],
      ['removed', '③', null],
      ['added', null, '④'],
    ]);
    const ch = rows[5].ops;
    // (word by word here; the app hands in laws.wordDiff, which shows only 'ㆍ통신' put in)
    assert.equal(ch.filter(([k]) => k === '+').map(([, t]) => t).join(''), '신문ㆍ통신을');
    assert.equal(ch.filter(([k]) => k === '-').map(([, t]) => t).join(''), '신문을');
    assert.equal(rows[0].note, true);
    assert.equal(T.diffSummary(rows), '항 1곳 고침 · 항 1곳 신설 · 항 1곳 삭제 · 호 1곳 신설 · 호 1곳 삭제 · 목 1곳 고침 · 목 1곳 신설');
    // both sides rebuild from the rows: nothing lost, nothing invented
    assert.equal(rows.filter((r) => r.a).map((r) => r.a.text).join('\n'), OLD);
    assert.equal(rows.filter((r) => r.b).map((r) => r.b.text).join('\n'), NEW);
    for (const r of rows.filter((x) => x.kind === 'changed')) {
      assert.equal(r.ops.filter(([k]) => k !== '+').map(([, t]) => t).join(''), r.a.text);
      assert.equal(r.ops.filter(([k]) => k !== '-').map(([, t]) => t).join(''), r.b.text);
    }
  });
  test(dir + ' a 항 put in the middle moves the rest down a number: renumbered, not rewritten', () => {
    const a = '① 가나다라마바사 아자차카타파하 하나.\n② 둘째 항의 글은 이렇게 길게 쓴다.\n③ 셋째 항의 글도 이렇게 길게 쓴다.';
    const b = '① 가나다라마바사 아자차카타파하 하나.\n② 새로 들어온 항은 전혀 다른 말을 한다.\n③ 둘째 항의 글은 이렇게 길게 쓴다.\n④ 셋째 항의 글도 이렇게 길게 쓴다.';
    assert.deepEqual(T.structDiff(a, b).map((r) => [r.kind, r.a && r.a.label, r.b && r.b.label]), [['same', '①', '①'], ['added', null, '②'], ['moved', '②', '③'], ['moved', '③', '④']]);
    assert.equal(T.diffSummary(T.structDiff(a, b)), '항 1곳 신설 · 항 2곳 번호 이동');
    assert.deepEqual(T.structDiff(a, a).map((r) => r.kind), ['same', 'same', 'same']);
    assert.deepEqual(T.structDiff('', a).map((r) => r.kind), ['added', 'added', 'added']);
    assert.deepEqual(T.structDiff(a, '').map((r) => r.kind), ['removed', 'removed', 'removed']);
    // a 항 struck out stays in its place as 삭제: the same 항, changed
    const c = T.structDiff(a, '① 가나다라마바사 아자차카타파하 하나.\n② 삭제 <2020. 1. 1.>\n③ 셋째 항의 글도 이렇게 길게 쓴다.');
    assert.deepEqual(c.map((r) => r.kind), ['same', 'changed', 'same']);
    // an unnumbered article rewritten is still the one article
    assert.deepEqual(T.structDiff('옛 글은 이러하다.', '새 글은 완전히 다르게 저러하다.').map((r) => r.kind), ['changed']);
  });
  test(dir + ' the wordDiff handed in is the one used', () => {
    let n = 0;
    T.structDiff(OLD, NEW, { wordDiff: (a, b) => { n++; return [['-', a], ['+', b]]; } });
    assert.equal(n, 2);
  });
  test(dir + ' 공직선거법 제250조, the real record: units, the version on a day, 구법 인용', () => {
    assert.deepEqual(real.map((e) => e.d), ['2023-12-28', '2015-12-24', '2010-01-25', '2005-08-04']);
    const at = (day) => T.asOf(real, day);
    // the act of 2018. 6. 13.: the version promulgated 2015. 12. 24., replaced by the one of 2023. 12. 28.
    let r = at('2018-06-13');
    assert.deepEqual([r.state, r.pick.d, r.index, r.next.d, r.waiting.length, r.crossed, r.effKnown], ['ok', '2015-12-24', 1, '2023-12-28', 0, false, true]);
    assert.equal(T.oldCite('공직선거법', '제250조 제1항', r.next, '법률'), '구 공직선거법(2023. 12. 28. 법률 제19855호로 개정되기 전의 것) 제250조 제1항');
    assert.equal(T.oldCite('식품위생법', '제58조', { d: '2009-02-06', no: '09432', kind: '전부개정' }), '구 식품위생법(2009. 2. 6. 법률 제9432호로 전부 개정되기 전의 것) 제58조');
    assert.equal(T.oldCite('공직선거법 시행령', '제2조', { d: '2020-01-01', no: '30000', type: '대통령령' }), '구 공직선거법 시행령(2020. 1. 1. 대통령령 제30000호로 개정되기 전의 것) 제2조');
    assert.equal(T.oldCite('공직선거법', '제250조', { d: '2015-12-24' }), '구 공직선거법(2015. 12. 24. 개정되기 전의 것) 제250조');
    // promulgated 2023. 12. 28., in force 2024. 1. 29.: between the two days the older text still stood
    r = at('2024-01-10');
    assert.deepEqual([r.state, r.pick.d, r.waiting.map((e) => e.d)], ['ok', '2015-12-24', ['2023-12-28']]);
    r = at('2024-01-29');
    assert.deepEqual([r.state, r.pick.d, r.next, r.index], ['ok', '2023-12-28', null, 0]);
    assert.equal(T.oldCite('공직선거법', '제250조', r.next), '공직선거법 제250조');
    assert.deepEqual([at('2015-12-23').pick.d, at('2015-12-24').pick.d, at('2010-01-25').pick.d, at('2005-08-04').pick.d], ['2010-01-25', '2015-12-24', '2010-01-25', '2005-08-04']);
    // before the record begins (it starts in 2005 with no 제정: 'start'): nothing is claimed
    assert.equal(at('2004-03-12').state, 'unknown'); assert.equal(at('2004-03-12').pick, null);
    for (const bad of ['', '2018-02-30', '18-6-13', 'x', null]) assert.equal(T.asOf(real, bad).state, 'unknown');
    assert.equal(T.asOf([], '2018-06-13').state, 'unknown');
    // 2015 → 2023 as units: every 항 is a unit, the rows rebuild both texts
    const rows = T.structDiff(real[1].text, real[0].text);
    assert.equal(rows.filter((x) => x.a).map((x) => x.a.text).join('\n'), real[1].text);
    assert.equal(rows.filter((x) => x.b).map((x) => x.b.text).join('\n'), real[0].text);
    assert.ok(rows.some((x) => x.kind !== 'same'));
    assert.ok(rows.every((x) => x.level === 0), '제250조 has 항 only');
    assert.deepEqual(T.versions(real).map((v) => [v.label, v.by]), [['2024. 1. 29.', '시행'], ['2015. 12. 24.', '시행'], ['2010. 1. 25.', '시행'], ['2005. 8. 4.', '시행']]);
  });
  test(dir + ' the version on a day: 신설 before it, a dropped article, crossing days, an unfinished search', () => {
    const list = [
      { d: '2022-01-01', eff: '2022-07-01', text: 'D' },
      { d: '2021-06-01', eff: '2023-01-01', text: 'C' },      // promulgated earlier, in force later than D
      { d: '2019-01-01', eff: '2019-01-01', gone: true },
      { d: '2015-01-01', eff: '', text: 'A', how: 'new' },   // 시행일 unknown: its 공포일 stands in
    ];
    assert.equal(T.asOf(list, '2014-12-31').state, 'before');
    assert.deepEqual([T.asOf(list, '2015-01-01').pick.text, T.asOf(list, '2015-01-01').effKnown], ['A', false]);
    assert.deepEqual([T.asOf(list, '2020-01-01').state, T.asOf(list, '2020-01-01').index], ['gone', 2]);
    const x = T.asOf(list, '2022-08-01');
    assert.deepEqual([x.pick.text, x.crossed, x.waiting.length], ['D', true, 0]);
    const y = T.asOf(list, '2022-03-01');
    assert.deepEqual([y.state, y.waiting.map((e) => e.text)], ['gone', ['D', 'C']]);
    assert.equal(T.asOf(list, '2023-06-01').crossed, false);
    assert.equal(T.asOf(list, '2023-06-01', { done: false }).partial, true);
    // an article whose only version is promulgated but not yet in force, in a record that does not start with it
    assert.equal(T.asOf([{ d: '2020-01-01', eff: '2020-07-01', text: 'x', how: 'start' }], '2020-03-01').state, 'unknown');
    assert.equal(T.validDay('2024-02-29'), '2024-02-29'); assert.equal(T.validDay('2023-02-29'), '');
    assert.equal(T.dots('20151224'), '2015. 12. 24.'); assert.equal(T.dash('2015. 12. 24.'), '2015-12-24');
    assert.equal(T.validDay('2021. 2. 25.'), '2021-02-25'); assert.equal(T.validDay(), '');
  });
  test(dir + ' the buttons of the versions do their work inside a page that has a mode of its own', async () => {
    const nodes = {}, node = () => ({dataset: {}, classList: {add() {}, remove() {}, toggle() {}}, addEventListener() {}, innerHTML: '', querySelector: () => null}); let click;
    const host = {...node(), isConnected: true, clientWidth: 600, closest: () => null, querySelector: (q) => (nodes[q] ||= node()), addEventListener: (t, f) => { click = f; }}, asked = [], copied = [];
    globalThis.requestAnimationFrame ||= () => 0;
    const laws = {artHistory: async (l, x, o) => { asked.push(!!o.live); return o.live ? {done: true, list: [{d: '2024-01-02', eff: '20240102', text: '새 글', no: '2'}, {d: '2020-01-02', eff: '20200102', text: '옛 글', no: '1'}]} : {idle: true, list: []}; }};
    T.mount(host, {law: {full: '가상법'}, x: {art: 3, text: '새 글'}, laws, copy: (t) => copied.push(t)});
    // (the frame round every answer of 검색 says which it is: data-mode="law")
    const tap = async (at, dataset) => { click({target: {closest: (q) => (q === at ? {dataset} : q === '[data-mode]' ? {dataset: {mode: 'law'}} : null)}}); await new Promise((r) => setTimeout(r, 5)); };
    await new Promise((r) => setTimeout(r, 5)); await tap('[data-act]', {act: 'search'}); assert.deepEqual(asked, [false, true]);
    await tap('.lt-v', {i: '1'}); await tap('[data-act]', {act: 'text'}); assert.match(copied[0], /가상법[\s\S]*\n옛 글$/);
    await tap('.lt-tab', {mode: 'now'}); assert.match(nodes['.lt-view'].innerHTML, /lt-tab on"[^>]*data-mode="now"|data-mode="now"[^>]*lt-tab on"/);
  });
  test(dir + ' drawing: the table escapes the law\'s text, the line of time has a dot a version', () => {
    const html = T.diffHtml(T.structDiff('① <개정 2010. 1. 25.> A & B', '① <개정 2010. 1. 25.> A & C'));
    assert.ok(!/<개정/.test(html)); assert.ok(html.includes('&lt;개정 2010. 1. 25.&gt;')); assert.ok(html.includes('A &amp; '));
    assert.match(html, /<del>B<\/del>/); assert.match(html, /<ins>C<\/ins>/);
    const svg = T.timelineHtml(real, 1);
    assert.equal((svg.match(/<circle/g) || []).length, 4);
    assert.equal((svg.match(/class="lt-dot on"/g) || []).length, 1);
    assert.equal(T.timelineHtml(real.slice(0, 1)), '');
  });
}
