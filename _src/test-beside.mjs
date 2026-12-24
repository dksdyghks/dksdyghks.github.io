// a paper read beside its list on a wide screen, and the keys of a PC in 검색: what is asked for, what is opened, what stays put
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  // a list of eight papers, 100 px each, under a bar of 68; the narrower list a panel leaves makes each row 40 px taller
  async function room({ width = 1536, kind = 'papers', end = false } = {}) {
    const did = [], heard = {}, rows = [], wide = { matches: width >= 1000 };
    let panel = null, top = 0, inner = false;
    const tall = () => (panel ? 140 : 100);
    const document = { body: { closest: () => null }, activeElement: null, addEventListener() {}, querySelector: () => null,
      querySelectorAll: (q) => (q === '.content .pp-row' ? rows : q.includes('input') ? [box] : []) };
    document.activeElement = document.body;
    const lines = () => [...rows, ...(more ? [more] : [])], slot = { querySelectorAll: lines }, is = (el, q) => q.split(', ').some((x) => el.names.some((n) => x.endsWith(n)));
    const content = { offsetWidth: 1200, clientWidth: 1200, get scrollTop() { return top; }, set scrollTop(y) { top = Math.max(0, y); }, querySelectorAll: lines, getBoundingClientRect: () => ({ top: 0 }) };
    const more = end ? { names: ['button.more)', '.law-cols'], offsetParent: {}, matches: () => false, closest: (q) => (q === '.of-res > .slot' ? slot : is(more, q) ? more : null), scrollIntoView() {}, focus() { document.activeElement = more; }, getBoundingClientRect: () => ({ top: 68 + 8 * tall() - top }) } : null;
    const box = { names: ['input'], offsetParent: {}, closest(q) { return is(this, q) ? this : null; }, focus() { document.activeElement = box; }, select: () => did.push('box') };
    for (let i = 0; i < 8; i++) {
      const on = new Set(), r = { names: ['.pp-row', '.lrow'], dataset: { kci: 'ART' + i }, offsetParent: {}, isConnected: true, on, classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)) }, setAttribute() {}, removeAttribute() {},
        matches: (q) => is(r, q), closest: (q) => (q === '.of-res > .slot' ? slot : is(r, q) ? r : null), scrollIntoView() {}, focus() { document.activeElement = r; },
        getBoundingClientRect: () => ({ top: 68 + i * tall() - top }),
        click() { let gone = false; heard.click({ target: r, stopPropagation() { gone = true; } }); if (gone) return; did.push('paper ' + i); inner = false; part.steady(() => { if (part.canBeside()) part.besideIn({ classList: { add() {} }, style: { setProperty() {} }, querySelector: (q) => (q.startsWith('.paper-sheet') ? (inner ? null : {}) : q === '.btn.primary' ? { click: () => did.push('original ' + i) } : null) }); }); } };
      rows.push(r);
    }
    const S = { view: { kind }, readerId: '' }, $ = (q) => ({ '.main > .beside': panel, '.content': content, '.content .law-cols': {}, '.content .pp-row': rows[0], '.main': { append: (w) => { panel = w; } } })[q] || (panel && q.startsWith('.sheet-wrap,') ? panel : null);
    const part = await loadPart(new URL(dir, import.meta.url), 'app-beside.js', { S, $, document, matchMedia: () => wide, innerHeight: 730, lockShown: false, setTimeout, clearTimeout, addEventListener: (t, f) => { heard[t] = f; }, MutationObserver: class { observe() {} disconnect() {} } });
    const key = (k, more = {}) => { const e = { key: k, code: '', target: document.activeElement, preventDefault() { e.defaultPrevented = true; }, ...more }; heard.keydown(e); return !!e.defaultPrevented; };
    return { ...part, S, did, wide, more, heard, goIn: () => { inner = true; }, rows, box, content, document, key, marked: () => rows.flatMap((r, i) => (r.on.has('is-on') ? [i] : [])), y: (i) => rows[i].getBoundingClientRect().top, shut: () => part.steady(() => { panel = null; }) };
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
  test(dir + ' the window made narrow over an open paper: no key acts in the list it covers', async () => {
    const r = await room(); r.rows[2].click(); r.wide.matches = false; r.document.activeElement = r.document.body;
    for (const k of ['ArrowDown', '/', 'Enter']) assert.equal(r.key(k), false);
    assert.equal(r.beside(), null);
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
