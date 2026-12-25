// A scan's letters: Hanja put in among the Hangul, and the reading asked for on a phone — from a search or a long press in the
// paper, kept and gone on with, a long paper only when said so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPart } from './lib-module-harness.mjs';

const noop = () => {}, turn = async (n = 40) => { for (let i = 0; i < n; i++) await new Promise((ok) => setImmediate(ok)); };
const root = mkdtempSync(path.join(tmpdir(), 'ocr-')); process.on('exit', () => rmSync(root, { recursive: true, force: true }));
writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');

// one line as the engine gives it: letters 20 wide, [letter, how sure], a blank between words
const line = (row, y) => {
  const words = []; let x = 0;
  for (const [t, c] of row) {
    if (t === ' ') { words.push(null); x += 10; continue; }
    if (!words.at(-1)) words[Math.max(0, words.length - (words.length ? 1 : 0))] = { symbols: [] };
    words.at(-1).symbols.push({ text: t, confidence: c, bbox: { x0: x, x1: x + 20 } }); x += 20;
  }
  for (const w of words) Object.assign(w, { text: w.symbols.map((s) => s.text).join(''), confidence: Math.min(...w.symbols.map((s) => s.confidence)), bbox: { x0: w.symbols[0].bbox.x0, x1: w.symbols.at(-1).bbox.x1 } });
  return { text: words.map((w) => w.text).join(' ') + '\n', words, bbox: { x0: 0, x1: x, y0: y, y1: y + 20 } };
};
const row = (s, c, bad = {}) => [...s].map((t, i) => [t, bad[i] ?? c]);

