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

// The lists as shipped (app-recs.js): the index, the seeds and what this device keeps are played here; every paper and case is invented
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
for (const dir of ['site/shelf', '../1502']) {
  const box = () => ({ hidden: true, isConnected: true, innerHTML: '', querySelectorAll: () => [], contains: () => false });
  let cited = null;
  async function lists({ favs = 1, rows = 14, local = true, view = null, kept = {}, ix = { v: { v: 1 }, rows: [{ hj: true, day: '20240101' }] }, late = [], skipped = {}, saving = false } = {}) {
    const put = [], seen = { new: 0, asked: 0, seeds: [], cited: [], laws: [], since: [] }, hidden = new Set(['ART100000003', ...(skipped.hidden || [])]);
    const list = Array.from({ length: favs }, (_, i) => ({ x: { t: '관습헌법 ' + i, kci: 'ART90000000' + i } })), o = { ix, fail: false };
    const env = {
      LOCAL_KCI: local, papers: { norm: (s) => s }, research: { ME: '홍길동' }, navigator: { onLine: true, connection: { saveData: saving } }, window: {}, localStorage: { getItem: (k) => (/cited/.test(k) ? cited : view), setItem: (k, v) => { if (/cited/.test(k)) cited = v; else view = v; } },
      ppChoose: (nk, label, opts, now) => `<select data-nk="${nk}" data-now="${now}"></select>`, $: (s, el) => el[s], toast: () => { seen.told = true; }, uiWhen: (k) => { seen.when = k; },
      store: { get: async (_, k) => kept[k] || null, put: async (...a) => { put.push(a); } },
      kciq: { reading: async (use) => { seen.asked++; return use({ edition: 'e1' }); }, search: async (q, p) => { seen.cited.push(p); if (o.fail) throw new Error('offline'); return { total: 60, rows: Array.from({ length: 25 }, (_, i) => ({ id: 'ART2000' + String(p.page * 100 + i).padStart(5, '0'), t: '많이 인용된 글', c: 40 - i })) }; } },
      recommend: async (_, seeds, q) => { const given = new Set((q.have || []).map((x) => x.id)), l = [...(q.have || []), ...many(rows, '관습헌법', []).filter((x) => !given.has(x.id) && !q.skip(x))]; seen.seeds.push(seeds.length); return { rows: l.slice(0, q.want), end: l.length <= q.want }; },
      seeds: () => list, anySeed: () => list.length > 0, seedsKey: (l) => l.map((s) => s.x?.kci || s.no).join(), seedsReady: async () => { seen.ready = true; }, recordsReady: async () => {}, shelfNos: () => new Set(skipped.shelf || []),
      lead: async () => o.ix, hjq: { since: async (day) => { seen.since.push(day); return late; } }, isFav: (r) => (skipped.favs || []).includes(r.no), keyOf: (r) => (r.no ? 'c:' + r.no : `l:${r.law}|${r.art}|0`),
      './recommend-law.js': { decisions: async (_, seeds, q) => { seen.laws.push(q); return ['가1', '가2', '가3', '가4'].map((n) => ({ no: '2020헌' + n })).filter((r) => !q.skip(r)); }, laws: async (_, seeds, q) => [{ law: '가상법', art: 3 }, { law: '가상법', art: 4 }].filter((r) => !q.skip(r)) },
      favKey: () => 'k', favXk: (x) => x, favOf: () => '', favBtn: () => '<i data-fav></i>', favPress() {}, KH: { local: null }, kciHidden: (id) => hidden.has(id), kciHiddenReady: async () => {}, kciSetHidden: (l, on) => { for (const id of l) hidden[on ? 'add' : 'delete'](id); },
      kciRow: (x) => `<div class="lrow">${x.id}</div>`, kciNewSec: async (el) => { seen.new++; el.hidden = false; }, matchingFile: () => null, shelfTitles: () => new Map(), fgWait: async () => {},
    };
    const m = await loadPart(new URL(dir, import.meta.url), 'app-recs.js', env);
    await m.recReady();
    return { m, put, seen, list, o, hidden, view: () => view };
  }
  const nos = (l) => l.map((r) => r.no || `${r.law}${r.art}`);

  test(dir + ' the three lists: worked out once, kept, and without what was set aside', async () => {
    const s = await lists(); assert.deepEqual(s.m.recRows('papers'), []);
    assert.equal(await s.m.recCome('papers'), true);
    const got = s.m.recRows('papers'); assert.equal(got.length, 13); assert.ok(!got.some((x) => x.id === 'ART100000003'));
    assert.deepEqual(nos(s.m.recRows('cases')), ['2020헌가1', '2020헌가2', '2020헌가3', '2020헌가4']); assert.deepEqual(nos(s.m.recRows('law')), ['가상법3', '가상법4']);
    assert.ok(s.put.some((p) => p[1] === 'paperRecs') && s.put.some((p) => p[1] === 'lawRecs')); assert.ok(s.seen.ready); assert.equal(s.seen.when, 'wip');
    await s.m.recFresh(); assert.equal(s.seen.laws.length, 2); assert.equal(s.seen.laws[1].near.length, 13);   // (the cases first, then again by the papers found)
    await s.m.recFresh(); assert.equal(s.seen.laws.length, 2); assert.equal(s.seen.seeds.length, 1);   // (the same seeds: nothing again)
    s.list.unshift({ no: '2021헌가9' }); await s.m.recFresh(); assert.equal(s.seen.laws.length, 3); assert.equal(s.seen.seeds.length, 1);   // (a judgment more: no word of it for the papers)
  });
  test(dir + ' a case or an article bookmarked, set aside or on the shelf is not recommended, and comes back when asked', async () => {
    const s = await lists({ skipped: { favs: ['2020헌가1'], shelf: ['2020헌가2'], hidden: ['c:2020헌가3', 'l:가상법|3|0'] } });
    await s.m.recCome('papers'); assert.deepEqual(nos(s.m.recRows('cases')), ['2020헌가4']); assert.deepEqual(nos(s.m.recRows('law')), ['가상법4']);
    s.m.recHide('cases', { no: '2020헌가4' }, true); assert.ok(s.hidden.has('c:2020헌가4')); assert.deepEqual(s.m.recRows('cases'), []);
    s.m.recHide('cases', { no: '2020헌가4' }, false); assert.deepEqual(nos(s.m.recRows('cases')), ['2020헌가4']);
  });
  test(dir + ' what the court decided since the index is taken in; decided anew, worked out anew', async () => {
    const late = [{ no: '2026헌가7' }], s = await lists({ late }); await s.m.recCome('papers');
    assert.ok(s.seen.since.every((d) => d === '20240101')); assert.equal(s.seen.laws[0].late, late);
    const n = s.seen.laws.length; late.push({ no: '2026헌가8' }); await s.m.recFresh(); assert.equal(s.seen.laws.length, n + 1);
  });
  test(dir + ' 더 보기 goes on to the end after one set aside and new seeds: no tap is empty', async () => {
    const s = await lists({ rows: 34 }); await s.m.recCome('papers');
    const rows = s.m.recRows('papers'); s.m.recHide('papers', rows.shift(), true); s.list.push({ x: { t: '새 즐겨찾기', kci: 'ART900000099' } });
    let of = s.m.recOf('papers'); await s.m.recFresh(); const kept = s.m.recOf('papers'), before = kept.rows.length; assert.notEqual(kept, of);   // (made anew behind the screen, with the new seed)
    for (let i = 0; !s.m.recEnd(of); i++) { const more = await s.m.recMore(of, 10); assert.ok(more.rows.length && i < 9); rows.push(...more.rows); of = more.of; assert.equal(s.seen.seeds.at(-1), 1); }
    assert.equal(s.m.recOf('papers'), kept); assert.equal(kept.rows.length, before);
    assert.equal(new Set(rows.map((x) => x.id)).size, rows.length); assert.ok(rows.length >= 32); assert.ok(s.m.recEnd(s.m.recOf('cases')));
  });
  test(dir + ' nothing found for these very seeds is known the next time; new seeds, it is asked again', async () => {
    const s = await lists({ rows: 0, skipped: { shelf: ['2020헌가1', '2020헌가2', '2020헌가3', '2020헌가4'] } }); assert.equal(s.m.recNone('papers'), false);
    await s.m.recCome('papers'); assert.ok(s.m.recNone('papers') && s.m.recNone('cases')); assert.equal(s.m.recNone('law'), false);
    s.list.push({ x: { t: '새 즐겨찾기', kci: 'ART900000099' } }); assert.ok(!s.m.recNone('papers') && !s.m.recNone('cases'));
  });
  test(dir + ' with Data Saver on no papers are looked for and that is known; the cases and articles are', async () => {
    const s = await lists({ saving: true }); await s.m.recCome('cases');
    assert.equal(s.seen.asked, 0); assert.ok(s.m.recSaving('papers') && !s.m.recSaving('cases')); assert.equal(s.m.recNone('papers'), false); assert.equal(s.m.recRows('cases').length, 4);
  });
  test(dir + ' nothing marked: nothing is asked and nothing shown, not even what is kept', async () => {
    const s = await lists({ favs: 0, kept: { paperRecs: { of: 'old', rows: many(12, '예전 것', []) } } });
    await s.m.recFresh(); assert.equal(s.seen.asked, 0); assert.deepEqual(s.m.recRows('papers'), []);
  });
  test(dir + ' an index not reached: said so, and what was kept stays', async () => {
    const s = await lists({ ix: null, kept: { lawRecs: { of: 'old', v: 1, cases: [{ no: '2019헌가1' }], law: [] } } });
    assert.deepEqual(nos(s.m.recRows('cases')), ['2019헌가1']); await s.m.recFresh(); assert.deepEqual(nos(s.m.recRows('cases')), ['2019헌가1']);
    assert.equal(await (await lists({ ix: null })).m.recCome('cases'), false);
  });

  // 최신 논문 | 피인용
  async function newest(o) {
    const s = await lists(o), sec = box(), news = box(), names = [], own = { '.kci-new': news, '.pp-cited': sec };
    await s.m.newestInto(own, () => true, (v) => names.push(v));
    return { ...s, sec, news, own, names, n: () => (sec.innerHTML.match(/class="lrow"/g) || []).length };
  }
  test(dir + ' 피인용: of every year or the last few as chosen, 더 보기, there again on the next visit, and a failure leaves the list in sight', async () => {
    const s = await newest(); assert.ok(s.sec.hidden && !s.news.hidden);
    s.o.fail = true; await s.own._pick('cited');
    assert.ok(s.sec.hidden && !s.news.hidden && s.view() === null && s.seen.told); assert.equal(s.names.at(-1), 'new');
    s.o.fail = false; await s.own._pick('cited');
    assert.ok(!s.sec.hidden && s.news.hidden); assert.equal(s.names.at(-1), 'cited');
    assert.equal(s.n(), 10); assert.equal(s.view(), 'cited');
    const y = new Date().getFullYear();
    assert.ok(s.seen.cited.every((o) => o.sort === 'cited' && o.y0 === undefined && o.papers));
    assert.match(s.sec.innerHTML, /data-nk="cited" data-now=""/);
    for (let i = 0; /더 보기/.test(s.sec.innerHTML); i++) { assert.ok(i < 9); await s.sec.onclick({ target: { closest: () => ({ dataset: {}, matches: () => true }) } }); }
    assert.ok(s.n() >= 60); assert.equal(new Set(s.sec.innerHTML.match(/ART\d+/g)).size, s.n());
    const pick = async (value) => { const sel = { value }; await s.sec.onchange({ target: { closest: () => sel } }); return sel.value; }, before = s.sec.innerHTML;
    s.o.fail = true; assert.equal(await pick('3'), ''); assert.equal(s.sec.innerHTML, before);   // (not reached: the list and the choice stay)
    s.o.fail = false; await pick('3'); assert.equal(s.seen.cited.at(-1).y0, y - 2); assert.equal(s.n(), 10); assert.match(s.sec.innerHTML, /data-now="3"/);
    const again = await newest({ view: 'cited' }); assert.ok(!again.sec.hidden); assert.match(again.sec.innerHTML, /ART2000/); await wait();
  });
  test(dir + ' without an index 최신 논문 alone, whatever was chosen last', async () => {
    const s = await newest({ local: false, view: 'cited' }); assert.ok(s.sec.hidden && !s.news.hidden); assert.equal(s.seen.cited.length, 0);
  });
}
