// The reader's small UX promises: what the next pen stroke will draw, a footnote that may go on past what was read (its own
// line, never in the copied words), and a glance at the whole page that leaves the zoom, 여백 맞춤 and the paper beside alone.
// Each runs against the shipped Reader class in its own room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readerWith } from './lib-module-harness.mjs';

const DIRS = ['site/shelf', '../1502', '../0608'];
const tick = () => new Promise((ok) => setImmediate(ok));

// ---- #01: 펜 다음 동작 예고 ----
for (const dir of DIRS) {
  const HL = ['#FFE461', '#A8E9B8', '#ABD3FF', '#FFB3CC', '#CCBAFF', '#FFC78E'], UL = ['#E5484D', '#2F6FEB', '#1E9E5A', '#3A4150'];
  async function penReader(env = {}) {
    const { Reader, HL: HLs, UL: ULs } = (await readerWith(new URL(dir, import.meta.url), env), await import(new URL(dir + '/reader.js', import.meta.url)));
    assert.deepEqual(HLs, HL); assert.deepEqual(ULs, UL);
    const chip = { innerHTML: '', attrs: {}, title: '', getBoundingClientRect: () => ({ left: 100, top: 30, right: 190, bottom: 54, width: 90, height: 24 }), setAttribute(k, v) { this.attrs[k] = v; } };
    const pop = { hidden: true, innerHTML: '', onclick: null, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } };
    const prefs = [], shown = [], state = { hidden: 0 };
    const r = Object.assign(Object.create(Reader.prototype), {
      lastMark: 'hl', hlColor: HL[0], ulColor: UL[1], allMarks: [], o: { onPrefs: (p) => prefs.push(p) },
      $: (s) => (s === '.rd-pen' ? chip : s === '.rd-pop' ? pop : null),
      showPop: (k, rect, above) => shown.push({ k, rect, above }), hidePop: () => { state.hidden++; },
    });
    return { r, chip, pop, prefs, shown, state };
  }

  test(dir + ' the pen chip names the next Pencil mark before its first stroke, kind and colour', async () => {
    const { r, chip } = await penReader();
    r.lastMark = 'hl'; r.hlColor = HL[0]; r.penPaint();
    assert.match(chip.innerHTML, /펜 · 노랑 형광펜/);
    assert.match(chip.innerHTML, /pen-sw hl/);
    assert.match(chip.attrs['aria-label'], /노랑 형광펜/);
    assert.doesNotMatch(chip.attrs['aria-label'], /연결/);
    r.lastMark = 'ul'; r.ulColor = UL[1]; r.penPaint();
    assert.match(chip.innerHTML, /펜 · 파랑 밑줄/);
    assert.match(chip.innerHTML, /pen-sw ul/);
    assert.match(chip.attrs['aria-label'], /파랑 밑줄/);
    // the light orange highlighter is a pen colour too, named without its note about the marks list
    r.lastMark = 'hl'; r.hlColor = HL[5]; r.penPaint();
    assert.match(chip.innerHTML, /펜 · 주황 형광펜/);
    assert.doesNotMatch(chip.innerHTML, /목록에 넣지/);
    assert.doesNotMatch(chip.innerHTML, /연결/);
  });

  test(dir + ' pressing the pen chip opens the colours; picking one sets the next stroke only and adds no mark', async () => {
    const { r, chip, pop, prefs, shown, state } = await penReader();
    r.penPaint();
    r.action('pen', chip);
    assert.equal(shown.at(-1)?.k, 'pen');
    assert.match(pop.innerHTML, /data-mk="hl"/); assert.match(pop.innerHTML, /data-mk="ul"/);
    assert.match(pop.innerHTML, /data-c="#FFE461" class="pd on"/);   // (the active colour is marked)
    assert.equal(chip.attrs['aria-expanded'], 'true');
    // pick blue underline: the next pen is blue underline, this device's choice kept, no mark laid anywhere
    pop.onclick({ target: { closest: (s) => (s === 'button[data-mk]' ? { dataset: { mk: 'ul', c: UL[1] } } : null) } });
    assert.equal(r.lastMark, 'ul'); assert.equal(r.ulColor, UL[1]); assert.equal(r.hlColor, HL[0]);
    assert.deepEqual(prefs.at(-1), { hl: HL[0], ul: UL[1], last: 'ul' });
    assert.equal(state.hidden, 1);
    assert.match(chip.innerHTML, /펜 · 파랑 밑줄/);
    assert.equal(r.allMarks.length, 0);
    // a press that is not on a colour button does nothing
    pop.onclick({ target: { closest: () => null } });
    assert.equal(r.lastMark, 'ul');
  });

  test(dir + ' a mark drawn with the pen makes that its next stroke and the chip says so', async () => {
    const { r, chip, prefs } = await penReader();
    Object.assign(r, { marks: () => [], covers: () => false, remember() {}, changed() {}, flash() {} });
    r.ulColor = UL[2];   // (the selection bar sets the colour, then addMarks keeps the kind as the next pen)
    r.addMarks([{ id: 'm1', p: 0, kind: 'ul', color: UL[2], rects: [[0.1, 0.1, 0.2, 0.02]], text: '가상 문장', t: 1 }]);
    assert.equal(r.lastMark, 'ul'); assert.equal(r.ulColor, UL[2]);
    assert.match(chip.innerHTML, /펜 · 초록 밑줄/);
    assert.equal(prefs.at(-1).last, 'ul');
  });
}

