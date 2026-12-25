// The papers and earlier notes that a note names, linked where the note is printed at the page's foot (reader-refs.js, printedRefs;
// reader-cite.js, printedGo): the same links as in the note's box, one over all its lines, and nothing of the text above.
// Every name, title and journal is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPart } from './lib-module-harness.mjs';

const W = 480, H = 680, X = 60, CW = 360;
const line = (s, x, y, h, w) => ({ s, x, y, w, h, f: 'f' });
const BODY = '입법자는 평등심사의 기준을 정하면서 과거의 결정과 달리 결론을 바꾸었다고 본다';
// page n: the text, the notes' numbers raised in it, then the notes' own lines [text, set in?] from y down
const page = (n, nos, low, y = 560, over = []) => ({ n, W, H, items: [
  ...Array.from({ length: 22 }, (_, i) => line(over[i] || BODY, X, 80 + i * 18, 11, CW)),
  ...nos.map((no, i) => line(`${no})`, X + CW + 1, 80 + (9 + i) * 18 - 4, 6, 9)),
  ...low.map(([s, w = CW], i) => line(s, /^\d+[).] ?[^\d]/.test(s) ? X : X + 12, y + i * 11, 8, w))] });
const flat = (t) => t.replace(/[\s-]/g, '');

for (const dir of ['site/shelf/', '../1502/', '../0608/']) {
  const A = await import(new URL(dir + 'analyze.js', import.meta.url)), { Reader } = await import(new URL(dir + 'reader.js', import.meta.url));
  function reader(pages, o = {}) {
    const redrawn = [], all = pages.map((items) => ({ n: items.n, items, tl: {}, casesSrc: 'x', spans: items.items.map((t) => ({ firstChild: { data: t.s } })) }));
    const rd = Object.assign(Object.create(Reader.prototype), { A, stats: A.docStats(pages), lineEnds: () => ({}), pages: all, o: { onCited() {}, onShelf: () => false, ...o }, casesFor: (p, src, again) => redrawn.push([p.n, again]) });
    // [the note, what it opens, the letters under the line, which lines they stand on]
    const links = (n) => {
      const p = all[n], start = new Map(), own = []; let k = 0;
      p.spans.forEach((s, i) => { start.set(s.firstChild, k); for (const c of s.firstChild.data) { own.push([c, i]); k++; } });
      return rd.printedRefs(p, start).map((r) => [r.no, r.url || (r.cited ? r.cited.title : r.note.no), r.at.map((i) => own[i][0]).join(''), new Set(r.at.map((i) => own[i][1])).size]);
    };
    return { rd, links, redrawn };
  }

  test(dir + ' a title in a printed note is one link over its lines; the same words in the text are none', () => {
    const cite = '홍길동, “가상공원 이용관계의 법적 성격”, 『가상법학』 제3권 제1호, 2019, 12면.';
    const { links } = reader([page(0, [1, 2, 3], [['1) 이에 관하여는 홍길동, “가상공원 이용관'], ['계의 법적 성격 - 가상법원의 판결을'], ['계기로 -”, 『가상법학』 제3권 제1호, 2019, 12면; 김시험, “빈집 정비명령의 한'], ['계”, 모의공법연구 제4집, 2020, 3면.', 200], ['2) 헌재 2014. 10. 30. 2012헌마190등, 판례집 26-2상, 668면.', 300], ['3) 홍길동, 앞의 글(주 1), 5면.', 200]], 560, [cite])]);
    const T = '가상공원 이용관계의 법적 성격 - 가상법원의 판결을 계기로 -';
    assert.deepEqual(links(0).map(([no, t, s, n]) => [no, typeof t === 'string' ? flat(t) : t, s.replace(/ /g, ''), n]),
      [[1, flat(T), flat(T), 3], [1, '빈집정비명령의한계', '빈집정비명령의한계', 2], [3, 1, '앞의글(주1)', 1]]);
  });

  test(dir + ' a book only when it is on the shelf; nothing where papers cannot be opened', () => {
    const low = [['1) 홍길동, 『가상헌법원론』, 가상출판사, 2014, 45면.', 300]];
    assert.deepEqual(reader([page(0, [1], low)]).links(0), []);
    assert.equal(reader([page(0, [1], low)], { onShelf: () => true }).links(0).length, 1);
    assert.deepEqual(reader([page(0, [1], [['1) 홍길동, “빈집 정비명령의 한계”, 가상법학 제3권 제1호, 2019, 12면.', 300]])], { onCited: null }).links(0), []);
  });

  test(dir + ' a title parted between two pages is the same link on both, once the note is whole', async () => {
    const first = page(0, [1], [['1) 이 문제에 대하여는 여러 견해가 있으나 심사의 강도를 달리 보아야 한다는 점에는 다툼이'], ['없다. 이에 관하여는 홍길동, “가상공원 이용관계의 공법적 고찰과 그 입법']], 647);
    const next = page(1, [2], [['론적 과제”, 『가상법학』 제3권 제1호, 2019, 12면.', 240], ['2) 김시험, “빈집 정비명령의 한계”, 가상법학 제3권 제1호, 2019, 12면.', 320]], 560);
    const { rd, links, redrawn } = reader([first, next]);
    assert.deepEqual(links(0), []); assert.equal(links(1).length, 1);
    await rd.printedOn(rd.pages[0]);
    assert.deepEqual(redrawn, [[0, true], [1, true]]);
    const T = '가상공원 이용관계의 공법적 고찰과 그 입법론적 과제';
    for (const n of [0, 1]) assert.equal(flat(links(n)[0][1]), flat(T));
    assert.equal(flat(links(0)[0][2] + links(1)[0][2]), flat(T));
    assert.deepEqual(links(1).map((l) => l[0]), [1, 2]);
    await rd.printedOn(rd.pages[1]); assert.equal(redrawn.length, 2, 'whole already: not drawn again');
  });

  test(dir + ' an address over two lines is one link; one whose note breaks off with it is none until its rest is found', async () => {
    const first = page(0, [1, 2], [['1) 가상청, https://www.example.or.kr/board/', 300], ['view.do?id=12, 2023. 5. 1. 방문.', 200], ['2) 이 문제에 대하여는 여러 견해가 있으나 가상청, https://www.example.or.kr/open-']], 647);
    const next = page(1, [3], [['records/12.html, 2023. 5. 1. 방문.', 200], ['3) 김시험, “빈집 정비명령의 한계”, 가상법학 제3권 제1호, 2019, 12면.', 320]], 560);
    const one = [1, 'https://www.example.or.kr/board/view.do?id=12', 'https://www.example.or.kr/board/view.do?id=12', 2], { rd, links } = reader([first, next]);
    assert.deepEqual(links(0), [one]);
    await rd.printedOn(rd.pages[0]);
    const whole = 'https://www.example.or.kr/open-records/12.html';
    assert.deepEqual(links(0), [one, [2, whole, 'https://www.example.or.kr/open', 1]]); assert.deepEqual(links(1)[0], [2, whole, 'records/12.html', 1]);
    // (the hyphen that ends a later line of it is its own)
    const three = page(0, [1], [['1) 가상청, https://www.example.or.kr/board/', 300], ['guide/a-primer/open-meetings-'], ['records/12.html.', 200]]);
    assert.equal(reader([three]).links(0)[0][1], 'https://www.example.or.kr/board/guide/a-primer/open-meetings-records/12.html');
    // (a word of the text, broken there: put together)
    const words = reader([page(0, [1], [['1) Hong, The Limits of the judicial/execu-'], ['tive Divide, 12 Mock L. Rev. 3 (2019).', 200]])]).rd;
    assert.match(words.notesOf(words.pages[0]).notes[0].text, /judicial\/executive Divide/);
    const alone = reader([first, page(1, [3], [['3) 김시험, “빈집 정비명령의 한계”, 가상법학 제3권 제1호, 2019, 12면.', 320]])]);
    await alone.rd.printedOn(alone.rd.pages[0]); assert.deepEqual(alone.links(0), [one]);
  });

  test(dir + ' a date broken inside its year begins no note', () => {
    const one = ['1. 헌재 2014. 10. 30. 2012헌마190등, 판례집 26-2상, 668면.', 300];
    const cite = '2. 홍길동, “빈집 정비명령의 한계”, 가상법학 제3권 제1호, ';
    for (const [cut, rest, whole] of [[cite + '20', '24. 7., 53면 이하.', /2024\. 7\., 53면/], [cite + '2', '020. 11., 5면.', /2020\. 11\., 5면/], [cite + '(20', '24), 53면.', /2024\), 53면/], [cite + '(가상법학회,', '2017), 200면을 볼 것.', /2017\), 200면/],
      ['2. 홍길동, “빈집 정비명령의 한계”, 가상법학 제3권 제1호(201', '5. 2), 12면.', /2015\. ?2\), 12면/], ['2. 이에 관한 판례로는 대법원 2', '018. 10. 30. 선고 2013다61381 판결.', /2018\. 10\. 30\./]]) {
      const { notes } = A.footnotes(page(0, [1, 2], [one, [cut], [rest, 170]]));
      assert.deepEqual(notes.map((n) => n.no), [1, 2]); assert.match(notes[1].text.replace(/(\D)(201|20|2) (?=\d)/, '$1$2'), whole);
    }
  });

  test(dir + ' a title that begins with an article is one link, the article in it none; the article before it stays', () => {
    const lines = ['1) 행정소송법 제12조; 홍길동, “행정소송법 제12조 후문의 법률상 이익”, 가상법학 제3권 제1호, 2019, 12면.'], nodes = lines.map((data) => ({ nodeType: 3, data })), tl = {};
    const had = globalThis.document, was = globalThis.NodeFilter;
    globalThis.NodeFilter = { SHOW_TEXT: 4, SHOW_ELEMENT: 1 };
    globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {}, createDocumentFragment: () => ({ appendChild() {} }), createElement: () => ({ style: {} }), createTreeWalker: () => { let i = -1; return { nextNode() { return ++i < nodes.length; }, get currentNode() { return nodes[i]; } }; },
      createRange: () => ({ setStart(n, j) { this.a = j; }, setEnd(n, j) { this.endContainer = n; this.endOffset = j; }, getClientRects() { return [[this.a, this.endOffset]]; } }) };
    try {
      const items = page(0, [1], [[lines[0], 300]]), layer = { querySelectorAll: () => [], appendChild() {} };
      const rd = Object.assign(Object.create(Reader.prototype), { A, stats: A.docStats([items]), lineEnds: () => ({}), scopeAt: () => null, printedSoon() {}, o: { onCited() {}, onShelf: () => false }, rectsFor: (r, p, rects) => rects || [[r.a, r.endOffset]] });
      const p = { n: 0, items, tl, el: { querySelector: () => layer }, spans: items.items.map((t) => ({ firstChild: t.s === lines[0] ? nodes[0] : { data: t.s } })) };
      rd.pages = [p]; rd.casesFor(p, 'x');
      assert.deepEqual(p.cases.map((c) => [c.kind, c.rects.map(([a, b]) => lines[0].slice(a, b)).join('')]), [['art', '행정소송법 제12조'], ['cited', '행정소송법 제12조 후문의 법률상 이익']]);
    } finally { globalThis.document = had; globalThis.NodeFilter = was; }
  });

  test(dir + ' a scan: the words of a title as the engine read them, over the line', () => {
    const row = (y, text, x1 = .88, up) => [.12, y, x1, y + (up === 0 ? .011 : .015), text.split(' ').map((w, i, a) => [.12 + ((x1 - .12) * i) / a.length, .12 + ((x1 - .12) * (i + .9)) / a.length, w]), ...(up ? [[[up[0], y, up[0] + .018, y + .008, up[1]]]] : [])];
    const ocr = [[...Array.from({ length: 10 }, (_, i) => row(.1 + i * .025, BODY, .88, i === 4 ? [.4, '1)'] : undefined)), row(.42, '1) 이에 관하여는 홍길동, “가상공원 이용관', .88, 0), row(.436, '계의 법적 성격”, 『가상법학』 제3권 제1호, 2019, 12면.', .7, 0), row(.95, '- 101 -', .53)]];
    const spans = ocr[0].flatMap((l) => l[4].map((w) => ({ firstChild: { data: w[2] } }))), start = new Map(); let at = 0; for (const s of spans) { start.set(s.firstChild, at); at += s.firstChild.data.length; }
    const p = { n: 0, items: { n: 0, W: 500, H: 700, items: [] }, tl: { querySelectorAll: () => spans } };
    const rd = Object.assign(Object.create(Reader.prototype), { A, ocr, lineEnds: () => ({ inWord: () => true }), pages: [p], o: { onCited() {}, onShelf: () => false } });
    const flatText = spans.map((s) => s.firstChild.data).join(''), refs = rd.printedRefs(p, start);
    assert.deepEqual(refs.map((r) => r.at.map((i) => flatText[i]).join('')), ['가상공원이용관계의법적성격']);
  });

  test(dir + ' the line pressed goes before the one it touches', () => {
    const rd = Object.create(Reader.prototype), p = { cw: 400, ch: 600, cases: [{ no: 1, rects: [[.1, .800, .5, .012]] }, { no: 2, rects: [[.1, .814, .5, .012]] }] };
    assert.equal(rd.caseAt(p, .2, .815)?.no, 2); assert.equal(rd.caseAt(p, .2, .8115)?.no, 1); assert.equal(rd.caseAt(p, .2, .829)?.no, 2); assert.equal(rd.caseAt(p, .2, .7), null);
  });

  test(dir + ' pressed on the page: the paper as from the box; the earlier note in the box, or that it is not there', async () => {
    const seen = [], lit = [], c0 = { lines: [{ classList: { toggle: (_, on) => lit.push(on) } }] };
    globalThis.document ||= { hidden: false, addEventListener() {}, removeEventListener() {} };
    const rd = Object.assign(Object.create(Reader.prototype), { hidePop() { seen.push('pop'); }, noteShow: (n) => seen.push(n.no), earlierNote: async (_, note) => (note.no === 1 ? { no: 1 } : null),
      o: { onCited: async (w, live) => { assert.ok(live()); seen.push(w.title); }, toast: (t) => seen.push(t) } });
    rd.refPop({ ...c0, kind: 'cited', cited: { title: '가상의 논문' } }, 5, 9); await new Promise((ok) => setTimeout(ok, 400));
    await rd.printedGo({ ...c0, note: { no: 1, by: [] } }, 5, 9); assert.deepEqual(rd.noteFrom, { x: 5, y: 9 });
    await rd.printedGo({ ...c0, note: { no: 7, by: [] } }, 5, 9);
    assert.deepEqual(seen, ['pop', '가상의 논문', 'pop', 1, 'pop', '각주 7번을 확인하지 못했습니다']); assert.deepEqual(lit, [true, false, true, false, true, false]);
    // two taps of a finger are a zoom: the first opens nothing
    seen.length = 0; const go = rd.printedGo({ ...c0, cited: { title: '가상의 논문' } }, 5, 9); rd.cancelFoot(); await go;
    assert.deepEqual([seen, lit.at(-1)], [['pop'], false]);
    await rd.printedGo({ ...c0, cited: { title: '가상의 논문' } }, 5, 9); assert.deepEqual(seen, ['pop', 'pop', '가상의 논문']);
    // words chosen meanwhile (the mouse's double click): not covered by the paper
    seen.length = 0; const late = rd.printedGo({ ...c0, cited: { title: '가상의 논문' } }, 5, 9); rd.sel = { a: 1, b: 2 }; await late; assert.deepEqual(seen, ['pop']);
  });

  test(dir + ' a title spaced otherwise in the index is found by its first letters and its author', async () => {
    const at = new URL(dir, import.meta.url), mod = (n) => import(new URL(n + '.js', at)), words = (r) => [...r.t.split(/\s+/), ...r.a.flatMap((a) => a.split(' '))];
    const rows = [['광복 후 가상도 반환론의 전개', '정견본'], ['권두언', '홍길동'], ['권두언', '김시험'], ['가상국 특별법의 개관', '타나카 가상'], ['가상국 행정부의 구조', '로 존'], ['가상국 행정부의 구조', '서임시', '로 존']].map(([t, ...a], i) => ({ id: 'ART00900000' + i, t, a, journal: '가상법학', publisher: '한국가상법학회', v: '1', i: '1', y: '2019', m: '3' }));
    const kciq = { search: async (q, { size = 20 } = {}) => { const hit = rows.filter((r) => q.split(' ').every((w) => words(r).some((x) => x.startsWith(w)))); return { rows: hit.slice(0, size), total: hit.length }; } };   // (words from their beginnings, as the index has them)
    const [naming, biblio, papers, kci, cite] = await Promise.all(['naming', 'biblio', 'papers', 'kci', 'cite'].map(mod));
    const { cited } = await loadPart(at, 'kci-match.js', { naming, biblio, papers, printedCitation: cite.printedCitation, kci, kciq });
    const id = async (title, ...by) => (await cited({ title, by, y: '2019' }))?.id || null;
    assert.equal(await id('광복 후가상도 반환론의전개', '정견본'), rows[0].id);
    assert.equal(await id('권 두언', '홍길동'), rows[1].id);
    assert.equal(await id('권 두언', '서임시'), null);
    assert.equal(await id('가상국 특별법의 개관', '타나카'), rows[3].id);
    assert.equal(await id('가상국 행정부의 구조', '서임시', '로 존'), rows[5].id, 'the one that has both names');
  });
}
