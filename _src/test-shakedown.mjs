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

  // pdf.js, stood in for: what it was handed, in the order it came; ok: the paper opens
  const engine = () => { const e = { got: [] }; e.pdfjs = { PDFDataRangeTransport: class { constructor(length, first) { e.length = length; e.got.push(...first); e.range = this; } onDataProgressiveRead(p) { e.got.push(...p); } onDataProgressiveDone() { e.whole = true; } onDataRange(from, p) { e.part = [from, ...p]; } }, getDocument: (o) => (e.data = o.data, e.size = o.rangeChunkSize, { promise: new Promise((r) => { e.ok = () => r({}); }), destroy: async () => { e.gone = true; } }) }; return e; };
  test(room + ' a paper that comes slowly opens before it is all here and is handed on whole; a line gone quiet gives nothing up, and one no longer wanted is not fetched', async () => {
    const e = engine(), { openComing } = await loadPart(dir, 'pdfkit.js', {}, { replace: { engine: async () => e.pdfjs } });
    // (a paper of 600 KB, in pieces of 32 KB: opened once its first 64 KB are here, and by parts of 32 KB)
    const big = 600 * 1024, piece = (n) => new Uint8Array(32 * 1024).fill(n); let give, end; const all = [], far = [];
    const opening = openComing((take) => { give = take; return new Promise((r) => { end = r; }); }, async (from) => { if (from === 7) throw new Error('lost'); return new Uint8Array([9]).buffer; }, (n) => { far.push(n); });
    await tick(); give(piece(1), big, 32 * 1024); await tick(5); assert.equal(e.range, undefined);
    give(piece(2), big, 64 * 1024); await tick(5); assert.deepEqual([e.length, e.got.length, e.got[0], e.got.at(-1), e.size], [big, 64 * 1024, 1, 2, 32 * 1024]);
    give(piece(3), big, 96 * 1024); await tick(80); e.ok(); const doc = await opening; assert.deepEqual([e.got.length, e.whole, far.length], [96 * 1024, undefined, 3]);
    e.range.requestDataRange(7, 8); e.range.requestDataRange(3, 4); await tick(); assert.deepEqual(e.part, [3, 9], 'a part asked for that did not come is no failure: it is in the whole');
    give(piece(4), big, 128 * 1024); end('whole'); assert.equal(await doc.file, 'whole'); await tick(); assert.deepEqual([e.got.length, e.whole], [128 * 1024, true]);
    // (a small one is not cut in parts; the engine and the paper are asked for together)
    const s = engine(); let warm; const m = await loadPart(dir, 'pdfkit.js', {}, { replace: { engine: () => new Promise((r) => { warm = r; }) } }), small = m.openComing(async (take) => { take(new Uint8Array([1, 2]), 3, 2); take(new Uint8Array([3]), 3, 3); all.push('asked'); return new Blob([new Uint8Array([1, 2, 3])]); }, never);
    assert.deepEqual(all, ['asked']); warm(s.pdfjs); await tick(5); s.ok(); await small; assert.deepEqual([[...new Uint8Array(s.data)], s.range], [[1, 2, 3], undefined]);
    let stop; const told = [], left = openComing((take, signal) => { give = take; signal.addEventListener('abort', () => { stop = true; }); return never; }, null, (n) => { told.push(n); return n < 0.5; });
    await tick(); give(new Uint8Array(1), 4, 1); give(new Uint8Array(1), 4, 2); const [, no] = await soon(left); assert.deepEqual([told, no?.message, stop], [[0.25, 0.5], 'left', true], 'no longer wanted: the rest is not fetched');
    assert.match(text('app-reading.js'), /\(e\.code === 'timeout' \|\| api\.serverDown\(\)\) && !S\.cached\.has\(id\) \? '서버에 닿지 않아 열지 못했습니다/);
  });

  test(room + ' a paper closed before it is all here takes no more of the line', async () => {
    const e = engine(), { openComing } = await loadPart(dir, 'pdfkit.js', {}, { replace: { engine: async () => e.pdfjs } });
    let line, part; const opening = openComing((take, signal) => { line = signal; tick().then(() => take(new Uint8Array(70000), 6e5, 70000)); return never; }, (from, to, signal) => { part = signal; return never; });
    await tick(10); e.ok(); const doc = await opening; e.range.requestDataRange(3, 4); await tick(80); assert.deepEqual([line.aborted, part.aborted, e.gone], [false, false, undefined], 'open: the rest goes on coming');
    await doc.destroy(); assert.deepEqual([line.aborted, part.aborted, e.gone], [true, true, true], 'nor the parts asked for out of turn');
  });

  test(room + ' a paper sent without its length opens all the same, once it is all here; one that fails says so', async () => {
    const e = engine(), { openComing } = await loadPart(dir, 'pdfkit.js', {}, { replace: { engine: async () => e.pdfjs } });
    const opening = openComing(async (take) => { take(new Uint8Array([1, 2]), 0); await tick(10); take(new Uint8Array([3]), 0); return new Blob([new Uint8Array([1, 2, 3])]); }, never);
    await tick(30); assert.deepEqual([[...new Uint8Array(e.data)], e.range], [[1, 2, 3], undefined]); e.ok(); assert.equal((await (await opening).file).size, 3);
    const [how, why] = await soon(openComing(async (take) => { take(new Uint8Array([1]), 0); throw Object.assign(new Error('gone'), { code: 'no_file' }); }, never)); assert.deepEqual([how, why?.code], ['failed', 'no_file']);
  });

  test(room + ' a newer release heard of is fetched by the page itself, before any part of the app has started', () => {
    const own = slice(text('index.html'), "(function () {\n  var v = ", '  window.__shelfUp = ') + '})();', got = [], ears = {}, navigator = { serviceWorker: { register: (u) => { got.push(u); return Promise.resolve(); }, addEventListener: (k, f) => { ears[k] = f; } } };
    Function('document', 'navigator', 'location', own)({ documentElement: { getAttribute: () => 'r1' } }, navigator, { protocol: 'https:' });
    ears.message({ data: { other: 1 } }); ears.message({ data: null }); ears.message({ data: { release: 'r2' } }); assert.deepEqual(got, ['sw.js?v=r1', 'sw.js?v=r2']);
  });

  test(room + ' 다시 불러오기: a part that failed, or left no trace, is asked of the server again before the page is read again; what came is not', async () => {
    const page = text('index.html'), own = slice(page, '  function fresh() {', '  function stuck() {'); assert.match(own, /window\.__shelfFresh = fresh;/);
    const asked = [], at = 'https://example.invalid/1/', win = {}; let read = 0;
    const e = (n, transferSize) => ({ name: at + n, transferSize });
    Function('window', 'location', 'navigator', 'performance', 'document', 'fetch', 'setTimeout', own + 'fresh();')(win, { href: at + '#r=a', reload: () => { read++; } }, {}, { getEntriesByType: () => [e('came.js?v=1', 900), e('failed.js?v=1', 0), e('data.json', 0), { name: 'https://other.invalid/x.js?v=1', transferSize: 0 }] },
      { querySelector: () => ({ textContent: '{"imports":{"./came.js":"./came.js?v=1","./failed.js":"./failed.js?v=1","./cut.js":"./cut.js?v=1"}}' }) }, async (u, o) => { asked.push([u.slice(at.length), o.cache, read]); return { ok: true, blob: async () => 1 }; }, noop);
    await tick(20); assert.deepEqual(asked, [['', 'reload', 0], ['cut.js?v=1', 'reload', 0], ['failed.js?v=1', 'reload', 0]]); assert.equal(read, 1);
  });

  test(room + ' 다시 불러오기 on a line that brings only some parts keeps this device\'s copies of the app', async () => {
    const own = slice(text('index.html'), '  function fresh() {', '  function stuck() {'), at = 'https://example.invalid/1/', own1 = room.includes('0608') ? 'shelf0608-app-1' : 'shelf-app-1';
    for (const all of [false, true]) {
      const dropped = []; let read = 0; const caches = { keys: async () => [own1, 'shelf9999-app-1', 'other'], delete: async (k) => dropped.push(k) };
      Function('window', 'caches', 'location', 'navigator', 'performance', 'document', 'fetch', 'setTimeout', own + 'fresh();')({ caches }, caches, { href: at, reload: () => { read++; } }, {}, { getEntriesByType: () => [] },
        { querySelector: () => ({ textContent: '{"imports":{"./a.js":"./a.js?v=1","./b.js":"./b.js?v=1"}}' }) }, async (u) => { if (!all && u.includes('b.js')) throw new Error('cut'); return { ok: true, blob: async () => 1 }; }, noop);
      await tick(20); assert.deepEqual([dropped, read], [all ? [own1] : [], 1]);
    }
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
    assert.deepEqual(await run(async () => undefined), ['만들지 못했습니다. 다시 해 주세요.']); assert.deepEqual(await run(async () => true), []);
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
    let clock = 5000; const Reader = await readerWith(dir, { performance: { now: () => clock }, document: { createElement: part, createDocumentFragment: part }, HAS_HAN: /[一-龥]/, hangulize: String, soft: String, searchForm: String });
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
    // (from mark to mark, each looked at for a while: the page read before stays a press away, until pages are turned by hand)
    const walk = await open({ page: 40, y: 0.3 }), look = () => { clock += 1500; walk.updateInd(); }; for (const k of ['cjFit', 'cjPaint', 'flash', 'clearSel', 'hidePop', 'markFoot']) walk[k] = noop;
    walk.allMarks = Array.from({ length: 10 }, (_, i) => ({ id: 'm' + i, p: 50 + 5 * i, kind: 'hl', color: '#FFE461', rects: [[0, 0.4, 1, 0.42]] })); walk.updateInd(); walk.walkStart(); look();
    for (let i = 1; i < 10; i++) { walk.walkGo(i); look(); } assert.deepEqual([walk.current().page, walk.ret?.rp], [95, 40]);
    walk.walkStop(); for (let i = 0; i < 3; i++) { walk.scroller.scrollTop += 1212; look(); } assert.equal(walk.ret, null);
  });

  test(room + ' a passage only looked at: its page is kept neither when the device sleeps nor when the scrolling stops', async () => {
    const files = { a: { page: 130, y: 0.4 } }, rd = { N: 150, looking: true, place: () => ({ page: 101, y: 0 }) };
    const env = { S: { reader: rd, readerId: 'a', state: { files } }, store: { put: async () => {} }, navigator: { onLine: false }, window: { addEventListener: noop }, document: { addEventListener: noop } };
    const { saveBeforeSleep } = await loadPart(dir, 'app-places.js', env, { expose: ['saveBeforeSleep'] });
    saveBeforeSleep(); assert.equal(files.a.page, 130); rd.looking = false; saveBeforeSleep(); assert.equal(files.a.page, 101);
    assert.match(text('reader.js'), /if \(!this\.looking\) this\.o\.onPosition\?\.\(this\.place\(\)\)/);
    assert.equal(text('app-reading.js').match(/if \(!\S+\.looking\) savePosition\(/g)?.length, 1, 'closing, going to another paper, two parted: all by keepRead');
  });

  test(room + ' a file the server cannot give does not keep the ones after it from being fetched; a line gone does', async () => {
    for (const [code, left] of [['http_500', ['b', 'c']], ['offline', []]]) {
      const kept = [], f = (id) => ({ id, added: 1, size: 1, text: true }), S = { index: { files: [] }, cached: new Set(), state: { files: {} }, prefs: {} };
      const { prefetch } = await loadPart(dir, 'app-places.js', { S, texted: new Set(), liveFiles: () => ['a', 'b', 'c'].map(f), store: { get: async () => null, estimate: async () => null }, navigator: { onLine: true }, fgWait: noop, bundleTexts: noop, renderBg: noop, ocrData: noop, setTimeout: (fn) => fn(), clearTimeout: noop, uiGet: () => 'all', localStorage: { getItem: () => 'all' },
        api: { isOffline: (e) => e.code === 'offline' }, textOf: async (x) => { if (x.id === 'a') throw Object.assign(new Error(code), { code }); kept.push(x.id); }, getBytes: async () => { throw Object.assign(new Error('offline'), { code: 'offline' }); } });
      await prefetch(); await tick(5); assert.deepEqual(kept.sort(), left);
    }
  });

  // this device's store, as a full or an ailing one answers
  const spoiled = { arrayBuffer: async () => { throw new DOMException('gone', 'NotReadableError'); }, slice() { return this; } };
  const reading = (store, onLine = true) => {
    const asked = [], opened = [], S = { cached: new Set(), info: {} }, words = async (b) => new TextDecoder().decode(b);
    const env = { S, store, clearTimeout: noop, setTimeout: noop, fillPaperInfo: noop, navigator: { onLine }, api: { download: async (path) => { asked.push(path); if (!onLine) throw Object.assign(new Error('offline'), { code: 'offline' }); return new Blob(['server']); } },
      pdfkit: { openBytes: async (b) => { opened.push(await words(b)); return {}; }, openComing: async (load) => { opened.push('server'); return { file: load() }; } } };
    return loadPart(dir, 'app-reading.js', env, { expose: ['getBytes', 'docOf'] }).then((m) => ({ ...m, S, asked, opened }));
  };
  test(room + ' a paper kept here that is empty or cannot be read is fetched again, and kept; without a line it is said to be offline; a good copy asks nothing', async () => {
    for (const bad of [spoiled, new Blob([])]) {
      const kept = [], store = { get: async () => bad, put: async (s, id, b) => { kept.push([id, await b.text()]); } };
      const r = await reading(store); await r.docOf('a'); await tick(5); assert.deepEqual([r.opened, kept, [...r.S.cached]], [['server'], [['a', 'server']], ['a']]);
      assert.equal(await (await r.getBytes({ id: 'b' })).text(), 'server'); assert.deepEqual(kept[1], ['b', 'server']);
      await assert.rejects((await reading(store, false)).docOf('a'), (e) => e.code === 'offline');
      const { bytesOf } = await loadPart(dir, 'bulksave.js', { store, api: { fileStream: async (id) => id } }, { expose: ['bytesOf'] });
      assert.deepEqual(await bytesOf({ ctrl: {} }, { f: { id: 'a' } }), { res: 'a' }, 'and 모두 내려받기');
    }
    const good = await reading({ get: async () => new Blob(['here']) }); await good.docOf('a'); assert.equal(await (await good.getBytes({ id: 'a' })).text(), 'here'); assert.deepEqual([good.opened, good.asked], [['here'], []]);
  });
  test(room + ' a file this device has no room for is used all the same, and not counted as kept', async () => {
    const r = await reading({ get: async () => null, put: async () => { throw new DOMException('full', 'QuotaExceededError'); } });
    assert.equal(await (await r.getBytes({ id: 'a' })).text(), 'server'); assert.equal(r.S.cached.size, 0);
  });
  // the papers fetched ahead: 80, all of whose texts are here but two, and one read anew by machine elsewhere
  const ahead = (more, store = {}) => {
    const all = Array.from({ length: 80 }, (_, i) => ({ id: 'p' + i, added: 1, size: 1, text: true, ...(i === 7 ? { ocr: 2 } : {}) })), read = [], fetched = [], S = { index: { files: [] }, cached: new Set(), state: { files: {} }, prefs: {} };
    const env = { S, texted: new Set(all.slice(2).map((f) => f.id)), liveFiles: () => all, navigator: { onLine: true }, fgWait: noop, bundleTexts: noop, renderBg: noop, ocrData: noop, setTimeout: (fn) => fn(), clearTimeout: noop, api: { isOffline: () => false }, textOf: async (f) => { fetched.push(f.id); }, localStorage: { getItem: () => null },
      store: { get: async (s, id) => { read.push(id); return id === 'p7' ? { ocr: 1 } : null; }, estimate: async () => null, ...store }, ...more };
    return loadPart(dir, 'app-places.js', env).then((m) => ({ ...m, S, read, fetched }));
  };
  test(room + ' the texts known to be here are not read again one by one, but for those read by machine, which may have been read anew', async () => {
    const m = await ahead({ matchMedia: () => ({ matches: false }) }); await m.prefetch(); assert.deepEqual([m.read, m.fetched], [['p0', 'p1', 'p7'], ['p0', 'p1', 'p7']]);
  });
  test(room + ' a paper opened while one is fetched ahead goes first: the other gives way, and is fetched after it', async () => {
    const shared = { fgUntil: 0 }, S = { index: { files: [] }, cached: new Set(['p0', 'p1', 'p2']), state: { files: {} }, prefs: { keep: 'all' } }, all = ['p1', 'p2', 'p3', 'p4'].map((id) => ({ id, added: 1, size: 1 })), got = []; S.cached.clear();
    const m = await ahead({ S, shared, liveFiles: () => all, fgWait: async () => { shared.fgUntil = 0; }, getBytes: async (f, far) => { if (f.id === 'p2' && !got.includes('left')) { shared.fgUntil = Date.now() + 9e3; assert.equal(far(0.5), false); got.push('left'); throw Object.assign(new Error('left'), { code: 'left' }); } assert.equal(far(0.5), true); got.push(f.id); S.cached.add(f.id); } });
    await m.prefetch(); assert.deepEqual(got, ['p1', 'left', 'p3', 'p4', 'p2']);
  });
  test(room + ' a device with no room left fetches one paper ahead, not each of them again and again', async () => {
    let n = 0; const S = { index: { files: [] }, cached: new Set(), state: { files: {} }, prefs: { keep: 'all' } }, m = await ahead({ S, getBytes: async () => { n++; } }); await m.prefetch(); assert.equal(n, 1);
  });
  test(room + ' the marks of 80 papers are looked over in one reading: those not sent go up, and only the changed are fetched', async () => {
    const ids = Array.from({ length: 80 }, (_, i) => 'p' + i), rec = new Map(ids.map((id, i) => [id, { marks: [], tag: 't', pending: i === 3 }])), n = { entries: 0, get: 0 }, sent = [], asked = [];
    const env = { S: { index: { files: ids.map((id) => ({ id })) } }, syncOn: true, navigator: { onLine: true }, setTimeout: noop, clearTimeout: noop, AGAIN: 1, store: { entries: async () => { n.entries++; return [...rec]; }, keys: async () => [...rec.keys()], get: async (s, id) => { n.get++; return rec.get(id); }, updateMarks: async (id, f) => { const v = f(rec.get(id)); if (v) rec.set(id, v); return v; } },
      api: { hasToken: () => true, putMarks: async (id) => { sent.push(id); return { marks: [], tag: 't' }; }, marksTags: async () => ({ ...Object.fromEntries(ids.map((id) => [id, 't'])), p5: 'new', gone: 'x' }), getMarks: async (id) => { asked.push(id); return { marks: [], tag: 'new' }; } } };
    const m = await loadPart(dir, 'app-marks.js', env); await m.syncMarksAll(); assert.deepEqual([sent, n], [['p3'], { entries: 1, get: 1 }]);
    assert.equal(await m.fetchAllMarks(true), true); assert.deepEqual([asked, n], [['p5'], { entries: 2, get: 1 }]);
  });
  test(room + ' Safari before 17.4: what pdf.js asks of the browser is put in the page and before its worker\'s own words; a browser that has it keeps the worker\'s own address', async () => {
    const was = Promise.withResolvers, blobs = [];
    for (const has of [true, false]) {
      const m = { GlobalWorkerOptions: {}, getDocument: () => ({ promise: Promise.resolve({ numPages: 1 }), destroy: async () => {} }) };
      if (has) Promise.withResolvers ||= noop; else delete Promise.withResolvers;
      try {
        const { openBytes } = await loadPart(dir, 'pdfkit.js', { fetch: async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode('worker()').buffer }), URL: Object.assign(function (...x) { return new URL(...x); }, { createObjectURL: (b) => { blobs.push(b); return 'blob:w'; } }) }, { replace: { take: async () => { m.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js'; return m; } } });
        assert.equal((await openBytes(new Uint8Array(4))).numPages, 1); assert.equal(m.GlobalWorkerOptions.workerSrc, has ? 'pdf.worker.min.js' : 'blob:w');
        const { promise, resolve } = Promise.withResolvers?.() || {}; resolve?.(3); if (!has) assert.equal(await promise, 3);
      } finally { if (was) Promise.withResolvers = was; else delete Promise.withResolvers; }
    }
    assert.equal(blobs.length, 1); const code = await blobs[0].text(), at = (run) => Function('Promise', 'worker', code)(run, noop), P = class extends Promise {}; at(P); assert.equal(typeof P.withResolvers(), 'object'); assert.match(code, /\nworker\(\)$/);
  });

  test(room + ' an address opened in this very window is gone to; Back is Back', () => {
    const at = slice(text('app.js'), "window.addEventListener('popstate', ", '\n'), went = [], S = { readerId: null }, shared = { lastDepth: 1 }, history = { replaceState(st) { this.state = st; } };
    Function('window', 'S', 'shared', 'history', 'openHash', 'onPop', at)({ addEventListener: (k, fn) => { S.pop = fn; } }, S, shared, history, () => went.push('open'), () => went.push('back'));
    S.pop({ state: null }); S.pop({ state: { nav: 1 } }); S.readerId = 'a'; S.pop({ state: null }); assert.deepEqual([went, shared.lastDepth, history.state], [['open', 'back', 'back'], 2, { depth: 2 }], 'one place on from the one left');
  });

  // a reader wired as shipped, its boxes stood in for: the parts it asks for are kept by their name
  const wired = async (more = {}) => {
    const box = () => { const on = {}, set = new Set(); return { on, hidden: false, style: { setProperty: noop }, dataset: {}, clientHeight: 800, clientWidth: 600, scrollTop: 0, scrollLeft: 0, addEventListener: (t, f) => { on[t] = f; }, removeEventListener: noop, setAttribute: noop, removeAttribute: noop, append: noop, appendChild: noop, closest: () => null, contains: () => false, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, right: 600, top: 50, bottom: 850, width: 600, height: 800 }), setPointerCapture: noop,
      classList: { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle(c, w = !set.has(c)) { if (w) set.add(c); else set.delete(c); return w; } } }; };
    const Reader = await readerWith(dir, { ResizeObserver: class { observe() {} disconnect() {} }, requestAnimationFrame: () => 0, cancelAnimationFrame: noop, setTimeout: () => 0, clearTimeout: noop, el: box, ...more });
    const parts = {}, rd = Object.assign(Object.create(Reader.prototype), { root: box(), scroller: box(), pagesEl: box(), pages: [], N: 0, o: {}, kept: {}, noteTrail: [], lp: { el: box(), on: false }, keys: 0, focusPages() { this.keys++; }, $: (q) => (parts[q] ||= Object.assign(box(), { querySelector: () => box() })) });
    rd.wire(); return rd;
  };
  test(room + ' 나란히 pressed in a law beside the paper: the reading keys go on turning the pages, and a press on the paper gives them back', async () => {
    const rd = await wired(), press = (act) => { const b = Object.assign({ dataset: { act }, setAttribute: noop }); rd.$('.rd-note').onclick({ target: { closest: (q) => (q === '[data-act]' ? b : null) } }); return b; };
    rd.notePlace = noop; rd.artFill = rd.caseFill = noop; rd.noteShow({ kind: 'case', no: '2090헌바1' });
    assert.equal(press('dock').textContent, '띄우기'); assert.equal(rd.keys, 1);
    rd.caretAt = () => null; rd.scroller.on.pointerdown({ button: 0, isPrimary: true, pointerId: 1, pointerType: 'mouse', clientX: 9, clientY: 90, timeStamp: 1, preventDefault: noop, target: { closest: (q) => (q === '.textLayer' ? {} : null) } });
    assert.equal(rd.keys, 2);
  });
  test(room + ' a decision opened beside the paper: the next one opens beside it too, on this device from then on; one set afloat, the next floats', async () => {
    const said = [], rd = await wired(), press = (act) => { const b = Object.assign({ dataset: { act }, setAttribute: noop }); rd.$('.rd-note').onclick({ target: { closest: (q) => (q === '[data-act]' ? b : null) } }); }, beside = () => rd.root.classList.contains('legal-side');
    rd.root.clientWidth = 1536; Object.defineProperty(rd, 'room', { get: () => rd.root.clientWidth * (beside() ? 0.56 : 1) }); rd.o.onPrefs = (p) => said.push(p); rd.artFill = rd.caseFill = rd.notePlace = rd.$('.rd-note').replaceChildren = noop; const next = (v) => { rd.hideNote(true); assert.equal(beside(), false); rd.noteShow(v); return beside(); };
    rd.noteShow({ kind: 'case', no: '2090헌바1' }); assert.equal(beside(), false); press('dock');
    assert.equal(next({ kind: 'case', no: '2090헌바2' }), true); rd.noteHtml = () => ''; assert.equal(next({ kind: 'footnote', no: 3, text: '' }), false, 'a footnote is read where it is');
    rd.root.clientWidth = 900; assert.equal(next({ kind: 'case', no: '2090헌바2' }), false, 'half a screen, apart'); rd.root.clientWidth = 1180;
    assert.equal(next({ kind: 'case', no: '2090헌바3' }), true); press('dock'); assert.equal(next({ kind: 'case', no: '2090헌바4' }), false); assert.deepEqual(said, [{ card: true }, { card: false }]);
  });
  test(room + ' the × of a tab whose name has gone out of sight shows the tab first; in sight, it closes it', async () => {
    const parts = {}, part = (q) => (parts[q] ||= { on: {}, style: {}, dataset: {}, classList: { toggle: noop }, querySelector: part, addEventListener(t, f) { this.on[t] = f; }, setAttribute: noop }), root = { ...part('root'), querySelector: part };
    const rd = await wired({ el: () => root, MutationObserver: class { observe() {} } }), closed = [], shown = [];
    Object.assign(rd, { host: { appendChild: noop }, renderTabs: noop, wireTabDrag: noop, wireFind: noop, slipWire: noop, cjWire: noop, cjFit: noop, wire: noop }); rd.build();
    const press = (right, left = right - 160) => { const strip = { getBoundingClientRect: () => ({ left: 100 }) }, tab = { parentElement: strip, getBoundingClientRect: () => ({ left }), querySelector: () => ({ getBoundingClientRect: () => ({ right }) }), scrollIntoView: () => shown.push(right) }, x = { dataset: { docX: 'b' }, closest: () => tab };
      rd.$('.rd-title').on.click({ stopPropagation: noop, target: { closest: (q) => (q === '[data-doc-x]' ? x : null) } }); };
    rd.o.onTabClose = (id) => closed.push(id); press(90); assert.deepEqual([closed, shown], [[], [90]]); press(240); assert.deepEqual([closed, shown], [['b'], [90]]);
    press(125, 100); assert.deepEqual([closed, shown], [['b', 'b'], [90]], 'the first of them, its name of one letter');
  });
  test(room + ' pages moved by a hand are a reading, kept with its time; where the app put them they are not', async () => {
    const waits = [], rd = await wired({ setTimeout: (fn, ms) => { if (ms === 700) waits.push(fn); return 0; } }), to = (y) => { rd.scroller.scrollTop = y; rd.scroller.on.scroll(); };
    rd.movedAt = 0; rd.scroller.scrollTop = 1200; rd.still(); rd.scroller.on.scroll(); assert.deepEqual([rd.movedAt, waits.length], [0, 0]);
    to(1260); assert.ok(rd.movedAt > 0); assert.equal(waits.length, 1);
    rd.movedAt = 0; to(1200); assert.ok(rd.movedAt > 0, 'and where they were put, come back to by hand, is a place read'); assert.equal(waits.length, 2);
  });
  test(room + ' the bar of a mark pressed goes once its place has left the view; a little way off it stays', async () => {
    const rd = await wired(), pop = rd.$('.rd-pop'), mark = { id: 'm', p: 0, kind: 'hl', color: 'y', text: '가상', rects: [[0, 0, 1, 1]] }, to = (y) => { rd.scroller.scrollTop = y; rd.scroller.on.scroll(); return [rd.popKind, pop.hidden]; };
    rd.showPop = function (kind) { this.popKind = kind; pop.hidden = false; };
    for (const colours of [false, true]) { rd.scroller.scrollTop = 1000; rd.markPop(mark, 100, 400); if (colours) rd.markPop(mark, 100, 400, true); assert.deepEqual(to(1100), ['mark', false]); assert.deepEqual(to(4000), [null, true]); }
  });
  test(room + ' 메모에 담기 with a passage chosen in the decision or the article takes it along, as from a paper; one chosen elsewhere is not taken', async () => {
    const got = [], inBox = {}, box = { contains: (n) => n === inBox }; let at = inBox, said = ' 제3조(가상)\u2060의 청구를\u00a0기각한다. ';   // (as the lines are kept whole: only the words go along)
    const { showEvidence } = await loadShelf(dir, ['app-memos.js'], { lockShown: false, store: { mendEvidence: noop }, api: { hasToken: () => true }, $: () => ({}), toast: noop, './evidence.js': { openEvidence: async (o) => { got.push(o.source.quote ?? null); assert.equal(o.source.memo, undefined, 'not among the words of one\'s own'); } }, getSelection: () => (said === null ? { rangeCount: 0 } : { rangeCount: 1, getRangeAt: () => ({ commonAncestorContainer: at }), toString: () => said }) });
    const ask = () => showEvidence({ kind: '헌재결정', cite: '가' }, box);
    await ask(); at = {}; await ask(); at = inBox; said = ''; await ask(); said = null; await ask(); said = '나'; await showEvidence({ kind: '법령', cite: '가' });
    assert.deepEqual(got, ['제3조(가상)의 청구를 기각한다.', null, null, null, null]);
    for (const f of ['app-bills.js', 'app-law-screens.js', 'app-paper-sheet.js']) for (const m of text(f).matchAll(/showEvidence\(\{[^;]*\);/g)) assert.match(m[0], /\}, ?box\);$/);
  });
}
