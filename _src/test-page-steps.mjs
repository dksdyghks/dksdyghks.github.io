// 이전 페이지 · 다음 페이지 · 새로고침 of 검색: a button is on only where it leads somewhere within 검색, and 새로고침 asks again
// (nothing kept is shown as the new answer), with the answer on screen left in its place until the new one has come.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

const noop = () => {}, tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
for (const dir of ['site/shelf/', '../1502/', '../0608/', '../0224/']) {
  const here = new URL(dir, import.meta.url), SRC = ['all', 'papers', 'cases', 'law'];
  async function room(more = {}) {
    const did = [], head = {}, buttons = Object.fromEntries(['back', 'next', 'anew'].map((k) => [k, { dataset: { step: k }, disabled: false, set: new Set(), classList: { contains: (c) => buttons[k].set.has(c), add: (c) => buttons[k].set.add(c), remove: (c) => buttons[k].set.delete(c) } }]));
    const content = { _staged: false, querySelector: () => null, getAttribute: () => null }, source = (name) => ({ anew: () => { did.push(name); } });
    const env = { S: { view: { kind: 'papers' } }, SRC: [], names: {}, narrow: () => false, setAttr() {}, lawQ: () => '', boxFor() {}, headFor: (h) => Object.assign(head, h), I: { back: '<svg></svg>' }, $: () => content, isSrc: (k) => SRC.includes(k), noNet: () => false, unreached: (can) => '인터넷에 연결되면 ' + can,
      cases: source('cases'), laws: source('laws'), ccnews: source('ccnews'), precq: source('precq'), hjq: source('hjq'), fresh: source('fresh'), pfind: source('pfind'), kciq: { anew: async () => { did.push('kciq'); } }, kciAnew: () => did.push('kci'), linksAnew: () => did.push('links'),
      renderLaw: (c, again) => { assert.equal(c, content); assert.equal(again, true); did.push('law'); }, renderPapers: (c) => { assert.equal(c, content); did.push('papers'); }, toast: (t) => did.push(t),
      history: { state: null, back: () => did.push('‹'), forward: () => did.push('›') }, addEventListener: () => {}, setTimeout, Date,
      document: { querySelectorAll: (q) => (/data-src/.test(q) ? [] : [buttons[/data-step="(\w+)"/.exec(q)[1]]]) }, ...more };
    const part = await loadPart(here, 'app-steps.js', env); part.srcHead();
    const go = (depth, kind, st = {}) => { env.history.state = { nav: { kind }, depth, key: st.key || depth + kind, ...st }; part.paintSteps(); return [!buttons.back.disabled, !buttons.next.disabled]; };
    return { ...part, env, did, head, buttons, content, go, press: (k) => head.press({ target: { closest: (q) => (q === '[data-src]' ? null : buttons[k]) } }) };
  }

  test(dir + ' each of the three has a name, and a press beside them does nothing', async () => {
    const r = await room(), html = r.head.acts;
    assert.deepEqual([...html.matchAll(/data-step="(\w+)" aria-label="([^"]+)"/g)].map((m) => m.slice(1, 3)), [['back', '이전 페이지'], ['next', '다음 페이지'], ['anew', '새로고침']]);
    r.head.press({ target: { closest: () => null } }); assert.deepEqual(r.did, []);
    r.press('back'); r.press('next'); assert.deepEqual(r.did, ['‹', '›']);
  });
  test(dir + ' 이전 is on within 검색 only; 다음 once one has gone back, and no longer after another question', async () => {
    const { go } = await room();
    assert.deepEqual(go(1, 'all', { from: 'home' }), [false, false], 'from the shelf: 이전 would leave 검색');
    assert.deepEqual(go(2, 'papers', { from: 'all' }), [true, false]);
    assert.deepEqual(go(3, 'papers', { from: 'papers' }), [true, false]);
    assert.deepEqual(go(2, 'papers', { from: 'all' }), [true, true]);
    assert.deepEqual(go(1, 'all', { from: 'home' }), [false, true]);
    assert.deepEqual(go(2, 'cases', { from: 'all', key: 'another' }), [true, false], 'what was ahead of the old one is gone');
    assert.deepEqual(go(1, 'all', { from: 'home' }), [false, true]);
  });
  test(dir + ' 다음 does not lead to another menu, nor to a question that cannot be asked again; it does to a paper and to its sheet', async () => {
    const { go, stepOver } = await room();
    go(1, 'papers', { from: 'papers' }); go(2, 'home'); assert.equal(go(1, 'papers', { from: 'papers' })[1], false);
    go(2, 'papers', { sheet: true, key: 'q' }); assert.equal(go(1, 'papers')[1], false);
    go(2, 'papers', { sheet: true, rec: { id: 'x' }, key: 's' }); assert.equal(go(1, 'papers')[1], true);
    stepOver(false); assert.equal(go(1, 'papers')[1], true);
  });
  test(dir + ' 새로고침 throws away what was kept of every source, asks again, and turns until the answer has come', async () => {
    const r = await room();
    r.content._staged = true; r.press('anew'); r.press('anew'); await tick(5);
    assert.deepEqual(r.did, ['pfind', 'cases', 'laws', 'ccnews', 'precq', 'hjq', 'fresh', 'kci', 'links', 'kciq', 'papers'], 'once, though pressed twice');
    await tick(800); assert.equal(r.buttons.anew.set.has('is-on'), true);
    r.content._staged = false; await tick(200); assert.equal(r.buttons.anew.set.has('is-on'), false);
    r.did.length = 0; r.env.S.view.kind = 'cases'; r.press('anew'); await tick(5); assert.equal(r.did.at(-1), 'law');
  });
  test(dir + ' over the list a decision is read in its place: the same question by Enter, or the tab that is on, comes back to the list; another question is asked', async () => {
    let on = { _page: true }, box; const r = await room({ boxFor: (o) => { box = o; }, beside: () => on, closeSheet: () => { on = null; r.did.push('list'); }, askLaw: (v) => r.did.push('ask ' + v), askPapers: noop, worded: () => false, lawQ: () => '가상의 물음' });
    r.env.S.view.kind = 'cases'; r.srcHead();
    const tab = () => r.head.press({ target: { closest: (q) => (q === '[data-src]' ? { dataset: { src: 'cases' } } : null) } });
    box.ask('가상의 물음 '); on = { _page: true }; tab(); assert.deepEqual(r.did, ['list', 'list']);
    tab(); assert.equal(r.did.length, 2, 'nothing over it: nothing to do'); box.ask('가상의 물음'); on = { _page: true }; box.ask('다른 물음'); box.typing('가상의 물음'); assert.deepEqual(r.did.slice(2), ['ask 가상의 물음', 'ask 다른 물음', 'ask 가상의 물음']);
  });
  test(dir + ' without a network it says so and keeps the answer', async () => {
    const r = await room({ noNet: () => true }); r.press('anew'); await tick(5);
    assert.deepEqual(r.did, ['인터넷에 연결되면 새로 검색할 수 있습니다']); assert.equal(r.buttons.anew.set.size, 0);
  });
}
