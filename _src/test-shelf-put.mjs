// F1 · #papers 목록 줄의 ＋ 책장 — 한 번 누르면 공개 PDF를 찾아 책장에 담고, 없으면 안내한다. 그리고 #08: 제목 버튼과
// 학술지·권호 링크·행동 버튼은 형제다 (버튼 안에 눌릴 수 있는 것이 없다). 지어낸 논문들, 서버·업로드는 시험이 맡는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadShelf } from './lib-module-harness.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const node = (cls = '') => {
  const on = new Set(cls.split(' ').filter(Boolean));
  return { textContent: '', hidden: false, innerHTML: '', onclick: 1, onchange: 1, dataset: {}, kids: {}, get className() { return [...on].join(' '); }, set className(c) { on.clear(); for (const x of c.split(' ')) on.add(x); },
    classList: { add: (x) => on.add(x), remove: (x) => on.delete(x), contains: (x) => on.has(x), toggle: (x, y) => (y ? on.add(x) : on.delete(x)) }, on, setAttribute() {}, removeAttribute() {}, append() {}, remove() {} };
};

for (const dir of ['site/shelf', '../1502']) {
  const at = new URL(dir + '/', import.meta.url);

  // ---------- the row as it is drawn (app-papers-find.js ppRow) ----------
  const rowOf = async ({ mine = null, shortcut = () => '', jOf = () => null, open = false } = {}) => {
    const papers = { mainTitle: (t) => t, norm: (s) => s, issueKey: () => '' };
    const env = { esc, papers, OPEN: open, kciq: { bare: (w) => w, issueKey: () => '' }, pfind: { gradeOf: () => '' }, matchingFile: () => mine, shelfTitles: () => new Map(),
      paperShortcut: shortcut, favX: () => null, favOf: () => null, favKey: () => null, kciIssue: () => '제1호', kciWhen: () => '2026. 1.', kciHouse: () => '', byLine: (who, rest) => who + '|' + rest.filter(Boolean).join('·'),
      titleHtml: (t, marks) => t + (marks || ''), unbroken: (s) => s || '', narrowedTo: () => ({}), S: { pq: '제목' }, finePointer: () => true };
    return loadShelf(at, 'app-papers-find.js', env, { expose: ['ppRow', 'ppBarHtml'], replace: { finePointer: () => true } });
  };
  const PAPER = { n: 1, t: '가상의 제목', a: ['홍길동'], journal: '가상법학', kind: 'ARTICLE', y: '2026', ab: '가상의 초록', parts: {} };

  test(dir + ' ＋ 책장 stands on a row not on the shelf, and the title, the journal link and the buttons are siblings (#08)', async () => {
    const seen = [];
    const m = await rowOf({ shortcut: (x, mine, row) => { seen.push(!!row); return '<span class="pp-direct" data-rowlink="1"><a class="to-page">학회 페이지</a></span>'; }, jOf: () => ['가상법학', '가상대학교'] });
    const html = m.ppRow(PAPER, new Map(), () => ['가상법학', '가상대학교'], 'ARTICLE', '제목');
    // (＋ 책장: the accent button, its own span beside the link; the link is given in the row's own words)
    assert.match(html, /<span class="pp-put"><button type="button" class="pp-putb" data-shelf-put="1" aria-label="책장에 담기: 가상의 제목">＋ 책장<\/button><\/span>/);
    assert.deepEqual(seen, [true], 'paperShortcut is asked for the row (PDF 열기 · 학회 페이지)');
    // (the title is its own button — nothing focusable inside it — and the journal link stands after it)
    const title = /<button[^>]*class="pp-go"[^>]*>(.*?)<\/button>/s.exec(html)?.[1] ?? '';
    assert.match(title, /<b>가상의 제목/);
    assert.doesNotMatch(title, /tabindex|role=|data-jn|<button|<a\b/i, 'nothing focusable inside the title button');
    assert.doesNotMatch(html, /<button[^>]*class="lrow pp-row/, 'no button wraps the journal link');
    assert.ok(html.indexOf('</button>') < html.indexOf('class="pp-jn"'), 'the journal link is a sibling of the title button');
    assert.match(html, /class="pp-jn" role="link" tabindex="0"/);
    // (＋ 책장 and the link stand outside the row body: siblings of .pp-row)
    assert.match(html, /<\/div><span class="pp-put"><button[^>]*data-shelf-put="1"/);
    // (the row body is .lrow, and its first data attribute is still the row number the beside panel goes by)
    assert.match(html, /<div class="lrow pp-row" data-pr="1" tabindex="-1"><button type="button" class="pp-go">/);
  });

  test(dir + ' a paper on the shelf keeps 내 책장 and has no ＋ 책장; its link opens the file on the shelf', async () => {
    const m = await rowOf({ mine: { id: 'file-1' }, shortcut: (x, mine, row) => `<button class="pp-direct" data-open="${mine.id}"${row ? ' data-rowlink="1"' : ''}>PDF 열기</button>` });
    const html = m.ppRow(PAPER, new Map(), () => null, 'ARTICLE', '제목');
    assert.match(html, /<em class="pp-mine">내 책장<\/em>/);
    assert.doesNotMatch(html, /pp-put|data-shelf-put/, 'no ＋ 책장 where it is on the shelf already');
    assert.match(html, /<button class="pp-direct" data-open="file-1" data-rowlink="1">PDF 열기<\/button>/);
  });

  // ---------- ＋ 책장 pressed (app-paper-sheet.js shelfPut) and the link words in a row ----------
  const naming = await import(new URL('naming.js', at));
  const { journalPage } = await import(new URL('journal-pages.js', at));
  async function fixture({ found = { blob: new Blob(['%PDF-1.7\n' + 'x'.repeat(2048)]), host: 'repo.example.org' }, rows = [], shelf = [], note = '학회 페이지', open = false } = {}) {
    const toasts = [], uploads = [], els = new Map();
    let noteEl = null;
    const link = { textContent: note };
    const row = { querySelector: (sel) => (sel === ':scope > .pp-putmsg' ? noteEl : sel === ':scope > .pp-direct a' ? link : null), append(n) { noteEl = n; } };
    const btn = { dataset: {}, textContent: '＋ 책장', disabled: false, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, closest: (sel) => (sel === '.kci-item' ? row : null) };
    const el = (tag, cls, text) => ({ tag, cls, textContent: text || '', setAttribute() {}, remove() {} });
    const api = { paperPdf: async () => found };
    const ctx = { isDoc: () => false, journalPage, naming, api, el, OPEN: open, $: (s) => { if (!els.has(s)) els.set(s, node()); return els.get(s); }, toast: (s) => toasts.push(s), upload: (fs, orig, known, how) => uploads.push({ names: fs.map((x) => x.name), orig, known, how }),
      closeSheet() {}, document: { querySelectorAll: () => [], querySelector: () => null }, fetch: () => Promise.resolve({ ok: true, json: async () => ({ pdf: {}, jams: {} }) }),
      papers: { mainTitle: (t) => t, norm: (s) => s, catalogueDoi: () => '', tidyTitle: (t) => t }, unbidi: (s) => s, kci: { artiIdOf: (n) => (/KCI_FI(\d{9})/.test(n) ? 'ART' + /KCI_FI(\d{9})/.exec(n)[1] : '') },
      esc: (s) => s, safeHref: (s) => s, navigator: { onLine: true }, matchingFile: () => shelf[0] || null, liveFiles: () => shelf, stem: (s) => s.replace(/\.pdf$/, ''), hasAuthor: (s) => s.includes('_') };
    const m = await loadShelf(at, ['app-paper-sheet.js', 'app-kci.js'], ctx, { expose: ['shelfPut', 'paperWant', 'paperShortcut', 'paperLinks', 'thesisNl'] });
    return { ...m, toasts, uploads, btn, row, note: () => noteEl, api };
  }
  const X = { t: '가상의 공개 논문', a: ['모의 저자'], y: '2024' };

  test(dir + ' ＋ 책장: an openly posted PDF comes into the shelf, one file named as the paper, and says so', async () => {
    const f = await fixture();
    const ok = await f.shelfPut(f.btn, X);
    assert.equal(ok, true);
    assert.equal(f.uploads.length, 1);
    assert.deepEqual(f.uploads[0].names, ['모의 저자_가상의 공개 논문.pdf']);
    assert.equal(f.uploads[0].how.tell, false, 'the row gives its own word (not the upload panel\'s)');
    assert.equal(typeof f.uploads[0].how.done, 'function');
    assert.equal(f.btn.dataset.busy, '1', 'while on its way: the button is held (no second press)');
    assert.equal(await f.shelfPut(f.btn, X), false, 'a second press while it is on its way asks nothing');
    assert.equal(f.uploads.length, 1);
    f.uploads[0].how.done(true);
    assert.deepEqual(f.toasts, ['책장에 담았습니다']);
    assert.equal(f.btn.textContent, '＋ 책장');
    assert.equal(f.btn.dataset.busy, undefined);
  });

  test(dir + ' ＋ 책장: nothing open says so in the row and names the link beside it; no success is claimed', async () => {
    const f = await fixture({ found: null });
    const ok = await f.shelfPut(f.btn, X);
    assert.equal(ok, false);
    assert.equal(f.uploads.length, 0);
    assert.equal(f.btn.textContent, '원문 없음');
    assert.equal(f.btn.dataset.none, '1');
    assert.deepEqual(f.toasts, ['공개 원문을 찾지 못했습니다']);
    assert.match(f.note().textContent, /^공개 원문을 찾지 못했습니다 ‘학회 페이지’으로 확인해 보세요$/);
    assert.equal(await f.shelfPut(f.btn, X), false, 'nothing open: the same indexes are not asked again on this visit');
    assert.equal(f.toasts.length, 1);
  });

  test(dir + ' ＋ 책장: a paper already on the shelf is not fetched again', async () => {
    const f = await fixture({ shelf: [{ id: 'f1', name: '모의 저자_가상의 공개 논문.pdf' }] });
    let asked = 0; f.api.paperPdf = async () => { asked++; return { blob: new Blob(['%PDF-1.7']), host: 'x' }; };
    const ok = await f.shelfPut(f.btn, X);
    assert.equal(ok, false); assert.equal(asked, 0); assert.equal(f.uploads.length, 0);
    assert.deepEqual(f.toasts, ['이미 책장에 있습니다']);
  });

  test(dir + ' a row\'s link says PDF 열기 · 학회 페이지 (and other lists keep PDF · 학회에서 검색)', async () => {
    const f = await fixture();
    // (a society's own free page: 학회에서 검색 for a list, 학회 페이지 in a row)
    const free = { id: 'ART000000777', j: '토지공법연구', p: '한국토지공법학회', t: '가상의 논문', a: ['홍길동'], y: '2024', m: '3', open: false, o: '10118891' };
    const rowLink = /<a[^>]*>([^<]+)<\/a>/.exec(f.paperShortcut(free, null, true))?.[1];
    const listLink = /<a[^>]*>([^<]+)<\/a>/.exec(f.paperShortcut(free))?.[1];
    assert.equal(rowLink, '학회 페이지');
    assert.equal(listLink, '학회에서 검색');
    assert.match(f.paperShortcut(free, null, true), /data-rowlink="1"/);
    // (a file to open: PDF 열기 in a row, PDF elsewhere)
    await f.paperLinks();
    const soc = { id: 'ART000000888', j: '헌법학연구', p: '한국헌법학회', t: '가상의 논문 둘', a: ['홍길동'], y: '2024', m: '3', open: false, o: '10118891' };
    const fileRow = /<a[^>]*class="to-file"[^>]*>([^<]+)<\/a>/.exec(f.paperShortcut(soc, null, true))?.[1];
    const fileList = /<a[^>]*class="to-file"[^>]*>([^<]+)<\/a>/.exec(f.paperShortcut(soc))?.[1];
    assert.equal(fileRow, 'PDF 열기');
    assert.equal(fileList, 'PDF');
    // (on the shelf: the row's own button opens the file, named PDF 열기; elsewhere 열기)
    assert.match(f.paperShortcut(X, { id: 'f1' }, true), /data-open="f1" data-rowlink="1"[^>]*>PDF 열기</);
    assert.match(f.paperShortcut(X, { id: 'f1' }), />열기</);
  });

  test(dir + ' D13 a source link starts its accessible name with the words it shows, then the paper’s title', async () => {
    const f = await fixture();
    const link = (html) => ({ word: />([^<]+)<\/(?:a|button)>/.exec(html)?.[1], aria: /aria-label="([^"]*)"/.exec(html)?.[1] });
    const free = { id: 'ART000000777', j: '토지공법연구', p: '한국토지공법학회', t: '가상의 논문 제목', a: ['홍길동'], y: '2024', m: '3', open: false, o: '10118891' };
    const row = link(f.paperShortcut(free, null, true)), list = link(f.paperShortcut(free, null, false));
    assert.deepEqual([row.word, row.aria], ['학회 페이지', '학회 페이지 · 가상의 논문 제목']);
    assert.deepEqual([list.word, list.aria], ['학회에서 검색', '학회에서 검색 · 가상의 논문 제목']);
    await f.paperLinks();
    const soc = { id: 'ART000000888', j: '헌법학연구', p: '한국헌법학회', t: '가상의 논문 둘', a: ['홍길동'], y: '2024', m: '3', open: false, o: '10118891' };
    const pdf = link(f.paperShortcut(soc, null, true)), mine = link(f.paperShortcut(X, { id: 'f1' }, true));
    assert.deepEqual([pdf.word, pdf.aria], ['PDF 열기', 'PDF 열기 · 가상의 논문 둘']);
    assert.deepEqual([mine.word, mine.aria], ['PDF 열기', 'PDF 열기 · 가상의 공개 논문']);
    for (const l of [row, list, pdf, mine]) assert.ok(l.aria.includes(l.word), l.word);
    // (the institution or the source stays in the tooltip, out of the name)
    assert.match(f.paperShortcut(soc, null, true), /title="학회 PDF" aria-label="PDF 열기 · 가상의 논문 둘"/);
  });

  test(dir + ' the words sent for a paper: its title, authors, year, journal and DOI (never a URL from the caller)', async () => {
    const f = await fixture();
    const want = f.paperWant({ kci: 'ART000000001', t: '가상의 제목', a: ['홍길동'], journal: '공법연구', y: '2024' });
    assert.equal(want.art, 'ART000000001');
    assert.equal(want.title, '가상의 제목');
    assert.deepEqual([want.authors, want.year, want.journal, want.doi], [['홍길동'], '2024', '공법연구', '']);
    // (법학논고: also the KCI pages, which the server's verified table checks; no URL is sent)
    const knu = f.paperWant({ kci: 'ART003399675', t: '가상의 제목', a: ['홍길동'], journal: '법학논고', y: '2026', fp: '329', lp: '361' });
    assert.deepEqual([knu.fp, knu.lp, knu.url], ['329', '361', undefined]);
    assert.equal(knu.title, '가상의 제목', 'the main title as the table holds it');
  });

  test(dir + ' a thesis: 국립중앙도서관 says whether its digital text can be read there — one link beside the other places, only for this thesis', async () => {
    const f = await fixture();
    const p = { title: '가상의 학위논문 제목', authors: ['홍길동'], kind: 'THESIS' }, rows = (r) => ({ result: r });
    let asked = null;
    f.api.nlib = async (op, params) => { asked = [op, params]; return rows([{ titleInfo: p.title, authorInfo: '저작권자: 홍길동', docYn: 'N', orgLink: '' }]); };
    assert.equal(await f.thesisNl(p), '', 'docYn N: no digital text, no link');
    assert.deepEqual([asked[0], asked[1].srchTarget, asked[1].kwd], ['search', 'title', p.title]);
    f.api.nlib = async () => rows([{ titleInfo: '다른 논문', authorInfo: '홍길동', docYn: 'FILE', orgLink: 'https://x.example/a.pdf' }]);
    assert.equal(await f.thesisNl(p), '', 'another title: not this thesis');
    f.api.nlib = async () => rows([{ titleInfo: p.title, authorInfo: '저작권자: 김철수', docYn: 'FILE', orgLink: 'https://x.example/a.pdf' }]);
    assert.equal(await f.thesisNl(p), '', 'another author: not this thesis');
    f.api.nlib = async () => rows([{ titleInfo: p.title, authorInfo: '저작권자: 홍길동', docYn: 'FILE', orgLink: 'https://x.example/a.pdf' }]);
    assert.match(await f.thesisNl(p), /^<a class="btn ghost small pp-nl" href="https:\/\/x\.example\/a\.pdf" target="_blank" rel="noopener">국립중앙도서관 원문<\/a>$/);
    f.api.nlib = async () => rows([{ titleInfo: p.title, authorInfo: '홍길동', docYn: 'NL_VIEWER', orgLink: '이용불가', detailLink: '/NL/contents/1.do' }]);
    assert.match(await f.thesisNl(p), /href="https:\/\/www\.nl\.go\.kr\/NL\/contents\/1\.do"[^>]*>국립중앙도서관 원문 안내<\/a>$/);
    f.api.nlib = async () => { throw new Error('no_key'); };
    assert.equal(await f.thesisNl(p), '', 'not reached: no link, and no noise');
  });

  // ---------- 0128.kr/search (OPEN): no personal 책장 behind the page ----------
  test(dir + ' public search (OPEN): no ＋ 책장 and no 내 책장에 있는 것만; a private shelf keeps both', async () => {
    const pub = await rowOf({ open: true, shortcut: () => '<span class="pp-direct"><a>학회 페이지</a></span>' });
    const html = pub.ppRow(PAPER, new Map(), () => ['가상법학', '가상대학교'], 'ARTICLE', '제목');
    assert.doesNotMatch(html, /pp-put|data-shelf-put|＋ 책장/);
    const bar = pub.ppBarHtml('rel', false, 'ARTICLE');
    assert.match(bar, /data-nk="open"/); assert.doesNotMatch(bar, /data-nk="mine"|내 책장/);
    const priv = await rowOf({});
    assert.match(priv.ppRow(PAPER, new Map(), () => ['가상법학', '가상대학교'], 'ARTICLE', '제목'), /data-shelf-put="1"/);
    assert.match(priv.ppBarHtml('rel', false, 'ARTICLE'), /data-nk="mine"/);
  });

  test(dir + ' public search (OPEN): shelfPut asks nothing and says nothing', async () => {
    const f = await fixture({ open: true });
    let asked = 0; f.api.paperPdf = async () => { asked++; return null; };
    assert.equal(await f.shelfPut(f.btn, X), false);
    assert.deepEqual([asked, f.toasts.length, f.note(), f.btn.dataset.none], [0, 0, null, undefined]);
  });

  test(dir + ' ＋ 책장: a server with no address (no_server) is not said to have no open original', async () => {
    const f = await fixture();
    f.api.paperPdf = async () => { throw Object.assign(new Error('no_server'), { code: 'no_server', status: 0 }); };
    assert.equal(await f.shelfPut(f.btn, X), false);
    assert.deepEqual(f.toasts, ['연구실 서버에 연결되지 않아 책장에 담을 수 없습니다']);
    assert.deepEqual([f.note(), f.btn.textContent, f.btn.dataset.none], [null, '＋ 책장', undefined]);
  });

  test(dir + ' ＋ 책장: a lookup that failed (503) is told apart from 공개 원문을 찾지 못했습니다 and can be tried again', async () => {
    const f = await fixture();
    f.api.paperPdf = async () => { throw Object.assign(new Error('http_503'), { code: 'http_503', status: 503 }); };
    assert.equal(await f.shelfPut(f.btn, X), false);
    assert.deepEqual(f.toasts, ['공개 원문을 조회하지 못했습니다']);
    assert.equal(f.note().textContent, '공개 원문을 조회하지 못했습니다. 잠시 뒤 다시 해 주세요');
    assert.doesNotMatch(f.note().textContent, /찾지 못했습니다/);
    assert.deepEqual([f.btn.textContent, f.btn.dataset.none], ['＋ 책장', undefined], 'not marked as nothing open: a later press asks again');
  });

  // (the style keeps the row's grid slots: ＋ 책장 and the link are placed by the sheet's own tokens, and a phone gives them a line)
  test(dir + ' the style places ＋ 책장 beside the link, and on a phone on a line of its own under the row', () => {
    const css = readFileSync(new URL('app.css', at), 'utf8');
    assert.match(css, /\.src-mode \.kci-item > \.pp-put \{ grid-column: 2;/);
    assert.match(css, /\.src-mode \.kci-item > \.pp-direct \{ grid-column: 3;/);
    assert.match(css, /--putw: calc\(var\(--fs, 1\) \* 60px \+ 8px\)/);
    assert.match(css, /\.src-mode \.kci-item > \.lrow > \.lrow-end \{ padding-right: calc\(40px \+ var\(--o\) \+ var\(--x\) \+ var\(--putw\)\); \}/);
    assert.match(css, /@container hd \(max-width: 599px\) \{[^]*?\.src-mode \.kci-item:has\(> \.pp-put\) > :is\(\.pp-put, \.pp-direct, \.kci-x, \.pp-fav\) \{ grid-row: 2;/);
    assert.match(css, /\.src-mode \.pp-row > \.pp-go \{ display: block; width: 100%; text-align: left; \}/);
    // (a narrow screen with both filters — 원문 있는 것만 · 내 책장에 있는 것만: the second row stays in flow and pushes the list down)
    assert.match(css, /\.pp-res > \.pp-bar:has\(> \[data-nk="mine"\]\) \{ height: auto; \}/);
  });
}
