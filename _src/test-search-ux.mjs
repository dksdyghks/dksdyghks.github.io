// 검색 다음 단계 (UX 5종) 중 이 브랜치가 바꾼 것: 전체의 정확 검색(사건번호·조문)에서 논문은 접혀 있다가 보기로 묻고 결과가 하나 이하면
// 모두 보기가 숨는 것, 논문의 내 책장만, 건수의 '+'와 0건인 자료원, 법령 화면의 ↑ ↓ 과 Esc. 0224 (PR #1 이 지울 낡은 사본)는 돌지 않는다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { loadPart, loadShelf } from './lib-module-harness.mjs';
import { device, indexOf } from './lib-kciq.mjs';
import * as papersLib from './site/shelf/papers.js';
import * as naming from './site/shelf/naming.js';
import * as paperonly from './site/shelf/paperonly.js';
import * as terms from './site/shelf/terms.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const dirUrl = (d) => new URL(String(d).replace(/\/?$/, '/'), import.meta.url);
const shelf = dirUrl('site/shelf');
const DIRS = ['site/shelf', '../1502', '../0608', '../r'].filter((d) => existsSync(new URL(d, import.meta.url)));
const quiet = { add() {}, remove() {}, toggle() {}, contains: () => false };

for (const dir of DIRS) {
  const at = new URL(dir, import.meta.url);
  const [real, cases, t, nm, kq] = await Promise.all(['laws', 'cases', 'terms', 'naming', 'kciq'].map((k) => import(`./${dir}/${k}.js`)));
  const KNOWN = new Set(['가상진흥법']);
  const lawsOf = (more) => ({ ...real, lawKey: () => '', lawOf: async (q) => (KNOWN.has(String(q).replace(/\s/g, '')) ? { name: String(q) } : null), ...more });
  const screens = (env = {}, opts = {}) => loadShelf(at, ['app-law-screens.js', 'app-find-all.js'], {
    setTimeout: (f, ms) => setTimeout(f, ms / 10), cases, naming: nm, terms: t, kciq: kq, precq: { words: () => [] }, hjq: { decision: async () => null }, laws: lawsOf(),
    el: (tag, cls, html = '') => ({ html, children: [], pick() {} }), api: { isOffline: () => false }, history: { state: null, replaceState(s) { this.state = s; } },
    navNow: () => ({ q: 1 }), sameNav: (a, b) => !!a && a.q === b.q, setText: (x, text) => { x.textContent = text; }, setAttr() {}, $: (q, x) => x?.querySelector(q) ?? null, paperLinks() {}, noIndex: () => false, roomy: () => false, boxWait() {}, isStep: () => false, worded: (q) => /[\p{L}\p{N}]/u.test(q), ...env,
  }, opts);
  // 전체 with its three sections played (as a case number's, an article's or a word's answer comes), and the slot's state, fold and 모두 보기 recorded
  const allOf = async (typed, rows) => {
    const asked = [], states = [], fold = {}, secs = [];
    const sec = (k) => { const at = { hidden: false }, all = { dataset: { of: k }, hidden: false }, node = { dataset: { sec: k }, isConnected: true, classList: quiet, insertAdjacentHTML() {}, getBoundingClientRect: () => ({ height: 9, top: 0, bottom: 9 }), querySelector: (q) => (q === '.ask-again' ? null : { '.law-list': at, '.of-all': all }[q] || { textContent: '' }) }; return { node, all }; };
    const box = { classList: { add() {}, toggle() {} }, addEventListener() {}, set innerHTML(h) { for (const m of h.matchAll(/data-sec="(\w+)"/g)) secs.push(sec(m[1])); }, get children() { return secs.map((x) => x.node); } };
    const play = (k) => async (at, q, o) => { asked.push([k, q]); const r = await rows[k](q, o); if (r.note != null) return r; return { n: r, label: '', note: '', ...(k === 'papers' ? { fixed: null } : {}) }; };
    const { allView } = await screens({ paperRef: () => null, paperLinkText: () => '', elsewhereRow: () => '', $: (q, x) => (x ? x.querySelector(q) : { getBoundingClientRect: () => ({ top: 0, bottom: 900 }) }), srcGo() {} }, {
      replace: { papersInto: play('papers'), casesInto: play('cases'), lawsInto: play('law'), slotState: (x, n, note) => states.push([x.dataset.sec, n, note]), slotAgain() {}, slotFold: (x, label, open) => { states.push(x.dataset.sec + ' 보기'); if (open) fold[x.dataset.sec] = open; }, keepAnchor: (c, f) => f() },
      expose: ['allView'],
    });
    await allView(box, typed, () => true, () => {}); await wait(120);
    const of = (k) => ({ asked: asked.filter((x) => x[0] === k).map((x) => x[1]), all: secs.find((x) => x.node.dataset.sec === k)?.all, states: states.filter((x) => String(x[0] || x).startsWith(k) || new RegExp('^' + k + ' ').test(x)).map((x) => (Array.isArray(x) ? x[1] : x)) });
    const tap = async (k) => { fold[k](); await wait(80); };
    return { asked: (k) => asked.some((x) => x[0] === k), of, tap, fold };
  };
  test(dir + ' 전체: a case number asks 판례 at once; 논문 stands folded, not 검색 중, until its 보기 — and 모두 보기 is hidden for one result or none', async () => {
    const r = await allOf('2026헌마1247', { cases: () => 1, law: () => 0, papers: () => 5 });
    assert.deepEqual([r.asked('cases'), r.asked('law'), r.asked('papers')], [true, true, false], 'papers are not asked over the answer');
    assert.deepEqual(r.of('papers').states, [1, 'papers 보기'], 'one quiet line: no 검색 중');
    assert.equal(r.of('cases').all.hidden, true, 'one result: nothing more in 판례');
    assert.equal(r.of('law').all.hidden, true, 'none in 법령');
    await r.tap('papers');
    assert.equal(r.asked('papers'), true);
    assert.deepEqual(r.of('papers').states, [1, 'papers 보기', 5]);
    assert.equal(r.of('papers').all.hidden, false, 'five: 모두 보기 as before');
  });
  test(dir + ' 전체 asked an article: 법령 first (one result: no 모두 보기), its papers folded; a word alone asks papers at once, 모두 보기 only above one', async () => {
    const a = await allOf('가상진흥법 제3조', { law: () => 1, cases: () => 3, papers: () => 5 });
    assert.deepEqual([a.asked('law'), a.asked('cases'), a.asked('papers')], [true, true, false]);
    assert.deepEqual([a.of('law').all.hidden, a.of('cases').all.hidden, a.of('papers').states], [true, false, [1, 'papers 보기']]);
    await a.tap('papers'); assert.equal(a.asked('papers'), true);
    const w = await allOf('가상의 말', { papers: () => 1, cases: () => 2, law: () => 0 });
    assert.deepEqual([w.asked('papers'), w.of('papers').states.length, w.of('papers').all.hidden, w.of('cases').all.hidden], [true, 1, true, false]);
  });
  test(dir + ' the box says the keys it takes (Ctrl+K · /)', () => {
    assert.match(readFileSync(new URL('app-shell.js', dirUrl(dir)), 'utf8'), /title="검색 · Ctrl\+K · \/"/);
  });
}

