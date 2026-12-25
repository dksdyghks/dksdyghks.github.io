// The list under 검색's box (app-recent.js), with the box as it is (app-head.js): what was asked lately, one list for the four
// kinds; what is kept and what is not; the names of laws while one types; the keys through both. Invented words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

const noop = () => {}, copy = (x) => structuredClone(x), text = (html) => html.replace(/<svg[^]*?<\/svg>/g, '').replace(/<[^>]*>/g, '');
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), setAttr = (n, k, v) => (v == null ? n.removeAttribute(k) : n.setAttribute(k, v));
for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  async function room({ kind = 'all', kv = {}, me = '', yes = true } = {}) {
    const ears = {}, did = [], said = [], S = { view: { kind } }, on = {};
    const node = (o = {}) => { const heard = {}, attrs = {}; return { heard, attrs, hidden: true, innerHTML: '', style: { setProperty: noop }, classList: { toggle: noop }, dataset: {}, addEventListener: (t, f) => { heard[t] = f; }, setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; }, getBoundingClientRect: () => ({ top: 98 }), querySelector: () => null, ...o }; };
    const document = { activeElement: null, addEventListener: (t, f) => { ears[t] = f; }, querySelector: () => null, querySelectorAll: () => [] };
    const box = node({ value: '', parentElement: node(), focus() { document.activeElement = box; box.heard.focus?.({}); }, blur() { if (document.activeElement === box) { document.activeElement = null; box.heard.blur?.({}); } } });
    const list = node({ querySelectorAll: () => [...list.innerHTML.matchAll(/role="option"/g)].map(() => node({ scrollIntoView: noop })) }), sec = node(), nodes = { '.names': list, '.bar .find input': box, '.content .rc-sec': sec };
    // (전체's line of questions, as wide as three of them)
    const line = { get children() { return [...sec.innerHTML.matchAll(/data-rc="([^"]*)"/g)].map((x, i) => on[x[1]] ||= { q: x[1], i }); } };
    class IntersectionObserver { constructor(told) { this.told = told; } observe(b) { this.told([{ target: b, intersectionRatio: b.i < 3 ? 1 : b.i === 3 ? .4 : 0 }]); } }
    const store = { get: async (_, k) => copy(kv[k]), put: async (_, k, v) => { kv[k] = copy(v); }, del: async (_, k) => { delete kv[k]; } }, naming = await import(new URL('naming.js', new URL(dir, import.meta.url)));
    const NAMES = ['공직선거법', '공직자윤리법', '공직자의 이해충돌 방지법'], laws = { sameLaw: (a, b) => a === b, lawNames: async (v) => NAMES.filter((n) => n.includes(v)).map((name) => ({ name })) };
    const m = await loadPart(new URL(dir, import.meta.url), ['app-recent.js', 'app-head.js'], { store, laws, research: { ME: me, PREFER: [] }, S, I: { close: '' }, esc: String, document, setAttr, paint: noop, IntersectionObserver, $: (q, el) => (el === sec && q === '.lw-v' ? (sec.innerHTML ? line : null) : (nodes[q] ||= node())), ...naming, setTimeout, clearTimeout,
      lawQ: () => S.lq || '', toast: (...x) => said.push(x), confirmBox: async (...x) => { said.push(x); return yes; } });
    m.headOn(); m.namesOn();
    // (as 검색's head has it — app-steps.js: asked, and kept because it was meant; a rest while typing only asks)
    const owner = () => ({ id: S.view.kind, hint: '', words: S.lq || '', wait: 20, names: m.names, typing: (v) => { S.lq = v; did.push('typing ' + v); }, ask: (v) => { S.lq = v; did.push('ask ' + v); m.remember(v); }, clear: noop, undo: () => S.lq || '' });
    m.boxFor(owner());
    const rows = () => (list.hidden ? null : [...list.innerHTML.matchAll(/<div class="nm-row">([^]*?)<\/div>/g)].map((x) => text(x[1])));
    const target = (d) => ({ closest: (q) => (Object.keys(d).some((k) => q.includes(`[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}]`)) ? { dataset: d } : null) });
    return { ...m, S, kv, did, said, box, list, sec, line, rows, go: (k) => { S.view.kind = k; m.boxFor(owner()); }, key: (key) => { let stopped = false; box.heard.keydown({ key, currentTarget: box, preventDefault() { stopped = true; } }); return stopped; },
      type: async (v) => { document.activeElement = box; box.value = v; box.heard.input({}); await wait(120); }, tap: async () => { box.focus(); box.heard.click({}); await wait(5); }, press: async (d) => { list.heard.click({ target: target(d) }); await wait(5); },
      open: async (q = '.law-body') => { ears.click({ target: { closest: (s) => (s.includes(q) ? {} : null) } }); await wait(5); }, away: (inside) => nodes['.app'].heard.pointerdown({ target: { closest: () => (inside ? {} : null) } }), scroll: () => nodes['.content'].heard.wheel({ target: { closest: () => null } }) };
  }
  const five = () => ({ srcRecent: ['선거구 획정', '처분성', '집회의 자유', '2013헌바322', '비례원칙'].map((q) => ({ k: 'all', q })) });

  test(dir + ' one list for the four kinds, opened by a press on the box, over an answer too; not by a caret the app sets itself', async () => {
    const r = await room({ kv: five() }); r.box.focus(); await wait(5); assert.equal(r.rows(), null);
    for (const kind of ['all', 'papers', 'cases', 'law']) { r.go(kind); r.S.lq = r.box.value = '집회의 자유'; await r.tap(); assert.deepEqual(r.rows(), five().srcRecent.map((x) => x.q), kind); }
    assert.match(text(r.list.innerHTML), /^최근 검색모두 지우기/); assert.equal(r.box.attrs['aria-expanded'], 'true');
    const none = await room(); await none.tap(); assert.equal(none.rows(), null, 'nothing asked yet: no empty list');
  });
  test(dir + ' at most eight are shown and twenty kept, each once, the last asked first', async () => {
    const r = await room(); for (let i = 0; i < 24; i++) await r.remember('낱말 ' + i); await r.remember('낱말 20');
    assert.equal(r.kv.srcRecent.length, 20); await r.tap(); assert.deepEqual(r.rows(), [20, 23, 22, 21, 19, 18, 17, 16].map((i) => '낱말 ' + i));
  });
  test(dir + ' a question is kept when it is meant: Enter, a line of the list pressed, a result of it opened; never by a rest while typing', async () => {
    const r = await room({ kind: 'law' }), kept = () => (r.kv.srcRecent || []).map((x) => x.q);
    await r.type('가'); await r.type('가나'); await r.type('가나다'); assert.deepEqual([r.did.at(-1), kept()], ['typing 가나다', []]);
    r.key('Enter'); await wait(5); assert.deepEqual(kept(), ['가나다']);
    await r.type('공직'); await r.press({ rc: '공직선거법' }); assert.deepEqual([r.did.at(-1), r.box.value, r.rows(), kept()], ['ask 공직선거법', '공직선거법', null, ['공직선거법', '가나다']]);
    await r.type('집회'); await r.open('.other'); assert.equal(kept().length, 2); await r.open(); assert.deepEqual(kept(), ['집회', '공직선거법', '가나다']);
  });
  test(dir + ' while typing: up to three questions of before that hold the letters, then the names of laws; a name asked before stands once', async () => {
    const r = await room({ kind: 'law', kv: { srcRecent: ['공직선거법', '공직선거법 제93조', '공직자 재산', '처분성', '공 직 기강'].map((q) => ({ k: 'all', q })) } });
    await r.type('공직'); assert.deepEqual(r.rows(), ['공직선거법', '공직선거법 제93조', '공직자 재산'], 'the names that hold it are in the list under the box: 법령'); assert.doesNotMatch(r.list.innerHTML, /최근 검색<\/h2>/); assert.match(r.list.innerHTML, /<b>공직<\/b>선거법/);
    r.go('all'); await r.type('공직'); assert.deepEqual(r.rows(), ['공직선거법', '공직선거법 제93조', '공직자 재산'], 'a law is named elsewhere only when the word ends as one does');
    await r.type('윤리법'); assert.deepEqual(r.rows(), ['공직자윤리법']);
    await r.type('없는말'); assert.equal(r.rows(), null);
  });
  test(dir + ' the keys: ↓ opens the list and goes down it, ↑ comes back to the box, Enter asks the line, Esc closes the list alone', async () => {
    const r = await room({ kv: five() }), on = () => r.box.attrs['aria-activedescendant'];
    r.box.focus(); assert.equal(r.key('ArrowDown'), true); await wait(5); assert.deepEqual([r.rows().length, on()], [5, undefined]);
    r.key('ArrowDown'); r.key('ArrowDown'); assert.equal(on(), 'nm-1'); r.key('ArrowUp'); r.key('ArrowUp'); assert.equal(on(), undefined); r.key('ArrowUp'); assert.equal(on(), 'nm-4'); r.key('ArrowDown'); assert.equal(on(), undefined);
    r.key('ArrowDown'); r.key('Enter'); assert.deepEqual([r.did, r.rows()], [['ask 선거구 획정'], null]);
    await r.tap(); assert.equal(r.key('Escape'), true); assert.deepEqual([r.rows(), r.box.value], [null, '선거구 획정']);
  });
  test(dir + ' it goes with a press elsewhere, a scroll of the page and another kind, and stays while its own lines are pressed', async () => {
    const r = await room({ kv: five() });
    await r.tap(); r.away(true); assert.equal(r.rows().length, 5); r.away(false); assert.equal(r.rows(), null);
    await r.tap(); r.scroll(); assert.equal(r.rows(), null); await r.tap(); r.go('law'); assert.equal(r.rows(), null);
    let stopped = false; r.list.heard.mousedown({ preventDefault() { stopped = true; } }); assert.ok(stopped, 'the caret, and a phone’s keyboard, stay');
  });
  test(dir + ' × forgets one and 모두 지우기 all, after a question; 되돌리기 puts them back after what was asked since', async () => {
    const r = await room({ kv: five() }), kept = () => r.kv.srcRecent.map((x) => x.q), was = five().srcRecent.map((x) => x.q); await r.tap();
    await r.press({ rcDel: '처분성' }); assert.deepEqual([kept(), r.rows().length, r.did], [was.filter((q) => q !== '처분성'), 4, []]); await r.remember('새 물음');
    r.said.at(-1)[2].fn(); assert.deepEqual(kept(), ['새 물음', ...was]);
    await r.press({ rcClear: '' }); assert.deepEqual([kept(), r.rows(), r.said.at(-2)[0]], [[], null, '최근 검색 모두 지우기']); r.said.at(-1)[2].fn(); assert.equal(kept().length, 6);
    const no = await room({ kv: five(), yes: false }); await no.tap(); await no.press({ rcClear: '' }); assert.equal(no.kv.srcRecent.length, 5);
  });
  test(dir + ' the lists of before are taken over once: in order, each question once', async () => {
    const kv = { srcRecent: [{ k: 'papers', q: '비례원칙' }, { k: 'law', q: '형법' }, { k: 'cases', q: '비례원칙' }], caseRecent: ['2016헌나1'], lawRecent: ['형법', '헌법 제1조'] }, r = await room({ kv }); await r.loadRecent(); await wait(5);
    assert.deepEqual([Object.keys(kv), kv.srcRecent.map((x) => x.q)], [['srcRecent'], ['비례원칙', '형법', '2016헌나1', '헌법 제1조']]); await r.tap(); assert.equal(r.rows().length, 4);
  });
  test(dir + ' in 논문 the owner’s own name comes first while nothing is typed, once, and cannot be forgotten', async () => {
    const r = await room({ kind: 'papers', me: '홍길동', kv: { srcRecent: [{ k: 'papers', q: '처분성' }, { k: 'papers', q: '홍길동' }] } }); await r.tap();
    assert.deepEqual(r.rows(), ['홍길동', '처분성']); assert.doesNotMatch(r.list.innerHTML, /data-rc-del="홍길동"/); r.go('law'); await r.tap(); assert.deepEqual(r.rows(), ['처분성', '홍길동']);
  });
  test(dir + ' 전체’s first screen has the last of them in one line; what the line cuts off is not there for a finger or the keys; nothing when none was asked', async () => {
    const r = await room({ kv: { srcRecent: Array.from({ length: 9 }, (_, i) => ({ k: 'all', q: '물음 ' + i })) } }); await r.loadRecent(); r.recentInto(r.sec);
    assert.deepEqual(r.line.children.map((b) => [b.q, b.inert]), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['물음 ' + i, i > 2])); assert.match(text(r.sec.innerHTML), /^최근 검색물음 0/); assert.doesNotMatch(r.sec.innerHTML, /data-rc-del|data-rc-clear/);
    await r.remember('새 물음'); assert.equal(r.line.children[0].q, '새 물음', 'drawn again where it stands');
    const none = await room(); await none.loadRecent(); none.recentInto(none.sec); assert.equal(none.sec.innerHTML, '');
  });
}
