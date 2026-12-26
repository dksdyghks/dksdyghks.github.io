// a paper read beside its list on a wide screen, and the keys of a PC in 검색: what is asked for, what is opened, what stays put
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  // a list of eight papers, 100 px each, under a bar of 68; the narrower list a panel leaves makes each row 40 px taller
  async function room({ width = 1536, kind = 'papers', end = false } = {}) {
    const did = [], heard = {}, rows = [], wide = { room: width };
    let panel = null, sheet = null, top = 0, inner = false;
    const tall = () => (panel ? 140 : 100);
    const document = { body: { closest: () => null, append: (w) => { panel = null; sheet = w; did.push('over the page'); } }, activeElement: null, addEventListener: (t, f) => { heard[t] = f; }, querySelector: () => null,
      querySelectorAll: (q) => (q === '.content .pp-row' ? rows : []) };
    document.activeElement = document.body;
    const lines = () => [...rows, ...(more ? [more] : [])], slot = { querySelectorAll: lines }, is = (el, q) => q.split(', ').some((x) => el.names.some((n) => x.endsWith(n)));
    const content = { offsetWidth: 1200, clientWidth: 1200, get scrollTop() { return top; }, set scrollTop(y) { top = Math.max(0, y); }, querySelectorAll: lines, getBoundingClientRect: () => ({ top: 68 }) };
    const more = end ? { names: ['button.more)', '.law-cols'], offsetParent: {}, matches: () => false, closest: (q) => (q === '.of-res > .slot' ? slot : is(more, q) ? more : null), scrollIntoView() {}, focus() { document.activeElement = more; }, getBoundingClientRect: () => ({ top: 68 + 8 * tall() - top }) } : null;
    const box = { names: ['input'], offsetParent: {}, closest(q) { return is(this, q) ? this : null; }, focus() { document.activeElement = box; }, select: () => did.push('box') };
    for (let i = 0; i < 8; i++) {
      const on = new Set(), r = { names: ['.pp-row', '.lrow'], dataset: { kci: 'ART' + i }, offsetParent: {}, isConnected: true, on, classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)) }, setAttribute() {}, removeAttribute() {},
        matches: (q) => is(r, q), closest: (q) => (q === '.of-res > .slot' ? slot : is(r, q) ? r : null), scrollIntoView() {}, animate: () => did.push('lit ' + i), focus() { document.activeElement = r; },
        getBoundingClientRect: () => ({ top: 68 + i * tall() - top }),
        click() { let gone = false; heard.click({ target: r, stopPropagation() { gone = true; } }); if (gone) return; did.push('paper ' + i); inner = false; part.steady(() => { if (part.canBeside()) part.besideIn({ isConnected: true, classList: { add() {}, remove() {} }, matches: () => !!panel, style: { setProperty() {} }, querySelector: (q) => (q === '.sheet' ? { scrollTop: 40, querySelectorAll: () => [], setAttribute() {}, removeAttribute() {} } : q.startsWith('.paper-sheet') ? (inner ? null : {}) : q === '.btn.primary' ? { click: () => did.push('original ' + i) } : null) }); }); } };
      rows.push(r);
    }
    const S = { view: { kind }, readerId: '' }, $ = (q, w) => w ? w.querySelector(q) : ({ '.main > .sheet-wrap': panel, '.sheet-wrap': panel || sheet, '.bar .find input': box, '.content': content, '.content .law-cols': {}, '.content .pp-row': rows[0], '.main': { get clientWidth() { return wide.room; }, append: (w) => { panel = w; sheet = null; } } })[q] || (q.startsWith('body > .sheet-wrap') ? sheet : null);
    const part = await loadPart(new URL(dir, import.meta.url), ['app-beside.js', 'app-head.js'], { S, $, document, innerWidth: width, ResizeObserver: class { constructor(f) { wide.turn = () => f([], this); } observe() {} disconnect() { wide.turn = null; } }, closeSheet: () => { did.push('closed'); panel = null; }, innerHeight: 730, lockShown: false, setTimeout, clearTimeout, addEventListener: (t, f) => { heard[t] = f; }, MutationObserver: class { observe() {} disconnect() {} } });
    const key = (k, more = {}) => { const e = { key: k, code: '', target: document.activeElement, preventDefault() { e.defaultPrevented = true; }, ...more }; heard.keydown(e); return !!e.defaultPrevented; };
    return { ...part, S, did, wide, more, heard, goIn: () => { inner = true; }, rows, box, content, document, key, marked: () => rows.flatMap((r, i) => (r.on.has('is-on') ? [i] : [])), y: (i) => rows[i].getBoundingClientRect().top, shut: () => part.steady(() => { panel = null; }), uncover: () => { sheet = null; } };
  }
  test(dir + ' ↓ held down asks for the paper it rests on alone; Enter opens that one, and a press on it again asks nothing', async () => {
    const r = await room();
    for (let i = 0; i < 5; i++) assert.equal(r.key('ArrowDown'), true);
    assert.equal(r.document.activeElement, r.rows[4]); assert.deepEqual(r.did, []);
    await wait(260); assert.deepEqual([r.did, r.marked()], [['paper 4'], [4]]);
    r.rows[4].click(); assert.deepEqual(r.did, ['paper 4']);
    assert.equal(r.key('Enter'), true); assert.deepEqual(r.did, ['paper 4', 'original 4']);
    r.key('Enter', { repeat: true }); assert.equal(r.did.length, 2, 'Enter held down opens it once');
    r.key('ArrowUp'); assert.deepEqual(r.marked(), [3]);
    r.key('Enter'); assert.deepEqual(r.did.slice(2), ['paper 3', 'original 3'], 'no wait for the panel');
    await wait(260); assert.equal(r.did.length, 4);
    r.shut(); assert.deepEqual(r.marked(), []); assert.equal(r.key('Enter'), false, 'closed: the row opens its paper itself');
  });
  test(dir + ' the row pressed stays under the pointer when the paper opens beside it, when another takes its place, when it closes', async () => {
    const r = await room(); r.content.scrollTop = 300;
    const y = r.y(5); r.rows[5].click(); assert.equal(r.y(5), y);
    const z = r.y(6); r.rows[6].click(); assert.equal(r.y(6), z); r.shut(); assert.equal(r.y(6), z);
  });
  test(dir + ' back at the list from what a row opened — its sheet closed, its original\'s tab left — that row is lit, once, where it can be seen', async () => {
    const r = await room({ width: 820 }), lit = (f) => { r.did.length = 0; f(); return r.did.filter((x) => x.startsWith('lit')); }, back = () => { r.document.hidden = false; r.heard.visibilitychange?.(); };
    assert.deepEqual(lit(back), [], 'nothing pressed yet');
    r.rows[2].click(); r.document.hidden = true; assert.deepEqual([lit(() => r.heard.visibilitychange?.()), lit(back), lit(back)], [[], ['lit 2'], []]);
    r.rows[3].click(); r.document.body.append({}); assert.deepEqual(lit(back), [], 'a sheet still over the list');
    r.content.scrollTop = 5000; r.uncover(); assert.deepEqual(lit(back), [], 'scrolled away from');
    const mark = {closest: (q) => (/pp-fav/.test(q) ? mark : /lrow/.test(q) ? r.rows[4] : null)}; r.content.scrollTop = 0; r.rows[3].click(); lit(back); r.heard.click({target: mark, stopPropagation() {}}); assert.deepEqual(lit(back), [], 'its bookmark opens nothing');
  });
  test(dir + ' the marked row answers for its own paper: after going on inside the panel a press, or Enter, brings it back', async () => {
    const r = await room(); r.rows[2].click(); r.goIn();
    r.rows[2].click(); assert.deepEqual(r.did, ['paper 2', 'paper 2']);
    r.goIn(); r.rows[2].focus(); r.key('Enter'); assert.deepEqual(r.did.slice(2), ['paper 2', 'original 2']);
    r.document.activeElement = r.document.body; r.key('Enter'); assert.equal(r.did.at(-1), 'original 2', 'Safari: a pressed row has no focus');
    assert.equal(r.did.length, 5); r.goIn(); r.key('Enter'); assert.equal(r.did.length, 5);
  });
  test(dir + ' closed while the keys had just moved on, the panel stays closed; ↓ then goes on from that row', async () => {
    const r = await room(); r.rows[1].click(); r.rows[1].focus(); r.key('ArrowDown'); r.shut();
    await wait(260); assert.deepEqual([r.did, r.marked()], [['paper 1'], []]);
    r.document.activeElement = r.document.body; r.key('ArrowDown'); assert.equal(r.document.activeElement, r.rows[3]);
  });
  test(dir + ' a judgment pressed while a paper is open stays where it was pressed; 더 보기 ends the list for the keys', async () => {
    const r = await room({ kind: 'all', end: true }); r.rows[0].click(); r.content.scrollTop = 300;
    const y = r.y(4); r.heard.click({ target: { closest: (q) => (q === '.content .lrow' ? r.rows[4] : null) } }); r.shut(); assert.equal(r.y(4), y);
    r.rows[7].focus(); r.key('ArrowDown'); assert.equal(r.document.activeElement, r.more); assert.equal(r.key('ArrowDown'), true);
    r.key('ArrowUp'); assert.equal(r.document.activeElement, r.rows[7]);
    r.key('ArrowUp'); r.more.focus(); r.content.scrollTop = 0; r.key('ArrowDown'); assert.equal(r.document.activeElement, r.rows[7], 'more rows came above it: on from the row before');
  });
  test(dir + ' the room decides, not the window: under 930 a paper beside is a sheet over the page in a narrow window, and closed where 원고 has taken the room', async () => {
    const r = await room({ width: 1020 }); r.rows[2].click(); r.wide.turn(); assert.ok(r.beside(), 'there is room'); r.wide.room = 480; r.wide.turn(); assert.deepEqual([r.did.at(-1), r.beside(), r.canBeside()], ['closed', null, false]);
    const n = await room({ width: 980 }); n.rows[2].click(); n.wide.room = 820; n.wide.turn(); assert.deepEqual([n.did.at(-1), n.beside()], ['over the page', null]);
    n.document.activeElement = n.document.body; for (const k of ['ArrowDown', '/', 'Enter']) assert.equal(n.key(k), false, 'no key acts in the list it covers');
  });
  test(dir + ' a decision in the list\'s place: the arrows leave the list under it alone; turned upright it is a window, turned back a page, at the line read', async () => {
    const r = await room({ width: 1180 }), at = new Set(); let top = 3000;
    // (its text is as long again in the window: the paragraph read begins at 2000, 4000 there)
    const long = () => (at.has('page') ? 1 : 2), para = { getBoundingClientRect: () => ({ top: 2000 * long() - top, height: 4000 * long(), bottom: 6000 * long() - top }) };
    const is = { role: 'dialog', 'aria-modal': 'true' };
    const box = { setAttribute: (k, v) => { is[k] = v; }, removeAttribute: (k) => { delete is[k]; }, get scrollTop() { return top; }, set scrollTop(y) { top = y; }, getBoundingClientRect: () => ({ top: 0 }), querySelectorAll: (q) => (q === '.cs-para' ? [para] : []) };
    const w = { _page: true, isConnected: true, classList: { add: (...c) => c.forEach((x) => at.add(x)), remove: (...c) => c.forEach((x) => at.delete(x)) }, matches: () => at.has('page'), style: { setProperty() {} }, querySelector: (q) => (q === '.sheet' ? box : null) };
    assert.equal(r.canPage(), true); r.besideIn(w); assert.deepEqual([[...at], r.key('ArrowDown'), r.key('Enter')], [['page', 'in'], false, false]); assert.deepEqual(is, { role: 'region' }, 'a part of the page, heard as one');
    r.wide.room = 820; r.wide.turn(); assert.deepEqual([at.has('page'), r.did.at(-1), top], [false, 'over the page', 6000]); assert.deepEqual(is, { role: 'dialog', 'aria-modal': 'true' });
    r.wide.room = 1180; r.wide.turn(); assert.deepEqual([at.has('page'), r.beside() === w, top], [true, true, 3000]); assert.deepEqual(is, { role: 'region' });
    r.S.readerId = 'x'; assert.equal(r.canPage(), false, 'over a paper it is a window');
    const n = await room({ width: 820 }), low = new Set(); n.besideIn({ ...w, classList: { add: (...c) => c.forEach((x) => low.add(x)), remove() {} }, matches: () => low.has('page') }); assert.equal(n.did.at(-1), 'over the page');
    n.wide.room = 1180; n.wide.turn(); assert.ok(low.has('page'), 'opened upright, a page once the screen is turned');
  });
  test(dir + ' the screen turned upright and back: the paper is over the page, then beside its list again', async () => {
    const r = await room({ width: 980 }), view = (w) => { r.wide.room = w; r.wide.turn(); }; r.rows[2].click(); view(820); assert.deepEqual([r.did.at(-1), r.beside()], ['over the page', null]);
    view(980); assert.ok(r.beside(), 'beside once more'); assert.deepEqual(r.did.filter((x) => /^paper/.test(x)), ['paper 2'], 'and not asked again');
  });
  test(dir + ' opened from the top of the list it stays at the top: what stands over the first row keeps its place', async () => {
    const r = await room(); r.rows[1].click(); assert.equal(r.content.scrollTop, 0); r.shut(); assert.equal(r.content.scrollTop, 0);
  });
  test(dir + ' the keys leave writing alone, and a narrow screen, the reader and the shelf as they were', async () => {
    const r = await room();
    for (const e of [{ isComposing: true }, { keyCode: 229 }, { shiftKey: true }, { target: r.box }]) for (const k of ['ArrowDown', '/', 'Enter']) assert.equal(r.key(k, e), false);
    assert.equal(r.key('k', { ctrlKey: true, code: 'KeyK', target: r.box }), false);
    const pick = { closest: () => null, matches: (q) => q === 'select' };   // (a choice of years: its own arrows, but / leaves it)
    assert.deepEqual([r.key('ArrowDown', { target: pick }), r.key('/', { target: pick })], [false, true]); r.document.activeElement = r.document.body;
    r.S.view.kind = 'home'; assert.equal(r.key('ArrowDown'), false);
    r.S.view.kind = 'papers'; r.S.readerId = 'x'; assert.deepEqual([r.key('ArrowDown'), r.canBeside()], [false, false]);
    const n = await room({ width: 820 }); assert.equal(n.canBeside(), false);
    assert.equal(n.key('ArrowDown'), true); assert.equal(n.document.activeElement, n.rows[0]); assert.equal(n.key('Enter'), false); await wait(220); assert.deepEqual(n.did, [], 'the row in hand, its sheet over the list by Enter');
  });
  test(dir + " '/' and Ctrl+K go to the box of the screen, on a 한글 keyboard too; in a paper to its search", async () => {
    const r = await room();
    for (const [k, e] of [['/', {}], ['ㅏ', { ctrlKey: true, code: 'KeyK' }], ['k', { metaKey: true, code: 'KeyK' }]]) { r.document.activeElement = r.document.body; assert.equal(r.key(k, e), true); assert.equal(r.document.activeElement, r.box); }
    r.document.activeElement = r.document.body;
    r.S.reader = { action: (a) => r.did.push(a) }; r.did.length = 0; r.key('k', { ctrlKey: true, code: 'KeyK' }); assert.deepEqual(r.did, ['search']);
  });
}