/* ---------- 논문: 내 책장만 (pfind.view's mine narrowing, the bar's toggle and the count) ---------- */
const row = (n, title, o = {}) => [`ART9000${String(n).padStart(5, '0')}`, '', o.j ?? 0, o.ym || '202401', o.v ?? '1', o.i ?? '1', o.fp ?? '', o.lp ?? '', '0', o.c ?? '0', o.doi || '', o.a ?? '홍길동', title, o.ab || '', o.kw || ''];
async function searching({ rows = [] } = {}) {
  const files = indexOf(rows, { journals: [['공법연구', '한국공법학회', rows.length]] });
  const kciq = await loadPart(shelf, 'kciq.js', { ...device(files).env, paperonly });
  const api = { kciSearch: async () => '<MetaData><outputData><result><total>0</total></result></outputData></MetaData>', sourceDown: () => false, markSource() {}, isOffline: () => false, nanet: async () => ({ result: [{ totalCount: 0, searchList: [] }] }) };
  const lib = await loadPart(shelf, 'papers.js', { api, naming });
  const pfind = await loadPart(shelf, 'pfind.js', { api, papers: lib, kciq, naming, terms, paperonly });
  return { pfind, kciq };
}

test('a statute asked in any form finds the papers citing it: 5조 = 제5조 = 제 5 조, and an abbreviation asks its whole name (국배법 → 국가배상법)', async () => {
  const rows = [row(1, '손해배상의 범위', { ab: '국가배상법 제5조에 따른 손해배상을 청구하였다.' }), row(2, '다른 글', { ab: '민법 제750조의 불법행위이다.' })];
  const { kciq } = await searching({ rows });
  const of = async (q) => (await kciq.search(q, { size: 9 })).rows.map((r) => r.t);
  for (const q of ['국가배상법 제5조', '국가배상법 5조', '국가배상법 제 5 조', '국가배상법5조', '국배법 5조', '5조', '제5조', '제 5 조']) assert.deepEqual(await of(q), ['손해배상의 범위'], q);
  assert.deepEqual(await of('민법 제750조'), ['다른 글']); assert.deepEqual(await of('민법 제5조'), []);
});

