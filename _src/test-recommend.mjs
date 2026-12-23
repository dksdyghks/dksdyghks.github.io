import test from 'node:test';
import assert from 'node:assert/strict';
import { recommend as asked, terms } from './site/shelf/recommend.js';
import { loadPart } from './lib-module-harness.mjs';

// 추천 (recommend.js) over a small index of invented papers: hits() as kciq.reading gives it — the places whose title or
// keywords (lvl 0) or only abstract (lvl 1) hold every word — of an index said to be of 3,000 papers.
const recommend = async (...a) => (await asked(...a)).rows;
const paper = (i, t, kw = [], o = {}) => ({ id: 'ART' + (100000000 + i), t, kw, a: ['저자' + i], y: '2024', m: '3', journal: '가상법학', ab: '', ...o });
function index(rows) {
  const flat = (s) => String(s).replace(/\s+/g, '');
  return { n: 3000, edition: 'e1', row: async (p) => rows[p], hits: async (q) => {
    const ws = q.split(' '), ids = [], lvl = [];
    rows.forEach((x, p) => { const own = flat(x.t + x.kw.join(' ')), has = (s) => ws.every((w) => s.includes(w)); if (has(own)) { ids.push(p); lvl.push(0); } else if (has(own + flat(x.ab))) { ids.push(p); lvl.push(1); } });
    return { ids, lvl };
  } };
}
const seed = (t, kw = [], o = {}) => ({ x: { t, kw, a: ['홍길동'], kci: '', y: '2024', journal: '공법연구', ...o } });
const many = (n, t, kw, from = 0, o = {}) => Array.from({ length: n }, (_, i) => paper(from + i, `${t} ${'가나다라마바사아자차카타파하'[i % 14]}${i}형 고찰`, kw, o));
const space = seed('우주자원의 소유권과 우주조약', ['우주자원', '우주조약']), warrant = seed('압수수색과 영장주의의 예외', ['영장주의', '압수수색']);
const ids = (l) => l.map((x) => x.id);

