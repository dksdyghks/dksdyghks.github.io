// What a shakedown of 12.24–25 found broken in the app (_src/kci-harvest/SHAKEDOWN-20261225.md): a line that goes, a server that goes
// quiet, a part of the app or this device's storage that fails. Papers and names here are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart, loadShelf, readerWith } from './lib-module-harness.mjs';

const noop = () => {}, never = new Promise(noop), tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const soon = (p, ms = 500) => Promise.race([p.then((v) => ['came', v], (e) => ['failed', e]), tick(ms).then(() => ['waits'])]);
const slice = (src, a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };

for (const room of ['site/shelf/', '../1502/', '../0608/']) {
  const dir = new URL(room, import.meta.url), text = (f) => readFileSync(new URL(f, dir), 'utf8');

  test(room + ' the bookmarks are read from this device alone: the shelf does not wait for the paper index, whose journals come later', async () => {
    let come; const shown = [], x = { t: '가상청의 권한', a: ['김가온'], y: '2024', kci: 'ART009000001', journal: '가상법학' };
    const env = { store: { get: async (s, k) => (k === 'paperFav' ? { 'k:ART009000001': { at: Date.now(), on: true, x } } : null) }, kci: { twice: {} }, papers: { norm: String, mainTitle: String, doiKey: String },
      kciq: { journals: () => new Promise((r) => { come = r; }), dropped: async () => ({}) }, ppJournalOf: (l) => (y) => l.find((j) => j[0] === y.journal), document: { querySelectorAll: () => { shown.push(1); return []; }, querySelector: () => null } };
    const f = await loadPart(dir, 'app-favs.js', env);
    assert.equal((await soon(f.favLoad()))[0], 'came'); assert.equal(f.FV.map['k:ART009000001'].x.sere, undefined);
    come([['가상법학', '한국가상법학회', 9, 'SER000000001']]); await tick(5);
    assert.equal(f.FV.map['k:ART009000001'].x.sere, 'SER000000001'); assert.equal(shown.length, 1);
  });

  test(room + ' a paper asked of a server that says nothing is given up; one that comes slowly is not', async () => {
    const tasks = [], pdfjs = { getDocument: () => { let ok; const t = { promise: new Promise((r) => { ok = r; }), ok: (d) => ok(d), destroy: async () => { t.gone = true; } }; tasks.push(t); return t; } };
    const { openUrl } = await loadPart(dir, 'pdfkit.js', {}, { replace: { engine: async () => pdfjs } });
    const [how, e] = await soon(openUrl('u', {}, 40)); assert.deepEqual([how, e?.code, tasks[0].gone], ['failed', 'timeout', true]);
    const slow = openUrl('u', {}, 60); await tick(); for (let i = 0; i < 4; i++) { await tick(30); tasks[1].onProgress({ loaded: i }); } tasks[1].ok('doc');
    assert.deepEqual(await soon(slow), ['came', 'doc']); await tick(80); assert.equal(tasks[1].gone, undefined);
    const told = [], left = openUrl('u', {}, 60, (n) => { told.push(n); return n < 0.5; }); await tick(); tasks[2].onProgress({ loaded: 1, total: 4 }); tasks[2].onProgress({ loaded: 2, total: 4 });   // (no longer wanted: the rest is not fetched)
    const [, why] = await soon(left); assert.deepEqual([told, why?.message, tasks[2].gone], [[0.25, 0.5], 'left', true]);
    assert.match(text('app-reading.js'), /\(e\.code === 'timeout' \|\| api\.serverDown\(\)\) && !S\.cached\.has\(id\) \? '서버에 연결할 수 없어 열지 못했습니다/);
  });

  test(room + ' 다시 불러오기: a part that failed, or left no trace, is asked of the server again before the page is read again; what came is not', async () => {
    const page = text('index.html'), own = slice(page, '  function fresh() {', '  function stuck() {'); assert.match(own, /window\.__shelfFresh = fresh;/);
    const asked = [], at = 'https://example.invalid/1/', win = {}; let read = 0;
    const e = (n, transferSize) => ({ name: at + n, transferSize });
    Function('window', 'location', 'navigator', 'performance', 'document', 'fetch', 'setTimeout', own + 'fresh();')(win, { href: at + '#r=a', reload: () => { read++; } }, {}, { getEntriesByType: () => [e('came.js?v=1', 900), e('failed.js?v=1', 0), e('data.json', 0), { name: 'https://other.invalid/x.js?v=1', transferSize: 0 }] },
      { querySelector: () => ({ textContent: '{"imports":{"./came.js":"./came.js?v=1","./failed.js":"./failed.js?v=1","./cut.js":"./cut.js?v=1"}}' }) }, async (u, o) => { asked.push([u.slice(at.length), o.cache, read]); return { ok: true, blob: async () => 1 }; }, noop);
    await tick(20); assert.deepEqual(asked, [['', 'reload', 0], ['cut.js?v=1', 'reload', 0], ['failed.js?v=1', 'reload', 0]]); assert.equal(read, 1);
  });

  test(room + ' the writer of marks did not come: no PDF is made, and the paper is not said to be locked', async () => {
    const drawn = [], env = { './annot.js': Promise.reject(new TypeError('Failed to fetch')), getBytes: async () => new Blob(['%PDF']), loadMarks: async () => [{ id: 'm' }], stem: (n) => n.replace(/\.pdf$/, ''), pdfkit: { flattenWithMarks: async (o) => { drawn.push(1); return o; } } };
    env['./annot.js'].catch(noop);
    const lost = await loadPart(dir, 'app-share.js', env, { expose: ['makePdf'] }); await assert.rejects(lost.makePdf({ id: 'a', name: '가.pdf' }, true), /fetch/); assert.equal(drawn.length, 0);
    const locked = await loadPart(dir, 'app-share.js', { ...env, './annot.js': { buildAnnotatedPdf: async () => { throw new Error('encrypted'); } } }, { expose: ['makePdf'] });
    assert.match((await locked.makePdf({ id: 'a', name: '가.pdf' }, true)).note, /^잠긴 PDF라/); assert.equal(drawn.length, 1);
  });

  test(room + ' 참고문헌 whose part did not come says so', async () => {
    const run = async (part) => { const said = []; await Function('k', 'keepWords', 'labnext', 'data', 'sourced', 'NONE', 'toast', `return (async () => { ${slice(text('app-memo-view.js'), "if (k === 'refs')", "\n  if (k === 'backup')")} })()`)('refs', async () => {}, part, { cards: [] }, () => true, '', (t) => said.push(t)); return said; };
    assert.deepEqual(await run(async () => undefined), ['만들지 못했습니다. 다시 시도해 주세요.']); assert.deepEqual(await run(async () => true), []);
    const { refsDialog } = await import(new URL('labnext.js', dir).href); assert.equal(await refsDialog({ live: () => false }, []), true);   // (nothing to say of it)
  });

  test(room + ' storage that refuses says why (the browser names it on the request first)', async () => {
    const full = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    const indexedDB = { open: () => { const r = {}; setTimeout(() => { r.result = { transaction: () => { const t = { error: null, objectStore: () => ({ put: noop }) }; setTimeout(() => t.onerror({ target: { error: full } })); return t; } }; r.onsuccess(); }); return r; } };
    const { put } = await loadPart(dir, 'store.js', { indexedDB, IDBRequest: class {} }); await assert.rejects(put('kv', 'a', 1), (e) => e === full);
  });

  test(room + ' a cover this device cannot keep is shown all the same', async () => {
    const span = { dataset: { thumb: 'a' }, style: {}, classList: { add: (c) => { span.has = c; } } };
    const { loadThumb } = await loadPart(dir, 'app-list.js', { store: { get: async () => null, put: async () => { throw new Error('full'); } }, api: { getMeta: async () => new Blob(['x']) }, fgWait: noop, navigator: { onLine: true }, IntersectionObserver: class { observe() {} } }, { expose: ['loadThumb'] });
    await loadThumb(span); assert.equal(span.has, 'has');
    const sent = [], { sendThumb } = await loadPart(dir, 'app-upload.js', { store: { put: async () => { throw new Error('full'); } }, api: { putMeta: async (id, k) => { sent.push([id, k]); } }, pdfkit: { thumbnail: async () => new Blob(['x']) } }, { expose: ['sendThumb'] });
    assert.equal(await sendThumb('a', {}), true, 'the server has it'); assert.deepEqual(sent, [['a', 'thumb']]);
  });

  test(room + ' a paper opened at a passage found: the place it was being read at is the way back; with none, no page is called the one read', async () => {
    const part = () => ({ style: {}, dataset: {}, classList: { add: noop, remove: noop, contains: () => false }, appendChild: noop, setAttribute: noop, removeAttribute: noop, querySelectorAll: () => [], focus: noop });
    const Reader = await readerWith(dir, { document: { createElement: part, createDocumentFragment: part }, HAS_HAN: /[一-龥]/, hangulize: String, soft: String, searchForm: String });
    const open = async (at, texts = Array(150).fill('가상').map((t, i) => (i === 101 ? '머리말 비례원칙' : t))) => {
      const parts = {}, scroller = { ...part(), clientHeight: 800, clientWidth: 600, scrollWidth: 600, scrollHeight: 150 * 1212, scrollLeft: 0, scrollTop: 0, scrollTo({ top }) { this.scrollTop = top; } };
      const rd = Object.assign(Object.create(Reader.prototype), { N: 150, pages: [], o: { at }, scale: 1, allMarks: [], scroller, root: part(), pagesEl: part(), texts, doc: { getPage: async () => ({ getViewport: () => ({ width: 600, height: 1200 }) }) }, $: (q) => (parts[q] ||= { ...part(), hidden: false, insertAdjacentHTML: noop, querySelector: () => part() }), firstPaint: async () => {}, layout() { this.pages.forEach((p, i) => Object.assign(p, { top: 12 + 1212 * i, ch: 1200, cw: 600 })); } });
      for (const k of ['buildEnd', 'drawAllMarks', 'markCount', 'update', 'fitLate', 'sizeAll', 'action', 'sampleStats', 'loadOutline', 'memoBack', 'cancelFoot', 'findN']) rd[k] = noop;
      await rd.start(); await tick(); clearTimeout(rd.hitTimer); return rd;
    };
    const found = { page: 101, y: 0, query: '비례원칙' }, rd = await open({ ...found, from: { page: 130, y: 0.4 } });
    assert.deepEqual([rd.current().page, rd.hitI, rd.ret?.rp, Math.round(rd.ret.rf * 10)], [101, 0, 130, 4]); rd.retFit(); assert.equal(rd.$('.rd-ret').hidden, false);
    // (a passage only looked at is not where the paper was read to: nothing is kept until the reader stays with it)
    assert.equal(rd.looking, true); rd.ret = { rp: 101, rf: 0, foot: true, before: rd.ret }; assert.equal(rd.looking, true, 'nor from a footnote there'); rd.ret = rd.ret.before;
    rd.goBack(); assert.equal(rd.current().page, 130); assert.equal(rd.looking, false);
    const stay = await open({ ...found, from: { page: 130, y: 0.4 } }); stay.dropRet(); assert.equal(stay.looking, false);
    const fresh = await open(found); assert.deepEqual([fresh.current().page, fresh.hitI, fresh.ret ?? null, fresh.looking], [101, 0, null, false]);
    fresh.gotoHit(0); assert.equal(fresh.ret.rp, 101, 'a hit gone to by hand still leaves its place');
  });

  test(room + ' a passage only looked at: its page is kept neither when the device sleeps nor when the scrolling stops', async () => {
    const files = { a: { page: 130, y: 0.4 } }, rd = { N: 150, looking: true, place: () => ({ page: 101, y: 0 }) };
    const env = { S: { reader: rd, readerId: 'a', state: { files } }, store: { put: async () => {} }, navigator: { onLine: false }, window: { addEventListener: noop }, document: { addEventListener: noop } };
    const { saveBeforeSleep } = await loadPart(dir, 'app-places.js', env, { expose: ['saveBeforeSleep'] });
    saveBeforeSleep(); assert.equal(files.a.page, 130); rd.looking = false; saveBeforeSleep(); assert.equal(files.a.page, 101);
    assert.match(text('reader.js'), /if \(!this\.looking\) this\.o\.onPosition\?\.\(this\.place\(\)\)/);
    assert.equal(text('app-reading.js').match(/if \(!\S+\.looking\) savePosition\(/g)?.length, 1, 'closing, going to another paper, two parted: all by keepRead');
  });

  // a reader wired as shipped, its boxes stood in for: the parts it asks for are kept by their name
  const wired = async (more = {}) => {
    const box = () => { const on = {}, set = new Set(); return { on, hidden: false, style: { setProperty: noop }, dataset: {}, clientHeight: 800, clientWidth: 600, scrollTop: 0, scrollLeft: 0, addEventListener: (t, f) => { on[t] = f; }, removeEventListener: noop, setAttribute: noop, removeAttribute: noop, append: noop, appendChild: noop, closest: () => null, contains: () => false, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, right: 600, top: 50, bottom: 850, width: 600, height: 800 }), setPointerCapture: noop,
      classList: { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle(c, w = !set.has(c)) { if (w) set.add(c); else set.delete(c); return w; } } }; };
    const Reader = await readerWith(dir, { ResizeObserver: class { observe() {} disconnect() {} }, requestAnimationFrame: () => 0, cancelAnimationFrame: noop, setTimeout: () => 0, clearTimeout: noop, el: box, ...more });
    const parts = {}, rd = Object.assign(Object.create(Reader.prototype), { root: box(), scroller: box(), pagesEl: box(), pages: [], N: 0, o: {}, noteTrail: [], lp: { el: box(), on: false }, keys: 0, focusPages() { this.keys++; }, $: (q) => (parts[q] ||= Object.assign(box(), { querySelector: () => box() })) });
    rd.wire(); return rd;
  };
  test(room + ' 나란히 pressed in a law beside the paper: the reading keys go on turning the pages, and a press on the paper gives them back', async () => {
    const rd = await wired(), press = (act) => { const b = Object.assign({ dataset: { act }, setAttribute: noop }); rd.$('.rd-note').onclick({ target: { closest: (q) => (q === '[data-act]' ? b : null) } }); return b; };
    rd.notePlace = noop; rd.artFill = rd.caseFill = noop; rd.noteShow({ kind: 'case', no: '2090헌바1' });
    assert.equal(press('dock').textContent, '띄우기'); assert.equal(rd.keys, 1);
    rd.caretAt = () => null; rd.scroller.on.pointerdown({ button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: 9, clientY: 90, timeStamp: 1, preventDefault: noop, target: { closest: (q) => (q === '.textLayer' ? {} : null) } });
    assert.equal(rd.keys, 2);
  });
  test(room + ' the bar of a mark pressed goes once its place has left the view; a little way off it stays', async () => {
    const rd = await wired(), pop = rd.$('.rd-pop'), mark = { id: 'm', p: 0, kind: 'hl', color: 'y', text: '가상', rects: [[0, 0, 1, 1]] }, to = (y) => { rd.scroller.scrollTop = y; rd.scroller.on.scroll(); return [rd.popKind, pop.hidden]; };
    rd.showPop = function (kind) { this.popKind = kind; pop.hidden = false; };
    for (const colours of [false, true]) { rd.scroller.scrollTop = 1000; rd.markPop(mark, 100, 400); if (colours) rd.markPop(mark, 100, 400, true); assert.deepEqual(to(1100), ['mark', false]); assert.deepEqual(to(4000), [null, true]); }
  });
  test(room + ' 근거 담기 with a passage chosen in the decision or the article takes it along, as from a paper; one chosen elsewhere is not taken', async () => {
    const got = [], inBox = {}, box = { contains: (n) => n === inBox }; let at = inBox, said = ' 제3조(가상)\u2060의 청구를\u00a0기각한다. ';   // (as the lines are kept whole: only the words go along)
    const { showEvidence } = await loadShelf(dir, ['app-memos.js'], { lockShown: false, store: { mendEvidence: noop }, api: { hasToken: () => true }, $: () => ({}), toast: noop, './evidence.js': { openEvidence: async (o) => { got.push(o.source.memo ?? null); } }, getSelection: () => (said === null ? { rangeCount: 0 } : { rangeCount: 1, getRangeAt: () => ({ commonAncestorContainer: at }), toString: () => said }) });
    const ask = () => showEvidence({ kind: '헌재결정', cite: '가' }, box);
    await ask(); at = {}; await ask(); at = inBox; said = ''; await ask(); said = null; await ask(); said = '나'; await showEvidence({ kind: '법령', cite: '가' });
    assert.deepEqual(got, ['“제3조(가상)의 청구를 기각한다.”', null, null, null, null]);
    for (const f of ['app-bills.js', 'app-law-screens.js', 'app-paper-sheet.js']) for (const m of text(f).matchAll(/showEvidence\(\{[^;]*\);/g)) assert.match(m[0], /\}, ?box\);$|memo:/);   // (or has the passage with it: a judge's own opinion, named)
  });
}