test('내 책장만: pfind.view keeps only what the shelf says it has, counts what it kept, and is another answer for another shelf', async () => {
  const { pfind } = await searching({ rows: [row(1, '헌법의 원리'), row(2, '헌법과 국가'), row(3, '헌법의 한계')] });
  const mine = { tag: 'shelf-1', got: (r) => r.t === '헌법의 한계' };
  const f = pfind.feed('헌법', 'ARTICLE');
  const v = pfind.view(f, 'rel', '', [], { mine });
  v.start(); await v.settle(4000);
  assert.deepEqual(v.next(9).map((r) => r.t), ['헌법의 한계']);
  assert.equal(v.countLine(), '1편', 'the index said three: narrowed, only what was kept is counted');
  assert.equal(pfind.view(f, 'rel', '', [], { mine }), v, 'the same shelf is the same view');
  assert.notEqual(pfind.view(f, 'rel', '', [], { mine: { ...mine, tag: 'shelf-2' } }), v, 'a shelf that changed is another');
  const wide = pfind.view(f, 'rel', '', [], {});
  wide.start(); await wide.settle(4000);
  assert.deepEqual([wide.next(9).length, wide.countLine()], [3, '3편']);
});

test('내 책장만: the bar has its toggle beside 원문 있는 것만, only for papers; the question keeps it, and 초기화 lets it go', async () => {
  const open = { also: new Set(), not: new Set() };
  const S = { pq: '헌법', pk: 'ARTICLE', ks: 'rel', nar: { q: '헌법' }, index: { files: [] } };
  const part = await loadShelf(shelf, 'app-papers-find.js', {
    papers: papersLib, S, openIds: () => open, paperLinks: async () => {}, shelfTitles: () => new Map(), matchingFile: () => ({}),
    narrowedTo: () => (S.nar && S.nar.q === (S.pq || '').trim() ? S.nar : {}), isNarrow: () => false, navNow: () => ({}),
    pfind: { NAMES: { nanet: '국회도서관', idx: '모아 둔 논문', kci: 'KCI' }, refused: () => false },
  }, { expose: ['ppBarHtml', 'ppNarrowed', 'ppPick', 'ppScope', 'ppScopeTitle', 'mineIds', 'paperKey'], replace: { ppGo() {} } });
  const bar = part.ppBarHtml('rel', true, 'ARTICLE', false, {}), on = part.ppBarHtml('rel', true, 'ARTICLE', false, { mine: true });
  assert.match(bar, /data-nk="mine"[^>]*aria-pressed="false"/); assert.match(on, /data-nk="mine"[^>]*aria-pressed="true"/);
  assert.doesNotMatch(part.ppBarHtml('rel', true, 'BOOK', false, { mine: true }), /data-nk="mine"/);
  assert.match(part.ppBarHtml('rel', true, 'ARTICLE', true, { mine: true }), /^<div class="pp-bar"><div class="pp-sort"/);
  assert.match(part.ppBarHtml('rel', true, 'ARTICLE', true, {}), /^<div class="pp-bar" hidden>/);
  // (asked with the narrowing: an object the view can ask, with its own tag; not for a book)
  const o = await part.ppNarrowed('ARTICLE', { mine: true });
  assert.equal(typeof o.mine.got, 'function'); assert.equal(o.mine.got({ t: '헌법의 한계' }), true);
  assert.deepEqual(await part.ppNarrowed('BOOK', { mine: true }), {}); assert.deepEqual(await part.ppNarrowed('ARTICLE', {}), {});
  assert.equal(part.mineIds().tag, o.mine.tag, 'one shelf, one tag');
  // (the question keeps it: its own history place, and a key of its own)
  assert.notEqual(part.paperKey(), (() => { S.nar = { q: '헌법', mine: true }; return part.paperKey(); })());
  assert.equal(S.nar.mine, true);
  const btn = (nk) => ({ dataset: { nk }, on: false, pressed: null, closest: (q) => (q === '[data-nk]' ? btnRef : null) });
  let btnRef = btn('mine'); btnRef.classList = { toggle: (c, v) => { btnRef.on = v; } }; btnRef.setAttribute = (k, v) => { btnRef[k] = v; };
  assert.equal(part.ppPick(btnRef, null), true); assert.equal(S.nar.mine, false); assert.equal(btnRef.on, false);
  assert.equal(part.ppPick(btnRef, null), true); assert.equal(S.nar.mine, true);
  btnRef = btn('reset'); btnRef.classList = { toggle() {} }; btnRef.setAttribute = () => {}; S.nar = { q: '헌법', mine: true, years: '5', open: true };
  assert.equal(part.ppPick(btnRef, null), true); assert.deepEqual([S.nar.mine, S.nar.years, S.nar.open], [false, '', false]);
});

