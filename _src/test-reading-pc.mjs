// Reading on the PC: line ends in a copied quote, a selection from column to column, Shift and the arrows, the paper pressed
// last, and pages laid on whole pixels of the screen. Invented text only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineBreaks } from './site/shelf/analyze.js';
import { lineSpaces } from './site/shelf/pdfkit.js';
import { Reader } from './site/shelf/reader.js';
import * as A from './site/shelf/analyze.js';
import { loadPart } from './lib-module-harness.mjs';

const reader = (o) => Object.assign(Object.create(Reader.prototype), { A, o: {}, pages: [] }, o);
const WHO = ['입법자', '헌법재판소', '행정청', '다수의견', '지방자치단체', '학설'], WHAT = ['과잉금지원칙', '기본권 제한', '위임입법의 한계', '절차적 정당성', '예측가능성', '심사 강도'];
const HOW = ['엄격하게 판단하여야 한다', '종래의 태도와 달리 새롭게 구성하였다', '충분히 설명하지 못한다', '사안의 성질에 따라 나누어 검토한다', '문언에 충실하게 해석하였다'];
const prose = Array.from({ length: 400 }, (_, i) => `${WHO[i * 5 % 6]}는 ${WHAT[i * 7 % 6]}에 관하여 ${WHAT[i * 11 % 5]}의 단계를 ${HOW[i * 3 % 5]}.`).join(' ');
// lines of a width as a paper sets them: anywhere, or between words only; each with whether it ends inside a word
function lay(text, width, words) {
  const lines = [];
  for (let at = 0; at < text.length;) {
    let end = Math.min(at + width, text.length);
    if (words && end < text.length) end = text.lastIndexOf(' ', end);
    lines.push({ s: text.slice(at, end).trim(), cut: end < text.length && text[end] !== ' ' && text[end - 1] !== ' ' });
    at = end + (text[end] === ' ' ? 1 : 0);
  }
  return lines;
}
const page = (lines, space = () => undefined) => ({ n: 0, tl: { children: lines.flatMap((l) => [{ tagName: 'SPAN', textContent: l.s }, { tagName: 'BR', textContent: '', space: space(l) }]) } });
const right = (rd, lines) => {
  let ok = 0, n = 0;
  lines.slice(0, -1).forEach((l, i) => { n++; ok += rd.join(l.s + '\uE000' + lines[i + 1].s) === (l.cut ? l.s + lines[i + 1].s : l.s + '\n' + lines[i + 1].s); });
  return ok / n;
};