// ---- #04: 긴 각주 잘림 안내 + 복사문 오염 방지 ----
for (const dir of DIRS) {
  const item = (s, x, y, h, w) => ({ s, x, y, h, w, f: 'Test' });
  const blank = () => ({ dataset: {}, style: {}, textContent: '', innerHTML: '', hidden: false, className: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, append() {}, remove() {}, querySelector() { return blank(); } });
  async function noteFixture() {
    const A = await import(new URL(dir + '/analyze.js', import.meta.url));
    let failNext = true, calls = 0;
    const next = { n: 1, W: 550, H: 800, items: [...Array.from({ length: 14 }, (_, k) => item('기본권의 보장과 행정입법', 50, 140 + 22 * k, 14, 180)), item('2)', 231, 134, 8, 15),
      item('않았다고 지적한다.', 66, 600, 10, 300), item('2) 행정절차법 참조.', 50, 615, 10, 300)] };
    const page = (n, no, notes) => ({ n, W: 550, H: 800, items: [...Array.from({ length: 14 }, (_, k) => item('기본권의 보장과 행정입법', 50, 140 + 22 * k, 14, 180)),
      item(no + ')', 231, 134, 8, 15), ...notes.map(([s, x], k) => item(s, x, 600 + 15 * k, 10, 300))] });
    const items = page(0, 1, [['1) 그 결정이 기준을 바꾼 논거를', 50], ['충분히 대지', 66]]);
    const env = { pageItems: async () => { calls++; if (failNext) throw Object.assign(new Error('next page not read'), { code: 'offline' }); return { page: next, textContent: {}, pdfPage: null }; },
      corners: (t) => t, linkCases: (t) => t, isSurnameStart: () => false, personName: (s) => s };
    const Reader = await readerWith(new URL(dir, import.meta.url), env);
    const rd = Object.assign(Object.create(Reader.prototype), {
      A, stats: A.docStats([items, next]), lineEnds: () => ({ inWord: () => false }), doc: {},
      o: {}, root: blank(), noteTrail: [], notePlace() {},
      pages: [{ n: 0, items }, { n: 1 }],
    });
    const p0 = rd.pages[0]; p0.footData = A.footnotes(p0.items, rd.stats);
    const note = p0.footData.notes.find((n) => n.no === 1);
    return { rd, A, note, p0, setFail: (v) => { failNext = v; }, calls: () => calls };
  }

  test(dir + ' a footnote whose next page could not be read says the rest is unconfirmed, and only a confirmed failure offers 다시 시도', async () => {
    const { rd, note } = await noteFixture();
    const text = await rd.wholeNote(rd.pages[0], note);
    assert.equal(text, '그 결정이 기준을 바꾼 논거를 충분히 대지');
    assert.equal(note.cut, 1); assert.equal(note.cutFail, 1);
    const bad = rd.footCutHtml({ kind: 'footnote', no: 1, cut: note.cut, fail: note.cutFail });
    assert.match(bad, /각주 1 · 이어지는 부분 확인 필요/);
    assert.match(bad, /다시 시도/);
    // a cut that could be checked (not a failed read) says so without a retry
    assert.match(rd.footCutHtml({ kind: 'footnote', no: 1, cut: 1, fail: 0 }), /각주 1 · 이어지는 부분 확인 필요/);
    assert.doesNotMatch(rd.footCutHtml({ kind: 'footnote', no: 1, cut: 1, fail: 0 }), /다시 시도/);
    assert.equal(rd.footCutHtml({ kind: 'footnote', no: 1, cut: 0 }), '');
    assert.equal(rd.footCutHtml({ kind: 'footnote', no: 1 }), '');
  });

  test(dir + ' 다시 시도 reads the following page again and the note becomes whole', async () => {
    const { rd, note, setFail } = await noteFixture();
    const part = await rd.wholeNote(rd.pages[0], note);
    assert.equal(note.cutFail, 1);
    // the box, as opened at the tap: status outside the footnote's words, copy text is the note alone
    rd.notePlace = () => {};
    const node = blank(), parts = new Map();
    node.querySelector = (q) => { if (!parts.has(q)) parts.set(q, blank()); return parts.get(q); };
    const v = { kind: 'footnote', no: 1, text: part, cut: note.cut, fail: note.cutFail, page: 0, y: 0.7 };
    rd.$ = (s) => (s === '.rd-note' ? node : null);
    rd.noteShow(v);
    assert.match(node.innerHTML, /<div class="note-cut" role="status">/);
    assert.match(node.innerHTML, /<div class="note-cut"[^>]*>[\s\S]*?각주 1 · 이어지는 부분 확인 필요[\s\S]*?<\/div><div class="note-t">/);
    assert.match(node.innerHTML, /data-act="again"/);
    assert.equal(v.copy, v.text);
    assert.ok(!v.text.includes('이어지는 부분'));
    assert.ok(!parts.get('.note-t').innerHTML.includes('이어지는 부분'));
    // retry: the next page is read now
    setFail(false);
    const shown = [];
    rd.noteShow = (x) => { shown.push(x); rd.noteView = x; };
    await rd.footAgain(v);
    assert.equal(shown.length, 1);
    assert.equal(v.text, '그 결정이 기준을 바꾼 논거를 충분히 대지 않았다고 지적한다.');
    assert.equal(v.cut, 0); assert.ok(!v.fail); assert.equal(v.busy, false);
    assert.equal(rd.footCutHtml(v), '');
  });

  test(dir + ' a scan with no cut information is not called a whole note', async () => {
    const { rd } = await noteFixture();
    const n = { no: 7, text: '스캔 각주가 이 줄에서', on: true };
    Object.assign(rd, { ocr: [null] });
    await rd.wholeNote({ n: 0 }, n);
    assert.equal(n.cut, 1, 'reaching the margin: the rest is unconfirmed');
    assert.ok(!n.cutFail, 'no failure was seen, so no retry is offered');
    assert.match(rd.footCutHtml({ kind: 'footnote', no: 7, cut: n.cut, fail: n.cutFail }), /각주 7 · 이어지는 부분 확인 필요/);
    assert.doesNotMatch(rd.footCutHtml({ kind: 'footnote', no: 7, cut: n.cut, fail: n.cutFail }), /다시 시도/);
    const short = { no: 8, text: '짧은 스캔 각주.' };
    await rd.wholeNote({ n: 0 }, short);
    assert.equal(short.cut, undefined, 'no cut flag is not taken for proof it is whole');
  });
}

