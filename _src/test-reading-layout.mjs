// What stands where while a paper is read follows the room the pages have, not the window: tools in the head and the panel beside
// the pages, or a pill at the foot and the panel over them. A paper whose margins are measured late is fitted late, its place kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart, readerWith } from './lib-module-harness.mjs';

const noop = () => {}, tick = () => new Promise((ok) => setTimeout(ok, 0));
const marks = (...names) => { const s = new Set(names); return { add: (...c) => c.forEach((x) => s.add(x)), remove: (...c) => c.forEach((x) => s.delete(x)), contains: (c) => s.has(c), toggle: (c, on = !s.has(c)) => (on ? s.add(c) : s.delete(c)) }; };
const node = (more = {}) => ({ classList: marks(), querySelectorAll: () => [], style: { setProperty: noop }, hidden: false, textContent: '', offsetWidth: 90, clientWidth: 200, scrollWidth: 200, ...more });

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const here = new URL(dir, import.meta.url);

  test(dir + ' the tools and the panel stand by the width of the pages: 1000 and more, in the head and beside; less, at the foot and over them', async () => {
    const Reader = await readerWith(here, {}), rd = Object.create(Reader.prototype), tools = node(), box = node();
    rd.root = node(); rd.cjMore = noop; rd.$ = (q) => ({ '.rd-tools': tools, '.rd-cj': box, '.rd-ind': node() })[q] || null;
    const at = (width) => { rd.root.clientWidth = width; rd.cjFit(true); return [rd.panelOver() ? 'over' : 'beside', tools.classList.contains('cj-tight') ? 'signs' : 'words']; };
    assert.deepEqual([1536, 1280, 1279, 1000].map(at), [['beside', 'words'], ['beside', 'words'], ['beside', 'signs'], ['beside', 'signs']]);
    assert.deepEqual([999, 768, 384].map(at), [['over', 'words'], ['over', 'words'], ['over', 'words']]);
    // (more colours than the row holds: signs alone on a tablet, their own row on a phone; a head never gets a second row)
    box.scrollWidth = 260;
    const rows = (width) => { at(width); return [tools.classList.contains('cj-row'), tools.classList.contains('cj-tight')]; };
    assert.deepEqual([1536, 820, 384].map(rows), [[false, true], [false, true], [true, false]]);
    // (many papers open: where a name would keep less than 102 px, a case number's room, the buttons' own names go, then − + and 읽기 | 나란히 make
    // room — never the tools to the foot, over the text; settled as the paper opens and when tabs or width change, not while a mark
    // is being made)
    box.scrollWidth = 200;
    let names = [[102, 240], [30, 30]]; rd.root.querySelectorAll = () => names.map(([clientWidth, scrollWidth]) => ({ clientWidth, scrollWidth }));
    const head = (place) => { rd.cjFit(place); return ['tools-up', 'wide', 'named', 'crowd', 'packed'].filter((c) => rd.root.classList.contains(c)).join(' '); };
    rd.root.clientWidth = 1280; assert.equal(head(true), 'tools-up wide named');
    names = [[101, 240]]; assert.deepEqual([head(false), head(true), head(false)], ['tools-up wide named', 'tools-up wide crowd packed', 'tools-up wide crowd packed']);
    rd.root.clientWidth = 820; assert.equal(head(true), '');
  });

  test(dir + ' the page number takes its room from the head as it is drawn, not at the first scroll: no open paper\'s tab is left under another', async () => {
    const Reader = await readerWith(here, {}), rd = Object.create(Reader.prototype), number = { innerHTML: '' }, box = node(), tools = node(); let labels = 0;
    // (five names of 160 px: with the buttons named they stand in 780 px beside the number, and in more once those are signs)
    const strip = { scrollWidth: 820, get clientWidth() { return (rd.root.classList.contains('named') ? 860 : 960) - 10 * number.innerHTML.replace(/<[^>]+>/g, '').length; } };
    Object.assign(rd, { root: node({ clientWidth: 1536 }), cjMore: noop, headFit: noop, markFoot: noop, o: {}, pages: [{}], N: 8, scroller: {}, current: () => ({ page: 0 }), labelOff: () => labels, $: (q) => ({ '.rd-tools': tools, '.rd-cj': box, '.rd-ind': node(), '.rd-tabs': strip, '.rd-tpg': number, '.rd-tools .rd-tpg': number })[q] || null });
    const covered = () => strip.scrollWidth > strip.clientWidth;
    rd.cjFit(true); assert.ok(rd.root.classList.contains('named'));
    labels = 100; rd.updateInd(); assert.match(number.innerHTML, /101.*108쪽/); assert.ok(!covered()); assert.ok(!rd.root.classList.contains('named'));
  });

  test(dir + ' 맨 위로 stands among the tools at every width, however many papers are open: − + make room, never it', () => {
    const rules = readFileSync(new URL('app.css', here), 'utf8').split('\n').filter((l) => /\{ display: none; \}/.test(l)).map((l) => l.slice(0, l.indexOf('{ display: none; }')));
    assert.deepEqual(rules.filter((q) => q.includes('data-a="top"')), []);
    assert.ok(rules.some((q) => q.includes('.rd.packed .rd-tools > .rd-zoom')));
  });

  test(dir + ' the 목차 of a scan not read yet says so; of a paper without contents, that it has none', async () => {
    const Reader = await readerWith(here, {}), said = (scan) => { const box = {}; Object.assign(Object.create(Reader.prototype), { $: () => null, o: { scan: () => scan } }).tocDraw(box); return box.innerHTML.replace(/<[^>]+>/g, ''); };
    assert.deepEqual([said({ doing: '' }), said(null)], ['아직 글자를 읽지 않은 스캔본입니다', '이 문서에는 목차가 없습니다']);
  });

  test(dir + ' margins known only after the paper was laid out are fitted then, once; not in a paper left, fitted already or read whole', async () => {
    const Reader = await readerWith(here, {}), col = { W: 600, H: 800, odd: { l: 60, r: 540 }, even: { l: 60, r: 540 } };
    const open = (more) => { const rd = Object.assign(Object.create(Reader.prototype), { fitText: true, col: null, dead: false, pages: [{}], fits: 0, column: () => measured, refreshFit() { this.fits++; } }, more); rd.fitLate(); return rd; };
    let known; const measured = new Promise((ok) => { known = ok; });
    const peer = { fits: 0, refreshFit() { this.fits++; } }, late = open({ peer }), left = open(), whole = open({ fitText: false }), chosen = open();
    await tick(); assert.equal(late.fits, 0);
    left.dead = true; chosen.fitText = false; known({ col, sizes: [] }); await tick();
    assert.deepEqual([late.fits, late.fitOn(), peer.fits], [1, true, 1]);   // (the paper beside it keeps the same size of type)
    assert.deepEqual([left, whole, chosen].map((r) => [r.fits, r.col]), [[0, null], [0, null], [0, null]]);
    assert.equal(open({ col }).fits, 0);
    // (a page drawn already, perhaps being read, does not change its size under the eyes; two papers side by side do)
    const seen = { pages: [{ canvas: {} }] }, drawn = open(seen); await tick(); assert.deepEqual([drawn.fits, drawn.col], [0, null]);
    drawn.fitLate(true); await tick(); assert.equal(drawn.fits, 1);
    // (a scan: two pages without a word, and it is no longer waited for; the pages after them are read all the same)
    const read = [], store = { getItem: () => null, setItem() {} }, Two = await readerWith(here, { lib: async () => ({}), localStorage: store, pageItems: async (d, i) => { read.push(i); return { page: { W: 600, H: 800, items: i < 5 ? [] : [1] }, pdfPage: { getViewport: () => ({ transform: [] }) }, textContent: { items: [] } }; } });
    for (const [N, words] of [[6, [2]], [1, []]]) { read.length = 0; let at = []; const scan = Object.assign(Object.create(Two.prototype), { N, pages: [], o: { id: 'scan' + N }, doc: {}, A: { textColumn: () => null }, wordless: () => at.push(read.length) }); await scan.column(); assert.deepEqual([at, read.length], [words, N]); }
    const none = open({ column: async () => ({ col: null, sizes: [] }) }); await tick(); assert.equal(none.fits, 0, 'a paper without a column stays as it is');
  });

  test(dir + ' a first opening on a slow device is laid out once, at the size the margins give, before it is seen', async (t) => {
    const part = () => ({ ...node(), dataset: {}, appendChild: noop });
    const Reader = await readerWith(here, { document: { createElement: part, createDocumentFragment: part } }), col = { W: 600, H: 800, odd: { l: 60, r: 540 }, even: { l: 60, r: 540 } };
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const rd = Object.assign(Object.create(Reader.prototype), { N: 1, pages: [], o: {}, fitText: true, col: null, dead: false, pagesEl: part(), buildEnd: noop,
      doc: { getPage: async () => ({ getViewport: () => ({ width: 600, height: 800 }) }) }, column: () => new Promise((ok) => setTimeout(() => ok({ col, sizes: [] }), 3000)), layout() { throw this.col; } });
    const laid = rd.start().catch((c) => c);
    for (let i = 0; i < 6; i++) { for (let k = 0; k < 9; k++) await Promise.resolve(); t.mock.timers.tick(500); }
    assert.deepEqual(await laid, col);
  });

  test(dir + ' a 한글 file opens larger on a wide screen, as printed on a phone, and at the size chosen before on both; only a choice is kept', async () => {
    const kept = new Map(), part = () => ({ ...node(), addEventListener: noop, querySelector: part });
    const { HwpView } = await loadPart(here, 'app-hwp.js', { keyboardRoom: () => noop, navigator: { userAgent: '', maxTouchPoints: 0 }, ResizeObserver: class { observe() {} }, I: {}, $: (q, root) => root.querySelector(q),
      document: { hidden: false, addEventListener: noop, createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 1 }) }) }) },
      localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) } });
    HwpView.prototype.paint = noop;
    const open = (width) => new HwpView({ ...part(), clientWidth: width }, { name: '초안.hwpx' }, {}, null);
    assert.deepEqual([1536, 700, 699, 384].map((w) => open(w).zoom), [1.3, 1.3, 1, 1]); assert.equal(kept.size, 0);
    open(1536).act('more');
    assert.deepEqual([1536, 384].map((w) => open(w).zoom), [1.4, 1.4]);
  });
}