test('a line end in a quote is a space or nothing as the paper itself writes its words', () => {
  for (const width of [31, 37, 43]) {
    const cut = lay(prose, width, false), whole = lay(prose, width, true);
    assert.ok(cut.length > 200 && cut.some((l) => l.cut) && cut.some((l) => !l.cut));
    assert.ok(right(reader({ texts: [cut.map((l) => l.s).join('\n')], pages: [page(cut.slice(0, 40))] }), cut) > 0.93);
    assert.equal(right(reader({ texts: [whole.map((l) => l.s).join('\n')], pages: [page(whole.slice(0, 40))] }), whole), 1);
  }
  assert.equal(lineBreaks('')('법률', 'review'), false);
});
test('the space a PDF draws at a line end is read from its drawing steps', () => {
  const OPS = { showText: 44 }, show = (s) => [[...s].map((unicode) => ({ unicode }))];
  const texts = ['비례의 ', '원칙을 논', '하였다.'], list = { lastChunk: true, fnArray: texts.map(() => 44), argsArray: texts.map(show) };
  const items = texts.map((s) => ({ s: s.trim(), eol: true }));
  assert.deepEqual(lineSpaces({ _intentStates: new Map([['a', { operatorList: list }]]) }, items, OPS), [true, false, false]);
  assert.equal(lineSpaces({}, items, OPS), null);
  const lines = lay(prose, 37, false), rd = reader({ pages: [page(lines.slice(0, 60), (l) => !l.cut)] });
  assert.equal(rd.lineEnds().how, 'space');
  assert.notEqual(reader({ pages: [page(lines.slice(0, 60), () => true)] }).lineEnds().how, 'space', 'a space after every line says nothing');
});
test('from one column to the other, or over a page, footnotes and running heads stay out; a quotation set small stays in', () => {
  const kept = globalThis.document, range = globalThis.Range;
  try {
    const sp = (n, t, size, left, top, width = 220) => { const e = { tagName: 'SPAN', nodeType: 1, textContent: t, n, getBoundingClientRect: () => ({ left, right: left + width, width, top, bottom: top + size, height: size }), closest: () => ({ dataset: { n } }) }; e.firstChild = { nodeType: 3, data: t, length: t.length, parentNode: e, parentElement: e }; return e; };
    const set = (n) => [sp(n, '가상법학 제3권', 8, 40, 30), sp(n, '공익과 사익의 형량에 관하여 다수의견은', 10, 40, 100), sp(n, '48)', 6, 262, 99, 8), sp(n, '“신뢰는 보호되어야 한다”', 8, 50, 120), sp(n, '고 하면서 이를 비례원칙의 한 내용으로 보았다.', 10, 40, 140), sp(n, '48) 앞의 글', 8, 40, 700),
      sp(n, '“법률의 문언은', 8, 340, 100), sp(n, '명확하여야 한다”', 8, 340, 112), sp(n, '고 형량을 논하면서 심사의 단계를 나누었다', 10, 330, 130), sp(n, '49) 같은 글', 8, 330, 700), sp(n, '12', 10, 290, 760, 12)];
    const spans = [...set(0), ...set(1)], [head, body1, no, quote1, body2, note, quote2, quote3, body3, note2, folio] = spans;
    globalThis.Range = { START_TO_START: 0, END_TO_END: 2 };
    const pages = [0, 1].map((n) => ({ n, tl: { querySelectorAll: () => spans.filter((e) => e.n === n) }, el: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 800 }) } }));
    let now;
    globalThis.document = { createRange: () => { const r = { selectNodeContents(tl) { [r.startContainer, r.endContainer] = [tl.first, tl.last]; }, setStart(n, o) { r.startContainer = n; r.startOffset = o; }, setEnd(n, o) { r.endContainer = n; r.endOffset = o; }, intersectsNode: (n) => now.intersectsNode(n) }; return r; } };
    const rd = reader({ pages, columnSide: () => (r) => Number(r.left >= 300), omitRangeFolios() {} });
    const parts = (a, b) => rd.rangeParts(now = { startContainer: a.firstChild, startOffset: 0, endContainer: b.firstChild, endOffset: 3,
      intersectsNode: (n) => pages.some((p) => n === p.tl && spans.some((e) => e.n === p.n && spans.indexOf(e) >= spans.indexOf(a) && spans.indexOf(e) <= spans.indexOf(b))) || (spans.indexOf(n) >= spans.indexOf(a) && spans.indexOf(n) <= spans.indexOf(b)),
      compareBoundaryPoints: (how) => (how === 0 ? (a.n === b.n ? 1 : -1) : a.n === b.n ? -1 : 1) }).map((q) => q.keep);
    const words = (keep) => [...keep].map((e) => e.textContent);
    assert.deepEqual(words(parts(body1, body3)[0]), [body1, quote1, body2, quote2, quote3, body3].map((e) => e.textContent));
    assert.equal(parts(body1, note)[0], undefined);
    assert.equal(parts(body1, note2)[0], undefined);
    const over = parts(body1, spans[11 + 4]).map(words);
    assert.ok([quote1, quote2, quote3].every((e) => over[0].includes(e.textContent)) && over[1].includes(quote1.textContent));
    for (const e of [head, no, note, note2]) assert.ok(!over.flat().includes(e.textContent), e.textContent);
    rd.columnSide = () => null;
    assert.equal(parts(body1, body3)[0], undefined, 'one column');
    assert.ok(folio);
  } finally { globalThis.document = kept; globalThis.Range = range; }
});
test('Shift and a click move the end of what is chosen, over pages only once every page between is laid', async () => {
  const spot = (n, offset) => ({ node: { isConnected: true, n, parentElement: { closest: () => ({ dataset: { n } }) } }, offset });
  const a = spot(2, 4), b = spot(2, 9), c = spot(4, 1), calls = [];
  const rd = reader({ sel: { a, b, from: a }, pages: Array.from({ length: 30 }, (_, n) => ({ n, tl: n === 3 ? null : {} })), caretAt: () => c, before: (x, y) => x.node.n < y.node.n,
    drawSel: () => { calls.push('draw'); return true; }, selPop() {}, hidePop() {}, update() { assert.deepEqual(this.reach, [2, 4]); if (calls.length || this.asked) return; this.asked = true; setTimeout(() => { this.pages[3].tl = {}; calls.push('laid'); }, 60); } });
  await rd.extendTo(0, 0);
  assert.deepEqual(calls, ['laid', 'draw']);
  assert.equal(rd.sel.a, a); assert.equal(rd.sel.b, c); assert.equal(rd.reach, null);
  const before = rd.sel; rd.caretAt = () => spot(25, 0); await rd.extendTo(0, 0);
  assert.equal(rd.sel, before, 'too far: left as it was');
  rd.sel = { a, b }; assert.equal(rd.selFrom(spot(1, 0)), b, 'a word chosen, then a click before it');
});
test('Shift and an arrow move the end by a letter, over the start as well', () => {
  const node = { length: 6, isConnected: true }, rd = reader({ sel: { a: { node, offset: 2 }, b: { node, offset: 4 }, from: { node, offset: 2 } }, handles: {}, selPop() {},
    scroller: { getBoundingClientRect: () => ({ top: 0, bottom: 700 }) }, drawSel() { const { a, b } = this.sel; if (b.offset < a.offset) { this.sel.a = b; this.sel.b = a; } return true; } });
  const at = () => [rd.sel.a.offset, rd.sel.b.offset];
  rd.extendBy('Right'); assert.deepEqual(at(), [2, 5]);
  for (let i = 0; i < 4; i++) rd.extendBy('Left');
  assert.deepEqual(at(), [1, 2]);
});
test('Ctrl+F and Ctrl+P go to the paper pressed last', () => {
  const kept = globalThis.document; globalThis.document = { querySelector: () => null };
  try {
    const did = [], side = (name) => reader({ root: { isConnected: true, contains: (t) => t.in === name }, noteView: null, $: () => ({ hidden: true }), action: (x) => did.push(name + ' ' + x), o: { onShare: (b, print) => did.push(name + (print ? ' print' : ' share')) } });
    const main = side('left'), ref = side('right'); main.peer = ref;
    const press = (key, at, extra = {}) => { let own = false; main.key({ key, ctrlKey: true, target: { in: at, closest: () => null }, preventDefault() { own = true; }, ...extra }); return own; };
    for (const at of ['left', 'right']) { assert.ok(press('f', at)); assert.ok(press('p', at)); }
    assert.deepEqual(did, ['left search', 'left print', 'right search', 'right print']);
    assert.equal(press('p', 'left', { shiftKey: true }), false);
    assert.ok(press('p', 'left', { repeat: true })); assert.equal(did.length, 4, 'held down: one window');
    // the keyboard on 한글: the browser names the letter ㄹ, ㅔ, ㅋ, and the key itself is the same
    assert.ok(press('ㄹ', 'left', { code: 'KeyF' })); assert.ok(press('ㅔ', 'left', { code: 'KeyP' })); assert.deepEqual(did.slice(4), ['left search', 'left print']);
    main.undo = () => did.push('undo'); assert.ok(press('ㅋ', 'left', { code: 'KeyZ' })); assert.ok(press('ㅋ', 'left', { code: 'KeyZ', ctrlKey: false, metaKey: true })); assert.equal(did.filter((x) => x === 'undo').length, 2);
    main.sel = { range: 1 }; main.rangeCopy = () => '글'; main.copy = (t) => did.push(t); assert.ok(press('ㅊ', 'left', { code: 'KeyC' })); assert.equal(did.at(-1), '글'); main.sel = null;
    assert.equal(press('f', 'left', { code: 'KeyU' }), true, 'keys laid out otherwise: the letter counts'); assert.equal(press('ㅌ', 'left', { code: 'KeyX' }), false, 'not ours');
  } finally { globalThis.document = kept; }
});
test('at 125 and 150 percent every page stands on whole pixels of the screen; elsewhere on whole numbers as before', () => {
  const kept = globalThis.window;
  try {
    for (const ratio of [1, 1.25, 1.5, 1.75, 2, 3]) for (const [w, left, top] of [[1536, 0, 48], [1020, 0, 48], [510, 510, 48], [384, 0, 56]]) {
      globalThis.window = { devicePixelRatio: ratio };
      const el = () => ({ style: { setProperty() {} }, classList: { toggle() {} } });
      const rd = reader({ dead: true, zoom: 1, fitScale: () => 1.337, fitOn: () => false, pad: () => 28, root: el(), pagesEl: el(), o: { comparison: true },
        scroller: { clientWidth: w, clientHeight: 700, getBoundingClientRect: () => ({ left, top }) }, pages: Array.from({ length: 5 }, (_, n) => ({ n, w: 595.3, h: 841.9, el: el() })) });
      rd.layout();
      const on = (v) => assert.ok(Math.abs(v * ratio - Math.round(v * ratio)) < 1e-6, `${ratio} ${w}: ${v}`), px = (s) => parseFloat(s);
      for (const p of rd.pages) { on(top + p.top); on(p.cw); on(p.ch); on(left + px(rd.pagesEl.style.marginLeft) + px(p.el.style.marginLeft)); if (Number.isInteger(ratio)) assert.equal(p.cw, Math.round(p.cw)); }
    }
  } finally { globalThis.window = kept; }
});
test('a page the selection runs over keeps its words and lets its picture go once it is out of sight', () => {
  const el = () => ({ classList: { remove() {} }, querySelector: () => null }), pages = Array.from({ length: 12 }, (_, n) => ({ n, el: el(), tl: { remove() {} }, canvas: { remove() {} }, cScale: 1 }));
  const rd = reader({ pages, scale: 1, sel: {}, held: () => new Set([2, 3, 4, 5, 6, 7, 8]), paintWindow: () => [8, 8], keepRange: () => [7, 9], current: () => ({ page: 8 }), retFit() {}, pump() {}, updateInd() {},
    stopPreview() {}, invalidatePaint() {}, cancelTextLayer() {}, dropDetail() {} });
  rd.update();
  const left = (k) => pages.filter((p) => p[k]).map((p) => p.n);
  assert.deepEqual([left('canvas'), left('tl')], [[7, 8, 9], [2, 3, 4, 5, 6, 7, 8, 9]]);
});
test('a kept text of two columns is read again once, and what was written to it meanwhile stays', async () => {
  const kept = globalThis.setTimeout; globalThis.setTimeout = (f) => kept(f, 0);
  try {
    for (const two of [true, false]) {
      let stored = { v: 1, pages: ['옛 글'], outline: ['차례'], paper: { doi: 'x' } };
      const rd = { pages: [{ items: { items: [] }, n: 0 }], setIndex(t) { this.index = t; } }, first = stored; stored = { ...stored, refs: ['그 사이 적힌 것'] };
      const m = await loadPart(new URL('./site/shelf/', import.meta.url), ['app-reading.js'], { S: { reader: rd }, A: { twoColumns: () => two },
        store: { get: async () => stored, put: async (k, id, t) => { stored = t; } }, pdfkit: { textIndex: async () => ({ v: 2, pages: ['새 글'], chars: 3, outline: [] }) } }, { expose: ['readAgain'] });
      await m.readAgain(rd, 'p1', first);
      assert.deepEqual([stored.v, stored.pages, stored.refs, stored.outline, stored.paper], [two ? 2 : 1, [two ? '새 글' : '옛 글'], ['그 사이 적힌 것'], ['차례'], { doi: 'x' }]);
      assert.equal(rd.index?.v, two ? 2 : undefined);
    }
  } finally { globalThis.setTimeout = kept; }
});