test('a source that answered with none is left out of the line, named with its count on the line\'s hover', async () => {
  const { ppScope, ppScopeTitle } = await loadShelf(shelf, 'app-papers-find.js', { S: { ks: 'rel' }, isNarrow: () => false, navNow: () => ({}), pfind: { refused: () => false, NAMES: { idx: '모아 둔 논문', nanet: '국회도서관', kci: 'KCI' } } }, { expose: ['ppScope', 'ppScopeTitle'] });
  const v = (by) => ({ f: {}, srcs: Object.entries(by).map(([base, x]) => ({ base, ...x })), state: (b) => by[b] });
  assert.equal(ppScope(v({ nanet: { state: 'ok', total: 0 }, idx: { state: 'ok', total: 0 }, kci: { state: 'ok', total: 0 } }), new Set()), '');
  assert.equal(ppScope(v({ nanet: { state: 'ok', total: 12 }, idx: { state: 'ok', total: 0 }, kci: { state: 'ok', total: 0 } }), new Set()), '국회도서관');
  assert.equal(ppScope(v({ nanet: { state: 'ok', total: 12 }, idx: { state: 'ok', total: 3 }, kci: { state: 'ok', total: 0 } }), new Set()), '국회도서관 · 모아 둔 논문');
  assert.equal(ppScopeTitle(v({ nanet: { state: 'ok', total: 12 }, idx: { state: 'ok', total: 3 }, kci: { state: 'ok', total: 0 } })), '국회도서관 12편 · 모아 둔 논문 3편 · KCI 0편');
  assert.equal(ppScope(v({ nanet: { state: 'busy' }, idx: { state: 'ok', total: 0 }, kci: { state: 'ok', total: 0 } }), new Set()), '더 검색 중');
  assert.equal(ppScope(v({ nanet: { state: 'none' }, idx: { state: 'none' }, kci: { state: 'none' } }), new Set()), '자료원에 연결하지 못했습니다');
});

