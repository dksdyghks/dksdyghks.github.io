// 논문에서 메모를 누르면: 대목이 바로 담기고, 알림이 글을 가리지 않는 자리에 서며, 내 말은 쓰고 싶을 때만 쓴다. 이름은 지어낸 것.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readerWith } from './lib-module-harness.mjs';

const noop = () => {}, near = (l, t, w, h) => ({ left: l, top: t, width: w, height: h, right: l + w, bottom: t + h });
class Classes extends Set {
  constructor(el) { super(); this.el = el; }
  contains(c) { return this.has(c); } add(...c) { c.forEach((x) => super.add(x)); } remove(...c) { c.forEach((x) => this.delete(x)); }
  toggle(c, on = !this.has(c)) { if (on) super.add(c); else this.delete(c); return on; }
}
const element = (box = near(0, 0, 0, 0), x = {}) => {
  const e = { dataset: {}, hidden: false, textContent: '', value: '', style: { setProperty(k, v) { this[k] = v; } }, ears: {}, box, getBoundingClientRect: () => e.box, get offsetHeight() { return e.box.height; }, setAttribute: noop, setSelectionRange: noop, scrollTop: 0, scrollHeight: 0, contains: (y) => y === e || y?.of === e,
    addEventListener: (k, f) => { e.ears[k] = f; }, matches: (q) => q.split(',').some((c) => e.classList.contains(c.trim().slice(1))), closest: () => null, focus() { e.focused = (e.focused || 0) + 1; }, ...x };
  e.classList = new Classes(e);
  Object.defineProperty(e, 'className', { get: () => [...e.classList].join(' '), set: (v) => { e.classList.clear(); v.split(/\s+/).filter(Boolean).forEach((c) => e.classList.add(c)); } });
  return e;
};

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  // a paper open in a window of this width: its text ends at `text`; the right column open or not
  const open = async ({ width = 1536, text = 1000, column = false, mouse = width >= 1000, kept = { id: 'n1', fresh: true, words: '', most: 4000, issues: [], recent: ['선거제도'] } } = {}) => {
    const timers = [], log = [], now = { again: false }, doc = { activeElement: null, querySelector: () => null, body: element() }, wide = width >= 1000;
    const Reader = await readerWith(new URL(dir, import.meta.url), { document: doc, window: { innerHeight: 800 }, innerHeight: 800, innerWidth: width, matchMedia: (q) => ({ matches: q.includes('fine') === mouse }),
      setTimeout: (f, ms) => { const t = { f, ms }; timers.push(t); return t; }, clearTimeout: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); } });
    const r = Object.assign(Object.create(Reader.prototype), { host: { classList: { contains: () => false } } }), parts = {}, pages = column && wide ? width - 316 : width;
    const box = parts['.rd-slip'] = element(near(0, 0, 264, 200)), words = parts['.rd-slip textarea'] = element(undefined, { localName: 'textarea', of: box, focus() { doc.activeElement = words; words.focused = (words.focused || 0) + 1; } });
    Object.assign(r, { $: (q) => (parts[q] ||= element(undefined, { of: q.startsWith('.rd-slip') || q === '.sl-is' ? box : null })), root: element(near(0, 0, width, 800), { isConnected: true }),
      scroller: element(near(0, 48, pages, 752), { scrollTop: 0, clientWidth: pages, clientHeight: 752, scrollBy: noop }), pages: [{ n: 0, cw: 900, ch: 1200, edge: 0.1, tl: {}, el: element(near(text + 90 - 900, 60, 900, 1200)) }], pageAtY: () => 0, panelOver: () => !wide,
      sel: { range: {} }, tintNodes: [{ getBoundingClientRect: () => near(200, 300, 400, 40) }], clearSel() { this.sel = null; log.push('selection gone'); }, hidePop: () => log.push('bar gone'), showPop: noop, focusPages: () => { doc.activeElement = r.scroller; log.push('pages'); }, paintUndo: noop, undoStack: [], memos: null, action: (a) => log.push(['did', a]), zoomBy: () => log.push('zoom'), navKey: (e) => /Page|Arrow|^ $/.test(e.key) && !!log.push(['page', e.key]), editMemo: (at) => log.push(['window', at.quote]), memoAnchor: () => ({ p: 0, end: 0, y: 0.2, rect: [0.1, 0.2, 0.5, 0.03], quote: ' 고른 대목 ' }), memoLines: () => null, sayScroll: noop,
      o: { backCloses: () => noop, passages: { keep: async (at) => { log.push(['kept', at.quote]); return kept; }, write: (t) => log.push(['write', t]), close: () => log.push('closed'), again: async () => now.again, drop: async (fresh, gone, id) => { log.push(['drop', fresh, id]); if (!now.stuck) gone(); }, issue: async (name) => { log.push(['issue', name]); return { issues: [name] }; } } } });
    r.slipWire?.(); r.$('.rd-panel').hidden = !column;
    const bar = () => { r.selPop(); return r.$('.rd-pop'); }, button = (data) => { const b = { dataset: data, textContent: '선거제도', closest: () => b }; return { target: b }; }, settle = () => new Promise(setImmediate);
    const press = async () => { bar().onclick(button({ act: 'memo' })); await settle(); };
    const key = (key, target = doc.activeElement || element(), x = {}) => { const e = { key, target, preventDefault() { e.defaultPrevented = true; }, ...x }; r.key(e); return e; }, bare = () => { r.$('.rd-note').hidden = true; r.$('.rd-find').hidden = true; r.sel = r.popKind = null; };
    words.closest = (q) => (/textarea/.test(q) ? words : null);
    return { r, box, words, log, timers, bar, press, settle, now, doc, key, bare, focus: () => { doc.activeElement = words; box.ears.click({ target: words }); }, tap: async (sl) => { box.ears.click({ target: { closest: () => ({ dataset: { sl }, textContent: '선거제도' }) } }); await settle(); }, type: (t) => { words.value = t; box.ears.input({ target: words }); }, title: () => r.$('.rd-slip b').textContent, drop: () => r.$('.rd-slip [data-sl="drop"]').textContent };
  };

  test(dir + ' 메모를 한 번 누르면 묻는 창 없이 담기고, 담았다고 알린 뒤 읽던 자리로 돌아간다. 담기 단추는 따로 없다', async () => {
    const d = await open({ mouse: false }); assert.doesNotMatch(d.bar().innerHTML, /담기/); await d.press();
    assert.deepEqual(d.log.filter((x) => x[0] === 'window' || x[0] === 'kept'), [['kept', '고른 대목']]); assert.equal(d.r.sel, null); assert.equal(d.log.at(-1), 'pages');
    assert.deepEqual([d.box.hidden, d.title(), d.drop(), d.words.focused], [false, '담았습니다', '되돌리기', undefined]);
  });
  test(dir + ' 알림은 넓은 화면에서 글 위에 서지 않는다: 열린 오른쪽 칸 아래, 닫혔으면 여백, 여백이 없으면 면 아래 줄. 좁은 화면에서는 도구 자리의 한 줄이다', async () => {
    const at = async (o) => { const d = await open(o); await d.press(); return ['foot', 'side', 'margin', 'under'].filter((c) => d.box.classList.contains(c)).concat(d.box.classList.contains('open') ? 'box' : 'line').join(' '); };
    assert.deepEqual([await at({ column: true }), await at({}), await at({ width: 1180, text: 1100 }), await at({ width: 1020, text: 980, mouse: true }), await at({ width: 384, text: 380 })], ['side box', 'margin box', 'under line', 'under line', 'foot line']);
  });
  test(dir + ' 한 줄짜리 알림은 두면 스스로 사라지고, 쓰는 중이면 남는다. 쓴 말은 치는 대로 넘어가고 단추는 삭제가 된다', async () => {
    let d = await open({ width: 384, text: 380 }); await d.press(); assert.equal(d.timers.at(-1).ms, 7000); d.timers.at(-1).f(); assert.deepEqual([d.box.hidden, d.log.at(-1)], [true, 'closed']);
    d = await open({ width: 384, text: 380 }); await d.press(); await d.tap('write'); assert.equal(d.words.focused, 1); assert.equal(d.timers.filter((t) => t.ms === 7000).length, 0);
    d.type('내'); d.type('내 말'); assert.deepEqual(d.log.filter((x) => x[0] === 'write').map((x) => x[1]), ['내', '내 말']); assert.equal(d.drop(), '지우기');
    d.r.panelOver = () => false; d.r.scroller.clientWidth = 1536; d.r.slipFit(); assert.deepEqual([d.box.hidden, d.words.value, d.box.classList.contains('open')], [false, '내 말', true]);   // (the iPad turned)
    d.r.slipShut(); assert.deepEqual([d.box.hidden, d.log.at(-2), d.log.at(-1)], [true, 'closed', 'pages']);
  });
  test(dir + ' 되돌리기와 쟁점은 한 번이다. 전에 담은 대목이면 담았다고 하지 않고 그 메모와 쓴 말을 연다', async () => {
    let d = await open(); await d.press(); await d.tap('issue'); assert.deepEqual(d.log.at(-1), ['issue', '선거제도']); assert.match(d.r.$('.sl-is').innerHTML, /aria-pressed="true">선거제도/);
    await d.tap('drop'); assert.ok(d.log.some((x) => x[0] === 'drop' && x[1] === true)); assert.equal(d.box.hidden, true); assert.deepEqual(d.r.undoStack, []);
    d = await open({ width: 384, text: 380, kept: { id: 'n0', fresh: false, words: '전에 쓴 말', most: 4000, issues: [], recent: [] } }); await d.press(); assert.deepEqual([d.title(), d.words.value, d.drop(), d.box.classList.contains('open')], ['메모', '전에 쓴 말', '지우기', true]);
  });
  test(dir + ' 저장하지 못했으면 고른 대목과 막대가 남고, 글이 없는 스캔에서는 전처럼 쓰는 창이 열린다', async () => {
    let d = await open({ kept: null }), shown = 0; d.r.showPop = () => shown++; await d.press(); assert.ok(d.r.sel); assert.equal(shown, 2); assert.equal(d.title(), '');
    d = await open(); d.r.memoAnchor = () => ({ p: 0, end: 0, y: 0.2, rect: [0.1, 0.2, 0.5, 0.03], quote: ' ' }); await d.press(); assert.deepEqual(d.log.filter(Array.isArray), [['window', ' ']]);
  });
  test(dir + ' Esc는 알림을 닫고, 그다음 Esc가 검색을, 그다음이 나란히 놓은 글을 닫는다. 어느 쪽도 논문을 닫지 않는다', async () => {
    const d = await open({ mouse: false }); await d.press(); d.bare(); d.r.$('.rd-find').hidden = false; d.r.action = (a) => { d.log.push(['did', a]); d.r.$('.rd-find').hidden = true; };
    const peer = { root: element(), noteView: null, $: (q) => (q === '.rd-note' || q === '.rd-find' ? element(undefined, { hidden: true }) : element()) }; let beside = true;
    d.key('Escape'); assert.equal(d.box.hidden, true); d.key('Escape'); assert.deepEqual(d.log.at(-1), ['did', 'closefind']);
    await d.r.keepMemo({ p: 0, end: 0, y: 0.2, rect: [0.1, 0.2, 0.5, 0.03], quote: '대목' }); Object.assign(d.r, { peer, endCompare: () => { beside = false; } });
    d.key('Escape'); assert.deepEqual([d.box.hidden, beside], [true, true]); d.key('Escape'); assert.equal(beside, false);
  });
  test(dir + ' PC에서는 메모를 누르고 바로 치면 첫 글자부터 내 말이 되고, 치기 전에는 쪽 넘기는 키와 되돌리기가 논문의 것이다', async () => {
    for (const o of [{}, { width: 1020, text: 980 }]) {
      const d = await open(o); await d.press(); d.bare(); assert.equal(d.doc.activeElement, d.words);
      const page = d.key('PageDown'); assert.ok(page.defaultPrevented); assert.deepEqual(d.log.at(-1), ['page', 'PageDown']); assert.equal(d.key('ㅎ').defaultPrevented, undefined, 'a letter is the box’s');
      if (o.width) { d.timers.at(-1).f(); assert.equal(d.box.hidden, true, 'a line let be goes'); await d.r.keepMemo({ p: 0, end: 0, y: 0.2, rect: null, quote: '대목' }); }
      d.type('형'); assert.deepEqual([d.box.classList.contains('open'), d.log.filter((x) => x[0] === 'write')], [true, [['write', '형']]]);
      const n = d.log.length; assert.equal(d.key(' ').defaultPrevented, undefined); assert.equal(d.key('z', d.words, { ctrlKey: true }).defaultPrevented, undefined); assert.equal(d.log.length, n, 'its own keys once written in');
    }
    const t = await open({ width: 820, text: 800, mouse: false }); await t.press(); t.bare(); assert.equal(t.words.focused, undefined, 'no keyboard comes up by itself'); t.key('PageDown'); t.key('a', t.r.scroller, { ctrlKey: true }); assert.equal(t.words.focused, undefined);
    t.key('ㅎ', t.r.scroller); assert.deepEqual([t.words.focused, t.box.classList.contains('open')], [1, true]);
  });
  test(dir + ' 되돌리기 단추와 Ctrl+Z는 마지막에 한 일을 되돌린다: 담은 메모가 먼저이고, 그 앞의 형광펜은 남는다', async () => {
    const d = await open(), back = []; d.r.unchange = (e) => back.push(e); d.r.remember([['h1', null]]); await d.press(); d.bare();
    d.now.stuck = true; d.key('z', undefined, { ctrlKey: true }); await d.settle(); assert.deepEqual([d.log.at(-1), back, d.r.undoStack.length], [['drop', true, ''], [], 2]);   // (kept after all: still the last thing done)
    d.now.stuck = false; d.r.slipShut(); d.r.memos = [{ id: 'n1' }]; d.r.undo(); await d.settle(); assert.deepEqual([d.log.at(-1), back, d.r.undoStack.length], [['drop', true, 'n1'], [], 1]);
    d.r.remember({ memo: 'n2' }); d.r.memos = []; d.r.undo(); assert.deepEqual([back, d.r.undoStack.length], [[[['h1', null]]], 0]);   // (n2 was deleted elsewhere meanwhile)
    // n4 deleted from the list: 되돌리기 brings n4 back, and does not take n3 away
    const did = []; d.r.o.passages.drop = async (fresh, gone, id) => { did.push('drop ' + id); gone(() => did.push('back ' + id)); };
    d.r.remember({ memo: 'n3' }); d.r.remember({ memo: 'n4' }); d.r.memos = [{ id: 'n3' }]; await d.r.slipDrop('n4', false); d.r.undo(); d.r.undo(); await d.settle(); assert.deepEqual(did, ['drop n4', 'back n4'], 'pressed twice at once, n3 stays');
    d.r.memos.push({ id: 'n4' }); d.r.undo(); await d.settle(); assert.deepEqual([did[2], d.r.undoStack.length], ['drop n4', 1]);   // (and once more: n4, kept last, goes; n3 stays)
    // brought back by the notice instead: 되돌리기 is for what was done before that (n3 taken away, once and for all)
    d.r.memos = [{ id: 'n3' }]; await d.r.slipDrop('n4', false); d.r.memos.push({ id: 'n4' }); d.r.undo(); await d.settle(); assert.deepEqual([did.slice(3), d.r.undoStack.length], [['drop n4', 'drop n3'], 0]);
  });
  test(dir + ' 폰에서 논문을 두드리면 한 줄 알림도 비켜난다. 두 번 두드려 확대하는 것은 메모 위에서도 된다', async () => {
    const d = await open({ width: 384, text: 380 }), { sel } = d.r; await d.press(); d.bare(); assert.equal(d.box.classList.contains('open'), false); d.r.pageUnder = () => null;
    d.r.tap(200, 300, 'touch'); assert.equal(d.box.hidden, true);
    // (the tap itself does what it would: here a citation under it; beside a memo opened to be written, it only closes that)
    const cited = []; Object.assign(d.r, { caseAt: () => ({ i: 0 }), refPop: () => cited.push(1), pageUnder: () => ({ el: element(near(0, 0, 100, 100)) }) });
    for (const write of [false, true]) { Object.assign(d.r, { lastTap: null, sel }); await d.press(); assert.ok(d.r.slip); if (write) await d.tap('write'); d.bare(); d.r.tap(200, 300, 'touch'); assert.deepEqual([d.box.hidden, cited.length], [true, 1]); }
    d.r.pageUnder = () => null;
    // two quick taps on a passage kept: the first opens its memo, and the page still comes closer
    let closer = 0; Object.assign(d.r, { dblZoom: () => closer++, slip: { at: { p: 0, y: 0 } }, lastTap: { x: 200, y: 300, t: Date.now() } }); d.r.tap(200, 300, 'touch'); assert.deepEqual([closer, d.r.slip], [1, null]);
  });
  test(dir + ' 되돌리지 못했으면 알림과 쓰던 칸이 남는다. 다른 기기가 고친 말은 알림에 나타나고, 지웠으면 알림도 사라진다', async () => {
    const d = await open(); await d.press(); d.now.stuck = true; await d.tap('drop'); assert.equal(d.box.hidden, false); d.type('말'); assert.deepEqual(d.log.at(-1), ['write', '말']);
    d.now.again = { words: '폰에서 쓴 말', issues: ['가'] }; await d.r.slipAgain(); assert.deepEqual([d.words.value, d.drop()], ['폰에서 쓴 말', '지우기']); assert.match(d.r.$('.sl-is').innerHTML, /aria-pressed="true">가</);
    d.now.again = null; await d.r.slipAgain(); assert.equal(d.box.hidden, true);
  });
  test(dir + ' 쟁점 단추는 눌러도 자리를 바꾸지 않고, 고른 새 쟁점은 끝에 붙는다. 한 줄 알림에는 단추가 셋뿐이라 이미 담긴 쟁점으로 읽히지 않는다', async () => {
    const d = await open({ kept: { id: 'n1', fresh: true, words: '', most: 4000, issues: [], recent: ['가', '나', '다'] } }); await d.press(); const names = () => [...d.r.$('.sl-is').innerHTML.matchAll(/aria-pressed="(\w+)">([^<]+)</g)].map((m) => m[2] + (m[1] === 'true' ? '*' : '')).join(' ');
    for (const [issues, shown] of [[['나'], '가 나* 다'], [['다', '나'], '가 나* 다*'], [['다', '새'], '가 나 다* 새*'], [[], '가 나 다 새']]) { d.r.o.passages.issue = async () => ({ issues }); await d.tap('issue'); assert.equal(names(), shown); }
  });
  test(dir + ' 전에 담은 메모는 줄이든 점이든 목록의 수정이든 같은 칸에서 열린다. 겹친 메모는 고르게 하고, 글이 없는 메모만 전의 창에서 연다', async () => {
    const d = await open({ width: 384, text: 380 }), did = [], m = { id: 'n0', p: 0, end: 0, y: 0.2, rect: [0.1, 0.2, 0.5, 0.03], quote: '대목', body: '말' }; d.r.o.passages.keep = async (at) => { did.push(at.id); return { id: 'n0', fresh: false, words: '말', most: 4000, issues: [], recent: [] }; };
    d.r.sel = null; Object.assign(d.r, { leave: noop, hideNote: noop, setPanel(on) { d.r.$('.rd-panel').hidden = !on; }, scrollToPage: () => did.push('there'), memos: [m] }); d.r.memoPop([m], 1, 1); await d.settle(); assert.deepEqual([did, d.title(), d.words.value, d.box.classList.contains('open'), d.words.focused], [['n0'], '메모', '말', true, undefined]);
    d.r.$('.rd-panel').hidden = false; d.r.openMemo(m); await d.settle(); assert.deepEqual([did, d.r.$('.rd-panel').hidden], [['n0', 'there', 'n0'], true]);
    d.r.openMemo({ ...m, quote: '' }); assert.deepEqual(d.log.at(-1), ['window', '']);
  });
  test(dir + ' 내 말 칸은 쓴 만큼 자란다', async () => {
    const d = await open(); await d.press(); d.words.scrollHeight = 84; d.type('한 줄'); assert.equal(d.words.style.height, '84px'); d.words.scrollHeight = 190; d.type('한 줄\n두 줄'); assert.equal(d.words.style.height, '190px');
  });

  // a page of letters, each 10 px wide on lines of 20 letters, in one or two columns: the words laid over it, played
  const laid = async (texts, columns = 1) => {
    const node = (data) => ({ data, length: data.length, nodeType: 3 }), wide = 20, high = 5, spot = (n, i) => { const k = n.at + i, line = Math.floor(k / wide), col = columns === 1 ? 0 : Math.floor(line / high); return near(10 + col * 300 + (k % wide) * 10, 10 + (columns === 1 ? line : line % high) * 20, 10, 16); };
    const pages = texts.map((lines, n) => { let at = 0; const nodes = lines.map((s) => { const x = Object.assign(node(s), { at, page: n }); at += s.length; return x; }); return { n, tl: { nodes }, cw: 600, ch: 1000, edge: 0.1, el: element(near(0, 0, 600, 1000)) }; });
    const range = () => ({ setStart(n, o) { this.a = [n, o]; }, setEnd(n, o) { this.z = [n, o]; }, letters() { const out = []; for (const p of pages) for (const n of p.tl.nodes) for (let i = 0; i < n.length; i++) { const k = (p.n * 1e6) + n.at + i; if (k >= this.a[0].page * 1e6 + this.a[0].at + this.a[1] && k < this.z[0].page * 1e6 + this.z[0].at + this.z[1]) out.push([n, i]); } return out; },
      getClientRects() { return this.letters().map(([n, i]) => spot(n, i)); }, getBoundingClientRect() { return this.getClientRects()[0]; } });
    const Reader = await readerWith(new URL(dir, import.meta.url), { NodeFilter: {}, document: { createElement: () => ({ style: {} }), createRange: range, createTreeWalker: ({ nodes }) => { let i = -1; return { get currentNode() { return nodes[i]; }, nextNode: () => ++i < nodes.length }; } } });
    const r = Object.assign(Object.create(Reader.prototype), { pages, o: {}, rangeCopy: (g) => g.letters().map(([n, i]) => n.data[i]).join('').replace(/\d\)/g, ''),
      marksFromRange: (g) => pages.map((p) => { const by = new Map(); for (const [n, i] of g.letters()) if (n.page === p.n) { const b = spot(n, i), k = b.top + (b.left >= 310 ? 1e4 : 0), was = by.get(k) || b; by.set(k, near(was.left, was.top, b.right - was.left, 16)); } return { p: p.n, rects: [...by.values()].sort((a, b) => a.top - b.top).map((b) => [b.left / 600, b.top / 1000, b.width / 600, b.height / 1000]) }; }).filter((m) => m.rects.length) });
    const choose = (p, text) => { const n = pages[p].tl.nodes.find((x) => x.data.includes(text[0])), z = pages.flatMap((x) => x.tl.nodes).find((x) => x.data.includes(text[1])), g = range(); g.setStart(n, n.data.indexOf(text[0])); g.setEnd(z, z.data.indexOf(text[1]) + text[1].length); return g; };
    return { r, choose };
  };
  const LETTERS = '첫째문장은선거의자유를말한다.둘째문장은평등을말하고길게이어진다.3)셋째문장은입법자가정할한계를말하고끝난다.넷째문장은심사의강도를말하며이쪽의끝에닿는다.';
  test(dir + ' 밑줄은 담은 대목의 모든 줄에 그어지고 다음 쪽으로도 이어진다. 어느 줄을 두드려도 그 메모이다', async () => {
    const { r, choose } = await laid([[LETTERS], ['다음쪽의첫문장도같은글이다.그리고끝.']]), id = (at, x) => ({ ...at, id: x, body: '' });
    const at = r.memoAnchor(choose(0, ['둘째문장', '한계를말하고'])), lines = r.memoLines(id(at, 'a')); assert.equal(at.quote.includes('3)'), false); assert.equal(lines.get(0).length, 3);
    const chosen = choose(0, ['넷째문장', '첫문장도']), over = r.memoAnchor(chosen); assert.deepEqual([over.p, over.end], [0, 1]); assert.deepEqual([...r.memoLines(id(over, 'b'))], r.marksFromRange(chosen).map((m) => [m.p, m.rects])); assert.equal(r.memoLines(id(over, 'b')).size, 2);
    r.memos = [id(at, 'a')]; const layer = { replaceChildren(...x) { this.lines = x; } }; r.overlay = () => layer; r.drawMemos(); const last = lines.get(0).at(-1); assert.deepEqual(r.memosUnder(r.pages[0], last[0] + 0.01, last[1] + 0.005).map((m) => m.id), ['a']);
    assert.equal(r.memoLines({ ...id(at, 'c'), quote: '이 논문에 없는 문장이다.' }), null);   // (its first line alone)
    assert.equal(r.memoLines({ ...id(at, 'd'), y: 0.8, rect: [0.1, 0.8, 0.3, 0.02] }), null, 'the same words far from its place are not it');
    r.pages[1].tl = null; assert.equal(r.memoLines({ ...id(over, 'e') }), null); r.pages[1].tl = { nodes: [] }; assert.equal(r.memoLines({ ...id(over, 'f') }), null);
  });
  test(dir + ' 두 단에 걸친 대목은 시작한 왼쪽 단의 줄에서 시작하고, 거기에 밑줄과 점이 선다', async () => {
    const { r, choose } = await laid([[LETTERS + LETTERS.replace(/[가-힣]/g, '나')]], 2), n = r.pages[0].tl.nodes[0]; assert.ok(n.length > 120);
    const at = r.memoAnchor(choose(0, ['이쪽의끝', '닿는다.나나나'])); assert.ok(at.rect[0] < 0.5 && at.y > 0.05, JSON.stringify(at)); assert.ok(r.memoLines({ ...at, id: 'a' }).get(0).length >= 1);
    const g = choose(0, ['심사의', '닿는다']); g.setEnd(n, 118); const two = r.memoAnchor(g); assert.ok(two.rect[0] < 0.5 && two.y > 0.05); assert.ok(r.memoLines({ ...two, id: 'b' }).get(0).some((b) => b[0] >= 0.5));
  });
}