// ---- #06: 이 쪽 전체 확인 ----
for (const dir of DIRS) {
  async function peekReader(opts = {}) {
    const Reader = await readerWith(new URL(dir, import.meta.url));
    const rootRect = { left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800 };
    const root = { clientWidth: 1200, clientHeight: 800, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, getBoundingClientRect: () => rootRect, appendChild(c) { c.parentNode = this; }, querySelector: () => null };
    const scroller = { scrollTop: 500, scrollLeft: 0, clientWidth: 1200, clientHeight: 800, scrollWidth: 600, getBoundingClientRect: () => rootRect };
    const pr = opts.pageRect || { left: 300, top: -300, right: 900, bottom: 500, width: 600, height: 800 };
    const p = { n: 3, w: 600, h: 800, cw: 600, ch: 800, c0: opts.c0 || 0, c1: opts.c1 || 0, el: { getBoundingClientRect: () => pr } };
    const pages = [p, p, p, p];
    const cv = { width: 0, height: 0, getContext: () => ({ fillStyle: '', save() {}, restore() {}, fillRect() {}, drawImage() {} }) };
    const back = { focused: 0, focus(o) { this.focused++; } };
    const ov = { parentNode: root, innerHTML: '', removed: false, onclick: null, classList: { s: new Set(), toggle(k, on) { on ? this.s.add(k) : this.s.delete(k); }, contains(k) { return this.s.has(k); } }, querySelector: (q) => (q === 'canvas' ? cv : q === '[data-peek="back"]' ? back : null), remove() { this.removed = true; } };
    let pageLookups = 0;
    const pdfPage = { getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }), render: () => ({ promise: Promise.resolve(), cancel() {} }) };
    const calls = { scrollToPage: [], restoreColumn: [], lay: [], prefs: [] };
    const rd = Object.assign(Object.create(Reader.prototype), {
      dead: false, N: 4, pages, root, pagesEl: { getBoundingClientRect: () => ({ left: 300, right: 900, width: 600, height: 800 }) }, scroller,
      zoom: 1.5, scale: 1.1, o: { onPrefs: (x) => calls.prefs.push(x), comparison: !!opts.comparison }, comparison: !!opts.comparison,
      current: () => ({ page: 3 }), readingAt: () => ({ page: 3, f: 0.5 }), pageLeft: () => 300,
      doc: { getPage: async () => { pageLookups++; return pdfPage; } },
      $: (s) => (s === '.rd-peek' ? ov : null),
      lay: (...a) => calls.lay.push(a), focusPages: () => { calls.focused = (calls.focused || 0) + 1; }, still: () => { calls.still = (calls.still || 0) + 1; },
      scrollToPage: (...a) => calls.scrollToPage.push(a), restoreColumn: (...a) => calls.restoreColumn.push(a),
      ink: (ctx) => { calls.inked = true; },
      peek: undefined, peekOn: undefined,
    });
    return { rd, ov, cv, back, scroller, calls, pageLookups: () => pageLookups };
  }

  test(dir + ' 이 쪽 전체 확인 shows the page edges and the area being read, without touching zoom, 여백 맞춤 or the paper beside', async () => {
    const { rd, ov, cv, calls } = await peekReader();
    const peer = { zoom: 1.5, fitText: true };
    rd.peer = peer;
    assert.equal(rd.peekStart(), true);
    assert.match(ov.innerHTML, /이 쪽 전체 확인/);
    assert.match(ov.innerHTML, /읽던 자리로/);
    assert.match(ov.innerHTML, /aspect-ratio:600\/800/);
    // visible area: y from (0 - (-300)) / 800 = .375 to (500 - (-300)) / 800 = 1 → wait, page bottom 500 in the viewport
    assert.match(ov.innerHTML, /class="peek-view"[^>]*left:0\.00%;top:37\.50%;width:100\.00%;height:62\.50%/);
    assert.deepEqual(calls.prefs, []);   // (no setting saved or changed)
    assert.equal(rd.zoom, 1.5); assert.equal(rd.scale, 1.1);
    assert.deepEqual(peer, { zoom: 1.5, fitText: true });
    assert.equal(rd.peekStart(), false, 'already open');
    await tick();   // the small page drawn
    assert.ok(cv.width > 0 && cv.height > 0);
    assert.equal(calls.inked, true);
    assert.ok(calls.lay.some(([what, on]) => what === 'peek' && on === true));
  });

  test(dir + ' 읽던 자리로 restores the same scale and scroll position exactly', async () => {
    const { rd, ov, scroller, calls } = await peekReader();
    rd.startPeekZoom = null;
    rd.peekStart(); await tick();
    // while looking, the paper did not move the scale
    scroller.scrollTop = 50; scroller.scrollLeft = 12;
    assert.equal(rd.peekEnd(), true);
    assert.equal(scroller.scrollTop, 500); assert.equal(scroller.scrollLeft, 0);
    assert.equal(ov.removed, true); assert.equal(ov.onclick, null);
    assert.equal(rd.peek, null);
    assert.equal(calls.scrollToPage.length, 0);
    assert.ok(calls.lay.some(([what, on]) => what === 'peek' && on === false));
    assert.equal(rd.peekEnd(), false, 'nothing left to close');
  });

  test(dir + ' turned or resized while looking: 읽던 자리로 keeps the reading line, not its old pixels', async () => {
    const { rd, scroller, calls } = await peekReader();
    rd.peekStart(); await tick();
    // the screen was turned: a new scale was laid out while the preview stood open
    rd.scale = 0.9; rd.zoom = 1.5; scroller.scrollTop = 999;
    rd.peekEnd();
    assert.equal(calls.scrollToPage.length, 1);
    assert.deepEqual(calls.scrollToPage[0].slice(0, 2), [3, 0.5]);
    assert.equal(calls.scrollToPage[0][2], false);
  });

  test(dir + ' the preview is not offered for the paper beside, nor while a pen is down', async () => {
    const beside = await peekReader({ comparison: true });
    assert.equal(beside.rd.peekStart(), false);
    const down = await peekReader();
    down.rd.drag = { mode: 'mark' };
    assert.equal(down.rd.peekStart(), false);
  });

  test(dir + ' 보기 has 이 쪽 전체 확인 beside 여백 맞춤 (and the paper beside has none)', async () => {
    const { rd } = await peekReader();
    const box = { innerHTML: '', hidden: false };
    rd.tab = 'view'; rd.lit = () => {};
    rd.root = { querySelectorAll: () => [] };
    rd.$ = (s) => (s === '.rd-panel-in' ? box : s === '.rd-panel > .sd-open' ? null : null);
    rd.fitOn = () => true; rd.paper = true; rd.contrast = true; rd.col = {};
    rd.showTab('view');
    assert.match(box.innerHTML, /여백 맞춤/);
    assert.match(box.innerHTML, /data-peek>이 쪽 전체 확인/);
    // the comparison pane's view tab keeps its own settings without offering this paper's glance
    const c = await peekReader({ comparison: true });
    const cbox = { innerHTML: '' };
    c.rd.tab = 'view'; c.rd.lit = () => {};
    c.rd.root = { querySelectorAll: () => [] };
    c.rd.$ = (s) => (s === '.rd-panel-in' ? cbox : null);
    c.rd.fitOn = () => true; c.rd.paper = true; c.rd.contrast = true; c.rd.col = {};
    c.rd.showTab('view');
    assert.doesNotMatch(cbox.innerHTML, /data-peek/);
  });
}
