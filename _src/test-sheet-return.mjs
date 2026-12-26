// going on from a decision's sheet and coming back: the place read, with the same parts open — by the history (over the
// library) and by the sheets' own trail (over a paper, where a sheet has no place in the history)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart } from './lib-module-harness.mjs';
const noop = () => {}, wait = (ms) => new Promise((r) => setTimeout(r, ms));
// a sheet as a browser lays it out: as tall as what it shows, a fold's text put in just after it opens, never scrolled past
// its end. The decision's text comes 30 ms after its sheet, its map (a fold of its own) later still
async function room(dir, { rail = null, reader = false, cases = {}, paper = '', hjq = { decision: async () => null }, offline = () => false, page = false, lines = [], sayResult = noop, papers = 0 } = {}) {   // (papers: how tall those on the case are, read once they come near the view; page: a wide screen, a decision in the list's place; paper: the title of one written on every decision)
  let wrap = null, ui, fs = 1; const keys = [];   // (fs: 글 크기)
  const about = { isConnected: true, nodes: {}, at(q) { return this.nodes[q] ||= {}; }, addEventListener(t, f) { this[t] = f; } };
  const names = new Set(), cls = { add: (...c) => { for (const x of c) names.add(x); }, remove: noop, contains: () => false };
  const fold = (part, name, size) => { let open = false; return { dataset: part ? { part } : {}, className: name, size, filled: false,
    get open() { return open; }, set open(v) { open = v; setTimeout(() => { this.filled = open; }, 1); } }; };
  const make = (html) => {
    let top = 0;
    const box = { isConnected: true, clientHeight: 600, tall: 700, more: 0, folds: [], html, dataset: {}, classList: cls, heard: {},
      get scrollHeight() { return box.more + fs * box.tall + fs * box.folds.reduce((n, f) => n + (f.filled ? f.size : 0), 0); },
      get scrollTop() { return top; }, set scrollTop(y) { top = Math.max(0, Math.min(y, box.scrollHeight - 600)); if (box.tall > 700 && top + 840 > box.scrollHeight) setTimeout(() => { box.more = papers; }, 5); },
      querySelectorAll: (q) => (q === 'details' ? box.folds : q === '.cs-para' && box.tall > 700 ? paras : []), getBoundingClientRect: () => ({ top: 0 }), addEventListener: (t, f) => { (box.heard[t] ||= []).push(f); }, setAttribute: noop, focus: noop, contains: () => true, closest: () => null };
    const paras = Array.from({ length: 33 }, (_, i) => ({ getBoundingClientRect: () => ({ top: 1000 * fs * i - top, height: 1000 * fs }) }));
    const body = { set innerHTML(v) { if (v.folds) { box.tall = 4000; box.folds = v.folds.map((f) => fold(...f)); setTimeout(() => box.folds.unshift(fold('', 'cm-fold', 90)), 100); } }, appendChild: noop };
    const nodes = { '.cs-body': body }, w = { box, classList: cls, contains: () => true, addEventListener: noop, remove() { box.isConnected = false; wrap = null; } };
    box.at = (q) => nodes[q] ||= { classList: cls, dataset: {}, set onclick(f) { this.click = f; } };
    return w;
  };
  const $ = (q, at) => (q === '.app.rail-open' ? rail?.out && rail : at ? (at.box && q === '.sheet' ? at.box : at.at ? at.at(q) : null) : null);
  const document = { activeElement: null, body: { appendChild: (w) => { wrap = w; } }, documentElement: { style: {} }, querySelector: (q) => (q === '.sheet-wrap' ? wrap : q === '.sheet-wrap .sheet' ? wrap && wrap.box : null),
    querySelectorAll: (q) => (q.startsWith('.content') ? lines.filter((c) => !q.includes('.', 1) || q.slice(1).includes('.' + c)) : q === '.sheet-wrap' && wrap ? [wrap] : []), addEventListener: noop };
  const past = [{ nav: { kind: 'cases', cq: '낙태' }, depth: 0 }];
  let n = 0;
  const history = { get state() { return past[n]; }, pushState(s) { past.splice(++n, 9, structuredClone(s)); }, replaceState(s) { past[n] = structuredClone(s); }, go(k) { n += k; setTimeout(() => ui.onPop({ state: past[n] }), 1); }, back() { this.go(-1); }, forward() { this.go(1); } };
  const S = { readerId: reader ? 'paper' : '', view: { kind: 'cases', folder: null }, cq: '낙태', select: null };
  const view = (d) => ({ folds: [['cites', 'cs-fold', 300], ['laws', 'cs-fold', 200], ['reason', 'cs-fold', 29000]], d });
  const later = (v) => wait(30).then(() => v);
  const { lineAt, toLine } = await loadPart(new URL(dir + '/', import.meta.url), 'app-beside.js', { MutationObserver: class {} });
  const parts = await loadPart(new URL(dir + '/', import.meta.url), ['app-ui.js', 'app-bills.js', 'app-paper-sheet.js'], { paintSteps: noop, textSize: () => 's' + fs, lineAt, toLine, window: { addEventListener: (t, f) => { if (t === 'keydown') keys.push(f); } }, ...(rail ? { closeRail: () => { rail.out = false; } } : {}),
    ...(page ? { canPage: () => true, roomy: () => true, beside: () => wrap, besideIn: (w) => { wrap = w; } } : {}),
    S, $, document, history, el: (t, c, html) => (t === 'section' ? about : make(html)), setText: noop, shelfTitles: () => new Map(), pfind: { aboutCase: noop, caseResults: async () => ({ rows: [{ t: paper }], failed: 0 }) }, kciIssue: () => '', kciWhen: () => '', titleHtml: String,
    IntersectionObserver: class { constructor(f) { this.f = f; } observe(target) { this.f([{ isIntersecting: true, target }]); } unobserve() {} }, openPaper: (x, back) => { ui.sheet(x.t).heard.click = [(e) => { if (e.target.closest('.cs-back')) back(); }]; }, esc: String, I: { back: '', close: '' }, shared: {}, location: { pathname: '/', search: '', hash: '' }, requestAnimationFrame: noop, crypto,
    cases: { scanCases: () => [], decision: (no) => later({ no }), caseView: view, wireCase: noop, cite: (d) => d.no, holding: (seq) => later({ seq }), holdingView: view, wireHolding: noop, caseQuery: () => null, judgmentView: view, caseLawNote: () => '', askAgain: noop, ...cases }, hjq,
    laws: { courtCase: (no) => later({ no }), courtQuery: () => null, courtCite: (d) => d.no, lawGoKr: { decision: () => '', case: () => '' } },
    ccnews: { known: () => null, recent: () => false, find: async () => null },   // (none of these judgments is in the Supreme Court's news)
    VIEWS: [], isSrc: (k) => /^(?:all|papers|cases|law)$/.test(k), stopAsking: noop, lockShown: false, linkByl: noop, showEvidence: noop, copyText: noop, labnext: noop, sayResult, hintOf: () => ({}), ...(rail ? {} : { closeRail: noop }), render: noop, closeReader: noop, fileById: () => null, offline,
  }, { replace: { appendShelfCites: noop, ...(paper ? { readableMark: () => '', paperLinks: async () => {} } : { aboutSec: noop }), noteScroll: noop, lawGo: () => history.pushState({ nav: { kind: 'law', lq: '형법 제270조' }, depth: 2 }) } });
  ui = parts;
  const box = () => wrap && wrap.box;
  const openAbout = () => { const b = { dataset: { about: '0' } }; about.click({ target: { closest: (q) => (q === '[data-about]' ? b : null) } }); };
  return { bills: parts, S, history, names, box, openAbout, back: () => history.back(), forward: () => history.forward(), close: () => ui.closeSheet(), ui, size: (x) => { fs = x; }, escape() { const e = { key: 'Escape', preventDefault: () => { e.defaultPrevented = true; }, stopPropagation: noop }; box().at('.sheet-x').click = () => ui.closeSheet(); for (const f of keys) f(e); }, tap(data) { const t = { dataset: data, closest: (q) => (Object.keys(data).some((k) => q === '[data-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()) + ']' || q === data.at) ? t : null) }; for (const f of box().heard.click) f({ target: t, preventDefault: noop, stopPropagation: noop }); },
    place: () => ({ top: box().scrollTop, open: box().folds.filter((f) => f.open).map((f) => f.dataset.part || f.className) }) };
}
const read = async (r) => { await wait(140); r.box().folds.find((f) => f.dataset.part === 'reason').open = true; await wait(5); r.box().scrollTop = 22000; };
for (const dir of ['site/shelf', '../1502', '../0608', '../0224']) {
  test(dir + ' back from a decision or an article cited in the reasons: the reasons open, at the line read', async () => {
    const r = await room(dir);
    r.bills.caseSheet('2090헌바1');
    await read(r);
    r.tap({ case: '2080헌가2' }); await wait(140);
    assert.deepEqual(r.place(), { top: 0, open: [] });
    r.back(); await wait(420);
    assert.deepEqual(r.place(), { top: 22000, open: ['reason'] });
    // (as soon as its text is long enough, not once all of it has come)
    r.box().scrollTop = 1000; r.tap({ case: '2080헌가2' }); await wait(140); r.back(); await wait(90); assert.equal(r.place().top, 1000);
    r.box().scrollTop = 22000; await wait(400); r.history.state.rec.scroll = 22000; r.box().scrollTop = 22000;
    r.tap({ art: '형법 제270조' });
    assert.equal(r.box(), null);
    r.back(); await wait(420);
    assert.deepEqual(r.place(), { top: 22000, open: ['reason'] });
  });
  test(dir + ' back from a paper opened under a decision: the decision, at the line read — by its ‹, the phone and over a paper', async () => {
    for (const reader of [false, true]) {
      const r = await room(dir, { reader, paper: '가상 결정의 평석' });
      r.bills.caseSheet('2090헌바1'); await read(r);
      for (const go of reader ? [() => r.tap({ at: '.cs-back' })] : [() => r.tap({ at: '.cs-back' }), r.back]) {
        r.openAbout(); await wait(140); assert.match(r.box().html, /가상 결정의 평석/);
        go(); await wait(420); assert.deepEqual(r.place(), { top: 22000, open: ['reason'] });
      }
      if (!reader) { r.openAbout(); r.close(); await wait(5); assert.equal(r.box(), null); r.back(); }
    }
  });
  test(dir + ' back from a paper to the papers on the case, which are read only as they come into view: at the line read, at once', async () => {
    const r = await room(dir, { papers: 420, paper: '가상 결정의 평석' });
    r.bills.caseSheet('2090헌바1'); await wait(140); r.box().scrollTop = 9e4; await wait(20); r.box().scrollTop = 9e4; const { top } = r.place();
    r.openAbout(); await wait(140); r.back(); await wait(420); assert.deepEqual([r.place().top, top > 3500], [top, true]);
  });
  test(dir + ' a decision shown before the court named the cases joined with it: its heading gets its 등', async () => {
    const d = { no: '2090헌바1' }; let told; const asked = new Promise((ok) => { told = ok; });
    const r = await room(dir, { cases: { decision: async () => d, cite: (x) => x.no + (x.joined ? '등' : ''), wireCase: (b, x, o) => { asked.then(() => o.onBook(x)); } } });
    r.bills.caseSheet('2090헌바1'); await wait(20); const h = r.box().at('h2'); assert.equal(h.textContent, '2090헌바1');
    d.joined = true; told(); await wait(5); assert.equal(h.textContent, '2090헌바1등');
  });
  test(dir + ' a decision read says its result in the lines of the lists behind it; the card of a number searched for has it already', async () => {
    const said = [], r = await room(dir, { lines: ['lrow', 'cn-row', 'case-card'], sayResult: (x, y) => said.push([x, y]), cases: { decision: async (no) => ({ no, order: '가상법은 헌법에 합치되지 아니한다.', result: '헌법불합치' }) } });
    r.bills.caseSheet('2090헌바1'); await wait(20); assert.deepEqual(said, [['lrow', '헌법불합치'], ['cn-row', '헌법불합치']]);
  });
  test(dir + ' the court does not answer, and says so before this device\'s index has been read: the sheet ends in that word, never in 불러오는 중', async () => {
    for (const [ms, own] of [[40, { no: '2090헌바1', name: '가상법 위헌소원' }], [0, null]]) {
      const drawn = [], no = '2090헌바1', view = (kind) => (d, hint, was, o) => { drawn.push([kind, d.failed || o?.failed || '', !!d.pending]); return {}; };
      const r = await room(dir, { hjq: { decision: () => wait(ms).then(() => own) }, cases: { decision: async () => { throw new Error('503'); }, missOf: () => null, missingCites: () => ({ short: no, full: no, dated: !!own }), caseView: view('own'), missingView: view('none') } });
      r.bills.caseSheet(no); const foot = []; r.box().at('.cs-copy').insertAdjacentHTML = (where, h) => foot.push(where + ' ' + h.replace(/<[^>]+>/g, '')); await wait(90); const [kind, failed, pending] = drawn.at(-1);
      assert.deepEqual([kind, !!failed, pending], [own ? 'own' : 'none', true, !!own]); assert.equal(r.box().at('.cs-copy').hidden, !own);
      assert.deepEqual(foot, own ? ['beforebegin 결정문 전문'] : [], 'the way to its text is in the bar, not only at the end of a long digest');
    }
  });
  test(dir + ' forward to a decision gone back from, or closed: at the line read, its reasons open', async () => {
    const r = await room(dir), here = { top: 22000, open: ['reason'] };
    r.bills.caseSheet('2090헌바1');
    await read(r);
    r.back(); await wait(5); assert.equal(r.box(), null);
    r.forward(); await wait(420); assert.deepEqual(r.place(), here, 'gone back from');
    r.tap({ case: '2080헌가2' }); await read(r); r.box().scrollTop = 9000;
    r.back(); await wait(420); assert.deepEqual(r.place(), here);
    r.forward(); await wait(420); assert.deepEqual(r.place(), { top: 9000, open: ['reason'] }, 'the one it cites');
    r.close(); await wait(5); assert.equal(r.box(), null);
    r.forward(); await wait(420); assert.deepEqual(r.place(), here, 'closed');
  });
  test(dir + ' over a paper the ‹ of the sheet comes back so too, through a court judgment and a holding', async () => {
    const r = await room(dir, { reader: true });
    r.bills.holdingSheet('7', '낙태죄의 위헌 여부', '낙태');
    await read(r);
    r.tap({ case: '2090헌바1' }); await read(r);
    r.tap({ court: '2085도9' }); await wait(140);
    r.tap({ at: '.cs-back' }); await wait(420);
    assert.deepEqual(r.place(), { top: 22000, open: ['reason'] });
    r.tap({ at: '.cs-back' }); await wait(420);
    assert.deepEqual(r.place(), { top: 22000, open: ['reason'] });
  });
  test(dir + ' a decision in the list\'s place: its line is kept while it is read, and it is there to come back to from the next question', async () => {
    const r = await room(dir, { page: true }); r.bills.caseSheet('2090헌바1'); await read(r);
    assert.ok(r.history.state.depth > 0, '‹ goes back to the list');
    for (const f of r.box().heard.scroll) f();
    await wait(700); assert.deepEqual([r.history.state.rec.no, r.history.state.rec.scroll, r.history.state.rec.open], ['2090헌바1', 22000, ['reason:1']], 'for the page read again');
    r.S.cq = '다른 물음'; r.bills.nav(); assert.deepEqual([r.box(), r.history.state.nav.cq, r.history.state.sheet || false], [null, '다른 물음', false]);
    r.back(); await wait(420); assert.deepEqual(r.place(), { top: 22000, open: ['reason'] });
  });
  test(dir + ' 설정 over a decision in the list\'s place: closed or gone back from, it leaves the decision at its line; the decision\'s own ✕ goes to the list', async () => {
    const r = await room(dir, { page: true }), here = { top: 22000, open: ['reason'] }, sheet = (h) => r.ui.sheet(`<h2>${h}</h2>`); r.bills.caseSheet('2090헌바1'); await read(r);
    for (const shut of [r.close, r.back, () => { sheet('앱으로 설치'); r.close(); }]) {
      sheet('설정'); assert.match(r.box().html, /설정/); r.box().scrollTop = 40;
      shut(); await wait(420); assert.deepEqual([r.place(), r.history.state.rec.no], [here, '2090헌바1']);
    }
    // (a choice made in it is acted on at once, with the decision back in its place)
    let done = 0; const t0 = Date.now(); sheet('초기화하지 않았습니다'); r.ui.afterSheet(() => { done = Date.now() - t0; }); await wait(420); assert.ok(done > 0 && done < 300, String(done)); assert.deepEqual(r.place(), here);
    r.close(); await wait(5); assert.deepEqual([r.box(), r.history.state.sheet || false], [null, false]);
  });
  test(dir + ' the letters made larger in 설정: the decision comes back at the line read, not as many px down', async () => {
    const r = await room(dir, { page: true }); r.bills.caseSheet('2090헌바1'); await read(r); r.box().scrollTop = 22500;
    r.ui.sheet('<h2>설정</h2>'); r.size(1.2); r.close(); await wait(420); assert.deepEqual(r.place(), { top: 27000, open: ['reason'] });
    r.ui.sheet('<h2>설정</h2>'); r.size(.9); r.close(); await wait(420); assert.equal(r.place().top, 20250);
  });
  test(dir + ' the left menu out over a decision in the list\'s place: Escape puts the menu away, and only then closes the decision', async () => {
    const rail = { out: true }, r = await room(dir, { page: true, rail }); r.bills.caseSheet('2090헌바1'); await wait(140);
    r.escape(); assert.deepEqual([rail.out, !!r.box()], [false, true]); r.escape(); assert.equal(r.box(), null);
  });
  test(dir + ' papers read one after another beside their list are one place in the history, and what comes next takes it', async () => {
    const past = [{ nav: { kind: 'papers', pq: '가상의 물음' }, key: 'a', depth: 3 }], S = { view: { kind: 'papers' }, pq: '가상의 물음' }; let n = 0, wrap = null;
    const history = { get state() { return past[n]; }, pushState(s) { past.splice(++n, 9, structuredClone(s)); }, replaceState(s) { past[n] = structuredClone(s); }, back() { n--; } };
    const el = () => { const w = { classList: { add: noop }, addEventListener: noop, contains: () => false, remove: () => { wrap = null; } }; w.box = { setAttribute: noop, addEventListener: noop, focus() { assert.fail('the keys stay in the list'); } }; return w; };
    let told; const ui = await loadPart(new URL(dir + '/', import.meta.url), ['app-ui.js'], { paintSteps: () => { told = history.state.rec; }, S, el, $: (q, w) => (q === '.sheet' ? w.box : null), shared: {}, VIEWS: [], isSrc: () => true, closeRail: noop, stopAsking: noop, location: { hash: '', pathname: '/', search: '' }, I: {}, history, requestAnimationFrame: noop,
      beside: () => wrap, canBeside: () => true, besideIn: (w) => { wrap = w; }, leaveBeside: undefined,
      document: { activeElement: null, addEventListener: noop, querySelector: () => wrap, querySelectorAll: () => (wrap ? [wrap] : []), documentElement: { style: {} } } }, { replace: { closeMenus: noop, noteScroll: noop } });
    ui.sheet('<h2>가상의 논문</h2>', true); ui.sheet('<h2>다른 논문</h2>', true); ui.sheet('<h2>또 다른 논문</h2>', true);
    assert.deepEqual([past.length, past[1].sheet, past[1].depth], [2, true, 4]);   // (이전 closes it)
    history.replaceState({ ...history.state, rec: { kind: 'paper', key: 'k' } }); told = 0; ui.sheet('<h2>마지막 논문</h2>', true); assert.equal(told, null, 'the one before could be opened again; this one cannot, and 다음 is told');
    S.view = { kind: 'cases' }; S.cq = '가상의 물음'; ui.nav();
    assert.deepEqual([wrap, past.length, past[1].nav.kind, !!past[1].sheet], [null, 2, 'cases', false]);
  });
  test(dir + ' a list put back as it was left is at its line at once; a screen drawn anew starts from its top', async () => {
    const c = { scrollTop: 300, scrollHeight: 9000, clientHeight: 700, isConnected: true, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [] }, steps = [];
    let left = true;
    const ui = await loadPart(new URL(dir + '/', import.meta.url), ['app-ui.js'], { paintSteps: noop, S: { view: { kind: 'law' }, lq: '형법' }, $: (q) => (q === '.content' ? c : null), shared: {}, VIEWS: [], isSrc: () => true, closeRail: noop, stopAsking: noop, location: { hash: '' }, I: {},
      document: { activeElement: null, addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], documentElement: { style: {} } }, history: { state: { key: 'a' } }, render: () => { steps.push(ui.isStep()); c._left = left; } }, { replace: { closeSheet: noop, closeMenus: noop } });
    ui.onPop({ state: { nav: { kind: 'cases', cq: '낙태' }, scroll: 5000 } }); assert.equal(c.scrollTop, 5000);
    left = false; ui.onPop({ state: { nav: { kind: 'law', lq: '형법' }, scroll: 5000 } }); assert.equal(c.scrollTop, 0);
    assert.deepEqual([steps, ui.isStep()], [[true, true], false]); c.isConnected = false;
  });
  test(dir + ' a screen left by going back is at its line when gone forward to, a whole law with its chapters open', async () => {
    const past = [{ nav: { kind: 'all', aq: '가상의 물음' }, key: 'a', scroll: 0 }], S = { view: { kind: 'all' }, aq: '가상의 물음' }, folds = [{ open: false }, { open: false }];
    let n = 0, busy = false, long = 9000, top = 0;
    const c = { get scrollHeight() { return long; }, clientHeight: 700, isConnected: true, getAttribute: () => null, querySelector: () => (busy ? {} : null), querySelectorAll: () => (S.view.kind === 'law' ? folds : []), get scrollTop() { return top; }, set scrollTop(y) { top = Math.max(0, Math.min(y, long - 700)); } };
    const history = { get state() { return past[n]; }, pushState(s) { past.splice(++n, 9, structuredClone(s)); }, replaceState(s) { past[n] = structuredClone(s); } };
    const ui = await loadPart(new URL(dir + '/', import.meta.url), ['app-ui.js'], { paintSteps: noop, S, $: (q) => (q === '.content' ? c : null), shared: {}, VIEWS: [], isSrc: () => true, closeRail: noop, stopAsking: noop, location: { hash: '', pathname: '/', search: '' }, I: {}, history,
      document: { activeElement: null, addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], documentElement: { style: {} } }, render: () => { c._left = true; } }, { replace: { closeSheet: noop, closeMenus: noop } });
    const step = (k) => { n += k; ui.onPop({ state: past[n] }); }, go = (view) => { ui.noteScroll(); Object.assign(S, view); ui.nav(); c.scrollTop = 0; };
    ui.nav(); c.scrollTop = 637; go({ view: { kind: 'cases' }, cq: '가상의 물음' }); c.scrollTop = 5400;
    step(-1); assert.equal(c.scrollTop, 637); c.scrollTop = 700;
    step(1); assert.equal(c.scrollTop, 5400, 'the list left by going back');
    step(-1); assert.equal(c.scrollTop, 700, 'the screen left by going forward'); step(1);
    go({ view: { kind: 'law' }, lq: '가상법' }); c.scrollTop = 1200; folds[1].open = true;
    step(-1); assert.equal(c.scrollTop, 5400);
    step(1); assert.deepEqual([c.scrollTop, past[n].folds], [1200, [1]], 'its chapters too');
    c.scrollTop = 1500; go({ view: { kind: 'cases' }, cq: '다른 물음' }); step(-1); assert.equal(c.scrollTop, 1500, 'left by going on: where it was then');
    // left again before its answer came: the line it was to be brought back to is kept, not that of the last screen
    long = 1300; step(-1); assert.equal(c.scrollTop, 600); busy = true; step(1); busy = false; long = 9000; step(-1); assert.equal(c.scrollTop, 5400);
    c.isConnected = false;
  });
  test(dir + ' 이전 and 다음 under an open sheet do their own work; anywhere else beside the sheet closes it: on 새로고침, and over a paper, which covers them', async () => {
    const done = [], cls = {add: noop, remove: noop}, ears = {}, box = {focus: noop, setAttribute: noop, addEventListener: noop}, button = (k) => ({ matches: (q) => q.startsWith('[data-step]:enabled') && !(k === 'anew' && q.includes(':not([data-step="anew"])')), click: () => done.push(k) }), S = {readerId: '', view: {}}; let under = [button('back')], wrap = null;
    const w = {classList: cls, addEventListener: (t, f) => { ears[t] = f; }, remove() { wrap = null; done.push('closed'); }, matches: () => false, closest: () => null};
    const document = {activeElement: null, body: {appendChild: () => { wrap = w; }}, documentElement: {style: {}}, addEventListener: noop, querySelector: (q) => (q === '.sheet-wrap' ? wrap : null), querySelectorAll: (q) => (q === '.sheet-wrap' && wrap ? [wrap] : []), elementsFromPoint: () => [w, ...under]};
    const ui = await loadPart(new URL(dir + '/', import.meta.url), ['app-ui.js'], { paintSteps: noop, S, $: (q, at) => (at === w ? box : null), document, el: () => w, I: {}, history: {state: null}, requestAnimationFrame: noop});
    ui.sheet('<h2>가상</h2>'); const press = () => { done.length = 0; ears.click({target: w, clientX: 1, clientY: 1}); return [...done, !!wrap]; }; assert.deepEqual(press(), ['back', true]);
    under = [button('anew')]; assert.deepEqual(press(), ['closed', false]); ui.sheet('<h2>가상</h2>'); under = [{matches: () => false}]; assert.deepEqual(press(), ['closed', false]);
    S.readerId = 'a'; ui.sheet('<h2>가상</h2>'); under = [button('back')]; assert.deepEqual(press(), ['closed', false]);
  });
  test(dir + ' a reader who begins to read meanwhile is not moved', async () => {
    const r = await room(dir);
    r.bills.caseSheet('2090헌바1');
    await read(r);
    r.tap({ case: '2080헌가2' }); await wait(140);
    r.back(); await wait(8);
    for (const f of r.box().heard.wheel) f({});
    await wait(420);
    assert.equal(r.box().scrollTop, 0);
  });
  test(dir + ' a holding, a rule or a 재결 whose text did not come: said, with the press that asks for it again', async () => {
    const seen = [], asked = [], again = (at, fn) => { asked.push(fn); };
    const r = await room(dir, { cases: { holding: async () => ({ read: 0 }), holdingView: () => 'a blank answer', askAgain: again } });
    r.bills.holdingSheet('7', '가상의 요지', '가상'); await wait(5); assert.equal(asked.length, 1);
    asked.pop()(); await wait(5); assert.equal(asked.length, 1, 'asked again, blank again');
    const { missHtml } = await loadPart(new URL(dir + '/', import.meta.url), 'rules.js', { esc: String });
    assert.match(missHtml('admrul', {}, { code: 'server' }), /지금은 본문을 불러오지 못했습니다</);
    let down = true; const parts = { set innerHTML(v) { seen.push(v); } }, box = { isConnected: true, classList: { add: noop }, addEventListener: noop, querySelector: () => parts };
    const adjud = await loadPart(new URL(dir + '/', import.meta.url), 'adjud.js', { api: { base: () => 'x', hasToken: () => true, ask: async () => { if (down) throw new Error('off'); return { ok: true, json: async () => ({ title: '가상의 재결', order: '청구를 기각한다.' }) }; } }, store: { get: async () => null, put: async () => {} }, cases: { linkCases: String, askAgain: again }, laws: { lawGoKr: {} } });
    asked.length = 0; await adjud.open('2090-1', { sheet: () => box }, { no: '2090-1', title: '가상의 재결', laws: [] });
    assert.deepEqual([asked.length, /지금은 재결서를 불러오지 못했습니다</.test(seen.at(-1))], [1, true]);
    down = false; await asked[0](); assert.match(seen.at(-1), /청구를 기각한다/); assert.equal(asked.length, 1);
  });
  test(dir + ' on a phone a decision or judgment has its sheet at full height before its text comes; a holding is as tall as it is', async () => {
    const r = await room(dir), tall = (open) => { r.names.clear(); open(); return r.names.has('cs-tall'); };
    assert.deepEqual([tall(() => r.bills.caseSheet('2090헌바1')), tall(() => r.bills.courtSheet('2085도9')), tall(() => r.bills.holdingSheet('7', '가상의 요지', '가상'))], [true, true, false]);
    const css = readFileSync(new URL(dir + '/app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), at = /@media \(max-width: 699px\) \{ \.sheet\.cs-tall \{ min-height: (\d+vh); \} \}/.exec(css);
    assert.match(css, new RegExp(`\\.sheet\\.case-sheet \\{ --pt: 26px;[^}]*max-height: ${at[1]};`));   // (no taller than a sheet may be)
  });
  test(dir + ' the ✕ stays in its corner while the text goes by under it, and nothing is drawn that looks like a handle', () => {
    const css = readFileSync(new URL(dir + '/app.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const x = css.split('}').filter((r) => /(?:^|,|\{)\s*\.sheet:is\(\.case-sheet, \.set-sheet\) \.sheet-x\s*\{/.test(r)).join(';');
    assert.match(x, /position: sticky; float: right; z-index: 3;/);   // (over the foot's bar, which is at 1)
    assert.doesNotMatch(x, /position: absolute/);
    assert.match(css, /:where\(\.case-sheet, \.set-sheet\) > \.sheet-x \{ background: var\(--card\);/);
    assert.doesNotMatch(css, /\.sheet\.case-sheet::before/);
  });
}