test('a specific subject brings its papers; a word any law paper has brings none', async () => {
  const ix = index([...many(6, '우주자원 채굴과 우주조약', ['우주자원', '우주조약']), ...many(20, '헌법과 제도의 개선방안', ['헌법', '제도'], 50)]);
  const got = await recommend(ix, [space], { year: 2026, want: 10 });
  assert.equal(got.length, 6);
  assert.ok(got.every((x) => x.t.startsWith('우주자원') && x.why.includes('우주자원')));
  assert.deepEqual(await recommend(ix, [seed('헌법과 제도에 관한 연구', ['헌법', '제도', '개선방안'])], { year: 2026 }), []);
  assert.ok(!terms({ t: '헌법과 제도에 관한 연구', kw: ['헌법'] }).length);
});
test('left out: the bookmarks themselves, what is skipped, what is no paper, the same paper twice', async () => {
  const twin = paper(9, '우주자원 채굴의 허가', ['우주자원', '우주조약']);
  const rows = [paper(1, '우주자원의 소유권과 우주조약', ['우주자원', '우주조약']), paper(2, '우주자원 개발', ['우주자원', '우주조약']), paper(3, '토론문: 우주자원과 우주조약', ['우주자원']),
    paper(4, '우주자원과 우주조약 서평', ['우주자원']), paper(5, '우주자원 보호 공동성명', ['우주자원', '우주조약']), twin, { ...twin, id: 'ART100000010' }, paper(11, '우주자원 관할', ['우주자원', '우주조약'])];
  const got = await recommend(index(rows), [space], { year: 2026, skip: (x) => x.id === 'ART100000011' });
  assert.deepEqual(got.map((x) => x.t).sort(), ['우주자원 개발', '우주자원 채굴의 허가']);
});
test('a bookmark not asked with, among many, is left out all the same', async () => {
  const rows = many(30, '우주자원 채굴과 우주조약', ['우주자원', '우주조약']);
  const seeds = [...rows.slice(0, 20).map((x) => ({ x: { ...x, kci: x.id } }))];
  const got = await recommend(index(rows), seeds, { year: 2026, want: 10 });
  assert.ok(got.length && got.every((x) => !seeds.some((s) => s.x.kci === x.id)));
});
test('the subjects take turns and one author has no more than two in ten', async () => {
  const ix = index([...many(5, '우주자원 채굴과 우주조약', ['우주자원', '우주조약'], 0, { a: ['김시험'] }), ...many(8, '우주자원 분쟁과 우주조약', ['우주자원', '우주조약'], 20), ...many(12, '영장주의와 압수수색', ['영장주의', '압수수색'], 40)]);
  const got = await recommend(ix, [space, warrant], { year: 2026, want: 10 });
  assert.equal(got.length, 10);
  assert.ok(got.filter((x) => x.a[0] === '김시험').length <= 2);
  for (const five of [got.slice(0, 5), got.slice(5)]) for (const w of ['우주자원', '영장주의']) assert.ok(five.some((x) => x.t.includes(w)));
});
test('the same bookmarks give the same list, and asking for more keeps what was given before it', async () => {
  const ix = index([...many(20, '우주자원 채굴과 우주조약', ['우주자원', '우주조약']), ...many(20, '영장주의와 압수수색', ['영장주의', '압수수색'], 40)]);
  const ask = (o) => recommend(ix, [space, warrant], { year: 2026, ...o }), ten = await ask({ want: 10 });
  assert.deepEqual(ids(await ask({ want: 10 })), ids(ten));
  const more = await ask({ want: 20, have: ten });
  assert.deepEqual(ids(more).slice(0, 10), ids(ten));
  assert.equal(new Set(ids(more)).size, 20);
});
test('papers marked on the shelf that the index does not have change nothing; one it has counts, with its keywords', async () => {
  const ix = index([...many(20, '우주자원 채굴과 우주조약', ['우주자원', '우주조약']), ...many(9, '영장주의와 압수수색', ['영장주의', '압수수색'], 40), paper(90, '드론 채증의 한계', ['영장주의', '압수수색'], { a: ['김시험'] })]);
  const weak = (t, a) => ({ x: { t, a: [a], kci: '' }, w: 0.5, weak: true }), ask = (s) => recommend(ix, s, { year: 2026, want: 14 });
  assert.deepEqual(await ask([space, weak('가상도로의 통행료', '김시험'), weak('수목원의 입장 제한', '이검토'), weak('드론 채증의 한계', '이검토')]), await ask([space]));
  const got = await ask([space, weak('드론 채증의 한계', '김시험')]);
  assert.ok(got.some((x) => x.t.startsWith('영장주의')) && !got.some((x) => x.id === 'ART100000090'));
});
test('it says there are no more only when there are none: asked again it goes on to the last one', async () => {
  const rows = [...many(33, '우주자원 채굴과 우주조약', ['우주자원', '우주조약']), ...many(30, '토론문: 우주자원', ['우주자원', '우주조약'], 50)], ix = index(rows);
  let l = { rows: [], end: false }, taps = 0;
  while (!l.end) { const n = l.rows.length; l = await asked(ix, [space], { year: 2026, want: n + 10, have: l.rows }); assert.ok(l.rows.length > n && ++taps < 9); }
  assert.equal(l.rows.length, 33);
});
test('one word alone in common is enough when it is what the bookmark is about, never when it is only among its keywords or in its subtitle', async () => {
  const b = seed('우주자원 채굴: 계약론을 중심으로', ['우주자원', '계약론', '세대간']);
  const got = await recommend(index([...many(4, '우주자원 논의', ['우주자원']), ...many(4, '계약론 논의', ['계약론'], 20), ...many(4, '세대간 논의', ['세대간'], 40)]), [b], { year: 2026 });
  assert.ok(got.length === 4 && got.every((x) => x.t.startsWith('우주자원')));
});
test('numbers stay in a word, a case\'s number is no word, and one case has no more than two in ten', async () => {
  const q = terms({ t: '기본권의 제3자적 효력과 제3공화국 — 대법원 2022. 8. 30. 선고 2018다212610 판결', kw: ['제3자적 효력'] }, 9).map((t) => t.q);
  assert.ok(q.includes('제3자적 효력') && q.includes('제3공화국') && !q.some((w) => /다212610|2022|^30/.test(w)));
  const ix = index([...many(9, '우주자원 판결 2018다212610', ['우주자원', '우주조약']), ...many(9, '우주자원 채굴과 우주조약', ['우주자원', '우주조약'], 30), ...many(9, '영장주의와 압수수색', ['영장주의', '압수수색'], 50)]);
  const got = await recommend(ix, [seed('우주자원과 우주조약 2018다212610', ['우주자원', '우주조약']), warrant], { year: 2026 });
  assert.equal(got.filter((x) => x.t.includes('2018다212610')).length, 2);
});
test('of two alike the recent one comes first', async () => {
  const got = await recommend(index([paper(1, '우주자원 갑론', ['우주자원', '우주조약'], { y: '2006' }), paper(2, '우주자원 을론', ['우주자원', '우주조약'], { y: '2025' })]), [space], { year: 2026 });
  assert.deepEqual(got.map((x) => x.y), ['2025', '2006']);
});