for (const [n, dir] of ['site/shelf/', '../1502/', '../0608/'].entries()) {
  const here = new URL(dir, import.meta.url);
  const own = path.join(root, String(n)), tess = path.join(own, 'vendor/tesseract-7.0.0'); mkdirSync(tess, { recursive: true });
  copyFileSync(fileURLToPath(new URL('ocr.js', here)), path.join(own, 'ocr.js'));
  writeFileSync(path.join(tess, 'tesseract.esm.min.js'), 'export default { createWorker: (lang, n, o) => globalThis.__engine(lang, o) };');
  const engine = (pages) => {
    const log = [];
    globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect: noop, getImageData: () => ({ data: [] }) }) }) };
    globalThis.__engine = async (lang) => { let now = lang; log.push('open ' + lang); return { reinitialize: async (l) => { now = l; }, terminate: async () => { log.push('close ' + lang); }, recognize: async () => { log.push(now); return { data: { blocks: [{ paragraphs: [{ lines: pages[now].map((x, i) => line(x, 100 + 30 * i)) }] }] } }; } }; };
    return log;
  };
  const page = { getViewport: () => ({ width: 600, height: 800 }), render: () => ({ promise: Promise.resolve() }) };

  test(dir + ' Hanja is read into its places among the Hangul, its spaces and particles kept; a page of Hangul is read once', async () => {
    const ocr = await import(pathToFileURL(path.join(own, 'ocr.js')).href);
    // 憲法裁判所는 表現의 自由를 — the Korean engine guesses at the Hanja, the Chinese one at the particles
    const kor = [...row('홍총챙키바는', 40, { 5: 99 }), [' '], ...row('츄벼의', 40, { 2: 99 }), [' '], ...row('럼뻐를', 40, { 2: 99 })];
    const chi = [...row('憲法裁判所三', 99, { 5: 84 }), [' '], ...row('表現引', 99, { 2: 84 }), [' '], ...row('自由時', 99, { 2: 90 })];
    const log = engine({ kor: [kor, kor], chi_tra: [chi, chi] });
    const r = await ocr.readPage(page, 'kor', { look: true, lean: true });
    assert.deepEqual([ocr.textOf(r.lines), r.lang, r.tried], [('憲法裁判所는 表現의 自由를\n'.repeat(2)).trim(), 'kor+chi_tra', true]);
    assert.deepEqual(r.lines[0][4].map((w) => w.length), [3, 3, 3]);
    assert.deepEqual(log, ['open kor', 'kor', 'close kor', 'open kor+chi_tra', 'chi_tra'], 'a phone never holds two engines');
    await ocr.readPage(page, r.lang, { look: true, lean: true });
    assert.deepEqual(log.slice(5), ['kor', 'chi_tra']);
    await ocr.stop();
    const plain = engine({ kor: [row('기본권의본질적내용은침해할수없다', 96)] });
    const h = await ocr.readPage(page, 'kor', { look: true });
    assert.deepEqual([h.lang, h.tried, plain], ['kor', false, ['open kor', 'kor']]);
    await ocr.stop(); delete globalThis.document;
  });

  test(dir + ' the raised numbers are read apart: should that fail, the next page is read all the same; a word not believed in says so', async () => {
    const ocr = await import(pathToFileURL(path.join(own, 'ocr.js')).href), W = 600, H = 800, log = []; let fails = true;
    // one line of eight letters, 26 tall, a small ink raised after the last one
    const px = new Uint8ClampedArray(W * H * 4).fill(240), box = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px[(y * W + x) * 4] = 40; };
    const symbols = Array.from({ length: 8 }, (_, i) => { const x = 20 + i * 40; box(x, 119, x + 24, 145); return { text: '다', bbox: { x0: x, y0: 119, x1: x + 24, y1: 145 } }; }); box(328, 118, 334, 131);
    const words = [{ text: '다'.repeat(8), confidence: 95, bbox: { x0: 20, x1: 324 }, symbols }, { text: '8800따', confidence: 0, bbox: { x0: 400, x1: 470 }, symbols: [] }, { text: '」]', confidence: 0, bbox: { x0: 480, x1: 490 }, symbols: [] }];
    const L = () => ({ text: words.map((w) => w.text).join(' '), words, bbox: { x0: 20, y0: 117, x1: 324, y1: 145 }, baseline: { x0: 20, y0: 145, x1: 324, y1: 145 } });
    const ctx = { fillRect: noop, drawImage: noop, getImageData: () => ({ data: px }) };
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    globalThis.__engine = async (lang, { errorHandler }) => { log.push('open'); return { terminate: async () => { log.push('close'); }, recognize: async (c, o) => {
      if (o.tessedit_char_whitelist && fails) { errorHandler('too large'); throw new Error('too large'); }
      log.push(o.tessedit_char_whitelist ? 'numbers' : 'page');
      return { data: { blocks: [{ paragraphs: [{ lines: o.tessedit_char_whitelist ? [{ words: [{ symbols: [{ text: '7', bbox: { x0: 60, x1: 80 } }] }] }] : [L()] }] }] } }; } }; };
    const one = await ocr.readPage(page, 'kor'); assert.equal(one.lines.length, 1); assert.equal(one.lines[0][5], undefined);
    assert.deepEqual(one.lines[0][4].map((w) => w.slice(2)), [['다'.repeat(8)], ['8800따', 0], ['」]']]);
    fails = false; const two = await ocr.readPage(page, 'kor'); assert.equal(two.lines[0][5][0][4], '7');
    assert.deepEqual(log, ['open', 'page', 'close', 'open', 'page', 'numbers']);
    await ocr.stop(); delete globalThis.document;
  });

  const shelf = async (files, { phone = true, ask = true, readPage, on = {}, api = {}, kit, more = {} } = {}) => {
    const kept = new Map(), said = [], asks = [], read = [], byId = (id) => files.find((f) => f.id === id), local = new Map(), S = { reader: null };
    const env = {
      window: { addEventListener: (t, f) => { on[t] = f; } }, S, syncOn: true, navigator: { onLine: true, platform: '' }, screen: { width: 384, height: 800 }, matchMedia: () => ({ matches: phone }), setTimeout: (f) => f(), clearTimeout: noop,
      localStorage: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => local.set(k, v) },
      liveFiles: () => files, fileById: byId, folderTrashed: () => false, offline: (e) => e.code === 'offline', unreached: (t) => t, toast: (t) => said.push(t), confirmBox: async (...a) => { asks.push(a); return ask; },
      getBytes: async () => ({ arrayBuffer: async () => null }), textOf: async (f) => ({ pages: Array(f.scan).fill('') }), takeIndex: noop, renderBg: noop, renderUsage: noop, readerSync: noop, whenReaderIdle: (rd, f) => f(),
      store: { get: async (t, k) => kept.get(t + k), put: async (t, k, v) => { kept.set(t + k, v); }, del: async (t, k) => { kept.delete(t + k); } },
      api: { putMeta: noop, ops: async ([o]) => { Object.assign(byId(o.id), o.set); return {}; }, hasToken: () => true, ...api },
      pdfkit: { openBytes: async () => ({ numPages: 3, destroy: noop, getPage: async (i) => ({ i, cleanup: noop, getViewport: () => ({ width: 6, height: 8 }) }) }), picturePages: async () => [0, 1, 2], gzipJSON: async (x) => x },
      A: { pageLabels: () => null, docStats: noop, outline: () => null }, kci: { names: async () => null }, naming: {}, readings: new Map(), confirmOf: async () => null, stamped: () => true, stampPaper: noop, paperOf: noop, notePaper: noop, nameFree: () => false, confirmLater: noop, libSoon: noop, settleRecord: noop,
      './ocr.js': kit || { stop: async () => {}, textOf: () => '글자', readPage: readPage || (async (pg, lang) => { read.push(pg.i); return { lines: [], lang }; }) }, ...more,
    };
    const m = await loadPart(here, 'app-ocr.js', env);
    return { ...m, m, said, asks, read, kept, local, S, again: () => loadPart(here, 'app-ocr.js', env) };
  };
  const scan = (id, more = {}) => ({ id, name: id, scan: 3, pages: 3, ...more });

  test(dir + ' a judgment kept here is read and no library is asked about it, whatever its first page gives; a paper is asked about', async () => {
    for (const [f, want] of [[scan('a', { name: '스캔.pdf', title: '대법원 2031. 6. 26. 선고 2030두101 판결 [가상허가취소처분취소]' }), []], [scan('b'), ['known', 'later']]]) {
      const asked = [], k = await shelf([f], { phone: false, more: { confirmOf: async () => { asked.push('known'); return null; }, confirmLater: async () => { asked.push('later'); } } });
      k.ocrSoon(); await turn(); assert.deepEqual([!!f.ocr, asked], [true, want]);
    }
  });

  test(dir + ' a phone reads a scan only when asked; stopped halfway it goes on at the next opening, with the pages still missing', async () => {
    const files = [scan('a'), scan('b')]; let stop = true; const read = [];
    const k = await shelf(files, { readPage: async (pg, lang) => { if (pg.i === 2 && stop) return new Promise(noop); read.push(pg.i); return { lines: [], lang }; } });
    k.ocrSoon(); await turn(); assert.deepEqual(read, []);
    assert.equal(k.scanOf('a').doing, '');
    await k.scanOf('b').read(); await turn();
    assert.deepEqual([read, k.scanOf('b').doing, k.said], [[1], '읽는 중 1/3쪽', ['글자를 읽기 시작했습니다']]);
    stop = false;   // (the app closed, and opened again)
    const next = await k.again(); next.ocrSoon(); await turn();
    assert.deepEqual([read, !!files[1].ocr, files[0].ocr, next.scanOf('b')], [[1, 2, 3], true, undefined, null]);
    assert.equal(k.said.at(-1), '글자를 다 읽었습니다');
    next.ocrSoon(); await turn(); assert.deepEqual(read, [1, 2, 3]);
  });

  test(dir + ' a paper on the shelf found to have no words of its own is a scan from then on, once', async () => {
    const f = { id: 'a', name: 'a', pages: 3 }, k = await shelf([f]), doc = {};
    assert.equal(k.scanOf('a'), null);
    assert.deepEqual([await k.scanFound(f, doc, ['', '', '']), f.scan, k.scanOf('a').doing], [true, 3, '']);
    assert.equal(await k.scanFound(f, doc, ['', '', '']), false);
  });

  test(dir + ' a long scan is asked about first; one read before is read again when asked; a computer goes on by itself', async () => {
    const no = await shelf([scan('a', { scan: 61, pages: 61 })], { ask: false });
    await no.ocrAsk('a'); await turn(); assert.deepEqual([no.asks.length, no.read, no.said], [1, [], []]);
    const yes = await shelf([scan('a', { scan: 61, pages: 61 })]);
    await yes.ocrAsk('a'); await turn(); assert.deepEqual([yes.asks.length, yes.read], [1, [1, 2, 3]]);
    const old = await shelf([scan('a', { ocr: 5 })]); old.kept.set('textsa:ocr', { pages: { 1: [] } });
    await old.ocrAsk('a'); await turn(); assert.deepEqual([old.asks.length, old.read], [0, [2]]);
    const pc = await shelf([scan('a'), scan('b', { scan: 61, pages: 61 })], { phone: false });
    pc.ocrSoon(); await turn(); assert.deepEqual([pc.read, pc.scanOf('b').doing], [[1, 2, 3], '']);
  });

  test(dir + ' a reading asked for can be stopped: after the page in hand, for good, and what was read stays', async () => {
    const files = [scan('a'), scan('b')], gates = [];
    const k = await shelf(files, { readPage: (pg, lang) => new Promise((ok) => gates.push(() => ok({ lines: [], lang }))) });
    await k.ocrAsk('a'); await turn(); gates.shift()(); await turn();
    await k.ocrAsk('b'); assert.equal(k.scanOf('b').doing, '곧 읽습니다');
    assert.deepEqual([k.ocrGoing(files[0]), k.ocrGoing(files[1])], [true, true]);
    k.ocrStop('b'); assert.deepEqual([k.scanOf('b').doing, k.ocrGoing(files[1])], ['', false]);
    assert.equal(k.scanLine(files[0]), ' · 글자 읽는 중 1/3쪽'); k.ocrStop('a'); await k.ocrAsk('a'); assert.equal(k.scanLine(files[0]), ' · 글자 읽는 중 1/3쪽');
    k.ocrStop('a'); assert.equal(gates.length, 1); gates.shift()(); await turn();
    assert.deepEqual([gates.length, k.OCR.id, files[0].ocr, k.scanOf('a').doing], [0, null, undefined, '']);
    assert.deepEqual([k.kept.has('kvocr:a:0'), k.kept.has('kvocr:a:1')], [true, true]);
    const soon = k.ocrAsk('a'); await soon; k.ocrStop('a'); await turn(); assert.equal(gates.length, 0, 'stopped before its first page');
    const next = await k.again(); next.ocrSoon(); await turn(); assert.equal(gates.length, 0, 'not begun again by itself');
    await next.ocrAsk('a'); await turn(); assert.equal(gates.length, 1); gates.shift()(); await turn(); assert.deepEqual([gates.length, !!files[0].ocr, k.said.at(-1)], [0, true, '글자를 다 읽었습니다']);
  });

  test(dir + ' a computer that found no scan at its start still reads one asked for later', async () => {
    const files = [], a = await shelf(files, { phone: false });
    a.ocrSoon(); await turn();
    files.push({ id: 'late', name: '이가상_늦게온스캔', scan: 3, pages: 3 });
    await a.ocrAsk('late'); await turn();
    assert.deepEqual(a.read, [1, 2, 3]);
  });
  test(dir + ' a scan that cannot be read does not hold up the ones after it', async () => {
    const files = [scan('a'), scan('b')], k = await shelf(files, { phone: false, readPage: async (pg, lang) => { if (!files[1].ocr && k.OCR.id === 'a') throw new Error('broken'); return { lines: [], lang }; } });
    k.ocrSoon(); await turn(); await turn(); assert.deepEqual([!!files[0].ocr, !!files[1].ocr], [false, true]);
  });
  test(dir + ' signed out from elsewhere while it reads: it stops at the page in hand, says nothing, and goes on after the sign-in', async () => {
    let on = true; const read = [], k = await shelf([scan('a')], { api: { hasToken: () => on }, readPage: async (pg, lang) => { read.push(pg.i); on = read.length > 1; return { lines: [], lang }; } });
    await k.ocrAsk('a'); await turn(); assert.deepEqual([read, k.said, k.local.get('shelf:ocr-asked'), k.OCR.id], [[1], ['글자를 읽기 시작했습니다'], '{"a":0}', null]);
    on = true; k.ocrSoon(); await turn(); assert.deepEqual([read, k.said.at(-1)], [[1, 2, 3], '글자를 다 읽었습니다']);
  });
  test(dir + ' the reading itself cannot be fetched: that is said, and it is tried again later', async () => {
    let gone = true; const kit = { then: (ok, no) => (gone ? no(new Error('Failed to fetch dynamically imported module')) : ok({ stop: async () => {}, textOf: () => '글자', readPage: async (pg, lang) => ({ lines: [], lang }) })) };
    const files = [scan('a')], k = await shelf(files, { kit });
    await k.ocrAsk('a'); await turn(); assert.deepEqual([k.said, k.local.get('shelf:ocr-asked')], [['글자를 읽기 시작했습니다', '할 수 있습니다'], '{"a":0}']);
    gone = false; k.ocrSoon(); await turn(); assert.ok(files[0].ocr);
  });
  test(dir + ' the internet back: the reading asked for goes on', async () => {
    const heard = {}, k = await shelf([scan('a')], { on: heard });
    k.local.set('shelf:ocr-asked', '{"a":0}'); heard.online(); await turn(); assert.deepEqual(k.read, [1, 2, 3]);
  });

  test(dir + ' a search in a scan not read yet offers its reading, never 없음; read, the hits are counted and the pages stay', async () => {
    const { Reader } = await import(new URL('reader.js', here)), els = {}; let left = { doing: '', read: () => { left.doing = '읽는 중 0/3쪽'; } }; const gone = [], told = [];
    const $ = (q) => (els[q] ||= { hidden: false, textContent: '', innerHTML: '', setAttribute: noop, removeAttribute: noop, insertAdjacentHTML: noop, querySelectorAll: () => [] });
    const rd = Object.assign(Object.create(Reader.prototype), { $, o: { scan: () => left, toast: (...a) => told.push(a) }, N: 1, pages: [], root: { classList: { contains: () => false }, querySelectorAll: () => [] }, colFit: noop, hits: [], texts: [''], pageName: () => '1쪽', current: () => ({ page: 0 }), gotoHit: (i) => gone.push(i) });
    const n = $('.rd-find-n');
    await rd.find('기본권'); assert.deepEqual([n.textContent, n.disabled], ['글자 읽기', false]);
    rd.askScan(); assert.deepEqual([told[0][0], told[0][2].label], ['아직 글자를 읽지 않은 스캔본입니다', '글자 읽기']);
    rd.action('findlist'); rd.findN(); assert.deepEqual([n.textContent, n.disabled], ['읽는 중 0/3쪽', true]);
    left = null; $('.rd-panel').hidden = true;
    rd.setOcr({}, { pages: ['국민의 基本權 보장과 기본권 제한'] }); await turn(3);
    assert.deepEqual([n.textContent, n.disabled, gone, $('.rd-find-list').hidden], ['2곳', false, [], true]);
    await rd.find('재판'); assert.deepEqual([n.textContent, n.disabled], ['없음', true]);
    // back from a paper it cites: the word, the count and the hit stood at, the pages where they are
    rd.pages = [{ n: 0, el: { querySelectorAll: () => [] } }]; await rd.find('기본권'); rd.hitI = 1; const kept = rd.findState(); assert.deepEqual(kept, { q: '기본권', i: 1 });
    rd.resetFind(); $('.rd-find').hidden = true; assert.equal(rd.findState(), null); gone.length = 0;
    await rd.findAgain(kept); assert.deepEqual([$('.rd-find').hidden, $('.rd-find input').value, n.textContent, rd.hitI, gone, $('.rd-find-list').hidden], [false, '기본권', '2 / 2', 1, [], true]);
  });
}
