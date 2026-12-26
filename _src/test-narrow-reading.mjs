// A paper read on a phone or an upright iPad: a place found by the search comes into the part of the screen nothing lies over, and what
// is typed into stays above a keyboard on the screen. (NARROW-READING-20261225.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readerWith, loadShelf, browserDefaults } from './lib-module-harness.mjs';

const noop = () => {};
for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const here = new URL(dir, import.meta.url);
  // a phone: the head and the search to 100, the tools from 700; the word 20 px high, `at` in the paper, its page laid after `late` looks
  async function phone({ at = 900, late = 0, view, height = 700, tools = 700, width = 402, paired = false, x = 40 } = {}) {
    globalThis.visualViewport = view;
    const jobs = [], fin = { blur: () => { fin.blurred = true; }, addEventListener: noop }, bar = {};
    const Reader = await readerWith(here, { innerWidth: { valueOf: () => width }, matchMedia: () => ({ matches: true }), setTimeout: (f) => jobs.push(f), clearTimeout: noop });
    const sc = { scrollTop: 0, scrollLeft: 0, clientWidth: 402, scrollWidth: 1200, getBoundingClientRect: () => ({ top: 100, left: 0, height }) };
    const row = { dataset: { hit: '0' }, removeAttribute: noop, setAttribute: noop, getBoundingClientRect: () => ({ top: 0, bottom: 10, height: 10 }) };
    const list = { hidden: false, querySelectorAll: () => [row], getBoundingClientRect: () => (paired ? { left: 0, right: 402, top: 60, bottom: 100 } : { left: 0, right: 402, top: 100, bottom: 400 }) };
    const parts = { '.rd-find-list': list, '.rd-find input': fin, '.rd-find': bar, '.rd-tools': { getBoundingClientRect: () => ({ top: tools, height: 48 }) } };
    const word = () => ({ getBoundingClientRect: () => ({ top: 100 + at - sc.scrollTop, bottom: 120 + at - sc.scrollTop, left: x - sc.scrollLeft, right: x + 30 - sc.scrollLeft, width: 30, height: 20 }) });
    const r = Object.assign(Object.create(Reader.prototype), { scroller: sc, $: (q) => parts[q] || { hidden: true }, o: {}, hits: [{ page: 0 }], pages: [{ top: 0 }], scale: 1, findN: noop, leave: noop, cancelFoot: noop,
      root: { classList: { contains: (c) => paired && c === 'rd-paired' }, querySelectorAll: () => [] }, scrollToPage: noop, markCur: () => (late-- > 0 ? null : word()) });
    r.go = (keep) => { r.gotoHit(0, keep); while (jobs.length) jobs.shift()(); const b = word().getBoundingClientRect(); return { top: b.top, bottom: b.top + 20, left: b.left, right: b.right }; };
    return Object.assign(r, { list, fin, bar, turn: (w) => { width = w; r.listFit(); return !list.hidden; } });
  }

  test(dir + ' narrow reading: a place whose words are laid late is waited for, and brought between the search and the tools', async () => {
    for (const late of [0, 1, 6]) { const w = await phone({ late }).then((r) => r.go()); assert.ok(w.top >= 100 && w.bottom <= 700, `${late}: ${w.top}`); }
    const edge = await phone({ late: 3, x: 1100 }).then((r) => r.go()); assert.ok(edge.left >= 0 && edge.right <= 402);
    const under = await phone({ width: 1180, x: 1100 }).then((r) => r.go(true)); assert.ok(under.top >= 400, 'under a list left open, for a word far to the right too: ' + under.top);
    const beside = await phone({ width: 1180, x: 1100 }); beside.panelOver = () => false; const b = beside.go(true); assert.ok(b.top >= 100 && b.bottom <= 700, 'a list in its own column lies over nothing: ' + b.top);
    const low = await phone({ tools: 150 }).then((r) => r.go()); assert.ok(low.bottom <= 150, 'the tools high on a low screen: ' + low.top);
  });

  test(dir + ' narrow reading: over a keyboard on the screen the place comes into what is left', async () => {
    const w = await phone({ height: 330, tools: 380, view: { offsetTop: 0, height: 200 } }).then((r) => r.go()); assert.ok(w.top >= 100 && w.bottom <= 200, String(w.top));
    const slid = await phone({ height: 330, tools: 380, view: { offsetTop: 120, height: 200 } }).then((r) => r.go()); assert.ok(slid.top >= 120 && slid.bottom <= 320, String(slid.top));
  });

  test(dir + ' narrow reading: a place pressed with a finger puts the keyboard away', async () => {
    const r = await phone(); r.wireFind(); const press = (q, dataset) => r.bar.onclick({ target: { closest: (k) => (k === q ? { dataset } : null) } });
    r.action = noop; press('[data-a]', { a: 'findlist' }); assert.ok(!r.fin.blurred, 'the list only opened: still typing');
    press('[data-hit]', { hit: '0' }); assert.ok(r.fin.blurred); r.fin.blurred = false; press('[data-a]', { a: 'next' }); assert.ok(r.fin.blurred);
  });

  test(dir + ' narrow reading: two papers side by side on a wide screen keep the list as one goes from place to place; a phone puts it away', async () => {
    for (const [width, paired, stays] of [[1180, true, true], [402, false, false], [820, true, false], [1180, false, false]]) { const r = await phone({ width, paired }); r.go(); assert.equal(!r.list.hidden, stays, width + ' ' + paired); }
  });

  test(dir + ' narrow reading: the list left open there is put away in both papers when the iPad is turned upright, and stays through any other change of size', async () => {
    for (const o of [{}, { comparison: {} }]) {
      const r = Object.assign(await phone({ width: 1180, paired: !o.comparison }), { o });
      assert.ok(r.turn(1180)); assert.ok(r.turn(1020), 'narrower, the papers still side by side'); assert.ok(!r.turn(820), 'turned upright');
      r.list.hidden = false; assert.ok(r.turn(800), 'opened by hand there'); assert.ok(r.turn(1180));
    }
    assert.match(readFileSync(new URL('reader.js', here), 'utf8'), /this\.ro = new ResizeObserver\(\(\) => \{(?:(?!this\.pages\.length).)*\n {6}this\.listFit\(\);/s);   // (of either paper: before the one beside is left out)
  });

  test(dir + ' narrow reading: how much a keyboard covers is told to the page, what is typed into comes into sight, and the page goes back after it', async () => {
    const ears = [], css = {}, seen = [], view = { height: 800, offsetTop: 0, scale: 1, addEventListener: (t, f) => ears.push(f) };
    let tallest = 800;
    const at = { closest: () => ({}), scrollIntoView: (o) => seen.push(o.block) };
    const page = browserDefaults().document; page.activeElement = at; page.documentElement.style = { setProperty: (k, v) => { css[k] = v; } }; page.documentElement.clientHeight = 800;
    await loadShelf(here, 'app-ui.js', { innerHeight: { valueOf: () => tallest }, document: page, window: { addEventListener: noop, visualViewport: view, scrollTo: (...a) => seen.push(a.join()) } });
    const now = (more) => { Object.assign(view, more); ears.forEach((f) => f()); return css['--kb']; };
    assert.equal(now({ height: 464 }), '336px'); assert.deepEqual(seen.splice(0), ['nearest']);
    assert.equal(now({ offsetTop: 36 }), '300px'); assert.equal(now({ offsetTop: 39 }), '297px'); assert.deepEqual(seen, [], 'the view only slid: a window turned to reread the quotation stays where it is');
    now({ height: 420 }); assert.deepEqual(seen.splice(0), ['nearest'], 'a taller keyboard');
    page.activeElement = { ...at }; now({ height: 464 }); assert.deepEqual(seen.splice(0), ['nearest'], 'another field');
    assert.equal(now({ offsetTop: 336 }), '0px'); assert.equal(css['--kt'], '336px'); assert.deepEqual(seen, [], 'slid all its height, it is still there');
    assert.equal(now({ height: 800, offsetTop: 0 }), '0px'); assert.deepEqual(seen.splice(0), ['0,0']);
    // two fingers enlarge the page: no keyboard; with one, what is written with still stands right over it (on an iPhone innerHeight shrinks along)
    for (const own of [false, true]) for (const scale of [1.08, 2]) {
      const tall = (h) => ({ height: h / scale, scale }); tallest = own ? 800 / scale : 800;
      assert.equal(now(tall(800)), '0px', 'enlarged alone ' + scale); assert.deepEqual(seen, [], 'and not moved');
      assert.equal(now(tall(464)), Math.round(800 - 464 / scale) + 'px', 'with a keyboard ' + scale); assert.equal(now({ offsetTop: 100 }), Math.round(700 - 464 / scale) + 'px'); seen.length = 0; now({ offsetTop: 0, ...tall(800) });
    }
  });

  test(dir + ' narrow reading: the windows one types in, and the lists under a search, end above the keyboard', () => {
    const css = readFileSync(new URL('app.css', here), 'utf8'), rule = (k) => css.split('\n').filter((l) => l.trim().startsWith(k + ' {') && l.includes('--kb')).length;
    for (const k of ['.sheet-wrap', '.rd-find-list', '.rd-scroll', '.rd-panel', '.rd-jump', '.jump-card', 'dialog:modal', '.rm-dialog', '.sheet.jl-sheet']) assert.ok(rule(k), k);
    assert.ok(rule('.ev-dialog'), '메모에 담기 on a phone');
    assert.match(css, /@media\(max-width:699px\), \(max-height:500px\), \(min-width:1000px\) and \(pointer:coarse\) \{(?:(?!\n {2}\}).)*scroll-padding-top:(?:(?!\n {2}\}).)*:is\(\.rm-dhead,\.rm-dfoot\) \{ position:sticky;/s);   // (저장 of a memo, on a phone, upright or on its side, and an iPad lying down)
    assert.match(css, /\(orientation:portrait\) \{(?:(?!\n\}).)*\.rd-find-list \{ max-height:max\(82px,50dvh/s);   // (one paper above the other: the list ends with its own)
    assert.match(css, /\.orig-name \.restore::after \{ inset: 0 0 -11px; \}/); assert.match(css, /\.orig-name \.restore \{[^}]*padding: 0 4px/);   // (되돌리기 takes no press meant for the name above it)
    assert.match(css, /@media \(pointer: coarse\) \{\n {2}\.rd-find input \{ font-size: (max\()?16px/);   // (smaller, an iPhone enlarges the page)
  });
}
