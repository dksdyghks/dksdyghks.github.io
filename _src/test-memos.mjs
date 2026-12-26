// 메모: 두 저장소의 글이 한 목록의 카드로 하나도 빠짐없이 읽히는지, 고치고 옮기고 지운 것이 그 일만 바꾸고 그 일만 되돌려지는지.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

const DIRS = ['site/shelf/', '../1502/', '../0608/'].filter((d) => existsSync(new URL(d + 'memos.js', import.meta.url)));
const note = (id, quote, body, topics = [], more = {}) => ({ id, rev: 'r' + id, p: 2, end: 2, y: 0.3, rect: [0.1, 0.3, 0.4, 0.02], quote, body, category: '생각', topics, created: 1, updated: 10, ...more });
const row = (issue, kind, identity, memo, more = {}) => ({ issue, kind, identity, memo, title: identity, cite: identity, url: '', file: '', page: 0, stage: 0, rev: 'v' + issue + identity, at: 5, ...more });
const twin = (issue, id, memo, more) => row(issue, 'PDF', JSON.stringify(['p1', 2, 2, [0.1, 0.3, 0.4, 0.02], id]), memo, { file: 'p1', page: 2, ...more });
const docs = (...notes) => [{ fileId: 'p1', notes }];
const stamp = () => { let n = 0; return { rev: 'new', at: 99, makeId: () => 'copy' + ++n }; };
// what is stored after the changes, the revisions left out (they are new with every save)
function after(M, snap, changes) {
  const r = M.apply(snap, changes, stamp()), rowId = (x) => JSON.stringify([x.issue, x.kind, x.identity]);
  const list = new Map(snap.docs.flatMap((d) => d.notes.map((n) => [d.fileId + n.id, [d.fileId, n]]))), rows = new Map(snap.rows.map((x) => [rowId(x), x]));
  for (const [f, was, x] of r.notes) if (x) list.set(f + x.id, [f, x]); else list.delete(f + was.id);
  for (const [was, x] of r.rows) if (x) rows.set(rowId(x), x); else rows.delete(rowId(was));
  const files = [...new Set([...list.values()].map(([f]) => f))];
  return { ...r, snap: { docs: files.map((f) => ({ fileId: f, notes: [...list.values()].filter(([g]) => g === f).map(([, n]) => n) })), rows: [...rows.values()] } };
}
const plain = (snap) => JSON.stringify([snap.docs.flatMap((d) => d.notes.map(({ rev, ...n }) => [d.fileId, n])), snap.rows.map(({ rev, ...r }) => r)].map((l) => l.map((x) => JSON.stringify(x)).sort()));

