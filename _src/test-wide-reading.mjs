// A paper read on a wide screen: 목차 at the left, 표시 · 메모 · 검색 at the right, beside the pages and never over them; what stood
// there comes back; what was opened is kept on the device; Esc takes one thing away at a time, the last first. (WIDE-READING-20261225.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readerWith } from './lib-module-harness.mjs';

const noop = () => {};
const marks = () => { const s = new Set(); return { add: (...c) => c.forEach((x) => s.add(x)), remove: (...c) => c.forEach((x) => s.delete(x)), contains: (c) => s.has(c), toggle: (c, on = !s.has(c)) => (on ? s.add(c) : s.delete(c)) }; };
class Node {
  constructor(more = {}) { this.kids = []; this.parentNode = null; Object.assign(this, { classList: marks(), style: { setProperty: noop }, hidden: false, textContent: '', innerHTML: '', dataset: {}, childElementCount: 0, clientWidth: 0, scrollWidth: 0, offsetWidth: 0 }, more); }
  insertBefore(x, at) { x.parentNode?.kids.splice(x.parentNode.kids.indexOf(x), 1); x.parentNode = this; const i = at ? this.kids.indexOf(at) : -1; assert.ok(!at || i >= 0, 'put before something that is not there'); this.kids.splice(i < 0 ? this.kids.length : i, 0, x); return x; }
  append(x) { this.insertBefore(x, null); }
  contains(x) { return x === this || this.kids.some((k) => k.contains(x)); }
  querySelectorAll() { return []; } querySelector() { return new Node(); } setAttribute(k, v) { this[k] = v; } removeAttribute(k) { delete this[k]; } focus() {} select() {}
}

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const here = new URL(dir, import.meta.url);
  async function wide(width, { prefs = {}, outline = [{ title: 'I' }], env = {} } = {}) {
    const document = { activeElement: null, querySelector: () => null }, Reader = await readerWith(here, { innerWidth: width, document, getComputedStyle: () => ({ getPropertyValue: () => '315px' }), ...env });
    const n = {}, $ = (q) => (n[q] ||= new Node()), root = new Node(), saved = [];
    for (const q of ['.rd-top', '.rd-find', '.rd-body', '.rd-walk', '.rd-ind', '.rd-ret', '.rd-pop']) root.append($(q));
    for (const q of ['.rd-side', '.rd-title', '.rd-tools', '.rd-acts']) $('.rd-top').append($(q));
    for (const q of ['.rd-toc', '.rd-scroll', '.rd-panel']) $('.rd-body').append($(q));
    $('.rd-find').querySelector = () => $('.rd-find-list'); for (const q of ['.rd-find', '.rd-toc', '.rd-panel', '.rd-ret', '.rd-walk', '.rd-cj', '.rd-note']) $(q).hidden = true;
    const r = Object.assign(Object.create(Reader.prototype), { $, root, outline, pages: [], hits: [], kept: { toc: prefs.toc, side: prefs.side, tocHalf: prefs.tocHalf, sideHalf: prefs.sideHalf }, o: { onPrefs: (p) => saved.push(p) }, tab: 'toc', tabAuto: true,
      showTab(t) { this.tab = t; }, clearSel() { this.sel = null; }, hidePop: noop, resetFind: noop, tocDraw: noop, findN: noop, focusPages: noop, scrimFit: noop, listMarks: () => [] });
    r.at = (w) => { root.clientWidth = $('.rd-body').clientWidth = w; r.cjFit(true); return r.stands(); };
    r.stands = () => [!$('.rd-toc').hidden && 'toc', !$('.rd-panel').hidden && (r.panelOver() || $('.rd-find').hidden ? r.tab : 'find')].filter(Boolean).join(' ');
    return Object.assign(r, { saved, n, docu: document, first: r.at(width) });
  }

  test(dir + ' wide reading: 목차 beside the pages, and 표시 · 메모 with it from 1500 px, in its place under that; closed on half a screen', async () => {
    const pc = await wide(1536), pad = await wide(1180), half = await wide(1020);
    assert.deepEqual([pc, pad, half].map((r) => r.first), ['toc', 'toc', '']);
    for (const [r, both, back] of [[pc, 'toc marks', 'toc'], [pad, 'marks', 'toc'], [half, 'marks', '']]) {
      r.action('marks'); assert.equal(r.stands(), both); r.action('memos'); assert.equal(r.stands(), both.replace('marks', 'memos')); r.action('memos'); assert.equal(r.stands(), back);
    }
    pad.action('marks'); pad.action('toc'); assert.equal(pad.stands(), 'toc');   // (its place taken back)
    const none = await wide(1536, { outline: [] }); assert.deepEqual([none.first, none.$('.rd-side').hidden], ['', true]);
    none.outline = [{ title: 'I' }]; none.tocNew(); assert.deepEqual([none.stands(), none.$('.rd-side').hidden], ['toc', false]);
  });

  test(dir + ' wide reading: what is open is kept on the device, half a screen apart; an iPad turned upright opens nothing over the text', async () => {
    const pc = await wide(1536); pc.action('toc'); pc.action('memos'); assert.deepEqual(pc.saved, [{ toc: false }, { side: 'memos' }]);
    assert.equal((await wide(1536, { prefs: { toc: false, side: 'memos' } })).first, 'memos');
    const half = await wide(1020, { prefs: { side: 'memos' } }); assert.equal(half.first, ''); half.action('toc'); assert.deepEqual(half.saved, [{ tocHalf: true }]);
    const pad = await wide(1180, { prefs: { side: 'marks' } }); assert.equal(pad.first, 'marks');
    assert.equal(pad.at(820), ''); assert.ok(!pad.root.classList.contains('panel-open')); assert.equal(pad.at(1180), 'marks');
    pad.at(820); pad.setPanel(true); pad.setPanel(false); pad.setPanel(true); pad.at(819); assert.notEqual(pad.stands(), '');   // (opened over the pages by hand it stays, as before)
    assert.deepEqual(pad.saved, []);
  });

  test(dir + ' wide reading: the search stands in the right column with its places, and closed gives back what stood there', async () => {
    for (const [w, before] of [[1536, 'toc marks'], [1180, 'marks']]) {
      const r = await wide(w, { prefs: { side: 'marks' } }), f = r.$('.rd-find'); assert.equal(r.first, before);
      r.action('search'); assert.deepEqual([r.stands(), f.parentNode === r.$('.rd-panel')], [before.replace('marks', 'find'), true]);
      r.action('closefind'); assert.equal(r.stands(), before); assert.deepEqual(r.saved, []);
      r.action('search'); r.at(820); assert.ok(f.parentNode === r.root && !f.hidden && r.$('.rd-panel').hidden && r.$('.rd-find-list').hidden);
    }
    const r = await wide(1180); r.action('search'); assert.equal(r.stands(), 'find'); r.action('closefind'); assert.equal(r.stands(), 'toc');
    // the list stays as one goes from hit to hit
    r.action('search'); r.hits = [{ page: 0 }, { page: 1 }]; r.$('.rd-find-list').hidden = false; r.atHit(1); assert.equal(r.$('.rd-find-list').hidden, false);
  });

  test(dir + ' wide reading: nothing floats over the pages: 읽던 쪽으로 and 넘겨 보기 are in the head, and at the foot again when it is narrow', async () => {
    const r = await wide(1536), up = () => ['.rd-ret', '.rd-walk'].map((q) => r.$(q).parentNode === r.$('.rd-top'));
    assert.deepEqual(up(), [true, true]); assert.ok(r.root.classList.contains('tools-up'));
    r.at(820); assert.deepEqual(up(), [false, false]); r.at(1000); assert.deepEqual(up(), [true, true]);
  });

  test(dir + ' wide reading: Esc takes the last thing opened first, one at a time: what is chosen, the search, the right column; 목차 and the paper stay', async () => {
    const r = await wide(1536); let left = 0; Object.assign(r, { drawSel: () => true, selPop: noop }); r.o.onClose = () => left++; r.root.isConnected = true; r.root.contains = () => true; let busy = false; r.host = { classList: { contains: (c) => busy && c === 'rd-busy' } };
    const esc = (more = {}) => { r.key({ key: 'Escape', target: { closest: () => null, matches: () => false }, preventDefault: noop, ...more }); return [r.stands(), !!r.sel]; };
    r.action('marks'); r.sel = {}; assert.deepEqual([esc(), r.saved.length], [['toc marks', false], 1], 'the words only: the column stays, and is kept');
    r.popKind = 'mark'; r.hidePop = () => { r.popKind = null; }; assert.deepEqual([esc(), r.popKind], [['toc marks', false], null], 'the bar of a mark');
    r.action('search'); r.sel = {}; assert.deepEqual([esc(), esc(), esc()], [['toc find', false], ['toc marks', false], ['toc', false]]);
    for (let i = 0; i < 4; i++) esc(); assert.deepEqual([r.stands(), left], ['toc', 0], 'the paper, and what can be undone in it, stay');
    // the page's window takes its own Escape, wherever the focus is; one answered already is not answered again
    r.action('marks'); r.jumpEnd = () => { r.jumpEnd = null; }; assert.deepEqual([esc(), r.jumpEnd], [['toc marks', false], null]); assert.deepEqual(esc({ defaultPrevented: true }), ['toc marks', false]);
    // another paper on its way is the last thing opened: given up as by this one's own tab
    const tab = []; r.o.onTab = (id) => { tab.push(id); busy = false; }; r.o.id = 'a'; busy = true; r.sel = {}; assert.deepEqual([esc(), tab], [['toc marks', true], ['a']]); assert.deepEqual([esc(), tab.length], [['toc marks', false], 1]);
  });

  test(dir + ' wide reading: the number at 이 쪽 지우기 is of the page in view, as the pages move under the open list', async () => {
    const r = await wide(1536), b = { disabled: false, em: {}, querySelector() { return this.em; } }; let page = 0; r.action('marks');
    r.$('.rd-panel-in [data-er="page"]'); r.n['.rd-panel-in [data-er="page"]'] = b;
    Object.assign(r, { pages: [{}, {}], N: 2, scroller: { clientWidth: 1, clientHeight: 1 }, allMarks: [{ p: 0 }, { p: 0 }, { p: 1, del: true }], current: () => ({ page }), label: String, unit: () => '쪽' });
    r.updateInd(); assert.deepEqual([b.em.textContent, b.disabled], [2, false]); page = 1; r.updateInd(); assert.deepEqual([b.em.textContent, b.disabled], [0, true]); page = 0; r.updateInd(); assert.deepEqual([b.em.textContent, b.disabled], [2, false]);
  });

  test(dir + ' wide reading: a search being typed keeps the cursor as the reader is made wide, its column there first', async () => {
    const r = await wide(960), at = new Node(), f = r.$('.rd-find'), seen = []; f.append(at); r.action('search');
    const d = r.docu; d.activeElement = at; at.focus = () => seen.push(r.$('.rd-panel').hidden); assert.equal(r.at(1180), 'find'); assert.deepEqual(seen, [false]);
  });

  test(dir + ' wide reading: a paper beside has no columns: its reading comes to rest without a fault; the 목차 is one stop for the Tab key', async () => {
    const r = await wide(1536), beside = Object.assign(Object.create(Object.getPrototypeOf(r)), { $: () => null, outline: [{ title: 'I' }], pages: [] });
    assert.equal(beside.tocBox(), null); beside.markHere();
    const entry = (i, on) => ({ i, on }), all = [entry(0), entry(1, true), entry(2)], box = r.$('.rd-toc'); box.querySelectorAll = () => all; box.querySelector = () => all.find((b) => b.on);
    r.tocTab(box); assert.deepEqual(all.map((b) => b.tabIndex), [-1, 0, -1]); all[1].on = false; r.tocTab(box); assert.deepEqual(all.map((b) => b.tabIndex), [0, -1, -1]);
  });

  test(dir + ' wide reading: short of room, what comes into the head is made small before the names of the open papers go; the head is not changed back and forth', async () => {
    const r = await wide(1020), c = r.root.classList, now = () => ['named', 'crowd', 'packed', 'snug'].filter((x) => c.contains(x)).join(' ');
    let need = 0; const has = () => ['crowd', 'packed', 'snug'].filter((x) => c.contains(x)).length; r.root.querySelectorAll = (q) => (q === '.rd-tabs span' ? [{ clientWidth: has() < need ? 60 : 120, scrollWidth: 200 }] : []);
    r.scroller = { scrollTop: 900, scrollLeft: 0, clientHeight: 700, clientWidth: 1000 }; r.pages = [{}]; r.retTop = () => 0; r.pageName = () => '3쪽'; r.ret = { rp: 2 }; const go = {}; r.$('.rd-ret').querySelector = () => go;
    need = 1; r.retFit(); assert.deepEqual([now(), r.$('.rd-ret').hidden, go.innerHTML, go.title], ['snug', false, '<span>읽던 </span>3쪽<span>으로</span>', '읽던 3쪽으로']);
    need = 0; r.dropRet(); assert.equal(now(), '');
    need = 3; r.cjFit(); assert.equal(now(), 'crowd packed snug'); need = 0; r.cjFit(); assert.equal(now(), 'crowd packed'); r.cjFit(true); assert.equal(now(), '');
    r.$('.rd-tabs').scrollWidth = 500; r.$('.rd-tabs').clientWidth = 400; assert.equal(r.namesCut(), true);   // (the strip runs over: names not cut, but out of sight)
  });

  test(dir + ' wide reading: with several papers open the 목차 button keeps its place in one without contents, and cannot be pressed there', async () => {
    const r = await wide(1536, { outline: [] }), b = r.$('.rd-side'); assert.equal(b.hidden, true); r.tabs = [{}, {}]; r.colFit(); assert.deepEqual([b.hidden, b.disabled], [false, true]);
    r.outline = [{ title: 'I' }]; r.colFit(); assert.deepEqual([b.hidden, b.disabled], [false, false]);
  });

  test(dir + ' wide reading: a hit is brought to where it is seen even when its page is slow to be read', async () => {
    const jobs = [], r = await wide(1536, { env: { setTimeout: (f) => jobs.push(f), clearTimeout: noop } }); let ready = false;
    r.scroller = { scrollTop: 900, scrollLeft: 0, getBoundingClientRect: () => ({ top: 48, left: 236, height: 680 }) }; r.scale = 1; r.pages = [{ top: 900 }];
    Object.assign(r, { hits: [{ page: 0 }], leave: noop, cancelFoot: noop, scrollToPage: noop, columnForBox: () => null, markCur: () => (ready ? { getBoundingClientRect: () => ({ top: 900, bottom: 920, left: 300, right: 340, width: 40 }) } : null) });
    r.gotoHit(0, true); jobs.shift()(); jobs.shift()(); assert.equal(r.scroller.scrollTop, 900);
    r.scroller.scrollTop += 60; r.pages[0].top += 60; ready = true; jobs.shift()();   // (laid anew meanwhile: not moved by hand)
    assert.equal(Math.round(r.scroller.scrollTop), 960 + 852 - 238);
    ready = false; r.gotoHit(0, true); ready = true; r.scroller.scrollTop += 60; jobs.shift()(); assert.equal(Math.round(r.scroller.scrollTop), 960 + 852 - 238 + 60);   // (moved by hand: left there)
  });
}