test('the count says N편+ when there may be more, the same mark 전체\'s 법령 count uses', async () => {
  const src = readFileSync(new URL('app-find-all.js', shelf), 'utf8');
  assert.match(src, /names\.length >= 30 \? '30개\+' : `\$\{n\}개`/); assert.doesNotMatch(src, /넘게/);
  const pf = readFileSync(new URL('pfind.js', shelf), 'utf8');
  assert.match(pf, /편\$\{k\.more \? '\+' : ''\}/); assert.doesNotMatch(pf, /편\$\{k\.more \? ' 이상'/);
});

/* ---------- the keys: ↑ ↓ on 법령's list, Esc on an answer (app-beside.js) ---------- */
for (const dir of DIRS) {
  const at = new URL(dir, import.meta.url);
  // a list of eight lines, 100 px each, under a bar of 68 (as test-beside plays it); names: what the row is in the list
  async function room({ kind = 'law', names = ['.lrow'] } = {}) {
    const did = [], heard = {};
    let top = 0;
    const document = { body: { closest: () => null, append() {} }, activeElement: null, addEventListener: (t, f) => { heard[t] = f; }, querySelector: () => null, querySelectorAll: (q) => (q === '.content .pp-row' ? rows : []) };
    document.activeElement = document.body;
    const lines = () => rows, slot = { querySelectorAll: lines }, is = (el, q) => q.split(', ').some((x) => el.names.some((n) => x.endsWith(n)));
    const content = { offsetWidth: 1200, clientWidth: 1200, get scrollTop() { return top; }, set scrollTop(y) { top = Math.max(0, y); }, querySelectorAll: lines, getBoundingClientRect: () => ({ top: 68 }) };
    const box = { names: ['input'], offsetParent: {}, closest(q) { return is(this, q) ? this : null; }, focus() { document.activeElement = box; }, select: () => did.push('box') };
    const findX = { click: () => did.push('clear') };
    const rows = [];
    for (let i = 0; i < 8; i++) {
      const on = new Set(), r = { names, dataset: { kci: 'ART' + i }, offsetParent: {}, isConnected: true, classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)) }, setAttribute() {}, removeAttribute() {}, matches: (q) => is(r, q), closest: (q) => (q === '.of-res > .slot' ? slot : is(r, q) ? r : null), scrollIntoView() {}, focus() { document.activeElement = r; }, getBoundingClientRect: () => ({ top: 68 + i * 100 - top }) };
      rows.push(r);
    }
    const S = { view: { kind }, readerId: '' };
    const $ = (q, w) => w ? w.querySelector(q) : ({ '.bar .find input': box, '.content': content, '.content .law-cols': {}, '.content .pp-row': rows[0], '.bar .find-x': findX, '.main': { clientWidth: 1536 } })[q] || (q.startsWith('body > .sheet-wrap') ? null : null);
    const part = await loadPart(at, ['app-beside.js', 'app-head.js'], { S, $, document, innerWidth: 1536, innerHeight: 730, lockShown: false, setTimeout, clearTimeout, addEventListener: (t, f) => { heard[t] = f; }, MutationObserver: class { observe() {} disconnect() {} }, ResizeObserver: class { observe() {} disconnect() {} }, closeSheet() {} });
    const key = (k, more = {}) => { const e = { key: k, code: '', target: document.activeElement, preventDefault() { e.defaultPrevented = true; }, ...more }; heard.keydown(e); return !!e.defaultPrevented; };
    return { ...part, S, did, document, key, rows, box };
  }
  test(dir + ' 법령: ↑ ↓ walk the article\'s rows (and 더 보기), Enter is left to the row itself; Esc lets the question go, as × does', async () => {
    const r = await room({ kind: 'law' });
    assert.equal(r.key('ArrowDown'), true); assert.equal(r.document.activeElement, r.rows[0]);
    r.key('ArrowDown'); assert.equal(r.document.activeElement, r.rows[1]);
    r.key('ArrowUp'); assert.equal(r.document.activeElement, r.rows[0]);
    assert.equal(r.key('Enter'), false, 'a law row is a button of its own: the browser presses it'); assert.deepEqual(r.did, []);
    r.document.activeElement = r.document.body;
    r.S.view.kind = 'law'; r.S.lq = '가상법 제3조'; assert.equal(r.key('Escape'), true); assert.equal(r.did.at(-1), 'clear');
    r.S.lq = ''; assert.equal(r.key('Escape'), false, 'nothing asked: nothing let go');
    r.S.view.kind = 'all'; r.S.aq = '헌법 제10조'; assert.equal(r.key('Escape'), true); assert.equal(r.did.at(-1), 'clear');
    r.S.view.kind = 'papers'; r.S.pq = '헌법'; r.S.pjv = ''; assert.equal(r.key('Escape'), true); assert.equal(r.did.at(-1), 'clear');
    r.S.pjv = '원문 그대로'; assert.equal(r.key('Escape'), false, 'a question read as typed is its own: no first screen to go back to');
    r.S.pjv = ''; r.S.view.kind = 'cases'; r.S.cq = '국가배상'; assert.equal(r.key('Escape'), true); assert.equal(r.did.at(-1), 'clear');
    r.S.view.kind = 'home'; assert.equal(r.key('Escape'), false);
    r.S.view.kind = 'all'; r.S.aq = '헌법'; r.S.select = { x: 1 }; assert.equal(r.key('Escape'), false, 'a sheet open takes its own Esc');
    r.S.select = null; r.document.activeElement = r.box; assert.equal(r.key('Escape', { target: r.box }), false, 'in the box: Esc is still the box\'s');
  });
}