for (const dir of DIRS) {
  const M = await import(new URL(dir + 'memos.js', import.meta.url));
  const read = (snap) => M.readCards(snap), one = (snap, part) => read(snap).find((c) => c.id.includes(part));

  test(dir + ' 대목과 내 말로 나눈 글은 도로 붙이면 글자 하나까지 같다', () => {
    for (const memo of ['', '내 말', '“대목”', '“대목”\n\n내 말', '“그는 “아니다”라고 했다.”\n\n둘째 줄\n\n셋째', '“닫지 않은 대목\n\n내 말', '“대목” 이어 쓴 말', '“”\n\n말', '”거꾸로“']) {
      const { quote, words } = M.splitText(memo);
      assert.equal(M.joinText(quote, words), memo);
    }
    assert.deepEqual(M.splitText('“그는 “아니다”라고 했다.”\n\n말'), { quote: '그는 “아니다”라고 했다.', words: '말' });
    assert.deepEqual(M.splitText('“대목” 이어 쓴 말'), { quote: '', words: '“대목” 이어 쓴 말' });
  });

  test(dir + ' 같은 문장의 메모와 근거는 한 장, 글이 다르면 둘 다 보인다', () => {
    const snap = { docs: docs(note('a', '대목', '내 말', ['비례원칙']), note('b', '둘', '글')), rows: [twin('선거', 'a', '“대목”\n\n내 말'), twin('선거', 'b', '“둘”\n\n다른 글'), row('선거', '헌재결정', '2020헌마1', '')] };
    const cards = read(snap);
    assert.equal(cards.length, 3);
    assert.deepEqual([one(snap, ':a').issues, one(snap, ':a').apart], [['비례원칙', '선거'], '']);
    assert.deepEqual([one(snap, ':b').body, one(snap, ':b').apart, M.wordsOf(one(snap, ':b'))], ['글', '다른 글', '글\n\n다른 글']);
    // a row of another passage, a copy, or of a memo that is gone is a card of its own
    const apart = { docs: docs(note('a', '고친 대목', '')), rows: [twin('가', 'a', '“대목”'), { ...twin('나', 'a', '“고친 대목”'), identity: twin('나', 'a', '').identity + ' 사본 1' }, twin('다', 'gone', '“없는 것”')] };
    assert.equal(read(apart).length, 4);
    assert.equal(read(apart).filter((c) => c.conflict).length, 1);
  });

  test(dir + ' 이름을 적기 전에 담은 근거도 그 메모와 한 장이 된다', () => {
    const snap = { docs: docs(note('a', '대목', '말')), rows: [{ ...twin('선거', '', '“대목”\n\n말'), identity: JSON.stringify(['p1', 2, 2]) }] };
    assert.deepEqual(read(snap).map((c) => [c.id, c.issues]), [['n:p1:a', ['선거']]]);
  });

  test(dir + ' 한 근거를 여러 쟁점에 두면 한 장, 띄어쓰기만 다른 쟁점은 한 이름', () => {
    const snap = { docs: docs(note('a', '대목', '', ['선거관리'])), rows: [row('선거 관리', '법령', '헌법 제41조', '말'), row('비례', '법령', '헌법 제41조', '말'), row('선거 관리', '판결', '2020도1', '')] };
    assert.equal(read(snap).length, 3);
    assert.deepEqual(M.issuesOf(read(snap)), ['비례', '선거 관리']);
    assert.equal(M.byIssue(read(snap)).find((g) => g.name === '선거 관리').cards.length, 3);
    // the same source with another text is another card
    assert.equal(read({ docs: [], rows: [row('가', '법령', '제1조', '말'), row('나', '법령', '제1조', '다른 말')] }).length, 2);
  });

  test(dir + ' 검색은 대목, 내 말, 출처, 쟁점을 띄어쓰기와 상관없이 함께 찾고 맞은 곳을 보인다', () => {
    const c = M.readCards({ docs: docs(note('a', '선거 관리의 독립', '제 생각', ['영장주의'])), rows: [] }, () => ({ title: '헌법 연구', cite: '홍가람, 헌법 연구, 88면' }))[0];
    for (const q of ['선거관리', '선거 관리 영장', '제생각', '홍가람 88', '']) assert.ok(M.matches(c, M.termsOf(q)), q);
    assert.ok(!M.matches(c, M.termsOf('선거 형법')));
    assert.equal(M.marked('선거 관리의 <독립>', M.termsOf('거관'), (x) => x.replace('<', '&lt;')), '선<mark>거 관</mark>리의 &lt;독립>');
  });

  test(dir + ' 자료별은 논문마다 쪽 순서로, 출처 없는 메모는 맨 뒤에', () => {
    const snap = { docs: docs(note('a', '뒤', '', [], { p: 5, end: 5, fileTitle: '나' }), note('b', '앞', '', [], { p: 1, end: 1, fileTitle: '나' })), rows: [...[M.newMemo('', '생각', 'x')[0].after].map((r) => ({ ...r, rev: 'q', at: 1 })), row('가', '법령', '헌법 제1조', '')] };
    assert.deepEqual(M.bySource(read(snap)).map((g) => [g.name, g.cards.map((c) => c.quote || c.body)]), [['나', ['앞', '뒤']], ['헌법 제1조', ['']], [M.NO_SOURCE, ['생각']]]);
  });

  // two papers and a thought, made in turn: [paper, note, page, height, made]
  const inTurn = [['p1', 'a', 7, 0.2, 100], ['p2', 'b', 3, 0.1, 200], ['p1', 'c', 2, 0.8, 300], ['p2', 'd', 1, 0.5, 400], ['p1', 'e', 2, 0.1, 500]];
  const mixed = (more = []) => ({ docs: ['p1', 'p2'].map((fileId) => ({ fileId, notes: [...inTurn, ...more].filter(([f]) => f === fileId).map(([, id, p, y, created]) => note(id, '대목 ' + id, '', ['가'], { p, end: p, y, created, updated: 9e5 - created })) })), rows: [{ ...M.newMemo('가', '생각', (250).toString(36).padStart(8, '0') + '-0b1c2d3e-x')[0].after, at: 8e6 }] });
  const inside = (snap, own) => M.byIssue(read(snap), own)[0].cards.map((c) => c.note?.id || c.body);

  test(dir + ' 쟁점 안에서는 한 자료의 메모가 쪽과 높이 순서로 함께 서고, 자료는 처음 담은 차례이다. 출처 없는 메모는 고쳐 써도 적은 자리에 있다', () => {
    assert.deepEqual(inside(mixed()), ['e', 'c', 'a', 'd', 'b', '생각']);
    assert.deepEqual(read(mixed())[0].body, '생각');   // (최근: the newest first, as ever)
  });

  test(dir + ' 결정과 판결, 이름에 때가 없는 옛 메모도 담은 때에 선다. 논문보다 먼저 담았으면 앞에, 사이에 담았으면 사이에', () => {
    const old = (n) => 'memo:' + n + '0000000-1111-4222-8333-444444444444', at = (r, t) => ({ ...r, at: t }), snap = mixed();
    snap.rows.push(at(row('가', '헌재결정', '2099헌마1', '“먼저 담은 결정”'), 50), at(row('가', '판결', '2099다1', '“사이에 담은 판결”'), 150), at(row('가', '메모', '', '옛 생각', { identity: old('a') }), 160), at(row('가', '메모', '', '더 옛 생각', { identity: old('f') }), 60));
    assert.deepEqual(M.byIssue(read(snap))[0].cards.map((c) => c.note?.id || c.quote || c.body), ['먼저 담은 결정', '더 옛 생각', 'e', 'c', 'a', '사이에 담은 판결', '옛 생각', 'd', 'b', '생각']);
  });

  test(dir + ' 손으로 정한 차례가 앞선다. 새 메모는 같은 자료의 마지막 메모 뒤에, 자료가 없던 것이면 맨 끝에 서고, 없어진 메모는 자리를 남기지 않는다', () => {
    const tags = (list) => list.map((id) => M.tagOf(read(mixed()).find((c) => (c.note?.id || c.body) === id))), own = M.orderSet({}, '가', tags(['b', 'c', '생각', 'a', 'd', 'e']));
    assert.deepEqual(inside(mixed(), own), ['b', 'c', '생각', 'a', 'd', 'e']);
    const more = mixed([['p1', 'n', 1, 0.1, 900], ['p2', 'm', 9, 0.1, 901]]); more.docs.push({ fileId: 'p3', notes: [note('z', '대목 z', '', ['가'], { created: 902 })] });
    assert.deepEqual(inside(more, own), ['b', 'c', '생각', 'a', 'd', 'm', 'e', 'n', 'z']);
    const less = mixed(); less.docs[0].notes = less.docs[0].notes.filter((n) => n.id !== 'c'); less.docs[1].notes.find((n) => n.id === 'd').topics = ['나'];
    assert.deepEqual(inside(less, own), ['b', '생각', 'a', 'e']);
    assert.deepEqual(M.byIssue(read(less), own)[1].cards.map((c) => c.note.id), ['d']); assert.deepEqual(M.ordered(own, '가 '), M.ordered(own, '가')); assert.deepEqual(M.ordered(own, '나'), []);
  });

  test(dir + ' 두 기기가 따로 정한 차례는 쟁점마다 나중 것이 남고, 어느 쪽에서 합쳐도 같으며, 메모는 하나도 잃거나 겹치지 않는다', () => {
    const at = (t, issue, ids) => { const now = Date.now; Date.now = () => t; try { return M.orderSet({}, issue, ids); } finally { Date.now = now; } };
    const pad = M.orderJoin(at(10, '가', ['1', '2']), at(30, '나', ['3'])), phone = M.orderJoin(at(20, '가', ['2', '1']), at(5, '나', ['4']));
    const both = M.orderJoin(pad, phone); assert.deepEqual([M.ordered(both, '가'), M.ordered(both, '나')], [['2', '1'], ['3']]); assert.equal(JSON.stringify(M.orderJoin(phone, pad)), JSON.stringify(both)); assert.equal(JSON.stringify(M.orderJoin(both, both)), JSON.stringify(both));
    for (const x of [pad, phone, both]) assert.deepEqual(inside(mixed(), x).sort(), inside(mixed()).sort());
    // (a clock behind: the word said last here still stands; one value never larger than the server keeps)
    const late = at(9e15, '가', ['9']); assert.deepEqual(M.ordered(M.orderSet(late, '가', ['8']), '가'), ['8']);
    const ids = Array.from({ length: 900 }, (_, i) => (i + 1e9).toString(36)); let all = {}; for (let i = 0; i < 40; i++) all = M.orderJoin(all, at(i + 1, '쟁점 ' + i, ids));
    assert.ok(JSON.stringify(all).length < 32000); assert.equal(M.ordered(all, '쟁점 39').length, 900); assert.deepEqual(M.ordered(all, '쟁점 0'), []);
    assert.ok(JSON.stringify(M.orderSet({}, '가', Array.from({ length: 5000 }, (_, i) => (i + 1e9).toString(36)))).length < 32000);
  });

  test(dir + ' 하루 동안 끊긴 두 기기의 차례가 서버를 거쳐 만나면 두 기기가 같은 차례를 본다', async () => {
    const server = {}, line = { onLine: false }, api = { base: () => 'x', hasToken: () => true, getPrefs: async () => structuredClone({ ui: server }), ask: async (u, ms, { body }) => { for (const [k, x] of Object.entries(JSON.parse(body).ui)) if (!server[k] || x.at >= server[k].at) server[k] = x; return { ok: true, json: async () => structuredClone({ ui: server }) }; } };
    const device = () => loadPart(new URL(dir, import.meta.url), ['app-prefs.js'], { S: {}, api, navigator: line, orderJoin: M.orderJoin, store: { put: async () => {}, get: async () => null }, setTimeout: () => 0, clearTimeout() {} }, {});
    const pad = await device(), phone = await device(), put = async (d, issue, ids) => { await new Promise((ok) => setTimeout(ok, 3)); d.uiSet('memoOrder', M.orderSet(d.uiGet('memoOrder', {}), issue, ids)); }, seen = (d) => ['가', '나', '다'].map((x) => M.ordered(d.uiGet('memoOrder', {}), x).join(''));
    await put(pad, '가', ['a', 'b', 'c']); await put(phone, '가', ['c', 'b', 'a']); await put(phone, '나', ['x', 'y']); await put(pad, '다', ['q', 'p']); await pad.uiPush(); assert.deepEqual(server, {});
    line.onLine = true; await phone.uiPush(); await pad.uiPush(); phone.uiMerge((await api.getPrefs()).ui); assert.deepEqual([seen(pad), seen(phone)], [['cba', 'xy', 'qp'], ['cba', 'xy', 'qp']]);
  });

  test(dir + ' 줄마다 끊긴 채 담긴 초록은 이어 읽고, 결정의 줄과 문장 끝의 줄은 그대로 둔다. 담긴 글은 바뀌지 않는다', () => {
    const words = '대한민국은 민주공화국이다. 대한민국의 주권은 국민에게 있다. 국민의 의사를 반영하는 제도를 형성할 수 있다', cut = '대한민\n국의 주권은\n국민에게 있다.\n둘째 문장';
    const cards = M.readCards({ docs: docs(note('a', words, '')), rows: [row('가', '논문', '논문 하나', '“' + cut + '”'), row('가', '헌재결정', '2099헌마1', '“반대의견\n우리는 달리 본다”')] });
    const said = (part) => M.passageOf(cards.find((c) => c.id.includes(part)));
    assert.deepEqual([said('논문 하나'), said('헌마1')], ['대한민국의 주권은 국민에게 있다.\n둘째 문장', '반대의견\n우리는 달리 본다']);
    assert.equal(cards.find((c) => c.kind === '논문').quote, cut);
    const words2 = '헌법 제10조의 존엄. (대법원 2019)은 이를 본다. ', lines = (t) => M.passageOf(M.readCards({ docs: docs(note('a', words2.repeat(4), '')), rows: [row('가', '논문', '논문 하나', '“' + t + '”')] }).find((c) => c.kind === '논문'));
    assert.deepEqual(['헌법 제10\n조의 존엄', '(대법원 2019)\n은 이를', '두 제도의 관계\n1. 선거\n2) 정당'].map(lines), ['헌법 제10조의 존엄', '(대법원 2019)은 이를', '두 제도의 관계\n1. 선거\n2) 정당']);
  });

  test(dir + ' 줄이 끊긴 대목을 고치면 곧바로 고친 글이 보이고, 그 카드에 이어 쓴 말을 담은 뒤에도 그렇다', () => {
    const cut = '국민의 의\n사를 존증한다', mended = '국민의 의사를 존중한다', opt = { rev: 'n', at: 5, makeId: () => 'x' };
    for (const snap of [{ docs: docs(note('a', cut, '', ['가'])), rows: [] }, { docs: [], rows: [row('가', '논문', '논문 하나', M.joinText(cut, ''))] }]) {
      const [c] = M.readCards(snap); assert.notEqual(M.passageOf(c), cut);
      const written = M.follow(c, M.apply(snap, M.setWords(c, '내 말'), opt).done); assert.equal(M.passageOf(written), M.passageOf(c));
      const after = M.follow(c, M.apply(snap, M.setPassage(c, mended), opt).done); assert.equal(M.passageOf(after), mended);
    }
  });

  test(dir + ' 쓴 곳은 메모와 근거로 넣은 각주에서만 나온다', () => {
    const link = (id, from) => ({ id, at: 0, from }), identity = twin('가', 'a', '').identity;
    const drafts = [{ id: 'd', title: '글', blocks: [{ links: [link('1', { type: 'memo', file: 'p1', ref: 'a' }), link('2', { type: 'evidence', file: '', ref: '헌법 제1조' }), link('3', { type: 'evidence', file: 'p1', ref: identity }), link('4', { type: 'file', file: 'p1', page: 2, ref: '' })] }] }];
    const map = M.usedIn(drafts, (d) => d.blocks[0].links.map((l, i) => ({ n: i + 1, id: l.id })));
    const snap = { docs: docs(note('a', '대목', ''), note('b', '둘', '')), rows: [row('가', '법령', '헌법 제1조', '')] };
    assert.deepEqual(M.usesOf(one(snap, ':a'), map).map((u) => u.n), [1, 3]);
    assert.deepEqual(M.usesOf(one(snap, ':b'), map), []);
    assert.deepEqual(M.usesOf(one(snap, '법령'), map).map((u) => u.n), [2]);
  });

  test(dir + ' 내 말을 고치면 두 글이 한 글로 모이고 옛 글은 같은 저장에서 비워진다', () => {
    const snap = { docs: docs(note('b', '둘', '글')), rows: [twin('선거', 'b', '“둘”\n\n다른 글', { stage: 1 })] };
    const c = one(snap, ':b'), r = after(M, snap, M.setWords(c, M.wordsOf(c) + '!'));
    assert.equal(r.snap.docs[0].notes[0].body, '글\n\n다른 글!');
    assert.deepEqual([r.snap.rows[0].memo, r.snap.rows[0].stage], ['“둘”', 1]);
    assert.equal(read(r.snap).length, 1);
    // no room for both in one: they stay apart, and neither is touched by an edit of the other
    const long = { docs: docs(note('b', '둘', '가'.repeat(3000))), rows: [twin('선거', 'b', '“둘”\n\n' + '나'.repeat(3000))] };
    assert.equal(M.besideOf(one(long, ':b')).length, 3000);
    assert.equal(after(M, long, M.setWords(one(long, ':b'), '줄인 글')).snap.rows[0].memo.length, 3005);
    // … and go on so in the open box, though the shortened one would now leave room
    const box = M.boxed(one(long, ':b')), cut = after(M, long, M.setWords(box, '줄인 글')), on = after(M, cut.snap, M.setWords(M.follow(box, cut.done), '줄인 글!'));
    assert.deepEqual([on.snap.docs[0].notes[0].body, on.snap.rows[0].memo.length], ['줄인 글!', 3005]);
  });

  test(dir + ' 쟁점 옮기기, 더하기, 빼기: 글은 그대로이고 되돌리면 전과 같다', () => {
    const snap = { docs: docs(note('a', '대목', '말', ['가', '나'])), rows: [twin('가', 'a', '“대목”\n\n말', { stage: 2 }), row('가', '법령', '제1조', '글', { stage: 1 }), row('나', '법령', '제1조', '글'), row('다', '판결', '1', '글')] };
    for (const [part, from, to, now] of [[':a', '가', '라', ['라', '나']], [':a', '가', '나', ['나']], [':a', '', '라', ['가', '나', '라']], [':a', '가', M.NONE, ['나']], ['법령', '가', '라', ['나', '라']], ['법령', '가', '나', ['나']], ['법령', '', '라', ['가', '나', '라']], ['판결', '다', M.NONE, []]]) {
      const r = after(M, snap, M.move(one(snap, part), from, to)), c = one(r.snap, part);
      assert.deepEqual([...c.issues].sort(), [...now].sort(), part + from + '→' + to);
      assert.deepEqual([c.quote, c.body, read(r.snap).length], [one(snap, part).quote, one(snap, part).body, 3]);
      assert.equal(plain(after(M, r.snap, M.invert(r.done)).snap), plain(snap), 'undone ' + part + from + '→' + to);
    }
  });

  test(dir + ' 이름을 고치면 그 쟁점의 모든 메모가 따라가고, 있는 이름이면 합쳐지며, 되돌리면 갈라진다', () => {
    const snap = { docs: docs(note('a', '하나', '', ['가', '나']), note('b', '둘', '', ['가'])), rows: [row('가', '법령', '제1조', '글'), row('나', '법령', '제1조', '다른 글')] };
    for (const to of ['새 이름', '나', M.NONE]) {
      const r = after(M, snap, M.rename(read(snap), '가', to));
      assert.ok(!M.issuesOf(read(r.snap)).includes('가'));
      assert.equal(read(r.snap).length, 4);
      assert.deepEqual(read(r.snap).map((c) => c.quote + c.body).sort(), ['글', '다른 글', '둘', '하나']);
      assert.equal(plain(after(M, r.snap, M.invert(r.done)).snap), plain(snap));
    }
  });

  test(dir + ' 되돌리기는 그 일만: 그 사이에 쓴 글과 다른 쟁점은 남는다', () => {
    const snap = { docs: docs(note('a', '대목', '말', ['가'])), rows: [row('가', '법령', '제1조', '글')] };
    for (const part of [':a', '법령']) {
      const moved = after(M, snap, M.move(one(snap, part), '가', '나'));
      const wrote = after(M, moved.snap, M.setWords(one(moved.snap, part), '더 쓴 말'));
      const more = after(M, wrote.snap, M.move(one(wrote.snap, part), '', '다'));
      const c = one(after(M, more.snap, M.invert(moved.done)).snap, part);
      assert.deepEqual([c.body, [...c.issues].sort()], ['더 쓴 말', ['가', '다']]);
    }
    const gone = after(M, snap, read(snap).flatMap(M.remove));
    assert.equal(read(gone.snap).length, 0);
    assert.equal(plain(after(M, gone.snap, M.invert(gone.done)).snap), plain(snap));
    const cut = after(M, snap, M.setPassage(one(snap, ':a'), '고친 대목'));
    assert.equal(one(cut.snap, ':a').quote, '고친 대목');
    assert.equal(plain(after(M, cut.snap, M.invert(cut.done)).snap), plain(snap));
  });

  test(dir + ' 다른 기기에서 그사이 고친 글은 덮지 않는다', () => {
    const snap = { docs: docs(note('a', '대목', '처음')), rows: [row('가', '법령', '제1조', '처음')] };
    const moved = { docs: docs(note('a', '대목', '다른 기기의 글', ['나'], { rev: 'z' })), rows: [row('가', '법령', '제1조', '다른 기기의 글', { rev: 'z' })] };
    for (const part of [':a', '법령']) {
      const c = one(snap, part), r = after(M, moved, M.setWords(c, '여기서 쓴 글')), cards = read(r.snap);
      assert.deepEqual(cards.filter((x) => x.kind === c.kind).map((x) => [x.body, x.conflict]).sort(), [['다른 기기의 글', false], ['여기서 쓴 글', true]]);
      // the next words go on in the copy
      const copy = cards.find((x) => x.conflict), on = after(M, r.snap, M.setWords(copy, '여기서 쓴 글 더'));
      assert.equal(read(on.snap).length, cards.length);
      // a card whose words changed meanwhile is not deleted unseen
      assert.deepEqual([after(M, moved, M.remove(c)).missed, after(M, moved, M.remove(c)).done.length], [1, 0]);
      // … nor what was kept from it, though that did not change
      if (c.note) { const two = { docs: moved.docs, rows: [twin('나', 'a', '“대목”\n\n따로 적은 말')] }, r2 = after(M, two, M.remove(one({ docs: snap.docs, rows: two.rows }, ':a'))); assert.deepEqual([r2.missed, plain(r2.snap)], [1, plain(two)]); }
      // one deleted elsewhere: the words come back, a mere move does not bring it back
      const none = { docs: [], rows: [] };
      assert.deepEqual(read(after(M, none, M.setWords(c, '여기서 쓴 글')).snap).map((x) => x.body), ['여기서 쓴 글']);
      assert.equal(after(M, none, M.move(c, '', '다')).done.filter((x) => x.before).length, 0);
    }
    assert.deepEqual(after(M, moved, M.move(one(snap, ':a'), '', '다')).snap.docs[0].notes[0].topics, ['나', '다']);
  });

  test(dir + ' 가져오기는 없는 것만 더하고 다시 가져와도 늘지 않는다', () => {
    const mine = { docs: docs(note('a', '대목', '내 글')), rows: [row('가', '법령', '제1조', '내 글')] };
    const file = { docs: [{ fileId: 'p1', notes: [note('a', '대목', '백업의 글', [], { rev: 'o' }), note('c', '셋', '')] }], rows: [row('가', '법령', '제1조', '백업의 글'), row('가', '법령', '제1조', '내 글'), row('나', '법령', '제2조', '')] };
    let n = 0;
    const once = after(M, mine, M.incoming(mine, file, () => 'id' + ++n));
    assert.deepEqual(read(once.snap).map((c) => c.body || c.quote || c.title).sort(), ['내 글', '내 글', '백업의 글', '백업의 글', '셋', '제2조'].sort());
    assert.equal(M.incoming(once.snap, file, () => 'id' + ++n).length, 0);
    assert.equal(plain(after(M, once.snap, M.invert(once.done)).snap), plain(mine));
  });

  test(dir + ' 어떤 순서로 고치고 되돌려도 글이 하나도 없어지지 않는다', () => {
    let seed = 7; const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
    const names = ['가', '나', '다 라', '다라', M.NONE];
    for (let round = 0; round < 150; round++) {
      let snap = { docs: docs(...['a', 'b', 'c'].map((id) => note(id, '대목' + id, '말' + id, names.slice(0, pick(4))))), rows: [twin(names[pick(4)], 'a', '“대목a”\n\n' + (pick(2) ? '말a' : '다른 말')), row('가', '법령', '제1조', '글1'), row('나', '법령', '제1조', pick(2) ? '글1' : '글2'), row(names[pick(5)], '판결', '1', '글3')] };
      const words = (s) => [...new Set(read(s).flatMap((c) => [c.quote, c.body, ...c.apart.split('\n\n')]))].filter(Boolean).sort().join('|'), all = words(snap);
      const acts = [];
      for (let i = 0; i < 6; i++) {
        const cards = read(snap), c = cards[pick(cards.length)], from = c.issues[pick(c.issues.length + 1)] || (c.issues.length ? '' : M.NONE), was = plain(snap);
        const r = after(M, snap, pick(3) ? M.move(c, from, names[pick(from ? 5 : 4)]) : M.rename(cards, names[pick(4)], names[pick(5)]));
        acts.push([was, r.done]); snap = r.snap;
        assert.equal(words(snap), all);
      }
      for (const [was, done] of acts.reverse()) { snap = after(M, snap, M.invert(done)).snap; assert.equal(plain(snap), was); }
    }
  });

  // the store part over two stores kept in memory; `race`: another window saves first, once
  const desk = async (docs_, rows, env = {}) => {
    const S0 = await import(new URL(dir + 'store.js', import.meta.url)), db = { docs: docs_, rows }, said = [], late = new Map(), me = { db, said, late, race: null, ui: {} };
    const saveMemos = async (room, notes, list) => {
      if (me.race) { me.race(db); me.race = null; return false; }
      if (me.full === true || me.full && JSON.stringify([notes, list]).includes(me.full)) throw new Error('full');   // (true, or only for these words)
      const all = new Map(db.docs.map((d) => [d.fileId, d.notes]));
      for (const [f, was, x] of notes) all.set(f, [...(all.get(f) || []).filter((n) => n.id !== (was || x).id), ...(x ? [x] : [])]);
      const id = (r) => JSON.stringify([r.issue, r.kind, r.identity]), to = new Map(db.rows.map((r) => [id(r), r]));
      for (const [was, x] of list) { to.delete(id(was)); if (x) to.set(id(x), x); }
      db.docs = [...all].filter(([, n]) => n.length).map(([fileId, n]) => ({ fileId, notes: n })); db.rows = [...to.values()];
      return true;
    };
    const flat = { ...S0, readingMemoRecords: async () => structuredClone(db.docs), evidenceRows: async () => structuredClone(db.rows), saveMemos };
    return Object.assign(me, await loadShelf(new URL(dir, import.meta.url), ['app-memo-store.js', 'memos.js'], { ...flat, store: flat, S: { state: { files: {} } }, ROOM: '1502', uiGet: (k, d) => me.ui[k] ?? d, uiSet: (k, v) => { me.ui[k] = v; }, hasDrafts: () => false, fileById: () => null, liveFiles: () => [], notifyNotebook() {}, queueEvidence() {},
      allMarks: async () => new Map(), printedOf: () => null, printedOffsets: async () => new Map(), citeFile: String, authorText: String, shownName: String, titleText: String, pinned: String, toast: (text, ms, undo) => said.push([text, undo?.fn]), hideToast() {}, setTimeout: (f, ms) => setTimeout(f, ms).unref(), addEventListener() {},
      localStorage: { getItem: (k) => late.get(k) ?? null, setItem: (k, v) => late.set(k, v), removeItem: (k) => late.delete(k) }, './drafts.js': { readAll: async () => [] }, './draftmodel.js': { notes: () => [] }, ...env }));
  };
  const texts = async (d) => (await d.readMemos(() => {})).cards.map((c) => [c.quote, c.body, ...c.issues].join('|')).sort();

  test(dir + ' 한 일은 저장된 뒤 다시 읽히고, 되돌리기는 그 일만 되돌린다. 그사이 다른 창이 저장했으면 그 위에 한다', async () => {
    const d = await desk(docs(note('a', '대목', '말', ['가'])), [twin('가', 'a', '“대목”\n\n말'), row('나', '법령', '제1조', '글')]), first = await texts(d);
    let read; const again = async () => { read = await texts(d); };   // (the redraw reads after the save: never waiting for itself)
    const [a] = (await d.readMemos(() => {})).cards.filter((c) => c.note);
    d.race = (db) => { db.rows = db.rows.map((r) => (r.kind === '법령' ? { ...r, memo: '다른 창의 글', rev: 'x' } : r)); };
    await d.act(() => M.remove(a), '메모를 삭제했습니다', again);
    assert.deepEqual(read, ['|다른 창의 글|나']); assert.equal(d.said.at(-1)[0], '메모를 삭제했습니다');
    await d.said.at(-1)[1](); assert.deepEqual(read, [first.find((x) => x.startsWith('대목')), '|다른 창의 글|나'].sort());
    d.full = true; await d.act(() => M.remove(a), '메모를 삭제했습니다', again);
    assert.match(d.said.at(-1)[0], /저장하지 못했습니다/); assert.equal((await texts(d)).length, 2);
  });
  test(dir + ' 결정에 내 말을 적거나 대목을 고쳐도 카드는 담은 자리에 그대로 있다', async () => {
    const at = (r, t) => ({ ...r, at: t }), d = await desk(docs(note('a', '논문 하나', '', ['가'], { created: 100 })), [at(row('가', '헌재결정', '2099헌마1', '“먼저 담은 결정”'), 50), at(row('가', '판결', '2099다1', '“나중 담은 판결”'), 200)]);
    const inside = async () => M.byIssue((await d.readMemos(() => {})).cards, d.ui.memoOrder)[0].cards.map((c) => c.quote), first = await inside();
    assert.deepEqual(first, ['먼저 담은 결정', '논문 하나', '나중 담은 판결']);
    for (const text of ['서론에', '서론에 쓸 것']) { d.openWords(await cardIn(d, '헌마1')); d.writeWords(text); await d.keepWords(); d.closeWords(); assert.equal((await cardIn(d, '헌마1')).body, text); assert.deepEqual(await inside(), first); }
    await d.act(() => M.setPassage(d.memosSeen().cards.find((c) => c.kind === '헌재결정'), '먼저 담은 결정'.replace('담은', '적은')), '대목을 고쳤습니다', async () => {});
    assert.deepEqual(await inside(), ['먼저 적은 결정', ...first.slice(1)]);
    // (where all is more than the server keeps, an order put by hand stays before these)
    const ids = Array.from({ length: 2900 }, (_, i) => (i + 1e9).toString(36)); let all = M.orderSet(d.ui.memoOrder, '나', ids); for (let i = 0; i < 300; i++) all = M.bornKept(all, [{ before: { identity: '2099헌바' + i, at: 5 }, after: { at: 6 } }]) || all;
    assert.equal(M.ordered(all, '나').length, 2900); assert.ok(JSON.stringify(all).length < 32000);
  });
  const cardIn = async (d, part) => (await d.readMemos(() => {})).cards.find((c) => c.id.includes(part)), LATE = 'memo-late:1502';
  const write = async (d, text) => { d.writeWords(text); await d.keepWords(); }, elsewhere = (d, change) => { d.db.docs.forEach((x) => x.notes.forEach(change)); d.db.rows.forEach(change); };
  test(dir + ' 쓰는 말은 스스로 저장되고, 창이 닫힐 때 못 다 저장한 말은 다음에 열 때 들어온다. 빈 새 메모는 남지 않는다', async () => {
    const d = await desk(docs(note('a', '대목', '말')), []), c = await cardIn(d, ':a'); await d.lateWords();
    d.openWords(c); await write(d, '고친 말'); assert.deepEqual(await texts(d), ['대목|고친 말']);
    // the store is full: said, still on the screen with its card closed, and kept beside the store for the next time
    const made = () => Object.assign(M.readCards({ docs: [], rows: [M.newMemo('쟁점', '', 'n' + Math.random())[0].after] })[0], { fresh: true });
    d.full = true; await write(d, '더 쓴 말'); assert.match(d.said.at(-1)[0], /저장하지 못했습니다/); d.closeWords();
    d.openWords(made()); await write(d, '새 생각'); d.closeWords(); assert.deepEqual(d.wordsNow().map((x) => x.text), ['더 쓴 말', '새 생각']);
    const next = await desk(d.db.docs, d.db.rows); next.late.set(LATE, d.late.get(LATE)); next.forgetWords(); assert.equal(next.late.get(LATE), d.late.get(LATE), 'another act before they are taken in: still kept'); await next.lateWords(); await next.lateWords(); assert.deepEqual([await texts(next), next.late.size, next.wordsNow().length], [['|새 생각|쟁점', '대목|더 쓴 말'], 0, 0]);
    next.openWords(made()); next.writeWords(' '); next.closeWords(); await next.keepWords(); assert.equal((await texts(next)).length, 2, 'an empty one');
    d.full = false; d.openWords(await cardIn(d, ':a')); assert.equal(d.wordsNow().length, 2); await write(d, '마저 쓴 말'); assert.deepEqual([await texts(d), d.wordsNow().length], [['|새 생각|쟁점', '대목|마저 쓴 말'], 0], 'room again: all that waited is saved');
  });
  test(dir + ' 칸을 열어 둔 사이에 다른 기기가 고친 글은 덮지 않고, 삭제하거나 갈라 놓았어도 여기서 쓴 글은 저장된다', async () => {
    const d = await desk(docs(note('a', '대목', '첫 말.')), [row('나', '판결', '1', '결정.'), row('다', '판결', '1', '결정.')]);
    d.openWords(await cardIn(d, ':a')); elsewhere(d, (x) => { if (x.body) Object.assign(x, { body: '첫 말. PC의 긴 생각.', rev: 'z' }); });
    await write(d, '첫 말. 폰.'); await write(d, '첫 말. 폰. 더.');
    assert.deepEqual((await texts(d)).filter((x) => x.startsWith('대목')), ['대목|첫 말. PC의 긴 생각.', '대목|첫 말. 폰. 더.']); d.closeWords();
    d.openWords(await cardIn(d, '판결')); elsewhere(d, (x) => { if (x.issue === '다') Object.assign(x, { memo: '결정. 옛 앱.', rev: 'z' }); });
    await write(d, '결정. 여기.'); await write(d, '결정. 여기. 더.');
    assert.deepEqual((await texts(d)).filter((x) => x.includes('결정')), ['|결정. 여기. 더.|나', '|결정. 여기. 더.|다', '|결정. 옛 앱.|다']); d.closeWords();
    d.openWords(await cardIn(d, ':a')); d.db.docs = []; await write(d, '삭제된 뒤 쓴 말'); await write(d, '삭제된 뒤 쓴 말, 이어서'); assert.ok((await texts(d)).includes('대목|삭제된 뒤 쓴 말, 이어서'));
  });
  test(dir + ' 결정에 붙여 넣은 문장은 한 번만 적히고, 쟁점을 옮기거나 되돌린 뒤 이어 쓴 말은 같은 카드에 적힌다', async () => {
    const d = await desk([], [row('가', '판결', '1', '')]);
    d.openWords(await cardIn(d, '판결')); await write(d, '“결정문의 한 문장.”'); await write(d, '“결정문의 한 문장.” 내 생각.'); assert.deepEqual(await texts(d), ['|“결정문의 한 문장.” 내 생각.|가']);
    await write(d, '“결정문의 한 문장.”\n\n내 생각.'); await write(d, '“결정문의 한 문장.”\n\n내 생각. 더.'); assert.deepEqual(await texts(d), ['결정문의 한 문장.|내 생각. 더.|가']); d.closeWords();
    d.openWords(await cardIn(d, '판결')); const c = await cardIn(d, '판결');
    await d.act(() => M.move(c, '가', '나'), '옮겼습니다', async () => {}); await write(d, '옮긴 뒤'); assert.deepEqual(await texts(d), ['결정문의 한 문장.|옮긴 뒤|나']);
    await d.act(() => M.move(d.openCard(), '', '다'), '넣었습니다', async () => {}); await write(d, '하나 더'); assert.deepEqual(await texts(d), ['결정문의 한 문장.|하나 더|나|다']);
    await d.said.at(-1)[1](); await write(d, '되돌린 뒤'); assert.deepEqual(await texts(d), ['결정문의 한 문장.|되돌린 뒤|나']);
  });
  test(dir + ' 대목 고치기: 고치지 않은 칸은 아무것도 바꾸지 않고, 고친 것은 그 뒤에 쓴 말과 함께 남으며, 앱이 닫혀도 남는다', async () => {
    const d = await desk(docs(note('a', '대목 둘.', '말')), [row('가', '판결', '1', '“그는 “아니다.”\n\n말')]);
    d.openWords(await cardIn(d, ':a')); elsewhere(d, (x) => { if (x.quote) Object.assign(x, { quote: '대목 둘. 이어지는 문장.', rev: 'z' }); });
    assert.equal(await d.keepPassage(), false); d.writePassage('대목 둘.'); assert.equal(await d.keepPassage(), false); assert.deepEqual((await texts(d)).filter((x) => x.startsWith('대목')), ['대목 둘. 이어지는 문장.|말']); d.closeWords();
    d.openWords(await cardIn(d, ':a')); d.writePassage('고친 대목'); assert.equal(await d.keepPassage(), true); await write(d, '이어 쓴 말'); assert.ok((await texts(d)).includes('고친 대목|이어 쓴 말'));
    await d.said.at(-1)[1](); await write(d, '또 쓴 말'); assert.ok((await texts(d)).includes('대목 둘. 이어지는 문장.|또 쓴 말'));
    // the page goes with the passage half written
    await d.lateWords(); d.full = true; d.writePassage('닫으며 고친 대목'); assert.equal(await d.keepPassage(), false); const next = await desk(d.db.docs, d.db.rows); next.late.set(LATE, d.late.get(LATE)); await next.lateWords();
    assert.ok((await texts(next)).includes('닫으며 고친 대목|또 쓴 말')); assert.equal(next.late.size, 0);
    // a source's passage and words stand in one text: the one mended, and mended back, the other goes on whole
    d.full = false; d.closeWords(); await d.keepWords(); d.db.rows = [row('가', '판결', '1', '“앞.”\n\n말')]; d.openWords(await cardIn(d, '판결')); d.writePassage('그는 “아니다'); await d.keepPassage(); await write(d, '더 쓴 말'); assert.equal(d.db.rows[0].memo, '“그는 “아니다”\n\n더 쓴 말');
  });
  test(dir + ' 글을 모두 지우고 닫으면 전의 글이 그대로 있다. 삭제한 메모는 쓰던 글이 있어도 돌아오지 않는다', async () => {
    const d = await desk([], [M.newMemo('나', '조사할 것', 'x').map((x) => ({ ...x.after, at: 7, rev: 'q' }))[0]]);
    d.openWords(await cardIn(d, '메모')); await write(d, '조'); d.writeWords(''); d.closeWords(); await d.keepWords(); assert.deepEqual([await texts(d), d.said.length], [['|조사할 것|나'], 0]);
    d.openWords(await cardIn(d, '메모')); await write(d, '조'); d.writeWords(''); const c = await cardIn(d, '메모'); await d.act(() => M.remove(c), '메모를 삭제했습니다', async () => d.forgetWords()); d.closeWords(); await d.keepWords(); assert.deepEqual(await texts(d), []);
  });
  test(dir + ' 다른 연구실에서 만든 백업(전에 쓰던 연구실)도 받는다: 그렇다고 알려 주고, 메모는 이 연구실의 것이 된다', async () => {
    const was = await desk(docs(note('a', '대목', '말', ['가'], { fileTitle: '가상의 논문' })), [row('나', '법령', '제1조', '글')], { ROOM: 'abcdefgh' }), first = await texts(was);
    for (const f of [(await was.backupParts())[0], await was.sealedBackup('fixture-only')]) {
      const d = await desk([], []), { changes, other } = await d.openBackup(f, async () => 'fixture-only'); assert.equal(other, true);
      await d.act(() => changes, '', async () => {}); assert.deepEqual(await texts(d), first);
      const [mine] = await d.backupParts(); assert.equal(JSON.parse(await mine.text()).room, '1502');
    }
  });
  test(dir + ' 백업은 두 저장소를 한 파일에 담고, 비운 연구실에서 그대로 돌아온다. 두 번 가져와도 늘지 않는다', async () => {
    const was = docs(note('a', '대목', '말', ['가'], { fileTitle: '가상의 논문' })), rows = [row('나', '법령', '제1조', '글'), M.newMemo('나', '생각', 'x').map((x) => ({ ...x.after, at: 7, rev: 'q' }))[0]];
    const d = await desk(was, rows), first = await texts(d), [file] = await d.backupParts(), blank = await desk([], []);
    for (const f of [file, await d.sealedBackup('fixture-only')]) {
      blank.db.docs = []; blank.db.rows = [];
      const secret = async () => 'fixture-only', { changes, other } = await blank.openBackup(f, secret); assert.deepEqual([changes.length, other], [3, false]);
      await blank.act(() => changes, '', async () => {}); assert.deepEqual(await texts(blank), first); assert.equal((await blank.openBackup(f, secret)).changes.length, 0);
    }
  });

  // 메모 pressed in a paper: the desk the reader keeps its passages on
  const PLACE = { p: 2, end: 2, y: 0.3, rect: [0.1, 0.3, 0.6, 0.02], quote: '입법자는 형성의 자유를 가진다.' }, paper = { fileById: (id) => (id === 'f' ? { name: '홍길동, "가상의 논문", 『가상법학』 제1호' } : null), citeFile: (f) => f.name };
  const kept = (d) => d.db.docs.flatMap((x) => x.notes.map((n) => [x.fileId, n]));
  test(dir + ' 논문의 메모: 누르면 대목이 바로 저장되고 할 일이 없다. 같은 대목을 다시 누르면 그 메모가 열리고, 되돌리기는 묻지 않고 그 메모만 없앤다', async () => {
    const asked = [], d = await desk(docs(note('a', '다른 대목', '말', ['가'])), [], { ...paper, confirmBox: async (...x) => { asked.push(x); return true; } }), P = d.passageDesk('f');
    const { id, ...first } = await P.keep(PLACE); assert.deepEqual(first, { fresh: true, words: '', most: 4000, issues: [], recent: ['가'] });
    const [, n] = kept(d).find(([, x]) => x.quote === PLACE.quote); assert.deepEqual([n.id, n.p, n.end, n.y, n.rect, n.body, n.topics, n.fileTitle], [id, 2, 2, 0.3, PLACE.rect, '', [], '홍길동, "가상의 논문", 『가상법학』 제1호']);
    const again = await P.keep(PLACE); assert.equal(again.fresh, false); assert.equal(kept(d).length, 2);
    assert.equal((await P.keep({ ...PLACE, y: 0.6, rect: [0.1, 0.6, 0.6, 0.02] })).fresh, true); assert.equal(kept(d).length, 3, 'the same words elsewhere on the page are another passage');
    let gone = 0; await P.drop(true, () => gone++); assert.deepEqual([kept(d).length, asked.length, gone], [2, 0, 1]); assert.ok(kept(d).some(([, x]) => x.id === n.id));
    P.close(); await d.keepWords(); assert.equal(kept(d).length, 2);
  });
  test(dir + ' 논문의 메모: 전에 쟁점에 담아 둔 같은 대목도 다시 담지 않고, 그 말을 이어 쓴다', async () => {
    const d = await desk([], [twin('가', 'a', '“' + PLACE.quote + '”\n\n전에 쓴 말')], paper), P = d.passageDesk('p1');
    const was = JSON.parse(d.db.rows[0].identity), at = { ...PLACE, p: was[1], end: was[2], y: was[3][1], rect: was[3] }, x = await P.keep(at);
    assert.deepEqual([x.fresh, x.words, x.issues], [false, '전에 쓴 말', ['가']]); assert.equal(kept(d).length, 0);
    P.write('전에 쓴 말. 더'); P.close(); await d.keepWords(); assert.deepEqual(await texts(d), [PLACE.quote + '|전에 쓴 말. 더|가']);
  });
  test(dir + ' 논문의 메모: 내 말은 치는 대로 저장되고, 닫자마자 닫혀도, 저장 공간이 찼어도, 앱이 닫혀도 남는다. 말이 생긴 뒤에는 삭제를 묻고 되돌릴 수 있다', async () => {
    let yes = false; const asked = [], ears = {}, d = await desk([], [], { ...paper, addEventListener: (k, f) => { ears[k] = f; }, confirmBox: async (...x) => { asked.push(x); return yes; } }), P = d.passageDesk('f'), body = () => kept(d).map(([, n]) => n.body);
    await d.lateWords(); await P.keep(PLACE); P.write('내'); P.write('내 말'); await new Promise((r) => globalThis.setTimeout(r, 650)); assert.deepEqual(body(), ['내 말'], 'by itself');
    P.write('내 말 더'); P.close(); await d.keepWords(); assert.deepEqual(body(), ['내 말 더'], 'the paper closed at once');
    assert.equal((await P.keep(PLACE)).words, '내 말 더');
    d.full = true; P.write('찬 뒤에 쓴 말'); ears.pagehide(); await d.keepWords(); assert.match(d.said.at(-1)[0], /저장하지 못했습니다/);
    const next = await desk(d.db.docs, d.db.rows, paper); next.late.set(LATE, d.late.get(LATE)); await next.lateWords(); assert.deepEqual(kept(next).map(([, n]) => n.body), ['찬 뒤에 쓴 말']);
    d.full = false; await d.keepWords(); await P.drop(true, () => assert.fail()); assert.equal(asked[0][0], '메모 삭제'); assert.equal(kept(d).length, 1);
    let shut = 0; yes = true; await P.drop(true, () => { shut = d.said.length; }); assert.equal(kept(d).length, 0); assert.equal(shut, d.said.length - 1, 'the slip is gone before it is said, so that it is said where the slip stood'); await d.said.at(-1)[1](); assert.deepEqual(body(), ['찬 뒤에 쓴 말']);
  });
  test(dir + ' 삭제한 메모는 그 뒤 잠시, 화면을 다시 읽어도 되돌릴 수 있다. 누르지 않으면 돌아오지 않고, 다른 기기가 삭제한 것은 그대로다', async () => {
    const page = (tab, at) => ({ ...paper, confirmBox: async () => true, performance: { timeOrigin: at }, sessionStorage: { getItem: (k) => tab.get(k) ?? null, setItem: (k, v) => tab.set(k, v), removeItem: (k) => tab.delete(k) } });
    const S0 = await import(new URL(dir + 'store.js', import.meta.url)), tab = new Map(), now = Date.now(), was = docs(note('a', '대목', '말', ['가']), note('b', '둘', '글')), rows = [twin('나', 'a', '“대목”\n\n말')];
    const gone = async () => { const d = await desk(structuredClone(was), rows, page(tab, now)); await d.passageDesk('p1').drop(false, () => {}, 'a'); assert.deepEqual([await texts(d), d.said.at(-1)[0]], [['둘|글'], '메모를 삭제했습니다']); return d; };
    let d = await gone(); assert.equal(S0.wipeLocal([() => ({ length: tab.size, key: (i) => [...tab.keys()][i], removeItem: (k) => tab.delete(k) })], /^(?:memo-draft|memo-late):/), 1, 'a sign-out takes it away');
    d = await gone();
    let next = await desk(d.db.docs, d.db.rows, page(tab, Date.now())); await next.lateWords(); assert.deepEqual([await texts(next), next.said.length], [['둘|글'], 1], 'offered, no more');
    await next.said[0][1](); assert.deepEqual([await texts(next), tab.size], [['대목|말|가|나', '둘|글'], 0]);
    // meanwhile another device had deleted both: the one asked for goes there again, the other goes here too
    assert.deepEqual(S0.reconcileNotebook(next.db.docs, [], S0.notebookRevisions(was), () => 'x').documents.flatMap((x) => x.notes.map((n) => n.id)), ['a']);
    d = await gone(); next = await desk(d.db.docs, d.db.rows, page(tab, Date.now() + 8000)); await next.lateWords(); assert.deepEqual([await texts(next), next.said.length, tab.size], [['둘|글'], 0, 0], 'read again later');
    d = await gone(); next = await desk(d.db.docs, d.db.rows, page(new Map(), Date.now())); await next.lateWords(); assert.equal(next.said.length, 0, 'another window');
    tab.clear(); await d.act(() => M.move(read(d.db)[0], '', '다'), '넣었습니다', async () => {}); assert.equal(tab.size, 0, 'an act that deletes nothing');
    // the way back could not be stored: that is said, and it is offered again, here and after a reload
    d = await gone(); d.full = true; await d.said.at(-1)[1](); assert.deepEqual([d.said.slice(-2).map(([s]) => s.slice(0, 12)), tab.size, await texts(d)], [['메모를 삭제했습니다', '메모를 저장하지 못했습'], 1, ['둘|글']]);
    d.full = false; await d.said.at(-2)[1](); assert.deepEqual([await texts(d), tab.size], [['대목|말|가|나', '둘|글'], 0]);
    // 삭제 on a card that is not there any more: said, and the list is read again
    d = await gone(); let left = 0; await d.passageDesk('p1').drop(false, () => left++, 'a'); assert.deepEqual([d.said.at(-1)[0], left], ['이미 삭제된 메모입니다', 1]);
  });
  test(dir + ' 논문의 메모: 다른 논문에 이름이 같은 메모가 있어도 이 논문의 메모만 삭제하고 되돌린다', async () => {
    const d = await desk([{ fileId: 'f', notes: [note('a', '비례 원칙', '이 논문')] }, { fileId: 'p1', notes: [note('a', '비례 원칙', '다른 논문', [], { updated: 20 })] }], [], { ...paper, confirmBox: async () => true });
    await d.passageDesk('f').drop(false, () => {}, 'a'); assert.deepEqual(kept(d).map(([f, n]) => [f, n.body]), [['p1', '다른 논문']]);
    await d.said.at(-1)[1](); assert.equal(kept(d).length, 2);
    d.db.docs = d.db.docs.filter((x) => x.fileId === 'p1'); await d.passageDesk('f').drop(false, () => {}, 'a'); assert.deepEqual([d.said.at(-1)[0], kept(d).length], ['이미 삭제된 메모입니다', 1]);
  });
  test(dir + ' 논문의 메모: 저장하지 못하면 담았다고 하지 않는다. 쟁점은 한 번 눌러 달고 다시 눌러 떼며, 쓰는 말은 그대로다', async () => {
    const d = await desk(docs(note('a', '다른 대목', '말', ['가', '나'])), [], paper), P = d.passageDesk('f');
    d.full = true; assert.equal(await P.keep(PLACE), null); assert.match(d.said.at(-1)[0], /저장하지 못했습니다/); assert.equal(kept(d).length, 1);
    d.full = false; await P.keep(PLACE); P.write('쓰는 말'); assert.deepEqual((await P.issue('나')).issues, ['나']); assert.deepEqual((await P.issue('가')).issues.sort(), ['가', '나']); assert.deepEqual((await P.issue('나')).issues, ['가']);
    P.close(); await d.keepWords(); assert.ok((await texts(d)).includes(PLACE.quote + '|쓰는 말|가'));
  });

  test(dir + ' 논문의 메모: 메모 화면이 뒤에 열려 있어도 논문에서 쓴 말은 그 메모에만 적히고, 삭제도 그 메모만 없앤다', async () => {
    const asked = [], d = await desk(docs(note('a', '다른 대목', '전에 써 둔 말', ['가'])), [], { ...paper, confirmBox: async (...x) => { asked.push(x); return true; } }), P = d.passageDesk('f'), behind = async () => d.openWords(await cardIn(d, ':a'));
    await behind(); await P.keep(PLACE); await behind(); P.write('새 생각'); await d.keepWords(); await behind(); P.write('새 생각. 이어서'); d.closeWords(); await d.keepWords();   // (drawn again after each save, as that screen is)
    assert.deepEqual(await texts(d), [PLACE.quote + '|새 생각. 이어서', '다른 대목|전에 써 둔 말|가'].sort());
    await behind(); await P.issue('나'); await behind(); await P.drop(true, () => {}); assert.ok(asked[0][1].includes(PLACE.quote.slice(0, 8))); assert.deepEqual(await texts(d), ['다른 대목|전에 써 둔 말|가']);
  });
  test(dir + ' 논문의 메모: 되돌리기나 삭제가 저장되지 않으면 메모와 쓰던 칸이 그대로이고, 이어 쓴 말도 저장된다', async () => {
    const d = await desk([], [], { ...paper, confirmBox: async () => true }), P = d.passageDesk('f'), no = () => assert.fail('it is still there');
    await P.keep(PLACE); d.full = true; await P.drop(true, no); assert.match(d.said.at(-1)[0], /저장하지 못했습니다/); d.full = false; P.write('그대로'); await d.keepWords(); assert.deepEqual(await texts(d), [PLACE.quote + '|그대로']);
    d.full = true; await P.drop(true, no); d.full = false; P.write('그대로 더'); await d.keepWords(); assert.deepEqual(await texts(d), [PLACE.quote + '|그대로 더']);
    // the last words did not fit, but the deletion does: 되돌리기 brings back the memo with them, here and from 메모
    const w = await desk([], [twin('가', 'a', '“' + PLACE.quote + '”\n\n전에 쓴 말')], { ...paper, confirmBox: async () => true }), R = w.passageDesk('p1'); await R.keep(PLACE);
    w.full = '넘친 말'; R.write('넘친 말'); await w.keepWords(); let gone = 0; await R.drop(true, () => gone++); assert.deepEqual([gone, await texts(w)], [1, []]);
    w.full = false; await w.said.at(-1)[1](); assert.deepEqual(await texts(w), [PLACE.quote + '|넘친 말|가']);
    w.openWords(await cardIn(w, 'p1')); w.full = '또 넘친'; await write(w, '또 넘친'); const c = await cardIn(w, 'p1'); await w.act(() => M.remove(c), '메모를 삭제했습니다', async () => w.forgetWords()); w.full = false; await w.said.at(-1)[1](); assert.deepEqual(await texts(w), [PLACE.quote + '|또 넘친|가']);
    // words written on it by another device in the same moment: it stays, and that is what is said
    const e = await desk([], [], paper), Q = e.passageDesk('f'); await Q.keep(PLACE); e.race = (db) => { db.docs = db.docs.map((x) => ({ ...x, notes: x.notes.map((n) => ({ ...n, body: '다른 기기의 말', rev: 'z' })) })); };
    await Q.drop(true, no); assert.deepEqual([e.said.at(-1)[0], await texts(e)], ['그사이 바뀐 메모가 있어 삭제하지 않았습니다', [PLACE.quote + '|다른 기기의 말']]);
  });
  test(dir + ' 논문의 메모: 열린 메모를 다른 기기가 고치거나 지우면 다시 읽어 알고, 쓰는 중이면 쓰던 말을 건드리지 않는다. 메모를 짚어 열면 그 메모이다', async () => {
    const d = await desk(docs(note('a', PLACE.quote, '옛 말')), [], paper), P = d.passageDesk('p1'), { id } = await P.keep({ ...PLACE, y: 0.7 });
    assert.equal((await P.again()).words, ''); elsewhere(d, (n) => { if (n.id === id) Object.assign(n, { body: '폰에서 쓴 말', topics: ['가'], rev: 'z' }); });
    const now = await P.again(); assert.deepEqual([now.words, now.issues], ['폰에서 쓴 말', ['가']]); P.write('폰에서 쓴 말. 더'); assert.equal(await P.again(), false); await d.keepWords();
    const own = kept(d).find(([, n]) => n.id !== id)[1]; assert.equal((await P.keep({ ...PLACE, id: own.id })).words, '옛 말'); assert.equal(await P.keep({ ...PLACE, id: 'gone' }), null); assert.equal(kept(d).length, 2);
    await P.keep({ ...PLACE, id }); d.db.docs = []; assert.equal(await P.again(), null); assert.equal(await P.again(), false);
    // one kept a while ago is taken back the same way, whatever slip stands
    await P.keep(PLACE); const [[, first]] = kept(d); await P.keep({ ...PLACE, y: 0.8 }); await P.drop(true, () => {}, first.id); assert.deepEqual(kept(d).map(([, n]) => n.y), [0.8]); assert.ok(await P.again());
  });

  // the screen, its elements played: what stands in the list and what the search asks for
  const paperOf = (c) => (c.kind === 'PDF' ? { title: '가상의 논문', short: '홍길동 · 가상의 논문', cite: '홍길동, "가상의 논문"', where: '3면', there: true } : {});
  const screen = async (cards) => {
    const parts = {}, ears = {}, made = () => ({ dataset: {}, style: {}, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, focus() {}, clientWidth: 384 }), $ = (q) => (parts[q] ||= made());
    const root = { ...made(), isConnected: true, contains: () => false, addEventListener: (k, f) => { ears[k] = f; } }, naming = await import(new URL('naming.js', new URL(dir, import.meta.url))), watch = class { observe() {} };
    const did = [], said = [], ask = { made: true, menu: [], menus: [], confirm: true, drafts: false }, now = { cards, uses: new Map(), marks: new Map(), files: new Map() };
    const c = Object.assign(made(), { replaceChildren() { root.parentElement = c; } });
    const asks = { lit: (b, m) => m, promptBox: async () => ask.name, confirmBox: async (...x) => { did.push(x); return ask.confirm; }, menu: async (at, list) => { ask.menus.push(list.map(([, t]) => t)); return ask.menu.shift(); } }, P = await desk([], [], asks);
    const V = await loadShelf(new URL(dir, import.meta.url), ['app-memo-view.js', 'memos.js'], { ...(await import(new URL(dir + 'store.js', import.meta.url))), ...naming, shared: {}, S: { index: {}, view: { kind: 'memos' } }, I: {}, $, el: () => root, esc: (s) => String(s ?? '').replace(/[<>&"]/g, ''), setAttr() {}, setText() {}, narrow: () => true, document: { querySelectorAll: () => [] }, stopAsking() {}, fileById: (id) => ({ id }), citeReady: () => import(new URL('refs.js', new URL(dir, import.meta.url))), paperCite: () => ask.whole || '', tidy: P.tidy, nameNow: P.nameNow, askDrop: P.askDrop, askIssue: P.askIssue, boxFor: (x) => { ask.box = x; }, headFor: (x) => { ask.head = x; }, IntersectionObserver: watch, ResizeObserver: watch,
      checkNotebook() {}, notebookLabel() {}, queueEvidence() {}, queueNotebook() {}, fetchAllMarks: async () => false, closeWords() {}, forgetWords() {}, openWords() {}, keepWords: async () => {}, lateWords: async () => {}, openCard: () => null, memosSeen: () => null, wordsNow: () => [], whenSaved() {}, spanOf: () => '',
      readMemos: async () => now, hasDrafts: () => ask.drafts, labnext: async (...x) => { did.push(x); return ask.made; }, ...asks, act: async (make, say) => did.push([say, make()]), toast: (t, ms, act) => { said.push(t); if (act) ask.undo = act.fn; }, uiGet: (k, d) => ask.ui?.[k] ?? d, uiSet: (k, v) => { ask.ui = { ...ask.ui, [k]: v }; }, uiWhen() {}, cardsIn(f) { ask.hand = f; }, CSS: { escape: String }, holdStill() {}, copyText: (t, note) => { ask.copied?.push(t); (ask.notes ||= []).push(note); }, about: paperOf, backCloses: (shut) => { ask.back = shut; return () => { ask.back = null; }; }, toList: () => { ask.away = html(); } });
    V.renderMemoView(c); await new Promise(setImmediate);
    const html = () => parts['.mm-list'].innerHTML, press = (part, mm, data = {}, sec) => { const card = cards.find((x) => x.id.includes(part)), art = parts['.mm-c.open'] = { dataset: { id: card.id, is: card.issues[0] || M.NONE }, classList: { contains: () => /mm-c open/.test(html()) }, getBoundingClientRect: () => ({ top: 0 }) };
      const b = { dataset: { mm, ...data }, closest: (q) => (q === '.mm-c' ? (sec ? null : art) : { dataset: { is: sec } }), getBoundingClientRect: () => ({}) }; ears.click({ target: { closest: () => b } }); return new Promise((ok) => setTimeout(ok, 5)); };
    const cardsShown = () => { root.querySelectorAll = () => [...html().matchAll(/<article[^>]*data-id="([^"]*)"/g)].map((m) => ({ ...made(), dataset: { id: m[1] }, scrollIntoView() {} })); $('textarea').focus = () => {}; };
    return { V, now, html, press, did, said, ask, cardsShown, c, pick: () => !parts['.pick'].hidden, wide: () => { $('.main').classList.contains = () => true; }, off: () => /data-mm="unused"/.test(ask.head.acts), bar: (dataset) => ask.head.press({ target: { closest: () => ({ dataset, getBoundingClientRect: () => ({}) }) } }) };
  };
  const shelfCards = (snap) => M.readCards(snap, paperOf);
  test(dir + ' 화면: 한 메모는 한 카드이고 대목 · 내 말 · 출처 한 줄, 출처 없는 메모는 줄이 없다. 쟁점마다 한 번씩 서고, 없으면 그 말만 있다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '내 생각', ['가', '나'])), rows: [M.newMemo('', '출처 없는 생각', 'x')[0].after] })), html = s.html();
    assert.equal((html.match(/<article/g) || []).length, 3); assert.ok(html.indexOf('고른 대목') < html.indexOf('내 생각') && html.indexOf('내 생각') < html.indexOf('홍길동 · 가상의 논문'));
    assert.match(html, /3면 ›/); assert.equal((html.match(/class="mm-src"/g) || []).length, 2); assert.deepEqual([...html.matchAll(/<h2[^>]*><span>(.*?)</g)].map((m) => m[1]), ['쟁점 없음', '가', '나']);
    s.bar({ by: 'recent' }); assert.equal((s.html().match(/<article/g) || []).length, 2);
    assert.match((await screen([])).html(), /메모가 없습니다/);
  });
  test(dir + ' 화면: 위로와 아래로는 보이는 옆 메모를 넘어 제 쟁점 안에서 자리를 바꾸고, 끝에서는 누를 것이 없다. 되돌리기가 되고, 한글 파일도 그 차례이며, 이름을 바꾼 쟁점에서도 그대로다', async () => {
    const at = (id, p) => note(id, '대목 ' + id, id === 'c' ? '' : '같은 말', ['가'], { p, end: p }), s = await screen(shelfCards({ docs: docs(at('a', 1), at('b', 2), at('c', 3), at('d', 4)), rows: [] }));
    const order = () => [...s.html().matchAll(/<article[^>]*data-id="n:p1:(.)"/g)].map((m) => m[1]).join(''), buttons = () => [...s.html().matchAll(/data-mm="(up|down)"( disabled)?/g)].map((m) => m[1] + (m[2] || '')), go = async (id, k) => { await s.press(':' + id, 'card'); await s.press(':' + id, k); const seen = buttons(); await s.press(':' + id, 'card'); return seen; };
    assert.equal(order(), 'abcd'); assert.deepEqual(await go('a', 'down'), ['up', 'down']); assert.equal(order(), 'bacd'); assert.deepEqual(s.said.at(-1), '순서를 바꿨습니다');
    assert.deepEqual(await go('b', 'down'), ['up', 'down']); assert.deepEqual(await go('a', 'down'), ['up', 'down']); assert.equal(order(), 'bacd');
    assert.deepEqual(await go('d', 'up'), ['up', 'down']); assert.equal(order(), 'badc'); s.ask.undo(); await new Promise((ok) => setTimeout(ok, 5)); assert.equal(order(), 'bacd');
    s.ask.box.typing('같은 말'); assert.equal(order(), 'bad'); await go('a', 'down'); assert.equal(order(), 'bda'); s.ask.box.clear(); assert.equal(order(), 'bcda');   // (past what the search shows, and no farther)
    s.ask.menu = ['hwpx']; s.bar({ mm: 'more' }); await new Promise((ok) => setTimeout(ok, 5)); assert.deepEqual(s.did.at(-1)[1][0].cards.map((c) => c.note.id).join(''), 'bcda');
    s.ask.name = '새 이름'; s.ask.menu = ['name']; await s.press(':a', 'sec', {}, '가'); for (const c of s.now.cards) c.issues = ['새 이름']; s.bar({ by: 'recent' }); assert.doesNotMatch(s.html(), /data-mm="up"/); s.bar({ by: 'issue' }); assert.equal(order(), 'bcda');
  });
  test(dir + ' 화면: 카드를 다른 쟁점의 카드 위에 놓으면 그 쟁점으로 옮긴다. 들고 있는 동안 다른 기기에서 지운 메모는 놓아도 남은 것의 차례를 바꾸지 않는다', async () => {
    const at = (id, p, topic = '가') => note(id, '대목 ' + id, '', [topic], { p, end: p }), s = await screen(shelfCards({ docs: docs(at('a', 1), at('b', 2), at('c', 3), at('d', 4, '나')), rows: [] })), [first, , , other] = s.now.cards.map((c) => c.id).sort();
    const card = (id, more) => ({ dataset: { id, is: '가' }, ...more }), take = (id, more) => { const b = card(id, more); return s.ask.hand({ closest: () => b }); }, order = () => [...s.html().matchAll(/<article[^>]*data-id="n:p1:(.)"/g)].map((m) => m[1]).join('');
    const over = [...s.html().matchAll(/class="mm-sheet" data-only="([^"]*)"/g)].map((m) => m[1]); assert.deepEqual(over, ['가', '나']);
    take(first, {}).put({ dataset: { only: over[1] } }); assert.match(s.did.at(-1)[0], /‘나’로 옮겼습니다/); assert.deepEqual(s.did.at(-1)[1][0].after.topics, ['나']);
    const hand = take(first, { previousElementSibling: card('n:p1:b') }), n = s.did.length; s.now.cards.splice(s.now.cards.findIndex((c) => c.id === first), 1);
    hand.put(null); assert.deepEqual([order(), s.ask.ui, s.said.length], ['bcd', undefined, 0]); hand.put({ dataset: { only: '나' } }); assert.equal(s.did.length, n); assert.equal(take(first, {}), null); assert.ok(other);
  });
  test(dir + ' 화면: 자료별 목록 복사와 한글 파일은 보이는 대로, 표시한 곳까지 제 출처와 함께 쓴다. 메모가 된 표시는 두 번 쓰지 않고, 검색 중에는 찾은 것만 쓴다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('b', '뒤쪽 대목', '내 말', ['가'], { p: 5, end: 5 }), note('a', '앞쪽 대목', '', ['가'])), rows: [] })); s.ask.copied = [];
    s.now.files.set('p1', { title: '가상의 논문', off: null }); s.now.marks.set('p1', [{ id: 'm1', p: 2, text: '앞쪽 대목' }, { id: 'm2', p: 3, text: '표시만 한 대목' }]);
    const more = async (k) => { s.ask.menu = [k]; s.bar({ mm: 'more' }); await new Promise((ok) => setTimeout(ok, 5)); }, written = () => s.did.at(-1)[1].flatMap((g) => g.cards.map((c) => c.quote || c.body));
    s.bar({ by: 'source' }); await more('hwpx'); assert.deepEqual(written(), ['앞쪽 대목', '뒤쪽 대목', '표시 1곳', '표시만 한 대목']); assert.equal(s.did.at(-1)[1][0].cards.at(-1).cite, '홍길동, "가상의 논문"');
    await more('copy'); assert.match(s.ask.copied[0], /뒤쪽 대목”\n내 말\n홍길동.*\n\n표시 1곳\n\n“표시만 한 대목”\n홍길동/); assert.deepEqual(s.ask.notes, ['메모 2개 · 표시 1곳']);
    s.ask.box.typing('뒤쪽'); await more('hwpx'); assert.deepEqual(written(), ['뒤쪽 대목']);
    s.ask.box.clear(); s.bar({ by: 'issue' }); await more('hwpx'); assert.deepEqual(written(), ['앞쪽 대목', '뒤쪽 대목']);
  });
  test(dir + ' 화면: 메모가 하나도 없으면 새 메모 하나로 시작하고, 할 수 없는 일은 메뉴에 없다', async () => {
    const more = async (s) => { s.bar({ mm: 'more' }); await new Promise(setImmediate); return s.ask.menus.at(-1); };
    const none = await screen([]); assert.match(none.html(), /data-mm="new"/); assert.equal(none.pick(), false); assert.deepEqual(await more(none), ['가져오기']);
    const some = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말', ['가'])), rows: [] })); assert.doesNotMatch(some.html(), /data-mm="new"/); assert.equal(some.pick(), true); assert.equal((await more(some))[0], '목록 복사');
  });
  test(dir + ' 화면: 새 메모를 비운 채 지우면 묻지 않고, 글 없는 메모는 그 말로 묻는다. 첫 쟁점은 고를 것이 없으니 이름부터 적는다', async () => {
    const cards = [], s = await screen(cards); s.cardsShown(); s.bar({ mm: 'new' }); cards.push({ id: /data-id="([^"]*)"/.exec(s.html())[1], kind: '메모', issues: [], rows: [{ identity: 'memo:x' }] });
    await s.press('', 'drop'); assert.deepEqual(s.did, []); assert.doesNotMatch(s.html(), /<article[^>]* open/);
    const bare = await screen(shelfCards({ docs: [], rows: [M.newMemo('', '', 'x')[0].after] })); await bare.press('', 'drop'); assert.match(bare.did[0][1], /^이 메모를 삭제합니다/);
    const first = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말')), rows: [] })); first.ask.name = '선거'; await first.press(':a', 'issue', { from: '' }); assert.deepEqual([first.ask.menus.length, first.did.at(-1)[0]], [0, '‘선거’에 넣었습니다']);
  });
  test(dir + ' 화면: 쟁점 없는 메모만 보다가 마지막 하나에 쟁점을 붙이면 목록 전체로 돌아온다', async () => {
    const cards = shelfCards({ docs: docs(note('a', '고른 대목', '말', ['가']), note('b', '다른 대목', '글')), rows: [] }), s = await screen(cards), n = () => (s.html().match(/<article/g) || []).length;
    s.ask.menu = ['i1']; await s.press('', 'pick'); assert.equal(n(), 1);
    cards.find((c) => c.id.includes(':b')).issues = ['가']; s.bar({ by: 'recent' }); assert.equal(n(), 2); assert.doesNotMatch(s.html(), /없습니다/);
  });
  test(dir + ' 화면: 검색은 머리의 한 칸에서 띄어쓰기를 가리지 않고 찾는다. ×와 폰의 뒤로가 검색을 끝낸다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '선거 관리의 독립', ''), note('b', '입법 형성', '', [], { p: 4, end: 4 })), rows: [] })), n = () => (s.html().match(/<article/g) || []).length;
    s.ask.box.typing('선거관리'); assert.deepEqual([n(), s.ask.box.words], [1, '선거관리']); s.ask.box.ask('없는 말'); assert.match(s.html(), /검색 결과가 없습니다/); s.ask.box.clear(); assert.deepEqual([n(), s.ask.box.words, s.ask.back], [2, '', null]);
    s.ask.box.typing('입법'); assert.equal(n(), 1); s.ask.back(); assert.deepEqual([n(), s.ask.box.words], [2, '']);
  });
  test(dir + ' 화면: 메모에서 연 결정이 목록 자리에 있을 때 보는 방법을 바꾸거나 검색하면 메모로 돌아온다. 같은 말이면 그대로다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '선거 관리의 독립', '')), rows: [] })), left = (fn) => { s.ask.away = null; fn(); return s.ask.away !== null; };
    assert.deepEqual([left(() => s.bar({ by: 'recent' })), left(() => s.ask.box.typing('선거')), left(() => s.ask.box.ask('선거')), left(() => s.ask.box.clear())], [true, true, false, true]);
  });
  test(dir + ' 화면: 폰의 뒤로는 펼친 카드를 먼저 접고, 손으로 접으면 기다리는 뒤로가 없다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말', ['가'])), rows: [] })), tap = () => s.press(':a', 'card'), isOpen = () => /mm-c open/.test(s.html());
    await tap(); assert.ok(isOpen()); s.ask.back(); assert.deepEqual([isOpen(), s.ask.back], [false, null]);
    await tap(); await tap(); assert.deepEqual([isOpen(), s.ask.back], [false, null]);
  });
  test(dir + ' 화면: 삭제는 먼저 묻고, 아니라고 하면 그대로다. 쟁점을 고르면 그리로 옮긴다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말', ['가']), note('b', '다른 대목', '', ['나'])), rows: [] }));
    s.ask.confirm = false; await s.press(':a', 'drop'); assert.deepEqual([s.did.length, s.did[0][0]], [1, '메모 삭제']); assert.match(s.did[0][1], /고른 대목.*되돌릴 수 있습니다\.$/);
    s.ask.confirm = true; await s.press(':a', 'drop'); assert.deepEqual([s.did.at(-1)[0], s.did.at(-1)[1][0].after], ['메모를 삭제했습니다', null]);
    s.ask.menu = ['i2']; await s.press(':a', 'issue', { from: '가' }); assert.equal(s.did.at(-1)[0], '‘나’로 옮겼습니다'); assert.deepEqual(s.did.at(-1)[1][0].after.topics, ['나']);
  });
  test(dir + ' 화면: 쟁점 이름은 두 저장소가 받는 80자까지로 고치고, 띄어쓰기만 다르게도 고친다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말', ['선거관리'])), rows: [row('선거관리', '판결', '1', '')] }));
    const rename = async (name) => { s.ask.menu = ['name']; s.ask.name = name; await s.press(':a', 'sec', {}, '선거관리'); return s.did.pop()?.[1].map((x) => (x.after.topics || [x.after.issue])[0]); };
    const long = await rename('긴 쟁점 이름 '.repeat(12)); assert.equal(new Set(long).size, 1); assert.ok(long[0].length <= 80 && long[0] === long[0].trim());
    assert.deepEqual([await rename('선거 관리'), await rename('선거관리')], [['선거 관리', '선거 관리'], undefined]);
  });
  test(dir + ' 한글 파일로: 쟁점 하나, 화면에 보이는 것, 자료 하나를 보이는 순서대로 넘긴다. 쓰는 중인 말도 들어가고 빈 새 메모는 빠진다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말', ['가', '나']), note('b', '다른 대목', '', ['나'], { p: 4, end: 4 })), rows: [M.newMemo('', '출처 없는 생각', 'x')[0].after] }));
    const made = () => { const [fn, groups, only] = s.did.pop(); assert.equal(fn, 'memoFile'); return [only, groups.map((g) => [g.name, ...g.cards.map((c) => c.quote || c.body)])]; };
    s.ask.made = false; s.ask.menu = ['hwpx']; await s.press(':a', 'sec', {}, '나'); assert.deepEqual(s.said, ['만들지 못했습니다. 다시 해 주세요.']); s.did.pop(); s.ask.made = true; s.said.length = 0;
    s.ask.menu = ['hwpx']; await s.press(':a', 'sec', {}, '나'); assert.deepEqual(s.said, []); assert.deepEqual(made(), ['나', [['나', '고른 대목', '다른 대목']]]);
    const more = async () => { s.ask.menu = ['hwpx']; s.bar({ mm: 'more' }); await new Promise(setImmediate); return made(); };
    assert.deepEqual(await more(), ['', [['쟁점 없음', '출처 없는 생각'], ['가', '고른 대목'], ['나', '고른 대목', '다른 대목']]]);
    s.ask.menu = ['i2']; await s.press('', 'pick'); assert.deepEqual(await more(), ['가', [['가', '고른 대목']]]);
    s.ask.menu = ['i0']; await s.press('', 'pick'); s.bar({ by: 'source' });
    s.ask.menu = ['hwpx']; await s.press(':a', 'sec', {}, 'p1'); assert.deepEqual(made(), ['가상의 논문', [['가상의 논문', '고른 대목', '다른 대목']]]);
    assert.deepEqual(s.ask.menus.at(-1), ['목록 복사', '한글 파일로']);
    s.cardsShown(); s.bar({ mm: 'new' }); assert.match(s.html(), /mm-c open/); assert.deepEqual((await more())[1].map((x) => x.length), [2, 2, 3]);
  });
  test(dir + ' 한글 파일로: 각주는 카드에 보이는 출처와 같다. 담은 뒤 권호나 쪽을 바로잡았으면 바로잡은 것이고, 책장에서 뺀 논문은 담을 때 적어 둔 것이다', async () => {
    const old = '홍길동, "가상의 논문", 『가상공법연구』 제50집 제1호, 가상공법학회, 2021, 14면', now = old.replace('제50집 제1호', '제51집 제3호').replace('2021', '2023').replace(', 14면', ''), snap = [docs(note('a', '대목', '말')), [twin('선거', 'a', '“대목”\n\n말', { cite: old })]];
    const shown = async (files) => (await (await desk(...snap, { liveFiles: () => files, citeFile: () => now, printedOf: () => 51, pinned: (cite, p, end, off) => `${cite}, ${p + 1 + off}면`, titleText: () => '', authorText: () => '', shownName: () => '가상의 논문' })).readMemos(() => {})).cards[0];
    const { footnote } = await import(new URL('refs.js', new URL(dir, import.meta.url)));
    const c = await shown([{ id: 'p1' }]); assert.equal(c.cite, now + ', 54면'); assert.equal(footnote(c.cite, c.kind, c.where), now + ', 54면.');
    const gone = await shown([]); assert.deepEqual([gone.there, gone.cite], [false, old]);
    // (a judgment's own file: by no page, in the footnote and copied alike)
    const its = '대법원 2031. 6. 26. 선고 2030두101 판결', s = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말', ['가'])), rows: [] }).map((x) => ({ ...x, cite: its, where: 'PDF 6쪽' }))), lines = [];
    assert.deepEqual([footnote(its, 'PDF', 'PDF 6쪽'), footnote('헌재 2032. 5. 27. 2031헌마1234', 'PDF', 'PDF 6쪽')], [its + '.', '헌재 2032. 5. 27. 2031헌마1234.']);
    s.ask.copied = lines; await s.press(':a', 'cite'); s.ask.menu = ['copy']; s.bar({ mm: 'more' }); await new Promise(setImmediate); assert.deepEqual(lines, [its + '.', `가\n\n“고른 대목”\n말\n${its}.`]);
  });
  test(dir + ' 출처는 펼친 카드에서도, 출처 복사와 복사에서도 한글 파일의 각주 그대로다: 논문은 발행 연도까지, 인쇄 쪽수를 모르면 PDF의 쪽. 조문은 화면에서 시행일까지 보인다', async () => {
    const at = new URL(dir, import.meta.url), { memoFile } = await loadPart(at, 'labnext.js', {}), { openHwp, notesOf } = await import(new URL('hwpfile.js', at)), whole = '한가상, "표현의 자유 제한과 과잉금지원칙의 심사구조", 『가상헌법연구』 제31권 제2호, 가상헌법학회, ';
    const paper = (id, cite, where) => ({ id, kind: 'PDF', cite, where, there: true, title: '표현의 자유 제한과 과잉금지원칙의 심사구조', quote: '대목 ' + id, body: '', issues: ['가'], rows: [{ identity: id }] }), kept = (id, kind, cite) => ({ ...paper(id, cite, ''), kind });
    const cards = [paper('a1', whole + '2024. 6., 101면', '101면'), paper('a2', whole + '2023', 'PDF 2쪽'), paper('a3', '헌재 2032. 5. 27. 2031헌마1234', 'PDF 6쪽'), kept('b1', '논문', whole + '2024. 6., 99-130면'), kept('b2', '헌재결정', '헌재 2032. 5. 27. 2031헌마1234, 판례집 44-1, 100'), kept('b3', '판결', '대법원 2031. 6. 26. 선고 2030두101 판결'), paper('a4', '가상 학술대회 자료집 101면, 1면', '1면'), kept('b4', '법령', '공직선거법 제93조 제1항 (2010. 1. 25. 시행)'), kept('b5', '법령', '공직선거법 제93조 제1항 (2026. 1. 1. 시행)')];
    const want = [whole + '2024, 101면.', whole + '2023, PDF 2쪽.', '헌재 2032. 5. 27. 2031헌마1234.', whole + '2024, 99-130면.', '헌재 2032. 5. 27. 2031헌마1234, 판례집 44-1, 100.', '대법원 2031. 6. 26. 선고 2030두101 판결.', '가상 학술대회 자료집 101면, 1면.', '공직선거법 제93조 제1항.', '공직선거법 제93조 제1항.'], seen = [...want.slice(0, -2), ...cards.slice(-2).map((c) => c.cite)];
    let made; await memoFile({ toast() {}, saveFile: (blob) => { made = blob; } }, [{ name: '가', cards }], '가');
    assert.deepEqual([...notesOf((await openHwp(new Uint8Array(await made.arrayBuffer()))).sections[0].list)].map((n) => n.lists[0].paras[0].c.replace(/^[^가-힣]+/, '').trim()), want);
    const s = await screen(cards), copied = s.ask.copied = [], shown = [], plain = (t) => t.replace(/"/g, '');
    for (const { id } of cards) { await s.press(id, 'card'); shown.push(/mm-c open[\s\S]*?mm-src"[^>]*><span>(.*?)<\/span><em>(.*?)<\/em>/.exec(s.html()).slice(1)); await s.press(id, 'cite'); await s.press(id, 'copy'); await s.press(id, 'card'); }
    assert.deepEqual(shown.map(([t]) => t), seen.map(plain)); assert.deepEqual(shown.slice(0, 3).map(([, page]) => page), [' ›', ' ›', 'PDF 6쪽 ›']);   // (the page a judgment's footnote has none of is said beside it)
    assert.deepEqual([copied.filter((t, i) => i % 2 === 0), copied.filter((t, i) => i % 2).map((t) => t.split('\n').at(-1))], [seen, seen]);
    cards.forEach((c, i) => assert.ok(M.matches(c, M.termsOf(seen[i])), seen[i]));   // (a source copied from a card and pasted in the search finds that memo)
  });
  test(dir + ' 참고문헌: 책장에 있는 논문은 그 논문의 면수를 적고, 메모가 있는 쪽을 적지 않는다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말', ['가'])), rows: [row('나', '판결', '1', '')] })), refs = await import(new URL('refs.js', new URL(dir, import.meta.url)));
    const list = async () => { s.ask.menu = ['refs']; s.bar({ mm: 'more' }); await new Promise(setImmediate); return s.did.pop()[1]; }, whole = '홍길동·김가상·이가상·박가상, "가상의 논문", 『가상공법연구』 제51집 제3호, 가상공법학회, 2023, 65-88면';
    const of = (l) => l.find((x) => x.issue === '가'), kinds = (await list()).map((x) => x.kind).sort(); assert.deepEqual([of(await list()).cite, kinds], ['홍길동, "가상의 논문"', ['PDF', '판결']]);   // (not on the shelf: as it was kept)
    s.ask.whole = whole; const its = of(await list()), rec = refs.parse(its.cite, its.kind); assert.deepEqual([its.cite, rec.type, rec.pages.last, rec.authors.length], [whole, 'article', 88, 4]);
  });
  test(dir + ' 화면: 원고가 없으면 안 쓴 것도 없고, 있으면 전과 같다', async () => {
    const s = await screen(shelfCards({ docs: docs(note('a', '고른 대목', '말', ['가'])), rows: [] })), names = async () => { await s.press('', 'pick'); return s.ask.menus.at(-1); };
    s.wide(); s.bar({ by: 'issue' }); assert.equal(s.off(), false); assert.deepEqual(await names(), ['모든 쟁점', '가']);
    // (known while the screen is open: the head is not made anew, so its search goes on)
    s.ask.drafts = true; s.V.renderMemoView(s.c); s.bar({ by: 'recent' }); assert.equal(s.off(), true); assert.deepEqual(await names(), ['모든 쟁점', '가', undefined, '안 쓴 것']);
    s.bar({ mm: 'unused' }); s.ask.drafts = false; s.bar({ by: 'issue' }); assert.equal(s.off(), false); assert.match(s.html(), /고른 대목/);
  });
}