// The section of 논문's first screen (app-recs.js) in its two states, as shipped: the index and the bookmarks are played here
for (const dir of ['site/shelf', '../1502']) {
  const box = () => ({ hidden: true, isConnected: true, innerHTML: '', querySelectorAll: () => [], contains: () => false });
  const hidden = new Set(['ART100000003']);
  let cited = null;
  async function screen({ favs = 1, rows = 14, local = true, view = null, kept = null } = {}) {
    const sec = box(), news = box(), put = [], c = { addEventListener() {}, removeEventListener() {} }, seen = { new: 0, asked: 0, seeds: [], cited: [] };
    const list = Array.from({ length: favs }, (_, i) => ({ k: 'k' + i, x: { t: '관습헌법 ' + i, kci: 'ART90000000' + i } }));
    const m = await loadPart(new URL(dir, import.meta.url), 'app-recs.js', {
      LOCAL_KCI: local, papers: { norm: (s) => s }, research: { ME: '홍길동' }, navigator: { onLine: true }, window: {}, localStorage: { getItem: (k) => (/cited/.test(k) ? cited : view), setItem: (k, v) => { if (/cited/.test(k)) cited = v; else view = v; } },
      ppChoose: (nk, label, opts, now) => `<select data-nk="${nk}" data-now="${now}"></select>`,
      $: (s, el) => (s === '.pp-recs' ? sec : s === '.kci-new' ? news : null), liveFiles: () => [], isDoc: () => false, toast() {},
      store: { get: async () => kept, put: async (...a) => { put.push(a); } },
      kciq: { reading: async (use) => { seen.asked++; return use({ edition: 'e1' }); }, search: async (q, o) => { seen.cited.push(o); if (seen.fail) throw new Error('offline'); return { total: 60, rows: Array.from({ length: 25 }, (_, i) => ({ id: 'ART2000' + String(o.page * 100 + i).padStart(5, '0'), t: '많이 인용된 글', c: 40 - i })) }; } },
      recommend: async (ix, seeds, o) => { const given = new Set((o.have || []).map((x) => x.id)), l = [...(o.have || []), ...many(rows, '관습헌법', []).filter((x) => !given.has(x.id) && !o.skip(x))]; seen.seeds.push(seeds.length); return { rows: l.slice(0, o.want), end: l.length <= o.want }; },
      favList: () => list, favKey: () => 'k', favXk: (x) => x, favOf: () => '', favBtn: () => '<i data-fav></i>', favPress() {},
      KH: { local: null }, kciHidden: (id) => hidden.has(id), kciHiddenReady: async () => {}, kciSetHidden: (l, on) => { for (const id of l) hidden[on ? 'add' : 'delete'](id); }, kciRow: (x) => `<div class="lrow">${x.id}</div>`,
      kciNewSec: async (el) => { seen.new++; el.hidden = false; }, matchingFile: () => null, shelfTitles: () => new Map(), wipFile: () => false, wipTopics: () => [], wipFind: async () => {}, named: () => ({}), fgWait: async () => {},
    });
    const home = { closest: () => c, querySelectorAll: () => [] };
    await m.recSec(home, () => true);
    return { list, sec, news, put, seen, home, m, n: () => (sec.innerHTML.match(/class="lrow"/g) || []).length, view: () => view };
  }
  test(dir + ' 추천 first: ten rows, 더 보기, the switch, and nothing set aside', async () => {
    const s = await screen();
    assert.ok(!s.sec.hidden && s.news.hidden);
    assert.equal(s.n(), 10);
    assert.match(s.sec.innerHTML, /추천[\s\S]*최신[\s\S]*더 보기/);
    assert.doesNotMatch(s.sec.innerHTML, /ART100000003/);
    assert.equal(s.put[0][1], 'paperRecs');
    await s.home.onclick({ target: { closest: () => ({ dataset: { rv: 'new' } }) } });
    assert.ok(s.sec.hidden && !s.news.hidden);
    assert.equal(s.view(), 'new');
  });
  test(dir + ' 더 보기 goes on to the end after one set aside and a bookmark: no tap is empty', async () => {
    const s = await screen({ rows: 34 }), tap = (b) => s.sec.onclick({ target: { closest: () => b } }), shown = () => new Set(s.sec.innerHTML.match(/ART\d+/g)).size;
    await tap({ dataset: { kciX: 'ART100000001' }, matches: () => false });
    s.list.push({ k: 'k9', x: { t: '새 즐겨찾기', kci: 'ART900000099' } });   // (the bookmarks are no longer those of the list)
    for (let n = shown(), i = 0; /더 보기/.test(s.sec.innerHTML); n = shown()) { await tap({ dataset: {}, matches: () => true }); assert.ok(shown() > n && ++i < 9); }
    assert.equal(shown(), 32);
    assert.ok(s.seen.seeds.every((n) => n === 1));
    hidden.delete('ART100000001');
  });
  test(dir + ' 최신 alone without bookmarks, without an index, or with too few answers', async () => {
    for (const o of [{ favs: 0 }, { local: false }, { rows: 4 }]) {
      const s = await screen(o);
      assert.ok(s.sec.hidden && !s.news.hidden, JSON.stringify(o));
      assert.doesNotMatch(s.m.recSwitch('new'), /추천/);
      assert.equal(!!s.m.recSwitch('new'), o.local !== false);
      if (!o.rows) assert.equal(s.seen.asked, 0);
    }
  });
  test(dir + ' 피인용: of every year or the last few as chosen, 더 보기, there again on the next visit, and a failure leaves the list in sight', async () => {
    const s = await screen({ favs: 0 }), go = (rv) => s.home.onclick({ target: { closest: () => ({ dataset: { rv } }) } });
    s.seen.fail = true; await go('cited');
    assert.ok(s.sec.hidden && !s.news.hidden && s.view() === null);
    s.seen.fail = false; await go('cited');
    assert.ok(!s.sec.hidden && s.news.hidden);
    assert.equal(s.n(), 10); assert.equal(s.view(), 'cited');
    const y = new Date().getFullYear();
    assert.ok(s.seen.cited.every((o) => o.sort === 'cited' && o.y0 === undefined && o.papers));
    assert.match(s.sec.innerHTML, /data-nk="cited" data-now=""/);
    for (let i = 0; /더 보기/.test(s.sec.innerHTML); i++) { assert.ok(i < 9); await s.sec.onclick({ target: { closest: () => ({ dataset: {}, matches: () => true }) } }); }
    assert.ok(s.n() >= 60); assert.equal(new Set(s.sec.innerHTML.match(/ART\d+/g)).size, s.n());
    const pick = async (value) => { const sel = { value }; await s.sec.onchange({ target: { closest: () => sel } }); return sel.value; }, before = s.sec.innerHTML;
    s.seen.fail = true; assert.equal(await pick('3'), ''); assert.equal(s.sec.innerHTML, before);   // (not reached: the list and the choice stay)
    s.seen.fail = false; await pick('3'); assert.equal(s.seen.cited.at(-1).y0, y - 2); assert.equal(s.n(), 10); assert.match(s.sec.innerHTML, /data-now="3"/);
    const again = await screen({ view: 'cited' });
    assert.ok(!again.sec.hidden); assert.match(again.sec.innerHTML, /추천[\s\S]*최신[\s\S]*피인용[\s\S]*많이|ART2000/);
  });
  test(dir + ' what is kept is drawn as it is, and the last choice is kept', async () => {
    const kept = { of: 'old', edition: 'e0', rows: many(12, '예전 것', []), end: true };
    const a = await screen({ kept });
    assert.equal(a.n(), 10);
    assert.match(a.sec.innerHTML, /ART100000000/);
    const b = await screen({ kept, view: 'new' });
    assert.ok(b.sec.hidden && !b.news.hidden);
    assert.match(b.m.recSwitch('new'), /추천/);
  });
}
